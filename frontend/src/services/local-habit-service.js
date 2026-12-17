import {
  normalizeHabit,
  UNITS,
  newId,
  dateInZone,
  scheduledOn,
  HabitError,
} from "../domain/habits.js";
import {
  normalizeActivity,
  assertNoActivityOverlap,
  dailyProgress,
  sortActivities,
} from "../domain/activities.js";
import {
  completionStatus,
  indexCompletionActivities,
  historyCompletionStatus,
  summarizeDailyCompletion,
} from "../domain/daily-completion.js";
const KEY = "slow-days:a-week2:v1";
const copy = (v) => structuredClone(v);
function initial(today, at = new Date()) {
  const now = at.toISOString();
  const make = (id, name, period, iconId, goal) => ({
    id,
    name,
    period,
    iconId,
    goal,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    createdOn: today,
    createdAt: now,
    updatedAt: now,
    revision: 1,
  });
  return {
    version: 2,
    revision: 1,
    requests: [],
    habits: [
      make("demo-water", "給自己一杯水", "morning", "cup", { type: "check" }),
      make("demo-read", "讀一點喜歡的書", "morning", "book", {
        type: "quantity",
        target: 60,
        unitId: "minute",
      }),
      make("demo-back", "讓背部好好動一動", "noon", "dumbbell", {
        type: "check",
      }),
      make("demo-stretch", "睡前，留一點時間給自己", "evening", "leaf", {
        type: "check",
      }),
    ],
    activities: [],
  };
}
export function createLocalHabitService({
  storage = globalThis.localStorage,
  now = () => new Date(),
  zone = "Asia/Taipei",
  storageKey = KEY,
} = {}) {
  function read() {
    let raw;
    try {
      raw = storage.getItem(storageKey);
    } catch {
      throw new HabitError(
        "STORAGE_UNAVAILABLE",
        "瀏覽器目前無法讀取草稿，請確認隱私與儲存設定。",
      );
    }
    if (raw === null) {
      const at = now();
      const s = initial(dateInZone(at, zone), at);
      write(s);
      return s;
    }
    let s;
    try {
      s = JSON.parse(raw);
      if (
        ![1, 2].includes(s.version) ||
        !Array.isArray(s.habits) ||
        (s.version === 1
          ? !Array.isArray(s.sampleProgress)
          : !Array.isArray(s.activities)) ||
        !Array.isArray(s.requests)
      )
        throw Error();
      for (const h of s.habits) {
        normalizeHabit(h);
        if (
          typeof h.id !== "string" ||
          !Number.isInteger(h.revision) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(h.createdOn)
        )
          throw Error();
      }
      if (
        s.version === 2 &&
        s.activities.some(
          (a) =>
            typeof a.id !== "string" ||
            typeof a.habitId !== "string" ||
            !Number.isFinite(a.quantity) ||
            a.quantity <= 0 ||
            !Number.isFinite(Date.parse(a.occurredAt)) ||
            !Number.isFinite(Date.parse(a.submittedAt)) ||
            !["check", "quantity"].includes(a.goalType) ||
            typeof a.habitDate !== "string",
        )
      )
        throw Error();
    } catch {
      throw new HabitError(
        "STORAGE_INVALID",
        "這份本機草稿暫時讀不到，請保留資料並聯絡組員協助。",
      );
    }
    if (s.version === 1) {
      // sampleProgress 僅為舊畫面示意，不能當成使用者活動。
      s = { ...s, version: 2, activities: [] };
      delete s.sampleProgress;
      write(s);
    }
    return s;
  }
  function write(s) {
    try {
      storage.setItem(storageKey, JSON.stringify(s));
    } catch {
      throw new HabitError(
        "STORAGE_UNAVAILABLE",
        "草稿沒有儲存成功，請確認瀏覽器儲存空間後再試一次。",
      );
    }
  }
  return {
    mode: "local",
    activityReady: true,
    timezone: zone,
    storageKey,
    async resetDemoData() {
      const at = now();
      const fresh = initial(dateInZone(at, zone), at);
      // 更換 ID，讓其他分頁開著的舊表單無法覆寫重設後的示範習慣。
      fresh.habits = fresh.habits.map((h) => ({ ...h, id: newId() }));
      write(fresh);
    },
    async listUnits() {
      return copy(UNITS);
    },
    async listHabits({
      date = dateInZone(now(), zone),
      scheduledOnly = false,
    } = {}) {
      const s = read();
      return s.habits
        .filter((h) => !scheduledOnly || scheduledOn(h, date))
        .map((h) => {
          return {
            ...copy(h),
            todayProgress: dailyProgress(h, s.activities, date),
          };
        });
    },
    async listActivities({ date } = {}) {
      return copy(
        sortActivities(
          read().activities.filter((a) => !date || a.habitDate === date),
        ),
      );
    },
    async getDailyCompletion() {
      const s = read(),
        date = dateInZone(now(), zone);
      const habits = s.habits.map((h) => ({
        ...h,
        todayProgress: dailyProgress(h, s.activities, date),
      }));
      const index = indexCompletionActivities(habits, s.activities);
      return summarizeDailyCompletion(habits, date, async (day) =>
        historyCompletionStatus(habits, index, day),
      );
    },
    async recordActivity(
      input,
      { requestId, expectedRevision, includeCompletionSnapshot = false } = {},
    ) {
      const s = read();
      const prior =
        requestId && s.activities.find((a) => a.requestId === requestId);
      if (prior) {
        if (
          String(input.habitId) !== prior.habitId ||
          (prior.goalType === "quantity" &&
            input.quantity !== prior.quantity) ||
          new Date(input.occurredAt).toISOString() !== prior.occurredAt ||
          (input.notes || "").trim() !== prior.notes
        )
          throw new HabitError(
            "REQUEST_CONFLICT",
            "這次送出內容已變更，請關閉後重新開啟表單。",
          );
        return copy(prior);
      }
      const h = s.habits.find((h) => h.id === input.habitId);
      if (
        h &&
        expectedRevision !== undefined &&
        h.revision !== expectedRevision
      )
        throw new HabitError(
          "CONFLICT",
          "這個習慣的設定已改變，請關閉表單並重新整理後再記錄。",
        );
      const at = now();
      const safe = normalizeActivity(input, h, { now: at, timezone: zone });
      const before = completionStatus(
        s.habits.map((habit) => ({
          ...habit,
          todayProgress: dailyProgress(habit, s.activities, safe.habitDate),
        })),
        safe.habitDate,
      );
      const duplicate =
        h.goal.type === "check" &&
        s.activities.find(
          (a) =>
            a.habitId === h.id &&
            a.habitDate === safe.habitDate &&
            a.goalType === "check",
        );
      if (duplicate) return copy(duplicate);
      const activity = {
        id: newId(),
        ...safe,
        name: h.name,
        iconId: h.iconId,
        goalType: h.goal.type,
        unitId: h.goal.type === "check" ? "count" : h.goal.unitId,
        unitLabel:
          h.goal.type === "check"
            ? "次"
            : UNITS.find((u) => u.id === h.goal.unitId).label,
        submittedAt: at.toISOString(),
        requestId: requestId || newId(),
      };
      assertNoActivityOverlap(activity, s.activities);
      s.activities.push(activity);
      s.revision++;
      write(s);
      return copy(
        includeCompletionSnapshot
          ? { ...activity, completionBefore: before }
          : activity,
      );
    },
    async createHabit(input, { requestId } = {}) {
      const normalized = normalizeHabit(input);
      const s = read();
      if (requestId) {
        const prior = s.requests.find((r) => r.key === requestId);
        if (prior) return copy(s.habits.find((h) => h.id === prior.id));
      }
      const at = now();
      const h = {
        id: newId(),
        ...normalized,
        revision: 1,
        createdOn: dateInZone(at, zone),
        createdAt: at.toISOString(),
        updatedAt: at.toISOString(),
      };
      s.habits.push(h);
      s.revision++;
      if (requestId) s.requests.push({ key: requestId, id: h.id });
      s.requests = s.requests.slice(-100);
      write(s);
      return copy(h);
    },
    async updateHabit(id, input, { expectedRevision } = {}) {
      const normalized = normalizeHabit(input);
      const s = read(),
        index = s.habits.findIndex((h) => h.id === id);
      if (index < 0)
        throw new HabitError("NOT_FOUND", "這個習慣已不存在，請重新整理清單。");
      const previous = s.habits[index];
      if (
        expectedRevision !== undefined &&
        previous.revision !== expectedRevision
      )
        throw new HabitError(
          "CONFLICT",
          "另一個分頁已更新這個習慣。請關閉表單，重新開啟後再編輯。",
        );
      const h = {
        ...previous,
        ...normalized,
        revision: previous.revision + 1,
        updatedAt: now().toISOString(),
      };
      s.habits[index] = h;
      s.revision++;
      write(s);
      return copy(h);
    },
  };
}
