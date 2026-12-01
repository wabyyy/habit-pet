import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config/supabase.js";
import {
  createJournalReview,
  publicError,
  REVIEW_HEAD,
} from "./review/journal-review.js";
import { illustration as art } from "./components/illustrations.js";
import { escapeHTML as e } from "./utils/html.js";
const root = document.querySelector("#journal-review");
const review = createJournalReview({
  makeClient: (alias) =>
    createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `pr4-review-${alias}`,
      },
    }),
});
let message = "",
  error = false,
  busy = false;
function card(s) {
  const title = s.alias === "A" ? "甲" : "乙";
  return `<section class="review-card" aria-labelledby="slot-${s.alias}"><div class="review-card-heading"><span class="habit-art">${art(s.alias === "A" ? "book" : "leaf")}</span><div><h2 id="slot-${s.alias}">測試帳號${title}</h2><p>${s.loggedIn ? `已登入 · 身分末六碼 ${e(s.userSuffix)}` : "使用另一個不同的測試帳號"}</p></div>${s.loggedIn ? `<button class="text-button" data-action="logout" data-slot="${s.alias}">登出</button>` : ""}</div>${!s.loggedIn ? `<form method="post" data-form="login" data-slot="${s.alias}"><fieldset><label class="field"><span>測試信箱</span><input name="email" type="email" autocomplete="off" required></label><label class="field"><span>密碼</span><input name="password" type="password" autocomplete="off" required></label><button class="button primary" type="submit">登入${title}帳號</button></fieldset></form>` : `<div class="review-step"><strong>1．新增一篇專用測試日記</strong><p>自動選擇 2099 年未使用的日期，保留既有日記。</p><button class="button secondary" data-action="create" data-slot="${s.alias}" ${s.fixture ? "disabled" : ""}>${art("plus")}新增測試日記</button></div>${s.fixture ? `<div class="fixture-summary"><span>日記 #${e(s.fixture.id)} · ${e(s.fixture.entryDate)}</span><strong>${e(s.fixture.mood)}</strong><p>${e(s.fixture.text)}</p></div><div class="review-step"><strong>2．確認真的讀得到</strong><button class="button secondary" data-action="read" data-slot="${s.alias}">${art("book")}重新查閱日記</button></div><form method="post" data-form="update" data-slot="${s.alias}"><fieldset><strong class="review-step-title">3．親自改一次內容</strong><label class="field"><span>修改心情</span><select name="mood">${["平靜", "開心", "有點累"].map((m) => `<option ${s.fixture.mood === m ? "selected" : ""}>${m}</option>`).join("")}</select></label><label class="field"><span>修改日記內容</span><textarea name="text" rows="3" maxlength="4500" required>${e(s.fixture.text)}</textarea></label><button class="button primary" type="submit">${art("check")}儲存修改並重讀確認</button></fieldset></form>` : ""}`}</section>`;
}
function render() {
  const s = review.snapshot();
  const passed = s.results.filter((r) => r.status === "pass").length;
  root.innerHTML = `<header class="review-heading"><a class="review-brand" href="https://github.com/wabyyy/habit-pet/pull/4" target="_blank" rel="noopener noreferrer">${art("sprout")}慢慢日常 · PR #4 驗收</a><p class="eyebrow">TRY FIRST, MERGE LATER</p><h1>先親自試過，再決定合併。</h1><p>這個獨立工具使用 D 在 #4 的日記 API，不需要 B 的登入畫面，也不會執行 Merge。</p></header><section class="review-notice"><strong>開始前，先知道這幾件事</strong><p>登入兩個不同的專用測試帳號。密碼與登入狀態只留在此分頁的記憶體，重新整理後需再登入。</p><p>按「新增測試日記」會寫入共用 Supabase，內容標記為 PR4 測試資料；沒有覆寫或刪除既有日記。測完可下載結果，把測試日記編號交給 D 清理。</p><details><summary>還沒有測試帳號？</summary><ol><li>開啟 <a href="https://supabase.com/dashboard/project/hpfyjnxjkjjpkcwcdyrq/auth/users" target="_blank" rel="noopener noreferrer">Supabase → Authentication → Users</a>。</li><li>使用 Add user／建立使用者建立兩個帳號，信箱請使用自己可控制的地址，密碼自行設定。</li><li>若建立視窗提供 Auto Confirm User，僅為這兩個測試帳號開啟；否則先完成信箱驗證。全站的信箱驗證設定維持原樣。</li><li>回到這裡，將帳密直接輸入甲、乙欄位，不用貼在聊天或 GitHub。</li></ol></details></section><div class="review-message ${error ? "is-error" : ""}" role="${error ? "alert" : "status"}" aria-live="polite" ${!message ? "hidden" : ""}>${e(message)}</div><div class="review-accounts">${s.slots.map(card).join("")}</div><section class="review-card isolation-section"><h2>${art("leaf")}4．測兩個帳號是否隔離</h2><p>先讓甲、乙各新增一篇測試日記，再按下面的按鈕。測試會嘗試互相讀取及原樣更新這兩篇測試日記，並檢查未登入時是否取得資料。</p><button class="button primary" data-action="isolation" ${s.slots.some((a) => !a.fixture) ? "disabled" : ""}>檢查兩個帳號的資料隔離</button></section><section class="review-card results-section"><div class="review-results-heading"><div><h2>本次驗收結果</h2><p>已通過 ${passed} / ${s.results.length} 項</p></div><button class="button secondary" data-action="download">下載測試結果</button></div><ol class="review-results">${s.results.map((r) => `<li data-case="${r.id}" data-status="${r.status}"><span class="result-dot" aria-hidden="true">${r.status === "pass" ? art("check") : r.status === "fail" ? art("close") : art("clock")}</span><div><strong>${e(r.title)}</strong><p>${e(r.detail)}</p></div><span class="result-label">${{ pass: "通過", fail: "失敗", blocked: "未完成", pending: "待測試" }[r.status]}</span></li>`).join("")}</ol><div class="review-boundary"><strong>判讀結果</strong><p>通過代表本次日記操作與 journals 隔離檢查成功。PR #4 的資料庫 migration、habits／activity_logs 實體資料隔離及正式網站整合，仍要另看 D 的驗收證據；本頁不會把整份 PR 自動標成通過或合併。</p></div></section><footer class="review-footer">測試來源：<a href="https://github.com/wabyyy/habit-pet/tree/${REVIEW_HEAD}" target="_blank" rel="noopener noreferrer">D 的 #4 · ${REVIEW_HEAD.slice(0, 7)}</a> · 測試紀錄與密碼不會上傳到 GitHub。</footer>`;
}
function setBusy(value) {
  busy = value;
  root.setAttribute("aria-busy", String(value));
  root.querySelectorAll("fieldset,button").forEach((el) => {
    if (value) {
      el.dataset.wasDisabled = String(el.disabled);
      el.disabled = true;
    } else {
      el.disabled = el.dataset.wasDisabled === "true";
      delete el.dataset.wasDisabled;
    }
  });
  if (value) {
    const box = root.querySelector(".review-message");
    box.hidden = false;
    box.classList.remove("is-error");
    box.setAttribute("role", "status");
    box.textContent = "正在向 Supabase 確認結果，請稍候……";
  }
}
async function run(fn, success) {
  if (busy) return;
  setBusy(true);
  try {
    await fn();
    message = success;
    error = false;
  } catch (err) {
    message = publicError(err);
    error = true;
  } finally {
    busy = false;
    render();
  }
}
root.addEventListener("submit", (event) => {
  const form = event.target;
  if (!form.matches("form[data-form]")) return;
  event.preventDefault();
  if (busy) return;
  const alias = form.dataset.slot;
  if (form.dataset.form === "login") {
    const email = form.elements.email.value,
      password = form.elements.password.value;
    form.elements.password.value = "";
    run(
      () => review.login(alias, email, password),
      "登入成功，可以新增專用測試日記。",
    );
  } else {
    const mood = form.elements.mood.value,
      text = form.elements.text.value;
    run(
      () => review.update(alias, { mood, text }),
      "修改已儲存，重新查閱的內容一致。",
    );
  }
});
root.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || busy || button.disabled) return;
  const alias = button.dataset.slot;
  if (button.dataset.action === "download") {
    const blob = new Blob([JSON.stringify(review.report(), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `pr4-review-${review.snapshot().runId}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const operations = {
    create: [
      () => review.create(alias),
      "測試日記新增成功，請接著按「重新查閱日記」。",
    ],
    read: [() => review.read(alias), "已從資料庫讀到剛才的日記。"],
    logout: [() => review.logout(alias), "此分頁的帳號已登出。"],
    isolation: [
      () => review.checkIsolation(),
      "權限檢查已完成，請查看下方每一項結果。",
    ],
  };
  const item = operations[button.dataset.action];
  if (item) run(...item);
});
render();
