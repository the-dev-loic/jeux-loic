// Édredon : un lit-boule matelassé posé sur quatre pneus ballons. Il avale les rochers, rebondit comme un sommier et tangue dès qu'on le presse.
// Idée du dessin : une chambre à coucher tout-terrain. Phares = lampes de chevet, pare-chocs = traversin, malle = réveil-matin, amortisseurs = ressorts de sommier.
import { clamp, lerp, smooth, damp } from '../core/math.js';

const PI = Math.PI, Q = PI / 2, TAU = PI * 2, { sin, cos, abs, min, max, hypot } = Math;
const NUIT = '#2e2650', PRUNE = '#5a4b86', CREME = '#fff1d6', LAITON = '#f3b93f', ACIER = '#8f87b5', LUEUR = '#ffe9a0', FEU = '#ff5140';
const POIL = '#8d83b3', POIL2 = '#b5a9cf', MASQUE = '#4a3e70', ROSE = '#f49aa0', BOUCHE = '#8c2f4c';
const RX = 1.08, RY = -0.55, RZ = 0.92, R = 0.66, LR = 0.54;   // moyeux ±x, hauteur, ±z ; rayon et largeur des ballons
const TV = 4, LIFT = 0.14, GROS = 0.14;                        // Gonflette : durée (s), jambes en plus, rayon en plus (m)

