// Dahu : un vieil œuf de télécabine perché sur quatre longues jambes à roues. Au manche, Zénon, dahu flegmatique.
// Les jambes sont de vraies jambes : cinématique inverse épaule → genou → moyeu, et en échasses elles enjambent.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), TAU = Math.PI * 2;

/* ---------- cotes (m), origine = centre de masse ---------- */
const RAY = 0.46, Y = RAY - 1.26, AV = 1.25, AR = -1.6, Z = 1.08;      // roue, moyeu au repos, essieux, demi-voie
const LIFT = 0.65, ECART = 0.2, PAS = 1;                                // échasses : allonge, écartement, repli maxi d'une jambe
const CUISSE = 0.9, JAMBE = 1.4, CHEVILLE = 0.2;                        // segments ; retrait de la cheville vers l'intérieur
const EPAULES = [[0.5, -0.1, 0.62], [0.5, -0.1, -0.62], [-0.56, -0.1, 0.62], [-0.56, -0.1, -0.62]]; // même ordre que les roues
const roue = (x, c) => ({ pos: [x, Y, c * Z], r: RAY, w: 0.2, mu: 1.05, steer: x > 0 ? 1 : -0.45 });

const spec = {
  mass: 780, size: [3, 1.9, 1.8], drag: 0.007, tank: 1, burn: 0.03, headV: 2.2,
  engine: { F: 7200, P: 66e3, vmax: 20.5, rev: 0.45, brake: 15 },       // frein puissant et nacelle haute : ça pique du nez
  susp: { freq: 1, damp: 0.38, travel: 0.5 }, steer: { lat: 5, max: 0.45 },
  align: { k: 60, c: 11, kAir: 24, cAir: 5 }, air: { up: 6.5, down: 7.5, damp: 0.7, max: 6 },
  wheels: [roue(AV, 1), roue(AV, -1), roue(AR, 1), roue(AR, -1)],
  spheres: [{ c: [0.28, 0.26, 0], r: 0.66 }, { c: [-0.28, 0.26, 0], r: 0.66 }, { c: [0.7, 0.17, 0], r: 0.32 }, { c: [-0.68, 0.28, 0], r: 0.36 }, { c: [-0.3, 0.82, 0], r: 0.32 }],
  // la nacelle en deux boîtes, puis une par jambe (elles suivent les roues, voir `jambes`)
  boxes: [{ c: [0, 0.45, 0], h: [0.66, 0.52, 0.58] }, { c: [0, 0.42, 0], h: [1, 0.32, 0.42] }, ...[[AV, 1], [AV, -1], [AR, 1], [AR, -1]].map(([x, c]) => ({ c: [x, Y + 0.2, c * 0.56], h: [0.3, 0.4, 0.56] }))],
  head: { c: [0.1, 0.7, 0], r: 0.3 }, hitch: { front: [1.06, 0, 0], rear: [-1.1, -0.3, 0] },
};

