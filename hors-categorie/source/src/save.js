// Sauvegarde locale (un navigateur). Tolère l'absence de stockage.
import { styleSur } from './style.js';
const KEY = 'hors-categorie-1';
const base = () => ({ edel: 0, up: {}, best: {}, defis: {}, style: {}, style2: {}, acquis: {}, stats: { km: 0, dplus: 0, runs: 0 }, opt: { cam: 'trois', son: 0.8, musique: 0.5, genre: 'hardstyle', qualite: 'auto' }, last: { map: 'meleze', car: 'choucas', car2: 'marmotte', color: 0, color2: 1 } });
let S = base(); try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); if (r) { const b = base(); S = { ...b, ...r, stats: { ...b.stats, ...r.stats }, opt: { ...b.opt, ...r.opt }, last: { ...b.last, ...r.last } }; } } catch { /* pas de stockage */ }
export const save = S;
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* idem */ } }
/** Style mémorisé par véhicule, à part pour le second joueur (j = 1). */
export const styleDe = (car, j = 0) => styleSur((j ? S.style2 : S.style)?.[car]);
export function garderStyle(car, j, s) { const k = j ? 'style2' : 'style'; S[k] = { ...S[k], [car]: styleSur(s) }; persist(); }
/** Roues et accessoires achetés une fois pour tous les véhicules. */
export const possede = (cle) => S.acquis?.[cle] === true;
export function acquerir(cle, prix) { if (possede(cle)) return true; if (!(S.edel >= prix)) return false; S.edel -= prix; S.acquis = { ...S.acquis, [cle]: true }; persist(); return true; }
export const UPGRADES = { moteur: 'Moteur', pneus: 'Pneus', suspension: 'Suspension', reservoir: 'Réservoir' };
export const levels = (car) => ({ moteur: 0, pneus: 0, suspension: 0, reservoir: 0, ...(S.up[car] || {}) });
export const price = (lvl) => [30, 55, 90, 135, 190][lvl] ?? null;    // coût du niveau suivant en edelweiss
export function buy(car, key) { const l = levels(car), c = price(l[key]); if (c === null || S.edel < c) return false; S.edel -= c; S.up[car] = { ...l, [key]: l[key] + 1 }; persist(); return true; }
