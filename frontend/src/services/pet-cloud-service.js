import { HabitError } from "../domain/habits.js";
import { getSharedSupabaseClient } from "./supabase-client.js";
import { createPetApi } from "./c-pet-api.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const invalid = () =>
  new HabitError("CLOUD_ERROR", "雲端寵物資料暫時無法使用，請重新讀取。");
function integer(value, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) throw invalid();
}
function validatePet(pet) {
  if (!/^\d+$/.test(pet.id) || !["cat", "dog"].includes(pet.typeCode))
    throw invalid();
  for (const key of ["experience", "experienceInLevel"]) integer(pet[key]);
  for (const key of ["level", "experiencePerLevel"]) integer(pet[key], 1);
  if (pet.experienceInLevel >= pet.experiencePerLevel) throw invalid();
  return pet;
}
function validateOverview(value) {
  integer(value.foodBalance);
  for (const number of Object.values(value.rules)) integer(number, 1);
  if (
    value.rules.youngLevel < 2 ||
    value.rules.adultLevel <= value.rules.youngLevel
  )
    throw invalid();
  value.pets.forEach(validatePet);
  return value;
}

/** One verified account and one cancellable lifetime; no local pet fallback. */
export function createPetCloudService(
  user,
  { client = getSharedSupabaseClient() } = {},
) {
  if (!uuid.test(user?.id || ""))
    throw new HabitError("UNAUTHENTICATED", "請先登入，才能讀取小夥伴。");
  const controller = new AbortController();
  const api = createPetApi(client, { signal: controller.signal });
  const changed = () =>
    new HabitError("UNAUTHENTICATED", "登入狀態已改變，請重新登入。");
  async function run(operation) {
    if (controller.signal.aborted) throw changed();
    const { data, error } = await client.auth.getUser();
    if (controller.signal.aborted || error || data?.user?.id !== user.id)
      throw changed();
    const result = await operation();
    if (controller.signal.aborted) throw changed();
    return result;
  }
  return {
    mode: "supabase",
    accountId: user.id,
    timezone: "UTC",
    preferencesKey: `habit-pet:appearance:v1:user:${user.id}`,
    refreshKey: `habit-pet:refresh:v1:user:${user.id}`,
    getOverview: () =>
      run(async () => validateOverview(await api.getOverview())),
    // 讀取已接受好友的寵物及每日餵食狀態
    listFriendPets: () =>
      run(async () => api.listFriendPets()),
    adoptPet: (input, options) =>
      run(async () => validatePet(await api.adoptPet(input, options))),
    feedPet: (petId, options) =>
      run(async () => {
        const result = await api.feedPet(petId, options);
        validatePet(result.pet);
        if (result.pet.id !== String(petId)) throw invalid();
        integer(result.foodBalance);
        integer(result.experienceGained, 1);
        return result;
      }),
    dispose: () => controller.abort(),
  };
}
