import {
  selectionView,
  adoptionView,
  homeView,
  statusView,
} from "./pet-views.js";
import { mountPetScene } from "../components/pet-scene.js";
import { PETS, STAGES, MOODS, stageUnlocked } from "../domain/pets.js";
import { createPetFeedingHistory } from "./pet-feeding-history.js";

// Only presentation preferences live locally. Old demo data is never read,
// imported as earned progress, overwritten, or deleted by this cloud page.
export function initPetSelection(app, { service } = {}) {
  if (!app || !service) throw new Error("找不到小夥伴工作區。");
  let preferences = {};
  try {
    preferences =
      JSON.parse(localStorage.getItem(service.preferencesKey)) || {};
  } catch {}
  if (
    !preferences ||
    typeof preferences !== "object" ||
    Array.isArray(preferences)
  )
    preferences = {};
  const moods = Object.create(null);
  for (const [id, mood] of Object.entries(preferences.moods || {})) {
    if (/^\d+$/.test(id) && MOODS.some((m) => m.id === mood)) moods[id] = mood;
  }
  let petId = String(preferences.petId || ""),
    selectedId = null;
  let overview = null,
    view = "loading",
    previewStage = null,
    notice = "";
  let scene,
    disposed = false,
    pending = false,
    animating = false,
    stale = false;
  let readSequence = 0,
    revision = 0,
    refreshAgain = false,
    adoptAttempt = null;
  const feedAttempts = new Map();
  const feedingHistory = createPetFeedingHistory({
    expectedUserId: service.accountId,
  });
  const currentPet = () => overview?.pets.find((p) => p.id === petId);
  const availablePets = () =>
    PETS.filter((p) => overview?.petTypes.some((t) => t.code === p.id));
  function savePreferences() {
    try {
      localStorage.setItem(
        service.preferencesKey,
        JSON.stringify({ petId, moods }),
      );
    } catch {}
  }
  function broadcast() {
    try {
      localStorage.setItem(service.refreshKey, crypto.randomUUID());
    } catch {}
  }
  function beforeRender(nextView) {
    feedingHistory.clear();
    ++revision;
    scene?.dispose();
    scene = null;
    view = nextView;
  }
  function renderStatus(message, retry = true) {
    beforeRender("error");
    app.innerHTML = statusView(message, { retry });
  }
  function renderSelection() {
    beforeRender("selection");
    app.innerHTML = selectionView({
      pets: availablePets(),
      selectedId,
      hasPets: overview.pets.length > 0,
      notice,
    });
  }
  function renderAdoption() {
    const pet = PETS.find((p) => p.id === selectedId);
    if (!pet) return renderSelection();
    beforeRender("adoption");
    app.innerHTML = adoptionView(pet);
  }
  function lockControls() {
    const blocked = pending || animating || Boolean(scene?.busy);
    for (const control of app.querySelectorAll(
      "[data-mood], [data-stage], #current-stage, #pet-choice, #new-adoption, #refresh-pet, #pet-touch",
    ))
      control.disabled = blocked || control.hasAttribute("data-locked");
    const button = app.querySelector("#feed-pet"),
      pet = currentPet();
    if (button && pet) {
      button.disabled =
        blocked ||
        stale ||
        Boolean(previewStage) ||
        (!feedAttempts.has(pet.id) &&
          overview.foodBalance < overview.rules.feedCost);
      button.querySelector("span").textContent = pending
        ? "正在確認餵食…"
        : animating
          ? "正在吃飯…"
          : feedAttempts.has(pet.id)
            ? "重試確認這次餵食"
            : "餵牠吃飯";
    }
    app.querySelector("#pet-main")?.setAttribute("aria-busy", String(pending));
  }
  function renderHome() {
    const pet = currentPet();
    if (!pet) return renderSelection();
    beforeRender("home");
    if (previewStage === pet.stage || !stageUnlocked(previewStage, pet.stage))
      previewStage = null;
    const displayStage = previewStage || pet.stage;
    app.innerHTML = homeView({
      adoptedPet: {
        ...pet,
        speciesId: pet.typeCode,
        totalExp: pet.experience,
        mood: moods[pet.id] || "normal",
      },
      pet: PETS.find((p) => p.id === pet.typeCode),
      level: pet.level,
      exp: pet.experienceInLevel,
      expMax: pet.experiencePerLevel,
      actualStage: pet.stage,
      displayStage,
      isPreview: Boolean(previewStage),
      stages: STAGES,
      moods: MOODS,
      notice,
      foodBalance: overview.foodBalance,
      rules: overview.rules,
      petOptions: overview.pets,
    });
    const historyArea = document.createElement("section");
    historyArea.className = "pet-feeding-history";
    const care = app.querySelector(".pet-care");
    if (care) {
      care.appendChild(historyArea);
      feedingHistory.mount(historyArea, pet.id);
    }
    scene = mountPetScene(app, {
      species: pet.typeCode,
      stage: displayStage,
      mood: moods[pet.id] || "normal",
      name: pet.name,
    });
    lockControls();
  }
  function showFailure(error) {
    notice =
      error.code === "CLOUD_SETUP_PENDING"
        ? "雲端小夥伴功能暫時無法使用，請稍後再試。"
        : error.message || "雲端操作未完成，請稍後再試。";
    if (error.code === "UNAUTHENTICATED") {
      overview = null;
      renderStatus("登入狀態已改變，請重新登入。", false);
      return true;
    }
    return false;
  }
  async function refresh() {
    if (disposed) return;
    if (pending || animating) {
      refreshAgain = true;
      return;
    }
    const run = ++readSequence;
    try {
      const value = await service.getOverview();
      if (disposed || run !== readSequence) return;
      overview = value;
      if (stale) notice = "";
      stale = false;
      if (!currentPet()) {
        petId = value.pets[0]?.id || "";
        previewStage = null;
      }
      savePreferences();
      if (["loading", "error", "home"].includes(view))
        currentPet() ? renderHome() : renderSelection();
    } catch (error) {
      if (disposed || run !== readSequence) return;
      stale = true;
      if (showFailure(error)) return;
      if (view === "home") {
        notice += " 目前顯示上次讀取的資料，請重新讀取後再餵食。";
        renderHome();
      } else if (view !== "adoption") renderStatus(notice);
    }
  }
  function refreshIfRequested() {
    if (refreshAgain && !disposed) {
      refreshAgain = false;
      void refresh();
    }
  }
  async function feed() {
    const pet = currentPet();
    if (!pet || pending || animating || stale || previewStage || scene?.busy)
      return;
    if (
      !feedAttempts.has(pet.id) &&
      overview.foodBalance < overview.rules.feedCost
    )
      return;
    const requestId = feedAttempts.get(pet.id) || crypto.randomUUID();
    feedAttempts.set(pet.id, requestId);
    pending = true;
    ++readSequence;
    lockControls();
    try {
      const result = await service.feedPet(pet.id, { requestId });
      if (disposed) return;
      overview = {
        ...overview,
        foodBalance: result.foodBalance,
        pets: overview.pets.map((p) => (p.id === pet.id ? result.pet : p)),
      };
      feedAttempts.delete(pet.id);
      pending = false;
      animating = true;
      app.querySelector(".pet-message").textContent =
        "餵食結果已儲存，陪牠慢慢吃完。";
      lockControls();
      broadcast();
      const run = revision;
      await scene.feed();
      if (disposed || run !== revision) return;
      animating = false;
      previewStage = null;
      notice = `餵食完成，增加 ${result.experienceGained} EXP。${result.levelsGained > 0 ? `升到 Lv. ${result.pet.level} 了！` : ""}${result.stageChanged ? `牠長大成${STAGES.find((s) => s.id === result.pet.stage).name}了。` : ""}`;
      renderHome();
    } catch (error) {
      if (disposed) return;
      pending = false;
      animating = false;
      if (error.code !== "CLOUD_ERROR") feedAttempts.delete(pet.id);
      if (showFailure(error)) return;
      if (feedAttempts.has(pet.id)) notice += " 再按一次會確認同一次餵食結果。";
      renderHome();
      if (error.code === "INSUFFICIENT_FOOD") await refresh();
    } finally {
      if (!disposed) refreshIfRequested();
    }
  }
  async function adopt(form) {
    if (pending || animating) return;
    const name = form.elements.petName.value.trim();
    const message = form.querySelector(".pet-message");
    if (!name || Array.from(name).length > 20) {
      message.textContent = "請輸入 1～20 個字元的寵物名稱。";
      return;
    }
    if (!availablePets().some((p) => p.id === selectedId)) return;
    adoptAttempt ||= {
      input: { typeCode: selectedId, name },
      requestId: crypto.randomUUID(),
    };
    pending = true;
    ++readSequence;
    for (const control of form.elements) control.disabled = true;
    try {
      const pet = await service.adoptPet(adoptAttempt.input, {
        requestId: adoptAttempt.requestId,
      });
      if (disposed) return;
      overview = {
        ...overview,
        pets: [...overview.pets.filter((p) => p.id !== pet.id), pet],
      };
      petId = pet.id;
      previewStage = null;
      adoptAttempt = null;
      pending = false;
      notice = "領養成功！小夥伴已儲存在你的帳號。";
      savePreferences();
      broadcast();
      renderHome();
    } catch (error) {
      if (disposed) return;
      pending = false;
      if (error.code !== "CLOUD_ERROR") adoptAttempt = null;
      if (showFailure(error)) return;
      for (const control of form.elements) control.disabled = false;
      form.elements.petName.readOnly = Boolean(adoptAttempt);
      form.querySelector("#back-to-selection").disabled = Boolean(adoptAttempt);
      form.querySelector('[type="submit"]').textContent = adoptAttempt
        ? "重試確認這次領養"
        : "確認領養";
      message.textContent =
        notice + (adoptAttempt ? " 再按一次會確認同一次領養結果。" : "");
    } finally {
      if (!disposed) refreshIfRequested();
    }
  }
  function onClick(event) {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (!button || !app.contains(button) || button.disabled) return;
    if (button.id === "refresh-pet" || button.id === "retry-pet") {
      notice = "";
      void refresh();
      return;
    }
    if (pending || animating) return;
    if (
      button.dataset.pet &&
      availablePets().some((p) => p.id === button.dataset.pet)
    ) {
      selectedId = button.dataset.pet;
      notice = "";
      renderSelection();
      return;
    }
    if (button.id === "continue-adoption" && selectedId) {
      renderAdoption();
      return;
    }
    if (button.id === "back-to-selection") {
      renderSelection();
      return;
    }
    if (button.id === "back-to-pet") {
      notice = "";
      renderHome();
      return;
    }
    if (button.id === "new-adoption") {
      selectedId = null;
      previewStage = null;
      notice = "";
      renderSelection();
      return;
    }
    const pet = currentPet();
    if (!pet) return;
    if (
      button.dataset.mood &&
      MOODS.some((m) => m.id === button.dataset.mood)
    ) {
      moods[pet.id] = button.dataset.mood;
      savePreferences();
      renderHome();
      return;
    }
    if (
      button.dataset.stage &&
      stageUnlocked(button.dataset.stage, pet.stage)
    ) {
      previewStage =
        button.dataset.stage === pet.stage ? null : button.dataset.stage;
      notice = "";
      renderHome();
      return;
    }
    if (button.id === "current-stage") {
      previewStage = null;
      renderHome();
      return;
    }
    if (button.id === "pet-touch") {
      const run = revision;
      const interaction = scene?.pet();
      lockControls();
      interaction?.finally(() => {
        if (!disposed && run === revision) lockControls();
      });
      return;
    }
    if (button.id === "feed-pet") void feed();
  }
  function onChange(event) {
    if (event.target.id !== "pet-choice" || pending || animating) return;
    if (!overview.pets.some((p) => p.id === event.target.value)) return;
    petId = event.target.value;
    previewStage = null;
    notice = "";
    savePreferences();
    renderHome();
  }
  function onSubmit(event) {
    if (
      !(event.target instanceof HTMLFormElement) ||
      event.target.id !== "pet-adoption-form"
    )
      return;
    event.preventDefault();
    void adopt(event.target);
  }
  function onStorage(event) {
    if (event.key === service.refreshKey) void refresh();
  }
  const onFocus = () => void refresh();
  const onVisibility = () => {
    if (!document.hidden) void refresh();
  };
  beforeRender("loading");
  app.innerHTML = statusView("正在迎接你的小夥伴…", { retry: false });
  app.addEventListener("click", onClick);
  app.addEventListener("change", onChange);
  app.addEventListener("submit", onSubmit);
  window.addEventListener("focus", onFocus);
  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", onVisibility);
  void refresh();
  return () => {
    feedingHistory.dispose();
    disposed = true;
    ++readSequence;
    ++revision;
    scene?.dispose();
    app.removeEventListener("click", onClick);
    app.removeEventListener("change", onChange);
    app.removeEventListener("submit", onSubmit);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
