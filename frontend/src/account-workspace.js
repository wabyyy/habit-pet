import { mountHabitApp } from "./habit-app.js";
import { getAuthService } from "./services/auth-service.js";
import { createAccountCloudService } from "./services/account-cloud-service.js";

/** Auth pages and the habit app share one origin, SDK config and session key. */
export async function startAccountWorkspace(
  root,
  {
    auth,
    mount = mountHabitApp,
    createService = createAccountCloudService,
    navigate = (url) => location.replace(url),
    title = "慢慢日常｜我的習慣小本本",
  } = {},
) {
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  if (
    hash.has("access_token") ||
    hash.has("error") ||
    query.has("code") ||
    query.get("mode") === "recovery"
  ) {
    navigate(`./auth-preview.html${location.search}${location.hash}`);
    return;
  }
  auth ||= getAuthService();
  let disposeHabit,
    activeService,
    activeId,
    activeZone,
    activeName,
    disposed = false,
    sequence = 0;
  const clear = () => {
    disposeHabit?.();
    disposeHabit = null;
    activeService?.dispose?.();
    activeService = null;
    activeId = null;
    root.inert = false;
    root.replaceChildren();
  };
  const login = () => {
    ++sequence;
    clear();
    navigate("./auth-preview.html#login");
  };
  async function verify() {
    const run = ++sequence;
    if (!disposeHabit) root.textContent = "正在翻開你的小本本……";
    try {
      const user = await auth.getUser();
      if (disposed || run !== sequence) return;
      if (!user) {
        login();
        return;
      }
      const service = await createService(user);
      if (disposed || run !== sequence) {
        service.dispose?.();
        return;
      }
      const account = {
        id: user.id,
        email: user.email,
        nickname: service.accountNickname,
      };
      const name = account.nickname || account.email;
      if (
        activeId === user.id &&
        activeZone === service.timezone &&
        activeName === name &&
        disposeHabit
      ) {
        if (service !== activeService) service.dispose?.();
        return;
      }
      clear();
      activeService = service;
      activeId = user.id;
      activeZone = service.timezone;
      activeName = name;
      disposeHabit = mount(root, {
        service,
        timezone: service.timezone,
        account,
      });
      document.title = title;
    } catch (error) {
      if (disposed || run !== sequence) return;
      clear();
      if (
        error.name === "AuthSessionMissingError" ||
        [401, 403].includes(error.status)
      ) {
        login();
        return;
      }
      root.innerHTML =
        '<section class="account-status"><h1>暫時無法讀取你的日常</h1><p>請確認網路連線，再試著翻開你的小本本。</p><button class="button primary" data-account-action="retry">再試一次</button><a href="./auth-preview.html#login">返回登入</a></section>';
    }
  }
  async function onClick(event) {
    const button = event.target.closest("[data-account-action]");
    if (!button || !root.contains(button) || button.disabled) return;
    if (button.dataset.accountAction === "retry") {
      void verify();
      return;
    }
    if (button.dataset.accountAction !== "sign-out") return;
    button.disabled = true;
    root.inert = true;
    try {
      await auth.signOut();
      if (!disposed) login();
    } catch {
      if (disposed || !button.isConnected) return;
      root.inert = false;
      button.disabled = false;
      const message = root.querySelector("[data-account-message]");
      if (message) message.textContent = "登出未完成，請檢查連線後再試。";
    }
  }
  const { data } = auth.onAuthStateChange((event, session) => {
    if (disposed) return;
    if (event === "SIGNED_OUT") {
      login();
      return;
    }
    if (event === "SIGNED_IN" && session?.user?.id !== activeId) {
      ++sequence;
      clear();
      // SDK auth callbacks must not await SDK methods while its lock is held.
      setTimeout(() => {
        if (!disposed) void verify();
      }, 0);
    }
  });
  const onFocus = () => {
    if (!disposed) void verify();
  };
  const onPageShow = (event) => {
    if (event.persisted) onFocus();
  };
  root.addEventListener("click", onClick);
  window.addEventListener("focus", onFocus);
  window.addEventListener("pageshow", onPageShow);
  await verify();
  return () => {
    disposed = true;
    ++sequence;
    data.subscription.unsubscribe();
    root.removeEventListener("click", onClick);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("pageshow", onPageShow);
    clear();
  };
}
