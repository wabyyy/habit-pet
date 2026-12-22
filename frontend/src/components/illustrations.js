const strokes = {
  tooth: '<path fill="#fffdf5" d="M20 9C6 0 2 12 7 22c2 4 1 13 6 13 4 0 3-11 7-11s3 11 7 11c5 0 4-9 6-13C38 10 33 4 25 7Z"/><path d="M16 7l8 4"/><path fill="#a7c7cb" d="M32 2q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5Z"/>',
  soap: '<path fill="#f1c6b1" d="M7 17Q8 10 21 12T34 18v8q-1 8-14 7T6 26Z"/><ellipse cx="20" cy="19" rx="14" ry="7" fill="#ffe3d2"/><g fill="#daeced"><circle cx="12" cy="9" r="5"/><circle cx="23" cy="6" r="3"/><circle cx="20" cy="15" r="6"/></g>',
  pills: '<rect x="9" y="5" width="17" height="6" rx="2" fill="#aac8c2"/><rect x="6" y="11" width="23" height="24" rx="5" fill="#fef6dc"/><path d="M18 17v10M13 22h10" stroke-width="3" stroke="#c98977"/><g transform="rotate(35 30 29)"><rect x="25" y="21" width="10" height="17" rx="5" fill="#e2ede4"/><path d="M25 29v-3a5 5 0 0 1 10 0v3Z" fill="#e4ab91"/></g>',
  tidy: '<path d="M18 22 32 4q4-1 3 3L22 25" fill="#dfb38a"/><path d="M26 31Q16 37 3 29q9-1 11-10l9 1Z" fill="#f6d692"/><path d="M14 19l3-4 10 7-2 4ZM16 27l-5 5m9-3-2 4" fill="#b6c79a"/><path d="M7 4q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5Z" fill="#edc672"/>',
  bed: '<rect x="4" y="13" width="32" height="19" rx="4" fill="#e5be8e"/><rect x="7" y="16" width="13" height="9" rx="3" fill="#fffaec"/><path d="M4 27q2-6 9-5h19q5 0 4 5v5H4Z" fill="#c2d2ae"/><path d="M7 32v4m25-4v4M19 7h5l-5 6h5m4-10h6l-6 6h6"/>',
  fruit: '<path d="M20 13C3 4 3 23 11 33q4 4 9 1 6 3 10-2C38 19 34 5 20 13Z" fill="#efb19d"/><path d="M20 15q0-8-5-11M20 11Q22 2 32 4q-3 7-12 7Z" fill="#bbce8f"/><path d="M11 21q0-4 4-5" stroke="#fff1d7" stroke-width="2.6"/>',
  salad: '<g fill="#c4d599"><circle cx="13" cy="15" r="8"/><circle cx="22" cy="11" r="7"/><circle cx="30" cy="16" r="7"/></g><circle cx="14" cy="18" r="5" fill="#efad8b"/><path d="M3 18h34Q34 34 20 34T3 18" fill="#e1eceb"/><path d="M5 23h30m-21 12h12"/>',
  pan: '<path fill="#e6b497" d="M6 17h28l-2 12q-1 4-5 4H13q-4 0-5-4Z"/><path d="M6 20H2m32 0h4M5 16Q6 9 20 10t15 6Z" fill="#ffead1"/><rect x="16" y="6" width="8" height="4" rx="2" fill="#a4b582"/><path d="M13 23v3" stroke="#fff4df" stroke-width="3"/>',
  shoe: '<path d="M5 14q4-5 7-1 5 6 11-1l5 10 8 3q4 7-4 7H6Z" fill="#b1c8ba"/><path d="M5 27q15 3 32 1l-1 5H5Z" fill="#fffaf0"/><path d="M21 18l4-2m-1 6 4-2M3 5h7m-9 4h4"/>',
  bike: '<circle cx="9" cy="27" r="7" fill="#fffaea"/><circle cx="31" cy="27" r="7" fill="#fffaea"/><path d="M9 27 16 14l5 13 7-12H16m5 12H9M31 27 26 8h6M11 12h7" stroke="#73968a" stroke-width="2.5"/>',
  study: '<path d="M5 6h22v26H5z" fill="#d3dfb9"/><path d="M11 10h22v26H11z" fill="#fff3d3"/><path d="M15 16h13m-13 5h10m-10 5h8M9 16h4m-4 6h4m-4 6h4"/>',
  work: '<rect x="6" y="7" width="28" height="21" rx="2" fill="#d4e5e4"/><path d="M6 28 2 33h36l-4-5ZM17 30h6" fill="#f6efdc"/><path d="M19 13q-7-4-6 2 0 3 7 7 10-6 6-9-3-3-6 1Z" fill="#f9b897"/>',
  paint: '<path fill="#f8dfae" d="M20 5C-1 4-3 32 15 35Q23 36 20 29T29 23C40 24 40 6 20 5Z"/><circle cx="10" cy="23" r="3" fill="#b1c680"/><circle cx="13" cy="14" r="3" fill="#efae8a"/><circle cx="22" cy="11" r="3" fill="#b1cfce"/><path d="M23 33 34 13q3-1 2 3l-9 19Z" fill="#e3b790"/>',
  music: '<path d="M14 29V10l19-5v19m-19-9 19-5" stroke-width="2.5"/><ellipse cx="9" cy="30" rx="6" ry="5" fill="#e9bfaa"/><ellipse cx="28" cy="25" rx="6" ry="5" fill="#bdd1a6"/>',
  camera: '<path d="M4 12h8l3-5h10l3 5h8v21H4Z" fill="#b4c9b5"/><circle cx="20" cy="22" r="8" fill="#fff8e7"/><circle cx="20" cy="22" r="5" fill="#c2d8dc"/><path d="M29 16h3"/>',
  tea: '<path d="M28 17Q39 15 35 23q-3 4-8 3" stroke-width="2"/><path d="M6 15h24l-2 11q-1 6-10 6T8 26Z" fill="#c8d7b1"/><ellipse cx="18" cy="15" rx="12" ry="3" fill="#d3a873"/><path d="M5 33q15 5 28 0M14 9q-4-4 0-7m7 7q-4-4 0-7"/>',
  petcare: '<g fill="#e7b69c"><ellipse cx="7" cy="17" rx="4" ry="5"/><ellipse cx="15" cy="10" rx="4" ry="6"/><ellipse cx="25" cy="10" rx="4" ry="6"/><ellipse cx="33" cy="17" rx="4" ry="5"/><path d="M20 18C10 18 1 38 16 34q4-2 8 0C39 38 30 18 20 18Z"/></g>',
  talk: '<path fill="#d4dfad" d="M6 28C-3 16 6 6 20 6S42 21 32 28q-8 6-19 3l-8 5Z"/><path d="M11 19h1m7 0h1m7 0h1" stroke-width="3"/>',
  lotus: '<path d="M20 32Q3 33 2 17q12 0 18 15Q38 30 38 17 26 17 20 32Z" fill="#bccf9b"/><path d="M20 32Q4 24 8 10q12 3 12 22Q36 24 32 10 20 13 20 32Z" fill="#f5c7b5"/><path d="M20 31Q6 18 20 4q14 14 0 27Z" fill="#f7d8c8"/>',
  save: '<rect x="4" y="13" width="31" height="21" rx="4" fill="#d9b88c"/><rect x="23" y="20" width="14" height="8" rx="2" fill="#fbe4bc"/><path d="M28 24h1M12 10a8 8 0 1 1 16 0Z" fill="#f4d477" stroke-width="2"/>',

  stats:
    '<path d="M6 34h29M10 29V18h5v11m7 0V10h5v19m6 0V5h4v24" fill="none"/>',
  journal:
    '<path d="M10 6h22v30H10a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4Z" fill="#f7edd4"/><path d="M11 6v30m6-22h9m-9 7h9m-9 7h6"/>',
  "mood-happy":
    '<circle cx="20" cy="20" r="15" fill="#f9ebc7"/><path d="M11 17q3-5 6 0m6 0q3-5 6 0M13 24q7 9 14 0"/><circle cx="10" cy="23" r="2" fill="#eac1a6" stroke="none"/><circle cx="30" cy="23" r="2" fill="#eac1a6" stroke="none"/>',
  "mood-calm":
    '<circle cx="20" cy="20" r="15" fill="#e8edd9"/><path d="M11 17q3 4 6 0m6 0q3 4 6 0m-15 8q6 4 12 0"/>',
  "mood-tired":
    '<circle cx="20" cy="20" r="15" fill="#efe6dc"/><path d="m11 17 6 2m6 0 6-2m-13 9q4-3 8 0M31 4h5l-5 5h5"/>',
  paw: '<ellipse cx="10" cy="15" rx="3" ry="4" fill="#d5dfbe"/><ellipse cx="18" cy="10" rx="3" ry="4" fill="#d5dfbe"/><ellipse cx="26" cy="12" rx="3" ry="4" fill="#d5dfbe"/><ellipse cx="32" cy="19" rx="3" ry="4" fill="#d5dfbe"/><path d="M12 28c0-9 13-14 19-4s-5 10-9 8-10 3-10-4Z" fill="#d5dfbe"/>',
  cup: '<path d="M8 8h20l-2 25H10Z" fill="#d9e9ec"/><path d="M9 16q10 4 18 0M8 8q10-4 20 0"/>',
  book: '<path d="M20 11C14 7 6 7 3 10v25c6-3 12-3 17 0 5-3 11-3 17 0V10c-6-3-12-3-17 1Z" fill="#fcf0d3"/><path d="M20 11v24M7 14q5-2 9 0m-9 5q5-2 9 0m8-5q5-2 9 0m-9 5q5-2 9 0"/>',
  dumbbell:
    '<path d="M10 18h20v7H10Z" fill="#bcc79c"/><rect x="6" y="10" width="6" height="23" rx="2" fill="#d2d9b4"/><rect x="28" y="10" width="6" height="23" rx="2" fill="#d2d9b4"/><path d="M3 15v13m34-13v13"/>',
  leaf: '<path d="M6 30C0 11 21 4 35 6c0 17-10 30-29 24Z" fill="#c7d69f"/><path d="M5 35 28 13M14 25l-2-9m9 2 9-1"/>',
  pen: '<path d="m8 28-2 9 9-2L35 12l-7-7Z" fill="#e9cfb7"/><path d="m25 9 7 6M8 28l7 7M5 38h24"/>',
  sun: '<circle cx="20" cy="20" r="9" fill="#f4dfa0"/><path d="M20 2v4m0 28v4M2 20h4m28 0h4M7 7l3 3m20 20 3 3M7 33l3-3m20-20 3-3"/>',
  headphones:
    '<path d="M6 24v-5a14 14 0 0 1 28 0v5"/><rect x="4" y="20" width="8" height="15" rx="4" fill="#e8d2ca"/><rect x="28" y="20" width="8" height="15" rx="4" fill="#e8d2ca"/>',
  plant:
    '<path d="M20 25V10m0 10C8 20 5 12 7 8c10-1 14 4 13 12Zm0-8C20 4 30 1 35 3c-1 9-6 13-15 9Z" fill="#c6d2a5"/><path d="M10 25h20l-3 13H13Z" fill="#e7c8af"/>',
  moon: '<path d="M31 29C15 34 7 19 17 6 1 10 1 31 15 35c6 2 13-1 16-6Z" fill="#f4e6b5"/><path d="m29 8 1-4 2 4 4 2-4 1-2 4-1-4-4-1Z" fill="#e3d3a7"/>',
  sunrise:
    '<path d="M5 28h30M10 28a10 10 0 0 1 20 0M20 5v6M5 14l4 4m22 0 4-4M8 34h24" fill="none"/>',
  check: '<path d="m10 20 7 7L31 12" fill="none" stroke-width="3"/>',
  plus: '<path d="M20 9v22M9 20h22" fill="none"/>',
  edit: '<path d="m9 27-1 7 7-1L32 15l-6-6ZM23 12l6 6M9 27l6 6" fill="none"/>',
  close: '<path d="m11 11 18 18M29 11 11 29" fill="none"/>',
  calendar:
    '<rect x="6" y="9" width="28" height="27" rx="4" fill="none"/><path d="M6 18h28M13 5v9m14-9v9M12 24h4m8 0h4m-16 6h4m8 0h4"/>',
  grid: '<rect x="6" y="6" width="11" height="11" rx="3" fill="none"/><rect x="23" y="6" width="11" height="11" rx="3" fill="none"/><rect x="6" y="23" width="11" height="11" rx="3" fill="none"/><rect x="23" y="23" width="11" height="11" rx="3" fill="none"/>',
  arrow: '<path d="m24 10-10 10 10 10" fill="none"/>',
  sprout:
    '<path d="M20 36V16C11 19 4 12 5 7c9-1 15 3 15 9Zm0 7c0-13 8-19 16-17 1 10-5 17-16 17Z" fill="#c6d2a5"/>',
  clock:
    '<circle cx="20" cy="20" r="15" fill="none"/><path d="M20 10v12l8 4"/>',
  list: '<path d="m5 9 3 3 5-6M18 10h17M5 22h7m6 0h17M5 33h7m6 0h17" fill="none"/>',
  friends:
    '<circle cx="14" cy="13" r="6" fill="none"/>' +
    '<path d="M3 35v-5a11 11 0 0 1 22 0v5Z" fill="none"/>' +
    '<path d="M27 8a6 6 0 0 1 0 12" fill="none"/>' +
    '<path d="M29 24c5 0 8 4 8 9v2h-8" fill="none"/>',
};
export function illustration(id, className = "") {
  return `<svg class="art-icon ${className}" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${strokes[id] || strokes.leaf}</svg>`;
}
export function sleepyCat() {
  return `<img class="sleepy-cat" src="${new URL("../assets/sleeping-cat.png", import.meta.url).href}" width="1774" height="887" alt="" aria-hidden="true" decoding="async">`;
}
export function vine() {
  return `<svg viewBox="0 0 170 205" class="hanging-vine" aria-hidden="true"><g fill="#d4ddba" stroke="#98a572" stroke-width="2"><path d="M80-10c-9 48 46 39 24 79s-2 58-20 94" fill="none"/><path d="M91 25C65 27 54 8 65 0c18 0 32 11 26 25Zm6 16c-7-24 8-41 23-29 7 20-5 33-23 29ZM98 65C72 65 55 49 66 37c22-3 35 9 32 28Zm5 12c-1-24 19-39 31-23 1 20-13 27-31 23Zm-7 28C75 110 60 96 66 83c16-6 30 3 30 22Zm-3 16c7-23 30-25 32-8-8 19-17 19-32 8Zm-3 21c-19 4-34-9-28-19 17-5 28 3 28 19Zm-6 22c3-22 24-27 30-14-3 16-17 19-30 14Z"/></g></svg>`;
}
