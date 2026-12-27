// Bot de preuve : prévoit l'ascension en simulant des séquences de commandes sur une copie du monde.
// Sert à vérifier que chaque col est faisable, et d'équipier IA en jeu.
import { Vehicle } from './vehicle.js';
import { clamp, hash } from './math.js';

const G = [[1, 0], [0, 0], [0, 1]];         // gaz, roue libre, frein
export class Bot {
  /** horizon (s), plans = séquences testées par décision, every = s entre décisions */
  constructor(world, v, { horizon = 1.5, plans = 14, every = 0.12, seed = 1, dt = 1 / 60, mate = null, slice = 0, lead = false } = {}) {
    this.W = world; this.v = v; this.o = { horizon, plans, every, seed, dt, mate, slice, lead }; /* lead = premier de cordée : n'attend personne, sauf aux portes */ this.next = 0; this.k = 0; this.best = [0, 0, 0.3, 0, 0, 0];
    this.F = world.fork(world.vehicles.map((x) => { const c = new Vehicle(x.def); c.spec = x.spec; c.muK = x.muK; c.idx = x.idx; c.iI = x.iI; c.wheels = x.wheels.map((w) => ({ ...w })); if (x !== v) c.ghost = true; return c; }));
    this.f = this.F.vehicles[world.vehicles.indexOf(v)];
  }
  /** plan = [mode1, steer1, durée1, mode2, steer2, atout] */
  score(p) {
    const { F, f, W, o } = this; F.sync(W); const s0 = f.p[0], T = W.terrain, n = Math.round(o.horizon / o.dt); let pen = 0, edge = 0;
    for (let i = 0; i < n; i++) {
      const t = i * o.dt, a = t < p[2], g = G[a ? p[0] : p[3]], I = f.input; I.gas = g[0]; I.brake = g[1]; I.steer = a ? p[1] : p[4]; I.ability = p[5] && t < 0.1 ? 1 : 0; I.rope = 0;
      F.step(o.dt); if (f.ko) return -400 + i * 2 + (f.p[0] - s0) * 0.2;
      const hw = T.halfW(f.p[0]); edge += Math.max(0, Math.abs(f.p[2]) - hw + 1.5) * o.dt;
    }
    const fwd = f.p[0] - s0, sl = Math.atan(T.slope(f.p[0] + 1.5, 2)), d = f.pitch - sl, up = f.R[4]; pen += (f.ground ? 5 : 8) * Math.max(0, Math.abs(d) - 0.35) + (up < 0.3 ? 25 : 0) + edge * 14 + Math.abs(f.p[2] - this.aim()) * 0.5 + f.wet * 6;
    pen += Math.abs(f.w[0] * f.R[2] + f.w[1] * f.R[5] + f.w[2] * f.R[8]) * 0.5; const m = o.mate; if (m && !this.free && !o.lead) { if (m.ko) pen += 0; else { const g = f.p[0] - (m.p[0] + m.v[0] * o.horizon); pen += Math.max(0, g - 7) * 3.2 + (Math.abs(g) < 4.5 ? Math.max(0, 2.6 - Math.abs(f.p[2] - m.p[2])) * 5 : 0); } }
    return fwd * 1.4 + f.v[0] * 0.9 + (f.p[1] - T.baseH(s0)) * 0.3 - pen - (p[5] ? 1.5 : 0) + this.lure(s0, f.p[0], f.p[2], f.p[1]);
  }
  aim() { const m = this.o.lead ? null : this.o.mate; return m && !m.ko && Math.abs(m.p[0] - this.v.p[0]) < 30 ? (m.p[2] > 0 ? -2.3 : 2.3) : this.lane ?? 0; }
  lure(a, b, l) { // attire vers le prochain bidon quand il est à portée
    if (this.v.blk > 0) this.calm = this.W.t + 3; if (this.calm > this.W.t) return 0; // coincé derrière un obstacle : oublier le bidon un instant
    let g = 0; for (const p of this.W.terrain.pickups) { if (p.s > b + 25) break; if (p.kind !== 'bidon' || p.s < a - 1 || (this.W.taken[p.id] || 0) & (1 << this.v.idx)) continue; g -= Math.abs(l - p.l) * 0.8; if (this.F.taken[p.id]) g += 30; } return g;
  }
  drive() { // à appeler avant chaque pas du monde
    const v = this.v, I = v.input; if (v.ko) { I.gas = I.brake = I.steer = I.ability = 0; return; }
    const m = this.o.mate; this.gate = null; if (m && this.W.coop && !m.ko) { const door = this.W.terrain.gates.find((g) => this.W.fired[g.id] === undefined && g.s > v.p[0] - 1 && g.s - v.p[0] < 46); if (door) { this.gate = door; this.side = Math.abs(m.p[0] - (door.s - door.plate)) < 9 ? (m.p[2] > 0 ? -1 : 1) : this.gateId === door.id ? this.side : v.p[2] > 0 ? 1 : -1; this.gateId = door.id; } }
    if (this.gate && this.gate.s - v.p[0] < 40) { // porte à deux : se garer sur la plaque libre, frein à main, jusqu'à l'ouverture
      const c = this.gate.s - this.gate.plate, d = c - v.p[0], e = clamp(d * 0.7, -3, 9) - v.v[0], ok = Math.abs(d) < 1.3 && Math.abs(v.v[0]) < 1; I.gas = ok || e > 0.3 ? 1 : 0; I.brake = ok || e < -0.3 ? 1 : 0; I.steer = clamp((this.side * this.gate.W * 0.45 - v.p[2]) * (v.v[0] < -0.8 ? -1 : 1), -1, 1); I.ability = 0; this.todo = null; this.next = 0; return;
    }
    if (m) { // attend son équipier, sauf réserve basse, longue immobilité ou front qui poursuit
      if (!(m.p[0] < this.ms + 1 && m.p[0] > this.ms - 8)) { this.ms = m.p[0]; this.mt = this.W.t; } const idle = this.W.t - this.mt; this.free = (idle > 4 && v.fuel < 0.4) || idle > 25 || this.W.terrain.hazards.some((h) => { if (typeof h.s1 !== 'function') return false; const f = h.s1(this.W.t, this.W); return f > v.p[0] - 45 && f < v.p[0] + 2; });
    }
    if (this.todo) { // calcul étalé sur plusieurs images
      if (this.W.t >= this.tick) { this.tick = this.W.t + 1 / 61; for (let i = 0; i < this.o.slice && this.todo.length; i++) { const p = this.todo.pop(), s = this.score(p); if (s > this.bv) { this.bv = s; this.bp = p; } } if (!this.todo.length) { this.todo = null; this.best = this.bp; this.val = this.bv; this.t0 = this.W.t; } }
    } else if (this.W.t >= this.next) {
      this.next = this.W.t + this.o.every; const c = [[...this.best], [0, 0, 9, 0, 0, 0], [1, 0, 9, 1, 0, 0], [2, 0, 0.3, 0, 0, 0], [0, 0, 0.25, 2, 0, 0], [0, 0, 0.25, 1, 0, 0]]; const L = clamp((this.aim() - v.p[2]) * 0.6, -1, 1); c.push([0, L, 0.5, 0, 0, 0], [0, 1, 0.4, 0, 0, 0], [0, -1, 0.4, 0, 0, 0]);
      const r = () => hash(this.o.seed, ++this.k, 5); while (c.length < this.o.plans) c.push([Math.floor(r() * 3), Math.floor(r() * 5) / 2 - 1, 0.1 + r() * 0.9, Math.floor(r() * 3), Math.floor(r() * 5) / 2 - 1, v.def.ability && v.abT <= 0 && r() < 0.35 ? 1 : 0]);
      if (this.o.slice) { this.todo = c.slice(0, this.o.plans); this.bv = -1e9; this.bp = this.best; this.tick = 0; } else {
      let b = -1e9; for (const p of c) { const s = this.score(p); if (s > b) { b = s; this.best = p; } } this.t0 = this.W.t; this.val = b; }
    }
    const p = this.best, a = this.W.t - this.t0 < p[2], g = G[a ? p[0] : p[3]]; I.gas = g[0]; I.brake = g[1]; I.steer = a ? p[1] : p[4]; I.ability = p[5] ? 1 : 0; if (!a && this.best) { this.best = [p[3], p[4], 0.3, p[3], p[4], 0]; this.t0 = this.W.t; }
  }
}
