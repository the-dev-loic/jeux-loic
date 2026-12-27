// Carrière de Minuit : un escalier de géant en pleine nuit, gardé par des machines réglées comme des horloges.
import { clamp, smooth, hash, noise1 } from '../core/math.js';

const TAU = Math.PI * 2, mod = (x, n) => ((x % n) + n) % n;

/* ---------------- mécanique : tout est fonction pure du temps ---------------- */
const CHUTE = 0.24, HAUT = 3.75;                      // durée de chute d'une presse, garde au sol quand elle est levée
/** Presse : 1 = levée, 0 = au sol. Elle s'affaisse d'un cran 0,9 s avant de tomber. */
const levee = (p, t) => { const u = mod(t + p.f, p.T), o = p.T - CHUTE - p.bas - p.monte; if (u < o) return 1 - 0.1 * smooth(o - 0.9, o - 0.55, u); if (u < o + CHUTE) return 0.9 * (1 - ((u - o) / CHUTE) ** 2); return smooth(o + CHUTE + p.bas, p.T, u); };
const alerte = (p, t) => { const u = mod(t + p.f, p.T), o = p.T - CHUTE - p.bas - p.monte; return u > o - 0.9 && u < o + CHUTE + p.bas ? 1 : 0; };
/** Plate-forme : montée, palier haut, descente, palier bas (s). haut() = 0..1, porte() = 1 quand la barrière est baissée. */
const haut = (c, u) => (u < 0 ? 0 : (u = u % c.T) < c.up + c.top ? smooth(0, c.up, u) : 1 - smooth(c.up + c.top, c.up + c.top + c.down, u));
const porte = (c, u) => (u < 0 ? 0 : smooth(c.up - 0.1, c.up + 0.3, u % c.T) * (1 - smooth(c.up + c.top - 0.9, c.up + c.top, u % c.T)));
/** Secondes depuis un déclenchement, à l'instant T demandé (w.since ignore T : la plate-forme aurait une vitesse nulle). */
const depuis = (w, id, T) => (w.fired[id] === undefined ? -1 : T - w.fired[id]);

