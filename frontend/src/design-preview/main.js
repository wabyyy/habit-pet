import { icon, plant, openBook, foodBag, catSprite } from "./art.js";
import { catProfile } from "./pet-profile.js";
import { createPetMotion } from "./pet-motion.js";

// Deliberately isolated: no Supabase imports, credentials, storage or account writes.
// All interaction state lasts only while this preview tab remains open.
const root = document.querySelector("#preview-main");
const motionButton = document.querySelector("#motion-toggle");
const toast = document.querySelector("#preview-toast");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let manualPause = false;
let toastTimer;
let petMotion = null;
let resizeObserver = null;
let loginTimer;
let renderRevision = 0;
let stagePreview = null;
let feeding = false;
let currentView;
const pet = { name: "麻糬", totalExp: 160, food: 12 };
const stages = [
  { id: "baby", name: "幼年", level: "Lv. 1–2" },
  { id: "young", name: "成長期", level: "Lv. 3–4" },
  { id: "adult", name: "成年", level: "Lv. 5 起" },
];
function naturalStage() {
  const level = Math.floor(pet.totalExp / 100) + 1;
  return level >= 5 ? "adult" : level >= 3 ? "young" : "baby";
}
function say(text) {
  clearTimeout(toastTimer);
  toast.textContent = text;
  toast.classList.add("visible");
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3400);
}
function syncMotion() {
  const paused = manualPause || reducedMotion.matches;
  document.documentElement.classList.toggle("motion-paused", paused);
  motionButton.setAttribute("aria-pressed", String(paused));
  motionButton.querySelector("[data-icon]").innerHTML = icon(
    paused ? "play" : "pause",
  );
  motionButton.querySelector(".motion-label").textContent = paused
    ? "播放動畫"
    : "暫停動畫";
  motionButton.disabled = reducedMotion.matches;
  motionButton.title = reducedMotion.matches
    ? "已依裝置的減少動態效果設定暫停動畫"
    : "";
  petMotion?.setPaused(paused || document.hidden);
}
motionButton.addEventListener("click", () => {
  manualPause = !manualPause;
  syncMotion();
});
reducedMotion.addEventListener("change", syncMotion);
syncMotion();

function loginPage() {
  return `<section class="login-layout" aria-labelledby="login-title">
    <div class="login-story">
      <span class="eyebrow">LITTLE STEPS, LOVELY DAYS</span>
      <h1 id="login-title">今天，也慢慢來。</h1>
      <p class="story-subtitle">從一件小事開始，<br class="desktop-break" />和小夥伴一起長大。</p>
      <div class="login-scene" aria-label="小貓在書本與植物旁安靜休息">
        <span class="scene-sun"></span><span class="scene-rug"></span><span class="pet-shadow login-shadow"></span>
        ${plant("login-plant")}
        ${catSprite("young", "sleepy", "login-cat breathing")}
        ${openBook()}
        <span class="floating-leaf leaf-one">${icon("leaf")}</span>
        <span class="floating-leaf leaf-two">${icon("leaf")}</span>
        <span class="sleep-note" aria-hidden="true">z<span>z</span></span>
      </div>
      <p class="story-footnote">${icon("leaf")}不用完美，有開始就很好。</p>
    </div>
    <div class="login-card">
      <span class="welcome-kicker">給生活一點溫柔</span>
      <h2>歡迎回來</h2>
      <p class="card-subtitle">小夥伴，已經在等你了。</p>
      <div class="login-fields">
        <label for="preview-email">電子信箱</label>
        <div class="input-wrap">${icon("mail")}<input id="preview-email" type="text" readonly placeholder="預覽模式，不用輸入帳號" autocomplete="off" aria-describedby="preview-login-note" /></div>
        <label for="preview-password">密碼</label>
        <div class="input-wrap">${icon("lock")}<input id="preview-password" type="password" readonly value="preview-only" autocomplete="off" aria-label="預覽用密碼，不用輸入" /><span class="input-end">${icon("eye")}</span></div>
        <button class="text-link forgot-link" type="button" data-preview-message="正式版本會沿用現有的忘記密碼流程；這裡只預覽畫面。">忘記密碼？</button>
        <button class="primary-button login-button" id="preview-login" type="button"><span>登入</span>${icon("arrow")}</button>
      </div>
      <p class="register-line">還沒有帳號？<button class="text-link" type="button" data-preview-message="正式版本會接上現有註冊流程；這裡不建立帳號。">建立帳號</button></p>
      <p class="preview-hint" id="preview-login-note">這是畫面預覽，點「登入」就能體驗。</p>
      <div class="legal-links"><button type="button" data-preview-message="條款內容將沿用正式網站現有版本。">使用條款</button><span>·</span><button type="button" data-preview-message="這個預覽不傳送或儲存帳號資料。">隱私權政策</button></div>
    </div>
  </section>
  <footer class="login-footer">慢慢累積，也是一種前進。</footer>`;
}

