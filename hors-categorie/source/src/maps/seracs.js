// Glacier des Séracs — hors catégorie. Ici la pente n'est pas le problème : c'est l'adhérence.
import { clamp, lerp, smooth, hash, noise2 } from '../core/math.js';

const NEIGE = 0.8, GLACE = 0.4, POLIE = 0.12;   // adhérences
const LARGE = 5.25, TAU = Math.PI * 2;

/* ============================ briques du parcours ============================ */
/** Glace : f(s,l) = distance signée au bord de la plaque (m, > 0 dedans). La physique suit par tranches de 1 m, le peintre dessine la même forme. */
function glace(t, s0, s1, mu, f) {
  t.gl.glace.push({ s0, s1, f });
  for (let s = s0; s < s1 - 0.01; s++) {
    let a = null; const pose = (l1) => { t.surface(s, s + 1, { mu, roll: 0.004, l0: a, l1, name: 'glace', dust: '#c9f7ec' }); a = null; };
    for (let l = -7; l <= 7; l += 0.25) { const on = f(s + 0.5, l) > 0; if (on && a === null) a = l; else if (!on && a !== null) pose(l); } if (a !== null) pose(99);
  }
}
const bord = (s, l) => noise2(s * 0.42, l * 0.42, 17) * 0.45;                     // lisière irrégulière
const lac = (s, l, a, b) => (x, z) => (1 - Math.hypot((x - s) / a, (z - l) / b)) * Math.min(a, b) + bord(x, z);
const bande = (s, len, biais = 0) => (x, z) => (len / 2 - Math.abs(x - s - z * biais)) / Math.hypot(1, biais) + bord(x, z) * 0.6;
/** Damier biaisé : cases de a × b m, glace une case sur deux. */
const damier = (s0, a, b, biais, dl = 0) => (x, z) => { const u = (x - s0 - z * biais) / a, v = (z + dl) / b + 0.5, i = Math.floor(u), j = Math.floor(v); const m = Math.min(u - i, i + 1 - u) * a, n = Math.min(v - j, j + 1 - v) * b, d = Math.min(m, n); return ((i + j) & 1 ? -d : d) - 0.12; };

/** Crevasse franche de `len` m à partir de s. */
function crevasse(t, len, { s = t.s, prof = 34 } = {}) { t.gap(len, { s, depth: prof }); t.gl.crev.push({ s0: s, s1: s + len }); return s; }
/** Tremplin de neige au ras de la crevasse, entre l0 et l1, marqué de chevrons orange. */
function tremplin(t, s, len, h, l0 = -99, l1 = 99) { t.ramp(len, h, { s, l0, l1 }); t.gl.trempl.push({ s0: s, s1: s + len, l0: Math.max(l0, -LARGE), l1: Math.min(l1, LARGE) }); }
/** Puits ovale (demi-axes a × b) dans la glace. */
function puits(t, s, l, a, b) { t.gl.puits.push({ s, l, a, b }); t.add(s - a, s + a, (x, z) => (Math.hypot((x - s) / a, (z - l) / b) < 1 ? -34 : 0)); }
/** Pont de neige sur [s0, s1] entre l0 et l1 ; cède `tient` s après l'entrée du premier véhicule. */
function pont(t, s0, s1, l0, l1, { tient = 0.95 } = {}) {
  const a = s0 - 0.8, b = s1 + 0.8, ya = t.baseH(a), yb = t.baseH(b), pitch = Math.atan2(yb - ya, b - a), hy = 0.45, id = t.id('pont'), s = (a + b) / 2, l = (l0 + l1) / 2, y = (ya + yb) / 2 + 0.05 - hy / Math.cos(pitch);
  t.trigger({ id, s0: a - 0.4, s1: s0 + 1.6, l0: l0 - 0.3, l1: l1 + 0.3, y0: -3, y1: 6 });
  t.solid({ id: id + 'x', kind: 'pont', s, y, l, hx: Math.hypot(yb - ya, b - a) / 2, hy, hz: (l1 - l0) / 2, pitch, mu: NEIGE, crr: 0.02, range: [s0 - 4, s1 + 4], move: (T, o, w) => { const u = w.since(id); if (u < 0) return; const v = u - tient; if (v < 0) { o.y -= 0.012 * (1 - Math.cos(u * 24)) * smooth(0, tient, u); return; } o.y -= 5.2 * v * v; o.pitch += v * v * 0.8; o.roll = v * v * 0.5 * Math.sign(l || 1); if (v > 2) o.off = true; } });
  t.gl.fx.push({ id, at: 0.05, k: 'fissure', s, l, y: y + hy }, { id, at: tient, k: 'pont', s, l, y: y + hy });
  return id;
}
/** Tour de glace côté montagne qui bascule en travers : la flèche se brise au sol et libère la piste, le socle reste à gauche. */
function tour(t, s, { avant = 27, h = 8.4, socle = 3.2, retard = 1.15, hx = 1.5, hz = 1.35 } = {}) {
  const W = t.halfW(s) || LARGE, id = t.id('tour'), lp = -(W + 0.9), y0 = t.baseH(s) - 0.25, K = 1.75, chute = retard + Math.sqrt((Math.PI / 2 - 0.1) / K);
  const angle = (u) => { if (u < 0) return 0.05; const v = u - retard; return v < 0 ? 0.05 + 0.05 * smooth(0, retard, u) + 0.012 * Math.sin(u * 46) : Math.min(Math.PI / 2, 0.1 + K * v * v); };
  t.trigger({ id, s0: s - avant, s1: s - avant + 3 });
  for (const [k, c, q] of [['b', socle / 2, socle / 2], ['f', (socle + h) / 2, (h - socle) / 2]]) t.solid({ id: id + k, kind: k === 'b' ? 'socle' : 'fleche', s, y: y0 + c, l: lp - hz, hx: k === 'b' ? hx : hx * 0.86, hy: q, hz: k === 'b' ? hz : hz * 0.86, mu: 0.35, crush: true, range: [s - 5, s + 5], move: (T, o, w) => {
    const u = w.since(id), a = angle(u); o.roll = a; o.y = y0 + c * Math.cos(a) + hz * Math.sin(a); o.l = lp + c * Math.sin(a) - hz * Math.cos(a); if (k === 'f' && u > chute + 0.45) o.off = true;
  } });
  t.gl.tours.push({ id, s, l: lp, y: y0, h, chute });
  t.gl.fx.push({ id, at: 0.02, k: 'craque', s, l: lp, y: y0 + h * 0.8 }, { id, at: retard * 0.6, k: 'craque', s, l: lp, y: y0 + h }, { id, at: chute, k: 'impact', s, l: -1, y: y0, h }, { id, at: chute + 0.45, k: 'eclats', s, l: 0, y: y0, h });
  return id;
}
/** Stalactites sous un surplomb : trois pointes en quinconce tremblent, se décrochent, se plantent, puis éclatent. */
function stalactites(t, s, { L = [-2.7, 2.3, -0.9], avant = 27, retard = 1 } = {}) {
  const hy = 1.25; t.gl.surplombs.push({ s: s + 5, W: t.halfW(s) || LARGE });
  L.forEach((l, i) => {
    const x = s + i * 5, id = t.id('stal'), sol = t.baseH(x), y = sol + 3.7 + hy, pose = sol + hy - 0.25, touche = retard + Math.sqrt((y - pose) / 6);
    t.trigger({ id, s0: x - avant, s1: x - avant + 3 });
    t.solid({ id: id + 'x', kind: 'stalactite', s: x, y, l, hx: 0.42, hy, hz: 0.42, mu: 0.3, crush: true, range: [x - 4, x + 4], move: (T, o, w) => { const u = w.since(id); if (u < 0) return; const v = u - retard; if (v < 0) { o.roll = 0.05 * Math.sin(u * 38) * smooth(0, retard, u); return; } o.y = Math.max(pose, y - 6 * v * v); if (u > touche + 0.6) o.off = true; } });
    t.gl.cibles.push({ s: x, l }); t.gl.fx.push({ id, at: 0.03, k: 'craque', s: x, l: l - 1, y: y + 1 }, { id, at: touche, k: 'plante', s: x, l, y: sol }, { id, at: touche + 0.6, k: 'plante', s: x, l, y: sol + 0.8 });
  });
}
/** Boule de neige qui dévale de s1 à s0 et grossit en trois tailles ; elle change de file à chaque passage. */
const TAILLES = [0.7, 1, 1.35];
const boule = (b, T) => { const n = Math.floor((T + b.ph) / b.per), u = T + b.ph - n * b.per, s = b.s1 - b.v * u, k = Math.min(2, Math.floor((b.s1 - s) / (b.s1 - b.s0) * 3)); return { u, s, k, l: (n % 2 ? 1 : -1) * b.l + 0.5 * Math.sin(u * 1.1), off: s < b.s0 }; };
function boules(t, s0, s1, { v = 7, per = 0, ph = 0, l = 2.4 } = {}) {
  const b = { s0, s1, v, l, ph, per: per || (s1 - s0) / v + 1.2 }; t.gl.boules.push(b);
  TAILLES.forEach((R, k) => t.solid({ type: 'ball', kind: 'boule', r: R, s: s1, l, dy: R, mu: 0.4, range: [s0 - 2, s1 + 2], move: (T, o, w) => { const q = boule(b, T); if (q.off || q.k !== k) { o.off = true; return; } o.s = q.s; o.l = q.l; o.y = w.terrain.height(q.s, q.l) + R * 0.98; o.spin = v * q.u / R; } }));
}
/** Bloc de glace qui glisse d'un bord à l'autre dans sa rainure. */
function glisseur(t, s, { A = 3.1, per = 6, ph = 0 } = {}) {
  const pitch = Math.atan(t.slope(s, 2)); t.gl.rainures.push({ s, A: A + 1.2 });
  t.solid({ kind: 'glisseur', s, dy: 0.85, l: 0, hx: 1.2, hy: 0.85, hz: 1.2, pitch, mu: 0.3, range: [s - 4, s + 4], move: (T, o) => { o.l = A * Math.sin((T + ph) / per * TAU); } });
}
/** Congère molle : on la défonce en y laissant de la vitesse ; le premier ouvre la trace. */
function congere(t, s, l, { a = 1.9, b = 2, drag = 2.6 } = {}) {
  const id = t.id('cong'); t.trigger({ id, s0: s - 0.9, s1: s + 1.2, l0: l - b, l1: l + b, y0: -3, y1: 2.2 }); t.gl.congeres.push({ id, s, l, a, b }); t.gl.fx.push({ id, at: 0.01, k: 'poudre', s, l, y: t.baseH(s) + 0.6 });
  t.hazard({ kind: 'congere', s0: s - a - 1.2, s1: s + a + 1.2, drag, depth: (T, x, y, z, w) => (w.since(id) > 0.45 || y > w.terrain.height(x, z) + 2 ? 0 : 1.3 - Math.hypot((x - s) / (a + 1), (z - l) / b) * 1.3) });
}
/** Intensité 0..1 d'une rafale à l'instant T ; `souffle(v, T + 0.9)` annonce la suivante. */
const souffle = (v, T) => { const u = (T + v.ph) % v.per; return smooth(0, 0.45, u) * smooth(v.on + 0.5, v.on, u); };
function rafales(t, s0, s1, { amp = 3.4, dir = 1, per = 5, on = 1.9, ph = 0 } = {}) { const v = { s0, s1, amp, dir, per, on, ph }; t.gl.vents.push(v); t.field({ s0, s1, f: (T, s, y, l, out) => { const k = souffle(v, T) * smooth(s0, s0 + 8, s) * smooth(s1, s1 - 8, s); out.z = dir * amp * k; out.x = -0.25 * amp * k; } }); }

