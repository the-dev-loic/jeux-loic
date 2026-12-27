// Passe des Marées — un chapelet d'îlots en dents de scie : on grimpe, on replonge au ras d'une mer qui monte et descend, jusqu'au phare.
import { TAU, lerp, smooth, bell, noise2, hash } from '../core/math.js';

/* ---------- la marée : fonction pure du temps, la même pour l'eau, la physique, les mâts et le shader ---------- */
const MER = -4, AMP = 1.3, PER = 15, PHI = 2.2, FOND = -9;
export const mer = (t) => { const x = Math.sin(t * TAU / PER + PHI); return MER + AMP * x * (1.35 - 0.35 * x * x); };
const SEUIL = 0.3, LIMITE = 0.55;                // eau au-dessus du gué : début de la traînée ; limite rouge des balises (moyeux noyés)

/* ---------- souffleurs et pont tournant, fonctions pures elles aussi ---------- */
const phase = (t, b) => (((t + b.ph) % b.per) + b.per) % b.per;
const jet = (t, b) => { const u = phase(t, b); return u < b.on ? smooth(0, 0.1, u) * smooth(b.on, b.on - 0.25, u) : 0; };
const PONT = 12, pivot = (t) => { const u = (t + 3) % PONT; return Math.PI / 2 * (u < 5.2 ? 0 : u < 6.8 ? smooth(5.2, 6.8, u) : u < 10.4 ? 1 : smooth(PONT, 10.4, u)); };
function souffleur(t, s, l = 0, o = {}) {
  const b = { s, l, y: t.baseH(s), per: 3.4, on: 0.8, ph: 0, f: 40, r: 2.2, h: 4.5, ...o };
  t.field({ s0: s - b.r, s1: s + b.r, f: (T, x, y, z, F) => { const p = jet(T, b); if (p <= 0 || Math.hypot(x - s, z - l) > b.r) return; const u = (y - b.y) / b.h; if (u < 1 && u > -0.3) F.y = b.f * p * (1 - 0.6 * Math.max(0, u)); } });
  t.solid({ kind: 'souffleur', s, l, y: b.y - 0.06, hx: 1.3, hy: 0.1, hz: 1.3, mu: 0.8, jet: b, move: () => {} }); return b;
}

const bruit = (b) => ({ name: 'geyser', type: 'coup', s: b.s, l: b.l, range: 80, when: (t) => (jet(t, b) > 0.2 ? 1 : 0) });

/* ---------- tonneaux, filet de grue, crabe, paquets de mer : tout est fonction de t ---------- */
/** Tonneaux lâchés du talus en s1, qui dévalent jusqu'en s0 puis basculent dans le vide ; un couloir sur deux. */
function tonneaux(t, s1, s0, { v = 7, n = 2, per = 11, ph = 0, l = 2.3 } = {}) {
  const D = (s1 - s0) / v; for (let i = 0; i < n; i++) t.solid({ type: 'log', kind: 'tonneau', r: 0.55, hz: 0.62, s: s1, l: -l, mu: 0.4, range: [s0 - 3, s1 + 2], move: (T, o, w) => {
    const x = T + ph + i * per / n, u = ((x % per) + per) % per, c = Math.floor(x / per) + i, k = c % 2 ? 1 : -1, e = u - 1.2; if (e > D + 1.3) { o.off = true; return; }
    o.s = s1 - v * Math.max(0, Math.min(e, D)) - 1.6 * Math.max(0, e - D); o.l = e < 0 ? lerp(-10.5, k * l, smooth(-1.2, 0.3, e)) : lerp(lerp(-10.5, k * l, smooth(-1.2, 0.3, e)), k * 10.5, smooth(D, D + 1.3, e)); o.y = w.terrain.height(o.s, o.l) + 0.55; o.spin = v * u / 0.55; } });
}
/** Filet pendu à une grue : il balaie la route d'un bord à l'autre. */
const PORTEE = 7.6;
function filetGrue(t, s, { per = 6, a = 0.62, ph = 0 } = {}) { const y = t.baseH(s) + 1.6 + PORTEE; t.solid({ type: 'ball', kind: 'filet', r: 0.95, s, l: 0, y: y - PORTEE, mu: 0.3, move: (T, o) => { const q = a * Math.sin((T + ph) * TAU / per); o.l = PORTEE * Math.sin(q); o.y = y - PORTEE * Math.cos(q); o.roll = -q; } }); t.grues.push({ s, y }); }
/** Crabe géant : traverse en deux secondes, puis souffle sur le bord. */
const pas = (T, per) => { const u = (((T / per) % 1) + 1) % 1; return u < 0.32 ? smooth(0, 0.32, u) * 2 - 1 : u < 0.5 ? 1 : u < 0.82 ? 1 - 2 * smooth(0.5, 0.82, u) : -1; };
function crabe(t, s, { per = 6.6, ph = 0 } = {}) { const A = t.halfW(s) - 1.5; t.solid({ kind: 'crabe', s, l: -A, dy: 0.6, hx: 0.8, hy: 0.5, hz: 1.2, mu: 0.3, per, ph, range: [s - 3, s + 3], move: (T, o) => { o.l = A * pas(T + ph, per); } }); }
/** Paquet de mer : la lame se dresse à gauche 1,6 s, puis balaie la route vers la vallée. */
const lame = (t, b) => { const u = phase(t, b); return { monte: smooth(0, 1.6, u) * smooth(3, 2.4, u), tombe: smooth(1.6, 1.8, u) * smooth(2.7, 2.3, u) }; };
function paquet(t, s, o = {}) { const b = { s, l: -6, per: 6.5, ph: 0, f: 15, ...o }; t.field({ s0: s - 3.6, s1: s + 3.6, f: (T, x, y, l, F) => { const k = lame(T, b).tombe; if (k > 0 && Math.abs(l) < t.halfW(s) + 1.5 && y < t.baseH(x) + 5) F.z = b.f * k; } }); t.solid({ kind: 'lame', s, l: -(t.halfW(s) + 1.3), dy: 1.5, hx: 0.12, hy: 1.6, hz: 0.12, mu: 0.4, lame: b, move: () => {} }); return b; }

