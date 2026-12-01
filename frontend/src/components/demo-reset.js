import { illustration as art } from "./illustrations.js";
import { escapeHTML as e } from "../utils/html.js";
export const DEMO_RESET_TOKEN = "week3-overlap";
export function renderDemoReset({ root, state, focus = false }) {
  const layer = root.querySelector(".modal-layer");
  if (!layer || state.modal?.kind !== "reset") return;
  layer.innerHTML = `<div class="dialog-backdrop"><section class="habit-dialog reset-dialog" role="dialog" aria-modal="true" aria-labelledby="reset-dialog-title"><div class="dialog-header"><div><span class="eyebrow">A FRESH LITTLE START</span><h2 id="reset-dialog-title">重新開始測試？</h2></div><button class="icon-button close-dialog" data-action="close" aria-label="關閉重設視窗" ${state.saving ? "disabled" : ""}>${art("close")}</button></div><p class="reset-description">這會清除此瀏覽器在這個網址保存的習慣與活動，恢復成 <strong>4 個示範習慣、0 筆活動紀錄</strong>。原有的測試習慣與進度會一併清除。</p><p class="reset-description">只重設本機習慣與活動，Supabase 帳號、日記及其他資料不受影響。</p><form id="reset-demo-form"><div class="form-error" role="alert" ${!state.modal.error ? "hidden" : ""}>${e(state.modal.error?.message || "")}</div><div class="dialog-actions"><button type="button" class="button ghost" data-action="close" ${state.saving ? "disabled" : ""}>先保留資料</button><button class="button primary" type="submit" ${state.saving ? "disabled" : ""}>${state.saving ? "正在重設…" : "恢復示範資料"}</button></div></form></section></div>`;
  if (focus)
    requestAnimationFrame(() =>
      root.querySelector('[data-action="close"]')?.focus(),
    );
}
