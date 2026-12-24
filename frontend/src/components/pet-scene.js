import { petSprite } from "./companion-art.js";
import { companionProfiles } from "./companion-profile.js";
import { createPetMotion } from "./companion-motion.js";
import { motionPaused, onMotionChange } from "./motion-settings.js";

export function mountPetScene(root, { species, stage, mood, name }) {
  const profile = companionProfiles[species],
    scene = root.querySelector(".pet-scene"),
    pose = root.querySelector(".pet-pose"),
    actor = root.querySelector("#pet-touch"),
    feedback = root.querySelector("#pet-feedback");
  const motion = createPetMotion({
    scene,
    profile,
    restPose: { happy: "petted", sleepy: "napping", normal: "idle" }[mood],
    autoIdle: mood === "normal",
    paused: motionPaused(),
    drawPose: (state) => {
      pose.innerHTML = petSprite(species, stage, state, "breathing");
    },
    onPhase: (phase) => {
      feedback.textContent = {
        approach: `${name}先靠近飯碗，準備吃飯。`,
        meal: `${name}停在碗旁，低下頭慢慢吃飯。`,
        content: `${name}吃飽了，開心地抬頭看你。`,
        return: `${name}抬起頭，回到原位。`,
      }[phase];
    },
  });
  function align() {
    if (!scene.isConnected) return;
    const room = scene.getBoundingClientRect(),
      a = actor.getBoundingClientRect(),
      bowl = root.querySelector(".pet-bowl").getBoundingClientRect();
    // Anchor strokes above the petted pose, independent of the idle pose.
    const handClearance =
      (profile.floor - profile.frames[stage].petted[3]) / profile.canvas;
    actor.style.setProperty("--head", handClearance * 100 + "%");
    const width = (profile.frames[stage].eating[2] / profile.canvas) * a.width,
      left = a.left + (a.width - width) / 2,
      mouth = a.left + a.width * profile.motion.mouths[stage].x;
    const shift = Math.max(
      room.left + 3 - left,
      Math.min(
        bowl.left + bowl.width * 0.58 - mouth,
        room.right - 3 - left - width,
      ),
    );
    scene.style.setProperty("--eat-travel", `${shift}px`);
    scene.style.setProperty(
      "--food-left",
      `${bowl.left - room.left + bowl.width * 0.5}px`,
    );
    scene.style.setProperty(
      "--food-top",
      `${bowl.top - room.top + bowl.height * 0.27}px`,
    );
  }
  const observer = new ResizeObserver(align);
  observer.observe(scene);
  align();
  const unsubscribe = onMotionChange((value) => motion.setPaused(value));
  return {
    get busy() {
      return motion.busy;
    },
    pet() {
      if (motion.busy) return;
      feedback.textContent =
        species === "dog"
          ? `${name}開心地瞇起眼睛，還想再摸一下。`
          : `${name}舒服地瞇起眼睛，輕輕蹭了蹭。`;
      return motion.play("petting");
    },
    feed() {
      return motion.play("eating");
    },
    dispose() {
      observer.disconnect();
      unsubscribe();
      motion.dispose();
    },
  };
}
