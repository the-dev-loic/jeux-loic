// Le Bois des Lanternes : forêt de champignons géants, la nuit, où l'on pèse un bon tiers de moins qu'ailleurs.
import { clamp, lerp, smooth, bell, hash, noise2 } from '../core/math.js';

const TAU = Math.PI * 2, G = 6.8, MU = 0.7, mod = (x, n) => ((x % n) + n) % n;

/* ---------------- le vivant : tout est fonction pure du temps ---------------- */
/** Secondes depuis un déclenchement, à l'instant T demandé. */
const depuis = (w, id, T) => (w.fired[id] === undefined ? -1 : T - w.fired[id]);
/** Mâchoire : angle d'un lobe (0 = couché sur la piste, π/2 = dressé). Elle se dresse lentement 1,6 s avant de claquer. */
const ALERTE = 1.6, CLAC = 0.2, MORD = 0.45, ROUVRE = 0.9;
const machoire = (c, t) => { const u = mod(t + c.f, c.T), o = c.T - ALERTE - CLAC - MORD - ROUVRE, a = c.repos, b = 1.72, z = 0.1; if (u < o) return a; if (u < o + ALERTE) return lerp(a, b, smooth(o, o + ALERTE * 0.8, u)); if (u < o + ALERTE + CLAC) return lerp(b, z, ((u - o - ALERTE) / CLAC) ** 1.6); return lerp(z, a, smooth(c.T - ROUVRE, c.T, u)); };
/** 0 = repos, 1 = alerte (elle se dresse), 2 = fermée */
const colere = (c, t) => { const u = mod(t + c.f, c.T), o = c.T - ALERTE - CLAC - MORD - ROUVRE; return u < o ? 0 : u < o + ALERTE ? 1 : u < c.T - ROUVRE ? 2 : 0; };
/** Pied-timide : 1 = sorti, 0 = rentré. Il frissonne 1,5 s avant de rentrer. */
const sorti = (c, t) => { const u = mod(t + c.f, c.T), o = c.T - 2.6; return 1 - smooth(o, o + 0.6, u) * (1 - smooth(o + 1.4, c.T, u)); };
const frisson = (c, t) => { const u = mod(t + c.f, c.T), o = c.T - 2.6; return u > o - 1.5 && u < o + 0.6 ? 1 : 0; };
/** Racine : 0 = enfouie, 1 = soulevée. */
const leve = (c, t) => { const u = mod(t + c.f, c.T); return smooth(0, 0.45, u) * (1 - smooth(1.3, 2, u)); };
/** Feuille ou nénuphar : cède peu après le premier passage, puis revient. */
const cede = (u, d = 0.6, r = 3.4) => (u < 0 ? 0 : smooth(d, d + 0.9, u) * (1 - smooth(r, r + 1.2, u)));

/* ---------------- pièces de jeu ---------------- */
const TEINTES = ['turquoise', 'rose', 'ambre'], HAUT = 2.6;
/** Chapeau trampoline : dôme souple qui projette à h mètres, quelle que soit la vitesse. av = poussée vers l'avant (m/s²). */
function chapeau(t, s, { l = 0, r = 4.4, h = 2.2, av = 0, teinte = 0, bosse = 0.28 } = {}) {
  const a = G * (1 + h / 2.35), y = (x, z) => bosse * Math.max(0, 1 - ((x - s) ** 2 + (z - l) ** 2) / (r * r));
  t.add(s - r, s + r, (x, z) => y(x, z));
  t.field({ s0: s - r, s1: s + r, genre: 'chapeau', f: (T, x, p, z, F) => { const q = ((x - s) ** 2 + (z - l) ** 2) / (r * r); if (q > 1) return; const u = p - t.baseH(x) - y(x, z); if (u < HAUT && u > -0.5) { F.y = a; F.x = av; } } });
  t.solid({ kind: 'trampoline', s, l, dy: -1.6, hx: r, hy: 0.1, hz: r, pitch: Math.atan(t.slope(s, 2)), r, rebond: h, teinte, bosse });
}
/** Trou franc, avec sa mare lumineuse au fond. */
function trou(t, s, L, { eau = 3.9, prof = 7, large = true } = {}) {
  t.gap(L, { s, depth: prof, wide: large }); const Y = t.baseH(s) - eau;
  t.hazard({ kind: 'mare', s0: s - 0.5, s1: s + L + 2.5, ko: 0.35, drag: 2.2, why: 'noye', depth: (T, x, y) => Y - (y - 0.7) }); if (large) t.deco.push({ k: 'mare', s, L, y: Y });
}
/** Plante à mâchoires. cotes : [-1] = lobe côté montagne seul (on passe côté vallée), [-1, 1] = toute la piste. */
function gobeuse(t, s, { T = 5, f = 0, cotes = [-1, 1] } = {}) {
  const W = t.halfW(s), R = W + 0.35, y = t.baseH(s) + 0.4, p = Math.atan(t.slope(s, 2)), sp = Math.sin(p), cp = Math.cos(p);
  for (const k of cotes) { const cycle = { T, f, repos: k < 0 ? 2.35 : 3.25 }; t.solid({ kind: 'machoire', s, l: k * R, y, hx: 1.0, hy: 0.16, hz: R / 2, pitch: p, mu: 0.3, crush: true, range: [s - 7, s + 7], cycle, cote: k, R, move: (T_, o) => { const a = machoire(cycle, T_), r = k < 0 ? -a : Math.PI + a, c = Math.cos(r), n = Math.sin(r), d = R / 2; o.roll = r; o.s = s + sp * n * d; o.y = y - cp * n * d; o.l = k * R + c * d; } }); }
  t.deco.push({ k: 'gobeuse', s, cotes, W, cycle: { T, f } });
}
/** Pied-timide : un chapeau bouche le trou, puis se rétracte en cadence. */
function timide(t, s, { T = 6, f = 0, L = 6, teinte = 1 } = {}) {
  trou(t, s, L, { eau: 4.4, prof: 6 }); const cycle = { T, f }, y = t.baseH(s) - 0.28;
  t.solid({ kind: 'timide', s: s + L / 2, y, hx: L / 2 - 0.1, hy: 0.28, hz: t.halfW(s) + 0.2, mu: MU, range: [s - 1, s + L + 1], cycle, teinte, move: (T_, o) => { o.y = y - 2.6 * (1 - sorti(cycle, T_)); } });
}
/** Racines qui se soulèvent l'une après l'autre. */
function racines(t, s, n, { pas = 7, T = 4.2, f = 0, h = 0.42, dec = 0.5, cote = 0 } = {}) {
  for (let i = 0; i < n; i++) { const x = s + i * pas, W = t.halfW(x), cycle = { T, f: f - i * dec }, y = t.baseH(x) - 0.62, k = cote === 2 ? (i % 2 ? 1 : -1) : cote; t.solid({ type: 'log', kind: 'racine', r: 0.5, s: x, l: k * W / 2, y, hz: k ? W / 2 - 0.3 : W, mu: MU, range: [x - 2, x + 2], cycle, sol: t.baseH(x), p: Math.atan(t.slope(x, 2)), move: (T_, o) => { o.y = y + (h + 0.12) * leve(cycle, T_); } }); }
}
/** Chenille géante : fait sa ronde, traverse la piste et repart sous les arbres. Le côté vallée reste libre. */
function chenille(t, s, { v = 2.6, f = 0, n = 9 } = {}) {
  const W = t.halfW(s), lc = -W - 2, b = W + 3, a = 7.5, w = v / 7.6;
  for (let i = 0; i < n; i++) t.solid({ type: 'ball', kind: 'chenille', r: i ? 0.86 - i * 0.022 : 0.98, s, l: lc, mu: 0.3, n: i, range: [s - a - 2, s + a + 2], move: (T, o, W_) => { const q = T * w + f - i * 0.2; o.s = s - a * Math.sin(q); o.l = lc + b * Math.cos(q); if (o.l < -W - 3.6) { o.off = true; return; } o.y = W_.terrain.height(o.s, o.l) + 0.72 + 0.14 * Math.sin(T * 5 - i * 0.9); o.yaw = q + Math.PI / 2; } });
}
/** Nuage de spores : on n'y pèse presque plus rien. */
function spores(t, s0, s1, { a = 2.8, haut = 16 } = {}) { t.field({ s0, s1, genre: 'spores', f: (T, s, y, l, F) => { const u = y - t.baseH(s); if (u < haut) F.y = a * smooth(s0, s0 + 7, s) * smooth(s1, s1 - 7, s) * smooth(haut, haut * 0.6, u); } }); t.deco.push({ k: 'spores', s: s0, s1 }); }
const mousse = (t, s0, s1, o = {}) => t.surface(s0, s1, { roll: 0.12, mu: MU * 0.95, paint: 'b', name: 'mousse', ...o });
const rosee = (t, s0, s1, o = {}) => t.surface(s0, s1, { mu: 0.35, paint: 'a', name: 'rosée', ...o });
/** Pont de feuilles : deux feuilles se rejoignent au-dessus du trou ; elles plient sous le poids, puis se redressent. */
function feuilles(t, L = 10) {
  const a = t.s, id = t.id('feuille'), y = t.y - 0.14, h = L / 4 + 0.12; t.flat(L, { ease: 0 }); trou(t, a, L, { eau: 3.2, prof: 6, large: false }); t.trigger({ id, s0: a - 1, s1: a + L, y0: -1, y1: 4 });
  for (const k of [-1, 1]) t.solid({ kind: 'feuille', s: a + L / 2 + k * L / 4, y, hx: h, hy: 0.14, hz: 4.4, mu: MU, sens: k, range: [a - 2, a + L + 2], move: (T, o, w) => { const q = 0.21 * cede(depuis(w, id, T), 0.5, 3.6) + 0.012 * Math.sin(T * 1.7), x = k < 0 ? a - 0.24 : a + L + 0.24; o.pitch = k * q; o.s = x - k * Math.cos(q) * h; o.y = y - Math.sin(q) * h; } });
}
/** Nénuphars : ils s'enfoncent 0,8 s après l'arrivée d'un véhicule, puis remontent. */
function nenuphars(t, n, { r = 3.2, pas = 7.4 } = {}) {
  const a = t.s, L = n * pas + 0.8, y = t.y - 0.2; t.flat(L, { ease: 0 }); trou(t, a, L, { eau: 1.15, prof: 5, large: false });
  for (let i = 0; i < n; i++) { const s = a + 0.4 + (i + 0.5) * pas, id = t.id('nenuphar'); t.trigger({ id, s0: s - r, s1: s + r, y0: -1.5, y1: 1.6 }); t.solid({ kind: 'nenuphar', s, y, l: (i % 2 ? 0.8 : -0.8), hx: r, hy: 0.2, hz: 3.4, mu: MU, n: i, range: [s - r - 1, s + r + 1], move: (T, o, w) => { o.y = y - 1.5 * cede(depuis(w, id, T), 0.8, 3) + 0.05 * Math.sin(T * 1.3 + i * 2); } }); }
}
/** Porte à deux : le bouton barre la route ; les deux plaques le font éclore et ses pétales se couchent sur le ravin. */
function fleurPont(t, L = 9.5) {
  t.edges(null, 'rail').flat(34); const a = t.s, id = 'fleur'; t.gate(a - 9, { id, h: 3.2 }); t.flat(L, { ease: 0 }); trou(t, a, L, { eau: 4.6 }); const y = t.baseH(a) - 0.14, h = L / 4 + 0.12;
  for (const k of [-1, 1]) t.solid({ kind: 'petale', s: a + L / 2, y, hx: h, hy: 0.14, hz: 4.7, mu: MU, sens: k, range: [a - 4, a + L + 4], move: (T, o, w) => { const u = depuis(w, id, T), q = 1.5 * (1 - (u < 0 ? 0 : smooth(0, 1.15, u))), x = k < 0 ? a - 0.24 : a + L + 0.24; o.pitch = -k * q; o.s = x - k * Math.cos(q) * h; o.y = y + Math.sin(q) * h; } });
  t.edges(null, 'pente');
}
/** Voie haute : un chapeau à gauche projette sur une terrasse ; à droite, on reste en bas. */
function terrasse(t, L, { h = 2, teinte = 2, dx = 6 } = {}) {
  const a = t.s; t.lane(L, h, { s: a + dx, l0: -99, l1: -0.7, soft: 0.8, ends: 1.4 }); t.flat(L + dx + 4); chapeau(t, a + 3.3, { l: -2.8, r: 2.6, h: h + 1.3, av: 3, teinte }); t.edel(a + 3, a + dx + 4, 2, { l: -2.8, arc: 1.4, dy: 1.6 }); t.edel(a + dx + 5, a + dx + L - 3, Math.round(L / 7), { l: -3 }); t.deco.push({ k: 'terrasse', s: a + dx, L, h });
}
/** Marche de géant : un chapeau pleine largeur, puis un ressaut de h m. */
function gradin(t, h, { teinte = 0, apres = 17 } = {}) { const a = t.s; t.flat(12, { ease: 4 }); chapeau(t, a + 7.3, { r: 4.6, h: h + 1.8, av: 1.5, teinte }); t.go(1.5, h / 1.5 * 100, { ease: 0 }).flat(apres, { ease: 0.5 }); t.edel(a + 7, a + 16, 3, { arc: 1.6, dy: 1.5 }); t.deco.push({ k: 'gradin', s: a + 12, h }); }

