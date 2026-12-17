import test from "node:test";
import assert from "node:assert/strict";
import {
  completionStatus,
  historyCompletionStatus,
  indexCompletionActivities,
  summarizeDailyCompletion,
} from "../src/domain/daily-completion.js";
import { shiftDate } from "../src/domain/habits.js";
import { createCelebrationReceipt } from "../src/components/daily-completion-receipt.js";

const today = "2026-12-10";
const habit = (id = "1", changes = {}) => ({
  id,
  createdOn: "2026-12-01",
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  goal: { type: "check" },
  todayProgress: { date: today, isCompleted: true },
  ...changes,
});
const activity = (habitId, habitDate, changes = {}) => ({
  id: `${habitId}:${habitDate}`,
  habitId,
  habitDate,
  quantity: 1,
  goalType: "check",
  unitId: "count",
  ...changes,
});
async function summary(habits, activities, date = today) {
  const index = indexCompletionActivities(habits, activities);
  return summarizeDailyCompletion(habits, date, async (day) =>
    historyCompletionStatus(habits, index, day),
  );
}
test("first real all-complete day is 0→1; six preceding complete days become 6→7", async () => {
  const habits = [habit(), habit("2")];
  assert.equal((await summary(habits, [])).streak, 1);
  const rows = Array.from({ length: 6 }, (_, i) =>
    shiftDate(today, -i - 1),
  ).flatMap((day) => habits.map((h) => activity(h.id, day)));
  assert.equal((await summary(habits, rows)).previousStreak, 6);
  assert.equal((await summary(habits, rows)).streak, 7);
});
test("one unfinished scheduled habit breaks the combined streak, even when another habit has a long streak", async () => {
  const result = await summary(
    [habit(), habit("2")],
    [activity("1", "2026-12-09")],
  );
  assert.equal(result.streak, 1);
});
test("rest days neither add days nor break the streak; creation dates apply to each habit", async () => {
  const weekdays = [1, 2, 3, 4, 5];
  const rows = ["2026-12-09", "2026-12-08", "2026-12-07", "2026-12-04"].map(
    (day) => activity("1", day),
  );
  const result = await summary(
    [habit("1", { weekdays }), habit("2", { createdOn: today })],
    rows,
  );
  assert.equal(result.streak, 5);
});
test("zero habits, a partial day, and unknown progress never become a false success", async () => {
  assert.equal(completionStatus([], today).allCompleted, false);
  assert.equal(
    (
      await summary(
        [habit("1", { todayProgress: { date: today, isCompleted: false } })],
        [],
      )
    ).streak,
    0,
  );
  await assert.rejects(
    summary([habit("1", { todayProgress: null })], []),
    (e) => e.code === "COMPLETION_UNAVAILABLE",
  );
});
test("decimal quantities use integer hundredths and ignore historical goal/unit mismatches", () => {
  const h = habit("1", {
    goal: { type: "quantity", unitId: "page", target: 0.8 },
  });
  const rows = [
    activity("1", today, {
      id: "a",
      goalType: "quantity",
      unitId: "page",
      quantity: 0.7,
    }),
    activity("1", today, {
      id: "b",
      goalType: "quantity",
      unitId: "page",
      quantity: 0.1,
    }),
  ];
  assert.equal(
    historyCompletionStatus([h], indexCompletionActivities([h], rows), today)
      .allCompleted,
    true,
  );
  const wrong = rows.map((row) => ({ ...row, unitId: "min" }));
  assert.equal(
    historyCompletionStatus([h], indexCompletionActivities([h], wrong), today)
      .allCompleted,
    false,
  );
});
test("a shared activity can complete two linked habits; duplicate links do not add quantity twice", () => {
  const habits = [habit(), habit("2")];
  const rows = [
    activity("1", today, { id: "7" }),
    activity("2", today, { id: "7" }),
  ];
  assert.equal(
    historyCompletionStatus(
      habits,
      indexCompletionActivities(habits, [...rows, ...rows]),
      today,
    ).completed,
    2,
  );
});
test("unknown history does not become an invented 0→1 streak", async () => {
  await assert.rejects(
    summarizeDailyCompletion([habit()], today, async () => {
      throw Error("offline");
    }),
    /offline/,
  );
  assert.throws(() =>
    indexCompletionActivities(
      [habit()],
      [activity("1", today, { quantity: NaN })],
    ),
  );
});
test("celebration receipt is per account/device/date, survives refresh, and stores no habit content", () => {
  const data = new Map(),
    storage = {
      getItem: (k) => data.get(k),
      setItem: (k, v) => data.set(k, v),
      removeItem: (k) => data.delete(k),
    };
  const first = createCelebrationReceipt("account-a", storage);
  assert.equal(first.claim(today), true);
  assert.equal(first.claim(today), false);
  assert.equal(
    createCelebrationReceipt("account-a", storage).claim(today),
    false,
  );
  assert.equal(
    createCelebrationReceipt("account-b", storage).claim(today),
    true,
  );
  assert.equal(first.claim("2026-12-11"), true);
  assert.deepEqual([...data.values()].sort(), [today, "2026-12-11"].sort());
});
test("blocked storage retains in-memory deduplication without blocking completion", () => {
  const receipt = createCelebrationReceipt("a", {
    getItem() {
      throw Error("denied");
    },
  });
  assert.equal(receipt.claim(today), true);
  assert.equal(receipt.claim(today), false);
});
