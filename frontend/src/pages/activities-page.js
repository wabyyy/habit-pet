import { reading } from "../tour/details.js";
import { illustration as art } from "../components/illustrations.js";
import { escapeHTML as e } from "../utils/html.js";
import { dateInZone } from "../domain/habits.js";
import {
  formatActivityTime,
  sortActivities,
  formatActivityInterval,
} from "../domain/activities.js";

export function activityTimeline(activities, timezone) {
  let previousDate;
  return `<ol class="activity-timeline">${sortActivities(activities)
    .map((a) => {
      const newDate = previousDate !== a.habitDate;
      previousDate = a.habitDate;
      const interval = formatActivityInterval(a, timezone);
      const occurredDate = dateInZone(new Date(a.occurredAt), timezone);
      const differentDate = occurredDate !== a.habitDate;
      const backfilled =
        dateInZone(new Date(a.submittedAt), timezone) > occurredDate;
      return `<li class="timeline-entry">${newDate ? `<div class="timeline-date">${art("calendar")}<span>${e(a.habitDate.replaceAll("-", " / "))}</span></div>` : ""}<div class="timeline-event"><div class="timeline-time"><time datetime="${e(a.occurredAt)}">${formatActivityTime(a.occurredAt, timezone)}</time><span>實際完成</span></div><article class="activity-card"><span class="habit-art ${e(a.iconId)}">${art(a.iconId)}</span><div class="activity-details"><h3>${e(a.name)}</h3><p class="activity-amount">${a.goalType === "check" ? "完成一次小約定" : `${e(a.quantity)} ${e(a.unitLabel)}`}${backfilled ? '<span class="backfill-tag">補登</span>' : ""}</p>${differentDate ? `<p class="activity-date-note">實際完成 ${formatActivityTime(a.occurredAt, timezone, true)}；歸屬日 ${e(a.habitDate)} 保留記錄時的日期。</p>` : ""}${interval ? `<p class="activity-interval">活動時段 ${e(interval)}</p>` : ""}${a.notes ? `<p class="activity-notes">${e(a.notes)}</p>` : ""}<p class="submitted-time">送出時間 <time datetime="${e(a.submittedAt)}">${formatActivityTime(a.submittedAt, timezone, true)}</time></p></div><span class="activity-saved" aria-label="已記錄">${art("check")}</span></article></div></li>`;
    })
    .join("")}</ol>`;
}
export function createActivitiesPage({ state, timezone, activityReady }) {
  return () => {
    const choices = new Map(state.habits.map((h) => [h.id, h.name]));
    for (const activity of state.activities)
      if (!choices.has(activity.habitId))
        choices.set(activity.habitId, activity.name);
    // An inactive habit may have no rows on the next selected date. Keep the
    // selected filter visible instead of making the dropdown falsely say "all".
    if (state.activityHabitId && !choices.has(state.activityHabitId))
      choices.set(
        state.activityHabitId,
        state.activityHabitName || "原習慣的歷史紀錄",
      );
    const rows = state.activityHabitId
      ? state.activities.filter((a) => a.habitId === state.activityHabitId)
      : state.activities;
    return `<section class="activity-page"><div class="activity-toolbar"><div class="history-filter" role="group" aria-label="活動日期範圍"><button class="filter-button ${!state.allActivities ? "selected" : ""}" data-action="history-day" aria-pressed="${!state.allActivities}">指定日期</button><button class="filter-button ${state.allActivities ? "selected" : ""}" data-action="history-all" aria-pressed="${state.allActivities}">全部紀錄</button></div><label class="history-date">${art("calendar")}<span class="sr-only">活動日期</span><input name="historyDate" aria-label="活動日期" type="date" value="${e(state.date)}" ${state.allActivities ? "disabled" : ""}></label><label class="history-habit"><span>習慣</span><select name="historyHabit" aria-label="篩選活動習慣"><option value="">全部習慣</option>${[...choices].map(([id, name]) => `<option value="${e(id)}" ${state.activityHabitId === id ? "selected" : ""}>${e(name)}</option>`).join("")}</select></label>${reading}</div><p class="timeline-intro">${art("clock")}依實際完成時間排列，最近的在上面。<span>時區 ${e(timezone)} · ${state.activityError ? "紀錄暫未讀到" : `${rows.length} 筆紀錄`}</span></p>${!activityReady ? `<div class="empty-card"><h2>活動功能正在接通中</h2><p>雲端活動介面完成後，就能在這裡查看紀錄。</p></div>` : state.activityError ? `<div class="empty-card error-card"><p role="alert">${e(state.activityError.message)}</p><button class="button secondary" data-action="reload">重新讀取</button></div>` : rows.length ? activityTimeline(rows, timezone) : `<div class="empty-card activity-empty"><span class="empty-art">${art("book")}</span><h2>這裡，等著收下你的小小努力。</h2><p>${state.activityHabitId ? "這個範圍還沒有這項習慣的活動紀錄。" : state.allActivities ? "完成第一個小約定，就把它記下來吧。" : "這天還沒有活動紀錄，也可以補登已完成的事。"}</p><button class="button secondary" data-action="record">${art("plus")}記錄活動</button></div>`}</section>`;
  };
}