/* ---------- atout : échasses ---------- */
// Tout se déduit de v.lift et v.abData (copiés par le bot) : `jambes` replace à chaque pas les roues et leurs boîtes.
const BAC = Array.from({ length: 12 }, () => ({ nx: 0, ny: 1, nz: 0, d: 0, sol: null })), P3 = [0, 0, 0];
const sur = (C, R, k) => C.nx * R[k] + C.ny * R[k + 3] + C.nz * R[k + 6];           // normale projetée sur l'axe k (0 avant, 1 haut, 2 droite)
/** Une face franchissable arrive-t-elle devant la roue q (jambe déjà repliée de j) ? On balaie vers l'avant, le premier contact décide. */
function bute(v, W, q, j) {
  const R = v.R, c = v.pt(q.pos, P3), k = q.comp - q.sag - v.lift, r = q.r * 0.97, l0 = 0.45 + Math.max(v.speed, 1.5) * 0.14, loin = W.near(c[0]) || W.near(c[0] + l0) ? l0 : 0.5; // sans solide proche, seul le relief compte : on regarde court
  const mur = (a, h) => { // roue avancée de a et levée de h : 1 = elle bute, -1 = elle roulera dessus, 0 = rien
    const n = W.contacts(c[0] + R[0] * a + R[1] * (k + h), c[1] + R[3] * a + R[4] * (k + h), c[2] + R[6] * a + R[7] * (k + h), r, 0, BAC); let m = 0;
    for (let i = 0; i < n; i++) {
      const C = BAC[i], o = C.sol; if (sur(C, R, 0) > -0.15) continue; let cu = sur(C, R, 1);
      if (o) { const e = o.type !== 'box' ? o.r : [0, 1, 2].some((x) => Math.abs(sur(C, W.at(o).R, x)) > 0.995) ? null : 0; if (e !== null) cu *= (Math.max(C.d, 0) + e) / (r + e); m = -1; } // arête ou rondin : angle qu'aura le premier toucher
      if (cu < 0.36) return 1;
    } return m;
  };
  for (let a = 0.1; a < loin; a += 0.35) { const m = mur(a, 0); if (m) return m > 0 && mur(a, PAS - j) < 1; } return false;
}
/** Saute-mouton : bondit par-dessus l'équipier qu'on allait percuter. Vrai tant que les jambes doivent rester repliées au-dessus de lui. */
function bond(v, W) {
  const m = W.vehicles.find((o) => o !== v); if (!m || Math.abs(m.p[2] - v.p[2]) > 2.1 || Math.abs(m.p[1] - v.p[1]) > 2.8) return false;
  const dx = m.p[0] - v.p[0], dv = v.v[0] - m.v[0], trou = dx - 1.75 + Math.min(...m.boxes.map((b) => b.c[0] - b.h[0]));
  if (!v.abData.saut && v.ground > 1 && dv > 3 && trou > -0.8 && trou < 0.1 + dv * 0.17) { v.abData.saut = W.t; v.v[1] += 5.2; v.v[0] += clamp(9.5 - dv, 0, 4); } return !!v.abData.saut && W.t - v.abData.saut < 1.1 && dx < 5 && dx > -3.4;
}
function jambes(v, W, dt) {
  const Q = v.wheels, D = v.abData, on = v.abOn > 0, R = v.R; if (v.boxes === spec.boxes) { v.boxes = spec.boxes.map((b) => ({ c: [...b.c], h: [...b.h] })); for (const q of Q) q.pos = [...q.pos]; }
  v.lift += clamp(((on ? LIFT : 0) - v.lift) * 14 * dt, -0.9 * dt, 4 * dt); if (!on && v.lift < 1e-3) v.lift = 0; const u = v.lift / LIFT, haut = u > 0.25, vol = on && bond(v, W);
  Q.forEach((q, i) => {
    const c = i % 2 ? -1 : 1, K = 'j' + i; let j = D[K] || 0;
    if (haut && (vol || bute(v, W, q, j))) { j = Math.min(PAS, j + q.comp + 6 * dt); q.comp = 0; } else if (j) j = Math.max(0, j - 1.6 * dt); if (haut || j) D[K] = j;
    q.pos[1] = Y + j; q.pos[2] = c * (Z + ECART * u); const b = v.boxes[i + 2], l = 0.56 - 0.42 * Math.min(1, u * 1.6); b.c[1] = q.pos[1] + q.comp - q.sag - v.lift + 0.2; b.c[2] = c * (Z + 0.04 + ECART * u - l); b.h[2] = l; // au repos les boîtes ferment l'entre-jambes, déployées elles s'ouvrent
  });
  if (!u) { D.th = undefined; return; }
  // assiette : parallèle à la pente sous les roues, gardée en mémoire quand un essieu est en l'air
  const t = v.pitch; if ((Q[0].on || Q[1].on) && (Q[2].on || Q[3].on)) D.th = t + Math.atan((Q[0].comp + Q[1].comp - Q[2].comp - Q[3].comp) / 2 / (AV - AR)); else D.th ??= t;
  const e = D.th - t, w = v.w, a = Math.abs(e) < 1.3 ? u * (150 * e - 13 * (w[0] * R[2] + w[1] * R[5] + w[2] * R[8])) * dt : 0; w[0] += R[2] * a; w[1] += R[5] * a; w[2] += R[8] * a;
}

