import { HabitError } from "../domain/habits.js";
import { getSharedSupabaseClient } from "./supabase-client.js";
import { createSupabaseHabitService } from "./supabase-habit-service.js";
import { createActivityApi } from "./c-activity-api.js";
import { createPetApi } from "./c-pet-api.js";
import { createHabitStatsService } from "./habit-stats-service.js";
import { createSupabaseJournalService } from "./journal-service.js";
import { createDailyCompletionService } from "./daily-completion-service.js";

/** One verified account, one request lifetime, using the shared Auth client. */
export async function createAccountCloudService(
  user,
  { client = getSharedSupabaseClient() } = {},
) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      user?.id || "",
    )
  ) {
    throw new HabitError("UNAUTHENTICATED", "請先登入，才能讀取你的日常。");
  }
  const controller = new AbortController();
  try {
    const { data: profile, error } = await client
      .from("profiles")
      .select("id,nickname,timezone")
      .eq("id", user.id)
      .maybeSingle()
      .abortSignal(controller.signal);
    if (
      error ||
      !profile ||
      profile.id !== user.id ||
      typeof profile.timezone !== "string"
    ) {
      throw new HabitError(
        "CLOUD_PROFILE_ERROR",
        "暫時無法讀取帳號資料，請稍後重試。",
      );
    }
    try {
      new Intl.DateTimeFormat("zh-TW", { timeZone: profile.timezone });
    } catch {
      throw new HabitError(
        "CLOUD_PROFILE_ERROR",
        "帳號時區暫時無法使用，請聯絡專案負責人。",
      );
    }
    const options = { signal: controller.signal };
    const service = createSupabaseHabitService(client, {
      ...options,
      expectedUserId: user.id,
      timezone: profile.timezone,
      activityApi: createActivityApi(client, options),
    });
    service.accountNickname = profile.nickname;
    const changed = () => new HabitError("UNAUTHENTICATED", "登入狀態已改變。");
    async function verifyOwner() {
      if (controller.signal.aborted) throw changed();
      const { data: authData, error: authError } = await client.auth.getUser();
      if (
        authError ||
        authData?.user?.id !== user.id ||
        controller.signal.aborted
      )
        throw changed();
    }
    // A reward is one credit. The balance also includes earlier credits and meals.
    const petApi = createPetApi(client, options);
    service.getFeedingStatus = async () => {
      await verifyOwner();
      const {
        foodBalance,
        rules: { feedCost },
      } = await petApi.getOverview();
      await verifyOwner();
      return { foodBalance, feedCost };
    };
    // Read the existing award transaction; the server remains the only issuer.
    service.getHabitReward = async (habitId, habitDate) => {
      await verifyOwner();
      const { data, error } = await client
        .from("food_transactions")
        .select("amount_delta")
        .eq("user_id", user.id)
        .eq("habit_id", String(habitId))
        .eq("habit_date", habitDate)
        .eq("reason", "habit_reward")
        .maybeSingle()
        .abortSignal(controller.signal);
      if (controller.signal.aborted) throw changed();
      if (error) throw new HabitError("CLOUD_ERROR", "暫時無法確認飼料獎勵。");
      if (!data) return null;
      const amount = Number(data.amount_delta);
      if (!Number.isSafeInteger(amount) || amount <= 0)
        throw new HabitError("CLOUD_ERROR", "飼料獎勵資料格式不正確。");
      return amount;
    };
    service.getDailyCompletion = createDailyCompletionService(client, {
      ...options,
      expectedUserId: user.id,
      timezone: profile.timezone,
      listHabits: service.listHabits,
    });
    service.listHabitStats = createHabitStatsService(client, {
      ...options,
      expectedUserId: user.id,
      timezone: profile.timezone,
    });
    service.journals = createSupabaseJournalService(client, {
      ...options,
      expectedUserId: user.id,
    });
    service.dispose = () => controller.abort();
    return service;
  } catch (error) {
    controller.abort();
    throw error instanceof HabitError
      ? error
      : new HabitError(
          "CLOUD_ERROR",
          "暫時無法讀取帳號資料，請確認網路後再試。",
        );
  }
}
