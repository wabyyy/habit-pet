/** Shared presentation controller: species artwork and timing are injected.
 * Owns one action and cancels on view changes. Never writes rewards or data.
 */
export function createPetMotion({ scene, profile, drawPose, paused = false }) {
  let stopped = false,
    suspended = paused,
    active = null;
  let idleTimer,
    actionTimer,
    idleIndex = 0;
  const motion = profile.motion;
  for (const action of ["petting", "eating", "look", "stretch", "doze"]) {
    scene.style.setProperty(
      `--${action}-duration`,
      `${motion[action].duration}ms`,
    );
  }
  scene.style.setProperty("--nuzzle-angle", motion.nuzzleAngle);
  scene.style.setProperty("--stretch-amount", motion.stretchAmount);
  function rest() {
    scene.dataset.action = "idle";
    scene.setAttribute("aria-busy", "false");
    drawPose("idle");
  }
  function schedule(delay = motion.idleDelay) {
    clearTimeout(idleTimer);
    if (stopped || suspended || active) return;
    idleTimer = setTimeout(
      () => play(motion.idleActions[idleIndex++ % motion.idleActions.length]),
      delay,
    );
  }
  function finish(result = { completed: true }) {
    clearTimeout(actionTimer);
    const previous = active;
    active = null;
    if (!stopped) rest();
    previous?.resolve(result);
    schedule();
  }
  function play(action) {
    const interactive = ["petting", "eating"].includes(action);
    if (active && interactive && !["petting", "eating"].includes(active.action))
      finish({ completed: false });
    if (stopped || active || !motion[action])
      return Promise.resolve({ completed: false });
    clearTimeout(idleTimer);
    if (suspended) return Promise.resolve({ completed: true, reduced: true });
    const poses = { petting: "petted", eating: "eating", doze: "napping" };
    drawPose(poses[action] || "idle");
    scene.dataset.action = action;
    scene.setAttribute(
      "aria-busy",
      String(["petting", "eating"].includes(action)),
    );
    return new Promise((resolve) => {
      active = { action, resolve };
      actionTimer = setTimeout(finish, motion[action].duration);
    });
  }
  function setPaused(value) {
    suspended = value;
    clearTimeout(idleTimer);
    if (suspended && active) finish({ completed: true, reduced: true });
    else if (!suspended) schedule();
  }
  function dispose() {
    stopped = true;
    clearTimeout(idleTimer);
    clearTimeout(actionTimer);
    active?.resolve({ completed: false });
    active = null;
  }
  rest();
  schedule(motion.firstIdleDelay);
  return {
    play,
    setPaused,
    dispose,
    get busy() {
      return ["petting", "eating"].includes(active?.action);
    },
    get action() {
      return active?.action || "idle";
    },
  };
}
