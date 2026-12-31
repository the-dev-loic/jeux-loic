// La nuit du jour : la même pour tout le monde, tirée de la date. Sans fin : on compte les points.
import { empreinte, entier, parmi, melange } from './alea.js';
import { NB, commencer } from './nuit.js';
import { CASES } from './cases.js';
import { TROUVAILLES } from './trouvailles.js';
import { GARDIENS } from './gardiens.js';
import { Traversee } from './traversee.js';
import { taille } from './mers.js';

export const dateDe = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const veille = (c) => { const [a, m, j] = c.split('-').map(Number); return dateDe(new Date(a, m - 1, j - 1)); };
export function serie(jours, date) { let n = 0, c = jours[date] ? date : veille(date); while (jours[c]) { n++; c = veille(c); } return n; }
const HAUT = new Set(['fois', 'couronne', 'digue', 'rempart', 'pair', 'arc', 'foyer', 'fusee', 'prisme']);
const valeur = (t) => !t ? 0 : t.k === 'plus' ? t.v : t.k === 'fois' ? 12 * t.v : 10 + 4 * CASES[t.k].rare;
/** Pose une case là où elle remplace la moins utile : les × en haut, les + en bas. */
export function poserSeul(bandes, c) {
  const n = bandes.length, h = HAUT.has(c.k); let m = [1e9, 0, 0];
  for (let i = 0; i < n; i++) for (let j = 0; j < NB; j++) { const s = valeur(bandes[i].c[j]) + (h ? (n - 1 - i) * 3 : i * 2); if (s < m[0]) m = [s, i, j]; }
  bandes[m[1]].c[m[2]] = c;
}
export function nuitDuJour(date) {
  const o = { alea: empreinte('tour a tour ' + date) }, gardien = parmi(o, Object.keys(GARDIENS).filter((k) => k !== 'mouette')), t = Traversee.nouvelle({ graine: entier(o, 1, 2 ** 30), gardien }), n = entier(o, 3, 5);
  t.n = n; t.bandes.push({ c: parmi(o, t.nouvellesBandes()), r: 0 }); for (const c of melange(t, t.cases(4)).concat(t.cases(2))) poserSeul(t.bandes, c);
  const l = Object.keys(TROUVAILLES).filter((k) => !['vitrier', 'tirelire', 'reservoir', 'catalogue', 'filet', 'hamecon', 'secours', 'coeur', 'derniere'].includes(k)); const trouvailles = melange(o, l).slice(0, 3);
  return { date, gardien, mer: entier(o, 0, 7), bandes: t.bandes, trouvailles, n, alea: entier(o, 1, 2 ** 30), lampe: t.lampe + n };
}
export function commencerJour(j) {
  const g = GARDIENS[j.gardien], base = Math.round(taille(j.n) * .85);
  return commencer({ alea: j.alea, n: j.n, unite: base, lampe: j.lampe, cransBase: g.crans, vitres: 10, vitresMax: 10, bandes: j.bandes, trouvailles: [...j.trouvailles], gardien: j.gardien, file: [], infini: { mer: j.mer, base, pente: .08, force: 1, fait: 0 }, score: 0 });
}
