import { illustration as art } from "./illustrations.js";
import { icon } from "./companion-art.js";
import { escapeHTML as e } from "../utils/html.js";
import { underline } from "../tour/art.js";

const pages = [
  ["today", "sun", "今天", "今日習慣"],
  ["pet", "paw", "小夥伴", "小夥伴"],
  ["stats", "stats", "足跡", "習慣統計"],
  ["journals", "journal", "日記", "心情日記"],
  ["friends", "friends", "好友", "好友"],
];

export function daybar(view, account, help, external = false, tools = "") {
  const links = pages
    .map(([id, pic, text, label]) => {
      const active =
        view === id ||
        (id === "today" && view === "settings") ||
        (id === "stats" && view === "activities");
      const attrs = `class="nav-link" aria-label="${label}" ${active ? 'aria-current="page"' : ""}`;
      const title = art(pic) + text + (active ? underline : "");
      return id === "pet"
        ? `<a ${attrs} data-companion href="./pet-preview.html">${title}</a>`
        : external
          ? `<a ${attrs} href="./index.html?view=${id}">${title}</a>`
          : `<button ${attrs} data-view="${id}">${title}</button>`;
    })
    .join("");
  return `<header class="daybar">
    <a href="${external ? "./index.html" : "#today"}" class="brand" data-view="today"><img src="assets/brand-mark.svg" alt="">慢慢日常</a>
    <nav class="mobile-tabs" aria-label="主要導覽">${links}</nav>
    <div class="account-controls">${tools}
      ${help ? '<button class="tour-help" data-action="learn" title="新手教學" aria-label="新手教學">?</button>' : ""}
      ${
        account
          ? `<a class="account-profile" href="auth-preview.html#profile" aria-label="個人資料">${icon("profile")}<span>${e(account.nickname || account.email || "我的帳號")}</span></a>
       <button class="account-sign-out" data-account-action="sign-out">登出</button>
       <span class="account-message" data-account-message role="status"></span>`
          : ""
      }
    </div>
  </header>`;
}
