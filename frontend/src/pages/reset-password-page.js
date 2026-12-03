import { illustration } from "../components/illustrations.js";

/**
 * B 前端｜重設密碼頁面
 * 目前僅完成 UI，尚未串接 Supabase。
 */
export function createResetPasswordPage() {
  return `
    <section class="auth-page">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-leaf">${illustration("sprout")}</span>
          <h1>慢慢日常</h1>
          <p>LITTLE STEPS, LOVELY DAYS</p>
        </div>

        <div class="auth-heading">
          <h2>設定新密碼</h2>
          <p>為你的帳號設定一組新的密碼，<br>
          繼續記錄每一天的小小進步。</p>
        </div>

        <form id="reset-password-form" class="auth-form">
          <label for="reset-password">新密碼</label>
          <input
            id="reset-password"
            name="password"
            type="password"
            placeholder="請輸入新密碼（至少 8 個字元）"
            autocomplete="new-password"
            minlength="8"
            required
          />

          <label for="reset-confirm">確認新密碼</label>
          <input
            id="reset-confirm"
            name="confirmPassword"
            type="password"
            placeholder="請再次輸入新密碼"
            autocomplete="new-password"
            minlength="8"
            required
          />

          <button type="submit" class="auth-submit">
            更新密碼
          </button>

          <p class="auth-message"
             role="status"
             aria-live="polite"></p>
        </form>

        <div class="auth-footer">
          <p>
            <a href="#login">返回登入</a>
          </p>
        </div>
      </div>
    </section>
  `;
}
