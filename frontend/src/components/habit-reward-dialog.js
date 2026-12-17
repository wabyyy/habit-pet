import { escapeHTML } from "../utils/html.js";

export function createHabitRewardDialog({ returnFocus } = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "habit-reward-dialog";
  dialog.setAttribute("aria-labelledby", "habit-reward-title");
  let disposed = false,
    resolveClosed,
    stay = true;

  document.body.appendChild(dialog);

  function close(continueHere = true) {
    stay = continueHere;
    if (dialog.open) dialog.close();
  }

  function onClose() {
    const resolve = resolveClosed;
    resolveClosed = null;
    if (!disposed) returnFocus?.()?.focus({ preventScroll: true });
    resolve?.(!disposed && stay);
  }
  function onClick(event) {
    if (event.target === dialog) close();

    if (event.target.closest('[data-reward-action="close"]')) {
      close();
    }

    if (event.target.closest('[data-reward-action="pet"]')) {
      close(false);
      window.location.href = "./pet-preview.html";
    }
  }
  dialog.addEventListener("click", onClick);
  dialog.addEventListener("close", onClose);

  return {
    show({ habitName, amount, date }) {
      if (
        disposed ||
        dialog.open ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      ) {
        return Promise.resolve(false);
      }
      stay = true;

      dialog.innerHTML = `
        <div class="reward-content">
          <div class="reward-decorations" aria-hidden="true">
            ✦　✧　✦
          </div>

          <div class="reward-icon" aria-hidden="true">
            🎁
          </div>

          <p class="reward-eyebrow">LITTLE STEPS, BIG JOY</p>

          <h2 class="reward-title" id="habit-reward-title">
            習慣達成！
          </h2>

          <p class="reward-description">
            ${escapeHTML(date || "這一天")} 的努力，已經好好記下來。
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

      dialog.querySelector('[data-reward-action="close"]')?.focus();
      return new Promise((resolve) => {
        resolveClosed = resolve;
      });
    },

    dispose() {
      disposed = true;
      resolveClosed?.(false);
      resolveClosed = null;
      dialog.removeEventListener("click", onClick);
      dialog.removeEventListener("close", onClose);
      if (dialog.open) dialog.close();
      dialog.remove();
    },
  };
}