/** Suite de n collines d'onde w, montées à +p %, descentes à −p % (base = pente moyenne) : on décolle des crêtes si on va trop vite. */
function dunes(t, n, w, p, base = 0) { const a = t.s; for (let i = 0; i < n; i++) { t.go(w / 2, base + p, { ease: w * 0.32 }).go(w / 2, base - p, { ease: w * 0.32 }); t.edel(a + (i + 0.58) * w, 0, 1, { dy: 1.7 }); } return a; }
/** Porte à deux ; en solo, le milieu exact (entre les plaques) ouvre aussi. */
function porte(t, s) { t.gate(s); const g = t.gates.at(-1); t.trigger({ id: g.id + 'm', s0: s - g.plate - g.len / 2, s1: s - g.plate + g.len / 2, l0: -0.31, l1: 0.31, on: (w) => { if (!w.coop) w.fire(g.id); } }); }

/* ---- avalanche : le front ne dépend que des instants où les repères ont été franchis ; il se cale sur l'allure du meneur ---- */
const AV = { V: 13, max: 16, lag: 10 };
function front(w, A) { // {f: abscisse du front, age: s depuis l'arrivée au bout}
  let f = -1e9, age = -1; const duo = w.coop ? 16 : 0, L = AV.lag + duo;
  A.c.forEach((c, i) => {
    const u = w.since(A.id + i); if (u < 0) return; const p = i ? w.since(A.id + (i - 1)) : -1, V = p > u ? clamp(0.9 * (c - A.c[i - 1]) / (p - u), AV.V, AV.max) : AV.V;
    const y = i ? c - L - 26 * Math.exp(-u / 0.9) + V * u : c - 46 - duo + V * (u - 1.1 * (1 - Math.exp(-u / 1.1))); if (y > f) f = y; age = Math.max(age, u - (A.fin - c + (i ? L : 46 + duo)) / V - (i ? 0 : 1.1));
  });
  return { f: Math.min(f, A.fin), age: f >= A.fin ? Math.max(0, age) : -1 };
}
const biaisAv = (l) => -0.35 * (l + LARGE);   // le front est en biais : la file de droite gagne quelques mètres

/* ---- bords : névé doux, terrasses de séracs, balcon taillé dans la glace ---- */
const BORDS = {
  neve: (d, s) => 0.55 * Math.min(d, 3) + 0.11 * clamp(d - 3, 0, 24) + noise2(s * 0.03, d * 0.05, 21) * Math.min(d, 24) * 0.12 - 0.0011 * Math.max(d - 30, 0) ** 2,
  serac: (d, s) => { const q = d / 6.5 + noise2(s * 0.06, d * 0.05, 8) * 0.8, i = Math.floor(q); return 2.3 * Math.max(0, i + smooth(0, 0.28, q - i)) * clamp(1.25 - d * 0.012, 0, 1) - 0.0009 * Math.max(d - 40, 0) ** 2; },
  terrasse: (d, s) => 0.02 * Math.min(d, 9) - 1.5 * clamp(d - 9, 0, 14) - 0.6 * Math.max(d - 23, 0) - Math.max(0, noise2(s * 0.06, d * 0.08, 9)) * clamp(d - 9, 0, 14) * 0.35,
  balcon: (d, s) => 1.7 * Math.min(d, 3.4) + 0.05 * clamp(d - 3.4, 0, 20) + noise2(s * 0.05, d * 0.09, 6) * Math.min(d, 9) * 0.16 - 0.0016 * Math.max(d - 24, 0) ** 2,
};
/* ============================ visuels ============================ */
const C = { neige: '#fff1ee', menthe: '#a9f0e0', eau: '#62b9dc', nuit: '#1c2c8c', orange: '#ff5b36', jaune: '#ffc64a', bois: '#a34f35' };
const FANIONS = [C.orange, C.jaune, C.menthe, '#2f4fc0', C.neige];
/** Bloc irrégulier : base polygonale, sommet penché et cassé en biais, bandes de couleur ; `cape` = épaisseur de neige, `pointe` = finit en flèche. */
function bloc(b, x, z, r, h, seed, { cols, cape = 0, pointe = 0.66, penche = 0.22, biais = 0.8 }) {
  const n = 5 + (seed % 3), H = (k, i = 0) => hash(seed, i, k), P = Array.from({ length: n }, (_, i) => { const a = i / n * TAU + (H(21, i) - 0.5) * 0.8, q = r * (0.72 + 0.55 * H(22, i)); return [Math.cos(a) * q * (0.75 + 0.6 * H(23)), Math.sin(a) * q]; });
  const dx = (H(24) - 0.5) * 2 * penche * h, dz = (H(25) - 0.5) * 2 * penche * h, sx = (H(26) - 0.5) * 2 * biais, sz = (H(27) - 0.5) * 2 * biais, m = cols.length;
  const anneau = (u, dy = 0, k = 1) => P.map(([px, pz], i) => { const f = (1 - (1 - pointe) * u) * k, j = u > 0 && u < 1 ? (H(28, i + u * 40) - 0.5) * 0.16 : 0; return [x + px * f + dx * u, (u + j) * (h + (px * sx + pz * sz) * pointe) + dy, z + pz * f + dz * u]; });
  const mur = (A, B, c) => { const v = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; v.push(...A[i], ...B[i], ...A[j], ...A[j], ...B[i], ...B[j]); } triangles(b, v, c); }, toit = (A, c) => { const v = []; for (let i = 1; i < n - 1; i++) v.push(...A[0], ...A[i + 1], ...A[i]); triangles(b, v, c); };
  cols.forEach((c, i) => mur(anneau(i / m), anneau((i + 1) / m), c)); if (cape) { mur(anneau(1, 0, 1.1), anneau(1, cape, 0.94), C.neige); toit(anneau(1, cape, 0.94), C.neige); } else toit(anneau(1), cols[m - 1]);
}
function triangles(b, v, c) { const g = new b.G(); g.setAttribute('position', new b.A(v, 3)); b.geo(g, [0, 0, 0], c); }
const GLACES = [['#4a86d8', '#62b8e2', '#a6f0e0'], ['#5593dc', '#7dd0e4', '#bdf6ea'], ['#4478d0', '#64ace2']], ROCS = [['#54479c', '#8a5fa8', '#ff9d8a'], ['#5d4fa6', '#a869a6', '#ffb09a']];
/** Bouquet de séracs, haut d'environ h : un maître bloc, des lames penchées, des débris. */
function seracs(b, h, seed) { const n = 2 + (seed % 3); bloc(b, 0, 0, h * 0.44, h, seed * 7, { cols: GLACES[seed % 3], cape: h * 0.07 + 0.12 }); for (let i = 0; i < n; i++) { const a = hash(seed, i, 1) * TAU, d = h * (0.42 + hash(seed, i, 2) * 0.35), k = 0.28 + hash(seed, i, 3) * 0.45; bloc(b, Math.cos(a) * d, Math.sin(a) * d, h * (0.2 + 0.16 * hash(seed, i, 4)), h * k, seed * 7 + i + 1, { cols: GLACES[(seed + i) % 3], cape: k > 0.4 ? h * 0.05 + 0.1 : 0, penche: 0.4, biais: 1.1 }); } }
/** Aiguilles de granit : pied violet, sommet embrasé. */
function aiguille(b, h, seed) { const n = 4 + (seed % 3); for (let i = 0; i < n; i++) { const a = hash(seed, i, 11) * TAU, d = i ? h * (0.16 + hash(seed, i, 12) * 0.34) : 0, k = i ? 0.35 + hash(seed, i, 13) * 0.45 : 1; bloc(b, Math.cos(a) * d * 1.3, Math.sin(a) * d * 0.7, h * k * (0.2 + 0.07 * hash(seed, i, 14)), h * k, seed * 11 + i, { cols: ROCS[(seed + i) % 2], pointe: 0.1, penche: 0.1, biais: 0.2 }); } }
function cabane(b) { // petite cabane d'altitude sur pilotis, fenêtre allumée, toit chargé de neige
  for (const x of [-2, 2]) for (const z of [-1.5, 1.5]) b.box([0.3, 2.4, 0.3], [x, 0.2, z], '#5d3346');
  b.box([5, 0.25, 4], [0, 1.4, 0], '#7c3f3a'); b.box([4.6, 2.3, 3.3], [0, 2.65, 0], C.bois); for (const y of [1.9, 2.5, 3.1, 3.7]) b.box([4.66, 0.07, 3.36], [0, y, 0], '#8a3f30');
  b.plate([[-2.9, 0], [2.9, 0], [0, 1.9]], 3.3, [0, 3.75, 0], C.bois); b.both((k) => { b.box([3.7, 0.2, 4.5], [k * 1.5, 4.85, 0], '#2f3f9c', { rot: [0, 0, -k * 0.58] }); b.box([3.5, 0.5, 4.3], [k * 1.5, 5.16, 0], C.neige, { rot: [0, 0, -k * 0.58], bevel: 0.12 }); });
  b.box([0.6, 1.8, 0.6], [1.3, 5.9, -0.8], '#6d4a78'); b.box([0.8, 0.3, 0.8], [1.3, 6.85, -0.8], C.neige);
  b.box([1.1, 0.95, 0.1], [0.9, 2.8, 1.66], '#ffd873', { unlit: true }); b.box([1.4, 0.14, 0.2], [0.9, 2.26, 1.7], C.neige); b.box([0.08, 0.95, 0.14], [0.9, 2.8, 1.68], '#7c3f3a'); b.box([0.95, 1.75, 0.1], [-1.1, 2.4, 1.66], '#2f3f9c'); b.box([0.1, 0.8, 0.9], [-2.31, 2.85, 0.1], '#ffd873', { unlit: true });
  b.box([1.6, 0.16, 1], [-1.1, 1.05, 2.4], '#7c3f3a'); b.box([1.6, 0.16, 0.7], [-1.1, 0.6, 3], '#7c3f3a');
}
const tente = (b, c) => { b.cyl(1.5, 0.35, 1.5, [0, 0.72, 0], c, { seg: 6 }); b.cyl(0.36, 0.05, 0.3, [0, 1.6, 0], C.neige, { seg: 6 }); b.plate([[-0.5, 0], [0.5, 0], [0, 1]], 0.1, [0, 0.05, 1.22], C.nuit, { rot: [-0.55, 0, 0] }); };
const neuf = (kit) => Object.assign(kit.sculpt(), { G: kit.THREE.BufferGeometry, A: kit.THREE.Float32BufferAttribute });
/** Teinture orange des guides : trait devant une crevasse, chevrons d'un tremplin, cerne d'un puits, flèches vers la paroi, liseré côté vide. */
function teinture(T, drap, a, b) {
  const G = T.gl, R = (s) => s >= a && s < b; for (const q of G.crev) if (R(q.s0)) { const W = T.halfW(q.s0) - 0.1, n = 14, L = (i) => -W + 2 * W * i / n, S = (i) => q.s0 - 1.35 + 0.16 * Math.sin(i * 1.9 + q.s0); drap(Array.from({ length: n }, (_, i) => [[S(i) - 0.22, L(i)], [S(i + 1) - 0.22, L(i + 1)], [S(i + 1) + 0.22, L(i + 1)], [S(i) + 0.22, L(i)]]), C.orange); }
  for (const z of G.trempl) if (R(z.s0)) { const m = (z.l0 + z.l1) / 2, w = Math.min(1.7, (z.l1 - z.l0) / 2 - 0.3); for (let k = 0; k < 2; k++) for (const c of [-1, 1]) { const x = z.s0 + 2.9 + k * 2.1, Q = []; for (let i = 0; i < 3; i++) { const u = i / 3, v = (i + 1) / 3, q = [[x - u * 1.5, m + c * u * w], [x - v * 1.5, m + c * v * w], [x - v * 1.5 + 0.85, m + c * v * w], [x - u * 1.5 + 0.85, m + c * u * w]]; Q.push(c > 0 ? q : [q[1], q[0], q[3], q[2]]); } drap(Q, C.orange); } }
  for (const z of G.puits) if (R(z.s)) { const n = 22, P = (i, k) => [z.s + Math.cos(i / n * TAU) * (z.a + k), z.l + Math.sin(i / n * TAU) * (z.b + k)]; drap(Array.from({ length: n }, (_, i) => [P(i, 1), P(i + 1, 1), P(i + 1, 1.5), P(i, 1.5)]), C.orange, 0.07); }
  for (const z of G.fleches) if (R(z.s)) for (const c of [-1, 1]) { const Q = []; for (let i = 0; i < 3; i++) { const p = [z.s + c * i * 0.75, z.l - 1.3 + i * 0.75], n = [z.s + c * (i + 1) * 0.75, z.l - 1.3 + (i + 1) * 0.75], [u, v] = c > 0 ? [p, n] : [n, p]; Q.push([u, [u[0], u[1] + 0.85], [v[0], v[1] + 0.85], v]); } drap(Q, C.orange); }
  for (const z of G.cibles) if (R(z.s)) { const n = 14, P = (i, k) => [z.s + Math.cos(i / n * TAU) * k, z.l + Math.sin(i / n * TAU) * k]; drap(Array.from({ length: n }, (_, i) => [P(i, 0.75), P(i + 1, 0.75), P(i + 1, 1.05), P(i, 1.05)]), C.orange, 0.07); }
  for (const z of G.rainures) if (R(z.s)) { const n = 12, W = T.halfW(z.s) - 0.1, A = Math.min(z.A, W), L = (i) => -A + 2 * A * i / n; for (const [d, e, c, y] of [[-1.35, 1.35, '#8fd4ec', 0.05], [-1.35, -1.1, C.nuit, 0.07], [1.1, 1.35, C.nuit, 0.07]]) drap(Array.from({ length: n }, (_, i) => [[z.s + d, L(i)], [z.s + d, L(i + 1)], [z.s + e, L(i + 1)], [z.s + e, L(i)]]), c, y); }
  for (const z of G.liseres) for (let s = z.s0; s < z.s1; s += 4) if (R(s)) { const l = z.c * (T.halfW(s) - 0.55); drap([[[s, l - 0.2], [s, l + 0.2], [s + 2.3, l + 0.2], [s + 2.3, l - 0.2]]], C.orange); }
}
const PICS = [[905, -690, 330, 330], [1840, -1150, 350, 430], [1990, -1290, 300, 360], [3085, -1835, 420, 610], [3310, -1900, 330, 480]];   // grands sommets : x, z, rayon, altitude
/** Surplomb de glace accroché côté montagne, d'où pendent les stalactites. */
function surplombs(ctx, pose, a, b) { const T = ctx.terrain; for (const z of T.gl.surplombs) if (z.s >= a && z.s < b) { const l = -(z.W + 3.4), dy = T.baseH(z.s) - T.height(z.s, l), p = Math.atan(T.slope(z.s, 4)); pose(z.s, l, dy, 0, (q) => q.at([0, 0, 0], [0, 0, p], () => {
  bloc(q, 0, -0.6, 3.6, 7.4, 131, { cols: GLACES[0], penche: 0, biais: 0.1, pointe: 0.85 }); // dalles de plus en plus minces, décalées et tournées, jusqu'au-dessus de la file de droite
  for (let i = 0; i < 5; i++) { const e = 13.6 - 0.9 * i - 1.2 * (i % 2), h = 2.5 - 0.36 * i, z = -0.6 + i * 2.75, x = (hash(i, 94) - 0.5) * 1.6, rot = [0, (hash(i, 95) - 0.5) * 0.16, 0]; q.box([e, h, 3.05], [x, 6.25 + h / 2, z], ['#4a86d8', '#62b8e2', '#7dd0e4', '#a6f0e0'][Math.min(3, i)], { bevel: 0.5, taper: [0.86, 1], rot }); q.box([e * 0.84, 0.42, 3.2], [x, 6.4 + h, z], C.neige, { bevel: 0.18, rot }); }
  for (let i = 0; i < 11; i++) { const h = 0.5 + 0.7 * hash(i, 95); q.cyl(0.02, 0.17, h, [-5 + i, 6.3 - h / 2, 1.5 + 9 * hash(i, 96)], '#a6f0e0', { seg: 5 }); } })); } }
