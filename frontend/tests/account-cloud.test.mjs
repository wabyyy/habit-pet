import test from "node:test";
import assert from "node:assert/strict";
import { createAccountCloudService } from "../src/services/account-cloud-service.js";
const user = {
  id: "11111111-1111-4111-8111-111111111111",
  user_metadata: { timezone: "UTC" },
};
function clientFor(profile, error = null) {
  const calls = [];
  let signal;
  const client = {
    calls,
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    rpc() {
      throw Error("No RPC expected during initialization");
    },
    from(table) {
      calls.push({ table });
      const q = {
        select(columns) {
          calls.push({ columns });
          return q;
        },
        eq(field, value) {
          calls.push({ field, value });
          return q;
        },
        maybeSingle() {
          return q;
        },
        abortSignal(s) {
          signal = s;
          return Promise.resolve({ data: profile, error });
        },
      };
      return q;
    },
  };
  return { client, getSignal: () => signal };
}
test("cloud workspace reads the owner's database timezone and never supplies local fallback/reset", async () => {
  const f = clientFor({
    id: user.id,
    nickname: "資料庫暱稱",
    timezone: "Asia/Tokyo",
  });
  const s = await createAccountCloudService(user, { client: f.client });
  assert.equal(s.mode, "supabase");
  assert.equal(s.timezone, "Asia/Tokyo");
  assert.equal(s.accountNickname, "資料庫暱稱");
  assert.equal(s.activityReady, true);
  assert.equal(s.resetDemoData, undefined);
  assert.equal(s.storageKey, undefined);
  assert.ok(
    f.client.calls.some((c) => c.field === "id" && c.value === user.id),
  );
  assert.equal(f.getSignal().aborted, false);
  s.dispose();
  assert.equal(f.getSignal().aborted, true);
});
test("missing, wrong-owner, invalid timezone or failed profiles cannot silently become a local draft", async () => {
  for (const profile of [
    null,
    { id: "another-user", timezone: "UTC" },
    { id: user.id, timezone: "Invalid/Timezone" },
  ]) {
    const f = clientFor(profile);
    await assert.rejects(
      createAccountCloudService(user, { client: f.client }),
      (e) => e.code === "CLOUD_PROFILE_ERROR",
    );
    assert.equal(f.getSignal().aborted, true);
  }
  const f = clientFor(null, { message: "private SQL diagnostic" });
  await assert.rejects(
    createAccountCloudService(user, { client: f.client }),
    (e) => e.code === "CLOUD_PROFILE_ERROR" && !e.message.includes("SQL"),
  );
});
