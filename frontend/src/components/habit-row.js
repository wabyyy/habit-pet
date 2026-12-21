import { illustration as art } from "./illustrations.js";
import { escapeHTML as e } from "../utils/html.js";
import { PERIODS, scheduleLabel, targetLabel } from "../domain/habits.js";

export function createHabitRowRenderer({ state }) {
  function habitRow(h, manage = false) {
    const done = h.todayProgress?.isCompleted,
      value = h.todayProgress?.value || 0;
    const ready = state.activityReady !== false;
    const pending = !manage && !h.todayProgress;
    return `<article class="habit-row ${done && !manage ? "completed" : ""}"><span class="habit-art ${e(h.iconId)}">${art(h.iconId)}</span><button class="habit-description" data-action="${manage ? "edit" : "record"}" data-id="${e(h.id)}" aria-label="${manage ? "編輯" : "記錄"}${e(h.name)}"><strong>${e(h.name)}</strong><span>${manage ? e(scheduleLabel(h.weekdays)) + " · " : PERIODS.find((p) => p.id === h.period).label + " · "}${e(targetLabel(h, state.units))}${!manage ? `<span class="quantity-caption"> · ${pending ? "暫未開放" : done ? "已達標" : h.goal.type === "quantity" ? `已累積 ${e(value)} ${e(state.units.find((u) => u.id === h.goal.unitId)?.label || "")}` : "尚未完成"}</span>` : ""}</span>${!manage && h.goal.type === "quantity" && !pending ? `<span class="habit-mini-track" aria-hidden="true"><i style="width:${Math.min(100, (value / h.goal.target) * 100)}%"></i></span>` : ""}</button>${manage ? `<span class="period-tag ${h.period}">${PERIODS.find((p) => p.id === h.period).label}</span>` : h.goal.type === "quantity" ? `<span class="row-quantity"><strong>${pending ? "—" : e(value)}</strong><span> / ${e(h.goal.target)}</span></span>` : ""}${!manage ? `<button class="completion-mark ${done ? "checked" : ""}" data-action="record" data-id="${e(h.id)}" aria-label="${done && h.goal.type === "check" ? "已完成" : h.goal.type === "quantity" ? "新增活動：" : "完成打卡："}${e(h.name)}" ${!ready || (done && h.goal.type === "check") || state.date > state.todayDate ? "disabled" : ""}>${done ? art("check") : h.goal.type === "quantity" ? art("plus") : ""}</button>` : ""}<button class="row-edit" data-action="edit" data-id="${e(h.id)}" aria-label="修改${e(h.name)}">${art("edit")}</button>${manage && state.canPause ? `<button class="text-button pause-habit" data-action="pause" data-id="${e(h.id)}" aria-label="停用${e(h.name)}">停用</button>` : ""}</article>`;
  }
  return habitRow;
}
