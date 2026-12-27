// Marmotte : triporteur de livraison fromagère. Léger, nerveux, cabreur ; Odile s'agrippe au guidon et crie dans les sauts.
import { clamp, damp, hash, wrapPi } from '../core/math.js';

const SOL = -0.9, AV = 1.15, AR = 0.82, VOIE = 0.72, RF = 0.43, RR = 0.48, TAU = Math.PI * 2;   // sol, essieux, demi-voie, rayons (origine = centre de masse)
const C = { nuit: '#2b2340', pneu: '#2f2745', acier: '#dcd6ea', fer: '#6a6187', creme: '#fff0cf', cuir: '#7a3f2c', laiton: '#ffb42e', bois: '#d8934e', bois2: '#c07b3e', bois3: '#eab26c', poteau: '#8f522c', foin: '#ffe169', foin2: '#efc146', croute: '#e58f2e', pate: '#ffe27c', trou: '#dc9a30', cire: '#d8402f', poil: '#cb9159', poil2: '#7f4f3b', joue: '#ffcf8d', museau: '#fff0d2', truffe: '#33203a', gueule: '#8e2438', langue: '#f4837c', laine: '#fdf3dc', dent: '#ffffff', fumee: '#d5cbe2' };

/* ---------- modelage : quelques outils de plus que le kit ---------- */
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Peau lisse tendue entre des anneaux de points ; se retourne seule si elle est à l'envers. bouts : 1 = fermer le premier, 2 = le dernier. */
function skin(T, rings, bouts = 3) {
  const n = rings[0].length, p = rings.flat(2), tri = []; let vol = 0;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; tri.push([a, a + n, b, 3], [b, a + n, b + n, 3]); }
  [rings[0], rings.at(-1)].forEach((r, e) => { const o = p.length / 3; p.push(...r.flat()); for (let j = 1; j < n - 1; j++) tri.push([o, o + j + e, o + j + 1 - e, e + 1]); });
  for (const t of tri) { const [a, b, c] = t.map((k) => p.slice(k * 3, k * 3 + 3)), q = cross(b, c); vol += a[0] * q[0] + a[1] * q[1] + a[2] * q[2]; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(tri.filter((t) => t[3] === 3 || t[3] & bouts).flatMap(([a, b, c]) => (vol < 0 ? [b, a, c] : [a, b, c]))); g.computeVertexNormals(); return g;
}
/** Boudin le long de points [x, y, z, rayon, rayon2] : bras, pot, crosse, ressort… */
function hose(T, pts, seg, bouts) {
  let N = null; return skin(T, pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); if (!N) N = Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]; const d = N[0] * t[0] + N[1] * t[1] + N[2] * t[2]; N = norm(N.map((x, k) => x - d * t[k])); const B = cross(t, N), r = p[3], q = p[4] ?? r; return Array.from({ length: seg }, (_, j) => { const u = j / seg * TAU, c = Math.cos(u) * r, s = Math.sin(u) * q; return [0, 1, 2].map((k) => p[k] + N[k] * c + B[k] * s); }); }), bouts);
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
/** Boule lisse étirée, n × m facettes (t0, t1 : calotte partielle, penchée de cap). */
const boule = (b, r, pos, col, scale = [1, 1, 1], n = 8, m = 5, { t0 = 0, t1 = Math.PI, cap = 0, ...o } = {}) => b.geo(new b.T.SphereGeometry(r, n, m, 0, TAU, t0, t1 - t0).rotateZ(cap), pos, col, { smooth: true, scale, ...o });
/** Reteinte la dernière forme là où test(x, y, z), au centre de chaque triangle, est vrai : livrée bicolore, flancs blancs. */
const teinte = (b, col, test) => { const { p, c } = b.parts.at(-1), k = new b.T.Color(col); for (let i = 0; i < p.length; i += 9) if (test(...[0, 1, 2].map((j) => (p[i + j] + p[i + 3 + j] + p[i + 6 + j]) / 3))) for (let j = 0; j < 9; j += 3) c.set([k.r, k.g, k.b], i + j); };
/** Disque plat tourné vers +z. */
const rond = (b, r, x, y, z, col, seg = 5, a = 0, l = TAU) => b.geo(new b.T.CircleGeometry(r, seg, a, l), [x, y, z], col);
const trous = (b, R, z) => [[0.45, 0.7, 0.19], [0.5, 2.7, 0.15], [0.48, 4.4, 0.24]].forEach(([d, a, r]) => rond(b, R * r, Math.cos(a) * d * R, Math.sin(a) * d * R, z + 0.007, C.trou));
/** Meule couchée sur l'axe z, trouée côté +z ; part = angle entamé, dos = fermer l'arrière. */
function meule(b, R, h, { croute = C.croute, nu, part = 0, vers = 0, dos } = {}) {
  const T = b.T, a = vers + part / 2, l = TAU - part, z = h / 2; b.geo(new T.CylinderGeometry(R, R, h, 12, 1, true, a + Math.PI / 2, l).rotateX(Math.PI / 2), [0, 0, 0], croute); rond(b, R, 0, 0, z, croute, 12, a, l); if (dos) b.at([0, 0, 0], [0, Math.PI, 0], () => rond(b, R, 0, 0, z, croute, 12));
  if (!nu) { rond(b, R * 0.87, 0, 0, z + 0.006, C.pate, 12, a, l); if (!part) trous(b, R, z + 0.006); } if (part) [[a, 1], [a + l, -1]].forEach(([u, k]) => b.at([0, 0, 0], [0, 0, u], () => b.at([R / 2, 0, 0], [k * Math.PI / 2, 0, 0], () => { b.geo(new T.PlaneGeometry(R, h), [0, 0, 0], C.pate); rond(b, h * 0.2, R * 0.12, h * 0.1, 0.005, C.trou); rond(b, h * 0.14, -R * 0.22, -h * 0.18, 0.005, C.trou); })));
}
/** Enseigne du fromager : une part de fromage sur un disque crème, tournée vers +z. */
const enseigne = (b, acc) => { b.cyl(0.19, 0.17, 0.07, [0, 0, 0], acc, { axis: 'z', seg: 12, open: true }); rond(b, 0.17, 0, 0, 0.035, C.creme, 12); b.plate([[-0.1, -0.05], [0.09, -0.05], [0.09, 0.02], [0.03, 0.07]], 0.03, [0, 0, 0.045], C.pate); };
/** Garde-boue : arche bombée autour d'un moyeu, de l'angle a0 à a1. */
const arche = (T, [x, y, z], r, w, a0, a1, n = 7) => skin(T, Array.from({ length: n + 1 }, (_, i) => { const u = i / n, a = a0 + (a1 - a0) * u, c = Math.cos(a), s = Math.sin(a), k = 1 - 0.35 * Math.abs(u * 2 - 1) ** 3; return [[r + 0.05, -w * 0.55 * k], [r + 0.05, w * 0.55 * k], [r - 0.005, w * k], [r + 0.012, 0], [r - 0.005, -w * k]].map(([q, l]) => [x + c * q, y + s * q, z + l]); }));
/** Roue ballon à crampons, enjoliveur en meule des côtés `out`. */
function roue(kit, r, w, out, acc) {
  const b = kit.sculpt(), T = b.T = kit.THREE, h = w / 2, R = r * 0.56, q = h * 0.92;
  b.lathe([[R, -h * 0.8], [r * 0.73, -h], [r * 0.985, -h * 0.62], [r * 0.985, h * 0.62], [r * 0.73, h], [R, h * 0.8]], [0, 0, 0], C.pneu, { axis: 'z', seg: 15, smooth: true }); teinte(b, C.creme, (x, y) => Math.hypot(x, y) < r * 0.7);
  for (let i = 0; i < 10; i++) b.at([0, 0, 0], [0, 0, i / 10 * TAU], () => b.geo(skin(T, [[0.78, 0.125, 1], [1.04, 0.075, 0.7]].map(([d, x, z]) => [[d * r, -x * r, -q * z], [d * r, x * r, -q * z], [d * r, x * r, q * z], [d * r, -x * r, q * z]]), 2), [0, 0, 0], C.nuit));
  for (const k of [1, -1]) b.at([0, 0, 0], [0, k < 0 ? Math.PI : 0, 0], () => { if (!out.includes(k)) return rond(b, R * 1.04, 0, 0, h * 0.78, C.fer, 12); b.lathe([[R * 1.03, h * 0.78], [R * 0.96, h * 0.98], [R * 0.8, h * 0.84]], [0, 0, 0], acc, { axis: 'z', seg: 12 }); rond(b, R * 0.87, 0, 0, h * 0.87, C.pate, 12); trous(b, R, h * 0.87); });
  return b.mesh();
}
// Coque en goutte : [x, haut, bas, demi-largeur, rondeur]
const COQUE = [[-1.46, -0.22, -0.3, 0.04, 2], [-0.95, 0.03, -0.355, 0.28, 2.2], [-0.42, 0.37, -0.37, 0.46, 2.8], [-0.18, 0.49, -0.36, 0.495, 2.8], [0.06, 0.6, -0.34, 0.505, 2.6], [0.28, 0.7, -0.29, 0.49, 2.4], [0.48, 0.73, -0.22, 0.455, 2.2], [0.66, 0.68, -0.13, 0.39, 2.1], [0.8, 0.58, 0.02, 0.29, 2], [0.88, 0.46, 0.2, 0.16, 2]];
const dos = (x, k = 1) => { let i = 0; while (i < COQUE.length - 2 && COQUE[i + 1][0] < x) i++; const a = COQUE[i], b = COQUE[i + 1]; return a[k] + (b[k] - a[k]) * (x - a[0]) / (b[0] - a[0]); };
const ovale = ([x, h, b, w, e]) => Array.from({ length: 14 }, (_, j) => { const u = j / 14 * TAU, c = Math.cos(u), s = Math.sin(u), k = 2 / e; return [x, (h + b) / 2 + (h - b) / 2 * Math.sign(s) * Math.abs(s) ** k, w * Math.sign(c) * Math.abs(c) ** k * (1 - 0.1 * s)]; });
/** Ressort amorti pour tout ce qui ballotte. */
const mou = (k, c, x = 0) => ({ x, v: 0, go(to, dt) { for (let i = 0; i < 2; i++) { this.v += ((to - this.x) * k - this.v * c) * dt / 2; this.x += this.v * dt / 2; } return this.x; } });

