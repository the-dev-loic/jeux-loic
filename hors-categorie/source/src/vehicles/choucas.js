// Choucas : petit 4×4 d'alpage, le véhicule des débuts. Équilibré, haut sur pattes, bondissant, il pardonne.
// Idée du dessin : une voiture-oiseau. Phares = yeux à paupières, pare-chocs = bec, ailes = vraies ailes à trois plumes.
import { clamp, lerp, smooth, damp } from '../core/math.js';

const PI = Math.PI, Q = PI / 2, TAU = PI * 2, { sin, cos, abs, min, max, sign, hypot } = Math;
const BEC = '#f8b41c', ORANGE = '#ea7f2a', LANGUE = '#e4472f', PLUME = '#3a3563', PLUME2 = '#574f90', NUIT = '#2d2748', PNEU = '#2b2542';
const BOIS = '#dba35f', BOIS2 = '#a8682f', CUIR = '#9a4d2d', CREME = '#fdeecd', ACIER = '#8d87ab', ACIER2 = '#5b5480', VERRE = '#d5eef2';
const RX = 1, RY = -0.46, RZ = 0.76, R = 0.5, LR = 0.33;   // moyeux : ±x, hauteur, ±z ; rayon et largeur des roues
const PH = [1.27, 0.31, 0.375], RP = 0.23;                 // centre et rayon des phares
const TV = 2.6;                                            // durée de la voile (s)

/* ---------- outils de forme ---------- */
/** Peau tendue sur une grille G[i][j] : normales lissées, sauf aux plis de plus de `crease` rad. color(i,j) → couleur ou null (trou). */
function skin(b, G, color, { loop = true, crease = 0.65, ...o } = {}) {
  const F = [], at = new Map(), n = G[0].length, seuil = cos(crease), key = (p) => p.map((x) => Math.round(x * 1e3)).join();
  const tri = (p, q, r, k) => {
    const u = q.map((x, i) => x - p[i]), v = r.map((x, i) => x - p[i]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], aire = hypot(...N);
    if (aire < 1e-6) return; const f = { v: [p, q, r], N: N.map((x) => x / aire), aire, k }; F.push(f); for (const w of f.v) { const c = key(w); at.get(c)?.push(f) || at.set(c, [f]); }
  };
  for (let i = 0; i < G.length - 1; i++) for (let j = 0; j < (loop ? n : n - 1); j++) { const k = color(i, j), l = (j + 1) % n; if (k) { tri(G[i][j], G[i + 1][j], G[i + 1][l], k); tri(G[i][j], G[i + 1][l], G[i][l], k); } }
  for (const k of new Set(F.map((f) => f.k))) {
    const P = [], N = []; for (const f of F) if (f.k === k) for (const p of f.v) {
      const s = [0, 0, 0]; for (const g of at.get(key(p))) if (g.N[0] * f.N[0] + g.N[1] * f.N[1] + g.N[2] * f.N[2] > seuil) for (let i = 0; i < 3; i++) s[i] += g.N[i] * g.aire;
      const l = hypot(...s); P.push(...p); N.push(...s.map((x) => x / l));
    }
    const { BufferGeometry, Float32BufferAttribute: A } = b.THREE, g = new BufferGeometry(); g.setAttribute('position', new A(P, 3)); g.setAttribute('normal', new A(N, 3)); b.geo(g, [0, 0, 0], k, { ...o, smooth: true });
  } return b;
}
/** Demi-section [[z,y],…] (bas → haut) complétée par symétrie, à l'abscisse x. */
const ring = (x, half) => [...half.map(([z, y]) => [x, y, z]), ...half.slice(1, -1).reverse().map(([z, y]) => [x, y, -z])];
const suite = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const atelier = (kit) => { const b = kit.sculpt(); b.THREE = kit.THREE; return b; };
const disque = (b, r, n, pos, color, o) => b.geo(new b.THREE.CircleGeometry(r, n), pos, color, o);

/** Nappe animée : n bandes de m rangées de J points en boucle, couleur et pli nets par bande. maj(f) avec f(bande, fraction, j) → [x,y,z]. */
function nappe(kit, n, m, J, color, flat) {
  const T = kit.THREE, V = n * m * J, P = new Float32Array(V * 3), C = new Float32Array(V * 3), I = [], c = new T.Color(), g = new T.BufferGeometry();
  for (let a = 0; a < n; a++) { c.set(color(a)); for (let r = 0; r < m; r++) for (let j = 0; j < J; j++) { const o = (a * m + r) * J, i = o + j, k = o + (j + 1) % J; c.toArray(C, i * 3); if (r < m - 1) I.push(i, i + J, k + J, i, k + J, k); } }
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setIndex(I);
  const M = new T.Mesh(g, kit.mat('#fff', { vertex: true, flat: !!flat })); M.castShadow = true; M.frustumCulled = false;
  M.maj = (f) => { for (let a = 0, i = 0; a < n; a++) for (let r = 0; r < m; r++) for (let j = 0; j < J; j++, i += 3) P.set(f(a, r / (m - 1), j), i); g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }; return M;
}
/** Tiges animées (bras, amortisseurs, suspentes) en un seul appel de dessin. pose(i, A, B, rayon) */
function tiges(kit, colors) {
  const T = kit.THREE, g = new T.CylinderGeometry(1, 1, 1, 4, 1, true).rotateZ(-Q).translate(0.5, 0, 0), M = new T.InstancedMesh(g, kit.mat('#fff'), colors.length), m = new T.Matrix4(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3();
  colors.forEach((c, i) => M.setColorAt(i, new T.Color(c))); M.castShadow = true; M.frustumCulled = false;
  M.pose = (i, A, B, r) => { X.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); Y.set(0.31, 0.2, 0.93).cross(X).normalize(); Z.crossVectors(X, Y).normalize().multiplyScalar(r); Y.multiplyScalar(r); M.setMatrixAt(i, m.makeBasis(X, Y, Z).setPosition(...A)); M.instanceMatrix.needsUpdate = true; }; return M;
}

