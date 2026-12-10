import { HabitError } from "../domain/habits.js";
import { createPetApi } from "./c-pet-api.js";

/** C's scheduled-day statistics, bound to the workspace's verified owner. */
export function createHabitStatsService(
  client,
  { expectedUserId, signal } = {},
) {
  const api = createPetApi(client, { signal });
  const changed = () =>
    new HabitError("UNAUTHENTICATED", "登入狀態已改變，請重新登入。");
  return async function listHabitStats() {
    if (signal?.aborted) throw changed();
    const { data, error } = await client.auth.getUser();
    if (
      signal?.aborted ||
      error ||
      !data?.user ||
      data.user.id !== expectedUserId
    )
      throw changed();
    const result = await api.listHabitStats();
    if (signal?.aborted) throw changed();
    const integer = (n) => Number.isSafeInteger(n) && n >= 0;
    const ids = new Set();
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(result.today) ||
      !integer(result.completedDays) ||
      result.habits.some((h) => {
        const invalid =
          !/^\d+$/.test(h.habitId) ||
          ids.has(h.habitId) ||
          !integer(h.currentStreak) ||
          !integer(h.longestStreak) ||
          !integer(h.completedDays) ||
          !h.unitId ||
          !h.unitLabel;
        ids.add(h.habitId);
        return invalid;
      })
    )
      throw new HabitError("CLOUD_ERROR", "習慣統計未讀取完成，請重新讀取。");
    return result;
  };
}
