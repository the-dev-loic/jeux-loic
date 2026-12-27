// Corps rigide 3D complet (position, quaternion) + roues à suspension, dans l'espace piste (x=s, y=altitude, z=l).
// Axes locaux : x avant, y haut, z droite. Le tangage est libre ; cap et roulis sont tenus par un ressort d'assistance.
import { clamp, smooth } from './math.js';

export const G0 = 11;                        // gravité de référence des réglages de suspension
const DEF = {
  mass: 900, size: [2.6, 1, 1.5], cg: 0,     // size sert à l'inertie
  engine: { F: 8000, P: 90e3, vmax: 24, rev: 0.45, brake: 13 }, drag: 0.006,
  susp: { freq: 1.6, damp: 0.55, travel: 0.24 }, steer: { lat: 5, max: 0.45 },
  align: { k: 70, c: 13, kAir: 24, cAir: 5 }, air: { up: 7.5, down: 8.5, damp: 0.7, max: 6.5 },
  tank: 1, burn: 0.031, idle: 0.3, latMu: 0.95, bodyMu: 0.32, bounce: 0.12, headV: 2.2, wind: 1, crr: 0.012,
};
const N = () => ({ nx: 0, ny: 1, nz: 0, d: 0, vx: 0, vy: 0, vz: 0, mu: 1, roll: 0, push: 0, sol: null, surf: null });
const POOL = Array.from({ length: 12 }, N);
const F3 = { x: 0, y: 0, z: 0 };