/** Congères et traînées des boules : ce qui n'est pas un solide. */
function meubles(ctx, a, b) {
  const { kit, terrain: T, world: w } = ctx; for (const z of T.gl.congeres) if (z.s >= a && z.s < b) { const q = kit.sculpt(); for (let i = 0; i < 6; i++) { const u = (i - 2.5) / 3; q.ball(1, [0.35 * Math.sin(i * 2), 0.12, u * z.b * 0.86], i % 2 ? '#b4cffc' : '#d9e8ff', { detail: 2, scale: [z.a * (0.95 - 0.3 * Math.abs(u)), 1.35 - 0.55 * u * u + 0.2 * hash(i, 97), z.b * 0.42] }); } q.box([0.07, 1.7, 0.07], [0, 1.9, 0], '#5d3346'); q.plate([[0, 0], [0.8, -0.2], [0, -0.42]], 0.05, [0, 2.75, 0], C.menthe);
    const n = ctx.one(q.mesh(), z.s, z.l, { dy: -0.15 }); n.rotation.order = 'YXZ'; n.rotation.z = Math.atan(T.slope(z.s, 2)); ctx.onFrame((t, dt, { s }) => { if (Math.abs(s - z.s) < 460) n.scale.setScalar(w.since(z.id) >= 0 ? 0.001 : 1); }); }
}
function poudre(ctx) { const { terrain: T, fx } = ctx; let pas = 0; ctx.onFrame((t, dt, { s }) => { if (Math.floor(t * 9) === pas) return; pas = Math.floor(t * 9); for (const b of T.gl.boules) { if (s < b.s0 - 90 || s > b.s1 + 15) continue; const q = boule(b, t); if (!q.off) fx.puff(q.s + TAILLES[q.k] * 0.8, T.height(q.s, q.l) + 0.25, q.l, { n: 1, color: ['#ffffff', '#d9c4f4'], size: 0.4 + 0.3 * q.k, up: 1.1, spread: 1.2, life: 0.8 }); else if (q.s > b.s0 - 1.2) fx.puff(b.s0, T.baseH(b.s0) + 0.7, q.l, { n: 9, color: ['#ffffff', '#ffe3e3', '#d9c4f4'], size: 1, up: 2.6, spread: 4, life: 0.9 }); } }); }
/** Un seul maillage par tranche de piste : fill(pose, drap), pose(s, l, dy, yaw, fn). */
function tranche(ctx, s0, s1, fill) {
  const b = neuf(ctx.kit), T = ctx.terrain, m = (s0 + s1) / 2, o = ctx.toWorld(m, 0, T.baseH(m));
  const drap = (Q, c, dy = 0.05) => { const v = []; for (const q of Q) { const P = q.map(([s, l]) => { const p = ctx.toWorld(s, l, T.height(s, l) + dy); return [p.x - o.x, p.y - o.y, p.z - o.z]; }); v.push(...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]); } triangles(b, v, c); };
  const fil = (P) => b.tube(P.map((p) => [p.x - o.x, p.y - o.y, p.z - o.z]), 0.035, '#5d3346', { seg: 3, steps: P.length * 2 });
  fill((s, l, dy, yaw, fn) => { const p = ctx.toWorld(s, l, T.height(s, l) + dy); b.at([p.x - o.x, p.y - o.y, p.z - o.z], [0, yaw - p.h, 0], fn); }, drap, fil);
  if (b.parts.length) ctx.one(b.mesh(), m, 0, { y: o.y, yaw: o.h });
}

