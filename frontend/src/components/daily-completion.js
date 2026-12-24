import { dateInZone } from "../domain/habits.js";
import { dailyCompletionView } from "./daily-completion-view.js";
import { createCelebrationReceipt } from "./daily-completion-receipt.js";

/** Mounted outside the rerendered workspace; disposed together with its account. */
export function createDailyCompletion({
  service,
  owner,
  timezone,
  returnFocus,
}) {
  const dialog = document.createElement("dialog");
  dialog.className = "daily-completion-dialog";
  dialog.setAttribute("aria-labelledby", "daily-completion-title");
  dialog.setAttribute("aria-describedby", "daily-completion-description");
  document.body.append(dialog);
  let storage;
  try {
    storage = window.localStorage;
  } catch {}
  const receipt = createCelebrationReceipt(owner, storage);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let model,
    disposed = false,
    sequence = 0,
    frame,
    sound = false,
    paused = false,
    audio,
    nodes = [];
  const today = () => dateInZone(new Date(), timezone);
  function stopSound() {
    nodes.forEach((node) => {
      try {
        node.stop();
      } catch {}
    });
    nodes = [];
  }
  async function chime() {
    if (!sound || !dialog.open) return;
    const token = sequence;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      audio ||= new Audio();
      await audio.resume();
      if (disposed || !dialog.open || !sound || token !== sequence) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
        const oscillator = audio.createOscillator(),
          gain = audio.createGain(),
          at = audio.currentTime + 0.28 + i * 0.12;
        oscillator.type = "sine";
        oscillator.frequency.value = hz;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.035, at + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.65);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(at);
        oscillator.stop(at + 0.7);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
        };
        nodes.push(oscillator);
      });
    } catch {
      sound = false;
      syncControls();
    }
  }
  function syncControls() {
    dialog.classList.toggle("is-still", paused || reduced.matches);
    const motion = dialog.querySelector('[data-completion="motion"]'),
      toggle = dialog.querySelector('[data-completion="sound"]');
    if (motion) {
      motion.disabled = reduced.matches;
      motion.textContent = reduced.matches
        ? "動態已減少"
        : paused
          ? "播放動態"
          : "暫停動態";
      motion.setAttribute("aria-pressed", String(paused || reduced.matches));
    }
    if (toggle) {
      toggle.textContent = sound ? "音效：開" : "音效：關";
      toggle.setAttribute("aria-pressed", String(sound));
    }
  }
  function render() {
    const focus = dialog.contains(document.activeElement)
      ? document.activeElement.dataset.completion
      : null;
    dialog.innerHTML = dailyCompletionView(model, {
      sound,
      paused,
      reduced: reduced.matches,
    });
    dialog.classList.toggle("is-pending", model.loading || !!model.error);
    dialog.querySelector(".spark-layer").innerHTML = Array.from(
      { length: 26 },
      (_, i) =>
        `<span class="spark ${i % 3 === 0 ? "paper" : i % 3 === 1 ? "leaf" : "dot"}" style="--x:${((i * 73) % 380) - 190}px;--y:${150 + ((i * 31) % 290)}px;--rise:${-35 - ((i * 11) % 85)}px;--spin:${(i % 2 ? 1 : -1) * (95 + i * 29)}deg;--duration:${1.55 + (i % 5) * 0.18}s;--delay:${1.7 + (i % 7) * 0.065}s;--color:${["#bac6a2", "#d2c09b", "#d4bbb0", "#a8b399", "#ded3ba"][i % 5]}"></span>`,
    ).join("");
    syncControls();
    if (focus)
      (
        dialog.querySelector(`[data-completion="${focus}"]`) ||
        dialog.querySelector('[data-completion="close"]')
      )?.focus({ preventScroll: true });
  }
  function play(manual = false) {
    cancelAnimationFrame(frame);
    stopSound();
    dialog.classList.remove("is-playing");
    void dialog.offsetWidth;
    frame = requestAnimationFrame(() => {
      if (!disposed && dialog.open) dialog.classList.add("is-playing");
    });
    if (manual) void chime();
  }
  async function load() {
    const token = ++sequence;
    model.loading = true;
    model.error = null;
    dialog.classList.remove("is-playing");
    render();
    try {
      const summary = await service.getDailyCompletion();
      if (disposed || token !== sequence || !dialog.open) return;
      if (
        summary.date !== model.date ||
        today() !== model.date ||
        !summary.allCompleted
      ) {
        dialog.close();
        return;
      }
      if (
        !Number.isSafeInteger(summary.streak) ||
        summary.streak < 1 ||
        summary.previousStreak !== summary.streak - 1 ||
        summary.total < 1 ||
        summary.completed !== summary.total
      )
        throw Error("Invalid completion summary");
      model.summary = summary;
      model.total = summary.total;
      model.completed = summary.completed;
      model.loading = false;
      render();
      play();
    } catch {
      if (disposed || token !== sequence || !dialog.open) return;
      model.loading = false;
      model.error = "今天的努力已記下來；連續天數暫時沒讀到，可以再讀取一次。";
      render();
    }
  }
  function onClose() {
    sequence++;
    cancelAnimationFrame(frame);
    stopSound();
    dialog.classList.remove("is-playing");
    model = null;
    if (!disposed) returnFocus?.()?.focus({ preventScroll: true });
  }
  function onClick(event) {
    const action =
      event.target.closest("[data-completion]")?.dataset.completion;
    if (action === "close") dialog.close();
    if (action === "replay" && model?.summary) play(true);
    if (action === "retry") void load();
    if (action === "sound") {
      sound = !sound;
      syncControls();
      if (sound) void chime();
      else stopSound();
    }
    if (action === "motion") {
      paused = !paused;
      syncControls();
    }
  }
  dialog.addEventListener("click", onClick);
  dialog.addEventListener("close", onClose);
  reduced.addEventListener("change", syncControls);
  return {
    async show({
      pet,
      date,
      total,
      completed,
      beforeCompleted = completed,
      manual = false,
    }) {
      const open = () => {
        if (
          disposed ||
          dialog.open ||
          date !== today() ||
          !Number.isSafeInteger(total) ||
          total < 1 ||
          completed !== total
        )
          return false;
        if (!manual && !receipt.claim(date)) return false;
        model = {
          pet,
          date,
          total,
          completed,
          originalTotal: total,
          beforeCompleted:
            Number.isSafeInteger(beforeCompleted) && beforeCompleted >= 0
              ? Math.min(beforeCompleted, total)
              : completed,
          loading: true,
          error: null,
        };
        render();
        dialog.showModal();
        void load();
        return true;
      };
      if (!manual && navigator.locks?.request) {
        try {
          return await navigator.locks.request(receipt.key, open);
        } catch {
          return open();
        }
      }
      return open();
    },
    clearReceipt: () => receipt.clear(),
    refreshDate() {
      if (dialog.open && model?.date !== today()) dialog.close();
    },
    dispose() {
      disposed = true;
      sequence++;
      cancelAnimationFrame(frame);
      stopSound();
      reduced.removeEventListener("change", syncControls);
      dialog.removeEventListener("click", onClick);
      dialog.removeEventListener("close", onClose);
      if (dialog.open) dialog.close();
      dialog.remove();
      void audio?.close();
    },
  };
}
