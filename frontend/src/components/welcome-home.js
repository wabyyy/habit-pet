import { companionProfiles } from "./companion-profile.js";

const definitions = `<defs>
  <linearGradient id="porch-sky" x2="0" y2="1">
    <stop stop-color="#deedef"/><stop offset=".7" stop-color="#fff8de"/>
  </linearGradient>
  <linearGradient id="porch-wood" x2="1" y2=".4">
    <stop stop-color="#f1c999"/><stop offset=".5" stop-color="#fbe4c0"/><stop offset="1" stop-color="#edc794"/>
  </linearGradient>
  <linearGradient id="porch-green" x2=".86" y2=".22">
    <stop stop-color="#d7d5a6"/><stop offset=".55" stop-color="#e5e2b6"/><stop offset="1" stop-color="#d1d2a0"/>
  </linearGradient>
  <radialGradient id="porch-brass" cx=".68" cy=".28" r=".75">
    <stop stop-color="#ffdfa6"/><stop offset=".72" stop-color="#ca8f50"/><stop offset="1" stop-color="#ab6e42"/>
  </radialGradient>
  <radialGradient id="porch-fur">
    <stop offset=".78" stop-color="#f8dfc8"/><stop offset="1" stop-color="#f8dfc8" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="porch-pot">
    <stop stop-color="#f8dcb4"/><stop offset=".47" stop-color="#efd0a6"/><stop offset="1" stop-color="#dbae84"/>
  </linearGradient>
  <clipPath id="porch-outside"><path d="M230 777V332a219 219 0 0 1 438 0v445Z"/></clipPath>
  <pattern id="porch-braid" width="32" height="14" patternUnits="userSpaceOnUse">
    <path d="M-8 0Q-1 10 8 7T24 0Q31 10 40 7M-8 14Q0 5 8 7T24 14Q32 5 40 7" stroke="#c8a55b" stroke-width="1.6" opacity=".57" />
  </pattern>
  <pattern id="porch-woodgrain" width="47" height="213" patternUnits="userSpaceOnUse" patternTransform="skewY(13)">
    <path stroke="#a49266" stroke-width="1.4" opacity=".27" d="M1 0V213M16 16q-3 10 0 44t1 62M33 35q-7 69 0 157M39 93l1 41"/>
    <path stroke="#fffbe0" opacity=".45" d="M4 0V213M13 128l2 41"/>
  </pattern>
</defs>`;
const tree = (
  x,
  y,
  s,
) => `<g transform="translate(${x} ${y}) scale(${s})" stroke-width="2.4">
  <path fill="#bdcc91" stroke="#a6ae79" d="M1-19C-29-17-43-50-26-66C-15-107 15-100 23-69C51-48 29-17 1-19Z"/>
  <path stroke="#aa935f" stroke-width="5" d="M0 0v-57m0 26-16-15m16 8 13-14"/>
</g>`;

const butterfly = `<g transform="translate(472 367)">
  <g class="meadow-flight" stroke="#cb9049" stroke-width="2.4">
    <path d="M0 6L-2-4M-2-4q4-12 12-9M-2-4q-5-11-13-6"/>
    <g class="home-wings" fill="#ffe69c">
      <path d="M0 1C-12-24-32-17-21-2Q-18 2-13 4C-20 18-3 14 0 5Z"/>
      <path d="M0 1C10-25 33-20 22-4Q18 1 13 2C20 14 4 14 0 5Z"/>
    </g>
  </g>
</g>`;

