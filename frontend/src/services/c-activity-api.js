import { HabitError } from "../domain/habits.js";

/**
 * C 的雲端活動 API：包裝 supabase/migrations/202612030001_c_activity_checkins.sql 的 RPC，
 * 符合 docs/a/WEEK3_INTEGRATION.md 的 ActivityApi 契約。
 *
 *   const service = createSupabaseHabitService(sharedClient, {
 *     timezone: profileTimezone,
 *     activityApi: createActivityApi(sharedClient),
 *   });
 *
 * 伺服器依 auth.uid() 判斷本人，前端不送 user_id、submitted_at、habit_date 或達標結果。
 */

const SERVER_CODES = new Set([
  "UNAUTHENTICATED",
  "NOT_FOUND",
  "CONFLICT",
  "REQUEST_CONFLICT",
  "INVALID_TIME",
  "FUTURE_ACTIVITY",
  "NOT_SCHEDULED",
  "INVALID_QUANTITY",
  "INVALID_NOTES",
  "ACTIVITY_OVERLAP",
]);
const FIELDS = new Set(["habitId", "quantity", "occurredAt", "notes"]);

/** 伺服器錯誤：message 為可顯示的繁中說明，hint 為 code，details 為欄位。其他錯誤不外露內部訊息。 */
export function toHabitError(error) {
  if (error instanceof HabitError) return error;
  if (SERVER_CODES.has(error?.hint) && typeof error.message === "string")
    return new HabitError(
      error.hint,
      error.message,
      FIELDS.has(error.details) ? error.details : undefined,
    );
  if (error?.code === "40001")
    return new HabitError(
      "CONFLICT",
      "這個習慣的設定已改變，請關閉表單並重新整理後再記錄。",
    );
  if (["PGRST202", "42883"].includes(error?.code))
    return new HabitError(
      "CLOUD_SETUP_PENDING",
      "雲端活動功能尚未完成設定，請稍後再試。",
    );
  if (error?.code === "42501")
    return new HabitError("FORBIDDEN", "目前沒有操作這份資料的權限。");
  return new HabitError("CLOUD_ERROR", "雲端操作未完成，請確認網路後再試。");
}

function invalidResponse() {
  return new HabitError("CLOUD_ERROR", "雲端回傳的資料不完整，請重試。");
}

export function mapActivity(row) {
  if (!row || typeof row !== "object") throw invalidResponse();
  const activity = {
    id: String(row.id),
    habitId: String(row.habitId),
    name: String(row.name ?? ""),
    iconId: String(row.iconId ?? ""),
    goalType: row.goalType,
    quantity: Number(row.quantity),
    unitId: String(row.unitId ?? ""),
    unitLabel: String(row.unitLabel ?? ""),
    habitDate: String(row.habitDate ?? ""),
    occurredAt: row.occurredAt,
    submittedAt: row.submittedAt,
    notes: typeof row.notes === "string" ? row.notes : "",
  };
  if (
    row.id == null ||
    row.habitId == null ||
    !["check", "quantity"].includes(activity.goalType) ||
    !Number.isFinite(activity.quantity) ||
    activity.quantity <= 0 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(activity.habitDate) ||
    !Number.isFinite(Date.parse(activity.occurredAt)) ||
    !Number.isFinite(Date.parse(activity.submittedAt))
  )
    throw invalidResponse();
  return activity;
}

export function createActivityApi(client, { signal } = {}) {
  if (typeof client?.rpc !== "function")
    throw new TypeError("A shared Supabase client is required");

  async function call(name, args) {
    let result;
    try {
      if (signal?.aborted)
        throw new HabitError(
          "UNAUTHENTICATED",
          "登入狀態已改變，請重新開啟畫面。",
        );
      const query = client.rpc(name, args);
      result = await (signal ? query.abortSignal(signal) : query);
    } catch (error) {
      throw toHabitError(error);
    }
    if (result.error) throw toHabitError(result.error);
    return result.data;
  }

  return {
    async listDailyProgress({ date } = {}) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)))
        throw new HabitError("INVALID_TIME", "請選擇日期。");
      const rows = await call("list_daily_progress", { p_date: date });
      if (!Array.isArray(rows)) throw invalidResponse();
      return rows.map((r) => {
        const value = Number(r?.value);
        if (r?.habitId == null || !Number.isFinite(value) || value < 0)
          throw invalidResponse();
        return {
          habitId: String(r.habitId),
          value,
          isCompleted: r.isCompleted === true,
        };
      });
    },

    async listActivities({ date } = {}) {
      if (date != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(date)))
        throw new HabitError("INVALID_TIME", "請選擇有效的日期。");
      const rows = await call("list_activities", { p_date: date ?? null });
      if (!Array.isArray(rows)) throw invalidResponse();
      return rows.map(mapActivity);
    },

    async recordActivity(input, { requestId, expectedRevision } = {}) {
      const habitId = String(input?.habitId ?? "");
      if (!/^\d+$/.test(habitId))
        throw new HabitError(
          "NOT_FOUND",
          "找不到這個習慣，請重新讀取清單。",
          "habitId",
        );
      if (!requestId)
        throw new HabitError(
          "REQUEST_CONFLICT",
          "缺少送出識別碼，請重新開啟表單。",
        );
      const data = await call("record_activity", {
        p_habit_id: habitId,
        p_quantity: input.quantity,
        p_occurred_at: input.occurredAt,
        p_notes: input.notes ?? null,
        p_request_id: requestId,
        p_expected_revision: expectedRevision ?? null,
      });
      return mapActivity(data);
    },

    /** 停用／重新啟用習慣；回傳格式與 save_habit_settings 相同，可交給 mapDatabaseHabit。 */
    async setHabitActive(habitId, isActive, { expectedRevision } = {}) {
      if (!/^\d+$/.test(String(habitId)))
        throw new HabitError("NOT_FOUND", "習慣編號無效。");
      return call("set_habit_active", {
        p_habit_id: String(habitId),
        p_is_active: Boolean(isActive),
        p_expected_revision: expectedRevision ?? null,
      });
    },
  };
}
