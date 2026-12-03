import {
  icon,
  plant,
  foodBag,
  petSprite,
} from "../components/companion-art.js";
import { brandHeader } from "../components/brand-ui.js";

const e = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const localNote =
  '<p class="pet-local-note">寵物目前為展示模式，領養與成長資料只保存在這個瀏覽器，尚未跨裝置同步。</p>';
function nav() {
  return `<nav class="pet-bottom-nav" aria-label="主要導覽"><a href="./index.html">${icon("calendar")}<span>今日習慣</span></a><button type="button" class="active" aria-current="page">${icon("paw")}<span>小夥伴</span></button><a href="./auth-preview.html#profile">${icon("profile")}<span>我的帳號</span></a></nav>`;
}
export function selectionView({ pets, selectedId, legacyAvailable, notice }) {
  return `${brandHeader({ account: true })}<main class="pet-selection" id="pet-main"><span class="eyebrow">A LITTLE FRIEND FOR EVERY DAY</span><h1>選擇你的陪伴夥伴</h1><p class="selection-subtitle">從今天開始，把每一點努力，變成一起長大的日常。</p>${localNote}
    ${legacyAvailable ? '<div class="legacy-import"><p>這個瀏覽器有一份舊版展示寵物，可以選擇保留牠。</p><button type="button" class="text-link" id="import-legacy-pet">匯入舊版展示寵物</button></div>' : ""}
    <div class="pet-grid">${pets.map((p) => `<button type="button" class="pet-option ${p.id === selectedId ? "selected" : ""}" data-pet="${p.id}" aria-pressed="${p.id === selectedId}"><span class="pet-option-art">${petSprite(p.id, "baby", "normal")}</span><strong>${p.name}</strong><span class="pet-description">${p.description}</span><span class="pet-select-mark">${p.id === selectedId ? icon("check") + "已選擇" : "選擇牠"}</span></button>`).join("")}</div>
    <button type="button" id="continue-adoption" class="primary-button pet-primary" ${selectedId ? "" : "disabled"}>下一步・幫牠取名字 ${icon("arrow")}</button><p class="pet-message" role="status">${e(notice)}</p></main>${nav()}`;
}
export function adoptionView(pet) {
  return `${brandHeader({ account: true })}<main class="pet-selection adoption-selection" id="pet-main"><span class="eyebrow">WELCOME HOME</span><h1>給新朋友，一個名字</h1><p class="selection-subtitle">之後的每一天，就這樣叫牠吧。</p><div class="adoption-portrait">${petSprite(pet.id, "baby", "happy")}</div>
    <form id="pet-adoption-form" class="pet-form"><label for="pet-name">寵物名稱</label><input id="pet-name" name="petName" type="text" maxlength="20" autocomplete="off" placeholder="例如：麻糬、布丁、奶茶" required /><p class="pet-help">最多 20 個字元。</p><p class="pet-message" role="status"></p><button type="submit" class="primary-button pet-primary">確認領養</button><button type="button" class="text-link" id="back-to-selection">返回選擇寵物</button></form>${localNote}</main>${nav()}`;
}
export function homeView({
  adoptedPet,
  pet,
  level,
  exp,
  displayStage,
  actualStage,
  isPreview,
  stages,
  moods,
  notice,
}) {
  const name = e(adoptedPet.name),
    stageName = stages.find((s) => s.id === displayStage).name;
  const moodLabel = { normal: "平常", happy: "開心", sleepy: "想睡覺" }[
    adoptedPet.mood
  ];
  const stageLevels = { baby: "Lv. 1–2", young: "Lv. 3–4", adult: "Lv. 5 起" };
  return `${brandHeader({ account: true })}<main class="pet-page" id="pet-main" aria-labelledby="pet-page-title"><div class="pet-page-heading"><div><span class="eyebrow">A LITTLE COMPANY, EVERY DAY</span><h1 id="pet-page-title">我的小夥伴</h1><p>每一點努力，都陪牠慢慢長大。</p></div><span class="companion-tag">${icon("heart")}今天，也有你陪伴</span></div>${localNote}
    <div class="pet-layout"><section class="pet-living-room" aria-label="小夥伴的日常"><div class="pet-name"><h2>${name}</h2><button type="button" class="icon-button" id="rename-pet" aria-label="修改寵物名稱">${icon("edit")}</button><span class="level-tag">${isPreview ? "外觀預覽" : `Lv. ${level}`}<span>·</span>${stageName}</span></div>
      <div class="pet-scene"><span class="pet-sun"></span><span class="scene-rug pet-rug"></span><span class="pet-shadow"></span>${plant("pet-plant")}
        <button class="pet-touch" id="pet-touch" type="button" aria-label="摸摸${name}" data-growth="${displayStage}"><span class="pet-motion-body"><span class="pet-pose">${petSprite(pet.id, displayStage, adoptedPet.mood, "breathing")}</span></span><span class="pet-hand" aria-hidden="true">${icon("hand")}</span><span class="pet-hearts" aria-hidden="true">${icon("heart")}${icon("heart")}${icon("heart")}</span><span class="pet-doze" aria-hidden="true">z<span>z</span></span></button>
        <svg class="pet-bowl" viewBox="0 0 90 60" fill="none" aria-hidden="true"><path d="m15 18-8 32c20 8 51 8 73 0l-8-32" fill="#efd6a3" stroke="#b09671" stroke-width="2.5"/><ellipse cx="44" cy="18" rx="29" ry="8" fill="#d4b685" stroke="#b09671" stroke-width="2.5"/><g class="bowl-food"><path d="m23 18 6-6 7 7 9-9 7 10 9-7 5 6" stroke="#997a54" stroke-width="3" stroke-linecap="round"/></g><path d="M35 42c0-7 12-8 14 0s-6 3-7 3-8 3-7-3Z" fill="#b69b6c"/><circle cx="33" cy="34" r="2" fill="#b69b6c"/><circle cx="40" cy="31" r="2" fill="#b69b6c"/><circle cx="47" cy="33" r="2" fill="#b69b6c"/></svg>
        <span class="food-particles" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="tasty-note" aria-hidden="true">好吃！</span><span class="pet-touch-hint">輕輕點一下，摸摸牠</span></div>
      <p class="pet-greeting" id="pet-feedback" aria-live="polite">你來了，${name}很開心。</p><section class="mood-panel" aria-label="表情選擇"><div class="mood-heading">今天的表情<span>${moodLabel}</span></div><div class="mood-options">${moods.map((m) => `<button type="button" data-mood="${m.id}" aria-pressed="${m.id === adoptedPet.mood}">${icon({ happy: "heart", normal: "leaf", sleepy: "moon" }[m.id])}<span>${m.name}</span></button>`).join("")}</div><p>選一個牠今天的樣子，互動後會回到這個表情。</p></section></section>
      <aside class="pet-care" aria-label="成長與餵食"><section class="growth-progress"><div class="section-title"><h3>一點一點，慢慢長大</h3>${icon("leaf")}</div><div class="exp-label"><span>成長進度</span><strong>${exp}<small> / 100 EXP</small></strong></div><div class="exp-track" role="progressbar" aria-label="寵物經驗值" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${exp}"><span style="width:${exp}%"></span></div><p class="next-level">再累積 ${100 - exp} EXP，就能升到 Lv. ${level + 1}</p></section>
      <section class="feeding-card">${foodBag()}<div class="food-balance"><span>展示用飯飯</span><strong>${adoptedPet.demoFood}<small> 份飼料</small></strong></div><button type="button" class="primary-button feed-button" id="feed-pet" ${adoptedPet.demoFood === 0 ? "disabled" : ""}>${icon("bowl")}<span>餵牠吃飯（展示）</span></button><p>這裡使用展示飼料與經驗，不會扣除帳號中的真實獎勵。</p></section>
      <section class="growth-stages"><div class="section-title"><h3>成長的模樣</h3><span class="tiny-label">外觀預覽</span></div><div class="stage-list">${stages.map((s) => `<button type="button" class="stage-option" data-stage="${s.id}" aria-pressed="${displayStage === s.id}" aria-label="預覽${s.name}外觀">${petSprite(pet.id, s.id, "normal")}<strong>${s.name}</strong><small>${stageLevels[s.id]}</small></button>`).join("")}</div>${isPreview ? '<button type="button" class="back-to-current text-link" id="current-stage">返回目前外觀</button>' : '<p class="stage-footnote">一樣是牠，慢慢長出不同的模樣。</p>'}</section>
      <details class="pet-demo-tools"><summary>展示工具</summary><p>累積 ${adoptedPet.totalExp} EXP；目前實際為${stages.find((s) => s.id === actualStage).name}。</p><button type="button" class="secondary-button" id="add-demo-exp">＋25 EXP（展示）</button><button type="button" class="secondary-button" id="reset-demo-exp">重設展示經驗值</button><button type="button" class="secondary-button" id="refill-demo-food">補充展示飼料</button></details></aside></div>
    <p class="pet-message" role="status">${e(notice)}</p><div class="pet-restart"><button type="button" class="text-link" id="restart-adoption">重新體驗領養流程</button></div></main>${nav()}
    <dialog class="name-dialog" id="name-dialog" aria-labelledby="name-dialog-title"><form method="dialog" id="pet-rename-form"><span class="dialog-decoration">${icon("paw")}</span><h2 id="name-dialog-title">給小夥伴一個名字</h2><p>之後每一天，就這樣叫牠吧。</p><label for="pet-rename">寵物名稱</label><input id="pet-rename" name="petName" maxlength="20" required autocomplete="off" value="${name}" /><div class="dialog-actions"><button type="button" class="secondary-button" id="cancel-rename">再想一下</button><button type="submit" class="primary-button">儲存名字</button></div><p class="pet-message" role="status"></p></form></dialog>`;
}