/* ---------- modelage ---------- */
const C = { rouge: '#e23b2e', blanc: '#fff6e2', corail: '#f2846b', nuit: '#1b4f5e', algue: '#2c5c50', bois: '#8f5b46', bois2: '#d9ae78', corde: '#ecd9a8', pierre: '#f6e6bf', pierre2: '#e2c592', or: '#ffcf5a', lande: '#8fa86c', rose: '#f0899a', ecume: '#f6fff6' };
const lin = (h) => 'vec3(' + [1, 3, 5].map((i) => ((parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2).toFixed(4)).join() + ')';   // couleur → GLSL linéaire
const tris = (kit, P) => { const g = new kit.THREE.BufferGeometry(); g.setAttribute('position', new kit.THREE.Float32BufferAttribute(P, 3)); return g; };
const quad = (P, a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
/** Coque de bateau : bordé clair en haut, œuvres vives sombres en bas, pont en retrait. */
function coque(kit, b, L, W, D, haut, bas, pont) {
  const X = [-0.5, -0.3, 0, 0.26, 0.42, 0.5], w = [0.66, 0.92, 1, 0.8, 0.4, 0.03], sh = [0.2, 0.06, 0, 0.12, 0.3, 0.46], pt = (i, k, r, y) => [X[i] * L * (1 - 0.08 * (1 - r)), y * D + sh[i] * D * (0.3 + 0.7 * r), k * w[i] * W / 2 * (0.42 + 0.58 * r)];
  const A = [], B = [], P = []; for (const [Q, r0, y0, r1, y1] of [[A, 1, 0.5, 0.7, -0.05], [B, 0.7, -0.05, 0, -0.5]]) for (let i = 0; i < 5; i++) for (const k of [1, -1]) { const q = [pt(i, k, r0, y0), pt(i, k, r1, y1), pt(i + 1, k, r1, y1), pt(i + 1, k, r0, y0)]; quad(Q, ...(k > 0 ? q : q.reverse())); }
  quad(A, pt(0, 1, 1, 0.5), pt(0, -1, 1, 0.5), pt(0, -1, 0.7, -0.05), pt(0, 1, 0.7, -0.05)); quad(B, pt(0, 1, 0.7, -0.05), pt(0, -1, 0.7, -0.05), pt(0, -1, 0, -0.5), pt(0, 1, 0, -0.5));
  for (let i = 0; i < 5; i++) quad(P, pt(i, -1, 0.94, 0.3), pt(i, 1, 0.94, 0.3), pt(i + 1, 1, 0.94, 0.3), pt(i + 1, -1, 0.94, 0.3)); b.geo(tris(kit, A), [0, 0, 0], haut).geo(tris(kit, B), [0, 0, 0], bas).geo(tris(kit, P), [0, 0, 0], pont); return b;
}
/** Bateau de pêche ; voile facultative. */
function bateau(kit, b, L, i, voile) {
  const c = [C.rouge, C.nuit, C.corail][i % 3]; coque(kit, b, L, L * 0.34, L * 0.2, c, C.blanc, C.bois2); if (!voile) { b.box([L * 0.2, L * 0.16, L * 0.19], [-L * 0.12, L * 0.13, 0], C.blanc).box([L * 0.25, L * 0.025, L * 0.23], [-L * 0.12, L * 0.22, 0], c).cyl(0.06, 0.04, L * 0.36, [L * 0.1, L * 0.22, 0], C.bois, { seg: 5 }); return; }
  b.cyl(0.09, 0.05, L * 1.1, [L * 0.05, L * 0.6, 0], C.bois, { seg: 5 }).plate([[-L * 0.42, L * 0.2], [L * 0.02, L * 0.2], [L * 0.02, L * 1.1]], 0.06, [0, 0, 0], i % 2 ? C.blanc : C.rouge).plate([[L * 0.09, L * 0.22], [L * 0.45, L * 0.2], [L * 0.09, L * 0.9]], 0.06, [0, 0, 0], i % 2 ? C.corail : C.blanc);
}
/** Poteau gradué : blanc = ça passe, rouge = trop d'eau. y = pied, m = limite, h = sommet (altitudes dans le repère courant). */
function jauge(b, r, y, m, h) { b.cyl(r, r, m - y, [0, (m + y) / 2, 0], C.blanc, { seg: 7 }).cyl(r * 1.02, r * 0.9, h - m, [0, (h + m) / 2, 0], C.rouge, { seg: 7 }); for (let k = m - 0.5; k > y + 0.1; k -= 0.5) b.cyl(r * 1.25, r * 1.25, 0.07, [0, k, 0], C.nuit, { seg: 7 }); for (let k = m + 0.5; k < h - 0.1; k += 0.5) b.cyl(r * 1.25, r * 1.25, 0.09, [0, k, 0], C.blanc, { seg: 7 }); return b; }
function pin(b, h, k) { b.tube([[0, -0.6, 0], [0.2, h * 0.4, 0.1 * k], [0.9, h * 0.75, 0.2 * k], [1.5, h * 0.95, 0.2 * k]], 0.17, C.bois, { seg: 5, steps: 5 }).ball(1, [1.7, h, 0.2 * k], '#3f7a5c', { detail: 1, scale: [2.5, 0.55, 1.7] }).ball(1, [0.3, h * 0.82, -0.7 * k], '#4f8d63', { detail: 1, scale: [1.5, 0.42, 1.1] }).ball(1, [2.6, h * 1.13, 0.5 * k], '#5b9a6a', { detail: 1, scale: [1.4, 0.4, 1.1] }); }
/** Aiguille de craie : bancs empilés, pied d'algues. */
function aiguille(b, h, r, i) { b.cyl(r * 1.25, r * 1.12, 4.6, [0, -4.7, 0], C.algue, { seg: 7 }); let y = -2.4; for (let k = 0; y < h; k++) { const d = Math.min(1.3 + 2.2 * hash(i, k, 61), h - y + 0.6), q = r * (1.08 - 0.5 * (y + 2) / (h + 4)) * (0.86 + 0.3 * hash(i, k, 62)); b.cyl(q * 1.04, q, d, [(hash(i, k, 63) - 0.5) * r * 0.22, y + d / 2, (hash(i, k, 64) - 0.5) * r * 0.22], k % 3 === 1 ? C.pierre2 : C.pierre, { seg: 7, rot: [0, hash(i, k, 65) * 6, 0] }); y += d; } b.ball(1, [0, y, 0], C.lande, { detail: 1, scale: [r * 0.62, 0.45, r * 0.62] }); }
/** Rocher du rivage : dessous d'algues, dos clair. */
const roc = (b, r, i) => b.ball(r, [0, 0, 0], C.algue, { detail: 1, scale: [1.15, 0.6, 1] }).ball(r * 0.86, [0.05 * r, 0.26 * r, 0], i % 3 ? C.pierre : C.pierre2, { detail: 1, scale: [1.05, 0.62, 0.95], rot: [0, i, 0] });
/** Cabane de pêche sur pilotis, avec son filet carré au bout du mât. */
function cabane(b, i) {
  const c = [C.rouge, C.nuit, C.corail][i % 3]; for (const x of [-1.5, 1.5]) for (const z of [-1.3, 1.3]) b.cyl(0.13, 0.11, 11, [x, -2.2, z], C.bois, { seg: 5 }); b.box([4.2, 0.22, 3.6], [0, 3.3, 0], C.bois2).box([2.6, 2, 2.3], [-0.4, 4.4, 0], C.blanc); for (let k = 0; k < 4; k++) b.box([0.33, 2.02, 2.34], [-1.4 + k * 0.66, 4.4, 0], c);
  b.plate([[-1.7, 0], [1.5, 0.5], [1.5, 0.72], [-1.7, 0.22]], 2.9, [-0.5, 5.35, 0], C.corail).box([0.7, 1.3, 0.05], [0.3, 4.05, 1.19], C.nuit).tube([[1.4, 3.4, 0], [2.6, 5.6, 0], [4.6, 6.6, 0]], 0.09, C.bois, { seg: 5 }); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.tube([[4.6, 6.6, 0], [4.6 + x * 1.5, 4.2, z * 1.5]], 0.035, C.corde, { seg: 4, steps: 1 });
  for (const k of [-1, 1]) b.box([3.1, 0.08, 0.08], [4.6, 4.2, k * 1.5], C.bois).box([0.08, 0.08, 3.1], [4.6 + k * 1.5, 4.2, 0], C.bois); for (let k = -2; k <= 2; k++) b.box([3, 0.03, 0.03], [4.6, 3.95, k * 0.5], C.corde).box([0.03, 0.03, 3], [4.6 + k * 0.5, 3.95, 0], C.corde);
}
/** Filet qui sèche entre deux perches, flotteurs rouges et blancs. */
function filet(b, L) { for (const x of [-L / 2, L / 2]) b.cyl(0.08, 0.06, 3, [x, 1.4, 0], C.bois, { seg: 5 }); const p = [], q = []; for (let i = 0; i <= 8; i++) { const u = i / 8, x = (u - 0.5) * L; p.push([x, 2.7 - 0.7 * bell(u)]); q.unshift([x, 0.7 + 0.35 * Math.abs(Math.sin(u * 9.4))]); b.ball(0.13, [x, 2.72 - 0.7 * bell(u), 0], i % 2 ? C.blanc : C.rouge, { detail: 0 }); } b.plate([...q.reverse(), ...p.reverse()], 0.05, [0, 0, 0], '#3f8f88'); }
/** Le phare : tour torsadée à ruban rouge, coiffée d'une patelle. */
function phare(kit, b) {
  const n = 16, m = 12, h = 19, R = [], W = [], p = (i, j) => { const u = j / m, a = (i / n + u * 0.9) * TAU, r = lerp(3.3, 1.95, u ** 0.8); return [Math.cos(a) * r, 2.4 + u * h, Math.sin(a) * r]; }, rond = (k, r) => [Math.cos(k) * r, Math.sin(k) * r];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) quad(i % 8 < 3 ? R : W, p(i + 1, j), p(i, j), p(i, j + 1), p(i + 1, j + 1)); b.geo(tris(kit, W), [0, 0, 0], C.blanc).geo(tris(kit, R), [0, 0, 0], C.rouge);
  b.lathe([[5.4, -3], [5.2, 0.5], [4.7, 0.5], [4.5, 1.7], [3.9, 1.7], [3.6, 2.6], [0, 2.6]], [0, 0, 0], C.pierre2, { seg: 12 }).cyl(2.1, 3.1, 0.9, [0, 21.6, 0], C.pierre, { seg: 12 }).cyl(3.2, 3.2, 0.3, [0, 22.2, 0], C.rouge, { seg: 12 }).torus(3.05, 0.07, [0, 23.3, 0], C.blanc, { axis: 'y', seg: 14, tseg: 4 }); for (let i = 0; i < 10; i++) { const [x, z] = rond(i * TAU / 10, 3.05); b.cyl(0.06, 0.06, 1.1, [x, 22.8, z], C.blanc, { seg: 4 }); }
  b.cyl(1.55, 1.55, 2.5, [0, 23.6, 0], '#ffeeb0', { seg: 10, unlit: true }); for (let i = 0; i < 5; i++) { const [x, z] = rond(i * TAU / 5, 1.6); b.box([0.14, 2.6, 0.14], [x, 23.6, z], C.nuit); } b.lathe([[2.9, 24.7], [2.7, 25], [2, 25.9], [1, 26.9], [0, 27.4]], [0, 0, 0], C.rouge, { seg: 9 }).torus(2.75, 0.16, [0, 24.75, 0], C.blanc, { axis: 'y', seg: 9, tseg: 4 });
  b.cyl(0.07, 0.05, 2.2, [0, 28.3, 0], C.nuit, { seg: 5 }).plate([[-0.95, 0], [-0.3, 0.34], [0.55, 0.12], [1, 0.42], [0.86, 0], [1, -0.42], [0.55, -0.12], [-0.3, -0.34]], 0.1, [0.1, 29, 0], C.or);
  for (let i = 0; i < 3; i++) b.at([0, 7 + i * 5, 0], [0, 0.9 + i * 0.4, 0], (q) => q.box([0.7, 1.2, 0.3], [0, 0, 2.95 - i * 0.38], C.nuit)); b.at([5.5, 0, 6.2], [0, 0.35, 0], (q) => { q.box([7, 4, 4.6], [0, 1.4, 0], C.blanc).plate([[-3.9, 0], [3.9, 0], [3.2, 2], [-3.2, 2]], 5.2, [0, 3.3, 0], C.corail).box([0.9, 1.7, 0.9], [2.1, 5.6, 0.4], C.pierre2).box([1.1, 2, 0.12], [-1.9, 1, 2.32], C.rouge); for (const x of [0, 1.9]) q.box([1, 1.1, 0.12], [x, 1.7, 2.32], C.nuit); });
}

/* ---------- pose ---------- */
/** Un seul maillage pour tout le mobilier d'un tronçon : fn(b, at) avec at(s, l, y|null, lacet, sculpter). */
function amas(ctx, s, fn, o) {
  const b = ctx.kit.sculpt(), O = ctx.toWorld(s, 0, 0), at = (x, l, y, yaw, f) => { const q = ctx.toWorld(x, l, y ?? ctx.terrain.height(x, l)); b.at([q.x - O.x, q.y, q.z - O.z], [0, yaw - q.h, 0], f); };
  fn(b, at); return b.parts.length ? ctx.one(b.mesh(o), s, 0, { y: 0, yaw: O.h }) : null;
}
/** Silhouette grossière de toute la route, sous le vrai sol : on voit d'avance les îlots suivants et la falaise du phare. */
function lointain(ctx) {
  const { THREE, kit, terrain: T } = ctx, L = [-92, -62, -42, -28, -19, -12, -6.5, 0, 6.5, 12, 19, 28, 42], P = [], K = [], c = Object.fromEntries(['algue', 'pierre', 'pierre2', 'lande'].map((k) => [k, new THREE.Color(C[k])])), rows = [], q = {};
  for (let s = 0; s <= T.s; s += 8) rows.push(L.map((l) => { let y = 1e9; for (const a of [-6, 0, 6]) for (const b of [-2.5, 0, 2.5]) y = Math.min(y, T.height(s + a, l + b)); if (s > T.s - 9) y = FOND; T.toWorld(s, l, y - 1.6, q); return [q.x, q.y, q.z]; }));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < L.length - 1; j++) for (const f of [[rows[i][j], rows[i][j + 1], rows[i + 1][j + 1]], [rows[i][j], rows[i + 1][j + 1], rows[i + 1][j]]]) { P.push(...f.flat()); const y = (f[0][1] + f[1][1] + f[2][1]) / 3, pl = Math.max(f[0][1], f[1][1], f[2][1]) - Math.min(f[0][1], f[1][1], f[2][1]), k = y < -3.4 ? c.algue : pl < 5 ? c.lande : (i + j) % 5 ? c.pierre : c.pierre2; for (let v = 0; v < 3; v++) K.push(k.r, k.g, k.b); }
  const g = tris(kit, P); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals(); ctx.scene.add(new THREE.Mesh(g, kit.mat('#fff', { vertex: true, side: THREE.DoubleSide })));
}

