import {
  pencil,
  sprite,
  svg,
  sun,
  cloud,
  house,
  tree,
  twig,
  grass,
  flower,
  butterfly,
  underline,
} from "../tour/art.js";
import { motionToggle } from "./motion-settings.js";
const logo = new URL("../assets/brand-mark.svg", import.meta.url).href;
export function authBrand() {
  return `<div class="auth-brand"><img class="auth-brand-mark" src="${logo}" width="48" height="57" alt="" /><h1>慢慢日常</h1><p>習慣與小夥伴</p></div>`;
}
export function brandHeader({ account = false } = {}) {
  return `<header class="site-header"><a class="brand" href="./index.html" aria-label="慢慢日常，今日習慣"><img src="${logo}" width="43" height="51" alt="" /><span><strong>慢慢日常</strong><small>習慣與小夥伴</small></span></a><div class="brand-actions">${account ? '<a class="header-profile" href="./auth-preview.html#profile">我的帳號</a><button class="header-signout" type="button" data-account-action="sign-out">登出</button><span class="header-account-message" data-account-message role="status"></span>' : ""}${motionToggle()}</div></header>`;
}
export function loginHero() {
  const meadow = svg(
    "login-meadow",
    540,
    335,
    `
    <g filter="url(#pencil)">
      ${sun(422, 65, 1.17) + cloud(56, 97, 1.25) + cloud(388, 117, 0.7) + cloud(236, 70, 0.76)}
      <path fill="#e3ebce" d="M-5 193Q75 145 236 174T550 109V340H-5"/>
      ${tree(389, 186, 0.6) + house(413, 178, 0.66) + tree(496, 180, 0.94)}
      <path fill="#cbdba9" d="M-5 129Q86 146 202 194T545 164V340H-5"/>
      ${tree(27, 209, 1.18) + tree(73, 211, 0.77, "#c1ce91")}
      <path fill="#e0e7bf" d="M-6 229Q192 171 545 217V341H-6"/>
      <path fill="#d1dfae" d="M-8 240Q114 281 308 238T545 235V341H-8"/>
      <ellipse cx="259" cy="267" rx="165" ry="14" fill="#b6c590" opacity=".73"/>
      ${grass(76, 244) + grass(370, 305) + grass(136, 302) + grass(268, 291, 0.75) + grass(430, 217, 0.8)}
      ${twig(19, 309, 1.06) + flower(61, 275, 1.35) + flower(95, 292, 0.87, "#f6cf70") + flower(46, 304, 0.8)}
      ${twig(527, 271, 1.15, -1) + flower(463, 282, 1.16, "#ffd674") + flower(488, 256, 1.32) + flower(512, 302, 1.06)}
    </g>
    <g class="meadow-flight">${butterfly(137, 92, 0.89, -25)}</g>
  `,
  );
  return `<div class="login-story">${pencil}
    <h1 id="login-title">今天，也慢慢來。${underline}</h1>
    <p>記下一件小事，和小夥伴一起長大。</p>
    <div class="login-illustration" aria-hidden="true">${meadow}
      ${sprite("cat", "idle", "meadow-cat")}${sprite("dog", "idle", "meadow-dog")}
    </div>
  </div>`;
}
