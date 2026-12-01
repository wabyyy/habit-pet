import { illustration } from "../components/illustrations.js";
/** 個人資料展示：以 Supabase Auth getUser() 回傳資料為準，不使用假 Email/好友碼。 */
function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

export function createProfilePage(user) {
  if (!user) return '<p role="alert">請先登入，才能查看個人資料。</p>';
  const metadata = user.user_metadata ?? {};
  const email = escapeHtml(user.email ?? "");
  const nickname = escapeHtml(metadata.nickname ?? "");
  const friendCode = escapeHtml(metadata.friend_code ?? "");
  const timezone = metadata.timezone ?? "Asia/Taipei";
  const timezones = [
    ["Asia/Taipei", "台灣（Asia/Taipei）"],
    ["Asia/Tokyo", "日本（Asia/Tokyo）"],
    ["Asia/Seoul", "韓國（Asia/Seoul）"],
    ["UTC", "世界協調時間（UTC）"],
  ];
  // 儲存中的舊時區不在選項內時保留，不會默默覆蓋成台灣時區。
  if (!timezones.some(([value]) => value === timezone)) {
    timezones.push([timezone, timezone]);
  }
  const timezoneOptions = timezones
    .map(
      ([value, label]) =>
        `<option value="${escapeHtml(value)}" ${value === timezone ? "selected" : ""}>${escapeHtml(label)}</option>`,
    )
    .join("");

  return `
    <main class="b-profile-screen">
      <section class="b-profile-card" aria-labelledby="b-profile-title">
        <header class="b-profile-header">
          <div class="b-profile-sprout" aria-hidden="true">${illustration("sprout")}</div>
          <div class="b-profile-brand">慢 慢 日 常</div>
          <p class="b-profile-tagline">LITTLE STEPS, LOVELY DAYS</p>
          <h1 id="b-profile-title">我的個人資料</h1>
          <p class="b-profile-subtitle">設定自己的小小日常，讓每一天更有你的風格。</p>
        </header>
        <form id="profile-form" class="b-profile-form">
          <label for="b-profile-email">電子郵件（登入帳號）</label>
          <input id="b-profile-email" name="email" type="email" value="${email}" readonly autocomplete="username" />
          <label for="b-profile-nickname">暱稱</label>
          <input id="b-profile-nickname" name="nickname" type="text" maxlength="50" required value="${nickname}" placeholder="請輸入你的暱稱" autocomplete="nickname" />
          <label for="b-profile-friend">我的好友碼</label>
          <input id="b-profile-friend" name="friendCode" type="text" value="${friendCode}" placeholder="好友功能準備中" readonly />
          <p class="b-profile-hint">好友碼將由好友功能提供，目前不開放自行設定。</p>
          <label for="b-profile-timezone">時區</label>
          <select id="b-profile-timezone" name="timezone">${timezoneOptions}</select>
          <button type="submit" class="b-profile-primary">儲存個人資料</button>
          <p class="auth-message b-profile-message" role="status" aria-live="polite"></p>
        </form>
        <a class="b-profile-home" href="./index.html">回到今日習慣</a>
        <button id="logout-button" class="b-profile-logout" type="button">登出帳號</button>
      </section>
    </main>`;
}
