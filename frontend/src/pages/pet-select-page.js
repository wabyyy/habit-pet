import { selectionView, adoptionView, homeView } from "./pet-views.js";
import { mountPetScene } from "../components/pet-scene.js";

const STORAGE_KEY = "habit-pet-b-pet-demo-v1";
const EXP_PER_LEVEL = 100;
const DEMO_EXP = 25;

// 寵物圖片：種類 × 成長階段 × 心情，共 18 張
const PETS = [
  {
    id: "cat",
    name: "小貓咪",
    description: "喜歡安靜陪伴，和你一起慢慢生活。",
  },
  {
    id: "dog",
    name: "小狗狗",
    description: "活潑又親人，每天陪你累積小小進步。",
  },
];

const STAGES = [
  {
    id: "baby",
    name: "幼年期",
    description: "小小的身體，正開始探索世界。",
  },
  {
    id: "young",
    name: "成長期",
    description: "慢慢長大，開始有自己的個性。",
  },
  {
    id: "adult",
    name: "成年期",
    description: "成為可靠又溫暖的生活夥伴。",
  },
];

const MOODS = [
  { id: "happy", name: "開心" },
  { id: "normal", name: "平常" },
  { id: "sleepy", name: "想睡覺" },
];

function getPet(speciesId) {
  return PETS.find((pet) => pet.id === speciesId);
}

function getStageInfo(stageId) {
  return STAGES.find((stage) => stage.id === stageId);
}

function getMoodInfo(moodId) {
  return MOODS.find((mood) => mood.id === moodId);
}

// 計算寵物等級
function getLevel(totalExp) {
  return Math.floor(totalExp / EXP_PER_LEVEL) + 1;
}

// 根據等級決定實際成長階段
function getStage(level) {
  if (level >= 5) return "adult";
  if (level >= 3) return "young";
  return "baby";
}

// 讀取本機展示資料，兼容先前已領養的寵物
function loadPet(storageKey = STORAGE_KEY) {
  try {
    const raw = localStorage.getItem(storageKey);

    if (!raw) return null;

    const saved = JSON.parse(raw);

    if (!saved || typeof saved !== "object") {
      return null;
    }

    if (!getPet(saved.speciesId)) {
      return null;
    }

    if (
      typeof saved.name !== "string" ||
      !saved.name.trim() ||
      Array.from(saved.name.trim()).length > 20
    ) {
      return null;
    }

    return {
      speciesId: saved.speciesId,
      name: saved.name.trim(),
      totalExp:
        Number.isSafeInteger(saved.totalExp) && saved.totalExp >= 0
          ? saved.totalExp
          : 0,
      demoFood:
        Number.isInteger(saved.demoFood) &&
        saved.demoFood >= 0 &&
        saved.demoFood <= 12
          ? saved.demoFood
          : 12,
      mood: getMoodInfo(saved.mood) ? saved.mood : "normal",
    };
  } catch {
    return null;
  }
}

// 儲存本機展示資料
function savePet(pet, storageKey = STORAGE_KEY) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(pet));
    return true;
  } catch {
    return false;
  }
}

