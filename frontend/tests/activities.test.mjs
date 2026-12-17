import test from "node:test";
import assert from "node:assert/strict";
import { createLocalHabitService } from "../src/services/local-habit-service.js";
import { instantFromWall, wallTime } from "../src/domain/activities.js";
import { activityTimeline } from "../src/pages/activities-page.js";
import { createActivitiesPage } from "../src/pages/activities-page.js";
const key = "slow-days:a-week2:v1";
function setup(time = "2026-12-02T04:00:00Z") {
  const data = new Map();
  const storage = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  };
  let at = new Date(time);
  const options = { storage, now: () => new Date(at) };
  const service = createLocalHabitService(options);
  return {
    service,
    storage,
    options,
    advance: (iso) => {
      at = new Date(iso);
    },
  };
}
const readInput = (quantity, occurredAt = "2026-12-02T02:00:00Z") => ({
  habitId: "demo-read",
  quantity,
  occurredAt,
});

test("a timezone change keeps the original habit day and shows the actual full date without a false backfill label", () => {
  const html = activityTimeline(
    [
      {
        id: "1",
        habitId: "1",
        name: "午夜閱讀",
        iconId: "book",
        goalType: "quantity",
        quantity: 30,
        unitId: "min",
        unitLabel: "分鐘",
        habitDate: "2026-12-02",
        occurredAt: "2026-12-01T16:10:00Z",
        submittedAt: "2026-12-01T16:11:00Z",
      },
    ],
    "America/Los_Angeles",
  );
  assert.match(html, /2026 \/ 12 \/ 02/);
  assert.match(html, /歸屬日 2026-12-02/);
  assert.match(html, /2026\/12\/01\s+08:10/);
  assert.doesNotMatch(html, /class="backfill-tag"/);
});

