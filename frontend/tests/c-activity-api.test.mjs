import test from "node:test";
import assert from "node:assert/strict";
import { createActivityApi } from "../src/services/c-activity-api.js";
import { createSupabaseHabitService } from "../src/services/supabase-habit-service.js";
import { HabitError } from "../src/domain/habits.js";

const activityRow = {
  id: "101",
  habitId: "7",
  name: "讀一點喜歡的書",
  iconId: "book",
  goalType: "quantity",
  quantity: 35,
  unitId: "min",
  unitLabel: "分鐘",
  habitDate: "2026-12-02",
  occurredAt: "2026-12-02T01:00:00.000Z",
  submittedAt: "2026-12-02T02:10:00.000Z",
  notes: "讀完喜歡的一章",
};
const habitRow = {
  id: 7,
  name: "讀一點喜歡的書",
  time_slot: "evening",
  icon: "book",
  goal_type: "quantity",
  target_amount: "60",
  revision: 2,
  created_at: "2026-11-22T16:10:00.000Z",
  updated_at: "2026-11-23T01:00:00.000Z",
  habit_schedules: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday })),
  units: { code: "min", name: "分鐘" },
};

function fakeClient(responses = {}) {
  const calls = [];
  return {
    calls,
    auth: {
      async getUser() {
        return { data: { user: { id: "u1" } }, error: null };
      },
    },
    from(table) {
      const chain = {
        select: () => chain,
        eq: () => chain,
        async order() {
          return {
            data:
              table === "units"
                ? [{ id: 1, code: "min", name: "分鐘" }]
                : [habitRow],
            error: null,
          };
        },
      };
      return chain;
    },
    async rpc(name, args) {
      calls.push({ name, args });
      const r = responses[name];
      return typeof r === "function" ? r(args) : r || { data: null, error: null };
    },
  };
}

test("recordActivity 呼叫 record_activity 並對應 Activity 格式", async () => {
  const client = fakeClient({ record_activity: { data: activityRow, error: null } });
  const api = createActivityApi(client);
  const result = await api.recordActivity(
    { habitId: "7", quantity: 35, occurredAt: activityRow.occurredAt, notes: "讀完喜歡的一章" },
    { requestId: "req-1", expectedRevision: 2 },
  );
  assert.deepEqual(client.calls[0], {
    name: "record_activity",
    args: {
      p_habit_id: "7",
      p_quantity: 35,
      p_occurred_at: activityRow.occurredAt,
      p_notes: "讀完喜歡的一章",
      p_request_id: "req-1",
      p_expected_revision: 2,
    },
  });
  assert.equal(result.id, "101");
  assert.equal(result.quantity, 35);
  assert.equal(result.habitDate, "2026-12-02");
});

test("伺服器的 hint／details 轉成 HabitError code／field", async () => {
  const client = fakeClient({
    record_activity: {
      data: null,
      error: {
        code: "22023",
        message: "這段時間與同一習慣的既有紀錄重疊。請確認分鐘數及實際完成時間。",
        hint: "ACTIVITY_OVERLAP",
        details: "occurredAt",
      },
    },
  });
  const api = createActivityApi(client);
  await assert.rejects(
    api.recordActivity(
      { habitId: "7", quantity: 30, occurredAt: activityRow.occurredAt },
      { requestId: "req-2", expectedRevision: 2 },
    ),
    (e) => e instanceof HabitError && e.code === "ACTIVITY_OVERLAP" && e.field === "occurredAt",
  );
});

test("未知錯誤不外露內部訊息", async () => {
  const client = fakeClient({
    list_activities: { data: null, error: { code: "XX000", message: "internal detail" } },
  });
  await assert.rejects(
    createActivityApi(client).listActivities(),
    (e) => e.code === "CLOUD_ERROR" && !e.message.includes("internal"),
  );
});

test("版本衝突與尚未套用 RPC 的錯誤", async () => {
  const conflict = fakeClient({ record_activity: { data: null, error: { code: "40001", message: "x" } } });
  await assert.rejects(
    createActivityApi(conflict).recordActivity(
      { habitId: "7", quantity: 1, occurredAt: activityRow.occurredAt },
      { requestId: "r", expectedRevision: 1 },
    ),
    (e) => e.code === "CONFLICT",
  );
  const missing = fakeClient({ list_daily_progress: { data: null, error: { code: "PGRST202", message: "x" } } });
  await assert.rejects(
    createActivityApi(missing).listDailyProgress({ date: "2026-12-02" }),
    (e) => e.code === "CLOUD_SETUP_PENDING",
  );
});

test("listActivities 省略日期送 null，回傳格式不完整時視為失敗", async () => {
  const client = fakeClient({ list_activities: { data: [activityRow], error: null } });
  const rows = await createActivityApi(client).listActivities();
  assert.deepEqual(client.calls[0].args, { p_date: null });
  assert.equal(rows[0].unitLabel, "分鐘");
  const broken = fakeClient({ list_activities: { data: [{ ...activityRow, occurredAt: "x" }], error: null } });
  await assert.rejects(createActivityApi(broken).listActivities(), (e) => e.code === "CLOUD_ERROR");
});

test("與 A 的 Supabase service 串接：每日進度帶入 todayProgress", async () => {
  const client = fakeClient({
    list_daily_progress: {
      data: [{ habitId: "7", value: 60, isCompleted: true }],
      error: null,
    },
  });
  const service = createSupabaseHabitService(client, {
    timezone: "Asia/Taipei",
    activityApi: createActivityApi(client),
  });
  assert.equal(service.activityReady, true);
  const [habit] = await service.listHabits({ date: "2026-12-02" });
  assert.deepEqual(habit.todayProgress, { date: "2026-12-02", value: 60, isCompleted: true });
  assert.deepEqual(client.calls[0], { name: "list_daily_progress", args: { p_date: "2026-12-02" } });
});

test("錯誤的習慣編號與缺少 requestId 不送出", async () => {
  const client = fakeClient();
  const api = createActivityApi(client);
  await assert.rejects(
    api.recordActivity({ habitId: "local-1", quantity: 1, occurredAt: activityRow.occurredAt }, { requestId: "r" }),
    (e) => e.code === "NOT_FOUND",
  );
  await assert.rejects(
    api.recordActivity({ habitId: "7", quantity: 1, occurredAt: activityRow.occurredAt }, {}),
    (e) => e.code === "REQUEST_CONFLICT",
  );
  assert.equal(client.calls.length, 0);
});
