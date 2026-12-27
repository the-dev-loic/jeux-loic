// Bourdon : side-car des talus. Moto rayée, ventrue, tenue debout par un panier d'osier et par Pomme, crapaud-lest qui saute d'un bout à l'autre.
import { clamp, damp, hash, wrapPi } from '../core/math.js';

const TAU = Math.PI * 2, SOL = -0.8, ZM = -0.46, AV = 1.2, AR = -0.82, XP = -0.24, RF = 0.45, RR = 0.48, RP = 0.38;
// demi-voie du panier : calculée pour que les trois ressorts s'équilibrent en roulis (voir la répartition des charges du moteur physique)
const ZP = (() => { const X = [AV, AR, XP], sx = X[0] + X[1] + X[2], sxx = X.reduce((s, x) => s + x * x, 0), d = 3 * sxx - sx * sx, L = X.map((x) => (sxx - sx * x) / d); return -ZM * (L[0] + L[1]) / L[2]; })();
const C = { nuit: '#2c2140', pneu: '#30263f', acier: '#d9d3e6', fer: '#6b6084', creme: '#fff0d2', cuir: '#8a4a30', laiton: '#ffb638', osier: '#dba058', osier2: '#b9773c', blouson: '#51406f', face: '#f2d3a4', piquant: '#6a4338', pointe: '#ffe6b8', truffe: '#2f1d35', verre: '#ffffff', gueule: '#8d2740', langue: '#f58a80', peau: '#8fb34c', verrue: '#66893a', ventre: '#eee6a4', oeil: '#ffcb45' };

