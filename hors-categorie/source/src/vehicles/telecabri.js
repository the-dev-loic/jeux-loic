// Télécabri : une cabine de téléphérique des grandes années, posée sur un châssis à quatre roues, rotor à la place du câble.
// Au manipulateur, Placide, bouquetin cabinier en grand uniforme. Haute, vitrée, dandinante : le vent l'aime trop, le rotor l'allège.
const { sin, cos, abs, min, max, sign, PI } = Math, Q = PI / 2, TAU = PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), lisse = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

/* ---------- cotes (m), origine = centre de masse, sol à y = -1 ---------- */
const RAY = 0.42, LR = 0.3, SOL = -1, Y = SOL + RAY, AV = 1.2, AR = -1.14, Z = 0.9;    // roues, essieux, demi-voie
const MOYEU = 1.56, PALE = 1.12, PIVOT = -0.45;                                        // rotor ; axe du dandinement de la cabine
const DUREE = 2.2, POUSSEE = 0.8, AU_SOL = 0.45;                                      // rotor : durée, portance en l'air et roues au sol (part du poids)

const spec = {
  mass: 960, size: [2.6, 1.9, 1.6], drag: 0.0085, wind: 1.45, tank: 1, burn: 0.0295, headV: 2,
  engine: { F: 8000, P: 62e3, vmax: 18.3, rev: 0.45, brake: 12 },
  susp: { freq: 1.3, damp: 0.42, travel: 0.3 }, steer: { lat: 4.7, max: 0.45 },
  align: { k: 62, c: 10, kAir: 24, cAir: 5 }, air: { up: 5.6, down: 6.6, damp: 1, max: 5 },
  wheels: [[AV, 1], [AV, -1], [AR, 1], [AR, -1]].map(([x, s]) => ({ pos: [x, Y, s * Z], r: RAY, w: LR, mu: 1.05, steer: x > 0 ? 1 : 0, drive: x > 0 ? 0.9 : 1.1 })),
  // pare-chocs, ventre, avant-toit, arrière du toit, chariot du rotor
  spheres: [[1.3, -0.34, 0.42, 0.3], [1.3, -0.34, -0.42, 0.3], [-1.22, -0.34, 0.42, 0.3], [-1.22, -0.34, -0.42, 0.3], [0, -0.46, 0, 0.32], [0.62, 0.87, 0.42, 0.22], [0.62, 0.87, -0.42, 0.22], [-0.58, 0.82, 0, 0.3], [0, 1.36, 0, 0.2]].map(([x, y, z, r]) => ({ c: [x, y, z], r })),
  boxes: [{ c: [0, -0.38, 0], h: [1.55, 0.24, 0.98] }, { c: [0, 0.35, 0], h: [0.94, 0.68, 0.74] }, { c: [-1.12, 0.2, 0], h: [0.2, 0.5, 0.42] }],
  head: { c: [0.2, 0.47, 0], r: 0.28 }, hitch: { front: [1.66, -0.4, 0], rear: [-1.58, -0.4, 0] },
};

/* ---------- atout : rotor ---------- */
const rotor = {
  name: 'Rotor', desc: 'Deux secondes de portance : allège la montée, étire un saut, amortit une chute. Ne vole pas : piquer du nez fait glisser vers l\'avant.', time: DUREE, cooldown: 9,
  tick(v, W, dt) {
    const o = lisse(0, 0.25, DUREE - v.abOn) * lisse(0, 0.2, v.abOn) * dt, { R, v: u, w } = v, g = W.g, droit = clamp(R[4] * 1.6, 0, 1); // couchée ou retournée : plus de portance
    if (v.ground) { u[1] += AU_SOL * g * droit * o; } else {
      u[1] += (POUSSEE * g + clamp((-3.5 - u[1]) * 1.1, 0, 0.35 * g)) * droit * o;                       // sous le poids ; en chute, le disque freine en plus
      u[0] += clamp(R[1], -0.5, 0.5) * 0.55 * g * droit * o; u[2] += (v.input.steer * 3 - u[2]) * 0.5 * o; // le disque tire du côté où il penche
      const k = 1.6 * (w[0] * R[2] + w[1] * R[5] + w[2] * R[8]) * o; w[0] -= R[2] * k; w[1] -= R[5] * k; w[2] -= R[8] * k; // effet gyroscopique : l'assiette se fige
    }
    v.fuel = max(1e-4, v.fuel - 0.008 * W.burnK * dt);
  },
};

/* ---------- teintes communes à toutes les robes ---------- */
const NUIT = '#2b2644', PRUNE = '#4b4268', CREME = '#fbeecb', ACIER = '#a9a7c0', LAITON = '#f0b63c', BOIS = '#c98548', POIL = '#b57f50', CLAIR = '#f0dcb2', MUFLE = '#5a3c42', CORNE = '#7b6166', CORNE2 = '#d3b795', DRAP = '#33498c', DRAP2 = '#26366b', PHARE = '#fff3c2', FEU = '#ff5a3c', VERT = '#49c7a0';

