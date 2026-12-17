import test from "node:test";
import assert from "node:assert/strict";
import { createHabitStatsService } from "../src/services/habit-stats-service.js";
const owner = "11111111-1111-4111-8111-111111111111";
const response = {
  today: "2026-12-10",
  completedDays: 9,
  habits: [
    {
      habitId: "7",
      currentStreak: 3,
      longestStreak: 6,
      completedDays: 8,
      totalQuantity: 315.5,
      unitId: "min",
      unitLabel: "分鐘",
    },
  ],
};
function fixture() {
  const calls = [];
  const client = {
    auth: {
      getUser: async () => ({ data: { user: { id: owner } }, error: null }),
    },
    rpc(name, args) {
      calls.push({ name, args });
      return {
        abortSignal: async () => ({
          data: structuredClone(response),
          error: null,
        }),
      };
    },
  };
  return { client, calls };
}
test("habit totals and scheduled-day streaks use C's server values, including decimal quantities", async () => {
  const f = fixture();
  const list = createHabitStatsService(f.client, {
    expectedUserId: owner,
    signal: new AbortController().signal,
  });
  assert.deepEqual(await list(), response);
  assert.deepEqual(f.calls, [{ name: "list_habit_stats", args: {} }]);
});
test("a changed account cannot read the old workspace's habit statistics", async () => {
  const f = fixture();
  f.client.auth.getUser = async () => ({
    data: { user: { id: "another" } },
    error: null,
  });
  await assert.rejects(
    createHabitStatsService(f.client, { expectedUserId: owner })(),
    (e) => e.code === "UNAUTHENTICATED",
  );
  assert.equal(f.calls.length, 0);
});
test("late statistics responses are ignored after disposal", async () => {
  const f = fixture(),
    controller = new AbortController();
  let release;
  f.client.rpc = () => ({
    abortSignal: () => new Promise((resolve) => (release = resolve)),
  });
  const pending = createHabitStatsService(f.client, {
    expectedUserId: owner,
    signal: controller.signal,
  })();
  await new Promise((resolve) => setTimeout(resolve, 0));
  controller.abort();
  release({ data: response, error: null });
  await assert.rejects(pending, (e) => e.code === "UNAUTHENTICATED");
});
test("malformed statistics do not become zero or silently merge different habits", async () => {
  const f = fixture();
  f.client.rpc = () =>
    Promise.resolve({
      data: { ...response, habits: [response.habits[0], response.habits[0]] },
      error: null,
    });
  await assert.rejects(
    createHabitStatsService(f.client, { expectedUserId: owner })(),
    (e) => e.code === "CLOUD_ERROR",
  );
});

test("missing numbers, impossible totals and invalid dates require a retry instead of showing zero", async () => {
  for (const patch of [
    { currentStreak: null },
    { totalQuantity: "" },
    { completedDays: false },
    { currentStreak: 7 },
    { longestStreak: 9 },
  ]) {
    const f = fixture();
    f.client.rpc = () =>
      Promise.resolve({
        data: { ...response, habits: [{ ...response.habits[0], ...patch }] },
        error: null,
      });
    await assert.rejects(
      createHabitStatsService(f.client, { expectedUserId: owner })(),
      (e) => e.code === "CLOUD_ERROR",
    );
  }
  const f = fixture();
  f.client.rpc = () =>
    Promise.resolve({
      data: { ...response, today: "2026-02-30" },
      error: null,
    });
  await assert.rejects(
    createHabitStatsService(f.client, { expectedUserId: owner })(),
    (e) => e.code === "CLOUD_ERROR",
  );
});

test("statistics from the previous account day cannot be displayed as today's totals", async () => {
  const f = fixture();
  const list = createHabitStatsService(f.client, {
    expectedUserId: owner,
    timezone: "Asia/Taipei",
    now: () => new Date("2026-12-10T16:00:00Z"),
    signal: new AbortController().signal,
  });
  await assert.rejects(list(), (e) => e.code === "CLOUD_ERROR");
});