/* ---------------- tracé ---------------- */
const pente = (t, len, pct) => t.go(len, pct, { ease: Math.min(11, len / 2.6) });
const plat = (t, len, pct = 10) => t.go(len, pct, { ease: Math.min(12, len / 2) });
/** Dos moussus : H = hauteurs, L = longueur d'onde. Trop vite, on plane d'une crête à l'autre. */
const collines = (t, H, L, pct = 1) => { H.forEach((h, i) => { for (let x = 0.25; x < L; x += 0.5) t.go(0.5, pct + h * Math.PI / L * Math.sin(x / L * TAU) * 100, { ease: 0 }); if (i < H.length - 1) t.spot(t.s, 0); if (i % 2) t.edel(t.s - L * 0.6, t.s - L * 0.4, 2, { dy: 1.5 }); }); return t; };
/** Complète les emplacements de bidon trop espacés, là où la pente est douce et la piste libre. */
function relais(t) {
  const S = t.spots.map((p) => p.s).sort((a, b) => a - b), gene = (s) => t.solids.some((o) => o.kind !== 'invisible' && o.kind !== 'racine' && Math.abs(o.s - s) < 7) || t.deco.some((d) => d.k === 'mare' && s > d.s - 12 && s < d.s + d.L + 8);
  S.forEach((b, i) => { const a = i ? S[i - 1] : 40, m = (a + b) / 2; if (b - a < 56) return; for (let k = 0; k < 40; k++) { const s = m + (k % 2 ? -1 : 1) * k * 0.6; if (Math.abs(t.slope(s, 3)) < 0.31 && !gene(s)) { t.spot(s, 0); return; } } });
}
/* ---------------- bords ---------------- */
const ZONES = [];                                    // portions de route tracées sur un chapeau géant
const bords = {
  sousbois: (d, s) => 0.3 * Math.min(d, 2) + 0.8 * clamp(d - 2, 0, 5) + 0.24 * clamp(d - 7, 0, 32) + noise2(s * 0.05, d * 0.08, 5) * Math.min(d, 18) * 0.16 - 0.12 * Math.max(0, d - 50),
  pente: (d, s) => 0.6 * bell(d / 3.4) - 0.1 * Math.min(d, 2) - 0.42 * clamp(d - 2, 0, 16) - 0.24 * Math.max(0, d - 18) + noise2(s * 0.06, d * 0.08, 9) * Math.min(d, 16) * 0.1,
  rive: (d, s, l) => (l > 0 ? 0.6 * bell(d / 3.4) : 0) - 0.55 * Math.min(d, 4) + (l > 0 ? 0.3 * clamp(d - 13, 0, 10) : 0) + (l < 0 ? 0.55 * clamp(d - 26, 0, 30) + 0.1 * Math.max(0, d - 56) : 0) + noise2(s * 0.08, d * 0.1, 7) * 0.3 * Math.min(1, d / 6),
  ombelle: (d, s, l) => { // bord de chapeau géant : il s'arrondit puis plonge ; la forêt remonte en douceur aux deux bouts
    const z = ZONES[0], m = z ? smooth(z[0] - 6, z[0] + 24, s) * smooth(z[1], z[1] - 62, s) : 1, h = d < 4.5 ? -0.07 * d * d : -1.42 - 5 * clamp(d - 4.5, 0, 9) - 0.35 * Math.max(0, d - 13.5); return m > 0.999 ? h : lerp((l < 0 ? bords.sousbois : bords.pente)(d, s), h, m); },
};
/* ---------------- matière et formes ---------------- */
const K = { tq: '#3fe3d2', tq2: '#1f9fb4', rose: '#ff74b8', rose2: '#c8479c', ambre: '#ffbd52', ambre2: '#e8843a', creme: '#fff1d2', prune: '#3c2470', prune2: '#6246a3', pied: '#e6d9f7', pied2: '#b49fdf', vert: '#54c98f', vert2: '#2b8f86', rouge: '#ff3d5e', seve: '#ffd977', lune: '#fff3dc', pierre: '#8f86d2', ecorce: '#7a57a8', ecorce2: '#59408c' };
const CAP = [[K.tq, K.tq2], [K.rose, K.rose2], [K.ambre, K.ambre2]], PALE = ['#c9fff4', '#ffe0f1', '#fff0c4'], PAS = 28;
let MAT = null;
/** Matière de la forêt : ombres colorées, jamais éteintes ; les parties lumineuses (aU = 1) gardent leur couleur pure. */
function chair(kit) {
  if (MAT) return MAT; MAT = new kit.THREE.MeshToonMaterial({ gradientMap: kit.RAMP, vertexColors: true });
  MAT.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU; varying float vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vU;').replace('#include <color_fragment>', '#include <color_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(.3, 1., vU); diffuseColor.rgb *= 1. - vU;'); };
  return MAT;
}
function geometrie(kit, b) { // un sculpt entier, parties lumineuses comprises
  const { THREE } = kit, n = b.parts.reduce((a, p) => a + p.p.length, 0), g = new THREE.BufferGeometry(), A = [0, 0, 0].map(() => new Float32Array(n)), U = new Float32Array(n / 3); let o = 0;
  for (const p of b.parts) { A[0].set(p.p, o); A[1].set(p.n, o); A[2].set(p.c, o); if (p.unlit) U.fill(1, o / 3, (o + p.p.length) / 3); o += p.p.length; }
  ['position', 'normal', 'color'].forEach((k, i) => g.setAttribute(k, new THREE.BufferAttribute(A[i], 3))); g.setAttribute('aU', new THREE.BufferAttribute(U, 1)); g.computeBoundingSphere(); return g;
}
const monter = (kit, b, cast = true) => { const m = new kit.THREE.Mesh(geometrie(kit, b), chair(kit)); m.castShadow = cast; m.receiveShadow = true; return m; };
/** Chapeau seul, posé en y. forme : 0 bombé, 1 clochette, 2 ombelle plate */
function coiffe(b, R, y, c, forme = 0, seg = 11, graine = 1) {
  const P = [[[1, 0], [0.93, 0.24], [0.62, 0.5], [0.24, 0.62], [0, 0.64]], [[1, -0.1], [0.86, 0.34], [0.52, 0.86], [0.2, 1.16], [0, 1.22]], [[1, 0.06], [0.8, 0.2], [0.42, 0.29], [0, 0.31]]][forme], [c1, c2] = CAP[c];
  b.lathe(P.map(([r, h]) => [r * R, h * R]), [0, y, 0], c1, { seg, smooth: false }); b.cyl(R * 0.22, R * 0.99, R * 0.16, [0, y + (P[0][1] - 0.07) * R, 0], PALE[c], { seg, open: true, unlit: true }); b.cyl(R * 0.99, R * 1.015, R * 0.05, [0, y + (P[0][1] - 0.01) * R, 0], c2, { seg, open: true });
  for (let i = 0; i < 5; i++) { const a = i * 2.4 + graine, q = 0.32 + (i % 3) * 0.2, h = P.reduce((m, p, j) => (j && p[0] <= q && P[j - 1][0] >= q ? lerp(P[j - 1][1], p[1], (P[j - 1][0] - q) / (P[j - 1][0] - p[0])) : m), 0); b.cyl(R * (0.15 - 0.015 * i), 0, R * 0.05, [Math.cos(a) * q * R, y + h * R + R * 0.045, Math.sin(a) * q * R], PALE[c], { seg: 6, open: true, unlit: true }); }
}
function champignon(b, { H = 6, R = 3, c = 0, forme = 0, seg = 10, graine = 1, bas = 0.8 } = {}) {
  const x = Math.sin(graine * 7) * H * 0.07; b.cyl(R * 0.26, R * 0.13, H * 0.5 + bas, [x * 0.35, (H * 0.5 - bas) / 2, 0], K.pied2, { seg: 7, open: true }); b.cyl(R * 0.135, R * 0.17, H * 0.52, [x * 0.8, H * 0.75, 0], K.pied, { seg: 7, open: true, rot: [0, 0, -x * 0.9 / H] });
  if (H > 5) b.cyl(R * 0.36, R * 0.16, R * 0.16, [x * 0.8, H * 0.7, 0], CAP[c][1], { seg: 8 }); b.at([x, H, 0], [0, 0, -Math.sin(graine * 5) * 0.12], () => coiffe(b, R, 0, c, forme, seg, graine));
}
/** Crosse végétale et sa lanterne pendue. */
const crosse = (b, c = 2) => { b.tube([[0, -0.3, 0], [-0.1, 2.4, -0.15], [0, 4.2, 0], [0, 5.1, 0.9], [0, 4.7, 1.8], [0, 4.2, 1.7]], 0.12, K.vert2, { seg: 5, steps: 9 }); b.box([0.05, 0.5, 0.05], [0, 3.95, 1.72], K.prune); b.cyl(0.34, 0.12, 0.24, [0, 3.72, 1.72], K.prune2, { seg: 7 }); b.ball(0.4, [0, 3.3, 1.72], c === 2 ? '#ffd27a' : PALE[c], { detail: 1, unlit: true, scale: [1, 1.15, 1] }); b.cyl(0.16, 0.2, 0.12, [0, 2.84, 1.72], K.prune2, { seg: 7 }); };
/** Cabane ronde, creusée dans un pied de champignon. */
function cabane(b, c = 1) {
  b.lathe([[2.5, -1], [2.3, 0.3], [1.75, 2.4], [1.5, 4.4], [0, 4.6]], [0, 0, 0], K.pied, { seg: 12 }); coiffe(b, 4.1, 4.1, c, 0, 14, 2);
  b.at([0.25, 0, 2.0], [-0.14, 0.1, 0], () => { b.cyl(0.72, 0.72, 0.24, [0, 1.25, 0], K.ambre2, { axis: 'z', seg: 12 }); b.box([1.44, 1.3, 0.24], [0, 0.6, 0], K.ambre2); b.cyl(0.52, 0.52, 0.3, [0, 1.25, 0], '#ffdf8f', { axis: 'z', seg: 12, unlit: true }); b.box([1.04, 1.2, 0.3], [0, 0.65, 0], '#ffdf8f', { unlit: true }); b.box([1.9, 0.2, 1.1], [0, -0.05, 0.4], K.prune2); });
  for (const [a, y] of [[-0.75, 2.9], [0.85, 3.0], [-1.6, 2.2]]) b.at([Math.sin(a) * 1.72, y, Math.cos(a) * 1.72], [0, a, 0], () => { b.cyl(0.46, 0.46, 0.2, [0, 0, 0], K.prune2, { axis: 'z', seg: 10 }); b.cyl(0.34, 0.34, 0.26, [0, 0, 0], '#ffe3a0', { axis: 'z', seg: 10, unlit: true }); });
  b.cyl(0.24, 0.2, 1.6, [-1.7, 6.6, -0.6], K.prune2, { seg: 6 }); b.ball(0.22, [-1.7, 7.6, -0.6], '#ffdf8f', { detail: 0, unlit: true });
}
/** Rocher emporté par sa mousse : il flotte. */
const ilot = (b, r, q) => { b.ball(r, [0, 0, 0], K.pierre, { detail: 1, scale: [1.25, 0.6, 1], rot: [0, q, 0] }); b.ball(r * 0.6, [r * 0.1, -r * 0.5, 0], K.ecorce2, { detail: 0, scale: [1.1, 1.5, 0.9], rot: [0, q * 2, 0] }); b.ball(r * 0.98, [0, r * 0.2, 0], K.vert2, { detail: 1, scale: [1.2, 0.5, 0.98], rot: [0, q, 0] }); for (let i = 0; i < 3; i++) b.tube([[(i - 1) * r * 0.5, -r * 0.5, 0], [(i - 1) * r * 0.6, -r * 1.3, r * 0.15], [(i - 1) * r * 0.45, -r * (1.7 + i * 0.3), 0]], r * 0.05, K.ecorce, { seg: 4, steps: 3 }); b.at([r * 0.25, r * 0.6, 0], null, () => champignon(b, { H: r * 1.5, R: r * 0.6, c: q % 3, graine: q, seg: 8, bas: 0.3 })); };
/** Racine immense en arche, hors piste. */
const arche = (b, L, h, e) => { b.tube([[-L / 2, -1.5, 0], [-L * 0.42, h * 0.55, 0.4], [-L * 0.1, h, 0], [L * 0.25, h * 0.8, -0.5], [L / 2, -1.5, 0]], e, K.ecorce, { seg: 7, steps: 14, tension: 0.5 }); for (let i = 0; i < 4; i++) b.tube([[-L * 0.3 + i * L * 0.17, h * 0.88, 0], [-L * 0.3 + i * L * 0.17, h * 0.88 - 1.4 - i % 2, 0.1]], 0.05, K.vert, { seg: 4, steps: 1 }); };
/** Fougère lumineuse et petits pieds : semis de bord de route. */
const touffe = (kit, c) => { const b = kit.sculpt(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; b.plate([[0, 0], [0.5, 0.42], [1.05, 0.34], [0.5, 0.6]], 0.05, [0, 0, 0], i % 2 ? K.vert : K.vert2, { rot: [0, a, 0] }); } for (let i = 0; i < 3; i++) { const a = i * 2.2, h = 0.5 + i * 0.22; b.cyl(0.06, 0.05, h, [Math.cos(a) * 0.3, h / 2, Math.sin(a) * 0.3], K.pied, { seg: 4, open: true }); b.cone(0.24 - i * 0.02, 0.26, [Math.cos(a) * 0.3, h + 0.1, Math.sin(a) * 0.3], i === 1 ? PALE[c] : CAP[c][0], { seg: 7, unlit: true }); } return b; };