/* ---------- outils de forme ---------- */
/** Contour d'une cabine à la hauteur y : rectangle à coins arrondis (3 points par coin). */
const contour = ([y, hx, hz, c, x0 = 0]) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([a, b], i) => {
  const L = [[x0 + a * hx, b * (hz - c)], [x0 + a * (hx - c * 0.3), b * (hz - c * 0.3)], [x0 + a * (hx - c), b * hz]]; return (i % 2 ? L.reverse() : L).map(([x, z]) => [x, y, z]);
});
/** Peau facettée entre contours successifs, orientée vers l'extérieur du point `centre`. */
function peau(b, T, G, teinte, centre) {
  const F = new Map(), tri = (k, p, q, r) => { const u = q.map((x, i) => x - p[i]), v = r.map((x, i) => x - p[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.hypot(...n) < 1e-7) return; const d = n.reduce((s, x, i) => s + x * (p[i] - centre[i]), 0); if (!F.has(k)) F.set(k, []); F.get(k).push(...p, ...(d < 0 ? [...r, ...q] : [...q, ...r])); };
  for (let i = 0; i < G.length - 1; i++) for (let j = 0, n = G[0].length; j < n; j++) { const l = (j + 1) % n, k = teinte(i, j); if (k) { tri(k, G[i][j], G[i][l], G[i + 1][l]); tri(k, G[i][j], G[i + 1][l], G[i + 1][j]); } }
  for (const [k, P] of F) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); b.geo(g, [0, 0, 0], k); } return b;
}
/** Fuseau lisse le long d'un chemin : anneaux [x, y, z, demi-hauteur, demi-largeur, couleur du tronçon suivant]. */
function fuseau(b, T, an, seg = 7, ref = [0, 0, 1]) {
  const C = an.map((a) => new T.Vector3(a[0], a[1], a[2])), L = an.length - 1, t = new T.Vector3(), n = new T.Vector3(), w = new T.Vector3(), P = [], F = new Map(); let c = '#fff';
  an.forEach((a, i) => { t.copy(C[min(i + 1, L)]).sub(C[max(i - 1, 0)]).normalize(); w.fromArray(ref); w.addScaledVector(t, -t.dot(w)).normalize(); n.crossVectors(w, t); for (let k = 0; k < seg; k++) { const o = (k + 0.5) / seg * TAU, y = cos(o) * a[3], z = sin(o) * a[4]; P.push(a[0] + n.x * y + w.x * z, a[1] + n.y * y + w.y * z, a[2] + n.z * y + w.z * z); } });
  const add = (...v) => { if (!F.has(c)) F.set(c, []); F.get(c).push(...v); }; c = an[0][5]; for (let k = 1; k < seg - 1; k++) add(0, k + 1, k);
  for (let i = 0; i < L; i++) { c = an[i][5] || c; for (let k = 0; k < seg; k++) { const p = i * seg + k, q = i * seg + (k + 1) % seg; add(p, q, p + seg, q, q + seg, p + seg); } } for (let k = 1; k < seg - 1; k++) add(L * seg, L * seg + k, L * seg + k + 1);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex([...F.values()].flat()); g.computeVertexNormals();
  for (const [k, ix] of F) { const h = new T.BufferGeometry(); h.setAttribute('position', g.attributes.position); h.setAttribute('normal', g.attributes.normal); h.setIndex(ix); b.geo(h, [0, 0, 0], k, { smooth: true }); } return b;
}
const disque = (b, T, r, n, pos, c, o) => b.geo(new T.CircleGeometry(r, n), pos, c, o);

