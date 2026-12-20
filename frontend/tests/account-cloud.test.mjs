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

function rewardClient() {
  const f = clientFor({
    id: user.id,
    nickname: "小葉",
    timezone: "Asia/Taipei",
  });
  const original = f.client.from;
  const state = { data: null, gate: null, filters: [] };
  f.client.from = (table) => {
    if (table !== "food_transactions") return original(table);
    const q = {
      select(columns) {
        assert.equal(columns, "amount_delta");
        return q;
      },
      eq(field, value) {
        state.filters.push([field, value]);
        return q;
      },
      maybeSingle() {
        return q;
      },
      async abortSignal() {
        await state.gate;
        return { data: state.data, error: null };
      },
    };
    return q;
  };
  return { ...f, state };
}
test("reward notices read the owner's real credited amount, never fabricate missing or invalid awards", async () => {
  const f = rewardClient();
  const service = await createAccountCloudService(user, { client: f.client });
  assert.equal(await service.getHabitReward("7", "2026-12-10"), null);
  assert.deepEqual(f.state.filters, [
    ["user_id", user.id],
    ["habit_id", "7"],
    ["habit_date", "2026-12-10"],
    ["reason", "habit_reward"],
  ]);
  f.state.data = { amount_delta: 13 };
  assert.equal(await service.getHabitReward("7", "2026-12-10"), 13);
  f.state.data = { amount_delta: null };
  await assert.rejects(
    service.getHabitReward("7", "2026-12-10"),
    (e) => e.code === "CLOUD_ERROR",
  );
  service.dispose();
});
test("an award response arriving after logout cannot reopen a reward notice", async () => {
  const f = rewardClient();
  const service = await createAccountCloudService(user, { client: f.client });
  let release;
  f.state.gate = new Promise((r) => {
    release = r;
  });
  f.state.data = { amount_delta: 13 };
  const pending = service.getHabitReward("7", "2026-12-10");
  await new Promise((r) => setTimeout(r, 0));
  service.dispose();
  release();
  await assert.rejects(pending, (e) => e.code === "UNAUTHENTICATED");
});

test("reward balance uses the same overview as the pet page and discards an account change", async () => {
  const f = rewardClient();
  let switchAccount = false;
  f.client.rpc = (name, args) => {
    assert.equal(name, "get_pet_overview");
    assert.deepEqual(args, {});
    return {
      async abortSignal(signal) {
        assert.equal(signal, f.getSignal());
        if (switchAccount)
          f.client.auth.getUser = async () => ({
            data: { user: { id: "other" } },
          });
        return {
          data: {
            foodBalance: 16,
            rules: {
              rewardFood: 7,
              feedCost: 17,
              feedExperience: 5,
              experiencePerLevel: 80,
              youngLevel: 3,
              adultLevel: 5,
            },
            pets: [],
            petTypes: [],
          },
          error: null,
        };
      },
    };
  };
  const service = await createAccountCloudService(user, f);
  assert.deepEqual(await service.getFeedingStatus(), {
    foodBalance: 16,
    feedCost: 17,
  });
  switchAccount = true;
  await assert.rejects(
    service.getFeedingStatus(),
    (e) => e.code === "UNAUTHENTICATED",
  );
  service.dispose();
});
