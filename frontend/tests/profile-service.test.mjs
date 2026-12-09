import assert from "node:assert/strict";
import test from "node:test";
import { getAuthService } from "../src/services/auth-service.js";
import { fixtureSession, fixtureUsers } from "./browser/auth-fixture.mjs";

test("profiles use verified session ownership and reject stale forms or failed writes", async (t) => {
  const sessions = fixtureUsers.map((_, index) => fixtureSession(index));
  const profiles = fixtureUsers.map(({ id, nickname }, index) => ({
    id,
    nickname,
    timezone: "Asia/Taipei",
    friend_code: `HP-FIXTURE${index}`,
  }));
  const requests = [];
  let rejectUpdate = false;
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const request = new Request(input, options);
    const url = new URL(request.url);
    const token = request.headers.get("authorization");
    const index = sessions.findIndex(
      (session) => token === `Bearer ${session.access_token}`,
    );
    const send = (body, status = 200) => Response.json(body, { status });
    if (url.pathname === "/auth/v1/token") {
      const { email } = await request.json();
      return send(sessions.find((session) => session.user.email === email));
    }
    if (url.pathname === "/auth/v1/logout")
      return new Response(null, { status: 204 });
    if (url.pathname === "/auth/v1/user" && request.method === "GET") {
      return index >= 0
        ? send(sessions[index].user)
        : send({ message: "No session" }, 401);
    }
    assert.equal(url.pathname, "/rest/v1/profiles");
    assert.ok(
      index >= 0,
      "profile requests must use the current user's session",
    );
    const profile = profiles[index];
    assert.equal(url.searchParams.get("id"), `eq.${profile.id}`);
    assert.equal(
      url.searchParams.get("select"),
      "id,nickname,friend_code,timezone",
    );
    requests.push(request.method);
    if (request.method === "GET") return send(profile);
    assert.equal(request.method, "PATCH");
    const body = await request.json();
    assert.deepEqual(Object.keys(body).sort(), ["nickname", "timezone"]);
    if (rejectUpdate)
      return send({ code: "42501", message: "Denied by RLS fixture" }, 403);
    return send(Object.assign(profile, body));
  });

  const service = getAuthService();
  await assert.rejects(service.getProfile(), {
    name: "AuthSessionMissingError",
  });
  await service.signIn(fixtureUsers[0].email, "fixture-password");
  assert.deepEqual(await service.getProfile(), {
    ...profiles[0],
    email: fixtureUsers[0].email,
  });
  const draft = {
    nickname: "測試甲",
    timezone: "Asia/Tokyo",
    friend_code: "ignored",
  };
  rejectUpdate = true;
  await assert.rejects(service.updateProfile(draft), { code: "42501" });
  assert.equal(profiles[0].nickname, fixtureUsers[0].nickname);
  rejectUpdate = false;
  const updated = await service.updateProfile(draft);
  assert.equal(updated.nickname, draft.nickname);
  assert.equal(updated.friend_code, "HP-FIXTURE0");
  assert.equal((await getAuthService().getProfile()).timezone, draft.timezone);
  await service.signOut();
  await service.signIn(fixtureUsers[1].email, "fixture-password");
  await assert.rejects(
    service.updateProfile(draft, { expectedId: fixtureUsers[0].id }),
    { code: "PROFILE_SESSION_CHANGED" },
  );
  assert.equal((await service.getProfile()).nickname, fixtureUsers[1].nickname);
  await service.signOut();
  await assert.rejects(service.updateProfile(draft), {
    name: "AuthSessionMissingError",
  });
  assert.deepEqual(requests, ["GET", "PATCH", "PATCH", "GET", "GET"]);
});
