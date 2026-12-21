// HTTP contract fixture. Business-rule assurance comes from C's SQL tests,
// not from this in-memory backend. No request reaches the real Supabase project.
import { createPetBackend, petRow } from "./pet-fixture.mjs";
import { createLocalHabitService } from "../../src/services/local-habit-service.js";
const users = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
];
const localUnit = (unit) => (unit === "min" ? "minute" : unit);
const cloudUnit = (unit) => (unit === "minute" ? "min" : unit);
export function createCloudBackend({
  seeded = true,
  now = () => new Date(),
} = {}) {
  return {
    seeded,
    now,
    services: new Map(),
    stores: new Map(),
    profiles: new Map(),
    calls: [],
    inactive: new Set(),
    nextId: 1000,
    checkinIds: new Map(),
    fail: null,
    rewardAmount: null,
    rewards: new Map(),
  };
}
async function serviceFor(backend, id) {
  if (!backend.services.has(id)) {
    const store = new Map();
    const service = createLocalHabitService({
      storage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => store.set(k, v),
      },
      zone: "Asia/Taipei",
      now: backend.now,
    });
    await service.listHabits();
    const key = service.storageKey,
      data = JSON.parse(store.get(key));
    data.habits = backend.seeded
      ? data.habits.map((h, i) => ({
          ...h,
          id: String((users.indexOf(id) + 1) * 100 + i + 1),
          createdOn: "2026-11-01",
          createdAt: "2026-11-01T00:00:00Z",
        }))
      : [];
    store.set(key, JSON.stringify(data));
    backend.services.set(id, service);
    backend.stores.set(id, store);
  }
  return backend.services.get(id);
}
function row(h, id) {
  return {
    id: h.id,
    user_id: id,
    name: h.name,
    time_slot: h.period,
    icon: h.iconId,
    goal_type: h.goal.type,
    target_amount: h.goal.type === "check" ? 1 : h.goal.target,
    revision: h.revision,
    is_active: true,
    created_at: h.createdAt,
    updated_at: h.updatedAt,
    habit_schedules: h.weekdays.map((weekday) => ({ weekday })),
    units: {
      code: h.goal.type === "check" ? "count" : cloudUnit(h.goal.unitId),
      name: h.goal.unitId === "page" ? "頁" : "分鐘",
    },
  };
}
function activity(a) {
  return { ...a, unitId: cloudUnit(a.unitId) };
}
export async function installCloudApi(context, backend, state) {
  await context.route(
    "https://hpfyjnxjkjjpkcwcdyrq.supabase.co/rest/v1/**",
    async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname;
      let id;
      try {
        id = JSON.parse(
          Buffer.from(
            (req.headers().authorization || "").split(".")[1],
            "base64url",
          ).toString(),
        ).sub;
      } catch {}
      const send = (body, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(body),
          headers: { "access-control-allow-origin": "*" },
        });
      state.requested.push({ path, method: req.method() });
      if (req.method() === "OPTIONS") return send({});
      if (!users.includes(id))
        return send({ code: "42501", message: "unauthenticated" }, 401);
      const payload = ["POST", "PATCH"].includes(req.method())
        ? req.postDataJSON()
        : null;
      backend.calls.push({ id, path, method: req.method(), payload });
      if (backend.fail && path.endsWith(backend.fail))
        return send(
          { code: "PGRST000", message: "fixture service unavailable" },
          503,
        );
      try {
        // Existing accounts for workspace tests. Onboarding installs its own
        // stateful RPC fixture to cover first adoption and retries.
        if (path.endsWith("/rpc/get_pet_overview")) {
          const pets = createPetBackend();
          return send({
            foodBalance: 0,
            rules: pets.rules,
            petTypes: [{ code: "cat" }, { code: "dog" }],
            pets: [
              petRow(pets, {
                id: "123",
                name: "麻糬",
                typeCode: "cat",
                experience: 0,
              }),
            ],
          });
        }
        if (path.endsWith("/profiles")) {
          const profile = backend.profiles.get(id);
          if (!profile || url.searchParams.get("id") !== `eq.${id}`) {
            return send(
              { code: "42501", message: "Profile access denied" },
              403,
            );
          }
          const sendProfile = () =>
            send(
              req.headers().accept?.includes("vnd.pgrst.object")
                ? profile
                : [profile],
            );
          if (req.method() === "GET") {
            if (state.failedProfileRead)
              return send({ message: "Profile temporarily unavailable" }, 503);
            return sendProfile();
          }
          if (req.method() === "PATCH") {
            if (state.failedProfileWrite)
              return send({ message: "Profile update failed" }, 503);
            if (
              Object.keys(payload || {})
                .sort()
                .join(",") !== "nickname,timezone"
            )
              return send({ message: "Unexpected profile fields" }, 400);
            Object.assign(profile, payload);
            return sendProfile();
          }
          throw Error(`Unexpected profiles request: ${req.method()}`);
        }
        const service = await serviceFor(backend, id);
        if (path.endsWith("/food_transactions")) {
          if (
            url.searchParams.get("user_id") !== `eq.${id}` ||
            url.searchParams.get("reason") !== "eq.habit_reward"
          )
            return send({ code: "42501" }, 403);
          const habit = url.searchParams.get("habit_id")?.slice(3);
          const date = url.searchParams.get("habit_date")?.slice(3);
          const amount = backend.rewards.get(`${id}:${habit}:${date}`);
          return send(amount == null ? [] : [{ amount_delta: amount }]);
        }
        if (path.endsWith("/habit_checkins")) {
          if (
            url.searchParams.get("habits.user_id") !== `eq.${id}` ||
            url.searchParams.get("habits.is_active") !== "eq.true"
          )
            return send({ code: "42501" }, 403);
          await backend.historyGate;
          const all = (await service.listActivities())
            .map((a) => {
              const key = `${id}:${a.id}`;
              if (!backend.checkinIds.has(key))
                backend.checkinIds.set(
                  key,
                  String(backend.checkinIds.size + 1),
                );
              return {
                habit_id: a.habitId,
                activity_id: backend.checkinIds.get(key),
                habit_date: a.habitDate,
                goal_type: a.goalType,
                habits: { user_id: id, is_active: true },
                activity_logs: {
                  quantity: a.quantity,
                  units: { code: cloudUnit(a.unitId) },
                },
              };
            })
            .filter((a) =>
              url.searchParams
                .getAll("habit_date")
                .every((f) =>
                  f.startsWith("gte.")
                    ? a.habit_date >= f.slice(4)
                    : a.habit_date <= f.slice(4),
                ),
            )
            .sort(
              (a, b) =>
                Number(a.activity_id) - Number(b.activity_id) ||
                a.habit_id.localeCompare(b.habit_id),
            );
          const offset = Number(url.searchParams.get("offset") || 0),
            limit = Number(url.searchParams.get("limit") || 500),
            rows = all.slice(offset, offset + limit);
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: {
              "content-range": `${offset}-${Math.max(offset, offset + rows.length - 1)}/${all.length}`,
              "access-control-allow-origin": "*",
              "access-control-expose-headers": "content-range",
            },
            body: JSON.stringify(rows),
          });
        }
        if (path.endsWith("/units"))
          return send([
            { id: 1, code: "min", name: "分鐘" },
            { id: 2, code: "page", name: "頁" },
            { id: 3, code: "count", name: "次" },
          ]);
        if (path.endsWith("/rpc/set_habit_active")) {
          const target = (await service.listHabits()).find(
            (h) => h.id === payload.p_habit_id,
          );
          if (!target || target.revision !== payload.p_expected_revision)
            return send({ code: "40001" }, 409);
          const k = id + ":" + target.id;
          if (payload.p_is_active) backend.inactive.delete(k);
          else backend.inactive.add(k);
          return send({ ...row(target, id), is_active: payload.p_is_active });
        }
        if (path.endsWith("/habits")) {
          if (url.searchParams.get("user_id") !== `eq.${id}`) return send([]);
          const inactive = url.searchParams.get("is_active") === "eq.false";
          return send(
            (await service.listHabits())
              .filter((h) => backend.inactive.has(id + ":" + h.id) === inactive)
              .map((h) => row(h, id)),
          );
        }
        if (path.endsWith("/rpc/list_daily_progress"))
          return send(
            (await service.listHabits({ date: payload.p_date })).map((h) => ({
              habitId: h.id,
              value: h.todayProgress.value,
              isCompleted: h.todayProgress.isCompleted,
            })),
          );
        if (path.endsWith("/rpc/list_activities"))
          return send(
            (
              await service.listActivities({
                date: payload.p_date || undefined,
              })
            ).map(activity),
          );
        if (path.endsWith("/rpc/save_habit_settings")) {
          const input = {
            name: payload.p_name,
            period: payload.p_time_slot,
            iconId: payload.p_icon,
            weekdays: payload.p_weekdays,
            goal:
              payload.p_goal_type === "check"
                ? { type: "check" }
                : {
                    type: "quantity",
                    target: payload.p_target_amount,
                    unitId: localUnit(payload.p_unit_code),
                  },
          };
          let h;
          if (payload.p_habit_id)
            h = await service.updateHabit(payload.p_habit_id, input, {
              expectedRevision: payload.p_expected_revision,
            });
          else {
            h = await service.createHabit(input, {
              requestId: payload.p_request_id,
            });
            const store = backend.stores.get(id),
              data = JSON.parse(store.get(service.storageKey));
            const saved = data.habits.find((item) => item.id === h.id),
              newId = String(++backend.nextId);
            saved.id = newId;
            h.id = newId;
            store.set(service.storageKey, JSON.stringify(data));
          }
          return send(row(h, id));
        }
        if (path.endsWith("/rpc/record_activity")) {
          if ((payload.p_notes || "").length > 300)
            return send(
              {
                code: "22023",
                hint: "INVALID_NOTES",
                details: "notes",
                message: "小記最多 300 字。",
              },
              400,
            );
          const saved = await service.recordActivity(
            {
              habitId: String(payload.p_habit_id),
              quantity: payload.p_quantity,
              occurredAt: payload.p_occurred_at,
              notes: payload.p_notes || "",
            },
            {
              requestId: payload.p_request_id,
              expectedRevision: payload.p_expected_revision,
            },
          );
          // Optional award fixture for the reward dialog contract, not a SQL test.
          if (backend.rewardAmount != null) {
            const h = (
              await service.listHabits({ date: saved.habitDate })
            ).find((h) => h.id === saved.habitId);
            const key = `${id}:${saved.habitId}:${saved.habitDate}`;
            if (h?.todayProgress.isCompleted && !backend.rewards.has(key))
              backend.rewards.set(key, backend.rewardAmount);
          }
          return send(activity(saved));
        }
        throw Error("Unexpected REST path " + path);
      } catch (error) {
        if (!error.code) throw error;
        return send(
          {
            code: error.code === "CONFLICT" ? "40001" : "22023",
            hint: error.code,
            details: error.field,
            message: error.message,
          },
          400,
        );
      }
    },
  );
}