/* ---------- cabine ---------- */
const BAS = [[-0.5, 0.64, 0.5, 0.15], [-0.43, 0.8, 0.61, 0.18], [-0.1, 0.94, 0.725, 0.2], [-0.055, 0.96, 0.74, 0.2], [0, 0.96, 0.74, 0.2]]; // y, demi-longueur, demi-largeur, arrondi, avance
const HAUT = [0.92, 0.84, 0.63, 0.18, 0.05], TOIT = [[0.9, 0.95, 0.72, 0.22, 0.05], [0.98, 0.96, 0.73, 0.22, 0.05], [1.08, 0.76, 0.54, 0.2, 0.03], [1.13, 0.4, 0.28, 0.12, 0]];
function cabine(kit, M, N) {
  const T = kit.THREE, b = kit.sculpt(), fond = (y, r, c, haut) => { const P = contour(r).map((p) => [p[0], y, p[2]]); return peau(b, T, [P, P.map(() => [r[4] || 0, y, 0])], () => c, [0, y + (haut ? -1 : 1), 0]); };
  peau(b, T, BAS.map(contour), (i) => (i === 2 ? CREME : i === 3 ? N : M), [0, -0.2, 0]); fond(-0.01, BAS[4], PRUNE, true); fond(-0.5, BAS[0], NUIT, false);
  peau(b, T, TOIT.map(contour), (i) => (i ? N : CREME), [0, 0.5, 0]); fond(1.13, TOIT[3], N, true); fond(0.9, TOIT[0], PRUNE, false);
  // montants : quatre coins, deux par flanc pour la porte coulissante
  const A = contour(BAS[4]), B = contour(HAUT); for (const i of [1, 4, 7, 10]) b.tube([A[i], B[i]], 0.052, M, { seg: 5, steps: 1 });
  b.both((k) => {
    for (const x of [-0.36, 0.3]) b.tube([[x, 0, k * 0.73], [x + 0.03, 0.92, k * 0.625]], 0.034, M, { seg: 4, steps: 1 });
    b.box([1.24, 0.05, 0.04], [-0.02, 0.022, k * 0.75], LAITON); b.box([0.03, 0.32, 0.02], [-0.33, -0.27, k * 0.675], NUIT, { rot: [k * 0.34, 0, 0] }); b.box([0.03, 0.32, 0.02], [0.29, -0.27, k * 0.675], NUIT, { rot: [k * 0.34, 0, 0] });
    b.box([0.035, 0.17, 0.05], [0.2, -0.08, k * 0.755], LAITON);                                            // poignée
    b.at([-0.02, -0.265, k * 0.675], [k * 0.34, k > 0 ? 0 : PI, 0], () => { b.cyl(0.16, 0.15, 0.03, [0, 0, 0.012], CREME, { axis: 'z', seg: 11 }); b.plate([[-0.085, 0.1], [0.095, 0.1], [0.095, 0.055], [0.01, -0.115], [-0.05, -0.115], [0.03, 0.05], [-0.085, 0.05]], 0.02, [0, 0, 0.035], N); }); // cabine n° 7
  });
  // pare-brise relevé en visière, essuie-glace, fanion d'exploitation
  b.at([0.93, 0.9, 0], [0, 0, 0.12], () => { b.box([0.3, 0.03, 0.98], [0.14, 0, 0], N); b.box([0.035, 0.045, 1.02], [0.29, 0, 0], CREME); });
  b.both((k) => b.tube([[0.9, 0.64, k * 0.46], [1.12, 0.9, k * 0.46]], 0.014, ACIER, { seg: 3, steps: 1 }));
  // suspente : le bras coudé qui tenait au câble porte maintenant le rotor ; ses deux galets sont restés
  b.box([0.34, 0.09, 0.3], [-0.5, 1.12, 0], NUIT); b.tube([[-0.5, 1.12, 0], [-0.6, 1.24, 0], [-0.52, 1.36, 0], [-0.3, 1.38, 0], [0.3, 1.38, 0]], 0.055, M, { seg: 5, steps: 7 });
  b.cyl(0.075, 0.055, 0.34, [0, 1.36, 0], NUIT, { seg: 8 }); b.box([0.26, 0.13, 0.17], [0, 1.4, 0], N, { taper: [0.8, 0.8] });
  for (const x of [-0.3, 0.3]) b.lathe([[0.04, -0.055], [0.125, -0.055], [0.085, 0], [0.125, 0.055], [0.04, 0.055]], [x, 1.34, 0], LAITON, { axis: 'z', seg: 8 });
  // panier à skis
  b.box([0.27, 0.05, 0.78], [-1.09, -0.26, 0], ACIER); for (const y of [0.02, 0.4]) { b.box([0.03, 0.05, 0.82], [-1.25, y, 0], ACIER); b.both((k) => b.box([0.32, 0.05, 0.03], [-1.1, y, k * 0.4], ACIER)); } b.both((k) => b.box([0.03, 0.7, 0.03], [-1.25, 0.08, k * 0.4], ACIER));
  [[-0.27, M, 1.13], [-0.13, M, 1.07], [0.06, CREME, 1.2], [0.2, CREME, 1.24], [0.33, LAITON, 0.96]].forEach(([z, c, h], i) => { b.at([-1.13, -0.22, z], [z * 0.16, 0, 0.03], () => { b.box([0.035, h, 0.1], [0, h / 2, 0], c); b.box([0.035, 0.16, 0.1], [-0.04, h + 0.06, 0], c, { rot: [0, 0, 0.55], taper: [1, 0.5] }); if (i % 2 || i === 4) b.box([0.05, 0.07, 0.11], [-0.01, h * 0.55, 0], N); }); });
  // poste : pupitre, volant de manœuvre, tirette du rotor
  b.box([0.22, 0.24, 0.72], [0.79, 0.09, 0], BOIS, { taper: [0.7, 0.95] }); for (const z of [-0.22, 0.22]) b.cyl(0.055, 0.055, 0.03, [0.76, 0.22, z], CREME, { seg: 8 });
  b.at([0.54, 0.25, -0.1], [0, 0, 0.5], () => { b.torus(0.15, 0.02, [0, 0, 0], LAITON, { axis: 'x', seg: 9, tseg: 3 }); b.box([0.02, 0.03, 0.28], [0, 0, 0], LAITON); b.box([0.02, 0.28, 0.03], [0, 0, 0], LAITON); });
  b.tube([[0.15, 0.91, 0.36], [0.15, 0.6, 0.36]], 0.01, CREME, { seg: 3, steps: 1 }); b.box([0.04, 0.045, 0.13], [0.15, 0.585, 0.36], BOIS); return b.mesh();
}
/** Vitrage : teinte très légère et deux reflets francs par vitre (alpha par sommet), dégagés du visage. */
function vitres(kit) {
  const T = kit.THREE, A = contour(BAS[4]), B = contour(HAUT), P = [], C = [], quad = (a, b, c, d, w) => { for (const p of [a, b, c, a, c, d]) { P.push(...p); C.push(w > 0.3 ? 1 : 0.6, w > 0.3 ? 1 : 0.88, w > 0.3 ? 1 : 0.93, w); } }, mix = (p, q, u) => p.map((x, i) => x + (q[i] - x) * u);
  for (const [i, j] of [[2, 3], [5, 6], [8, 9]]) { // flanc droit, arrière, flanc gauche ; l'avant est ouvert sous la visière
    quad(A[i], A[j], B[j], B[i], 0.13); const at = (u, h) => { const p = mix(mix(A[i], A[j], u), mix(B[i], B[j], u), h); p[2] *= 1.006; p[0] *= i === 5 ? 1.006 : 1; return p; };
    for (const [u, l] of i === 5 ? [[0.12, 0.12], [0.3, 0.04]] : i === 2 ? [[0.76, 0.09], [0.88, 0.03]] : [[0.08, 0.09], [0.2, 0.03]]) quad(at(u, 0.06), at(u + l, 0.06), at(u + l + 0.06, 0.94), at(u + 0.06, 0.94), 0.5);
  }
  const fin = P.length / 3; for (let i = 0; i < 18; i++) { const p = (j, r) => [cos(j / 18 * TAU) * r, MOYEU + 0.05 + r * 0.05, sin(j / 18 * TAU) * r]; quad(p(i, 0.2), p(i, PALE), p(i + 1, PALE), p(i + 1, 0.2), i % 9 < 2 ? 0.42 : 0.24); } // disque du rotor, montré par `souffle`
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 4)); g.computeVertexNormals();
  const m = kit.mat('#fff', { vertex: true, side: T.DoubleSide, opacity: 0.998, vitre: 7 }); m.depthWrite = false; const v = new T.Mesh(g, m); v.renderOrder = 2; v.frustumCulled = false; v.souffle = (on) => g.setDrawRange(0, on ? Infinity : fin); return v;
}
function chassis(kit, M, N) {
  const T = kit.THREE, b = kit.sculpt();
  b.both((k) => {
    b.box([2.86, 0.13, 0.12], [0.02, -0.55, k * 0.36], NUIT); b.box([0.5, 0.1, 0.16], [0.02, -0.52, k * 0.72], BOIS);        // longerons, marchepied
    for (const x of [-0.18, 0.2]) b.box([0.05, 0.08, 0.36], [x, -0.53, k * 0.54], NUIT);
    for (const x of [AV, AR]) { const n = 5, S = Array.from({ length: n + 1 }, (_, i) => { const a = (x > 0 ? 18 : 12) * PI / 180 + i / n * 150 * PI / 180; return [cos(a), sin(a)]; }); // garde-boue
      b.plate([...S.map(([c, s]) => [c * 0.62, s * 0.62]), ...S.reverse().map(([c, s]) => [c * 0.565, s * 0.565])], 0.36, [x, Y + 0.02, k * 0.92], N); b.box([0.05, 0.05, 0.5], [x, Y + 0.56, k * 0.6], NUIT); }
    b.at([1.28, -0.2, k * 0.38], [0, k * -0.1, 0], () => { b.lathe([[0.07, -0.2], [0.17, -0.07], [0.185, 0.06], [0.15, 0.075]], [0, 0, 0], M, { axis: 'x', seg: 10 }); b.torus(0.17, 0.022, [0.065, 0, 0], LAITON, { axis: 'x', seg: 10, tseg: 3 }); disque(b, T, 0.155, 11, [0.077, 0, 0], PHARE, { rot: [0, Q, 0], unlit: true }); });
    b.box([0.06, 0.3, 0.06], [1.22, -0.4, k * 0.38], NUIT); disque(b, T, 0.07, 8, [-1.475, -0.4, k * 0.56], FEU, { rot: [0, -Q, 0], unlit: true }); b.cyl(0.085, 0.085, 0.08, [-1.43, -0.4, k * 0.56], N, { axis: 'x', seg: 8 });
    b.cyl(0.09, 0.09, 0.1, [1.6, -0.4, k * 0.5], NUIT, { axis: 'x', seg: 6 });                                                 // tampons de gare
  });
  b.box([0.13, 0.2, 1.5], [1.5, -0.4, 0], BOIS); b.box([0.14, 0.07, 1.52], [1.502, -0.4, 0], CREME); b.box([0.1, 0.13, 1.3], [-1.42, -0.54, 0], BOIS); b.box([0.14, 0.08, 0.08], [1.6, -0.4, 0], LAITON); b.box([0.16, 0.08, 0.08], [-1.5, -0.42, 0], LAITON);
  b.box([0.44, 0.24, 0.5], [-1.16, -0.42, 0], ACIER, { taper: [0.85, 0.85] }); for (const z of [-0.15, 0, 0.15]) b.box([0.3, 0.05, 0.06], [-1.16, -0.29, z], PRUNE);           // petit moteur
  b.tube([[-1.2, -0.48, 0.26], [-1.38, -0.5, 0.42], [-1.6, -0.44, 0.42]], 0.045, ACIER, { seg: 5, steps: 4 }); for (const x of [AV, AR]) b.box([0.22, 0.2, 0.34], [x, Y + 0.02, 0], ACIER, { taper: [0.7, 0.7] }); return b.mesh();
}
function roue(kit, k, M, N) {
  const T = kit.THREE, b = kit.sculpt(), r = RAY, w = LR / 2, o = { axis: 'z', seg: 11 }, cr = new T.BoxGeometry(0.1, 0.05, w * 0.98); cr.setIndex([...cr.index.array].filter((_, i) => i < 6 || (i > 11 && i < 18) || i > 23));
  b.at([0, 0, 0], [0, k < 0 ? PI : 0, 0], () => {
    b.lathe([[r * 0.56, -w * 0.8], [r * 0.9, -w], [r * 0.94, 0], [r * 0.9, w], [r * 0.65, w * 0.94]], [0, 0, 0], NUIT, o); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; b.geo(cr, [cos(a) * r * 0.945, sin(a) * r * 0.945, (i % 2 ? 0.5 : -0.5) * w], PRUNE, { rot: [0, 0, a - Q] }); }
    b.lathe([[r * 0.65, w * 0.94], [r * 0.48, w * 0.8], [r * 0.2, w * 0.75]], [0, 0, 0], CREME, o); b.lathe([[r * 0.27, w * 0.7], [r * 0.2, w * 1.15], [0, w * 1.2]], [0, 0, 0], N, { axis: 'z', seg: 7 });
    for (let i = 0; i < 4; i++) b.at([0, 0, 0], [0, 0, i / 4 * TAU], () => b.box([r * 0.3, 0.07, 0.03], [r * 0.36, 0, w * 0.76], M)); disque(b, T, r * 0.58, 7, [0, 0, -w * 0.75], PRUNE, { rot: [0, PI, 0] });
  }); return b.mesh();
}

