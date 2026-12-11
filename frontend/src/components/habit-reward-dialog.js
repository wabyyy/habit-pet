import { escapeHTML } from "../utils/html.js";

export function createHabitRewardDialog() {
  const dialog = document.createElement("dialog");
  dialog.className = "habit-reward-dialog";

  document.body.appendChild(dialog);

  function close() {
    if (dialog.open) dialog.close();
  }

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();

    if (event.target.closest('[data-reward-action="close"]')) {
      close();
    }

    if (event.target.closest('[data-reward-action="pet"]')) {
      close();
      window.location.href = "./pet-preview.html";
    }
  });

  return {
    show({ habitName, amount }) {
      if (!Number.isSafeInteger(amount) || amount <= 0) {
        return;
      }

      if (dialog.open) dialog.close();

      dialog.innerHTML = `
        <div class="reward-content">
          <div class="reward-decorations" aria-hidden="true">
            ✦　✧　✦
          </div>

          <div class="reward-icon" aria-hidden="true">
            🎁
          </div>

          <p class="reward-eyebrow">LITTLE STEPS, BIG JOY</p>

          <h2 class="reward-title">
            習慣達成！
          </h2>

          <p class="reward-description">
            今天的你，又完成了一個小小約定。
          </p>

          <div class="reward-habit">
            <span>已完成的習慣</span>
            <strong>${escapeHTML(habitName)}</strong>
          </div>

          <div class="reward-prize">
            <span class="reward-prize-label">
              恭喜獲得
            </span>

            <div class="reward-prize-amount">
              <span aria-hidden="true">🌾</span>
              <strong>+${amount}</strong>
              <span>份飼料</span>
            </div>

            <p>飼料已經放進你的小倉庫囉！</p>
          </div>

          <div class="reward-actions">
            <button
              type="button"
              class="reward-confirm"
              data-reward-action="close"
            >
              開心收下！
            </button>

            <button
              type="button"
              class="reward-pet-link"
              data-reward-action="pet"
            >
              去看看我的小夥伴
            </button>
          </div>
        </div>
      `;

      dialog.showModal();

      dialog
        .querySelector('[data-reward-action="close"]')
        ?.focus();
    },

    dispose() {
      if (dialog.open) dialog.close();
      dialog.remove();
    },
  };
}