/* ---------- outils de forme ---------- */
/** Nappe lisse f(u,v) → [x,y,z], u et v dans [0,1], normale = du × dv calculée sur la vraie surface. pole : bouts u=0 et u=1 pincés en pointe. */
function nappe(T, f, nu, nv, pole = false) {
  const p = [], n = [], ix = [], e = 2e-3, a = new T.Vector3(), b = new T.Vector3(), q = new T.Vector3();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, U = clamp(u, 0.02, 0.98); p.push(...f(u, v)); a.fromArray(f(U + e, v)).sub(q.fromArray(f(U - e, v))); b.fromArray(f(U, v + e)).sub(q.fromArray(f(U, v - e))); a.cross(b).normalize(); n.push(a.x, a.y, a.z);
    if (i < nu && j < nv) { const k = i * (nv + 1) + j, l = k + nv + 1; if (!pole || i) ix.push(k, l, k + 1); if (!pole || i < nu - 1) ix.push(k + 1, l, l + 1); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
}
/** Membre : anneaux [x, y, z, demi-hauteur, demi-largeur, couleur du tronçon qui suit (ou facette → couleur)], section à `seg` pans. */
function membre(b, T, an, { seg = 6, ref = [0, 0, 1], smooth = false, tour = 0.5, bouts = true } = {}) {
  const C = an.map((a) => new T.Vector3(a[0], a[1], a[2])), L = C.length - 1, t = new T.Vector3(), n = new T.Vector3(), w = new T.Vector3(), P = [], F = new Map(); let c = '#fff';
  an.forEach((a, i) => { t.copy(C[Math.min(i + 1, L)]).sub(C[Math.max(i - 1, 0)]).normalize(); w.fromArray(ref); w.addScaledVector(t, -t.dot(w)).normalize(); n.crossVectors(w, t); for (let k = 0; k < seg; k++) { const o = (k + tour) / seg * TAU, y = Math.cos(o) * a[3], z = Math.sin(o) * a[4]; P.push(C[i].x + n.x * y + w.x * z, C[i].y + n.y * y + w.y * z, C[i].z + n.z * y + w.z * z); } });
  const tri = (k, ...v) => { const t = c.call ? c(k) : c; if (!F.has(t)) F.set(t, []); F.get(t).push(...v); };
  for (let i = 0; i < L; i++) { c = an[i][5] || c; if (bouts && !i && an[0][3] > 0.012) for (let k = 1; k < seg - 1; k++) tri(0, 0, k + 1, k); for (let k = 0; k < seg; k++) { const p = i * seg + k, q = i * seg + (k + 1) % seg; if (an[i][3] > 0.012) tri(k, p, q, p + seg); if (an[i + 1][3] > 0.012) tri(k, q, q + seg, p + seg); } }
  if (bouts && an[L][3] > 0.012) for (let k = 1; k < seg - 1; k++) tri(0, L * seg, L * seg + k, L * seg + k + 1);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); if (smooth) { g.setIndex([...F.values()].flat()); g.computeVertexNormals(); }
  for (const [k, ix] of F) { const h = new T.BufferGeometry(); h.setAttribute('position', g.attributes.position); if (smooth) h.setAttribute('normal', g.attributes.normal); h.setIndex(ix); b.geo(h, [0, 0, 0], k, { smooth }); } return b;
}
/** L'œuf : p = 0 au nez → π à la queue, t = angle depuis le dessus (+ = droite), k = décollement. */
const oeuf = (p, t, k = 0) => { const c = Math.cos(p), e = Math.max(Math.sin(p), 0) ** 0.92 * (1 - 0.12 * c), C = Math.cos(t); return [(1.02 + k) * c, 0.22 + ((C > 0 ? 0.92 : 0.64) + k) * e * C, (0.66 + k) * e * Math.sin(t)]; };
/** Ligne de ceinture : verre au-dessus, tôle au-dessous. À l'arrière elle remonte, la coque devient un abdomen plein. */
const bord = (p) => { const c = Math.cos(p), q = clamp(0.1 - c, 0, 1), y = 0.03 + 0.05 * Math.max(c, 0) ** 2 + 0.38 * q * q * (3 - 2 * q), e = Math.sin(p) ** 0.92 * (1 - 0.12 * c); return Math.acos(clamp(y / (0.92 * Math.max(e, 1e-3)), -1, 1)); };

/* ---------- teintes communes à toutes les robes ---------- */
const NUIT = '#2f2745', PRUNE = '#4a3d69', CREME = '#f8e9c8', POIL = '#c07a40', MASQUE = '#4b3048', CORNE = '#654152', CORNE2 = '#dcb78c', MARINE = '#3458b0', CUIR = '#a4562b', BOIS = '#dc9f5e', ACIER = '#dfe6f0', FEU = '#ff5b3a', PHARE = '#fff2c0';