/* ---------- carrosserie ---------- */
// Stations de l'arrière vers l'avant : [x, demi-largeur basse, demi-largeur haute, bas, ceinture, sommet (ou plancher si l'habitacle est ouvert), ouvert]
const COQUE = [
  [-1.38, 0.02, 0.03, 0, 0.03, 0.06], [-1.35, 0.3, 0.38, -0.22, 0.32, 0.47], [-1.3, 0.42, 0.53, -0.3, 0.47, 0.67], [-1.17, 0.48, 0.6, -0.37, 0.56, 0.82],
  [-0.92, 0.52, 0.65, -0.43, 0.61, 0.92], [-0.62, 0.55, 0.68, -0.44, 0.6, 0.91], [-0.42, 0.55, 0.685, -0.44, 0.55, 0.81],
  [-0.41, 0.55, 0.685, -0.44, 0.55, -0.14, 1], [-0.2, 0.56, 0.7, -0.44, 0.39, -0.14, 1], [0.1, 0.56, 0.7, -0.44, 0.33, -0.14, 1], [0.45, 0.5, 0.65, -0.44, 0.47, -0.14, 1],
  [0.46, 0.5, 0.65, -0.44, 0.47, 0.65], [0.78, 0.43, 0.59, -0.43, 0.48, 0.7], [1.08, 0.41, 0.55, -0.4, 0.45, 0.67],
  [1.25, 0.38, 0.49, -0.34, 0.37, 0.57], [1.36, 0.31, 0.4, -0.27, 0.23, 0.41], [1.42, 0.17, 0.24, -0.18, 0.08, 0.2], [1.44, 0.01, 0.02, -0.05, -0.01, 0],
];
function section([x, wl, wu, yb, ys, yt, open]) {
  const H = ys - yb, D = yt - ys, w = wu * 0.93, bas = [[0, yb], [wl * 0.8, yb], [wl, yb + 0.12 * H], [wu, yb + 0.6 * H], [w, ys]];
  return ring(x, open ? [...bas, [w - 0.07, ys + 0.012], [w - 0.1, yt], [0, yt]] : [...bas, [wu * 0.72, ys + D * 0.64], [wu * 0.38, ys + D * 0.93], [0, yt]]);
}
/** Flanc de la caisse : z à l'abscisse x et à la hauteur y. */
function flanc(x, y) {
  let i = 0; while (i < COQUE.length - 2 && COQUE[i + 1][0] < x) i++; const u = clamp((x - COQUE[i][0]) / (COQUE[i + 1][0] - COQUE[i][0]), 0, 1);
  const z = (S) => { let j = 1; while (j < 6 && y > S[j + 1][1]) j++; return lerp(S[j][2], S[j + 1][2], clamp((y - S[j][1]) / (S[j + 1][1] - S[j][1] || 1), 0, 1)); };
  return lerp(z(section(COQUE[i])), z(section(COQUE[i + 1])), u);
}
function coque(b, { main, accent }) {
  skin(b, COQUE.map(section), (i, j) => { // flancs `main`, dessus `accent`, dessous et habitacle sombres
    const s = j < 7 ? j : 13 - j, a = COQUE[i][6], c = COQUE[i + 1][6]; if (!i || i > COQUE.length - 3) return main; if (s < 2) return NUIT; if (s < 4) return main; return !a !== !c || (a && s > 4) ? NUIT : accent;
  }, { crease: 0.95 });
  // ailes : nappe épaisse balayée autour de la roue, étirée vers l'arrière, dessous sombre
  for (const [cx, a0, a1, fuite] of [[RX, 36, 164, 0.05], [-RX, 22, 148, 0.02]]) b.both((k) => {
    const n = 7, sec = (i) => { // première et dernière sections refermées sur elles-mêmes
      const u = clamp((i - 1) / n, 0, 1), t = lerp(a0, a1, u) * PI / 180, bout = i === 0 || i === n + 2, r = 0.685 + 0.03 * sin(u * PI) + fuite * u * u, zo = 0.88 + 0.09 * sin(min(1, u * 1.1 + 0.12) * PI) ** 0.7;
      return [[r - 0.12, 0.44], [r, 0.63], [r, 0.79], [r - 0.07, zo - 0.02], [r - 0.165, zo], [r - 0.13, 0.44]].map(([q, z]) => { const p = bout ? r - 0.08 : q; return [cx + cos(t) * p, RY + sin(t) * p, bout ? 0.72 : z]; });
    }; skin(b, suite(n + 3, sec), (i, j) => (j > 3 && i && i < n + 1 ? NUIT : accent), { scale: [1, 1, k], crease: 0.8 });
  });
  // trois plumes couchées sur la portière, qui prolongent l'aile avant
  b.both((k) => { for (const [y, x0, x1] of [[0.135, 0.42, -0.4], [0, 0.4, -0.3], [-0.135, 0.37, -0.18]]) skin(b, [[0, 0.012], [0.07, 0.042], [0.24, 0.058], [1, 0.06]].map(([u, h]) => { const x = lerp(x1, x0, u), z = flanc(x, y); return [[x, y - h, z - 0.03], [x, y - h, z + 0.035], [x, y + h, z + 0.03], [x, y + h, z - 0.03]]; }), (i, j) => (j < 3 ? accent : null), { scale: [1, 1, k], crease: 0.5 }); });
  // sangle de capot
  skin(b, [0.84, 0.92].map((x) => section(COQUE[12].slice(0, 6).map((v, i) => lerp(v, COQUE[13][i], (x - 0.78) / 0.3))).slice(3, 12).map(([, y, z]) => [x, y * 1.01 + 0.008, z * 1.03])), () => CUIR, { loop: false });
}
function museau(b, { accent }) { // bec-pare-chocs, barre, anneau, sabot, phares
  skin(b, [[1.3, 0.29, 0.13, -0.12], [1.52, 0.2, 0.09, -0.105], [1.67, 0.1, 0, -0.11], [1.76, 0.012, -0.125, -0.14]].map(([x, w, t, y]) => ring(x, [[0, y], [w * 0.9, y], [w, y + (t - y) * 0.35], [w * 0.5, y + (t - y) * 0.85], [0, t]])), () => BEC, { crease: 0.7 });
  skin(b, [[1.3, 0.22, -0.15, -0.26], [1.52, 0.14, -0.145, -0.23], [1.62, 0.012, -0.15, -0.165]].map(([x, w, t, y]) => ring(x, [[0, y], [w, y + 0.02], [w, t], [0, t]])), () => ORANGE);
  b.tube([[1.16, -0.31, -0.45], [1.46, -0.34, -0.36], [1.52, -0.34, 0], [1.46, -0.34, 0.36], [1.16, -0.31, 0.45]], 0.045, ACIER, { seg: 4, steps: 5, tension: 0.3 });
  b.box([0.1, 0.1, 0.05], [1.575, -0.34, 0], BEC).box([0.5, 0.03, 0.56], [1.22, -0.38, 0], ACIER, { rot: [0, 0, 0.2] });
  b.both((k) => { // cuve, cerclage sombre, verre lumineux, et le cache-ampoule d'époque qui sert de pupille
    const [x, y, z] = PH, c = [x, y, k * z], o = { axis: 'x', seg: 12 }; b.lathe([[0.1, -0.26], [RP * 0.93, -0.08], [RP, 0.03]], c, accent, { ...o, smooth: true }).lathe([[RP, 0.03], [RP * 0.82, 0.06]], c, NUIT, o);
    b.lathe([[RP * 0.83, 0.055], [RP * 0.5, 0.1], [0, 0.11]], c, '#fff0b4', { ...o, unlit: true }); disque(b, RP * 0.3, 8, [x + 0.118, y - 0.01, k * (z - 0.02)], NUIT, { rot: [0, Q, 0] });
  });
}
function habitacle(b, { accent }) { // pare-brise en deux volets avec reflets, siège, arceau
  b.tube([[0.5, 0.52, -0.53], [0.435, 0.82, -0.49], [0.42, 0.89, -0.4], [0.42, 0.89, 0.4], [0.435, 0.82, 0.49], [0.5, 0.52, 0.53]], 0.034, accent, { seg: 4, steps: 9, tension: 0.2 }).box([0.03, 0.3, 0.035], [0.453, 0.75, 0], accent, { rot: [0, 0, 0.21] });
  b.both((k) => { for (const [z, w] of [[0.16, 0.1], [0.3, 0.035]]) { const P = [[0.476, 0.65, k * z], [0.43, 0.86, k * (z + 0.09)], [0.43, 0.86, k * (z + 0.09 + w)], [0.476, 0.65, k * (z + w)]]; for (const G of [[[P[0], P[1]], [P[3], P[2]]], [[P[0], P[3]], [P[1], P[2]]]]) skin(b, G, () => VERRE, { loop: false, unlit: true }); } });
  b.box([0.13, 0.74, 0.6], [-0.33, 0.28, 0], CUIR, { rot: [0, 0, 0.14], taper: [0.8, 0.82] });
  b.tube([[-0.6, 0.62, -0.57], [-0.68, 1.16, -0.54], [-0.735, 1.51, -0.36], [-0.745, 1.6, 0], [-0.735, 1.51, 0.36], [-0.68, 1.16, 0.54], [-0.6, 0.62, 0.57]], 0.052, accent, { seg: 5, steps: 10, tension: 0.4 });
}
function chargement(b, { main, voile }) { // voile roulée, galerie, caisse en bois, luge dressée comme une queue
  const rond = (z, r) => suite(6, (j) => [-0.53 + cos(j / 6 * TAU) * r, 0.97 - sin(j / 6 * TAU) * r, z * 0.3]);
  skin(b, [rond(-1, 0), rond(-1, 0.1), rond(-0.62, 0.12), rond(-0.42, 0.12), rond(0.42, 0.12), rond(0.62, 0.12), rond(1, 0.1), rond(1, 0)], (i) => (i === 2 || i === 4 ? BEC : voile));
  b.both((k) => { b.box([0.82, 0.045, 0.045], [-1.05, 0.97, k * 0.35], ACIER); for (const x of [-0.8, -1.17]) b.box([0.045, 0.24, 0.045], [x, 0.87, k * 0.34], ACIER); });
  for (const x of [-0.74, -0.95, -1.16, -1.4]) b.box([0.11, 0.035, 0.78], [x, 1, 0], BOIS2);
  for (const y of [1.07, 1.17]) b.box([0.44, 0.085, 0.54], [-1.18, y, 0], BOIS2); b.geo(new b.THREE.PlaneGeometry(0.38, 0.48), [-1.18, 1.217, 0], NUIT, { rot: [-Q, 0, 0] });
  b.both((k) => { b.tube([[-0.74, 1.07], [-1.4, 1.27], [-1.62, 1.37], [-1.7, 1.49], [-1.63, 1.59]].map(([x, y]) => [x, y, k * 0.19]), 0.028, BOIS, { seg: 3, steps: 7 }); for (const x of [-0.86, -1.32]) b.box([0.035, 0.15, 0.035], [x, 1.18 + (-0.86 - x) * 0.3, k * 0.19], BOIS); });
  for (const z of [-0.17, 0, 0.17]) b.box([0.8, 0.03, 0.125], [-1.08, 1.32, z], z ? BOIS : main, { rot: [0, 0, -0.294] });
}
function poupe(b, { main, accent, voile }) { // roue de secours au blason de montagne, barre, crochet, échappement, feux, bavettes, hublots
  b.at([-1.48, 0.24, 0], [0, 0, -0.08], () => {
    b.lathe([[0.24, -0.1], [0.37, -0.1], [0.41, 0], [0.36, 0.12]], [0, 0, 0], PNEU, { axis: 'x', seg: 13 }).lathe([[0, -0.15], [0.24, -0.135], [0.32, -0.085]], [0, 0, 0], accent, { axis: 'x', seg: 13 });
    b.at([-0.152, 0, 0], [0, -Q, 0], () => { b.plate([[-0.22, -0.1], [0.22, -0.1], [0.1, 0.06], [0.04, 0], [-0.06, 0.13]], 0.016, [0, 0, 0], main); disque(b, 0.05, 8, [0.12, 0.13, 0.004], BEC); });
  });
  b.box([0.08, 0.08, 1.02], [-1.5, -0.33, 0], ACIER, { taper: [0.8, 0.94] }).box([0.42, 0.06, 0.34], [-1.3, -0.33, 0], ACIER, { taper: [1, 0.8] }).box([0.1, 0.1, 0.06], [-1.56, -0.33, 0], BEC).cyl(0.05, 0.06, 0.4, [-1.42, -0.44, 0.3], ACIER, { axis: 'x', seg: 5 });
  b.both((k) => {
    b.cyl(0.1, 0.09, 0.14, [-1.55, -0.05, k * 0.77], accent, { axis: 'x', seg: 8, open: true }); disque(b, 0.095, 8, [-1.617, -0.05, k * 0.77], '#ff4a34', { rot: [0, -Q, 0], unlit: true });
    b.at([-1.58, -0.2, k * 0.77], [0, Q, 0], () => b.plate([[-0.15, 0.14], [0.15, 0.14], [0.17, -0.3], [0.13, -0.36], [0.085, -0.35], [0.06, -0.28], [0.045, -0.38], [0, -0.41], [-0.045, -0.38], [-0.06, -0.28], [-0.085, -0.35], [-0.13, -0.36], [-0.17, -0.3]], 0.03, [0, 0, 0], voile));
    b.at([-0.84, 0.36, k * flanc(-0.84, 0.36)], [0, k > 0 ? 0 : PI, 0], () => { b.lathe([[0.18, -0.03], [0.165, 0.03]], [0, 0, 0], accent, { axis: 'z', seg: 11 }); disque(b, 0.165, 11, [0, 0, 0.03], accent); disque(b, 0.115, 11, [0, 0, 0.034], NUIT); b.geo(new b.THREE.PlaneGeometry(0.035, 0.14), [-0.03, 0.02, 0.037], VERRE, { rot: [0, 0, -0.6], unlit: true }); });
  });
  for (const x of [-RX, RX]) b.box([0.26, 0.24, 0.3], [x, RY + 0.01, 0], ACIER, { taper: [0.7, 0.7] }); b.cyl(0.045, 0.045, 1.8, [0, RY - 0.02, 0], ACIER, { axis: 'x', seg: 5, open: true }); // ponts et transmission
}
function roue(kit, moyeu, jante, cote) { // gros crampons décalés, jante percée, moyeu ; `cote` = signe de la face visible
  const b = atelier(kit), n = 14, w = LR, o = { axis: 'z', seg: n }, lug = new kit.THREE.BoxGeometry(0.12, 0.06, w * 0.53); lug.setIndex([...lug.index.array].filter((_, i) => i < 18 || i > 23)); // sans la face cachée
  return b.at([0, 0, 0], [0, cote < 0 ? PI : 0, 0], () => {
    b.lathe([[R * 0.55, -w * 0.4], [R * 0.93, -w * 0.5], [R * 0.93, w * 0.46], [R * 0.62, w * 0.46]], [0, 0, 0], PNEU, o);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; b.geo(lug, [cos(a) * (R - 0.03), sin(a) * (R - 0.03), (i % 2 ? 0.25 : -0.25) * w], PNEU, { rot: [0, 0, a - Q] }); }
    b.lathe([[R * 0.63, w * 0.48], [R * 0.2, w * 0.36]], [0, 0, 0], jante, o).lathe([[R * 0.24, w * 0.34], [R * 0.18, w * 0.56], [0, w * 0.6]], [0, 0, 0], moyeu, { axis: 'z', seg: 6 });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; disque(b, R * 0.105, 5, [cos(a) * R * 0.42, sin(a) * R * 0.42, w * 0.445], NUIT); } disque(b, R * 0.6, 9, [0, 0, -w * 0.38], NUIT, { rot: [0, PI, 0] });
  });
}
function paupieres(kit, main) { // deux coques qui pivotent sur l'axe commun des phares ; regard doux, un peu tombant
  const b = atelier(kit), r = RP + 0.038, G = [0.06, 0.66, 1.26, 2].map((a) => suite(8, (j) => { const t = (j / 7 - 0.5) * PI; return [cos(a) * cos(t) * r * 0.86, sin(a) * cos(t) * r, sin(t) * r]; }));
  return b.both((k) => b.at([0, 0, k * PH[2]], [k * -0.2, 0, 0], () => skin(b, G, () => main, { loop: false, crease: 1.4 })));
}

