import { illustration } from "../components/illustrations.js";

/**
 * B 前端｜註冊頁面
 * 由共用帳號入口串接 Supabase Auth；正式同意紀錄待 D 整合。
 */
export function createRegisterPage() {
  return `
    <section class="auth-page">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-leaf">${illustration("sprout")}</span>
          <h1>慢慢日常</h1>
          <p>LITTLE STEPS, LOVELY DAYS</p>
        </div>

        <div class="auth-heading">
          <h2>開始你的小小日常</h2>
          <p>從今天起，和我們一起慢慢變好。</p>
        </div>

        <form id="register-form" class="auth-form">
          <label for="register-email">電子郵件</label>
          <input
            id="register-email"
            name="email"
            type="email"
            placeholder="請輸入電子郵件"
            autocomplete="email"
            required
          />

          <label for="register-password">密碼</label>
          <input
            id="register-password"
            name="password"
            type="password"
            placeholder="請設定密碼"
            autocomplete="new-password"
            minlength="8"
            required
          />

          <label for="register-confirm">確認密碼</label>
          <input
            id="register-confirm"
            name="confirmPassword"
            type="password"
            placeholder="請再次輸入密碼"
            autocomplete="new-password"
            minlength="8"
            required
          />

          <label class="auth-consent">
            <input
              type="checkbox"
              name="agree"
              required
            />
            <span>
              我已閱讀並同意
              <a href="#terms">使用條款</a>
              與
              <a href="#privacy">隱私權政策</a>
            </span>
          </label>

          <button type="submit" class="auth-submit">
            建立帳號
          </button>

          <p class="auth-message" role="status" aria-live="polite"></p>
        </form>

        <div class="auth-footer">
          <p>
            已經有帳號了嗎？
            <a href="#login">返回登入</a>
          </p>
        </div>
      </div>
    </section>
  `;
}
