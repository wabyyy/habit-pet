import { svg, g } from "./art.js";
// Lean the left book against the 9px wooden end panel. Its lower corner stays on the shelf.
export const bookcase = `<rect x="470" y="41" width="9" height="56" rx="2.5" fill="#e5ba82"/>
<path d="M474 50v21m0 6v8" stroke="#c99967" stroke-width="1.3"/>
${[
  [493, 48, -17, "#f5d388"],
  [507, 43, 0, "#b9c79a"],
  [522, 53, 0, "#e9ac91"],
  [537, 46, 0, "#f8e2ab"],
]
  .map(([x, h, deg, c], i) =>
    g(
      x,
      97,
      1,
      `<rect y="-${h}" width="14" height="${h}" rx="2.4" fill="${c}"/><path stroke-width="1.4" d="M2 -7h10M2 -${h - 7}h10"/>${i === 2 ? '<path fill="#ffe8bd" stroke-width="1.3" d="M7-32l3 5-3 5-3-5Z"/>' : ""}`,
      deg,
    ),
  )
  .join("")}
<path d="M578 69h45l-4 23q-1 5-18 5t-19-5Z" fill="#e2a17d"/>
<ellipse cx="601" cy="70" rx="22" ry="4" fill="#987755"/>
<path d="M578 69q20 4 45 0v8q-22 5-45 0z" fill="#efb995"/>
</g>
<g stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7" stroke="#849265">
<path d="M597 69Q581 57 589 32M600 69Q605 35 621 35M601 67Q617 43 634 89T631 157" fill="none"/>
${[
  [589, 49, -52],
  [597, 63, -74],
  [601, 56, -7],
  [609, 44, 38],
  [613, 62, -6],
  [628, 73, 56],
  [635, 89, 132],
  [638, 107, 214],
  [639, 121, 133],
  [636, 137, 211],
  [633, 151, 163],
]
  .map(([x, y, a], i) =>
    g(
      x,
      y,
      i < 4 ? 1 : 0.86,
      `<path d="M0 0C-10-2-10-15 0-20C8-13 9-2 0 0Z" fill="${i % 2 ? "#c5d29a" : "#a6ba84"}"/><path d="M0 0Q-1-7 0-10" stroke-width="1.2"/>`,
      a,
    ),
  )
  .join("")}</g>`;

// Use the room's pencil outline, leaf colours and shelf pottery.
export const fig = svg(
  "plant",
  115,
  124,
  `
<ellipse cx="59" cy="115" rx="39" ry="5.2" fill="#bb9257" opacity=".21"/>
<g filter="url(#pencil)">
 <g stroke="#b08a63" stroke-width="2.1">
  <path d="M31 107Q56 103 86 107L83 113C80 118 38 118 34 113Z" fill="#e2a17d"/>
  <path d="M32 77L37 106C39 112 77 112 79 106L84 77" fill="#e2a17d"/>
  <path d="M29 74Q57 66 87 74L86 82C78 86 39 86 30 82Z" fill="#efb995"/>
  <path d="M29 74C30 68 85 67 87 74C83 80 32 80 29 74Z" fill="#997652"/>
 </g>
 <g stroke="#849265" stroke-width="2.1">
  <path d="M58 74Q59 48 51 31M58 69Q52 52 36 46M59 62Q62 44 78 35M61 74Q67 63 79 60M55 74Q46 60 28 65"/>
  <path fill="#a6ba84" d="M52 34C36 34 32 20 37 5C51 9 61 19 52 34Z"/>
  <path fill="#c5d29a" d="M69 43C66 28 79 17 98 18C97 34 87 45 69 43Z"/>
  <path fill="#b5c88f" d="M42 49C25 55 13 43 10 29C25 27 41 32 42 49Z"/>
  <path fill="#a6ba84" d="M73 61C81 47 100 51 106 68C92 66 83 76 73 61Z"/>
  <path fill="#c5d29a" d="M34 64C21 55 8 68 9 85C21 80 31 80 34 64Z"/>
  <path stroke-width="1.65" d="M52 34Q49 24 44 18M69 43Q74 34 85 27M42 49Q34 43 23 39M73 61Q84 58 94 62M34 64Q23 66 18 73"/>
 </g>
</g>`,
);

// Keep the original hand-tied bouquet in the journal.
export const bouquet =
  '<svg class="journal-bouquet" aria-hidden="true" viewBox="73 131 581 787" overflow="hidden"><image width="1536" height="1024" href="./assets/daybook/garden.png"/></svg>';
export const reading = svg(
  "open-book",
  164,
  99,
  `<g transform="rotate(-8 83 53)">
<ellipse cx="82" cy="75" rx="78" ry="13" fill="#977a42" opacity=".18"/>
<g stroke="#99784e" stroke-width="2.15"><path fill="#a6b483" d="M16 30L3 75Q40 73 78 84q5 4 11 0 25-8 72-9l-12-47Q110 24 82 41Q53 26 16 30Z"/>
<path fill="#f5deb0" d="M17 24L10 69V64l-1 8q47-1 73 10q33-11 72-10l-1-8-6-40Z"/>
<path d="M18 21L10 65Q54 63 82 78Q118 63 153 65L146 21Q113 16 82 34Q54 16 18 21Z" fill="#fff0cf"/>
<path fill="#fff9e8" d="M21 12L12 60Q49 53 82 76V31Q53 10 21 12ZM82 31Q112 10 143 12L152 60Q115 53 82 76Z"/>
<path d="M82 34l.5 40" stroke="#c6a575"/>
<path d="M110 48q13 8 15 37l-7-5-5 8q1-24-12-37Z" fill="#e49c80" stroke="#b77b60"/>
<g stroke="#ceb58b" stroke-width="2.3"><path d="M29 26q21 0 40 11M27 36q23-1 41 10M25 45q20-1 31 5M96 37q19-11 37-11M96 46q17-10 39-11M118 47l15-2"/></g></g></g>`,
);
