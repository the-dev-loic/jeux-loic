// Un parcours = une map construite : terrain fini jusqu'au col, puis zone « hors catégorie » prolongée à la demande.
import { Terrain } from './terrain.js';
import { rng, clamp } from './math.js';
import FUEL from '../maps/fuel.js';

export class Course {
  constructor(map, { finite = false } = {}) {
    this.map = map; const t = this.t = new Terrain(map.terrain || {}); this.k = 0; this.pieces = []; t.flat(24, { ease: 0 }); map.build(t); if (t.col === null) t.summit();
    if (t.s < t.col + 40) t.flat(40); this.pieces.push({ s0: 0, s1: t.s, k: 0 }); this.fuelDone = 0; this.fuel(); t.seal(); if (!finite) this.ensure(0); t.bake();
  }
  /** Bidons : la table calibrée par le bot donne les abscisses jusqu'au col ; au-delà, espacement croissant plafonné. */
  fuel() {
    const t = this.t, F = FUEL[this.map.id] || {}, add = (p) => { t.pickups.push({ id: t.id('b'), kind: 'bidon', s: p.s, l: p.l, dy: 1.15 }); this.lastFuel = p.s; }; const S = t.spots;
    if (!this.fuelDone && F.s) { for (const s of F.s) { const p = S.reduce((a, b) => (Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a), S[0]); add(p); } this.gap = F.s.length > 1 ? F.s.at(-1) - F.s.at(-2) : 260; } else if (!this.fuelDone) { this.lastFuel = 0; this.gap = 150; }
    const cap = F.cap || 420, grow = F.grow || 1.07; for (;;) { const g = clamp(this.gap * grow, 120, cap), want = this.lastFuel + g; const c = S.filter((p) => p.s > this.lastFuel + g * 0.55 && p.s <= want + 1); if (want > t.s - 30 || !c.length) break; add(c.at(-1)); this.gap = Math.max(this.gap, Math.min(g, cap)); } this.fuelDone = 1; t.pickups.sort((a, b) => a.s - b.s);
  }
  /** Prolonge la zone hors catégorie pour couvrir s + marge. Renvoie les nouveaux morceaux (à décorer). */
  ensure(s, margin = 900) { const t = this.t, out = []; while (t.s < s + margin && this.map.endless) { const s0 = t.s, k = ++this.k; this.map.endless(t, k, rng(1000 * k + (t.seed || 1))); const p = { s0, s1: t.s, k }; if (p.s1 - s0 < 40) break; this.pieces.push(p); out.push(p); this.fuel(); t.seal(); } return out; }
  /** Cuisson progressive : quelques lignes par image. */
  bake(n = 60) { if (this.t.baked < this.t.n) this.t.bake(this.t.baked + n); }
  /** Profil simplifié pour le HUD et les affiches : [[s, y], …] jusqu'au col. */
  profile(step = 10, to = this.t.col) { const a = []; for (let s = 0; s <= to; s += step) a.push([s, this.t.baseH(s)]); return a; }
}
