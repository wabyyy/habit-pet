import { HabitError } from "../domain/habits.js";
import { toHabitError } from "./c-activity-api.js";

/**
 * C 的雲端寵物 API：包裝 supabase/migrations/202612090001_c_pet_feeding.sql
 * 與 202612140001_c_friend_feeding.sql 的 RPC。
 *
 *   const petApi = createPetApi(sharedClient);
 *   const { foodBalance, pets, petTypes, rules } = await petApi.getOverview();
 *   const pet = await petApi.adoptPet({ typeCode: "cat", name: "麻糬" }, { requestId: crypto.randomUUID() });
 *   const result = await petApi.feedPet(pet.id, { requestId: crypto.randomUUID() });
 *   const { friends } = await petApi.listFriendPets();            // 已接受好友的寵物
 *   await petApi.feedPet(friends[0].pets[0].id, { requestId });    // 好友餵食：每天每隻一次
 *
 * 等級與成長階段由伺服器依 pet_rules 計算；typeCode 對應 B 的素材資料夾（cat、dog），
 * stage 為 baby／young／adult，與 pet-select-page.js 的 STAGES 相同。
 * 達標獎勵在 recordActivity 時由資料庫自動發放，前端不需要另外呼叫。
 */

const PET_CODES = new Set([
  "INSUFFICIENT_FOOD",
  "ALREADY_FED_TODAY",
  "INVALID_PET_TYPE",
  "INVALID_PET_NAME",
]);
const PET_FIELDS = new Set(["typeCode", "name", "petId"]);
const STAGES = new Set(["baby", "young", "adult"]);
const MAX_NAME_LENGTH = 20;

/** 寵物相關的伺服器錯誤；其他錯誤沿用活動 API 的對應方式。 */
export function toPetError(error) {
  if (error instanceof HabitError) return error;
  if (PET_CODES.has(error?.hint) && typeof error.message === "string")
    return new HabitError(
      error.hint,
      error.message,
      PET_FIELDS.has(error.details) ? error.details : undefined,
    );
  if (error?.hint === "NOT_FOUND" && error?.details === "petId")
    return new HabitError(
      "NOT_FOUND",
      typeof error.message === "string"
        ? error.message
        : "找不到這隻寵物，請重新整理。",
      "petId",
    );
  return toHabitError(error);
}

function invalidResponse() {
  return new HabitError("CLOUD_ERROR", "雲端回傳的資料不完整，請重試。");
}

function toCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw invalidResponse();
  return n;
}

export function mapPet(row) {
  if (!row || typeof row !== "object" || row.id == null)
    throw invalidResponse();
  if (!STAGES.has(row.stage)) throw invalidResponse();
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    typeCode: String(row.typeCode ?? ""),
    typeName: String(row.typeName ?? ""),
    imagePath: typeof row.imagePath === "string" ? row.imagePath : "",
    experience: toCount(row.experience),
    level: toCount(row.level),
    stage: row.stage,
    experienceInLevel: toCount(row.experienceInLevel),
    experiencePerLevel: toCount(row.experiencePerLevel),
    adoptedAt: row.adoptedAt,
  };
}

export function mapOverview(data) {
  if (!data || typeof data !== "object") throw invalidResponse();
  if (!Array.isArray(data.pets) || !Array.isArray(data.petTypes))
    throw invalidResponse();
  const rules = data.rules ?? {};
  // Missing balances must not be shown as an empty food bag.
  for (const value of [data.foodBalance, rules.feedCost]) {
    if (
      !["string", "number"].includes(typeof value) ||
      !String(value).trim() ||
      !Number.isSafeInteger(Number(value))
    )
      throw invalidResponse();
  }
  if (Number(rules.feedCost) < 1) throw invalidResponse();
  return {
    foodBalance: toCount(data.foodBalance),
    rules: {
      rewardFood: toCount(rules.rewardFood),
      feedCost: toCount(rules.feedCost),
      feedExperience: toCount(rules.feedExperience),
      experiencePerLevel: toCount(rules.experiencePerLevel),
      youngLevel: toCount(rules.youngLevel),
      adultLevel: toCount(rules.adultLevel),
    },
    pets: data.pets.map(mapPet),
    petTypes: data.petTypes.map((t) => {
      if (!t || typeof t.code !== "string") throw invalidResponse();
      return {
        code: t.code,
        name: String(t.name ?? ""),
        description: String(t.description ?? ""),
        imagePath: typeof t.imagePath === "string" ? t.imagePath : "",
      };
    }),
  };
}

