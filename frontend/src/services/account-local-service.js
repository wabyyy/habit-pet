import { createLocalHabitService } from "./local-habit-service.js";

/** Local preview partitioning only. Cloud authorization must still use RLS. */
export function createAccountLocalService(user, options = {}) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      user?.id || "",
    )
  ) {
    throw new Error("A verified account ID is required");
  }
  let zone = user.user_metadata?.timezone || "Asia/Taipei";
  try {
    new Intl.DateTimeFormat("zh-TW", { timeZone: zone });
  } catch {
    zone = "Asia/Taipei";
  }
  return createLocalHabitService({
    ...options,
    zone,
    storageKey: `slow-days:a-week2:v1:user:${user.id.toLowerCase()}`,
  });
}
