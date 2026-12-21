import { field, sprite, underline, pencil, ring } from "../tour/art.js";
import { foodBag, icon } from "../components/companion-art.js";
import { sortActivities } from "../domain/activities.js";
import { activityTimeline } from "./activities-page.js";
import { illustration as art } from "../components/illustrations.js";
import { escapeHTML as e, weekdayText } from "../utils/html.js";
import { PERIODS, scheduledOn, shiftDate, weekday } from "../domain/habits.js";

export function createTodayPage({
  state,
  today,
  dateLabel,
  habitRow,
  timezone = "Asia/Taipei",
}) {
  function dateStrip() {
    const monday = shiftDate(state.date, 1 - weekday(state.date));
    return `<section class="week-calendar" aria-label="習慣日期"><div class="calendar-heading"><span>${art("calendar")}${dateLabel(state.date)}</span><div class="calendar-actions"><button class="icon-button" data-action="previous-week" aria-label="上一週">${art("arrow")}</button><button class="text-button" data-action="today">今天</button><button class="icon-button next" data-action="next-week" aria-label="下一週">${art("arrow")}</button></div></div><div class="week-days">${Array.from(
      { length: 7 },
      (_, i) => {
        const date = shiftDate(monday, i),
          selected = date === state.date,
          isToday = date === today();
        return `<button class="day ${selected ? "selected" : ""} ${isToday ? "current-day" : ""}" data-date="${date}" aria-pressed="${selected}" aria-label="${dateLabel(date)}${isToday ? "，今天" : ""}"><span>週${weekdayText[i + 1]}</span><strong>${Number(date.slice(-2))}</strong><i aria-hidden="true"></i>${selected ? ring : ""}</button>`;
      },
    ).join("")}</div></section>`;
  }
  function todayView() {
    const dayActivities = sortActivities(
      (state.activities || []).filter((a) => a.habitDate === state.date),
    );
    const recentActivities = dayActivities.slice(0, 3);
    const habits = state.habits.filter((h) => scheduledOn(h, state.date)),
      done = habits.filter((h) => h.todayProgress?.isCompleted).length,
      pct = habits.length ? Math.round((done / habits.length) * 100) : 0,
      restDay =
        !habits.length && state.habits.some((h) => h.createdOn <= state.date);
    const { pet, foodBalance, rules } = state.companion || {};
    const current = state.date === today();
    const species = pet?.typeCode || "cat";
    const greeting = current
      ? state.nickname && Array.from(state.nickname).length < 5
        ? "嗨，" + e(state.nickname) + "！"
        : "慢慢來。"
      : "這天，慢慢來。";
    const food = rules
      ? `<p class="stock"><strong>${foodBalance}</strong> 份${state.practice ? "練習" : ""}飼料</p><span class="track"><span style="width:${Math.min(100, (100 * foodBalance) / rules.feedCost)}%"></span></span>
    <p>${foodBalance < rules.feedCost ? "再集 " + (rules.feedCost - foodBalance) + " 份就夠一餐了。" : "夠餵 " + Math.floor(foodBalance / rules.feedCost) + " 餐了！"}</p>`
      : "<p>到小夥伴頁查看飼料與成長進度。</p>";
    return `${pencil}<section class="hero">${field()}
    <div class="hello"><p>${dateLabel(state.date)}</p><h1><span>${greeting}</span>${underline}</h1>
    <button class="progress" data-view="stats" aria-label="查看達標統計"><span class="progress-heading meter-title">${current ? "今日" : "當天"}達標 <b>${state.activityReady === false ? "—" : done}<em> / ${habits.length}</em></b> ${art("arrow")}</span>
    <span class="daily-track track" role="progressbar" aria-label="所選日期的習慣完成比例" aria-valuemin="0" aria-valuemax="100" ${state.activityReady === false ? 'aria-valuetext="進度暫未開放"' : `aria-valuenow="${pct}"`}><span style="width:${pct}%"></span></span></button></div>
    <a class="hero-pet" href="./pet-preview.html" aria-label="前往小夥伴">${sprite(species, "idle", "animal", pet?.stage)}${sprite(species, "petted", "happy", pet?.stage)}</a>
    <span class="chirp">${pct === 100 ? "都完成了！" : !pet && rules ? "來選小夥伴吧！" : species === "dog" ? "汪！一起加油！" : "我陪你，慢慢來。"}</span></section>
    ${dateStrip()}<div class="today-layout"><section class="habit-column">
    <div class="list-title"><h2>${art("sprout")}${current ? "今天" : "這天"}的小約定</h2><button class="text-button" data-view="settings">整理習慣 ${icon("edit")}</button></div>
    ${state.date === today() && habits.length > 0 && done === habits.length ? '<div class="daily-completion-reopen"><button type="button" class="text-button" data-action="celebrate">查看今天的成就</button></div>' : ""}<div class="checkin-toolbar"><p>${state.activityReady === false ? "雲端打卡功能正在準備中。" : !state.habits.length ? "從下方新增一個習慣，陪我一起開始吧。" : state.date > today() ? "還沒到的小約定，等完成後再記下來。" : restDay ? "這天是休息日，連續紀錄會保留，不會多加一天。" : state.date < today() ? "回到這一天，把完成的小事補記下來。" : "做完一件小事，就點右側記下來。"}</p><button class="text-button" data-action="record">${art("plus")}記錄活動</button></div><div class="habit-groups">${PERIODS.map(
      (p) => {
        const group = habits.filter((h) => h.period === p.id);
        return group.map((h) => habitRow(h)).join("");
      },
    ).join("")}</div>
      <button class="new-habit" data-action="new">${art("plus")}新增習慣</button></section>
      <aside class="daily-aside"><section class="memo"><h3>${foodBag()}${e(pet?.name || "小夥伴")}的飯飯</h3>${food}<a href="./pet-preview.html">去看小夥伴 ${icon("arrow")}</a></section>
      <button class="write-note" data-view="journals">${art("journal")}寫下今天的心情 ${icon("arrow")}</button></aside>
      <section class="today-history"><div class="section-heading"><div class="history-heading-copy"><h2>${art("clock")}這天的小腳印</h2>${state.activityReady !== false && !state.activityError ? `<p class="history-count" data-history-count>最近 ${recentActivities.length} 筆／共 ${dayActivities.length} 筆</p>` : ""}</div><button class="text-button nav-link" data-view="activities">查看活動紀錄 ${art("arrow", "forward-arrow")}</button></div>${state.activityError ? '<p class="history-placeholder">活動暫時沒讀到，請到活動紀錄重新讀取。</p>' : dayActivities.length ? activityTimeline(recentActivities, timezone) : '<p class="history-placeholder">記下一次努力，就會在這裡留下小腳印。</p>'}</section></div>`;
  }
  return todayView;
}
