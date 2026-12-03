import { illustration } from "../components/illustrations.js";

/**
 * B 前端｜使用條款與隱私權政策頁面
 * 以下為課程專案的初版示範文案，正式使用前需審閱。
 */

export function createLegalPage(type = "terms") {
  const isTerms = type === "terms";

  const title = isTerms ? "使用條款" : "隱私權政策";

  const content = isTerms
    ? `
      <h3>一、服務說明</h3>
      <p>
        慢慢日常是一個結合習慣養成與虛擬寵物成長的服務，
        提供習慣設定、活動紀錄、日記、寵物養成及好友互動等功能。
      </p>

      <h3>二、帳號使用</h3>
      <p>
        使用者應提供可正常接收驗證郵件的電子郵件，
        並妥善保管自己的登入資訊。
      </p>

      <h3>三、使用者內容</h3>
      <p>
        使用者應確保自行建立的習慣、日記及其他內容，
        不涉及違法或侵害他人權益的行為。
      </p>

      <h3>四、服務調整</h3>
      <p>
        本服務目前為課程開發專案，功能可能因測試、
        維護或開發需要而調整。
      </p>
    `
    : `
      <h3>一、蒐集的資料</h3>
      <p>
        本服務預計處理電子郵件、暱稱、時區、好友碼、
        習慣與活動紀錄、日記及寵物互動資料。
      </p>

      <h3>二、資料使用目的</h3>
      <p>
        資料主要用於帳號驗證、習慣追蹤、
        寵物成長及好友互動等功能。
      </p>

      <h3>三、資料儲存與安全</h3>
      <p>
        本服務預計使用 Supabase 管理帳號與資料，
        並透過存取權限設定限制使用者可讀取的資料。
        相關機制仍需完成測試與驗收。
      </p>

      <h3>四、好友資料可見範圍</h3>
      <p>
        好友互動功能預計僅顯示必要的好友資訊、
        寵物成長狀態及允許查看的互動紀錄。
      </p>

      <h3>五、資料相關問題</h3>
      <p>
        本服務目前處於課程開發階段，
        資料保存期限、刪除方式及聯絡窗口等事項，
        將於正式對外使用前確認。
      </p>
    `;

  return `
    <section class="auth-page">
      <div class="auth-card auth-legal-card">
        <div class="auth-brand">
          <span class="auth-leaf">${illustration("sprout")}</span>
          <h1>慢慢日常</h1>
          <p>LITTLE STEPS, LOVELY DAYS</p>
        </div>

        <div class="auth-heading">
          <h2>${title}</h2>
          <p>請閱讀以下說明，了解服務的使用方式。</p>
        </div>

        <div class="auth-legal-content">
          ${content}
        </div>

        <div class="auth-footer">
          <a href="#register">返回註冊頁面</a>
        </div>
      </div>
    </section>
  `;
}
