// Presentation data only: a new species supplies artwork, crops and motion.
// No database entities or animation tables are needed for these settings.
export const catProfile = {
  species: "cat",
  sheet: new URL("../assets/companions/cat-poses.png", import.meta.url).href,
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
  sheet: new URL("../assets/companions/cat-login.png", import.meta.url).href,
  sheetSize: [1254, 1254],
  frames: { young: { napping: [445, 896, 300, 203] } },
};

export const dogProfile = {
  species: "dog",
  sheet: new URL("../assets/companions/dog-poses.png", import.meta.url).href,
  sheetSize: [1619, 971],
  canvas: 360,
  floor: 346,
  frames: {
    baby: {
      idle: [48, 91, 225, 174],
      walking: [345, 86, 237, 174],
      petted: [662, 94, 224, 171],
      eating: [979, 120, 239, 144],
      napping: [1292, 124, 266, 140],
    },
    young: {
      idle: [61, 343, 233, 264],
      walking: [347, 349, 246, 252],
      petted: [678, 343, 237, 262],
      eating: [968, 401, 259, 196],
      napping: [1279, 436, 310, 156],
    },
    adult: {
      idle: [15, 663, 301, 245],
      walking: [326, 652, 295, 256],
      petted: [647, 667, 289, 239],
      eating: [943, 697, 321, 196],
      napping: [1275, 749, 334, 146],
    },
  },
  motion: {
    ...catProfile.motion,
    petting: { duration: 1800 },
    stretch: { duration: 2200, pose: "walking" },
    eating: {
      duration: 4550,
      phases: [
        { id: "approach", pose: "walking", duration: 1000 },
        { id: "meal", pose: "eating", duration: 2100 },
        { id: "content", pose: "petted", duration: 500 },
        { id: "return", pose: "walking", duration: 950 },
      ],
    },
    nuzzleAngle: "2deg",
    stretchAmount: 1.035,
    mouths: {
      baby: { x: 0.28, y: 0.9 },
      young: { x: 0.27, y: 0.9 },
      adult: { x: 0.23, y: 0.91 },
    },
  },
};
export const companionProfiles = { cat: catProfile, dog: dogProfile };