test("an inactive habit filter survives an empty date and a read failure is not reported as zero records", () => {
  const state = {
    habits: [],
    activities: [],
    activityHabitId: "7",
    activityHabitName: "已停用的閱讀",
    date: "2026-12-01",
    activityError: Error("讀取失敗"),
  };
  const html = createActivitiesPage({
    state,
    timezone: "Asia/Taipei",
    activityReady: true,
  })();
  assert.match(html, /option value="7" selected>已停用的閱讀/);
  assert.match(html, /紀錄暫未讀到/);
  assert.doesNotMatch(html, /0 筆紀錄/);
});
test("25 + 35 reaches 60; retry preserves one record and both timestamps survive reload", async () => {
  const { service: s, options } = setup();
  const a = await s.recordActivity(readInput(25), { requestId: "first" });
  await s.recordActivity(readInput(25), { requestId: "first" });
  assert.equal(
    (await s.listHabits()).find((h) => h.id === "demo-read").todayProgress
      .isCompleted,
    false,
  );
  await s.recordActivity(readInput(35, "2026-12-02T03:00:00Z"), {
    requestId: "second",
  });
  const b = createLocalHabitService(options);
  const h = (await b.listHabits()).find((h) => h.id === "demo-read");
  assert.deepEqual(h.todayProgress, {
    date: "2026-12-02",
    value: 60,
    isCompleted: true,
  });
  const activities = await b.listActivities();
  assert.equal(activities.length, 2);
  assert.equal(activities[1].id, a.id);
  assert.equal(activities[1].occurredAt, "2026-12-02T02:00:00.000Z");
  assert.equal(activities[1].submittedAt, "2026-12-02T04:00:00.000Z");
});
test("check completion is once per habit per day, even across tabs and different requests", async () => {
  const { service: s, options } = setup();
  const input = {
    habitId: "demo-water",
    occurredAt: "2026-12-02T01:00:00Z",
    quantity: 999,
    user_id: "forged",
    submittedAt: "forged",
  };
  const a = await s.recordActivity(input);
  const b = await createLocalHabitService(options).recordActivity(input);
  assert.equal(a.id, b.id);
  assert.equal(a.quantity, 1);
  assert.ok(!("user_id" in a));
  assert.equal(a.submittedAt, "2026-12-02T04:00:00.000Z");
  assert.equal((await s.listActivities()).length, 1);
});
test("backfill belongs to occurrence day, not submission day; midnight starts with zero", async () => {
  const { service: s, advance } = setup("2026-12-01T15:58:00Z");
  await s.listHabits();
  advance("2026-12-01T16:05:00Z");
  await s.recordActivity(readInput(60, "2026-12-01T15:59:00Z"));
  assert.equal(
    (await s.listHabits()).find((h) => h.id === "demo-read").todayProgress
      .value,
    0,
  );
  assert.equal(
    (await s.listHabits({ date: "2026-12-01" })).find(
      (h) => h.id === "demo-read",
    ).todayProgress.isCompleted,
    true,
  );
  assert.equal((await s.listActivities({ date: "2026-12-01" })).length, 1);
  assert.equal((await s.listActivities({ date: "2026-12-02" })).length, 0);
});
test("timeline follows activity time despite reverse submission order; notes are escaped", async () => {
  const { service: s } = setup();
  await s.recordActivity({
    ...readInput(25, "2026-12-02T03:00:00Z"),
    notes: "<img src=x onerror=alert(1)>",
  });
  await s.recordActivity(readInput(35, "2026-12-02T01:00:00Z"));
  const rows = await s.listActivities();
  assert.equal(rows[0].quantity, 25);
  const html = activityTimeline(rows, "Asia/Taipei");
  assert.ok(html.includes("實際完成"));
  assert.ok(html.includes("送出時間"));
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes("<img src=x"));
});
test("quantity validation and future/non-scheduled dates never write", async () => {
  const { service: s, storage } = setup();
  const h = (await s.listHabits()).find((h) => h.id === "demo-read");
  const before = storage.getItem(key);
  for (const n of [0, -1, NaN, Infinity, 100001, 1.234])
    await assert.rejects(
      () => s.recordActivity(readInput(n)),
      (e) => e.code === "INVALID_QUANTITY",
    );
  await assert.rejects(
    () => s.recordActivity(readInput(1, "2026-12-03T02:00:00Z")),
    (e) => e.code === "FUTURE_ACTIVITY",
  );
  await assert.rejects(
    () => s.recordActivity(readInput(1, "2026-12-01T02:00:00Z")),
    (e) => e.code === "NOT_SCHEDULED",
  );
  await assert.rejects(
    () => s.recordActivity({ ...readInput(1), occurredAt: "2026-12-02T10:00" }),
    (e) => e.code === "INVALID_TIME",
  );
  assert.equal(storage.getItem(key), before);
  await s.updateHabit(h.id, { ...h, weekdays: [1] }, { expectedRevision: 1 });
  await assert.rejects(
    () => s.recordActivity(readInput(1)),
    (e) => e.code === "NOT_SCHEDULED",
  );
});
test("over-target and two-decimal values keep actual quantities without duplicate counts", async () => {
  const { service: s } = setup();
  await s.recordActivity(readInput(0.1));
  await s.recordActivity(readInput(0.2, "2026-12-02T02:01:00Z"));
  assert.equal(
    (await s.listHabits()).find((h) => h.id === "demo-read").todayProgress
      .value,
    0.3,
  );
  await s.recordActivity(readInput(70, "2026-12-02T04:00:00Z"));
  assert.equal(
    (await s.listHabits()).find((h) => h.id === "demo-read").todayProgress
      .value,
    70.3,
  );
});
test("v1 migration preserves habit IDs/settings and discards only fictional sample progress", async () => {
  const { service: s, storage, options } = setup();
  const habits = await s.listHabits();
  const old = {
    version: 1,
    revision: 3,
    habits,
    requests: [],
    sampleProgress: [
      {
        habitId: "demo-read",
        date: "2026-12-02",
        value: 25,
        goalType: "quantity",
        unitId: "minute",
      },
    ],
  };
  storage.setItem(key, JSON.stringify(old));
  const migrated = createLocalHabitService(options);
  assert.deepEqual(
    (await migrated.listHabits()).map((h) => h.id),
    habits.map((h) => h.id),
  );
  assert.equal(
    (await migrated.listHabits()).find((h) => h.id === "demo-read")
      .todayProgress.value,
    0,
  );
  assert.equal(JSON.parse(storage.getItem(key)).version, 2);
  assert.deepEqual(await migrated.listActivities(), []);
});
test("write failure leaves persisted activities and progress unchanged", async () => {
  const { service: s, storage } = setup();
  await s.listHabits();
  const before = storage.getItem(key);
  storage.setItem = () => {
    throw Error("quota");
  };
  await assert.rejects(
    () => s.recordActivity(readInput(25)),
    (e) => e.code === "STORAGE_UNAVAILABLE",
  );
  assert.equal(storage.getItem(key), before);
  assert.equal((await s.listActivities()).length, 0);
});
test("timezone conversion is independent of browser timezone and rejects invalid/DST-gap dates", () => {
  assert.equal(
    instantFromWall("2026-12-02T00:10", "Asia/Taipei"),
    "2026-12-01T16:10:00.000Z",
  );
  assert.equal(
    instantFromWall("2026-12-02T00:10", "UTC"),
    "2026-12-02T00:10:00.000Z",
  );
  assert.equal(
    wallTime(new Date("2026-12-01T16:10:00Z"), "Asia/Taipei"),
    "2026-12-02T00:10",
  );
  assert.throws(
    () => instantFromWall("2026-02-30T10:00"),
    (e) => e.code === "INVALID_TIME",
  );
  assert.throws(
    () => instantFromWall("2026-03-08T02:30", "America/New_York"),
    (e) => e.code === "INVALID_TIME",
  );
});

