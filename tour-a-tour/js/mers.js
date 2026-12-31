// Les mers : qui y vit, qui y commande, et comment les vagues arrivent.
import { hasard, entier, parmi, melange, pese } from './alea.js';
import { MONSTRES } from './monstres.js';

export const MERS = [
  { nom: 'Baie des Méduses', acte: 0, betes: { banc: 3, meduse: 4, crevette: 2, murene: 1.5 }, encres: [0, 4, 7], chef: 'calmar' },
  { nom: 'Les Brisants', acte: 0, betes: { banc: 2.5, crabe: 4, oursin: 2, bernard: 1.5 }, encres: [9, 1, 2], chef: 'roi' },
  { nom: 'Le Chenal', acte: 0, betes: { banc: 2.5, murene: 4, crevette: 2.5, poulpe: 1 }, encres: [1, 3, 8], chef: 'tete' },
  { nom: 'Mer d’Encre', acte: 1, betes: { banc: 1.5, seiche: 4, poulpe: 2, baudroie: 2, homard: 1.5 }, encres: [6, 10, 3], chef: 'baleine' },
  { nom: 'Haut-Fond', acte: 1, betes: { crabe: 1.5, globe: 3, etoile: 3, anemone: 2, tortue: 1.5, raie: 1 }, encres: [2, 5, 11], chef: 'lune' },
  { nom: 'Mer Pourpre', acte: 1, betes: { meduse: 3, hippo: 2, nautile: 2.5, requin: 2, crevette: 1.5 }, encres: [4, 6, 10], chef: 'reine' },
  { nom: 'La Fosse', acte: 2, betes: { baudroie: 3, homard: 2.5, seiche: 2, requin: 2, nautile: 1.5, tortue: 2, murene: 1.5 }, encres: [8, 7, 9], chef: 'leviathan' },
  { nom: 'Bout du Monde', acte: 2, betes: { bernard: 2.5, etoile: 2, raie: 2.5, hippo: 1.5, globe: 2, requin: 2, anemone: 1.5, poulpe: 1.5 }, encres: [5, 0, 2], chef: 'leviathan' },
];
/** Taille d'un monstre moyen à la nuit n (1, 2, 3…). */
const TAILLES = [12, 20, 38, 70, 112, 240, 430, 740, 1750];
export const taille = (n, vent = 0) => Math.round((n <= TAILLES.length ? TAILLES[n - 1] : TAILLES.at(-1) * 1.42 ** (n - TAILLES.length)) * (1 + .06 * vent));

/** Liste des arrivées : { t : tour, k : monstre, v : voie, plus }. type : « nuit », « tempete » ou « chef ». */
export function vagues(o, { mer, type = 'nuit', n = 1, vent = 0, coffre = true }) {
  const M = MERS[mer], T = { nuit: 7, tempete: 8, chef: 8 }[type], f = [], noms = Object.keys(M.betes);
  const fort = { nuit: 1, tempete: 1.22, chef: .8 }[type]; let dette = 0, avant = -1;
  for (let t = 1; t <= T; t++) {
    let b = (t === 1 ? 2.2 : 1.5 + .09 * t) * fort + dette; const pris = new Set(type === 'chef' && t > 1 ? [] : []);
    while (b > .3 && pris.size < 3) {
      const l = noms.filter((k) => MONSTRES[k].cout <= b + .3 && !(k === 'poulpe' && f.filter((x) => x.k === k).length >= 2)); if (!l.length) break;
      const k = pese(o, l, (x) => M.betes[x]); let v; do v = entier(o, 0, 4); while (pris.has(v) || (pris.size === 0 && v === avant && hasard(o) < .7));
      pris.add(v); f.push({ t, k, v }); b -= MONSTRES[k].cout; avant = v;
    }
    dette = Math.max(-.4, Math.min(.7, b));
  }
  if (vent >= 7) { const pris = f.filter((x) => x.t === 1).map((x) => x.v), l = [0, 1, 2, 3, 4].filter((v) => !pris.includes(v)); if (l.length) f.push({ t: 1, k: parmi(o, noms.filter((k) => MONSTRES[k].cout <= 1.2)), v: parmi(o, l) }); }
  if (type === 'chef') {
    const c = MONSTRES[M.chef]; if (M.chef === 'tete') for (const v of [0, 2, 4]) f.push({ t: 2, k: 'tete', v }); else f.push({ t: 2, k: M.chef, v: c.l === 5 ? 0 : 1 });
    for (const x of f) if (x.t === 2 && !MONSTRES[x.k].chef) x.t = 3; if (vent >= 10) for (const x of f) if (MONSTRES[x.k].chef) x.t = 1; else if (x.t === 1) x.t = 2;
  }
  if (type === 'tempete') { for (let i = vent >= 9 ? 2 : 1; i--;) { const l = f.filter((x) => x.t >= 3 && MONSTRES[x.k].cout >= .9 && !x.colosse); (l.length ? parmi(o, l) : f.at(-1)).colosse = 1; } }
  if (coffre && type !== 'chef' && hasard(o) < .3) f.push({ t: entier(o, 2, 4), k: 'coffre', v: entier(o, 0, 4), pas: 2 });
  return f.sort((a, b) => a.t - b.t);
}
export function merDe(o, acte, sauf = -1) { const l = MERS.map((m, i) => i).filter((i) => MERS[i].acte === Math.min(2, acte) && i !== sauf); return parmi(o, acte > 2 ? melange(o, MERS.map((_, i) => i)) : l); }

/** Un tour de plus pour une nuit sans fin : la mer se remplit peu à peu. */
export function maree(o, { mer, t, force = 1 }) {
  const M = MERS[mer], noms = Object.keys(M.betes), f = [], pris = new Set(); let b = (t === 1 ? 2.2 : 1.5 + .05 * t) * force;
  while (b > .3 && pris.size < 3) { const l = noms.filter((k) => MONSTRES[k].cout <= b + .3); if (!l.length) break; const k = pese(o, l, (x) => M.betes[x]); let v; do v = entier(o, 0, 4); while (pris.has(v)); pris.add(v); f.push({ t, k, v }); b -= MONSTRES[k].cout; }
  return f;
}
