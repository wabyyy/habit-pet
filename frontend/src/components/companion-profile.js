// Presentation data only: a new species supplies artwork, crops and motion.
// No database entities or animation tables are needed for these settings.
export const catProfile = {
  species: "cat",
  sheet: new URL("../assets/companions/cat-poses.png", import.meta.url).href,
  sheetSize: [2160, 1080],
  canvas: 360,
  floor: 346,
  frames: {
    baby: {
      idle: [93, 137, 173, 209],
      petted: [454, 137, 172, 209],
      walking: [783, 153, 233, 193],
      eating: [1147, 151, 226, 195],
      napping: [1507, 217, 225, 129],
      blink: [1893, 137, 173, 209],
    },
    young: {
      idle: [56, 444, 247, 262],
      petted: [414, 450, 251, 256],
      walking: [749, 484, 302, 222],
      eating: [1110, 491, 300, 215],
      napping: [1474, 481, 292, 225],
    },
    adult: {
      idle: [30, 760, 300, 306],
      petted: [406, 781, 267, 285],
      walking: [729, 803, 342, 263],
      eating: [1088, 809, 343, 257],
      napping: [1460, 808, 320, 258],
    },
  },
  motion: {
    petting: { duration: 1800 },
    eating: {
      duration: 4200,
      phases: [
        { id: "approach", pose: "walking", duration: 950 },
        { id: "meal", pose: "eating", duration: 2300 },
        { id: "return", pose: "walking", duration: 950 },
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
      baby: { x: 0.32, y: 0.895 },
      young: { x: 0.34, y: 0.9 },
      adult: { x: 0.3, y: 0.91 },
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
  sheetSize: [2160, 1080],
  canvas: 360,
  floor: 346,
  frames: {
    baby: {
      idle: [64, 134, 232, 212],
      petted: [421, 135, 237, 211],
      walking: [784, 134, 232, 212],
      eating: [1138, 159, 244, 187],
      napping: [1496, 239, 248, 107],
      blink: [1864, 134, 232, 212],
    },
    young: {
      idle: [57, 445, 245, 261],
      petted: [413, 454, 254, 252],
      walking: [748, 490, 303, 216],
      eating: [1107, 493, 305, 213],
      napping: [1475, 488, 290, 218],
    },
    adult: {
      idle: [11, 804, 337, 262],
      petted: [410, 786, 259, 280],
      walking: [731, 804, 337, 262],
      eating: [1087, 804, 345, 262],
      napping: [1454, 795, 332, 271],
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
        { id: "content", pose: "walking", duration: 500 },
        { id: "return", pose: "walking", duration: 950 },
      ],
    },
    nuzzleAngle: "2deg",
    stretchAmount: 1.035,
    mouths: {
      baby: { x: 0.31, y: 0.9 },
      young: { x: 0.26, y: 0.9 },
      adult: { x: 0.18, y: 0.91 },
    },
  },
};
export const companionProfiles = { cat: catProfile, dog: dogProfile };
