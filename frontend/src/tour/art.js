import { companionProfiles } from "../components/companion-profile.js";
export const pencil = `<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>
 <filter id="pencil" x="-8%" y="-8%" width="116%" height="116%"><feTurbulence type="fractalNoise" baseFrequency=".078" numOctaves="3" result="n" seed="11"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.65" xChannelSelector="R" yChannelSelector="G"/></filter>
</defs></svg>`;
export function sprite(key, pose = "idle", cls = "", stage = "baby") {
  const p = companionProfiles[key];
  const [x, y, w, h] = p.frames[stage][pose];
  return `<svg class="sprite ${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax meet" width="${w}" height="${h}" aria-hidden="true"><svg width="${w}" height="${h}" overflow="hidden"><image href="${p.sheet}" x="${-x}" y="${-y}" width="${p.sheetSize[0]}" height="${p.sheetSize[1]}"/></svg></svg>`;
}
export const g = (x, y, s, path, deg = 0) =>
  `<g transform="translate(${x} ${y}) scale(${s}) rotate(${deg})">${path}</g>`;
export const grass = (x, y, s = 1) =>
  g(
    x,
    y,
    s,
    '<path fill="none" stroke="#a2ae75" stroke-width="2.2" d="M-5 0l-3-6M0-2l1-8m4 9 5-5"/>',
  );
export const flower = (x, y, s = 1, t = "#fffef1") =>
  g(
    x,
    y,
    s,
    `<path stroke="#96a06a" d="M0 1q4 9 1 23" stroke-width="2" fill="none"/><path fill="#9aa869" d="M2 16Q-9 15-8 7Q1 9 2 16M3 18Q12 16 13 11Q3 11 3 18"/><g fill="${t}">${[0, 72, 144, 216, 288].map((a) => `<ellipse transform="rotate(${a})" cy="-5.3" rx="3.6" ry="5"/>`).join("")}</g><circle r="3.6" fill="#e3b35b"/>`,
  );
const bud = (x, y, s = 1, a = -20, fill = "#bbc98f") =>
  g(
    x,
    y,
    s,
    `<path fill="${fill}" stroke="#919f6b" stroke-width="1.6" d="M0 0C-15-14-6-30 2-34C12-19 11-10 0 0Z"/><path d="M0 0L2-22" stroke="#909e68" stroke-width="1.6"/>`,
    a,
  );
export const cloud = (x, y, s = 1) =>
  g(
    x,
    y,
    s,
    '<path d="M0 0Q0-10 12-10C11-31 42-33 45-14Q62-20 66-6Q76-6 77 0Q36 4 0 0Z" fill="#fffef6" stroke="#dcd9bd" stroke-width="1.6"/>',
  );
export const twig = (x, y, s = 1, flip = 1) =>
  `<g transform="translate(${x},${y}) scale(${flip * s},${s})"><path d="M0 0Q0-43-26-73" stroke="#93a06d" stroke-width="2.4" fill="none"/>${bud(-22, -66, 1.16, -24)}${bud(-10, -44, 1.1, -70)}${bud(-11, -44, 1.1, 19, "#cfdaaa")}${bud(-2, -17, 1.05, -56, "#d6dfae")}${bud(-3, -22, 1, 45)}</g>`;
export const tree = (x, y, s = 1, leaf = "#b4c48c") =>
  g(
    x,
    y,
    s,
    `<path d="M-4 0L-3-55H4L5 0Z" fill="#ab916f"/><path d="M-14-29Q-35-40-22-61Q-24-79-12-85Q-4-104 10-89Q22-85 21-66C41-30 11-22-14-29" fill="${leaf}" stroke="#96a579" stroke-width="1.7"/><path d="M0-19V-69M0-46l-13-10M1-38l14-15" fill="none" stroke="#8a9368" stroke-width="2.5"/>`,
  );
export const house = (x, y, s) =>
  g(
    x,
    y,
    s,
    `<g stroke="#aa8c67" stroke-width="2"><path d="M6 0V-39L40-72L100-41V0Z" fill="#fff2d7"/><path d="M65-69v-13h11v22" fill="#f2cf9d"/><path d="M37-72h49l21 34H61Z" fill="#d99b78"/><path d="M0-37L36-76L66-37H57L36-64L9-37Z" fill="#e8b18c"/><path d="M26 0V-20a9 9 0 0 1 18 0V0" fill="#c4cea2"/><rect x="73" y="-27" width="17" height="15" rx="2" fill="#fbe09f"/><path d="M81-27v15m-8-7h17"/><circle cx="36" cy="-42" r="6" fill="#e7d9ac"/></g><path d="M72-89q-8-7 0-16t1-12" fill="none" stroke="#d4c8b2" stroke-width="3"/>`,
  );
