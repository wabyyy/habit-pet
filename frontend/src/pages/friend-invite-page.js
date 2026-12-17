
import { getAuthService } from "../services/auth-service.js";
import { getFriendshipService } from "../services/friendship-service.js";

const escapeHTML = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);

// 沒有暱稱時，顯示縮短的帳號 ID
const userLabel = (id) =>
  id ? `帳號 ${String(id).slice(0, 8)}…` : "好友";

const dateLabel = (value) => {
  if (!value) return "";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("zh-TW", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
};

// 避免把空白暱稱當作有效名稱
const normalizeNickname = (value) =>
  typeof value === "string" ? value.trim() : "";

export async function initFriendInvite(app) {
  if (!app) {
    throw new Error("找不到好友邀請頁面容器");
  }

  const auth = getAuthService();

  let controller = new AbortController();
  let service = null;
  let accountId = null;
  let profile = null;

  let found = null;
  let incoming = [];
  let outgoing = [];
  let accepted = [];

  let query = "";
  let notice = "";
  let errorNotice = false;
  let loading = true;
  let busy = false;
  let disposed = false;
  let sequence = 0;

  // 保存透過合法好友搜尋取得的暱稱，僅供目前頁面使用
  const knownNicknames = new Map();

  const alive = (n) => !disposed && sequence === n;

  // 顯示優先順序：
  // 1. 好友 API 回傳的暱稱
  // 2. 搜尋好友時取得的暱稱
  // 3. 帳號 ID
  function label(row) {
    const nickname = normalizeNickname(
      row.nickname ?? row.counterpartNickname
    );

    if (nickname) {
      return nickname;
    }

    const cachedNickname = normalizeNickname(
      knownNicknames.get(row.counterpartId)
    );

    if (cachedNickname) {
      return cachedNickname;
    }

    return userLabel(row.counterpartId);
  }

  function list(title, rows, type, empty) {
    return `
      <section class="friend-card">
        <h3>${title}（${rows.length}）</h3>

        ${
          rows.length
            ? `
              <ul class="friend-list">
                ${rows.map((row) => {
                  const controls =
                    type === "incoming"
                      ? `
                        <div>
                          <button
                            type="button"
                            class="friend-primary"
                            data-action="accept"
                            data-id="${escapeHTML(row.id)}"
                            ${busy ? "disabled" : ""}
                          >
                            接受
                          </button>

                          <button
                            type="button"
                            class="friend-secondary"
                            data-action="reject"
                            data-id="${escapeHTML(row.id)}"
                            ${busy ? "disabled" : ""}
                          >
                            拒絕
                          </button>
                        </div>
                      `
                      : type === "accepted"
                        ? `
                          <button
                            type="button"
                            class="friend-secondary"
                            data-action="remove"
                            data-id="${escapeHTML(row.id)}"
                            ${busy ? "disabled" : ""}
                          >
                            移除好友
                          </button>
                        `
                        : `
                          <span class="friend-status">
                            等待回覆
                          </span>
                        `;

                  return `
                    <li>
                      <div>
                        <strong>
                          ${escapeHTML(label(row))}
                        </strong>

                        <span>
                          ${escapeHTML(dateLabel(row.requestedAt))}
                        </span>
                      </div>

                      ${controls}
                    </li>
                  `;
                }).join("")}
              </ul>
            `
            : `
              <p class="friend-empty">${empty}</p>
            `
        }
      </section>
    `;
  }

  function render() {
    if (disposed) return;

    app.innerHTML = `
      <main class="friend-shell">

        <header class="friend-header">
          <div class="friend-logo" aria-hidden="true">🌱</div>

          <h1>慢慢日常</h1>
          <p>LITTLE STEPS, LOVELY DAYS</p>

          <nav aria-label="主要導覽">
            <a href="./index.html">今日習慣</a>
            ・ 
            <a href="./pet-preview.html">小夥伴</a>
            ・ 
            <a href="./auth-preview.html#profile">我的帳號</a>
          </nav>
        </header>

        <section class="friend-intro">
          <p class="friend-eyebrow">GROW TOGETHER</p>

          <h2>邀請好友，一起養成習慣</h2>

          <p>
            輸入好友碼找到朋友，送出好友邀請。
          </p>
        </section>

        <div class="friend-layout">

          <section class="friend-card">
            <h3>我的好友碼</h3>

            <p>
              <strong>
                ${escapeHTML(
                  profile?.friend_code ||
                  (accountId ? "尚未取得好友碼" : "請先登入")
                )}
              </strong>
            </p>

            <p class="friend-help">
              分享好友碼，讓朋友可以搜尋你。
            </p>
          </section>

          <section class="friend-card">
            <h3>尋找好友</h3>

            <form
              id="friend-search-form"
              class="friend-search-form"
            >
              <label for="friend-code">好友碼</label>

              <div class="friend-search-row">
                <input
                  id="friend-code"
                  name="friendCode"
                  type="text"
                  maxlength="64"
                  autocomplete="off"
                  placeholder="輸入好友碼"
                  value="${escapeHTML(query)}"
                  required
                  ${!service || loading || busy ? "disabled" : ""}
                >

                <button
                  class="friend-primary"
                  type="submit"
                  ${!service || loading || busy ? "disabled" : ""}
                >
                  查詢
                </button>
              </div>
            </form>

            ${
              found
                ? `
                  <div class="friend-result">
                    <div
                      class="friend-result-avatar"
                      aria-hidden="true"
                    >
                      🐾
                    </div>

                    <div class="friend-result-info">
                      <strong>
                        ${escapeHTML(
                          normalizeNickname(found.nickname) ||
                          userLabel(found.userId)
                        )}
                      </strong>

                      <span>${escapeHTML(query)}</span>
                    </div>

                    <button
                      type="button"
                      class="friend-primary"
                      id="friend-send"
                      ${
                        busy ||
                        [...incoming, ...outgoing, ...accepted].some(
                          (row) => row.counterpartId === found.userId
                        )
                          ? "disabled"
                          : ""
                      }
                    >
                      送出邀請
                    </button>
                  </div>
                `
                : ""
            }

            <p
              class="friend-notice ${
                errorNotice ? "friend-error" : ""
              }"
              role="status"
              aria-live="polite"
            >
              ${escapeHTML(
                loading ? "正在讀取好友資料……" : notice
              )}
            </p>

            ${
              !accountId && !loading
                ? `
                  <p>
                    <a href="./auth-preview.html#login">
                      前往登入
                    </a>
                  </p>
                `
                : ""
            }
          </section>

          ${list(
            "收到的邀請",
            incoming,
            "incoming",
            "目前沒有收到的邀請。"
          )}

          ${list(
            "已送出的邀請",
            outgoing,
            "outgoing",
            "目前沒有送出的邀請。"
          )}

          ${list(
            "我的好友",
            accepted,
            "accepted",
            "目前還沒有好友。"
          )}

        </div>

        <p class="friend-demo-note">
          好友名稱優先顯示暱稱，未取得暱稱時顯示帳號識別碼。
          所有邀請由正式雲端服務處理。
        </p>

        <button
          class="friend-secondary"
          type="button"
          data-action="refresh"
          ${!service || loading || busy ? "disabled" : ""}
        >
          重新整理
        </button>

      </main>
    `;
  }

  async function refresh() {
    const [requests, friends] = await Promise.all([
      service.listFriendRequests(),
      service.listFriends(),
    ]);

    incoming = requests.incoming;
    outgoing = requests.outgoing;
    accepted = friends;

    // 如果後端之後提供暱稱，就記錄並用於其他清單
    for (const row of [
      ...incoming,
      ...outgoing,
      ...accepted,
    ]) {
      const nickname = normalizeNickname(
        row.nickname ?? row.counterpartNickname
      );

      if (nickname && row.counterpartId) {
        knownNicknames.set(row.counterpartId, nickname);
      }
    }
  }

  async function start() {
    const run = ++sequence;

    controller.abort();
    controller = new AbortController();

    loading = true;
    busy = false;
    accountId = null;
    service = null;
    profile = null;
    found = null;

    incoming = [];
    outgoing = [];
    accepted = [];

    knownNicknames.clear();

    notice = "";
    errorNotice = false;

    render();

    try {
      const user = await auth.getUser();

      if (!alive(run)) return;

      if (!user) {
        loading = false;
        notice = "請先登入，再使用好友功能。";
        errorNotice = true;
        render();
        return;
      }

      accountId = user.id;

      service = getFriendshipService({
        expectedUserId: user.id,
        signal: controller.signal,
      });

      const results = await Promise.allSettled([
        auth.getProfile(user.id),
        refresh(),
      ]);

      if (!alive(run)) return;

      if (results[0].status === "fulfilled") {
        profile = results[0].value;
      }

      if (results[1].status === "rejected") {
        notice =
          results[1].reason?.message ||
          "好友服務暫時無法使用。";

        errorNotice = true;
      }
    } catch (error) {
      if (!alive(run)) return;

      notice =
        error.message ||
        "讀取登入狀態失敗。";

      errorNotice = true;
    } finally {
      if (alive(run)) {
        loading = false;
        render();
      }
    }
  }

  async function perform(task, message) {
    if (!service || busy || loading) return;

    const run = sequence;

    busy = true;
    render();

    try {
      await task();

      if (!alive(run)) return;

      await refresh();

      if (!alive(run)) return;

      notice = message;
      errorNotice = false;
    } catch (error) {
      if (!alive(run)) return;

      notice =
        error?.message ||
        "操作未完成。";

      errorNotice = true;

      try {
        await refresh();
      } catch {
        // 保留最近一次成功讀取的清單
      }
    } finally {
      if (alive(run)) {
        busy = false;
        render();
      }
    }
  }

  async function onSubmit(event) {
    const form = event.target;

    if (
      !(form instanceof HTMLFormElement) ||
      form.id !== "friend-search-form"
    ) {
      return;
    }

    event.preventDefault();

    if (!service || busy || loading) return;

    query = String(
      form.elements.namedItem("friendCode")?.value || ""
    ).trim().toUpperCase();

    const run = sequence;

    found = null;
    busy = true;
    render();

    try {
      const result =
        await service.searchUserByFriendCode(query);

      if (!alive(run)) return;

      found = result;

      // 保存搜尋 API 已合法提供的暱稱
      const nickname = normalizeNickname(result.nickname);

      if (nickname && result.userId) {
        knownNicknames.set(result.userId, nickname);
      }

      const alreadyConnected = [
        ...incoming,
        ...outgoing,
        ...accepted,
      ].some(
        (row) => row.counterpartId === result.userId
      );

      notice = alreadyConnected
        ? "這位使用者已有好友關係或待處理的邀請。"
        : "找到好友，可以送出邀請。";

      errorNotice = false;
    } catch (error) {
      if (!alive(run)) return;

      notice =
        error.message ||
        "搜尋失敗。";

      errorNotice = true;
    } finally {
      if (alive(run)) {
        busy = false;
        render();
      }
    }
  }

  function onClick(event) {
    if (!(event.target instanceof Element)) return;

    const btn = event.target.closest(
      "[data-action], #friend-send"
    );

    if (
      !btn ||
      !app.contains(btn) ||
      busy ||
      loading ||
      btn.disabled
    ) {
      return;
    }

    const action = btn.dataset.action || "send";
    const id = btn.dataset.id;

    if (action === "refresh") {
      void perform(
        () => Promise.resolve(),
        "好友資料已更新。"
      );
    } else if (action === "send" && found) {
      const userId = found.userId;

      void perform(
        () => service.sendFriendRequest(userId),
        "好友邀請已送出。"
      );
    } else if (
      action === "accept" ||
      action === "reject"
    ) {
      void perform(
        () => service.respondFriendRequest(id, action),
        action === "accept"
          ? "已接受好友邀請。"
          : "已拒絕好友邀請。"
      );
    } else if (
      action === "remove" &&
      window.confirm("確定移除這位好友？")
    ) {
      void perform(
        () => service.removeFriend(id),
        "已移除好友。"
      );
    }
  }

  const onFocus = () => {
    if (
      !disposed &&
      service &&
      !busy &&
      !loading
    ) {
      void perform(
        () => Promise.resolve(),
        "好友資料已更新。"
      );
    }
  };

  const { data } = auth.onAuthStateChange(
    (event, session) => {
      if (disposed) return;

      if (
        event === "SIGNED_OUT" ||
        (
          event === "SIGNED_IN" &&
          session?.user?.id !== accountId
        )
      ) {
        // 避免在 Supabase 驗證回呼中直接等待 SDK
        setTimeout(() => {
          if (!disposed) {
            void start();
          }
        }, 0);
      }
    }
  );

  app.addEventListener("submit", onSubmit);
  app.addEventListener("click", onClick);
  window.addEventListener("focus", onFocus);

  await start();

  return () => {
    disposed = true;
    ++sequence;

    controller.abort();

    data.subscription.unsubscribe();

    app.removeEventListener("submit", onSubmit);
    app.removeEventListener("click", onClick);
    window.removeEventListener("focus", onFocus);

    app.replaceChildren();
  };
}
