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
  const service = createFriendshipService(noRest({ id: a }));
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
    createFriendshipService(noRest({ id: a }), {
      rpcContract: { search: { codeParam: "", userIdField: "user_id" } },
    }).searchUserByFriendCode("HP-AAAAAAAA"),
    { code: "RPC_CONTRACT_REQUIRED" },
  );
});

test("a deployment can override lookup fields without changing the public API", async () => {
  const client = {
    ...noRest({ id: a }),
    async rpc(name, args) {
      assert.equal(name, "search_user_by_friend_code");
      assert.deepEqual(args, { custom_code: "HP-BBBBBBBB" });
      return { data: [{ custom_id: b }], error: null };
    },
  };
  const service = createFriendshipService(client, {
    rpcContract: {
      search: { codeParam: "custom_code", userIdField: "custom_id" },
    },
  });
  assert.deepEqual(await service.searchUserByFriendCode("HP-BBBBBBBB"), {
    userId: b,
    nickname: null,
  });
});

test("display names reject a missing or replaced session and malformed RPC results", async () => {
  await assert.rejects(
    createFriendshipService(noRest(null)).listFriendDisplayNames(),
    { code: "UNAUTHENTICATED" },
  );
  for (const result of [
    { data: [{ user_id: b, nickname: 42 }], error: null },
    { data: [{ user_id: a, nickname: "Self" }], error: null },
    { data: null, error: { code: "PGRST202" }, status: 404 },
  ]) {
    const client = { ...noRest({ id: a }), rpc: async () => result };
    await assert.rejects(
      createFriendshipService(client).listFriendDisplayNames(),
      {
        code: result.error ? "RPC_CONTRACT_REQUIRED" : "INVALID_RESPONSE",
      },
    );
  }
  let actor = a;
  const client = {
    ...noRest({ id: a }),
    auth: { getUser: async () => ({ data: { user: { id: actor } } }) },
    async rpc() {
      actor = b;
      return { data: [{ user_id: b, nickname: "Stale" }], error: null };
    },
  };
  await assert.rejects(
    createFriendshipService(client).listFriendDisplayNames(),
    {
      code: "SESSION_CHANGED",
    },
  );
});