/** Fanions qui claquent : un seul maillage instancié. ctx.fan = [{x,y,z,c,k}] */
function fanions(ctx) {
  const { THREE, kit } = ctx, N = 150, m = new THREE.InstancedMesh(kit.sculpt().plate([[0, 0], [1.25, -0.34], [0, -0.68]], 0.05, [0, 0, 0], '#fff').geometry(), kit.mat('#fff'), N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), K = new THREE.Color();
  m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); ctx.scene.add(m);
  ctx.onFrame((t, dt, { s }) => { let n = 0; for (let i = 0; i < ctx.fan.length && n < N; i++) { const f = ctx.fan[i]; if (f.s < s - 60 || f.s > s + 330) continue; const w = Math.sin(t * 7 + i * 1.7) * 0.22 + Math.sin(t * 11.3 + i) * 0.1; Q.setFromEuler(E.set(w * 0.6, -f.h - 0.5 + w + (f.a || 0), w * 0.3 - 0.06)); M.compose(V.set(f.x, f.y, f.z), Q, S.setScalar(f.k)); m.setMatrixAt(n, M); m.setColorAt(n++, K.set(f.c)); } m.count = n; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; });
}
/** Aurore : un rideau en aplats, loin derrière les pics (suit la caméra). */
function aurore(ctx) {
  const { THREE } = ctx, n = 80, v = [], c = [], K = new THREE.Color(), TONS = [['#a5ffd9', 0.55], ['#74f0cd', 0.36], ['#6fd3d6', 0.2], ['#8fb0ee', 0.09]];
  const pt = (u, k) => { const a = lerp(-2.7, 0.2, u), y = 1010 + 190 * Math.sin(u * 5.2 + 0.6) + 60 * Math.sin(u * 15), h = (55 + 95 * Math.sin(u * 8 + 1) ** 2) * k; return [Math.cos(a) * 3500, y + h, Math.sin(a) * 3500]; };
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, f = smooth(0.02, 0.3, a) * smooth(0.98, 0.7, a); TONS.forEach(([t, o], k) => { v.push(...pt(a, k), ...pt(b, k), ...pt(a, k + 1), ...pt(b, k), ...pt(b, k + 1), ...pt(a, k + 1)); K.set(t); for (let q = 0; q < 6; q++) c.push(K.r, K.g, K.b, o * f); }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false, depthWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; ctx.scene.add(m); ctx.onFrame((t, dt, { cam }) => { m.position.set(cam.position.x, cam.position.y * 0.9, cam.position.z); });
}
/** Bancs de cumulus au pied des pics : grappes posées sur une base plate, replacées au fil de l'avancée. */
function nuees(ctx) {
  const { THREE, kit, terrain: T } = ctx, G = 20, B = 9, PAS = 135, m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), kit.mat('#ffeae6'), G * B), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(); m.frustumCulled = false; ctx.scene.add(m); let vu = null;
  ctx.onFrame((t, dt, { s }) => { const g0 = Math.floor(s / PAS) - 2; if (g0 === vu) return; vu = g0;
    for (let i = 0; i < G * B; i++) { const g = g0 + Math.floor(i / B), j = i % B, sg = (g + 0.6 * hash(g, 31)) * PAS, x = clamp(sg, 0, T.s - 1), cote = ((g % 4) + 4) % 4 === 3 ? 1 : -1, e = 260 + hash(g, 33) * 300, u = (j - 4) / B, r = (13 + 26 * hash(g, 34)) * (1 - 3 * u * u) * (0.7 + 0.6 * hash(g * B + j, 35)), p = ctx.toWorld(x, cote * e, T.baseH(x)); M.compose(V.set(p.x + sg - x + u * 210, p.y + (cote < 0 ? -9 : -60) + r * 0.32 + hash(g, 36) * 10, p.z + (hash(g * B + j, 37) - 0.5) * 34), Q, S.set(r * 1.18, r * 0.8, r)); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true; });
}
/** L'avalanche : mur de volutes qui roulent sur elles-mêmes ; la caméra recule et pivote pour la montrer derrière le véhicule. */
function avalanche(ctx) {
  const { THREE, kit, terrain: T, world: w } = ctx, A = T.gl.av, N = 310, m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 6), kit.mat('#fff'), N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), K = new THREE.Color(), o = {};
  m.frustumCulled = false; m.castShadow = true; m.visible = false; for (let i = 0; i < N; i++) { const c = hash(i, 41); m.setColorAt(i, K.set(c < 0.4 ? '#fff6f2' : c < 0.7 ? '#ffd6d6' : c < 0.88 ? '#f7b6c6' : '#d9c4f4')); } ctx.scene.add(m);
  const P = new THREE.Vector3(), R = new THREE.Vector3(), D = new THREE.Vector3(); let k = 0;
  ctx.onFrame((t, dt, { s, view, cam }) => {
    const haut = cam.aspect < 1, lobe = haut ? 2.4 : 0.42, loin = haut ? 62 : 24;   // en portrait l'aile du nuage déborde devant, sinon on ne la verrait pas
    const u = Math.max(...A.c.map((_, i) => w.since(A.id + i))), q = front(w, A), vit = u >= 0 && q.age < 5.5 && s < A.fin + 160; m.visible = vit; const veut = vit && q.age < 0.8 && w.since(A.id + '0') > 0.25 && s > A.s0 - 5 && s < A.fin + 14 ? 1 : 0; k += clamp(veut - k, -dt * 0.7, dt * 0.9); if (dt < 0.02 && view.t < 0.1) k = veut;
    if (vit) {
      const u0 = w.since(A.id + '0'), g = smooth(0, 2.4, u0 < 0 ? 9 : u0) * (1 - smooth(1.2, 5.4, q.age)), chute = q.age > 0 ? q.age * q.age * 2.2 : 0;
      for (let i = 0; i < N; i++) {
        const a = hash(i, 42), b = hash(i, 43), c = hash(i, 44), l = lerp(-80, 10, Math.pow(a, 0.72)), H = lerp(7.5, 14, smooth(-LARGE, -45, l)), av = q.f + (l < -LARGE ? Math.min(loin, (-l - LARGE) * lobe) : biaisAv(l)), masse = i % 4 === 0; let x, y, r;
        if (masse) { x = av - 5 - 20 * b; y = H * (0.25 + 0.5 * c) + Math.sin(t * 2 + i) * 0.5; r = 3.6 + 3.4 * c; } else { const ph = (t / (1.15 + b * 0.8) + c) % 1, z = ph * 2.5; x = av + 1.2 - 8.5 * ph * ph - b * 2.5; y = H * (0.06 + 0.94 * Math.sin(z * 0.62)) * (0.55 + 0.5 * b); r = (1.1 + 3.1 * ph) * (0.75 + 0.5 * c) * (1 - smooth(0.84, 1, ph)); }
        const xs = Math.min(x, A.fin + 3), hs = T.height(Math.min(x, A.fin), l); T.toWorld(xs, l, hs + y * g - chute * (0.5 + b), o); r *= g; M.compose(V.set(o.x, o.y, o.z), Q, S.set(r, r * 0.86, r)); m.setMatrixAt(i, M);
      } m.instanceMatrix.needsUpdate = true; view.shake(null, 3 * g * dt);
      if (q.age < 0.5 && Math.floor(t * 22) !== Math.floor((t - dt) * 22)) { const l = -14 + 20 * hash(Math.floor(t * 22), 45); ctx.fx.puff(q.f + 1.5 + biaisAv(l), T.height(q.f, l) + 0.6, l, { n: 2, color: ['#ffffff', '#ffd6d6'], size: 1.5, up: 2.6, spread: 4, vs: 13, life: 0.9 }); }
    }
    if (k > 0.001) for (const c of view.cams) { const f = c.f, cam = c.cam; if (!f || cam.aspect < 1) continue; const e = smooth(0, 1, k), yaw = 1.5, d = f.D + 6, cs = f.s - Math.cos(yaw) * d, cl = f.l * 0.55 + Math.sin(yaw) * d; T.toWorld(cs, cl, Math.max(f.y + 5.4, T.height(cs, cl) + 1.8), o); cam.getWorldDirection(D); R.copy(cam.position).addScaledVector(D, 20); cam.position.lerp(P.set(o.x, o.y, o.z), e); T.toWorld(f.s + 1.5, f.l * 0.6, f.y + 2.6, o); cam.lookAt(R.lerp(P.set(o.x, o.y, o.z), e)); }
  });
}
/** Neige qui file pendant les rafales (annoncées 0,9 s avant) et manches à air. */
function vent(ctx) {
  const { THREE, kit, terrain: T } = ctx, N = 120, m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 1), kit.glow('#fff'), N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3(), K = new THREE.Color(), o = {}; m.frustumCulled = false; ctx.scene.add(m); for (let i = 0; i < N; i++) m.setColorAt(i, K.set(i % 3 ? '#ffffff' : '#9fb0f2'));
  ctx.onFrame((t, dt, { s }) => {
    const v = T.gl.vents.find((z) => s > z.s0 - 50 && s < z.s1), k = v ? Math.max(souffle(v, t), 0.8 * souffle(v, t + 0.9)) : 0; m.visible = k > 0.02; if (!m.visible) return; const a0 = Math.max(v.s0, s - 14), a1 = Math.min(v.s1, s + 56);
    for (let i = 0; i < N; i++) { const x = lerp(a0, a1, hash(i, 51)), L = 34, l = v.dir * (((t * (22 + 12 * hash(i, 52)) + L * hash(i, 53)) % L) - 17), y = Math.max(T.height(x, l), T.baseH(x) - 3) + 0.25 + 4.6 * hash(i, 54) ** 1.6, h = T.toWorld(x, l, y, o); M.compose(V.set(o.x, o.y, o.z), Q.setFromAxisAngle(U, -h), S.set(1, 1, 4.2 * k * (0.5 + hash(i, 55)))); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true;
  });
}
function manche(ctx, v, s) { // manche à air : pend au calme, se tend une seconde avant la rafale
  const { kit, terrain: T } = ctx, l = -(T.halfW(s) + 1.5), b = kit.sculpt(); for (let i = 0; i < 4; i++) b.cyl(0.42 - i * 0.07, 0.35 - i * 0.07, 0.62, [0, 0, 0.32 + i * 0.6], i % 2 ? C.neige : C.orange, { axis: 'z', seg: 8 });
  const n = b.mesh(), p = ctx.toWorld(s, l, T.height(s, l) + 4.7), y = v.dir > 0 ? 0 : Math.PI; ctx.one(n, s, l, { y: p.y }); n.rotation.order = 'YXZ';
  ctx.onFrame((t, dt, q) => { if (Math.abs(q.s - s) > 160) return; const k = Math.max(souffle(v, t), souffle(v, t + 0.9)); n.rotation.set(lerp(1.25, 0.08, k) + Math.sin(t * 9 + s) * 0.08 * k, -p.h + y + Math.sin(t * 3 + s) * 0.12, 0); });
  return l;
}
/** Bouffées, éclats et fissures calés sur les déclencheurs. */
function evenements(ctx) {
  const { terrain: T, world: w, fx } = ctx, E = T.gl.fx, G = ['#a9f0e0', '#ffffff', '#62b9dc'], N = ['#ffffff', '#ffe3e3', '#d9c4f4']; let avant = w.t;
  ctx.onFrame((t, dt, { s }) => { const pas = t - avant; avant = t; for (const e of E) { if (Math.abs(e.s - s) > 110) continue; const u = w.since(e.id); if (u < e.at || u - pas >= e.at) continue;
    if (e.k === 'fissure') fx.puff(e.s, e.y, e.l, { n: 5, color: N, size: 0.35, up: 1.4, spread: 2.4 });
    if (e.k === 'pont') for (let i = -1; i < 2; i++) fx.puff(e.s + i * 1.6, e.y - 0.4, e.l, { n: 6, color: N, size: 0.8, up: 1.8, spread: 2.2, life: 1.1 });
    if (e.k === 'craque') fx.puff(e.s, e.y, e.l + 1.2, { n: 9, color: G, size: 0.34, up: 2.2, spread: 3.4, life: 1.2, grav: 10 });
    if (e.k === 'plante') fx.puff(e.s, e.y + 0.3, e.l, { n: 10, color: G, size: 0.36, up: 3.4, spread: 3.6, life: 0.8, grav: 11 });
    if (e.k === 'poudre') { fx.puff(e.s, e.y, e.l, { n: 12, color: N, size: 0.9, up: 3, spread: 4, vs: 5, life: 1 }); fx.puff(e.s, e.y, e.l, { n: 8, color: N, size: 0.4, up: 5, spread: 4, vs: 6, life: 1, grav: 10 }); }
    if (e.k === 'impact') for (let i = 0; i < 5; i++) fx.puff(e.s, e.y + 0.6, -5 + i * 1.7, { n: 5, color: N, size: 1.3, up: 2.6, spread: 4, life: 1.1 });
    if (e.k === 'eclats') for (let i = 0; i < 4; i++) fx.puff(e.s, e.y + 0.9, -2 + i * 1.3, { n: 7, color: G, size: 0.5, up: 4.4, spread: 5, life: 1, grav: 11 });
  } });
}
/** Plaques de la porte à deux : orange au repos, menthe quand une roue appuie. */
function plaques(ctx) {
  const { THREE, kit, terrain: T, world: w } = ctx;
  for (const g of T.gates) for (const c of [-1, 1]) {
    const b = kit.sculpt(), L = g.W - 0.5; b.box([g.len, 0.12, L], [0, 0, 0], '#ffffff', { bevel: 0.04 }); const n = new THREE.Mesh(b.geometry(), new THREE.MeshBasicMaterial({ color: C.orange })), f = kit.sculpt(); for (let i = -1; i < 2; i++) f.plate([[-0.5, -1.1], [0.2, 0], [-0.5, 1.1], [0.05, 1.1], [0.75, 0], [0.05, -1.1]], 0.04, [i * 1.6, 0.08, 0], '#fff6f0', { rot: [-Math.PI / 2, 0, 0], unlit: true }); n.add(f.mesh());
    const s = g.s - g.plate, l = c * (0.3 + L / 2), id = g.id + (c < 0 ? 'g' : 'd'); ctx.one(n, s, l, { dy: 0.03 }); const y = n.position.y;
    ctx.onFrame((t, dt, q) => { if (Math.abs(q.s - s) > 120) return; const h = w.held[id], on = w.since(g.id) >= 0 || (h && (h[0] || h[1])); n.position.y = y - (on ? 0.07 : 0); n.material.color.set(on ? '#58dcb8' : C.orange).multiplyScalar(on ? 1 : 0.86 + 0.14 * Math.sin(t * 4)); });
  }
}
/** Mât et fanion : le mât va dans la tranche, le fanion dans l'instancié. */
function mat(ctx, pose, s, l, h, c, k = 1) { pose(s, l, 0, 0, (b) => { b.cyl(0.06 * k, 0.045 * k, h, [0, h / 2 - 0.3, 0], '#5d3346', { seg: 5 }); }); const p = ctx.toWorld(s, l, ctx.terrain.height(s, l) + h - 0.35); ctx.fan.push({ ...p, s, c, k }); }
/** Corde de fanions entre deux mâts. */
function corde(ctx, pose, fil, s0, s1, l, h, n = 7) {
  mat(ctx, pose, s0, l, h, C.orange); mat(ctx, pose, s1, l, h, C.jaune); const T = ctx.terrain, a = ctx.toWorld(s0, l, T.height(s0, l) + h - 0.5), z = ctx.toWorld(s1, l, T.height(s1, l) + h - 0.5), P = [];
  for (let i = 0; i <= n; i++) { const u = i / n, p = { x: lerp(a.x, z.x, u), y: lerp(a.y, z.y, u) - 4 * u * (1 - u) * h * 0.24, z: lerp(a.z, z.z, u) }; P.push(p); if (i && i < n) ctx.fan.push({ ...p, s: lerp(s0, s1, u), h: a.h + 1.3, c: FANIONS[i % 5], k: 0.66 }); } fil(P);
}

