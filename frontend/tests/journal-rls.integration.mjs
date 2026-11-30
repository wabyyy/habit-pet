import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

if (process.env.HABIT_PET_TEST_ENV) {
  process.loadEnvFile(process.env.HABIT_PET_TEST_ENV);
}

const tables = ["journals", "habits", "activity_logs"];
const fixture = JSON.parse(process.env.HABIT_PET_RLS_FIXTURES || "{}");
const mode = process.env.HABIT_PET_RLS_MODE || "fixtures";
assert.ok(["fixtures", "readonly"].includes(mode), "Invalid RLS test mode");
if (mode === "fixtures") {
  for (const table of tables) {
    const ids = fixture[table];
    assert.ok(
      Array.isArray(ids) &&
        ids.length === 2 &&
        ids.every((id) => typeof id === "string" && /^[a-z0-9-]+$/i.test(id)) &&
        ids[0] !== ids[1],
      `Provide two distinct fixture IDs for ${table}, ordered A then B`,
    );
  }
}

const clients = [];
async function login(email, password) {
  const client = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  assert.ok(!error && data.user, "Test account sign-in failed");
  clients.push(client);
  return { client, id: data.user.id };
}
after(async () => {
  await Promise.all(
    clients.map((client) => client.auth.signOut({ scope: "local" })),
  );
});
const accounts = [
  await login(process.env.TEST_EMAIL, process.env.TEST_PASSWORD),
  await login(process.env.RLS_TEST_EMAIL, process.env.RLS_TEST_PASSWORD),
];
assert.notEqual(
  accounts[0].id,
  accounts[1].id,
  "Two distinct accounts are required",
);

for (const table of tables) {
  test(`${table}: no rows owned by the other test account are visible`, async () => {
    for (const [index, actor] of accounts.entries()) {
      const other = accounts[1 - index];
      const result = await actor.client
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq("user_id", other.id);
      assert.ok(
        !result.error || result.error.code === "42501",
        "Unexpected read failure",
      );
      if (!result.error) assert.equal(result.count, 0);
    }
  });

  test(
    `${table}: existing fixtures stay isolated in both directions`,
    { skip: mode === "readonly" && "requires two seeded fixtures" },
    async (t) => {
      const ids = fixture[table];
      const ownReads = [];
      for (const [index, actor] of accounts.entries()) {
        const result = await actor.client
          .from(table)
          .select("id", { count: "exact", head: true })
          .eq("id", ids[index])
          .eq("user_id", actor.id);
        assert.ok(
          !result.error || result.error.code === "42501",
          "Unexpected owner read failure",
        );
        ownReads.push(result.error ? 0 : result.count);
        const cross = await actor.client
          .from(table)
          .select("id", { count: "exact", head: true })
          .eq("id", ids[1 - index]);
        assert.ok(
          !cross.error || cross.error.code === "42501",
          "Unexpected cross-account read failure",
        );
        if (!cross.error) assert.equal(cross.count, 0);
      }
      if (table === "activity_logs" && ownReads.every((count) => count === 0)) {
        t.skip(
          "owner reads also denied; verify fixture existence and denial in the administrative SQL test",
        );
        return;
      }
      assert.deepEqual(
        ownReads,
        [1, 1],
        "Both owners must see their seeded fixtures",
      );
    },
  );
}