// 清除本機展示資料
function clearPet(storageKey = STORAGE_KEY) {
  try {
    localStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

// B's adoption, naming, moods, local persistence and level thresholds remain
// the feature model. Presentation lives in pet-views; animations own no rewards.
export function initPetSelection(app, { storageKey = STORAGE_KEY } = {}) {
  if (!app) throw new Error("找不到寵物頁面的容器。");
  const read = () => loadPet(storageKey);
  const save = (pet) => savePet(pet, storageKey);
  let selectedId = null,
    adoptedPet = read(),
    previewStage = null,
    notice = "";
  let scene = null,
    revision = 0,
    disposed = false,
    feeding = false;
  function beforeRender() {
    ++revision;
    scene?.dispose();
    scene = null;
    feeding = false;
  }
  function renderSelection() {
    beforeRender();
    document.title = "選擇寵物｜慢慢日常";
    app.innerHTML = selectionView({
      pets: PETS,
      selectedId,
      legacyAvailable: storageKey !== STORAGE_KEY && Boolean(loadPet()),
      notice,
    });
  }
  function renderAdoption() {
    const pet = getPet(selectedId);
    if (!pet) return renderSelection();
    beforeRender();
    document.title = "領養寵物｜慢慢日常";
    app.innerHTML = adoptionView(pet);
  }
  function renderHome() {
    if (!adoptedPet || !getPet(adoptedPet.speciesId)) return renderSelection();
    beforeRender();
    const level = getLevel(adoptedPet.totalExp),
      actualStage = getStage(level),
      displayStage = previewStage || actualStage;
    document.title = "我的寵物｜慢慢日常";
    app.innerHTML = homeView({
      adoptedPet,
      pet: getPet(adoptedPet.speciesId),
      level,
      exp: adoptedPet.totalExp % EXP_PER_LEVEL,
      actualStage,
      displayStage,
      isPreview: previewStage !== null && previewStage !== actualStage,
      stages: STAGES,
      moods: MOODS,
      notice,
    });
    scene = mountPetScene(app, {
      species: adoptedPet.speciesId,
      stage: displayStage,
      mood: adoptedPet.mood,
      name: adoptedPet.name,
    });
  }
  function commit(next, message = "") {
    if (!save(next)) {
      notice = "無法儲存展示資料，請確認瀏覽器儲存功能。";
      renderHome();
      return false;
    }
    adoptedPet = next;
    notice = message;
    renderHome();
    return true;
  }
  function grantExperience(withMeal) {
    if (feeding || scene?.busy) return;
    if (adoptedPet.totalExp > Number.MAX_SAFE_INTEGER - DEMO_EXP) {
      notice = "展示經驗值已達上限。";
      renderHome();
      return;
    }
    if (withMeal && adoptedPet.demoFood === 0) return;
    const oldLevel = getLevel(adoptedPet.totalExp);
    const next = {
      ...adoptedPet,
      totalExp: adoptedPet.totalExp + DEMO_EXP,
      demoFood: adoptedPet.demoFood - (withMeal ? 1 : 0),
    };
    if (!commit(next, withMeal ? "" : `已增加 ${DEMO_EXP} EXP（展示資料）。`))
      return;
    if (!withMeal) return;
    feeding = true;
    const run = revision;
    const button = app.querySelector("#feed-pet");
    button.disabled = true;
    scene.feed().then((result) => {
      if (disposed || run !== revision || !result.completed) return;
      feeding = false;
      button.disabled = adoptedPet.demoFood === 0;
      app.querySelector("#pet-feedback").textContent =
        `${adoptedPet.name}吃飽了，滿足地休息一下。`;
      app.querySelector(".pet-message").textContent =
        getLevel(adoptedPet.totalExp) > oldLevel
          ? `升到 Lv. ${getLevel(adoptedPet.totalExp)} 了！已保存展示進度。`
          : `已增加 ${DEMO_EXP} EXP（展示資料）。`;
    });
  }
  function onClick(event) {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (!button || !app.contains(button) || button.disabled) return;
    if (button.dataset.pet && getPet(button.dataset.pet)) {
      selectedId = button.dataset.pet;
      renderSelection();
      return;
    }
    if (button.id === "continue-adoption") {
      if (selectedId) renderAdoption();
      return;
    }
    if (button.id === "back-to-selection") {
      renderSelection();
      return;
    }
    if (button.id === "import-legacy-pet") {
      const old = loadPet();
      if (!old || !save(old)) {
        notice = "無法匯入舊版展示資料。";
        renderSelection();
        return;
      }
      adoptedPet = old;
      notice = "已匯入舊版展示寵物，原資料仍保留。";
      renderHome();
      return;
    }
    if (button.id === "restart-adoption") {
      if (!clearPet(storageKey)) {
        notice = "無法清除展示資料。";
        renderHome();
        return;
      }
      adoptedPet = null;
      selectedId = null;
      previewStage = null;
      notice = "";
      renderSelection();
      return;
    }
    if (!adoptedPet) return;
    if (button.dataset.mood && getMoodInfo(button.dataset.mood)) {
      commit({ ...adoptedPet, mood: button.dataset.mood });
      return;
    }
    if (button.dataset.stage && getStageInfo(button.dataset.stage)) {
      previewStage =
        button.dataset.stage === getStage(getLevel(adoptedPet.totalExp))
          ? null
          : button.dataset.stage;
      notice = "";
      renderHome();
      return;
    }
    if (button.id === "current-stage") {
      previewStage = null;
      notice = "";
      renderHome();
      return;
    }
    if (button.id === "pet-touch") {
      scene?.pet();
      return;
    }
    if (button.id === "feed-pet") {
      grantExperience(true);
      return;
    }
    if (button.id === "add-demo-exp") {
      grantExperience(false);
      return;
    }
    if (button.id === "reset-demo-exp") {
      previewStage = null;
      commit({ ...adoptedPet, totalExp: 0 }, "展示經驗值已重設。");
      return;
    }
    if (button.id === "refill-demo-food") {
      commit({ ...adoptedPet, demoFood: 12 }, "展示飼料已補充。");
      return;
    }
    if (button.id === "rename-pet") {
      const dialog = app.querySelector("#name-dialog");
      dialog.showModal();
      dialog.querySelector("input").select();
      return;
    }
    if (button.id === "cancel-rename")
      app.querySelector("#name-dialog").close();
  }
  function onSubmit(event) {
    if (
      !(event.target instanceof HTMLFormElement) ||
      !["pet-adoption-form", "pet-rename-form"].includes(event.target.id)
    )
      return;
    event.preventDefault();
    const form = event.target,
      name = form.elements.petName.value.trim(),
      message = form.querySelector(".pet-message");
    if (!name || Array.from(name).length > 20) {
      message.textContent = "請輸入 1～20 個字元的寵物名稱。";
      return;
    }
    if (form.id === "pet-rename-form") {
      if (!save({ ...adoptedPet, name })) {
        message.textContent = "無法儲存寵物名稱，請稍後再試。";
        return;
      }
      app.querySelector("#name-dialog").close();
      adoptedPet = { ...adoptedPet, name };
      notice = "名字已儲存。";
      renderHome();
      return;
    }
    if (!getPet(selectedId)) {
      message.textContent = "請先選擇寵物種類。";
      return;
    }
    const next = {
      speciesId: selectedId,
      name,
      totalExp: 0,
      mood: "normal",
      demoFood: 12,
    };
    if (!save(next)) {
      message.textContent = "無法儲存領養資料，請確認瀏覽器儲存功能。";
      return;
    }
    adoptedPet = next;
    previewStage = null;
    notice = "領養成功！";
    renderHome();
  }
  const onStorage = (event) => {
    if (!disposed && event.key === storageKey) {
      adoptedPet = read();
      previewStage = null;
      notice = "";
      adoptedPet ? renderHome() : renderSelection();
    }
  };
  app.addEventListener("click", onClick);
  app.addEventListener("submit", onSubmit);
  window.addEventListener("storage", onStorage);
  adoptedPet ? renderHome() : renderSelection();
  return () => {
    disposed = true;
    ++revision;
    scene?.dispose();
    app.removeEventListener("click", onClick);
    app.removeEventListener("submit", onSubmit);
    window.removeEventListener("storage", onStorage);
  };
}
