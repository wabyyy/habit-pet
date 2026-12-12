import { getSharedSupabaseClient } from "./supabase-client.js";

const COLUMNS =
  "id::text,requester_id,recipient_id,status,requested_at,responded_at";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const IDENTIFIER = /^[a-z_][a-z_0-9]*$/i;
const isUuid = (value) => typeof value === "string" && UUID.test(value);
const productionRpcContract = {
  search: {
    codeParam: "p_friend_code",
    userIdField: "user_id",
    nicknameField: "nickname",
  },
  respond: {
    idParam: "p_friendship_id",
    decisionParam: "p_response",
    accept: "accepted",
    reject: "declined",
  },
  remove: { idParam: "p_friendship_id" },
};
const messages = {
  UNAUTHENTICATED: "請先登入好友功能。",
  SESSION_CHANGED: "登入狀態已改變，請重新載入好友功能。",
  INVALID_FRIEND_CODE: "請輸入有效的好友碼。",
  FRIEND_CODE_NOT_FOUND: "找不到此好友碼。",
  SELF_REQUEST: "無法邀請自己。",
  INVALID_RECIPIENT: "找不到這位邀請對象。",
  INVALID_REQUEST: "好友關係編號無效。",
  INVALID_DECISION: "請選擇接受或拒絕。",
  INVALID_PAGE: "清單分頁範圍無效。",
  DUPLICATE_REQUEST: "你們之間已有好友關係或邀請，請重新讀取清單。",
  FORBIDDEN: "找不到可供你操作的好友關係。",
  CONFLICT: "好友關係已更新，請重新讀取清單。",
  RPC_CONTRACT_REQUIRED: "好友功能尚待確認資料庫介面。",
  INVALID_RESPONSE: "好友服務回傳的資料不符預期。",
  CLOUD_ERROR: "好友操作未完成，請重新讀取清單後再試。",
};

export class FriendshipError extends Error {
  constructor(code) {
    super(messages[code]);
    this.name = "FriendshipError";
    this.code = code;
  }
}

const fail = (code) => new FriendshipError(code);

function databaseError(error, status, rpcName) {
  if (status === 401 || ["PGRST301", "PGRST303", "28000"].includes(error?.code))
    return fail("UNAUTHENTICATED");
  if (
    rpcName === "respond_friend_request" && error?.code === "P0001" &&
    error.message === "Request not found, unauthorized, or already handled"
  ) return fail("CONFLICT");
  switch (error?.code) {
    case "23505":
      return fail("DUPLICATE_REQUEST");
    case "23503":
      return fail("INVALID_RECIPIENT");
    case "42501":
    case "P0002":
      return fail("FORBIDDEN");
    case "40001":
      return fail("CONFLICT");
    case "PGRST202":
    case "42883":
      return fail("RPC_CONTRACT_REQUIRED");
    default:
      return fail(status === 403 ? "FORBIDDEN" : "CLOUD_ERROR");
  }
}

function normalizeId(value) {
  if (typeof value !== "string" && !Number.isSafeInteger(value)) return null;
  const id = String(value ?? "");
  return /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n
    ? id
    : null;
}

function formatRow(row, actor) {
  const id = normalizeId(row?.id);
  if (
    !id ||
    !isUuid(row?.requester_id) ||
    !isUuid(row?.recipient_id) ||
    typeof row.status !== "string" ||
    typeof row.requested_at !== "string" ||
    !(row.responded_at === null || typeof row.responded_at === "string")
  ) {
    throw fail("INVALID_RESPONSE");
  }
  const requesterId = row.requester_id.toLowerCase();
  const recipientId = row.recipient_id.toLowerCase();
  if (actor !== requesterId && actor !== recipientId) throw fail("FORBIDDEN");
  return {
    id,
    requesterId,
    recipientId,
    counterpartId: actor === requesterId ? recipientId : requesterId,
    status: row.status,
    requestedAt: row.requested_at,
    respondedAt: row.responded_at,
  };
}

