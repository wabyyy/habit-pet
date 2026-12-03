// Presentation data only: a new species supplies artwork, crops and motion.
// No database entities or animation tables are needed for these settings.
export const catProfile = {
  species: "cat",
  sheet: new URL("./assets/cat-poses.png", import.meta.url).href,
  sheetSize: [1448, 1086],
  canvas: 360,
  floor: 346,
  frames: {
    baby: {
      idle: [94, 83, 190, 197],
      petted: [426, 79, 211, 201],
      eating: [784, 138, 217, 145],
      napping: [1136, 116, 222, 166],
    },
    young: {
      idle: [61, 371, 255, 272],
      petted: [399, 386, 279, 256],
      eating: [747, 395, 295, 236],
      napping: [1116, 430, 283, 196],
    },
    adult: {
      idle: [88, 703, 234, 332],
      petted: [413, 714, 249, 317],
      eating: [736, 778, 313, 235],
      napping: [1110, 789, 303, 233],
    },
  },
  motion: {
    petting: { duration: 1800 },
    eating: {
      duration: 4200,
      phases: [
        { id: "approach", pose: "idle", duration: 950 },
        { id: "meal", pose: "eating", duration: 2300 },
        { id: "return", pose: "idle", duration: 950 },
      ],
    },
    look: { duration: 1800 },
    stretch: { duration: 2200 },
    doze: { duration: 3200 },
    idleActions: ["look", "stretch", "doze"],
    firstIdleDelay: 4200,
    idleDelay: 7000,
    nuzzleAngle: "-4deg",
    stretchAmount: 1.045,
    mouths: {
      baby: { x: 0.38, y: 0.895 },
      young: { x: 0.27, y: 0.9 },
      adult: { x: 0.24, y: 0.91 },
    },
  },
};

// Tight viewport keeps the original round login cat and excludes neighbouring
// whiskers. The source image remains unchanged.
export const loginCatProfile = {
  ...catProfile,
  sheet: new URL("./assets/cat-stages.png", import.meta.url).href,
  sheetSize: [1254, 1254],
  frames: { young: { napping: [445, 896, 300, 203] } },
};
