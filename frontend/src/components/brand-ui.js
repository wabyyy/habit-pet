import { motionToggle } from "./motion-settings.js";
const logo = new URL("../assets/brand-mark.svg", import.meta.url).href;
export function authBrand() {
  return `<div class="auth-brand"><img class="auth-brand-mark" src="${logo}" width="48" height="57" alt="" /><h1>慢慢日常</h1><p>習慣與小夥伴</p></div>`;
}
export function brandHeader({ account = false } = {}) {
  return `<header class="site-header"><a class="brand" href="./index.html" aria-label="慢慢日常，今日習慣"><img src="${logo}" width="43" height="51" alt="" /><span><strong>慢慢日常</strong><small>習慣與小夥伴</small></span></a><div class="brand-actions">${account ? '<a class="header-profile" href="./auth-preview.html#profile">我的帳號</a><button class="header-signout" type="button" data-account-action="sign-out">登出</button><span class="header-account-message" data-account-message role="status"></span>' : ""}${motionToggle()}</div></header>`;
}
