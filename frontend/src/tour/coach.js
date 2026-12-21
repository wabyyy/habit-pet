import { sprite, curved } from "./art.js";
import { icon } from "../components/companion-art.js";
import { escapeHTML as e } from "../utils/html.js";
export function coach(guide, target, { text, step, pet, skip }) {
  const { name, typeCode: animal, stage } = pet;
  const disabled = [];
  for (let t = target; t && t !== document.body; t = t.parentElement) {
    for (const sib of t.parentElement.children)
      if (
        sib !== t &&
        sib !== guide &&
        sib instanceof HTMLElement &&
        !sib.inert
      ) {
        sib.inert = true;
        disabled.push(sib);
      }
  }
  document.body.classList.add("coaching");
  guide.innerHTML = `<div class="spot"></div><button type="button" class="skip skipfixed" data-a="skip">跳過教學 <i>Skip</i>${icon("arrow")}</button>
 <div class="coach" role="status"><div class="speaker">${sprite(animal, step % 2 === 1 ? "petted" : "idle", "", stage)}</div><div class="bubble"><div><b>${e(name)}</b><span>練習　${step} / 9</span></div><p>${e(text)}</p></div></div>${curved}`;
  guide.querySelector("button").onclick = () => skip();
  const spot = guide.querySelector(".spot"),
    bubble = guide.querySelector(".coach"),
    arrow = guide.querySelector(".curved");
  let raf = 0;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  function position() {
    if (!target.isConnected) return;
    const w = innerWidth,
      h = innerHeight,
      small = w <= 760;
    const bw = bubble.offsetWidth,
      bh = bubble.offsetHeight;
    const rect = () => target.getBoundingClientRect();
    let r = rect();
    const pad = small ? 6 : 9,
      sep = small ? 35 : 51;
    if (target.matches(".habit-dialog")) {
      const safe =
        Math.ceil(
          guide.querySelector(".skipfixed").getBoundingClientRect().bottom,
        ) +
        bh +
        sep +
        9;
      target.parentElement.style.paddingTop = safe + "px";
      target.style.maxHeight = "calc(100dvh - " + (safe + 16) + "px)";
      r = rect();
    }
    if (target.matches("nav *") && !small && r.top < 0) {
      window.scrollTo(0, 0);
      r = rect();
    }
    if (!target.matches(".habit-dialog,nav *")) {
      const hi = h - (small ? 96 : 28);
      const lo = small ? 72 : 90;
      if (r.bottom > hi || r.top < lo) {
        window.scrollBy(0, r.bottom > hi ? r.bottom - hi : r.top - lo);
        r = rect();
      }
      if (r.top - bh - sep < lo && r.bottom + bh + sep > h - 15) {
        window.scrollBy(0, r.top - lo);
        r = rect();
      }
    }
    const cx = r.left + r.width / 2;
    const down =
      !target.matches(".habit-dialog") &&
      r.bottom + bh + sep < h - 14 &&
      (r.top < bh + sep + 75 || r.bottom < h * 0.58);
    const by = clamp(down ? r.bottom + sep : r.top - bh - sep, 8, h - bh - 8);
    const bx = clamp(cx - bw / 2 + (small ? 0 : 95), 12, w - bw - 12);
    const round =
      r.height < 80 && r.width < 80
        ? "50%"
        : target.classList.contains("habit-dialog")
          ? "27px"
          : "18px";
    spot.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;border-radius:${round}`;
    bubble.style.left = bx + "px";
    bubble.style.top = by + "px";
    const flip = cx > w * 0.58;
    const available = down ? by - r.bottom : r.top - by - bh;
    const len = Math.min(small ? 40 : 63, available - 7);
    arrow.style.cssText = `display:${len < 26 ? "none" : "block"};width:${len * 1.25}px;height:${len}px;left:${clamp(cx - (flip ? len : len * 0.24), 6, w - len * 1.25 - 6)}px;top:${down ? r.bottom + 7 : r.top - len - 7}px;transform:scale(${flip ? -1 : 1},${down ? 1 : -1})`;
  }
  const queue = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(position);
  };
  const keys = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      skip();
      return;
    }
    if (e.key === "Tab") {
      const buttons = [
        ...(target.matches("button,a")
          ? [target]
          : [
              ...target.querySelectorAll("input,textarea,select,button,a"),
            ].filter((el) => !el.disabled && el.getClientRects().length)),
        guide.querySelector("button"),
      ];
      const i = buttons.indexOf(document.activeElement);
      e.preventDefault();
      buttons[
        (i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length
      ].focus({ preventScroll: !target.matches(".habit-dialog") });
    }
  };
  const outside = (e) => {
    if (
      !target.contains(e.target) &&
      !guide.querySelector("button").contains(e.target)
    ) {
      e.stopImmediatePropagation();
      e.preventDefault();
      if (
        e.type === "click" &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        bubble.animate(
          [{ translate: "0" }, { translate: "0 -5px" }, { translate: "0" }],
          { duration: 270 },
        );
    }
  };
  for (const k of ["click", "pointerdown"])
    document.addEventListener(k, outside, true);
  document.addEventListener("keydown", keys, true);
  window.addEventListener("resize", queue);
  window.addEventListener("scroll", queue);
  const ro = new ResizeObserver(queue);
  ro.observe(target);
  ro.observe(bubble);
  position();
  queue();
  if (target.matches("button,a")) target.focus({ preventScroll: true });
  return () => {
    guide.replaceChildren();
    for (const el of disabled) el.inert = false;
    document.body.classList.remove("coaching");
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener("resize", queue);
    window.removeEventListener("scroll", queue);
    document.removeEventListener("keydown", keys, true);
    for (const k of ["click", "pointerdown"])
      document.removeEventListener(k, outside, true);
  };
}