/* ---------------- machines ---------------- */
/** cote : 0 = toute la largeur, -1 = moitié montagne, 1 = moitié vallée */
function presse(t, s, { cote = 0, T = 4.4, f = 0, bas = 0.5, monte = 0.6, hx = 1.5 } = {}) {
  const W = t.halfW(s), a = cote > 0 ? 0.3 : -W - 0.4, b = cote < 0 ? -0.3 : W + 0.2, sol = t.baseH(s), hy = 0.9, cycle = { T, f, bas, monte };
  t.solid({ kind: 'invisible', s, l: -W - 1.5, dy: 2, hx: 0.75, hy: 2.6, hz: 0.55 });
  t.solid({ kind: 'presse', s, l: (a + b) / 2, y: sol + HAUT + hy, hx, hy, hz: (b - a) / 2, pitch: Math.atan(t.slope(s, 2)), mu: 0.3, crush: true, range: [s - 4, s + 4], cycle, sol, W, move: (T_, o) => { o.y = sol + 0.1 + hy + (HAUT - 0.1) * levee(cycle, T_); } });
  t.deco.push({ k: 'presse', s, cote, W });
}
/** Vague de presses pleines : à la bonne vitesse v, toutes s'ouvrent devant vous. */
const vague = (t, S, { v = 13, f = 0, ...o } = {}) => S.forEach((s) => presse(t, s, { ...o, f: f - (s - S[0]) / v }));
/** Tapis roulant : sens 1 = porte (+7 m/s, menthe), -1 = à contre-courant (-5 m/s, ocre). */
function tapis(t, s0, s1, sens, { l0 = -99, l1 = 99 } = {}) { t.surface(s0, s1, { push: sens > 0 ? 7 : -5, l0, l1, paint: sens > 0 ? 'a' : 'b', name: 'tapis' }); t.deco.push({ k: 'tapis', s: s0, s1, sens, l0, l1 }); }
const gravier = (t, s0, s1, { l0 = -99, l1 = 99, roll = 0.1 } = {}) => t.surface(s0, s1, { roll, mu: 0.88, l0, l1, paint: 'c', name: 'gravier' });
/** Blocs de pierre posés sur un tapis : ils avancent avec lui. */
function blocs(t, s0, s1, { l, v = -5, n = 2, f = 0 }) {
  const L = s1 - s0, P = L + 8;
  for (let i = 0; i < n; i++) t.solid({ kind: 'bloc', s: s0, l, hx: 0.6, hy: 0.55, hz: 0.7, mu: 0.4, range: [s0 - 2, s1 + 2], move: (T, o, w) => { const x = mod(T * Math.abs(v) + f + i * P / n, P); if (x > L) { o.off = true; return; } o.s = v < 0 ? s1 - x : s0 + x; o.y = w.terrain.baseH(o.s) + 0.55; o.pitch = Math.atan(w.terrain.slope(o.s, 2)); } });
}
/** Rouleaux de concasseur, à moitié enterrés, qui tournent à contresens. */
function rouleaux(t, s, n, v = -3) {
  for (let i = 0; i < n; i++) t.solid({ type: 'log', kind: 'rouleau', r: 0.9, hz: t.halfW(s) - 0.2, s: s + i * 2.3, dy: -0.62, mu: 0.8, push: v, range: [s + i * 2.3 - 2, s + i * 2.3 + 2], move: (T, o) => { o.spin = -v * T / 0.9; } });
}
/** Wagonnets suspendus qui redescendent la pente sur un côté. */
function bennes(t, s0, s1, { l = 2.7, v = 6.5, n = 3, f = 0 } = {}) {
  const L = s1 - s0, P = L + 14;
  for (let i = 0; i < n; i++) t.solid({ kind: 'benne', s: s1, l, hx: 1.15, hy: 0.7, hz: 1.05, mu: 0.15, range: [s0 - 2, s1 + 2], move: (T, o, w) => { const x = mod(T * v + f + i * P / n, P); if (x > L) { o.off = true; return; } const q = w.terrain; o.s = s1 - x; o.y = (q.baseH(o.s - 4) + q.baseH(o.s) + q.baseH(o.s + 4)) / 3 + 1.45; } });
  t.deco.push({ k: 'cable', s: s0, s1, l });
}
/** Voie étroite le long du front de taille, avec des wagons à quai (hors piste, mais solides). */
function voie(t, s0, s1, wagons) {
  t.deco.push({ k: 'voie', s: s0, s1 });
  for (const s of wagons) t.solid({ kind: 'wagon', s, l: -t.halfW(s) - 1.15, dy: 1.0, hx: 1.15, hy: 0.75, hz: 0.6, pitch: Math.atan(t.slope(s, 2)), mu: 0.3 });
}
/** Boulet de grue : pendule en travers de la piste. */
function boulet(t, s, { l = 0, A = 0.45, T = 5, f = 0, R = 9.5, r = 1.05 } = {}) {
  const y0 = t.baseH(s) + r + 0.3;
  t.solid({ type: 'ball', kind: 'boulet', r, s, l, y: y0, mu: 0.2, range: [s - 3, s + 3], R, move: (T_, o) => { const q = A * Math.sin((T_ + f) / T * TAU); o.l = l + R * Math.sin(q); o.y = y0 + R * (1 - Math.cos(q)); o.roll = -q; } });
  t.deco.push({ k: 'grue', s, l, y: y0 + R });
}
/** Scie de carrier : un disque dressé qui traverse la piste dans sa rainure. On passe du côté qu'il vient de quitter. */
function scie(t, s, { T = 5.6, f = 0, A = 3.5 } = {}) {
  t.solid({ kind: 'scie', s, dy: 0.1, hx: 1.2, hy: 1.42, hz: 0.14, mu: 0.2, crush: true, range: [s - 3, s + 3], move: (T_, o) => { o.l = A * Math.sin((T_ + f) / T * TAU); o.spin = -T_ * 9; } });
  t.deco.push({ k: 'scie', s, A });
}
/** Tourniquet : un bras tourne autour d'un pivot central. À droite il pousse vers le haut, à gauche il refoule. */
function tourniquet(t, s, { w = 0.85, f = 0, R = 4.4 } = {}) {
  t.solid({ kind: 'tourniquet', s, dy: 0.66, hx: R, hy: 0.28, hz: 0.2, mu: 0.15, range: [s - R - 1, s + R + 1], move: (T, o) => { o.yaw = T * w + f; } });
  t.solid({ kind: 'invisible', s, dy: 1.2, hx: 0.36, hy: 1.2, hz: 0.36, mu: 0.1 }); t.deco.push({ k: 'tourniquet', s, R });
}
/** Éjecteurs : deux trappes jumelles se lèvent à tour de rôle, charnière côté arrivée : toujours franchissables, en tremplin. */
const levier = (c, t) => { const u = mod(t + c.f, c.T); return smooth(0, 0.24, u) * (1 - smooth(0.75, 1.6, u)); };
function ejecteurs(t, s, { T = 4.4, f = 0, haut: q = 0.4 } = {}) {
  const L = 3.2, y = t.baseH(s) - 0.06, p0 = Math.atan(t.slope(s + 1.6, 1.5)), W = t.halfW(s), hz = W / 2 - 0.12;
  for (const k of [-1, 1]) { const cycle = { T, f: f + (k > 0 ? T / 2 : 0) }; t.solid({ kind: 'ejecteur', s: s + L / 2, y, l: k * W / 2, hx: L / 2, hy: 0.08, hz, mu: 0.9, range: [s - 2, s + L + 2], cycle, move: (T_, o) => { const a = p0 + q * levier(cycle, T_); o.pitch = a; o.s = s + Math.cos(a) * L / 2; o.y = y + Math.sin(a) * L / 2; } }); }
}
/** Tir de mine : sirène au passage du déclencheur, croix rouges au sol, puis les blocs tombent 2 s plus tard et restent là. P = [[ds, l], …] */
const VOL = 0.95, chute = (i) => 2 + i * 0.28;         // durée de vol d'un bloc, instant d'impact du i-ème
function tir(t, id, s0, s1, P) {
  t.trigger({ id, s0, s1: s0 + 4 });
  P.forEach(([ds, l], i) => { const s = s1 + ds, y = t.baseH(s) + 0.66, p0 = Math.atan(t.slope(s, 2)); t.solid({ kind: 'roc', s, l, y, hx: 0.75, hy: 0.7, hz: 0.8, mu: 0.4, crush: true, n: i, range: [s - 3, s + 3], move: (T, o, w) => { const u = (depuis(w, id, T) - chute(i)) / VOL + 1; if (u < 0) { o.off = true; return; } const v = Math.min(1, u); o.l = -10.5 + (l + 10.5) * v; o.y = y + 6.5 * (1 - v) + 14 * v * (1 - v); o.pitch = p0 + (1 - v) * 5; o.yaw = i * 0.7 - (1 - v) * 3; } }); });
  t.deco.push({ k: 'tir', s: s1, id, P });
}
/** Bloc élévateur : un piston plein (jamais de vide dessous), une barrière à l'avant, un garde-corps côté vallée. u(T,w) = temps de cycle. */
function plateau(t, a, L, h, l, hz, c, u, tour) {
  const y = t.baseH(a), hx = (L + 0.35) / 2, s = a + hx, hy = (h + 1.5) / 2, H = h - 0.03, range = [a - 2, a + L + 2], k = { l, h, sol: y, tete: y + h + 6.6, tour };
  t.solid({ kind: 'monte', s, y: y + 0.03 - hy, hx, hy, hz, mu: 1, range, ...k, move: (T, o, w) => { o.y = y + 0.03 - hy + H * haut(c, u(T, w)); } });
  t.solid({ kind: 'barriere', s: a + L - 0.25, l, y: y + 0.65, hx: 0.16, hy: 0.6, hz: hz - 0.25, mu: 0.04, range, move: (T, o, w) => { const q = u(T, w); o.y = y + 0.65 + H * haut(c, q) - 1.35 * porte(c, q); } });
  t.solid({ kind: 'garde', s, l: l + hz - 0.1, y: y + 0.45, hx: hx - 0.1, hy: 0.4, hz: 0.1, mu: 0.1, range, move: (T, o, w) => { o.y = y + 0.45 + H * haut(c, u(T, w)); } });
}
/** Grand monte-charge : part seul 0,9 s après l'entrée. */
function monteCharge(t, h, id, L = 13) {
  const a = t.s, W = t.halfW(a); t.flat(L, { ease: 0 }).step(h); t.trigger({ id, s0: a + 1.4, s1: a + L, y0: -1, y1: 5 });
  plateau(t, a, L, h, -1, W + 0.9, { up: 3.4, top: 4.2, down: 2.6, T: 14 }, (T, w) => { const q = depuis(w, id, T); return q < 0.9 ? -1 : q - 0.9; }, 1); t.deco.push({ k: 'monte', s: a, L, h, W });
}
/** Balance : deux plateaux jumeaux, l'un monte quand l'autre descend. */
function balance(t, h, L = 12) {
  const a = t.s, W = t.halfW(a), z = (W + 0.05) / 2; t.flat(L, { ease: 0 }).step(h); const c = { up: 2.2, top: 2, down: 2.2, T: 9 };
  plateau(t, a, L, h, -z - 0.1, z - 0.05, c, (T) => T); plateau(t, a, L, h, z + 0.05, z - 0.05, c, (T) => T + 4.5); t.deco.push({ k: 'balance', s: a, L, h, W });
}
/* ---------------- bords taillés en gradins horizontaux ---------------- */
/** Les fronts de taille suivent des altitudes fixes : la piste monte, les gradins restent de niveau. Les faces tombent entre deux colonnes de la grille, donc nettes. */
function gradins(t) {
  const niv = (h, p) => p * Math.ceil(h / p), moy = (s, w) => (t.baseH(s - w) + t.baseH(s) + t.baseH(s + w)) / 3;
  const mont = (d, s, l) => {
    const a = Math.abs(l), H = t.baseH(s), b = 7.6 + (noise1(s / 23, 4) > 0.35 ? 2.2 : 0); if (a < b) return 0.12 * d;
    const n = niv(H + 0.9, 4); if (a < 18) return n - H; if (a < 42) return niv(moy(s, 14) - 1.5, 8) - H; if (a < 58) return niv(moy(s, 25) - 13, 8) - H;
    if (a < 100) return niv(moy(s, 40) - 34, 16) - H; return niv(moy(s, 50) - 62, 16) - H;
  };
  const vide = (d, s, l) => {
    const a = Math.abs(l), H = t.baseH(s); if (d < 0.4) return -0.1 * d; if (d < 2) return -0.04 - 1.75 * (d - 0.4);
    if (a < 15) return niv(H - 20, 6) - H; if (a < 25) return niv(H - 30, 8) - H; if (a < 44) return niv(moy(s, 20) - 44, 8) - H; if (a < 79) return niv(moy(s, 30) - 62, 16) - H; return niv(moy(s, 40) - 92, 16) - H;
  };
  Object.assign(t.edgeFns, { mont, vide, rail: vide, crete: (d) => -0.06 * Math.min(d, 2.5) - 1.25 * clamp(d - 2.5, 0, 40) - 0.7 * Math.max(0, d - 42.5) });
}
/* ---------------- habillages ---------------- */
const K = { ocre: '#f4a92e', ocre2: '#d57a2a', menthe: '#79dcb9', menthe2: '#3d9c98', prune: '#2c2560', prune2: '#4a4090', creme: '#ffebc2', rouge: '#ff4b38', lampe: '#ffe08a', pierre: '#b7b3e4', pierre2: '#8d89c8' };
const MAT = 56, lampeS = (i) => MAT * (i + 0.5);      // un projecteur tous les 56 m, calé avec les flaques du sol
let FER = null; const VUE = { x: 1e9, y: 0 };          // position du col dans le monde, pour le seul décor lointain
/** Matière des machines : l'ombre garde un reflet de sodium (jamais boueuse), les pièces lumineuses (aU = 1) restent pures. */
function fer(kit) {
  if (FER) return FER; FER = new kit.THREE.MeshToonMaterial({ gradientMap: kit.RAMP, vertexColors: true }); FER.userData.fill = [0.34, 0.22, 0.07];
  FER.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU; varying float vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vU;').replace('#include <color_fragment>', '#include <color_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.34, .22, .07), vec3(1.), vU); diffuseColor.rgb *= 1. - vU;'); };
  return FER;
}
/** Un sculpt → un seul maillage, parties lumineuses comprises (un appel de dessin). */
function monter(kit, b, cast = true) {
  const { THREE } = kit, n = b.parts.reduce((a, p) => a + p.p.length, 0), g = new THREE.BufferGeometry(), A = [0, 0, 0].map(() => new Float32Array(n)), U = new Float32Array(n / 3); let o = 0;
  for (const p of b.parts) { A[0].set(p.p, o); A[1].set(p.n, o); A[2].set(p.c, o); if (p.unlit) U.fill(1, o / 3, (o + p.p.length) / 3); o += p.p.length; }
  ['position', 'normal', 'color'].forEach((k, i) => g.setAttribute(k, new THREE.BufferAttribute(A[i], 3))); g.setAttribute('aU', new THREE.BufferAttribute(U, 1)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, fer(kit)); m.castShadow = cast; m.receiveShadow = true; return m;
}
/** Poutre en treillis de +x, longueur L, section w × h. */
const treillis = (b, L, w, h, c, pas = 2.2, e = 0.14) => { for (const y of [-1, 1]) for (const z of [-1, 1]) b.box([L, e, e], [L / 2, y * h / 2, z * w / 2], c); const n = Math.max(1, Math.round(L / pas)), q = L / n, d = Math.hypot(q, h), an = Math.atan2(h, q); for (let i = 0; i < n; i++) b.both((k) => b.box([d, e * 0.7, e * 0.7], [(i + 0.5) * q, 0, k * w / 2], c, { rot: [0, 0, i % 2 ? an : -an] })); };
const debout = (b, pos, fn) => b.at(pos, [0, 0, Math.PI / 2], fn);
/** Bande de chantier inclinée, sur une face tournée vers x (axe 'x') ou z. */
const zebre = (b, len, h, pos, axe = 'x', pas = 0.9) => { b.at(pos, axe === 'x' ? [0, Math.PI / 2, 0] : null, () => { b.box([len, h, 0.05], [0, 0, 0], K.prune); const n = Math.floor(len / pas); for (let i = 0; i < n; i++) { const x = (i + 0.5) * len / n; b.plate([[-pas * 0.42, -h / 2], [0, -h / 2], [pas * 0.42, h / 2], [0, h / 2]], 0.09, [x - len / 2, 0, 0], K.creme); } }); };
/** Cuve à minerai chargée de blocs, commune aux wagonnets suspendus et aux wagons à quai. */
const cuve = (b, c) => { b.plate([[-0.75, -0.7], [0.75, -0.7], [1.15, 0.6], [-1.15, 0.6]], 1.9, [0, 0, 0], c, { bevel: 0.08 }); b.box([2.5, 0.16, 2.2], [0, 0.62, 0], K.ocre2); for (let i = 0; i < 4; i++) b.ball(0.42, [(i % 2 - 0.5) * 0.9, 0.78, i > 1 ? 0.45 : -0.45], i % 2 ? K.pierre : K.pierre2, { detail: 0 }); };
const looks = {
  presse(kit, o) { // marteau ocre, zone au sol et feux qui virent au rouge avant la chute
    const w = o.hz * 2, b = kit.sculpt(); b.box([2.9, 1.15, w], [0, 0.3, 0], K.ocre, { bevel: 0.14 }); b.box([2.6, 0.62, w - 0.3], [0, -0.58, 0], K.prune2);
    zebre(b, w - 0.3, 0.56, [-1.34, -0.58, 0]); zebre(b, 2.5, 0.56, [0, -0.58, w / 2 - 0.13], 'z'); const n = w > 7 ? 2 : 1;
    for (let i = 0; i < n; i++) { const z = n > 1 ? (i - 0.5) * w * 0.5 : 0; b.cyl(0.62, 0.62, 0.5, [0, 1.0, z], K.creme, { seg: 10 }); b.cyl(0.36, 0.36, 5.4, [0, 3.6, z], K.menthe, { seg: 10 }); }
    const G = new kit.THREE.Group(), z = kit.sculpt(), e = 0.16;
    for (const k of [-1, 1]) { z.box([3.4, 0.05, e], [0, 0, k * (w / 2 - 0.1)], '#fff'); z.box([e, 0.05, w - 0.2], [k * 1.7, 0, 0], '#fff'); } for (let i = -2; i <= 2; i++) z.box([0.12, 0.05, 1.5], [i * 0.62, 0, 0], '#fff', { rot: [0, 0.6, 0] });
    z.box([0.34, 0.42, 0.42], [-1.05, HAUT + 2.55, -o.l - o.W - 0.35], '#fff'); z.box([0.34, 0.42, 0.42], [-1.05, HAUT + 2.55, w / 2 - 0.4], '#fff');
    const S = new kit.THREE.Mesh(z.geometry(), kit.glow(K.menthe)); G.add(monter(kit, b), S); o.noeud = G;
    G.userData.anim = (t, _, P) => { S.position.y = o.sol + 0.06 - P.y; const al = alerte(o.cycle, t); S.material = kit.glow(al && (t * 7 % 1) < 0.6 ? K.rouge : al ? '#8f1f3c' : K.menthe); };
    return G;
  },
  monte(kit, o) { // piston plein sous un plateau à damier
    const b = kit.sculpt(), y = o.hy, L = o.hx * 2, w = o.hz * 2; b.box([L - 0.3, o.hy * 2 - 0.5, w - 0.3], [0, -0.3, 0], K.prune2);
    b.box([L, 0.5, w], [0, y - 0.27, 0], K.ocre, { bevel: 0.08 }); b.box([L - 1, 0.03, w - 1], [0, y - 0.01, 0], '#5a52a8');
    zebre(b, w - 0.1, 0.42, [-o.hx - 0.01, y - 0.27, 0]); zebre(b, L - 0.1, 0.42, [0, y - 0.27, o.hz + 0.01], 'z'); const n = Math.round((o.hy * 2) / 4), H = (o.hy * 2 - 0.6) / n;
    for (let i = 0; i < n; i++) { const yy = y - 0.6 - (i + 0.5) * H; for (const [W, ax] of [[L, 0], [w, 1]]) b.at(ax ? [-o.hx + 0.1, yy, 0] : [0, yy, o.hz - 0.1], ax ? [0, Math.PI / 2, 0] : null, () => { const m = Math.max(1, Math.round(W / 4.5)), q = W / m; for (let j = 0; j < m; j++) for (const k of [-1, 1]) b.box([Math.hypot(q, H), 0.2, 0.12], [(j + 0.5) * q - W / 2, 0, 0], K.menthe2, { rot: [0, 0, k * Math.atan2(H, q)] }); b.box([W, 0.24, 0.16], [0, -H / 2, 0], K.menthe); }); }
    // câbles (étirés à chaque image) et contrepoids qui descend quand le plateau monte
    const G = new kit.THREE.Group(), c = kit.sculpt(), z = o.tour ? [-o.hz + 0.35] : [-o.hz + 0.4, o.hz - 0.4];
    for (const x of [-o.hx + 0.5, o.hx - 0.7]) for (const q of z) c.box([0.1, 1, 0.1], [x, 0.5, q], K.creme); const C = monter(kit, c, false); G.add(monter(kit, b), C); let q = null;
    if (o.tour) { const p = kit.sculpt(); p.box([3.4, 3, 1.1], [0, 0, 0], K.ocre, { bevel: 0.1 }); zebre(p, 3.2, 0.6, [0, 0, 0.57], 'z'); q = monter(kit, p); q.position.z = -o.hz - 0.9; G.add(q); }
    G.userData.anim = (t, _, P) => { C.position.y = o.hy; C.scale.y = Math.max(0.1, o.tete - P.y - o.hy); if (q) q.position.y = o.sol + 2 + (o.sol + o.h - P.y - o.hy) - P.y; }; return G;
  },
  barriere(kit, o) {
    const b = kit.sculpt(), w = o.hz * 2, n = Math.round(w / 1.3);
    for (let i = 0; i < n; i++) { const z = (i + 0.5) * w / n - w / 2; b.box([0.2, 0.34, w / n], [0, 0.4, z], i % 2 ? K.rouge : K.creme, { unlit: true }); } b.box([0.14, 0.16, w], [0, -0.15, 0], K.ocre);
    for (let i = 0; i <= 4; i++) b.box([0.2, 1.2, 0.16], [0.02, 0, (i / 4 - 0.5) * (w - 0.2)], K.prune); return monter(kit, b);
  },
  garde(kit, o) {
    const b = kit.sculpt(), L = o.hx * 2; b.box([L, 0.12, 0.12], [0, 0.34, 0], K.menthe); b.box([L, 0.09, 0.09], [0, -0.05, 0], K.menthe);
    for (let i = 0; i <= 5; i++) b.box([0.12, 0.8, 0.12], [(i / 5 - 0.5) * (L - 0.2), 0, 0], K.menthe2); return monter(kit, b);
  },
  benne(kit) {
    const b = kit.sculpt(); cuve(b, K.ocre); b.both((k) => b.box([0.14, 4.7, 0.1], [0, 2.9, k * 0.98], K.menthe2)); b.box([0.24, 0.24, 2.1], [0, 5.2, 0], K.menthe);
    b.cyl(0.42, 0.42, 0.16, [0, 5.35, 0], K.creme, { axis: 'z', seg: 12 }); b.box([0.06, 0.26, 0.5], [-1.0, 0.25, 0], K.rouge, { unlit: true, rot: [0, 0, 0.28] }); return monter(kit, b);
  },
  wagon(kit) {
    const b = kit.sculpt(); b.at([0, 0.15, 0], null, () => b.geo(new kit.THREE.BoxGeometry(2.3, 0.2, 1.1), [0, -0.72, 0], K.prune));
    for (const x of [-0.7, 0.7]) b.both((k) => b.cyl(0.28, 0.28, 0.12, [x, -0.62, k * 0.42], K.creme, { axis: 'z', seg: 10 }));
    b.at([0, 0.1, 0], null, () => { b.plate([[-0.8, -0.45], [0.8, -0.45], [1.15, 0.5], [-1.15, 0.5]], 1.15, [0, 0, 0], K.menthe2, { bevel: 0.06 }); b.box([2.4, 0.12, 1.3], [0, 0.5, 0], K.ocre); for (let i = 0; i < 3; i++) b.ball(0.38, [(i - 1) * 0.62, 0.62, (i % 2 - 0.5) * 0.3], i % 2 ? K.pierre : K.pierre2, { detail: 0 }); });
    return monter(kit, b);
  },
  scie(kit) { // disque denté diamanté, moyeu rouge
    const b = kit.sculpt(), R = 1.52; b.cyl(R, R, 0.14, [0, 0, 0], K.ocre, { axis: 'z', seg: 24 }); b.both((k) => { b.cyl(R * 0.74, R * 0.74, 0.03, [0, 0, k * 0.08], K.prune, { axis: 'z', seg: 20 }); b.cyl(0.42, 0.34, 0.12, [0, 0, k * 0.13], K.rouge, { axis: 'z', seg: 10 }); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; b.box([0.62, 0.16, 0.04], [Math.cos(a) * 0.76, Math.sin(a) * 0.76, k * 0.1], K.creme, { rot: [0, 0, a + 0.5] }); } });
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; b.box([0.3, 0.3, 0.24], [Math.cos(a) * R, Math.sin(a) * R, 0], i % 2 ? K.creme : K.rouge, { rot: [0, 0, a + 0.5] }); } return monter(kit, b);
  },
  tourniquet(kit, o) { // bras rembourré rouge et crème, tête lumineuse
    const b = kit.sculpt(), n = 5; b.both((k) => { for (let i = 0; i < n; i++) b.box([o.hx / n, o.hy * 2, o.hz * 2], [k * (i + 0.5) * o.hx / n, 0, 0], i % 2 ? K.creme : K.rouge, { bevel: 0.05 }); b.ball(0.3, [k * o.hx, 0, 0], K.lampe, { unlit: true }); b.box([3.4, 0.09, 0.09], [k * 1.6, 1.25, 0], K.ocre, { rot: [0, 0, -k * 0.55] }); });
    b.cyl(0.62, 0.55, 0.9, [0, 0, 0], K.ocre, { seg: 12 }); b.cyl(0.24, 0.2, 2.2, [0, 1.5, 0], K.menthe, { seg: 10 }); b.box([1.0, 0.34, 0.34], [0, 2.6, 0], K.ocre); b.both((k) => b.box([0.12, 0.26, 0.26], [k * 0.54, 2.6, 0], K.rouge, { unlit: true })); return monter(kit, b);
  },
  ejecteur(kit, o) { // tôle ocre à chevrons, vérin dessous ; le liseré rougit 0,9 s avant
    const b = kit.sculpt(), L = o.hx * 2, w = o.hz * 2; b.box([L, 0.16, w], [0, 0, 0], K.ocre); for (const x of [-0.75, 0.15, 1.05]) b.both((k) => b.box([0.3, 0.03, 1.35], [x, 0.09, k * 0.5], K.prune, { rot: [0, -k * 0.65, 0] })); b.both((k) => { b.box([0.22, 0.34, w], [k * (L / 2 - 0.11), -0.1, 0], K.prune2); b.cyl(0.13, 0.13, 1.5, [0.7, -0.75, k * w * 0.3], K.menthe, { seg: 8 }); });
    const z = kit.sculpt(); z.both((k) => { z.box([L, 0.05, 0.15], [0, 0.09, k * (w / 2 - 0.08)], '#fff'); z.box([0.15, 0.05, w], [k * (L / 2 - 0.08), 0.09, 0], '#fff'); }); const S = new kit.THREE.Mesh(z.geometry(), kit.glow(K.menthe)), G = new kit.THREE.Group(); G.add(monter(kit, b), S);
    G.userData.anim = (t) => { const u = mod(t + o.cycle.f, o.cycle.T); S.material = kit.glow(u < 1.4 || (u > o.cycle.T - 0.9 && t * 7 % 1 < 0.6) ? K.rouge : K.menthe); }; return G;
  },
  roc(kit, o) { const b = kit.sculpt(); b.box([1.5, 1.3, 1.6], [0, 0, 0], '#cfcbf2', { bevel: 0.2, taper: [0.82, 0.86] }); b.box([0.8, 0.5, 0.9], [0.2 - o.n % 2 * 0.4, 0.62, 0.1], K.pierre, { bevel: 0.1, rot: [0.1, 0.5, 0] }); for (const x of [-0.42, 0.05, 0.5]) b.box([0.1, 0.9, 0.05], [x, -0.05, 0.78], K.pierre2); return b.mesh(); },
  boulet(kit, o) {
    const b = kit.sculpt(); b.ball(o.r, [0, 0, 0], K.rouge, { detail: 2 }); b.torus(o.r * 0.98, 0.13, [0, 0, 0], K.creme, { axis: 'y', seg: 18, tseg: 5 });
    b.cyl(0.3, 0.22, 0.5, [0, o.r + 0.15, 0], K.menthe, { seg: 8 }); b.cyl(0.075, 0.075, o.R - o.r, [0, (o.R + o.r) / 2, 0], K.creme, { seg: 6 }); return monter(kit, b);
  },
  rouleau(kit, o) {
    const b = kit.sculpt(), w = o.hz * 2; b.cyl(o.r - 0.07, o.r - 0.07, w, [0, 0, 0], K.menthe2, { axis: 'z', seg: 14 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; b.box([0.3, 0.16, w - 0.1], [Math.cos(a) * (o.r - 0.08), Math.sin(a) * (o.r - 0.08), 0], i % 3 ? K.menthe : K.ocre, { rot: [0, 0, a + Math.PI / 2] }); } return monter(kit, b);
  },
  bloc(kit, o) { const b = kit.sculpt(); b.box([o.hx * 2, o.hy * 2, o.hz * 2], [0, 0, 0], '#cfcbf2', { bevel: 0.12 }); b.box([o.hx * 2.02, 0.2, o.hz * 2.02], [0, 0.1, 0], K.rouge); return b.mesh(); },
  pont(kit, o) {
    const b = kit.sculpt(), L = o.hx * 2, w = o.hz * 2; b.box([L, 0.3, w], [0, 0.06, 0], '#8f8bd0');
    b.both((k) => { b.box([L, 0.05, 0.22], [0, 0.22, k * (o.hz - 0.14)], K.creme); b.at([-L / 2, -0.75, k * (o.hz - 0.1)], null, () => treillis(b, L, 0.02, 1.2, K.ocre, 1.6)); });
    return monter(kit, b);
  },
  porte(kit, o) { // herse à chevrons ; un voyant par plaque
    const b = kit.sculpt(), h = o.hy * 2, w = o.hz * 2; b.box([0.5, h, w], [0, 0, 0], K.ocre, { bevel: 0.06 }); zebre(b, w - 0.4, 0.62, [-0.27, h / 2 - 0.5, 0]);
    zebre(b, w - 0.4, 0.62, [-0.27, -h / 2 + 0.5, 0]);
    b.both((k) => { for (let i = 0; i < 2; i++) b.both((q) => b.box([0.08, 0.26, 1.5], [-0.28, 0.15 - i * 0.7, k * w / 4 + q * 0.5], K.prune, { rot: [q * 0.6, 0, 0] })); });
    b.box([0.6, h, 0.22], [0, 0, 0], K.prune);
    const G = new kit.THREE.Group(), v = [-1, 1].map((k) => { const m = new kit.THREE.Mesh(new kit.THREE.CylinderGeometry(0.42, 0.42, 0.12, 14).rotateZ(Math.PI / 2), kit.glow(K.rouge)); m.position.set(-0.32, 0.75, k * w / 4); return m; });
    G.add(monter(kit, b), ...v); const id = o.id.slice(0, -1);
    G.userData.anim = (t, _, P, W) => v.forEach((m, i) => { const q = W.held[id + 'gd'[i]] || [0, 0]; m.material = kit.glow(q[0] || q[1] || W.fired[id] !== undefined ? K.menthe : K.rouge); });
    return G;
  },
  bascule(kit, o) { // pont-bascule : le tablier s'enfonce, l'aiguille s'affole
    const b = kit.sculpt(), w = o.hz; b.box([o.hx * 2, 0.4, w * 2], [0, 0, 0], K.prune2); b.box([o.hx * 2 - 0.5, 0.03, w * 2 - 0.5], [0, 0.205, 0], '#8f8bd0');
    b.both((k) => b.box([o.hx * 2 - 0.5, 0.04, 0.24], [0, 0.215, k * (w - 0.4)], K.ocre)); const G = new kit.THREE.Group(), n = kit.sculpt();
    n.box([0.06, 1.15, 0.16], [0, 0.42, 0], K.rouge, { unlit: true }); const N = monter(kit, n, false);
    b.at([2.6, 0, -8], [0, -0.35, 0], () => { b.box([0.4, 5, 0.4], [0, 2.4, 0], K.menthe2); b.cyl(1.75, 1.75, 0.4, [0, 5.6, 0], K.menthe, { axis: 'x', seg: 22 }); b.cyl(1.5, 1.5, 0.44, [0, 5.6, 0], K.creme, { axis: 'x', seg: 22 }); for (let i = 0; i < 9; i++) { const a = -0.6 + i / 8 * (Math.PI + 1.2); b.box([0.05, 0.34, 0.1], [-0.24, 5.6 + Math.sin(a) * 1.2, Math.cos(a) * 1.2], i > 6 ? K.rouge : K.prune, { rot: [Math.PI / 2 - a, 0, 0] }); } });
    const g = new kit.THREE.Group(); g.position.set(2.6, 0, -8); g.rotation.y = -0.35; N.position.set(-0.27, 5.6, 0); g.add(N); G.add(monter(kit, b), g);
    G.userData.anim = (t, _, P, W) => { const u = depuis(W, 'pesee', t); g.position.y = o.y - P.y; N.rotation.x = 2.1 - (u < 0 ? 0 : 3.4 * (1 - Math.exp(-u * 2.4) * Math.cos(u * 8))); };
    return G;
  },
  borne(kit) {
    const b = kit.sculpt(); b.cyl(0.55, 0.5, 0.3, [0, -0.5, 0], K.prune, { seg: 10 });
    for (let i = 0; i < 3; i++) b.cyl(0.42, 0.42, 0.32, [0, -0.2 + i * 0.32, 0], i % 2 ? K.creme : K.rouge, { seg: 10 }); b.ball(0.34, [0, 0.8, 0], K.lampe, { detail: 1, unlit: true });
    return monter(kit, b);
  },
};
/* ---------------- décor fixe, un seul maillage par tronçon ---------------- */
const objets = {
  mat(b) {
    b.box([0.8, 0.5, 0.8], [0, 0.2, 0], K.prune); b.box([0.26, 9.4, 0.26], [0, 4.7, 0], K.menthe2, { taper: [0.7, 0.7] }); b.box([0.2, 0.2, 5.6], [0, 9.2, 2.5], K.menthe2);
    b.box([0.12, 0.12, 3.4], [0, 8.2, 1.2], K.menthe2, { rot: [-0.62, 0, 0] }); b.box([1.7, 0.34, 0.9], [0, 9.1, 5.1], K.ocre);
    b.box([1.5, 0.08, 0.7], [0, 8.88, 5.1], K.lampe, { unlit: true }); b.ball(0.16, [0, 9.62, 0], K.rouge, { detail: 0, unlit: true });
  },
  potence(b, { cote, W }) {
    const y = HAUT + 1.8, z0 = -W - 1.5, z1 = cote < 0 ? -0.6 : W - 0.2, w = z1 - z0 + 1; b.box([2.6, 0.5, 1.9], [0, 0.15, z0], K.prune);
    b.box([1.7, y + 1.4, 1.15], [0, y / 2 + 0.6, z0], K.menthe2, { bevel: 0.1 }); b.box([1.9, 1.15, w], [0, y + 1.75, z0 + w / 2 - 0.5], K.menthe, { bevel: 0.1 });
    b.box([0.5, 0.5, 3], [0, y + 0.3, z0 + 1.6], K.menthe2, { rot: [-0.75, 0, 0] }); zebre(b, 2.6, 0.7, [-0.88, 1.6, z0], 'x', 0.6);
    for (const z of cote ? [cote * (W / 2 + 0.05)] : [-W / 2, W / 2]) b.cyl(0.62, 0.62, 1.9, [0, y + 2.0, z], K.prune2, { seg: 10 });
  },
  grue(b, h, bras, rot) {
    debout(b, [0, 0, 0], () => treillis(b, h, 1.4, 1.4, K.ocre, 2.4)); b.box([3.4, 0.8, 3.4], [0, 0.3, 0], K.prune);
    b.at([0, h, 0], [0, rot, 0], () => { b.box([1.7, 1.7, 1.7], [0.2, 0.4, 0], K.menthe); b.box([0.1, 0.8, 1.2], [1.1, 0.5, 0], K.lampe, { unlit: true }); b.at([0.6, 1.8, 0], null, () => treillis(b, bras, 1.1, 1.2, K.ocre, 2.4)); b.at([-9, 1.7, 0], null, () => treillis(b, 9, 1.1, 0.8, K.ocre, 3)); b.box([2.6, 2.2, 1.7], [-8, 0.6, 0], K.prune2); debout(b, [0, 2, 0], () => treillis(b, 5, 0.8, 0.8, K.ocre, 2)); for (const [x, l] of [[bras * 0.72, 1], [-7.5, -1]]) b.box([Math.hypot(x, 4.6), 0.09, 0.09], [x / 2, 4.7, 0], K.creme, { rot: [0, 0, -Math.atan2(4.6, x) * 1 + (l < 0 ? Math.PI : 0)] }); b.ball(0.34, [0, 7.3, 0], K.rouge, { detail: 0, unlit: true }); b.ball(0.26, [bras + 0.6, 2.6, 0], K.rouge, { detail: 0, unlit: true }); b.box([0.07, 8, 0.07], [bras * 0.6, -2.6, 0], K.creme); b.box([1.1, 0.9, 0.9], [bras * 0.6, -6.8, 0], K.pierre); });
  },
  silos(b, n, h) {
    b.box([n * 5.2 + 0.6, 0.9, 5], [(n - 1) * 2.6, 0.1, 0], K.prune);
    for (let i = 0; i < n; i++) { const x = i * 5.2; b.cyl(2.3, 2.3, h, [x, h / 2 + 1.4, 0], i % 2 ? K.menthe : K.creme, { seg: 14 }); b.cyl(2.38, 2.38, 0.5, [x, h * 0.36, 0], K.ocre, { seg: 14 }); b.cyl(2.38, 2.38, 0.5, [x, h * 0.86, 0], K.ocre, { seg: 14 }); b.cyl(2.5, 0.5, 1.7, [x, h + 2.2, 0], K.prune2, { seg: 14 }); b.cyl(1, 2.3, 1.4, [x, 0.7, 0], K.prune2, { seg: 14 }); } b.box([n * 5.2 + 2, 0.24, 1.3], [(n - 1) * 2.6, h + 3.2, 0], K.ocre);
    b.box([n * 5.2, 0.5, 0.06], [(n - 1) * 2.6, h + 3.7, 0.6], K.menthe2); b.ball(0.32, [(n - 1) * 5.2, h + 4.1, 0], K.rouge, { detail: 0, unlit: true });
  },
  concasseur(b) {
    b.box([8, 6.5, 7], [0, 3.2, 0], K.prune2); b.box([8.3, 0.7, 7.3], [0, 6.6, 0], K.ocre); b.box([6, 5, 5.6], [-0.5, 9.4, 0], K.menthe2); b.box([6.3, 0.5, 5.9], [-0.5, 12, 0], K.ocre);
    b.box([3.4, 2.6, 4.6], [-0.7, 13.6, 0], K.ocre, { taper: [1.6, 1.3] });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (hash(i, j, 9) > 0.25) b.box([1.1, 1.0, 0.1], [-2.6 + i * 2.4, 3.6 + j * 5.2, j ? 2.85 : 3.55], K.lampe, { unlit: true });
    b.both((k) => b.box([0.1, 1, 0.9], [-4.03, 3.8, k * 1.8], K.lampe, { unlit: true })); b.cyl(0.55, 0.5, 6, [3, 9.6, -2], K.creme, { seg: 8 });
    b.cyl(0.6, 0.6, 0.8, [3, 11.8, -2], K.rouge, { seg: 8 });
    b.at([3.6, 9.5, 0.6], [0, 0, -0.42], () => { treillis(b, 21, 1.6, 1.5, K.ocre, 2.6); b.box([21, 0.2, 1.7], [10.5, 0.85, 0], K.prune); });
  },
  pelle(b) {
    b.both((k) => b.box([4.2, 1, 0.8], [0, 0.5, k * 1.2], K.prune, { bevel: 0.3 }));
    b.plate([[-2, 1.2], [1.6, 1.2], [1.6, 2], [0.8, 3.3], [-0.6, 3.3], [-0.8, 2.4], [-2.1, 2.3]], 2.4, [0, 0, 0], K.ocre, { bevel: 0.1 });
    b.box([0.9, 0.9, 0.1], [0.4, 2.6, 1.22], K.lampe, { unlit: true }); b.box([4.6, 0.5, 0.5], [3.2, 3.7, 0], K.ocre, { rot: [0, 0, 0.72] });
    b.box([3.6, 0.42, 0.42], [5.9, 4, 0], K.ocre2, { rot: [0, 0, -0.95] }); b.plate([[-0.8, 0.5], [0.5, 0.7], [0.7, -0.4], [-0.3, -0.8]], 1.3, [6.9, 2.1, 0], K.menthe);
  },
  baraque(b) {
    b.box([5, 2.6, 3], [0, 1.3, 0], K.menthe2); b.box([5.4, 0.3, 3.5], [0, 2.8, 0], K.creme, { rot: [0.08, 0, 0] });
    for (const x of [-1.5, 0.1]) b.box([1, 0.9, 0.08], [x, 1.6, 1.52], K.lampe, { unlit: true }); b.box([0.9, 1.9, 0.08], [1.7, 0.95, 1.52], K.ocre);
    b.box([0.08, 0.9, 1.2], [-2.52, 1.6, 0], K.lampe, { unlit: true });
  },
  /** Tour du grand monte-charge et chevrons géants peints sur la falaise. */
  tour(b, { L, h, W }) { const z = -W - 3.2, H = h + 7.4; for (const x of [1.4, L - 1.4]) debout(b, [x, 0, z], () => treillis(b, H, 1.1, 1.1, K.menthe2, 2.2, 0.17)); b.box([L + 0.6, 0.7, 1.5], [L / 2, H, z], K.menthe); b.box([5, 2.6, 2.6], [L / 2, H + 1.6, z], K.ocre, { bevel: 0.12 }); b.box([1.4, 1, 0.1], [L / 2 - 0.8, H + 1.8, z + 1.33], K.lampe, { unlit: true }); for (const x of [0.5, L - 0.7]) { b.box([0.4, 0.4, 3.4], [x, H - 0.2, z + 1.6], K.menthe); b.cyl(0.75, 0.75, 0.24, [x, H - 0.6, z + 2.9], K.creme, { axis: 'x', seg: 12 }); } b.ball(0.3, [L / 2, H + 3.2, z], K.rouge, { detail: 0, unlit: true });
    for (let i = 0; i < 3; i++) b.both((k) => b.box([0.12, 0.8, 3], [L - 0.08, 2.6 + i * (h - 4) / 2.4, k * 1.12 - 1], i < 2 ? K.creme : K.ocre, { rot: [k * 0.62, 0, 0] })); },
  portique(b, { L, h, W }) {
    const z = -W - 1.7, H = h + 6.9;
    for (const x of [1.2, L - 1.6]) { debout(b, [x, 0, z], () => treillis(b, H, 1.1, 1.1, K.menthe2, 2.2, 0.17)); b.at([x, H - 0.1, z], [0, -Math.PI / 2, 0], () => treillis(b, W * 2 + 1.4, 1, 1, K.menthe, 2, 0.17)); } b.box([L - 1, 0.7, 0.7], [L / 2, H + 0.5, 0], K.ocre);
    b.cyl(1.5, 1.5, 0.4, [L / 2, H + 0.7, 0], K.creme, { axis: 'x', seg: 18 }); b.box([L - 1, 0.5, 0.5], [L / 2, H + 0.4, z], K.ocre);
    b.ball(0.3, [L / 2, H + 2.4, 0], K.rouge, { detail: 0, unlit: true });
    for (const k of [-1, 1]) for (let i = 0; i < 2; i++) b.both((q) => b.box([0.12, 0.5, 1.5], [L - 0.08, 2.4 + i * 2, k * W / 2 + q * 0.55], K.creme, { rot: [q * 0.62, 0, 0] }));
  },
  /** Mât de charge d'un boulet : flèche inclinée depuis la terrasse. */
  derrick(b, dl, dy) {
    const a = Math.atan2(dy, dl), L = Math.hypot(dl, dy); b.box([3.4, 0.7, 3.4], [0, 0.1, 0], K.prune); b.box([2.2, 1.9, 2], [0, 1.2, -1.1], K.menthe, { bevel: 0.1 });
    b.box([0.1, 0.8, 0.9], [-1.13, 1.5, -0.6], K.lampe, { unlit: true }); b.box([2.4, 1.4, 1], [0, 0.9, -2.7], K.prune2);
    b.at([0, 0.6, 0], [0, -Math.PI / 2, 0], () => { b.at([0, 0, 0], [0, 0, a], () => treillis(b, L, 0.9, 0.9, K.ocre, 1.7)); b.at([-1.6, 1.6, 0], [0, 0, Math.PI / 2 + 0.25], () => treillis(b, 5, 0.7, 0.5, K.ocre, 1.6)); });
    const y1 = 6.9, z1 = -2.8, D = Math.hypot(dl - z1, dy + 0.6 - y1);
    b.box([0.08, 0.08, D], [0, (y1 + dy + 0.6) / 2, (z1 + dl) / 2], K.creme, { rot: [-Math.atan2(dy + 0.6 - y1, dl - z1), 0, 0] });
    b.cyl(0.45, 0.45, 0.24, [0, dy + 0.6, dl], K.creme, { axis: 'x', seg: 10 }); b.ball(0.22, [0, dy + 1.4, dl], K.rouge, { detail: 0, unlit: true });
  },
  tas(b, r, h, c) { b.cyl(r, r * 0.12, h, [0, h / 2 - 0.2, 0], c, { seg: 9 }); b.cyl(r * 0.6, r * 0.05, h * 0.6, [r * 0.7, h * 0.28, r * 0.3], c, { seg: 7 }); },
  bloctas(b, q) {
    let n = 0;
    for (let y = 0; y < 3; y++) for (let i = 0; i < 4 - y; i++) if (hash(q, y, i) > 0.12) b.box([1.9, 1.15, 1.5], [(i + y / 2) * 2.05, 0.55 + y * 1.18, (hash(q, i, y + 5) - 0.5) * 0.4], (++n + q) % 3 ? K.pierre : K.pierre2, { bevel: 0.07, rot: [0, (hash(q, y, i + 9) - 0.5) * 0.18, 0] });
  },
};
Object.assign(objets, {
  /** Rainure de scie, moteur et deux feux côté montagne. */
  rainure(b, { A }, W) { b.box([0.5, 0.06, A * 2 + 1.6], [0, 0.02, 0], K.prune); b.both((k) => { b.box([0.2, 0.07, A * 2 + 1.6], [k * 0.44, 0.03, 0], K.ocre); b.box([0.16, 0.06, A * 2 + 1.6], [k * 1.5, 0.02, 0], K.rouge, { unlit: true }); }); b.box([1.8, 1.7, 1.2], [0, 0.8, -W - 1.6], K.ocre, { bevel: 0.12 }); zebre(b, 1.5, 0.4, [-0.93, 0.7, -W - 1.6], 'x', 0.5); b.box([0.24, 3.6, 0.24], [0, 3, -W - 1.6], K.menthe2); b.both((k) => b.ball(0.26, [k * 0.4, 4.7, -W - 1.6], K.rouge, { detail: 1, unlit: true })); b.box([1.3, 0.18, 0.3], [0, 4.4, -W - 1.6], K.menthe2); },
  /** Socle de tourniquet : anneau et flèches de sens (menthe = porté, rouge = refoulé). */
  socle(b, { R }) { b.cyl(0.95, 0.8, 0.24, [0, 0.1, 0], K.prune, { seg: 12 }); for (const k of [-1, 1]) for (let i = -1; i <= 1; i++) b.both((q) => b.box([1.15, 0.05, 0.24], [i * 2.1, 0.03, k * (R * 0.58) + q * 0.4], k > 0 ? K.menthe : K.rouge, { unlit: true, rot: [0, q * k * 0.75, 0] })); },
  /** Poste de tir : sirène et caisse de détonateur. */
  sirene(b) { b.box([0.22, 4.4, 0.22], [0, 2.2, 0], K.menthe2); b.both((k) => b.cyl(0.16, 0.5, 0.8, [k * 0.55, 4.4, 0], K.rouge, { axis: 'x', seg: 10, rot: [0, k < 0 ? Math.PI : 0, 0] })); b.box([1.1, 0.8, 0.8], [0.9, 0.4, 0], K.ocre, { bevel: 0.06 }); b.box([0.7, 0.1, 0.1], [0.9, 1.15, 0], K.prune); b.box([0.1, 0.4, 0.1], [0.9, 0.95, 0], K.prune); b.ball(0.24, [0, 4.95, 0], K.rouge, { detail: 1, unlit: true }); },
});
/** Rassemble des pièces posées sur le terrain dans un seul maillage. */
function lot(ctx, c) {
  const T = ctx.terrain, b = ctx.kit.sculpt(), o = ctx.toWorld(c, 0, T.baseH(c)); let vide = true;
  return { b, o, pose(s, l, fn, { y = T.height(s, l), yaw = 0, pitch = 0 } = {}) { const p = ctx.toWorld(s, l, y); vide = false; b.at([p.x - o.x, p.y - o.y, p.z - o.z], [0, -p.h + yaw, 0], () => (pitch ? b.at([0, 0, 0], [0, 0, pitch], fn) : fn())); }, fin(cast = true) { if (vide) return; const m = monter(ctx.kit, b, cast); m.position.set(o.x, o.y, o.z); m.userData.c = c; ctx.scene.add(m); ctx.scatter.items.push(m); } };
}
/** Cherche, à partir de s, un replat qui porte toute l'emprise [-a,b] × ±c de la machine. */
function replat(T, s, l, a, b = a, c = 2, max = 30) {
  const ok = (x, h) => { for (let i = -a; i <= b; i += 2) for (const j of [-c, 0, c]) if (Math.abs(T.height(x + i, l + j) - h) > 0.4) return false; return true; };
  for (let k = 0; k <= max; k += 2) if (ok(s + k, T.height(s + k, l))) return s + k; return null;
}
/** Machines posées à la main : l'ouverture, juste derrière la ligne de départ. */
const VITRINE = [['concasseur', 30, -34], ['silos', 64, -24], ['grue', 96, -27], ['pelle', 18, -15]];
function decorer(ctx, s0, s1, k) {
  const { terrain: T, kit, THREE } = ctx, D = T.deco.filter((d) => d.s >= s0 && d.s < s1), pente = (s) => Math.atan(T.slope(s, 2)), pris = (s, r = 3) => D.some((d) => (d.k === 'presse' && Math.abs(d.s - s) < r) || ((d.k === 'monte' || d.k === 'balance' || d.k === 'tranchee') && s > d.s - r && s < d.s + d.L + r));
  const cones = [];
  for (let c = s0; c < s1; c += 110) {
    const e = Math.min(c + 110, s1), P = lot(ctx, (c + e) / 2), F = lot(ctx, (c + e) / 2 + 0.1), dans = (d) => d.s >= c && d.s < e;
    for (let i = Math.ceil(c / MAT - 0.5); lampeS(i) < e; i++) { const s = lampeS(i); if (s < 20 || D.some((d) => (d.k === 'monte' || d.k === 'balance' || d.k === 'tranchee') && s > d.s - 1 && s < d.s + d.L + 2)) continue; const y = T.baseH(s); if (!pris(s)) P.pose(s, -7.3, () => objets.mat(P.b), { y }); cones.push({ s, ...ctx.toWorld(s, -2.2, y) }); }
    for (const d of D.filter(dans)) {
      const y = T.baseH(d.s); if (d.k === 'presse') P.pose(d.s, 0, () => objets.potence(P.b, d), { y, pitch: pente(d.s) });
      if (d.k === 'monte') P.pose(d.s, 0, () => objets.tour(P.b, d), { y }); if (d.k === 'balance') P.pose(d.s, 0, () => objets.portique(P.b, d), { y });
      if (d.k === 'voie') for (let x = d.s; x < d.s1; x += 3) { if (pris(x, 2.6)) continue; const l = -T.halfW(x + 1.5) - 1.15; P.pose(x + 1.5, l, () => { P.b.both((q) => P.b.box([3.05 / Math.cos(pente(x + 1.5)), 0.1, 0.09], [0, 0.1, q * 0.38], K.creme)); for (const u of [-0.8, 0.8]) P.b.box([0.24, 0.08, 1.2], [u, 0.03, 0], K.prune); }, { pitch: pente(x + 1.5) }); }
      if (d.k === 'scie') P.pose(d.s, 0, () => objets.rainure(P.b, d, T.halfW(d.s)), { y, pitch: pente(d.s) }); if (d.k === 'tourniquet') P.pose(d.s, 0, () => objets.socle(P.b, d), { y, pitch: pente(d.s) });
      if (d.k === 'tir') { // croix d'impact : crème au repos, rouge clignotant pendant la sirène, éteintes après la chute
        P.pose(d.s - 6, -T.halfW(d.s) - 1.5, () => objets.sirene(P.b)); const Q = lot(ctx, d.s), W = ctx.world; for (const [ds, l] of d.P) Q.pose(d.s + ds, l, () => { Q.b.torus(1.15, 0.09, [0, 0.07, 0], '#fff', { axis: 'y', seg: 18, tseg: 4 }); Q.b.both((q) => Q.b.box([1.7, 0.06, 0.2], [0, 0.06, 0], '#fff', { rot: [0, q * Math.PI / 4, 0] })); }, { y: T.baseH(d.s + ds), pitch: pente(d.s + ds) });
        const m = new THREE.Mesh(Q.b.geometry(), kit.glow(K.creme)); m.position.set(Q.o.x, Q.o.y, Q.o.z); m.userData.c = d.s; ctx.scene.add(m); ctx.scatter.items.push(m); let avant = -1;
        ctx.onFrame((t) => { const u = depuis(W, d.id, t); m.material = kit.glow(u < 0 ? K.creme : t * 6 % 1 < 0.55 ? K.rouge : '#8f1f3c'); m.scale.setScalar(u > chute(d.P.length - 1) ? 0.0001 : 1); const vu = (x) => avant < x && u >= x && u < x + 0.5;
          d.P.forEach(([ds, l], i) => { if (vu(chute(i) - VOL)) ctx.fx.puff(d.s + ds, T.baseH(d.s + ds) + 6, -10, { n: 7, color: ['#ffcf6a', '#cbbce8', '#fff3d6'], size: 1.1, up: 3, spread: 3, life: 0.9 }); if (vu(chute(i))) ctx.fx.puff(d.s + ds, T.baseH(d.s + ds) + 0.3, l, { n: 8, color: '#cbbce8', size: 0.8, up: 2.2, spread: 3.4, life: 0.8 }); }); avant = u; });
      }
      if (d.k === 'grue') { const l = -11.5, h = T.height(d.s, l); P.pose(d.s, l, () => objets.derrick(P.b, d.l - l, d.y - h - 0.6), { y: h }); }
      if (d.k === 'tapis') for (let x = d.s; x < d.s1 - 0.5; x += 4) { const m = Math.min(4, d.s1 - x), W = T.halfW(x) + 0.16; for (const z of [Math.max(d.l0, -W), Math.min(d.l1, W)]) if (Math.abs(z) > 1) P.pose(x + m / 2, z, () => { P.b.box([m, 0.34, 0.3], [0, 0.02, 0], K.prune2); P.b.box([m * 0.5, 0.06, 0.32], [0, 0.2, 0], d.sens > 0 ? K.menthe : K.ocre); }, { y: T.baseH(x + m / 2), pitch: pente(x + m / 2) }); }
      if (d.k === 'cable') { const Y = (x) => (T.baseH(x - 4) + T.baseH(x) + T.baseH(x + 4)) / 3 + 6.36; for (let x = d.s; x < d.s1; x += 4) P.pose(x + 2, d.l, () => P.b.box([4.1 / Math.cos(Math.atan((Y(x + 4) - Y(x)) / 4)), 0.1, 0.1], [0, 0, 0], K.creme), { y: (Y(x) + Y(x + 4)) / 2, pitch: Math.atan((Y(x + 4) - Y(x)) / 4) }); for (let x = d.s + 1; x <= d.s1; x += 20) { const W = T.halfW(x), g = T.baseH(x), H = Y(x) - g + 1.25; P.pose(x, 0, () => { P.b.box([0.42, H + 0.8, 0.42], [0, H / 2, -W - 1.6], K.menthe2); P.b.box([0.3, 0.3, d.l + W + 2.4], [0, H, (d.l - W - 1) / 2 + 0.1], K.menthe); P.b.box([0.16, 1.3, 0.12], [0, H - 0.6, d.l + 0.55], K.menthe2); P.b.ball(0.2, [0, H + 1, -W - 1.6], K.rouge, { detail: 0, unlit: true }); }, { y: g }); } }
      if (d.k === 'tranchee') { const g = kit.sculpt(), w = T.halfW(d.s) + 6; g.cyl(1.7, 1.7, w * 2, [0, 0, 0], K.menthe2, { axis: 'z', seg: 12 }); for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) { const a = (i + (j % 2) / 2) / 6 * TAU; g.box([0.7, 0.8, 0.9], [Math.cos(a) * 1.9, Math.sin(a) * 1.9, (j - 4) * w * 0.21], K.ocre, { rot: [0, 0, a], taper: [0.4, 0.6] }); } [-1, 1].forEach((q) => { const m = monter(kit, g, false); ctx.one(m, d.s + d.L / 2 + q * 1.95, 0, { y: y - 9 }); const h = m.rotation.y; m.rotation.order = 'YZX'; ctx.onFrame((t) => { m.rotation.set(0, h, q * t * 1.3); }); }); P.pose(d.s + d.L / 2, 0, () => P.b.box([d.L + 1, 0.2, 60], [0, 0, 0], '#ff8a3a', { unlit: true }), { y: y - 14 }); }
    }
    for (let x = Math.ceil(c / 2) * 2; x < e; x += 2) { // glissière et balises
      const W = T.halfW(x);
      if (T.isRail(x, 1)) P.pose(x, W + 0.12, () => { P.b.box([0.16, 0.95, 0.16], [0, 0.4, 0], K.prune); P.b.box([2.05, 0.3, 0.1], [1, 0.62, -0.05], x % 4 ? K.creme : K.rouge); }, { y: T.baseH(x) });
      if (x % 36 === 0 && x > 20 && Math.abs(T.height(x, W + 0.35) - T.baseH(x)) < 2) P.pose(x, W + 0.35, () => P.b.ball(0.13, [0, 1.86, 0], K.rouge, { detail: 0, unlit: true }));
    }
    for (const g of T.gates) if (g.s >= c && g.s < e) [-1, 1].forEach((q, i) => { // plaques : jaune quand on appuie
      const w = g.W - 0.5, f = kit.sculpt(), on = kit.glow(K.lampe), off = kit.glow(K.menthe2); f.box([g.len, 0.06, 0.22], [0, 0, w / 2 - 0.1], '#fff');
      f.box([g.len, 0.06, 0.22], [0, 0, 0.1 - w / 2], '#fff'); f.box([0.22, 0.06, w], [g.len / 2, 0, 0], '#fff'); f.box([0.22, 0.06, w], [-g.len / 2, 0, 0], '#fff');
      f.cyl(1.3, 1.3, 0.07, [0, 0, 0], '#fff', { seg: 6 }); const m = new THREE.Mesh(f.geometry(), off); ctx.one(m, g.s - g.plate, q * (w / 2 + 0.35), { y: T.baseH(g.s - g.plate) + 0.05 });
      ctx.onFrame((t, dt, { view }) => { const h = view.W.held[g.id + 'gd'[i]] || [0, 0]; m.material = h[0] || h[1] ? on : off; });
    });
    if (!c) for (const [n, s, l] of VITRINE) { const L = n === 'pelle' ? P : F; L.pose(s, l, () => (n === 'grue' ? objets.grue(L.b, 27, 26, 0.9) : n === 'silos' ? objets.silos(L.b, 3, 10) : objets[n](L.b)), n === 'pelle' ? { yaw: -0.5 } : {}); }
    for (let i = c ? 0 : 4; i * 34 < e - c; i++) { // machines sur les replats, côté montagne
      const q = Math.round(c / 7) + i * 13 + k, r = hash(q, 1), s = c + i * 34 + hash(q, 2) * 10; if (T.col !== null && s > T.col - 60 && s < T.col + 190) continue; // la vue reste ouverte au col
      if (r < 0.2) { const l = -26, x = replat(T, s, l, 3); if (x) F.pose(x, l, () => objets.grue(F.b, 24 + hash(q, 3) * 12, 26, 0.5 + hash(q, 4) * 1.6)); } else if (r < 0.36) { const l = -28, x = replat(T, s, l, 3, 14, 3); if (x) F.pose(x, l, () => objets.silos(F.b, 3, 9 + hash(q, 3) * 4)); } else if (r < 0.5) { const l = -29, x = replat(T, s, l, 5, 5, 4); if (x) F.pose(x, l, () => objets.concasseur(F.b)); } else if (r < 0.62) { const x = replat(T, s, -14, 3, 3, 1.5); if (x) P.pose(x, -14, () => objets.pelle(P.b), { yaw: hash(q, 5) * 6 }); } else if (r < 0.74) { const x = replat(T, s, -13.5, 3, 3, 1.5); if (x) P.pose(x, -13.5, () => objets.baraque(P.b), { yaw: -0.25 }); }
      for (let j = 0; j < 2; j++) { const l = -11.5 - hash(q, j, 7) * 26, x = replat(T, s + 12 + j * 9, l, 3, 5, 2); if (x && x < e) P.pose(x, l, () => (hash(q, j, 8) < 0.5 ? objets.tas(P.b, 2.6 + hash(q, j, 9) * 2.4, 2 + hash(q, j, 10) * 2.4, hash(q, j) < 0.5 ? K.pierre2 : '#7f7abf') : objets.bloctas(P.b, q + j)), { yaw: hash(q, j, 11) * 3 }); }
    }
    P.fin(); F.fin(false);
  }
  // caméra « chasse » : un marteau levé ne doit jamais boucher la vue
  const tetes = T.solids.filter((o) => o.kind === 'presse' && o.s >= s0 && o.s < s1), v = new THREE.Vector3();
  ctx.onFrame((t, dt, { cam }) => { for (const { noeud: n, hz } of tetes) if (n?.visible) { n.updateWorldMatrix(true, false); const p = n.worldToLocal(v.copy(cam.position)); n.children[0].visible = !(p.x > -6.5 && p.x < 2 && Math.abs(p.z) < hz + 1 && Math.abs(p.y) < 4); } });
  // cônes de lumière : deux aplats translucides emboîtés
  if (cones.length) { const g = kit.sculpt(); for (const r of [6.6, 4]) g.cyl(r * 1.35, 0.35, 12.2, [0, 2.75, 0], '#fff', { seg: 18, open: true, smooth: true }); const m = kit.glow('#ffcc55', { opacity: 0.11 }); m.depthWrite = false; const I = new THREE.InstancedMesh(g.geometry(), m, cones.length), M = new THREE.Matrix4(); I.frustumCulled = false; I.renderOrder = 5; ctx.scene.add(I); let vu = -1e9; ctx.onFrame((t, dt, { s }) => { if (Math.abs(s - vu) < 8) return; vu = s; let n = 0; for (const p of cones) if (p.s > s - 60 && p.s < s + 400) I.setMatrixAt(n++, M.makeTranslation(p.x, p.y, p.z)); I.count = n; I.instanceMatrix.needsUpdate = true; }); }
}
/** Un son par machine, à partir de s0. */
function sonner(L, t, s0) {
  for (const o of t.solids) if (o.s >= s0 && o.kind === 'presse') L.push({ name: 'presse', type: 'coup', s: o.s, l: o.l, range: 60, when: (T) => (levee(o.cycle, T) < 0.05 ? 1 : 0) });
  else if (o.s >= s0 && o.kind === 'barriere') L.push({ name: 'alarme', type: 'coup', s: o.s, l: o.l, range: 50, when: (T, w) => (w.at(o).vy > 0.2 ? 1 : 0) });
  for (const d of t.deco) if (d.s >= s0 && (d.k === 'tapis' || d.k === 'tranchee')) L.push({ name: 'convoyeur', type: 'boucle', s: (d.s + (d.s1 ?? d.s + d.L)) / 2, l: 0, range: 45, when: () => (d.k === 'tapis' ? 0.7 : 1) });
  for (const d of t.deco) if (d.s >= s0 && d.k === 'scie') L.push({ name: 'foret', type: 'boucle', s: d.s, l: 0, range: 45, when: () => 0.8 }); else if (d.s >= s0 && d.k === 'tir') { const u = (T, w) => depuis(w, d.id, T); L.push({ name: 'alarme', type: 'coup', s: d.s, l: -6, range: 70, when: (T, w) => (u(T, w) >= 0 && u(T, w) < 1.8 && u(T, w) % 0.6 < 0.3 ? 1 : 0) }, { name: 'roche', type: 'coup', s: d.s, l: 0, range: 70, when: (T, w) => (d.P.some((_, i) => Math.abs(u(T, w) - chute(i) - 0.06) < 0.06) ? 1 : 0) }); }
  for (const o of t.solids) if (o.s >= s0 && o.kind === 'ejecteur') L.push({ name: 'geyser', type: 'coup', s: o.s, l: o.l, range: 40, when: (T) => (mod(T + o.cycle.f, o.cycle.T) < 0.3 ? 1 : 0) });
  for (const g of t.gates) if (g.s >= s0) L.push({ name: 'cloche', type: 'coup', s: g.s, l: 0, range: 60, when: (T, w) => (w.fired[g.id] !== undefined ? 1 : 0) });
}
/* ---------------- tracé ---------------- */
const palier = (t, len, pct = 3) => t.go(len, pct, { ease: Math.min(5, len / 3) });
const rampe = (t, len, pct) => t.go(len, pct, { ease: Math.min(7, len / 3) });
const marche = (t, len = 9, pct = 72) => t.go(len, pct, { ease: 4 });
/** Tas de gravats en enfilade : une bosse de h m par élément, onde de L m. Trop vite, on décolle d'une crête à l'autre. Bidon possible dans chaque creux. */
const collines = (t, H, L, pct = 1) => { H.forEach((h, i) => { for (let x = 0.25; x < L; x += 0.5) t.go(0.5, pct + h * Math.PI / L * Math.sin(x / L * TAU) * 100, { ease: 0 }); if (i < H.length - 1) t.spot(t.s, 0); t.edel(t.s - L * 0.62, t.s - L * 0.38, 3, { arc: 0.8 }); }); return t; };
const descente = (t, len, pct) => t.go(len, -pct, { ease: 9 });