/* ---------- conduite ---------- */
/** Vitesse de tangage (rad/s, + = se cabre) et couple de tangage. */
const tangage = (v) => v.w[0] * v.R[2] + v.w[1] * v.R[5] + v.w[2] * v.R[8], bascule = (v, a) => { v.w[0] += v.R[2] * a; v.w[1] += v.R[5] * a; v.w[2] += v.R[8] * a; };

export default {
  id: 'marmotte', name: 'Marmotte', pilote: { nom: 'Odile', espece: 'marmotte' }, devise: 'Livré frais, parfois à l\'envers.',
  notes: { puissance: 4, adherence: 3, stabilite: 1, autonomie: 3 },
  colors: [{ name: 'Menthe d\'alpage', main: '#3fb59a', accent: '#e8452c' }, { name: 'Airelle givrée', main: '#d8382f', accent: '#8ed2e4' }, { name: 'Myrtille', main: '#4a55c4', accent: '#ff7b86' }, { name: 'Arnica', main: '#f6bd2f', accent: '#7b3f98' }],
  son: { cyl: 1, bas: 46, haut: 240, rauque: 0.65, sifflet: 0 },
  spec: {
    mass: 430, size: [2.05, 1.2, 1.3], engine: { F: 4950, P: 47e3, vmax: 22.5, rev: 0.45, brake: 13 }, susp: { freq: 1.6, damp: 0.65, travel: 0.32 }, steer: { lat: 6.2, max: 0.48 }, align: { k: 70, c: 13, kAir: 24, cAir: 5 }, air: { up: 11, down: 11.6, damp: 0.6, max: 8.5 }, tank: 1, burn: 0.029, headV: 2.2,
    wheels: [{ pos: [AV, SOL + RF, 0], r: RF, w: 0.28, drive: 0, steer: 1 }, { pos: [-AR, SOL + RR, VOIE], r: RR, w: 0.34 }, { pos: [-AR, SOL + RR, -VOIE], r: RR, w: 0.34 }],
    // nez, sabot du ressort, patin de queue, capot, flancs, coins de benne
    spheres: [{ c: [0.62, 0.3, 0], r: 0.36 }, { c: [0.12, -0.49, 0], r: 0.2 }, { c: [-1.44, -0.5, 0], r: 0.12 }, { c: [0.3, 0.72, 0], r: 0.18 }, { c: [0.2, 0.1, 0.3], r: 0.24 }, { c: [0.2, 0.1, -0.3], r: 0.24 }, { c: [-1.32, 0.32, 0.46], r: 0.17 }, { c: [-1.32, 0.32, -0.46], r: 0.17 }],
    boxes: [{ c: [0.32, 0.17, 0], h: [0.67, 0.52, 0.47] }, { c: [-0.93, 0.08, 0], h: [0.56, 0.42, 0.6] }, { c: [-0.05, 0.92, 0], h: [0.26, 0.34, 0.3] }], head: { c: [0, 1.15, 0], r: 0.29 }, hitch: { front: [1.2, 0.1, 0], rear: [-1.5, -0.27, 0] },
  },
  ability: {
    name: 'Bond', desc: 'Le ressort se détend : un saut net, assiette tenue un instant. Roues au sol seulement.', time: 0.85, cooldown: 5,
    can: (v) => v.ground > 0,
    start(v) { v.v[1] += 6.2; },
    /** Assiette tenue pendant le saut, calée sur la pente où l'on va retomber. */
    tick(v, W, dt) { if (this.time - v.abOn > 0.15 && v.ground) { v.abOn = dt; return; } bascule(v, clamp(60 * wrapPi(Math.atan(W.terrain.slope(v.p[0] + v.v[0] * 0.45, 3)) - v.pitch) - 14 * tangage(v), -60, 60) * dt); },
    /** Caractère : le carburateur se noie quand elle se cabre trop (elle tousse, ne se retourne pas) ; en l'air, le gaz ne mord qu'après un court instant. */
    always(v, W, dt) {
      const d = v.abData; d.appui = v.input.ability ? (d.appui || 0) + dt : 0; if (v.abHold && !v.abOn && v.abT <= 0 && !v.ground && d.appui < 0.25) v.abHold = false;   // appui un rien trop tôt : le Bond part dès le contact
      if (v.ground && !v.wheels[0].on) { const p = W.terrain.slope(v.p[0] - 0.7, 1.2); v.boost *= 1 - 0.9 * clamp((v.pitch - Math.atan(p) + 0.15 * tangage(v) + 0.22 * Math.max(0, p) - 0.2) / 0.38, 0, 1); }
      else if (!v.ground && v.body <= 0 && v.airT < 0.25) bascule(v, -v.spec.air.up * v.input.gas * (1 - v.airT / 0.25) * dt);
    },
  },
  build(kit, look = {}) {
    const T = kit.THREE, main = look.main || this.colors[0].main, acc = look.accent || this.colors[0].accent, P = puppet(kit), { os, on } = P, O = [0, 0, 0], yF = SOL + RF, yR = SOL + RR, cotes = (f) => [1, -1].map(f);
    const peau = (b, rings, col, bouts = 3, o = { smooth: true }) => b.geo(skin(T, rings, bouts), O, col, o), boudin = (b, pts, col, seg, bouts = 3, o = { smooth: true }) => b.geo(hose(T, pts, seg, bouts), O, col, o), net = {};
    /* --- cabine en goutte, façon casque : crête, oreillettes, phare cyclope et sa paupière --- */
    const caisse = os(O); on(caisse, (b) => {
      peau(b, COQUE.map(ovale), main); teinte(b, C.creme, (x, y) => y < dos(x) * 0.25 + dos(x, 2) * 0.75);
      b.at([-0.06, 0.53, 0], [0, 0, 0.44], () => { b.torus(1, 0.13, O, C.cuir, { axis: 'y', scale: [0.35, 0.35, 0.33], seg: 15, tseg: 4, smooth: true }); b.geo(new T.CircleGeometry(1, 15), [0, 0.03, 0], C.nuit, { rot: [-Math.PI / 2, 0, 0], scale: [0.34, 0.32, 1] }); });
      peau(b, [0.36, 0.48, 0.66, 0.8].map((x) => { const y = dos(x); return [[x, y + 0.018, 0.075], [x, y + 0.018, -0.075], [x, y - 0.05, -0.09], [x, y - 0.05, 0.09]]; }), acc, 3, net);
      b.both((k) => b.at([0.16, 0.2, k * 0.5], [k * 0.08, k < 0 ? Math.PI : 0, 0], () => enseigne(b, acc)));
      b.lathe([[0.17, -0.1], [0.215, 0.05], [0.205, 0.12], [0.17, 0.12]], [0.8, 0.42, 0], C.acier, { axis: 'x', seg: 12, smooth: true });
      // patin de queue : la béquille qui racle quand elle se cabre trop
      boudin(b, [[-1.2, -0.28, 0, 0.035], [-1.33, -0.38, 0, 0.032], [-1.43, -0.56, 0, 0.03]], C.acier, 4, 0); peau(b, [[-1.26, -0.52], [-1.33, -0.6], [-1.46, -0.61], [-1.6, -0.53]].map(([x, y]) => [[x, y + 0.02, 0.08], [x, y + 0.02, -0.08], [x, y - 0.02, -0.08], [x, y - 0.02, 0.08]]), acc, 3, net);
      boudin(b, [[0, -0.24, 0.4, 0.04], [-0.5, -0.2, 0.42, 0.045], [-0.56, -0.195, 0.42, 0.09], [-1.04, -0.17, 0.42, 0.095], [-1.1, -0.165, 0.42, 0.045], [-1.4, -0.15, 0.43, 0.045]], C.acier, 5, 0);
      b.both((k) => { boudin(b, [[0.44, -0.14, k * 0.28, 0.032], [0.66, -0.25, k * 0.54, 0.032]], C.acier, 5, 0); b.box([0.2, 0.066, 0.15], [0.66, -0.25, k * 0.54], acc); });
    });
    const verre = kit.sculpt(); verre.T = T; boule(verre, 0.18, [0.915, 0.42, 0], '#fff3c4', [0.42, 1, 1], 12, 3, { t1: Math.PI / 2, cap: -Math.PI / 2, unlit: true }); caisse.add(verre.mesh());
    const paupiere = os([0.8, 0.42, 0], caisse); on(paupiere, (b) => peau(b, [0, 0.5, 0.95, 1.35].map((a) => Array.from({ length: 12 }, (_, j) => [0.815 + Math.cos(j / 12 * TAU) * 0.243 * Math.cos(a), 0.42 + 0.243 * Math.sin(a), Math.sin(j / 12 * TAU) * 0.243 * Math.cos(a)])), acc));
    const sortie = os([-1.4, -0.15, 0.43], caisse); on(sortie, (b) => { boudin(b, [[-1.34, -0.15, 0.43, 0.05], [-1.5, -0.12, 0.45, 0.06], [-1.6, -0.02, 0.47, 0.085], [-1.66, 0.07, 0.48, 0.15]], C.laiton, 8, 2); teinte(b, C.nuit, (x, y) => (y - 0.07) * 0.83 - (x + 1.66) * 0.55 > -0.01); });
    /* --- benne de charrette, foin, crosse de berger et clochette --- */
    on(caisse, (b) => {
      const bois = [C.bois2, C.bois, C.bois3]; b.geo(new T.PlaneGeometry(0.92, 0.96), [-0.915, -0.02, 0], C.bois2, { rot: [Math.PI / 2, 0, 0] }); b.geo(new T.PlaneGeometry(0.94, 1.12), [-0.93, 0.3, 0], C.foin2, { rot: [-Math.PI / 2, 0, 0] });
      for (let i = 0; i < 3; i++) { const y = 0.06 + i * 0.152, u = (y + 0.02) / 0.46, z = 0.47 + 0.13 * u; b.both((k) => b.box([0.93 + 0.11 * u, 0.162, 0.045], [-0.915 - 0.02 * u, y, k * z], bois[(i + (k < 0 ? 1 : 0)) % 3], { rot: [k * 0.275, 0, (hash(i, k + 3) - 0.5) * 0.03] })); b.box([0.045, 0.162, 2 * z + 0.02], [-1.37 - 0.09 * u, y, 0], bois[(i + 1) % 3], { rot: [0, 0, 0.2] }); }
      b.at([-1.44, 0.22, 0], [0, 0, 0.2], () => b.at(O, [0, -Math.PI / 2, 0], () => enseigne(b, acc))); b.box([0.045, 0.46, 1.06], [-0.45, 0.21, 0], C.bois, { rot: [0, 0, -0.07] }); b.both((k) => { for (const [x, x2] of [[-1.39, -1.48], [-0.46, -0.42], [-0.94, -0.95]]) boudin(b, [[x, -0.06, k * 0.5, 0.045], [x2, 0.5, k * 0.65, 0.045]], C.poteau, 4, 3, net); });
      b.ball(1, [-0.93, 0.32, 0], C.foin, { scale: [0.5, 0.17, 0.55], detail: 0 });
      for (let i = 0; i < 15; i++) { const a = i / 15 * TAU + hash(i, 1) * 0.35, d = 0.9 + hash(i, 2) * 0.2, h = 0.36 + hash(i, 3) * 0.24; b.cyl(0.055, 0, h, [-0.94 + Math.cos(a) * 0.5 * d, 0.47 + hash(i, 4) * 0.05, Math.sin(a) * 0.6 * d], i % 3 ? C.foin : C.foin2, { seg: 3, open: true, rot: [Math.sin(a) * (0.8 + hash(i, 5) * 0.8), 0, -Math.cos(a) * (0.8 + hash(i, 6) * 0.8)] }); }
      boudin(b, [[-1.38, 0, -0.54, 0.03], [-1.44, 0.8, -0.6, 0.028], [-1.41, 0.95, -0.6, 0.028], [-1.3, 1.02, -0.59, 0.027], [-1.19, 0.97, -0.58, 0.026], [-1.16, 0.88, -0.58, 0.024]], C.poteau, 4);
    });
    const cloche = os([-1.16, 0.88, -0.58], caisse); on(cloche, (b) => { peau(b, [[0.03, 0.88], [0.075, 0.81], [0.12, 0.67]].map(([r, y]) => Array.from({ length: 8 }, (_, j) => [-1.16 + Math.cos(j / 8 * TAU) * r, y, -0.58 + Math.sin(j / 8 * TAU) * r])), C.laiton); b.ball(0.035, [-1.16, 0.655, -0.58], C.poteau, { detail: 0 }); });
    const meules = [[[-0.76, 0.52, 0.2], [0, -0.5, 0.2], 0.33, 0.17, { dos: 1 }], [[-0.64, 0.53, -0.25], [0, 1.9, 0.12], 0.3, 0.16, { dos: 1 }], [[-1.13, 0.43, -0.14], [-1.45, 0.1, 0], 0.33, 0.16, { nu: 1, dos: 1 }], [[-1.1, 0.58, -0.16], [-1.67, 0.05, 0], 0.25, 0.16, { part: 1, vers: 4.05, dos: 1 }], [[-1.25, 0.5, 0.35], [-0.75, -0.55, 0], 0.17, 0.12, { croute: C.cire, dos: 1 }]].map(([at, rot, ...q]) => { const o = os(at, caisse); on(o, (b) => b.at(at, rot, () => meule(b, ...q))); o.y = o.vy = 0; return o; });
    /* --- trains : fourche télescopique, garde-boue suiveurs, demi-essieux --- */
    const HX = 0.76, HY = 0.12, fourche = os([AV, yF, 0]); on(fourche, (b) => { b.both((k) => { boudin(b, [[AV, yF, k * 0.2, 0.05], [AV + (HX - AV) * 0.95, yF + (HY - yF) * 0.95, k * 0.19, 0.05]], C.acier, 5); b.at([AV, yF, k * 0.24], [0, k < 0 ? Math.PI : 0, 0], () => { b.cyl(0.075, 0.055, 0.06, O, acc, { axis: 'z', seg: 6, open: true }); rond(b, 0.055, 0, 0, 0.03, acc, 6); }); }); b.geo(arche(T, [AV, yF, 0], RF + 0.05, 0.19, 0.35, 2.75), O, acc, { smooth: true }); });
    const ailes = cotes((k) => { const o = os([-AR, yR, k * VOIE]); on(o, (b) => { b.geo(arche(T, [-AR, yR, k * VOIE], RR + 0.05, 0.23, 0.45, 3), O, acc, { smooth: true }); b.box([0.07, 0.5, 0.03], [-AR, yR + 0.27, k * (VOIE - 0.2)], C.fer, { rot: [k * 0.06, 0, 0] }); }); return o; });
    const ponts = cotes((k) => { const o = os([-AR, yR, k * 0.08]); on(o, (b) => b.cyl(0.045, 0.045, VOIE - 0.1, [-AR, yR, k * (VOIE + 0.05) / 2], C.fer, { axis: 'z', seg: 5, open: true })); return o; }); on(caisse, (b) => b.ball(0.13, [-AR, yR + 0.02, 0], C.fer, { detail: 0 }));
    /* --- ressort du Bond : spires cousues entre le ventre et le sabot --- */
    const RX = 0.12, y0 = -0.3, y1 = -0.61, pied = os([RX, y1, 0]); on(caisse, (b) => boudin(b, Array.from({ length: 29 }, (_, i) => { const a = i / 8 * TAU; return [RX + Math.cos(a) * 0.125, y0 + (y1 - y0) * i / 28, Math.sin(a) * 0.125, 0.028]; }), C.creme, 3, 0), pied, (x, y) => (y0 - y) / (y0 - y1));
    on(pied, (b) => { b.cyl(0.18, 0.13, 0.06, [RX, y1 - 0.01, 0], acc, { seg: 10, open: true }); b.geo(new T.CircleGeometry(0.13, 10), [RX, y1 + 0.02, 0], acc, { rot: [-Math.PI / 2, 0, 0] }); b.cyl(0.2, 0.18, 0.05, [RX, y1 - 0.065, 0], C.nuit, { seg: 10, open: true }); b.geo(new T.CircleGeometry(0.2, 10), [RX, y1 - 0.09, 0], C.nuit, { rot: [Math.PI / 2, 0, 0] }); });
    /* --- guidon et pattes --- */
    const guidon = os([0.42, 0.7, 0], caisse); on(guidon, (b) => { boudin(b, [[0.46, 0.62, 0, 0.04], [0.38, 0.86, 0, 0.035]], C.acier, 5, 0); boudin(b, [[0.12, 0.78, 0.52, 0.028], [0.28, 0.84, 0.33, 0.028], [0.38, 0.87, 0.14, 0.03], [0.38, 0.87, -0.14, 0.03], [0.28, 0.84, -0.33, 0.028], [0.12, 0.78, -0.52, 0.028]], C.acier, 5, 0); b.both((k) => { boudin(b, [[0.25, 0.83, k * 0.37, 0.042], [0.09, 0.77, k * 0.56, 0.042]], C.cuir, 5); boule(b, 0.09, [0.2, 0.81, k * 0.43], C.poil2, [1, 0.9, 1.1], 6, 4); }); });
    /* --- Odile : tête large et plate, grosses joues, incisives, lunettes d'aviateur --- */
    const buste = os([-0.1, 0.36, 0]), X = -0.01, Y = 1.12, tete = os([-0.06, 0.82, 0], buste);
    on(buste, (b) => { boudin(b, [[-0.09, 0.36, 0, 0.28, 0.26], [-0.1, 0.5, 0, 0.29, 0.27], [-0.08, 0.68, 0, 0.25, 0.23], [-0.05, 0.86, 0, 0.13, 0.13]], C.laine, 10, 0); b.torus(0.16, 0.075, [-0.05, 0.82, 0], acc, { axis: 'y', scale: [1, 1, 1.1], seg: 10, tseg: 4, smooth: true, rot: [0, 0, 0.12] }); b.ball(0.085, [-0.22, 0.82, 0.06], acc, { detail: 0 }); });
    on(tete, (b) => {
      const k3 = [1.05, 0.9, 1.12], cal = 0.98; boule(b, 0.29, [X, Y, 0], C.poil2, k3, 12, 4, { t1: cal, cap: 0.12 }); boule(b, 0.29, [X, Y, 0], C.poil, k3, 12, 4, { t0: cal, cap: 0.12 });
      boule(b, 0.16, [X + 0.25, Y - 0.07, 0], C.museau, [0.9, 0.72, 1.05], 9, 5); boule(b, 0.06, [X + 0.385, Y - 0.005, 0], C.truffe, [0.8, 0.75, 1.3], 7, 4);
      b.both((k) => { b.box([0.035, 0.13, 0.058], [X + 0.345, Y - 0.215, k * 0.032], C.dent); b.at([X + 0.24, Y + 0.09, k * 0.135], [0, -k * 0.42, 0.12], () => { b.cyl(0.13, 0.13, 0.18, [-0.03, 0, 0], C.laiton, { axis: 'x', seg: 10, open: true }); for (const [r, x, c] of [[0.13, 0.06, C.laiton], [0.1, 0.064, C.dent]]) b.geo(new T.CircleGeometry(r, 10), [x, 0, 0], c, { rot: [0, Math.PI / 2, 0] }); }); });
      b.cyl(0.303, 0.286, 0.07, [X, Y + 0.075, 0], C.cuir, { open: true, seg: 12, smooth: true, scale: [1, 1, 1.067] });
    });
    const oreilles = os([X - 0.06, Y + 0.14, 0], tete); on(oreilles, (b) => b.both((k) => b.at([X - 0.08, Y + 0.19, k * 0.27], [k * 0.5, 0, 0], () => { b.cyl(0.08, 0.08, 0.05, O, C.poil2, { axis: 'x', seg: 8 }); b.geo(new T.CircleGeometry(0.052, 7), [0.028, 0, 0], C.joue, { rot: [0, Math.PI / 2, 0] }); })));
    const joues = cotes((k) => { const o = os([X + 0.04, Y - 0.1, k * 0.2], tete); on(o, (b) => boule(b, 0.225, [X + 0.09, Y - 0.155, k * 0.25], C.joue, [1.05, 0.95, 0.92], 10, 7)); return o; });
    const yeux = cotes((k) => { const at = [X + 0.305, Y + 0.1, k * 0.163], o = os(at, tete); on(o, (b) => b.at(at, [0, -k * 0.42, 0.12], () => { b.geo(new T.CircleGeometry(0.05, 8), [0.002, 0, 0], C.truffe, { rot: [0, Math.PI / 2, 0] }); b.geo(new T.CircleGeometry(0.017, 5), [0.007, 0.018, -k * 0.012], C.dent, { rot: [0, Math.PI / 2, 0] }); })); return o; });
    const bec = os([X + 0.2, Y - 0.15, 0], tete); on(bec, (b) => { boule(b, 0.125, [X + 0.255, Y - 0.27, 0], C.gueule, [1.05, 1.1, 0.95], 9, 4); boule(b, 0.14, [X + 0.25, Y - 0.285, 0], C.joue, [1.05, 1.1, 1], 9, 2, { t0: 2.05 }); boule(b, 0.065, [X + 0.325, Y - 0.325, 0], C.langue, [1, 0.65, 1.05], 6, 3); });
    for (const k of [1, -1]) on(buste, (b) => boudin(b, [[-0.08, 0.7, k * 0.14, 0.11], [-0.02, 0.66, k * 0.31, 0.105], [0.08, 0.68, k * 0.41, 0.09], [0.18, 0.79, k * 0.42, 0.075]], C.laine, 7, 0), guidon, (x) => (x + 0.05) / 0.2);
    const jambes = cotes((k) => { const o = os([0.38, -0.02, k * 0.4]); on(o, (b) => { boudin(b, [[0.32, 0.02, k * 0.36, 0.1], [0.48, -0.05, k * 0.5, 0.09], [0.6, -0.15, k * 0.53, 0.065]], C.poil, 6, 0); boule(b, 0.1, [0.69, -0.16, k * 0.54], C.poil2, [1.6, 0.6, 0.85], 7, 4); }); return o; });
    /* --- foulard : ruban cousu sur une chaîne d'os --- */
    const N = 6, LF = 0.15, fx = (i) => -0.24 - i * LF, fil = []; for (let i = 0; i < N; i++) { fil.push(os([fx(i), 0.82, 0.06], i ? fil[i - 1] : buste)); fil[i].a = 0.5; }
    for (let i = 0; i < N - 1; i++) on(fil[i], (b) => peau(b, [i, i + 1].map((j) => { const x = fx(j), w = 0.05 + j * 0.02, z = 0.06 + (j % 2) * 0.03; const q = j === N - 1 ? 0.09 : 0; return [[x - q, 0.82 + w, z + 0.012], [x - q, 0.82 + w, z - 0.012], [x + q, 0.82 - w, z - 0.012], [x + q, 0.82 - w, z + 0.012]]; }), acc, i === N - 2 ? 2 : 0, net), fil[i + 1], (x) => (fx(i) - x) / LF);
    P.mesh(); tete.scale.setScalar(1.12); const wheels = this.spec.wheels.map((w, i) => roue(kit, w.r, w.w, i ? [i > 1 ? -1 : 1] : [1, -1], acc));
    const NB = 4, fumee = new T.InstancedMesh(new T.SphereGeometry(1, 5, 4), kit.mat(C.fumee), NB), bouffees = Array.from({ length: NB }, () => ({ t: 1, T: 1, p: [0, 0, 0], v: [0, 0, 0] })); fumee.frustumCulled = false; fumee.visible = false; P.root.add(fumee);

    /* ---------- tout ce qui bouge ---------- */
    const temps = this.ability?.time || 1, Z = new T.Vector3(0, 0, 1), axe = new T.Vector3(HX - AV, HY - yF, 0).normalize(), rake = Math.atan2(HY - yF, HX - AV), Q1 = new T.Quaternion(), Q2 = new T.Quaternion(), M4 = new T.Matrix4(), S = { joue: mou(190, 9), dodo: mou(120, 14, 0.2), bec: mou(260, 20), penche: mou(90, 13), cloche: mou(70, 2.2), sabot: mou(420, 13), pot: mou(500, 16) };
    let h = 0, pv = null, felt = [0, 11, 0], air = 0, cri = 0, lacet = -0.72, toux = 0.5, ib = 0; const mets = (b, x = 0, y = 0, z = 0) => b.position.set(b.rest.x + x, b.rest.y + y, b.rest.z + z);
    const anim = (v, dt) => {
      dt = Math.min(dt, 0.05); const t = h += dt, R = v.R, loc = (a) => [0, 1, 2].map((j) => R[j] * a[0] + R[3 + j] * a[1] + R[6 + j] * a[2]), vl = loc(v.v), sp = Math.hypot(...v.v), ko = v.ko ? 1 : 0, st = wheels[0].rotation.y, mix = (a, b, k) => damp(a, b, k, dt);
      // accélération ressentie par la cargaison, les joues et la clochette (au repos : 11 vers le haut)
      if (dt > 0.002) { const a = pv ? v.v.map((x, i) => clamp((x - pv[i]) / dt, -70, 70)) : O; pv = [...v.v]; const f = loc([a[0], a[1] + 11, a[2]]); felt = felt.map((x, i) => mix(x, f[i], 30)); }
      const G = felt[1] / 11 - 1, saut = v.abOn > 0; air = mix(air, v.airT > 0.1 ? 1 : 0, 12); cri = mix(cri, ko ? 0.55 : saut || v.airT > 0.22 ? 1 : 0, 14);
      const tremble = (ko ? 0 : 0.0035 + v.thr * 0.003) * Math.sin(t * 83); mets(caisse, 0, tremble, 0);
      // trains
      fourche.position.copy(wheels[0].position); Q1.setFromAxisAngle(axe, st); Q2.setFromAxisAngle(Z, Math.atan2(HY - fourche.position.y, HX - fourche.position.x) - rake); fourche.quaternion.copy(Q2).multiply(Q1);
      ailes.forEach((a, i) => { a.position.copy(wheels[i + 1].position); ponts[i].rotation.x = (i ? 1 : -1) * Math.atan2(a.position.y - yR, VOIE - 0.08); });
      // Bond : le sabot jaillit, rebondit, rentre
      const u = temps - v.abOn; if (saut && u < 0.05) S.sabot.v = Math.max(S.sabot.v, 14); mets(pied, 0, -0.62 * clamp(S.sabot.go(saut && u < 0.3 ? 1 : 0, dt), -0.12, 1.12) + tremble, 0);
      // Odile
      const recul = S.penche.go(ko ? 0.42 : 0.1 * v.thr - 0.2 * (v.input.brake || 0) + 0.12 * air + clamp(-v.pitch, -0.6, 0.6) * 0.3, dt), arret = sp < 1 && !air;
      mets(buste, -0.02 * air, 0.075 * air + clamp(-G, -2, 1) * 0.018, 0); buste.rotation.set(-st * 0.35, 0, recul); lacet = mix(lacet, ko ? -1.05 : cri > 0.5 ? -1 : arret ? (t % 5.5 < 2.6 ? -0.95 : 0) : t % 6.5 < 1.4 ? -1 : -0.72 + st * 0.6, 7);
      tete.rotation.set(ko * Math.sin(t * 3) * 0.25 + Math.sin(t * 47) * 0.02 * cri, lacet, clamp(-v.pitch * 0.45, -0.5, 0.5) - recul * 0.6 + ko * 0.2 + 0.12 * cri, 'YZX'); mets(tete, 0, clamp(-G, -2.5, 1) * 0.02, 0);
      const j = S.joue.go(clamp(-G * 0.05, -0.11, 0.075), dt), gonfle = 1 + 0.1 * air + 0.05 * Math.sin(t * 38) * cri; joues.forEach((o, i) => { mets(o, -Math.min(sp, 22) * 0.0022, j * (i ? 1 : 0.92), 0); o.scale.set(gonfle, gonfle * (1 + j), gonfle); o.rotation.x = (i ? -1 : 1) * j * 1.6; });
      const cr = S.bec.go(cri + (arret && !ko && t % 7 > 5 ? 0.1 * (1 + Math.sin(t * 16)) : 0), dt); bec.scale.set(0.72 + 0.33 * cr, 0.42 + 0.68 * cr, 0.62 + 0.38 * cr); bec.rotation.z = -0.25 * cr; oreilles.rotation.z = Math.min(sp, 20) * 0.022 + 0.05 * Math.sin(t * 31) * Math.min(1, sp / 9) + ko * 0.6;
      yeux.forEach((o, i) => { const y = ko ? Math.sin(t * 8 + i * 3) * 0.035 : 0, z = ko ? Math.cos(t * 8 + i * 3) * 0.035 : 0.02 * Math.sin(lacet); o.scale.setScalar(ko ? 1.1 : 1 - 0.42 * cri); mets(o, z * (i ? 0.41 : -0.41) - y * 0.12, y, z * 0.91); });   // glissent dans le plan du verre
      jambes.forEach((o, i) => { o.rotation.z = air * (0.45 + 0.3 * Math.sin(t * 15 + i * 2.4)); o.rotation.y = (i ? 1 : -1) * air * 0.25; }); guidon.rotation.set(0, st * 1.1, tremble * 1.5);
      paupiere.rotation.z = S.dodo.go(ko ? -0.45 : t % 4.3 < 0.11 ? -0.6 : 0.16 + 0.5 * v.thr + 0.75 * cri, dt);
      // foulard : pend sur les meules à l'arrêt, claque au vent
      const vent = clamp(sp / 7, 0, 1) * (1 - 0.7 * ko), cap = Math.atan2(vl[1], Math.max(vl[0], 0.5)); let pa = 0, py = 0; fil.forEach((o, i) => { const pend = [0.95, 0.5, 0.2, 0.05, -0.1, 0][i] + 0.05 * Math.sin(t * 1.7 - i); o.a = mix(o.a, clamp(pend * (1 - vent) + cap * vent, -1.7, 1) + vent * Math.sin(t * 13 - i * 1.15) * (0.1 + i * 0.07), 17 - i * 1.6); const y = vent * Math.sin(t * 9 - i * 0.9) * (0.08 + i * 0.05) - 0.1; o.rotation.set(0, y - py, o.a - pa - (i ? 0 : recul)); pa = o.a; py = y; });
      // meules et clochette
      meules.forEach((o, i) => { o.vy -= (11 + (1.6 + i * 0.25) * (felt[1] - 11) + o.y * 40) * dt; o.y += o.vy * dt; if (o.y < 0) { o.y = 0; o.vy = o.vy < -0.6 ? -o.vy * 0.34 : 0; } o.y = Math.min(o.y, 0.3); mets(o, 0, o.y, 0); o.rotation.set((i % 2 ? 1 : -1) * o.y * 0.7, 0, (i % 3 - 1) * o.y * 0.9); });
      cloche.rotation.set(0.25 * Math.sin(t * 5.1) * Math.min(1, sp / 6), 0, S.cloche.go(Math.atan2(-felt[0], Math.max(felt[1], 4)), dt));
      // échappement qui tousse : au ralenti par quintes, à gros bouillons quand le moteur se noie (cabrage)
      const noye = v.boost < 0.93 && v.thr > 0.3 && !saut; toux -= dt; if (toux < 0 && !(v.fuel <= 0)) { ib++; toux = ko ? 0.16 : noye ? 0.09 : v.thr > 0.2 ? 0.2 : [0.16, 0.2, 1.5][ib % 3]; S.pot.v = 5; const b = bouffees[ib % NB], h = (k) => hash(ib, k) - 0.5; b.p = v.pt([-1.72, 0.16, 0.49]); b.v = [0, 1, 2].map((i) => v.v[i] * 0.55 - R[i * 3] * 1.6 + h(i) * 0.9 + (i === 1 ? 1.3 : 0)); b.t = 0; b.T = 0.5 + h(5) * 0.3; b.s = (noye || ko ? 0.2 : 0.13) + h(6) * 0.05; }
      sortie.scale.setScalar(1 + clamp(S.pot.go(0, dt), -0.2, 0.4)); fumee.visible = false; bouffees.forEach((b, i) => { let s = 1e-4; if (b.t < b.T) { b.t += dt; const k = b.t / b.T; s = Math.max(1e-4, b.s * (0.5 + 1.3 * k) * Math.min(1, (1 - k) * 2.2)); b.p = b.p.map((x, n) => x + b.v[n] * dt); fumee.visible = true; } const q = loc(b.p.map((x, n) => x - v.p[n])); M4.makeRotationFromEuler(new T.Euler(i, b.t * 3, i * 2)).scale(new T.Vector3(s, s, s)).setPosition(...q); fumee.setMatrixAt(i, M4); }); fumee.instanceMatrix.needsUpdate = true;
    };
    return { body: P.root, wheels, anim };
  },
};
