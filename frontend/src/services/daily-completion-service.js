import { HabitError, dateInZone, shiftDate } from "../domain/habits.js";
import {
  completionUnavailable,
  indexCompletionActivities,
  historyCompletionStatus,
  summarizeDailyCompletion,
} from "../domain/daily-completion.js";

const one = (value) =>
  Array.isArray(value) && value.length === 1 ? value[0] : value;

/** Read-only, owner-filtered history. No migrations, rewards, or fabricated days. */
export function createDailyCompletionService(
  client,
  { expectedUserId, signal, timezone, listHabits, now = () => new Date() } = {},
) {
  const live = () => {
    if (signal?.aborted)
      throw new HabitError("UNAUTHENTICATED", "登入狀態已改變。");
  };
  async function verify() {
    live();
    const { data, error } = await client.auth.getUser();
    live();
    if (error || !expectedUserId || data?.user?.id !== expectedUserId)
      throw new HabitError("UNAUTHENTICATED", "登入狀態已改變。");
  }
  return async function getDailyCompletion() {
    await verify();
    const date = dateInZone(now(), timezone);
    const habits = await listHabits({ date });
    live();
    let windowStart, windowEnd, index;
    const ids = new Map(habits.map((habit) => [habit.id, habit]));
    const result = await summarizeDailyCompletion(habits, date, async (day) => {
      if (!windowStart || day < windowStart || day > windowEnd) {
        windowEnd = day;
        windowStart = shiftDate(day, -30);
        const activities = [];
        for (let offset = 0; ;) {
          live();
          let query = client
            .from("habit_checkins")
            .select(
              "habit_id,activity_id,habit_date,goal_type,activity_logs!inner(quantity,units!inner(code)),habits!inner(user_id,is_active)",
              { count: "exact" },
            )
            .eq("habits.user_id", expectedUserId)
            .eq("habits.is_active", true)
            .gte("habit_date", windowStart)
            .lte("habit_date", windowEnd)
            .order("activity_id")
            .order("habit_id")
            .range(offset, offset + 499);
          if (signal) query = query.abortSignal(signal);
          const { data, error, count } = await query;
          live();
          if (
            error ||
            !Array.isArray(data) ||
            !Number.isSafeInteger(count) ||
            count < 0
          )
            throw completionUnavailable();
          for (const row of data) {
            const owner = one(row.habits),
              activity = one(row.activity_logs);
            const unit = one(activity?.units),
              habitId = String(row.habit_id);
            if (
              owner?.user_id !== expectedUserId ||
              owner.is_active !== true ||
              !/^\d+$/.test(String(row.activity_id)) ||
              !ids.has(habitId) ||
              !activity ||
              !unit?.code
            )
              throw completionUnavailable();
            activities.push({
              id: String(row.activity_id),
              habitId,
              habitDate: row.habit_date,
              goalType: row.goal_type ?? ids.get(habitId).goal.type,
              quantity: Number(activity.quantity),
              unitId: unit.code,
            });
          }
          offset += data.length;
          if (offset >= count) break;
          if (!data.length) throw completionUnavailable();
        }
        index = indexCompletionActivities(habits, activities);
      }
      return historyCompletionStatus(habits, index, day);
    });
    await verify();
    if (dateInZone(now(), timezone) !== date) throw completionUnavailable();
    return result;
  };
}
