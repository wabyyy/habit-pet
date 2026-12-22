import {
  g,
  svg,
  flower,
  twig,
  cloud,
  tree,
  house,
  grass,
  sun,
  stars,
  butterfly,
} from "./art.js";
import { bookcase, fig, reading } from "./details.js";
const rough = (s) => '<g filter="url(#pencil)">' + s + "</g>";
export const garden = (x, y, s) =>
  g(
    x,
    y,
    s,
    twig(14, 38, 0.57) +
      flower(16, -1, 1.65) +
      flower(37, 5, 1.2, "#ffd476") +
      grass(48, 33) +
      grass(-14, 32, 0.8),
  );
export const room = (index = 0) =>
  svg(
    "scene",
    690,
    410,
    `<defs><clipPath id="window-${index}"><path d="M61 216V122A93 93 0 0 1 247 122V216Z"/></clipPath></defs>
<path fill="#f9efda" d="M0 0H690V410H0Z"/>
${Array.from({ length: 17 }, (_, i) => `<path d="M${i * 43} 0v274" stroke="#f6e9d1" stroke-width="5"/>`).join("")}
<path fill="#f2dfbe" d="M0 274H690V410H0Z"/>
<g stroke="#d8bc93" stroke-width="1.8" opacity=".65"><path d="M0 268H690V283H0Z" fill="#efd3aa"/><path d="M0 316H690M0 360H690M94 284L41 316M613 284L660 316M134 362L98 410M522 362l31 48"/></g>
<g clip-path="url(#window-${index})"><rect x="50" y="18" width="220" height="200" fill="#dfedec"/>${sun(116, 91, 0.91) + cloud(181, 106, 0.72) + cloud(42, 133, 1.1)}
<path d="M50 167Q168 105 250 148V216H50" fill="#cedca7"/>${house(180, 165, 0.41) + tree(224, 162, 0.59)}<path d="M45 141Q110 147 254 202V220H46" fill="#bccc96"/>${tree(98, 181, 0.79) + tree(69, 189, 0.61)}</g>
${rough(`<g stroke="#bc9d74" stroke-width="2.5"><path d="M52 220V122A102 102 0 0 1 256 122V220H52M62 216H246V122A92 92 0 0 0 62 122Z" fill="#efd1a2" fill-rule="evenodd"/><path d="M150 30h8v186h-8zM62 120h184v8H62Z" fill="#f6dab3"/><rect x="40" y="211" width="228" height="13" rx="4" fill="#efd3a8"/></g>
<path fill="#fff9e5" opacity=".47" d="M66 224H203L389 402H178Z"/>
<g stroke="#ae8c64" stroke-width="2"><path fill="#caa071" d="M488 108v26l28-26M611 108v26l-28-26"/><rect x="460" y="97" width="187" height="12" rx="4" fill="#e2ba87"/>
${bookcase}
<g fill="#fffaeb" stroke="#a7916c" stroke-width="2.3"><path d="M485 181l39-18 39 18"/><rect x="482" y="181" width="84" height="64" rx="3" fill="#eac490"/><rect x="489" y="188" width="70" height="50"/></g>
${sun(509, 204, 0.38)}<path d="M490 222l18-11 18 13 14-17 18 18v12h-68Z" fill="#c4d299"/>
<ellipse cx="332" cy="340" rx="264" ry="55" fill="#b4c18d" stroke="#9eac76" stroke-width="2"/><ellipse cx="332" cy="338" rx="250" ry="48" fill="#d7deac"/><ellipse cx="332" cy="337" rx="233" ry="40" stroke="#a8b27b" stroke-width="2" stroke-dasharray="5 6"/>
<ellipse cx="325" cy="336" rx="119" ry="13" fill="#a8b37c" opacity=".5"/>`)}
${fig.replace('class="plant"', 'x="565" y="219" width="115" height="124" class="plant"')}
${reading.replace('class="open-book"', 'class="open-book" x="464" y="320" width="116" height="71"')}
${g(362, 62, 0.82, stars) + g(380, 43, 0.46, stars)}`,
  );
export const hills = svg(
  "hills",
  610,
  224,
  rough(`${cloud(35, 77, 1.13) + sun(474, 42, 0.96) + cloud(511, 86, 0.76) + cloud(270, 58, 0.8)}
<path d="M0 225Q132 40 300 136Q560 13 640 102V230H0" fill="#dfe7c3"/>${tree(380, 103, 0.52) + tree(488, 104, 0.39) + house(403, 106, 0.65)}
<path d="M0 225Q99 95 224 140T612 114V230H0" fill="#c6d5a3"/>
<path d="M0 225Q141 114 312 177T612 134V231H0" fill="#e0e6bd"/>
<path d="M151 226Q155 172 331 161C531 148 355 124 424 105C373 127 573 148 336 177Q217 185 253 228Z" fill="#fcf0d1"/>
<path d="M200 224Q203 182 336 169C554 147 360 124 424 105" stroke="#c2976b" stroke-dasharray="6 9" stroke-width="2.7"/>${tree(531, 169, 0.96) + tree(577, 184, 0.71, "#b2c188") + tree(96, 161, 0.93) + garden(102, 178, 0.98) + garden(508, 173, 0.94) + flower(304, 192, 0.76) + grass(374, 199) + grass(83, 195) + butterfly(176, 98, 0.89, -20)}`),
);
export const post = svg(
  "post",
  270,
  192,
  rough(`<ellipse cx="145" cy="166" rx="104" ry="14" fill="#d9e1b7"/>${twig(199, 165, 1, -1) + twig(75, 164, 0.87)}<g stroke="#97704a" stroke-width="2.6">
<path d="M133 100h20v66h-20Z" fill="#cda371"/><path d="M140 121v19m7 3v12"/>
<path d="M76 110V63Q76 28 114 28H173Q203 28 203 65V110Z" fill="#da8e72"/>
<path d="M74 107V66A32 36 0 0 1 138 66V108Z" fill="#9b6954"/><path d="M74 107H139L111 134H45Z" fill="#eebe94"/>
<path fill="#fff9e7" d="M64 67l61-11 5 40-60 10Z"/><path d="M64 68l35 16 26-28"/><path d="M164 69V14l39 1v19h-38" fill="#f4c871"/><circle cx="165" cy="72" r="6" fill="#ffe4a3"/></g>
${garden(85, 139, 0.9) + flower(168, 134, 1.4) + butterfly(33, 62, 0.8, 24)}`),
);
