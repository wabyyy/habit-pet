import assert from "node:assert/strict";
import test from "node:test";
import { getAuthService } from "../src/services/auth-service.js";
import { getJournalService } from "../src/services/journal-service.js";
import { fixtureSession, fixtureUsers } from "./browser/auth-fixture.mjs";

test("A/B login supplies the current session to journal create, read and update", async (t) => {
  const sessions = fixtureUsers.map((_, index) => fixtureSession(index));
  const requests = [];
  const rows = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const request = new Request(input, options);
    const url = new URL(request.url);
    const token = request.headers.get("authorization")?.replace("Bearer ", "");
    const session = sessions.find((item) => item.access_token === token);
    const body = request.body ? await request.json() : undefined;

    switch (url.pathname) {
      case "/auth/v1/token":
        return Response.json(
          sessions.find((item) => item.user.email === body.email),
        );
      case "/auth/v1/user":
        return session
          ? Response.json(session.user)
          : Response.json({ message: "No fixture session" }, { status: 401 });
      case "/auth/v1/logout":
        return new Response(null, { status: 204 });
      case "/rest/v1/journals": {
        assert.ok(session, "journal request must carry the A/B login token");
        const owner = session.user.id;
        requests.push({ method: request.method, owner });
        if (request.method === "POST") {
          assert.equal(body.user_id, owner);
          const row = { id: rows.length + 1, ...body };
          rows.push(row);
          return Response.json(row, { status: 201 });
        }
        assert.equal(url.searchParams.get("user_id"), `eq.${owner}`);
        const owned = rows.filter((row) => row.user_id === owner);
        if (request.method === "GET") return Response.json(owned);
        assert.equal(request.method, "PATCH");
        assert.equal(Object.hasOwn(body, "user_id"), false);
        const id = url.searchParams.get("id");
        const row = owned.find((item) => id === `eq.${item.id}`);
        return Response.json(row ? [Object.assign(row, body)] : []);
      }
      default:
        throw new Error(`Unexpected fixture request: ${url.pathname}`);
    }
  });

  const auth = getAuthService();
  const journals = getJournalService();
  const input = { entryDate: "2026-12-03", mood: "平靜", content: "測試日記" };
  await auth.signIn(fixtureUsers[0].email, "fixture-password");
  const first = await journals.createJournal(input);
  assert.deepEqual(await journals.listJournals(), [first]);
  assert.equal(
    (await journals.updateJournal(first.id, { ...input, mood: "愉快" })).mood,
    "愉快",
  );
  await auth.signOut();
  await assert.rejects(journals.listJournals(), { code: "UNAUTHENTICATED" });

  await auth.signIn(fixtureUsers[1].email, "fixture-password");
  assert.deepEqual(await journals.listJournals(), []);
  const second = await journals.createJournal(input);
  assert.deepEqual(await journals.listJournals(), [second]);
  await auth.signOut();

  const [a, b] = fixtureUsers;
  assert.deepEqual(requests, [
    { method: "POST", owner: a.id },
    { method: "GET", owner: a.id },
    { method: "PATCH", owner: a.id },
    { method: "GET", owner: b.id },
    { method: "POST", owner: b.id },
    { method: "GET", owner: b.id },
  ]);
});
