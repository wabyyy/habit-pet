import { photo } from "./components/pet-photo.js";
import { createPetCloudService } from "./services/pet-cloud-service.js";
import { motionPaused } from "./components/motion-settings.js";
import { createLoginPage } from "./pages/login-page.js";
import { createRegisterPage } from "./pages/register-page.js";
import { createForgotPasswordPage } from "./pages/forgot-password-page.js";
import { createResetPasswordPage } from "./pages/reset-password-page.js";
import { createVerifyEmailPage } from "./pages/verify-email-page.js";
import { createProfilePage } from "./pages/profile-page.js";
import { createLegalPage } from "./pages/legal-page.js";
import { getAuthService } from "./services/auth-service.js";

const app = document.getElementById("auth-app");
function emailErrorMessage(error, fallback) {
  if (error.status === 429 || error.code === "over_email_send_rate_limit")
    return "目前寄信次數已達上限，請稍後再試。";
  if (error.code === "email_address_not_authorized")
    return "目前測試寄信服務只開放指定信箱，請聯絡專案負責人。";
  return fallback;
}
const callbackParams = new URLSearchParams(location.hash.slice(1));
const hasEmailSession =
  callbackParams.has("access_token") ||
  new URLSearchParams(location.search).has("code");
let callbackErrorPending = callbackParams.has("error");
const authService = getAuthService();
let renderSequence = 0;
let profileAccountId;
let photoService;
async function loadPhoto(profile) {
  const slot = app.querySelector("[data-profile-photo]");
  if (!slot) return;
  let service;
  try {
    service = photoService = createPetCloudService(profile);
    const { pets } = await service.getOverview();
    let selected;
    try {
      selected = JSON.parse(
        localStorage.getItem(service.preferencesKey),
      )?.petId;
    } catch {}
    if (slot.isConnected && profileAccountId === profile.id)
      slot.innerHTML = photo(pets.find((p) => p.id === selected) || pets[0]);
  } catch {
    // The landscape is still available when companion data is unavailable.
  } finally {
    service?.dispose();
    if (photoService === service) photoService = null;
  }
}
let registerDraft = null;
let recoveryAuthorized = false;
let recoveryLinkPending =
  new URLSearchParams(location.search).get("mode") === "recovery" ||
  callbackParams.get("type") === "recovery";

function saveRegisterDraft() {
  const form = app.querySelector("#register-form");
  if (!form) return;
  // 僅存於目前分頁記憶體；不寫入 localStorage 或 sessionStorage。
  registerDraft = {
    email: form.elements.email?.value ?? "",
    password: form.elements.password?.value ?? "",
    confirmPassword: form.elements.confirmPassword?.value ?? "",
    agree: form.elements.agree?.checked ?? false,
  };
}

function restoreRegisterDraft() {
  if (!registerDraft) return;
  const form = app.querySelector("#register-form");
  if (!form) return;
  if (form.elements.email) form.elements.email.value = registerDraft.email;
  if (form.elements.password)
    form.elements.password.value = registerDraft.password;
  if (form.elements.confirmPassword) {
    form.elements.confirmPassword.value = registerDraft.confirmPassword;
  }
  if (form.elements.agree) form.elements.agree.checked = registerDraft.agree;
}

