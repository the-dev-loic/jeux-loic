// Monde d'une ascension : temps, solides mobiles, déclencheurs, dangers, ramassages, collisions véhicule-véhicule, corde.
// Tout ce qui bouge est une fonction pure de (t, fired) : le bot peut prévoir, et deux navigateurs restent synchrones.
import { clamp } from './math.js';
import { DS, NC, COLS } from './terrain.js';

export const DT = 1 / 120;
const O = {}, A3 = [0, 0, 0], B3 = [0, 0, 0], FO = { x: 0, y: 0, z: 0 };
const rot = (yaw, pitch, roll, R) => { // Ry(yaw)·Rz(pitch)·Rx(roll)
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  R[0] = cy * cp; R[1] = -cy * sp * cr + sy * sr; R[2] = cy * sp * sr + sy * cr; R[3] = sp; R[4] = cp * cr; R[5] = -cp * sr; R[6] = -sy * cp; R[7] = sy * sp * cr + cy * sr; R[8] = -sy * sp * sr + cy * cr; return R;
};
export class World {
  constructor(terrain, { g = 11, coop = false, burnK = 1, quiet = false } = {}) {
    this.terrain = terrain; this.g = g; this.t = 0; this.vehicles = []; this.fired = {}; this.held = {}; this.taken = {}; this.coop = coop; this.burnK = burnK; this.quiet = quiet; this.subs = [];
    this.rope = { on: false, len: 9, rest: 9, reach: 11, T: 0, cd: 0 }; this.edel = 0; this._qt = null; this._b = []; this._n = -1; this.pose = new Map();
  }
  on(fn) { this.subs.push(fn); return () => { this.subs = this.subs.filter((f) => f !== fn); }; }
  emit(type, d = {}) { if (!this.quiet) for (const f of this.subs) f(type, d, this); }
  add(v, s = 12, l = 0) { const T = this.terrain; v.reset(s, T.baseH(s) + this.ride(v) + 0.05, l); v.idx = this.vehicles.length; this.vehicles.push(v); return v; }
  ride(v) { let m = 0; for (const w of v.wheels) m = Math.max(m, w.r - w.pos[1]); return m; }
  /** Temps auquel un déclencheur est parti (undefined sinon), et durée écoulée. */
  since(id) { const a = this.fired[id]; return a === undefined ? -1 : Math.max(0, (this._qt === null ? this.t : this._qt) - a); } // _qt = instant demandé par move (sinon la vitesse des plates-formes déclenchées serait nulle)
  fire(id) { if (this.fired[id] === undefined) { this.fired[id] = this.t; this.emit('declenche', { id }); } }
  /* ---------- solides ---------- */
  near(s) { // solides proches, rangés par cases de 12 m
    const all = this.terrain.solids; if (this._n !== all.length) { this._n = all.length; this._b = []; for (const o of all) for (let b = Math.floor(o.range[0] / 12); b <= Math.floor(o.range[1] / 12); b++) (this._b[b + 4] ||= []).push(o); }
    return this._b[Math.floor(s / 12) + 4];
  }
  /** Pose d'un solide à l'instant courant : {s,y,l,R,vs,vy,vl,wx,wy,wz,off} */
  at(o) {
    let P = this.pose.get(o); if (!P) { P = { t: -1, R: new Float64Array(9), a: {}, b: {} }; this.pose.set(o, P); if (!o.move) { P.s = o.s; P.y = o.y; P.l = o.l; P.pitch = o.pitch; P.yaw = o.yaw; P.roll = o.roll; P.vs = P.vy = P.vl = P.wx = P.wy = P.wz = 0; P.off = false; rot(o.yaw, o.pitch, o.roll, P.R); P.t = Infinity; } }
    if (P.t === this.t || P.t === Infinity) return P;
    const h = 1 / 60; this._set(o, P.a, this.t); this._set(o, P.b, this.t - h); const a = P.a, b = P.b, jump = Math.abs(a.s - b.s) + Math.abs(a.y - b.y) > 2.5;
    P.s = a.s; P.y = a.y; P.l = a.l; P.pitch = a.pitch; P.yaw = a.yaw; P.roll = a.roll; P.off = a.off; P.spin = a.spin; const i = jump ? 0 : 1 / h; P.vs = (a.s - b.s) * i; P.vy = (a.y - b.y) * i; P.vl = (a.l - b.l) * i; P.wz = (a.pitch - b.pitch) * i; P.wy = (a.yaw - b.yaw) * i; P.wx = (a.roll - b.roll) * i;
    rot(a.yaw, a.pitch, a.roll, P.R); P.t = this.t; return P;
  }
  _set(o, q, t) { q.s = o.s; q.y = o.y; q.l = o.l; q.pitch = o.pitch; q.yaw = o.yaw; q.roll = o.roll; q.off = false; q.spin = 0; this._qt = t; o.move(t, q, this); this._qt = null; }
  /** Contacts d'une sphère (x,y,z,r) avec le sol, les glissières et les solides. Remplit pool, renvoie le nombre. */
  contacts(x, y, z, r, m, pool) {
    const T = this.terrain, G = T.grid; let n = 0; const rm = r + m;
    // cercle contre polyligne du sol, à l constant (lecture directe de la grille : c'est la boucle la plus chaude du jeu)
    const cj = T.col_(z), j = cj < 0 ? 0 : cj > NC - 2 ? NC - 2 : cj, dl = COLS[j + 1] - COLS[j]; let fv = (z - COLS[j]) / dl; fv = fv < 0 ? 0 : fv > 1 ? 1 : fv;
    const i0 = Math.max(0, Math.floor((x - rm) / DS)), i1 = Math.min(T.baked - 2, Math.floor((x + rm) / DS)); let o = i0 * NC + j, bd = 1e9, bx = 0, by = 0, bi = 0, bu = 0, h0 = G[o] + (G[o + 1] - G[o]) * fv, sx0 = i0 * DS, inside = false, iy = 0, ig = 0;
    for (let i = i0; i <= i1; i++) {
      o += NC; const h1 = G[o] + (G[o + 1] - G[o]) * fv, dy = h1 - h0; let u = ((x - sx0) * DS + (y - h0) * dy) / (DS * DS + dy * dy); u = u < 0 ? 0 : u > 1 ? 1 : u; const qx = x - sx0 - u * DS, qy = y - h0 - u * dy, d = qx * qx + qy * qy;
      if (d < bd) { bd = d; bx = qx; by = qy; bi = i; bu = u; } if (x >= sx0 && x <= sx0 + DS) { iy = h0 + (x - sx0) / DS * dy; if (y < iy) { inside = true; ig = dy / DS; } } h0 = h1; sx0 += DS;
    }
    if (inside || bd < rm * rm) {
      const C = pool[n]; let nx, ny, d; if (inside) { ny = 1 / Math.sqrt(1 + ig * ig); nx = -ig * ny; d = -(iy - y) * ny; } else { d = Math.sqrt(bd) || 1e-6; nx = bx / d; ny = by / d; }
      let xs = (bi + bu) * DS / DS; xs = xs < 0 ? 0 : xs > T.baked - 1.001 ? T.baked - 1.001 : xs; const is = xs | 0, us = xs - is, k0 = is * NC + j, a = G[k0], b = G[k0 + 1], c = G[k0 + NC], e = G[k0 + NC + 1], ga = c - a, gb = b - a, gs = (ga + (e - b - ga) * fv) / DS, gc = (gb + (e - c - gb) * us) / dl, gm = 1 / Math.sqrt(1 + gs * gs + gc * gc);
      const gl = gc * gm / gm * Math.max(ny, 0), k = 1 / Math.sqrt(1 + gl * gl); d *= k;
      if (d < rm) { const S = T.surfaceAt(x, z); C.nx = nx * k; C.ny = ny * k; C.nz = -gl * k; C.d = d; C.vx = C.vy = C.vz = 0; C.mu = S.mu; C.roll = S.roll; C.push = S.push || 0; C.sol = null; C.surf = S; n++; }
    }
    // glissières (rail) et butoir de départ
    const al = Math.abs(z), hw = T.halfW(x); if (al + rm > hw && al < hw + 1.2 && T.isRail(x, z < 0 ? 0 : 1) && y - r < T.height(x, Math.sign(z) * hw * 0.98) + 0.95) { const C = pool[n++]; C.nx = 0; C.ny = 0; C.nz = z < 0 ? 1 : -1; C.d = hw - al; C.vx = C.vy = C.vz = 0; C.mu = 0.2; C.roll = 0; C.push = 0; C.sol = null; C.surf = null; }
    if (x - rm < 2) { const C = pool[n++]; C.nx = 1; C.ny = 0; C.nz = 0; C.d = x - 2; C.vx = C.vy = C.vz = 0; C.mu = 0.2; C.roll = 0; C.push = 0; C.sol = null; C.surf = null; }
    const L = this.near(x); if (L) for (const o of L) {
      if (n >= pool.length) break; if (x + rm < o.range[0] || x - rm > o.range[1]) continue; const P = this.at(o); if (P.off) continue;
      const dx = x - P.s, dy = y - P.y, dz = z - P.l; let nx, ny, nz, d;
      if (o.type === 'box') {
        const R = P.R, a = R[0] * dx + R[3] * dy + R[6] * dz, b = R[1] * dx + R[4] * dy + R[7] * dz, c = R[2] * dx + R[5] * dy + R[8] * dz; if (Math.abs(a) > o.hx + rm || Math.abs(b) > o.hy + rm || Math.abs(c) > o.hz + rm) continue;
        const qa = clamp(a, -o.hx, o.hx), qb = clamp(b, -o.hy, o.hy), qc = clamp(c, -o.hz, o.hz); let ea = a - qa, eb = b - qb, ec = c - qc; d = Math.sqrt(ea * ea + eb * eb + ec * ec);
        if (d > rm) continue; if (d < 1e-6) { const fa = o.hx - Math.abs(a), fb = o.hy - Math.abs(b), fc = o.hz - Math.abs(c); ea = eb = ec = 0; if (fb <= fa && fb <= fc) { eb = Math.sign(b) || 1; d = -fb; } else if (fa <= fc) { ea = Math.sign(a) || 1; d = -fa; } else { ec = Math.sign(c) || 1; d = -fc; } } else { ea /= d; eb /= d; ec /= d; }
        nx = R[0] * ea + R[1] * eb + R[2] * ec; ny = R[3] * ea + R[4] * eb + R[5] * ec; nz = R[6] * ea + R[7] * eb + R[8] * ec;
      } else { // ball / log (capsule selon l)
        const ez = o.type === 'log' ? dz - clamp(dz, -o.hz, o.hz) : dz, L2 = Math.sqrt(dx * dx + dy * dy + ez * ez) || 1e-6; d = L2 - o.r; if (d > rm) continue; nx = dx / L2; ny = dy / L2; nz = ez / L2;
      }
      const C = pool[n++], cx = dx - nx * d, cy = dy - ny * d, cz = dz - nz * d; C.nx = nx; C.ny = ny; C.nz = nz; C.d = d; C.vx = P.vs + P.wy * cz - P.wz * cy; C.vy = P.vy + P.wz * cx - P.wx * cz; C.vz = P.vl + P.wx * cy - P.wy * cx; C.mu = o.mu; C.roll = o.crr; C.push = o.push; C.sol = o; C.surf = null;
    }
    return n;
  }
  bendAccel(s, v) { return this.terrain.at(this.terrain.KP, s) * v * v * 0.7; }
  fieldAt(s, y, l, F, k) { for (const f of this.terrain.fields) if (s >= f.s0 && s <= f.s1) { FO.x = FO.y = FO.z = 0; f.f(this.t, s, y, l, FO, this); F.x += FO.x * k; F.y += FO.y * k; F.z += FO.z * k; } }
  soak(v, dt) { // fluides et fronts mortels
    v.wet = 0; for (const h of this.terrain.hazards) {
      const s0 = typeof h.s0 === 'function' ? h.s0(this.t, this) : h.s0, s1 = typeof h.s1 === 'function' ? h.s1(this.t, this) : h.s1; if (v.p[0] < s0 || v.p[0] > s1) { const K = h._k ||= '_' + h.id; if (v.abData[K]) v.abData[K] = 0; continue; }
      const d = h.depth(this.t, v.p[0], v.p[1] + v.dry, v.p[2], this); const K = h._k ||= '_' + h.id; if (d <= 0) { v.abData[K] = Math.max(0, (v.abData[K] || 0) - dt); continue; }
      v.wet = Math.max(v.wet, d); const k = clamp(d, 0, 1.2), D = Math.exp(-h.drag * k * dt); v.v[0] *= D; v.v[2] *= D; v.v[1] = v.v[1] * D + h.buoy * k * dt; v.w[2] *= D;
      if (h.ko !== null) { v.abData[K] = (v.abData[K] || 0) + dt; if (v.abData[K] > h.ko) this.knock(v, h.why); }
    }
  }
  bump(v, vi, C) { this.emit('choc', { v, vi, nx: C.nx, ny: C.ny, sol: C.sol }); }
  crush(v, C) { if (v.ko) return; const vn = C.vx * C.nx + C.vy * C.ny + C.vz * C.nz; if (vn > 1.1 && (v.ground > 0 || v.body > 0)) this.knock(v, 'ecrase'); }
  knock(v, why) { if (v.ko || v.ghost || v.safe > this.t) return; v.ko = why; v.koT = 0; v.loose = 1; this.emit('ko', { v, why }); }
  /* ---------- pas de temps ---------- */
  step(dt = DT) {
    this.t += dt; for (const v of this.vehicles) { v.step(this, dt); if (Number.isFinite(v.p[0] + v.p[1] + v.p[2] + v.q[3])) v.sain = v.p[0]; else if (!this.quiet) this.revive(v, Math.max(12, (v.sain || 12) - 3), 0, Math.max(v.fuel || 0, 0.2), true); } // filet : un état non fini est remis sur la piste
    const a = this.vehicles[0], b = this.vehicles[1]; if (b) { this.collide(a, b); this.collide(b, a); this.pull(a, b, dt); }
    for (const v of this.vehicles) if (!v.ko) this.touch(v); if (this.tick) this.tick(this, dt);
  }
  touch(v) { // déclencheurs et ramassages
    const T = this.terrain, s = v.p[0], y = v.p[1], l = v.p[2], rem = v.ghost;
    for (const g of T.triggers) { const inn = s > g.s0 && s < g.s1 && l > g.l0 && l < g.l1 && y > g.base + g.y0 && y < g.base + g.y1; if (g.hold) { const h = (this.held[g.id] ||= [0, 0]); h[v.idx] = inn ? 1 : 0; } else if (inn && this.fired[g.id] === undefined && !rem) { this.fire(g.id); g.on && g.on(this, v); } }
    for (const g of T.gates) if (this.fired[g.id] === undefined && Math.abs(s - g.s) < 40 && !rem) { const a = this.held[g.id + 'g'] || [0, 0], b = this.held[g.id + 'd'] || [0, 0], L = a[0] || a[1], R = b[0] || b[1], duo = this.coop && this.vehicles.length > 1 && !this.vehicles.some((x) => x.ko); if (duo ? L && R : L || R) this.fire(g.id); }
    const P = T.pickups; let i = this._pi ?? 0; if (i > P.length) i = 0; while (i > 0 && P[i - 1].s > s - 4) i--; while (i < P.length && P[i].s < s - 4) i++; this._pi = i;
    for (; i < P.length && P[i].s < s + 4; i++) { const p = P[i], bit = p.kind === 'bidon' ? 1 << v.idx : 3; if ((this.taken[p.id] || 0) & bit) continue; const dy = y - T.height(p.s, p.l) - p.dy, ds = s - p.s, dl = l - p.l, R = p.kind === 'bidon' ? 2.5 : 1.9; if (ds * ds + dl * dl + dy * dy < R * R && !rem) this.grab(p, v, bit); }
    if (T.col !== null && s > T.col && !v.top && !rem) { v.top = true; this.emit('col', { v }); }
  }
  grab(p, v, bit) { this.taken[p.id] = (this.taken[p.id] || 0) | bit; if (p.kind === 'bidon') { const low = v.fuel; v.fuel = 1; this.emit('bidon', { v, p, low }); if (this.coop) this.rescue(v, p); } else { this.edel += p.v || 1; this.emit('edel', { v, p }); } }
  /** Coop : le survivant qui atteint un bidon ramène son équipier. */
  rescue(v, p) { const o = this.vehicles[1 - v.idx]; if (o && o.ko && !o.ghost) { this.revive(o, p.s - 5, v.p[2] > 0 ? -2.2 : 2.2, 0.7); } }
  revive(o, s, l, fuel, refuge = false) { const st = o.stat, top = o.top; o.reset(s, this.terrain.height(s, l) + this.ride(o) + 0.4, l); o.stat = st; o.top = top; o.fuel = fuel; o.safe = this.t + 2; this.emit('secours', { v: o, refuge }); }
  /* ---------- collisions véhicule contre véhicule ---------- */
  collide(a, b) { // sphères de a contre boîtes de b
    const dx = a.p[0] - b.p[0], dy = a.p[1] - b.p[1], dz = a.p[2] - b.p[2], q = a.radius + b.radius; if (dx * dx + dy * dy + dz * dz > q * q) return;
    for (const s of a.spheres) this._sb(a, b, a.pt(s.c, A3), s.r, 0.25);
    for (const w of a.wheels) { const c = a.pt(w.pos, A3), k = w.comp - w.sag - a.lift; c[0] += a.R[1] * k; c[1] += a.R[4] * k; c[2] += a.R[7] * k; this._sb(a, b, c, w.r * 0.92, 0.45); }
    if (a.head) this._sb(a, b, a.pt(a.head.c, A3), a.head.r, 0.2);
  }
  _sb(a, b, c, r, mu) {
    const R = b.R, dx = c[0] - b.p[0], dy = c[1] - b.p[1], dz = c[2] - b.p[2], X = R[0] * dx + R[3] * dy + R[6] * dz, Y = R[1] * dx + R[4] * dy + R[7] * dz, Z = R[2] * dx + R[5] * dy + R[8] * dz;
    for (const B of b.boxes) {
      const u = X - B.c[0], v = Y - B.c[1], w = Z - B.c[2], qu = clamp(u, -B.h[0], B.h[0]), qv = clamp(v, -B.h[1], B.h[1]), qw = clamp(w, -B.h[2], B.h[2]); let e = u - qu, f = v - qv, g = w - qw, d = Math.sqrt(e * e + f * f + g * g); if (d >= r) continue;
      if (d < 1e-6) { const fa = B.h[0] - Math.abs(u), fb = B.h[1] - Math.abs(v), fc = B.h[2] - Math.abs(w); e = f = g = 0; if (fc <= fa && fc <= fb) { g = Math.sign(w) || 1; d = -fc; } else if (fb <= fa) { f = Math.sign(v) || 1; d = -fb; } else { e = Math.sign(u) || 1; d = -fa; } } else { e /= d; f /= d; g /= d; }
      const nx = R[0] * e + R[1] * f + R[2] * g, ny = R[3] * e + R[4] * f + R[5] * g, nz = R[6] * e + R[7] * f + R[8] * g, pen = r - d, cx = c[0] - nx * d, cy = c[1] - ny * d, cz = c[2] - nz * d;
      const ax = cx - a.p[0], ay = cy - a.p[1], az = cz - a.p[2], bx = cx - b.p[0], by = cy - b.p[1], bz = cz - b.p[2], V = a.v, w1 = a.w, U = b.v, w2 = b.w;
      const vx = V[0] + w1[1] * az - w1[2] * ay - U[0] - w2[1] * bz + w2[2] * by, vy = V[1] + w1[2] * ax - w1[0] * az - U[1] - w2[2] * bx + w2[0] * bz, vz = V[2] + w1[0] * ay - w1[1] * ax - U[2] - w2[0] * by + w2[1] * bx, vn = vx * nx + vy * ny + vz * nz;
      const T = this.a_im(a, b), k = Math.min(pen, 0.12) * 0.35; if (!a.ghost) { const m = k * T; a.p[0] += nx * m; a.p[1] += ny * m; a.p[2] += nz * m; } if (!b.ghost) { const m = k * (1 - T); b.p[0] -= nx * m; b.p[1] -= ny * m; b.p[2] -= nz * m; }
      if (vn >= 0) continue; const J = -(1 + (vn < -1.2 ? 0.38 : 0)) * vn / (a.invM(nx, ny, nz, ax, ay, az) + b.invM(nx, ny, nz, bx, by, bz)); a.imp(J * nx, J * ny, J * nz, ax, ay, az); b.imp(-J * nx, -J * ny, -J * nz, bx, by, bz);
      let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz; const tl = Math.hypot(tx, ty, tz); if (tl > 0.05) { tx /= tl; ty /= tl; tz /= tl; const Jt = Math.min(mu * J, tl / (a.invM(tx, ty, tz, ax, ay, az) + b.invM(tx, ty, tz, bx, by, bz))); a.imp(-Jt * tx, -Jt * ty, -Jt * tz, ax, ay, az); b.imp(Jt * tx, Jt * ty, Jt * tz, bx, by, bz); }
      if (vn < -1.6) this.emit('contact', { a, b, vi: -vn, s: cx, y: cy, l: cz });
    }
  }
  a_im(a, b) { return a.ghost ? 0 : b.ghost ? 1 : b.m / (a.m + b.m); }
  /* ---------- corde ---------- */
  hooks() { const [a, b] = this.vehicles, f = a.p[0] >= b.p[0]; a.pt(f ? a.hitch.rear : a.hitch.front, A3); b.pt(f ? b.hitch.front : b.hitch.rear, B3); return [A3, B3]; }
  toggleRope() { const r = this.rope; if (r.cd > this.t || this.vehicles.length < 2) return false; const [P, Q] = this.hooks(), d = Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]); if (!r.on && d > r.reach) { this.emit('corde', { on: false, loin: true }); r.cd = this.t + 0.3; return false; } r.on = !r.on; r.len = Math.max(r.rest, Math.min(d, r.reach)); r.cd = this.t + 0.35; this.emit('corde', { on: r.on }); return true; }
  pull(a, b, dt) {
    const r = this.rope; for (const v of [a, b]) { const e = v.input.rope && !v._rp && !v.ghost && !v.ko; v._rp = v.input.rope; if (e) this.toggleRope(); }
    r.T = 0; if (!r.on) return; const [P, Q] = this.hooks(), dx = Q[0] - P[0], dy = Q[1] - P[1], dz = Q[2] - P[2], d = Math.hypot(dx, dy, dz) || 1e-6;
    if (d > r.len + 6) { r.on = false; this.emit('corde', { on: false, casse: true }); return; }
    // le premier de cordée ancré (gaz+frein) treuille ; sinon la corde reprend sa longueur
    const lead = a.p[0] >= b.p[0] ? a : b, park = lead.input.gas > 0.5 && lead.input.brake > 0.5 && lead.ground > 0; r.len = park ? Math.max(4, r.len - 1.5 * dt) : Math.min(r.rest, r.len + 1.2 * dt); r.winch = park;
    const x = d - r.len; if (!a.ko && !b.ko) { const e = clamp((a.fuel - b.fuel) * 0.5, -0.05 * dt, 0.05 * dt); a.fuel -= e; b.fuel += e; } if (x <= 0) return;
    const nx = dx / d, ny = dy / d, nz = dz / d, ax = P[0] - a.p[0], ay = P[1] - a.p[1], az = P[2] - a.p[2], bx = Q[0] - b.p[0], by = Q[1] - b.p[1], bz = Q[2] - b.p[2];
    const va = [a.v[0] + a.w[1] * az - a.w[2] * ay, a.v[1] + a.w[2] * ax - a.w[0] * az, a.v[2] + a.w[0] * ay - a.w[1] * ax], vb = [b.v[0] + b.w[1] * bz - b.w[2] * by, b.v[1] + b.w[2] * bx - b.w[0] * bz, b.v[2] + b.w[0] * by - b.w[1] * bx];
    const vr = (vb[0] - va[0]) * nx + (vb[1] - va[1]) * ny + (vb[2] - va[2]) * nz, M = 1 / (a.im + b.im), k = 95 * M, c = 13 * M, F = clamp(k * x + c * vr, 0, 60 * M + 9000); r.T = F; const J = F * dt; a.imp(nx * J, ny * J, nz * J, ax, ay * 0.4, az * 0.5); b.imp(-nx * J, -ny * J, -nz * J, bx, by * 0.4, bz * 0.5);
    if (F > 2500 && lead.v[0] > 1) lead.stat.tow += lead.v[0] * dt;
  }
  /** Copie légère pour prévoir (bot) : même terrain, véhicules clonés, silencieuse. */
  fork(clones) { const w = new World(this.terrain, { g: this.g, coop: this.coop, burnK: this.burnK, quiet: true }); w.vehicles = clones; w._b = this._b; w._n = this._n; return w; }
  sync(o) { this.t = o.t; this.fired = Object.create(o.fired); this.taken = Object.create(o.taken); this.held = {}; this._pi = o._pi; Object.assign(this.rope, o.rope); this.rope.cd = 1e9; for (let i = 0; i < this.vehicles.length; i++) this.vehicles[i].copy(o.vehicles[i]); return this; }
}