/* ---------- modelage ---------- */
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Peau tendue entre des anneaux de points, retournée seule si besoin. bouts : 1 = ferme le premier anneau, 2 = le dernier. */
function skin(T, rings, bouts = 3) {
  const n = rings[0].length, p = rings.flat(2), tri = []; let vol = 0;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; tri.push([a, a + n, b, 3], [b, a + n, b + n, 3]); }
  [rings[0], rings.at(-1)].forEach((r, e) => { const o = p.length / 3; p.push(...r.flat()); for (let j = 1; j < n - 1; j++) tri.push([o, o + j + e, o + j + 1 - e, e + 1]); });
  for (const t of tri) { const [a, b, c] = t.map((k) => p.slice(k * 3, k * 3 + 3)), q = cross(b, c); vol += a[0] * q[0] + a[1] * q[1] + a[2] * q[2]; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(tri.filter((t) => t[3] === 3 || t[3] & bouts).flatMap(([a, b, c]) => (vol < 0 ? [b, a, c] : [a, b, c]))); g.computeVertexNormals(); return g;
}
/** Boudin le long de points [x, y, z, rayon] : membres, fourche, cintre, jonc du panier. */
function hose(T, pts, seg, bouts) {
  let N = null; return skin(T, pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); if (!N) N = Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]; const d = N[0] * t[0] + N[1] * t[1] + N[2] * t[2]; N = norm(N.map((x, k) => x - d * t[k])); const B = cross(t, N); return Array.from({ length: seg }, (_, j) => { const u = j / seg * TAU, c = Math.cos(u) * p[3], s = Math.sin(u) * p[3]; return [0, 1, 2].map((k) => p[k] + N[k] * c + B[k] * s); }); }), bouts);
}
/** Marionnette : un os par pièce mobile, tout modelé en place, un seul maillage donc un seul appel de dessin. */
function puppet(kit) {
  const T = kit.THREE, root = new T.Group(), os = [], inv = [], A = { position: [], normal: [], color: [] }, I = [], W = [];
  return {
    root, os(at, dad) { const b = new T.Bone(); b.at = at; b.position.fromArray(dad ? at.map((x, i) => x - dad.at[i]) : at); b.rest = b.position.clone(); (dad || root).add(b); b.n = os.push(b) - 1; inv.push(new T.Matrix4().makeTranslation(-at[0], -at[1], -at[2])); return b; },
    /** Colle à l'os a les formes de fn(sculpteur) ; avec un second os c, les étire de a vers c selon w(x, y, z) ∈ [0, 1]. */
    on(a, fn, c = a, w = () => 0) { const s = kit.sculpt(); s.T = T; fn(s); const g = s.geometry().attributes, P = g.position; for (const k in A) A[k].push(g[k].array); for (let i = 0; i < P.count; i++) { const u = clamp(w(P.getX(i), P.getY(i), P.getZ(i)), 0, 1); I.push(a.n, c.n, 0, 0); W.push(1 - u, u, 0, 0); } },
    mesh() {
      const g = new T.BufferGeometry(); for (const k in A) { const f = new Float32Array(A[k].reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of A[k]) { f.set(x, o); o += x.length; } g.setAttribute(k, new T.BufferAttribute(f, 3)); }
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(W, 4)); const m = new T.SkinnedMesh(g, kit.mat('#fff', { vertex: true, os: 1 })), sk = new T.Skeleton(os, inv); m.bind(sk, new T.Matrix4()); g.addEventListener('dispose', () => sk.dispose()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m);
    },
  };
}
const O = [0, 0, 0], peau = (b, rings, col, bouts = 3, o = { smooth: true }) => b.geo(skin(b.T, rings, bouts), O, col, o), boudin = (b, pts, col, seg = 5, bouts = 0, o = { smooth: true }) => b.geo(hose(b.T, pts, seg, bouts), O, col, o);
/** Boule lisse étirée ; t0, t1 = calotte partielle, penchée de cap vers l'avant. */
const boule = (b, r, pos, col, scale = [1, 1, 1], n = 8, m = 5, { t0 = 0, t1 = Math.PI, cap = 0 } = {}) => b.geo(new b.T.SphereGeometry(r, n, m, 0, TAU, t0, t1 - t0).rotateZ(-cap), pos, col, { smooth: true, scale });
const rond = (b, r, pos, col, seg = 8, rot = [0, Math.PI / 2, 0], a = 0, l = TAU) => b.geo(new b.T.CircleGeometry(r, seg, a, l), pos, col, { rot });
/** Reteinte la dernière forme, triangle par triangle : f(x, y, z du centre, n° du triangle) → couleur ou rien. */
const teinte = (b, f) => { const { p, c } = b.parts.at(-1), k = new b.T.Color(); for (let i = 0; i < p.length; i += 9) { const q = f(...[0, 1, 2].map((j) => (p[i + j] + p[i + 3 + j] + p[i + 6 + j]) / 3), i / 9); if (q) { k.set(q); for (let j = 0; j < 9; j += 3) c.set([k.r, k.g, k.b], i + j); } } };
/** Garde-boue bombé autour d'un moyeu, de l'angle a0 à a1. */
const arche = (T, [x, y, z], r, w, a0, a1, n = 6) => skin(T, Array.from({ length: n + 1 }, (_, i) => { const u = i / n, a = a0 + (a1 - a0) * u, c = Math.cos(a), s = Math.sin(a), k = 1 - 0.45 * Math.abs(u * 2 - 1) ** 3; return [[r + 0.055, -w * 0.5 * k], [r + 0.055, w * 0.5 * k], [r - 0.01, w * k], [r + 0.012, 0], [r - 0.01, -w * k]].map(([q, l]) => [x + c * q, y + s * q, z + l]); }));
/** Piquant de hérisson : brun, pointe claire. */
const pic = (b, p, dir, L, r) => { const d = norm(dir), u = norm(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0])), w = cross(d, u), pt = (h, k, a) => [0, 1, 2].map((i) => p[i] + d[i] * h * L + (u[i] * Math.cos(a) + w[i] * Math.sin(a)) * r * k), v = []; for (let j = 0; j < 3; j++) { const a = j / 3 * TAU, c = a + TAU / 3, A = pt(0, 1, a), B = pt(0, 1, c), D = pt(0.6, 0.64, a), E = pt(0.6, 0.64, c); v.push(A, B, D, B, E, D, D, E, pt(1, 0, 0)); } const g = new b.T.BufferGeometry(); g.setAttribute('position', new b.T.Float32BufferAttribute(v.flat(), 3)); b.geo(g, O, C.piquant); teinte(b, (x, y, z, i) => (i % 3 === 2 ? C.pointe : 0)); };
/** Roue ballon à six pétales, moyeu alvéole. */
function roue(kit, r, w, main, acc, seul) {
  const b = kit.sculpt(), T = b.T = kit.THREE, h = w / 2, R = r * 0.62;
  b.lathe([[R, -h * 0.85], [r * 0.82, -h], [r * 0.99, -h * 0.5], [r * 0.99, h * 0.5], [r * 0.82, h], [R, h * 0.85]], O, C.pneu, { axis: 'z', seg: 12, smooth: true });
  for (let i = 0; i < 8; i++) b.at(O, [0, 0, i / 8 * TAU], () => b.at([0, 0, (i % 2 - 0.5) * h * 0.7], null, () => b.geo(skin(T, [[0.84, 0.11, 1], [1.05, 0.075, 0.75]].map(([d, x, z]) => [[d * r, -x * r, -h * 0.62 * z], [d * r, x * r, -h * 0.62 * z], [d * r, x * r, h * 0.62 * z], [d * r, -x * r, h * 0.62 * z]]), 2), O, C.nuit)));
  for (const k of [0, Math.PI]) b.at(O, [0, k, 0], () => { const z = h * 0.62, face = [0, 0, 0]; if (k && seul) return rond(b, R * 1.03, [0, 0, h * 0.84], main, 11, face); b.lathe([[R * 1.05, h * 0.86], [R * 0.82, h * 0.9]], O, main, { axis: 'z', seg: 11 }); rond(b, R * 0.9, [0, 0, z], C.nuit, 8, face); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.at(O, [0, 0, a], () => b.geo(new T.PlaneGeometry(R * 0.38, R * 0.38).rotateZ(Math.PI / 4), [R * 0.52, 0, z + 0.008], C.creme, { scale: [1.35, 0.85, 1] })); } b.cyl(R * 0.27, R * 0.18, h * 0.4, [0, 0, z + h * 0.18], acc, { axis: 'z', seg: 6, open: true }); rond(b, R * 0.18, [0, 0, z + h * 0.38], acc, 6, face); });
  return b.mesh();
}
// Fuselage : [x, haut, bas, demi-largeur, rondeur] ; croupe en abdomen, au-dessus de la roue arrière
const COQUE = [[-1.4, 0.2, 0.08, 0.05, 2], [-1.3, 0.32, 0.03, 0.17, 2], [-1.16, 0.41, 0, 0.26, 2], [-0.98, 0.49, -0.03, 0.33, 2.1], [-0.8, 0.52, -0.07, 0.36, 2.2], [-0.62, 0.48, -0.16, 0.365, 2.3], [-0.42, 0.36, -0.28, 0.35, 2.4], [-0.16, 0.31, -0.35, 0.345, 2.5], [0.08, 0.46, -0.35, 0.375, 2.4], [0.3, 0.61, -0.28, 0.39, 2.2], [0.5, 0.62, -0.14, 0.35, 2.1], [0.66, 0.54, 0.02, 0.26, 2], [0.78, 0.42, 0.18, 0.12, 2]];
const ovale = ([x, h, b, w, e], n = 12) => Array.from({ length: n }, (_, j) => { const u = j / n * TAU, c = Math.cos(u), s = Math.sin(u), k = 2 / e; return [x, (h + b) / 2 + (h - b) / 2 * Math.sign(s) * Math.abs(s) ** k, ZM + w * Math.sign(c) * Math.abs(c) ** k]; });
// Panier : [y, avant, arrière, demi-largeur], extrémités relevées comme une barque
const ZB = 0.42, NB = 18, NID = [[-0.38, 0.4, -0.46, 0.17], [-0.29, 0.54, -0.6, 0.26], [-0.18, 0.64, -0.69, 0.31], [-0.07, 0.71, -0.75, 0.33], [0.04, 0.76, -0.79, 0.34], [0.15, 0.79, -0.81, 0.345]];
const barque = ([y, a, r, w], i = 5, k = 1, n = NB) => Array.from({ length: n }, (_, j) => { const u = (j + 0.5) / n * TAU, c = Math.cos(u), s = Math.sin(u), x = Math.sign(c) * Math.abs(c) ** 0.86; return [(a + r) / 2 + (a - r) / 2 * x * k, y + 0.13 * (i / 5) * c * c * c * c, ZB + w * k * Math.sign(s) * Math.abs(s) ** 0.8]; });
/** Ressort amorti pour tout ce qui ballotte. */
const mou = (k, c, x = 0) => ({ x, v: 0, go(to, dt) { for (let i = 0; i < 2; i++) { this.v += ((to - this.x) * k - this.v * c) * dt / 2; this.x += this.v * dt / 2; } return this.x; } });

