// Deux encres par nuit : le fond et l'encre ; le blanc est commun. Les tons intermédiaires sont mélangés.
export const ENCRES = [
  { nom: 'Corail', fond: '#ff6b57', encre: '#2a1a5e' }, { nom: 'Lagon', fond: '#0f9f9c', encre: '#2a1048' }, { nom: 'Safran', fond: '#ee9213', encre: '#13275a' }, { nom: 'Azur', fond: '#3a80ee', encre: '#260f3c' },
  { nom: 'Fuchsia', fond: '#ee4b88', encre: '#15214e' }, { nom: 'Sapin', fond: '#1c9767', encre: '#0f1d47' }, { nom: 'Lilas', fond: '#9468e4', encre: '#161d49' }, { nom: 'Cerise', fond: '#e63946', encre: '#170f42' },
  { nom: 'Pétrole', fond: '#27789c', encre: '#290d33' }, { nom: 'Brique', fond: '#d65535', encre: '#0d2739' }, { nom: 'Prune', fond: '#a8408f', encre: '#12143d' }, { nom: 'Mousse', fond: '#7d9420', encre: '#1c1445' },
  { nom: 'Nuit corail', fond: '#1a1440', encre: '#ff7560', rang: 15 }, { nom: 'Nuit lagon', fond: '#0c1f38', encre: '#1fb5a8', rang: 29 }, { nom: 'Nuit d’or', fond: '#1c1330', encre: '#e8961e', rang: 45 },
];
const lire = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const melanger = (a, b, k) => '#' + lire(a).map((x, i) => Math.round(x + (lire(b)[i] - x) * k).toString(16).padStart(2, '0')).join('');
/** Même teinte, plus claire ou plus foncée (dl), plus ou moins vive (ds). */
export function nuancer(h, dl, ds = 0) {
  const [r, g, b] = lire(h).map((x) => x / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; let l = (M + m) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, t = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  l = Math.max(0, Math.min(1, l + dl)); s = Math.max(0, Math.min(1, s + ds)); const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(t % 2 - 1)), o = l - c / 2;
  return '#' + [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(t) % 6].map((v) => Math.round((v + o) * 255).toString(16).padStart(2, '0')).join('');
}
export function tons(i) {
  const { fond, encre } = ENCRES[i], sombre = lire(fond).reduce((a, b) => a + b) < 220;
  return { fond, encre, clair: '#ffffff', vague: sombre ? nuancer(fond, .07) : nuancer(fond, -.075, -.03), vide: sombre ? nuancer(encre, -.13) : nuancer(encre, .135, -.04), demi: melanger(encre, fond, .42), pale: sombre ? melanger(fond, '#ffffff', .82) : melanger(fond, '#ffffff', .68), doux: sombre ? melanger(fond, '#ffffff', .08) : melanger(fond, '#ffffff', .16), texte: sombre ? '#ffffff' : encre };
}
export function encrer(i, el = document.documentElement) {
  const t = tons(i); for (const k in t) el.style.setProperty('--' + k, t[k]);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.fond); return t;
}