/* ---------- Ursin, le chocard ---------- */
function buste(kit, voile) { // origine : assise du siège ; buste, ailes-bras découpées en plumes, volant, tour d'écharpe
  const b = atelier(kit); b.lathe([[0.2, -0.06], [0.29, 0.16], [0.27, 0.4], [0.16, 0.64]], [0, 0, 0], PLUME, { seg: 9, smooth: true, scale: [0.9, 1, 1.08] });
  const aile = [[-0.1, 0.13], [0.08, 0.16], [0.26, 0.11], [0.44, 0.1], [0.47, 0.04], [0.42, -0.02], [0.33, 0], [0.3, -0.09], [0.2, -0.05], [0.15, -0.16], [0.06, -0.1], [-0.02, -0.23], [-0.14, -0.1]];
  b.both((k) => b.at([-0.03, 0.46, k * 0.265], [k * 0.12, k * 0.2, 0], () => b.plate(aile, 0.07, [0, 0, 0], PLUME2)));
  b.at([0.37, 0.5, 0], [0, 0, 0.45], () => b.torus(0.17, 0.024, [0, 0, 0], NUIT, { axis: 'x', seg: 10, tseg: 3 }).box([0.02, 0.03, 0.32], [0, 0, 0], NUIT));
  return skin(b, suite(11, (i) => suite(4, (j) => { const a = i / 10 * TAU, c = j / 4 * TAU + 0.4, r = 0.15 + cos(c) * 0.085; return [cos(a) * r, 0.685 + sin(c) * 0.085, sin(a) * r]; })), (i) => (i % 2 ? voile : CREME), { crease: 1.7 });
}
function tete(kit, voile) { // origine : base du crâne ; bec, yeux mi-clos de pilote flegmatique, lunettes d'aviateur sur le front
  const b = atelier(kit), face = { rot: [0, Q, 0] }; b.lathe(suite(8, (i) => { const a = -Q + i / 7 * PI; return [max(0, cos(a) * 0.27), 0.21 + sin(a) * 0.27]; }), [0, 0, 0], PLUME, { smooth: true, seg: 12, scale: [1.04, 1, 0.98] });
  skin(b, [[0.2, 0.125, 0.25, 0.12], [0.33, 0.1, 0.24, 0.12], [0.47, 0.058, 0.185, 0.1], [0.58, 0.008, 0.08, 0.06]].map(([x, w, t, y]) => ring(x, [[0, y], [w, y + 0.01], [w * 0.7, lerp(y, t, 0.75)], [0, t]])), () => BEC, { crease: 0.9 });
  const arc = [0.12, 0.6, 1.2, PI - 1.2, PI - 0.6, PI - 0.12].map((a) => [sin(a) * 0.112, cos(a) * 0.112]);
  b.both((k) => {
    b.at([0.185, 0.25, k * 0.165], [0, k * -0.72, 0.06], () => { // œil : blanc, pupille, éclat, paupière en demi-lune
      b.lathe([[0.1, -0.015], [0.095, 0.012], [0, 0.02]], [0, 0, 0], CREME, { axis: 'x', seg: 10 }); disque(b, 0.052, 8, [0.021, -0.012, k * -0.024], NUIT, face); disque(b, 0.017, 4, [0.024, 0.01, k * -0.04], '#ffffff', face);
      skin(b, [arc.map(([, z]) => [0.038 - z * z * 2, 0.022 - k * z * 0.12, z]), arc.map(([y, z]) => [-0.016, y, z])], () => PLUME2, { loop: false });
    });
    b.at([0.115, 0.405, k * 0.105], [0, k * -0.5, 0.72], () => { b.lathe([[0.1, -0.03], [0.092, 0.035]], [0, 0, 0], CUIR, { axis: 'x', seg: 8 }); disque(b, 0.094, 8, [0.034, 0, 0], BEC, face); disque(b, 0.069, 8, [0.037, 0, 0], voile, face); });
  });
  b.at([-0.01, 0.255, 0], [0, 0, 0.42], () => skin(b, [-0.028, 0.028].map((y) => suite(11, (j) => [cos(j / 11 * TAU) * 0.29, y, sin(j / 11 * TAU) * 0.276])), () => CUIR)); // sangle
  for (const [x, y, r, h] of [[-0.12, 0.47, 0.9, 0.2], [-0.2, 0.4, 1.3, 0.22]]) b.cone(0.055, h, [x, y, 0], PLUME2, { seg: 4, rot: [0, 0, r] }); return b;
}
function mandibule(kit) { return skin(atelier(kit), [[0, 0.115, 0.015, -0.05], [0.13, 0.09, 0.012, -0.045], [0.3, 0.01, 0.01, -0.005]].map(([x, w, t, y]) => ring(x, [[0, y], [w, y * 0.4], [w, t], [0, t]])), (i, j) => (j === 2 || j === 3 ? LANGUE : ORANGE)); }
function ebouriffe(kit) { // KO : plumes hérissées en spirale autour du crâne (sauf devant le bec) et yeux en croix
  const b = atelier(kit); for (let i = 0; i < 13; i++) { const a = i * 2.4, y = 1 - (i + 0.5) / 13 * 1.5, r = Math.sqrt(1 - y * y), x = cos(a) * r; if (x > 0.45 && y < 0.75) continue; b.at([x * 0.3, 0.21 + y * 0.3, sin(a) * r * 0.3], [0, -a, 0], () => b.cone(0.06, 0.22, [0, 0, 0], i % 2 ? PLUME2 : PLUME, { seg: 3, rot: [0, 0, Math.asin(y) - Q] })); }
  return b.both((k) => b.at([0.2, 0.245, k * 0.178], [0, k * -0.72, 0.06], () => { for (const r of [0.78, -0.78]) b.box([0.02, 0.034, 0.18], [0.008, 0, 0], NUIT, { rot: [r, 0, 0] }); }));
}

