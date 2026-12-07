import assert from "node:assert/strict";
import test from "node:test";
import { getAuthService } from "../src/services/auth-service.js";
import {
  createFriendshipService,
  getFriendshipService,
} from "../src/services/friendship-service.js";
import { fixtureSession, fixtureUsers } from "./browser/auth-fixture.mjs";

const [a, b] = fixtureUsers.map((user) => user.id);
const c = "33333333-3333-4333-8333-333333333333";
// Synthetic contract. The actual argument names are confirmed separately.
const rpcContract = {
  search: {
    codeParam: "code_arg",
    userIdField: "candidate_id",
    nicknameField: "display_name",
  },
  respond: {
    idParam: "request_arg",
    decisionParam: "reply_arg",
    accept: "accepted",
    reject: "rejected",
  },
  remove: { idParam: "relation_arg" },
};

function noRest(user) {
  const forbidden = () =>
    assert.fail("This operation must not make a data request");
  return {
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from: forbidden,
    rpc: forbidden,
  };
}

test("invalid inputs, anonymous access and stale account scopes fail before REST", async () => {
  const service = createFriendshipService(noRest({ id: a }), { rpcContract });
  await assert.rejects(service.searchUserByFriendCode(" "), {
    code: "INVALID_FRIEND_CODE",
  });
  await assert.rejects(service.sendFriendRequest(a.toUpperCase()), {
    code: "SELF_REQUEST",
  });
  await assert.rejects(service.sendFriendRequest({ id: b }), {
    code: "INVALID_RECIPIENT",
  });
  await assert.rejects(service.respondFriendRequest("12", "later"), {
    code: "INVALID_DECISION",
  });
  await assert.rejects(service.removeFriend("9223372036854775808"), {
    code: "INVALID_REQUEST",
  });
  await assert.rejects(service.listFriends({ limit: 101 }), {
    code: "INVALID_PAGE",
  });
  await assert.rejects(
    createFriendshipService(noRest(null)).listFriendRequests(),
    { code: "UNAUTHENTICATED" },
  );
  await assert.rejects(
    createFriendshipService(noRest({ id: b }), {
      expectedUserId: a,
    }).listFriends(),
    { code: "SESSION_CHANGED" },
  );
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    createFriendshipService(noRest({ id: a }), {
      signal: controller.signal,
    }).listFriends(),
    { code: "SESSION_CHANGED" },
  );
  await assert.rejects(
    createFriendshipService(noRest({ id: a })).searchUserByFriendCode(
      "HP-AAAAAAAA",
    ),
    { code: "RPC_CONTRACT_REQUIRED" },
  );
});