function garden() {
  return `<g clip-path="url(#porch-outside)">
  <path fill="url(#porch-sky)" d="M210 100H680V785H210Z"/>
  <g fill="#fffef6" stroke="#e6decc" stroke-width="2">
    <path class="home-cloud" d="M314 281q-6-21 28-25c6-45 63-54 81-12q34-7 46 11 32 1 33 17-82 15-188 9Z"/>
    <path d="M526 329q3-16 23-17 17-39 44-9 26-5 29 16 19 3 15 10-47 7-111 0Z"/>
  </g>
  <path fill="#e1e8b1" d="M218 491Q340 441 405 462Q546 373 680 420V770H218"/>
  ${tree(625, 491, 1.27) + tree(576, 489, 0.72)}
  <path fill="#c7d597" d="M215 482Q357 438 494 478Q570 510 687 458V790H217"/>
  ${tree(307, 492, 0.7) + tree(365, 498, 1.12) + tree(414, 496, 0.74)}
  <path fill="#dde5ad" d="M225 503Q333 469 474 515Q587 524 675 477V781H210"/>
  <path fill="#fff1c8" d="M388 488Q566 492 584 532C591 570 381 554 623 686L258 707C280 551 605 556 512 523Q465 507 388 488"/>
  <path fill="#b8c588" d="M305 614q1-82 41-61 9-38 48-12 18-13 28 23 17-3 22 40M547 593q7-52 37-39 2-35 47-19 4-31 46-34V605"/>
  ${[
    [336, 549],
    [355, 568],
    [391, 542],
    [609, 563],
    [647, 542],
  ]
    .map(([x, y]) => daisy(x, y, 0.55))
    .join("")}
  <path stroke="#a8b36d" stroke-width="3" d="M455 532l-2-6m9 5 3-7m-45-10 3 5m152 10 4-6m6 4 3-4m54-14 7-6m-17 7-1-7M325 518l-5-5m11 5 2-4"/>
  ${butterfly}
  </g>`;
}
const door = `<g stroke="#ba9469" stroke-width="3.6">
  <path d="M213 774V349C213 17 712 18 712 349V775H665V346C665 76 257 75 257 346V774Z" fill="url(#porch-wood)"/>
  <path d="M217 356C210 29 704 24 704 349V773M240 350C235 53 685 43 685 349V772" stroke-width="2.4" opacity=".55"/>
  <path d="M224 331C243 23 698 62 697 342V697" stroke="#fce9c5" stroke-width="6"/>
  <path d="M102 837L91 833 88 256Q88 114 185 107C256 111 295 209 303 298L301 744Z" fill="#b2ac78" stroke="#938358"/>
  <defs><path id="porch-panel" d="M102 837L101 271C102 66 269 34 308 298L308 749Z" /></defs><use href="#porch-panel" fill="url(#porch-green)" stroke="#98875f"/>
  <use href="#porch-panel" fill="url(#porch-woodgrain)" stroke="none"/>
  <path fill="url(#porch-green)" stroke="#ab986a" d="M133 312L305 359V388L133 347Z M132 729L304 664V694L132 765Z"/>
  <path d="M136 317L300 361M137 733L300 670" stroke="#f9edba"/>
  <path fill="#bf8c5f" stroke="#95603b" d="M304 277h11v46h-11Zm0 270h11v47h-11Z"/>
  <path fill="#deab70" stroke="#946039" d="M163 470C130 453 122 529 156 524L176 514V477Z"/>
  <ellipse cx="174" cy="493" rx="22" ry="24" fill="url(#porch-brass)" stroke="#9e6c3d"/>
  <path d="M178 478q5 0 9 7" stroke="#ffedbf" stroke-width="4"/>
</g>`;

function daisy(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff9e8">${[0, 72, 144, 216, 288].map((a) => `<ellipse rx="8" ry="11" cy="-10" transform="rotate(${a})"/>`).join("")}<circle r="6.9" fill="#efb859"/></g>`;
}
function leaves(x, y, angle, size, color, side = 1) {
  const outline = "M1 1Q-19-82-104-32Q-67-39-44-13Q-19 15 1 1Z";
  const clip = `porch-leaf-${x}-${y}`;
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size * side} ${size})">
  <defs><clipPath id="${clip}"><path d="${outline}"/></clipPath></defs>
  <path d="${outline}" fill="${color}" stroke="#979657" stroke-width="2.7"/>
  <path d="M-4-3Q-28-46-92-33M-52-35L-59-43M-22-24L-32-16" clip-path="url(#${clip})" stroke="#909353" stroke-width="2.3"/></g>`;
}
function plant() {
  return `<ellipse cx="803" cy="792" rx="84" ry="10" fill="#a37746" opacity=".2"/>
 <path fill="url(#porch-pot)" stroke="#bf9769" stroke-width="3" d="M734 661Q789 640 860 659L851 774Q847 803 745 783Z"/>
 <ellipse fill="#ae7c55" cx="797" cy="660" rx="61" ry="10" stroke="#e9bb87" stroke-width="5"/>
 <path d="M797 660Q811 592 794 530M791 659Q781 600 760 560M792 658Q764 625 755 600M797 660Q805 600 821 565M803 657Q817 619 835 598M794 659Q789 638 783 621" stroke="#8c8f54" stroke-width="5"/>
 ${leaves(794, 530, 17, 0.9, "#b4bd73") + leaves(821, 565, -14, 0.79, "#bac370", -1) + leaves(760, 560, -29, 0.94, "#c0c876") + leaves(755, 600, -29, 0.8, "#a9b45f") + leaves(835, 598, 38, 0.73, "#aeb966", -1) + leaves(783, 621, 15, 0.66, "#c9c97c")}
 <ellipse cx="833" cy="858" rx="61" ry="8" fill="#a37746" opacity=".16"/>
 <path d="M781 805Q831 796 885 805L877 850Q835 862 790 850Z" fill="#efcc9f" stroke="#c49b74" stroke-width="3"/>
 <ellipse cx="833" cy="806" rx="51" ry="8" fill="#b08b62" stroke="#d4ac7d" stroke-width="3"/>
 <path d="M830 815Q822 784 821 750M829 814Q801 803 788 774M833 815Q849 802 856 780" stroke="#909b5f" stroke-width="3.5"/>
 <g fill="#b2bf7b" stroke="#939f65" stroke-width="2">
  <path d="M819 796Q798 798 793 781Q809 777 819 796Z"/>
  <path d="M824 784Q839 780 842 764Q823 765 824 784Z"/>
  <path d="M806 799Q784 802 780 787Q798 784 806 799Z"/>
  <path d="M839 801Q857 806 869 792Q851 785 839 801Z"/>
 </g>
 ${daisy(821, 747, 1.14) + daisy(788, 774, 0.86) + daisy(856, 780, 1)}
 <path d="M784 809Q833 822 882 809L877 850Q835 862 790 850Z" fill="#efcc9f" stroke="#c49b74" stroke-width="3"/>
 <path d="M796 824L799 841M803 846Q832 852 863 846" stroke="#f9e5bf" stroke-width="2" opacity=".6"/>
 `;
}
function rug() {
  return `<path fill="#fffae3" opacity=".71" d="M102 837L308 750 660 766 914 955 0 944Z"/>
 <ellipse cx="510" cy="875" rx="350" ry="68" fill="#bd985c" opacity=".21"/>
 <ellipse cx="504" cy="868" rx="343" ry="66" fill="#eccf78" stroke="#c89e58" stroke-width="3"/>
 <ellipse cx="504" cy="862" rx="342" ry="64" fill="#f9e59d" stroke="#d9b565" stroke-width="3"/>
 <ellipse cx="504" cy="864" rx="337" ry="64" fill="url(#porch-braid)"/>
 ${[0, 1, 2, 3].map((i) => `<ellipse cx="504" cy="863" rx="${330 - 22 * i}" ry="${60 - 8 * i}" stroke="#d3a85a" stroke-width="2" opacity=".58"/>`).join("")}
 <ellipse cx="472" cy="843" rx="274" ry="19" fill="#bc8e49" opacity=".26"/>`;
}

// Clip each moving part in the coordinates of the original baby pose.
// A small overlap at the joints keeps the underlying fur continuous.
function petLayer(id, part, outline, extra = "") {
  const mask = `porch-${id}-${part}-mask`;
  return `<clipPath id="${mask}"><path d="${outline}"/></clipPath>
    <g class="porch-${part}"><use href="#porch-${id}-art" clip-path="url(#${mask})"/>${extra}</g>`;
}

function blink(x, y, angle = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    <ellipse rx="11" ry="12" fill="url(#porch-fur)"/>
    <path d="M-7 1Q0-6 7 1" stroke="#603d29" stroke-width="2.6"/>
  </g>`;
}

