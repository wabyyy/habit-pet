import test from "node:test";
import assert from "node:assert/strict";
import { createHabitRowRenderer } from "../src/components/habit-row.js";
import { createTodayPage } from "../src/pages/today-page.js";
import { createSettingsPage } from "../src/pages/settings-page.js";
const habit = {
  id: "h",
  name: "<script>unsafe</script>",
  iconId: "book",
  period: "morning",
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  goal: { type: "quantity", target: 60, unitId: "minute" },
  createdOn: "2026-11-01",
  todayProgress: { value: 25, isCompleted: false },
};
const state = {
  date: "2026-11-23",
  habits: [habit],
  units: [{ id: "minute", label: "分鐘" }],
};
test("shared row escapes user content and retains edit actions", () => {
  const row = createHabitRowRenderer({ state })(habit);
  assert.ok(row.includes("&lt;script&gt;"));
  assert.ok(!row.includes("<script>"));
  assert.ok(row.includes('data-action="edit"'));
  assert.ok(row.includes("25"));
});
test("today groups all three periods, uses the selected pet and places add below rows", () => {
  const render = createTodayPage({
    state,
    today: () => state.date,
    dateLabel: () => "11 月 23 日",
    habitRow: createHabitRowRenderer({ state }),
  });
  const html = createTodayPage({
    state: {
      ...state,
      habits: ["evening", "morning", "noon"].map((period) => ({
        ...habit,
        period,
      })),
      companion: { pet: { typeCode: "dog", stage: "baby" } },
    },
    today: () => state.date,
    dateLabel: () => "11 月 23 日",
    habitRow: createHabitRowRenderer({ state }),
  })();
  assert.match(render(), /cat-poses.png/);
  assert.ok(
    html.indexOf('data-action="new"') > html.lastIndexOf('class="habit-row'),
  );
  assert.ok(
    html.indexOf("早上") < html.indexOf("中午") &&
      html.indexOf("中午") < html.indexOf("晚上"),
  );
  for (const label of ["早上", "中午", "晚上", "一起加油", "dog-poses.png"])
    assert.ok(html.includes(label), label);
});
test("settings page retains the same row component and schedule", () => {
  const html = createSettingsPage({
    state,
    habitRow: createHabitRowRenderer({ state }),
  })();
  assert.ok(html.includes("每天"));
  assert.ok(html.includes("60 分鐘"));
  assert.ok(html.includes('data-action="new"'));
});