test("actual SDK uses Production RPC names, arguments and scalar results with the shared session", async (t) => {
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
  let replacedDuringResponse = false;
  let invalidResponse = false;
  let removeResult = true;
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
    if (url.pathname.endsWith("/send_friend_request")) {
      assert.equal(req.method, "POST");
      assert.deepEqual(Object.keys(body), ["p_recipient_id"]);
      const target = body.p_recipient_id;
      const existing = [...rows.values()].find(
        (row) => participates(row, actor) && participates(row, target),
      );
      if (existing && existing.status !== "declined") {
        return send({ code: "23505", message: "private diagnostic" }, 409);
      }
      const row = makeRow(actor, target);
      if (existing) rows.delete(existing.id);
      rows.set(row.id, row);
      return send([row]);
    }
    if (url.pathname.endsWith("/get_friend_display_names")) {
      assert.equal(req.method, "POST");
      assert.deepEqual(body, {});
      const nicknames = { [a]: " Fixture A ", [b]: "Fixture B", [c]: "   " };
      return send(
        [...rows.values()]
          .filter(
            (row) =>
              participates(row, actor) &&
              ["pending", "accepted"].includes(row.status),
          )
          .map((row) => {
            const user_id =
              row.requester_id === actor ? row.recipient_id : row.requester_id;
            return {
              user_id,
              nickname: nicknames[user_id],
              email: "ignored@example.test",
            };
          }),
      );
    }
    if (url.pathname.endsWith("/search_user_by_friend_code")) {
      assert.deepEqual(Object.keys(body), ["p_friend_code"]);
      if (body.p_friend_code === "HP-MISSING-RPC")
        return send({ code: "PGRST202", message: "private diagnostic" }, 404);
      const lookup = { "HP-AAAAAAAA": a, "HP-BBBBBBBB": b }[body.p_friend_code];
      return send(
        lookup
          ? [
              {
                user_id: lookup,
                nickname: "Fixture",
                friend_code: body.p_friend_code,
              },
            ]
          : [],
      );
    }
    if (url.pathname.endsWith("/respond_friend_request")) {
      assert.deepEqual(Object.keys(body).sort(), [
        "p_friendship_id",
        "p_response",
      ]);
      assert.ok(["accepted", "declined"].includes(body.p_response));
      const row = rows.get(body.p_friendship_id);
      if (rpcDenied || row?.recipient_id !== actor || row.status !== "pending")
        return deny();
      if (replacedDuringResponse) {
        rows.delete(row.id);
        const renewed = makeRow(row.requester_id, row.recipient_id);
        rows.set(renewed.id, renewed);
        return send({
          code: "P0001", message: "Request not found, unauthorized, or already handled",
        }, 400);
      }
      if (invalidResponse) return send({ status: body.p_response });
      if (!rpcNoop)
        Object.assign(row, {
          status: body.p_response,
          responded_at: timestamp,
        });
      return send(body.p_response);
    }
    if (url.pathname.endsWith("/remove_friend")) {
      assert.deepEqual(Object.keys(body), ["p_friendship_id"]);
      const row = rows.get(body.p_friendship_id);
      if (!participates(row, actor) || row.status !== "accepted") return deny();
      if (removeResult === true) rows.delete(body.p_friendship_id);
      return send(removeResult);
    }
    assert.fail(`Unexpected request to ${url.pathname}`);
  });

  const auth = getAuthService();
  const login = (index) =>
    auth.signIn(fixtureUsers[index].email, "fixture-password");
  await login(0);
  const serviceA = getFriendshipService({ expectedUserId: a });
  assert.deepEqual(await serviceA.searchUserByFriendCode(" hp-bbbbbbbb "), {
    userId: b,
    nickname: "Fixture",
  });
  await assert.rejects(serviceA.searchUserByFriendCode("HP-NOTFOUND"), {
    code: "FRIEND_CODE_NOT_FOUND",
  });
  await assert.rejects(serviceA.searchUserByFriendCode("HP-MISSING-RPC"), {
    code: "RPC_CONTRACT_REQUIRED",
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
  assert.deepEqual(await serviceA.listFriendDisplayNames(), [
    { userId: b, nickname: "Fixture B" },
  ]);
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
  const serviceB = getFriendshipService({ expectedUserId: b });
  await assert.rejects(serviceB.sendFriendRequest(a), {
    code: "DUPLICATE_REQUEST",
  });
  const inbox = await serviceB.listFriendRequests();
  const namesB = new Map(
    (await serviceB.listFriendDisplayNames()).map(({ userId, nickname }) => [
      userId,
      nickname,
    ]),
  );
  assert.deepEqual(
    namesB,
    new Map([
      [c, null],
      [a, "Fixture A"],
    ]),
  );
  assert.equal(inbox.incoming[0].counterpartId, a);
  assert.deepEqual(inbox.outgoing, []);
  rpcDenied = true;
  await assert.rejects(serviceB.respondFriendRequest(invite.id, "accept"), {
    code: "FORBIDDEN",
  });
  rpcDenied = false;
  invalidResponse = true;
  await assert.rejects(serviceB.respondFriendRequest(invite.id, "accept"), {
    code: "INVALID_RESPONSE",
  });
  invalidResponse = false;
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
  assert.equal(
    (await serviceB.listFriendDisplayNames()).some((row) => row.userId === a),
    true,
  );
  removeResult = false;
  await assert.rejects(serviceB.removeFriend(invite.id), { code: "CONFLICT" });
  removeResult = "true";
  await assert.rejects(serviceB.removeFriend(invite.id), {
    code: "INVALID_RESPONSE",
  });
  removeResult = true;
  assert.equal(await serviceB.removeFriend(invite.id), true);
  assert.equal(
    (await serviceB.listFriends()).some(({ id }) => id === invite.id),
    false,
  );
  const reverse = await serviceB.sendFriendRequest(a);
  await auth.signOut();
  await login(0);
  assert.equal(
    (await serviceA.respondFriendRequest(reverse.id, "reject")).status,
    "declined",
  );
  assert.deepEqual(await serviceA.listFriendRequests(), {
    incoming: [],
    outgoing: [],
  });
  assert.deepEqual(await serviceA.listFriendDisplayNames(), []);
  const reopened = await serviceA.sendFriendRequest(b);
  assert.notEqual(reopened.id, reverse.id);
  assert.equal(reopened.requesterId, a);
  assert.equal(reopened.recipientId, b);
  assert.equal(reopened.status, "pending");
  assert.equal(reopened.respondedAt, null);
  assert.deepEqual(await serviceA.listFriendDisplayNames(), [
    { userId: b, nickname: "Fixture B" },
  ]);
  await auth.signOut();
  await login(1);
  assert.equal((await serviceB.respondFriendRequest(reopened.id, "reject")).status, "declined");
  await auth.signOut();
  await login(0);
  const nextRound = await serviceA.sendFriendRequest(b);
  assert.notEqual(nextRound.id, reopened.id);
  await auth.signOut();
  await login(1);
  const beforeStale = rpcCount();
  for (const action of ["accept", "reject"]) {
    await assert.rejects(serviceB.respondFriendRequest(reopened.id, action), { code: "FORBIDDEN" });
  }
  assert.equal(rpcCount(), beforeStale);
  assert.ok((await serviceB.listFriendRequests()).incoming.some(({ id }) => id === nextRound.id));
  replacedDuringResponse = true;
  await assert.rejects(serviceB.respondFriendRequest(nextRound.id, "reject"), { code: "CONFLICT" });
  replacedDuringResponse = false;
  const [current] = (await serviceB.listFriendRequests()).incoming;
  assert.notEqual(current.id, nextRound.id);
  assert.equal((await serviceB.respondFriendRequest(current.id, "accept")).status, "accepted");
  await auth.signOut();
  assert.ok(!calls.some(({ path }) => path.includes("/profiles")));
});