/* ---------- outils de forme ---------- */
/** Surface matelassée f(u,v) → [x,y,z] : nu × nv coussins bombés de `h`, coutures nettes entre eux. color(i,j) → couleur ou null. */
function matelas(b, T, f, nu, nv, color, h = 0.05, m = 2, bord = 0) {
  const P = (u, v, k) => { const e = 1e-3, p = f(u, v), a = f(u + e, v), c = f(u, v + e), x = [0, 1, 2].map((i) => a[i] - p[i]), y = [0, 1, 2].map((i) => c[i] - p[i]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = hypot(...n) || 1; return p.map((q, i) => q + n[i] / l * k); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const c = color(i, j), p = [], I = []; if (!c) continue;
    for (let a = 0; a <= m; a++) for (let d = 0; d <= m; d++) { const s = a / m, t = d / m, k = (16 * s * (1 - s) * t * (1 - t)) ** 0.6; p.push(...P((i + lerp(bord, 1 - bord, s)) / nu, (j + lerp(bord, 1 - bord, t)) / nv, h * k)); if (a < m && d < m) { const o = a * (m + 1) + d, q = o + m + 1; if ((a + d) % 2) I.push(o, q, o + 1, o + 1, q, q + 1); else I.push(o, q, q + 1, o, q + 1, o + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(I); g.computeVertexNormals(); b.geo(g, [0, 0, 0], c, { smooth: true });
  } return b;
}
/** Instances orientées d'un point A vers un point B (bras, ressorts) : un seul appel de dessin. */
function liens(kit, geo, n) {
  const T = kit.THREE, M = new T.InstancedMesh(geo, kit.mat('#fff', { vertex: true }), n), m = new T.Matrix4(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(); M.castShadow = true; M.frustumCulled = false;
  M.pose = (i, A, B, r) => { Y.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); X.set(0.93, 0.1, 0.35).cross(Y).normalize(); Z.crossVectors(X, Y).normalize().multiplyScalar(r); X.multiplyScalar(r); M.setMatrixAt(i, m.makeBasis(X, Y, Z).setPosition(...A)); M.instanceMatrix.needsUpdate = true; }; return M;
}
const disque = (b, T, r, n, pos, color, o) => b.geo(new T.CircleGeometry(r, n), pos, color, o);

/* ---------- la cabine ---------- */
/** Coque en boule : u fait le tour, v va du ventre au rebord ; k = décollement. */
const coque = (u, v, k = 0) => { const a = u * TAU, t = lerp(-1.25, 0.72, v), c = cos(t) ** 0.85; return [(0.96 + k) * c * cos(a), 0.08 + (0.7 + k) * sin(t) + 0.1 * v * v * (cos(a) < 0 ? -cos(a) : 0), -(0.84 + k) * c * sin(a)]; };
function cabine(kit, main, accent) {
  const T = kit.THREE, b = kit.sculpt(), noeud = { smooth: true };
  // courtepointe : deux rangs unis, un rang en damier sous le bourrelet
  matelas(b, T, (u, v) => coque(u, v, -0.035), 10, 3, () => NUIT, 0, 1).geo(new T.CircleGeometry(0.74, 12), [0, 0.42, 0], PRUNE, { rot: [-Q, 0, 0], scale: [1, 0.86, 1] });
  matelas(b, T, (u, v) => coque(u + 1 / 20, lerp(0.16, 0.97, v)), 10, 3, (i, j) => ((i + j) % 2 || !j ? main : accent), 0.085, 2, 0.05);
  b.tube(Array.from({ length: 16 }, (_, i) => coque(i / 16, 1, 0.015)), 0.085, accent, { closed: true, seg: 4, steps: 18, smooth: true, tension: 0.5 }); // bourrelet du rebord
  b.box([1.25, 0.12, 0.6], [0, -0.5, 0], NUIT, { taper: [0.9, 0.9] });
  // dosseret festonné, oreiller, drap rabattu, couette qui déborde devant
  b.at([-0.72, 0.5, 0], [0, -Q, 0], () => b.at([0, 0, 0], [-0.16, 0, 0], () => {
    const nuage = []; for (const [cx, cy, r, a0, a1] of [[0.4, 0.2, 0.24, -0.5, 1.5], [0, 0.34, 0.3, 0.62, PI - 0.62], [-0.4, 0.2, 0.24, PI - 1.5, PI + 0.5]]) for (let i = 0; i < 5; i++) { const a = lerp(a0, a1, i / 4); nuage.push([cx + cos(a) * r, cy + sin(a) * r]); } nuage.push([-0.5, -0.12], [0.5, -0.12]);
    b.plate(nuage, 0.13, [0, 0, 0], accent); b.at([0, 0.33, 0.075], null, () => { const l = []; for (let i = 0; i <= 8; i++) { const a = lerp(-2.2, 2.2, i / 8); l.push([-cos(a) * 0.15, sin(a) * 0.15]); } for (let i = 1; i < 7; i++) { const a = lerp(1.75, -1.75, i / 7); l.push([-cos(a) * 0.115 + 0.055, sin(a) * 0.125]); } b.plate(l, 0.03, [0, 0, 0], main); });
  }));
  b.geo(new T.SphereGeometry(1, 10, 6), [-0.47, 0.76, 0], CREME, { ...noeud, scale: [0.14, 0.24, 0.43], rot: [0, 0, 0.2] });
  matelas(b, T, (u, v) => { const x = lerp(-0.02, 1.0, v), z = (u - 0.5) * lerp(1.32, 0.95, v), y = 0.62 + 0.07 * sin(v * PI) - 0.9 * max(0, v - 0.7) ** 1.2 - z * z * 0.3; return [x, y, z]; }, 3, 4, (i, j) => (j === 0 ? CREME : (i + j) % 2 ? main : accent), 0.06);
  b.geo(new T.SphereGeometry(1, 8, 4), [-0.14, 0.62, 0], CREME, { ...noeud, scale: [0.22, 0.24, 0.27] }); // pyjama
  // queue touffue qui pend du côté de la caméra
  b.at([-0.36, 0.64, 0.72], [2.8, 0, 0.15], () => b.lathe([[0.07, -0.1], [0.11, 0.05], [0.155, 0.22]], [0, 0, 0], POIL, { seg: 7, smooth: true }).lathe([[0.155, 0.22], [0.155, 0.36], [0.1, 0.48], [0, 0.54]], [0, 0, 0], POIL2, { seg: 7, smooth: true }));
  // traversin pare-chocs, sanglé
  const o = { axis: 'z', seg: 9, smooth: true }; b.lathe([[0.03, -0.64], [0.13, -0.6], [0.09, -0.53], [0.19, -0.44], [0.2, 0], [0.19, 0.44], [0.09, 0.53], [0.13, 0.6], [0.03, 0.64]], [1.06, -0.16, 0], CREME, o);
  b.both((k) => { b.cyl(0.212, 0.212, 0.09, [1.06, -0.16, k * 0.27], accent, { axis: 'z', seg: 9 }); b.box([0.36, 0.07, 0.07], [0.88, -0.2, k * 0.27], NUIT); });
  // lampes de chevet : abat-jour, liseré, ampoule ; veilleuses à l'arrière
  b.both((k) => {
    b.at([0.9, 0.24, k * 0.42], [0, -k * 0.2, -0.06], () => { b.cyl(0.1, 0.2, 0.26, [0.05, 0, 0], CREME, { axis: 'x', seg: 10, open: true }).cyl(0.203, 0.21, 0.05, [0.18, 0, 0], accent, { axis: 'x', seg: 10, open: true }).cyl(0.06, 0.1, 0.1, [-0.12, 0, 0], LAITON, { axis: 'x', seg: 7 }); disque(b, T, 0.198, 10, [0.17, 0, 0], LUEUR, { rot: [0, Q, 0], unlit: true }); });
    disque(b, T, 0.1, 8, [-0.94, 0.12, k * 0.45], FEU, { rot: [0, -Q + k * 0.6, 0], unlit: true });
  });
  b.box([0.3, 0.08, 0.1], [-0.92, -0.38, 0], ACIER).torus(0.07, 0.025, [-1.1, -0.38, 0], ACIER, { axis: 'y', seg: 7, tseg: 3 }); return b;
}
function reveil(kit, main, accent) { // origine : dos de la cabine ; cadran tourné vers l'arrière, il marque trois heures du matin
  const T = kit.THREE, b = kit.sculpt(), dos = { rot: [0, -Q, 0] }; b.lathe([[0.2, 0.1], [0.27, 0.06], [0.27, -0.1], [0.225, -0.12]], [0, 0, 0], accent, { axis: 'x', seg: 12 });
  disque(b, T, 0.228, 12, [-0.115, 0, 0], CREME, dos); for (let i = 0; i < 4; i++) b.at([-0.12, 0, 0], [i * Q, 0, 0], () => b.box([0.012, 0.05, 0.022], [0, 0.18, 0], PRUNE));
  b.box([0.014, 0.17, 0.03], [-0.125, 0.075, 0], NUIT).box([0.014, 0.03, 0.12], [-0.125, 0, 0.05], NUIT).ball(0.03, [-0.125, 0, 0], main, { detail: 0 });
  b.both((k) => { b.at([-0.01, 0.265, k * 0.17], [k * 0.6, 0, 0], () => b.lathe([[0.125, 0], [0.105, 0.07], [0, 0.115]], [0, 0, 0], LAITON, { seg: 7, smooth: true })); b.box([0.06, 0.13, 0.05], [0, -0.28, k * 0.15], LAITON, { rot: [k * -0.4, 0, 0] }); });
  return b.box([0.04, 0.12, 0.03], [-0.01, 0.31, 0], NUIT).box([0.05, 0.05, 0.11], [-0.01, 0.38, 0], NUIT);
}
function ballon(kit, main, accent, k) { // k = côté visible ; gros pneu rond à pavés dodus, enjoliveur en bouton de coussin
  const T = kit.THREE, b = kit.sculpt(), w = LR / 2, o = { axis: 'z', seg: 13, smooth: true };
  return b.at([0, 0, 0], [0, k < 0 ? PI : 0, 0], () => {
    b.lathe([[0.23, -w * 0.62], [0.42, -w], [0.6, -w * 0.72], [0.645, 0], [0.6, w * 0.72], [0.42, w], [0.23, w * 0.62]], [0, 0, 0], NUIT, o);
    const pave = new T.BoxGeometry(0.25, 0.09, LR * 0.42); { const a = pave.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) { a.setX(i, a.getX(i) * 0.6); a.setZ(i, a.getZ(i) * 0.62); } pave.setIndex([...pave.index.array].filter((_, i) => i < 18 || i > 23)); }
    for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1; b.at([0, 0, 0], [0, 0, i / 12 * TAU - Q], () => b.geo(pave, [0, R - 0.045, s * 0.12], PRUNE, { rot: [s * 0.22, 0, 0] })); } // pavés en coussins
    b.lathe([[0.38, w * 1.01], [0.23, w * 0.82]], [0, 0, 0], accent, { axis: 'z', seg: 12 }); // liseré du flanc
    b.lathe([[0.25, w * 0.78], [0.17, w * 1.02], [0, w * 0.86]], [0, 0, 0], main, { ...o, seg: 10 }).cone(0.065, 0.1, [0, 0, w * 0.95], CREME, { axis: 'z', seg: 5 }); // moyeu capitonné, bouton au creux
    disque(b, T, 0.24, 8, [0, 0, -w * 0.62], PRUNE, { rot: [0, PI, 0] });
  });
}

/* ---------- Barnabé, le loir ---------- */
const OEIL = [0.185, 0.275, 0.125];
function tete(kit, accent) { // origine : cou
  const T = kit.THREE, b = kit.sculpt(), S = { smooth: true }; b.geo(new T.SphereGeometry(0.285, 11, 7), [0, 0.25, 0], POIL, { ...S, scale: [1, 0.94, 1.08] });
  b.both((k) => {
    b.geo(new T.SphereGeometry(1, 7, 4), [0.13, 0.13, k * 0.13], CREME, { ...S, scale: [0.15, 0.12, 0.15] }); // joues
    b.at([-0.03, 0.34, k * 0.27], [k * 0.35, k * 0.45, 0], () => { b.lathe([[0, -0.035], [0.15, -0.02], [0.165, 0.025]], [0, 0.03, k * 0.09], POIL, { axis: 'x', seg: 8 }); disque(b, T, 0.12, 8, [0.0, 0.03, k * 0.09], ROSE, { rot: [0, Q, 0] }); disque(b, T, 0.163, 8, [-0.01, 0.03, k * 0.09], POIL2, { rot: [0, Q, 0] }); });
    b.geo(new T.SphereGeometry(1, 8, 4), [OEIL[0] - 0.035, OEIL[1] - 0.005, k * OEIL[2]], MASQUE, { ...S, scale: [0.11, 0.14, 0.13] }); // loup sombre du loir
    b.geo(new T.SphereGeometry(0.1, 8, 6), [OEIL[0], OEIL[1], k * OEIL[2]], '#fffaf0', S); disque(b, T, 0.06, 9, [OEIL[0] + 0.1, OEIL[1] - 0.022, k * (OEIL[2] - 0.006)], NUIT, { rot: [0, Q - k * 0.05, 0] }); disque(b, T, 0.017, 4, [OEIL[0] + 0.104, OEIL[1] + 0.002, k * OEIL[2] + 0.012], '#ffffff', { rot: [0, Q, 0] });
    for (const r of [-0.05]) b.box([0.012, 0.012, 0.2], [0.22, 0.11 + r * 0.15, k * 0.28], CREME, { rot: [-k * r, k * 0.45, 0] });
  });
  b.geo(new T.SphereGeometry(1, 8, 5), [0.25, 0.15, 0], CREME, { ...S, scale: [0.14, 0.085, 0.11] }); b.geo(new T.SphereGeometry(1, 6, 4), [0.375, 0.185, 0], ROSE, { ...S, scale: [0.045, 0.038, 0.055] });
  return b.at([-0.045, 0.4, 0], [0, 0, 0.2], () => b.torus(0.225, 0.052, [0, 0, 0], accent, { axis: 'y', seg: 11, tseg: 4, smooth: true })); // revers du bonnet
}
function paupieres(kit) { // demi-coques sur l'axe des yeux ; la gauche tombe toujours plus que la droite
  const T = kit.THREE, b = kit.sculpt(), g = new T.SphereGeometry(0.114, 9, 4, 0, TAU, 0, Q); return b.both((k) => b.at([0, 0, k * OEIL[2]], [k * 0.16, 0, k > 0 ? 0 : -0.3], () => b.geo(g, [0, 0, 0], POIL2, { smooth: true })));
}
function direction(kit, accent) { // volant-coussin et pattes posées dessus, un seul bloc
  const b = kit.sculpt(); b.torus(0.17, 0.045, [0, 0, 0], accent, { axis: 'x', seg: 9, tseg: 4, smooth: true }).box([0.03, 0.05, 0.3], [0, 0, 0], NUIT);
  return b.both((k) => { b.tube([[-0.24, -0.02, k * 0.26], [-0.12, 0.06, k * 0.27], [0, 0.07, k * 0.17]], 0.062, POIL, { seg: 5, steps: 3, smooth: true }).geo(new kit.THREE.SphereGeometry(0.08, 6, 4), [0.015, 0.075, k * 0.16], POIL2, { smooth: true }); });
}
const PLIS = [0.225, 0.21, 0.185, 0.155, 0.125, 0.095, 0.065, 0.04], POMPON = [0.03, 0.095, 0.115, 0.08, 0.004], COTES = 8;
/** Bonnet de nuit : anneaux le long d'une chaîne, bandes rayées, pompon au bout. maj(P, D) = centres et directions. */
function bonnet(kit, main, accent) {
  const T = kit.THREE, ray = [...PLIS, ...POMPON], n = ray.length - 1, N = n * 2 * COTES, p = new Float32Array(N * 3), c = new Float32Array(N * 3), I = [], C = new T.Color(), g = new T.BufferGeometry();
  for (let i = 0; i < n; i++) { C.set(i >= PLIS.length - 1 ? CREME : i % 2 ? accent : main); for (let e = 0; e < 2; e++) for (let j = 0; j < COTES; j++) { const o = (i * 2 + e) * COTES + j; C.toArray(c, o * 3); if (!e) { const k = i * 2 * COTES + (j + 1) % COTES; I.push(o, k, k + COTES, o, k + COTES, o + COTES); } } }
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setIndex(I); const M = new T.Mesh(g, kit.mat('#fff', { vertex: true, side: T.DoubleSide })); M.castShadow = true; M.frustumCulled = false; M.n = ray.length;
  const A = new T.Vector3(), B = new T.Vector3(), Dv = new T.Vector3(), an = ray.map(() => new Float32Array(COTES * 3));
  M.maj = (P, D) => {
    ray.forEach((r, i) => { Dv.set(...D[i]).normalize(); A.crossVectors(Dv, B.set(0.1, 0, 1)).normalize(); B.crossVectors(Dv, A); for (let j = 0; j < COTES; j++) { const t = j / COTES * TAU, x = cos(t) * r, y = sin(t) * r; an[i].set([P[i][0] + A.x * x + B.x * y, P[i][1] + A.y * x + B.y * y, P[i][2] + A.z * x + B.z * y], j * 3); } });
    for (let i = 0; i < n; i++) { p.set(an[i], i * 2 * COTES * 3); p.set(an[i + 1], (i * 2 + 1) * COTES * 3); } g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  }; return M;
}

/** Vitesse de rotation autour de l'axe local k (0 roulis, 2 tangage), et couple qui s'y ajoute. */
const tourne = (v, k) => v.w[0] * v.R[k] + v.w[1] * v.R[k + 3] + v.w[2] * v.R[k + 6], vrille = (v, k, a) => { for (let i = 0; i < 3; i++) v.w[i] += v.R[k + i * 3] * a; };

export default {
  id: 'edredon', name: 'Édredon', pilote: { nom: 'Barnabé', espece: 'loir' }, devise: 'Encore cinq minutes… et le sommet.',
  notes: { puissance: 2, adherence: 4, stabilite: 2, autonomie: 4 },
  colors: [{ name: 'Nuit étoilée', main: '#3d4fb0', accent: '#ffc95e' }, { name: 'Framboise au lait', main: '#d94a72', accent: '#ffe3cf' }, { name: 'Tilleul', main: '#5fa65a', accent: '#f7ecc0' }, { name: 'Drap frais', main: '#f6efe0', accent: '#e4683f' }],
  son: { cyl: 2, bas: 30, haut: 128, rauque: 0.25, sifflet: 0.1 },
  spec: {
    mass: 820, size: [2.6, 1.5, 1.8], inertia: 1.25, engine: { F: 7300, P: 68e3, vmax: 19.5, rev: 0.45, brake: 11 }, drag: 0.008, crr: 0.02, burn: 0.027, bounce: 0.3, headV: 2.6,
    susp: { freq: 1.12, damp: 0.14, travel: 0.42 }, steer: { lat: 4.6, max: 0.42 }, align: { k: 46, c: 6.5, kAir: 20, cAir: 4 }, air: { up: 6, down: 7, damp: 0.9, max: 5 },
    wheels: [[RX, 1], [RX, -1], [-RX, 1], [-RX, -1]].map(([x, s]) => ({ pos: [x, RY, s * RZ], r: R, w: LR, mu: 1.12, steer: x > 0 ? 0.6 : -0.25 })),
    spheres: [[0, 0.16, 0, 0.7], [0.5, 0.12, 0.22, 0.45], [0.5, 0.12, -0.22, 0.45], [-0.5, 0.2, 0.22, 0.45], [-0.5, 0.2, -0.22, 0.45], [1.06, -0.16, 0, 0.21], [-0.66, 0.82, 0, 0.26]].map(([x, y, z, r]) => ({ c: [x, y, z], r })), // boule, épaules, traversin, dosseret
    boxes: [{ c: [0, 0.1, 0], h: [0.92, 0.5, 0.72] }, { c: [0, -0.5, 0], h: [1.62, 0.32, 1.14] }, { c: [1.05, -0.12, 0], h: [0.22, 0.22, 0.6] }, { c: [-0.6, 0.76, 0], h: [0.24, 0.24, 0.56] }],
    head: { c: [-0.08, 1.05, 0], r: 0.3 }, hitch: { front: [1.28, -0.2, 0], rear: [-1.16, -0.38, 0] },
  },
  ability: {
    name: 'Gonflette', desc: 'Le réveil sonne, les pneus gonflent à bloc : plus haut, plus d\'adhérence, enfin amorti… et ça flotte.', time: TV, cooldown: 8,
    /** Tout se déduit de v.lift (copié par le bot) : rayon, amorti et adhérence des ballons, puis le caractère mou du lit. */
    always(v, W, dt) {
      v.lift = clamp(v.lift + clamp(((v.abOn > 0 ? LIFT : 0) - v.lift) * 9 * dt, -0.12 * dt, 0.5 * dt), 0, LIFT); if (v.abOn <= 0 && v.lift < 1e-3) v.lift = 0;
      const u = v.lift / LIFT, vite = abs(v.speed); v.grip = 1 + 0.4 * u; for (const q of v.wheels) { q.mou ??= q.c; q.r = R + GROS * u; q.c = q.mou * (1 + 1.8 * u); }
      if (v.wet > 0 && !v.ko) { // bouées : un peu dégonflées, franchement gonflées ; les pavés rament
        const f = min(v.wet, 1) * lerp(0.35, 1.35, u); v.v[1] += (f * W.g - v.v[1] * 1.5 * u) * dt; if (v.ground < 2 && v.v[0] < 7) v.v[0] += (2 + 4 * u) * v.thr * dt;
      }
      if (v.ground < 2) return; const r = smooth(11, 19, vite) * (1 - 0.8 * u); // presser un lit : le tangage s'entretient, la caisse verse vers l'extérieur du virage
      vrille(v, 2, clamp(tourne(v, 2), -1, 1) * 3.4 * r * dt); vrille(v, 0, -v.input.steer * (2 + 7 * r) * min(vite / 10, 1) * dt);
    },
  },
  build(kit, look = {}) {
    const T = kit.THREE, main = look.main || this.colors[0].main, accent = look.accent || this.colors[0].accent, roues4 = this.spec.wheels, body = new T.Group(), groupe = (p, x, y, z, ...o) => { const g = new T.Group(); g.position.set(x, y, z); if (o.length) g.add(...o); p.add(g); return g; };
    const lit = groupe(body, 0, -0.45, 0), caisse = groupe(lit, 0, 0.45, 0, cabine(kit, main, accent).mesh()), sonne = groupe(caisse, -1.02, 0.36, 0, reveil(kit, main, accent).mesh()), volant = groupe(caisse, 0.36, 0.76, 0, direction(kit, accent).mesh()); volant.rotation.order = 'ZYX';
    const crane = groupe(caisse, -0.1, 0.78, 0, tete(kit, accent).mesh()), cils = groupe(crane, OEIL[0], OEIL[1], 0, paupieres(kit).mesh()), laine = bonnet(kit, main, accent); crane.add(laine);
    const gueule = (() => { const b = kit.sculpt(); b.geo(new T.SphereGeometry(1, 8, 6), [0, 0, 0], BOUCHE, { smooth: true, scale: [0.06, 0.1, 0.075] }); b.geo(new T.SphereGeometry(1, 6, 4), [0.025, -0.05, 0], ROSE, { smooth: true, scale: [0.045, 0.04, 0.05] }); return groupe(crane, 0.32, 0.1, 0, b.mesh()); })();
    const bulle = new T.Mesh(new T.SphereGeometry(1, 9, 7), kit.mat('#d3f1f5', { opacity: 0.72 })); crane.add(bulle);
    const spire = kit.sculpt().tube(Array.from({ length: 19 }, (_, i) => [cos(i * 1.05) * 0.1, i / 18, sin(i * 1.05) * 0.1]), 0.02, CREME, { seg: 3, steps: 15, smooth: true, tension: 0.5 }).geometry(), ressorts = liens(kit, spire, 4), bras = liens(kit, kit.sculpt().cyl(1, 0.8, 1, [0, 0.5, 0], ACIER, { seg: 6 }).geometry(), 4);
    body.add(ressorts, bras); const wheels = roues4.map((w) => ballon(kit, main, accent, w.pos[2]).mesh());

    const S = { t: 0, y: 0, vy: 0, dir: 0, oeil: -0.2, eveil: 0, bail: 0, pic: 0, gros: 0, flux: [-1, -3, 1.5], f: 0, vx: 0, acc: 0 }; // animation seule, sans effet sur la physique
    function anim(v, dt, _, actor) {
      const k = min(dt, 0.05), t = S.t += k, ko = !!v.ko, air = !ko && v.airT > 0.15, vite = max(0, v.speed), on = v.abOn > 0 && !ko, st = ko ? 0 : actor ? actor.steer : v.input.steer; let choc = 0;
      S.gros = damp(S.gros, on ? 1 : 0, 9, k); const g = v.ghost ? S.gros : (v.wheels[0].r - R) / GROS;
      v.wheels.forEach((w, i) => { // ballons : ils grossissent, et s'écrasent un peu sous la charge
        const c = w.comp - w.sag - v.lift, [x, y, z] = w.pos, s = z > 0 ? 1 : -1; choc += (w.comp - w.sag) / 4; wheels[i].scale.set(1 + GROS / R * g, 1 + GROS / R * g, 1 + 0.1 * g + clamp(w.comp - w.sag, 0, 0.3) * 0.25);
        const m = [x, y + c, s * (abs(z) - 0.2)]; bras.pose(i, [x * 0.2, -0.46, s * 0.22], m, 0.06); ressorts.pose(i, [x * 0.86, y + c + 0.06, s * 0.6], [x * 0.5, -0.03, s * 0.44], 1);
      });
      // la boule est un matelas : elle s'écrase, se détend et verse avec retard
      S.acc = damp(S.acc, dt > 1e-3 ? clamp((vite - S.vx) / dt, -14, 14) : 0, 5, k); S.vx = vite; S.dir = damp(S.dir, st, 7, k); S.vy -= (130 * (S.y + choc * 0.45) + 7 * S.vy) * k; S.y = clamp(S.y + S.vy * k, -0.12, 0.12);
      lit.scale.set(1 - S.y * 0.45, 1 + S.y, 1 - S.y * 0.45); lit.rotation.set(-S.dir * 0.05, 0, S.acc * 0.004);
      // Barnabé : pique du nez, bâille, sursaute en l'air ou quand le réveil sonne
      S.eveil = damp(S.eveil, ko ? 0 : air || on ? 1 : abs(S.vy) > 1 ? 0.55 : 0, air || on ? 14 : 1.4, k); const e = S.eveil, dort = 1 - e, cycle = t % 9, baille = ko ? 0 : smooth(5.6, 6.3, cycle) * (1 - smooth(7.4, 7.9, cycle)) * dort; S.pic = smooth(1.2, 4.2, cycle) * (1 - smooth(4.5, 4.75, cycle)) * dort * (1 - smooth(9, 15, vite) * 0.6);
      S.oeil = damp(S.oeil, ko ? -1.35 : lerp(lerp(0.12, -0.95, S.pic), 0.85, e) - baille * 0.9 - (t % 3.7 < 0.14 ? 0.8 : 0), 13, k); cils.rotation.z = S.oeil;
      const bouche = ko ? 0.35 : max(baille, air ? 0.75 : on ? 0.4 : 0); gueule.scale.set(1, max(0.02, bouche), 0.55 + 0.45 * bouche); gueule.visible = bouche > 0.05; gueule.position.y = 0.105 - 0.05 * bouche;
      crane.rotation.set(ko ? 0.45 : -S.dir * 0.12 + 0.05 * sin(t * 0.9) * dort, -S.dir * 0.4 + (ko ? -0.4 : 0), ko ? -0.5 + 0.05 * sin(t * 2) : -0.5 * S.pic + 0.22 * baille + 0.08 * e - S.vy * 0.05 - clamp(v.pitch, -0.6, 0.6) * 0.2); crane.position.y = 0.78 + S.y * 0.5 + e * 0.04 - S.pic * 0.03;
      const b = 0.02 + 0.085 * S.pic * (0.75 + 0.25 * sin(t * 3)); bulle.visible = !ko && S.pic > 0.12 || ko; bulle.scale.setScalar(ko ? 0.07 + 0.03 * sin(t * 2.4) : b); bulle.position.set(0.39 + b * 0.8, 0.16, 0.05); // ronflement
      volant.rotation.set(S.dir * 0.9, 0, -0.35); const son = on ? sin(t * 70) * 0.09 * (0.4 + 0.6 * v.abOn / TV) : 0; sonne.rotation.set(son, 0, 0); sonne.position.y = 0.36 + abs(son) * 0.4;
      pointe(v, k, vite, e, t);
    }
    function pointe(v, k, vite, e, t) { // chaîne du bonnet : dressée au départ du crâne, puis couchée par le vent ; à l'arrêt elle pend vers la vallée
      const F = S.flux, w = clamp(vite / 11, 0, 1), but = [-0.9 - 3.2 * w, lerp(-2.4, 0.5, w) - clamp(v.v[1], -7, 6) * 0.5 + e * 0.6, lerp(1.9, 0.5, w) - S.dir * 1.6 * w]; for (let i = 0; i < 3; i++) F[i] = damp(F[i], but[i], 5, k); S.f += k * (3 + 9 * w);
      const n = laine.n, P = [[-0.055, 0.41, 0]], D = []; for (let i = 0; i < n; i++) {
        const u = min(1, i / (PLIS.length - 1)), m = smooth(0.1, 0.75, u), a = u * (0.25 + w), d = [lerp(-0.7, F[0], m), lerp(3, F[1], m) + sin(S.f - u * 5) * a * 1.3, lerp(0.15, F[2], m) + cos(S.f * 0.8 - u * 4) * a], l = hypot(...d) / (i < PLIS.length ? 0.115 : 0.055); D.push(d); if (i < n - 1) P.push(P[i].map((p, j) => p + d[j] / l));
      } laine.maj(P, D);
    }
    return { body, wheels, anim };
  },
};