/* ---------- Placide, bouquetin cabinier ---------- */
function buste(kit, N) { // tunique croisée, épaulettes, bras gauche au volant, poinçonneuse en sautoir
  const T = kit.THREE, b = kit.sculpt(); b.lathe([[0.25, -0.2], [0.27, 0], [0.24, 0.16], [0.13, 0.25]], [0, 0, 0], DRAP, { seg: 10, smooth: true, scale: [0.85, 1, 1.08] }); b.lathe([[0.14, 0.2], [0.15, 0.27], [0.12, 0.29]], [0.01, 0, 0], N, { seg: 9 });
  b.both((k) => { b.box([0.17, 0.035, 0.13], [0, 0.185, k * 0.21], LAITON, { rot: [k * 0.35, 0, 0] }); for (const y of [-0.06, 0.03, 0.12]) b.box([0.03, 0.036, 0.036], [0.222 - max(0, y) * 0.35, y, k * 0.065], LAITON); });
  b.tube([[0.1, 0.2, -0.13], [0.22, 0.02, 0.03], [0.17, -0.14, 0.17]], 0.018, MUFLE, { seg: 4, steps: 4 });
  fuseau(b, T, [[0, 0.12, -0.24, 0.085, 0.08, DRAP], [0.14, -0.02, -0.3, 0.075, 0.07], [0.29, 0.06, -0.26, 0.062, 0.06, N], [0.32, 0.08, -0.25, 0.062, 0.06, POIL], [0.4, 0.14, -0.21, 0.05, 0.05, MUFLE], [0.46, 0.17, -0.19, 0.05, 0.05]], 6); return b.mesh({ receive: false });
}
function bras(kit, N) { // bras droit, pivot à l'épaule, tendu vers +x
  const b = kit.sculpt(); fuseau(b, kit.THREE, [[-0.03, 0, 0, 0.07, 0.07, DRAP], [0.05, 0, 0, 0.085, 0.08], [0.24, -0.01, 0, 0.066, 0.064], [0.27, -0.01, 0, 0.075, 0.072, N], [0.31, -0.01, 0, 0.07, 0.066, POIL], [0.38, 0, 0, 0.05, 0.05, MUFLE], [0.47, 0, 0, 0.056, 0.056], [0.49, 0, 0, 0.03, 0.03]], 6); return b.mesh({ receive: false });
}
const OEIL = [0.125, 0.235, 0.135];
function tete(kit, N) { // origine : pivot du cou
  const T = kit.THREE, b = kit.sculpt(), face = { rot: [0, Q, 0] };
  fuseau(b, T, [[-0.05, -0.06, 0, 0.12, 0.12, POIL], [-0.02, 0.1, 0, 0.12, 0.12]], 8);
  fuseau(b, T, [[-0.2, 0.22, 0, 0.06, 0.06, POIL], [-0.14, 0.235, 0, 0.16, 0.155], [0.01, 0.245, 0, 0.2, 0.19], [0.14, 0.205, 0, 0.165, 0.155], [0.25, 0.15, 0, 0.12, 0.115, CLAIR], [0.36, 0.115, 0, 0.112, 0.118], [0.43, 0.11, 0, 0.085, 0.09], [0.455, 0.11, 0, 0.03, 0.03]], 10);
  b.box([0.07, 0.075, 0.14], [0.43, 0.165, 0], MUFLE, { taper: [0.7, 0.75] }); b.box([0.17, 0.018, 0.232], [0.36, 0.062, 0], MUFLE);
  fuseau(b, T, [[0.24, 0.04, 0, 0.09, 0.08, CLAIR], [0.25, -0.05, 0, 0.075, 0.07], [0.29, -0.2, 0, 0.004, 0.004]], 6);                    // barbiche de service
  b.both((k) => {
    fuseau(b, T, [[0.36, 0.1, k * 0.09, 0.035, 0.03, MUFLE], [0.31, 0.075, k * 0.17, 0.04, 0.03], [0.24, 0.12, k * 0.22, 0.006, 0.006]], 4); // moustache relevée
    b.ball(0.1, [OEIL[0], OEIL[1], k * OEIL[2]], '#fffaf0', { smooth: true, seg: 6 }); b.at([OEIL[0], OEIL[1], k * OEIL[2]], [0, k * -0.62, 0], () => { disque(b, T, 0.055, 9, [0.098, 0, 0], NUIT, face); disque(b, T, 0.018, 5, [0.101, 0.02, k * -0.012], '#ffffff', face); });
    fuseau(b, T, [[-0.07, 0.23, k * 0.15, 0.03, 0.025, POIL], [-0.12, 0.2, k * 0.25, 0.062, 0.025], [-0.19, 0.12, k * 0.33, 0.006, 0.006]], 4, [0.6, 0, 0.3 * k]);
    // grandes cornes à nodosités, balayées vers l'arrière
    const c = [[-0.02, 0.38, 0.08, 0.068], [-0.07, 0.465, 0.125, 0.07], [-0.17, 0.515, 0.17, 0.064], [-0.29, 0.51, 0.215, 0.056], [-0.4, 0.44, 0.25, 0.046], [-0.46, 0.32, 0.27, 0.006]], R = []; c.forEach((p, i) => { const q = c[i + 1]; R.push([p[0], p[1], k * p[2], p[3], p[3] * 0.8, CORNE]); if (q) { const m = p.map((x, j) => x + (q[j] - x) * 0.6), n = p.map((x, j) => x + (q[j] - x) * 0.78); R.push([m[0], m[1], k * m[2], m[3] * 1.22, m[3] * 0.98, CORNE2], [n[0], n[1], k * n[2], n[3] * 1.22, n[3] * 0.98, CORNE]); } }); fuseau(b, T, R, 4);
  });
  b.at([0.075, 0.415, 0], [0.1, 0, -0.16], () => { b.cyl(0.135, 0.13, 0.05, [0, 0, 0], N, { seg: 11 }); b.lathe([[0.13, 0.025], [0.17, 0.1], [0, 0.125]], [0, 0, 0], DRAP2, { seg: 11, scale: [1.05, 1, 1] }); b.cyl(0.1, 0.13, 0.014, [0.085, -0.025, 0], NUIT, { seg: 9, rot: [0, 0, -0.18] }); b.ball(0.036, [0.142, 0.035, 0], LAITON, { detail: 0 }); }); // casquette
  return b.mesh({ receive: false });
}
/** Paupières et sourcils, pivot sur l'axe des yeux. */
function paupieres(kit) {
  const T = kit.THREE, b = kit.sculpt(); b.both((k) => { b.geo(new T.SphereGeometry(0.11, 8, 3, 0, TAU, 0, Q), [0, 0, k * OEIL[2]], POIL, { smooth: true, rot: [0, 0, 0] }); b.box([0.045, 0.045, 0.15], [0.07, 0.104, k * (OEIL[2] + 0.01)], CLAIR, { rot: [k * -0.2, k * -0.5, -0.3], taper: [0.6, 0.8] }); }); return b.mesh({ receive: false });
}
function pales(kit, N) { // une pale de sapin verni, bout peint ; trois exemplaires posés dans `anim`
  const b = kit.sculpt(); b.cyl(0.05, 0.04, 0.2, [0.1, 0, 0], ACIER, { axis: 'x', seg: 5 }); b.at([0, 0, 0], [0.16, 0, 0], () => { const P = (x0, x1, a, c, d) => b.plate([[x0, -a], [x1, -c], [x1, c * 0.7], [x0, a * 0.7]], 0.028, [0, 0, 0], d, { rot: [Q, 0, 0] }); P(0.17, 0.72, 0.07, 0.135, CREME); P(0.72, 0.82, 0.135, 0.145, NUIT); P(0.82, PALE, 0.145, 0.11, N); }); return b.geometry();
}