/* ---------------- habillage des solides ---------------- */
/** Voyants : maillage de couleur unie dont la teinte suit l'humeur de l'être. */
const voyant = (kit, b, c) => new kit.THREE.Mesh(b.geometry(), kit.glow(c));
const limbe = (L, l, n = 9, bout = 0.5) => { const P = []; for (let i = 0; i <= n; i++) { const u = i / n; P.push([(u - 0.5) * L, l * (1 - (1 - bout) * u ** 3)]); } return [...P, ...P.map(([x, y]) => [x, -y]).reverse()]; };
function feuille(kit, o, c1, c2, c3) { // limbe ourlé, nervures claires ; pointe au milieu du trou
  const b = kit.sculpt(), L = o.hx * 2 + 0.1, w = o.hz; b.at([0, 0, 0], [0, o.sens < 0 ? 0 : Math.PI, 0], () => {
    b.plate(limbe(L, w + 0.5, 9, 0.72), 0.24, [0, -0.02, 0], c1, { rot: [Math.PI / 2, 0, 0] }); b.box([L, 0.06, 0.26], [0, 0.13, 0], c3, { unlit: true }); for (let i = 0; i < 4; i++) b.both((k) => b.box([w * 0.94, 0.05, 0.13], [-L * 0.36 + i * L * 0.2 + 0.7, 0.12, k * w * 0.42], c3, { rot: [0, -k * 1.05, 0] })); b.both((k) => b.box([L * 0.92, 0.3, 0.2], [-L * 0.03, 0.08, k * (w + 0.35)], c2)); b.tube([[-L / 2 + 0.2, -0.2, 0], [-L / 2 - 0.2, -1.6, 0], [-L / 2 - 0.9, -3.4, 0]], 0.34, c2, { seg: 6, steps: 5 }); });
  return b;
}
const looks = {
  trampoline(kit, o) { // dôme à cernes lumineux : les cernes s'allument quand on s'y pose
    const G = new kit.THREE.Group(), b = kit.sculpt(), z = kit.sculpt(), n = 6, seg = 26, P = Array.from({ length: n + 1 }, (_, i) => { const q = 1 - i / n; return [q * o.r, (o.bosse + 0.05) * (1 - q * q) + 0.03]; }), [c1, c2] = CAP[o.teinte], H = (q) => (o.bosse + 0.05) * (1 - q * q) + 0.06;
    b.lathe(P, [0, 0, 0], c1, { seg }); b.torus(o.r, 0.13, [0, 0.04, 0], c2, { axis: 'y', seg, tseg: 5 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, q = i % 2 ? 0.86 : 0.55; b.cyl(0.3, 0.24, 0.05, [Math.cos(a) * q * o.r, H(q), Math.sin(a) * q * o.r], PALE[o.teinte], { seg: 7, unlit: true }); }
    for (const q of [0.97, 0.7, 0.4]) z.torus(q * o.r, 0.09, [0, H(q), 0], '#fff', { axis: 'y', seg: 26, tseg: 3 }); z.at([0, H(0), 0], null, () => [-0.75, 0.1].forEach((x) => z.both((k) => z.box([1.0, 0.05, 0.24], [x, 0, k * 0.32], '#fff', { rot: [0, k * 0.72, 0] }))));
    const M = monter(kit, b, false), S = voyant(kit, z, PALE[o.teinte]); M.position.y = S.position.y = 1.6; G.add(M, S); let e = 0;
    G.userData.anim = (t, _, P_, W) => { const d = W.vehicles.some((v) => Math.hypot(v.p[0] - o.s, v.p[2] - o.l) < o.r && v.p[1] - o.y - 1.6 < 2.2); e = d ? 1 : e * 0.93; const q = 1 + 0.02 * Math.sin(t * 3 + o.s) + e * 0.09; S.scale.set(q, 1 + e * 2, q); S.material = kit.glow(e > 0.5 ? '#ffffff' : PALE[o.teinte]); }; return G;
  },
  machoire(kit, o) { // lobe charnu : dessous rose qui vire au rouge avant de claquer, cils en dents
    const k = o.cote, R = o.R, b = kit.sculpt(), z = kit.sculpt(), n = -k; // n = sens de la face intérieure
    b.plate(limbe(R, 1.45, 8, 0.62), 0.3, [0, n * 0.06, 0], K.vert, { rot: [Math.PI / 2, 0, -Math.PI / 2] }); b.box([0.3, 0.2, R * 0.92], [0, n * 0.26, 0], K.vert2);
    for (let i = 0; i < 7; i++) b.both((q) => b.cone(0.17, 0.95, [q * 1.34, n * -0.2, (i / 6 - 0.44) * R * 0.86], K.creme, { seg: 5, rot: [n > 0 ? Math.PI : 0, 0, q * n * 0.35] })); for (let i = -1; i <= 1; i++) b.cone(0.16, 0.95, [i * 0.5, n * -0.3, R / 2 - 0.05], K.creme, { seg: 5, rot: [n > 0 ? Math.PI : 0, 0, 0] });
    b.ball(0.62, [0, 0, -R / 2], K.vert2, { detail: 1 }); z.plate(limbe(R * 0.9, 1.1, 8, 0.6), 0.1, [0, n * -0.17, 0], '#fff', { rot: [Math.PI / 2, 0, -Math.PI / 2] });
    const G = new kit.THREE.Group(), S = voyant(kit, z, K.rose2); G.add(monter(kit, b), S); G.userData.anim = (t) => { const e = colere(o.cycle, t); S.material = kit.glow(e === 1 ? (t * 5 % 1 < 0.55 ? K.rouge : '#8f1f5a') : e ? K.rouge : K.rose2); }; return G;
  },
  timide(kit, o) { // chapeau carré aux coins ronds ; il frissonne et rougit avant de rentrer
    const b = kit.sculpt(), z = kit.sculpt(), L = o.hx * 2, w = o.hz * 2, [c1, c2] = CAP[o.teinte]; b.box([L, 0.56, w], [0, 0, 0], c1, { bevel: 0.2 }); b.box([L * 0.8, 0.5, w * 0.84], [0, -0.42, 0], c2); b.cyl(1.7, 1.2, 5, [0, -3, 0], K.pied, { seg: 10 });
    for (let i = 0; i < 9; i++) b.cyl(0.34 + 0.12 * (i % 3), 0.3 + 0.1 * (i % 3), 0.06, [((i * 0.37) % 1 - 0.5) * L * 0.7, 0.29, (i / 8 - 0.5) * w * 0.82], PALE[o.teinte], { seg: 8, unlit: true }); z.both((k) => { z.box([L - 0.3, 0.05, 0.2], [0, 0.29, k * (w / 2 - 0.28)], '#fff'); z.box([0.24, 0.05, w - 0.5], [k * (L / 2 - 0.26), 0.29, 0], '#fff'); });
    const G = new kit.THREE.Group(), S = voyant(kit, z, PALE[o.teinte]); G.add(monter(kit, b), S); G.userData.anim = (t) => { const e = frisson(o.cycle, t); S.material = kit.glow(e ? (t * 5 % 1 < 0.55 ? K.rouge : '#8f1f5a') : PALE[o.teinte]); if (e) { G.position.x += 0.05 * Math.sin(t * 47); G.position.z += 0.05 * Math.cos(t * 41); } }; return G;
  },
  racine(kit, o) { // racine noueuse ; la fente de sève dans le sol rougit avant qu'elle se soulève
    const b = kit.sculpt(), z = kit.sculpt(), w = o.hz * 2 + 0.7; b.cyl(0.5, 0.5, w, [0, 0, 0], K.ecorce, { axis: 'z', seg: 9 }); for (let i = 0; i < 5; i++) b.cyl(0.56, 0.54, 0.3, [0, 0, (i / 4 - 0.5) * w * 0.86], i % 2 ? K.ecorce2 : K.ambre2, { axis: 'z', seg: 9 }); b.both((k) => b.ball(0.54, [0, 0, k * w / 2], K.ecorce2, { detail: 1 }));
    z.both((k) => z.box([0.16, 0.05, w], [k * 0.78, 0, 0], '#fff')); for (let i = 0; i < 6; i++) z.box([1.5, 0.045, 0.12], [0, 0, (i / 5 - 0.5) * w * 0.9], '#fff', { rot: [0, i % 2 ? 0.5 : -0.5, 0] }); const G = new kit.THREE.Group(), S = voyant(kit, z, K.seve); S.rotation.z = o.p; G.add(monter(kit, b), S);
    G.userData.anim = (t, _, P) => { S.position.y = o.sol + 0.05 - P.y; const u = mod(t + o.cycle.f, o.cycle.T); S.material = kit.glow(u < 1.6 ? K.rouge : u > o.cycle.T - 1.2 ? (t * 5 % 1 < 0.55 ? K.rouge : '#8f1f5a') : K.seve); }; return G;
  },
  chenille(kit, o) {
    const b = kit.sculpt(), r = o.r, c = o.n % 2 ? '#a9ea6e' : '#6fd39a'; b.ball(r, [0, 0, 0], c, { detail: 1 }); b.torus(r * 0.98, 0.09, [0, 0, 0], K.rose, { axis: 'x', seg: 12, tseg: 4 }); b.both((k) => { b.cyl(0.16, 0.12, 0.4, [0, -r * 0.8, k * r * 0.62], K.prune2, { seg: 6 }); b.ball(0.15, [0, r * 0.55, k * r * 0.72], K.seve, { detail: 0, unlit: true }); });
    if (!o.n) { b.both((k) => { b.ball(0.32, [r * 0.72, r * 0.32, k * 0.4], K.creme, { detail: 1 }); b.ball(0.17, [r * 0.98, r * 0.34, k * 0.42], K.prune, { detail: 1 }); b.tube([[0.2, r * 0.8, k * 0.3], [0.5, r * 1.5, k * 0.5], [0.95, r * 1.75, k * 0.55]], 0.05, K.prune2, { seg: 4, steps: 4 }); b.ball(0.17, [0.95, r * 1.78, k * 0.55], K.seve, { detail: 1, unlit: true }); }); b.ball(0.2, [r * 1.02, -0.05, 0], K.rose, { detail: 1 }); }
    else if (o.n % 3 === 1) b.at([0, r * 0.9, 0], null, () => champignon(b, { H: 0.7, R: 0.36, c: o.n % 2 ? 1 : 2, seg: 7, bas: 0.1 })); return monter(kit, b);
  },
  feuille: (kit, o) => monter(kit, feuille(kit, o, K.vert, K.vert2, '#c8ffcf')), petale: (kit, o) => monter(kit, feuille(kit, o, K.rose, K.rose2, K.creme)),
  nenuphar(kit, o) { const b = kit.sculpt(), r = o.hx; b.at([0, 0, 0], null, () => { const s = new kit.THREE.CircleGeometry(1, 20, 0.12, TAU - 0.24); b.geo(s, [0, 0.21, 0], K.vert, { rot: [-Math.PI / 2, 0, 0], scale: [r + 0.25, o.hz + 0.4, 1] }); }); b.lathe([[0.96, 0.0], [1.06, 0.34], [1.0, 0.36], [0.92, 0.2]], [0, 0, 0], K.vert2, { seg: 20, scale: [r + 0.2, 1, o.hz + 0.35] }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.4; b.box([r * 0.8, 0.04, 0.1], [Math.cos(a) * r * 0.5, 0.23, Math.sin(a) * r * 0.52], '#c8ffcf', { rot: [0, -a, 0], unlit: true }); } b.at([-r * 0.55, 0.2, -o.hz - 0.7], null, () => { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; b.cone(0.26, 0.95, [Math.cos(a) * 0.36, 0.3, Math.sin(a) * 0.36], K.rose, { seg: 5, rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] }); } b.ball(0.26, [0, 0.35, 0], K.seve, { unlit: true }); }); return monter(kit, b); },
  porte(kit, o) { // bouton géant : cinq pétales clos, un cœur lumineux par plaque
    const b = kit.sculpt(), h = o.hy * 2, w = o.hz * 2; b.box([0.5, 0.9, w], [0, -h / 2 + 0.45, 0], K.vert2, { bevel: 0.12 });
    for (let i = 0; i < 6; i++) { const z = (i + 0.5) * w / 6 - w / 2, q = w / 12 + 0.12; b.plate([[-q * 0.7, 0], [q * 0.7, 0], [q, h * 0.42], [q * 0.5, h * 0.8], [0, h], [-q * 0.5, h * 0.8], [-q, h * 0.42]], 0.4, [i % 2 ? 0 : -0.16, -h / 2 + 0.1, z], i % 2 ? K.rose2 : K.rose, { rot: [0, Math.PI / 2, 0], bevel: 0.08 }); b.box([0.06, h * 0.6, 0.12], [i % 2 ? -0.22 : -0.38, -0.1, z], K.creme); }
    const G = new kit.THREE.Group(), v = [-1, 1].map((k) => { const m = new kit.THREE.Mesh(new kit.THREE.SphereGeometry(0.5, 12, 8), kit.glow(K.rouge)); m.position.set(-0.5, 0.1, k * w / 4); return m; }); G.add(monter(kit, b), ...v); const id = o.id.slice(0, -1);
    G.userData.anim = (t, _, P, W) => v.forEach((m, i) => { const q = W.held[id + 'gd'[i]] || [0, 0]; m.material = kit.glow(q[0] || q[1] || W.fired[id] !== undefined ? K.tq : K.rouge); m.scale.setScalar(1 + 0.12 * Math.sin(t * 4 + i * 3)); }); return G;
  },
};

