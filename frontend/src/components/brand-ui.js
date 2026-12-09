import { icon, plant, openBook, catSprite } from "./companion-art.js";
import { motionToggle } from "./motion-settings.js";
const logo = new URL("../assets/brand-mark.svg", import.meta.url).href;
export function authBrand() {
  return `<div class="auth-brand"><img class="auth-brand-mark" src="${logo}" width="48" height="57" alt="" /><h1>慢慢日常</h1><p>習慣與小夥伴</p></div>`;
}
export function brandHeader({ account = false } = {}) {
  return `<header class="site-header"><a class="brand" href="./index.html" aria-label="慢慢日常，今日習慣"><img src="${logo}" width="43" height="51" alt="" /><span><strong>慢慢日常</strong><small>習慣與小夥伴</small></span></a><div class="brand-actions">${account ? '<a class="header-profile" href="./auth-preview.html#profile">我的帳號</a><button class="header-signout" type="button" data-account-action="sign-out">登出</button><span class="header-account-message" data-account-message role="status"></span>' : ""}${motionToggle()}</div></header>`;
}
export function loginHero() {
  return `<div class="login-story"><span class="eyebrow">LITTLE STEPS, LOVELY DAYS</span><h1 id="login-title">今天，也慢慢來。</h1><p class="story-subtitle">從一件小事開始，<br class="desktop-break" />和小夥伴一起長大。</p><div class="login-scene" aria-label="小貓在書本與植物旁安靜休息"><span class="scene-sun"></span><span class="scene-rug"></span><span class="pet-shadow login-shadow"></span>${plant("login-plant")}${catSprite("young", "sleepy", "login-cat breathing")}${openBook()}<span class="floating-leaf leaf-one">${icon("leaf")}</span><span class="floating-leaf leaf-two">${icon("leaf")}</span><span class="sleep-note" aria-hidden="true">z<span>z</span></span></div><p class="story-footnote">${icon("leaf")}不用完美，有開始就很好。</p></div>`;
}