test("settings changed in another tab cannot silently turn a minute entry into pages", async () => {
  const { service: s, options } = setup();
  const h = (await s.listHabits()).find((h) => h.id === "demo-read");
  const other = createLocalHabitService(options);
  await other.updateHabit(
    h.id,
    { ...h, goal: { type: "quantity", target: 10, unitId: "page" } },
    { expectedRevision: 1 },
  );
  await assert.rejects(
    () => s.recordActivity(readInput(25), { expectedRevision: 1 }),
    (e) => e.code === "CONFLICT",
  );
  assert.equal((await s.listActivities()).length, 0);
});
test("reusing a successful request with altered contents reports a conflict", async () => {
  const { service: s } = setup();
  await s.recordActivity(readInput(25), { requestId: "retry" });
  await assert.rejects(
    () => s.recordActivity(readInput(35), { requestId: "retry" }),
    (e) => e.code === "REQUEST_CONFLICT",
  );
  assert.equal((await s.listActivities()).length, 1);
});

test("timeline sorts instants correctly when ISO offsets differ", async () => {
  const { sortActivities } = await import("../src/domain/activities.js");
  const rows = sortActivities([
    {
      id: "1",
      occurredAt: "2026-12-02T10:00:00+08:00",
      submittedAt: "2026-12-02T05:00:00Z",
    },
    {
      id: "2",
      occurredAt: "2026-12-02T03:00:00Z",
      submittedAt: "2026-12-02T05:00:00Z",
    },
  ]);
  assert.deepEqual(
    rows.map((a) => a.id),
    ["2", "1"],
  );
});