async function renderPage() {
  photoService?.dispose();
  const run = ++renderSequence;
  const page = location.hash.slice(1);

  if (callbackErrorPending) {
    callbackErrorPending = false;
    recoveryLinkPending = false;
    history.replaceState(null, "", `${location.pathname}#login`);
    app.innerHTML =
      '<section class="auth-page"><div class="auth-card"><h1>連結暫時無法使用</h1><p>驗證連結可能已使用或過期，請返回登入或重新申請。</p><a href="#login" data-auth-return>返回登入</a></div></section>';
    return;
  }
  // Tokens stay untouched until the SDK has processed the recovery callback.
  if (recoveryLinkPending && !recoveryAuthorized) {
    app.innerHTML =
      '<section class="auth-page"><div class="auth-card"><h1>正在確認密碼重設連結…</h1><p>若長時間沒有反應，請重新申請重設郵件。</p><a href="./auth-preview.html#login">返回登入</a></div></section>';
    document.title = "確認重設連結｜慢慢日常";
    return;
  }

  if (page === "profile") {
    app.textContent = "正在載入個人資料…";
    document.title = "個人資料｜慢慢日常";
    try {
      const profile = await authService.getProfile();
      if (run !== renderSequence || location.hash.slice(1) !== "profile")
        return;
      profileAccountId = profile.id;
      app.innerHTML = createProfilePage(profile);
      void loadPhoto(profile);
    } catch (error) {
      if (run !== renderSequence || location.hash.slice(1) !== "profile")
        return;
      if (
        error.name === "AuthSessionMissingError" ||
        error.code === "PROFILE_SESSION_CHANGED" ||
        (error.name === "AuthApiError" && [401, 403].includes(error.status))
      ) {
        location.hash = "login";
      } else {
        app.innerHTML =
          '<section class="auth-page"><div class="auth-card"><h1>無法載入個人資料</h1><p role="alert">請確認網路連線後重試。</p><button type="button" id="profile-retry">再試一次</button><a href="./index.html">回到今日習慣</a></div></section>';
      }
    }
    return;
  }

  switch (page) {
    case "register":
      app.innerHTML = createRegisterPage();
      document.title = "建立帳號｜慢慢日常";
      restoreRegisterDraft();
      break;
    case "forgot-password":
      app.innerHTML = createForgotPasswordPage();
      document.title = "忘記密碼｜慢慢日常";
      break;
    case "reset-password":
      if (!recoveryAuthorized) {
        app.innerHTML =
          '<section class="auth-page"><div class="auth-card"><h1>請從密碼重設郵件進入</h1><p>需要有效的重設連結，才能設定新密碼。</p><a href="#forgot-password">重新申請重設郵件</a><p><a href="#login">返回登入</a></p></div></section>';
        document.title = "無法重設密碼｜慢慢日常";
        break;
      }
      app.innerHTML = createResetPasswordPage();
      document.title = "重設密碼｜慢慢日常";
      break;
    case "verify-email":
      app.innerHTML = createVerifyEmailPage();
      document.title = "信箱驗證｜慢慢日常";
      break;
    case "terms":
      app.innerHTML = createLegalPage("terms");
      document.title = "使用條款｜慢慢日常";
      break;
    case "privacy":
      app.innerHTML = createLegalPage("privacy");
      document.title = "隱私權政策｜慢慢日常";
      break;
    default:
      app.innerHTML = createLoginPage();
      document.title = "會員登入｜慢慢日常";
  }
}

// Supabase 驗證郵件中的 recovery session 完成交換後，才允許顯示重設頁。
// 此 callback 不執行 await，以免與 Supabase auth 初始化鎖互相等待。
authService.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY" && session) {
    recoveryAuthorized = true;
    recoveryLinkPending = false;
    // 此時 SDK 已完成 token 處理，清掉可能含敏感資訊的回傳網址。
    history.replaceState(null, "", `${location.pathname}#reset-password`);
    setTimeout(() => {
      void renderPage();
    }, 0);
  } else if (event === "SIGNED_OUT") {
    profileAccountId = undefined;
    recoveryAuthorized = false;
    recoveryLinkPending = false;
    if (location.hash === "#profile") {
      ++renderSequence;
      app.replaceChildren();
      setTimeout(() => {
        location.replace("./auth-preview.html#login");
      }, 0);
    }
  } else if (
    event === "SIGNED_IN" &&
    session &&
    hasEmailSession &&
    !recoveryLinkPending
  ) {
    setTimeout(() => {
      location.replace("./index.html");
    }, 0);
  } else if (
    event === "SIGNED_IN" &&
    location.hash === "#profile" &&
    session?.user?.id !== profileAccountId
  ) {
    profileAccountId = session?.user?.id;
    ++renderSequence;
    app.replaceChildren();
    setTimeout(() => {
      void renderPage();
    }, 0);
  }
});

window.addEventListener("hashchange", () => {
  if (!["#register", "#terms", "#privacy"].includes(location.hash))
    registerDraft = null;
  void renderPage();
  if (["#terms", "#privacy"].includes(location.hash)) window.scrollTo(0, 0);
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted && location.hash === "#profile") void renderPage();
});

app.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link || !app.contains(link)) return;
  if (link.hasAttribute("data-auth-return")) {
    event.preventDefault();
    recoveryLinkPending = false;
    history.replaceState(null, "", `${location.pathname}#login`);
    void renderPage();
    return;
  }
  if (["#terms", "#privacy"].includes(link.getAttribute("href"))) {
    saveRegisterDraft();
  }
});

app.addEventListener("click", async (event) => {
  if (event.target.closest("#profile-retry")) {
    void renderPage();
    return;
  }
  const button = event.target.closest("#logout-button");
  if (!button || !app.contains(button) || button.disabled) return;
  button.disabled = true;
  button.textContent = "登出中...";
  try {
    await authService.signOut();
    history.replaceState(null, "", `${location.pathname}#login`);
    await renderPage();
  } catch (error) {
    console.error("Logout failed:", error.message);
    const message = app.querySelector(".auth-message");
    if (message) message.textContent = "登出失敗，請稍後再試。";
    button.disabled = false;
    button.textContent = "登出帳號";
  }
});

