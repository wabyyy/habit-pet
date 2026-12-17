import { illustration as art } from "../components/illustrations.js";
import { escapeHTML as e } from "../utils/html.js";
import { PERIODS, scheduleLabel } from "../domain/habits.js";
const number = (value) =>
  new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 2 }).format(value);

export function habitStatsView(state) {
  if (state.statsError)
    return `<section class="empty-card error-card"><h2>努力還在，稍後再翻開</h2><p role="alert">${e(state.statsError.message)}</p><button class="button secondary" data-action="reload">重新讀取統計</button></section>`;
  if (!state.stats)
    return `<section class="empty-card"><h2>登入後，看看一路的累積</h2><p>使用你的帳號，就能讀取每個小約定的成長紀錄。</p><a class="button secondary" href="./auth-preview.html#login">前往登入</a></section>`;
  const lookup = new Map(state.stats.habits.map((h) => [h.habitId, h]));
  return `<section class="habit-stats-page"><div class="stats-summary"><div>${art("plant")}<span>有達標的日子<strong>${number(state.stats.completedDays)}<small> 天</small></strong></span></div><p>至少完成一個小約定的日子，每一天都值得被記得。<span>統計截至 ${e(state.stats.today)}，依你的帳號時區計算。</span></p></div><p class="stats-explanation">連續達標只計排程日；休息日不加天，也不會中斷。今天還沒完成，不會立即中斷；漏掉已結束的排程日才會中斷。累積量依目前設定的目標類型與單位統計。</p>${
    state.habits.length
      ? `<div class="habit-stats-grid">${state.habits
          .map((habit) => {
            const stat = lookup.get(habit.id);
            return `<article class="habit-stat-card" data-habit-stat-id="${e(habit.id)}"><div class="habit-stat-heading"><span class="habit-art ${e(habit.iconId)}">${art(habit.iconId)}</span><div><h2>${e(habit.name)}</h2><span>${e(PERIODS.find((p) => p.id === habit.period)?.label || "")} · ${e(scheduleLabel(habit.weekdays))}</span></div></div>${stat ? `<dl class="habit-stat-values"><div><dt>目前連續達標</dt><dd data-stat="streak">${number(stat.currentStreak)}<small> 天</small></dd></div><div><dt>累積達標天數</dt><dd data-stat="days">${number(stat.completedDays)}<small> 天</small></dd></div><div><dt>累積活動量</dt><dd data-stat="quantity">${number(stat.totalQuantity)}<small> ${e(stat.unitLabel)}</small></dd></div></dl><p class="stats-longest">最長連續達標 ${number(stat.longestStreak)} 天</p>` : `<p role="alert">這個習慣的統計還沒讀到，請重新讀取。</p>`}<button class="text-button" data-action="habit-history" data-id="${e(habit.id)}">查看活動時間軸 ${art("arrow", "forward-arrow")}</button></article>`;
          })
          .join("")}</div>`
      : `<div class="empty-card"><h2>從一個小約定開始</h2><p>新增習慣並記下活動，這裡會收好你的累積。</p><button class="button secondary" data-action="new">新增習慣</button></div>`
  }</section>`;
}
