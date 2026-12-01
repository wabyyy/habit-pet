import { HabitError, dateInZone, scheduledOn } from "./habits.js";

export function wallTime(instant = new Date(), timezone = "Asia/Taipei") {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export function instantFromWall(value, timezone = "Asia/Taipei") {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
    throw new HabitError(
      "INVALID_TIME",
      "請填寫完整的實際活動日期與時間。",
      "occurredAt",
    );
  const target = Date.parse(value + ":00Z");
  if (
    !Number.isFinite(target) ||
    new Date(target).toISOString().slice(0, 16) !== value
  )
    throw new HabitError(
      "INVALID_TIME",
      "這個日期或時間不存在，請重新選擇。",
      "occurredAt",
    );
  let candidate = target;
  for (let i = 0; i < 4; i++) {
    const shown = Date.parse(wallTime(new Date(candidate), timezone) + ":00Z");
    candidate += target - shown;
    if (wallTime(new Date(candidate), timezone) === value)
      return new Date(candidate).toISOString();
  }
  throw new HabitError(
    "INVALID_TIME",
    "這個時區沒有這個時刻，請選擇其他時間。",
    "occurredAt",
  );
}
export function normalizeActivity(
  input,
  habit,
  { now = new Date(), timezone = "Asia/Taipei" } = {},
) {
  if (!habit)
    throw new HabitError(
      "NOT_FOUND",
      "找不到這個習慣，請重新讀取清單。",
      "habitId",
    );
  if (
    typeof input.occurredAt !== "string" ||
    !/Z$|[+-]\d{2}:\d{2}$/.test(input.occurredAt) ||
    !Number.isFinite(Date.parse(input.occurredAt))
  )
    throw new HabitError(
      "INVALID_TIME",
      "請選擇有效的實際活動時間。",
      "occurredAt",
    );
  const calendarDate = input.occurredAt.slice(0, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(calendarDate) ||
    new Date(calendarDate + "T00:00:00Z").toISOString().slice(0, 10) !==
      calendarDate
  )
    throw new HabitError(
      "INVALID_TIME",
      "這個日期不存在，請重新選擇。",
      "occurredAt",
    );
  const occurredAt = new Date(input.occurredAt).toISOString();
  if (Date.parse(occurredAt) > now.getTime())
    throw new HabitError(
      "FUTURE_ACTIVITY",
      "活動還沒發生，完成後再記下來吧。",
      "occurredAt",
    );
  const habitDate = dateInZone(new Date(occurredAt), timezone);
  if (!scheduledOn(habit, habitDate))
    throw new HabitError(
      "NOT_SCHEDULED",
      "這天沒有安排這個習慣，請選擇排程內的日期。",
      "occurredAt",
    );
  const quantity = habit.goal.type === "check" ? 1 : input.quantity;
  if (
    typeof quantity !== "number" ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    quantity > 100000 ||
    Math.round(quantity * 100) / 100 !== quantity
  )
    throw new HabitError(
      "INVALID_QUANTITY",
      "請填寫大於 0、最多兩位小數的活動量（上限 100,000）。",
      "quantity",
    );
  const notes = typeof input.notes === "string" ? input.notes.trim() : "";
  if (Array.from(notes).length > 300)
    throw new HabitError("INVALID_NOTES", "小記最多 300 個字。", "notes");
  return { habitId: habit.id, quantity, occurredAt, habitDate, notes };
}
export function dailyProgress(habit, activities, date) {
  const value =
    Math.round(
      activities
        .filter(
          (a) =>
            a.habitId === habit.id &&
            a.habitDate === date &&
            a.goalType === habit.goal.type &&
            (a.goalType === "check" || a.unitId === habit.goal.unitId),
        )
        .reduce((n, a) => n + a.quantity, 0) * 100,
    ) / 100;
  return {
    date,
    value,
    isCompleted: value >= (habit.goal.type === "check" ? 1 : habit.goal.target),
  };
}
export function sortActivities(activities) {
  return [...activities].sort(
    (a, b) =>
      Date.parse(b.occurredAt) - Date.parse(a.occurredAt) ||
      Date.parse(b.submittedAt) - Date.parse(a.submittedAt) ||
      b.id.localeCompare(a.id),
  );
}
export function formatActivityTime(
  iso,
  timezone = "Asia/Taipei",
  full = false,
) {
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: timezone,
    ...(full ? { year: "numeric", month: "2-digit", day: "2-digit" } : {}),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}
