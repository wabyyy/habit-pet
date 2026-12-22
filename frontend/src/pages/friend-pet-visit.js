import { room } from "../tour/scene.js";
import { sprite, bowl } from "../tour/art.js";
import { supportedPet } from "../components/pet-photo.js";

import { createPetCloudService } from "../services/pet-cloud-service.js";
import { escapeHTML } from "../utils/html.js";

const e = (value) => escapeHTML(String(value ?? ""));

const stageLabels = {
  baby: "幼年期",
  young: "成長期",
  adult: "成年期",
};

export function createFriendPetVisit(account) {
  const service = createPetCloudService(account);
  const dialog = document.createElement("dialog");

  dialog.className = "friend-pet-dialog";
  dialog.setAttribute("aria-label", "拜訪好友寵物");
  document.body.appendChild(dialog);

  let disposed = false;
  let loading = false;
  let feeding = false;
  let friendId = "";
  let data = null;
  let error = "";
  let notice = "";
  let sequence = 0;

  // 網路結果不明時，使用同一個 requestId 重試，
  // 避免同一次餵食重複扣除飼料。
  const attempts = new Map();

  function selectedFriend() {
    return data?.friends.find(
      (friend) => friend.userId === friendId,
    );
  }

  function render() {
    if (disposed || !dialog.open) return;

    const friend = selectedFriend();

    const petCards = friend
      ? friend.pets.map((pet, index) => {
          const pending = attempts.has(pet.id);
          const affordable =
            data.foodBalance >= data.feedCost;
          const disabled =
            feeding ||
            loading ||
            pet.fedToday ||
            (!affordable && !pending);

          return `
            <article class="friend-pet-card">
              <div class="visit-room">
                ${room(index)}
                ${bowl}
                ${supportedPet(pet) ? sprite(pet.typeCode, "idle", "guest-pet", pet.stage) : ""}
              </div>
              <div class="friend-pet-information">
                <h3>${e(pet.name)}</h3>
                <p>
                  ${e(pet.typeName)} ·
                  Lv. ${e(pet.level)} ·
                  ${e(stageLabels[pet.stage] || pet.stage)}
                </p>
                <p>
                  經驗值：
                  ${e(pet.experienceInLevel)}
                  /
                  ${e(pet.experiencePerLevel)}
                </p>
              </div>

              <button
                type="button"
                class="friend-pet-feed"
                data-feed-pet="${e(pet.id)}"
                ${disabled ? "disabled" : ""}
              >
                ${
                  pet.fedToday
                    ? "今天已餵過"
                    : feeding
                      ? "處理中…"
                      : pending
                        ? "重試確認餵食"
                        : !affordable
                          ? "飼料不足"
                          : `餵食（${e(data.feedCost)} 飼料）`
                }
              </button>
            </article>
          `;
        }).join("")
      : "";

    dialog.innerHTML = `
      <div class="friend-pet-dialog-body">
        <div class="friend-pet-dialog-header">
          <div>
            <p class="eyebrow">VISIT A LITTLE FRIEND</p>
            <h2>拜訪好友的小夥伴</h2>
          </div>
          <button
            type="button"
            class="friend-pet-close"
            data-visit-action="close"
            aria-label="關閉"
          >×</button>
        </div>

        ${
          loading
            ? '<p role="status">正在看看好友的小夥伴…</p>'
            : ""
        }

        ${
          error
            ? `<p class="friend-alert" role="alert">${e(error)}</p>`
            : ""
        }

        ${
          notice
            ? `<p class="friend-notice" role="status">${e(notice)}</p>`
            : ""
        }

        ${
          friend && !loading
            ? `
              <p class="friend-pet-visitor">
                正在拜訪 ${e(friend.nickname || "好友")} 的小夥伴
              </p>

              <p class="friend-pet-balance">
                我的飼料：${e(data.foodBalance)}
                · 每次餵食增加 ${e(data.feedExperience)} EXP
              </p>

              <div class="friend-pet-list">
                ${
                  friend.pets.length
                    ? petCards
                    : "<p>這位好友還沒有領養寵物。</p>"
                }
              </div>
            `
            : ""
        }

        ${
          !loading && data && !friend
            ? "<p>這位好友目前無法拜訪，可能已解除好友關係。</p>"
            : ""
        }

        <button
          type="button"
          class="friend-pet-refresh"
          data-visit-action="refresh"
          ${feeding || loading ? "disabled" : ""}
        >重新讀取</button>
      </div>
    `;
  }

  async function refresh({ preserveError = false } = {}) {
    if (disposed) return;

    const run = ++sequence;
    loading = true;

    if (!preserveError) {
      error = "";
    }

    render();

    try {
      const result = await service.listFriendPets();

      if (disposed || run !== sequence) return;

      data = result;
    } catch (caught) {
      if (disposed || run !== sequence) return;

      error =
        caught.message || "暫時無法讀取好友寵物。";
    } finally {
      if (!disposed && run === sequence) {
        loading = false;
        render();
      }
    }
  }

  async function feed(petId) {
    if (disposed || loading || feeding) return;

    const friend = selectedFriend();
    const pet = friend?.pets.find(
      (item) => item.id === petId,
    );

    if (!pet || pet.fedToday) return;

    const oldRequestId = attempts.get(petId);

    if (!oldRequestId && data.foodBalance < data.feedCost) {
      error = "目前飼料不足，完成習慣達標後再來餵食吧。";
      render();
      return;
    }

    const requestId =
      oldRequestId || crypto.randomUUID();

    attempts.set(petId, requestId);
    feeding = true;
    error = "";
    notice = "";
    render();

    try {
      const result = await service.feedPet(petId, {
        requestId,
      });

      if (disposed) return;

      attempts.delete(petId);

      notice =
        `成功幫 ${pet.name} 餵食！` +
        ` 增加 ${result.experienceGained} EXP。` +
        (
          result.levelsGained > 0
            ? ` 升到 Lv. ${result.pet.level}！`
            : ""
        ) +
        (
          result.stageChanged
            ? " 小夥伴長大了！"
            : ""
        );

      await refresh();
    } catch (caught) {
      if (disposed) return;

      if (caught.code !== "CLOUD_ERROR") {
        attempts.delete(petId);
      }

      if (caught.code === "ALREADY_FED_TODAY") {
        error = "今天已經餵過這隻寵物了。";
      } else if (caught.code === "INSUFFICIENT_FOOD") {
        error = "飼料不足，這次沒有扣款。";
      } else if (caught.code === "NOT_FOUND") {
        error = "好友或寵物已無法拜訪，請重新整理。";
      } else {
        error =
          caught.message || "餵食結果暫時無法確認。";
      }

      // 重新查詢時不會再次送出餵食交易。
      await refresh({ preserveError: true });
    } finally {
      if (!disposed) {
        feeding = false;
        render();
      }
    }
  }

  function onClick(event) {
    const button = event.target.closest("button");

    if (!button || button.disabled) return;

    if (button.dataset.visitAction === "close") {
      dialog.close();
    } else if (
      button.dataset.visitAction === "refresh"
    ) {
      void refresh();
    } else if (button.dataset.feedPet) {
      void feed(button.dataset.feedPet);
    }
  }

  dialog.addEventListener("click", onClick);

  return {
    async portraits() {
      const value = await service.listFriendPets();
      return new Map(value.friends.map((f) => [f.userId, f.pets[0]]));
    },
    open(userId) {
      if (disposed) return;
      friendId = userId;
      notice = "";
      error = "";
      data = null;
      dialog.showModal();
      void refresh();
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      sequence++;
      service.dispose();
      dialog.removeEventListener("click", onClick);
      if (dialog.open) dialog.close();
      dialog.remove();
    },
  };
}
