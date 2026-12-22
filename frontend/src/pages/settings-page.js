import { fig } from "../tour/details.js";
import { pencil } from "../tour/art.js";
import { PERIODS } from "../domain/habits.js";
import { illustration as art } from "../components/illustrations.js";
import { escapeHTML as e } from "../utils/html.js";

export function createSettingsPage({ state, habitRow }) {
  function settingsView() {
    const paused = state.inactive?.length
      ? `<section class="paused-list"><h2>已停用的習慣</h2>
    ${state.inactive.map((h) => `<div><span>${e(h.name)}</span><button class="text-button" data-action="resume" data-id="${e(h.id)}" aria-label="重新啟用${e(h.name)}">重新啟用</button></div>`).join("")}</section>`
      : "";
    const sections = PERIODS.map((p) => {
      const rows = state.habits.filter((h) => h.period === p.id);
      return rows.length
        ? `<h2>${art(p.icon)}${p.label}</h2>${rows.map((h) => habitRow(h, true)).join("")}`
        : "";
    }).join("");
    return `${pencil}<div class="daybook-columns"><aside class="daybook-paper"><h2>${art("sprout")}我的小約定</h2><p>目前有 ${state.habits.length} 個習慣在進行。</p>${fig}<button class="button primary" data-action="new">${art("plus")}新增習慣</button></aside><section class="management-list">${sections}</section></div>${paused}`;
  }

  return settingsView;
}