/* ---------------- décor : un ou deux maillages par tronçon ---------------- */
function lot(ctx, c) {
  const T = ctx.terrain, b = ctx.kit.sculpt(), o = ctx.toWorld(c, 0, T.baseH(c)); let vide = true;
  return { b, o, pose(s, l, fn, { y = T.height(s, l), yaw = 0, pitch = 0 } = {}) { const p = ctx.toWorld(s, l, y); vide = false; b.at([p.x - o.x, p.y - o.y, p.z - o.z], [0, -p.h + yaw, 0], () => (pitch ? b.at([0, 0, 0], [0, 0, pitch], fn) : fn())); }, fin(cast = true) { if (vide) return null; const m = monter(ctx.kit, b, cast); m.position.set(o.x, o.y, o.z); m.userData.c = c; ctx.scene.add(m); ctx.scatter.items.push(m); return m; } };
}
/** Tronc couché : coque ouverte côté vallée, on voit toujours le véhicule. */
function tronc(P, T, d) {
  const n = 9, R = 7.1, a0 = -0.28, a1 = Math.PI * 0.62, pas = 5.2, N = Math.round(d.L / pas);
  for (let j = 0; j < N; j++) { const s = d.s + (j + 0.5) * d.L / N, bout = j === 0 || j === N - 1; P.pose(s, 0, () => { for (let i = 0; i < n; i++) { const a = Math.PI - lerp(a0, a1, (i + 0.5) / n), z = Math.cos(a) * R, y = Math.sin(a) * R + 0.6, trou_ = (i * 5 + j * 3) % 11 === 0, e = R * (a1 - a0) / n + 0.06; if (i === n - 1 && j % 3 === 1) continue;
    P.b.at([0, y, z], [a - Math.PI / 2 > 0 ? -(a - Math.PI / 2) : Math.PI / 2 - a, 0, 0], () => { P.b.box([d.L / N + 0.08, 0.7, e], [0, 0, 0], (i + j) % 3 ? K.ecorce : K.ecorce2); P.b.box([d.L / N * 0.98, 0.1, e * 0.8], [0, -0.38, 0], (i + j) % 2 ? '#a883cf' : '#9673c2'); if (trou_) P.b.cyl(0.7, 0.7, 0.2, [0, -0.4, 0], '#ffdf8f', { seg: 8, unlit: true }); if (bout) P.b.box([0.24, 0.8, e], [(j ? 1 : -1) * d.L / N / 2, 0, 0], K.ambre); }); }
    if (j % 2) { P.b.at([0.5, R * 0.55, -R * 0.72], [0.5, 0, 0], () => champignon(P.b, { H: 1.1, R: 0.8, c: j % 3, seg: 8, bas: 0.2, graine: j })); P.b.at([-1, R + 0.9, -1.5], null, () => champignon(P.b, { H: 2.4, R: 1.3, c: (j + 1) % 3, seg: 8, bas: 0.3, graine: j })); } }, { y: T.baseH(s), pitch: Math.atan(T.slope(s, 2)) }); }
}
function decorer(ctx, s0, s1, k) {
  const { terrain: T, kit, THREE } = ctx, D = T.deco.filter((d) => d.s >= s0 && d.s < s1), penche = (s) => Math.atan(T.slope(s, 2)), ombelle = (s) => ZONES.some(([a, b]) => s > a && s < b), pris = (s, l) => D.some((d) => (d.k === 'tronc' && s > d.s - 8 && s < d.s + d.L + 8 && l > -19) || (d.k === 'mare' && s > d.s - 4 && s < d.s + d.L + 4 && l > -26) || (d.k === 'gobeuse' && Math.abs(s - d.s) < 4 && l > -16)) || T.solids.some((o) => o.kind === 'chenille' && !o.n && Math.abs(o.s - s) < 11 && l > -17);
  for (let c = s0; c < s1; c += 125) {
    const e = Math.min(c + 125, s1), P = lot(ctx, (c + e) / 2), F = lot(ctx, (c + e) / 2 + 0.1), V = lot(ctx, (c + e) / 2 + 0.2), dans = (d) => d.s >= c && d.s < e, q0 = Math.round(c / 10) + k * 37;
    for (let i = Math.ceil(c / PAS - 0.5); PAS * (i + 0.5) < e; i++) { const s = PAS * (i + 0.5), l = -T.halfW(s) - 1.7; if (s > 14 && !D.some((d) => (d.k === 'tronc' || d.k === 'mare') && s > d.s - 2 && s < d.s + d.L + 2) && !pris(s, -20) && !D.some((d) => d.k === 'gobeuse' && Math.abs(d.s - s) < 5)) P.pose(s, l, () => crosse(P.b, 2)); }
    for (const d of D.filter(dans)) {
      if (d.k === 'mare') P.pose(d.s + d.L / 2, 0, () => { const om = ombelle(d.s); P.b.box([d.L + 0.8, 0.1, om ? 18 : 44], [0, 0, om ? 0 : -7], '#2fc9c6', { unlit: true }); for (let i = om ? 2 : 0; i < 5; i++) P.b.cyl(1.1, 1.1, 0.12, [(i % 2 - 0.5) * d.L * 0.4, 0.02, -14 + i * 5], '#a6fff0', { seg: 10, unlit: true }); }, { y: d.y });
      if (d.k === 'tronc') tronc(P, T, d); if (d.k === 'gobeuse') { for (const q of d.cotes) P.pose(d.s, q * (d.W + 0.6), () => { for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5; P.b.plate([[0, 0], [0.9, 0.5], [2, 0.16], [0.9, 0.16]], 0.7, [0, 0, 0], i % 2 ? K.vert : K.vert2, { rot: [0, a, 0] }); } });
        const z = lot(ctx, d.s), a = d.cotes.length > 1 ? -d.W : -d.W, b = d.cotes.length > 1 ? d.W : 0.3; z.pose(d.s, 0, () => { for (const x of [-1.5, 1.5]) z.b.box([0.2, 0.05, b - a], [x, 0.05, (a + b) / 2], '#fff'); for (let i = 0; i < 6; i++) z.b.box([0.14, 0.045, 2.2], [0, 0.05, a + (i + 0.5) * (b - a) / 6], '#fff', { rot: [0, i % 2 ? 0.9 : -0.9, 0] }); }, { y: T.baseH(d.s), pitch: penche(d.s) });
        const m = new THREE.Mesh(z.b.geometry(), kit.glow(K.rose)); m.position.set(z.o.x, z.o.y, z.o.z); m.userData.c = d.s; ctx.scene.add(m); ctx.scatter.items.push(m); const cy = { ...d.cycle, repos: 2 }; ctx.onFrame((t) => { const h = colere(cy, t); m.material = kit.glow(h === 1 ? (t * 5 % 1 < 0.55 ? K.rouge : '#8f1f5a') : h ? K.rouge : K.tq); }); }
      if (d.k === 'terrasse') P.pose(d.s, -0.6, () => { for (let x = 1; x < d.L; x += 2.2) P.b.ball(0.32, [x, d.h * 0.55, 0.05], (x | 0) % 2 ? K.ambre : K.tq, { detail: 1, unlit: true, scale: [1, 0.6, 0.6] }); }, { y: T.baseH(d.s), pitch: penche(d.s + d.L / 2) });
      if (d.k === 'gradin') P.pose(d.s + 0.3, 0, () => { const W = T.halfW(d.s); for (let i = -4; i <= 4; i++) P.b.box([0.12, d.h * 0.86, 0.3], [-0.72, -d.h * 0.5, i * W / 4.3], i % 2 ? PALE[1] : PALE[0], { unlit: true }); }, { y: T.baseH(d.s + 0.6) });
      if (d.k === 'etang') { const L = d.s1 - d.s + 4, p = ctx.toWorld((d.s + d.s1) / 2, 0, d.y), m = new THREE.Mesh(new THREE.PlaneGeometry(L, 66).rotateX(-Math.PI / 2).translate(0, 0, -11), kit.fluid(ctx.stage, { c1: '#2399b8', c2: '#37bcc6', c3: '#d9fff2', scale: 0.09, speed: [0.12, 0.05], amt: 0.45, amt3: 0.1 })); m.position.set(p.x, p.y, p.z); m.rotation.y = -p.h; m.userData.c = (d.s + d.s1) / 2; m.userData.see = 520; ctx.scene.add(m); ctx.scatter.items.push(m); }
      if (d.k === 'spores') nuage(ctx, d);
    }
    for (let x = Math.ceil(c / 2) * 2; x < e; x += 2) if (T.isRail(x, 1)) P.pose(x, T.halfW(x) + 0.12, () => { P.b.cyl(0.13, 0.1, 1, [0, 0.4, 0], K.pied, { seg: 6 }); P.b.box([2.05, 0.2, 0.16], [1, 0.66, 0], x % 4 ? K.creme : K.rose); }, { y: T.baseH(x) }); // garde-corps de la porte
    for (const g of T.gates) if (g.s >= c && g.s < e) [-1, 1].forEach((q, i) => { // plaques : deux corolles à presser
      const w = g.W - 0.5, f = kit.sculpt(), on = kit.glow(K.creme), off = kit.glow(K.rose); f.torus(2.2, 0.12, [0, 0, 0], '#fff', { axis: 'y', seg: 22, tseg: 3 }); for (let j = 0; j < 8; j++) { const a = j / 8 * TAU; f.cyl(0.55, 0.55, 0.06, [Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35], '#fff', { seg: 8 }); } f.cyl(0.6, 0.6, 0.09, [0, 0, 0], '#fff', { seg: 10 });
      const m = new THREE.Mesh(f.geometry(), off); ctx.one(m, g.s - g.plate, q * (w / 2 + 0.3), { y: T.baseH(g.s - g.plate) + 0.05 }); ctx.onFrame((t, dt, { view }) => { const h = view.W.held[g.id + 'gd'[i]] || [0, 0]; m.material = h[0] || h[1] || view.W.fired[g.id] !== undefined ? on : off; });
    });
    if (!c) { P.pose(33, -12.5, () => cabane(P.b, 1), { yaw: 0.35 }); P.pose(58, -15, () => cabane(P.b, 0), { yaw: 0.2 }); F.pose(47, -24, () => champignon(F.b, { H: 17, R: 9, c: 2, seg: 14, graine: 3 })); V.pose(22, -13, () => ilot(V.b, 1.4, 4), { y: 9.5 }); V.pose(45, -13, () => ilot(V.b, 2, 5), { y: 13 }); V.pose(72, -12, () => ilot(V.b, 1.4, 9), { y: 16 }); }
    const haut = T.col !== null && c > T.col - 130 && c < T.col + 150, N = Math.round((e - c) / 100 * 10);
    for (let i = 0; i < N; i++) { // sous-bois : du petit pied au géant, en s'éloignant
      const q = q0 * 17 + i, s = c + (i + hash(q, 1)) / N * (e - c), u = hash(q, 2), om = ombelle(s), W = T.halfW(s); if (s < 70 && !c && u < 0.6) continue;
      if (om) { if (i % 2) continue; const l = -26 - u * 90, y = T.height(s, l), H = T.baseH(s) - y + (haut ? -14 : -9) + hash(q, 3) * (haut ? 8 : 15); F.pose(s, l, () => champignon(F.b, { H, R: 7 + hash(q, 4) * 9, c: Math.floor(hash(q, 5) * 3), forme: Math.floor(hash(q, 6) * 3), seg: 12, graine: q % 50, bas: 3 })); continue; }
      const l = -W - 4.5 - u * u * 50, g = clamp(u * 1.25, 0, 1), H = lerp(2.4, 7, hash(q, 3)) * (1 + g * 1.9), R = H * (0.36 + 0.24 * hash(q, 4)); if (pris(s, l + R)) continue; const L = u > 0.45 ? F : P; L.pose(s, l - R * 0.35, () => champignon(L.b, { H, R, c: Math.floor(hash(q, 5) * 3), forme: hash(q, 6) < 0.55 ? 0 : hash(q, 6) < 0.8 ? 1 : 2, seg: u > 0.45 ? 11 : 10, graine: q % 50 }));
    }
    for (let i = 0; i < 2; i++) { const q = q0 * 5 + i, s = c + (i + hash(q, 11)) * 50, l = 38 + hash(q, 12) * 60; if (s < e && !haut) F.pose(s, l, () => champignon(F.b, { H: clamp(T.baseH(s) - T.height(s, l) - 5, 5, 40), R: 5 + hash(q, 13) * 7, c: q % 3, seg: 11, graine: q % 50, bas: 3 })); }
    if (hash(q0, 21) < 0.55 && c) { const s = c + 20 + hash(q0, 22) * 50; if (!ombelle(s) && !pris(s, -12) && !D.some((d) => d.k === 'etang' && s > d.s - 5 && s < d.s1 + 5)) P.pose(s, -T.halfW(s) - 7.5, () => cabane(P.b, q0 % 3), { yaw: 0.3 }); }
    if (!ombelle(c + 30)) for (let i = 0; i < 2; i++) { const s = c + 25 + i * 46 + hash(q0, i, 23) * 12; if (s < e && !pris(s, -14)) P.pose(s, -T.halfW(s) - 10 - hash(q0, i, 24) * 8, () => arche(P.b, 13 + hash(q0, i, 25) * 9, 4 + hash(q0, i, 26) * 4, 0.55), { yaw: hash(q0, i, 27) - 0.5 }); }
    for (let i = 0; i < 3; i++) { const q = q0 * 3 + i, s = c + (i + hash(q, 31)) * 33; if (s < e && s > 66) V.pose(s, -10 - hash(q, 32) * 14, () => ilot(V.b, 0.8 + hash(q, 33) * 1.5, q % 40), { y: T.baseH(s) + 7 + hash(q, 34) * 7 }); }
    P.fin(); F.fin(false); const m = V.fin(false); if (m) { const y = m.position.y; ctx.onFrame((t) => { m.position.y = y + 0.5 * Math.sin(t * 0.5 + c); }); }
  }
  const mat = chair(kit), libre = (s, l) => !ombelle(s) && !pris(s, l) && !D.some((d) => d.k === 'etang' && s > d.s - 3 && s < d.s1 + 3); ctx.put(geometrie(kit, touffe(kit, k % 2)), { s0, s1, n: Math.round((s1 - s0) * 0.5), side: 0, d: [0.9, 13], scale: [0.55, 1.05], seed: 5 + k * 7, cast: false, mat, where: libre });
}
/** Nuage de spores : billes roses qui montent lentement, visibles de loin. */
function nuage(ctx, { s, s1 }) {
  const { THREE, kit, terrain: T } = ctx, n = 130, m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.17, 0), kit.glow('#ffb3dc'), n), M = new THREE.Matrix4(); m.frustumCulled = false; m.userData.c = (s + s1) / 2; const L = Array.from({ length: n }, (_, i) => { const x = lerp(s, s1, hash(i, 51)), l = -9 + hash(i, 52) * 17, y = T.baseH(x); return { ...ctx.toWorld(x, l, y), v: 0.7 + hash(i, 53) * 1.1, f: hash(i, 54) * 13, q: 0.6 + hash(i, 55) * 1.3 }; });
  ctx.scene.add(m); ctx.scatter.items.push(m); ctx.onFrame((t) => { if (!m.visible) return; L.forEach((p, i) => { const y = mod(t * p.v + p.f, 13), k = p.q * Math.min(1, y, (13 - y) * 0.5); M.makeScale(k, k, k).setPosition(p.x + Math.sin(t * 0.7 + i) * 0.5, p.y + y, p.z + Math.cos(t * 0.6 + i) * 0.5); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; });
}
/** Un son par être vivant, à partir de s0. */
function sonner(L, t, s0) {
  for (const o of t.solids) { if (o.s < s0) continue; if (o.kind === 'machoire' && (o.cote < 0)) L.push({ name: 'craquement', type: 'coup', s: o.s, l: o.l, range: 55, when: (T) => (colere(o.cycle, T) === 2 ? 1 : 0) }, { name: 'alarme', type: 'coup', s: o.s, l: o.l, range: 38, when: (T) => (colere(o.cycle, T) === 1 ? 1 : 0) });
    if (o.kind === 'trampoline') L.push({ name: 'geyser', type: 'coup', s: o.s, l: o.l, range: 40, when: (T, w) => (w.vehicles.some((v) => Math.hypot(v.p[0] - o.s, v.p[2] - o.l) < o.r && v.p[1] - o.y < 3.4) ? 1 : 0) });
    if (o.kind === 'timide') L.push({ name: 'vague', type: 'coup', s: o.s, l: 0, range: 45, when: (T) => (sorti(o.cycle, T) < 0.5 ? 1 : 0) }); if (o.kind === 'racine') L.push({ name: 'bois', type: 'coup', s: o.s, l: o.l, range: 34, when: (T) => (leve(o.cycle, T) > 0.3 ? 1 : 0) }); if (o.kind === 'feuille' && o.sens < 0) L.push({ name: 'bois', type: 'coup', s: o.s, l: 0, range: 40, when: (T, w) => (Math.abs(w.at(o).wz) > 0.12 ? 1 : 0) }); }
  for (const d of t.deco) if (d.s >= s0 && d.k === 'etang') for (let s = d.s + 25; s < d.s1; s += 60) L.push({ name: 'eau', type: 'boucle', s, l: 0, range: 60, when: () => 0.8 }); else if (d.s >= s0 && d.k === 'spores') L.push({ name: 'vent', type: 'boucle', s: (d.s + d.s1) / 2, l: 0, range: 60, when: () => 0.7 });
  for (const g of t.gates) if (g.s >= s0) L.push({ name: 'cloche', type: 'coup', s: g.s, l: 0, range: 60, when: (T, w) => (w.fired[g.id] !== undefined ? 1 : 0) });
}
/** Forme du lointain : vallons noyés de brume bleue. */
const lointain = (x, z, dz, { ry, noise2: n, smooth: sm }) => { const a = Math.abs(dz); return ry - 62 + n(x / 230, z / 210, 3) * 26 + n(x / 90, z / 90, 8) * 7 + (dz < 0 ? 95 * sm(500, 1900, a) : -30 * sm(150, 800, a)) + n(x / 520, z / 460, 12) * 60 * sm(300, 1200, a); };
const SOL = `
  float al=abs(l); float lan=length(vec2(abs(mod(q.x,28.)-14.),l+3.7))+(n2-.5)*.8; float h1=step(lan,5.4),h2=step(lan,3.1);
  c=mix(c,c*vec3(.8,.86,1.02),step(.62,n1)*step(d,60.)*(1.-tr)); float pt=step(.93,vno(q*vec2(1.6,1.7)))*step(.4,d)*(1.-rk)*step(vFogDepth,120.); c=mix(c,vec3(.32,.95,.86),pt*.8);
  float zo=0.; ZO
  if(zo>.5){ float sp=step(.7,vno(q*vec2(.21,.25)+7.)); vec3 cp=mix(vec3(.60,.14,.40),vec3(.70,.20,.47),step(.55,n2)); cp=mix(cp,vec3(1.,.80,.88),sp); vec3 la=mix(vec3(.98,.72,.86),vec3(.62,.30,.62),step(.5,fract(q.x*.42))); c=mix(mix(cp,la,step(.45,1.-N.y)*step(3.6,d)),c,tr); c=mix(c,c*vec3(1.1,.9,1.02),tr); totalEmissiveRadiance+=c*.12; }
  float bo=step(abs(d+.12+j*.5),.13)*step(1.-N.y,.5); totalEmissiveRadiance+=vec3(.16,.62,.54)*bo; totalEmissiveRadiance+=c*vec3(1.1,.72,.34)*(h1*.28+h2*.36)*(1.-zo*.4); totalEmissiveRadiance+=vec3(.2,.8,.72)*pt*.5;
  float ro=step(.5,vP.x),mo=step(.5,vP.y); c=mix(c,vec3(1.),ro*step(.86,vno(q*vec2(2.3,2.9)+vec2(0.,uT*.15)))); totalEmissiveRadiance+=cA*ro*.16; float bu=vno(q*vec2(1.1,1.2)); c=mix(c,c*vec3(1.5,1.35,.9),mo*step(.68,bu)); c=mix(c,c*.7,mo*step(bu,.26));`;

export default {
  id: 'lanternes', name: 'Le Bois des Lanternes', cat: '1re catégorie', alt: 640,
  devise: 'Ici, on pèse un bon tiers de moins.',
  piege: 'La faible pesanteur : chaque bosse t’envoie planer, et la forêt vivante choisit où tu retombes.',
  conseils: ['Ici, tu pèses un bon tiers de moins : lâche les gaz avant une bosse, sinon tu survoles la suite.', 'Freine tôt : plus léger, tu accroches moins et tu t’arrêtes plus loin.', 'Une plante se dresse et rougit : elle se referme une seconde et demie plus tard.'],
  g: G, terrain: { seed: 41, W: 5.25, mu: MU, edgeFns: bords }, looks,
  pal: {
    sky: ['#24145c', '#4c3bac', '#5fb9d0'], cloud: '#7a68cf', cloudAmt: 0.34, sun: '#fff3dc', halo: '#a58cf0', sunAz: -46, sunEl: 17, sunSize: 0.15, stars: 0.8,
    fog: '#5273bd', fogD: 0.0011, shade: '#7b78d2', light: '#f2f4ff', ground: '#3f8597', ground2: '#4b98a3', rock: '#5b4a9c', rock2: '#6a59b0', rockAt: 0.34, track: '#bcaae6', track2: '#a190d6', edge: '#8ffbe6', ruts: 1,
    a: '#8fdcff', b: '#3f9f62', c: '#8a63b8', far: '#3c4a9e', far2: '#4a63b3', cap: '#5d8fc4', capAt: 420, pole: '#ff6fb0', pole2: '#fff1d2', dust: '#c9b8ee',
  },
  ui: { fond: '#2a1a63', encre: '#ffeccb', accent: '#3fe3d2' },
  far: { near: 140, fn: lointain },
  vue: { s: 20, l: 0, yaw: 54, h: 6, d: 28, up: 6, look: 12 },
  musique: { bpm: 150, gamme: 'dorien', base: 'F', humeur: 'féerique et bondissante, célesta en rebond' },
  sons: [],                                           // rempli par build : une entrée par être vivant
  phares: { color: '#fff0c4', power: 12, dist: 60, angle: 0.5 },
  shader: { color: SOL.replace('ZO', '') },
  weather: { n: 240, color: '#c8fff0', size: 0.07, fall: -0.55, sway: 1.1, wind: [-0.25, 0.15] }, // les spores montent
  scene(ctx) {
    const { THREE, kit, terrain: T, stage, scene } = ctx, lune = stage.sunDir.clone(), e = 50 * Math.PI / 180, z = 30 * Math.PI / 180; stage.sunDir = new THREE.Vector3(Math.cos(e) * Math.cos(z), Math.sin(e), Math.cos(e) * Math.sin(z)); // la clarté tombe de plus haut que le disque
    { const c = [[0.34, 0.28, 0.22], [-0.38, 0.2, 0.2], [0.02, -0.45, 0.24], [0.6, -0.2, 0.11], [-0.1, 0.66, 0.12], [-0.6, -0.34, 0.13], [0.2, -0.04, 0.09]], m = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 22), new THREE.MeshBasicMaterial({ color: '#f3d9d6', fog: false, depthWrite: false }), c.length), M = new THREE.Matrix4(), R = 3800 * Math.tan(0.15); c.forEach(([x, y, r], i) => m.setMatrixAt(i, M.makeScale(r * R, r * R, 1).setPosition(x * R, y * R, 0))); m.frustumCulled = false; m.renderOrder = -9; scene.add(m); ctx.onFrame((t, dt, { cam }) => { m.position.copy(cam.position).addScaledVector(lune, 3800); m.lookAt(cam.position); }); }
    { // géants du lointain : une seule nappe d'instances, en aplats bleutés
      const n = 110, C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), b = kit.sculpt(); b.lathe([[0.2, -0.1], [1, 0], [0.95, 0.12], [0.68, 0.4], [0.3, 0.57], [0, 0.62]], [0, 1, 0], '#fff', { seg: 12 }); b.cyl(0.2, 0.13, 2.4, [0, -0.2, 0], '#cfd6ff', { seg: 7, open: true });
      const m = new THREE.InstancedMesh(b.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), n), pas = (T.col + 900) / n; for (let i = 0; i < n; i++) { const s = i * pas + 60, l = i % 6 === 5 ? 170 + hash(i, 61) * 260 : -150 - hash(i, 61) ** 1.4 * 620, p = ctx.toWorld(Math.min(s, T.s - 2), l, 0), ry = T.baseH(Math.min(s, T.s - 2)), R = 24 + hash(i, 62) * 34 + Math.max(0, -l - 150) * 0.05, y = ry - 40 + hash(i, 63) * 40 - (l > 0 ? 45 : 0) + Math.max(0, -l - 400) * 0.06; M.compose(new THREE.Vector3(p.x + Math.max(0, s - T.s + 2), y, p.z), Q, new THREE.Vector3(R, R * (0.9 + hash(i, 64) * 0.5), R)); m.setMatrixAt(i, M); m.setColorAt(i, C.set(['#3f6cc0', '#6a4fb8', '#8a58b8', '#3f8fc0'][i % 4])); } m.frustumCulled = false; scene.add(m); }
    { // lucioles lentes autour de la caméra
      const n = 70, g = new THREE.IcosahedronGeometry(0.075, 0), m = new THREE.InstancedMesh(g, kit.glow('#ffe58a'), n), M = new THREE.Matrix4(), B = [64, 20, 64]; m.frustumCulled = false; scene.add(m); ctx.onFrame((t, dt, { cam }) => { const c = cam.position; for (let i = 0; i < n; i++) { const x = hash(i, 71) * B[0] + Math.sin(t * 0.3 + i) * 2.4, y = hash(i, 72) * B[1] + Math.sin(t * 0.23 + i * 2) * 1.6, w = hash(i, 73) * B[2] + Math.cos(t * 0.27 + i * 3) * 2.4, k = 0.4 + Math.max(0, Math.sin(t * 1.4 + i * 1.7)) * 1.1, dx = mod(x - c.x, B[0]) - B[0] / 2, dy = mod(y - c.y, B[1]) - B[1] / 2, dz = mod(w - c.z, B[2]) - B[2] / 2; M.makeScale(k, k, k).setPosition(c.x + dx, c.y + dy, c.z + dz); if (dx * dx + dy * dy + dz * dz < 40) M.makeScale(0, 0, 0); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true; }); }
    // panneau du col, pendu sous un chapeau
    const tx = kit.canvasTex(640, 300, (c, w, h) => { c.fillStyle = '#fff1d2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3c2470'; c.lineWidth = 10; c.strokeRect(16, 16, w - 32, h - 32); c.fillStyle = '#3c2470'; c.textAlign = 'center'; c.font = '400 66px Staatliches, "Barlow Condensed", "Arial Narrow", sans-serif'; c.fillText('Le Bois des Lanternes', w / 2, 116); c.font = '700 84px "Barlow Condensed", "Arial Narrow", sans-serif'; c.fillText(Math.round(640 + T.baseH(T.col)).toLocaleString('fr-FR') + ' m', w / 2, 206); c.font = '600 38px "Barlow Condensed", "Arial Narrow", sans-serif'; c.fillStyle = '#b93c86'; c.fillText('1re catégorie', w / 2, 256); });
    const b = kit.sculpt(); b.both((k) => b.cyl(0.2, 0.15, 4.4, [k * 2.1, 2, -0.1], K.pied, { seg: 7 })); b.box([4.7, 2.3, 0.12], [0, 2.75, 0], K.prune); b.both((k) => b.at([k * 2.1, 4.1, -0.1], null, () => coiffe(b, 1.3, 0, k > 0 ? 0 : 2, 0, 10))); const S = new THREE.Group(), f = new THREE.Mesh(new THREE.PlaneGeometry(4.48, 2.1), new THREE.MeshBasicMaterial({ map: tx })); f.position.set(0, 2.75, 0.075); S.add(monter(kit, b), f); ctx.one(S, T.col + 21, -T.halfW(T.col) - 2, { yaw: -0.4 });
  },
  decorate: decorer,
  build(t) {
    this.sons.length = 0; ZONES.length = 0; const spot = (d = 6, l = 0) => t.spot(t.s - d, l); let a; t.edges('sousbois', 'pente');
    // 1. Premiers pas légers : une bosse, un chapeau posé à plat, une flaque de rosée
    t.mark('La Clairière'); plat(t, 21, 0); pente(t, 40, 40); plat(t, 19); spot(10); a = t.s; plat(t, 29, 0); chapeau(t, a + 10, { h: 1.6 }); t.edel(a + 9, a + 26, 3, { arc: 2, dy: 1.5 }); spot(4);
    collines(t, [2.4, 3], 32, 3); pente(t, 36, 37); plat(t, 21); spot(9); a = t.s; t.bend(-14, 60); pente(t, 44, -18); rosee(t, a + 14, a + 40, { l1: 0 }); t.edel(a + 14, a + 40, 3, { l: 2.6 }); plat(t, 14); spot(5);
    // 2. Mousse gluante, dos ronds, première chenille
    t.mark('Les Dos Moussus'); a = t.s; pente(t, 42, 42); mousse(t, a + 6, a + 36, { l1: 0.4 }); t.edel(a + 10, a + 32, 3, { l: 2.8 }); plat(t, 16); spot(6); collines(t, [3, 3.8, 3.4], 36, 5); plat(t, 27); spot(24); chenille(t, t.s - 16);
    t.bend(16, 70); a = t.s; pente(t, 47, 42); plat(t, 19); spot(8); a = t.s; pente(t, 46, -26); t.spot(a + 34, 0).edel(a + 8, a + 40, 4); a = t.s; plat(t, 44, 6); racines(t, a + 10, 3, { pas: 9 }); spot(4);
    // 3. Les vrais sauts : chapeau puis trou, voie haute, pied-timide
    t.mark('Les Trampolines'); pente(t, 42, 32); a = t.s; plat(t, 36, -4); t.spot(a + 12, 0); a = t.s; t.flat(7.5); trou(t, a, 7.5); plat(t, 22, 7); chapeau(t, a - 5.2, { h: 2.4, av: 2 }); t.edel(a - 4, a + 13, 4, { arc: 2.4, dy: 1.6 }); spot(6);
    pente(t, 34, 42); plat(t, 13, 0); spot(5); terrasse(t, 28); spot(3); t.bend(-12, 60); plat(t, 18, 0); a = t.s; t.spot(a - 8, 0); t.flat(6); timide(t, a); plat(t, 21, 7); spot(8, 1.5);
    pente(t, 54, 25); plat(t, 78, -6); a = t.s; t.spot(a - 15, 0); t.flat(8, { ease: 0 }).step(-0.6); trou(t, a, 7.5); plat(t, 24, 7); chapeau(t, a - 5.2, { h: 3.2, av: 3.2, teinte: 1 }); t.edel(a - 4, a + 14, 4, { arc: 2.6, dy: 1.6 }); spot(5);
    // 4. Longue descente légère : racines, spores, grand saut
    t.mark('Le Ravin des Racines'); t.edges(null, 'vide'); a = t.s; t.bend(18, 90); pente(t, 78, -29); racines(t, a + 26, 5, { pas: 10, cote: 2 }); t.edel(a + 20, a + 72, 4); t.spot(a + 14, 0).spot(a + 80, 0);
    a = t.s; t.edges(null, 'pente'); plat(t, 14, 0); spot(4); collines(t, [2.6, 3.4, 3], 40, -3); spores(t, a + 8, t.s - 14); plat(t, 16, 0); spot(6); a = t.s; t.ramp(9, 1.3).flat(9).flat(9); trou(t, a + 9, 9); t.flat(22); t.edel(a + 4, a + 24, 4, { arc: 2.8, dy: 1.6 }); spot(5);
    t.edges(null, 'pente'); a = t.s; pente(t, 48, 42); mousse(t, a + 6, a + 40, { l0: -0.4 }); racines(t, a + 14, 3, { pas: 9, cote: -1 }); plat(t, 18); spot(6);
    // 5. L'étang : tout se joue à fleur d'eau
    t.bend(-14, 60); pente(t, 40, -24); plat(t, 14, 0); spot(4); t.mark("L'Étang des Lunes"); const e0 = t.s; t.edges('rive', 'rive'); t.flat(8); feuilles(t); t.flat(13); spot(6);
    nenuphars(t, 3); t.flat(20); spot(9); rosee(t, t.s - 18, t.s - 2); feuilles(t, 10); t.flat(20); spot(12); t.deco.push({ k: 'etang', s: e0, s1: t.s, y: t.y - 1.35 }); t.edges('sousbois', 'pente'); 
    fleurPont(t); t.flat(14); spot(5); pente(t, 51, 42); plat(t, 19); spot(9); collines(t, [3.6, 4.4], 36, 5); plat(t, 14); spot(5);
    // 6. Les plantes à mâchoires : d'abord un lobe, puis toute la piste
    t.mark('Les Mâchoires'); t.bend(14, 80); a = t.s; t.go(44, 15); gobeuse(t, a + 18, { cotes: [-1], T: 5 }); gobeuse(t, a + 36, { cotes: [-1], T: 5, f: 2.5 }); t.edel(a + 14, a + 40, 3, { l: -2.4 }); t.spot(a + 27, 2); pente(t, 40, 42); plat(t, 30, 4); gobeuse(t, t.s - 11, { T: 5.4, f: 1 }); spot(22); spot(3);
    a = t.s; pente(t, 62, -22); gobeuse(t, a + 24, { T: 5.2, f: 0.5, cotes: [-1] }); gobeuse(t, a + 46, { T: 5.2, f: 2.6 }); t.spot(a + 35, 1.5).edel(a + 10, a + 58, 4, { l: 1.6 }); plat(t, 13, 0); spot(4); pente(t, 50, 42); plat(t, 19); spot(8); a = t.s; t.go(44, 18); gobeuse(t, a + 14, { T: 5.6 }); gobeuse(t, a + 34, { T: 5.6, f: -1.8 }); t.spot(a + 24, 0); plat(t, 14); spot(5);
    // 7. Dans le tronc couché, puis au-dessus du ruisseau
    t.mark('Le Tronc creux'); t.edges(null, 'pente'); a = t.s; plat(t, 14, 0); pente(t, 58, -14); t.flat(8); t.deco.push({ k: 'tronc', s: a + 12, L: 62 }); for (let x = a + 14; x < a + 72; x += 6) t.solid({ kind: 'invisible', s: x + 3, l: -1.6, dy: 6.3, hx: 3.1, hy: 0.2, hz: 3.6, pitch: Math.atan(t.slope(x + 3, 2)), mu: 0.2 });
    rosee(t, a + 24, a + 66, { l0: -0.5 }); racines(t, a + 32, 3, { pas: 11, cote: -1 }); t.edel(a + 22, a + 66, 4, { l: 2.4 }); t.spot(a + 20, 0).spot(a + 70, 0); pente(t, 46, 42); plat(t, 16, 0); spot(6); terrasse(t, 32, { h: 2.4, teinte: 0 }); mousse(t, t.s - 29, t.s - 7, { l0: -0.4 }); spot(2);
    t.bend(-16, 80); chenille(t, t.s + 15, { v: 3.4, f: 2 }); plat(t, 27, 4); spot(4); pente(t, 49, 42); plat(t, 18, 0); a = t.s; t.flat(6); timide(t, a, { f: 2, teinte: 2 }); plat(t, 20, 7); spot(5); a = t.s; pente(t, 58, -30); t.spot(a + 26, 0).edel(a + 10, a + 50, 4); a = t.s; plat(t, 12, 0); collines(t, [3.8, 5], 42, 1); spores(t, a + 14, t.s - 20, { a: 2 }); plat(t, 14); spot(5);
    // 8. De chapeau en chapeau, jusqu'à la Grande Ombelle
    t.mark("L'Escalier des Chapeaux"); const z0 = t.s + 26; pente(t, 50, 42); t.edges('ombelle', 'ombelle'); plat(t, 19, 0); spot(5); gradin(t, 1.7, { teinte: 1 }); spot(8); gradin(t, 2, { teinte: 2 }); spot(8); plat(t, 24, -4); a = t.s; t.flat(9); trou(t, a, 9); plat(t, 20, 7); chapeau(t, a - 5.2, { h: 2.6, av: 2.5, teinte: 0 }); t.edel(a - 3, a + 14, 3, { arc: 2.6, dy: 1.6 }); spot(8);
    gradin(t, 2.2, { teinte: 1, apres: 24 }); spot(8); a = t.s; pente(t, 44, -20); t.edel(a + 8, a + 38, 3); plat(t, 12, 0); spot(4); collines(t, [3.6, 4.4], 38, 2); plat(t, 14, 0); spot(5); gradin(t, 2.2, { teinte: 2, apres: 24 }); spot(8); pente(t, 56, 42); gobeuse(t, t.s - 22, { T: 5.2, cotes: [-1] }); plat(t, 18); spot(7); pente(t, 48, 42); t.go(16, 26, { ease: 6 }); t.summit(); t.flat(80); ZONES.push([z0, t.s]); this.shader.color = SOL.replace('ZO', `zo=step(${z0.toFixed(1)},q.x)*step(q.x,${(t.s - 52).toFixed(1)});`);
    t.edges('sousbois', 'pente'); relais(t); sonner(this.sons, t, 0);
  },
  endless(t, k, r) { // La Canopée : les mêmes êtres, plus pressés
    const s0 = t.s, q = Math.min(k, 8), spot = (d = 6, l = 0) => t.spot(t.s - d, l), teinte = k % 3; let a; if (k === 1) t.mark('La Canopée');
    pente(t, 40, 30 + q); plat(t, 40, -5); spot(12); a = t.s; const L = Math.min(11, 8.5 + q * 0.3); t.flat(L); trou(t, a, L); plat(t, 23, 7); chapeau(t, a - 5.2, { h: 2.5, av: 2.5, teinte }); t.edel(a - 4, a + 13, 5, { arc: 2.5, dy: 1.6 }); spot(6);
    collines(t, [3, 3.6, Math.min(4.8, 3.4 + q * 0.2)], 36 + r() * 6, 2); a = t.s; pente(t, 56, -22 - r() * 6); if (k % 2) racines(t, a + 20, 3, { pas: 10, cote: 2, f: r() * 4 }); else spores(t, a + 6, a + 54, { a: 2 }); t.spot(a + 30, 0).edel(a + 10, a + 48, 5); plat(t, 16, 0); spot(4);
    const T = Math.max(4.3, 5.4 - q * 0.12), n = Math.min(4, 1 + (q >> 1)); a = t.s; t.go(14 + n * 17, 10); for (let i = 0; i < n; i++) gobeuse(t, a + 14 + i * 17, { T, f: r() * T, cotes: i % 2 ? [-1] : [-1, 1] }); t.spot(a + 4, 0); plat(t, 14); spot(4);
    if (k % 3 === 1) { plat(t, 10, 0); terrasse(t, 30, { teinte }); } else if (k % 3 === 2) { plat(t, 14, 0); a = t.s; t.flat(6); timide(t, a, { T: 6 - q * 0.1, f: r() * 6, teinte }); plat(t, 18, 7); } else { chenille(t, t.s + 14, { f: r() * 6 }); plat(t, 34, 4); } spot(5);
    a = t.s; pente(t, 44, 38 + q); mousse(t, a + 8, a + 34, k % 2 ? { l1: 0 } : { l0: 0 }); plat(t, 22, 0); spot(6); gradin(t, Math.min(2.3, 1.7 + q * 0.08), { teinte }); spot(6); pente(t, 40, -24); plat(t, 14, 0); rosee(t, t.s - 12, t.s - 1); spot(5); sonner(this.sons, t, s0);
  },
};