function nacelle(kit, M, N) {
  const T = kit.THREE, b = kit.sculpt(), PI = Math.PI, d = (p) => clamp(0.09 / Math.max(0.66 * Math.sin(p), 0.05), 0, 0.45), peau = (f, nu, nv, c) => b.geo(nappe(T, f, nu, nv, true), [0, 0, 0], c, { smooth: true });
  peau((u, v) => { const p = u * PI, a = bord(p) + d(p); return oeuf(p, a + (TAU - 2 * a) * v); }, 12, 8, M);
  peau((u, v) => oeuf(u * PI, bord(u * PI) + d(u * PI) * v), 12, 1, N); peau((u, v) => oeuf(u * PI, -bord(u * PI) - d(u * PI) * (1 - v)), 12, 1, N);
  b.geo(nappe(T, (u, v) => { const q = oeuf(u * PI, bord(u * PI)); return [q[0], q[1], q[2] * (2 * v - 1)]; }, 12, 1, true), [0, 0, 0], PRUNE); // plancher, cousu à la ceinture
  for (const p of [2, 1]) b.tube(Array.from({ length: 9 }, (_, i) => oeuf(p, bord(p) * (i / 4 - 1), 0.012)), 0.034, CREME, { seg: 4, steps: 9 }); // arceaux et faîtière
  b.tube(Array.from({ length: 8 }, (_, i) => oeuf(1 + i / 7 * 1.78, 0, 0.012)), 0.034, CREME, { seg: 4, steps: 8 });
  for (const x of [EPAULES[0][0], EPAULES[2][0]]) b.box([0.22, 0.15, 1.12], [x, -0.16, 0], NUIT, { taper: [0.7, 1] }); // berceau des hanches
  // la face : phares à paupières lourdes, anneau dans le nez, barbiche
  b.both((k) => b.at([0.76, 0.03, k * 0.3], [0, -k * 0.2, -0.05], (q) => { q.cyl(0.12, 0.145, 0.24, [-0.02, 0, 0], N, { axis: 'x', seg: 9 }); q.geo(new T.CircleGeometry(0.12, 9), [0.104, 0, 0], PHARE, { rot: [0, PI / 2, 0], unlit: true }); q.at([0.12, 0, 0], [0, PI / 2, 0], (r) => r.plate([[-0.16, 0.01], [0.16, 0.01], [0.14, 0.09], [0.08, 0.15], [-0.08, 0.15], [-0.14, 0.09]], 0.1, [0, 0, 0], M)); }));
  b.torus(0.08, 0.024, [1.05, 0.02, 0], ACIER, { axis: 'x', seg: 8, tseg: 3 }); membre(b, T, [[0.72, -0.18, 0, 0.11, 0.1, CREME], [0.77, -0.36, 0, 0.09, 0.08], [0.84, -0.58, 0, 0.004, 0.004]], { seg: 5 });
  b.both((k) => membre(b, T, [[0.53, 0.8, k * 0.22, 0.115, 0.115, CREME], [0.6, 0.99, k * 0.345, 0.082, 0.082], [0.57, 1.16, k * 0.42, 0.055, 0.055, N], [0.44, 1.31, k * 0.44, 0.005, 0.005]], { seg: 6, smooth: true })); // cornes de toit
  // la croupe : ouïes, feux, crochet, petite queue
  for (const p of [2.42, 2.56, 2.7]) b.geo(nappe(T, (u, v) => oeuf(p + u * 0.06, PI - 0.55 + v * 1.1, 0.008), 1, 4), [0, 0, 0], NUIT, { smooth: true });
  b.both((k) => b.at([-0.89, 0.13, k * 0.4], [0, k * 0.5, 0], (q) => { q.cyl(0.085, 0.1, 0.18, [0.05, 0, 0], N, { axis: 'x', seg: 7 }); q.geo(new T.CircleGeometry(0.07, 7), [-0.043, 0, 0], FEU, { rot: [0, -PI / 2, 0], unlit: true }); }));
  b.box([0.36, 0.08, 0.11], [-0.9, -0.29, 0], NUIT); b.torus(0.065, 0.024, [-1.09, -0.3, 0], ACIER, { axis: 'y', seg: 7, tseg: 3 });
  membre(b, T, [[-0.95, 0.38, 0, 0.06, 0.06, M], [-1.07, 0.42, 0, 0.085, 0.08, CREME], [-1.17, 0.52, 0, 0.085, 0.075], [-1.2, 0.7, 0, 0.004, 0.004]], { seg: 6, smooth: true });
  b.cyl(0.15, 0.12, 0.08, [-0.4, 1.12, 0], NUIT, { seg: 7 });          // socle du gyrophare
  // poste de pilotage : tableau, cadran, cale de bois, manche à balai
  b.plate([[0.34, 0.2], [0.58, 0.2], [0.53, 0.33], [0.45, 0.41], [0.34, 0.35]], 0.66, [0, 0, 0], CUIR); b.at([0.4, 0.4, -0.03], [0, 0, 0.46], (q) => q.cyl(0.08, 0.08, 0.03, [0, 0, 0], CREME, { seg: 7 })); b.box([0.16, 0.1, 0.17], [0.42, 0.44, 0.2], BOIS, { taper: [0.7, 0.85] });
  b.tube([[0.37, 0.24, -0.22], [0.35, 0.38, -0.23], [0.31, 0.5, -0.24]], 0.022, ACIER, { seg: 4, steps: 2 }); b.ball(0.055, [0.31, 0.53, -0.24], N, { detail: 0 });
  // Zénon, partie fixe : chandail à col et bras long
  b.lathe([[0.27, 0.2], [0.26, 0.33], [0.18, 0.44]], [-0.12, 0, 0], CREME, { seg: 9, smooth: true }); b.lathe([[0.175, 0.41], [0.19, 0.48], [0.13, 0.51]], [-0.115, 0, 0], MARINE, { seg: 9 });
  membre(b, T, [[-0.12, 0.36, -0.18, 0.09, 0.085, CREME], [0.04, 0.32, -0.3, 0.08, 0.075, MARINE], [0.12, 0.34, -0.31, 0.074, 0.07, POIL], [0.22, 0.44, -0.27, 0.055, 0.055, MASQUE], [0.32, 0.49, -0.24, 0.068, 0.062]], { seg: 5, smooth: true });
  return b.mesh();
}
/** Bulle de verre : teinte légère et reflets francs (alpha par sommet), tenus à l'écart du visage. */
function verriere(kit) {
  const T = kit.THREE, P = [], K = [], C = [], I = [], pose = (g, a) => { const o = P.length / 3, G = g.attributes; P.push(...G.position.array); K.push(...G.normal.array); for (let i = 0; i < G.position.count; i++) C.push(a > 0.3 ? 1 : 0.62, a > 0.3 ? 1 : 0.86, a > 0.3 ? 1 : 0.9, a); for (const i of g.index.array) I.push(i + o); };
  pose(nappe(T, (u, v) => { const p = 0.02 + u * (Math.PI - 0.04); return oeuf(p, bord(p) * (2 * v - 1)); }, 12, 8), 0.14);
  for (const [p0, l, t0, t1] of [[0.5, 0.13, 0.35, 1.1], [0.7, 0.045, 0.3, 1.1]]) for (const s of [1, -1]) pose(nappe(T, (u, v) => { const w = s > 0 ? v : 1 - v; return oeuf(p0 + l * u + 0.12 * (1 - w), s * (t0 + (t1 - t0) * w), 0.006); }, 1, 4), 0.45);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(K, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const m = kit.mat('#fff', { vertex: true, opacity: 0.999, bulle: 1 }); m.depthWrite = false; return new T.Mesh(g, m);
}
/** Tête de Zénon, origine au pivot du cou. */
function tete(kit) {
  const T = kit.THREE, b = kit.sculpt(), face = (c) => (k) => (k === 2 || k === 7 ? MASQUE : c); // bandeau sombre, de l'œil au museau
  membre(b, T, [[-0.1, -0.06, 0, 0.13, 0.12, POIL], [-0.05, 0.08, 0, 0.11, 0.11]], { seg: 7, smooth: true });
  membre(b, T, [[-0.25, 0.23, 0, 0.05, 0.05, POIL], [-0.18, 0.245, 0, 0.17, 0.165], [0, 0.26, 0, 0.225, 0.215, face(POIL)], [0.15, 0.225, 0, 0.18, 0.175, face(CREME)], [0.28, 0.165, 0, 0.13, 0.125], [0.43, 0.12, 0, 0.115, 0.115, CREME], [0.51, 0.11, 0, 0.085, 0.09], [0.54, 0.11, 0, 0.03, 0.03]], { seg: 10, smooth: true, tour: 0 });
  b.box([0.07, 0.07, 0.13], [0.52, 0.155, 0], MASQUE, { taper: [0.75, 0.8] }); b.box([0.22, 0.018, 0.225], [0.4, 0.06, 0], MASQUE); // truffe, bouche
  b.both((k) => {
    b.at([0.115, 0.315, k * 0.186], [0, k * 0.42, 0], (q) => { const F = k > 0 ? 0 : Math.PI; q.geo(new T.CircleGeometry(0.08, 9), [0, 0, k * 0.022], '#fffaf0', { rot: [0, F, 0] }); q.box([0.075, 0.03, 0.012], [0.012, -0.024, k * 0.026], NUIT); q.plate([[-0.092, -0.004], [0.092, -0.004], [0.078, 0.055], [0.03, 0.09], [-0.03, 0.09], [-0.078, 0.055]], 0.07, [0, 0.004, k * 0.012], POIL); }); // œil mi-clos, pupille en fente
    membre(b, T, [[-0.1, 0.27, k * 0.17, 0.035, 0.025, POIL], [-0.17, 0.25, k * 0.3, 0.075, 0.028, POIL], [-0.26, 0.17, k * 0.42, 0.006, 0.006]], { seg: 4, ref: [0.6, 0, 0.3 * k] }); // oreille tombante
    const c = [[-0.08, 0.4, 0.13, 0.07], [-0.14, 0.48, 0.185, 0.07], [-0.24, 0.515, 0.23, 0.06], [-0.34, 0.49, 0.262, 0.057], [-0.42, 0.41, 0.28, 0.046], [-0.46, 0.3, 0.285, 0.04], [-0.45, 0.17, 0.275, 0.005]];
    membre(b, T, c.map(([x, y, z, r], i) => [x, y, k * z, r, r * 0.9, i % 2 ? CORNE2 : CORNE]), { seg: 5 }); // cornes annelées, couchées vers l'arrière
  });
  b.at([0.42, 0.062, 0.1], [0, -0.45, 0.22], (q) => { q.box([0.26, 0.018, 0.018], [0.12, 0, 0], '#7fae4c'); q.ball(0.042, [0.26, 0.01, 0], '#ffd65a', { detail: 0 }); }); // brin de génépi
  membre(b, T, [[0.4, 0.03, 0, 0.08, 0.07, CREME], [0.43, -0.07, 0, 0.07, 0.06], [0.5, -0.2, 0, 0.004, 0.004]], { seg: 5 }); // barbiche
  b.at([0.02, 0.45, -0.02], [-0.16, 0, -0.1], (q) => { q.lathe([[0.17, -0.05], [0.265, -0.02], [0.285, 0.02], [0.2, 0.07], [0, 0.09]], [0, 0, 0], MARINE, { seg: 11, smooth: true }); q.cyl(0.018, 0.012, 0.07, [0, 0.12, 0], MARINE, { seg: 4 }); }); // béret
  return b;
}
/** Roue fine à crampons ; la fusée va vers la cheville, du côté opposé à c. */
function pneu(kit, c, M, N) {
  const T = kit.THREE, b = kit.sculpt(), r = RAY, tour = (n, f) => { for (let i = 0; i < n; i++) b.at([0, 0, 0], [0, 0, i / n * TAU], (q) => f(q, i)); };
  const barre = (l, h, p) => { const g = new T.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true, Math.PI / 4); g.rotateZ(-Math.PI / 2); g.scale(l, h, p); return g; }; // barre sans bouts, axe x
  b.lathe([[r * 0.71, -0.08], [r * 0.9, -0.092], [r * 0.95, -0.045], [r * 0.95, 0.045], [r * 0.9, 0.092], [r * 0.71, 0.08]], [0, 0, 0], NUIT, { axis: 'z', seg: 13 });
  b.lathe([[r * 0.71, 0.08], [r * 0.6, 0.05], [r * 0.6, -0.05], [r * 0.71, -0.08]], [0, 0, 0], N, { axis: 'z', seg: 13 });
  const cr = new T.BoxGeometry(0.05, 0.05, 0.12); cr.setIndex([...cr.index.array].filter((_, i) => i < 6 || i > 11)); // crampon sans fond
  tour(14, (q, i) => q.geo(cr, [r * 0.955, 0, i % 2 ? 0.04 : -0.04], PRUNE, { rot: [i % 2 ? 0.55 : -0.55, 0, 0] })); tour(5, (q) => q.geo(barre(r * 0.6, 0.06, 0.05), [r * 0.32, 0, 0], CREME));
  b.cyl(0.09, 0.07, 0.13, [0, 0, c * 0.04], M, { axis: 'z', seg: 7 }); b.cyl(0.05, 0.05, 0.16, [0, 0, -c * 0.1], NUIT, { axis: 'z', seg: 5, open: true }); return b;
}

