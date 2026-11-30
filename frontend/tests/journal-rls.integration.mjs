import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseJournalService } from "../src/services/journal-service.js";

if (process.env.HABIT_PET_TEST_ENV) {
  process.loadEnvFile(process.env.HABIT_PET_TEST_ENV);
}

const required = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "TEST_EMAIL",
  "TEST_PASSWORD",
  "RLS_TEST_EMAIL",
  "RLS_TEST_PASSWORD",
];
for (const name of required) {
  if (!process.env[name])
    throw new Error(`Missing integration-test env: ${name}`);
}

function newClient() {
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

async function login(client, email, password) {
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data.user;
}

const a = newClient();
const b = newClient();
const userA = await login(a, process.env.TEST_EMAIL, process.env.TEST_PASSWORD);
const userB = await login(
  b,
  process.env.RLS_TEST_EMAIL,
  process.env.RLS_TEST_PASSWORD,
);
const cleanup = [];

after(async () => {
  for (const [client, id] of cleanup) {
    await client.from("journals").delete().eq("id", id);
  }
  await Promise.all([a.auth.signOut(), b.auth.signOut()]);
});

test("journals support owner create, read and update", async () => {
  const service = createSupabaseJournalService(a);
  const created = await service.createJournal({
    entryDate: "2099-11-30",
    mood: "integration-test",
    content: "D journal RLS fixture A",
  });
  cleanup.push([a, created.id]);
  assert.ok(
    (await service.listJournals()).some((row) => row.id === created.id),
  );
  const updated = await service.updateJournal(created.id, {
    entryDate: "2099-12-01",
    mood: "verified",
    content: "D journal RLS fixture A updated",
  });
  assert.equal(updated.content, "D journal RLS fixture A updated");
});

test("two accounts cannot read or update each other's journals", async () => {
  const serviceA = createSupabaseJournalService(a);
  const serviceB = createSupabaseJournalService(b);
  const [journalA, journalB] = await Promise.all([
    serviceA.createJournal({
      entryDate: "2099-12-02",
      mood: "account-a",
      content: "D isolation fixture A",
    }),
    serviceB.createJournal({
      entryDate: "2099-12-03",
      mood: "account-b",
      content: "D isolation fixture B",
    }),
  ]);
  cleanup.push([a, journalA.id], [b, journalB.id]);

  const [aSeesB, bSeesA] = await Promise.all([
    a.from("journals").select("id").eq("id", journalB.id),
    b.from("journals").select("id").eq("id", journalA.id),
  ]);
  assert.ifError(aSeesB.error);
  assert.ifError(bSeesA.error);
  assert.deepEqual(aSeesB.data, []);
  assert.deepEqual(bSeesA.data, []);

  await assert.rejects(
    () =>
      serviceA.updateJournal(journalB.id, {
        entryDate: "2099-12-04",
        mood: "tampered",
        content: "must not be written",
      }),
    (error) => error.code === "NOT_FOUND",
  );
  const ownerCheck = await b
    .from("journals")
    .select("content")
    .eq("id", journalB.id)
    .single();
  assert.ifError(ownerCheck.error);
  assert.equal(ownerCheck.data.content, "D isolation fixture B");
});

for (const table of ["habits", "activity_logs"]) {
  test(`${table} never exposes the other test account`, async () => {
    const [visibleA, visibleB, aSeesB, bSeesA] = await Promise.all([
      a.from(table).select("user_id"),
      b.from(table).select("user_id"),
      a.from(table).select("user_id").eq("user_id", userB.id),
      b.from(table).select("user_id").eq("user_id", userA.id),
    ]);
    for (const result of [visibleA, visibleB, aSeesB, bSeesA]) {
      assert.ifError(result.error);
    }
    assert.ok(visibleA.data.every((row) => row.user_id === userA.id));
    assert.ok(visibleB.data.every((row) => row.user_id === userB.id));
    assert.deepEqual(aSeesB.data, []);
    assert.deepEqual(bSeesA.data, []);
  });
}