function kitten() {
  return `${petLayer("cat", "cat-tail", "M153 161L177 145H190V191H146Q156 181 153 161Z")}
    <path fill="#f7ddc5" d="M43 135H144L153 156H36Z"/>
    ${petLayer("cat", "body", "M40 144Q94 161 146 144Q167 166 151 190L143 197H23V151Z")}
    <path d="M36 150Q38 144 44 139M143 140Q148 145 150 150" stroke="#956947" stroke-width="2.4"/>
    ${petLayer(
      "cat",
      "cat-head",
      "M0 0H190V142H145Q95 163 41 142H0Z",
      `<g class="porch-smile">${blink(62.6, 88.8)}${blink(128, 89.6)}</g>`,
    )}`;
}

function puppy() {
  return `${petLayer("dog", "dog-tail", "M195 106L195 79H224V125H209Q204 113 195 106Z")}
    <path d="M193 110L199 106M209 122L205 124" stroke="#8b5939" stroke-width="2.4"/>
    <path fill="#f9e0c8" d="M75 106H108V151L100 155L86 153L75 143Z"/>
    ${petLayer("dog", "body", "M0 0H224V78H187V103Q207 114 211 129H224V171H89L95 138L88 121Q78 113 68 117H0Z")}
    <path d="M187 103Q207 111 211 133" stroke="#8b5939" stroke-width="2.1" fill="#f7dac1"/>
    ${petLayer("dog", "wave", "M48 121L68 116Q87 107 101 133L97 155L89 159H48Z")}
    <g class="porch-smile">${blink(80.8, 68.4, -15)}${blink(130.4, 52, -16)}</g>`;
}

function porchPet(species, pose, left, scale, layers) {
  const profile = companionProfiles[species];
  const [x, y, w, h] = profile.frames.baby[pose];
  const [width, height] = profile.sheetSize;
  return `<g transform="translate(${left} ${852 - h * scale}) scale(${scale})">
    <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="visible">
      <defs><image id="porch-${species}-art" x="${-x}" y="${-y}" width="${width}" height="${height}" href="${profile.sheet}"/></defs>
      <g class="porch-${species}">${layers}</g>
    </svg>
  </g>`;
}

export function loginHero() {
  return `<div class="login-story" aria-hidden="true"><svg class="porch" viewBox="0 90 912 900" fill="none" stroke-linecap="round" stroke-linejoin="round">
  ${definitions}${garden()}${rug()}${door}${plant()}
  ${porchPet("cat", "idle", 183, 1.36, kitten())}
  ${porchPet("dog", "petted", 447, 1.45, puppy())}
  ${[316, 476, 637].map((x, i) => `<g transform="translate(${x} ${[545, 571, 543][i]})"><path class="porch-heart" style="--delay:${i * 90}ms" d="M0 14C-36-6-13-31 0-13C15-31 35-6 0 14Z" fill="#f7b69a" stroke="#c98364" stroke-width="2.5"/></g>`).join("")}
  </svg></div>`;
}