app.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const message = form.querySelector(".auth-message");
  const setMessage = (text) => {
    if (message) message.textContent = text;
  };

  if (form.id === "login-form") {
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    const button = form.querySelector('button[type="submit"]');
    if (!button || button.disabled) return;
    button.disabled = true;
    button.textContent = "登入中...";
    setMessage("");
    try {
      const data = await authService.signIn(email, password);
      if (!data.user) throw new Error("無法取得登入使用者資料");
      if (!form.isConnected) return;
      const welcome = form.closest(".login-layout");
      if (welcome && !motionPaused()) {
        button.textContent = "登入成功";
        welcome.classList.add("greeting");
        await new Promise((resolve) => setTimeout(resolve, 950));
      }
      if (form.isConnected) location.replace("./index.html");
    } catch (error) {
      console.error("Login failed:", error.message);
      setMessage("登入失敗，請確認帳號、密碼及信箱驗證狀態。");
    } finally {
      button.disabled = false;
      button.textContent = "登入";
    }
    return;
  }

  if (form.id === "register-form") {
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    const confirm = form.elements.confirmPassword.value;
    const agree = form.elements.agree?.checked ?? false;
    const button = form.querySelector('button[type="submit"]');
    if (!button || button.disabled) return;
    if (password !== confirm) {
      setMessage("兩次輸入的密碼不一致。");
      return;
    }
    if (!agree) {
      setMessage("請先閱讀並同意使用條款與隱私權政策。");
      return;
    }
    button.disabled = true;
    button.textContent = "註冊中...";
    setMessage("");
    try {
      const data = await authService.signUp(email, password);
      if (!data.user) throw new Error("註冊未取得使用者資料");
      registerDraft = null;
      if (data.session) {
        location.replace("./index.html");
      } else {
        location.hash = "verify-email";
      }
    } catch (error) {
      console.error("Registration failed:", error.message);
      setMessage(
        emailErrorMessage(error, "註冊未完成，請確認資料或稍後再試。"),
      );
    } finally {
      button.disabled = false;
      button.textContent = "建立帳號";
    }
    return;
  }

  if (form.id === "forgot-password-form") {
    const email = form.elements.email.value.trim();
    const button = form.querySelector('button[type="submit"]');
    if (!button || button.disabled) return;
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "寄送中...";
    setMessage("");
    try {
      await authService.resetPassword(email);
      setMessage("如果此信箱已註冊，請至信箱查看密碼重設郵件。");
    } catch (error) {
      console.error("Password reset failed:", error.message);
      setMessage(
        emailErrorMessage(error, "目前無法寄送重設郵件，請稍後再試。"),
      );
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
    return;
  }

  if (form.id === "reset-password-form") {
    if (!recoveryAuthorized) {
      setMessage("請透過有效的密碼重設郵件連結進入此頁面。");
      return;
    }
    const password = form.elements.password.value;
    const confirm = form.elements.confirmPassword.value;
    const button = form.querySelector('button[type="submit"]');
    if (!button || button.disabled) return;
    if (password !== confirm) {
      setMessage("兩次輸入的密碼不一致。");
      return;
    }
    if (password.length < 8) {
      setMessage("密碼至少需要 8 個字元。");
      return;
    }
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "更新中...";
    setMessage("");
    let updated = false;
    try {
      await authService.updatePassword(password);
      updated = true;
      recoveryAuthorized = false;
      try {
        await authService.signOut();
      } catch (signOutError) {
        console.error("Sign out after reset failed:", signOutError.message);
      }
      history.replaceState(null, "", `${location.pathname}#login`);
      await renderPage();
      // 更新已完成；後續請用新密碼登入。
    } catch (error) {
      console.error("Password update failed:", error.message);
      setMessage("密碼更新未完成，請稍後再試或重新申請重設連結。");
    } finally {
      if (!updated) {
        button.disabled = false;
        button.textContent = originalText;
      }
    }
    return;
  }

  if (form.id === "profile-form") {
    const nickname = form.elements.nickname.value.trim();
    const timezone = form.elements.timezone.value;
    const button = form.querySelector('button[type="submit"]');
    if (!nickname) {
      setMessage("請輸入暱稱。");
      return;
    }
    if (nickname.length > 50) {
      setMessage("暱稱不可超過 50 個字元。");
      return;
    }
    if (button?.disabled) return;
    if (button) button.disabled = true;
    setMessage("儲存中…");
    try {
      await authService.updateProfile(
        { nickname, timezone },
        { expectedId: form.dataset.profileOwner },
      );
      if (form.isConnected) {
        app.querySelector("[data-profile-nickname]").textContent = nickname;
        setMessage("個人資料已儲存。");
      }
    } catch (error) {
      if (!form.isConnected) return;
      if (
        error.code === "PROFILE_SESSION_CHANGED" ||
        error.name === "AuthSessionMissingError"
      ) {
        void renderPage();
      } else {
        setMessage("儲存失敗，請稍後再試。");
      }
    } finally {
      if (button) button.disabled = false;
    }
  }
});

void renderPage();
