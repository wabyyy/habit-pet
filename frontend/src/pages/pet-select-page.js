
const STORAGE_KEY = "habit-pet-b-pet-demo-v1";
const EXP_PER_LEVEL = 100;
const DEMO_EXP = 25;

// 寵物圖片：種類 × 成長階段 × 心情，共 18 張
const PET_IMAGES = {
  cat: {
    baby: {
      happy: new URL("../assets/pets/cat/baby-happy.png", import.meta.url).href,
      normal: new URL("../assets/pets/cat/baby-normal.png", import.meta.url).href,
      sleepy: new URL("../assets/pets/cat/baby-sleepy.png", import.meta.url).href,
    },
    young: {
      happy: new URL("../assets/pets/cat/young-happy.png", import.meta.url).href,
      normal: new URL("../assets/pets/cat/young-normal.png", import.meta.url).href,
      sleepy: new URL("../assets/pets/cat/young-sleepy.png", import.meta.url).href,
    },
    adult: {
      happy: new URL("../assets/pets/cat/adult-happy.png", import.meta.url).href,
      normal: new URL("../assets/pets/cat/adult-normal.png", import.meta.url).href,
      sleepy: new URL("../assets/pets/cat/adult-sleepy.png", import.meta.url).href,
    },
  },
  dog: {
    baby: {
      happy: new URL("../assets/pets/dog/baby-happy.png", import.meta.url).href,
      normal: new URL("../assets/pets/dog/baby-normal.png", import.meta.url).href,
      sleepy: new URL("../assets/pets/dog/baby-sleepy.png", import.meta.url).href,
    },
    young: {
      happy: new URL("../assets/pets/dog/young-happy.png", import.meta.url).href,
      normal: new URL("../assets/pets/dog/young-normal.png", import.meta.url).href,
      sleepy: new URL("../assets/pets/dog/young-sleepy.png", import.meta.url).href,
    },
    adult: {
      happy: new URL("../assets/pets/dog/adult-happy.png", import.meta.url).href,
      normal: new URL("../assets/pets/dog/adult-normal.png", import.meta.url).href,
      sleepy: new URL("../assets/pets/dog/adult-sleepy.png", import.meta.url).href,
    },
  },
};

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
  { id: "happy", name: "開心", icon: "😊" },
  { id: "normal", name: "平常", icon: "🙂" },
  { id: "sleepy", name: "想睡覺", icon: "😴" },
];

// 避免使用者輸入的名稱被當成 HTML
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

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

// 根據種類、階段、心情取得圖片
function getImage(speciesId, stage = "baby", mood = "normal") {
  return PET_IMAGES[speciesId]?.[stage]?.[mood] || "";
}

// 選擇寵物時，顯示幼年期的平常表情
function petPicture(pet) {
  const image = getImage(pet.id, "baby", "normal");

  return `
    <img
      class="pet-picture"
      src="${image}"
      alt="${pet.name}幼年期"
      width="300"
      height="300"
      loading="lazy"
    >
  `;
}

// 領養頁和寵物主頁共用圖片元件
// 使用 PNG 圖片，不再產生舊版 SVG 貓咪
function petAvatar(speciesId, stage = "baby", mood = "normal") {
  const pet = getPet(speciesId);
  const stageInfo = getStageInfo(stage);
  const moodInfo = getMoodInfo(mood);
  const image = getImage(speciesId, stage, mood);

  if (!pet || !stageInfo || !moodInfo || !image) {
    return "";
  }

  return `
    <div class="pet-image-container">
      <img
        class="pet-growth-image"
        src="${image}"
        alt="${pet.name}，${stageInfo.name}，${moodInfo.name}"
        width="300"
        height="300"
      >
    </div>
  `;
}

// 讀取本機展示資料，兼容先前已領養的寵物
function loadPet() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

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
        Number.isSafeInteger(saved.totalExp) &&
        saved.totalExp >= 0
          ? saved.totalExp
          : 0,
      mood: getMoodInfo(saved.mood)
        ? saved.mood
        : "normal",
    };
  } catch {
    return null;
  }
}

// 儲存本機展示資料
function savePet(pet) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pet));
    return true;
  } catch {
    return false;
  }
}

