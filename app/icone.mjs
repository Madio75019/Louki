// Icône de l'app : une tête de chat roux sur un ciel de crépuscule.
// Les images de app/icones/ (et l'icône de la fiche Google Play) sont tirées de ces dessins.
const sky = `
  <defs>
    <linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2a1b55"/><stop offset="0.55" stop-color="#6b3f86"/><stop offset="1" stop-color="#f29a6a"/>
    </linearGradient>
    <radialGradient id="soleil" cx="0.5" cy="1.02" r="0.55">
      <stop offset="0" stop-color="#ffd896" stop-opacity="0.9"/><stop offset="1" stop-color="#ffd896" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#ciel)"/>
  <rect width="512" height="512" fill="url(#soleil)"/>
  ${[[70, 60, 3], [150, 110, 2], [420, 80, 3], [460, 170, 2], [40, 190, 2], [330, 40, 2], [250, 70, 1.6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="0.8"/>`).join('')}`;

const cat = `
  <g stroke="#1b1226" stroke-width="11" stroke-linejoin="round">
    <path d="M118 218 L132 72 L228 150 Z" fill="#ee8a3c"/>
    <path d="M394 218 L380 72 L284 150 Z" fill="#ee8a3c"/>
  </g>
  <path d="M140 196 L148 106 L206 152 Z" fill="#f6a5b5"/>
  <path d="M372 196 L364 106 L306 152 Z" fill="#f6a5b5"/>
  <ellipse cx="256" cy="282" rx="168" ry="142" fill="#ee8a3c" stroke="#1b1226" stroke-width="11"/>
  <g fill="#b4561f">
    <path d="M232 148 q8 34 4 56 q-12 -20 -16 -54 z"/><path d="M256 144 q6 38 0 62 q-6 -24 0 -62 z"/><path d="M280 148 q-8 34 -4 56 q12 -20 16 -54 z"/>
    <path d="M92 262 q40 -4 64 8 q-34 8 -64 -8 z"/><path d="M420 262 q-40 -4 -64 8 q34 8 64 -8 z"/>
  </g>
  <ellipse cx="256" cy="336" rx="88" ry="62" fill="#f8cf9f"/>
  <g>
    <ellipse cx="190" cy="262" rx="38" ry="46" fill="#1b1226"/><ellipse cx="190" cy="262" rx="32" ry="40" fill="#a6dc4e"/>
    <ellipse cx="190" cy="262" rx="9" ry="34" fill="#1b1226"/><circle cx="202" cy="244" r="9" fill="#fff"/>
    <ellipse cx="322" cy="262" rx="38" ry="46" fill="#1b1226"/><ellipse cx="322" cy="262" rx="32" ry="40" fill="#a6dc4e"/>
    <ellipse cx="322" cy="262" rx="9" ry="34" fill="#1b1226"/><circle cx="334" cy="244" r="9" fill="#fff"/>
  </g>
  <path d="M236 316 h40 l-20 22 z" fill="#f08aa0" stroke="#1b1226" stroke-width="6" stroke-linejoin="round"/>
  <path d="M256 338 v12 M256 350 q-14 16 -30 4 M256 350 q14 16 30 4" fill="none" stroke="#1b1226" stroke-width="6" stroke-linecap="round"/>
  <g stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.95">
    <path d="M168 330 L74 312"/><path d="M168 344 L70 348"/><path d="M170 358 L80 384"/>
    <path d="M344 330 L438 312"/><path d="M344 344 L442 348"/><path d="M342 358 L432 384"/>
  </g>`;

// Calque de fond (ciel) et calque de premier plan (chat, dans la zone sûre des icônes adaptatives)
export const fond = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${sky}</svg>`;
export const avant = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g transform="translate(256 262) scale(0.66) translate(-256 -262)">${cat}</g></svg>`;
export const complete = (r) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><clipPath id="m"><rect width="512" height="512" rx="${r}"/></clipPath></defs><g clip-path="url(#m)">${sky}<g transform="translate(256 270) scale(0.84) translate(-256 -262)">${cat}</g></g></svg>`;

// Silhouette blanche (oreilles et tête, yeux et nez évidés) pour l'icône monochrome
export const mono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><mask id="v"><rect width="512" height="512" fill="#fff"/>
  <ellipse cx="190" cy="262" rx="30" ry="40" fill="#000"/><ellipse cx="322" cy="262" rx="30" ry="40" fill="#000"/><path d="M236 316 h40 l-20 22 z" fill="#000"/>
  <path d="M256 338 v12 M256 350 q-14 16 -30 4 M256 350 q14 16 30 4" fill="none" stroke="#000" stroke-width="9" stroke-linecap="round"/></mask></defs>
  <g transform="translate(256 262) scale(0.66) translate(-256 -262)" mask="url(#v)" fill="#fff">
  <path d="M118 218 L132 72 L228 150 Z M394 218 L380 72 L284 150 Z" stroke="#fff" stroke-width="11" stroke-linejoin="round"/>
  <ellipse cx="256" cy="282" rx="174" ry="148"/></g></svg>`;