export default {
  id: 'dahu', name: 'Dahu', pilote: { nom: 'Zénon', espece: 'dahu' }, devise: 'La pente, c\'est une question de jambes.',
  notes: { puissance: 3, adherence: 4, stabilite: 2, autonomie: 3 },
  colors: [{ name: 'Rhododendron', main: '#d4456f', accent: '#ffd05c' }, { name: 'Gentiane', main: '#3a58bd', accent: '#ff9a45' }, { name: 'Génépi', main: '#2b9a86', accent: '#f9e2a6' }, { name: 'Lichen', main: '#f0ae2b', accent: '#5c3f97' }],
  son: { cyl: 2, bas: 38, haut: 150, rauque: 0.45, sifflet: 0.15 },
  spec,
  ability: { name: 'Échasses', desc: 'Les jambes se tendent, la nacelle s\'aligne sur la pente : on enjambe rocher, rebord ou équipier.', time: 3, cooldown: 6, start(v) { v.abData.saut = 0; }, always: jambes },
  build(kit, look = {}) {
    const T = kit.THREE, M = look.main || this.colors[0].main, N = look.accent || this.colors[0].accent, corps = new T.Group(), met = (n, p = corps) => { p.add(n); return n; };
    met(nacelle(kit, M, N)); const bulle = met(verriere(kit)); bulle.renderOrder = 2;
    const cou = met(new T.Group()); cou.position.set(-0.04, 0.42, 0); cou.scale.setScalar(1.1); met(tete(kit).mesh(), cou);
    // patte courte sur le tableau de bord
    const patte = met(new T.Group()); patte.position.set(-0.1, 0.37, 0.19); { const b = kit.sculpt(); membre(b, T, [[0, 0, 0, 0.09, 0.085, CREME], [0.17, 0.03, 0.05, 0.08, 0.075, MARINE], [0.25, 0.06, 0.05, 0.074, 0.07, POIL], [0.42, 0.14, 0.03, 0.058, 0.058, MASQUE], [0.54, 0.15, 0.01, 0.078, 0.07]], { seg: 5, smooth: true }); met(b.mesh(), patte); }
    const sac = met(new T.Group()); sac.position.set(-0.03, 0.2, 0); { const b = kit.sculpt(); b.both((k) => b.at([0, -0.2, k * 0.71], [k * 0.16, 0, 0], (q) => { q.box([0.4, 0.36, 0.18], [0, 0, 0], CUIR, { bevel: 0.05 }); q.box([0.45, 0.19, 0.22], [0, 0.1, 0], BOIS, { bevel: 0.03 }); q.box([0.08, 0.22, 0.03], [0, 0, k * 0.115], CREME); })); met(b.mesh(), sac); }
    const gyro = met(new T.Group()); gyro.position.set(-0.4, 1.245, 0); { const b = kit.sculpt(); for (let i = 0; i < 4; i++) b.geo(new T.CylinderGeometry(0.085, 0.11, 0.18, 2, 1, false, i * TAU / 4, TAU / 4), [0, 0, 0], i % 2 ? '#ff8a26' : '#ffe08a', { unlit: true }); met(b.mesh(), gyro); }
    // jambes : 4 cuisses, 4 tibias, 8 tiges de vérin, en trois lots
    const lot = (g, n) => { const m = new T.InstancedMesh(g, kit.mat('#fff', { vertex: true, lot: 1 }), n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return met(m); }, F = kit.sculpt(), G = kit.sculpt(), V = kit.sculpt();
    F.cyl(0.17, 0.17, 0.22, [0, 0, 0], N, { axis: 'z', seg: 9 }); membre(F, T, [[0.02, 0.03, 0, 0.14, 0.09, M], [0.24, 0.07, 0, 0.165, 0.105], [0.62, 0.045, 0, 0.115, 0.085], [CUISSE, 0, 0, 0.095, 0.07]], { bouts: false });
    G.cyl(0.15, 0.15, 0.22, [0, 0, 0], N, { axis: 'z', seg: 9 }); membre(G, T, [[-0.06, 0.03, 0, 0.11, 0.085, CREME], [0.25, 0.04, 0, 0.105, 0.08], [0.7, 0.012, 0, 0.08, 0.07, M], [0.86, 0.006, 0, 0.076, 0.067, CREME], [0.98, 0, 0, 0.073, 0.065, M], [1.14, 0, 0, 0.07, 0.063, NUIT], [JAMBE + 0.05, 0, 0, 0.08, 0.074]]);
    V.cyl(1, 1, 1, [0.5, 0, 0], '#fff', { axis: 'x', seg: 5 }); const cuisses = lot(F.geometry(), 4), tibias = lot(G.geometry(), 4), verins = lot(V.geometry(), 8); for (let i = 0; i < 8; i++) verins.setColorAt(i, new T.Color(i < 4 ? PRUNE : ACIER));
    const m = new T.Matrix4(), X = new T.Vector3(), U = new T.Vector3(), W = new T.Vector3(), P = new T.Vector3(); let nod = 0, vn = 0, oc = 0, th = 0;
    /** Pose l'instance i d'un lot dans le plan de la jambe : point (h,y) depuis l'épaule e, angle a, échelles sx, sr. */
    const plan = (L, i, e, d, h, y, a, sx = 1, sr = 1) => { const c = Math.cos(a), s = Math.sin(a); X.set(c * d[0], s, c * d[1]).multiplyScalar(sx); U.set(-s * d[0], c, -s * d[1]).multiplyScalar(sr); W.set(-d[1], 0, d[0]).multiplyScalar(sr); m.makeBasis(X, U, W).setPosition(P.set(e[0] + h * d[0], e[1] + y, e[2] + h * d[1])); L.setMatrixAt(i, m); };
    const roues = spec.wheels.map((q) => pneu(kit, Math.sign(q.pos[2]), M, N).mesh());
    return { body: corps, wheels: roues, anim(v, dt, t, acteur) {
      const Q = v.wheels, cap = acteur?.steer ?? 0; let c = 0;
      for (let i = 0; i < 4; i++) {
        const q = Q[i], e = EPAULES[i], k = Math.sign(q.pos[2]), y = q.pos[1] + q.comp - q.sag - v.lift, b = -cap * 0.42 * (q.steer || 0); c += (q.comp - q.sag) / 4;
        const dx = q.pos[0] - k * CHEVILLE * Math.sin(b) - e[0], dz = q.pos[2] - k * CHEVILLE * Math.cos(b) - e[2], h = Math.hypot(dx, dz), d = [dx / h, dz / h], dy = y - e[1], D = clamp(Math.hypot(h, dy), JAMBE - CUISSE + 0.02, JAMBE + CUISSE - 0.01);
        const a = Math.atan2(dy, h) + Math.acos(clamp((CUISSE * CUISSE + D * D - JAMBE * JAMBE) / (2 * CUISSE * D), -1, 1)), ca = Math.cos(a), sa = Math.sin(a), kh = CUISSE * ca, ky = CUISSE * sa, f = Math.atan2(dy - ky, h - kh);
        plan(cuisses, i, e, d, 0, 0, a); plan(tibias, i, e, d, kh, ky, f);
        const ph = 0.08 * ca + 0.19 * sa, py = 0.08 * sa - 0.19 * ca, rh = kh + 0.24 * Math.cos(f) + 0.1 * Math.sin(f), ry = ky + 0.24 * Math.sin(f) - 0.1 * Math.cos(f), g = Math.atan2(ry - py, rh - ph); // vérin : bas de hanche → haut de tibia
        plan(verins, i, e, d, ph, py, g, 0.55, 0.06); plan(verins, i + 4, e, d, rh, ry, g + Math.PI, 0.5, 0.036);
      }
      cuisses.instanceMatrix.needsUpdate = tibias.instanceMatrix.needsUpdate = verins.instanceMatrix.needsUpdate = true;
      // Zénon : la tête suit la nacelle avec un temps de retard
      const s = Math.min(dt, 0.04); vn += ((c - oc) / Math.max(dt, 1e-3) * 7 - nod * 90 - vn * 9) * s; nod = clamp(nod + vn * s, -0.5, 0.5); oc = c; th += ((v.ko ? 1 : 0) - th) * Math.min(1, dt * 5);
      cou.rotation.set(Math.sin(t * 0.7) * 0.03 + th * 0.5, -cap * 0.35, -nod - 0.04 - th * 0.7 + Math.sin(t * 1.3) * 0.02); patte.rotation.z = Math.max(0, Math.sin(t * 5.2)) ** 6 * 0.12 * (1 - th) - nod * 0.15; sac.rotation.z = nod * 0.35;
      const on = v.abOn > 0; gyro.rotation.y += dt * (on ? 16 : v.abT > 0 ? 0.6 : 4); gyro.scale.setScalar(on ? 1.25 : 1);
    } };
  },
};
