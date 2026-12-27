import test from "node:test";
import assert from "node:assert/strict";
import { createDailyCompletionService } from "../src/services/daily-completion-service.js";
import { shiftDate } from "../src/domain/habits.js";
const owner = "11111111-1111-4111-8111-111111111111",
  today = "2026-12-10";
const habit = {
  id: "1",
  createdOn: "2026-12-01",
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  goal: { type: "check" },
  progressUnitId: "count",
  todayProgress: { date: today, isCompleted: true },
};
const row = (date, id) => ({
  habit_id: "1",
  id: String(id),
  habit_date: date,
  goal_type: "check",
  habits: { user_id: owner, is_active: true },
  quantity: 1,
  units: { code: "count" },
});
function fixture({
  rows = Array.from({ length: 6 }, (_, i) =>
    row(shiftDate(today, -i - 1), i + 1),
  ),
  cap = 500,
} = {}) {
  const state = {
    rows,
    cap,
    calls: [],
    user: owner,
    fail: false,
    gate: null,
    habits: [structuredClone(habit)],
  };
  const client = {
    auth: {
      getUser: async () => ({
        data: { user: { id: state.user } },
        error: null,
      }),
    },
    from(table) {
      const call = { table, filters: {}, orders: [] };
      state.calls.push(call);
      const q = {
        select(columns, options) {
          Object.assign(call, { columns, options });
          return q;
        },
        eq(k, v) {
          call.filters[k] = v;
          return q;
        },
        gte(k, v) {
          call.start = v;
          return q;
        },
        lte(k, v) {
          call.end = v;
          return q;
        },
        order(k) {
          call.orders.push(k);
          return q;
        },
        range(start, end) {
          call.offset = start;
          call.last = end;
          return q;
        },
        abortSignal(signal) {
          call.signal = signal;
          return q;
        },
        async then(resolve, reject) {
          try {
            await state.gate;
            const data = state.rows.filter(
              (r) => r.habit_date >= call.start && r.habit_date <= call.end,
            );
            resolve({
              data: data.slice(
                call.offset,
                Math.min(call.last + 1, call.offset + state.cap),
              ),
              count: data.length,
              error: state.fail ? { code: "42501" } : null,
            });
          } catch (e) {
            reject(e);
          }
        },
      };
      return q;
    },
  };
  const controller = new AbortController();
  const get = createDailyCompletionService(client, {
    expectedUserId: owner,
    signal: controller.signal,
    timezone: "Asia/Taipei",
    now: () => new Date("2026-12-10T09:00Z"),
    listHabits: async () => state.habits,
  });
  return { state, client, get, controller };
}
test("reads owned activity logs for active habits, uses C today progress and returns actual 6→7", async () => {
  const f = fixture(),
    result = await f.get();
  assert.equal(result.streak, 7);
  assert.equal(result.previousStreak, 6);
  const call = f.state.calls[0];
  assert.equal(call.table, "activity_logs");
  assert.equal(
    call.columns,
    "id,habit_id,habit_date,goal_type,quantity,units!inner(code),habits!inner(user_id,is_active)",
  );
  assert.equal(call.filters.user_id, owner);
  assert.equal(call.filters["habits.user_id"], owner);
  assert.equal(call.filters["habits.is_active"], true);
  assert.deepEqual(call.orders, ["id"]);
  assert.equal(call.options.count, "exact");
});
test("sums same-day activity rows only for the current unit and goal type", async () => {
  const activity = (id, quantity, code = "min") => ({
    ...row("2026-12-09", id),
    quantity,
    goal_type: "quantity",
    units: { code },
  });
  const f = fixture({
    rows: [
      activity(1, 4),
      activity(2, 6),
      activity(3, 10, "page"),
      { ...activity(4, 10), goal_type: "check" },
    ],
  });
  f.state.habits[0].progressUnitId = "min";
  f.state.habits[0].goal = { type: "quantity", target: 10, unitId: "min" };
  assert.equal((await f.get()).streak, 2);
  f.state.rows[1].quantity = 5;
  assert.equal((await f.get()).streak, 1);
});
test("pagination respects exact row counts even when a project caps pages below 500", async () => {
  const f = fixture({
    rows: Array.from({ length: 501 }, (_, i) => row("2026-12-09", i + 1)),
    cap: 100,
  });
  assert.equal((await f.get()).streak, 2);
  assert.equal(f.state.calls.length, 6);
  assert.equal(f.state.calls[5].offset, 500);
});
test("long streaks read additional 31-day windows without truncating at a week/month", async () => {
  const f = fixture({
    rows: Array.from({ length: 65 }, (_, i) =>
      row(shiftDate(today, -i - 1), i + 1),
    ),
  });
  f.state.habits[0].createdOn = "2026-09-01";
  assert.equal((await f.get()).streak, 66);
  assert.equal(f.state.calls.length, 3);
});
test("read failures and malformed/other-owner history never fabricate a streak", async () => {
  for (const mode of ["failed", "owner", "unit"]) {
    const f = fixture();
    if (mode === "failed") f.state.fail = true;
    if (mode === "owner") f.state.rows[0].habits.user_id = "another";
    if (mode === "unit") f.state.rows[0].units = null;
    await assert.rejects(f.get(), (e) => e.code === "COMPLETION_UNAVAILABLE");
  }
});
test("changed accounts and aborted late reads cannot update the old account", async () => {
  const f = fixture();
  f.state.user = "another";
  await assert.rejects(f.get(), (e) => e.code === "UNAUTHENTICATED");
  assert.equal(f.state.calls.length, 0);
  const late = fixture();
  let release;
  late.state.gate = new Promise((r) => (release = r));
  const pending = late.get();
  await new Promise((r) => setTimeout(r, 0));
  late.controller.abort();
  release();
  await assert.rejects(pending, (e) => e.code === "UNAUTHENTICATED");
});
test("a new account with no habits needs no history read or invented achievement", async () => {
  const f = fixture();
  f.state.habits = [];
  assert.equal((await f.get()).allCompleted, false);
  assert.equal(f.state.calls.length, 0);
});