/** Panneau de bois peint ; lignes = [[texte, taille, y], …] */
function panneau(ctx, s, l, L, H, lignes, { pied = 1.5, yaw = -0.34 } = {}) {
  const { THREE, kit, terrain: T } = ctx, b = kit.sculpt(); b.both((k) => b.box([0.2, pied + H + 0.3, 0.2], [k * (L / 2 - 0.35), (pied + H) / 2 - 0.2, 0], '#5d3346')); b.box([L, H, 0.16], [0, pied + H / 2, 0.06], C.nuit, { bevel: 0.04 }); b.box([L + 0.3, 0.26, 0.5], [0, pied + H + 0.12, 0.04], C.neige, { bevel: 0.08 });
  const x = kit.canvasTex(512, Math.round(512 * H / L), (g, w, h) => { g.fillStyle = '#26337f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffe8df'; g.lineWidth = 7; g.strokeRect(13, 13, w - 26, h - 26); g.fillStyle = '#ffe8df'; g.textAlign = 'center'; for (const [t, z, y] of lignes) { g.font = `700 ${z}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(t, w / 2, y * h, w - 60); } });
  const n = b.mesh(), f = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.12, H - 0.12), new THREE.MeshBasicMaterial({ map: x })); f.position.set(0, pied + H / 2, 0.146); n.add(f); return ctx.one(n, s, l, { dy: -0.1, yaw });
}
const abri = (b, T3) => { // abri-bivouac : demi-tonneau rouge arrimé à la glace
  b.geo(new T3.CylinderGeometry(1.7, 1.7, 4.6, 14, 1, false, 0, Math.PI), [0, 0.55, 0], '#e8432e', { rot: [0, 0, Math.PI / 2] }); for (const x of [-1.5, 0, 1.5]) b.geo(new T3.CylinderGeometry(1.76, 1.76, 0.22, 14, 1, false, 0, Math.PI), [x, 0.55, 0], C.neige, { rot: [0, 0, Math.PI / 2] }); b.box([4.8, 0.3, 3.6], [0, 0.4, 0], '#5d3346'); b.box([0.5, 1.1, 0.12], [0.75, 1.15, 1.6], '#ffd873', { unlit: true }); b.box([0.9, 1.45, 0.14], [-0.72, 1.2, 1.56], C.nuit); for (const x of [-2, 2]) for (const z of [-1.4, 1.4]) b.box([0.26, 1.6, 0.26], [x, -0.3, z], '#5d3346'); b.box([3.6, 0.34, 1.7], [0.2, 2.28, -0.1], C.neige, { bevel: 0.12 });
};
function portique(b) { b.box([0.5, 6, 0.5], [0, 2.7, 0], '#5d3346'); b.box([0.4, 4.4, 0.4], [-1.1, 1.8, -0.7], '#5d3346', { rot: [0, 0, -0.5] }); b.cyl(0.95, 0.95, 0.3, [0, 5.6, 0.45], C.jaune, { axis: 'z', seg: 12 }); b.cyl(0.4, 0.4, 0.44, [0, 5.6, 0.45], C.nuit, { axis: 'z', seg: 8 }); b.box([0.12, 3.2, 0.12], [0, 4, 0.92], C.neige); b.box([1, 0.4, 1], [0, 5.85, -0.05], C.neige, { bevel: 0.1 }); }

function decor(ctx, s0, s1) {
  const T = ctx.terrain, zone = (s) => { let r = ''; for (const m of T.marks) if (m.s <= s + 6) r = m.name; return r; }, W = (s) => T.halfW(s);
  const DENS = { 'La Langue': 0.7, 'Les Ponts': 1, 'Le Damier': 0.6, 'Couloir des Tours': 1.7, "L'Avalanche": 0.35, 'La Cordée': 1.1, 'Le Balcon': 1, 'Le Rempart': 0.6 };
  for (let a = s0, c = 0; a < s1; a += 60, c++) tranche(ctx, a, Math.min(a + 60, s1), (pose, drap, fil) => {
    teinture(T, drap, a, a + 60); surplombs(ctx, pose, a, a + 60); const z = zone(a + 30), n = Math.round(5 * (DENS[z] ?? 0.6)), tours = z === 'Couloir des Tours';
    for (let i = 0; i < n; i++) { const s = a + 60 * hash(c, i, 61), e = (tours ? 5 : 11) + 46 * hash(c, i, 62) ** 1.7, h = clamp(1.6 + e * 0.12 + hash(c, i, 63) ** 2 * (tours ? 8 : 6), 1.8, 3.5 + e * 0.3); if (s < 58 || T.gl.crev.some((q) => s > q.s0 - 8 && s < q.s1 + 8) || (e < 26 && T.gl.tours.some((q) => Math.abs(s - q.s - 4) < 17)) || (e < 22 && T.gl.surplombs.some((q) => Math.abs(s - q.s) < 15))) continue; pose(s, -(W(s) + e), -0.8, 0, (b) => seracs(b, h, c * 13 + i)); }
    for (let i = 0; i < 3; i++) { const s = a + 60 * hash(c, i, 64), e = 5 + 11 * hash(c, i, 65); if (T.height(s, W(s) + e) > T.baseH(s) - e) continue; pose(s, W(s) + e, -2.5, 0, (b) => seracs(b, 2 + e * 0.75, c * 17 + i + 5)); }
    if (c % 2 === (hash(c, 66) < 0.5 ? 0 : 1) && z !== "L'Avalanche") { const s = a + 60 * hash(c, 67), e = 74 + 44 * hash(c, 68); pose(s, -(W(s) + e), -5, 0, (b) => aiguille(b, 30 + 30 * hash(c, 69), c)); }
    for (const q of T.gl.crev) if (q.s0 >= a && q.s0 < a + 60) for (const d of [-9, -0.7]) mat(ctx, pose, q.s0 + d, -(W(q.s0) + 1.2), d < -5 ? 4.2 : 2.6, C.orange, d < -5 ? 1.25 : 0.8);
    for (const m of T.marks) if (m.s >= a && m.s < a + 60 && m.s > 60) { mat(ctx, pose, m.s + 2, -(W(m.s) + 1.6), 6.2, FANIONS[T.marks.indexOf(m) % 5], 1.9); }
    for (const v of T.gl.vents) for (const s of [v.s0 + 4, (v.s0 + v.s1) / 2]) if (s >= a && s < a + 60) { const l = manche(ctx, v, s); pose(s, l, 0, 0, (b) => b.cyl(0.08, 0.06, 5, [0, 2.4, 0], '#5d3346', { seg: 6 })); }
    for (const g of T.gates) if (g.s >= a && g.s < a + 60) { pose(g.s, -(g.W + 1.5), 0, 0, portique); pose(g.s, g.W + 1.3, -0.3, 0, (b) => bloc(b, 0, 0, 0.9, 1.2, 9, { cols: ['#4fa6dc', '#9cebdc'], cape: 0.2 })); pose(g.s - 21, -(g.W + 8), -0.3, 0.35, (b) => abri(b, ctx.THREE)); mat(ctx, pose, g.s - 25.5, -(g.W + 7), 6, C.jaune, 1.5); }
    if (T.col >= a && T.col < a + 60) { const e = -(W(T.col) + 5.6); pose(T.col + 9, e, -0.2, 0, (b) => { for (let i = 0; i < 7; i++) bloc(b, (hash(i, 71) - 0.5) * 1.9 * (1 - i / 8), (hash(i, 72) - 0.5) * 1.9 * (1 - i / 8), 1.15 - i * 0.12, 0.6 + i * 0.36, 90 + i, { cols: ['#6a5aa8', '#a583b8'], penche: 0.05, biais: 0.3, cape: i === 6 ? 0.2 : 0 }); }); mat(ctx, pose, T.col + 9, e, 7.4, C.orange, 2.1); corde(ctx, pose, fil, T.col - 13, T.col + 9, e - 0.6, 5.4, 9); corde(ctx, pose, fil, T.col + 9, T.col + 33, e - 0.6, 5.4, 9); }
    if (c === 0) { pose(37, -14.5, -0.35, 0.5, (b) => cabane(b)); pose(21, -11, -0.05, 0, (b) => tente(b, C.jaune)); pose(26, -14.5, -0.05, 0.6, (b) => tente(b, C.orange)); corde(ctx, pose, fil, 6, 30, -7.2, 4.4, 9); mat(ctx, pose, 44, -10.5, 6.4, C.orange, 1.7); }
  });
  panneau(ctx, T.gl.ruban.s0 - 3, -(W(T.gl.ruban.s0) + 2.6), 3.7, 1.35, [['DALLE POLIE', 92, 0.46], ['à deux, encordez-vous', 56, 0.82]], { pied: 1.2 });
  panneau(ctx, T.col + 1, -(W(T.col) + 2.4), 4.6, 2, [['COL DES SÉRACS', 82, 0.47], [`${Math.round(2380 + T.baseH(T.col)).toLocaleString('fr-FR')} m`, 66, 0.83]]);
  let f = 0; ctx.onFrame((t, dt, { s }) => { if (s < 120 && t > f) { f = t + 0.45; const p = 37, l = -14.5; ctx.fx.puff(p + 1.2, T.height(p, l) + 6.8, l - 0.7, { n: 1, color: ['#ffe3e3', '#e6d2f6'], size: 0.7, up: 1.3, spread: 0.3, life: 2.6 }); } });
}
/** Arête sommitale : corniches de givre, champignons, jalons et manches à air. */
function arete(ctx, s0, s1, k) {
  const T = ctx.terrain; for (let a = s0, c = 0; a < s1; a += 62, c++) tranche(ctx, a, Math.min(a + 62, s1), (pose, drap) => {
    teinture(T, drap, a, Math.min(a + 62, s1)); surplombs(ctx, pose, a, Math.min(a + 62, s1)); for (const v of T.gl.vents) if (v.s0 >= a && v.s0 < a + 62) { const s = v.s0 + 3, l = manche(ctx, v, s); pose(s, l, 0, 0, (b) => b.cyl(0.08, 0.06, 6, [0, 1.9, 0], '#5d3346', { seg: 6 })); }
    for (const q of T.gl.crev) if (q.s0 >= a && q.s0 < a + 62) for (const d of [-9, -0.7]) mat(ctx, pose, q.s0 + d, -(T.halfW(q.s0) + 0.7), d < -5 ? 4 : 2.6, C.orange, d < -5 ? 1.2 : 0.8);
    for (let i = 0; i < 5; i++) { const s = a + 62 * hash(c, i, 60 + k), d = i < 3 ? -1 : 1, e = 5 + 9 * hash(c, i, 80 + k); pose(s, d * (T.halfW(s) + e), -3, 0, (b) => seracs(b, 2.4 + e * (d < 0 ? 1.1 : 0.7), c * 19 + i + k * 7)); }
  });
}

const tete = (w) => Math.max(0, ...w.vehicles.map((v) => v.p[0]));                                  // abscisse du meneur
const bruit = (w, K) => { const s = tete(w); return w.terrain.gl.fx.some((e) => { const u = w.since(e.id) - e.at; return u >= 0 && u < 0.12 && K.includes(e.k) && Math.abs(e.s - s) < 70; }) ? 1 : 0; };
export default {
  id: 'seracs', name: 'Glacier des Séracs', cat: 'hors catégorie', alt: 2380,
  devise: 'L\'élan n\'est rien sans l\'adhérence', piege: 'La glace vive : plein gaz, les roues patinent et le dévers t\'emporte vers le vide.',
  conseils: ['Sur la glace, lève le pied : une roue qui patine ne dirige plus.', 'Lis la piste de loin et enchaîne les bandes de neige sans casser ton élan.', 'Quand la pente craque dans ton dos, ne te retourne pas : roule.'],
  g: 11, terrain: { seed: 41, W: LARGE, mu: NEIGE, roll: 0.018, edgeFns: BORDS },
  pal: {
    sky: ['#2a3a9c', '#c79ae0', '#ffcbb0'], cloud: '#ffd8cf', cloudAmt: 0.36, sun: '#fff4de', halo: '#ffab95', sunAz: 120, sunEl: 33, sunSize: 0.05, stars: 0.55,
    fog: '#f3b6c4', fogD: 0.00062, shade: '#6268d2', light: '#fff4ea',
    ground: '#f4d8e4', ground2: '#dfc3e6', rock: '#4a93d2', rock2: '#7fd6d8', rockAt: 0.3,
    track: '#fff6f0', track2: '#f9dcdf', edge: '#a987d6', ruts: 1, a: '#a2f0de', b: '#ff8f5a', c: '#1c2c8c',
    far: '#5a5cb4', far2: '#c07ab4', cap: '#ffab98', capAt: 335, pole: '#ff5b36', pole2: '#26337f', dust: '#fff0f0',
  },
  ui: { fond: '#26337f', encre: '#ffe8df', accent: '#8ff0d8' },
  far: { near: 130, fn: (x, z, dz, { ry, ridged, smooth, lerp }) => {
    const e = Math.abs(dz), haut = smooth(200, 325, ry); if (dz > 0) { const r = ridged(x / 720, z / 640, 3, 5); return ry - 260 + smooth(800, 1700, e) * r * r * 620; }
    const r = ridged(x / 540 + 3, z / 460, 4, 11); let y = ry - lerp(110, 170, haut) + smooth(200, 760, e) * (r * r * lerp(560, 390, haut) * (0.72 + e / 2400) - 20);
    for (const [X, Z, R, H] of PICS) { const u = (x - X) * 0.8 + (z - Z) * 0.6, v = (z - Z) * 0.8 - (x - X) * 0.6, k = Math.abs(u) / R + Math.abs(v) / (R * 0.72); if (k < 1.3) y = Math.max(y, H - k * R * 1.05 + (r - 0.5) * 90 * Math.min(1, k * 3)); } return y;
  } },
  weather: { n: 260, color: '#ffffff', size: 0.11, fall: 0.7, sway: 0.7, wind: [-1.2, 2.2] },
  get vue() { return globalThis.innerHeight > globalThis.innerWidth * 1.05 ? { s: 19, l: 0, yaw: 24, h: 5.8, d: 22, up: 3.4, look: 4 } : { s: 17, l: 0, yaw: 60, h: 4.8, d: 23, up: 4.3, look: 8 }; },   // en portrait : caméra derrière, pour garder véhicule et route
  musique: { bpm: 150, gamme: 'eolien', base: 'E', humeur: 'hymne glacé, célesta et hardstyle' },
  sons: [
    { name: 'vent', type: 'boucle', s: 0, l: 0, range: 1e6, when: (t, w) => { const s = tete(w), v = w.terrain.gl.vents.find((z) => s > z.s0 - 25 && s < z.s1); return 0.1 + 0.12 * smooth(2100, 2800, s) + (v ? 0.75 * souffle(v, t) : 0); } },
    { name: 'glace', type: 'boucle', s: 0, l: 0, range: 1e6, when: (t, w) => { let k = 0; for (const v of w.vehicles) if (v.ground && !v.ko && w.terrain.surfaceAt(v.p[0], v.p[2]).name === 'glace') k = Math.max(k, clamp(Math.abs(v.v[0]) / 15, 0.1, 0.9)); return k; } },
    { name: 'lave', type: 'boucle', s: 0, l: -12, range: 1e6, when: (t, w) => { const A = w.terrain.gl.av, q = front(w, A); return q.f < A.s0 - 60 || q.age > 4 ? 0 : clamp(1.15 - (tete(w) - q.f) / 60, 0.25, 1) * (1 - smooth(1, 4, q.age)); } },
    { name: 'craquement', type: 'coup', s: 0, l: -5, range: 1e6, when: (t, w) => bruit(w, ['craque', 'fissure', 'pont']) },
    { name: 'roche', type: 'coup', s: 0, l: -2, range: 1e6, when: (t, w) => bruit(w, ['impact', 'eclats', 'plante']) },
    { name: 'cloche', type: 'coup', s: 0, l: 0, range: 1e6, when: (t, w) => (w.terrain.gates.some((g) => { const u = w.since(g.id); return u >= 0 && u < 0.3; }) ? 1 : 0) },
  ],
  shader: { color: `{
    if(d>.2&&rk<.5){ float o=vno(q*vec2(.021,.06)+5.)*5., w=vno(vec2(q.x*.028+o*.5,q.y*.17+o))*.64+vno(vec2(q.x*.09,q.y*.42+o))*.36; c=mix(cG,cG2,step(.52,w)); c=mix(c,cS*vec3(1.,.96,.97),step(abs(w-.52),.012)*step(q.y,0.)); }   // congères
    float hors=step(.6,d), st=vno(vec2(q.x*.8+vno(q*.3)*3.,q.y*.15+q.x*.04)); c=mix(c,mix(cT2,cG2,hors),step(.76,st)*step(.8,N.y)*.7);   // stries de vent
    if(d>.3&&rk>.5){ float D=d+(n1-.5)*4.+(n2-.5)*1.4, y=fract(vWY*.11+vno(vec2(q.x*.05,d*.2))*1.2); c=mix(cR2,cR,step(.7,D)); c=mix(c,cR*vec3(.62,.72,.95),step(4.2,D)); c=mix(c,cC*1.15,step(9.5,D)); if(vFogDepth<150.){ c=mix(c,c*vec3(.72,.82,.98),step(y,.12)); c=mix(c,cR2,step(.93,y)*step(D,15.)); } }   // falaise : strates de plus en plus sombres
    if(d>7.&&vFogDepth<190.){ float w=vno(q*vec2(.019,.045)+3.), u=(q.x+sin(q.y*.08+q.x*.012)*8.)*.045+vno(q*vec2(.03,.05))*1.5, k=abs(fract(u)-.5), e=.07*smoothstep(.52,.85,w)*step(.84,N.y); c=mix(c,cA,step(k,e*1.7)*step(.022,e)); c=mix(c,cC,step(k,e)*step(.022,e)); }   // crevasses au trait
    float x=vP.x+(n3-.5)*.3; c=mix(c,cR,step(.32,x)*step(x,.5)*step(d,.3));
    if(x>.5){ vec2 p=q*vec2(.36,.44)+vno(q*.5)*.35, g=floor(p), f=fract(p); float a1=9.,a2=9.,id=0.;                          // plaques de glace jointives
      for(int i=-1;i<=1;i++)for(int k=-1;k<=1;k++){ vec2 o=vec2(float(i),float(k)); float h=h21(g+o); vec2 r=o+vec2(h,h21(g+o+17.))*.8+.1-f; float D=dot(r,r); if(D<a1){a2=a1;a1=D;id=h;}else if(D<a2)a2=D; }
      vec3 g1=mix(cA,cA*vec3(.52,.84,1.02),step(.62,id)); g1=mix(g1,vec3(.80,1.,.95),step(id,.13)); g1=mix(g1,cR*vec3(.7,.82,1.05),step(sqrt(a2)-sqrt(a1),.045));
      g1=mix(g1,vec3(1.),step(.94,fract((q.x-q.y*1.7)*.075))*step(.52,vno(q*.22+9.))); g1=mix(g1,vec3(1.),step(x,.66)); c=g1; }
    if(vP.z>.004){ float D=vP.z*36.*(d<.0?11.:1.); c=mix(cS,cR2,step(.7,D)); c=mix(c,cR,step(3.2+n2*2.,D)); c=mix(c,cC,step(8.+n2*4.,D)); }        // parois des crevasses
  }` },
  looks: {
    pont(kit, o) { const b = kit.sculpt(), x = o.hx, y = o.hy; b.plate([[-x, y], [x, y], [x, y - 0.42], [-x, y - 0.42]], o.hz * 2, [0, 0, 0], '#e2f4f6', { bevel: 0.05 }); for (let i = 0; i < 3; i++) b.box([0.05, 0.02, o.hz * 0.9], [(i - 1) * x * 0.6, y + 0.005, (hash(i, 8) - 0.5) * o.hz * 0.8], '#8fc6e6', { rot: [0, (hash(i, 9) - 0.5) * 0.9, 0] }); b.plate([[-x, y - 0.4], [x, y - 0.4], [x, -y * 1.7], [x * 0.55, -y * 0.5], [-x * 0.55, -y * 0.5], [-x, -y * 1.7]], o.hz * 1.94, [0, 0, 0], C.eau); const m = b.mesh(), G = new kit.THREE.Group(), f = kit.sculpt(); for (let i = 0; i < 5; i++) f.box([0.09, 0.03, o.hz * (0.5 + hash(i, 5) * 0.8)], [(i - 2) * x * 0.38, y + 0.02, (hash(i, 6) - 0.5) * o.hz * 0.7], C.nuit, { rot: [0, (hash(i, 7) - 0.5) * 1.5, 0] }); const q = f.mesh({ cast: false }); q.visible = false; G.add(m, q); const id = o.id.slice(0, -1); G.userData.anim = (t, s, P, W) => { q.visible = W.since(id) >= 0; }; return G; },
    socle(kit, o) { const b = neuf(kit); b.at([0, -o.hy, 0], null, () => bloc(b, 0, 0, o.hx * 1.25, o.hy * 2, 40, { cols: ['#4a86d8', '#62b8e2'], pointe: 0.95, penche: 0, biais: 0 })); return b.mesh(); },
    fleche(kit, o) { const b = neuf(kit); b.at([0, -o.hy, 0], null, () => bloc(b, 0, 0, o.hx * 1.32, o.hy * 2, 40, { cols: ['#7dd0e4', '#a6f0e0'], pointe: 0.62, penche: 0.04, biais: 0.7, cape: 0.5 })); b.cyl(o.hx * 1.34, o.hx * 1.27, 0.5, [0, -o.hy * 0.45, 0], C.orange, { seg: 7, open: true, scale: [1.05, 1, 1] }); return b.mesh(); },
    stalactite(kit, o) { const b = neuf(kit), P = [[0.42, '#a6f0e0'], [0.36, '#7dd0e4'], [0.24, '#4a86d8'], [0.03, '#2f66c8']], H = o.hy * 2 / 3; for (let i = 0; i < 3; i++) b.cyl(P[i + 1][0] * 1.35, P[i][0] * 1.35, H + 0.01, [0, o.hy - H * (i + 0.5), 0], P[i][1], { seg: 6, rot: [0, i * 0.35, 0] }); b.cyl(0.62, 0.62, 0.14, [0, o.hy * 0.42, 0], C.orange, { seg: 6 }); return b.mesh(); },
    boule(kit, o) { const b = kit.sculpt(), R = o.r; b.ball(R, [0, 0, 0], '#9dbdf5', { detail: 2 }); for (let i = 0; i < 9; i++) { const a = hash(i, 91) * TAU, z = hash(i, 92) * 1.7 - 0.85, q = Math.sqrt(1 - z * z); b.ball(R * (0.2 + 0.16 * hash(i, 93)), [Math.cos(a) * q * R * 0.9, Math.sin(a) * q * R * 0.9, z * R * 0.9], ['#ffffff', '#3b62c4', '#dfeaff'][i % 3], { detail: 1 }); } return b.mesh(); },
    glisseur(kit, o) { const b = neuf(kit); b.box([o.hx * 2, o.hy * 1.7, o.hz * 2], [0, -o.hy * 0.15, 0], '#62b8e2', { bevel: 0.22, taper: [0.9, 0.9] }); b.box([o.hx * 1.86, 0.34, o.hz * 1.86], [0, o.hy * 0.84, 0], C.neige, { bevel: 0.12 }); b.box([o.hx * 2.06, 0.3, o.hz * 2.06], [0, -0.05, 0], C.orange); for (const c of [-1, 1]) b.at([0, o.hy * 0.8, 0], null, () => bloc(b, 0.35 * c, 0.5 * c, 0.42, 0.75, 60 + c, { cols: ['#7dd0e4', '#bdf6ea'] })); return b.mesh(); },
    porte(kit, o) { const b = kit.sculpt(); for (let i = 0; i < 5; i++) b.box([0.34, 0.6, o.hz * 2], [0, -o.hy + 0.36 + i * 0.68, 0], i % 2 ? C.neige : C.orange, { bevel: 0.05 }); for (const z of [-0.94, -0.5, 0, 0.5, 0.94]) b.box([0.5, o.hy * 2, 0.28], [0, 0, z * o.hz], C.nuit); b.box([0.6, 0.24, o.hz * 2], [0, o.hy + 0.08, 0], C.neige); return b.mesh(); },
  },
  scene(ctx) { ctx.fan = []; ctx.sheet({ y: (t, w) => ctx.terrain.baseH(w.vehicles[0].p[0]) * 0.96 - 74, c1: '#f0b6cb', c2: '#ffd2cf', c3: '#fff1ea', scale: 0.0045, speed: [0.004, 0.002], amt: 0.5, amt3: 0.2 }); aurore(ctx); fanions(ctx); nuees(ctx); avalanche(ctx); vent(ctx); evenements(ctx); plaques(ctx); poudre(ctx); },
  decorate(ctx, s0, s1, k) { if (k) { ctx.terrain.bake(Math.ceil(s1 / 0.5) + 2); arete(ctx, s0, s1, k); } else decor(ctx, s0, s1); meubles(ctx, s0, s1); },
  build(t) {
    const gl = t.gl = { glace: [], crev: [], puits: [], trempl: [], fleches: [], liseres: [], surplombs: [], cibles: [], boules: [], rainures: [], congeres: [], tours: [], vents: [], fx: [], av: null };
    let rang = -1, trou = false, Z = [], U = [];                                                 // zones de la rangée en cours de cuisson
    t.paintFn = (s, l, h, P, q, d) => {
      if (s !== rang) { rang = s; trou = gl.crev.some((z) => s >= z.s0 && s <= z.s1); Z = gl.glace.filter((z) => s > z.s0 - 1 && s < z.s1 + 1); U = gl.puits.filter((z) => Math.abs(s - z.s) < z.a); }
      if (trou || U.some((z) => Math.hypot((s - z.s) / z.a, (l - z.l) / z.b) < 1)) P[q + 3] = 1;
      if (d < 0.8) for (const z of Z) P[q + 1] = Math.max(P[q + 1], clamp(0.5 + Math.min(z.f(s, l), s - z.s0, z.s1 - s, 0.45 - d), 0, 1));
    };
    // Chaque bloc garde son abscisse de départ dans une constante : les formes de glace sont relues à la cuisson du terrain.
    /* 1. La Langue : la glace seule, en bande puis en lacs ; un talus retient les premières erreurs */
    t.mark('La Langue'); t.edges('neve', 'talus');
    { const a = dunes(t, 2, 30, 26, 5); glace(t, a + 26, a + 36, 0.45, bande(a + 31, 7, 0.35)); }   // deux bosses pour s'échauffer, première glace dans le creux
    { const a = t.s; t.go(112, 22); glace(t, a + 8, a + 36, GLACE, lac(a + 22, -2.8, 13, 3.8)); glace(t, a + 42, a + 72, GLACE, lac(a + 57, 2.8, 14, 4)); glace(t, a + 80, a + 108, GLACE, lac(a + 94, -2.2, 13, 4.2)); congere(t, a + 24, 2.9); congere(t, a + 69, -2.8);
      t.spot(a + 4, 0).spot(a + 58, -2.5).edel(a + 14, a + 30, 3, { l: 2.8 }).edel(a + 48, a + 66, 3, { l: -2.8 }).edel(a + 86, a + 104, 3, { l: 3 }); }
    t.go(5, 6, { ease: 2 }).step(-0.9);
    { const a = t.s; t.go(92, -17, { ease: 3 }).flat(12); congere(t, a + 34, -2.7); congere(t, a + 58, 2.7); glace(t, a + 66, a + 88, GLACE, lac(a + 77, -2.4, 10, 3.6)); t.edel(a + 40, a + 80, 3, { l: 2.6, l2: 1.5 }); t.spot(a + 18, 0).spot(a + 62, -1.5).spot(t.s - 6, 1); }   // première descente : l'élan de la rampe suivante
    t.edges(null, 'vide');
    { t.bend(-26, 100); const a = t.s; t.go(124, 27); glace(t, a + 14, a + 32, GLACE, bande(a + 23, 9, 0.5)); glace(t, a + 44, a + 64, GLACE, bande(a + 54, 10, -0.55)); glace(t, a + 78, a + 102, GLACE, bande(a + 90, 13, 0.5));
      t.edel(a + 33, a + 41, 3).edel(a + 65, a + 74, 3); t.spot(a + 38, 0).spot(a + 72, 0); boules(t, a + 6, a + 108); }
    /* 2. Les Ponts : crevasses, ponts de neige qui cèdent, ou le tremplin */
    t.mark('Les Ponts'); t.edges('mont').flat(22); t.spot(t.s - 12, 0);
    { const a = crevasse(t, 4.5); t.flat(14); pont(t, a, a + 4.5, -LARGE - 0.6, -0.02); pont(t, a, a + 4.5, 0.02, LARGE + 0.4); }
    { const a = t.s; tremplin(t, a + 45, 7, 0.9, 0.9); t.go(52, 20); crevasse(t, 5.5); t.go(5.5, 8, { ease: 0 }).go(56, 25); pont(t, a + 52, a + 57.5, -LARGE - 0.6, 0.6);
      t.edel(a + 49, a + 64, 6, { l: 3, arc: 1.6, v: 2 }); t.spot(a + 20, 0); glace(t, a + 72, a + 92, GLACE, lac(a + 82, 1.6, 9.5, 4.6)); t.spot(a + 70, -1); congere(t, a + 89, -2.9); }
    t.go(5, 8, { ease: 2 }).step(-1); { const a = dunes(t, 3, 32, 32, -4); t.flat(9); t.spot(a + 32, 0).spot(a + 64, 0).spot(t.s - 5, 0); }   // dunes de neige
    { const g = t.s; t.go(26, 10); glace(t, g + 8, g + 20, GLACE, bande(g + 14, 9, 0)); const a = crevasse(t, 15); t.go(15, 6).flat(16); // le grand pont : quatre segments par file
      for (let i = 0; i < 4; i++) for (const c of [-1, 1]) pont(t, a + i * 3.75 + (i ? 0.8 : 0), a + (i + 1) * 3.75 - (i < 3 ? 0.8 : 0), c < 0 ? -4.4 : 0.02, c < 0 ? -0.02 : 4.4, { tient: 0.75 });
      t.edel(a - 4, a + 18, 6, { l: 2 }); t.spot(t.s - 4, 0); }
    /* 3. Le Damier : 150 m à 28 %, la ligne se choisit case par case */
    t.mark('Le Damier'); t.edges('neve', 'talus').bend(30, 120);
    { const a = t.s; t.go(140, 28); glace(t, a + 12, a + 132, 0.36, damier(a + 14, 11.5, 3.5, 0.45)); t.edel(a + 20, a + 130, 8); t.spot(a + 44, 0).spot(a + 90, 0).spot(a + 136, 0); glisseur(t, a + 68); glisseur(t, a + 119, { ph: 3 }); }
    /* La Combe : longue descente technique, on dose le frein sur la neige avant chaque plaque */
    t.go(15, 42, { ease: 5 }).step(-0.9); t.mark('La Combe');
    { const a = t.s; t.go(118, -21, { ease: 4 }).flat(12); glace(t, a + 38, a + 56, GLACE, bande(a + 47, 9, 0.5)); glace(t, a + 84, a + 104, GLACE, lac(a + 94, 2.4, 9, 3.6)); glisseur(t, a + 70, { per: 6.5 }); congere(t, a + 98, -2.8); t.edel(a + 76, a + 112, 4, { l: 0 }); t.spot(a + 28, 0).spot(a + 62, 0).spot(t.s - 6, 0); }
    t.edges(null, 'vide');
    /* 4. Couloir des Tours : on passe dessous, ou on attend que la flèche se brise */
    t.mark('Couloir des Tours'); t.edges('serac');
    { const a = t.s; t.go(84, 19); tour(t, a + 56, { avant: 48 }); t.edel(a + 47, a + 66, 5, { l: 3.9 }); t.spot(a + 26, 0).spot(a + 76, 2); stalactites(t, a + 16); t.bend(-24, 110); }
    { const a = t.s; t.go(112, 28); glace(t, a + 8, a + 34, GLACE, lac(a + 21, 2.4, 12, 3.8)); tour(t, a + 46); glace(t, a + 56, a + 78, GLACE, bande(a + 67, 11, 0.5)); tour(t, a + 92); t.spot(a + 40, -2).spot(a + 84, 1);
      t.edel(a + 38, a + 52, 3, { l: -1.5 }).edel(a + 84, a + 98, 3, { l: -1.5 }); }
    /* 5. L'Avalanche : lac gelé troué de puits, puis la pente craque dans le dos */
    t.go(6, 4, { ease: 3 }).step(-0.8).edges('mont', 'talus'); { const a = dunes(t, 3, 26, 26, -6); t.flat(14); t.spot(a + 26, 0).spot(a + 66, 0); }
    t.mark("L'Avalanche"); t.width(6.2);
    { const a = t.s; t.flat(98); const P = [[a + 27, -3.2], [a + 51, 3.2], [a + 75, -3.2]], margelle = (s, l) => Math.min(...P.map(([x, z]) => (Math.hypot((s - x + 3.5) / 11.5, (l - z) / 4) - 1) * 4));   // neige tassée autour des puits : on peut encore s'écarter
      glace(t, a + 6, a + 88, GLACE, (s, l) => Math.min(9, s - a - 7, a + 87 - s, margelle(s, l)) + bord(s, l)); for (const [x, z] of P) puits(t, x, z, 3.8, 2);
      t.edel(a + 23, a + 31, 3, { l: 2.4 }).edel(a + 47, a + 55, 3, { l: -2.4 }).edel(a + 70, a + 78, 3, { l: 2.4 }); t.spot(t.s - 8, 0); }
    t.edges('mont', 'vide').width(5.7);
    { const a = t.s, A = gl.av = { id: 'av', c: [0, 60, 120, 180, 240, 300].map((x) => a + x), s0: a, fin: 0 };
      t.go(92, 21).go(5, 4, { ease: 3 }).step(-0.7); const d = t.s; t.go(52, -16, { ease: 3 }); const m = t.s; t.go(92, 27).flat(12, { ease: 3 }); const f = t.s; t.go(64, 22); tremplin(t, t.s, 9, 1.3); t.go(9, 16); const r = t.s; crevasse(t, 7, { prof: 40 }); t.step(-0.7).go(7, 0, { ease: 0 }).flat(26);   // la fuite plonge dans un creux : l'élan gagné sert à remonter
      glace(t, a + 38, a + 62, GLACE, lac(a + 50, -2.4, 11, 3.6)); glace(t, d + 20, d + 40, GLACE, lac(d + 30, 2.7, 9, 3.4)); glace(t, m + 46, m + 72, GLACE, lac(m + 59, 2.8, 12, 3.6)); glace(t, f + 24, f + 48, GLACE, lac(f + 36, -2.6, 11, 3.6)); congere(t, f + 46, 2.9);
      t.spot(a + 70, 1.5).spot(d + 14, 0).spot(m + 8, 0).spot(m + 42, 0).spot(m + 86, -1).spot(f + 54, 1.5); t.edel(a + 42, a + 58, 3, { l: 2.8 }).edel(d + 22, d + 44, 3, { l: -2.4 }).edel(m + 50, m + 68, 3, { l: -2.8 }).edel(r - 5, r + 12, 6, { arc: 2.2, v: 2 });
      A.c.forEach((s, i) => t.trigger({ id: A.id + i, s0: s, s1: s + 3 })); A.fin = r + 1.5; gl.fx.push({ id: 'av0', at: 0.05, k: 'craque', s: a - 10, l: -22, y: t.baseH(a) + 10 }, { id: 'av0', at: 0.5, k: 'impact', s: a - 24, l: -26, y: t.baseH(a) + 8, h: 8 });
      t.hazard({ kind: 'avalanche', why: 'avalanche', ko: 0.18, drag: 1.2, buoy: 5, s0: (T, w) => { const q = front(w, A); return q.age > 3.5 ? 1e9 : Math.max(q.f - 24, A.s0 - 48 - (w.coop ? 16 : 0)); }, s1: (T, w) => front(w, A).f, depth: (T, s, y, l, w) => (front(w, A).f + biaisAv(l) - s) * 0.5 }); }
    /* 6. La Cordée : porte à deux, puis la dalle polie et son ruban de neige, la glissoire, le grand saut */
    t.mark('La Cordée'); t.width(LARGE).edges('neve', 'talus'); t.spot(t.s - 6, 0); t.flat(38); porte(t, t.s - 12); t.spot(t.s - 34, 0);
    { t.bend(20, 100); const a = t.s; t.go(97, 33).bend(-22, 84).go(7, 33); const ruban = (s) => { const k = Math.sin((s - a - 8) / 84 * TAU); return 3.05 * Math.sign(k) * Math.min(1, Math.abs(k) * 1.55) ** 1.25 * smooth(a + 4, a + 22, s); }; gl.ruban = { s0: a, s1: a + 104, f: ruban };
      glace(t, a + 6, a + 97, POLIE, (s, l) => Math.abs(l - ruban(s)) - 1.5); for (let k = 0; k < 9; k++) t.edel(a + 14 + k * 9, 0, 1, { l: ruban(a + 14 + k * 9) }); }
    t.edges(null, 'vide').flat(12, { ease: 4 }); t.spot(t.s - 6, 0);   // le virage finit au ras de la crevasse : on s'envole droit
    { const a = t.s; t.go(84, -23, { ease: 7 }); glace(t, a + 10, a + 78, GLACE, (s, l) => Math.min(2.6 - Math.abs(l - 0.4), s - a - 11, a + 77 - s) + bord(s, l)); t.edel(a + 10, a + 70, 6, { l: -3.8 }); t.spot(a + 40, -3.4); }   // toboggan de glace, neige sur les bords pour freiner
    { t.flat(6, { ease: 3 }); tremplin(t, t.s, 8, 1.5); t.flat(8); const a = crevasse(t, 7, { prof: 40 }); t.step(-0.8).flat(7, { ease: 0 }).flat(46); t.edel(a - 4, a + 20, 8, { arc: 3, v: 2 }); t.spot(t.s - 8, 0); }
    { t.edges('neve', 'talus'); const a = dunes(t, 2, 36, 30); t.flat(10); t.spot(a + 36, 0).spot(t.s - 5, 0); }   // deux grosses dunes
    /* 7. Le Balcon : dévers glacé, rafales, vide */
    t.mark('Le Balcon'); t.width(4.7).edges('balcon', 'vide').bend(-30, 140);
    { const a = t.s; t.cross(96, 12, { s: a + 14 }); t.go(118, 17); glace(t, a + 34, a + 60, GLACE, lac(a + 47, 1.5, 12, 4.1)); glace(t, a + 80, a + 108, GLACE, lac(a + 94, 1.2, 13, 4.7)); rafales(t, a + 6, a + 126, { amp: 2.9, dir: 1, per: 5.2, on: 1.8 }); t.spot(a + 69, -1.5).spot(a + 114, 0);   // un trottoir de neige reste contre la paroi
      gl.fleches.push({ s: a + 11, l: 0.4 }, { s: a + 20, l: 0.4 }, { s: a + 71, l: 0.6 }); gl.liseres.push({ s0: a + 26, s1: a + 112, c: 1 }); t.edel(a + 38, a + 56, 4, { l: 2.5 }).edel(a + 84, a + 104, 4, { l: 2.4 }); }
    { t.flat(16); const a = t.s; stalactites(t, a - 8, { L: [2, -2.3, 0.7] }); boules(t, a + 40, a + 130, { v: 6.5, ph: 3, l: 2.1 }); tremplin(t, a + 27, 7, 0.8); t.go(34, 13); crevasse(t, 5.5); t.go(5.5, 0, { ease: 0 }).go(92, 26); t.spot(a + 14, 0); t.edel(a + 31, a + 46, 5, { arc: 1.7, v: 2 }); glace(t, a + 58, a + 118, GLACE, damier(a + 58, 9.5, 3.2, -0.4)); t.spot(a + 54, 0).spot(a + 92, 0);
      rafales(t, a + 48, a + 126, { amp: 2.8, dir: -1, per: 4.6, on: 1.6, ph: 2 }); }
    /* 8. Le Rempart : escalier de glace (pas d'élan sur les paliers), dernière rampe, puis le mur */
    t.width(LARGE).edges('neve', 'talus').go(5, 6, { ease: 2 }).step(-0.9); t.mark('Le Rempart');
    { const a = t.s; t.go(76, -25, { ease: 3 }).flat(9, { ease: 5 }); glace(t, a + 24, a + 44, GLACE, lac(a + 34, 2.5, 9, 3.6)); t.edel(a + 26, a + 66, 3, { l: -2, l2: 0 }); t.spot(a + 16, 0).spot(a + 62, -1); }   // creux-élan : ne pas freiner, le mur attend en bas
    t.bend(28, 150);
    for (let i = 0; i < 3; i++) { const a = t.s, c = i % 2 ? -1 : 1; t.go(13, 46 + i * 3, { ease: 4 }).flat(19, { ease: 3 }); glace(t, a + 14, a + 30, GLACE, (s, l) => Math.min(l * c + 3, s - a - 14.5, a + 29.5 - s) + bord(s, l) * 0.4); t.edel(a + 16, a + 30, 3, { l: -4.1 * c }); if (i === 1) t.spot(a + 24, -4 * c); }
    { const a = dunes(t, 2, 28, 30); t.flat(6); t.spot(a + 28, 0); }
    t.edges(null, 'vide'); { const a = t.s; t.go(116, 32); congere(t, a + 23, 2.7); glace(t, a + 12, a + 34, GLACE, lac(a + 23, -2.6, 10, 3.6)); glace(t, a + 34, a + 56, GLACE, lac(a + 45, 2.8, 10, 3.4)); tour(t, a + 72, { avant: 34 }); glace(t, a + 82, a + 98, GLACE, bande(a + 90, 8, 0.5)); t.spot(a + 6, 0).spot(a + 58, -1.5).spot(a + 100, 0);
      t.edel(a + 15, a + 33, 3, { l: 2.6 }).edel(a + 37, a + 55, 3, { l: -2.6 }).edel(a + 67, a + 79, 3, { l: 3.6 }); }
    t.flat(14, { ease: 4 }).edges('vide'); stalactites(t, t.s - 14); t.go(26, 52, { ease: 6 }).edges('terrasse').go(10, 10, { ease: 3 }).flat(10); t.summit(); t.flat(80);
  },
  /** L'arête sommitale : corniches de plus en plus étroites, vent de plus en plus fort, crevasses de plus en plus larges. */
  endless(t, k, r) {
    const q = Math.min(k - 1, 12), L = Math.max(3.1, 4.7 - q * 0.15), sg = () => (r() < 0.5 ? -1 : 1), c = sg(), vent = (s0, s1, on = 1) => rafales(t, s0, s1, { amp: (2.6 + q * 0.3) * on, dir: sg(), per: 5.4 - q * 0.13, on: 1.5 + q * 0.06, ph: r() * 5 }); let pente = null;
    const M = [
      () => { const a = t.s; pente = a; t.go(86, 19 + q); glace(t, a + 14, a + 36, GLACE, lac(a + 25, c * L * 0.5, 10, L * 0.68)); glace(t, a + 44, a + 72, GLACE, lac(a + 58, -c * L * 0.5, 13, L * 0.7)); vent(a, a + 92); t.spot(a + 40, 0); t.edel(a + 16, a + 34, 3, { l: -c * L * 0.55 }).edel(a + 48, a + 68, 3, { l: c * L * 0.55 }); },   // lacs en quinconce
      () => { const a = t.s, g = 4.2 + q * 0.2; tremplin(t, a + 23, 7, 0.8); t.go(30, 12); crevasse(t, g); t.step(-0.5).go(g, 0, { ease: 0 }).flat(28); vent(a + 14, a + 62, 0.9); t.edel(a + 26, a + 42, 5, { arc: 1.7, v: 2 }); t.spot(t.s - 5, 0); },                                                                                       // saut dans le vent
      () => { const a = t.s; t.width(L - Math.min(0.7, q * 0.1)); t.cross(60, c * (8 + q * 0.7), { s: a + 6 }); t.go(74, 11 + q * 0.6); glace(t, a + 16, a + 60, GLACE, (s, l) => Math.min(l * c + L * 0.42, s - a - 17, a + 59 - s) + bord(s, l)); t.gl.liseres.push({ s0: a + 14, s1: a + 62, c }); t.spot(a + 6, 0); t.edel(a + 20, a + 56, 5, { l: c * L * 0.5 }); t.width(L); },   // dévers glacé, un trottoir de neige en haut
      () => { const a = t.s; t.go(18 + Math.min(q, 6), Math.min(38 + q * 1.5, 55), { ease: 6 }).go(5, 4, { ease: 2 }).step(-0.9).go(12, -16, { ease: 0 }).flat(18); vent(a + 20, a + 58, 0.8); t.spot(t.s - 6, 0); },                                                                                                                  // mur et corniche
      () => { const a = t.s + 16, g = 9 + Math.min(q, 8) * 0.5, d = (c < 0 ? -1 : 1) * (L - 2.2); t.go(16, 8); crevasse(t, g); t.go(g, 6, { ease: 2 }).flat(20); for (let i = 0; i < 3; i++) for (const f of [-1, 1]) pont(t, a + i * g / 3 + (i ? 0.8 : 0), a + (i + 1) * g / 3 - (i < 2 ? 0.8 : 0), f < 0 ? -L + 0.5 : 0.02, f < 0 ? -0.02 : L - 0.5, { tient: Math.max(0.5, 0.8 - q * 0.02) }); t.edel(a, a + g, 4, { l: d * 0.6 }); t.spot(t.s - 6, 0); },   // pont de corniche
      () => { const a = t.s; t.bumps(66, { amp: 0.7 + Math.min(q, 6) * 0.06, wave: 13 }); t.go(66, 12 + q * 0.5); for (let i = 0; i < 4; i++) glace(t, a + 10 + i * 13, a + 19 + i * 13, GLACE, bande(a + 14.5 + i * 13, 6, i % 2 ? 0.5 : -0.5)); t.flat(12); t.spot(t.s - 4, 0); t.edel(a + 6, a + 58, 5, { dy: 1.6 }); },                                            // dos de baleine verglacés
    ];
    for (let i = M.length; i--;) { const j = Math.floor(r() * (i + 1)); [M[i], M[j]] = [M[j], M[i]]; }
    t.edges('vide', 'vide').width(L).bend(c * 26, 150); M[0](); t.go(5, 5, { ease: 3 }).step(-0.6); const d = t.s, D = 54 + Math.min(q, 8) * 3; t.go(D, -17 - Math.min(q, 8), { ease: 3 }).flat(14, { ease: 5 }); glace(t, d + 18, d + 38, GLACE, lac(d + 28, -c * L * 0.5, 9, L * 0.6)); t.edel(d + 14, d + 44, 4, { l: c * L * 0.4 }); t.spot(d + 24, 0).spot(t.s - 5, 0); const p1 = t.s - 9;   // descente-élan
    M[1](); t.flat(12); const p2 = t.s - 11; t.bend(-c * 26, 150); { const a = dunes(t, 3, 28 + (k % 3) * 4, 26 + Math.min(q, 8), 2); t.spot(a + 28, 0); t.flat(12); t.spot(t.s - 4, 0); }   // dunes de crête
    M[2](); t.flat(12); const p3 = t.s - 7; M[3](); const p4 = t.s + 16; t.width(L + 1).go(30, 8).flat(18); t.spot(t.s - 9, 0);
    // obstacles : tirés de k et non de r(), pour garder exactement la même arête
    congere(t, p1, k % 2 ? 1.6 : -1.6, { b: 1.7, drag: 2.4 + q * 0.12 }); if (k % 2) congere(t, p3, -1.6, { b: 1.7 }); else stalactites(t, p2, { L: [-L * 0.5, L * 0.45, -0.3] }); glisseur(t, p4, { A: Math.max(1.8, L - 1.5), per: Math.max(4.2, 6 - q * 0.15), ph: hash(k, 98) * 6 });
    if (pente !== null && k > 1) boules(t, pente + 4, pente + 82, { v: 6 + q * 0.2, ph: hash(k, 99) * 9, l: L * 0.5 });
  },
};