function petPage() {
  const stage = stagePreview || naturalStage();
  const info = stages.find((item) => item.id === stage);
  const level = Math.floor(pet.totalExp / 100) + 1;
  const exp = pet.totalExp % 100;
  return `<section class="pet-page" aria-labelledby="pet-page-title">
    <div class="pet-page-heading"><div><span class="eyebrow">A LITTLE COMPANY, EVERY DAY</span><h1 id="pet-page-title">我的小夥伴</h1><p>每一點努力，都陪牠慢慢長大。</p></div><span class="companion-tag">${icon("heart")}今天，也有你陪伴</span></div>
    <div class="pet-layout">
      <div class="pet-living-room">
        <div class="pet-name"><h2>麻糬</h2><button class="icon-button" id="rename-pet" type="button" aria-label="幫小貓取名字">${icon("edit")}</button><span class="level-tag">${stagePreview ? "外觀預覽" : `Lv. ${level}`}<span>·</span>${info.name}${info.id === "baby" ? "期" : ""}</span></div>
        <div class="pet-scene">
          <span class="pet-sun"></span><span class="scene-rug pet-rug"></span><span class="pet-shadow"></span>
          ${plant("pet-plant")}
          <button class="pet-touch" id="pet-touch" type="button" aria-label="摸摸小夥伴"><span class="pet-motion-body"><span class="pet-pose">${catSprite(stage, "idle", "breathing")}</span></span><span class="pet-hand" aria-hidden="true">${icon("hand")}</span><span class="pet-hearts" aria-hidden="true">${icon("heart")}${icon("heart")}${icon("heart")}</span><span class="pet-doze" aria-hidden="true">z<span>z</span></span></button>
          <svg class="pet-bowl" viewBox="0 0 90 60" fill="none" aria-hidden="true"><path d="m15 18-8 32c20 8 51 8 73 0l-8-32" fill="#efd6a3" stroke="#b09671" stroke-width="2.5"/><ellipse cx="44" cy="18" rx="29" ry="8" fill="#d4b685" stroke="#b09671" stroke-width="2.5"/><g class="bowl-food"><path d="m23 18 6-6 7 7 9-9 7 10 9-7 5 6" stroke="#997a54" stroke-width="3" stroke-linecap="round"/></g><path d="M35 42c0-7 12-8 14 0s-6 3-7 3-8 3-7-3Z" fill="#b69b6c"/><circle cx="33" cy="34" r="2" fill="#b69b6c"/><circle cx="40" cy="31" r="2" fill="#b69b6c"/><circle cx="47" cy="33" r="2" fill="#b69b6c"/></svg>
          <span class="food-particles" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="tasty-note" aria-hidden="true">好吃！</span>
          <span class="pet-touch-hint">輕輕點一下，摸摸牠</span>
        </div>
        <p class="pet-greeting" id="pet-feedback" aria-live="polite">你來了，小夥伴很開心。</p>
      </div>
      <aside class="pet-care" aria-label="寵物成長與餵食">
        <section class="growth-progress"><div class="section-title"><h3>一點一點，慢慢長大</h3>${icon("leaf")}</div><div class="exp-label"><span>成長進度</span><strong><span id="exp-current">${exp}</span><small> / 100 EXP</small></strong></div><div class="exp-track" role="progressbar" aria-label="目前等級的經驗進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${exp}"><span style="width:${exp}%"></span></div><p class="next-level">再累積 ${100 - exp} EXP，就能升到 Lv. ${level + 1}</p></section>
        <section class="feeding-card">${foodBag()}<div class="food-balance"><span>小夥伴的飯飯</span><strong>${pet.food}<small> 份飼料</small></strong></div><button type="button" class="primary-button feed-button" id="feed-pet" ${pet.food === 0 ? "disabled" : ""}>${icon("bowl")}<span>${pet.food === 0 ? "飯飯吃完了" : "餵牠吃飯"}</span></button><p>每一份心意，都是長大的養分。</p></section>
        <section class="growth-stages"><div class="section-title"><h3>成長的模樣</h3><span class="tiny-label">外觀預覽</span></div><div class="stage-list">${stages.map((item) => `<button class="stage-option" type="button" data-stage="${item.id}" aria-pressed="${item.id === stage}" aria-label="預覽${item.name}外觀">${catSprite(item.id, "happy")}<strong>${item.name}</strong><small>${item.level}</small></button>`).join("")}</div>${stagePreview ? '<button type="button" class="back-to-current text-link" id="back-to-current">回到目前成長階段</button>' : '<p class="stage-footnote">一樣是牠，慢慢長出不同的模樣。</p>'}</section>
        <p class="demo-note">飼料與經驗為展示數值，重新整理就會恢復。</p>
      </aside>
    </div>
    <nav class="pet-bottom-nav" aria-label="App 導覽預覽">
      <button type="button" data-preview-message="習慣頁會在確認設計後接回現有功能。">${icon("calendar")}<span>今日</span></button><button type="button" class="active" aria-current="page">${icon("paw")}<span>小夥伴</span></button><button type="button" data-preview-message="日記功能不會因這次畫面預覽而變動。">${icon("book")}<span>日記</span></button><button type="button" data-preview-message="好友功能會在組員完成串接後提供。">${icon("friends")}<span>好友</span></button>
    </nav>
  </section>
  <dialog class="name-dialog" id="name-dialog" aria-labelledby="name-dialog-title"><form method="dialog" id="name-form"><span class="dialog-decoration">${icon("paw")}</span><h2 id="name-dialog-title">給小夥伴一個名字</h2><p>之後每一天，就這樣叫牠吧。</p><label for="pet-name-input">小夥伴的名字</label><input id="pet-name-input" name="petName" maxlength="12" required autocomplete="off" /><div class="dialog-actions"><button type="button" class="secondary-button" id="cancel-name">再想一下</button><button type="submit" class="primary-button">就叫這個名字</button></div></form></dialog>`;
}

