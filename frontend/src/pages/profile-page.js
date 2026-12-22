import { pencil } from "../tour/art.js";
import { photo } from "../components/pet-photo.js";
import { daybar } from "../components/daybar.js";
/** 個人資料來自 profiles，登入 Email 來自 Supabase Auth。 */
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

export function createProfilePage(profile) {
  if (!profile) return '<p role="alert">請先登入，才能查看個人資料。</p>';
  const email = escapeHtml(profile.email);
  const nickname = escapeHtml(profile.nickname);
  const friendCode = escapeHtml(profile.friend_code);
  const timezone = profile.timezone ?? "Asia/Taipei";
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
    ${pencil}${daybar("profile", null, false, true, '<button id="logout-button" class="b-profile-logout" type="button">登出帳號</button>')}
    <main class="b-profile-screen">
      <section class="b-profile-card" aria-labelledby="b-profile-title">
        <header class="b-profile-header">
          <h1 id="b-profile-title">我的個人資料</h1>
          <a class="b-profile-home" href="./index.html">回到今日習慣 →</a>
        </header>
        <aside class="profile-photo">
          <div data-profile-photo>${photo(null)}</div>
          <h2 data-profile-nickname>${nickname}</h2>
          <a href="./pet-preview.html">看看我的小夥伴 →</a>
        </aside>
        <form id="profile-form" class="b-profile-form" data-profile-owner="${escapeHtml(profile.id)}">
          <label for="b-profile-email">電子郵件（登入帳號）</label>
          <input id="b-profile-email" name="email" type="email" value="${email}" readonly autocomplete="username" />
          <label for="b-profile-nickname">暱稱</label>
          <input id="b-profile-nickname" name="nickname" type="text" maxlength="50" required value="${nickname}" placeholder="請輸入你的暱稱" autocomplete="nickname" />
          <label for="b-profile-friend">我的好友碼</label>
          <input id="b-profile-friend" name="friendCode" type="text" value="${friendCode}" readonly />
          <p class="b-profile-hint">好友碼由系統產生。</p>
          <label for="b-profile-timezone">時區</label>
          <select id="b-profile-timezone" name="timezone">${timezoneOptions}</select>
          <button type="submit" class="b-profile-primary">儲存個人資料</button>
          <p class="auth-message b-profile-message" role="status" aria-live="polite"></p>
        </form>
      </section>
    </main>`;
}
