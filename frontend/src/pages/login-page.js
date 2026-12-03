import { illustration } from "../components/illustrations.js";

/**
 * B 前端｜登入頁面
 * 由共用帳號入口串接 Supabase Auth。
 */
export function createLoginPage() {
  return `
    <section class="auth-page">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-leaf">${illustration("sprout")}</span>
          <h1>慢慢日常</h1>
          <p>LITTLE STEPS, LOVELY DAYS</p>
        </div>

        <div class="auth-heading">
          <h2>歡迎回來</h2>
          <p>每一天的小小進步，都值得被記得。</p>
        </div>

        <form id="login-form" class="auth-form">
          <label for="login-email">電子郵件</label>
          <input
            id="login-email"
            name="email"
            type="email"
            placeholder="請輸入電子郵件"
            autocomplete="email"
            required
          />

          <label for="login-password">密碼</label>
          <input
            id="login-password"
            name="password"
            type="password"
            placeholder="請輸入密碼"
            autocomplete="current-password"
            required
          />

          <a class="auth-forgot" href="#forgot-password">
            忘記密碼？
          </a>

          <button type="submit" class="auth-submit">
            登入
          </button>

          <p class="auth-message" role="status" aria-live="polite"></p>
        </form>

        <div class="auth-footer">
          <p>
            還沒有帳號嗎？
            <a href="#register">建立新帳號</a>
          </p>
        </div>
      </div>
    </section>
  `;
}
