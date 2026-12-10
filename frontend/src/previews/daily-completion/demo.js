import { icon, petSprite } from "../../components/companion-art.js";

// Standalone visual proposal. No Auth, Supabase, habits, or PR #15 imports.
const dialog = document.getElementById("completion-dialog");
const trigger = document.getElementById("play-demo");
const pet = document.getElementById("cheer-pet");
const motionButton = document.getElementById("motion-toggle");
const soundButton = document.getElementById("sound-toggle");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const params = new URL(location.href).searchParams;
let species = params.get("pet") === "dog" ? "dog" : "cat";
let design = params.get("design") === "flame" ? "flame" : "sphere";
let paused = false,
  sound = false,
  audio,
  nodes = [],
  replayFrame;
const sparkle =
  '<svg viewBox="0 0 20 24" fill="currentColor"><path d="m10 0 2.3 8.1L20 12l-7.7 3.9L10 24l-2.3-8.1L0 12l7.7-3.9Z"/></svg>';
const colors = ["#b6c992", "#dec17e", "#d9b7a1", "#96ae7c", "#e7d8a4"];
document.getElementById("spark-layer").innerHTML = Array.from(
  { length: 36 },
  (_, i) => {
    const x = ((i * 73) % 380) - 190;
    const type = i % 3 === 0 ? "star" : i % 3 === 1 ? "leaf" : "dot";
    return `<span class="spark ${type}" style="--x:${x}px;--y:${150 + ((i * 31) % 290)}px;--rise:${-35 - ((i * 11) % 85)}px;--spin:${(i % 2 ? 1 : -1) * (95 + i * 29)}deg;--duration:${1.55 + (i % 5) * 0.18}s;--delay:${1.7 + (i % 7) * 0.065}s;--color:${colors[i % colors.length]}">${type === "star" ? sparkle : ""}</span>`;
  },
).join("");
for (const item of document.querySelectorAll("[data-task-icon]"))
  item.innerHTML = icon(item.dataset.taskIcon);
function drawPet() {
  pet.innerHTML = petSprite(species, "baby", "happy");
  document
    .querySelectorAll("[data-species]")
    .forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.species === species),
      ),
    );
}
function drawDesign() {
  dialog.dataset.design = design;
  document
    .querySelectorAll("button[data-design]")
    .forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.design === design),
      ),
    );
}
function syncMotion() {
  dialog.classList.toggle("is-still", paused || reduced.matches);
  motionButton.disabled = reduced.matches;
  motionButton.textContent = reduced.matches
    ? "動態已減少"
    : paused
      ? "播放動態"
      : "暫停動態";
  motionButton.setAttribute("aria-pressed", String(paused || reduced.matches));
}
function stopSound() {
  for (const node of nodes) {
    try {
      node.stop();
    } catch {}
  }
  nodes = [];
}
async function chime() {
  if (!sound) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio ||= new Audio();
    await audio.resume();
    if (!dialog.open || !sound) return;
    const now = audio.currentTime;
    for (const [index, hz] of [523.25, 659.25, 783.99, 1046.5].entries()) {
      const oscillator = audio.createOscillator(),
        gain = audio.createGain(),
        at = now + 0.28 + index * 0.12;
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
    }
  } catch {
    sound = false;
    soundButton.textContent = "音效：關";
    soundButton.setAttribute("aria-pressed", "false");
  }
}
function play({ manual = false } = {}) {
  cancelAnimationFrame(replayFrame);
  stopSound();
  dialog.classList.remove("is-playing");
  drawPet();
  syncMotion();
  if (!dialog.open) dialog.showModal();
  void dialog.offsetWidth;
  replayFrame = requestAnimationFrame(() => dialog.classList.add("is-playing"));
  if (manual) void chime();
}
function close() {
  if (dialog.open) dialog.close();
}
trigger.addEventListener("click", () => play({ manual: true }));
document
  .getElementById("replay-demo")
  .addEventListener("click", () => play({ manual: true }));
document.getElementById("close-demo").addEventListener("click", close);
document.getElementById("receive-achievement").addEventListener("click", close);
dialog.addEventListener("close", () => {
  cancelAnimationFrame(replayFrame);
  stopSound();
  dialog.classList.remove("is-playing");
  trigger.focus({ preventScroll: true });
});
motionButton.addEventListener("click", () => {
  paused = !paused;
  syncMotion();
});
soundButton.addEventListener("click", () => {
  sound = !sound;
  soundButton.setAttribute("aria-pressed", String(sound));
  soundButton.textContent = sound ? "音效：開" : "音效：關";
  if (sound) void chime();
  else stopSound();
});
for (const button of document.querySelectorAll("[data-species]"))
  button.addEventListener("click", () => {
    species = button.dataset.species;
    drawPet();
    play({ manual: true });
  });
for (const button of document.querySelectorAll("button[data-design]"))
  button.addEventListener("click", () => {
    design = button.dataset.design;
    drawDesign();
    play({ manual: true });
  });
reduced.addEventListener("change", syncMotion);
const autoplay = setTimeout(() => play(), 300);
window.addEventListener(
  "pagehide",
  () => {
    clearTimeout(autoplay);
    cancelAnimationFrame(replayFrame);
    stopSound();
    void audio?.close();
  },
  { once: true },
);
drawPet();
drawDesign();
syncMotion();