test("same completion time and partial overlap are rejected; adjacent sessions and identical submission times are allowed", async () => {
  const { service: s, storage } = setup();
  const first = readInput(25, "2026-12-01T20:05:00Z"); // 12/02 04:05
  await s.recordActivity(first, { requestId: "session-first" });
  const before = storage.getItem(key);
  for (const end of ["2026-12-01T20:05:00Z", "2026-12-01T20:20:00Z"]) {
    await assert.rejects(
      () => s.recordActivity(readInput(35, end)),
      (e) => e.code === "ACTIVITY_OVERLAP" && e.field === "occurredAt",
    );
    assert.equal(storage.getItem(key), before);
  }
  await s.recordActivity(readInput(35, "2026-12-01T20:40:00Z"), {
    requestId: "session-second",
  });
  assert.equal(
    (await s.listHabits()).find((h) => h.id === "demo-read").todayProgress
      .value,
    60,
  );
  const rows = await s.listActivities();
  assert.equal(rows.length, 2);
  assert.equal(new Set(rows.map((a) => a.submittedAt)).size, 1);
  const replay = await s.recordActivity(first, { requestId: "session-first" });
  assert.equal(replay.id, rows[1].id);
  assert.equal((await s.listActivities()).length, 2);
});
test("overlap is scoped to the same minute-based habit; different habits, pages and counts remain independent", async () => {
  const { service: s } = setup();
  const reading = (await s.listHabits()).find((h) => h.id === "demo-read");
  await s.recordActivity(readInput(25));
  const other = await s.createHabit({ ...reading, name: "另一個分鐘習慣" });
  await s.recordActivity({ ...readInput(35), habitId: other.id });
  for (const unitId of ["page", "count"]) {
    const h = await s.createHabit({
      ...reading,
      name: unitId,
      goal: { type: "quantity", target: 60, unitId },
    });
    await s.recordActivity({ ...readInput(25), habitId: h.id });
    await s.recordActivity({ ...readInput(35), habitId: h.id });
    assert.equal(
      (await s.listHabits()).find((x) => x.id === h.id).todayProgress.value,
      60,
    );
  }
  assert.equal((await s.listActivities()).length, 6);
});
test("overlap checks include sessions whose completion dates fall on different days", async () => {
  const { service: s, advance } = setup("2026-12-01T04:00:00Z");
  await s.listHabits();
  advance("2026-12-01T16:30:00Z");
  await s.recordActivity(readInput(30, "2026-12-01T16:10:00Z")); // 23:40–00:10
  await assert.rejects(
    () => s.recordActivity(readInput(30, "2026-12-01T15:55:00Z")),
    (e) => e.code === "ACTIVITY_OVERLAP",
  );
  assert.equal((await s.listActivities()).length, 1);
});
test("interval math supports database min code and cross-midnight timezone display", async () => {
  const { activityInterval, assertNoActivityOverlap, formatActivityInterval } =
    await import("../src/domain/activities.js");
  const a = {
    id: "a",
    habitId: "h",
    goalType: "quantity",
    unitId: "min",
    quantity: 25,
    occurredAt: "2026-12-01T16:05:00Z",
  };
  assert.equal(activityInterval(a).end - activityInterval(a).start, 25 * 60000);
  const display = formatActivityInterval(a, "Asia/Taipei");
  assert.match(display, /2026\/12\/01/);
  assert.match(display, /2026\/12\/02/);
  assert.throws(
    () => assertNoActivityOverlap({ ...a, id: "b", unitId: "minute" }, [a]),
    (e) => e.code === "ACTIVITY_OVERLAP",
  );
  assert.doesNotThrow(() => assertNoActivityOverlap(a, [a]));
});
test("reset restores four zero-progress habits, clears only this app key and invalidates stale activity forms", async () => {
  const { service: s, storage, options } = setup();
  await s.recordActivity(readInput(25));
  const old = (await s.listHabits()).find((h) => h.id === "demo-read");
  await s.createHabit({ ...old, name: "測試用新增習慣" });
  storage.setItem("unrelated-app", "preserve");
  const otherTab = createLocalHabitService(options);
  await s.resetDemoData();
  const habits = await s.listHabits();
  assert.equal(habits.length, 4);
  assert.ok(habits.every((h) => h.todayProgress.value === 0));
  assert.equal((await s.listActivities()).length, 0);
  assert.equal(storage.getItem("unrelated-app"), "preserve");
  assert.equal(habits.find((h) => h.name === "讀一點喜歡的書").goal.target, 60);
  await assert.rejects(
    () =>
      otherTab.recordActivity(
        { ...readInput(25), habitId: old.id },
        { expectedRevision: old.revision },
      ),
    (e) => e.code === "NOT_FOUND",
  );
  assert.equal(
    (await createLocalHabitService(options).listActivities()).length,
    0,
  );
});
test("failed reset retains every original habit and activity", async () => {
  const { service: s, storage } = setup();
  await s.recordActivity(readInput(25));
  const before = storage.getItem(key);
  storage.setItem = () => {
    throw Error("quota");
  };
  await assert.rejects(
    () => s.resetDemoData(),
    (e) => e.code === "STORAGE_UNAVAILABLE",
  );
  assert.equal(storage.getItem(key), before);
  assert.equal((await s.listActivities()).length, 1);
});

test("fractional minute intervals retain seconds and milliseconds in the display", async () => {
  const { formatActivityInterval } =
    await import("../src/domain/activities.js");
  const text = formatActivityInterval(
    {
      goalType: "quantity",
      unitId: "minute",
      quantity: 0.01,
      occurredAt: "2026-12-01T20:05:00Z",
    },
    "Asia/Taipei",
  );
  assert.equal(text, "04:04:59.400–04:05:00.000");
});
