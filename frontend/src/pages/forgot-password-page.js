import { illustration } from "../components/illustrations.js";

/**
 * B 前端｜忘記密碼頁面
 * 目前僅完成畫面，尚未串接 Supabase。
 */
export function createForgotPasswordPage() {
  return `
    <section class="auth-page">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-leaf">${illustration("sprout")}</span>
          <h1>慢慢日常</h1>
          <p>LITTLE STEPS, LOVELY DAYS</p>
        </div>

        <div class="auth-heading">
          <h2>忘記密碼了嗎？</h2>
          <p>別擔心，輸入註冊時使用的電子郵件，<br>
          我們會協助你重新設定密碼。</p>
        </div>

        <form id="forgot-password-form" class="auth-form">
          <label for="forgot-email">電子郵件</label>
          <input
            id="forgot-email"
            name="email"
            type="email"
            placeholder="請輸入註冊時的電子郵件"
            autocomplete="email"
            required
          />

          <button type="submit" class="auth-submit">
            寄送重設密碼連結
          </button>

          <p class="auth-message"
             role="status"
             aria-live="polite"></p>
        </form>

        <div class="auth-footer">
          <p>
            想起密碼了嗎？
            <a href="#login">返回登入</a>
          </p>
        </div>
      </div>
    </section>
  `;
}
