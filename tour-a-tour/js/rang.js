// Les rangs : l'expérience gagnée partout ouvre des cases, des trouvailles, des gardiens et des encres, jusqu'au rang 50.
import { CASES } from './cases.js';
import { TROUVAILLES } from './trouvailles.js';
import { GARDIENS } from './gardiens.js';
import { ENCRES } from './encres.js';

const FERMEES = { cases: ['jumelle', 'pile', 'ancre', 'vitrail', 'rouage', 'dynamo', 'loupe', 'entraide', 'pair', 'creux', 'fusee', 'prisme', 'arc', 'foyer'],
  trouvailles: ['collection', 'triptyque', 'marteau', 'girouette', 'echo', 'fetiche', 'glacier', 'pelle', 'solitaire', 'debout', 'huile', 'presse', 'large', 'ricochet', 'courant', 'bric', 'lest', 'portant', 'escalier', 'coeur', 'retard', 'ecluse'] };
export const MAX = 50;
/** Expérience pour passer du rang r au suivant. */
export const pour = (r) => Math.round(30 + 7 * r + .12 * r * r);
/** Ce qu'ouvre chaque rang : [{ t, k }]. */
export const PALIERS = (() => {
  const p = Array.from({ length: MAX + 1 }, () => []); for (const k in GARDIENS) if (GARDIENS[k].rang) p[GARDIENS[k].rang].push({ t: 'gardien', k }); ENCRES.forEach((e, i) => { if (e.rang) p[e.rang].push({ t: 'encre', k: i }); });
  const l = []; const c = [...FERMEES.cases], t = [...FERMEES.trouvailles]; while (c.length || t.length) { if (c.length) l.push({ t: 'case', k: c.shift() }); if (t.length) l.push({ t: 'trouvaille', k: t.shift() }); if (t.length > c.length) l.push({ t: 'trouvaille', k: t.shift() }); }
  let r = 1; for (const x of l) { while (p[r].length && r < MAX) r++; p[r].push(x); } return p;
})();
export const FIN = PALIERS.reduce((m, l, i) => l.length ? i : m, 0);
export function rangDe(xp) { let r = 0; while (r < MAX && xp >= pour(r)) { xp -= pour(r); r++; } return { r, reste: xp, pour: r < MAX ? pour(r) : 0 }; }
/** Clés utilisables au rang r (cases et trouvailles ensemble). */
export function ouvertes(r) { const fermees = new Set(PALIERS.slice(r + 1).flat().filter((x) => x.t === 'case' || x.t === 'trouvaille').map((x) => x.k)); return [...Object.keys(CASES), ...Object.keys(TROUVAILLES)].filter((k) => !fermees.has(k)); }
/** Expérience d'une traversée. */
export const gagner = (t) => Math.round((t.bilan.nuits * 10 + t.bilan.chefs * 22 + (t.bilan.chefs >= 3 ? 50 : 0) + 4) * (1 + .12 * t.vent));
