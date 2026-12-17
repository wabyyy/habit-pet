import { getSharedSupabaseClient } from "./supabase-client.js";

const messages = {
  UNAUTHENTICATED: "請先登入，才能查看寵物資料。",
  SESSION_CHANGED: "登入狀態已改變，請重新開啟好友畫面。",
  INVALID_PET_ID: "寵物識別碼無效。",
  FORBIDDEN: "目前沒有權限查看這筆寵物資料。",
  CLOUD_SETUP_PENDING: "雲端餵食紀錄尚未完成設定。",
  INVALID_RESPONSE: "雲端回傳的寵物資料不完整。",
  CLOUD_ERROR: "無法讀取寵物資料，請稍後再試。",
};

export class FriendVisitError extends Error {
  constructor(code) {
    super(messages[code]);
    this.name = "FriendVisitError";
    this.code = code;
  }
}

function isBigintId(id) {
  return (
    typeof id === "string" &&
    /^[1-9]\d{0,18}$/.test(id) &&
    BigInt(id) <= 9223372036854775807n
  );
}

function mapFeedingEntry(row) {
  if (
    !isBigintId(row?.id) ||
    (row.feederNickname !== null && typeof row.feederNickname !== "string") ||
    typeof row.occurredAt !== "string" ||
    !Number.isFinite(Date.parse(row.occurredAt))
  )
    throw new FriendVisitError("INVALID_RESPONSE");
  return {
    id: row.id,
    feederNickname: row.feederNickname?.trim() || null,
    occurredAt: row.occurredAt,
  };
}

/** @returns {import("./contracts.js").FriendVisitService} */
export function createFriendVisitService(
  client,
  { expectedUserId, signal } = {},
) {
  if (
    typeof client?.auth?.getUser !== "function" ||
    typeof client.rpc !== "function"
  )
    throw new TypeError("A shared Supabase client is required");

  function assertLive() {
    if (signal?.aborted) throw new FriendVisitError("SESSION_CHANGED");
  }

  async function currentUser(expected = expectedUserId) {
    assertLive();
    let result;
    try {
      result = await client.auth.getUser();
    } catch {
      assertLive();
      throw new FriendVisitError("CLOUD_ERROR");
    }
    assertLive();
    const { data, error } = result;
    if (
      error?.name === "AuthSessionMissingError" ||
      error?.status === 401 ||
      error?.status === 403
    )
      throw new FriendVisitError(
        expected ? "SESSION_CHANGED" : "UNAUTHENTICATED",
      );
    if (error) throw new FriendVisitError("CLOUD_ERROR");
    if (!data?.user?.id)
      throw new FriendVisitError(
        expected ? "SESSION_CHANGED" : "UNAUTHENTICATED",
      );
    if (expected && data.user.id !== expected)
      throw new FriendVisitError("SESSION_CHANGED");
    return data.user.id;
  }

  async function listPetFeedingHistory(petId) {
    if (!isBigintId(petId)) throw new FriendVisitError("INVALID_PET_ID");
    const actorId = await currentUser();
    let result;
    try {
      const query = client.rpc("list_pet_feeding_history", { p_pet_id: petId });
      result = await (signal ? query.abortSignal(signal) : query);
    } catch {
      assertLive();
      throw new FriendVisitError("CLOUD_ERROR");
    }
    await currentUser(actorId);
    const { data, error, status } = result;
    if (error?.code === "42501" || status === 403)
      throw new FriendVisitError("FORBIDDEN");
    if (status === 401) throw new FriendVisitError("UNAUTHENTICATED");
    if (["PGRST202", "42883"].includes(error?.code))
      throw new FriendVisitError("CLOUD_SETUP_PENDING");
    if (error) throw new FriendVisitError("CLOUD_ERROR");
    if (!Array.isArray(data)) throw new FriendVisitError("INVALID_RESPONSE");
    return data.map(mapFeedingEntry);
  }

  return { listPetFeedingHistory };
}

/** @param {import("./contracts.js").FriendVisitServiceOptions} [options] */
export function getFriendVisitService(options) {
  return createFriendVisitService(getSharedSupabaseClient(), options);
}
