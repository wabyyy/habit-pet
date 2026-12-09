import {
  catProfile,
  loginCatProfile,
  companionProfiles,
} from "./companion-profile.js";
// Approved original illustrations shared by the real login and pet pages.
export function icon(name, className = "") {
  const paths = {
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    leaf: '<path d="M5 18C1 9 8 3 21 3c0 13-6 20-15 15Zm-3 4L16 8m-8 8v-5m3 2h6"/>',
    heart:
      '<path d="M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1c-5 5 1 11 8 16 7-5 13-11 8-16Z"/>',
    paw: '<ellipse cx="5" cy="8" rx="2" ry="3" transform="rotate(-25 5 8)"/><ellipse cx="10" cy="5" rx="2" ry="3"/><ellipse cx="16" cy="5" rx="2" ry="3"/><ellipse cx="21" cy="9" rx="2" ry="3" transform="rotate(25 21 9)"/><path d="M6 17c0-6 10-8 13-1s-5 4-7 4-6 2-6-3Z"/>',
    calendar:
      '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 11h18m-14 4h1m4 0h1m4 0h1m-11 3h1m4 0h1"/>',
    book: '<path d="M12 5C7 2 3 4 2 5v15c3-2 6-2 10 0 4-2 7-2 10 0V5c-3-2-6-2-10 0Zm0 0v15M5 8h3m-3 4h3m8-4h3m-3 4h3"/>',
    friends:
      '<circle cx="9" cy="7" r="4"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 3a4 4 0 0 1 0 8m2 4c2 1 3 3 3 6"/>',
    pause: '<path d="M8 5v14m8-14v14"/>',
    profile:
      '<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
    moon: '<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>',
    hand: '<path d="M7 13V6a2 2 0 0 1 4 0v5-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v8-4a2 2 0 0 1 4 0v5c0 7-4 9-9 9-4 0-6-3-8-5l-3-4a2 2 0 0 1 3-3l3 3"/>',
    play: '<path d="m7 4 13 8-13 8Z"/>',
    check: '<path d="m5 12 5 5L20 6"/>',
    refresh:
      '<path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-2l2 3M4 16l2 3a7 7 0 0 0 12-2"/>',
    edit: '<path d="m16 3 5 5-12 12-6 1 1-6L16 3Zm-2 3 5 5"/>',
    bowl: '<path d="M3 11h18l-2 9H5l-2-9Zm2 0V7m14 4V7M7 6c0-3 3-3 3-5m4 5c0-3 3-3 3-5"/>',
  };
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.leaf}</svg>`;
}

export function plant(className = "") {
  return `<svg class="plant ${className}" viewBox="0 0 130 190" fill="none" aria-hidden="true">
    <g stroke="#8b9370" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M67 124c5-30-2-61-6-88"/>
      <path d="M64 64C35 65 22 48 26 28c22 0 41 11 38 36Z" fill="#bccb95"/>
      <path d="M66 89c-4-29 13-47 36-49 3 24-10 44-36 49Z" fill="#d2ddb4"/>
      <path d="M66 116C43 120 27 107 27 87c23-4 38 6 39 29Z" fill="#b3c58d"/>
      <path d="m39 39 24 22m26-7L67 86M39 98l25 16"/>
    </g>
    <path d="m34 124 7 47c19 10 38 10 56 0l7-47" fill="#eddbb5" stroke="#ad9572" stroke-width="2.8" stroke-linejoin="round"/>
    <ellipse cx="69" cy="124" rx="35" ry="8" fill="#f7e8ca" stroke="#ad9572" stroke-width="2.8"/>
    <path d="M45 142h44" stroke="#cfb88f" stroke-width="2"/>
  </svg>`;
}

export function openBook() {
  return `<svg class="open-book" viewBox="0 0 180 110" fill="none" aria-hidden="true"><g stroke="#ac916b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="m12 36 67 15 72-12 16 48-73 16-82-24Z" fill="#d0d4a3"/>
    <path d="M21 26c28-4 49 2 65 13 16-13 40-18 65-13l10 51c-27-2-48 6-66 16-28-12-48-17-77-16Z" fill="#fff3d6"/>
    <path d="m86 39 9 54M32 39c15 0 30 4 42 10m-42 4c15 1 30 5 43 10m-43 3c15 2 31 6 44 11m26-27c10-7 23-10 39-10m-38 23c10-6 24-9 40-9m-38 23c10-5 23-8 39-8" stroke="#c8b287"/>
    <path d="m125 82 4 17 10-3-4-17" fill="#c9b2a0" stroke="none"/>
  </g></svg>`;
}

export function foodBag() {
  return `<svg class="food-bag" viewBox="0 0 64 80" fill="none" aria-hidden="true"><path d="m17 10 32-3-3 11 9 52c-12 7-32 7-45 1l7-49Z" fill="#f2ddac" stroke="#aa8e66" stroke-width="2.2" stroke-linejoin="round"/><path d="m17 22 30-3M22 12l20-2M17 63l2-20" stroke="#c5a67b" stroke-width="2" stroke-linecap="round"/><g fill="#b2976e"><ellipse cx="27" cy="37" rx="3" ry="4" transform="rotate(-20 27 37)"/><ellipse cx="35" cy="34" rx="3" ry="4"/><ellipse cx="42" cy="39" rx="3" ry="4" transform="rotate(20 42 39)"/><path d="M27 48c0-8 12-8 13 1s-5 3-7 3-6 4-6-4Z"/></g></svg>`;
}

export function catSprite(stage = "baby", mood = "sleepy", className = "") {
  const profile = className.includes("login-cat")
    ? loginCatProfile
    : catProfile;
  return companionSprite(profile, stage, mood, className);
}
export function petSprite(
  species,
  stage = "baby",
  mood = "normal",
  className = "",
) {
  return companionSprite(companionProfiles[species], stage, mood, className);
}
function companionSprite(profile, stage, mood, className) {
  const pose =
    { sleepy: "napping", normal: "idle", happy: "petted" }[mood] || mood;
  const [x, y, width, height] = profile.frames[stage][pose];
  const left = (profile.canvas - width) / 2,
    top = profile.floor - height;
  const label = {
    idle: "安靜陪伴",
    walking: "準備靠近",
    petted: profile.species === "dog" ? "開心抬起前腳" : "舒服地瞇眼蹭蹭",
    eating: "低頭吃飯",
    napping: "安穩地睡覺",
  }[pose];
  return `<span class="cat-sprite companion-${profile.species} cat-${stage} ${className}" data-pose="${pose}" role="img" aria-label="${profile.species === "dog" ? "奶油色狗狗" : "奶油色小貓"}，${{ baby: "幼年期", young: "成長期", adult: "成年期" }[stage]}，${label}"><svg viewBox="0 0 360 360" aria-hidden="true"><svg x="${left}" y="${top}" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}" overflow="hidden"><image href="${profile.sheet}" width="${profile.sheetSize[0]}" height="${profile.sheetSize[1]}" /></svg></svg></span>`;
}