/* ---------- voile et écharpe ---------- */
const MAILLES = 11, CAISSONS = 7, PROFIL = [[-0.5, 0], [-0.2, 0.09], [0.16, 0.13], [0.4, 0.1], [0.5, 0.01], [0.36, -0.045], [0.05, -0.05], [-0.25, -0.025]]; // profil d'aile [corde, épaisseur]
const PIED = [-0.9, 1.15], LIENS = [-0.92, -0.55, -0.18, 0.18, 0.55, 0.92].flatMap((s) => (abs(s) > 0.3 ? [[s, 0.22], [s, -0.3]] : [[s, 0.22]])); // point d'ancrage ; suspentes [envergure, corde]
/** Point de la voile : s ∈ [−1,1] en envergure, (c,e) dans le profil, o = ouverture 0..1, a = tangage, r = inclinaison, t = temps. Elle se lève de l'arrière, se déplie, puis chaque caisson gonfle du centre vers les bouts. */
function toile(s, c, e, bombe, o, a, r, t) {
  const g = smooth(0.3 + 0.28 * abs(s), 0.72 + 0.28 * abs(s), o), f = s * (0.12 + 0.88 * smooth(0.1, 0.85, o)), L = lerp(0.15, 1.72, smooth(0, 0.8, o)), b = lerp(2.75, 1.45, smooth(0.1, 0.9, o)) + a, q = b - 1.38;
  const x = c * (1 - 0.42 * s * s) * (0.5 + 0.5 * g), y = e * bombe * (0.2 + 0.8 * g) - (1 - g) * 0.12 * abs(sin(s * 11)) + (c < -0.3 ? 0.018 * sin(t * 15 + s * 9) : 0), n = 1.62 * (cos(f) - 1) + y * cos(f);
  const h = sin(b) * L + x * sin(q) + n * cos(q), z = (1.62 + y) * sin(f); return [PIED[0] + cos(b) * L + x * cos(q) - n * sin(q), PIED[1] + h * cos(r) - z * sin(r), z * cos(r) + h * sin(r)];
}