/** The verified Production RPC contract is used unless an operation is overridden. */
export function createFriendshipService(
  client,
  { rpcContract, expectedUserId, signal } = {},
) {
  if (
    typeof client?.auth?.getUser !== "function" ||
    typeof client.from !== "function" ||
    typeof client.rpc !== "function"
  ) {
    throw new TypeError("A shared Supabase client is required");
  }

  function checkActive() {
    if (signal?.aborted) throw fail("SESSION_CHANGED");
  }

  async function currentUser(expected = expectedUserId) {
    checkActive();
    let response;
    try {
      response = await client.auth.getUser();
    } catch {
      throw fail("CLOUD_ERROR");
    }
    checkActive();
    const { data, error } = response;
    if (
      error?.name === "AuthSessionMissingError" ||
      error?.status === 401 ||
      error?.status === 403 ||
      (!error && !data?.user)
    ) {
      throw fail("UNAUTHENTICATED");
    }
    if (error) throw fail("CLOUD_ERROR");
    if (!isUuid(data?.user?.id)) throw fail("INVALID_RESPONSE");
    const actor = data.user.id.toLowerCase();
    if (expected != null && actor !== expected) throw fail("SESSION_CHANGED");
    return actor;
  }

  async function execute(query, rpcName) {
    checkActive();
    let result;
    try {
      result = await (signal ? query.abortSignal(signal) : query);
    } catch {
      checkActive();
      throw fail("CLOUD_ERROR");
    }
    checkActive();
    if (result.error) throw databaseError(result.error, result.status, rpcName);
    return result.data;
  }

  function scoped(actor) {
    return client
      .from("friendships")
      .select(COLUMNS)
      .or(`requester_id.eq.${actor},recipient_id.eq.${actor}`);
  }

  async function readRelation(id, actor) {
    const data = await execute(scoped(actor).eq("id", id).maybeSingle());
    if (data === null) return null;
    const row = formatRow(data, actor);
    if (row.id !== id) throw fail("INVALID_RESPONSE");
    return row;
  }

  function readContract(operation, identifierFields) {
    const contract =
      rpcContract?.[operation] ?? productionRpcContract[operation];
    if (
      !contract ||
      identifierFields.some(
        (field) =>
          typeof contract[field] !== "string" ||
          !IDENTIFIER.test(contract[field]),
      )
    )
      throw fail("RPC_CONTRACT_REQUIRED");
    return contract;
  }

  async function list(status, { offset = 0, limit = 50 } = {}) {
    const actor = await currentUser();
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger(offset + limit)
    )
      throw fail("INVALID_PAGE");
    const data = await execute(
      scoped(actor)
        .eq("status", status)
        .order("requested_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + limit - 1),
    );
    if (!Array.isArray(data)) throw fail("INVALID_RESPONSE");
    const rows = data.map((row) => formatRow(row, actor));
    if (rows.some((row) => row.status !== status))
      throw fail("INVALID_RESPONSE");
    return { actor, rows };
  }

  async function writeRpc(actor, name, args) {
    await currentUser(actor);
    const data = await execute(client.rpc(name, args), name);
    await currentUser(actor);
    return data;
  }

  return {
    async searchUserByFriendCode(input) {
      const actor = await currentUser();
      const code = typeof input === "string" ? input.trim().toUpperCase() : "";
      if (!/^[A-Z0-9][A-Z0-9-]{2,63}$/.test(code))
        throw fail("INVALID_FRIEND_CODE");
      const contract = readContract("search", ["codeParam", "userIdField"]);
      if (contract.nicknameField != null)
        readContract("search", ["nicknameField"]);
      const data = await execute(
        client.rpc("search_user_by_friend_code", {
          [contract.codeParam]: code,
        }),
      );
      if (data === null || (Array.isArray(data) && data.length === 0))
        throw fail("FRIEND_CODE_NOT_FOUND");
      if (Array.isArray(data) && data.length !== 1)
        throw fail("INVALID_RESPONSE");
      const row = Array.isArray(data) ? data[0] : data;
      const userId = row?.[contract.userIdField];
      if (!isUuid(userId)) throw fail("INVALID_RESPONSE");
      if (userId.toLowerCase() === actor) throw fail("SELF_REQUEST");
      const nickname = contract.nicknameField
        ? row[contract.nicknameField]
        : null;
      return {
        userId: userId.toLowerCase(),
        nickname: typeof nickname === "string" ? nickname : null,
      };
    },

    async sendFriendRequest(recipient) {
      const actor = await currentUser();
      if (!isUuid(recipient)) throw fail("INVALID_RECIPIENT");
      const target = recipient.toLowerCase();
      if (actor === target) throw fail("SELF_REQUEST");
      const data = await writeRpc(actor, "send_friend_request", {
        p_recipient_id: target,
      });
      if (!Array.isArray(data) || data.length !== 1)
        throw fail("INVALID_RESPONSE");
      const row = formatRow(data[0], actor);
      if (
        row.requesterId !== actor ||
        row.recipientId !== target ||
        row.status !== "pending"
      ) {
        throw fail("INVALID_RESPONSE");
      }
      return row;
    },

    async listFriendRequests(page) {
      const { actor, rows } = await list("pending", page);
      return {
        incoming: rows.filter((row) => row.recipientId === actor),
        outgoing: rows.filter((row) => row.requesterId === actor),
      };
    },

    async listFriends(page) {
      return (await list("accepted", page)).rows;
    },

    async listFriendDisplayNames() {
      const actor = await currentUser();
      const rows = await execute(client.rpc("get_friend_display_names"));
      await currentUser(actor);
      if (!Array.isArray(rows)) throw fail("INVALID_RESPONSE");
      return rows.map((row) => {
        if (
          !isUuid(row?.user_id) ||
          row.user_id.toLowerCase() === actor ||
          (row.nickname !== null && typeof row.nickname !== "string")
        ) {
          throw fail("INVALID_RESPONSE");
        }
        return {
          userId: row.user_id.toLowerCase(),
          nickname: row.nickname?.trim() || null,
        };
      });
    },

    async respondFriendRequest(requestId, decision) {
      const actor = await currentUser();
      const id = normalizeId(requestId);
      if (!id) throw fail("INVALID_REQUEST");
      if (decision !== "accept" && decision !== "reject")
        throw fail("INVALID_DECISION");
      const contract = readContract("respond", ["idParam", "decisionParam"]);
      const value = contract[decision];
      if (
        contract.idParam === contract.decisionParam ||
        typeof value !== "string" ||
        !value
      ) {
        throw fail("RPC_CONTRACT_REQUIRED");
      }
      const row = await readRelation(id, actor);
      if (!row || row.recipientId !== actor) throw fail("FORBIDDEN");
      if (row.status !== "pending") throw fail("CONFLICT");
      const result = await writeRpc(actor, "respond_friend_request", {
        [contract.idParam]: id,
        [contract.decisionParam]: value,
      });
      if (result !== value) {
        if (result === contract.accept || result === contract.reject)
          throw fail("CONFLICT");
        throw fail("INVALID_RESPONSE");
      }
      const updated = await readRelation(id, actor);
      const expectedStatus =
        decision === "accept"
          ? "accepted"
          : (contract.rejectedStatus ?? contract.reject);
      if (
        !(decision === "reject" && updated === null) &&
        updated?.status !== expectedStatus
      ) {
        throw fail("CONFLICT");
      }
      return updated;
    },

    async removeFriend(requestId) {
      const actor = await currentUser();
      const id = normalizeId(requestId);
      if (!id) throw fail("INVALID_REQUEST");
      const contract = readContract("remove", ["idParam"]);
      const row = await readRelation(id, actor);
      if (!row) throw fail("FORBIDDEN");
      if (row.status !== "accepted") throw fail("CONFLICT");
      const result = await writeRpc(actor, "remove_friend", {
        [contract.idParam]: id,
      });
      if (result === false) throw fail("CONFLICT");
      if (result !== true) throw fail("INVALID_RESPONSE");
      if ((await readRelation(id, actor))?.status === "accepted")
        throw fail("CONFLICT");
      return true;
    },
  };
}

/**
 * @param {import("./contracts.js").FriendshipServiceOptions} [options]
 * @returns {import("./contracts.js").FriendshipService}
 */
export function getFriendshipService(options) {
  return createFriendshipService(getSharedSupabaseClient(), options);
}
