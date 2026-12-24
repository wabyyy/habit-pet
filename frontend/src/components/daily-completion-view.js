import { supportedPet } from "./pet-photo.js";
import { completionSphere } from "./daily-completion-art.js";
import { petSprite } from "./companion-art.js";
import { escapeHTML as e } from "../utils/html.js";

export function dailyCompletionView(model, { sound, paused, reduced }) {
  const pet = supportedPet(model.pet)
    ? model.pet
    : { typeCode: "cat", stage: "baby" };
  const ready =
    Number.isSafeInteger(model.summary?.streak) &&
    !model.loading &&
    !model.error;
  const after = ready ? model.summary.streak : null;
  const before = ready ? model.summary.previousStreak : null;
  const scale = after == null ? 1 : Math.min(1, 1.55 / String(after).length);
  const countBefore =
    model.summary && model.originalTotal !== model.summary.total
      ? model.completed
      : model.beforeCompleted;
  return `<div class="completion-card">
    <button type="button" class="close-button" data-completion="close" aria-label="關閉完成動畫" autofocus><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
    <div class="spark-layer" aria-hidden="true"></div>
    <div class="completion-topline">今天的小成就</div>
    <div class="award-scene" aria-hidden="true">
      <div class="award-halo"></div>${completionSphere}
      <div class="streak-total" style="--streak-font-scale:${scale}"><span class="streak-number-window"><span class="streak-number-reel">${ready ? `<b>${before}</b><b>${after}</b>` : `<b>${model.loading ? "…" : "—"}</b><b>${model.loading ? "…" : "—"}</b>`}</span></span><span class="streak-unit">${model.loading ? "正在讀取連續天數" : model.error ? "連續天數暫未讀到" : "天 · 連續達標"}</span></div>
      <span class="award-label">+1 天</span>
    </div>
    <span class="sr-only" role="status">${ready ? `連續達標從 ${before} 天增加為 ${after} 天。` : model.loading ? "正在讀取連續天數。" : "連續天數暫時沒讀到。"}</span>
    <h2 id="daily-completion-title">今天的小約定，<br/><strong>都完成了！</strong></h2>
    <p id="daily-completion-description" class="completion-description">每一點努力，都有好好算數。<br/>今天的你，又往前走了一點。</p>
    <div class="completion-progress"><div class="progress-caption"><span>今天的完成度</span><span class="completion-count" aria-label="${model.completed} 個習慣，共 ${model.total} 個"><span class="count-slot" aria-hidden="true"><span class="count-digits"><b>${countBefore}</b><b>${model.completed}</b></span></span><span class="count-total" aria-hidden="true"> / ${model.total}</span></span></div><div class="meter-track" role="progressbar" aria-label="今天的習慣完成度" aria-valuemin="0" aria-valuemax="${model.total}" aria-valuenow="${model.completed}" style="--progress-before:${countBefore / model.total}"><span class="meter-fill"></span></div></div>
    ${model.error ? `<p class="completion-help" role="alert">${e(model.error)}</p>` : ""}
    <div class="companion-cheer"><span class="cheer-pet" aria-hidden="true">${petSprite(pet.typeCode, pet.stage, "happy")}</span><p>太好了，<br/><strong>今天也一起做到了。</strong></p><span class="cheer-heart" aria-hidden="true">♡</span></div>
    <button type="button" class="main-button receive-button" data-completion="close">收下今天的成就 <span aria-hidden="true">✓</span></button>
    <div class="completion-actions">${model.error ? '<button type="button" data-completion="retry">重讀連續天數</button>' : `<button type="button" data-completion="replay" ${model.loading ? "disabled" : ""}>再看一次</button>`}<span>·</span><button type="button" data-completion="sound" aria-pressed="${sound}">音效：${sound ? "開" : "關"}</button><span>·</span><button type="button" data-completion="motion" aria-pressed="${paused || reduced}" ${reduced ? "disabled" : ""}>${reduced ? "動態已減少" : paused ? "播放動態" : "暫停動態"}</button></div>
  </div>`;
}
