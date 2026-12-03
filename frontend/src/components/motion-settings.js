import { icon } from "./companion-art.js";
let media,
  installed = false,
  manualPause = false;
const listeners = new Set();
function ensure() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  media = window.matchMedia("(prefers-reduced-motion: reduce)");
  function sync() {
    const paused = manualPause || media.matches;
    document.documentElement.classList.toggle("motion-paused", paused);
    document.querySelectorAll("[data-motion-toggle]").forEach((button) => {
      button.disabled = media.matches;
      button.setAttribute("aria-pressed", String(paused));
      button.innerHTML = `${icon(paused ? "play" : "pause")}<span>${paused ? "播放動畫" : "暫停動畫"}</span>`;
    });
    for (const listener of listeners) listener(paused || document.hidden);
  }
  document.addEventListener("click", (event) => {
    const toggle = event.target.closest?.("[data-motion-toggle]");
    if (toggle && !toggle.disabled) {
      manualPause = !manualPause;
      sync();
    }
    const eye = event.target.closest?.("[data-password-toggle]");
    if (eye) {
      const input = eye.closest(".input-wrap").querySelector("input");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      eye.setAttribute("aria-pressed", String(show));
      eye.setAttribute("aria-label", show ? "隱藏密碼" : "顯示密碼");
    }
  });
  media.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  sync();
}
export function motionPaused() {
  ensure();
  return (
    manualPause ||
    Boolean(media?.matches) ||
    Boolean(globalThis.document?.hidden)
  );
}
export function motionToggle() {
  ensure();
  const paused = manualPause || Boolean(media?.matches);
  return `<button type="button" class="motion-toggle" data-motion-toggle aria-pressed="${paused}" ${media?.matches ? "disabled" : ""}>${icon(paused ? "play" : "pause")}<span>${paused ? "播放動畫" : "暫停動畫"}</span></button>`;
}
export function onMotionChange(listener) {
  ensure();
  listeners.add(listener);
  listener(motionPaused());
  return () => listeners.delete(listener);
}