export class Vehicle {
  constructor(def, up = {}) {
    const sp = def.spec; this.def = def; this.id = def.id;
    const S = this.spec = { ...DEF, ...sp, engine: { ...DEF.engine, ...sp.engine }, susp: { ...DEF.susp, ...sp.susp }, steer: { ...DEF.steer, ...sp.steer }, align: { ...DEF.align, ...sp.align }, air: { ...DEF.air, ...sp.air } };
    // améliorations du garage (niveaux 0-5)
    const { moteur = 0, pneus = 0, suspension = 0, reservoir = 0 } = up;
    S.engine.F *= 1 + 0.05 * moteur; S.engine.P *= 1 + 0.07 * moteur; S.engine.vmax *= 1 + 0.025 * moteur;
    this.muK = 1 + 0.035 * pneus; S.susp.damp *= 1 + 0.05 * suspension; S.susp.travel *= 1 + 0.06 * suspension; S.headV *= 1 + 0.12 * suspension; S.burn /= 1 + 0.07 * reservoir;
    const [L, H, Wd] = S.size, m = S.mass; this.m = m; this.im = 1 / m;
    this.iI = [12 / (m * (H * H + Wd * Wd)), 12 / (m * (L * L + Wd * Wd)), 12 / (m * (L * L + H * H))].map((v) => v / (S.inertia || 1));
    // roues : pos = moyeu à l'équilibre statique, repère du centre de masse
    const W = this.wheels = S.wheels.map((w) => ({ r: 0.45, w: 0.28, drive: 1, brake: 1, mu: 1, steer: 0, freq: S.susp.freq, damp: S.susp.damp, travel: S.susp.travel, mass: m * 0.045, ...w }));
    let n = W.length, sx = 0, sxx = 0; for (const w of W) { sx += w.pos[0]; sxx += w.pos[0] ** 2; } // charges statiques (norme minimale)
    const det = n * sxx - sx * sx || 1, a = m * sxx / det, b = -m * sx / det; let td = 0, tb = 0;
    for (const w of W) { w.load = Math.max((a + b * w.pos[0]), m * 0.04); td += w.drive; tb += w.brake; }
    for (const w of W) {
      const o = 2 * Math.PI * w.freq; w.k = w.load * o * o; w.c = 2 * w.damp * w.load * o; w.sag = G0 / (o * o); w.max = w.sag + w.travel; w.iI = 1 / (0.5 * w.mass * w.r * w.r * (w.inertia || 1)); w.dShare = w.drive / (td || 1); w.bShare = w.brake / (tb || 1);
    }
    this.spheres = S.spheres; this.boxes = S.boxes; this.head = S.head; this.hitch = S.hitch || { front: [L / 2, 0, 0], rear: [-L / 2, 0, 0] };
    this.radius = Math.max(L, 2.2) * 0.5 + 0.9;
    this.dry = Math.max(0, 0.88 - Math.max(...W.map((w) => w.r - w.pos[1]))); // un châssis bas n'est pas noyé plus tôt que les autres
    this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.R = new Float64Array(9);
    this.ghost = false; this.reset(12, 0, 0);
  }
  reset(s, y, l) {
    const p = this.p; p[0] = s; p[1] = y; p[2] = l; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.w = [0, 0, 0];
    for (const w of this.wheels) { w.comp = w.sag; w.om = 0; w.ang = 0; w.N = 0; w.slip = 0; w.on = false; w.cy = 0; w.surf = null; }
    this.fuel = 1; this.thr = 0; this.ko = null; this.koT = 0; this.flipT = 0; this.stopT = 0; this.airT = 0; this.whT = 0; this.rot = 0; this.loose = 0; this.ground = 0; this.body = 0; this.wet = 0;
    this.abT = 0; this.abOn = 0; this.abHold = false; this.abData = {}; this.boost = 1; this.grip = 1; this.lift = 0; this.revT = 0; this.blk = 0; this.blkL = 0;
    this.input = { gas: 0, brake: 0, steer: 0, ability: 0, rope: 0 }; this.stat = { max: s, air: 0, flips: 0, tow: 0, top: 0, wheelie: 0 }; this.rotM();
  }
  /** Copie d'état légère pour les simulations du bot. */
  copy(o) {
    for (let i = 0; i < 3; i++) { this.p[i] = o.p[i]; this.v[i] = o.v[i]; this.w[i] = o.w[i]; this.q[i] = o.q[i]; } this.q[3] = o.q[3];
    for (let i = 0; i < 9; i++) this.R[i] = o.R[i];
    for (let i = 0; i < this.wheels.length; i++) { const a = this.wheels[i], b = o.wheels[i]; a.comp = b.comp; a.om = b.om; a.ang = b.ang; a.on = b.on; a.N = b.N; }
    this.fuel = o.fuel; this.thr = o.thr; this.ko = o.ko; this.koT = o.koT; this.flipT = o.flipT; this.stopT = o.stopT; this.airT = o.airT; this.whT = o.whT; this.rot = o.rot; this.loose = o.loose; this.ground = o.ground; this.body = o.body; this.wet = o.wet; this.abT = o.abT; this.abOn = o.abOn; this.abHold = o.abHold; this.boost = o.boost; this.grip = o.grip; this.lift = o.lift; this.revT = o.revT; this.blk = o.blk; this.blkL = o.blkL; this.safe = o.safe;
    this.abData = { ...o.abData }; const a = this.stat, b = o.stat; a.max = b.max; a.air = b.air; a.flips = b.flips; a.tow = b.tow; a.top = b.top; a.wheelie = b.wheelie; return this;
  }
  rotM() {
    const q = this.q, x = q[0], y = q[1], z = q[2], w = q[3], R = this.R;
    R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y);
    R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x);
    R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y);
  }
  get pitch() { return Math.atan2(this.R[3], this.R[0]); }       // cabré (+) / piqué (−)
  get speed() { return this.v[0] * this.R[0] + this.v[1] * this.R[3] + this.v[2] * this.R[6]; }
  /** Point local → monde piste */
  pt(l, o = [0, 0, 0]) { const R = this.R, p = this.p; o[0] = p[0] + R[0] * l[0] + R[1] * l[1] + R[2] * l[2]; o[1] = p[1] + R[3] * l[0] + R[4] * l[1] + R[5] * l[2]; o[2] = p[2] + R[6] * l[0] + R[7] * l[1] + R[8] * l[2]; return o; }
  imp(jx, jy, jz, rx, ry, rz) { // impulsion au point p+r
    if (this.ghost) return; const v = this.v, im = this.im; v[0] += jx * im; v[1] += jy * im; v[2] += jz * im;
    this.spinImp(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
  }
  spinImp(tx, ty, tz) { const R = this.R, I = this.iI, w = this.w, a = (R[0] * tx + R[3] * ty + R[6] * tz) * I[0], b = (R[1] * tx + R[4] * ty + R[7] * tz) * I[1], c = (R[2] * tx + R[5] * ty + R[8] * tz) * I[2]; w[0] += R[0] * a + R[1] * b + R[2] * c; w[1] += R[3] * a + R[4] * b + R[5] * c; w[2] += R[6] * a + R[7] * b + R[8] * c; }
  invM(nx, ny, nz, rx, ry, rz) { // inverse de la masse effective selon n au point r
    const tx = ry * nz - rz * ny, ty = rz * nx - rx * nz, tz = rx * ny - ry * nx, R = this.R, I = this.iI, a = R[0] * tx + R[3] * ty + R[6] * tz, b = R[1] * tx + R[4] * ty + R[7] * tz, c = R[2] * tx + R[5] * ty + R[8] * tz;
    return this.im + a * a * I[0] + b * b * I[1] + c * c * I[2];
  }
  /** Contact rigide avec un support immobile/cinématique. Renvoie la vitesse d'impact. */
  hit(C, rx, ry, rz, mu, e, dt, pen) {
    const v = this.v, w = this.w, vx = v[0] + w[1] * rz - w[2] * ry - C.vx, vy = v[1] + w[2] * rx - w[0] * rz - C.vy, vz = v[2] + w[0] * ry - w[1] * rx - C.vz;
    const vn = vx * C.nx + vy * C.ny + vz * C.nz, bias = Math.min(pen * 0.18 / dt, 2.2);
    let J = 0; if (vn < bias) { J = ((vn < -1 ? -e * vn : 0) + Math.max(bias, 0) - vn) / this.invM(C.nx, C.ny, C.nz, rx, ry, rz); this.imp(J * C.nx, J * C.ny, J * C.nz, rx, ry, rz); }
    if (J > 0) { let tx = vx - vn * C.nx, ty = vy - vn * C.ny, tz = vz - vn * C.nz; const tl = Math.hypot(tx, ty, tz); if (tl > 0.02) { tx /= tl; ty /= tl; tz /= tl; const Jt = Math.min(tl / this.invM(tx, ty, tz, rx, ry, rz), mu * J); this.imp(-Jt * tx, -Jt * ty, -Jt * tz, rx, ry, rz); } }
    return Math.max(0, -vn);
  }
  step(W, dt) {
    const S = this.spec, E = S.engine, inp = this.input, R = this.R, p = this.p, v = this.v, w = this.w, T = W.terrain;
    if (this.ghost) { this.integrate(dt); return; }
    const alive = !this.ko, dry = this.fuel <= 0, gas = alive && !dry ? inp.gas : 0, brake = alive ? inp.brake : 0.25, park = gas > 0.5 && brake > 0.5;
    this.boost = 1; this.grip = 1;
    const ab = this.def.ability; if (ab) this.ability(W, ab, alive && !dry ? inp.ability : 0, dt);
    this.thr += clamp((park ? 0 : gas) - this.thr, -9 * dt, 7 * dt);
    // gravité, champs, virage (force centrifuge en repère piste), traînée
    F3.x = 0; F3.y = -W.g; F3.z = -W.bendAccel(p[0], v[0]); W.fieldAt(p[0], p[1], p[2], F3, S.wind);
    v[0] += F3.x * dt; v[1] += F3.y * dt; v[2] += F3.z * dt;
    const sp = Math.hypot(v[0], v[1], v[2]), dr = S.drag * sp * dt; v[0] -= v[0] * dr; v[1] -= v[1] * dr * 0.4; v[2] -= v[2] * dr;
    W.soak(this, dt);
    // roues
    const ux = R[1], uy = R[4], uz = R[7], zx = R[2], zy = R[5], zz = R[8]; let on = 0, anx = 0, any = 0, anz = 0; const fwdV = this.speed;
    if (brake <= 0 || park || fwdV > 1) this.revT = 0; else if (Math.abs(fwdV) < 0.7) this.revT += dt; const rev = this.revT > 0.35 && fwdV < 0.7; // le frein arrête d'abord, et ne recule que si on insiste
    const crab = alive && this.thr > 0.2 ? (inp.steer || (this.blk > 0.7 ? this.blkL : 0)) * 1.9 * clamp(1 - Math.abs(fwdV) / 3, 0, 1) : 0; // presque à l'arrêt, braquer dégage de côté
    this.blk = this.thr > 0.5 && Math.abs(fwdV) < 0.6 && this.blk > 0 ? this.blk + dt : 0; // nez contre un solide plus de 0,7 s : on glisse tout seul du côté libre
    for (const q of this.wheels) {
      const L = q.pos, sg = q.sag + this.lift; let hx = p[0] + R[0] * L[0] + R[1] * L[1] + R[2] * L[2] - ux * sg, hy = p[1] + R[3] * L[0] + R[4] * L[1] + R[5] * L[2] - uy * sg, hz = p[2] + R[6] * L[0] + R[7] * L[1] + R[8] * L[2] - uz * sg;
      const cx = hx + ux * q.comp, cy = hy + uy * q.comp, cz = hz + uz * q.comp;
      const nC = W.contacts(cx, cy, cz, q.r, 0.05, POOL); let best = null, bc = -1e9, over = 0;
      for (let i = 0; i < nC; i++) { const C = POOL[i], cu = C.nx * ux + C.ny * uy + C.nz * uz; if (cu > 0.32) { const c = (q.r - C.d) / cu; if (c > bc) { bc = c; best = C; } } else if (C.d < q.r) { const rx = cx - C.nx * C.d - p[0], ry = cy - C.ny * C.d - p[1], rz = cz - C.nz * C.d - p[2]; const vi = this.hit(C, rx, ry, rz, 0.55, 0.1, dt, q.r - C.d); if (vi > 2.5) W.bump(this, vi, C); if (C.sol) this.nose(W, C); if (C.sol && C.sol.crush) W.crush(this, C); } }
      // moteur / freins
      const vw = q.om * q.r; let F = 0;
      if (this.thr > 0) F = Math.min(E.F, E.P / Math.max(Math.abs(vw), 1)) * this.thr * this.boost * q.dShare * clamp((E.vmax * (this.boost > 1 ? 1.35 : 1) - vw) / (0.14 * E.vmax), 0, 1);
      if (rev && !dry) F = -E.F * E.rev * q.dShare * clamp((7 + vw) / 2, 0, 1);
      q.om += F * q.r * q.iI * dt; let lock = 0;       // lock = impulsion max que le frein peut tenir, roue bloquée
      if (park) { q.om = 0; lock = 1e9; } else if (brake > 0 && !rev) { const Fb = E.brake * this.m * q.bShare * brake * dt, B = Fb * q.r * q.iI; if (Math.abs(q.om) <= B) { q.om = 0; lock = Fb; } else q.om -= Math.sign(q.om) * B; }
      let nc = best ? q.comp + Math.max(bc, -4.5 * dt) : q.comp - 4.5 * dt; q.on = false; q.N = 0; q.surf = null;
      if (best && nc > 0) {
        const C = best, cu = C.nx * ux + C.ny * uy + C.nz * uz; if (nc > q.max) { over = nc - q.max; nc = q.max; }
        const k = nc - q.comp, rx = cx + ux * k - C.nx * q.r - p[0], ry = cy + uy * k - C.ny * q.r - p[1], rz = cz + uz * k - C.nz * q.r - p[2];
        let vx = v[0] + w[1] * rz - w[2] * ry - C.vx, vy = v[1] + w[2] * rx - w[0] * rz - C.vy, vz = v[2] + w[0] * ry - w[1] * rx - C.vz; const vn = vx * C.nx + vy * C.ny + vz * C.nz;
        let Nf = q.k * nc - q.c * (vn > 0 ? 1.25 : 0.8) * vn / cu; Nf = clamp(Nf, 0, q.load * 110);
        if (over > 0) { const bias = Math.min(over * 0.2 / dt, 3); if (vn < bias) { const J = (bias - vn) / this.invM(C.nx, C.ny, C.nz, rx, ry, rz); this.imp(J * C.nx, J * C.ny, J * C.nz, rx, ry, rz); if (-vn > 4) W.bump(this, -vn, C); } }
        this.imp(Nf * C.nx * dt, Nf * C.ny * dt, Nf * C.nz * dt, rx, ry, rz); q.N = Nf; q.on = true; q.surf = C.surf; q.sol = C.sol; on++; anx += C.nx * Nf; any += C.ny * Nf; anz += C.nz * Nf;
        // axes de glisse : f = n × droite, t = f × n
        let fx = C.ny * zz - C.nz * zy, fy = C.nz * zx - C.nx * zz, fz = C.nx * zy - C.ny * zx; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
        const tx = fy * C.nz - fz * C.ny, ty = fz * C.nx - fx * C.nz, tz = fx * C.ny - fy * C.nx;
        vx = v[0] + w[1] * rz - w[2] * ry - C.vx - C.push * fx; vy = v[1] + w[2] * rx - w[0] * rz - C.vy - C.push * fy; vz = v[2] + w[0] * ry - w[1] * rx - C.vz - C.push * fz;
        const rr = (C.roll + S.crr) * Nf * q.r * q.iI * dt; q.om = q.om > 0 ? Math.max(0, q.om - rr) : Math.min(0, q.om + rr);
        const lim = C.mu * q.mu * this.muK * this.grip * Nf * dt, slip = q.om * q.r - (vx * fx + vy * fy + vz * fz), iMf = this.invM(fx, fy, fz, rx, ry, rz);
        const J = lock ? clamp(slip / iMf * 0.7, -Math.min(lim, lock), Math.min(lim, lock)) : clamp(slip / (iMf + q.r * q.r * q.iI), -lim, lim); this.imp(J * fx, J * fy, J * fz, rx, ry, rz); if (!lock) q.om -= J * q.r * q.iI; q.slip = slip;
        const lm = Math.sqrt(Math.max(0, lim * lim - J * J)) * S.latMu, vl = vx * tx + vy * ty + vz * tz - crab, Jl = clamp(-vl / this.invM(tx, ty, tz, rx, ry, rz) * 0.6, -lm, lm); this.imp(Jl * tx, Jl * ty, Jl * tz, rx, ry, rz);
        if (C.sol && C.sol.crush) W.crush(this, C);
      } else q.slip = 0;
      q.comp = clamp(nc, 0, q.max); q.ang += q.om * dt;
    }
    this.ground = on;
    // châssis
    this.body = Math.max(0, this.body - dt);
    for (const b of this.spheres) {
      const L = b.c, cx = p[0] + R[0] * L[0] + R[1] * L[1] + R[2] * L[2], cy = p[1] + R[3] * L[0] + R[4] * L[1] + R[5] * L[2], cz = p[2] + R[6] * L[0] + R[7] * L[1] + R[8] * L[2], nC = W.contacts(cx, cy, cz, b.r, 0, POOL);
      for (let i = 0; i < nC; i++) { const C = POOL[i]; if (C.d >= b.r) continue; const vi = this.hit(C, cx - C.nx * C.d - p[0], cy - C.ny * C.d - p[1], cz - C.nz * C.d - p[2], S.bodyMu, S.bounce, dt, b.r - C.d); this.body = 0.12; if (vi > 2) W.bump(this, vi, C); if (C.sol) this.nose(W, C); if (C.sol && C.sol.crush) W.crush(this, C); }
    }
    if (this.head && alive) {
      const L = this.head.c, cx = p[0] + R[0] * L[0] + R[1] * L[1] + R[2] * L[2], cy = p[1] + R[3] * L[0] + R[4] * L[1] + R[5] * L[2], cz = p[2] + R[6] * L[0] + R[7] * L[1] + R[8] * L[2], nC = W.contacts(cx, cy, cz, this.head.r, 0, POOL);
      for (let i = 0; i < nC; i++) { const C = POOL[i]; if (C.d >= this.head.r) continue; const vi = this.hit(C, cx - C.nx * C.d - p[0], cy - C.ny * C.d - p[1], cz - C.nz * C.d - p[2], 0.3, 0.05, dt, this.head.r - C.d); this.body = 0.12; if (vi > S.headV) W.knock(this, C.sol && C.sol.crush ? 'ecrase' : 'tete'); }
    }
    // assistance de cap/roulis : aligne l'axe latéral, laisse le tangage libre
    const st = alive ? inp.steer : 0, dir = v[0] < -0.8 ? -1 : 1, psi = dir * st * Math.min(S.steer.max, Math.atan2(S.steer.lat, Math.max(Math.abs(v[0]), 3.5)));
    let gx = -Math.sin(psi), gy = 0, gz = Math.cos(psi); if (on) { const m = Math.hypot(anx, any, anz) || 1; anx /= m; any /= m; anz /= m; const d = gx * anx + gz * anz; gx -= d * anx; gy -= d * any; gz -= d * anz; const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; }
    const zxn = R[2], zyn = R[5], zzn = R[8], ex = zyn * gz - zzn * gy, ey = zzn * gx - zxn * gz, ez = zxn * gy - zyn * gx, wr = w[0] * zxn + w[1] * zyn + w[2] * zzn, lo = 1 - clamp(this.loose, 0, 1), k = (on ? S.align.k : S.align.kAir) * lo * dt, c = Math.min((on ? S.align.c : S.align.cAir) * lo * dt, 0.6);
    w[0] += ex * k - (w[0] - wr * zxn) * c; w[1] += ey * k - (w[1] - wr * zyn) * c; w[2] += ez * k - (w[2] - wr * zzn) * c; this.loose = Math.max(0, this.loose - dt * 0.8);
    // contrôle du tangage en l'air
    if (!on) { let a = S.air.up * gas - S.air.down * (alive ? brake : 0) - S.air.damp * wr; if ((wr > S.air.max && a > 0) || (wr < -S.air.max && a < 0)) a = 0; a *= dt * (this.body > 0 ? 0.75 : 1); w[0] += zxn * a; w[1] += zyn * a; w[2] += zzn * a; }
    // carburant
    if (alive && !dry) { this.fuel -= S.burn / S.tank * (S.idle + (1 - S.idle) * Math.max(this.thr, rev ? 0.6 : 0)) * (this.boost > 1 ? 1.6 : 1) * W.burnK * dt; if (this.fuel <= 0) { this.fuel = 0; W.emit('sec', { v: this }); } }
    this.integrate(dt); this.track(W, dt, on, wr);
  }
  nose(W, C) { if (C.nx > -0.6 || this.blk > 0) return; const l = W.at(C.sol).l; this.blk = 1e-3; this.blkL = Math.sign(this.p[2] - l) || (l > 0 ? -1 : 1); }
  ability(W, ab, press, dt) {
    if (this.abT > 0) this.abT = Math.max(0, this.abT - dt);
    if (press && !this.abHold && this.abT <= 0 && this.abOn <= 0 && (!ab.can || ab.can(this, W))) { this.abOn = ab.time || dt; this.abT = (ab.cooldown || 4) + (ab.time || 0); ab.start && ab.start(this, W); W.emit('atout', { v: this }); }
    this.abHold = !!press;
    if (this.abOn > 0) { ab.tick && ab.tick(this, W, dt); this.abOn -= dt; if (this.abOn <= 0) { this.abOn = 0; ab.end && ab.end(this, W); } }
    ab.always && ab.always(this, W, dt);
  }
  integrate(dt) {
    const p = this.p, v = this.v, w = this.w, q = this.q; const ws = Math.hypot(w[0], w[1], w[2]); if (ws > 14) { const k = 14 / ws; w[0] *= k; w[1] *= k; w[2] *= k; }
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    const x = q[0], y = q[1], z = q[2], s = q[3], h = dt / 2, a = w[0] * h, b = w[1] * h, c = w[2] * h; q[0] = x + a * s + b * z - c * y; q[1] = y + b * s + c * x - a * z; q[2] = z + c * s + a * y - b * x; q[3] = s - a * x - b * y - c * z;
    const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; this.rotM();
  }
  /** Figures, temps en l'air, KO lents. */
  track(W, dt, on, wr) {
    const st = this.stat, p = this.p; if (p[0] > st.max) st.max = p[0]; const sp = Math.hypot(this.v[0], this.v[1]); if (sp > st.top) st.top = sp; if (this.ko) { this.koT += dt; return; }
    if (!on && this.body <= 0) { this.airT += dt; this.rot += wr * dt; if (Math.abs(this.rot) > 5.2) { const d = Math.sign(this.rot); this.rot -= d * 6.283; st.flips++; W.emit('tonneau', { v: this, dir: d }); } } else { if (this.airT > 0.55 && on) { st.air += this.airT; W.emit('vol', { v: this, t: this.airT }); } this.airT = 0; if (on) this.rot = 0; }
    const f = this.wheels; let fr = false, re = false; for (let i = 0; i < f.length; i++) if (f[i].on) { if (f[i].pos[0] > 0) fr = true; else if (f[i].pos[0] < 0) re = true; } if (!(f[0].pos[0] > 0)) fr = false;
    if (re && !fr && this.v[0] > 2) { this.whT += dt; } else { if (this.whT > 0.9) { st.wheelie += this.whT; W.emit('cabre', { v: this, t: this.whT }); } this.whT = 0; }
    const up = this.R[4]; if (up < 0.15 && this.body > 0 && sp < 2.5) { this.flipT += dt; if (this.flipT > 2.2) W.knock(this, 'retourne'); } else this.flipT = Math.max(0, this.flipT - dt);
    if (this.fuel <= 0 && sp < 0.6) { this.stopT += dt; if (this.stopT > 2.5) W.knock(this, 'panne'); } else this.stopT = 0;
    if (p[1] < W.terrain.baseH(p[0]) - 13) W.knock(this, 'chute');
  }
}