export default {
  id: 'carriere', name: 'Carrière de Minuit', cat: '1re catégorie', alt: 610,
  devise: 'Ici, la montagne travaille de nuit.',
  piege: 'Les machines : presses, tapis et monte-charges tournent en cadence, elles ne t’attendent pas.',
  conseils: ['Zone au sol rouge : la presse tombe dans moins d\'une seconde. Verte : passe.', 'Chevrons ocre, le tapis te retient : prends ton élan avant, pas dessus.', 'Au monte-charge, arrête-toi contre la barrière : il part tout seul.'],
  g: 11, terrain: { seed: 23, W: 5.25, edgeFns: { crete: () => 0 } }, looks,
  pal: {
    sky: ['#15124a', '#3b3490', '#a06cb0'], cloud: '#6f61b6', cloudAmt: 0.42, sun: '#fff1cc', halo: '#9a8fe6', sunAz: -48, sunEl: 13.5, sunSize: 0.115, stars: 0.6,
    fog: '#5b4b9c', fogD: 0.00062, shade: '#7d76c4', light: '#eef0ff',
    ground: '#6a69b0', ground2: '#7473ba', rock: '#4c4a92', rock2: '#57559f', rockAt: 0.3, track: '#a9a8d8', track2: '#9492c6', edge: '#fbe3ad', ruts: 1,
    a: '#5fdcb8', b: '#f0a03a', c: '#a87fae', far: '#4f4795', far2: '#6258ab', cap: '#8b83cc', capAt: 520, pole: '#ff4d3a', pole2: '#ffe9c0', dust: '#cbbce8',
  },
  ui: { fond: '#1f1b55', encre: '#ffe9b4', accent: '#f6b32c' },
  far: { near: 140, fn(x, z, dz, { ry, noise2, smooth, lerp }) { // blocs de carrière au loin, fond de fouille côté vallée, puis plaine habitée sous le col
    const a = Math.abs(dz), P = 54, i = Math.floor(x / 440), j = Math.floor(z / 330), g = hash(i, j, 5) < 0.4 ? 1 : 0, v = smooth(VUE.x - 420, VUE.x - 80, x), B = P * Math.floor((ry - 84) / P);
    if (dz > 0) return B + P * (Math.floor(a / 900) - 1 + g);
    const y = B + P * (Math.min(3, Math.floor(Math.max(0, a - 330) / 560)) + g); return v > 0 ? lerp(y, VUE.y - 160 + (a > 2050 ? 120 + noise2(x / 900, z / 700, 5) * 95 : 0), v) : y; } },
  vue: { s: 18, l: 0, yaw: 56, h: 6.5, d: 30, up: 6.5, look: 12 },
  musique: { bpm: 155, gamme: 'dorien', base: 'D', humeur: 'machine lourde, enclume et kick saturé' },
  sons: [],                                           // rempli par build : une entrée par machine
  phares: { color: '#ffe2a0', power: 15, dist: 60, angle: 0.5 },
  shader: { color: `
    float al=abs(l); c=mix(c,c*vec3(.84,.84,.9),step(.55,fract(vWY*.17+n1*.5))*rk*(1.-tr));
    float sg=step(.5,vP.x)-step(.5,vP.y);
    if(abs(sg)>.5){ float w=abs(al-2.62); vec3 k=sg>0.?cA:cB; c=mix(vec3(.045,.036,.12),k,step(.5,fract((q.x+sg*w*1.15-uT*(sg>0.?7.:-5.))/3.4))); c=mix(c,vec3(.02,.016,.07),step(2.3,w)); }
    float dm=abs(N.x)>abs(N.z)?l:q.x; c=mix(c,c*.86,step(.88,fract(dm*.8))*rk*(1.-tr)*step(vFogDepth,75.));
    float hr=length(vec2(abs(mod(q.x,56.)-28.),l+2.2))+(n2-.5)*.6,h1=step(hr,8.),h2=step(hr,4.9),pi=tr*(1.-abs(sg));
    c*=mix(vec3(1.),vec3(1.,.74,.3),h1*pi); totalEmissiveRadiance+=mix(vec3(.17,.08,.055),c*vec3(1.,.72,.4),pi)*(h1*.5+h2*.75);` },
  weather: { n: 170, color: '#ffe2a6', size: 0.05, fall: 0.22, sway: 1.3, wind: [-0.5, 0.25] },
  scene(ctx) {
    const { THREE, kit, terrain: T, stage, scene } = ctx, lune = stage.sunDir.clone(), e = 48 * Math.PI / 180, z = 28 * Math.PI / 180;
    stage.sunDir = new THREE.Vector3(Math.cos(e) * Math.cos(z), Math.sin(e), Math.cos(e) * Math.sin(z)); // triche d'affiche : la clarté tombe de plus haut que le disque
    { const c = [[0.3, 0.34, 0.2], [-0.42, 0.1, 0.26], [0.12, -0.42, 0.16], [0.56, -0.16, 0.12], [-0.12, 0.62, 0.11], [-0.5, -0.46, 0.1]], m = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: '#f1dcae', fog: false, depthWrite: false }), c.length), M = new THREE.Matrix4(), R = 3800 * Math.tan(0.115); c.forEach(([x, y, r], i) => m.setMatrixAt(i, M.makeScale(r * R, r * R, 1).setPosition(x * R, y * R, 0))); m.frustumCulled = false; m.renderOrder = -9; scene.add(m); ctx.onFrame((t, dt, { cam }) => { m.position.copy(cam.position).addScaledVector(lune, 3800); m.lookAt(cam.position); }); }
    // la vallée éclairée, vue de la crête
    const N = 700, p = new Float32Array(N * 3), q = new Float32Array(N * 3), C = new THREE.Color(), xc = T.at(T.CX, T.col), zc = T.at(T.CZ, T.col), V = ['#ffd98a', '#ffb347', '#fff0c8', '#7fe3c4', '#ff8a5c'];
    for (let i = 0; i < N; i++) { const v = i % 9, a = 500 + hash(v, 31) * 1500, b = -760 - hash(v, 32) * 1100, r = 40 + 210 * hash(i, 33) ** 1.6, w = hash(i, 34) * TAU, rue = i % 3 === 0; p[i * 3] = xc + a - 300 + (rue ? (hash(i, 35) - 0.5) * 900 : Math.cos(w) * r); p[i * 3 + 1] = T.baseH(T.col) - 154; p[i * 3 + 2] = zc + b + (rue ? (hash(i, 35) - 0.5) * 260 * (v % 2 ? 1 : -1) : Math.sin(w) * r * 0.6); C.set(V[Math.floor(hash(i, 36) ** 1.6 * V.length)]); C.toArray(q, i * 3); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(p, 3)); G.setAttribute('color', new THREE.BufferAttribute(q, 3));
    const L = new THREE.Points(G, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, fog: false })); scene.add(L);
    // lac sous la lune, en aplats
    { const b = kit.sculpt(), y = T.baseH(T.col) - 155, e = (r, k, u, w, c, d) => b.geo(new THREE.CircleGeometry(1, 26), [xc + Math.cos(-0.84) * r + u, y + d, zc + Math.sin(-0.84) * r + w], c, { rot: [-Math.PI / 2, 0, 0], scale: [k, k * 0.42, 1], unlit: true }); e(2180, 640, 0, 0, '#7d75c9', 0); e(2330, 380, 330, 60, '#7d75c9', 0.3); for (let i = 0; i < 6; i++) e(1950 + i * 95, 110 - i * 8, i % 2 ? 34 : -28, 0, '#ffeec4', 1 + i * 0.3); scene.add(new THREE.Mesh(b.geometry(), kit.glow('#fff', { vertex: true, fog: false }))); }
    // panneau de col
    const tx = kit.canvasTex(640, 300, (g, w, h) => { g.fillStyle = '#ffebc2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2c2560'; g.lineWidth = 10; g.strokeRect(16, 16, w - 32, h - 32); g.fillStyle = '#2c2560'; g.textAlign = 'center'; g.font = '400 74px Staatliches, "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('Carrière de Minuit', w / 2, 118); g.font = '700 84px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(Math.round(610 + T.baseH(T.col)).toLocaleString('fr-FR') + ' m', w / 2, 206); g.font = '600 38px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillStyle = '#c4432f'; g.fillText('1re catégorie', w / 2, 256); });
    const b = kit.sculpt(); b.both((k) => b.box([0.2, 3.9, 0.2], [k * 1.9, 1.95, -0.1], K.prune)); b.box([4.7, 2.3, 0.12], [0, 2.75, 0], K.prune);
    b.box([4.4, 0.12, 0.5], [0, 4.15, 0.2], K.ocre); b.box([4.0, 0.06, 0.3], [0, 4.07, 0.25], K.lampe, { unlit: true });
    const S = new THREE.Group(), f = new THREE.Mesh(new THREE.PlaneGeometry(4.48, 2.1), new THREE.MeshBasicMaterial({ map: tx })); f.position.set(0, 2.75, 0.075); S.add(monter(kit, b), f);
    ctx.one(S, T.col + 11, -T.halfW(T.col) - 1.7, { yaw: -0.4 });
  },
  decorate: decorer,
  build(t) {
    this.sons.length = 0; gradins(t); let a; const spot = (d = 8, l = 0) => t.spot(t.s - d, l);
    // 1. Premières marches, première presse, d'un seul côté
    t.mark('Le Pont-bascule'); palier(t, 32); t.trigger({ id: 'pesee', s0: 38, s1: 47, y1: 3 });
    t.solid({ kind: 'bascule', s: 42, dy: -0.08, hx: 4.6, hy: 0.2, hz: 3.6, pitch: Math.atan(0.03), move: (T, o, w) => { const u = depuis(w, 'pesee', T); o.y -= 0.1 * (u < 0 ? 0 : smooth(0, 0.2, u)); } });
    spot(2);
    rampe(t, 24, 36); t.step(0.2).bend(-12, 60); palier(t, 32); spot(16); rampe(t, 26, 42);
    a = t.s; palier(t, 52); t.spot(a + 6, -1.5); presse(t, a + 30, { cote: 1, T: 5 }); gravier(t, a + 16, a + 42, { l1: 0 }); t.edel(a + 20, a + 40, 6, { l: 2.7 }); spot(5);
    rampe(t, 28, 46); palier(t, 32); spot(12); tourniquet(t, t.s - 18.5); rampe(t, 24, 52); palier(t, 30); spot(12); ejecteurs(t, t.s - 9); collines(t, [2.4, 3.2], 28); palier(t, 6);
    voie(t, 48, 292, [84, 150, 238]);
    // 2. Des marches de plus en plus hautes : l'élan se garde ou se perd
    t.mark("L'Escalier du Géant"); for (let i = 0; i < 2; i++) { rampe(t, 21, 55); t.step(0.3); if (i === 1) t.bend(-10, 60); palier(t, 26); spot(12, i - 1); if (i === 1) ejecteurs(t, t.s - 10, { f: 1 }); }
    a = t.s; rampe(t, 40, 41); tir(t, 'tir1', a - 8, a + 24, [[0, -2.9], [6.5, 2.7], [13, -1.2]]); palier(t, 10); spot(5); collines(t, [3.4, 4], 30); palier(t, 8);
    for (let i = 0; i < 3; i++) { marche(t); a = t.s; palier(t, 18); t.edel(a + 2, a + 9, 3, { arc: 1 }); t.spot(a + 13, 0); } a = t.s; t.bend(-8, 60); descente(t, 66, 30); t.spot(a + 30, 0).edel(a + 12, a + 58, 6); t.flat(8); spot(3); rampe(t, 24, 58); // la fosse : rampe de mine
    palier(t, 22); spot(9); ejecteurs(t, t.s - 7, { f: 2 });
    // 3. Vague de presses pleines, slalom entre demi-presses, mur gardé
    t.mark('Les Presses'); a = t.s; palier(t, 66, -4); vague(t, [a + 18, a + 34, a + 50], { T: 6.2, bas: 0.35, v: 11 }); t.edel(a + 22, a + 46, 6); t.spot(a + 26, 0).spot(a + 60, 0); rampe(t, 28, 48);
    a = t.s; t.bend(20, 80).go(84, 13);
    for (let i = 0; i < 5; i++) { presse(t, a + 21 + i * 13, { cote: i % 2 ? -1 : 1, T: 4, f: i % 2 ? 2 : 0 }); t.edel(a + 20 + i * 13, a + 22 + i * 13, 2, { l: i % 2 ? -2.7 : 2.7 }); } t.spot(a + 7, 0).spot(a + 40.5, 0).spot(a + 81, 0);
    rampe(t, 18, 60); a = t.s; palier(t, 36); presse(t, a + 14, { T: 6.4, bas: 0.35 }); spot(); rampe(t, 28, 47); palier(t, 24); spot(8); scie(t, t.s - 4, { T: 7 });
    a = t.s; t.bend(-8, 80); descente(t, 82, 18); gravier(t, a + 24, a + 80, { l0: 0 }); presse(t, a + 36, { cote: -1, T: 4.6 }); presse(t, a + 58, { cote: 1, T: 4.6, f: 2.3 }); t.edel(a + 14, a + 80, 7, { l: 2.4, l2: -2.4 }); t.spot(a + 5, 0).spot(a + 47, 0).spot(a + 80, 0); // descente gardée
    // 4. Tapis porteurs, tapis contraires, tranchée du concasseur
    t.mark('Les Tapis'); a = t.s; t.go(38, 6); tapis(t, a, a + 36, 1, { l0: -1.3 }); t.spot(a + 18, 0); t.ramp(9, 1.3, { l0: -1.3 }); t.go(9, 4); a = t.s; t.gap(7).flat(7); palier(t, 30);
    t.solid({ kind: 'pont', s: a + 3.5, l: -3.3, dy: -0.2, hx: 4.6, hy: 0.22, hz: 1.7 }); t.deco.push({ k: 'tranchee', s: a, L: 7 }); t.edel(a - 3, a + 14, 6, { l: 1.8, arc: 2.2 }); spot(24); spot(6);
    rampe(t, 24, 50); a = t.s; t.bend(-8, 60).go(44, 14); tapis(t, a + 2, a + 42, -1); t.spot(a + 20, 0); palier(t, 20); spot();
    a = t.s; t.go(78, 26);
    for (let i = 0; i < 3; i++) { const s = a + 4 + i * 25, g = i % 2 ? 1 : -1; tapis(t, s, s + 22, 1, g < 0 ? { l1: 0 } : { l0: 0 }); tapis(t, s, s + 22, -1, g < 0 ? { l0: 0 } : { l1: 0 }); blocs(t, s, s + 22, { l: -g * 2.7, n: 1, f: i * 9 }); t.edel(s + 4, s + 18, 3, { l: g * 2.7 }); } t.spot(a + 28, 0);
    palier(t, 22); spot(12); scie(t, t.s - 6, { f: 2 }); a = t.s; palier(t, 16); tapis(t, a + 1, a + 15, -1); rampe(t, 16, 62); palier(t, 14); spot(4); collines(t, [3.4, 4.2, 5], 34); palier(t, 6);
    // 5. Porte à deux, grand monte-charge, trou de mine et premier boulet
    t.mark('Le Contrepoids'); rampe(t, 28, 43); palier(t, 10, 0); spot(4); t.edges(null, 'rail'); t.flat(28); a = t.s; t.gate(a - 1); t.spot(a - 7, 2.2);
    t.solid({ kind: 'borne', s: a - 22, dy: 0.6, hx: 0.45, hy: 0.7, hz: 0.45 }); t.flat(6); monteCharge(t, 12, 'grand'); t.edges(null, 'vide');
    palier(t, 24); spot(12); tourniquet(t, t.s - 6.5, { f: 1 }); a = t.s; descente(t, 46, 32); t.spot(a + 24, 0).edel(a + 8, a + 36, 4); a = t.s; palier(t, 20, 0); boulet(t, a + 9, { A: 0.42 }); t.edel(a - 6, a + 14, 5); spot(3); rampe(t, 34, 54); palier(t, 24); spot(10);
    // 6. Piste étroite, wagonnets qui redescendent, boulets à contretemps
    t.mark('La Ligne des Bennes'); t.width(4.7).bend(-16, 90); a = t.s; rampe(t, 66, 38); bennes(t, a + 6, a + 68); t.edel(a + 12, a + 54, 8, { l: 2.7 }); t.spot(a + 34, -2); palier(t, 30);
    boulet(t, a + 82, { l: 3, A: 0.35, T: 4.6 }); spot(5);
    rampe(t, 32, 46); const v0 = a = t.s; palier(t, 36, -7); t.spot(a + 3, 0); boulet(t, a + 12, { l: -2.4, A: 0.32 }); boulet(t, a + 23, { l: 2.4, A: 0.32, f: 2.5 }); t.edel(a + 8, a + 27, 4); spot(5);
    t.bend(14, 80); a = t.s; rampe(t, 50, 40); bennes(t, a + 4, a + 52, { l: -2.7, n: 2 }); t.edel(a + 10, a + 42, 6, { l: -2.7 }); palier(t, 16); t.width(5.25); spot(8); voie(t, v0 + 2, t.s, [v0 + 28, v0 + 94]);
    a = t.s; t.bend(8, 70); descente(t, 74, 22); t.spot(a + 36, 0).edel(a + 14, a + 66, 6); a = t.s; t.go(9, 20, { ease: 5 }).go(24, -26, { ease: 1.5 }).flat(9); t.edel(a + 6, a + 22, 5, { arc: 2.2 }); spot(5); // saut en sortie
    // 7. Gravier meuble, rouleaux, balance à deux plateaux
    t.mark('La Trémie'); a = t.s; rampe(t, 42, 32); gravier(t, a, a + 44); palier(t, 8); spot(4); collines(t, [3, 3.8, 3], 27); palier(t, 20); spot(12); tourniquet(t, t.s - 5.5, { w: 1, f: 2 }); a = t.s; t.go(36, 9); rouleaux(t, a + 10, 6); spot(3);
    rampe(t, 24, 53); palier(t, 14, 0); spot(6); t.edges(null, 'rail'); t.flat(14); a = t.s; t.solid({ kind: 'borne', s: a - 5, dy: 0.6, hx: 0.45, hy: 0.7, hz: 0.45 }); balance(t, 9);
    t.edel(a + 2, a + 9, 2, { l: 2.6 }).edel(a + 2, a + 9, 2, { l: -2.6 }); t.edges(null, 'vide'); palier(t, 28); spot(10); scie(t, t.s - 16, { T: 5, f: 1 });
    a = t.s; descente(t, 58, 31); t.spot(a + 28, 0).edel(a + 10, a + 48, 5); a = t.s; t.flat(6).go(36, 21); tapis(t, a + 8, a + 40, -1); t.spot(a + 25, 0); palier(t, 22); spot(8); tir(t, 'tir2', a + 12, a + 46, [[0, 2.8], [5.5, -2.6]]); rampe(t, 23, 59); palier(t, 24); spot(10); ejecteurs(t, t.s - 7, { T: 3.8 });
    // 8. Cinq marches presque verticales, chacune gardée, puis la crête
    t.mark('La Crête de Minuit'); t.bend(-10, 90);
    for (let i = 0; i < 5; i++) { marche(t, 9, 74); a = t.s; palier(t, 26); if (i === 0) scie(t, a + 13, { T: 5.2 }); if (i === 1) tapis(t, a + 13, a + 25, -1); if (i === 2) presse(t, a + 13, { T: 4 }); if (i === 3) gravier(t, a + 8, a + 25); if (i === 4) boulet(t, a + 12, { l: 1, A: 0.4 }); t.edel(a + 3, a + 9, 2, { arc: 0.6, l: -1 }); t.spot(a + 20, 0); if (i === 2) { collines(t, [3, 3], 28); palier(t, 6); } }
    sonner(this.sons, t, 0); t.edges('crete', null); rampe(t, 30, 55); t.edges(null, 'crete'); t.summit(); VUE.x = t.CX[t.n - 1]; VUE.y = t.y; t.flat(78);
  },
  endless(t, k, r) { // La Chaîne : la même ligne de production, toujours plus serrée
    const T = Math.max(2.7, 4.3 - k * 0.2), n = Math.min(7, 2 + k), pas = Math.max(11.5, 15 - k * 0.5), cote = () => (r() < 0.5 ? -1 : 1), s0 = t.s; let a, c = cote(); if (k === 1) t.mark('La Chaîne');
    rampe(t, 22, Math.min(58, 42 + k * 2.5)); a = t.s; palier(t, 22 + n * pas, 4); vague(t, Array.from({ length: n }, (_, i) => a + 16 + i * pas), { T, f: r() * T });
    t.edel(a + 16, a + 16 + n * pas, 6); t.spot(a + 9, 0).spot(t.s - 4, 0);
    a = t.s; t.go(56, 14 + Math.min(12, k * 1.5));
    for (let i = 0; i < 2; i++, c = -c) { const s = a + 3 + i * 27; tapis(t, s, s + 24, 1, c < 0 ? { l1: 0 } : { l0: 0 }); tapis(t, s, s + 24, -1, c < 0 ? { l0: 0 } : { l1: 0 }); blocs(t, s, s + 24, { l: -c * 2.7, n: k > 3 ? 2 : 1, f: r() * 20 }); t.edel(s + 5, s + 19, 3, { l: c * 2.7 }); }
    palier(t, 16); t.spot(t.s - 6, 0); marche(t, 9, Math.min(74, 58 + k * 4)); palier(t, 12); a = t.s; descente(t, 48 + Math.min(20, k * 3), 26); t.spot(a + 26, 0); a = t.s; palier(t, 22 + 4 * pas, 0);
    if (k > 1) tapis(t, a + 6, a + 12 + 4 * pas, k % 2 ? 1 : -1); for (let i = 0; i < 4; i++) presse(t, a + 12 + i * pas, { cote: i % 2 ? -c : c, T, f: i % 2 ? T / 2 : 0 });
    t.spot(a + 4, 0).spot(t.s - 3, 0);
    rampe(t, 24, Math.min(58, 46 + k * 2)); a = t.s; palier(t, 30); boulet(t, a + 13, { l: cote() * 1.6, A: 0.36, T: Math.max(3.8, 5 - k * 0.2) }); t.spot(t.s - 6, 0); collines(t, [3, Math.min(4.6, 3.2 + k * 0.2)], 30);
    if (k % 2) { a = t.s; rampe(t, 34, 30); gravier(t, a, a + 34); } else { a = t.s; t.go(30, 10); rouleaux(t, a + 9, 5); } palier(t, 30, -6); t.spot(t.s - 8, 0);
    const w = t.s - 18, q = (k - 1) % 3, f = k * 1.7; if (q === 0) tourniquet(t, w, { w: Math.min(1.4, 0.9 + k * 0.05), f }); else if (q === 1) scie(t, w, { T: Math.max(4, 5.4 - k * 0.15), f }); else ejecteurs(t, w, { T: Math.max(3.2, 4.4 - k * 0.1), f });
    if (k > 1) tir(t, 'tirC' + k, t.s - 68, t.s - 34, [[0, k % 2 ? 2.8 : -2.8]]); sonner(this.sons, t, s0);
  },
};
