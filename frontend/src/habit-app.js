
import { renderDemoReset, DEMO_RESET_TOKEN } from "./components/demo-reset.js";
import { wallTime, instantFromWall } from "./domain/activities.js";
import {
  renderActivityEditor,
  updateActivityPreview,
} from "./components/activity-editor.js";
import { createActivitiesPage } from "./pages/activities-page.js";
import {
  PERIODS,
  ICONS,
  UNITS,
  normalizeHabit,
  dateInZone,
  shiftDate,
  weekday,
  scheduledOn,
  scheduleLabel,
  targetLabel,
  newId,
} from "./domain/habits.js";
import { getHabitService } from "./services/habit-service.js";
import {
  illustration as art,
  sleepyCat,
  vine,
} from "./components/illustrations.js";
import { escapeHTML, weekdayText } from "./utils/html.js";
import { createHabitRowRenderer } from "./components/habit-row.js";
import { createTodayPage } from "./pages/today-page.js";
import { createSettingsPage } from "./pages/settings-page.js";
import { createHabitEditor } from "./components/habit-editor.js";
import { createHabitRewardDialog } from "./components/habit-reward-dialog.js";
import { mountFriendPanel } from "./pages/friend-panel.js";

/** 掛載習慣管理主網站。 */
export function mountHabitApp(
  root,
  { service, timezone = service?.timezone || "Asia/Taipei", account } = {},
) {
  if (!root) throw Error("Habit app requires a container");
  service ||= getHabitService({ timezone });

  let state = {
    view: "today",
    date: dateInZone(new Date(), timezone),
    habits: [],
    units: UNITS,
    loading: true,
    error: null,
    modal: null,
    saving: false,
    message: "",
    activities: [],
    activityError: null,
    allActivities: false,
    activityReady: service.activityReady === true,
    activityNotesMaxLength: service.activityNotesMaxLength || 600,
    todayDate: dateInZone(new Date(), timezone),
  };

  let disposed = false;
  let loadSequence = 0;
  let messageTimer;
  let lastFocus = null;
  let previousOverflow = "";
  let disposeFriendPanel = null;

  const today = () => dateInZone(new Date(), timezone);

  const dateLabel = (d) =>
    new Intl.DateTimeFormat("zh-TW", {
      month: "long",
      day: "numeric",
      weekday: "long",
      timeZone: "UTC",
    }).format(new Date(d + "T12:00:00Z"));

  const e = escapeHTML;

  const habitRewardDialog = createHabitRewardDialog();
  const habitRow = createHabitRowRenderer({ state });

  const todayView = createTodayPage({
    state,
    today,
    dateLabel,
    habitRow,
    timezone,
  });

  const settingsView = createSettingsPage({
    state,
    habitRow,
  });

  const renderHabitModal = createHabitEditor({
    root,
    state,
    draftSummary,
  });

  const canResetDemo =
    service.mode === "local" &&
    typeof service.resetDemoData === "function";

  const renderModal = (focus) => {
    if (state.modal?.kind === "activity") {
      renderActivityEditor({ root, state, timezone, focus });
    } else if (state.modal?.kind === "reset") {
      renderDemoReset({ root, state, focus });
    } else {
      renderHabitModal(focus);
    }
  };

  const activitiesView = createActivitiesPage({
    state,
    timezone,
    activityReady: state.activityReady,
  });

  const viewLabels = {
    today: "今日習慣",
    settings: "習慣設定",
    activities: "活動紀錄",
    friends: "好友",
  };

  // 主網站導覽列
  const nav = () => `
    <button
      class="nav-link ${state.view === "today" ? "active" : ""}"
      data-view="today"
      ${state.view === "today" ? 'aria-current="page"' : ""}
    >
      ${art("sun")}
      <span>今日習慣</span>
    </button>

    <button
      class="nav-link ${state.view === "settings" ? "active" : ""}"
      data-view="settings"
      ${state.view === "settings" ? 'aria-current="page"' : ""}
    >
      ${art("grid")}
      <span>習慣設定</span>
    </button>

    <button
      class="nav-link ${state.view === "activities" ? "active" : ""}"
      data-view="activities"
      ${state.view === "activities" ? 'aria-current="page"' : ""}
    >
      ${art("clock")}
      <span>活動紀錄</span>
    </button>

    <a class="nav-link" href="./pet-preview.html">
      ${art("paw")}
      <span>小夥伴</span>
    </a>

    <button
      class="nav-link ${state.view === "friends" ? "active" : ""}"
      data-view="friends"
      ${state.view === "friends" ? 'aria-current="page"' : ""}
    >
      ${art("friends")}
      <span>好友</span>
    </button>
  `;

  const accountControls = () =>
    account
      ? `<div class="account-controls">
          <a
            class="account-profile"
            href="auth-preview.html#profile"
            aria-label="個人資料"
          >${e(account.nickname || account.email || "我的帳號")}</a>
          <button class="account-sign-out" data-account-action="sign-out">
            登出
          </button>
          <span class="account-message" data-account-message role="status"></span>
        </div>`
      : "";

  // =================================================
  // 主網站版面
  // =================================================

  function shell() {
    // 每次換頁時，先清除前一次的好友元件
    disposeFriendPanel?.();
    disposeFriendPanel = null;

    root.innerHTML = `
      <div class="habit-workspace">
        <aside class="sidebar">
          <a class="brand" href="#today" data-view="today">
            <img class="art-icon" src="assets/brand-mark.svg" alt="" />
            <span>
              慢慢日常
              <small>LITTLE STEPS, LOVELY DAYS</small>
            </span>
          </a>

          <div class="sidebar-heading">
            我 的 生 活 小 本 本
          </div>

          <nav aria-label="主要導覽">
            ${nav()}
          </nav>

          <div class="sidebar-bottom">
            ${art("leaf")}
            <p>
              不用一下子變得很厲害，<br>
              每天一點點，就很好。
            </p>
            <span class="byline">一份只屬於你的日常</span>
          </div>

          ${vine()}
        </aside>

        <div class="workspace-main">
          <header class="topbar">
            <a
              href="#today"
              data-view="today"
              class="mobile-brand"
            >
              <img class="art-icon" src="assets/brand-mark.svg" alt="" />
              慢慢日常
            </a>

            <span class="breadcrumb">
              我的生活小本本
              <span class="slash">／</span>
              ${viewLabels[state.view]}
            </span>

            <span class="local-indicator">
              ${art("pen")}
              ${service.mode === "supabase" ? "雲端帳號" : "本機紀錄"}
            </span>

            ${accountControls()}
          </header>

          <div class="mobile-tabs">
            <nav aria-label="手機導覽">
              ${nav()}
            </nav>
          </div>

          <main
            class="page-content"
            id="habit-main"
            aria-busy="${state.loading}"
          >
            ${pageBody()}
          </main>

          <footer class="app-footer">
            <span>
              ${
                service.mode === "supabase"
                  ? "習慣與活動已儲存在你的帳號，其他裝置重新整理即可查看。"
                  : account
                    ? "測試版：此帳號的習慣與活動僅保存在這個瀏覽器，尚未跨裝置同步。"
                    : "內含示範習慣；設定與活動只保存在此瀏覽器。"
              }
            </span>

            ${
              canResetDemo
                ? `<button
                    class="text-button reset-demo-button"
                    data-action="reset-demo"
                  >重設本機測試資料</button>`
                : ""
            }

            <a href="handoff.html" target="_blank" rel="noopener">
              專題交付說明
            </a>
          </footer>
        </div>
      </div>

      <div
        class="toast ${state.message ? "visible" : ""}"
        role="status"
        aria-live="polite"
      >
        ${e(state.message)}
      </div>

      <div class="modal-layer"></div>
    `;

    // 好友分頁由 friend-panel.js 負責顯示
    if (state.view === "friends") {
      const container = root.querySelector("#friend-workspace");

      if (container) {
        try {
          disposeFriendPanel = mountFriendPanel(container, {
            account,
          });
        } catch (error) {
          console.error("好友頁面無法載入：", error);

          container.innerHTML = `
            <section class="empty-card error-card" role="alert">
              <h2>好友頁面暫時無法開啟</h2>
              <p>請確認好友元件及服務已正確安裝。</p>
              <button
                class="button secondary"
                data-action="reload"
              >
                重新載入
              </button>
            </section>
          `;
        }
      }
    } else {
      renderModal(false);
    }
  }

  function pageBody() {
    // 好友使用獨立元件，保留左側與上方共用版面
    if (state.view === "friends") {
      return `<div id="friend-workspace"></div>`;
    }

    if (state.view === "activities") {
      return `
        <div class="page-heading">
          <div>
            <p class="eyebrow">EVERY LITTLE STEP COUNTS</p>
            <h1>日子裡，留下的小腳印。</h1>
            <p class="heading-caption">
              把每一份努力，慢慢收進生活裡。
            </p>
          </div>

          <button class="button primary" data-action="record">
            ${art("plus")}記錄活動
          </button>
        </div>

        ${
          state.loading
            ? loading()
            : state.error
              ? errorView()
              : activitiesView()
        }
      `;
    }

    return `
      <div class="page-heading">
        <div>
          <p class="eyebrow">
            ${
              state.view === "today"
                ? "A LITTLE BETTER, EVERY DAY"
                : "MY LITTLE PROMISES"
            }
          </p>

          <h1>
            ${
              state.view === "today"
                ? state.date === today()
                  ? "今天，也慢慢來。"
                  : "這天，也照自己的步調。"
                : "讓喜歡的日常，慢慢發生。"
            }
          </h1>

          <p class="heading-caption">
            ${
              state.view === "today"
                ? "照顧好每一件小事，也照顧好自己。"
                : "把想做的事，變成每天的小小約定。"
            }
          </p>
        </div>

        <button class="button primary" data-action="new">
          ${art("plus")}新增習慣
        </button>
      </div>

      ${
        state.loading
          ? loading()
          : state.error
            ? errorView()
            : state.view === "today"
              ? todayView()
              : settingsView()
      }
    `;
  }

  function loading() {
    return `
      <div
        class="loading-state"
        role="status"
        aria-label="正在讀取習慣"
      >
        <div class="skeleton wide"></div>
        <div class="skeleton"></div>
        <div class="skeleton"></div>
        <p>正在翻開你的小本本……</p>
      </div>
    `;
  }

  function errorView() {
    return `
      <section class="empty-card error-card">
        <span class="empty-art">${art("book")}</span>
        <h2>小本本暫時沒翻開</h2>
        <p role="alert">${e(state.error.message)}</p>
        <button class="button secondary" data-action="reload">
          再試一次
        </button>
      </section>
    `;
  }

  // =================================================
  // 讀取頁面資料
  // =================================================

  async function load() {
    // 好友分頁不需要讀取習慣資料
    if (state.view === "friends") {
      ++loadSequence;
      state.loading = false;
      state.error = null;
      shell();
      return;
    }

    const seq = ++loadSequence;

    state.todayDate = today();
    state.loading = true;
    state.error = null;

    shell();

    try {
      state.activityError = null;

      const [units, habits, activities] = await Promise.all([
        service.listUnits(),

        service.listHabits({
          date: state.date,
        }),

        state.activityReady
          ? service
              .listActivities({
                date: state.allActivities
                  ? undefined
                  : state.date,
              })
              .catch((error) => ({ error }))
          : [],
      ]);

      if (disposed || seq !== loadSequence) return;

      state.units = units;
      state.habits = habits;
      state.activities = activities.error ? [] : activities;
      state.activityError = activities.error || null;
      state.loading = false;

      shell();
    } catch (error) {
      if (disposed || seq !== loadSequence) return;

      state.error = error;
      state.loading = false;
      shell();
    }
  }

  function notify(message) {
    state.message = message;

    const box = root.querySelector(".toast");

    if (box) {
      box.textContent = message;
      box.classList.add("visible");
    }

    clearTimeout(messageTimer);

    messageTimer = setTimeout(() => {
      state.message = "";
      root.querySelector(".toast")?.classList.remove("visible");
    }, 3800);
  }

  // =================================================
  // 習慣編輯
  // =================================================

  function openEditor(id, period = "morning") {
    const h = id
      ? state.habits.find((h) => h.id === id)
      : null;

    if (id && !h) return;

    lastFocus = document.activeElement;
    previousOverflow = document.body.style.overflow;

    state.modal = {
      kind: "habit",
      id: h?.id || null,
      revision: h?.revision,
      requestId: newId(),
      error: null,

      draft: h
        ? {
            name: h.name,
            period: h.period,
            iconId: h.iconId,
            weekdays: [...h.weekdays],
            goal: structuredClone(h.goal),
          }
        : {
            name: "",
            period,
            iconId: "book",
            weekdays: [1, 2, 3, 4, 5, 6, 7],
            goal: { type: "check" },
          },

      targetBuffer:
        h?.goal.type === "quantity"
          ? h.goal.target
          : 60,

      unitBuffer:
        h?.goal.type === "quantity"
          ? h.goal.unitId
          : state.units[0]?.id || "minute",
    };

    document.body.style.overflow = "hidden";
    renderModal(true);
  }

  function openActivity(id) {
    if (!state.activityReady) {
      notify("雲端活動功能仍在準備中，請稍後再試。");
      return;
    }

    if (state.date > today()) {
      notify("這天還沒到，完成小約定後再記下來吧。");
      return;
    }

    const h =
      state.habits.find((h) => h.id === id) ||
      state.habits.find((h) => scheduledOn(h, state.date));

    if (!h) {
      notify("先新增一個習慣，再把努力記下來吧。");
      return;
    }

    lastFocus = document.activeElement;
    previousOverflow = document.body.style.overflow;

    state.modal = {
      kind: "activity",
      revision: h.revision,
      requestId: newId(),
      error: null,

      draft: {
        habitId: h.id,
        quantity: "",
        occurredAt:
          state.date === today()
            ? wallTime(new Date(), timezone)
            : state.date + "T12:00",
        notes: "",
      },
    };

    document.body.style.overflow = "hidden";
    renderModal(true);
  }

  function syncActivityDraft() {
    const form = root.querySelector("#activity-form");

    if (!form || state.modal?.kind !== "activity") return;

    state.modal.draft = {
      habitId: form.elements.habitId.value,
      quantity: form.elements.quantity?.value || "",
      occurredAt: form.elements.occurredAt.value,
      notes: form.elements.notes.value,
    };
  }

  // =================================================
  // 活動紀錄 + 首次達標飼料獎勵
  // =================================================

  async function saveActivity() {
    if (state.saving || state.modal?.kind !== "activity") return;

    syncActivityDraft();

    const m = state.modal;
    const habitId = m.draft.habitId;
    const habitDate = m.draft.occurredAt.slice(0, 10);

    const habitBefore = state.habits.find(
      (h) => h.id === habitId
    );

    const habitName = habitBefore?.name || "今日習慣";
    let activitySaved = false;

    try {
      const input = {
        habitId,
        quantity: Number(m.draft.quantity),
        occurredAt: instantFromWall(
          m.draft.occurredAt,
          timezone
        ),
        notes: m.draft.notes,
      };

      state.saving = true;
      m.error = null;
      renderModal(false);

      // 記錄前先確認是否已領過飼料
      let rewardBefore = null;
      let rewardCheckReady = false;

      if (typeof service.getHabitReward === "function") {
        try {
          rewardBefore = await service.getHabitReward(
            habitId,
            habitDate
          );

          rewardCheckReady = true;
        } catch (error) {
          console.warn(
            "無法讀取打卡前的飼料獎勵：",
            error
          );
        }
      }

      if (disposed) return;

      // 由後端儲存活動並自動發放獎勵
      await service.recordActivity(input, {
        requestId: m.requestId,
        expectedRevision: m.revision,
      });

      activitySaved = true;

      if (disposed) return;

      // 記錄成功後確認是否獲得新的獎勵
      let newRewardAmount = null;

      if (
        rewardCheckReady &&
        rewardBefore === null &&
        typeof service.getHabitReward === "function"
      ) {
        try {
          newRewardAmount = await service.getHabitReward(
            habitId,
            habitDate
          );
        } catch (error) {
          console.warn(
            "無法讀取打卡後的飼料獎勵：",
            error
          );
        }
      }

      if (disposed) return;

      state.saving = false;
      state.modal = null;
      document.body.style.overflow = previousOverflow;
      state.date = habitDate;

      await load();

      if (disposed) return;

      const h = state.habits.find(
        (h) => h.id === habitId
      );

      notify(
        h?.todayProgress?.isCompleted
          ? "記下來了，這天的小約定達標了！"
          : "這份努力，已經好好記下來了。"
      );

      root.querySelector('[data-action="record"]')?.focus();

      // 只有確定新獎勵入帳才顯示彈窗
      if (
        rewardCheckReady &&
        rewardBefore === null &&
        Number.isSafeInteger(newRewardAmount) &&
        newRewardAmount > 0
      ) {
        habitRewardDialog.show({
          habitName,
          amount: newRewardAmount,
        });
      }
    } catch (error) {
      if (disposed) return;

      state.saving = false;

      // 活動成功後不可因畫面錯誤而重複送出
      if (activitySaved) {
        state.modal = null;
        document.body.style.overflow = previousOverflow;

        notify(
          "活動已記錄成功，但畫面更新失敗，請重新整理。"
        );
        return;
      }

      m.error = error;
      renderModal(false);

      const field =
        error.field &&
        [...root.querySelectorAll("#activity-form [name]")].find(
          (el) => el.name === error.field
        );

      if (field) {
        field.setAttribute("aria-invalid", "true");
        field.focus();
      }
    }
  }

  // =================================================
  // 重設示範資料
  // =================================================

  function openDemoReset() {
    if (!canResetDemo || state.saving) return;

    lastFocus = document.activeElement;
    previousOverflow = document.body.style.overflow;

    state.modal = {
      kind: "reset",
      error: null,
    };

    document.body.style.overflow = "hidden";
    renderModal(true);
  }

  async function resetDemo() {
    if (
      !canResetDemo ||
      state.saving ||
      state.modal?.kind !== "reset"
    ) {
      return;
    }

    state.saving = true;
    state.modal.error = null;
    renderModal(false);

    try {
      await service.resetDemoData();

      if (disposed) return;

      state.saving = false;
      state.modal = null;
      document.body.style.overflow = previousOverflow;

      state.date = today();
      state.view = "today";
      state.allActivities = false;

      await load();

      notify(
        "已恢復 4 個示範習慣與 0 筆活動，可以重新測試了。"
      );

      root.querySelector(
        '[data-action="reset-demo"]'
      )?.focus();
    } catch (error) {
      if (disposed) return;

      state.saving = false;

      if (state.modal) {
        state.modal.error = error;
        renderModal(false);
      }
    }
  }

  function closeEditor() {
    if (state.saving) return;

    state.modal = null;
    document.body.style.overflow = previousOverflow;

    const layer = root.querySelector(".modal-layer");
    if (layer) layer.innerHTML = "";

    if (lastFocus?.isConnected) {
      lastFocus.focus();
    }
  }

  function draftSummary() {
    const d = state.modal.draft;

    return `${
      PERIODS.find((p) => p.id === d.period)?.label || "早上"
    } · ${scheduleLabel(d.weekdays)} · ${
      d.goal.type === "check"
        ? "完成即可勾選"
        : `${d.goal.target || "—"} ${
            state.units.find(
              (u) => u.id === d.goal.unitId
            )?.label || ""
          }`
    }`;
  }

  function syncDraftFromForm() {
    if (!state.modal) return;

    const form = root.querySelector("#habit-form");
    if (!form) return;

    const m = state.modal;
    m.draft.name = form.elements.name.value;

    if (m.draft.goal.type === "quantity") {
      m.targetBuffer = Number(
        form.elements.target.value
      );
      m.unitBuffer = form.elements.unitId.value;

      m.draft.goal = {
        type: "quantity",
        target: m.targetBuffer,
        unitId: m.unitBuffer,
      };
    }
  }

  function refreshPreview() {
    const m = state.modal;

    root.querySelector(
      "[data-preview-name]"
    ).textContent =
      m.draft.name.trim() || "你的小小約定";

    root.querySelector(
      "[data-preview-summary]"
    ).textContent = draftSummary();
  }

  async function saveForm() {
    if (state.saving || !state.modal) return;

    syncDraftFromForm();

    const m = state.modal;

    try {
      const input = normalizeHabit(
        m.draft,
        state.units
      );

      state.saving = true;
      m.error = null;
      renderModal(false);

      if (m.id) {
        await service.updateHabit(m.id, input, {
          expectedRevision: m.revision,
        });
      } else {
        await service.createHabit(input, {
          requestId: m.requestId,
        });
      }

      if (disposed) return;

      state.saving = false;
      state.modal = null;
      document.body.style.overflow = previousOverflow;

      await load();

      notify(
        m.id
          ? "小約定更新好了，繼續照自己的步調來。"
          : "新的小約定，已放進你的日常。"
      );

      if (lastFocus?.isConnected) {
        lastFocus.focus();
      }
    } catch (error) {
      if (disposed) return;

      state.saving = false;

      if (state.modal) {
        state.modal.error = error;
        renderModal(false);

        const field =
          error.field &&
          [...root.querySelectorAll("[name]")].find(
            (el) => el.name === error.field
          );

        if (field) {
          field.setAttribute("aria-invalid", "true");
          field.focus();
        }
      }
    }
  }

  // =================================================
  // 點擊事件
  // =================================================

  async function onClick(event) {
    const button = event.target.closest("button,a");

    if (!button || !root.contains(button)) return;

    // 左側與手機版導覽
    if (button.dataset.view) {
      event.preventDefault();

      if (state.saving) return;

      const nextView = button.dataset.view;

      if (
        !["today", "settings", "activities", "friends"].includes(
          nextView
        )
      ) {
        return;
      }

      // 切換頁面前才關閉原本的編輯器
      if (state.modal) closeEditor();

      if (state.view === nextView) return;

      state.view = nextView;
      state.message = "";

      await load();
      return;
    }

    if (button.dataset.date) {
      state.date = button.dataset.date;
      await load();
      return;
    }

    const action = button.dataset.action;

    if (action === "reset-demo") {
      openDemoReset();
      return;
    }

    if (action === "record") {
      openActivity(button.dataset.id);
      return;
    }

    if (
      action === "history-all" ||
      action === "history-day"
    ) {
      state.allActivities = action === "history-all";
      await load();
      return;
    }

    if (action === "new") {
      openEditor(
        null,
        button.dataset.period || "morning"
      );
      return;
    }

    if (action === "edit") {
      openEditor(button.dataset.id);
      return;
    }

    if (action === "close") {
      closeEditor();
      return;
    }

    if (action === "reload") {
      await load();
      return;
    }

    if (action === "today") {
      state.date = today();
      await load();
      return;
    }

    if (
      action === "previous-week" ||
      action === "next-week"
    ) {
      state.date = shiftDate(
        state.date,
        action === "previous-week" ? -7 : 7
      );

      await load();
      return;
    }

    if (
      !state.modal ||
      state.modal.kind !== "habit" ||
      state.saving
    ) {
      return;
    }

    syncDraftFromForm();

    const d = state.modal.draft;

    if (button.dataset.icon) {
      d.iconId = button.dataset.icon;
    }

    if (button.dataset.periodChoice) {
      d.period = button.dataset.periodChoice;
    }

    if (button.dataset.weekday) {
      const day = Number(button.dataset.weekday);

      d.weekdays = d.weekdays.includes(day)
        ? d.weekdays.filter((n) => n !== day)
        : [...d.weekdays, day].sort(
            (a, b) => a - b
          );
    }

    if (button.dataset.goal) {
      d.goal =
        button.dataset.goal === "check"
          ? { type: "check" }
          : {
              type: "quantity",
              target: state.modal.targetBuffer,
              unitId: state.modal.unitBuffer,
            };
    }

    if (
      button.dataset.icon ||
      button.dataset.periodChoice ||
      button.dataset.weekday ||
      button.dataset.goal
    ) {
      state.modal.error = null;

      const selector = button.dataset.icon
        ? `[data-icon="${button.dataset.icon}"]`
        : button.dataset.periodChoice
          ? `[data-period-choice="${button.dataset.periodChoice}"]`
          : button.dataset.weekday
            ? `[data-weekday="${button.dataset.weekday}"]`
            : `[data-goal="${button.dataset.goal}"]`;

      renderModal(false);
      root.querySelector(selector)?.focus();
    }
  }

  function onInput(event) {
    if (
      event.target.name === "historyDate" &&
      event.type === "change" &&
      /^\d{4}-\d{2}-\d{2}$/.test(event.target.value)
    ) {
      state.date = event.target.value;
      load();
      return;
    }

    if (event.target.closest("#activity-form")) {
      syncActivityDraft();

      if (
        event.target.name === "habitId" &&
        event.type === "change"
      ) {
        state.modal.draft.quantity = "";

        state.modal.revision = state.habits.find(
          (h) => h.id === state.modal.draft.habitId
        )?.revision;

        renderModal(false);

        root.querySelector(
          "[name=habitId]"
        )?.focus();
      } else {
        updateActivityPreview(root, state, timezone);
      }

      return;
    }

    if (!event.target.closest("#habit-form")) {
      return;
    }

    syncDraftFromForm();
    refreshPreview();
  }

  function onSubmit(event) {
    if (event.target.id === "reset-demo-form") {
      event.preventDefault();
      resetDemo();
      return;
    }

    if (event.target.id === "activity-form") {
      event.preventDefault();
      saveActivity();
      return;
    }

    if (event.target.id === "habit-form") {
      event.preventDefault();
      saveForm();
    }
  }

  function onKeydown(event) {
    if (!state.modal) return;

    if (event.key === "Escape") {
      event.preventDefault();
      closeEditor();
      return;
    }

    if (event.key === "Tab") {
      const dialog = root.querySelector(".habit-dialog");
      if (!dialog) return;

      const elements = [
        ...dialog.querySelectorAll(
          "button,input,select,textarea"
        ),
      ].filter(
        (el) =>
          !el.disabled &&
          el.getClientRects().length
      );

      if (!elements.length) return;

      const first = elements[0];
      const last = elements.at(-1);

      if (
        event.shiftKey &&
        document.activeElement === first
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function onStorage(event) {
    if (
      service.storageKey &&
      event.key === service.storageKey
    ) {
      if (state.modal) {
        notify(
          "另一個分頁更新了草稿。儲存時會再次確認版本。"
        );
      } else {
        load();
      }
    }
  }

  function refreshDay() {
    const current = today();

    if (
      state.modal ||
      state.saving ||
      document.visibilityState === "hidden"
    ) {
      return;
    }

    if (
      state.date === state.todayDate &&
      current !== state.todayDate
    ) {
      state.date = current;
    }

    if (current !== state.todayDate) {
      load();
    }
  }

  // =================================================
  // 事件註冊
  // =================================================

  const dayTimer = setInterval(refreshDay, 30000);

  window.addEventListener("focus", refreshDay);
  document.addEventListener("visibilitychange", refreshDay);

  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("change", onInput);
  root.addEventListener("submit", onSubmit);

  document.addEventListener("keydown", onKeydown);
  window.addEventListener("storage", onStorage);

  load();

  const resetUrl = new URL(window.location.href);

  if (
    resetUrl.searchParams.get("reset") ===
    DEMO_RESET_TOKEN
  ) {
    resetUrl.searchParams.delete("reset");

    window.history.replaceState(
      window.history.state,
      "",
      resetUrl
    );

    openDemoReset();
  }

  // =================================================
  // 解除掛載與清理
  // =================================================

  return () => {
    disposed = true;
    loadSequence++;

    disposeFriendPanel?.();
    disposeFriendPanel = null;

    habitRewardDialog.dispose();

    clearTimeout(messageTimer);
    clearInterval(dayTimer);

    window.removeEventListener("focus", refreshDay);
    document.removeEventListener(
      "visibilitychange",
      refreshDay
    );

    root.removeEventListener("click", onClick);
    root.removeEventListener("input", onInput);
    root.removeEventListener("change", onInput);
    root.removeEventListener("submit", onSubmit);

    document.removeEventListener(
      "keydown",
      onKeydown
    );

    window.removeEventListener(
      "storage",
      onStorage
    );

    if (state.modal) {
      document.body.style.overflow = previousOverflow;
    }

    root.innerHTML = "";
  };
}
