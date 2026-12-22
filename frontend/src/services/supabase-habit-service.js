import { normalizeActivity, sortActivities } from "../domain/activities.js";
import { completionStatus } from "../domain/daily-completion.js";
import {
  HabitError,
  normalizeHabit,
  scheduledOn,
  dateInZone,
  newId,
} from "../domain/habits.js";

export function mapDatabaseHabit(row, { date, timezone = "Asia/Taipei" } = {}) {
  const units = Array.isArray(row.units) ? row.units[0] : row.units;
  const goal =
    row.goal_type === "check"
      ? { type: "check" }
      : {
          type: "quantity",
          target: Number(row.target_amount),
          unitId: units?.code,
        };
  return {
    id: String(row.id),
    name: row.name,
    period: row.time_slot,
    iconId: row.icon,
    weekdays: (row.habit_schedules || [])
      .map((s) => Number(s.weekday))
      .sort((a, b) => a - b),
    goal,
    revision: row.revision,
    progressUnitId: units?.code,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdOn: dateInZone(new Date(row.created_at), timezone),
    // 未接上 C 的每日狀態時，以未知呈現，不能假裝為零。
    todayProgress: null,
  };
}
function failure(error) {
  if (error?.code === "40001")
    return new HabitError("CONFLICT", "這個習慣已被更新，請重新開啟後再編輯。");
  if (["42703", "PGRST202", "PGRST204"].includes(error?.code))
    return new HabitError(
      "CLOUD_SETUP_PENDING",
      "雲端習慣功能尚未完成設定，請稍後再試。",
    );
  if (error?.code === "42501")
    return new HabitError("FORBIDDEN", "目前沒有操作這份資料的權限。");
  if (error?.code === "22023")
    return new HabitError(
      "VALIDATION_ERROR",
      "設定內容不符合規則，請確認名稱、目標與重複日。",
    );
  return new HabitError("CLOUD_ERROR", "雲端操作未完成，請確認網路後再試。");
}
/** 注入 B／D 共用的已登入 client。資料庫 RLS 與 RPC 再驗證所有權。 */
export function createSupabaseHabitService(
  client,
  { timezone = "Asia/Taipei", activityApi, expectedUserId, signal } = {},
) {
  if (!client?.auth || !client?.from || !client?.rpc)
    throw new TypeError("A shared Supabase client is required");
  let unitCache;
  function assertLive() {
    if (signal?.aborted)
      throw new HabitError(
        "UNAUTHENTICATED",
        "登入狀態已改變，請重新開啟畫面。",
      );
  }
  function request(query) {
    assertLive();
    return signal ? query.abortSignal(signal) : query;
  }
  async function currentUser() {
    assertLive();
    const { data, error } = await client.auth.getUser();
    assertLive();
    if (
      error ||
      !data?.user ||
      (expectedUserId && data.user.id !== expectedUserId)
    )
      throw new HabitError("UNAUTHENTICATED", "請先登入，才能使用雲端習慣。");
    return data.user;
  }
  async function listUnits() {
    await currentUser();
    if (unitCache) return structuredClone(unitCache);
    const { data, error } = await request(
      client.from("units").select("id,code,name").order("id"),
    );
    if (error) throw failure(error);
    if (!data?.length)
      throw new HabitError("CLOUD_SETUP_PENDING", "雲端計量單位尚未設定完成。");
    unitCache = data.map((u) => ({ id: u.code, label: u.name }));
    return structuredClone(unitCache);
  }
  async function save(id, input, options = {}) {
    const units = await listUnits();
    const safe = normalizeHabit(input, units);
    const { data, error } = await request(
      client.rpc("save_habit_settings", {
        p_habit_id: id,
        p_name: safe.name,
        p_time_slot: safe.period,
        p_icon: safe.iconId,
        p_goal_type: safe.goal.type,
        p_target_amount: safe.goal.type === "check" ? 1 : safe.goal.target,
        p_unit_code: safe.goal.type === "check" ? "count" : safe.goal.unitId,
        p_weekdays: safe.weekdays,
        p_expected_revision: options.expectedRevision ?? null,
        p_request_id: options.requestId ?? (id ? null : newId()),
      }),
    );
    if (error) throw failure(error);
    if (!data)
      throw new HabitError(
        "CLOUD_ERROR",
        "雲端未回傳儲存結果，請重新讀取清單。",
      );
    return mapDatabaseHabit(data, { timezone });
  }
  const activityReady = Boolean(
    activityApi &&
    ["listDailyProgress", "listActivities", "recordActivity"].every(
      (k) => typeof activityApi[k] === "function",
    ),
  );
  function requireActivities() {
    if (!activityReady)
      throw new HabitError(
        "CLOUD_SETUP_PENDING",
        "雲端活動功能仍在準備中，請稍後再試。",
      );
  }
  async function callActivity(method, ...args) {
    try {
      return await activityApi[method](...args);
    } catch (error) {
      throw error instanceof HabitError ? error : failure(error);
    }
  }
  const cloud = {
    mode: "supabase",
    timezone,
    activityReady,
    activityNotesMaxLength: 300,
    listUnits,
    ...(typeof activityApi?.setHabitActive === "function"
      ? {
          async setHabitActive(habit, active) {
            await currentUser();
            await callActivity("setHabitActive", habit.id, active, {
              expectedRevision: habit.revision,
            });
            assertLive();
          },
          async listInactive() {
            const user = await currentUser();
            const { data, error } = await request(
              client
                .from("habits")
                .select("id,name,revision")
                .eq("user_id", user.id)
                .eq("is_active", false)
                .order("created_at"),
            );
            if (error) throw failure(error);
            return (data || []).map(({ id, name, revision }) => ({
              id: String(id),
              name,
              revision,
            }));
          },
        }
      : {}),
    async listHabits({
      date = dateInZone(new Date(), timezone),
      scheduledOnly = false,
      includeProgress = true,
    } = {}) {
      const user = await currentUser();
      const { data, error } = await request(
        client
          .from("habits")
          .select(
            "id,user_id,name,time_slot,icon,goal_type,target_amount,revision,created_at,updated_at,habit_schedules(weekday),units(code,name)",
          )
          .eq("user_id", user.id)
          .eq("is_active", true)
          .order("created_at"),
      );
      if (error) throw failure(error);
      const habits = (data || []).map((row) =>
        mapDatabaseHabit(row, { date, timezone }),
      );
      if (activityReady && includeProgress) {
        const rows = await callActivity("listDailyProgress", { date });
        if (!Array.isArray(rows))
          throw new HabitError("CLOUD_ERROR", "每日進度未讀取完成，請重試。");
        for (const h of habits) {
          const progress = rows.find((p) => String(p.habitId) === h.id);
          if (
            !progress ||
            typeof progress.value !== "number" ||
            !Number.isFinite(progress.value) ||
            progress.value < 0 ||
            typeof progress.isCompleted !== "boolean"
          )
            throw new HabitError("CLOUD_ERROR", "每日進度未讀取完成，請重試。");
          h.todayProgress = {
            date,
            value: progress.value,
            isCompleted: progress.isCompleted,
          };
        }
      }
      return habits.filter((h) => !scheduledOnly || scheduledOn(h, date));
    },
    async recentProgress(dates) {
      requireActivities();
      await currentUser();
      return Promise.all(
        dates.map(async (date) => ({
          date,
          rows: await callActivity("listDailyProgress", { date }),
        })),
      );
    },
    async listActivities({ date } = {}) {
      requireActivities();
      await currentUser();
      const rows = await callActivity("listActivities", { date });
      if (
        !Array.isArray(rows) ||
        rows.some(
          (a) =>
            typeof a.id !== "string" ||
            typeof a.habitId !== "string" ||
            typeof a.name !== "string" ||
            !Number.isFinite(a.quantity) ||
            a.quantity <= 0 ||
            !Number.isFinite(Date.parse(a.occurredAt)) ||
            !Number.isFinite(Date.parse(a.submittedAt)) ||
            !["check", "quantity"].includes(a.goalType) ||
            typeof a.habitDate !== "string",
        )
      )
        throw new HabitError("CLOUD_ERROR", "活動紀錄未讀取完成，請重試。");
      return sortActivities(rows);
    },
    async recordActivity(input, options = {}) {
      requireActivities();
      await currentUser();
      const habits = await cloud.listHabits();
      const h = habits.find((h) => h.id === String(input.habitId));
      const safe = normalizeActivity(input, h, { timezone });
      const result = await callActivity(
        "recordActivity",
        {
          habitId: safe.habitId,
          quantity: safe.quantity,
          occurredAt: safe.occurredAt,
          notes: safe.notes,
        },
        {
          requestId: options.requestId || newId(),
          expectedRevision: options.expectedRevision ?? h.revision,
        },
      );
      if (!result?.id)
        throw new HabitError(
          "CLOUD_ERROR",
          "尚未確認記錄結果，請用原表單再試一次。",
        );
      return options.includeCompletionSnapshot
        ? {
            ...result,
            completionBefore: completionStatus(habits, safe.habitDate),
          }
        : result;
    },
    createHabit(input, options) {
      return save(null, input, options);
    },
    updateHabit(id, input, options) {
      if (!/^\d+$/.test(String(id)))
        throw new HabitError("NOT_FOUND", "習慣編號無效。");
      return save(String(id), input, options);
    },
  };
  return cloud;
}