function render(options = {}) {
  petMotion?.dispose();
  petMotion = null;
  resizeObserver?.disconnect();
  clearTimeout(loginTimer);
  renderRevision += 1;
  feeding = false;
  const view = location.hash === "#pet" ? "pet" : "login";
  const changed = currentView !== view;
  currentView = view;
  document.body.dataset.view = view;
  root.innerHTML = view === "pet" ? petPage() : loginPage();
  document.querySelectorAll("[data-view-link]").forEach((link) => {
    if (link.dataset.viewLink === view)
      link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (view === "pet") {
    // Insert user-chosen names as text, never HTML.
    root.querySelector(".pet-name h2").textContent = pet.name;
    root.querySelector("#pet-feedback").textContent =
      `你來了，${pet.name}很開心。`;
    root
      .querySelector("#pet-touch")
      .setAttribute("aria-label", `摸摸${pet.name}`);
    const stage = stagePreview || naturalStage();
    const scene = root.querySelector(".pet-scene");
    root.querySelector("#pet-touch").dataset.growth = stage;
    const pose = root.querySelector(".pet-pose");
    petMotion = createPetMotion({
      scene,
      profile: catProfile,
      paused: manualPause || reducedMotion.matches || document.hidden,
      drawPose: (state) => {
        pose.innerHTML = catSprite(stage, state, "breathing");
      },
      onPhase: (phase) => {
        const messages = {
          approach: `${pet.name}先靠近飯碗，準備吃飯。`,
          meal: `${pet.name}停在碗旁，低下頭慢慢吃飯。`,
          return: `${pet.name}吃飽了，抬起頭回到原位。`,
        };
        root.querySelector("#pet-feedback").textContent = messages[phase];
      },
    });
    function alignEating() {
      if (!scene.isConnected) return;
      const room = scene.getBoundingClientRect();
      const actor = root.querySelector("#pet-touch").getBoundingClientRect();
      const bowl = root.querySelector(".pet-bowl").getBoundingClientRect();
      const artWidth =
        (catProfile.frames[stage].eating[2] / catProfile.canvas) * actor.width;
      const artLeft = actor.left + (actor.width - artWidth) / 2;
      const mouth =
        actor.left + actor.width * catProfile.motion.mouths[stage].x;
      const delta = Math.max(
        room.left + 3 - artLeft,
        Math.min(
          bowl.left + bowl.width * 0.58 - mouth,
          room.right - 3 - artLeft - artWidth,
        ),
      );
      scene.style.setProperty("--eat-travel", `${delta}px`);
      scene.style.setProperty(
        "--food-left",
        `${bowl.left - room.left + bowl.width * 0.5}px`,
      );
      scene.style.setProperty(
        "--food-top",
        `${bowl.top - room.top + bowl.height * 0.27}px`,
      );
    }
    resizeObserver = new ResizeObserver(alignEating);
    resizeObserver.observe(scene);
    alignEating();
  }
  if (changed) {
    window.scrollTo(0, 0);
    if (options.focus) root.focus({ preventScroll: true });
  }
}

function react(message, action = "petting") {
  root.querySelector("#pet-feedback").textContent = message;
  return petMotion.play(action);
}

root.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.previewMessage) return say(button.dataset.previewMessage);
  if (button.id === "preview-login") {
    document.body.classList.add("entering");
    button.disabled = true;
    button.querySelector("span").textContent = "小夥伴準備好了…";
    loginTimer = setTimeout(
      () => {
        document.body.classList.remove("entering");
        location.hash = "pet";
      },
      reducedMotion.matches || manualPause ? 0 : 520,
    );
  }
  if (button.dataset.stage) {
    stagePreview = button.dataset.stage;
    render();
    root
      .querySelector(`[data-stage="${stagePreview}"]`)
      .focus({ preventScroll: true });
  }
  if (button.id === "back-to-current") {
    stagePreview = null;
    render();
    root
      .querySelector(`[data-stage="${naturalStage()}"]`)
      .focus({ preventScroll: true });
  }
  if (button.id === "pet-touch") {
    if (petMotion.busy) return;
    react(`${pet.name}舒服地瞇起眼睛，輕輕蹭了蹭。`);
  }
  if (button.id === "feed-pet" && !feeding && !petMotion.busy && pet.food > 0) {
    feeding = true;
    button.disabled = true;
    const oldLevel = Math.floor(pet.totalExp / 100) + 1;
    pet.food -= 1;
    pet.totalExp += 25;
    // Keep an explicitly selected appearance while previewing its animation.
    // With no appearance preview, naturalStage() still follows the new level.
    render();
    feeding = true;
    root.querySelector("#feed-pet").disabled = true;
    const revision = renderRevision;
    const level = Math.floor(pet.totalExp / 100) + 1;
    react(`${pet.name}先靠近飯碗，準備吃飯。`, "eating").then((result) => {
      if (revision !== renderRevision || !result.completed) return;
      feeding = false;
      const feed = root.querySelector("#feed-pet");
      if (feed) feed.disabled = pet.food === 0;
      root.querySelector("#pet-feedback").textContent =
        `${pet.name}吃飽了，滿足地休息一下。`;
      say(
        level > oldLevel
          ? `長大了一點點！Lv. ${oldLevel} → Lv. ${level}`
          : "收下你的心意，成長經驗 +25",
      );
    });
  }
  if (button.id === "rename-pet") {
    const dialog = root.querySelector("#name-dialog");
    dialog.querySelector("input").value = pet.name;
    dialog.showModal();
    dialog.querySelector("input").select();
  }
  if (button.id === "cancel-name") root.querySelector("#name-dialog").close();
});

root.addEventListener("submit", (event) => {
  if (event.target.id !== "name-form") return;
  event.preventDefault();
  const input = event.target.querySelector("input");
  const name = input.value.trim();
  if (!name) {
    input.setCustomValidity("幫小夥伴留一個名字吧。");
    input.reportValidity();
    return;
  }
  pet.name = name;
  root.querySelector("#name-dialog").close();
  render();
  root.querySelector("#rename-pet").focus({ preventScroll: true });
  say(`以後，就叫你${name}。`);
});
root.addEventListener("input", (event) => {
  if (event.target.id === "pet-name-input") event.target.setCustomValidity("");
});
window.addEventListener("hashchange", () => render({ focus: true }));
document.addEventListener("visibilitychange", () =>
  petMotion?.setPaused(document.hidden || manualPause || reducedMotion.matches),
);
render();