export default {
  id: 'choucas', name: 'Choucas', pilote: { nom: 'Ursin', espece: 'chocard à bec jaune' }, devise: 'Passe partout, revient toujours.',
  notes: { puissance: 3, adherence: 4, stabilite: 3, autonomie: 3 },
  colors: [ // `voile` = couleur signature : parapente, écharpe, bavettes ; `jante` et `moyeu` facultatifs
    { name: 'Bleu gentiane', main: '#2b62cc', accent: '#ffe397', voile: '#e8502f' }, { name: 'Violet myrtille', main: '#7a3f9e', accent: '#ffe9c4', voile: '#f2a03d' },
    { name: 'Vert mélèze', main: '#2c8c64', accent: '#fdf0d2', voile: '#e0588a' }, { name: 'Pic blanc', main: '#f7f1e3', accent: '#3d4194', voile: '#ef6f4a', jante: '#f7f1e3', moyeu: '#3d4194' },
  ],
  son: { cyl: 4, bas: 44, haut: 205, rauque: 0.35, sifflet: 0 },
  spec: {
    mass: 900, size: [2.6, 1.2, 1.55], inertia: 1.4, engine: { F: 8200, P: 82e3, vmax: 23, brake: 13 }, burn: 0.029,
    susp: { freq: 1.5, damp: 0.3, travel: 0.29 }, steer: { lat: 5, max: 0.45 }, air: { up: 6.6, down: 8, damp: 1.5, max: 5 }, headV: 3,
    wheels: [[RX, 1], [RX, -1], [-RX, 1], [-RX, -1]].map(([x, s]) => ({ pos: [x, RY, s * RZ], r: R, w: LR, mu: 1.05, drive: x > 0 ? 1 : 1.5, steer: x > 0 ? 0.8 : 0 })),
    // coins, ventre, capot, pare-brise, arceau, chargement
    spheres: [[1.22, 0, 0.42, 0.33], [1.22, 0, -0.42, 0.33], [-1.2, 0, 0.42, 0.33], [-1.2, 0, -0.42, 0.33], [0, -0.34, 0, 0.28], [0.95, 0.42, 0, 0.27], [0.42, 0.76, 0, 0.16], [-0.72, 1.36, 0, 0.27], [-1.25, 1.12, 0, 0.24]].map(([x, y, z, r]) => ({ c: [x, y, z], r })),
    boxes: [{ c: [0, -0.02, 0], h: [1.52, 0.35, 0.88] }, { c: [0.9, 0.48, 0], h: [0.45, 0.2, 0.48] }, { c: [-0.88, 0.74, 0], h: [0.5, 0.44, 0.5] }],
    head: { c: [-0.02, 1.1, 0], r: 0.25 }, hitch: { front: [1.6, -0.34, 0], rear: [-1.6, -0.33, 0] },
  },
  ability: {
    name: 'Voile', desc: 'Un petit parapente jaillit de la galerie : la chute ralentit, la voiture se remet à plat et se dirige en l\'air.', time: TV, cooldown: 7,
    tick(v, W, dt) { // portance en l'air (60 % du poids), assiette ramenée doucement vers la pente qui arrive, filet de vitesse, dérive au volant
      if (v.ground > 1) return; const o = smooth(0, 0.35, TV - v.abOn) * smooth(0, 0.25, v.abOn) * dt, { R: M, w, v: u } = v, z = [M[2], M[5], M[8]], tourne = w[0] * z[0] + w[1] * z[1] + w[2] * z[2];
      const pente = Math.atan(clamp(W.terrain.slope(v.p[0] + clamp(u[0], 0, 20) * 0.5, 5), -0.6, 0.6)), a = (15 * sin(pente - v.pitch) - 3.2 * tourne) * (v.ground ? 0.4 : 1) * o; for (let i = 0; i < 3; i++) w[i] += z[i] * a;
      if (v.ground) return; u[1] += (0.6 * W.g + max(0, -5 - u[1]) * 1.5) * o; u[2] += (v.input.steer * 5 - u[2]) * 0.9 * o; if (u[0] < 8) u[0] = min(8, u[0] + 4 * o);
    },
  },
  build(kit, look = {}) {
    const C = { ...this.colors[0], ...look }, { main, accent, voile, jante = accent, moyeu = main } = C, roues4 = this.spec.wheels, b = atelier(kit), body = new kit.THREE.Group();
    const groupe = (x, y, z, ...o) => { const g = new kit.THREE.Group(); g.position.set(x, y, z); return g.add(...o); };
    coque(b, C); museau(b, C); habitacle(b, C); chargement(b, C); poupe(b, C);
    const wheels = roues4.map((w) => roue(kit, moyeu, jante, w.pos[2]).mesh()), lids = groupe(PH[0], PH[1], 0, paupieres(kit, main).mesh());
    const bec = groupe(0.2, 0.108, 0, mandibule(kit).mesh()), folie = ebouriffe(kit).mesh(), crane = groupe(0.02, 0.81, 0, tete(kit, voile).mesh(), bec, folie);
    const laine = nappe(kit, MAILLES, 2, 4, (i) => (i % 2 ? CREME : voile), true), tronc = groupe(-0.06, 0.08, 0, buste(kit, voile).mesh(), crane, laine);
    const toit = nappe(kit, CAISSONS, 3, PROFIL.length, (i) => [voile, CREME, moyeu, voile, moyeu, CREME, voile][i]), tige = tiges(kit, [...roues4.flatMap(() => [ACIER2, BEC]), ...LIENS.map(() => CREME)]);
    const h = atelier(kit), stop = h.both((k) => disque(h, 0.145, 8, [-1.612, -0.05, k * 0.77], '#ffa07e', { rot: [0, -Q, 0], unlit: true })).mesh(); // halo des feux stop
    body.add(b.mesh(), lids, tronc, toit, tige, stop); folie.visible = toit.visible = false;

    const S = { voile: 0, a: 0, dir: 0, vx: 0, acc: 0, y: 0, vy: 0, bec: 0, oeil: 0.5, air: 0, flux: [0, -1, 0.3], f1: 0, f2: 0 }; // état d'animation, sans effet sur la physique
    function anim(v, dt, t, actor) {
      const ko = !!v.ko, air = !ko && v.airT > 0.12, vite = v.speed, k = min(dt, 0.05), I = v.input;
      let choc = 0; v.wheels.forEach((w, i) => { // bras et amortisseurs suivent les roues ; le débattement affiché s'adoucit en butée
        let c = w.comp - w.sag - v.lift; choc += c / 4; if (c > 0.1) c = 0.1 + (c - 0.1) * 0.45; const [x, y, z] = w.pos, g = sign(z); wheels[i].position.y = y + c;
        tige.pose(i * 2, [x, RY, g * 0.08], [x, y + c, z - g * 0.14], 0.05); tige.pose(i * 2 + 1, [x - 0.1, y + c, z - g * 0.2], [x - 0.06, 0.08, g * 0.52], 0.052);
      });
      // Ursin se penche, encaisse les bosses, regarde dans le virage, crie en l'air ; KO, la tête roule vers la caméra
      S.dir = damp(S.dir, ko ? 0 : actor ? actor.steer : I.steer, 9, k); S.acc = damp(S.acc, dt > 1e-3 ? clamp((vite - S.vx) / dt, -14, 14) : 0, 5, k); S.vx = vite; S.air = damp(S.air, air ? 1 : 0, 9, k);
      S.vy -= (160 * (S.y + choc * 0.35) + 13 * S.vy) * k; S.y = clamp(S.y + S.vy * k, -0.09, 0.09); S.bec = damp(S.bec, ko ? 0.3 : air ? 0.5 + 0.12 * sin(t * 21) : 0, 14, k);
      tronc.position.y = 0.08 + S.y + S.air * 0.05; tronc.rotation.set(S.dir * 0.24, 0, clamp(S.acc * 0.014, -0.16, 0.16) - (ko ? 0.2 : 0)); bec.rotation.z = -S.bec; folie.visible = ko;
      if (ko) { crane.rotation.set(0.34 + 0.08 * sin(t * 5), 0.22 * sin(t * 2.6) - 0.75, 0.28); folie.scale.setScalar(1 + 0.25 * Math.exp(-v.koT * 6) * cos(v.koT * 26)); } else crane.rotation.set(-S.dir * 0.1, -S.dir * 0.5, clamp(-v.pitch, -0.6, 0.6) * 0.3 + 0.03 * sin(t * 2.3));
      // paupières de la voiture : plissées au frein, écarquillées en l'air, un clignement de temps en temps
      S.oeil = damp(S.oeil, ko ? 0.12 : air ? 1.3 : I.brake > 0.1 ? 0.25 : I.gas > 0.1 ? 0.72 : 0.9, 12, k); lids.rotation.z = S.oeil - (!ko && t % 4.3 < 0.13 ? 1.4 : 0); stop.visible = !ko && I.brake > 0.1;
      echarpe(v, k, vite); parapente(v, dt, t);
    }
    function echarpe(v, k, vite) { // ruban porté par le vent relatif, avec retard et ondulation ; à l'arrêt il pend dans l'habitacle
      const F = S.flux, w = clamp(vite / 9, 0, 1), but = [-clamp(vite, -3, 18) * 0.9 - 0.6, w * 3.2 - 4.5 - clamp(v.v[1], -7, 5) * 0.8 * v.R[4], 0.3 + w * 3.3 - S.dir * 1.5 * w]; for (let i = 0; i < 3; i++) F[i] = damp(F[i], but[i], 6, k);
      const P = [[-0.03, 0.7, 0.17]], D = [], n = MAILLES, vent = clamp(hypot(F[0], F[1] + 4.5) / 11, 0.05, 1.2); S.f1 += k * (5 + vent * 7); S.f2 += k * (4 + vent * 5);
      for (let i = 0; i <= n; i++) {
        const u = i / n, m = smooth(0, 0.34, u), a = u * vent, d = [lerp(-2.6, F[0], m), lerp(3.6, F[1], m) + sin(S.f1 - u * 7) * a * 4, lerp(2.6, F[2], m) + cos(S.f2 - u * 5) * a * 2.4], l = hypot(...d) / 0.128, [x, y, z] = P[i];
        D.push(d); P.push([x + d[0] / l, y + d[1] / l, y < 0.4 ? min(z + d[2] / l, 0.46) : z + d[2] / l]);
      }
      laine.maj((a, f, j) => { const i = a + f, p = P[i], d = D[i], h = (j % 3 ? 1 : -1) * (0.07 + 0.03 * i / n) / (hypot(d[0], d[1]) || 1); return [p[0] + d[1] * h, p[1] - d[0] * h, p[2] + (j < 2 ? 1 : -1) * (i === n ? 0.001 : 0.02)]; });
    }
    function parapente(v, dt, t) { // la voile reste au-dessus dans le monde, même quand la voiture pique ; repliée si elle est sur le dos
      const on = v.abOn > 0.2 && !v.ko && v.R[4] > -0.2; S.voile = clamp(S.voile + (on ? dt / 0.5 : -dt / 0.4), 0, 1); toit.visible = S.voile > 0.02; tige.count = roues4.length * 2 + (toit.visible ? LIENS.length : 0); if (!toit.visible) { S.a = 0; return; }
      const o = S.voile + (on ? 0.07 * sin(S.voile * PI) : 0), a = S.a = damp(S.a, -clamp(v.pitch, -0.8, 0.8) * 0.7 + 0.03 * sin(t * 2.2), 8, dt), r = S.dir * 0.3;
      toit.maj((c, f, j) => toile((c + f) / CAISSONS * 2 - 1, ...PROFIL[j], 1 + 0.45 * sin(f * PI), o, a, r, t));
      LIENS.forEach(([s, c], i) => tige.pose(roues4.length * 2 + i, c > 0 ? [-0.735, 1.5, sign(s) * 0.36] : [-1.42, 1, sign(s) * 0.35], toile(s, c, -0.05, 1, o, a, r, t), 0.012));
    }
    return { body, wheels, anim };
  },
};