export default {
  id: 'telecabri', name: 'Télécabri', pilote: { nom: 'Placide', espece: 'bouquetin' }, devise: 'Attention à la fermeture des portes.',
  notes: { puissance: 2, adherence: 4, stabilite: 2, autonomie: 2 },
  colors: [{ name: 'Rouge funi', main: '#d23a35', accent: '#2f7f8c' }, { name: 'Bleu glacier', main: '#3b86c8', accent: '#f4a92f' }, { name: 'Vert alpage', main: '#5c9a45', accent: '#8a3352' }, { name: 'Jaune premier tronçon', main: '#f3bb31', accent: '#3d4796' }],
  son: { cyl: 3, bas: 40, haut: 165, rauque: 0.3, sifflet: 0.45 },
  spec, ability: rotor,
  build(kit, look = {}) {
    const T = kit.THREE, M = look.main || this.colors[0].main, N = look.accent || this.colors[0].accent, corps = new T.Group(), nœud = (p, x, y, z, ...o) => { const g = new T.Group(); g.position.set(x, y, z); if (o.length) g.add(...o); p.add(g); return g; };
    corps.add(chassis(kit, M, N)); const verre = vitres(kit); const nacelle = nœud(nœud(corps, 0, PIVOT, 0), 0, -PIVOT, 0, cabine(kit, M, N), verre), balance = nacelle.parent;
    const tronc = nœud(nacelle, 0.02, -0.03, 0, buste(kit, N)), cou = nœud(tronc, 0.07, 0.22, 0, tete(kit, N)), cils = nœud(cou, OEIL[0], OEIL[1], 0, paupieres(kit)), main = nœud(tronc, 0, 0.13, 0.27, bras(kit, N));
    cou.scale.setScalar(1.22); const lot = (g, n, m, p) => { const o = new T.InstancedMesh(g, m, n); o.castShadow = true; o.frustumCulled = false; p.add(o); return o; };
    const helice = lot(pales(kit, N), 3, kit.mat('#fff', { vertex: true, side: T.DoubleSide }), nacelle);
    const tiges = lot(new T.CylinderGeometry(1, 1, 1, 4, 1, true).rotateZ(-Q).translate(0.5, 0, 0), 12, kit.mat('#fff'), corps); for (let i = 0; i < 12; i++) tiges.setColorAt(i, new T.Color(i < 4 ? PRUNE : i < 8 ? ACIER : M));
    const wheels = spec.wheels.map((q) => roue(kit, sign(q.pos[2]), M, N)), m = new T.Matrix4(), X = new T.Vector3(), U = new T.Vector3(), W = new T.Vector3(), E = new T.Euler(), q4 = new T.Quaternion(), P = new T.Vector3(), UN = new T.Vector3(1, 1, 1);
    const tige = (i, A, B, r) => { X.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); U.set(0.31, 0.2, 0.93).cross(X).normalize(); W.crossVectors(X, U).normalize().multiplyScalar(r); U.multiplyScalar(r); tiges.setMatrixAt(i, m.makeBasis(X, U, W).setPosition(...A)); };
    const S = { a: 0, om: 4, pl: 0.2, bz: 0, vz: 0, bx: 0, wx: 0, vv: 0, acc: 0, y: 0, vy: 0, dir: 0, bras: 0, oeil: 0, air: 0 }; // état d'animation, sans effet sur la physique
    return { body: corps, wheels, anim(v, dt, t, acteur) {
      const k = clamp(dt, 0, 0.04), ko = !!v.ko, on = v.abOn > 0 && !ko, air = !ko && v.airT > 0.15, I = v.input, vit = v.speed; let c = 0, roulis = 0;
      v.wheels.forEach((q, i) => { const d = q.comp - q.sag - v.lift, [x, y, z] = q.pos, g = sign(z), h = y + d; c += d / 4; roulis += g * d / 4; tige(i, [x * 0.94, Y + 0.02, g * 0.12], [x, h, z - g * 0.1], 0.05); tige(i + 4, [x, h, z - g * 0.2], [x, Y + 0.54, g * 0.56], 0.035); tige(i + 8, [x, h + (Y + 0.54 - h) * 0.42, g * (0.7 - 0.14 * 0.42)], [x, Y + 0.54, g * 0.56], 0.062); }); tiges.instanceMatrix.needsUpdate = true;
      // la cabine se dandine : deux pendules amortis, excités par l'accélération et les roues
      S.dir = damp(S.dir, ko ? 0 : acteur?.steer ?? I.steer, 8, k); S.acc = damp(S.acc, dt > 1e-3 ? clamp((vit - S.vv) / dt, -14, 14) : 0, 7, k); S.vv = vit;
      S.vz += (90 * (clamp(S.acc * 0.006, -0.06, 0.06) - S.bz) - 5 * S.vz) * k; S.bz = clamp(S.bz + S.vz * k, -0.08, 0.08); S.wx += (80 * (clamp(-S.dir * 0.05 + roulis * 0.2, -0.06, 0.06) - S.bx) - 4.5 * S.wx) * k; S.bx = clamp(S.bx + S.wx * k, -0.07, 0.07); balance.rotation.set(S.bx, 0, S.bz);
      // rotor : pales lasses pendant la recharge, tendues quand il est prêt, en corolle à pleine poussée
      const pret = v.abT <= 0; S.om = damp(S.om, ko ? 0.4 : on ? 46 : pret ? 5 : 1.6, on ? 9 : 2.2, k); S.a = (S.a + S.om * dt) % TAU; S.pl = damp(S.pl, on ? 0.09 : pret && !ko ? -0.05 : -0.34, on ? 12 : 3, k); verre.souffle(S.om > 20);
      for (let i = 0; i < 3; i++) helice.setMatrixAt(i, m.compose(P.set(0, MOYEU, 0), q4.setFromEuler(E.set(0, S.a + i * TAU / 3, S.pl + (on ? 0 : sin(t * 3 + i * 2) * 0.02), 'YXZ')), UN)); helice.instanceMatrix.needsUpdate = true;
      // Placide : flegme au sol, yeux ronds en l'air, tire la poignée du rotor
      S.vy -= (150 * (S.y + c * 0.3) + 12 * S.vy) * k; S.y = clamp(S.y + S.vy * k, -0.06, 0.05); S.air = damp(S.air, air ? 1 : 0, 8, k); S.bras = damp(S.bras, on ? 1 : 0, 14, k);
      tronc.position.y = -0.03 + S.y - (ko ? 0.05 : 0); tronc.rotation.set(S.dir * 0.12 - S.bx * 2, 0, clamp(S.acc * 0.01, -0.12, 0.12) - (ko ? 0.12 : 0));
      const signe = !ko && !on && t % 9 > 7.6 ? sin((t % 9 - 7.6) / 1.4 * PI) : 0;                                    // de temps en temps, il porte la main à la casquette
      main.rotation.set(0, 0.05 - signe * 0.35 - S.bras * 0.2, ko ? -1.1 + sin(t * 2) * 0.1 : -0.05 + sin(t * 11) * 0.012 * min(1, abs(vit)) + S.bras * (1.38 + sin(t * 19) * 0.07) + signe * 1.2);
      if (ko) cou.rotation.set(0.35 + sin(t * 2.4) * 0.12, -0.5, -0.32 + sin(t * 3.1) * 0.05); else cou.rotation.set(-S.dir * 0.1 - S.bx * 2, -S.dir * 0.45 - signe * 0.35, clamp(-v.pitch, -0.5, 0.5) * 0.3 + S.y * 1.5 + S.bras * 0.14 + sin(t * 1.4) * 0.02);
      S.oeil = damp(S.oeil, ko ? -1.35 : on ? 0.85 : air ? 0.7 : I.brake > 0.1 ? -0.35 : 0.12, 13, k); cils.rotation.z = S.oeil - (!ko && t % 3.7 < 0.12 ? 0.9 : 0);
    } };
  },
};
