import { journalPageView } from "./journal-views.js";
import { journalText, normalizeJournal } from "../domain/journals.js";
import { dateInZone } from "../domain/habits.js";
const PAGE_SIZE = 50;
const equal = (a, b) =>
  a &&
  b &&
  a.entryDate === b.entryDate &&
  a.mood === b.mood &&
  a.content === b.content;

/** Page state/drafts stay in this account's memory; D owns the cloud CRUD. */
export function mountJournalsPage(root, { service, timezone }) {
  let disposed = false,
    sequence = 0,
    leaving = false;
  const today = () => dateInZone(new Date(), timezone);
  const state = {
    entries: [],
    selected: null,
    mode: "view",
    draft: null,
    original: null,
    editingId: null,
    dateFilter: false,
    filterDate: today(),
    hasMore: false,
    loading: false,
    saving: false,
    error: "",
    notice: "",
    listError: "",
    uncertain: false,
    matches: null,
    checking: false,
  };
  function render() {
    if (!disposed) root.innerHTML = journalPageView(state);
  }
  function syncDraft() {
    if (state.saving || state.uncertain || state.checking) return;
    const form = root.querySelector("#journal-form");
    if (!form || !state.draft) return;
    const data = new FormData(form);
    state.draft = {
      entryDate: data.get("entryDate") || "",
      mood: data.get("mood") || "",
      content: journalText(data.get("title") || "", data.get("content") || ""),
    };
  }
  function dirty() {
    return state.mode === "edit" && !equal(state.draft, state.original);
  }
  function canLeave({ external = false } = {}) {
    if (state.saving || state.checking) return false;
    syncDraft();
    const accepted =
      !dirty() || window.confirm("日記還沒儲存，確定要離開這份草稿嗎？");
    if (accepted && external) leaving = true;
    return accepted;
  }
  function clearDraft() {
    leaving = false;
    state.draft = state.original = null;
    state.editingId = null;
    state.uncertain = false;
    state.matches = null;
    state.error = "";
    state.mode = "view";
  }
  async function load({ more = false } = {}) {
    if (!service) return;
    const run = ++sequence;
    state.loading = true;
    state.listError = "";
    render();
    try {
      const entries = await service.listJournals({
        ...(state.dateFilter
          ? { from: state.filterDate, to: state.filterDate }
          : {}),
        offset: more ? state.entries.length : 0,
        limit: PAGE_SIZE + 1,
      });
      if (disposed || run !== sequence) return;
      const next = entries.slice(0, PAGE_SIZE);
      state.entries = more
        ? [
            ...new Map(
              [...state.entries, ...next].map((entry) => [entry.id, entry]),
            ).values(),
          ]
        : next;
      state.hasMore = entries.length > PAGE_SIZE;
      if (!state.selected && state.mode === "view")
        state.selected = state.entries[0] || null;
      if (state.selected && state.mode !== "edit")
        state.selected =
          state.entries.find((entry) => entry.id === state.selected.id) ||
          state.selected;
    } catch (error) {
      if (disposed || run !== sequence) return;
      state.listError = error.message || "日記暫時沒讀到，請稍後再試。";
      if (error.code === "UNAUTHENTICATED") {
        state.entries = [];
        state.selected = null;
        clearDraft();
      }
    } finally {
      if (!disposed && run === sequence) {
        state.loading = false;
        render();
      }
    }
  }
  function edit(entry = null) {
    clearDraft();
    state.notice = "";
    state.mode = "edit";
    state.editingId = entry?.id || null;
    state.draft = entry
      ? { entryDate: entry.entryDate, mood: entry.mood, content: entry.content }
      : { entryDate: today(), mood: "happy", content: "" };
    state.original = { ...state.draft };
    if (!entry) state.original.content = "";
    render();
    root.querySelector("#journal-content")?.focus();
  }
  async function save() {
    if (state.saving || state.uncertain || state.mode !== "edit") return;
    syncDraft();
    if (!root.querySelector("#journal-content")?.value.trim()) {
      state.error = "請寫下日記內容。";
      render();
      root.querySelector("#journal-content")?.focus();
      return;
    }
    let input;
    try {
      input = normalizeJournal(state.draft);
    } catch (error) {
      state.error = error.message;
      render();
      return;
    }
    state.saving = true;
    state.error = state.notice = "";
    const editingId = state.editingId;
    render();
    try {
      const saved = editingId
        ? await service.updateJournal(editingId, input)
        : await service.createJournal(input);
      if (disposed) return;
      clearDraft();
      state.selected = saved;
      state.notice = editingId
        ? "修改已保存，這份心情也好好收下了。"
        : "日記已保存，謝謝你照顧今天的自己。";
      if (state.dateFilter) state.filterDate = saved.entryDate;
      state.saving = false;
      await load();
    } catch (error) {
      if (disposed) return;
      state.saving = false;
      state.error = error.message || "儲存未完成，草稿仍保留。";
      state.uncertain = error.code === "CLOUD_ERROR";
      if (error.code === "UNAUTHENTICATED") {
        state.entries = [];
        state.selected = null;
        clearDraft();
        state.error = "登入狀態已改變，請重新登入。";
      }
      render();
    }
  }
  async function checkSave() {
    if (state.checking || !state.uncertain) return;
    const draft = normalizeJournal(state.draft);
    state.checking = true;
    state.error = "";
    render();
    try {
      const entries = await service.listJournals({
        from: draft.entryDate,
        to: draft.entryDate,
        limit: 100,
      });
      if (disposed) return;
      state.matches = entries.filter(
        (entry) =>
          equal(entry, draft) &&
          (!state.editingId || entry.id === state.editingId),
      );
    } catch (error) {
      if (disposed) return;
      state.error = error.message;
    } finally {
      if (!disposed) {
        state.checking = false;
        render();
      }
    }
  }
  async function onClick(event) {
    const button = event.target.closest("button");
    if (
      !button ||
      !root.contains(button) ||
      button.disabled ||
      state.saving ||
      state.checking
    )
      return;
    if (button.dataset.reviewJournalId) {
      const saved = state.matches?.find(
        (entry) => entry.id === button.dataset.reviewJournalId,
      );
      if (!saved) return;
      clearDraft();
      state.selected = saved;
      state.notice = "已讀到這篇保存的日記。";
      await load();
      return;
    }
    if (button.dataset.journalId) {
      if (!canLeave()) return;
      const selected = state.entries.find(
        (entry) => entry.id === button.dataset.journalId,
      );
      clearDraft();
      state.selected = selected;
      state.notice = "";
      render();
      return;
    }
    const action = button.dataset.journalAction;
    if (action === "check-save") {
      await checkSave();
      return;
    }
    if (action === "allow-retry") {
      state.uncertain = false;
      state.matches = null;
      state.error = "";
      render();
      return;
    }
    if (action === "more") {
      await load({ more: true });
      return;
    }
    if (!action || !canLeave()) return;
    if (action === "new") {
      edit();
      return;
    }
    if (action === "edit" && state.selected) {
      edit(state.selected);
      return;
    }
    clearDraft();
    state.notice = "";
    if (action === "cancel") {
      render();
      return;
    }
    if (action === "all" || action === "day") {
      state.dateFilter = action === "day";
      state.selected = null;
    }
    await load();
  }
  function onInput(event) {
    if (event.target.closest("#journal-form")) {
      leaving = false;
      syncDraft();
      const counter = root.querySelector("[data-journal-count]");
      if (counter) {
        counter.textContent = `${[...state.draft.content].length} / 5000 字`;
        counter.classList.toggle(
          "too-long",
          [...state.draft.content.trim()].length > 5000,
        );
      }
    }
  }
  function onChange(event) {
    if (event.target.name !== "journalFilterDate" || !event.target.value)
      return;
    if (!canLeave()) {
      event.target.value = state.filterDate;
      return;
    }
    clearDraft();
    state.selected = null;
    state.filterDate = event.target.value;
    state.dateFilter = true;
    void load();
  }
  const onSubmit = (event) => {
    if (event.target.id === "journal-form") {
      event.preventDefault();
      void save();
    }
  };
  const onFocus = () => {
    if (state.mode !== "edit" && !state.loading && !state.saving) void load();
  };
  const onUnload = (event) => {
    syncDraft();
    if (!leaving && (dirty() || state.saving)) {
      event.preventDefault();
      event.returnValue = "";
    }
  };
  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("change", onInput);
  root.addEventListener("change", onChange);
  root.addEventListener("submit", onSubmit);
  window.addEventListener("focus", onFocus);
  window.addEventListener("beforeunload", onUnload);
  if (service) void load();
  else {
    root.innerHTML =
      '<section class="empty-card"><h2>登入後，留下你的心情</h2><a class="button secondary" href="./auth-preview.html#login">前往登入</a></section>';
  }
  return {
    canLeave,
    hasDraft: () => state.mode === "edit",
    dispose() {
      disposed = true;
      ++sequence;
      root.removeEventListener("click", onClick);
      root.removeEventListener("input", onInput);
      root.removeEventListener("change", onInput);
      root.removeEventListener("change", onChange);
      root.removeEventListener("submit", onSubmit);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeunload", onUnload);
    },
  };
}