export const stars =
  '<path d="M0-10Q0 0 8 0Q0 1 0 10Q-1 1-8 0Q-1 0 0-10Z" fill="#fae3a8" stroke="#cfa556" stroke-width="1.8"/>';
export const underline =
  '<svg viewBox="0 0 180 13" preserveAspectRatio="none" aria-hidden="true" class="underline"><path d="M3 10Q79-2 176 7M13 11Q122 3 171 10" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>';
export const svg = (cls, w, h, inner) =>
  `<svg class="${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
export const sparkle = svg(
  "sparkle",
  55,
  54,
  g(28, 21, 1.35, stars) + g(8, 39, 0.75, stars),
);
export const sun = (x, y, s) =>
  g(
    x,
    y,
    s,
    `<g stroke="#e2b35d" stroke-width="2.5"><path d="M-15 2Q-18-14-2-15Q15-17 16-1Q17 14 1 15Q-14 16-15 2Z" fill="#f8db88"/>${Array.from({ length: 10 }, (_, i) => `<path d="M0-22v-${(i % 3) + 4}" transform="rotate(${36 * i + 14})"/>`).join("")}</g>`,
  );
export function butterfly(x, y, s, deg) {
  return g(
    x,
    y,
    s,
    `<g stroke="#bd9054" stroke-width="1.6"><path d="M0 1C-28-24-19 10-11 7Q-5 19 0 4Q7 17 10 7C22-1 14-20 0 1Z" fill="#f6d58d"/><path d="M-3-6L1 7L4-8"/></g>`,
    deg,
  );
}
const loop =
  '<path d="M3 76Q26 31 58 50C91 67 93 27 71 34C41 48 103 83 142 19" stroke="#b6aa83" stroke-width="1.7" stroke-dasharray="4 6"/>';
export const flight = svg(
  "flight",
  190,
  98,
  g(0, 9, 1, loop) + butterfly(157, 20, 0.97, 29),
);
export const wing = svg(
  "wing",
  52,
  60,
  '<path d="M43 21 33 5M33 33 11 25m21 23L17 51" stroke="#d9aa5c" stroke-width="4.5"/>',
);
export function portrait(key) {
  const cat = key === "cat";
  const yarn =
    '<ellipse rx="21" ry="4" cy="14" fill="#99a168" opacity=".38"/><g stroke="#c3886e" stroke-width="1.6"><circle r="16" fill="#eeb99a"/><path d="M-13-7Q4-1 9 12M-15-2Q-1 2 4 15M-7-13Q6-7 13 8M-2-10Q5-14 10-12M5-4Q7-7 14-7M-4 7Q-9 7-11 11M-2 10Q-5 15-7 13M12 10Q17 17 24 14T46 14"/></g>';
  const ball =
    '<ellipse rx="23" ry="4" cy="15" fill="#99a168" opacity=".4"/><circle r="18" fill="#efc061" stroke="#be8f52" stroke-width="1.8"/><path d="M-16 7Q1 10 4-16M-2 16Q-1 1 17-4" stroke="#fff7d3" stroke-width="3"/>';
  return svg(
    "postscene",
    320,
    222,
    `<g filter="url(#pencil)">
 <rect width="320" height="222" fill="${cat ? "#e9efdd" : "#fbecd3"}"/>
 ${cat ? cloud(17, 52, 0.78) + cloud(216, 72, 1.12) + g(203, 28, 1, stars) + g(222, 45, 0.56, stars) : sun(252, 45, 0.88) + cloud(23, 78, 0.97) + cloud(259, 84, 0.54)}
 <path d="M-2 144Q76 87 156 137T325 102V222H-2" fill="${cat ? "#d7e3bf" : "#ebdda9"}"/>
 <path d="M-2 107Q93 160 185 131T325 133V225H-2" fill="${cat ? "#c6d5a6" : "#d1dba4"}"/>
 ${cat ? twig(29, 175, 0.9) + twig(300, 158, 0.7, -1) : tree(16, 142, 0.79) + tree(45, 140, 0.55, "#c7cb8b") + tree(310, 142, 0.64)}
 <path d="M-2 170Q144 127 322 162V224H-2" fill="${cat ? "#dbe2b6" : "#e2e3b5"}"/>
 <ellipse cx="161" cy="184" rx="94" ry="11" fill="#9aaa6c" opacity=".38"/>
 ${flower(28, 176, 0.88)}${flower(50, 181, 0.7, "#f9da75")}${grass(71, 167)}${grass(231, 204)}${grass(130, 210, 0.76)}${flower(300, 153, 0.84)}${grass(306, 201)}
 ${cat ? g(246, 178, 0.95, yarn) : g(257, 175, 0.98, ball)}
 ${cat ? butterfly(61, 90, 0.77, -20) : g(219, 85, 0.76, stars) + g(236, 104, 0.46, stars)}
 </g>`,
  );
}
export function margins() {
  const left = svg(
    "edge left",
    540,
    290,
    `<g filter="url(#pencil)"><path d="M-5 95Q93 92 243 195T543 292H-5" fill="#e6ebd3"/><path d="M-5 168Q99 140 219 228T498 293H-5" fill="#d3dfb9"/>${twig(67, 239, 1.77, 1)}${twig(122, 252, 1.25, -1)}${flower(205, 221, 1.21)}${flower(182, 248, 1.44, "#f6d776")}${flower(240, 241, 1.1)}${grass(290, 278, 1.2)}${grass(89, 263)}${grass(150, 217)}${grass(270, 225, 0.7)}</g>`,
  );
  const right = svg(
    "edge right",
    540,
    290,
    `<g filter="url(#pencil)"><path d="M0 293Q106 274 248 172T543 103V293" fill="#e4ebd2"/>${tree(341, 168, 0.93)}${house(370, 167, 0.95)}${tree(487, 178, 1.45, "#bdcb91")}${tree(526, 175, 1.08)}<path d="M45 293Q289 133 543 162V293" fill="#cfdbaf"/><path d="M84 294Q247 283 374 228T543 207V294" fill="#bdcf9e"/>${twig(492, 271, 1.12)}${flower(414, 225, 1.36)}${flower(388, 244, 1.05, "#f4d078")}${flower(346, 265, 0.9)}${flower(200, 248, 0.81)}${grass(285, 227, 1.3)}${grass(449, 265)}${grass(380, 196, 0.93)}</g>`,
  );
  return left + right;
}
export function field() {
  return svg(
    "meadow",
    580,
    242,
    `<g filter="url(#pencil)">${cloud(93, 66, 1.17)}${sun(382, 51, 1.04)}${cloud(391, 82, 1.3)}${cloud(198, 96, 0.67)}
 <path d="M-5 199Q73 150 174 148T327 128Q506 60 590 120V248H-5" fill="#e0e9c8"/>${tree(430, 130, 0.51)}${house(446, 137, 0.64)}${tree(544, 147, 0.97)}
 <path d="M-5 200Q95 139 213 167Q303 174 466 136T591 123V250H-5" fill="#cbd9aa"/>
 <path d="M-3 231Q110 162 222 185T421 171Q494 146 583 175V247H-3" fill="#dce5bd"/>
 ${grass(150, 207)}${grass(339, 222)}${grass(492, 166)}${flower(96, 185, 1)}${flower(119, 192, 0.77, "#f5d46a")}${flower(453, 192, 1.2)}${flower(477, 196, 0.82)}${flower(546, 170, 1, "#f7d073")}${twig(569, 222, 0.8)}${grass(399, 165)}${butterfly(175, 112, 0.59, -22)}</g>`,
  );
}
export const bowl = svg(
  "bowl",
  90,
  60,
  '<g stroke="#ad8d64" stroke-width="2.5"><path d="M15 18 7 50Q45 62 81 50L73 18" fill="#f3d594"/><ellipse cx="44" cy="18" rx="29" ry="8" fill="#ab7b4d"/><path d="M21 18Q24 10 30 13Q32 4 39 11Q45 3 51 10Q57 7 59 14Q64 10 68 18" fill="#e4b778"/></g><g fill="#b09564"><circle cx="38" cy="34" r="2.6"/><circle cx="44" cy="32" r="2.6"/><circle cx="50" cy="34" r="2.6"/><path d="M38 44C34 37 49 34 50 43Q49 46 44 44Q38 47 38 44"/></g>',
);
export const curved = svg(
  "curved",
  95,
  78,
  '<path d="M85 65Q28 68 17 11M6 33L16 8L36 26" stroke="#fff0ae" stroke-width="3.8"/>',
);
export const ring = svg(
  "ring",
  70,
  70,
  '<path d="M49 7C21-5-6 23 7 49C18 73 56 70 64 43Q69 10 34 5M54 13Q67 21 61 43" stroke="#8c9d67" stroke-width="2.8"/>',
);
