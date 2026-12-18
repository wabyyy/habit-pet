import { getSharedSupabaseClient } from "../services/supabase-client.js";
import { escapeHTML } from "../utils/html.js";

// B 組畫面層：呼叫 D 組已提供的 list_pet_feeding_history RPC。
// D 組 PR #21 合併後，可改接 getFriendVisitService().listPetFeedingHistory()。
const safe = (v) => escapeHTML(String(v ?? ""));
const validPetId = (id) => typeof id === "string" && /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n;

function localTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "時間未提供";
  return new Intl.DateTimeFormat("zh-TW", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(date);
}

export function createPetFeedingHistory({ expectedUserId } = {}) {
  const client = getSharedSupabaseClient();
  let root = null;
  let petId = null;
  let disposed = false;
  let controller = null;
  let sequence = 0;
  let entries = [];
  let status = "loading";
  let errorText = "";

  const onClick = (event) => {
    const button = event.target.closest("[data-history-refresh]");
    if (button && root?.contains(button) && !button.disabled) void refresh();
  };

  function render() {
    if (!root || disposed) return;
    const rows = entries.map((entry) => `
      <li class="pet-history-row">
        <span class="pet-history-person">${safe(entry.feederNickname?.trim() || "好友")}</span>
        <time datetime="${safe(entry.occurredAt)}">${safe(localTime(entry.occurredAt))}</time>
      </li>
    `).join("");
    root.innerHTML = `
      <div class="pet-history-head">
        <div><h3>好友來訪紀錄</h3><p>最近 20 筆幫牠餵食的紀錄 · 時間依目前裝置時區顯示</p></div>
        <button type="button" data-history-refresh ${status === "loading" ? "disabled" : ""}>重新讀取</button>
      </div>
      ${status === "loading" ? '<p class="pet-history-note" role="status">正在讀取好友的心意…</p>' : ""}
      ${status === "error" ? `<p class="pet-history-error" role="alert">${safe(errorText)}</p>` : ""}
      ${status === "ready" && !entries.length ? '<p class="pet-history-note">目前還沒有好友來餵食，期待第一位訪客。</p>' : ""}
      ${status === "ready" && entries.length ? `<ol class="pet-history-list">${rows}</ol>` : ""}
    `;
  }

  async function listHistory(signal) {
    if (!validPetId(petId)) throw new Error("寵物識別碼無效。");
    const checkSession = async () => {
      const { data, error } = await client.auth.getUser();
      if (signal.aborted || error || !data?.user?.id || data.user.id !== expectedUserId) {
        throw new Error("登入狀態已變更，請重新登入。");
      }
    };
    await checkSession();
    const query = client.rpc("list_pet_feeding_history", { p_pet_id: petId });
    const { data, error, status: httpStatus } = await query.abortSignal(signal);
    await checkSession();
    if (error) {
      if (httpStatus === 403 || error.code === "42501") throw new Error("只有寵物主人能查看這份紀錄。");
      if (["PGRST202", "42883"].includes(error.code)) throw new Error("D 組餵食紀錄 API 尚未在目前資料庫啟用。");
      throw new Error("目前無法讀取好友餵食紀錄，請稍後重試。");
    }
    if (!Array.isArray(data)) throw new Error("餵食紀錄資料格式不正確。");
    return data.map((item) => {
      if (!item || typeof item.id !== "string" ||
        (item.feederNickname != null && typeof item.feederNickname !== "string") ||
        typeof item.occurredAt !== "string" || !Number.isFinite(Date.parse(item.occurredAt))) {
        throw new Error("餵食紀錄資料格式不正確。");
      }
      return item;
    }).slice(0, 20);
  }

  async function refresh() {
    if (!root || !petId || disposed) return;
    controller?.abort();
    controller = new AbortController();
    const run = ++sequence;
    const signal = controller.signal;
    status = "loading";
    errorText = "";
    render();
    try {
      const result = await listHistory(signal);
      if (disposed || signal.aborted || run !== sequence) return;
      entries = result;
      status = "ready";
    } catch (error) {
      if (disposed || signal.aborted || run !== sequence) return;
      entries = [];
      status = "error";
      errorText = error.message || "暫時無法讀取紀錄。";
    }
    render();
  }

  function clear() {
    sequence++;
    controller?.abort();
    controller = null;
    if (root) root.removeEventListener("click", onClick);
    root = null;
    petId = null;
  }

  return {
    mount(container, id) {
      if (disposed || !container) return;
      clear();
      root = container;
      petId = String(id);
      entries = [];
      root.addEventListener("click", onClick);
      void refresh();
    },
    clear,
    dispose() { clear(); disposed = true; },
  };
}
