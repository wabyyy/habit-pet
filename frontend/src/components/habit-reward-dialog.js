import { supportedPet } from "./pet-photo.js";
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
    show({ habitName, amount, pet }) {
      if (
        disposed ||
        dialog.open ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      ) {
        return Promise.resolve(false);
      }
      stay = true;

      const companion = supportedPet(pet) ? pet : null;
      const artwork = companion
        ? companion.typeCode + "-reward-" + companion.stage
        : "cat-reward-baby";
      const name = companion?.name?.trim() || "小夥伴";
      dialog.innerHTML = `
        <div class="reward-content">
          <img class="reward-art" src="./assets/companions/${artwork}.png" alt="">
          <h2 id="habit-reward-title" tabindex="-1" autofocus>
            <svg aria-hidden="true" viewBox="0 0 30 30"><path d="M3 16L11 24Q18 12 27 5" fill="none" stroke="#839554" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.5"/></svg><span class="sr-only">已完成</span>${escapeHTML(habitName)}
          </h2>
          <p class="reward-prize-amount" id="habit-reward-amount">飼料 <strong>+${amount}</strong> 份</p>
          <div class="reward-actions">
            <button type="button" class="reward-pet-link" data-reward-action="pet">
              <svg aria-hidden="true" viewBox="0 0 32 32" fill="#997351"><ellipse cx="5" cy="14" rx="3" ry="4"/><ellipse cx="12" cy="7" rx="3" ry="4.4"/><ellipse cx="21" cy="7" rx="3" ry="4.5"/><ellipse cx="28" cy="14" rx="3" ry="4"/><path d="M6 23Q16 5 26 23Q29 31 19 28Q16 27 12 28Q3 31 6 23"/></svg>
              <span>去看${escapeHTML(name)}</span>
            </button>
            <button type="button" class="reward-confirm" data-reward-action="close">收下
              <svg aria-hidden="true" viewBox="0 0 132 56" stroke="#81935b" fill="none" stroke-linecap="round"><path stroke-width="2.1" d="M97 6C58 -3 3 10 4 31S73 59 111 44C145 31 124 5 76 4"/><path opacity=".65" stroke-width="1.2" d="M35 9C-15 22 -2 55 73 50Q105 49 119 39"/></svg>
            </button>
          </div>
        </div>`;
      dialog.setAttribute("aria-describedby", "habit-reward-amount");
      dialog.showModal();
      dialog.scrollTop = 0;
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