export function mapFeedResult(data) {
  if (!data || typeof data !== "object") throw invalidResponse();
  if (!STAGES.has(data.stageBefore) || !STAGES.has(data.stageAfter))
    throw invalidResponse();
  return {
    pet: mapPet(data.pet),
    foodBalance: toCount(data.foodBalance),
    experienceGained: toCount(data.experienceGained),
    levelBefore: toCount(data.levelBefore),
    levelAfter: toCount(data.levelAfter),
    levelsGained: toCount(data.levelsGained),
    stageBefore: data.stageBefore,
    stageAfter: data.stageAfter,
    stageChanged: data.stageChanged === true,
    friendFeed: data.friendFeed === true,
    feedDate: typeof data.feedDate === "string" ? data.feedDate : null,
  };
}

export function mapFriendPets(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.friends))
    throw invalidResponse();
  return {
    foodBalance: toCount(data.foodBalance),
    feedCost: toCount(data.feedCost),
    feedExperience: toCount(data.feedExperience),
    friends: data.friends.map((f) => {
      if (!f?.userId || !Array.isArray(f.pets)) throw invalidResponse();
      return {
        userId: String(f.userId),
        nickname: typeof f.nickname === "string" ? f.nickname : "",
        today: String(f.today ?? ""),
        pets: f.pets.map((p) => ({ ...mapPet(p), fedToday: p.fedToday === true })),
      };
    }),
  };
}

export function mapHabitStats(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.habits))
    throw invalidResponse();
  const statCount = (value) => {
    if (
      !["number", "string"].includes(typeof value) ||
      (typeof value === "string" && !value.trim())
    )
      throw invalidResponse();
    return toCount(value);
  };
  return {
    today: String(data.today ?? ""),
    completedDays: statCount(data.completedDays),
    habits: data.habits.map((h) => {
      if (h?.habitId == null) throw invalidResponse();
      return {
        habitId: String(h.habitId),
        currentStreak: statCount(h.currentStreak),
        longestStreak: statCount(h.longestStreak),
        completedDays: statCount(h.completedDays),
        totalQuantity: statCount(h.totalQuantity),
        unitId: String(h.unitId ?? ""),
        unitLabel: String(h.unitLabel ?? ""),
      };
    }),
  };
}

export function createPetApi(client, { signal } = {}) {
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
      throw toPetError(error);
    }
    if (result.error) throw toPetError(result.error);
    return result.data;
  }

  function requireRequestId(requestId) {
    if (!requestId)
      throw new HabitError(
        "REQUEST_CONFLICT",
        "缺少送出識別碼，請重新開啟畫面。",
      );
  }

  return {
    /** 飼料餘額、成長規則、我的寵物（含等級與階段）、可領養的種類。 */
    async getOverview() {
      return mapOverview(await call("get_pet_overview", {}));
    },

    async adoptPet({ typeCode, name } = {}, { requestId } = {}) {
      requireRequestId(requestId);
      const trimmed = String(name ?? "").trim();
      const length = Array.from(trimmed).length;
      if (length < 1 || length > MAX_NAME_LENGTH)
        throw new HabitError(
          "INVALID_PET_NAME",
          "寵物名字需為 1 到 20 個字。",
          "name",
        );
      if (!typeCode)
        throw new HabitError(
          "INVALID_PET_TYPE",
          "請選擇寵物種類。",
          "typeCode",
        );
      const data = await call("adopt_pet", {
        p_type_code: String(typeCode),
        p_name: trimmed,
        p_request_id: requestId,
      });
      return mapPet(data);
    },

    /**
     * 餵自己或已接受好友的寵物，都用自己的飼料；同一 requestId 重送不會重複扣飼料。
     * 好友的寵物每天（主人時區）只能餵一次，第二次為 ALREADY_FED_TODAY；
     * 回傳的 friendFeed／feedDate 表示是否為好友餵食與主人時區的日期。
     */
    async feedPet(petId, { requestId } = {}) {
      if (!/^\d+$/.test(String(petId ?? "")))
        throw new HabitError(
          "NOT_FOUND",
          "找不到這隻寵物，請重新整理。",
          "petId",
        );
      requireRequestId(requestId);
      const data = await call("feed_pet", {
        p_pet_id: String(petId),
        p_request_id: requestId,
      });
      return mapFeedResult(data);
    },

    /** 已接受的好友、他們的寵物，以及我今天是否已餵過（fedToday）。 */
    async listFriendPets() {
      return mapFriendPets(await call("list_friend_pets", {}));
    },

    /** 每個啟用習慣的連續達標、最長連續、累積達標天數與累積量。 */
    async listHabitStats() {
      return mapHabitStats(await call("list_habit_stats", {}));
    },
  };
}