export default {
  id: 'marees', name: 'Passe des Marées', cat: '1re catégorie', alt: 4, g: 11,
  devise: 'La mer donne le départ, pas toi.', piege: "La marée monte et redescend toutes les 15 secondes : au creux des îlots, la route passe sous l'eau.",
  conseils: ["En haut de chaque îlot, regarde la boule du mât : dans le blanc, le gué passe ; dans le rouge, il est noyé.", "Pris par l'eau, garde du gaz et file droit : le moteur se noie au bout de cinq secondes, pas avant.", "Un souffleur gronde avant de cracher. Bien pris, il te hisse là où la pente ne veut pas de toi."],
  terrain: { seed: 11, W: 5.25, edgeFns: { cote: () => 0, greve: () => 0, butte: () => 0, mur: () => 0, cap: () => 0, bassin: () => 0, arete: () => 0 } },   // formes posées dans build (elles lisent l'altitude de la route)
  pal: {
    sky: ['#dd5f77', '#f59a83', '#fde5ae'], cloud: '#fff0d2', cloudAmt: 0.42, sun: '#fffbe8', halo: '#ffe0a0', sunAz: 76, sunEl: 33, sunSize: 0.05, fog: '#fbd9a9', fogD: 0.00042, shade: '#a083c4', light: '#fffdf2',
    ground: '#93ab6e', ground2: '#a9bd7e', rock: '#ecd2a0', rock2: '#fbeac2', rockAt: 0.3, track: '#f0c88c', track2: '#dba765', edge: '#fff5da', a: '#2f6353', b: C.rouge, c: '#e8d0a2',
    far: '#e6b39c', far2: '#f5d3ac', cap: '#fdebc9', capAt: 130, pole: C.rouge, pole2: C.blanc, dust: '#f3dcae',
  },
  ui: { fond: '#17606b', encre: '#fff3d6', accent: '#f2705a' },
  far: { near: 0, fn: (x, z, dz) => { // îlots au large, jamais à moins de 300 m de la route
    const a = Math.abs(dz), c = 480, i0 = Math.round(x / c), j0 = Math.round(z / c); let y = -60; if (a < 300) return y;
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const h = hash(i, j, 5); if (h < 0.4) continue; const r = 70 + 95 * hash(i, j, 8), d = Math.hypot((x - (i + (hash(i, j, 6) - 0.5) * 0.7) * c) * (0.75 + 0.5 * h), z - (j + (hash(i, j, 7) - 0.5) * 0.7) * c) / r + 0.16 * noise2(x * 0.018, z * 0.018, 3); y = Math.max(y, -60 + (70 + 58 * hash(i, j, 9) ** 2) * smooth(1, 0.6, d)); }
    return lerp(-60, y, smooth(300, 380, a));
  } },
  weather: { n: 90, color: '#fff6df', size: 0.07, fall: -0.15, sway: 0.9, wind: [-3.4, 0.8] },
  vue: { s: 14, l: -1, yaw: -14, h: 5, d: 23, up: 3.4, look: 20 },
  musique: { bpm: 150, gamme: 'eolien', base: 'A', humeur: 'course au large, rock rapide et hardstyle' }, sons: [],

  build(t) {
    const H = (s) => t.baseH(s), E = t.edgeFns; t.gues = []; t.cretes = []; t.plongeoirs = []; t.breches = []; t.grues = [];
    // Bords en altitude absolue : quelle que soit la hauteur de la route, l'îlot finit sous la mer.
    E.cote = E.vide = (d, s, l) => Math.max(FOND - H(s), d < 0.4 ? -0.1 * d : -0.04 - (1.9 + 0.5 * noise2(s * 0.05, Math.sign(l) * 7, 21)) * (d - 0.4) - Math.max(0, noise2(s * 0.09, d * 0.1, 9)) * Math.min(d, 9) * 0.5);
    E.arete = (d, s, l) => Math.max(FOND - H(s), d < 0.3 ? 0 : -1.5 * (d - 0.3) - 1.2 * Math.max(0, d - 3) + Math.max(0, noise2(s * 0.08, Math.sign(l) * 5, 4) - 0.1) * 5 * bell(d / 9));
    E.greve = (d, s, l) => Math.max(FOND - H(s), -0.05 * d - 0.011 * d * d + Math.max(0, noise2(s * 0.13, l * 0.15, 5) - 0.12) * 3.4 * smooth(3, 8, d) * smooth(38, 20, d));
    E.mont = (d, s) => Math.max(FOND - H(s), -2 * Math.max(0, d - 17));                                   // quai du départ
    E.butte = (d, s) => { const a = 5.5 + 3.5 * noise2(s * 0.035, 2, 8); return 0.5 * Math.min(d, 1.5) + a * smooth(0.5, 13, d) * (1 + 0.25 * noise2(s * 0.09, d * 0.12, 6)) - smooth(18, 60, d) * (H(s) + a - FOND); };
    E.mur = (d, s) => { const a = 4.2 + 2.2 * noise2(s * 0.07, 1, 12), b = 4.5 + 3 * noise2(s * 0.045, 9, 12), r = 0.9 * noise2(s * 0.33, d * 0.12, 6); return Math.min(d, 0.8) + (a + r) * smooth(0.6, 2.6, d) + (b + 1.4 * r) * smooth(5.2 + r, 8.6 + r, d) - smooth(24, 90, d) * (H(s) + a + b - FOND); };   // deux redans
    E.cap = (d, s) => 0.4 * Math.min(d, 2) + 3 * smooth(2, 24, d) * (1 + 0.4 * noise2(s * 0.05, d * 0.06, 3)) - smooth(66, 96, d) * (H(s) + 4 - FOND);
    E.bassin = (d, s) => (d < 6.4 ? 0.8 * smooth(0, 0.6, d) : 0.8 - Math.min(1.7 * (d - 6.4), H(s) + 0.8 - FOND));

    /* petits outils de tracé */
    const vers = (y, pct, o) => t.go((y - t.y - 4 * t._g) / (pct / 100), pct, o);                         // rejoint l'altitude y (raccord avec le plat suivant compris)
    const gue = (len, y) => { const a = t.s; t.edges('greve', 'greve').flat(len); t.surface(a - 8, a + len + 8, { mu: 0.85, roll: 0.03, name: 'sable mouillé', dust: '#dff3ea' }); t.gues.push({ s0: a, s1: a + len, y }); return a; };
    const algues = (s0, s1, l0, l1) => t.surface(s0, s1, { mu: 0.34, roll: 0.03, l0, l1, paint: 'a', name: 'algues', dust: '#3f7a66' });
    const plongeoir = (s0, y) => { const f = (s) => lerp(y + 2.2, y + 3.3, smooth(s0 - 9, s0 + 8, s)) + Math.max(0, s0 - 7 - s) ** 2 * 0.03; t.add(s0 - 22, s0 + 8, (s, l) => Math.max(0, f(s) - H(s)) * smooth(-0.3, -1, l)); t.plongeoirs.push(s0 + 8); };   // jetée-tremplin, couloir gauche
    const courant = (s0, s1) => t.field({ s0, s1, f: (T, s, y, l, F) => { const p = mer(T) - (y - 0.58); if (p > 0) F.z = 2.4 * Math.min(p, 1) * Math.cos(T * TAU / PER + PHI); } });             // le flot pousse vers la vallée, le jusant vers le large
    const crete = (len) => { const a = t.s; t.edges('cote', 'cote').flat(len); t.spot(a + len * 0.45, 0); t.cretes.push({ s: a + len - 0.5, n: t.gues.length }); return a; };
    const breche = (g, h, plat) => { const s = t.s; t.surface(s + 3.6, s + 7, { paint: 'b', name: 'tremplin' }); t.ramp(7, h); t.flat(7).gap(g, { depth: 34 }).flat(g + plat); t.breches.push({ s: s + 7, g }); t.edel(s + 5, s + 11 + g, 5, { arc: 1.6 }); };   // trou franc, annoncé par deux amers
    const fleurs = (s0, s1, n, l, y) => { for (let i = 0; i < n; i++) { const s = lerp(s0, s1, i / (n - 1)); t.pickups.push({ id: t.id('e'), kind: 'edel', s, l, dy: y(s, i / (n - 1)) - H(s), v: 1 }); } };   // guirlande à altitude choisie
    let a, b;

    /* 1 — Le Môle : quai, premier îlot, premier gué, peu profond */
    t.mark('Le Môle'); t.edges('mont', 'cote').flat(8); t.edges('cote'); t.bend(52, 78); a = t.s; t.bumps(48, { amp: 0.35, wave: 12, s: a + 12 }); vers(12, 18); t.spot(a + 34, 0).edel(a + 8, a + 52, 7);
    crete(16); t.bend(-8, 50); vers(-3.7, -24); a = gue(38, -3.7); t.spot(a + 4, 0).spot(a + 36, 0);

    /* 2 — L'Îlot du Guet : barque échouée sur le replat, algues dans le creux, couloir sec à gauche puis à droite */
    t.mark("L'Îlot du Guet"); t.edges('cote', 'cote'); vers(8, 27); a = t.s; t.edges('butte').flat(14); t.spot(a + 4, 1.5); t.solid({ kind: 'epave', s: a + 9, l: -3.4, y: 8.55, hx: 1.9, hy: 0.65, hz: 0.75, yaw: 0.4, roll: 0.3, mu: 0.5, n: 0 }); vers(18.5, 31); t.edel(a + 16, a + 46, 6, { l: 2, l2: -1 }); crete(16);
    t.bend(-10, 60); vers(7, -31); t.flat(9); t.spot(t.s - 4, 0).edel(t.s - 1, t.s + 16, 6, { arc: 2.2 }); vers(-3.95, -33); a = gue(48, -3.95); algues(a + 4, a + 26, -1, 6); algues(a + 22, a + 46, -6, 1); t.spot(a + 2, -3).spot(a + 30, 2.6).edel(a + 4, a + 18, 4, { l: -3.4 }).edel(a + 28, a + 44, 4, { l: 3.4 });

    /* 3 — Les Souffleurs : une marche que seul le jet fait franchir à gauche, un raidillon bosselé à droite */
    t.mark('Les Souffleurs'); t.edges('cote', 'cote'); vers(6, 34); a = t.s; t.edges('butte').flat(17); souffleur(t, a + 9, -2.7, { per: 3.2 }); t.spot(a + 5, 2.6);
    b = t.s; t.add(b - 2.5, b + 24, (s, l) => (l < 0.2 ? Math.max(0, lerp(9.1, 15.2, smooth(b - 2.5, b + 24, s)) - H(s)) * smooth(0.2, -0.5, l) : 0)); t.moguls(26, { amp: 0.45, ws: 8, wl: 6, s: b + 6 }); vers(24, 41); fleurs(a + 9, b + 14, 8, -2.7, (s, u) => 7.6 + 6.4 * u + 2.4 * bell(u * 0.8 + 0.1));
    crete(14); t.bend(-12, 60); vers(9, -36); t.flat(9); t.spot(t.s - 4, 0); vers(-4.1, -38); a = gue(40, -4.1); souffleur(t, a + 30, 0, { per: 3.8, ph: 1.2, f: 36 }); t.spot(a + 10, 0).edel(a + 31, a + 44, 5, { arc: 2.6, dy: 2 });

    /* 4 — Le Pont tournant : à gauche le tablier quand il s'aligne, à droite la cale et le chenal */
    t.mark('Le Pont tournant'); t.edges('cote', 'cote').width(7); vers(3, 32); t.flat(16); t.spot(t.s - 8, 0); a = t.s; vers(-4.4, -42); gue(12, -4.4); t.edges('cote', 'cote'); vers(3, 42); const c = t.pont = (a + t.s) / 2, fin = t.s;
    t.add(a - 1, fin + 1, (s, l) => (Math.abs(s - c) > 10 ? Math.max(0, 3 - H(s)) * smooth(-0.6, -1.3, l) : 0)); fleurs(c - 11, c + 11, 9, -4.1, () => 4.1);
    t.solid({ kind: 'pont', s: c, l: -4.1, y: 2.75, hx: 10.4, hy: 0.25, hz: 2.75, mu: 0.9, range: [c - 11.5, c + 11.5], move: (T, o) => { o.yaw = pivot(T); } }); t.solid({ kind: 'pile', s: c, l: -4.1, y: -1.2, hx: 0.95, hy: 3.6, hz: 0.95, yaw: Math.PI / 4, mu: 0.3 });
    t.solid({ kind: 'estacade', s: c + 7.6, l: -3.4, y: -2.6, hx: 5.4, hy: 1.4, hz: 0.3, yaw: -0.85, mu: 0.2 }); t.solid({ kind: 'signal', s: a - 1, l: -8, dy: 2.4, hx: 0.15, hy: 2.4, hz: 0.15, move: () => {} });
    t.flat(14); t.width(5.25); t.spot(t.s - 6, 0); t.bend(-10, 60); vers(17, 38); a = t.s; t.edges('butte').flat(13); t.spot(a + 6, 0); vers(30, 42); crete(14); vers(13, -40); t.flat(10); t.spot(t.s - 5, 0).edel(t.s - 2, t.s + 18, 7, { arc: 2.6 }); vers(-4.3, -41);

    /* 5 — Le Cimetière des Barques : barges amarrées à gauche (elles flottent), épaves échouées à droite */
    t.mark('Le Cimetière des Barques'); t.width(6.2); a = gue(86, -4.3); t.bend(-12, 60);
    t.add(a - 14, a + 7, (s, l) => Math.max(0, -2.3 - H(s)) * smooth(-1.1, -1.8, l)); t.add(a + 73, a + 92, (s, l) => Math.max(0, lerp(-3.4, -2, smooth(a + 73, a + 86, s)) - H(s)) * smooth(-1.1, -1.8, l));   // cales d'accès
    for (let i = 0; i < 7; i++) { const s = a + 11.8 + i * 9.4, lit = -4.3 + 0.5; t.solid({ kind: 'barge', s, l: -3.7, y: lit, hx: 4.4, hy: 0.5, hz: 1.75, mu: 0.8, n: i, move: (T, o) => { const m = mer(T) + 0.15, f = smooth(0, 0.5, m - lit); o.y = Math.max(lit, m) + f * 0.06 * Math.sin(T * 1.7 + i * 1.3); o.roll = f * 0.035 * Math.sin(T * 1.3 + i * 2.1); o.pitch = f * 0.02 * Math.sin(T * 1.1 + i * 1.7); } }); }
    [[22, 4.4, 0.5], [41, 0.1, -0.7], [60, 4.4, 0.35], [77, 5.3, 0.4]].forEach(([d, l, yaw], i) => t.solid({ kind: 'epave', s: a + d, l, y: -3.75, hx: 1.9, hy: 0.65, hz: 0.75, yaw, roll: 0.32 * (i % 2 ? 1 : -1), mu: 0.25, n: i + 1 })); fleurs(a + 10, a + 68, 12, -3.7, () => -1.7);
    t.spot(a + 4, 2).spot(a + 48, 3).spot(a + 81, 0); t.width(5.25).edges('cote', 'cote'); vers(15, 40); a = t.s; t.edges('butte').flat(14); t.spot(a + 7, 0); vers(36, 45); crete(12); t.bend(-12, 60); vers(16, -42); t.flat(10); t.spot(t.s - 5, 0); vers(-4.5, -42);
    plongeoir(t.s, -4.5); fleurs(t.s + 8, t.s + 27, 7, -2.6, (s, u) => 0.4 + 1.1 * bell(u * 0.7 + 0.2) - 2.6 * u * u);

    /* 6 — L'Écluse : porte à deux puis escalier de bassins */
    t.mark("L'Écluse"); a = gue(32, -4.5); algues(a + 8, a + 26, -0.4, 6); t.spot(a + 3, 2.4).spot(a + 28, 0); t.edges('cote', 'cote'); vers(9, 38); t.edges('bassin', 'bassin'); a = t.s; t.flat(34); t.gate(t.s - 9); { const [g, d] = t.triggers.slice(-2); g.l1 = d.l0 = 0; } t.spot(t.s - 28, 0); t.bassins = [{ s0: a + 4, s1: t.s - 1, y: 9 }];   // plaques jointives : rouler au milieu ouvre aussi
    for (let i = 0; i < 3; i++) { t.go(12, 52, { ease: 4 }); a = t.s; t.flat(14, { ease: 4 }); t.bassins.push({ s0: a + 2, s1: t.s - 1, y: t.y }); if (i !== 1) t.spot(t.s - 6, i ? 2 : -2); t.edel(a + 2, a + 12, 3, { l: i % 2 ? 2.6 : -2.6 }); }
    t.edges('butte', 'cote'); vers(41, 46); crete(12); t.bend(-12, 60); vers(20, -44); t.flat(10); t.spot(t.s - 5, 0); vers(-4.7, -45);

    /* 7 — Les Dents : deux lames serrées, gué profond et souffleurs jumeaux */
    t.mark('Les Dents'); a = gue(34, -4.7); courant(a, t.s); souffleur(t, a + 27, -2.4, { per: 3.6 }); souffleur(t, a + 27, 2.4, { per: 3.6, ph: 1.8 }); t.spot(a + 6, 0).spot(a + 32, 0); t.width(4.8).edges('cote', 'cote'); vers(21, 47); a = t.s; t.flat(12); t.spot(a + 5, 0); vers(45, 51); crete(9); t.edel(t.s - 2, t.s + 14, 6, { arc: 2.4 });
    vers(19, -46); t.flat(9); t.spot(t.s - 4, 0); breche(5.6, 0.9, 17); vers(38, 49); crete(9); t.edel(t.s - 2, t.s + 14, 6, { arc: 2.4 }); t.bend(-6, 40); vers(16, -47); t.flat(10); t.spot(t.s - 5, 0); vers(-4.7, -47); plongeoir(t.s, -4.7); fleurs(t.s + 8, t.s + 26, 7, -2.6, (s, u) => 0.2 + 1.1 * bell(u * 0.7 + 0.2) - 2.2 * u * u);

    /* 8 — Le Raidillon du Phare : long gué coupé d'une tête de roche, puis la falaise par paliers */
    t.mark('Le Raidillon du Phare'); t.width(5.25); a = gue(58, -4.7); courant(a, t.s); t.add(a + 24, a + 42, (s, l, u) => 1.75 * smooth(0, 0.3, u) * smooth(1, 0.7, u)); t.spot(a + 4, 2).spot(a + 33, 0).spot(a + 56, 0); t.edges('mur', 'cote'); vers(15, 40); a = t.s; t.bend(-24, 62).flat(15); t.spot(a + 7, 0); vers(37, 45); a = t.s; t.flat(15); souffleur(t, a + 9, 0, { per: 4, f: 34 }); t.spot(a + 3, 0).edel(a + 9, a + 24, 6, { arc: 2.6, dy: 1.6 });
    vers(60, 48); a = t.s; t.edges('cote', 'cote'); t.bend(12, 50).flat(16); t.spot(a + 7, 0); vers(82, 50); a = t.s; t.flat(20); t.spot(a + 8, 0); vers(104, 55); t.edel(a + 22, t.s, 8, { l: -2, l2: 2 }); t.edges('cap', 'cote').flat(6); t.summit().flat(70); t.spot(t.s - 40, 0);

    t.paintFn = (s, l, h, P, q, d) => { if (d > 0.1 && s > t.bassins[0].s0 - 6 && s < t.bassins[3].s1 + 4) P[q + 3] = 1; };   // quais de pierre autour des bassins

    /* obstacles mobiles, posés sur le tracé fini */
    filetGrue(t, 90, { per: 9, a: 0.44 });   // le premier bouscule sans assommer
    filetGrue(t, 1116, { per: 5.2, ph: 1 }); crabe(t, 200); crabe(t, 2064, { per: 6, ph: 2 });
    tonneaux(t, 828, 786); tonneaux(t, 1500, 1464, { per: 9, ph: 3 }); paquet(t, 926); paquet(t, 1931, { per: 5.6, ph: 2 });

    /* la mer : freine et porte ; moteur noyé si l'eau passe le capot trop longtemps */
    t.hazard({ id: 'mer', kind: 'eau', depth: (T, s, y) => mer(T) - (y - 0.88 + SEUIL), drag: 0.8, buoy: 4 }); t.hazard({ id: 'noyade', kind: 'eau', why: 'noye', depth: (T, s, y) => mer(T) - (y + 0.3), ko: 5.5 });
    for (const q of t.cretes) if (t.gues[q.n]) t.solid({ kind: 'mat', s: q.s, l: -(t.halfW(q.s) + 1.1), dy: 2.6, hx: 0.17, hy: 2.6, hz: 0.17, mu: 0.4, gue: t.gues[q.n].y, move: () => {} });                             // mât de marée : renseigne sur le gué d'en bas
    this.sons = [...t.gues.flatMap((g) => { const s = (g.s0 + g.s1) / 2; return [{ name: 'eau', type: 'boucle', s, l: 0, range: 95, when: (T) => 0.35 + 0.5 * smooth(-1, 0.6, mer(T) - g.y) }, { name: 'vague', type: 'coup', s, l: -8, range: 110, when: (T) => (mer(T) > g.y + LIMITE ? 1 : 0) }]; }), ...t.solids.filter((o) => o.jet).map((o) => bruit(o.jet)), ...t.solids.filter((o) => o.lame).map((o) => ({ name: 'vague', type: 'coup', s: o.s, l: o.l, range: 90, when: (T) => (lame(T, o.lame).tombe > 0.2 ? 1 : 0) })), { name: 'cloche', type: 'coup', s: t.col + 42, l: -50, range: 200, when: (T) => (T % 8 < 0.3 ? 1 : 0) }];
  },
  endless(t, k, r) { // l'arête au-delà du phare : brèches et cheminées de mer de plus en plus serrées
    const d = Math.min(k, 11), n = 1 + (d * 0.34 | 0); t.width(Math.max(3.6, 4.9 - k * 0.13)).edges('arete', 'arete'); t.flat(14);
    for (let i = 0; i < 4; i++) {
      const e = t.s, q = (k + i) % 3, ph = hash(k, i, 90) * 6; t.go(22 + r() * 12, 28 + d * 2.5 + r() * 8).flat(11); t.spot(t.s - 6, 0); if (q === 0) tonneaux(t, t.s - 9, e, { per: 9, ph, l: 1.9 });   // ph vient de hash : les tirages de r() fixent le relief calibré
      const g = Math.min(6.7, 3 + d * 0.36 + r() * 0.9), a = t.s; t.surface(a + 3.6, a + 7, { paint: 'b', name: 'tremplin' }); t.ramp(7, 1); t.flat(7).gap(g, { depth: 34 }).flat(g + 15); t.breches.push({ s: a + 7, g }); t.edel(a + 5, a + 11 + g, 4, { arc: 1.6 }); t.flat(n * 6.5);
      for (let j = 0; j < n; j++) { const b = souffleur(t, t.s - 3 - j * 6.5, (r() - 0.5) * 3.4, { per: Math.max(2.1, 3.8 - k * 0.15), ph: r() * 4, f: 34 + d }); this.sons.push(bruit(b)); }
      t.go(14 + r() * 12, -(13 + r() * 12 + d)).flat(9); if (q === 1) crabe(t, t.s - 3, { ph }); if (q === 2) paquet(t, a + 7 + g + 11, { ph, per: Math.max(4.6, 6.5 - k * 0.15) });
    }
  },

  /* ---------- objets solides ---------- */
  looks: {
    souffleur(kit, o) { // margelle, puis panache dessiné comme un palmier d'eau ; il frémit une seconde avant de partir
      const b = kit.sculpt(), p = kit.sculpt(), G = new kit.THREE.Group(), J = o.jet, u = { unlit: true }; for (let i = 0; i < 9; i++) b.ball(0.42, [Math.cos(i * TAU / 9) * 1.25, 0, Math.sin(i * TAU / 9) * 1.25], i % 3 ? C.pierre2 : C.algue, { detail: 0, scale: [1.1, 0.42, 1.1] }); b.cyl(1.15, 1.15, 0.05, [0, 0.11, 0], C.nuit, { seg: 10 }).torus(0.8, 0.07, [0, 0.15, 0], C.ecume, { axis: 'y', seg: 10, tseg: 4 });
      p.cyl(0.62, 0.3, 3.6, [0, 1.8, 0], '#bdf0e4', { ...u, seg: 7 }).cyl(0.36, 0.2, 4.2, [0.12, 2.1, 0.1], '#ffffff', { ...u, seg: 6 }).ball(0.72, [0, 4.3, 0], '#ffffff', { ...u, scale: [1.25, 0.8, 1.25] }); for (let i = 0; i < 8; i++) { const c = Math.cos(i * TAU / 8), s = Math.sin(i * TAU / 8); p.tube([[0.2 * c, 2.6, 0.2 * s], [0.8 * c, 4.1, 0.8 * s], [1.6 * c, 4.2, 1.6 * s], [2.3 * c, 2.8, 2.3 * s]], 0.16, i % 2 ? '#ffffff' : '#c8f5ea', { ...u, seg: 5, steps: 6 }); }
      const w = p.mesh(); G.add(b.mesh({ cast: false }), w); G.userData.anim = (t) => { const v = phase(t, J), k = Math.max(jet(t, J), 0.17 * smooth(J.per - 1.1, J.per - 0.3, v) * (0.8 + 0.2 * Math.sin(t * 40))); w.visible = k > 0.02; w.scale.set(0.55 + 0.45 * k, k * 1.12, 0.55 + 0.45 * k); w.rotation.y = t * 0.7; }; return G;
    },
    mat(kit, o) { // mât de marée : la boule suit la mer ; blanc = le prochain gué passe, rouge = il est noyé ; flèche = sens de la marée
      const b = kit.sculpt(), G = new kit.THREE.Group(), y = (m) => 1 - o.hy + (m - MER + AMP) * 1.45, lim = y(o.gue + LIMITE), boule = kit.sculpt().ball(0.52, [0, 0, 0], C.nuit, { detail: 2 }).torus(0.5, 0.09, [0, 0, 0], C.or, { axis: 'y', seg: 14, tseg: 4 }).mesh(), f = kit.sculpt().cone(0.42, 0.75, [0, 0.12, 0], C.or, { seg: 6 }).mesh();
      b.cyl(0.45, 0.34, 0.5, [0, 0.1 - o.hy, 0], C.pierre2, { seg: 8 }).cyl(0.07, 0.07, 1, [0, y(MER + AMP) + 0.8, 0], C.nuit, { seg: 5 }); jauge(b, 0.17, 0.2 - o.hy, lim, y(MER + AMP) + 0.45); f.position.y = y(MER + AMP) + 1.1; G.add(b.mesh(), boule, f); G.userData.anim = (t) => { boule.position.y = y(mer(t)); f.rotation.x = Math.PI * smooth(0.12, -0.12, mer(t + 0.25) - mer(t)); }; return G;
    },
    tonneau(kit) { const b = kit.sculpt().lathe([[0, -0.62], [0.42, -0.62], [0.55, -0.2], [0.55, 0.2], [0.42, 0.62], [0, 0.62]], [0, 0, 0], C.bois2, { axis: 'z', seg: 10 }); return b.both((k) => { b.torus(0.52, 0.055, [0, 0, k * 0.3], C.rouge, { seg: 10, tseg: 4 }).box([0.7, 0.14, 0.05], [0, 0, k * 0.63], C.blanc).box([0.14, 0.7, 0.05], [0, 0, k * 0.63], C.blanc); }); },
    filet(kit) { // la pêche du jour dans ses mailles
      const b = kit.sculpt().cyl(0.045, 0.045, PORTEE - 1.5, [0, PORTEE / 2 + 0.75, 0], C.nuit, { seg: 5 }).torus(0.24, 0.08, [0, 1.6, 0], C.or, { seg: 8, tseg: 4 }).ball(0.92, [0, -0.05, 0], '#3f8f88', { detail: 1 }).cone(0.6, 0.9, [0, 1.05, 0], '#3f8f88', { seg: 8 });
      for (let i = 0; i < 4; i++) b.torus(0.95, 0.045, [0, -0.05, 0], C.corde, { seg: 14, tseg: 4, rot: [0, i * Math.PI / 4, 0] }); b.torus(0.95, 0.05, [0, -0.05, 0], C.corde, { axis: 'y', seg: 14, tseg: 4 });
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.3; b.at([Math.cos(a) * 0.88, i % 2 ? 0.3 : -0.35, Math.sin(a) * 0.88], [0, -a, 0.35], (q) => q.plate([[-0.1, 0], [0.22, 0.13], [0.42, 0], [0.62, 0.17], [0.56, 0], [0.62, -0.17], [0.42, 0], [0.22, -0.13]].filter((_, j) => j !== 6), 0.09, [0, 0, 0], i % 2 ? C.corail : C.blanc)); } return b;
    },
    crabe(kit, o) { // il fait face à la route qu'on monte, une bouée coincée sur le dos
      const G = new kit.THREE.Group(), b = kit.sculpt(), P = [kit.sculpt(), kit.sculpt()], K = '#d9563f'; b.ball(0.8, [0, 0.12, 0], K, { detail: 2, scale: [0.95, 0.62, 1.4] }).ball(0.78, [0, -0.06, 0], C.pierre, { detail: 1, scale: [0.9, 0.5, 1.3] }).torus(0.42, 0.13, [0.12, 0.62, 0], C.blanc, { axis: 'y', seg: 12, tseg: 5 }); for (let i = 0; i < 4; i++) b.box([0.24, 0.29, 0.2], [0.12 + Math.cos(i * TAU / 4) * 0.42, 0.62, Math.sin(i * TAU / 4) * 0.42], C.nuit, { rot: [0, -i * TAU / 4, 0] });
      b.both((k) => { b.cyl(0.06, 0.05, 0.5, [-0.6, 0.68, k * 0.32], K, { seg: 5 }).ball(0.17, [-0.62, 0.98, k * 0.32], C.blanc).ball(0.09, [-0.76, 1, k * 0.32], C.nuit); b.tube([[-0.45, 0.1, k * 0.85], [-1, 0.25, k * 1.35], [-1.15, 0.7, k * 1.2]], 0.14, K, { seg: 6 }).plate([[-0.3, 0], [-0.34, 0.5], [-0.06, 0.8], [-0.05, 0.34], [0.05, 0.34], [0.12, 0.76], [0.32, 0.42], [0.26, 0]], 0.26, [-1.15, 0.68, k * 1.15], C.rouge, { bevel: 0.04, rot: [0, Math.PI / 2, 0] }); for (let i = 0; i < 3; i++) P[i % 2].tube([[-0.1 + i * 0.3, 0, k * 0.85], [-0.15 + i * 0.42, 0.32, k * 1.35], [-0.2 + i * 0.5, -0.58, k * 1.75]], 0.09, K, { seg: 5, steps: 5 }); });
      const L = P.map((q) => q.mesh()), B = b.mesh(); G.add(B, ...L); G.userData.anim = (t) => { const v = Math.abs(pas(t + o.ph + 0.05, o.per) - pas(t + o.ph, o.per)) > 0.001 ? 1 : 0.12; B.position.y = 0.06 * v * Math.sin(t * 22); L.forEach((q, i) => { q.rotation.x = 0.16 * v * Math.sin(t * 22 + i * Math.PI); }); }; return G;
    },
    lame(kit, o) { // manche à air ; derrière elle, la mer se dresse puis s'abat en doigts d'écume
      const G = new kit.THREE.Group(), u = { unlit: true }, m = kit.sculpt(), M = kit.sculpt(), w = kit.sculpt(); m.cyl(0.09, 0.07, 4.6, [0, 0.8, 0], C.blanc, { seg: 6 }).torus(0.34, 0.05, [0, 3, 0.3], C.nuit, { seg: 8, tseg: 4 }); for (let i = 0; i < 4; i++) M.cyl(0.34 - i * 0.05, 0.29 - i * 0.05, 0.5, [0, 0, 0.3 + i * 0.5], i % 2 ? C.blanc : C.rouge, { axis: 'z', seg: 8 });
      for (let i = 0; i < 7; i++) { const x = (i - 3) * 1.05, h = 4.4 - 0.35 * Math.abs(i - 3) + (i % 2 ? 0.5 : 0); w.tube([[x * 1.15, -9, -4.2], [x * 1.1, -2, -3], [x, h * 0.75, -1.7], [x, h, 0.2], [x * 1.05, h * 0.72, 2.2]], 0.52, ['#2fb0ac', '#7fdccd', '#bdf0e4'][i % 3], { ...u, seg: 6, steps: 9 }).ball(0.62, [x * 1.05, h * 0.68, 2.4], '#ffffff', u).ball(0.42, [x + 0.5, h + 0.35, 0.3], '#ffffff', { ...u, detail: 0 }); }
      const W = w.mesh(), Q = M.mesh(); Q.position.y = 3; G.add(m.mesh(), Q, W); G.userData.anim = (t) => { const { monte, tombe } = lame(t, o.lame); W.visible = monte > 0.02; W.position.y = -8 * (1 - monte); W.scale.set(1, 0.65 + 0.35 * monte, 0.45 + 0.55 * tombe); W.position.z = -1.6 + 1.6 * tombe; Q.rotation.x = 1.15 - 1.15 * Math.max(tombe, monte * 0.45) + 0.06 * Math.sin(t * 9); }; return G;
    },
    signal(kit, o) { // bras de sémaphore : à l'horizontale, le pont est ouvert aux bateaux
      const b = kit.sculpt(), G = new kit.THREE.Group(), a = kit.sculpt().box([0.09, 0.5, 2.3], [0, 0, 1.15], C.rouge).box([0.1, 0.51, 0.34], [0, 0, 1.75], C.blanc).ball(0.24, [0, 0, 0], C.nuit).mesh(); jauge(b, 0.15, -o.hy, -o.hy, 3); a.position.y = 2.4; G.add(b.mesh(), a); G.userData.anim = (t) => { a.rotation.x = 1 - pivot(t) / (Math.PI / 2); }; return G;
    },
    pont(kit, o) {
      const b = kit.sculpt(), L = o.hx * 2, W = o.hz; for (let i = 0; i < 13; i++) b.box([L / 13 - 0.09, 0.14, W * 2 - 0.5], [(i - 6) * L / 13, 0.18, 0], i % 2 ? C.bois2 : '#c98f5e');
      for (const [z, h] of [[-W + 0.13, 1.9], [W - 0.13, 0.75]]) { const p = []; for (let i = 0; i <= 8; i++) p.push([(i / 8 - 0.5) * L, 0.3 + h * Math.sin(i / 8 * Math.PI), z]); b.box([L, 0.42, 0.26], [0, 0.02, z], C.rouge).tube(p, 0.12, C.rouge, { seg: 5, steps: 16 }); for (let i = 1; i < 8; i++) b.box([0.1, h * Math.sin(i / 8 * Math.PI), 0.1], [(i / 8 - 0.5) * L, 0.25 + h * Math.sin(i / 8 * Math.PI) / 2, z], C.blanc); } b.cyl(1.5, 1.5, 0.3, [0, -0.4, 0], C.nuit, { seg: 10 }); return b;
    },
    pile: (kit, o) => kit.sculpt().cyl(1.5, 1.3, 2.3, [0, 1.15 - o.hy, 0], C.algue, { seg: 8 }).cyl(1.25, 1.2, o.hy * 2 - 2.6, [0, 1.15, 0], C.pierre, { seg: 8 }).cyl(1.5, 1.5, 0.4, [0, o.hy - 0.45, 0], C.pierre2, { seg: 8 }),
    estacade(kit, o) { const b = kit.sculpt(); for (let i = -4; i <= 4; i++) b.box([0.42, 3.6, 0.42], [i * 1.3, -0.1, 0], C.bois).box([0.44, 0.35, 0.44], [i * 1.3, 1.6, 0], C.blanc); return b.box([o.hx * 2, 0.34, 0.62], [0, 0.95, 0], C.rouge).box([o.hx * 2, 0.34, 0.62], [0, -0.1, 0], C.bois2); },
    barge(kit, o) { const b = kit.sculpt(), c = o.n % 2 ? C.nuit : C.rouge; b.plate([[-4.4, 0.05], [-3.7, -0.5], [3.7, -0.5], [4.4, 0.05], [4.4, 0.4], [-4.4, 0.4]], 3.4, [0, 0, 0], c, { bevel: 0.05 }); for (let i = 0; i < 6; i++) b.box([1.42, 0.12, 3.5], [(i - 2.5) * 1.467, 0.44, 0], i % 2 ? C.bois2 : '#e8c795'); return b.both((k) => { for (const x of [-3.6, 0, 3.6]) b.torus(0.28, 0.1, [x, -0.02, k * 1.78], C.blanc, { seg: 8, tseg: 4 }); }); },
    epave(kit, o) { const b = kit.sculpt(); coque(kit, b, 4.3, 1.8, 1.3, [C.corail, '#4f8f95', C.blanc, C.rouge, '#4f8f95'][o.n % 5], C.bois, '#6d4650'); for (let i = -1; i <= 1; i++) b.box([0.14, 0.5, 1.5], [i * 0.95, 0.45, 0], C.bois2); return b.box([0.12, 1.5, 0.12], [0.5, 0.9, 0.2], C.bois, { rot: [0.3, 0, -0.35] }); },
    porte(kit, o) { // vantaux d'écluse ; une lampe par plaque
      const b = kit.sculpt(), G = new kit.THREE.Group(), W = o.hz, id = o.id.slice(0, -1); b.box([0.5, o.hy * 2, W * 2], [0, 0, 0], C.nuit); for (const y of [-1.35, -0.1, 1.2]) b.box([0.66, 0.26, W * 2], [0, y, 0], C.bois2); b.box([0.74, 0.34, W * 2 + 0.2], [0, o.hy - 0.15, 0], C.rouge).box([0.72, o.hy * 2, 0.3], [0, 0, 0], C.blanc);
      b.both((k) => { for (let i = 0; i < 2; i++) b.box([0.6, 0.2, W * 0.62], [0, 0.55 - i * 1.27, k * W * 0.5], C.rouge, { rot: [k * 0.42, 0, 0] }); b.cyl(0.5, 0.5, 0.8, [0, 0.5, k * W * 0.5], C.blanc, { axis: 'x', seg: 14 }); });
      G.add(b.mesh()); const L = [-1, 1].map((k) => { const m = kit.sculpt().cyl(0.36, 0.36, 0.9, [0, 0.5, k * W * 0.5], C.or, { axis: 'x', seg: 12, unlit: true }).mesh(); G.add(m); return m; }); G.userData.anim = (t, _, P, w) => { L.forEach((m, i) => { const h = w.held[id + 'gd'[i]] || [0, 0]; m.visible = w.since(id) >= 0 || !!(h[0] || h[1]) || t % 1.2 < 0.25; }); }; return G;
    },
  },

  /* ---------- scène ---------- */
  shader: { color: `
    float mx=sin(uT*${(TAU / PER).toFixed(6)}+${PHI.toFixed(1)}),mr=${MER.toFixed(1)}+${AMP.toFixed(2)}*mx*(1.35-.35*mx*mx);
    float bk=fract(vWY*.235+n1*.6+.2);vec3 ro=mix(cR2,cR,step(.55,bk));ro=mix(ro,${lin('#c98f7c')},step(.93,bk));c=mix(c,ro,rk);
    if(vP.z>.5){float as=mix(l*.7,vWY*.9,rk);vec2 m=vec2(q.x/2.6+.5*step(.5,fract(floor(as)*.5)),as);vec2 f=fract(m);c=mix(cC,cR2,step(.62,h21(floor(m))));c=mix(c,${lin('#c08f74')},step(min(f.x*2.6,f.y*1.43),.09));}
    float es=step(vWY+(n2-.5)*.9,${(MER + AMP - 0.05).toFixed(2)})*(1.-tr);c=mix(c,mix(${lin('#d3b183')},${lin('#bd9870')},step(.5,n2)),es);c=mix(c,mix(${lin('#2a584c')},${lin('#4d8062')},step(.56,n3)),es*step(.44+.2*step(-3.3,vWY),n1*.6+n2*.4+rk*.3));
    c=mix(c,c*vec3(.74,.70,.72),step(vWY+(n3-.5)*.25,${(MER + AMP - 0.15).toFixed(2)})*tr);
    c=mix(c,${lin('#17818c')},smoothstep(-5.4,-7.6,vWY));
    c=mix(c,${lin('#fffbe9')},step(abs(vWY-mr-.05-(n3-.5)*(.08+.6*(1.-N.y))),.035+.3*(1.-N.y))*(1.-tr*.6));` },
  scene(ctx) {
    const { THREE, kit, terrain: T, world: W, fx } = ctx; ctx.flotte = [];
    const eau = ctx.sheet({ y: mer, c1: '#22a3a6', c2: '#40b9b0', c3: C.ecume, scale: 0.05, speed: [0.1, 0.05], amt: 0.44, amt3: 0.05, opacity: 0.8 }), f = eau.material.onBeforeCompile;
    eau.material.onBeforeCompile = (s) => { f(s); s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb=c;', 'float D=distance(vW,cameraPosition);c=mix(min(c,k2*1.1),c,smoothstep(30.,62.,D));diffuseColor.rgb=mix(c,mix(k1,k2,.5),smoothstep(140.,900.,D)*.85);'); };   // motif calmé au loin ; pas d'écume près de la caméra, elle cacherait le véhicule immergé
    const fond = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), kit.glow('#17818c')); fond.frustumCulled = false; ctx.scene.add(fond); lointain(ctx);
    // mouettes : deux ailes qui battent en changeant d'échelle verticale
    const b = kit.sculpt(), A = [], D = []; for (const k of [1, -1]) { quad(A, [0.22, 0, 0], [-0.2, 0, 0], [-0.12, 0.34, k * 0.75], [0.2, 0.34, k * 0.7]); D.push(0.2, 0.34, k * 0.7, -0.12, 0.34, k * 0.75, -0.3, 0.2, k * 1.5); } b.geo(tris(kit, A), [0, 0, 0], '#fffaf0').geo(tris(kit, D), [0, 0, 0], '#7d6aa0').cone(0.13, 0.9, [0.05, 0, 0], '#ffffff', { axis: 'x', seg: 5 });
    const n = 15, V = new THREE.InstancedMesh(b.geometry(), kit.glow('#fff', { vertex: true, side: THREE.DoubleSide }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), z = new THREE.Vector3(); V.frustumCulled = false; ctx.scene.add(V); let S = null, acc = 0;
    ctx.onFrame((t, dt, { s, cam }) => {
      const m = mer(t); fond.position.set(cam.position.x, -7.2, cam.position.z); for (const o of ctx.flotte) if (o.visible) o.position.y = m + 0.05 * Math.sin(t * 1.3 + o.userData.c);
      S = S === null || Math.abs(S - s) > 80 ? s : lerp(S, s, Math.min(1, dt * 0.6)); const o = ctx.toWorld(S + 62, -34, 0), y = Math.max(T.baseH(S), T.baseH(S + 62)); for (let i = 0; i < n; i++) { const g = i % 3, a = (i % 2 ? 1 : -1) * (t * (0.2 + 0.05 * (i % 4)) + i * 2.4), r = 11 + (i * 7) % 26; p.set(o.x + Math.cos(a) * r + g * 16, y + 8 + (i * 5) % 13 + Math.sin(t * 0.5 + i) * 1.2, o.z + Math.sin(a) * r); e.set((i % 2 ? -1 : 1) * 0.35, -a - (i % 2 ? 1 : -1) * Math.PI / 2, 0); z.set(1.25, 1.25 * (0.55 + 0.75 * Math.sin(t * (5 + g) + i * 1.7) * smooth(-0.2, 0.5, Math.sin(t * 0.6 + i))), 1.25); V.setMatrixAt(i, M.compose(p, Q.setFromEuler(e), z)); } V.instanceMatrix.needsUpdate = true;
      acc += dt; if (acc < 0.055) return; acc = 0; for (const v of W.vehicles) { const h = v.abData._noyade || 0; if (v.wet > 0 && Math.abs(v.v[0]) > 1) fx.puff(v.p[0] + 1.1, m + 0.1, v.p[2], { n: 2 + Math.min(4, Math.abs(v.v[0]) / 4 | 0), color: ['#ffffff', '#c8f5ea', '#8fdccf'], size: 0.34, up: 2 + Math.abs(v.v[0]) * 0.16, spread: 2.6, life: 0.6, grav: 9 }); if (h > 1.4 && !v.ko) fx.puff(v.p[0] + 0.6, v.p[1] + 0.9, v.p[2], { n: 1, color: ['#fff6e2', '#8a78b0'], size: 0.4 + h * 0.08, up: 1.8, spread: 0.6, life: 0.9 }); }   // gerbes, puis fumée quand le moteur se noie
    });
  },
  decorate(ctx, s0, s1, k) {
    const { THREE, kit, terrain: T } = ctx, N = {}, R = (i, j) => hash(i, j, 41 + k);
    const semis = (b, at, a, z, n, g, far = 15) => { for (let j = 0; j < n; j++) { const i = g * 131 + j, s = lerp(a, z, R(i, 1)), w = R(i, 2) < 0.7 ? -1 : 1, l = w * (T.halfW(s) + (w < 0 ? 0.9 + far * R(i, 3) ** 1.5 : 0.8 + 1.5 * R(i, 3))), q = 0.32 + 0.3 * R(i, 4); T.sample(s, l, N); if (N.h < -2.4 || N.ny < 0.72) continue; at(s, l, N.h, R(i, 5) * 6, () => (R(i, 6) < 0.62 ? b.ball(q, [0, 0.02, 0], '#6f9660', { detail: 0, scale: [1.35, 0.5, 1.35] }).ball(q, [0, 0.12, 0], R(i, 7) < 0.6 ? C.rose : C.corail, { detail: 1, scale: [1.05, 0.8, 1.05] }) : b.ball(q * 1.2, [0, 0.05, 0], i % 3 ? C.pierre : C.pierre2, { detail: 0, scale: [1.2, 0.7, 1] }))); } };   // coussins d'armérie et cailloux
    for (const q of T.breches) if (q.s > s0 && q.s < s1) amas(ctx, q.s, (b, at) => { for (const x of [q.s - 0.6, q.s + q.g + 0.8]) { const l = -(T.halfW(x) + 0.7), y = T.baseH(x); at(x, l, y, 0, () => b.box([0.3, 7, 0.3], [0, 1.6, 0], C.blanc).box([0.34, 0.9, 0.34], [0, 2.4, 0], C.rouge).plate([[-0.95, 0], [0.95, 0], [0, 1.7]], 0.14, [0, 4.6, 0], C.rouge, { rot: [0, -0.7, 0] })); at(x, T.halfW(x) + 0.5, y, 0, () => b.box([0.26, 2.6, 0.26], [0, -0.5, 0], C.blanc).box([0.3, 0.4, 0.3], [0, 0.6, 0], C.rouge)); } });   // amers : une brèche se voit de loin
    if (k) { for (let s = s0; s < s1; s += 130) amas(ctx, s + 65, (b, at) => semis(b, at, s, Math.min(s + 130, s1), 34, s | 0, 3), { cast: false }); return; }

    /* le quai du départ */
    amas(ctx, 20, (b, at) => {
      for (let s = 2; s < 34; s += 4) { at(s, 5.75, -0.05, 0, () => b.box([3.7, 0.3, 0.6], [0, 0.08, 0], s % 8 < 4 ? C.pierre : C.pierre2)); if (s % 8 > 4) at(s, 5.8, 0.1, 0, () => b.cyl(0.2, 0.26, 0.5, [0, 0.3, 0], C.nuit, { seg: 8 }).cyl(0.3, 0.3, 0.12, [0, 0.56, 0], C.rouge, { seg: 8 })); }
      at(21, -17.5, 0, 0.2, () => { b.box([8, 5, 5.4], [0, 2.3, 0], C.blanc).plate([[-4.5, 0], [4.5, 0], [3.6, 2.2], [-3.6, 2.2]], 6.1, [0, 4.8, 0], C.corail).box([1.1, 1.9, 1.1], [2.4, 7.2, 0], C.pierre2).box([1.4, 2.4, 0.14], [-2.3, 1.1, 2.72], C.rouge).box([4.2, 0.16, 1.5], [1.2, 2.55, 3.3], C.rouge, { rot: [0.25, 0, 0] }); for (const x of [0.1, 2.3]) b.box([1.3, 1.2, 0.14], [x, 1.5, 2.72], C.nuit); for (const x of [-2.3, 0, 2.3]) b.box([1, 1.1, 0.14], [x, 3.7, 2.72], C.nuit); for (const z of [-1.5, 1.5]) b.box([0.14, 1.2, 1.1], [-4.02, 1.5, z], C.nuit); b.torus(0.72, 0.2, [-4.05, 3.7, 0], C.rouge, { axis: 'x', seg: 12, tseg: 5 }); });
      at(7, -9.5, 0, -0.2, () => filet(b, 5.5)); at(31, -9, 0, 0.3, () => { for (const [x, y, z, c] of [[0, 0.4, 0, C.bois2], [1, 0.4, 0.2, C.corail], [0.4, 1.15, 0.1, C.rouge], [-0.9, 0.4, 0.5, C.blanc]]) b.box([0.9, 0.72, 0.8], [x, y, z], c); }); for (let i = 0; i < 3; i++) at(12.5 + i * 1.5, -8.6, 0, 0.2 * i, () => b.cyl(0.5, 0.5, 1.1, [0, 0.42, 0], i % 2 ? C.corde : C.bois2, { axis: 'z', seg: 9 }).cyl(0.52, 0.52, 0.12, [0, 0.42, 0], C.rouge, { axis: 'z', seg: 9 }));
      at(-0.3, -8.5, 0, 0, () => b.box([0.7, 9, 33], [0, -4.42, 0], C.pierre2).box([1, 0.4, 33.4], [0, 0, 0], C.pierre)); for (const s of [5, 35]) at(s, -12, 0, 0, () => b.cyl(0.13, 0.08, 6.4, [0, 3.2, 0], C.blanc, { seg: 6 })); for (let i = 0; i < 17; i++) { const u = i / 16; at(lerp(5, 35, u), -12, 6.3 - 1.8 * Math.sin(u * Math.PI), 0, () => {   // mur du môle, guirlande de fanions
        if (i < 16) b.box([1.95, 0.05, 0.05], [0.9, 0, 0], C.corde); b.plate([[-0.36, 0], [0.36, 0], [0, -0.85]], 0.03, [0, 0, 0], [C.rouge, C.blanc, C.corail][i % 3]); }); }
    });
    const flotte = (s, fn) => { const m = amas(ctx, s, fn, { cast: false }); if (m) ctx.flotte.push(m); }, rond = (b, r) => b.torus(r, r * 0.13, [0, 0.02, 0], C.ecume, { axis: 'y', seg: 9, tseg: 3, unlit: true });
    flotte(24, (b, at) => { at(14, -27, 0, 0.3, () => bateau(kit, b, 8, 0)); at(33, -31, 0, -0.5, () => bateau(kit, b, 9, 1, 1)); at(52, -58, 0, 0.8, () => bateau(kit, b, 10, 2, 1)); for (let i = 0; i < 5; i++) at(4 + i * 9, -23.5, 0, i, () => b.ball(0.55, [0, 0.15, 0], i % 2 ? C.blanc : C.rouge)); });

    /* les gués : balises graduées, rochers, aiguilles, cabanes, bateaux */
    T.gues.forEach((g, i) => {
      const m = (g.s0 + g.s1) / 2, A = [], pontee = Math.abs(m - T.pont) < 3; for (let j = 0; j < (pontee ? 1 : 3); j++) { const q = i * 17 + j; A.push([lerp(g.s0 - 46, g.s1 + 66, (j + R(q, 1)) / 3), -(36 + 46 * R(q, 2) + 8 * j), 5 + 15 * R(q, 3) ** 1.3, 2.6 + 3.4 * R(q, 4), q]); }
      amas(ctx, m, (b, at) => {
        for (let s = g.s0 - 2; s <= g.s1 + 2; s += 8) for (const w of pontee ? [1] : [-1, 1]) { const l = w * (T.halfW(s) + (w < 0 ? 1 : 0.8)), y = T.height(s, l); if (y < g.y + 1) at(s, l, 0, 0, () => jauge(b, w < 0 ? 0.16 : 0.11, y - 0.4, g.y + LIMITE, g.y + (w < 0 ? 3.6 : 1.9))); }
        for (let j = 0; j < 22; j++) { const q = i * 53 + j, w = R(q, 5) < 0.62 ? -1 : 1, s = lerp(g.s0 - 12, g.s1 + 12, R(q, 6)), l = w * (T.halfW(s) + 3.2 + 20 * R(q, 7)), h = T.height(s, l), r = w < 0 ? 0.6 + 1.7 * R(q, 8) ** 2 : 0.45 + 0.4 * R(q, 8); if (h > -8 && h < g.y + 2.5) at(s, l, h + 0.2 * r, q, () => roc(b, r, q)); }
        for (const [s, l, h, r, q] of A) at(s, l, 0, q, () => aiguille(b, h, r, q)); if (!pontee && i % 2 === 0) at(g.s0 + 10 + 9 * R(i, 9), -(T.halfW(m) + 15), -4, 0.25, () => cabane(b, i / 2)); if (i % 3 === 1) at(g.s1 + 1, -(T.halfW(m) + 6.5), null, 0.4, () => filet(b, 5));
      });
      flotte(m, (b, at) => { for (const [s, l, , r] of A) at(s, l, 0, 0, () => rond(b, r * 1.35)); if (pontee) return; for (let j = 0; j < 6; j++) at(lerp(g.s0 - 6, g.s1 + 6, j / 5), -(T.halfW(m) + 11 + 2 * Math.sin(j)), 0, j, () => b.ball(0.42, [0, 0.1, 0], j % 2 ? C.blanc : C.rouge)); at(g.s1 - 6, -(T.halfW(m) + 24 + 9 * R(i, 12)), 0, 0.5 + R(i, 10), () => bateau(kit, b, 6.5, i)); at(m + 40, -(110 + 60 * R(i, 11)), 0, 0.4 - R(i, 10), () => bateau(kit, b, 13, i + 1, 1)); });
    });

    /* les grues de port : fût en treillis, flèche au-dessus de la route, contrepoids */
    for (const g of T.grues) amas(ctx, g.s, (b, at) => at(g.s, 0, g.y, 0, () => {
      const z = -(T.halfW(g.s) + 3.4); b.both((k) => b.box([0.22, 26, 0.22], [k * 0.75, -11.6, z - 0.75], C.or).box([0.22, 26, 0.22], [k * 0.75, -11.6, z + 0.75], C.or)); for (let i = 0; i < 11; i++) for (const w of [-0.75, 0.75]) b.box([2.3, 0.13, 0.13], [0, -i * 2.2 - 0.6, z + w], C.nuit, { rot: [0, 0, i % 2 ? 0.8 : -0.8] });
      b.box([1.9, 1.8, 1.9], [0, 1.9, z], C.rouge).box([1.94, 0.7, 1.4], [0, 2.2, z], C.nuit).box([2.2, 0.2, 2.2], [0, 2.9, z], C.blanc).box([0.4, 0.4, 12.4], [0, 0.55, z + 3.4], C.or).box([1.5, 1.3, 1.5], [0, 0.4, z - 3], C.nuit).tube([[0, 0.7, 0.4], [0, 4.4, z], [0, 0.7, z - 2.8]], 0.07, C.nuit, { seg: 4, tension: 0, steps: 8 }).cyl(0.14, 0.14, 1.6, [0, 3.7, z], C.or, { seg: 6 }).cyl(0.32, 0.32, 0.3, [0, 0.2, 0], C.rouge, { axis: 'x', seg: 10 }); for (let i = 0; i < 4; i++) b.box([0.43, 0.43, 0.7], [0, 0.55, -0.2 - i * 1.6], C.blanc);
    }));

    /* les îlots : pins couchés par le vent, armérie, cailloux */
    T.gues.concat({ s0: T.col + 60 }).forEach((g, i) => { const a = i ? T.gues[i - 1].s1 : 38; for (let s = a; s < g.s0; s += 120) { const z = Math.min(s + 120, g.s0); amas(ctx, (s + z) / 2, (b, at) => { semis(b, at, s, z, 40 * (z - s) / 120 | 0, i * 9 + (s - a) / 120); for (let j = 0; j < 4; j++) { const q = i * 31 + (s - a) / 30 + j, x = lerp(s + 4, z - 4, R(q, 21)), l = -(T.halfW(x) + 7 + 9 * R(q, 22)); T.sample(x, l, N); if (N.ny > 0.8 && N.h > T.baseH(x) + 1 && x < T.col - 12) at(x, l, N.h, 2.6 + R(q, 23), () => pin(b, 3 + 1.8 * R(q, 24), j % 2 ? 1 : -1)); } }); } });

    /* tremplins, écluse, porte à deux */
    for (const s of T.plongeoirs) amas(ctx, s, (b, at) => { for (let i = 0; i < 6; i++) { const x = s - 0.5 - i * 0.95; at(x, -(T.halfW(x) + 1) / 2, T.height(x, -2.5) + 0.02, 0, () => b.box([0.9, 0.07, T.halfW(x) - 1.1], [0, 0, 0], i % 2 ? C.blanc : C.rouge, { rot: [0, 0, 0.07] })); } for (const l of [-1.3, -T.halfW(s) + 0.1]) at(s - 0.4, l, T.height(s - 1, -2.5), 0, () => b.box([0.22, 4.2, 0.22], [0, -1.9, 0], C.bois)); });
    const eaux = []; { const O = ctx.toWorld(T.bassins[0].s0, 0, 0), p = (s, l, y) => { const q = ctx.toWorld(s, l, y); return [q.x - O.x, q.y, q.z - O.z]; }, W = T.halfW(T.bassins[0].s0), l0 = -(W + 5.7), l1 = -(W + 1.2); T.bassins.forEach((q, i) => { for (let s = q.s0; s < q.s1 - 0.1; s += 3) { const e = Math.min(s + 3, q.s1); quad(eaux, p(s, l0, q.y + 1), p(s, l1, q.y + 1), p(e, l1, q.y + 1), p(e, l0, q.y + 1)); } const n = T.bassins[i + 1]; if (n) { const c = (l0 + l1) / 2; quad(eaux, p(q.s1 - 0.6, c - 1.3, q.y + 1.02), p(q.s1 - 0.6, c + 1.3, q.y + 1.02), p(n.s0 + 0.2, c + 1.3, n.y + 1.02), p(n.s0 + 0.2, c - 1.3, n.y + 1.02)); } }); const G = tris(kit, eaux); G.computeVertexNormals(); G.computeBoundingSphere(); ctx.one(new THREE.Mesh(G, kit.fluid(ctx.stage, { c1: '#35b3ae', c2: '#5fcdbf', c3: C.ecume, scale: 0.55, speed: [0.9, 0.3], amt: 0.45, amt3: 0.12, side: THREE.DoubleSide })), T.bassins[0].s0, 0, { y: 0, yaw: O.h }); }
    amas(ctx, (T.bassins[0].s0 + T.bassins[3].s1) / 2, (b, at) => T.bassins.forEach((q, i) => { const W = T.halfW(q.s0), n = Math.round((q.s1 - q.s0) / 3), d = (q.s1 - q.s0) / n; for (let j = 0; j < n; j++) { const s = q.s0 + (j + 0.5) * d; for (const l of [-(W + 0.95), -(W + 5.95)]) at(s, l, q.y + 0.95, 0, () => b.box([d - 0.05, 0.5, 0.5], [0, 0, 0], j % 2 ? C.pierre : C.pierre2)); at(s, W + 0.75, q.y + 0.86, 0, () => b.box([d - 0.05, 0.16, 0.8], [0, 0, 0], j % 2 ? C.pierre2 : C.pierre)); } for (const s of [q.s0 + 0.2, q.s1 - 0.2]) at(s, -(W + 3.45), q.y + 0.95, 0, () => b.box([0.5, 0.5, 5.4], [0, 0, 0], C.pierre)); if (i) { at(q.s0 - 1.6, -(W + 0.1), q.y + 0.6, 0, () => b.box([2.8, 2.6, 0.2], [0, 0, 0], C.nuit).box([2.8, 0.24, 0.3], [0, 1.2, 0], C.rouge).box([2.9, 0.2, 0.28], [0, 0, 0], C.bois2, { rot: [0, 0, 0.6] })); at(q.s0 - 1.6, W + 0.15, q.y, 0, () => b.box([2.8, 1.1, 0.2], [0, 0, 0], C.nuit).box([2.8, 0.2, 0.3], [0, 0.5, 0], C.rouge)); } }));
    for (const g of T.gates) { const y = T.height(g.s - g.plate, 0) + 0.03, P = [-1, 1].map((w) => { const c = kit.sculpt(), W = g.W - 0.7, col = w < 0 ? C.corail : '#3fb7ad'; c.box([g.len, 0.05, W], [0, 0, 0], C.blanc).box([g.len - 0.6, 0.06, W - 0.6], [0, 0.01, 0], col); for (const x of [-1.2, 0.3]) c.both((v) => c.box([1.5, 0.07, 0.42], [x + 0.4, 0.02, v * 0.42], C.blanc, { rot: [0, v * 0.78, 0] })); return [ctx.one(c.mesh({ cast: false }), g.s - g.plate, w * (W / 2 + 0.3), { y }), g.id + (w < 0 ? 'g' : 'd')]; }); ctx.onFrame(() => { for (const [m, id] of P) { const h = ctx.world.held[id] || [0, 0]; m.position.y = y - (h[0] || h[1] ? 0.045 : 0); } }); amas(ctx, g.s, (b, at) => { at(g.s, -(g.W + 1.5), y, 0, () => b.box([2, 5, 1.6], [0, 2.2, 0], C.pierre).box([2.4, 0.4, 2], [0, 4.8, 0], C.rouge).ball(0.5, [0, 5.4, 0], C.or)); at(g.s, g.W + 1.4, y, 0, () => b.box([2, 0.95, 1.5], [0, 0.4, 0], C.pierre).box([2.2, 0.14, 1.7], [0, 0.88, 0], C.rouge)); }); }

    /* le col : phare, feu tournant, panneau */
    const F = T.col + 42, fl = -50, fy = T.height(F, fl) - 0.3, tour = kit.sculpt(); phare(kit, tour); const X = []; for (const w of [1, -1]) quad(X, [w * 1.4, 0.35, 0], [w * 1.4, -0.35, 0], [w * 70, -4.5, 0], [w * 70, 4.5, 0]), quad(X, [w * 1.4, 0, 0.35], [w * 1.4, 0, -0.35], [w * 70, 0, -4.5], [w * 70, 0, 4.5]);
    const G = new THREE.Group(), feu = new THREE.Mesh(tris(kit, X), kit.glow('#fff2b8', { opacity: 0.3, side: THREE.DoubleSide })), eclat = new THREE.Mesh(new THREE.OctahedronGeometry(1.9, 1), kit.glow('#fffbe0', { fog: false })); feu.position.y = eclat.position.y = 23.6; G.add(tour.mesh(), feu, eclat); ctx.one(G, F, fl, { y: fy }).userData.see = 5000;
    ctx.onFrame((t, dt, { cam }) => { const dx = cam.position.x - G.position.x, dz = cam.position.z - G.position.z, D = Math.hypot(dx, dz), a = t * 0.55; feu.rotation.y = -a - G.rotation.y; G.scale.setScalar(lerp(1, 2.3, smooth(350, 1900, D))); const f = smooth(0.9, 1, Math.abs(Math.cos(a) * dx + Math.sin(a) * dz) / (D || 1)); eclat.scale.setScalar(0.01 + f * (0.6 + D / 420)); });   // de loin, le phare grossit un peu et cligne : c'est le but
    const S = T.col + 1.5, W = T.halfW(S), tx = kit.canvasTex(512, 224, (g, w, h) => { g.fillStyle = C.blanc; g.fillRect(0, 0, w, h); g.strokeStyle = C.rouge; g.lineWidth = 14; g.strokeRect(13, 13, w - 26, h - 26); g.textAlign = 'center'; g.fillStyle = '#1b4f5e'; g.font = '700 64px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('PASSE DES MARÉES', w / 2, 98, w - 60); g.font = '600 68px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(Math.round(4 + T.baseH(T.col)) + ' m', w / 2, 176); });
    const pan = kit.sculpt(), PG = new THREE.Group(); pan.both((v) => pan.cyl(0.08, 0.08, 3.2, [v * 1.5, 1.5, 0], C.blanc, { seg: 6 })).box([3.8, 1.75, 0.12], [0, 2.7, 0], C.rouge); const face = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 1.62), new THREE.MeshBasicMaterial({ map: tx })); face.position.set(0, 2.7, 0.07); PG.add(pan.mesh(), face); ctx.one(PG, S, -(W + 2.6), { yaw: -0.6 });
  },
};