/* ---------- conduite ---------- */
/** Vitesse de tangage (rad/s, + = se cabre) et couple de tangage. */
const tangage = (v) => v.w[0] * v.R[2] + v.w[1] * v.R[5] + v.w[2] * v.R[8], bascule = (v, a) => { v.w[0] += v.R[2] * a; v.w[1] += v.R[5] * a; v.w[2] += v.R[8] * a; };

export default {
  id: 'bourdon', name: 'Bourdon', pilote: { nom: 'Anselme', espece: 'hérisson' }, devise: 'Penche-toi, Pomme, on décolle !',
  notes: { puissance: 5, adherence: 3, stabilite: 1, autonomie: 3 },
  colors: [{ name: 'Pollen', main: '#ffc02e', accent: '#4a2c6e' }, { name: 'Bruyère', main: '#b0428f', accent: '#ffd76a' }, { name: 'Genièvre', main: '#1d6c7c', accent: '#ff8748' }, { name: 'Fleur de lin', main: '#a9c8ee', accent: '#c92f45' }],
  son: { cyl: 2, bas: 52, haut: 265, rauque: 0.55, sifflet: 0.1 },
  spec: {
    mass: 340, size: [2.0, 1.15, 1.35], drag: 0.0065, engine: { F: 4100, P: 39e3, vmax: 22, rev: 0.45, brake: 14 }, susp: { freq: 1.75, damp: 0.5, travel: 0.28 }, steer: { lat: 6.6, max: 0.5 }, align: { k: 46, c: 8, kAir: 20, cAir: 4.5 }, air: { up: 13.5, down: 14, damp: 0.5, max: 9.5 }, tank: 1, burn: 0.03, headV: 2.1,
    wheels: [{ pos: [AV, SOL + RF, ZM], r: RF, w: 0.24, drive: 0, steer: 1 }, { pos: [AR, SOL + RR, ZM], r: RR, w: 0.28, drive: 1, mu: 1.05 }, { pos: [XP, SOL + RP, ZP], r: RP, w: 0.2, drive: 0.6, mu: 1.05 }],
    // phares, sabot moteur, croupe, réservoir, proue et poupe du panier, guidon
    spheres: [{ c: [0.72, 0.3, ZM], r: 0.24 }, { c: [0.15, -0.34, ZM], r: 0.24 }, { c: [-1.12, 0.2, ZM], r: 0.24 }, { c: [0.2, 0.4, ZM], r: 0.24 }, { c: [0.62, -0.08, 0.42], r: 0.24 }, { c: [-0.7, -0.08, 0.42], r: 0.24 }, { c: [0, -0.24, 0.44], r: 0.28 }],
    boxes: [{ c: [-0.2, 0.06, ZM], h: [1.12, 0.36, 0.36] }, { c: [-0.02, -0.1, 0.45], h: [0.82, 0.3, 0.38] }, { c: [-0.15, 0.72, ZM], h: [0.24, 0.32, 0.28] }],
    head: { c: [-0.1, 1.04, ZM], r: 0.29 }, hitch: { front: [1.1, 0.05, ZM], rear: [-1.36, 0.05, ZM] },
  },
  ability: {
    name: 'Contrepoids', desc: 'Au gaz, le passager bondit sur la proue ; au frein, il se pend à l\'arrière. L\'engin se redresse et ses roues collent, au sol comme en l\'air.', time: 2.6, cooldown: 4.5,
    tick(v, W, dt) {
      const d = v.abData, u = v.v, sol = v.ground > 0, x = v.p[0] + clamp(u[0], 0, 20) * (sol ? 0.08 : 0.4), pente = Math.atan(clamp(W.terrain.slope(x, 3), -1, 1));
      const a = clamp(55 * wrapPi(pente - v.pitch) - 11 * tangage(v), -46, 46), aide = 0.35 + 0.65 * Math.max(0, -Math.sign(a) * (d.x || 0)); bascule(v, a * aide * dt);
      v.grip = 1.3; for (let i = 0; i < 3; i++) v.v[i] -= v.R[i * 3 + 1] * (sol ? 5 : 0) * dt; if (!sol) u[1] -= 3 * dt;
    },
    always(v, W, dt) {
      const d = v.abData, I = v.input, but = v.ko ? 0 : (I.gas - I.brake) * (v.abOn > 0 ? 1 : 0.22); d.x = damp(d.x || 0, but, v.abOn > 0 ? 12 : 6, dt);
      if (v.abOn <= 0 && v.ground && !v.wheels[0].on && !v.ko) { const e = v.pitch - Math.atan(W.terrain.slope(v.p[0] - 0.4, 1.4)); bascule(v, -clamp(42 * (e - 0.1) + 7 * tangage(v), 0, 10) * dt); }
    },
  },
  build(kit, look = {}) {
    const T = kit.THREE, main = look.main || this.colors[0].main, acc = look.accent || this.colors[0].accent, P = puppet(kit), { os, on } = P, yF = SOL + RF, yP = SOL + RP, cotes = (f) => [1, -1].map(f), net = {};
    /* --- moto : fuselage rayé, col de fourrure, moteur à plat, dard d'échappement --- */
    const caisse = os(O); on(caisse, (b) => {
      peau(b, COQUE.map((r) => ovale(r)), main); teinte(b, (x) => (x < -1.16 ? C.creme : x < -0.98 || (x > -0.8 && x < -0.62) ? acc : 0));
      const col = ovale([0.5, 0.65, -0.17, 0.375, 2.1], 13); col.forEach(([x, y, z], j) => { const dy = y - 0.24, dz = z - ZM; if (dy < -0.33) return; b.at([x, y - dy * 0.06, z - dz * 0.06], null, () => { for (const [dx, h] of [[0, 0.27]]) { const d = norm([-1.1, dy * 2, dz * 2.2]), q = norm(cross(d, [1, 0, 0])), t = 0.115, m = norm(cross(q, d)); peau(b, [[0, 1], [1, 0.08]].map(([l, k]) => [[q, 1], [m, 0.5], [q, -1]].map(([v, g]) => v.map((c, i) => c * g * t * k + d[i] * l * (h + hash(j, 4) * 0.05) + (i ? 0 : dx)))), C.creme, 0, net); } }); });
      // selle, repose-pieds
      peau(b, [[-0.5, 0.42, 0.13], [-0.38, 0.38, 0.2], [-0.16, 0.355, 0.2], [0.02, 0.44, 0.12]].map(([x, y, w]) => [[x, y + 0.04, ZM + w * 0.7], [x, y + 0.04, ZM - w * 0.7], [x, y - 0.06, ZM - w], [x, y - 0.06, ZM + w]]), C.cuir);
      b.box([0.52, 0.26, 0.3], [0.14, -0.4, ZM], C.fer, { taper: [1.25, 1.2] }); b.both((k) => { b.cyl(0.15, 0.15, 0.12, [0.2, -0.33, ZM + k * 0.28], C.acier, { axis: 'z', seg: 7 }); b.cyl(0.095, 0.095, 0.24, [0.2, -0.33, ZM + k * 0.27], C.fer, { axis: 'z', seg: 6, open: true }); b.cyl(0.1, 0.075, 0.06, [0.2, -0.33, ZM + k * 0.41], acc, { axis: 'z', seg: 6 }); b.box([0.14, 0.05, 0.16], [-0.1, -0.33, ZM + k * 0.4], C.cuir); });
      boudin(b, [[0.12, -0.36, ZM - 0.32, 0.04], [-0.2, -0.24, ZM - 0.39, 0.04], [-0.7, 0.02, ZM - 0.41, 0.055], [-1.2, 0.12, ZM - 0.3, 0.05], [-1.38, 0.15, ZM - 0.03, 0.05]], C.acier, 5); boudin(b, [[-1.33, 0.15, ZM, 0.085], [-1.46, 0.13, ZM, 0.07], [-1.56, 0.07, ZM, 0.045], [-1.64, -0.02, ZM, 0.012]], C.laiton, 6);
      boudin(b, [[-0.5, -0.22, ZM, 0.05], [AR, SOL + RR, ZM + 0.2, 0.04]], C.fer, 5); boudin(b, [[-0.5, -0.22, ZM, 0.05], [AR, SOL + RR, ZM - 0.2, 0.04]], C.fer, 5);
      // attelage
      for (const [x, y, x2, y2] of [[0.4, -0.2, 0.36, -0.24], [-0.42, -0.2, -0.46, -0.26], [0.02, 0.04, 0, 0.08]]) boudin(b, [[x, y, ZM + 0.25, 0.042], [x2, y2, ZB - 0.24, 0.042]], C.acier, 5);
      /* --- panier d'osier : étrave peinte, liseré, tablier de toile --- */
      b.geo(skin(T, NID.map((r, i) => barque(r, i)), 1), O, C.osier); teinte(b, (x, y, z, t) => { const j = (t >> 1) % NB, i = Math.floor(t / 2 / NB), d = Math.min(j, NB - 1 - j); return i > 4 ? C.osier2 : d < 4 ? main : (i + j) % 2 ? C.osier2 : C.osier; });
      { const jonc = barque([0.17, 0.79, -0.81, 0.345]).map((p) => { const q = norm([p[0] + 0.01, 0, (p[2] - ZB) * 2.2]); return [[0.9, -0.5], [0, 1], [-0.9, -0.5]].map(([u, w]) => [p[0] + q[0] * u * 0.045, p[1] + w * 0.045, p[2] + q[2] * u * 0.045]); }); peau(b, [...jonc, jonc[0]], acc, 0); }
      const bord = barque([0.13, 0.79, -0.81, 0.345], 5, 0.97); peau(b, [bord, barque([0.2, 0.45, -0.5, 0.2], 0), barque([0.2, 0.3, -0.38, 0.12], 0)], C.creme, 2, net); teinte(b, (x, y, z, t) => (t >= NB * 2 ? C.cuir : 0));
      b.at([0.44, -0.02, ZB + 0.31], [0, 0.34, 0], () => { const f = [0, 0, 0]; rond(b, 0.14, [0, 0, 0.03], C.creme, 12, f); for (let i = 0; i < 3; i++) rond(b, 0.054, [Math.cos(i / 3 * TAU + 1.57) * 0.058, Math.sin(i / 3 * TAU + 1.57) * 0.058 + 0.012, 0.036], acc, 6, f); b.box([0.02, 0.07, 0.004], [0.006, -0.075, 0.036], acc); });
    });
    /* --- ailes nervurées sur la croupe : à plat en roulant, elles vrombissent en l'air --- */
    const ailes = cotes((k) => { const at = [-0.42, 0.42, ZM + k * 0.16], o = os(at, caisse); on(o, (b) => b.at(at, [k * 0.5, k * 0.42, -0.5], () => { for (const [l, w, r, y] of [[0.78, 0.3, 0.12, 0], [0.52, 0.22, -0.42, -0.02]]) b.at([0, y, 0], [0, 0, r], () => { b.plate([[0, -0.03], [-l * 0.35, -w * 0.42], [-l * 0.8, -w * 0.4], [-l, 0.02], [-l * 0.86, w * 0.5], [-l * 0.4, w * 0.45], [0, 0.05]], 0.03, O, C.creme); b.both((q) => b.geo(new T.PlaneGeometry(l * 0.78, 0.03), [-l * 0.45, 0.02 * w, q * 0.018], C.laiton, { rot: [q < 0 ? Math.PI : 0, 0, 0] })); }); })); return o; });
    /* --- train avant, cintre, yeux-phares et antennes --- */
    const HX = 0.76, HY = 0.4, fourche = os([AV, yF, ZM]); on(fourche, (b) => { b.both((k) => { boudin(b, [[AV, yF, ZM + k * 0.17, 0.05], [AV + (HX - AV) * 0.55, yF + (HY - yF) * 0.55, ZM + k * 0.17, 0.062], [HX, HY, ZM + k * 0.15, 0.05]], C.acier, 5); b.cyl(0.08, 0.06, 0.06, [AV, yF, ZM + k * 0.21], acc, { axis: 'z', seg: 5 }); }); b.geo(arche(T, [AV, yF, ZM], RF + 0.05, 0.19, 0.3, 2.7), O, main, { smooth: true }); });
    const guidon = os([0.62, 0.6, ZM], caisse), PH = [0.8, 0.5]; on(guidon, (b) => {
      boudin(b, [[0.7, 0.4, ZM, 0.06], [0.58, 0.76, ZM, 0.045]], C.acier, 6); boudin(b, [[0.18, 0.76, ZM - 0.45, 0.028], [0.42, 0.84, ZM - 0.3, 0.03], [0.57, 0.78, ZM - 0.1, 0.03], [0.57, 0.78, ZM + 0.1, 0.03], [0.42, 0.84, ZM + 0.3, 0.03], [0.18, 0.76, ZM + 0.45, 0.028]], C.acier, 4);
      b.both((k) => {
        boudin(b, [[0.32, 0.81, ZM + k * 0.36, 0.045], [0.16, 0.75, ZM + k * 0.47, 0.045]], C.cuir, 5, 2); boule(b, 0.088, [0.25, 0.79, ZM + k * 0.405], C.piquant, [1, 0.9, 1.1], 6, 4);
        b.at([PH[0], PH[1], ZM + k * 0.165], [0, -k * 0.3, 0.08], () => b.lathe([[0.05, -0.16], [0.15, -0.07], [0.185, 0.07]], O, acc, { axis: 'x', seg: 10, smooth: true }));
        boudin(b, [[0.6, 0.76, ZM + k * 0.1, 0.022], [0.66, 1.02, ZM + k * 0.2, 0.018], [0.8, 1.18, ZM + k * 0.29, 0.016]], C.fer, 3); boule(b, 0.062, [0.83, 1.2, ZM + k * 0.31], acc, [1, 1, 1], 6, 4);
      });
    });
    const verre = kit.sculpt(); verre.T = T; for (const k of [1, -1]) verre.at([PH[0] - 0.62, PH[1] - 0.6, k * 0.165], [0, -k * 0.3, 0.08], () => verre.geo(new T.SphereGeometry(0.155, 9, 2, 0, TAU, 0, Math.PI / 2).rotateZ(-Math.PI / 2), [0.06, 0, 0], '#fff4c8', { scale: [0.45, 1, 1], unlit: true })); guidon.add(verre.mesh());
    /* --- roue du panier : aile et bras oscillant --- */
    const aileP = os([XP, yP, ZP]); on(aileP, (b) => b.geo(arche(T, [XP, yP, ZP], RP + 0.05, 0.15, 0.2, 2.94), O, main, { smooth: true })); on(caisse, (b) => boudin(b, [[XP, -0.2, ZB + 0.2, 0.045], [XP, yP, ZP - 0.06, 0.045]], C.fer, 4), aileP, (x, y, z) => (z - ZB - 0.2) / (ZP - ZB - 0.3));
    /* --- fanion au bout d'une gaule --- */
    const GX = -0.7, GZ = ZB + 0.14, gaule = os([GX, 0.2, GZ], caisse); on(gaule, (b) => { boudin(b, [[GX, 0.1, GZ, 0.022], [GX - 0.03, 0.8, GZ, 0.017], [GX - 0.1, 1.36, GZ, 0.012]], C.laiton, 4); boule(b, 0.035, [GX - 0.1, 1.38, GZ], C.laiton, [1, 1, 1], 4, 3); });
    const fil = [], fx = (i) => GX - 0.09 - i * 0.16; for (let i = 0; i < 4; i++) fil.push(os([fx(i), 1.24, GZ], i ? fil[i - 1] : gaule)); for (let i = 0; i < 3; i++) on(fil[i], (b) => { peau(b, [i, i + 1].map((j) => { const w = 0.115 * (1 - j / 3.2); return [[fx(j), 1.24 + w, GZ + 0.01], [fx(j), 1.24 + w, GZ - 0.01], [fx(j), 1.24 - w, GZ - 0.01], [fx(j), 1.24 - w, GZ + 0.01]]; }), i === 1 ? C.creme : main, 3, net); }, fil[i + 1], (x) => (fx(i) - x) / 0.16);
    /* --- Anselme le hérisson : casque fendu d'une crête, grosses lunettes, museau pointu --- */
    const X = -0.1, Y = 1.04, buste = os([-0.22, 0.34, ZM]), tete = os([-0.17, 0.8, ZM], buste);
    on(buste, (b) => {
      boudin(b, [[-0.2, 0.33, ZM, 0.25], [-0.22, 0.48, ZM, 0.275], [-0.2, 0.66, ZM, 0.235], [-0.17, 0.84, ZM, 0.13]], C.blouson, 9); boudin(b, [[0.0, 0.4, ZM, 0.03], [0.04, 0.52, ZM, 0.05], [0, 0.72, ZM, 0.03]], C.creme, 4); b.torus(0.15, 0.075, [-0.17, 0.8, ZM], C.creme, { axis: 'y', seg: 9, tseg: 3, smooth: true, rot: [0, 0, 0.12] });
      for (let i = 0; i < 9; i++) { const a = (i % 3 - 1) * 0.7, y = 0.44 + Math.floor(i / 3) * 0.13; pic(b, [-0.2 - Math.cos(a) * 0.2, y, ZM + Math.sin(a) * 0.22], [-Math.cos(a) * 1.1, 0.45, Math.sin(a)], 0.24 + hash(i, 6) * 0.06, 0.075); }
    });
    on(tete, (b) => {
      boule(b, 0.255, [X, Y, ZM], C.face, [1, 0.95, 1.08], 10, 5); boudin(b, [[X + 0.12, Y - 0.08, ZM, 0.19], [X + 0.27, Y - 0.085, ZM, 0.125], [X + 0.4, Y - 0.055, ZM, 0.07], [X + 0.47, Y - 0.03, ZM, 0.035]], C.face, 8);
      boule(b, 0.29, [X - 0.02, Y + 0.02, ZM], acc, [1.02, 1, 1.05], 12, 4, { t1: 1.42, cap: -0.3 }); boudin(b, Array.from({ length: 5 }, (_, i) => { const a = 0.62 + i / 4 * 1.95; return [X - 0.02 + Math.cos(a) * 0.29, Y + 0.02 + Math.sin(a) * 0.285, ZM, 0.05]; }), main, 5, 3);
      b.cyl(0.283, 0.273, 0.055, [X - 0.005, Y + 0.075, ZM], C.cuir, { open: true, seg: 14, smooth: true, scale: [1, 1, 1.06], rot: [0, 0, -0.06] });
      b.both((k) => { b.at([X - 0.03, Y - 0.02, ZM + k * 0.265], [k * 0.12, 0, 0], () => { b.cyl(0.095, 0.095, 0.05, O, C.piquant, { axis: 'z', seg: 7, open: true }); rond(b, 0.095, [0, 0, k * 0.025], C.piquant, 7, [0, k < 0 ? Math.PI : 0, 0]); rond(b, 0.055, [0, 0, k * 0.03], C.face, 6, [0, k < 0 ? Math.PI : 0, 0]); }); boule(b, 0.05, [X + 0.2, Y - 0.135, ZM + k * 0.135], '#f3a487', [0.7, 0.8, 0.7], 5, 3); b.at([X + 0.21, Y + 0.075, ZM + k * 0.128], [0, -k * 0.38, 0.1], () => { b.cyl(0.128, 0.128, 0.16, [-0.03, 0, 0], C.laiton, { axis: 'x', seg: 10, open: true }); rond(b, 0.128, [0.05, 0, 0], C.laiton, 10); rond(b, 0.102, [0.054, 0, 0], C.verre, 10); }); });
    });
    const truffe = os([X + 0.47, Y - 0.03, ZM], tete); on(truffe, (b) => boule(b, 0.062, [X + 0.49, Y - 0.015, ZM], C.truffe, [0.9, 0.85, 1.1], 6, 4));
    const bec = os([X + 0.2, Y - 0.17, ZM], tete); on(bec, (b) => { boule(b, 0.09, [X + 0.29, Y - 0.185, ZM], C.gueule, [1.15, 0.8, 0.85], 7, 4); boule(b, 0.1, [X + 0.285, Y - 0.2, ZM], C.face, [1.15, 0.85, 0.9], 8, 3, { t0: 1.75 }); boule(b, 0.05, [X + 0.33, Y - 0.215, ZM], C.langue, [1, 0.6, 1], 5, 3); });
    const regard = os([X + 0.27, Y + 0.08, ZM], tete); on(regard, (b) => b.both((k) => b.at([X + 0.21, Y + 0.075, ZM + k * 0.128], [0, -k * 0.38, 0.1], () => { rond(b, 0.054, [0.06, 0, -k * 0.012], C.truffe, 9); rond(b, 0.018, [0.064, 0.022, -k * 0.026], C.verre, 5); })));
    const lid = os([X + 0.21, Y + 0.18, ZM], tete); on(lid, (b) => b.both((k) => b.at([X + 0.21, Y + 0.075, ZM + k * 0.128], [0, -k * 0.38, 0.1], () => b.box([0.012, 0.2, 0.17], [0.072, 0.0, 0], acc, { taper: [1, 0.75] }))));
    const piquants = os([X - 0.04, Y, ZM], tete); on(piquants, (b) => {
      for (let i = 0; i < 7; i++) { const a = 1.05 + i * 0.3, c = Math.cos(a), s = Math.sin(a); pic(b, [X - 0.02 + c * 0.27, Y + 0.02 + s * 0.27, ZM], [c - 0.75, s, 0], 0.25 + 0.05 * Math.sin(i / 6 * Math.PI) + hash(i, 9) * 0.03, 0.062); }
      for (let r = 0; r < 4; r++) for (let j = 0; j < 5 - (r % 2); j++) { const n = 5 - (r % 2), az = (j - (n - 1) / 2) * 0.6, el = 0.2 - r * 0.34, d = [-Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)]; pic(b, [X - 0.02 + d[0] * 0.2, Y - 0.02 + d[1] * 0.22, ZM + d[2] * 0.23], [d[0] - 0.25, d[1] * 0.7 + 0.1, d[2] * 0.9], 0.28 + hash(r, j) * 0.08, 0.078); }
    });
    for (const k of [1, -1]) on(buste, (b) => boudin(b, [[-0.17, 0.7, ZM + k * 0.14, 0.11], [-0.1, 0.62, ZM + k * 0.32, 0.105], [0.06, 0.66, ZM + k * 0.41, 0.09], [0.2, 0.76, ZM + k * 0.41, 0.075]], C.blouson, 6), guidon, (x) => (x + 0.12) / 0.24);
    const jambes = cotes((k) => { const o = os([-0.15, 0.32, ZM + k * 0.24]); on(o, (b) => { boudin(b, [[-0.2, 0.36, ZM + k * 0.2, 0.12], [0.06, 0.26, ZM + k * 0.42, 0.11], [0.02, 0, ZM + k * 0.44, 0.085], [-0.07, -0.14, ZM + k * 0.42, 0.08]], C.blouson, 6); boudin(b, [[-0.06, -0.1, ZM + k * 0.42, 0.095], [-0.09, -0.26, ZM + k * 0.42, 0.095]], C.cuir, 6, 1); boule(b, 0.095, [-0.03, -0.26, ZM + k * 0.42], C.cuir, [1.6, 0.65, 0.95], 6, 4); }); return o; });
    /* --- Pomme le crapaud : tout en bouche, il se catapulte sur ses pattes-élastiques --- */
    const px = -0.04, crap = os([px, 0.24, ZB]), tc = os([px, 0.42, ZB], crap);
    on(crap, (b) => { boule(b, 0.21, [px - 0.01, 0.3, ZB], C.peau, [0.95, 0.95, 1.05], 8, 6); teinte(b, (x) => (x > px + 0.09 ? C.ventre : 0)); b.torus(0.15, 0.055, [px, 0.445, ZB], acc, { axis: 'y', seg: 9, tseg: 3, smooth: true, scale: [1, 1, 1.15] }); b.cone(0.09, 0.2, [px - 0.17, 0.38, ZB + 0.06], acc, { seg: 4, rot: [0, 0, -0.75] }); });
    on(tc, (b) => {
      boule(b, 0.25, [px + 0.03, 0.555, ZB], C.peau, [0.98, 0.68, 1.22], 11, 4, { t1: 1.7 }); boule(b, 0.235, [px + 0.035, 0.548, ZB], C.gueule, [1, 0.35, 1.2], 10, 2, { t0: 0.7, t1: 2.4 }); b.both((k) => { boule(b, 0.095, [px + 0.03, 0.71, ZB + k * 0.165], C.peau, [1, 1, 1], 6, 4); rond(b, 0.017, [px + 0.262, 0.63, ZB + k * 0.045], C.verrue, 5, [0, Math.PI / 2, 0.5]); });
      for (const [x, y, z, r] of [[-0.12, 0.68, 0.05, 0.036], [-0.16, 0.62, -0.1, 0.045], [-0.03, 0.715, -0.03, 0.032], [-0.14, 0.61, 0.17, 0.04], [0.02, 0.63, 0.265, 0.032]]) b.ball(r, [px + x, y, ZB + z], C.verrue, { detail: 0 });
    });
    const yc = os([px + 0.05, 0.71, ZB], tc); on(yc, (b) => b.both((k) => b.at([px + 0.05, 0.715, ZB + k * 0.17], [0, -k * 0.3, 0], () => { boule(b, 0.083, [0.02, 0, 0], C.oeil, [1, 1, 1], 7, 5); b.geo(new T.CircleGeometry(0.04, 8), [0.104, 0, 0], C.truffe, { rot: [0, Math.PI / 2, 0], scale: [1.25, 0.75, 1] }); rond(b, 0.014, [0.109, 0.014, -k * 0.012], C.verre, 5); })));
    const mac = os([px - 0.12, 0.53, ZB], tc); on(mac, (b) => { boule(b, 0.245, [px + 0.03, 0.535, ZB], C.ventre, [0.98, 0.5, 1.2], 11, 3, { t0: 1.57 }); boule(b, 0.09, [px + 0.15, 0.525, ZB], C.langue, [1.1, 0.35, 1.2], 7, 4); });
    const goitre = os([px + 0.1, 0.44, ZB], tc); on(goitre, (b) => boule(b, 0.14, [px + 0.12, 0.45, ZB], C.ventre, [0.9, 0.8, 1.2], 6, 4));
    const bras = cotes((k) => { const at = [px + 0.03, 0.36, ZB + k * 0.17], o = os(at, crap); on(o, (b) => { boudin(b, [[at[0], at[1], at[2], 0.06], [px + 0.16, 0.3, ZB + k * 0.27, 0.05], [px + 0.27, 0.24, ZB + k * 0.24, 0.042]], C.peau, 5); for (const q of [-0.6, 0, 0.6]) boule(b, 0.034, [px + 0.3 + Math.cos(q) * 0.05, 0.235, ZB + k * 0.24 + Math.sin(q) * 0.07], C.verrue, [1.3, 0.8, 1], 4, 2); }); return o; });
    for (const k of [1, -1]) on(caisse, (b) => boudin(b, [[px - 0.02, 0.14, ZB + k * 0.13, 0.06], [px - 0.02, 0.18, ZB + k * 0.17, 0.065], [px - 0.02, 0.22, ZB + k * 0.18, 0.075], [px - 0.02, 0.27, ZB + k * 0.14, 0.085]], C.peau, 5), crap, (x, y) => (y - 0.15) / 0.1);
    P.mesh(); const wheels = this.spec.wheels.map((w, i) => roue(kit, w.r, w.w, main, acc, i > 1));

    /* ---------- tout ce qui bouge ---------- */
    const axeF = Math.atan2(HY - yF, HX - AV), AXE = new T.Vector3(HX - AV, HY - yF, 0).normalize(), Z = new T.Vector3(0, 0, 1), q1 = new T.Quaternion(), q2 = new T.Quaternion(), S = { saut: mou(150, 15), penche: mou(90, 13), roulis: mou(80, 11), tasse: mou(210, 11), gaule: mou(60, 3.5), bec: mou(260, 20), mac: mou(300, 16), pics: mou(240, 11), goitre: mou(120, 12) };
    let h = 0, pv = null, felt = [0, 11, 0], air = 0, cri = 0, lacet = -0.7, lacC = -0.6, bat = 0; const mets = (b, x = 0, y = 0, z = 0) => b.position.set(b.rest.x + x, b.rest.y + y, b.rest.z + z);
    const anim = (v, dt) => {
      dt = Math.min(dt, 0.05); const t = h += dt, R = v.R, loc = (a) => [0, 1, 2].map((j) => R[j] * a[0] + R[3 + j] * a[1] + R[6 + j] * a[2]), vl = loc(v.v), sp = Math.hypot(...v.v), ko = v.ko ? 1 : 0, mix = (a, b, k) => damp(a, b, k, dt), actif = v.abOn > 0 && !ko, st = wheels[0].rotation.y;
      if (dt > 0.002) { const a = pv ? v.v.map((x, i) => clamp((x - pv[i]) / dt, -70, 70)) : O; pv = [...v.v]; const f = loc([a[0], a[1] + 11, a[2]]); felt = felt.map((x, i) => mix(x, f[i], 26)); }
      const G = clamp(felt[1] / 11 - 1, -1.5, 2.5), vole = v.airT > 0.12; air = mix(air, vole ? 1 : 0, 12); cri = mix(cri, ko ? 0.6 : v.airT > 0.3 || v.pitch > 0.75 ? 1 : 0, 12);
      const tremble = ko ? 0 : (0.004 + v.thr * 0.004) * Math.sin(t * 71); mets(caisse, 0, tremble, 0); caisse.rotation.x = tremble * 0.8;
      // trains : la fourche coulisse vers la colonne, l'aile du panier suit sa roue
      fourche.position.copy(wheels[0].position); q1.setFromAxisAngle(AXE, st); q2.setFromAxisAngle(Z, Math.atan2(HY - fourche.position.y, HX - fourche.position.x) - axeF); fourche.quaternion.copy(q2).multiply(q1); aileP.position.copy(wheels[2].position); guidon.rotation.set(0, st * 1.05, tremble);
      // ailes : repliées au sol, vrombissantes en l'air ou contrepoids lancé
      bat += dt * 62; const vr = Math.max(air, actif ? 0.8 : 0) * (1 - ko); ailes.forEach((o, i) => { const k = i ? -1 : 1; o.rotation.set(k * (-0.35 * vr + 0.38 * vr * Math.sin(bat) + 0.03 * Math.sin(t * 23) * Math.min(1, sp / 8)), k * 0.25 * vr, -0.25 * vr + 0.1 * Math.min(1, sp / 18)); });
      // Anselme
      const recul = S.penche.go(ko ? 0.4 : 0.1 * v.thr - 0.24 * (v.input.brake || 0) + clamp(-v.pitch, -0.7, 0.6) * 0.4, dt), rl = S.roulis.go(st * 0.8, dt), tas = S.tasse.go(clamp(-G * 0.045, -0.09, 0.06), dt); mets(buste, -0.02 * air, tas + 0.09 * air, 0); buste.rotation.set(-rl, 0, recul);
      const repos = sp < 1 && !vole; lacet = mix(lacet, ko ? -0.9 : repos ? (t % 6 < 3 ? -0.95 : -0.25) : cri > 0.5 ? -0.5 : t % 7 < 1.2 ? -1.15 : -0.6 + st * 0.7, 6); tete.rotation.set(rl * 0.6 + ko * 0.3 * Math.sin(t * 3) + 0.02 * cri * Math.sin(t * 45), lacet, clamp(-v.pitch * 0.45, -0.45, 0.45) - recul * 0.6 + ko * 0.2 + 0.1 * cri, 'YZX'); mets(tete, 0, tas * 0.5, 0);
      const pc = S.pics.go(ko ? 1.3 : cri > 0.3 ? 1 : actif ? 0.45 : clamp(Math.abs(G) - 0.5, 0, 0.7), dt); piquants.scale.set(1 + 0.22 * pc, 1 + 0.3 * pc, 1 + 0.26 * pc); piquants.rotation.z = Math.min(sp, 20) * 0.006 + 0.015 * Math.sin(t * 37) * Math.min(1, sp / 9);
      const bc = S.bec.go(cri, dt); bec.scale.set(0.75 + 0.3 * bc, 0.5 + 0.75 * bc, 0.8 + 0.25 * bc); bec.rotation.z = -0.4 * bc; truffe.rotation.z = repos && t % 3 < 0.7 ? 0.25 * Math.sin(t * 26) : 0; truffe.scale.setScalar(1 + 0.12 * Math.abs(truffe.rotation.z) * 4);
      mets(regard, 0.004, ko ? 0.035 * Math.sin(t * 9) : clamp(-v.pitch * 0.03, -0.03, 0.03), ko ? 0.035 * Math.cos(t * 9) : actif ? 0.032 : 0.02 * Math.sin(t * 0.9));
      lid.scale.y = ko ? 0.5 : t % 3.9 < 0.1 ? 1 : Math.max(0.02, 0.22 + 0.16 * v.thr - 0.4 * cri);
      jambes.forEach((o, i) => { o.rotation.set((i ? 1 : -1) * 0.25 * air, 0, air * (0.35 + 0.25 * Math.sin(t * 14 + i * 2.6))); });
      // Pomme : se jette vers la proue (gaz) ou la poupe (frein) ; hors atout, elle accompagne à peine
      const L = S.saut.go(ko ? -0.25 : clamp(v.abData?.x || 0, -1, 1), dt), av = Math.max(0, L), ar = Math.max(0, -L), arc = Math.max(0, av + ar - 0.25) * Math.max(0, 1 - av - ar) * 1.1;
      mets(crap, 0.7 * av - 0.66 * ar, tas * 1.3 + arc + 0.07 * av + 0.06 * ar + 0.12 * air * (1 - av - ar) + (repos ? 0.012 * Math.sin(t * 2.4) : 0), 0.05 * Math.sin(L * 5)); crap.rotation.set(-rl * 1.3, 0, -0.62 * av + 0.72 * ar); crap.scale.set(1 + 0.12 * av + 0.08 * ar - tas, 1 + tas * 1.8, 1 - 0.05 * av);
      lacC = mix(lacC, ko ? -1 : actif ? -0.25 : repos && t % 8 > 5 ? 0.6 : -0.7, 8); tc.rotation.set(ko * 0.3 * Math.sin(t * 2.6), lacC, 0.45 * av - 0.5 * ar + clamp(-v.pitch * 0.3, -0.3, 0.3), 'YZX');
      const m = S.mac.go(ko ? 0.7 : actif ? 1 : Math.max(cri, repos && t % 5 > 4.6 ? 0.35 : 0), dt); mac.rotation.z = -0.62 * m; goitre.scale.setScalar(Math.max(0.55, 0.72 + S.goitre.go(repos ? 0.28 * (1 + Math.sin(t * 5)) : actif ? 0.1 : 0.05, dt) - 0.25 * m)); yc.scale.y = t % 4.7 < 0.13 ? 0.35 : 1 + 0.12 * cri + (actif ? 0.12 : 0); mets(yc, 0, t % 4.7 < 0.13 ? -0.05 : 0, 0);
      bras.forEach((o, i) => { const k = i ? -1 : 1, w = Math.sin(t * 17 + i * 2) * 0.25; o.rotation.set(k * (-0.5 * air - 0.5 * ar), k * (-0.35 * av - 0.8 * ar), av * 0.75 + ar * 1.3 + air * (1 - av - ar) * (1.1 + w)); });
      // gaule et fanion
      const vent = clamp(sp / 7, 0, 1) * (1 - 0.6 * ko); gaule.rotation.set(0.05 * Math.sin(t * 6) * vent - rl * 0.4, 0, S.gaule.go(clamp(felt[0] * 0.018 + sp * 0.007, -0.3, 0.4), dt)); let pa = 0; fil.forEach((o, i) => { const a = (1 - vent) * [1.1, 0.25, 0.1, 0][i] + vent * Math.sin(t * 15 - i * 1.3) * (0.1 + i * 0.06) + clamp(Math.atan2(vl[1], Math.max(vl[0], 1)), -0.6, 0.6) * vent; o.rotation.set(0, vent * Math.sin(t * 12 - i * 1.2) * 0.35, i ? a - pa : a); pa = a; });
    };
    return { body: P.root, wheels, anim };
  },
};