// 清除本機展示資料
function clearPet() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

// 共用頁面標頭
function pageHeader() {
  return `
    <header class="pet-header">
      <div class="pet-logo" aria-hidden="true">🌱</div>
      <h1>慢慢日常</h1>
      <p>LITTLE STEPS, LOVELY DAYS</p>
    </header>
  `;
}

// 寵物功能入口
export function initPetSelection(app) {
  if (!app) {
    throw new Error("找不到寵物頁面的容器。");
  }

  let selectedId = null;
  let adoptedPet = loadPet();
  let previewStage = null;
  let notice = "";

  // ==================================
  // 1. 寵物選擇頁
  // ==================================
  function renderSelection() {
    document.title = "選擇寵物｜慢慢日常";

    app.innerHTML = `
      <main class="pet-shell">
        ${pageHeader()}

        <section class="pet-content">
          <p class="pet-eyebrow">
            A LITTLE FRIEND FOR EVERY DAY
          </p>

          <h2>選擇你的陪伴夥伴</h2>

          <p class="pet-subtitle">
            從今天開始，讓小夥伴陪你一起養成好習慣。
          </p>

          <div class="pet-grid">
            ${PETS.map((pet) => `
              <button
                type="button"
                class="pet-option ${
                  selectedId === pet.id ? "selected" : ""
                }"
                data-pet="${pet.id}"
                aria-pressed="${selectedId === pet.id}"
              >
                <span class="pet-picture-wrap">
                  ${petPicture(pet)}
                </span>

                <strong>${pet.name}</strong>

                <span class="pet-description">
                  ${pet.description}
                </span>

                <span class="pet-select-mark">
                  ${
                    selectedId === pet.id
                      ? "✓ 已選擇"
                      : "選擇牠"
                  }
                </span>
              </button>
            `).join("")}
          </div>

          <button
            type="button"
            id="continue-adoption"
            class="pet-primary"
            ${selectedId ? "" : "disabled"}
          >
            下一步・幫牠取名字
          </button>
        </section>
      </main>
    `;
  }

  // ==================================
  // 2. 領養與寵物命名
  // ==================================
  function renderAdoption() {
    const pet = getPet(selectedId);

    if (!pet) {
      renderSelection();
      return;
    }

    document.title = "領養寵物｜慢慢日常";

    app.innerHTML = `
      <main class="pet-shell">
        ${pageHeader()}

        <section class="pet-content">
          <p class="pet-eyebrow">WELCOME HOME</p>

          <h2>為新朋友取個名字吧！</h2>

          <p class="pet-subtitle">
            給牠一個專屬的名字，開始你們的日常。
          </p>

          <div class="pet-feature pet-adoption-card">
            <div class="pet-avatar-wrap">
              ${petAvatar(pet.id, "baby", "normal")}
            </div>

            <h3>${pet.name}</h3>
          </div>

          <form id="pet-adoption-form" class="pet-form">
            <label for="pet-name">寵物名稱</label>

            <input
              id="pet-name"
              name="petName"
              type="text"
              maxlength="20"
              autocomplete="off"
              placeholder="例如：小橘、布丁、奶茶"
              required
            >

            <p class="pet-help">
              最多 20 個字元。
            </p>

            <p class="pet-message" role="status"></p>

            <button
              type="submit"
              class="pet-primary"
            >
              確認領養
            </button>

            <button
              type="button"
              class="pet-secondary"
              id="back-to-selection"
            >
              返回選擇寵物
            </button>
          </form>
        </section>
      </main>
    `;
  }

  // ==================================
  // 3. 我的寵物主頁
  // ==================================
  function renderHome() {
    if (!adoptedPet) {
      renderSelection();
      return;
    }

    const pet = getPet(adoptedPet.speciesId);

    if (!pet) {
      renderSelection();
      return;
    }

    const level = getLevel(adoptedPet.totalExp);
    const exp = adoptedPet.totalExp % EXP_PER_LEVEL;

    const actualStage = getStage(level);
    const displayStage = previewStage || actualStage;

    const stageInfo = getStageInfo(displayStage);
    const actualStageInfo = getStageInfo(actualStage);
    const moodInfo = getMoodInfo(adoptedPet.mood) || MOODS[1];

    const isPreview =
      previewStage !== null &&
      previewStage !== actualStage;

    document.title = "我的寵物｜慢慢日常";

    app.innerHTML = `
      <main class="pet-shell">
        ${pageHeader()}

        <section class="pet-content">
          <p class="pet-eyebrow">
            MY LITTLE COMPANION
          </p>

          <h2>我的寵物</h2>

          <p class="pet-subtitle">
            每天一點點，一起慢慢長大。
          </p>

          <div class="pet-dashboard">

            <!-- 寵物圖片與等級 -->
            <section class="pet-feature pet-home-card">
              <div class="pet-avatar-wrap">
                ${petAvatar(
                  pet.id,
                  displayStage,
                  adoptedPet.mood
                )}
              </div>

              <h3>${escapeHTML(adoptedPet.name)}</h3>

              <p>
                ${pet.name}・${stageInfo.name}
              </p>

              ${
                isPreview
                  ? `
                    <p class="pet-preview-label">
                      目前正在預覽外觀，並非實際成長階段
                    </p>
                  `
                  : ""
              }

              <div class="pet-level">
                Lv. ${level}
              </div>

              <div
                class="pet-progress"
                role="progressbar"
                aria-label="寵物經驗值"
                aria-valuenow="${exp}"
                aria-valuemin="0"
                aria-valuemax="${EXP_PER_LEVEL}"
              >
                <div
                  class="pet-progress-fill"
                  style="width: ${exp}%"
                ></div>
              </div>

              <p>
                EXP ${exp} / ${EXP_PER_LEVEL}
              </p>

              <p class="pet-help">
                目前累積 ${adoptedPet.totalExp} EXP
              </p>
            </section>

            <!-- 寵物操作功能 -->
            <section class="pet-controls">

              <!-- 心情切換 -->
              <div class="pet-panel">
                <h3>今天的心情</h3>

                <p>
                  目前狀態：
                  ${moodInfo.icon} ${moodInfo.name}
                </p>

                <div class="pet-action-row">
                  ${MOODS.map((mood) => `
                    <button
                      type="button"
                      class="pet-chip ${
                        adoptedPet.mood === mood.id
                          ? "active"
                          : ""
                      }"
                      data-mood="${mood.id}"
                      aria-pressed="${
                        adoptedPet.mood === mood.id
                      }"
                    >
                      ${mood.icon} ${mood.name}
                    </button>
                  `).join("")}
                </div>

                <p class="pet-help">
                  切換心情時，寵物圖片也會跟著改變。
                </p>
              </div>

              <!-- 成長階段預覽 -->
              <div class="pet-panel">
                <h3>成長階段預覽</h3>

                <p>
                  目前實際階段：
                  ${actualStageInfo.name}
                </p>

                <div class="pet-action-row">
                  ${STAGES.map((stage) => `
                    <button
                      type="button"
                      class="pet-chip ${
                        displayStage === stage.id
                          ? "active"
                          : ""
                      }"
                      data-stage="${stage.id}"
                      aria-pressed="${
                        displayStage === stage.id
                      }"
                    >
                      ${stage.name}
                    </button>
                  `).join("")}
                </div>

                <p class="pet-help">
                  ${stageInfo.description}
                </p>

                <button
                  type="button"
                  class="pet-secondary"
                  id="current-stage"
                >
                  返回目前外觀
                </button>
              </div>

              <!-- EXP 測試 -->
              <div class="pet-panel">
                <h3>經驗值展示測試</h3>

                <p class="pet-help">
                  點擊按鈕增加 25 EXP，
                  觀察升級與寵物成長。
                  此功能僅供前端展示，
                  不會產生真實打卡紀錄。
                </p>

                <button
                  type="button"
                  class="pet-primary"
                  id="add-demo-exp"
                >
                  ＋25 EXP（展示）
                </button>

                <button
                  type="button"
                  class="pet-secondary"
                  id="reset-demo-exp"
                >
                  重設展示經驗值
                </button>
              </div>

            </section>
          </div>

          <p class="pet-help pet-demo-note">
            展示模式：資料僅保存在目前瀏覽器，
            尚未與 Supabase 寵物及打卡資料串接。
          </p>

          <p class="pet-message" role="status">
            ${escapeHTML(notice)}
          </p>

          <button
            type="button"
            class="pet-secondary"
            id="restart-adoption"
          >
            重新體驗領養流程
          </button>
        </section>
      </main>
    `;
  }

  // ==================================
  // 4. 按鈕事件處理
  // ==================================
  app.addEventListener("click", (event) => {
    const target = event.target;

    if (!(target instanceof Element)) {
      return;
    }

    // 選擇寵物
    const petOption = target.closest("[data-pet]");

    if (petOption) {
      const id = petOption.dataset.pet;

      if (getPet(id)) {
        selectedId = id;
        renderSelection();
      }
      return;
    }

    // 前往命名頁
    if (target.closest("#continue-adoption")) {
      if (selectedId) {
        renderAdoption();
      }
      return;
    }

    // 返回選擇頁
    if (target.closest("#back-to-selection")) {
      renderSelection();
      return;
    }

    // 重新體驗領養
    if (target.closest("#restart-adoption")) {
      if (!clearPet()) {
        notice = "無法清除瀏覽器中的展示資料。";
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

    if (!adoptedPet) {
      return;
    }

    // 切換心情
    const moodButton = target.closest("[data-mood]");

    if (moodButton) {
      const mood = moodButton.dataset.mood;

      if (getMoodInfo(mood)) {
        adoptedPet.mood = mood;

        notice = savePet(adoptedPet)
          ? ""
          : "心情已更新，但瀏覽器無法保存。";

        renderHome();
      }
      return;
    }

    // 預覽成長階段
    const stageButton = target.closest("[data-stage]");

    if (stageButton) {
      const stage = stageButton.dataset.stage;

      if (getStageInfo(stage)) {
        previewStage = stage;
        notice = "";
        renderHome();
      }
      return;
    }

    // 返回實際成長階段
    if (target.closest("#current-stage")) {
      previewStage = null;
      notice = "";
      renderHome();
      return;
    }

    // 增加展示經驗值
    if (target.closest("#add-demo-exp")) {
      if (
        adoptedPet.totalExp >
        Number.MAX_SAFE_INTEGER - DEMO_EXP
      ) {
        notice = "展示經驗值已達上限。";
        renderHome();
        return;
      }

      adoptedPet.totalExp += DEMO_EXP;
      previewStage = null;

      notice = savePet(adoptedPet)
        ? `已增加 ${DEMO_EXP} EXP（展示資料）。`
        : "經驗值已更新，但瀏覽器無法保存。";

      renderHome();
      return;
    }

    // 重設展示經驗值
    if (target.closest("#reset-demo-exp")) {
      adoptedPet.totalExp = 0;
      previewStage = null;

      notice = savePet(adoptedPet)
        ? "展示經驗值已重設。"
        : "經驗值已重設，但瀏覽器無法保存。";

      renderHome();
      return;
    }
  });

  // ==================================
  // 5. 領養表單
  // ==================================
  app.addEventListener("submit", (event) => {
    if (!(event.target instanceof HTMLFormElement)) {
      return;
    }

    if (event.target.id !== "pet-adoption-form") {
      return;
    }

    event.preventDefault();

    const form = event.target;
    const name = form.elements.petName.value.trim();
    const message = form.querySelector(".pet-message");

    if (!name || Array.from(name).length > 20) {
      message.textContent =
        "請輸入 1～20 個字元的寵物名稱。";
      return;
    }

    if (!getPet(selectedId)) {
      message.textContent =
        "請先選擇寵物種類。";
      return;
    }

    const newPet = {
      speciesId: selectedId,
      name,
      totalExp: 0,
      mood: "normal",
    };

    if (!savePet(newPet)) {
      message.textContent =
        "無法儲存領養資料，請確認瀏覽器儲存功能。";
      return;
    }

    adoptedPet = newPet;
    previewStage = null;
    notice = "領養成功！";

    renderHome();
  });

  // ==================================
  // 6. 頁面初始化
  // ==================================
  if (adoptedPet) {
    renderHome();
  } else {
    renderSelection();
  }
}
