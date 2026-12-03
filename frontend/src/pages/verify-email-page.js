import { icon } from "../components/companion-art.js";
import { authBrand } from "../components/brand-ui.js";

/**
 * B 前端｜信箱驗證提示頁面
 * 沿用既有 Supabase 帳號流程，這次僅調整視覺。
 */
export function createVerifyEmailPage() {
  return `
    <section class="auth-page">
      <div class="auth-card">
        ${authBrand()}

        <div class="auth-heading">
          <h2>請確認你的電子郵件</h2>
          <p>
            註冊後需要完成信箱驗證，<br>
            才能開始記錄自己的小小日常。
          </p>
        </div>

        <div class="auth-notice">
          <span class="auth-notice-icon" aria-hidden="true">${icon("mail")}</span>
          <p>請前往信箱查看驗證郵件，並點擊郵件中的驗證連結。</p>
          <p class="auth-notice-hint">
            如果沒有收到郵件，可以先檢查垃圾郵件資料夾。
          </p>
        </div>

        <p class="auth-message"
           role="status"
           aria-live="polite"></p>

        <div class="auth-footer">
          <p>
            已經完成驗證了嗎？
            <a href="#login">返回登入</a>
          </p>
        </div>
      </div>
    </section>
  `;
}
