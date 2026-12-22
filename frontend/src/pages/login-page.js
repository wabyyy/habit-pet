import { icon } from "../components/companion-art.js";
import { brandHeader, loginHero } from "../components/brand-ui.js";

/** B's form contract is preserved; auth.js owns the real Supabase login. */
export function createLoginPage() {
  return `${brandHeader()}<main class="login-layout" id="auth-main" aria-labelledby="login-title">${loginHero()}
    <div class="auth-card login-card"><span class="page-marker" aria-hidden="true">${icon("paw")}</span><h2>歡迎回來</h2>
      <form id="login-form" class="auth-form login-fields">
        <label for="login-email">電子郵件</label><div class="input-wrap">${icon("mail")}<input id="login-email" name="email" type="email" placeholder="請輸入電子郵件" autocomplete="email" required /></div>
        <label for="login-password">密碼</label><div class="input-wrap">${icon("lock")}<input id="login-password" name="password" type="password" placeholder="請輸入密碼" autocomplete="current-password" required /><button type="button" class="input-end" data-password-toggle aria-label="顯示密碼" aria-pressed="false">${icon("eye")}</button></div>
        <a class="auth-forgot text-link forgot-link" href="#forgot-password">忘記密碼？</a>
        <button type="submit" class="auth-submit primary-button login-button">登入</button>
        <p class="auth-message" role="status" aria-live="polite"></p>
      </form>
      <p class="register-line">還沒有帳號？<a class="text-link" href="#register">建立新帳號</a></p>
      <div class="legal-links"><a href="#terms">使用條款</a><span>·</span><a href="#privacy">隱私權政策</a></div>
    </div><div class="login-binding" aria-hidden="true">${"<i></i>".repeat(7)}</div></main>`;
}
