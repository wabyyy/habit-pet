import { HabitError, scheduledOn, shiftDate } from "./habits.js";

export const completionUnavailable = () =>
  new HabitError("COMPLETION_UNAVAILABLE", "連續天數暫時沒讀到，請再試一次。");

export function completionStatus(habits, date) {
  const scheduled = habits.filter((habit) => scheduledOn(habit, date));
  const known = scheduled.every(
    (habit) =>
      habit.todayProgress?.date === date &&
      typeof habit.todayProgress.isCompleted === "boolean",
  );
  const completed = scheduled.filter(
    (habit) =>
      habit.todayProgress?.date === date &&
      habit.todayProgress.isCompleted === true,
  ).length;
  return {
    date,
    total: scheduled.length,
    completed,
    known,
    allCompleted:
      known && scheduled.length > 0 && completed === scheduled.length,
  };
}

/** Same current goal/unit rules as C, with integer hundredths like SQL numeric. */
export function indexCompletionActivities(habits, activities) {
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  const index = new Map(),
    seen = new Set();
  for (const activity of activities) {
    const habit = byId.get(activity.habitId);
    if (!habit) continue;
    const amount = Math.round(activity.quantity * 100);
    if (
      !activity.id ||
      !/^\d{4}-\d{2}-\d{2}$/.test(activity.habitDate) ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      Math.abs(activity.quantity * 100 - amount) > 0.00001 ||
      !["check", "quantity"].includes(activity.goalType) ||
      typeof activity.unitId !== "string"
    )
      throw completionUnavailable();
    const unit =
      habit.progressUnitId ||
      (habit.goal.type === "check" ? "count" : habit.goal.unitId);
    if (activity.goalType !== habit.goal.type || activity.unitId !== unit)
      continue;
    const key = `${activity.id}:${activity.habitId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!index.has(activity.habitDate))
      index.set(activity.habitDate, new Map());
    const day = index.get(activity.habitDate);
    const value = (day.get(habit.id) || 0) + amount;
    if (!Number.isSafeInteger(value)) throw completionUnavailable();
    day.set(habit.id, value);
  }
  return index;
}

export function historyCompletionStatus(habits, index, date) {
  const scheduled = habits.filter((habit) => scheduledOn(habit, date));
  const completed = scheduled.filter((habit) => {
    const value = index.get(date)?.get(habit.id) || 0;
    return habit.goal.type === "check"
      ? value > 0
      : value >= Math.round(habit.goal.target * 100);
  }).length;
  return {
    date,
    total: scheduled.length,
    completed,
    known: true,
    allCompleted: scheduled.length > 0 && completed === scheduled.length,
  };
}

/** Rest days neither add a day nor break a streak; one missed scheduled day does. */
export async function summarizeDailyCompletion(habits, date, readHistoryDay) {
  const status = completionStatus(habits, date);
  if (!status.known) throw completionUnavailable();
  if (!status.allCompleted) return { ...status, streak: 0, previousStreak: 0 };
  const first = habits.map((habit) => habit.createdOn).sort()[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first)) throw completionUnavailable();
  let previousStreak = 0;
  for (let day = shiftDate(date, -1); day >= first; day = shiftDate(day, -1)) {
    if (!habits.some((habit) => scheduledOn(habit, day))) continue;
    const result = await readHistoryDay(day);
    if (!result || result.known !== true || result.date !== day)
      throw completionUnavailable();
    if (!result.allCompleted) break;
    previousStreak++;
  }
  return { ...status, previousStreak, streak: previousStreak + 1 };
}
