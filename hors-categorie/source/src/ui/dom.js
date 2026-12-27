// Petits outils d'interface : éléments, dessins, nombres, couleurs, noms des touches.
export const calme = matchMedia('(prefers-reduced-motion: reduce)');           // l'utilisateur veut moins de mouvement
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Apostrophes courbes et espaces insécables avant ; : ! ? » : un signe ne part jamais seul à la ligne. */
export const typo = (s) => String(s).replace(/'/g, '’').replace(/ ([;:!?»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
/** h('button.fleche', { onclick, txt }, ...enfants) : crée un élément. Les textes passent toujours par textContent. */
export function h(nom, props = {}, ...enfants) {
  const [tag, ...cl] = nom.split('.'), e = document.createElement(tag || 'div'); if (cl.length) e.className = cl.join(' '); if (tag === 'button') e.type = 'button';
  for (const [k, v] of Object.entries(props)) { if (typeof v === 'boolean' && k.startsWith('aria-')) { e.setAttribute(k, String(v)); continue; } if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'txt') e.textContent = typo(v); else if (k === 'svg') e.innerHTML = v; else if (k === 'vars') for (const [c, x] of Object.entries(v)) e.style.setProperty('--' + c, x); else e.setAttribute(k, v === true ? '' : v); }
  return remplir(e, ...enfants);
}
const vrais = (L) => L.flat(2).filter((x) => x !== null && x !== undefined && x !== false).map((x) => (typeof x === 'string' ? typo(x) : x));
export function remplir(e, ...enfants) { e.append(...vrais(enfants)); return e; }
export function remplacer(e, ...enfants) { e.replaceChildren(...vrais(enfants)); return e; }
/** Change un texte seulement s'il a changé (HUD : pas de travail inutile). */
export function dire(e, v) { if (e._v !== v) { e._v = v; e.textContent = v; } }
/** Pose une classe ou une variable CSS seulement au changement. */
export function classe(e, c, on) { const k = '_c' + c; on = !!on; if (e[k] !== on) { e[k] = on; e.classList.toggle(c, on); } }
export function regle(e, k, v) { const m = '_s' + k; if (e[m] !== v) { e[m] = v; e.style.setProperty(k, v); } }