test("actual SDK uses the shared session, narrow INSERT and scoped relationship operations", async (t) => {
  const sessions = fixtureUsers.map((_, index) => fixtureSession(index));
  const timestamp = "2026-12-07T02:00:00Z";
  const unrelated = {
    id: "99",
    requester_id: b,
    recipient_id: c,
    status: "accepted",
    requested_at: timestamp,
    responded_at: timestamp,
  };
  const rows = new Map([[unrelated.id, unrelated]]);
  let nextId = 9007199254740993n;
  let rpcNoop = false;
  let rpcDenied = false;
  const calls = [];
  const participates = (row, actor) =>
    row?.requester_id === actor || row?.recipient_id === actor;
  function makeRow(actor, recipient) {
    return {
      id: String(nextId++),
      requester_id: actor,
      recipient_id: recipient,
      status: "pending",
      requested_at: timestamp,
      responded_at: null,
    };
  }
  const send = (body, status = 200) => Response.json(body, { status });
  const deny = () =>
    send({ code: "42501", message: "private diagnostic" }, 403);
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const req = new Request(input, options);
    const url = new URL(req.url);
    const session = sessions.find(
      ({ access_token }) =>
        req.headers.get("authorization") === `Bearer ${access_token}`,
    );
    const actor = session?.user.id;
    const body = req.body ? await req.json() : undefined;
    if (url.pathname === "/auth/v1/token") {
      return send(sessions.find(({ user }) => user.email === body.email));
    }
    if (url.pathname === "/auth/v1/logout")
      return new Response(null, { status: 204 });
    if (url.pathname === "/auth/v1/user")
      return session ? send(session.user) : deny();
    calls.push({ path: url.pathname, method: req.method, actor });
    if (!actor) return deny();

    if (url.pathname === "/rest/v1/friendships") {
      assert.match(url.searchParams.get("select"), /^id::text,/);
      if (req.method === "POST") {
        assert.deepEqual(Object.keys(body).sort(), [
          "recipient_id",
          "requester_id",
        ]);
        assert.equal(body.requester_id, actor);
        if (
          [...rows.values()].some(
            (row) =>
              participates(row, actor) && participates(row, body.recipient_id),
          )
        ) {
          return send(
            { code: "23505", message: "private constraint name" },
            409,
          );
        }
        const row = makeRow(actor, body.recipient_id);
        rows.set(row.id, row);
        return send(row, 201);
      }
      assert.equal(req.method, "GET");
      assert.equal(
        url.searchParams.get("or"),
        `(requester_id.eq.${actor},recipient_id.eq.${actor})`,
      );
      return send(
        [...rows.values()].filter(
          (row) =>
            participates(row, actor) &&
            (!url.searchParams.has("id") ||
              url.searchParams.get("id") === `eq.${row.id}`) &&
            (!url.searchParams.has("status") ||
              url.searchParams.get("status") === `eq.${row.status}`),
        ),
      );
    }
    if (url.pathname.endsWith("/search_user_by_friend_code")) {
      assert.deepEqual(Object.keys(body), ["code_arg"]);
      const lookup = { "HP-AAAAAAAA": a, "HP-BBBBBBBB": b }[body.code_arg];
      return send(
        lookup
          ? [
              {
                candidate_id: lookup,
                display_name: "Fixture",
                email: "never-return@example.test",
              },
            ]
          : [],
      );
    }
    if (url.pathname.endsWith("/respond_friend_request")) {
      assert.deepEqual(Object.keys(body).sort(), ["reply_arg", "request_arg"]);
      const row = rows.get(body.request_arg);
      if (rpcDenied || row?.recipient_id !== actor || row.status !== "pending")
        return deny();
      if (!rpcNoop)
        Object.assign(row, { status: body.reply_arg, responded_at: timestamp });
      return send(null);
    }
    if (url.pathname.endsWith("/remove_friend")) {
      assert.deepEqual(Object.keys(body), ["relation_arg"]);
      const row = rows.get(body.relation_arg);
      if (!participates(row, actor) || row.status !== "accepted") return deny();
      rows.delete(body.relation_arg);
      return send(true);
    }
    assert.fail(`Unexpected request to ${url.pathname}`);
  });

  const auth = getAuthService();
  const login = (index) =>
    auth.signIn(fixtureUsers[index].email, "fixture-password");
  await login(0);
  const serviceA = getFriendshipService({ rpcContract, expectedUserId: a });
  assert.deepEqual(await serviceA.searchUserByFriendCode(" hp-bbbbbbbb "), {
    userId: b,
    nickname: "Fixture",
  });
  await assert.rejects(serviceA.searchUserByFriendCode("HP-NOTFOUND"), {
    code: "FRIEND_CODE_NOT_FOUND",
  });
  await assert.rejects(serviceA.searchUserByFriendCode("HP-AAAAAAAA"), {
    code: "SELF_REQUEST",
  });
  const invite = await serviceA.sendFriendRequest(b);
  assert.equal(invite.id, "9007199254740993");
  await assert.rejects(serviceA.sendFriendRequest(b), {
    code: "DUPLICATE_REQUEST",
  });
  assert.deepEqual(await serviceA.listFriendRequests(), {
    incoming: [],
    outgoing: [invite],
  });
  assert.deepEqual(await serviceA.listFriends(), []);
  const rpcCount = () =>
    calls.filter(({ path }) => path.includes("/rpc/")).length;
  const before = rpcCount();
  await assert.rejects(serviceA.respondFriendRequest(invite.id, "accept"), {
    code: "FORBIDDEN",
  });
  await assert.rejects(serviceA.removeFriend(unrelated.id), {
    code: "FORBIDDEN",
  });
  assert.equal(rpcCount(), before);

  await auth.signOut();
  await assert.rejects(serviceA.listFriends(), { code: "UNAUTHENTICATED" });
  await login(1);
  await assert.rejects(serviceA.listFriendRequests(), {
    code: "SESSION_CHANGED",
  });
  const serviceB = getFriendshipService({ rpcContract, expectedUserId: b });
  await assert.rejects(serviceB.sendFriendRequest(a), {
    code: "DUPLICATE_REQUEST",
  });
  const inbox = await serviceB.listFriendRequests();
  assert.equal(inbox.incoming[0].counterpartId, a);
  assert.deepEqual(inbox.outgoing, []);
  rpcDenied = true;
  await assert.rejects(serviceB.respondFriendRequest(invite.id, "accept"), {
    code: "FORBIDDEN",
  });
  rpcDenied = false;
  rpcNoop = true;
  await assert.rejects(serviceB.respondFriendRequest(invite.id, "accept"), {
    code: "CONFLICT",
  });
  rpcNoop = false;
  assert.equal(
    (await serviceB.respondFriendRequest(invite.id, "accept")).status,
    "accepted",
  );
  await assert.rejects(serviceB.respondFriendRequest(invite.id, "reject"), {
    code: "CONFLICT",
  });
  assert.equal(
    (await serviceB.listFriends()).some(({ id }) => id === invite.id),
    true,
  );
  await serviceB.removeFriend(invite.id);
  assert.equal(
    (await serviceB.listFriends()).some(({ id }) => id === invite.id),
    false,
  );
  const reverse = await serviceB.sendFriendRequest(a);
  await auth.signOut();
  await login(0);
  assert.equal(
    (await serviceA.respondFriendRequest(reverse.id, "reject")).status,
    "rejected",
  );
  assert.deepEqual(await serviceA.listFriendRequests(), {
    incoming: [],
    outgoing: [],
  });
  await auth.signOut();
  assert.ok(!calls.some(({ path }) => path.includes("/profiles")));
});
