import { pencil, flight } from "../tour/art.js";
import { post } from "../tour/scene.js";
import { photo } from "../components/pet-photo.js";

import { getFriendshipService } from "../services/friendship-service.js";
import { getAuthService } from "../services/auth-service.js";
import { escapeHTML } from "../utils/html.js";
import { createFriendPetVisit } from "./friend-pet-visit.js";

const escape = (value) => escapeHTML(String(value ?? ""));

const shortId = (id) => `帳號 ${String(id || "").slice(0, 8)}…`;

const nickname = (value) =>
  typeof value === "string" ? value.trim() : "";

function formatTime(value, timezone) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * 在主網站右側掛載好友管理功能。
 * Week 4：增加好友寵物拜訪入口。
 * 不更動原有好友管理流程或 Supabase 資料庫。
 */
export function mountFriendPanel(
  root,
  { account, timezone = "Asia/Taipei" } = {},
) {
  if (!root) throw Error("Missing friend panel container");

  let disposed = false;
  let loading = true;
  let busy = false;
  let errorMessage = "";
  let notice = "";
  let friendCode = "";

  let incoming = [];
  let outgoing = [];
  let friends = [];

  let portraits = new Map();
  const knownNicknames = new Map();

  let searchCode = "";
  let foundUser = null;
  let searchError = "";
  let searching = false;
  let sending = false;
  let searchSequence = 0;
  let refreshSequence = 0;

  // D 組 API 回傳的好友暱稱對照表
  let friendDisplayNames = new Map();

  const controller = new AbortController();

  const service = getFriendshipService({
    expectedUserId: account?.id,
    signal: controller.signal,
  });

  const auth = getAuthService();

  // B 組 Week 4：好友寵物拜訪元件
  const petVisit = createFriendPetVisit(account);

  const dialog = document.createElement("dialog");
  dialog.className = "friend-add-dialog";
  dialog.setAttribute("aria-labelledby", "friend-add-title");
  document.body.appendChild(dialog);

  // 優先使用後端回傳的暱稱
  function displayName(row) {
    const id = row?.counterpartId;

    const name =
      nickname(friendDisplayNames.get(id)) ||
      nickname(row?.counterpartNickname) ||
      nickname(row?.nickname) ||
      nickname(knownNicknames.get(id));

    return name || shortId(id);
  }

  function relationExists(userId) {
    return [...incoming, ...outgoing, ...friends].some(
      (row) => row.counterpartId === userId,
    );
  }

  function requestCard(row, type) {
    const actions =
      type === "incoming"
        ? `
          <div class="friend-row-actions">
            <button
              type="button"
              class="friend-action accept"
              data-friend-action="accept"
              data-id="${escape(row.id)}"
              ${busy ? "disabled" : ""}
            >
              接受
            </button>

            <button
              type="button"
              class="friend-action secondary"
              data-friend-action="reject"
              data-id="${escape(row.id)}"
              ${busy ? "disabled" : ""}
            >
              拒絕
            </button>
          </div>
        `
        : type === "outgoing"
          ? `
            <span class="friend-pending-label">
              等待回覆中
            </span>
          `
          : `
            <div class="friend-row-actions">

              <button
                type="button"
                class="friend-action accept"
                data-friend-action="visit"
                data-id="${escape(row.counterpartId)}"
                ${busy ? "disabled" : ""}
              >
                拜訪寵物
              </button>

              <button
                type="button"
                class="friend-action secondary"
                data-friend-action="remove"
                data-id="${escape(row.id)}"
                ${busy ? "disabled" : ""}
              >
                移除好友
              </button>

            </div>
          `;

    return `
      <div class="friend-person-row ${type === "friends" ? "friend-album" : ""}">
        ${type === "friends" ? photo(portraits.get(row.counterpartId)) : ""}

        <div class="friend-avatar" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="8" r="3.5"></circle>
            <path d="M5 21v-2a7 7 0 0 1 14 0v2"></path>
          </svg>
        </div>

        <div class="friend-person-info">
          <strong>${escape(displayName(row))}</strong>
          <small>
            ${escape(formatTime(row.requestedAt, timezone))}
          </small>
        </div>

        ${actions}

      </div>
    `;
  }

  function section(title, rows, type, emptyText) {
    return `
      <section class="friend-list-card list-${type}">

        <div class="friend-list-title">
          <h2>${escape(title)}</h2>
          <span class="friend-count">${rows.length}</span>
        </div>

        ${
          rows.length
            ? rows.map((row) => requestCard(row, type)).join("")
            : `<p class="friend-empty">${escape(emptyText)}</p>`
        }

      </section>
    `;
  }

  function render() {
    if (disposed) return;

    root.innerHTML = `
      ${pencil}<section class="friend-workspace">

        <div class="friend-page-heading">${flight}${post}
          <div>
            <p class="eyebrow">
              FRIENDS MAKE LITTLE DAYS BRIGHTER
            </p>

            <h1>我的好友</h1>

            <p class="heading-caption">
              分享好友碼，讓彼此的日常多一點陪伴。
            </p>
          </div>

          <button
            type="button"
            class="button primary friend-new-button"
            data-friend-action="open"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="9" cy="8" r="3.2"></circle>
              <path d="M2.5 20v-2a6.5 6.5 0 0 1 13 0v2"></path>
              <path d="M19 9v8m-4-4h8"></path>
            </svg>

            新增好友
          </button>
        </div>

        <section class="friend-own-code">
          <div>
            <p class="friend-small-label">
              MY FRIEND CODE · 我的好友碼
            </p>

            <strong>
              ${escape(
                friendCode ||
                (loading ? "讀取中…" : "暫時未讀到"),
              )}
            </strong>

            <p>
              分享給朋友，對方就能找到你。
            </p>
          </div>

          <button
            type="button"
            class="friend-copy-button"
            data-friend-action="copy"
            ${friendCode ? "" : "disabled"}
          >
            複製好友碼
          </button>
        </section>

        ${
          errorMessage
            ? `
              <p class="friend-alert" role="alert">
                ${escape(errorMessage)}
              </p>
            `
            : ""
        }

        ${
          notice
            ? `
              <p class="friend-notice" role="status">
                ${escape(notice)}
              </p>
            `
            : ""
        }

        <div class="friend-list-header">
          <div>
            <h2>我的好友小天地</h2>
            <p>
              每一份陪伴，都是值得珍惜的小小日常。
            </p>
          </div>

          <button
            type="button"
            class="friend-refresh"
            data-friend-action="refresh"
            ${busy ? "disabled" : ""}
          >
            更新清單
          </button>
        </div>

        ${
          loading
            ? `
              <div class="friend-loading" role="status">
                正在整理好友小天地……
              </div>
            `
            : `
              <div class="friend-list-grid">

                ${section(
                  "我的好友",
                  friends,
                  "friends",
                  "還沒有好友，邀請朋友一起加入吧。",
                )}

                ${section(
                  "收到的邀請",
                  incoming,
                  "incoming",
                  "目前沒有收到好友邀請。",
                )}

                ${section(
                  "已送出的邀請",
                  outgoing,
                  "outgoing",
                  "目前沒有等待回覆的邀請。",
                )}

              </div>
            `
        }

      </section>
    `;
  }

  function renderDialog() {
    if (disposed || !dialog.open) return;

    const isExisting =
      foundUser && relationExists(foundUser.userId);

    dialog.innerHTML = `
      <div class="friend-dialog-content">

        <button
          type="button"
          class="friend-dialog-close"
          data-dialog-action="close"
          aria-label="關閉視窗"
        >
          ×
        </button>

        <div class="friend-dialog-icon" aria-hidden="true">
          ♡
        </div>

        <p class="eyebrow">
          MAKE A NEW FRIEND
        </p>

        <h2 id="friend-add-title">
          尋找新朋友
        </h2>

        <p class="friend-dialog-description">
          輸入朋友的好友碼，找到對方後就可以送出邀請。
        </p>

        <form id="friend-search-form">

          <label for="friend-code-input">
            好友碼
          </label>

          <input
            id="friend-code-input"
            name="friendCode"
            type="text"
            maxlength="64"
            autocomplete="off"
            placeholder="例如 HP-1234ABCD"
            value="${escape(searchCode)}"
            ${searching || sending ? "disabled" : ""}
            required
          />

          <button
            type="submit"
            class="friend-dialog-search-button"
            ${searching || sending ? "disabled" : ""}
          >
            ${searching ? "正在查詢…" : "查詢好友"}
          </button>

        </form>

        ${
          searchError
            ? `
              <p class="friend-dialog-error" role="alert">
                ${escape(searchError)}
              </p>
            `
            : ""
        }

        ${
          foundUser
            ? `
              <div class="friend-search-result">

                <span class="friend-small-label">
                  找到這位朋友
                </span>

                <strong>
                  ${escape(
                    nickname(foundUser.nickname) ||
                    shortId(foundUser.userId),
                  )}
                </strong>

                <p>${escape(searchCode)}</p>

                <button
                  type="button"
                  class="friend-dialog-send-button"
                  data-dialog-action="send"
                  ${isExisting || sending || searching ? "disabled" : ""}
                >
                  ${
                    isExisting
                      ? "已有好友關係或邀請"
                      : sending
                        ? "正在送出…"
                        : "送出邀請"
                  }
                </button>

              </div>
            `
            : ""
        }

      </div>
    `;
  }

  function openDialog() {
    searchSequence++;
    searchCode = "";
    foundUser = null;
    searchError = "";
    searching = false;
    sending = false;

    dialog.innerHTML = "";
    dialog.showModal();
    renderDialog();

    dialog.querySelector("#friend-code-input")?.focus();
  }

  // 讀取好友、邀請與 D 組暱稱 API
  async function refresh() {
    if (disposed) return;

    const sequence = ++refreshSequence;

    loading = true;
    errorMessage = "";
    render();

    try {
      const [requests, accepted, names, profile, photos] =
        await Promise.all([
          service.listFriendRequests(),
          service.listFriends(),
          service.listFriendDisplayNames(),
          auth.getProfile(account.id),
          petVisit.portraits().catch(() => new Map()),
        ]);

      if (
        disposed ||
        sequence !== refreshSequence
      ) {
        return;
      }

      friendCode = profile.friend_code || "";

      incoming = requests.incoming;
      outgoing = requests.outgoing;
      friends = accepted;
      portraits = photos;

      friendDisplayNames = new Map(
        names.map(({ userId, nickname }) => [
          userId.toLowerCase(),
          nickname,
        ]),
      );

      errorMessage = "";
    } catch (error) {
      if (
        disposed ||
        sequence !== refreshSequence
      ) {
        return;
      }

      console.error(
        "好友資料讀取失敗：",
        error,
      );

      errorMessage =
        error.message ||
        "暫時無法讀取好友清單。";
    } finally {
      if (
        !disposed &&
        sequence === refreshSequence
      ) {
        loading = false;
        render();
      }
    }
  }

  async function searchFriend(event) {
    event.preventDefault();

    if (searching || sending) return;

    const form = event.target;
    const code = form.elements.friendCode.value
      .trim()
      .toUpperCase();

    searchCode = code;
    foundUser = null;
    searchError = "";

    if (!code) {
      searchError = "請先輸入好友碼。";
      renderDialog();
      return;
    }

    searching = true;
    const sequence = ++searchSequence;
    renderDialog();

    try {
      const user =
        await service.searchUserByFriendCode(code);

      if (
        disposed ||
        !dialog.open ||
        sequence !== searchSequence
      ) {
        return;
      }

      foundUser = user;

      if (nickname(user.nickname)) {
        knownNicknames.set(
          user.userId,
          nickname(user.nickname),
        );
      }

      if (relationExists(user.userId)) {
        searchError =
          "你們已經有好友關係或待處理的邀請。";
      }
    } catch (error) {
      if (
        disposed ||
        !dialog.open ||
        sequence !== searchSequence
      ) {
        return;
      }

      searchError =
        error.message || "好友搜尋失敗。";
    } finally {
      if (
        !disposed &&
        sequence === searchSequence
      ) {
        searching = false;
        renderDialog();
        render();
      }
    }
  }

  async function sendRequest() {
    if (
      !foundUser ||
      searching ||
      sending ||
      relationExists(foundUser.userId)
    ) {
      return;
    }

    sending = true;
    searchError = "";
    renderDialog();

    try {
      await service.sendFriendRequest(
        foundUser.userId,
      );

      if (disposed) return;

      notice =
        "好友邀請已送出，等待對方回覆。";

      dialog.close();
      await refresh();
    } catch (error) {
      if (disposed) return;

      searchError =
        error.message || "送出好友邀請失敗。";

      renderDialog();
    } finally {
      sending = false;

      if (!disposed && dialog.open) {
        renderDialog();
      }
    }
  }

  async function handleRelation(action, id) {
    if (busy) return;

    const allRows = [
      ...incoming,
      ...outgoing,
      ...friends,
    ];

    const row = allRows.find(
      (item) => item.id === id,
    );

    if (!row) return;

    if (
      action === "remove" &&
      !window.confirm(
        `確定要將「${displayName(row)}」從好友清單移除嗎？`,
      )
    ) {
      return;
    }

    busy = true;
    notice = "";
    errorMessage = "";
    render();

    try {
      if (action === "accept") {
        await service.respondFriendRequest(
          id,
          "accept",
        );

        notice = "已接受好友邀請。";
      } else if (action === "reject") {
        await service.respondFriendRequest(
          id,
          "reject",
        );

        notice = "已拒絕好友邀請。";
      } else if (action === "remove") {
        await service.removeFriend(id);

        notice = "已移除好友。";
      }

      if (disposed) return;

      await refresh();
    } catch (error) {
      if (disposed) return;

      errorMessage =
        error.message || "好友操作未完成。";
    } finally {
      if (!disposed) {
        busy = false;
        render();
      }
    }
  }

  function onPanelClick(event) {
    const button = event.target.closest(
      "[data-friend-action]",
    );

    if (
      !button ||
      disposed ||
      button.disabled
    ) {
      return;
    }

    const action = button.dataset.friendAction;

    if (action === "open") {
      openDialog();

    } else if (action === "visit") {
      // Week 4：只有已接受好友才可拜訪
      const userId = button.dataset.id;

      if (
        friends.some(
          (row) => row.counterpartId === userId,
        )
      ) {
        petVisit.open(userId);
      }

    } else if (action === "copy") {
      if (!friendCode) return;

      void navigator.clipboard
        .writeText(friendCode)
        .then(() => {
          if (!disposed) {
            notice = "好友碼已複製。";
            render();
          }
        })
        .catch(() => {
          if (!disposed) {
            notice =
              "無法自動複製，請手動選取好友碼。";

            render();
          }
        });

    } else if (action === "refresh") {
      void refresh();

    } else if (
      ["accept", "reject", "remove"].includes(
        action,
      )
    ) {
      void handleRelation(
        action,
        button.dataset.id,
      );
    }
  }

  function onDialogClick(event) {
    if (event.target === dialog) {
      dialog.close();
      return;
    }

    const button = event.target.closest(
      "[data-dialog-action]",
    );

    if (!button) return;

    if (
      button.dataset.dialogAction === "close"
    ) {
      dialog.close();
    }

    if (
      button.dataset.dialogAction === "send"
    ) {
      void sendRequest();
    }
  }

  function onDialogClose() {
    searchSequence++;
    searching = false;
  }

  // =================================================
  // 事件註冊
  // =================================================

  root.addEventListener(
    "click",
    onPanelClick,
  );

  dialog.addEventListener(
    "click",
    onDialogClick,
  );

  dialog.addEventListener(
    "submit",
    searchFriend,
  );

  dialog.addEventListener(
    "close",
    onDialogClose,
  );

  void refresh();

  // =================================================
  // 元件解除掛載
  // =================================================

  return () => {
    disposed = true;
    controller.abort();

    // Week 4：關閉好友寵物拜訪元件
    petVisit.dispose();

    root.removeEventListener(
      "click",
      onPanelClick,
    );

    dialog.removeEventListener(
      "click",
      onDialogClick,
    );

    dialog.removeEventListener(
      "submit",
      searchFriend,
    );

    dialog.removeEventListener(
      "close",
      onDialogClose,
    );

    if (dialog.open) {
      dialog.close();
    }

    dialog.remove();
    root.replaceChildren();
  };
}
