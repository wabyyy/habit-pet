import { illustration as art } from "./illustrations.js";
import { escapeHTML as e } from "../utils/html.js";
import {
  wallTime,
  instantFromWall,
  formatActivityInterval,
} from "../domain/activities.js";

export function renderActivityEditor({ root, state, timezone, focus = false }) {
  const layer = root.querySelector(".modal-layer"),
    m = state.modal;
  if (!layer || m?.kind !== "activity") return;
  const h = state.habits.find((h) => h.id === m.draft.habitId);
  const quantity = h?.goal.type === "quantity";
  const unit = state.units.find((u) => u.id === h?.goal.unitId)?.label || "";
  layer.innerHTML = `<div class="dialog-backdrop"><section class="habit-dialog activity-dialog" role="dialog" aria-modal="true" aria-labelledby="activity-dialog-title"><div class="dialog-header"><div><span class="eyebrow">ONE LITTLE STEP</span><h2 id="activity-dialog-title">把做到的事，記下來。</h2></div><button class="icon-button close-dialog" data-action="close" aria-label="關閉活動記錄" ${state.saving ? "disabled" : ""}>${art("close")}</button></div><form id="activity-form" novalidate><fieldset class="form-fields" ${state.saving ? "disabled" : ""}><label class="field"><span>這次完成哪個小約定？</span><select name="habitId">${state.habits.map((h) => `<option value="${e(h.id)}" ${h.id === m.draft.habitId ? "selected" : ""}>${e(h.name)}</option>`).join("")}</select></label><div class="activity-promise"><span class="habit-art ${e(h?.iconId || "book")}">${art(h?.iconId)}</span><div><strong>${e(h?.name || "")}</strong><p>${quantity ? `每日目標 ${e(h.goal.target)} ${e(unit)}` : "做到了，就給自己一個勾。"}</p></div></div>${quantity ? `<label class="field"><span>這次完成多少？</span><div class="amount-input"><input name="quantity" type="number" min="0.01" max="100000" step="0.01" inputmode="decimal" placeholder="例如：25" value="${e(m.draft.quantity)}" required><span>${e(unit)}</span></div><small>分次累積也可以，每一點努力都算數。</small></label>` : `<p class="check-hint">${art("check")}確認完成後，這天的小約定就會打勾。</p>`}<label class="field"><span>實際完成時間</span><input name="occurredAt" type="datetime-local" value="${e(m.draft.occurredAt)}" min="${e(h?.createdOn || "")}T00:00" max="${wallTime(new Date(), timezone)}" required><small>預設為目前時間，請填這筆活動真正完成的時刻。分鐘型會以完成時間減去活動量推算時段，同一習慣的時段不能重疊。依 ${e(timezone)} 歸屬日期。</small></label><label class="field"><span>留一句小記 <small>（選填）</small></span><textarea name="notes" rows="2" maxlength="${state.activityNotesMaxLength || 600}" placeholder="例如：今天讀了很喜歡的一章">${e(m.draft.notes)}</textarea></label><div class="activity-time-preview" data-activity-time-preview></div><div class="activity-preview" data-activity-preview></div></fieldset><div class="form-error" role="alert" ${!m.error ? "hidden" : ""}>${e(m.error?.message || "")}</div><div class="dialog-actions"><button class="button ghost" type="button" data-action="close" ${state.saving ? "disabled" : ""}>先收起來</button><button class="button primary" type="submit" ${state.saving ? "disabled" : ""}>${state.saving ? '<span class="spinner" aria-hidden="true"></span>正在記錄…' : art("check") + (quantity ? "記下這次努力" : "完成並打勾")}</button></div></form></section></div>`;
  updateActivityPreview(root, state, timezone);
  if (focus)
    requestAnimationFrame(() =>
      layer
        .querySelector(quantity ? "[name=quantity]" : "[name=occurredAt]")
        ?.focus(),
    );
}
export function updateActivityPreview(root, state, timezone = "Asia/Taipei") {
  const m = state.modal,
    box = root.querySelector("[data-activity-preview]");
  if (!box || m?.kind !== "activity") return;
  const h = state.habits.find((h) => h.id === m.draft.habitId);
  const timeBox = root.querySelector("[data-activity-time-preview]");
  if (timeBox) {
    let interval = "";
    try {
      interval = formatActivityInterval(
        {
          goalType: h?.goal.type,
          unitId: h?.goal.unitId,
          quantity: Number(m.draft.quantity),
          occurredAt: instantFromWall(m.draft.occurredAt, timezone),
        },
        timezone,
      );
    } catch {
      /* 日期尚未完整時，交由送出驗證提示。 */
    }
    timeBox.hidden = !interval;
    timeBox.textContent = interval ? `本次活動時段：${interval}` : "";
  }
  const sameDate = m.draft.occurredAt.slice(0, 10) === state.date;
  if (h?.goal.type !== "quantity" || !sameDate || !h.todayProgress) {
    box.textContent = "送出時間會另外保存，讓每一步都有跡可循。";
    return;
  }
  const value = h.todayProgress.value,
    amount = Number(m.draft.quantity);
  const after =
    Math.round(
      (value + (Number.isFinite(amount) && amount > 0 ? amount : 0)) * 100,
    ) / 100;
  const unit = state.units.find((u) => u.id === h.goal.unitId)?.label || "";
  box.innerHTML = `<span>這天已累積 ${e(value)} ${e(unit)}</span><strong>${e(value)} ＋ ${e(Number.isFinite(amount) && amount > 0 ? amount : 0)} ＝ ${e(after)} ${e(unit)}</strong><small>${after >= h.goal.target ? "記錄後，就達到這天的目標了。" : `距離目標還有 ${Math.round((h.goal.target - after) * 100) / 100} ${e(unit)}，慢慢來。`}</small>`;
}
