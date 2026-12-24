import { renderDemoReset, DEMO_RESET_TOKEN } from "./components/demo-reset.js";
import { wallTime, instantFromWall } from "./domain/activities.js";
import {
  renderActivityEditor,
  updateActivityPreview,
} from "./components/activity-editor.js";
import { createActivitiesPage } from "./pages/activities-page.js";
import { habitStatsView } from "./pages/habit-stats-page.js";
import { mountJournalsPage } from "./pages/journals-page.js";
import {
  PERIODS,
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
import { illustration as art } from "./components/illustrations.js";
import { daybar } from "./components/daybar.js";
import { escapeHTML, weekdayText } from "./utils/html.js";
import { createHabitRowRenderer } from "./components/habit-row.js";
import { createTodayPage } from "./pages/today-page.js";
import { createSettingsPage } from "./pages/settings-page.js";
import { createHabitEditor } from "./components/habit-editor.js";
import { createDailyCompletion } from "./components/daily-completion.js";
import { completionStatus } from "./domain/daily-completion.js";
import { createHabitRewardDialog } from "./components/habit-reward-dialog.js";
import { mountFriendPanel } from "./pages/friend-panel.js";
/** 可掛載至共用前端容器；呼叫回傳的函式解除事件與還原捲動設定。 */
export function mountHabitApp(
  root,
  {
    service,
    timezone = service?.timezone || "Asia/Taipei",
    account,
    companions,
    lesson,
    prefill,
    startToday = false,
  } = {},
) {
  if (!root) throw Error("Habit app requires a container");
  service ||= getHabitService({ timezone });
  const initialView =
    lesson || startToday
      ? "today"
      : new URL(window.location.href).searchParams.get("view");
  let journalWorkspace, disposeFriendPanel;
  let state = {
    view: [
      "today",
      "settings",
      "activities",
      "stats",
      "journals",
      "friends",
    ].includes(initialView)
      ? initialView
      : "today",
    date: dateInZone(new Date(), timezone),
    followToday: true,
    nickname: account?.nickname,
    practice: !!lesson,
    canPause: typeof service.setHabitActive === "function",
    inactive: [],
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
    activityHabitId: "",
    activityHabitName: "",
    stats: null,
    statsError: null,
    activityReady: service.activityReady === true,
    activityNotesMaxLength: service.activityNotesMaxLength || 600,
    todayDate: dateInZone(new Date(), timezone),
  };
  let disposed = false,
    loadSequence = 0,
    messageTimer,
    lastFocus = null,
    previousOverflow = "";
  const today = () => dateInZone(new Date(), timezone);
  const habitRewardDialog = createHabitRewardDialog({
    returnFocus: () => root.querySelector('[data-action="record"]'),
  });
  const dailyCompletion = createDailyCompletion({
    service,
    owner: account?.id || `local:${service.storageKey || "demo"}`,
    timezone,
    returnFocus: () =>
      root.querySelector('[data-action="celebrate"]') ||
      root.querySelector('[data-action="record"]'),
  });
  const dateLabel = (d) =>
    new Intl.DateTimeFormat("zh-TW", {
      month: "long",
      day: "numeric",
      weekday: "long",
      timeZone: "UTC",
    }).format(new Date(d + "T12:00:00Z"));
  const e = escapeHTML;
  const habitRow = createHabitRowRenderer({ state });
  const todayView = createTodayPage({
    state,
    today,
    dateLabel,
    habitRow,
    timezone,
  });
  const settingsView = createSettingsPage({ state, habitRow });
  const renderHabitModal = createHabitEditor({ root, state, draftSummary });
  const canResetDemo =
    service.mode === "local" && typeof service.resetDemoData === "function";
  const renderModal = (focus) => {
    if (state.modal?.kind === "activity")
      renderActivityEditor({ root, state, timezone, focus });
    else if (state.modal?.kind === "reset")
      renderDemoReset({ root, state, focus });
    else renderHabitModal(focus);
    if (lesson && !state.loading && !state.saving) lesson.draw(state);
  };
  const activitiesView = createActivitiesPage({
    state,
    timezone,
    activityReady: state.activityReady,
  });

  let firstLoad = true;
  function shell() {
    journalWorkspace?.dispose();
    journalWorkspace = null;
    disposeFriendPanel?.();
    disposeFriendPanel = null;
    root.innerHTML = `<div class="habit-workspace"><div class="workspace-main">${daybar(state.view, account, !!companions)}<main class="page-content" id="habit-main" data-page="${state.view}" aria-busy="${state.loading}">${pageBody()}</main><footer class="app-footer"><span class="local-indicator">${lesson ? "教學練習" : service.mode === "supabase" ? "雲端帳號" : "本機紀錄"}</span><span>${lesson ? "練習不會寫入帳號。" : service.mode === "supabase" ? "習慣與活動已儲存在你的帳號，其他裝置重新整理即可查看。" : account ? "測試版：此帳號的習慣與活動僅保存在這個瀏覽器，尚未跨裝置同步。" : "內含示範習慣；設定與活動只保存在此瀏覽器。"}</span>${canResetDemo ? `<button class="text-button reset-demo-button" data-action="reset-demo">重設本機測試資料</button>` : ""}<a href="handoff.html" target="_blank" rel="noopener">專題交付說明</a></footer></div></div><div class="toast ${state.message ? "visible" : ""}" role="status" aria-live="polite">${e(state.message)}</div><div class="modal-layer"></div>`;
    renderModal(false);
    if (state.view === "journals")
      journalWorkspace = mountJournalsPage(
        root.querySelector("#journal-workspace"),
        { service: service.journals, timezone },
      );
    if (state.view === "friends") {
      const container = root.querySelector("#friend-workspace");
      if (account)
        disposeFriendPanel = mountFriendPanel(container, { account, timezone });
      else
        container.innerHTML =
          '<section class="empty-card"><h2>登入後，和朋友一起慢慢前進</h2><a class="button secondary" href="./auth-preview.html#login">前往登入</a></section>';
    }
  }
  function pageBody() {
    if (state.view === "today")
      return state.loading
        ? loading()
        : state.error
          ? errorView()
          : todayView();
    if (state.view === "friends") return '<div id="friend-workspace"></div>';
    if (state.view === "journals") return '<div id="journal-workspace"></div>';
    if (state.view === "stats")
      return `<div class="page-heading"><div><p class="eyebrow">LITTLE EFFORTS, LASTING CHANGE</p><h1>我的足跡</h1><p class="heading-caption">把每個小約定的累積，慢慢看見。</p></div><button class="button secondary" data-action="reload">${art("stats")}更新統計</button></div>${state.loading ? loading() : state.error ? errorView() : habitStatsView(state)}`;
    if (state.view === "activities")
      return `<div class="page-heading"><div><p class="eyebrow">EVERY LITTLE STEP COUNTS</p><h1>活動紀錄</h1><p class="heading-caption">把每一份努力，慢慢收進生活裡。</p></div><button class="button primary" data-action="record">${art("plus")}記錄活動</button></div>${state.loading ? loading() : state.error ? errorView() : activitiesView()}`;
    return `<div class="page-heading"><div><p class="eyebrow">MY LITTLE PROMISES</p><h1>整理習慣</h1><p class="heading-caption">把想做的事，變成每天的小小約定。</p></div></div>${state.loading ? loading() : state.error ? errorView() : settingsView()}`;
  }
  function loading() {
    return `<div class="loading-state" role="status" aria-label="正在讀取習慣"><div class="skeleton wide"></div><div class="skeleton"></div><div class="skeleton"></div><p>正在翻開你的小本本……</p></div>`;
  }
  function errorView() {
    return `<section class="empty-card error-card"><span class="empty-art">${art("book")}</span><h2>小本本暫時沒翻開</h2><p role="alert">${e(state.error.message)}</p><button class="button secondary" data-action="reload">再試一次</button></section>`;
  }
  async function load() {
    const seq = ++loadSequence;
    const requestedToday = today();
    if (requestedToday !== state.todayDate && state.followToday)
      state.date = requestedToday;
    state.todayDate = requestedToday;
    if (["journals", "friends"].includes(state.view)) {
      firstLoad = false;
      state.loading = false;
      state.error = null;
      shell();
      return;
    }
    state.loading = true;
    state.error = null;
    shell();
    try {
      state.activityError = null;
      const [units, habits, activities, stats, companion, inactive, recent] =
        await Promise.all([
          service.listUnits(),
          service.listHabits({
            date: state.date,
            includeProgress: state.view !== "stats",
          }),
          state.activityReady && state.view !== "stats"
            ? service
                .listActivities({
                  date: state.allActivities ? undefined : state.date,
                })
                .catch((error) => ({ error }))
            : [],
          state.view === "stats" && typeof service.listHabitStats === "function"
            ? service.listHabitStats().catch((error) => ({ error }))
            : null,
          lesson
            ? lesson.companion
            : ["today", "stats"].includes(state.view) && companions
              ? companions.read().catch(() => null)
              : null,
          state.view === "settings" && service.listInactive
            ? service.listInactive()
            : [],
          state.view === "stats" && service.recentProgress
            ? service
                .recentProgress(
                  Array.from({ length: 7 }, (_, i) =>
                    shiftDate(requestedToday, i - 6),
                  ),
                )
                .catch(() => null)
            : null,
        ]);
      if (disposed || seq !== loadSequence) return;
      // A response started yesterday must not paint yesterday's progress as today.
      if (today() !== requestedToday) return load();
      state.inactive = inactive;
      state.companion = companion;
      if (
        firstLoad &&
        state.view === "today" &&
        companions?.shouldStart(companion, habits)
      ) {
        companions.start(companion, units);
        return;
      }
      firstLoad = false;
      state.units = units;
      state.habits = habits;
      state.activities = activities.error ? [] : activities;
      state.activityError = activities.error || null;
      state.recent = recent;
      state.stats = stats?.error ? null : stats;
      state.statsError = stats?.error || null;
      state.loading = false;
      shell();
      if (prefill && state.view === "today") {
        const draft = prefill;
        prefill = null;
        openEditor(null, draft.period, draft);
      }
    } catch (error) {
      if (disposed || seq !== loadSequence) return;
      if (today() !== requestedToday) return load();
      state.error = error;
      state.loading = false;
      shell();
    }
  }
  function notify(message) {
    if (lesson) return;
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
  function openEditor(id, period = "morning", preset = lesson?.preset) {
    const h = id ? state.habits.find((h) => h.id === id) : null;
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
      targetBuffer: h?.goal.type === "quantity" ? h.goal.target : 60,
      unitBuffer:
        h?.goal.type === "quantity"
          ? h.goal.unitId
          : state.units[0]?.id || "minute",
    };
    if (!h && preset) {
      state.modal.draft = structuredClone(preset);
      if (preset.goal.type === "quantity") {
        state.modal.targetBuffer = preset.goal.target;
        state.modal.unitBuffer = preset.goal.unitId;
      }
    }
    document.body.style.overflow = "hidden";
    renderModal(!lesson);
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
      state.habits.find(
        (h) => h.id === state.activityHabitId && scheduledOn(h, state.date),
      ) ||
      state.habits.find((h) => scheduledOn(h, state.date));
    if (!h) {
      notify(
        !state.habits.length
          ? "先新增一個習慣，再把努力記下來吧。"
          : state.habits.every((h) => state.date < h.createdOn)
            ? "這天還沒建立習慣，請選擇建立後的排程日。"
            : "這天沒有排程，是休息日；請選擇有排程的日期補登。",
      );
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
        quantity:
          lesson && h.goal.type === "quantity"
            ? String(
                Math.round((h.goal.target - h.todayProgress.value) * 100) / 100,
              )
            : "",
        occurredAt:
          state.date === today()
            ? wallTime(new Date(), timezone)
            : state.date + "T12:00",
        notes: "",
      },
    };
    document.body.style.overflow = "hidden";
    renderModal(!lesson);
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
  async function saveActivity() {
    if (state.saving || state.modal?.kind !== "activity") return;
    syncActivityDraft();
    const m = state.modal;
    const originalView = state.view;
    const habitDate = m.draft.occurredAt.slice(0, 10);
    const habitName =
      state.habits.find((h) => h.id === m.draft.habitId)?.name || "這天的習慣";
    let activitySaved = false;
    try {
      const input = {
        habitId: m.draft.habitId,
        quantity: Number(m.draft.quantity),
        occurredAt: instantFromWall(m.draft.occurredAt, timezone),
        notes: m.draft.notes,
      };
      state.saving = true;
      m.error = null;
      renderModal(false);
      let rewardBefore, newRewardAmount;
      if (typeof service.getHabitReward === "function") {
        try {
          rewardBefore = await service.getHabitReward(
            m.draft.habitId,
            habitDate,
          );
        } catch {
          /* Unknown rewards must not block a real check-in or become zero. */
        }
      }
      if (disposed) return;
      const saved = await service.recordActivity(input, {
        requestId: m.requestId,
        expectedRevision: m.revision,
        includeCompletionSnapshot: true,
      });
      activitySaved = true;
      if (disposed) return;
      if (
        rewardBefore === null &&
        typeof service.getHabitReward === "function"
      ) {
        try {
          newRewardAmount = await service.getHabitReward(
            m.draft.habitId,
            saved.habitDate,
          );
        } catch {
          /* A saved activity stays saved even if its reward cannot be read. */
        }
      }
      if (disposed) return;
      state.saving = false;
      state.modal = null;
      document.body.style.overflow = previousOverflow;
      state.date = saved.habitDate;
      state.followToday = state.date === today();
      await load();
      if (disposed) return;
      const h = state.habits.find((h) => h.id === m.draft.habitId);
      notify(
        state.date !== today()
          ? `${state.date} 的活動已補記下來，達標與累積數字會依這一天更新。`
          : h?.todayProgress?.isCompleted
            ? "記下來了，這天的小約定達標了！"
            : "這份努力，已經好好記下來了。",
      );
      if (lesson) return;
      root.querySelector('[data-action="record"]')?.focus();
      if (
        Number.isSafeInteger(newRewardAmount) &&
        newRewardAmount > 0 &&
        !state.error &&
        !state.loading &&
        !state.modal &&
        state.view === originalView
      ) {
        const stay = await habitRewardDialog.show({
          habitName,
          amount: newRewardAmount,
          pet: state.companion?.pet,
        });
        if (!stay || disposed) return;
      }
      const before = saved.completionBefore;
      if (
        state.date === today() &&
        before?.date === state.date &&
        before.known &&
        !before.allCompleted &&
        !state.loading &&
        !state.error &&
        !state.modal &&
        state.view === originalView
      ) {
        const after = completionStatus(state.habits, state.date);
        if (after.allCompleted)
          void dailyCompletion.show({
            ...after,
            pet: state.companion?.pet,
            beforeCompleted: before.completed,
          });
      }
    } catch (error) {
      if (disposed) return;
      state.saving = false;
      if (activitySaved) {
        notify("活動已儲存，畫面暫時沒更新，請重新讀取。");
        return;
      }
      m.error = error;
      renderModal(false);
      const field =
        error.field &&
        [...root.querySelectorAll("#activity-form [name]")].find(
          (el) => el.name === error.field,
        );
      if (field) {
        field.setAttribute("aria-invalid", "true");
        field.focus();
      }
    }
  }
  function openDemoReset() {
    if (!canResetDemo || state.saving) return;
    lastFocus = document.activeElement;
    previousOverflow = document.body.style.overflow;
    state.modal = { kind: "reset", error: null };
    document.body.style.overflow = "hidden";
    renderModal(true);
  }
  async function resetDemo() {
    if (!canResetDemo || state.saving || state.modal?.kind !== "reset") return;
    state.saving = true;
    state.modal.error = null;
    renderModal(false);
    try {
      await service.resetDemoData();
      dailyCompletion.clearReceipt();
      if (disposed) return;
      state.saving = false;
      state.modal = null;
      document.body.style.overflow = previousOverflow;
      state.date = today();
      state.followToday = true;
      state.view = "today";
      state.allActivities = false;
      await load();
      notify("已恢復 4 個示範習慣與 0 筆活動，可以重新測試了。");
      root.querySelector('[data-action="reset-demo"]')?.focus();
    } catch (error) {
      if (disposed) return;
      state.saving = false;
      if (state.modal) {
        state.modal.error = error;
        renderModal(false);
      }
    }
  }
  function closeEditor({ refresh = true } = {}) {
    if (state.saving) return;
    state.modal = null;
    document.body.style.overflow = previousOverflow;
    root.querySelector(".modal-layer").innerHTML = "";
    if (lastFocus?.isConnected) lastFocus.focus();
    if (lesson && refresh) lesson.draw(state);
    if (refresh) refreshDay();
  }
  function draftSummary() {
    const d = state.modal.draft;
    return `${PERIODS.find((p) => p.id === d.period)?.label || "早上"} · ${scheduleLabel(d.weekdays)} · ${d.goal.type === "check" ? "完成即可勾選" : `${d.goal.target || "—"} ${state.units.find((u) => u.id === d.goal.unitId)?.label || ""}`}`;
  }
  function syncDraftFromForm() {
    if (!state.modal) return;
    const form = root.querySelector("#habit-form");
    if (!form) return;
    const m = state.modal;
    m.draft.name = form.elements.name.value;
    if (m.draft.goal.type === "quantity") {
      m.targetBuffer = Number(form.elements.target.value);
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
    if (!m) return;
    root.querySelector("[data-preview-name]").textContent =
      m.draft.name.trim() || "你的小小約定";
    root.querySelector("[data-preview-summary]").textContent = draftSummary();
  }
  async function saveForm() {
    if (state.saving || !state.modal) return;
    syncDraftFromForm();
    const m = state.modal;
    try {
      const input = normalizeHabit(m.draft, state.units);
      state.saving = true;
      m.error = null;
      renderModal(false);
      if (m.id)
        await service.updateHabit(m.id, input, {
          expectedRevision: m.revision,
        });
      else await service.createHabit(input, { requestId: m.requestId });
      if (disposed) return;
      state.saving = false;
      state.modal = null;
      document.body.style.overflow = previousOverflow;
      await load();
      notify(
        m.id
          ? "小約定更新好了，繼續照自己的步調來。"
          : "新的小約定，已放進你的日常。",
      );
      lastFocus?.isConnected && lastFocus.focus();
    } catch (error) {
      if (disposed) return;
      state.saving = false;
      if (state.modal) {
        state.modal.error = error;
        renderModal(false);
        const field =
          error.field &&
          [...root.querySelectorAll("[name]")].find(
            (el) => el.name === error.field,
          );
        if (field) {
          field.setAttribute("aria-invalid", "true");
          field.focus();
        }
      }
    }
  }
  async function changeActive(button) {
    if (
      !state.canPause ||
      state.view !== "settings" ||
      state.saving ||
      state.modal
    )
      return;
    const resume = button.dataset.action === "resume";
    const h = (resume ? state.inactive : state.habits).find(
      (item) => item.id === button.dataset.id,
    );
    if (
      !h ||
      (!resume &&
        !window.confirm(
          `停用「${h.name}」？它會從打卡清單移除，過去的活動仍會保留。你可以隨時回來重新啟用。`,
        ))
    )
      return;
    state.saving = true;
    button.disabled = true;
    try {
      await service.setHabitActive(h, resume);
      if (!disposed) await load();
      if (!disposed && !state.error)
        notify(resume ? "已重新啟用。" : "已停用，仍可在下方重新啟用。");
    } catch (error) {
      if (!disposed) {
        await load();
        if (!disposed)
          notify(error.message || "未能確認結果，請重新查看習慣狀態。");
      }
    } finally {
      state.saving = false;
    }
  }
  async function onClick(event) {
    const button = event.target.closest("button,a");
    if (!button || !root.contains(button)) return;
    if (
      button.tagName === "A" &&
      button.target !== "_blank" &&
      !button.dataset.view &&
      journalWorkspace &&
      !journalWorkspace.canLeave({ external: true })
    ) {
      event.preventDefault();
      return;
    }
    if (state.saving && !state.modal) return;
    if (
      button.dataset.action === "pause" ||
      button.dataset.action === "resume"
    ) {
      await changeActive(button);
      return;
    }
    if (button.dataset.action === "learn" && companions) {
      if (
        state.saving ||
        state.loading ||
        state.modal ||
        (journalWorkspace && !journalWorkspace.canLeave())
      )
        return;
      button.disabled = true;
      try {
        const [current, units] = await Promise.all([
          companions.read(),
          service.listUnits(),
        ]);
        if (!disposed && button.isConnected && !state.modal)
          companions.start(current, units);
      } catch {
        if (!disposed) notify("暫時讀不到小夥伴，請稍後再試。");
      } finally {
        button.disabled = false;
      }
      return;
    }
    if (button.dataset.view) {
      event.preventDefault();
      if (
        (state.view === "journals" && button.dataset.view === "journals") ||
        (journalWorkspace && !journalWorkspace.canLeave())
      )
        return;
      if (state.saving) return;
      closeEditor({ refresh: false });
      state.view = button.dataset.view;
      window.scrollTo(0, 0);
      state.message = "";
      await load();
      return;
    }
    if (button.dataset.date) {
      state.date = button.dataset.date;
      state.followToday = false;
      await load();
      return;
    }
    const action = button.dataset.action;
    if (action === "celebrate") {
      const status = completionStatus(state.habits, state.date);
      if (state.date === today() && status.allCompleted)
        void dailyCompletion.show({
          ...status,
          pet: state.companion?.pet,
          manual: true,
        });
      return;
    }
    if (action === "select-stat") {
      state.statId = button.dataset.id;
      for (const b of root.querySelectorAll('[data-action="select-stat"]'))
        b.setAttribute("aria-pressed", String(b === button));
      for (const card of root.querySelectorAll(".habit-stat-card"))
        card.hidden = card.dataset.habitStatId !== state.statId;
      return;
    }
    if (action === "habit-history") {
      state.activityHabitId = button.dataset.id;
      state.activityHabitName =
        state.habits.find((h) => h.id === button.dataset.id)?.name || "";
      state.allActivities = true;
      state.view = "activities";
      await load();
      return;
    }
    if (action === "reset-demo") {
      openDemoReset();
      return;
    }
    if (action === "record") {
      openActivity(button.dataset.id);
      return;
    }
    if (action === "history-all" || action === "history-day") {
      state.allActivities = action === "history-all";
      await load();
      return;
    }
    if (action === "new") {
      openEditor(null, button.dataset.period || "morning");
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
      state.followToday = true;
      await load();
      return;
    }
    if (action === "previous-week" || action === "next-week") {
      state.date = shiftDate(state.date, action === "previous-week" ? -7 : 7);
      state.followToday = false;
      await load();
      return;
    }
    if (!state.modal || state.modal.kind !== "habit" || state.saving) return;
    syncDraftFromForm();
    const d = state.modal.draft;
    if (action === "more-icons") {
      state.modal.moreIcons = !state.modal.moreIcons;
      renderModal(false);
      root.querySelector('[data-action="more-icons"]')?.focus();
      return;
    }
    if (button.dataset.icon) {
      d.iconId = button.dataset.icon;
      state.modal.moreIcons = false;
    }
    if (button.dataset.periodChoice) d.period = button.dataset.periodChoice;
    if (button.dataset.weekday) {
      const day = Number(button.dataset.weekday);
      d.weekdays = d.weekdays.includes(day)
        ? d.weekdays.filter((n) => n !== day)
        : [...d.weekdays, day].sort((a, b) => a - b);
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
      (
        root.querySelector(selector) ||
        root.querySelector('[data-action="more-icons"]')
      )?.focus();
    }
  }
  function onInput(event) {
    if (event.target.name === "historyHabit" && event.type === "change") {
      state.activityHabitId = event.target.value;
      state.activityHabitName =
        event.target.selectedOptions[0]?.textContent || "";
      shell();
      return;
    }
    if (
      event.target.name === "historyDate" &&
      event.type === "change" &&
      /^\d{4}-\d{2}-\d{2}$/.test(event.target.value)
    ) {
      state.date = event.target.value;
      state.followToday = false;
      load();
      return;
    }
    if (event.target.closest("#activity-form")) {
      syncActivityDraft();
      if (event.target.name === "habitId" && event.type === "change") {
        state.modal.draft.quantity = "";
        state.modal.revision = state.habits.find(
          (h) => h.id === state.modal.draft.habitId,
        )?.revision;
        renderModal(false);
        root.querySelector("[name=habitId]")?.focus();
      } else updateActivityPreview(root, state, timezone);
      return;
    }
    if (!event.target.closest("#habit-form")) return;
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
    if (event.key === "Escape" && state.modal?.moreIcons && !state.saving) {
      event.preventDefault();
      root.querySelector('[data-action="more-icons"]')?.click();
      return;
    }
    if (!state.modal || lesson) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeEditor();
      return;
    }
    if (event.key === "Tab") {
      const elements = [
          ...root
            .querySelector(".habit-dialog")
            .querySelectorAll("button,input,select,textarea"),
        ].filter((el) => !el.disabled && el.getClientRects().length),
        first = elements[0],
        last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }
  function onStorage(event) {
    if (service.storageKey && event.key === service.storageKey) {
      if (state.modal) {
        notify("另一個分頁更新了草稿。儲存時會再次確認版本。");
      } else load();
    }
  }
  function refreshDay() {
    if (lesson || disposed || document.visibilityState === "hidden") return;
    dailyCompletion.refreshDate();
    if (["journals", "friends"].includes(state.view)) return;
    if (state.modal || state.saving) return;
    if (today() !== state.todayDate) void load();
  }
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
  if (canResetDemo && resetUrl.searchParams.get("reset") === DEMO_RESET_TOKEN) {
    resetUrl.searchParams.delete("reset");
    window.history.replaceState(window.history.state, "", resetUrl);
    openDemoReset();
  }
  return () => {
    disposed = true;
    loadSequence++;
    journalWorkspace?.dispose();
    disposeFriendPanel?.();
    habitRewardDialog.dispose();
    dailyCompletion.dispose();
    clearTimeout(messageTimer);
    clearInterval(dayTimer);
    window.removeEventListener("focus", refreshDay);
    document.removeEventListener("visibilitychange", refreshDay);
    root.removeEventListener("click", onClick);
    root.removeEventListener("input", onInput);
    root.removeEventListener("change", onInput);
    root.removeEventListener("submit", onSubmit);
    document.removeEventListener("keydown", onKeydown);
    window.removeEventListener("storage", onStorage);
    if (state.modal) document.body.style.overflow = previousOverflow;
    root.innerHTML = "";
  };
}
