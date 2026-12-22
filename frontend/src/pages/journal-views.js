import { bouquet } from "../tour/details.js";
import { flight } from "../tour/art.js";
import { journalParts } from "../domain/journals.js";
import { illustration as art } from "../components/illustrations.js";
import { escapeHTML as e } from "../utils/html.js";
export const JOURNAL_MOODS = [
  { id: "happy", label: "開心", icon: "mood-happy" },
  { id: "calm", label: "平靜", icon: "mood-calm" },
  { id: "tired", label: "有點累", icon: "mood-tired" },
];
function moodInfo(value) {
  const aliases = {
    開心: "happy",
    平靜: "calm",
    有點累: "tired",
    neutral: "calm",
    normal: "calm",
    sleepy: "tired",
  };
  return (
    JOURNAL_MOODS.find((m) => m.id === (aliases[value] || value)) || {
      label: value,
      icon: "leaf",
    }
  );
}
const dateLabel = (date) => date.replaceAll("-", " / ");
export function journalPageView(state) {
  const selected = state.selected;
  return `<div class="page-heading"><div><p class="eyebrow">A QUIET MOMENT FOR YOURSELF</p><h1>心情日記</h1><p class="heading-caption">不必寫得很好，留下此刻的自己就好。</p></div><button class="button primary" data-journal-action="new" ${state.saving ? "disabled" : ""}>${art("pen")}寫下心情</button></div>
  <div class="journal-toolbar"><div class="history-filter" role="group" aria-label="日記日期範圍"><button class="filter-button ${!state.dateFilter ? "selected" : ""}" data-journal-action="all" aria-pressed="${!state.dateFilter}">全部日記</button><button class="filter-button ${state.dateFilter ? "selected" : ""}" data-journal-action="day" aria-pressed="${Boolean(state.dateFilter)}">指定日期</button></div><label class="history-date">${art("calendar")}<span class="sr-only">日記日期</span><input type="date" name="journalFilterDate" aria-label="日記日期" value="${e(state.filterDate)}" /></label><button class="text-button" data-journal-action="refresh" ${state.loading || state.saving ? "disabled" : ""}>重新讀取</button></div>
  <div class="journal-layout"><aside class="journal-list-panel" aria-label="日記清單" aria-busy="${state.loading}"><h2>我的日記 <span>${state.entries.length} 篇已讀取</span></h2>${state.listError ? `<div class="journal-list-error"><p role="alert">${e(state.listError)}</p><button class="text-button" data-journal-action="refresh">再試一次</button></div>` : ""}${
    state.loading && !state.entries.length
      ? '<p role="status">正在翻開日記…</p>'
      : !state.entries.length
        ? '<div class="journal-empty-list">' +
          art("journal") +
          "<p>這裡，等著收下你的心情。</p></div>"
        : `<ol class="journal-list">${state.entries
            .map((entry) => {
              const mood = moodInfo(entry.mood);
              return `<li><button type="button" class="journal-list-item ${selected?.id === entry.id ? "selected" : ""}" data-journal-id="${e(entry.id)}" aria-label="查看 ${e(entry.entryDate)} ${e(mood.label)}的日記" ${selected?.id === entry.id ? 'aria-current="true"' : ""}><span class="journal-list-date">${e(dateLabel(entry.entryDate))}</span><span class="journal-list-mood">${art(mood.icon)}${e(mood.label)}</span><span class="journal-excerpt">${e(journalParts(entry.content).title || [...entry.content].slice(0, 80).join(""))}</span></button></li>`;
            })
            .join("")}</ol>`
  }${state.hasMore ? `<button class="button secondary journal-more" data-journal-action="more" ${state.loading || state.saving || state.mode === "edit" ? "disabled" : ""}>${state.loading ? "讀取中…" : "載入更多日記"}</button>` : ""}${flight}</aside>
  <section class="journal-main-panel" aria-label="日記內容"><div class="binding" aria-hidden="true">${"<i></i>".repeat(8)}</div>${state.mode === "edit" ? editorView(state) : selected ? detailView(selected) : `<div class="journal-welcome">${art("journal")}<h2>留一點時間，聽聽自己。</h2><p>選一篇日記慢慢讀，<br>或寫下今天的小小美好。</p><button class="button secondary" data-journal-action="new">寫下第一個字</button></div>`}<p class="journal-status ${state.error ? "has-error" : ""}" data-journal-status ${state.error ? 'role="alert"' : 'role="status"'}>${e(state.error || state.notice)}</p></section></div>`;
}
function detailView(entry) {
  const mood = moodInfo(entry.mood);
  const { title, body } = journalParts(entry.content);
  return `<article class="journal-detail" data-journal-detail-id="${e(entry.id)}"><div class="journal-detail-heading"><time datetime="${e(entry.entryDate)}">${art("calendar")}${e(dateLabel(entry.entryDate))}</time><span class="journal-detail-mood">${art(mood.icon)}${e(mood.label)}</span><button class="text-button" data-journal-action="edit">${art("edit")}修改這篇日記</button></div>${title ? `<h2>${e(title)}</h2>` : ""}<p class="journal-content">${e(body)}</p>${bouquet}</article>`;
}
function editorView(state) {
  const draft = state.draft;
  const choices = JOURNAL_MOODS.some((m) => m.id === draft.mood)
    ? JOURNAL_MOODS
    : [
        ...JOURNAL_MOODS,
        {
          id: draft.mood,
          label: `原本心情：${moodInfo(draft.mood).label}`,
          icon: "leaf",
        },
      ];
  return `<form id="journal-form" class="journal-editor"><h2>${state.editingId ? "再讀一次，也可以改一點。" : "今天，有什麼想留下？"}</h2><fieldset ${state.saving || state.uncertain || state.checking ? "disabled" : ""}><legend class="sr-only">心情日記內容</legend><label class="journal-date-field" for="journal-entry-date">${art("calendar")}日記日期<input id="journal-entry-date" name="entryDate" type="date" value="${e(draft.entryDate)}" required /></label><fieldset class="journal-moods"><legend>此刻的心情</legend>${choices.map((m) => `<label class="journal-mood-option"><input type="radio" name="mood" value="${e(m.id)}" ${m.id === draft.mood ? "checked" : ""} required /><span>${art(m.icon)}${e(m.label)}</span></label>`).join("")}</fieldset><input name="title" class="diary-title" placeholder="給今天一個標題（選填）" aria-label="日記標題（選填）" maxlength="32" value="${e(journalParts(draft.content).title)}"><label for="journal-content" class="sr-only">今天的小小美好</label><textarea id="journal-content" name="content" rows="7" maxlength="10000" placeholder="寫下發生的事，或給自己留一句話…" required>
${e(journalParts(draft.content).body)}</textarea><div class="journal-help"><span>只有登入這個帳號的你能查看。</span><span data-journal-count>${[...draft.content].length} / 5000 字</span></div></fieldset>
    ${state.uncertain ? `<div class="journal-uncertain"><p>這次儲存結果還沒確認，草稿仍保留。先看看最新日記，再決定下一步。</p><button type="button" class="button secondary" data-journal-action="check-save">${state.checking ? "正在確認…" : "查看這次儲存結果"}</button>${state.matches === null ? "" : state.matches.length ? `<p>找到相同內容，可開啟確認：</p>${state.matches.map((entry) => `<button type="button" class="text-button" data-review-journal-id="${e(entry.id)}">查看 ${e(entry.entryDate)} 的這篇日記</button>`).join("")}` : '<p>目前還沒找到相同內容。</p><button type="button" class="text-button" data-journal-action="allow-retry">我已確認，繼續編輯</button>'}</div>` : ""}
    <div class="journal-editor-actions"><button type="submit" class="button primary" ${state.saving || state.uncertain ? "disabled" : ""}>${art("check")}${state.saving ? "儲存中…" : state.editingId ? "儲存修改" : "保存日記"}</button><button type="button" class="text-button" data-journal-action="cancel" ${state.saving ? "disabled" : ""}>取消</button></div></form>`;
}