/* ---------- pictogrammes (24 × 24), dessinés pour le jeu ---------- */
const petale = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M12 11.5C9.6 8.6 9.8 4.4 12 1c2.200 3.400 2.400 7.600 0 10.500z" transform="rotate(${a} 12 12)${a % 90 ? ' translate(2.200 2.200) scale(.82)' : ''}"/>`).join('');
const TRACES = {
  edelweiss: `${petale}<g fill="var(--coeur,#e8c33c)"><circle cx="12" cy="12" r="1.500"/><circle cx="12" cy="9.300" r="1.400"/><circle cx="14.600" cy="11.200" r="1.400"/><circle cx="13.600" cy="14.200" r="1.400"/><circle cx="10.400" cy="14.200" r="1.400"/><circle cx="9.400" cy="11.200" r="1.400"/></g>`,
  goutte: '<path d="M12 1.500C12 1.500 4.500 10.800 4.500 15.500a7.500 7.500 0 0 0 15 0C19.500 10.800 12 1.500 12 1.500z"/>',
  fanion: '<path d="M4 1.500h2.600v21H4zM7.600 3L21 8.200 7.600 13.400z"/>',
  corde: '<path d="M9.500 3.200h5.200a5.300 5.300 0 0 1 5.300 5.300v7a5.300 5.300 0 0 1-5.300 5.300H9.300A5.300 5.300 0 0 1 4 15.500v-2.300M4 9.300v-.6a5.500 5.500 0 0 1 5.500-5.500" fill="none" stroke="currentColor" stroke-width="2.800"/><path d="M2.900 8.100l5.200 5.600-2 1.900-5.200-5.600z"/>',
  atout: '<path d="M12 .8l2.300 7.100 5.600-3.800-3.800 5.600L23.200 12l-7.100 2.300 3.800 5.600-5.600-3.800L12 23.200l-2.300-7.100-5.600 3.800 3.800-5.600L.8 12l7.100-2.300L4.100 4.100l5.600 3.800z"/>',
  gaz: '<path d="M12 2.500l9 8.200v4.400l-9-8.200-9 8.200v-4.400zM12 11.200l9 8.200v4.400l-9-8.200-9 8.200v-4.400z" transform="translate(0 -1.200)"/>',
  frein: '<path d="M10 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 4.600a3.400 3.400 0 1 1 0 6.800 3.400 3.400 0 0 1 0-6.800z" fill-rule="evenodd"/><path d="M23.500 22.200H12.600l2.700-2.600c2.300-1.700 3.500-4 3.900-6.700z"/>',
  gauche: '<path d="M11.800 3.500h-4.600L1 12l6.200 8.500h4.600L5.600 12zM22 3.500h-4.600L11.200 12l6.200 8.500H22L15.800 12z"/>',
  droite: '<path d="M12.200 3.500h4.600L23 12l-6.200 8.500h-4.600L18.400 12zM2 3.500h4.600L12.800 12l-6.200 8.500H2L8.200 12z"/>',
  pause: '<path d="M5.500 4h4.700v16H5.500zM13.800 4h4.700v16h-4.700z"/>',
  avant: '<path d="M7 3.500h5L18.200 12 12 20.500H7L13.200 12z"/>', arriere: '<path d="M17 3.500h-5L5.800 12l6.200 8.500h5L10.800 12z"/>',
  coche: '<path d="M9.300 20.200L1.800 12.700l3.100-3.100 4.400 4.400L19.200 4l3 3.100z"/>',
  sommet: '<path d="M9.300 7.200l3.200 5 2.400-2.700L23 21.500H1z"/><path d="M8.600 1h1.500v6H8.600zM10.700 1.300l5.200 2-5.200 2z"/>',
  reglages: '<path d="M1.500 4.600h9.700v2.800H1.500zM17 4.600h5.500v2.800H17zM1.500 16.600h4.700v2.800H1.500zM12 16.600h10.500v2.800H12z"/><path d="M11.200 2h5.800v8h-5.800zM6.200 14H12v8H6.200z"/>',
  copie: '<path d="M8 1.500h13v15h-3V4.500H8zM3 6.500h13v16H3zm3 3v10h7v-10z" fill-rule="evenodd"/>',
};
export const lutin = () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(TRACES).map(([k, d]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${d}</symbol>`).join('')}</defs></svg>`;
/** Pictogramme décoratif : le sens est toujours écrit à côté ou dans aria-label. */
export function icone(nom, cl = '') { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('class', 'ico ' + cl); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); u.setAttribute('href', '#i-' + nom); s.append(u); return s; }

/* ---------- nombres ---------- */
const NF = new Intl.NumberFormat('fr-FR'), NF1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), fin = (s) => s.replace(/\s/g, '\u00a0');
export const nombre = (n) => fin(NF.format(Math.round(n) || 0));
export const metres = (n) => nombre(n) + '\u00a0m';
export const km = (m) => fin(NF1.format(m / 1000)) + '\u00a0km';
export const pct = (p) => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(Math.round(p)) + '\u00a0%';
export function duree(s) { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60); return m ? `${m}\u00a0min\u00a0${String(s % 60).padStart(2, '0')}\u00a0s` : `${s}\u00a0s`; }
export const pluriel = (n, mot, mots = mot + 's') => `${nombre(n)}\u00a0${n > 1 ? mots : mot}`;

/* ---------- couleurs ---------- */
export const ENCRE = '#241c30', BLANC = '#ffffff';
const rgb = (c) => { let x = String(c || '').replace('#', ''); if (x.length === 3) x = [...x].map((k) => k + k).join(''); const n = parseInt(x, 16); return Number.isFinite(n) && x.length === 6 ? [n >> 16, (n >> 8) & 255, n & 255] : [128, 128, 128]; };
export const melange = (a, b, k) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Couleur de texte lisible sur `fond` : celle demandée si elle passe, sinon encre ou blanc. */
export const lisible = (fond, voulu = ENCRE, min = 4.5) => (contraste(fond, voulu) >= min ? voulu : contraste(fond, ENCRE) >= contraste(fond, BLANC) ? ENCRE : BLANC);

/* ---------- clavier : lettre réellement gravée sur chaque touche ---------- */
const CODES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyP', 'KeyC', 'KeyR'];
export const TOUCHES = { KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', KeyE: 'E', KeyP: 'P', KeyC: 'C', KeyR: 'R', Space: 'Espace', Escape: 'Échap', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftRight: 'Maj droite', ControlRight: 'Ctrl droite', Enter: 'Entrée' };
export async function lireClavier() {
  const l = (navigator.language || '').toLowerCase(); if (l.startsWith('fr') && !/-(ch|ca)/.test(l)) Object.assign(TOUCHES, { KeyW: 'Z', KeyA: 'Q' });   // AZERTY ; le QWERTZ suisse garde W, A, S, D
  try { const m = await navigator.keyboard?.getLayoutMap?.(); if (m?.size) for (const c of CODES) if (m.get(c)) TOUCHES[c] = m.get(c).toUpperCase(); } catch { /* disposition inconnue : on garde la supposition */ } return TOUCHES;
}
