// La Grande Horloge — hors catégorie. Une seule règle : tout bat la même mesure de six secondes.
import { clamp, lerp, smooth, hash, noise1, noise2 } from '../core/math.js';

const TAU = Math.PI * 2, mod = (x, n) => ((x % n) + n) % n;
const LARGE = 5.25, MESURE = 6, TIC = 1.5;             // demi-largeur ; la mesure compte quatre tics
/** Battement de l'échappement : avance d'un cran par tic, en un quart de seconde (pour tout ce qui n'est que décor). */
const cran = (t) => Math.floor(t / TIC) + smooth(0, 0.28, mod(t, TIC));

/* ============================ mécanismes : tout est fonction pure du temps ============================ */
/** Pendule géant : une lentille de laiton balaie la route d'un bord à l'autre. ph = phase en mesures, A = course de part et d'autre de l. */
function balancier(t, s, { l = 0, A = 4.6, T = MESURE, ph = 0, R = 13, r = 1.3 } = {}) {
  const y0 = t.baseH(s) + r + 0.3, qm = Math.asin(A / R), q = (x) => qm * Math.sin(TAU * (x / T + ph));
  t.solid({ kind: 'lentille', s, l, y: y0, hx: 0.45, hy: r * 0.84, hz: r * 0.84, r, R, mu: 0.2, range: [s - 3, s + 3], q, move: (x, o) => { const a = q(x); o.l = l + R * Math.sin(a); o.y = y0 + R * (1 - Math.cos(a)); o.roll = -a; } });
  t.gl.deco.push({ k: 'potence', s, l, y: y0 + R, W: t.halfW(s), sol: t.baseH(s) }); t.gl.zones.push({ s, l, a: 0.55, b: A + 1.1, al: () => 0.25 }); t.gl.bal.push({ s, q, T });
}
/** Roue dentée couchée, au ras de la route, au-dessus du vide : trois carrés croisés = douze dents. Elle porte et déporte. tours = mesures par tour. */
function rouage(t, s, { R = 9.4, tours = 3, sens = 1, moyeu = false, ph = 0 } = {}) {
  const y = t.baseH(s) + 0.035, trou = 0.79 * R, w = sens * TAU / (tours * MESURE);
  t.add(s - trou, s + trou, (x, l) => (Math.hypot(x - s, l) < trou ? -60 : 0), { wide: true });
  for (let k = 0; k < 3; k++) t.solid({ kind: k ? 'invisible' : 'rouage', s, y: y - 0.35, hx: R * 0.7071, hy: 0.35, hz: R * 0.7071, R, sens, moyeu, mu: 0.95, range: [s - R - 1, s + R + 1], move: (x, o) => { o.yaw = w * x + ph + k * Math.PI / 6; } });
  if (moyeu) t.solid({ kind: 'moyeu', s, y: y + 0.75, hx: 0.55, hy: 0.8, hz: 0.55, mu: 0.1, range: [s - 2, s + 2], move: (x, o) => { o.yaw = w * x; } });
  t.gl.rou.push({ s, R });
}
/** Aiguille géante : pont tournant. Elle marque l'arrêt dans l'axe `pose` s, puis fait un demi-tour ; deux mesures en tout. L = demi-longueur.
 *  Un butoir se dresse à chaque bord tant qu'elle n'est pas en place ; le moyeu rond permet d'y attendre le tour suivant. */
function aiguille(t, s, { L = 11, pose = MESURE, hz = 2.3, ph = 0, T = 2 * MESURE } = {}) {
  const sol = t.baseH(s), y = sol + 0.035, g = L - 0.9, W = t.halfW(s) || LARGE, U = (x) => mod(x + ph * MESURE, T), cap = (x) => { const v = x + ph * MESURE, n = Math.floor(v / T); return Math.PI * (n + smooth(pose, T, v - n * T)); }, range = [s - L - 3, s + L + 3];
  t.gap(2 * g, { s: s - g, depth: 60 });
  t.solid({ kind: 'aiguille', s, y: y - 0.35, hx: L, hy: 0.35, hz, mu: 1, range, move: (x, o) => { o.yaw = cap(x); } });
  for (const k of [0, 1]) t.solid({ kind: 'invisible', s, y: y - 0.36, hx: 3.1, hy: 0.35, hz: 3.1, mu: 1, range, move: (x, o) => { o.yaw = cap(x) + k * Math.PI / 4; } });
  const ferme = (x, fin) => { const u = U(x); return smooth(fin, fin + 0.35, u) * (1 - smooth(T - 0.5, T - 0.1, u)); };
  for (const k of [-1, 1]) t.solid({ kind: 'butoir', s: s + k * (g + 2.1), y: sol - 0.87, hx: 0.24, hy: 0.8, hz: W - 0.3, mu: 0.02, range, move: (x, o) => { o.y = sol - 0.87 + 1.5 * ferme(x, k < 0 ? pose - 2.4 : pose + 0.3); } });
  t.gl.aig.push({ s, L, g, U, cap, T, pose, W });
}
/** Marteau de carillon : frémit et rougit la dalle 1,5 s avant, frappe, remonte. cote : -1 moitié montagne, 1 moitié vallée, 0 toute la route. */
const FRAPPE = 0.26, BAS = 0.45, MONTE = 1.5, PV = 4.9;
function marteau(t, s, { cote = 0, T = MESURE, ph = 0 } = {}) {
  const W = t.halfW(s) || LARGE, a = cote > 0 ? 0.35 : -W - 0.2, b = cote < 0 ? -0.35 : W + 0.1, lh = (a + b) / 2, hz = (b - a) / 2, sol = t.baseH(s), hy = 0.95, lp = -(W + 1.9), bras = lh - lp, d = PV - hy - 0.12, o = T - FRAPPE - BAS - MONTE;
  const u = (x) => mod(x + ph * MESURE, T), lev = (x) => { const v = u(x); if (v < o) return 1.06 + (v > o - 1.5 ? 0.06 * smooth(o - 1.5, o - 0.9, v) + 0.014 * Math.sin(v * 44) : 0); if (v < o + FRAPPE) return 1.12 * (1 - ((v - o) / FRAPPE) ** 2); return v < o + FRAPPE + BAS ? 0 : 1.06 * smooth(o + FRAPPE + BAS, T, v); };
  t.solid({ kind: 'marteau', s, l: lh, y: sol + hy + 0.12, hx: 1.25, hy, hz, bras, d, pitch: Math.atan(t.slope(s, 2)), mu: 0.3, crush: true, range: [s - 4, s + 4], move: (x, q) => { const e = lev(x), c = Math.cos(e), n = Math.sin(e); q.roll = -e; q.l = lp + bras * c + d * n; q.y = sol + PV + bras * n - d * c; } });
  t.gl.zones.push({ s, l: lh, a: 1.3, b: hz, al: (x) => { const v = u(x); return v > o - 1.5 && v < o + FRAPPE + BAS ? 1 : 0; } }); t.gl.deco.push({ k: 'colonne', s, W, sol }); t.gl.coups.push({ s, l: lh, hz, u, o: o + FRAPPE, T });
}
/** Carillon : une rangée de marteaux qui frappent l'un après l'autre à l'allure v. */
const carillon = (t, S, { v = 12, ph = 0, ...o } = {}) => S.forEach((s, i) => marteau(t, s, { ...o, cote: Array.isArray(o.cote) ? o.cote[i % o.cote.length] : o.cote, ph: ph - (s - S[0]) / v / MESURE }));
/** Trappe à deux battants : fermée, elle porte ; elle claque 1,5 s d'alerte puis s'ouvre `ouv` s. */
function trappe(t, s, len, { l0 = -99, l1 = 99, T = MESURE, ouv = 2.4, ph = 0 } = {}) {
  const W = t.halfW(s) || LARGE, a = Math.max(l0, -W - 0.5), b = Math.min(l1, W + 0.5), B = (b - a) / 2, m = s + len / 2, p = Math.atan(t.slope(m, 2)), y = t.baseH(m) + 0.03 - 0.16, o = T - ouv - 0.5, u = (x) => mod(x + ph * MESURE, T);
  const ang = (x) => { const v = u(x); if (v < o) return v > o - 1.5 ? 0.02 * Math.max(0, Math.sin((v - o) * TAU * 2)) : 0; return 1.42 * smooth(o, o + 0.25, v) * (1 - smooth(T - 0.95, T, v)); };
  const al = (x) => { const v = u(x); return v > o - 1.5 && v < T - 0.95 ? 1 : 0; };
  t.add(s, s + len, (x, l) => (l > a && l < b ? -60 : 0), { wide: l0 < -90 && l1 > 90 });
  for (const k of [-1, 1]) t.solid({ kind: 'battant', s: m, y, l: (a + b) / 2, hx: len / 2 + 0.3, hy: 0.16, hz: B / 2, k, al, pitch: p, mu: 0.95, range: [s - 2, s + len + 2], move: (x, q) => { const e = ang(x); q.l = (k < 0 ? a : b) - k * B / 2 * Math.cos(e); q.y = y - B / 2 * Math.sin(e); q.roll = -k * e; } });
  t.gl.trap.push({ s, len, a, b, u, o, T, al });
}
/** Roue à marches : quatre dents plates montées sur une grande roue verticale émergent du sol et déposent au palier supérieur, h m plus haut. Rater une dent = attendre la suivante. */
const NB = 10 * Math.PI / 180, NH = 47 * Math.PI / 180;  // angles auxquels une dent affleure le sol du bas, puis celui du haut
function noria(t, h, { N = 4, tours = 4, hx = 3.6, ph = 0 } = {}) {
  const R = h / (Math.sin(NB) + Math.sin(NH)), a = t.s, y0 = t.baseH(a), yc = y0 + R * Math.sin(NB), sc = a + 3 + hx + R, mur = sc - R * Math.cos(NH) + hx + 0.16, W = t.halfW(a), w = TAU / (tours * MESURE); t.flat(Math.round((mur - a) * 2) / 2, { ease: 2 }).step(h).flat(14, { ease: 0 });
  for (let k = 0; k < N; k++) { const th = (x) => w * x + (k / N + ph) * TAU; t.solid({ kind: 'dent', s: sc, y: y0, hx, hy: 1.25, hz: W - 0.05, mu: 1, range: [sc - R - hx - 1, sc + R + hx + 1], move: (x, o) => { const q = th(x); if (Math.sin(q) < -0.35) o.off = true; o.s = sc - R * Math.cos(q); o.y = yc + 0.02 - 1.25 + R * Math.sin(q); } }); }
  t.solid({ kind: 'granderoue', s: sc, y: yc - 0.35, l: -(W + 1.7), hx: 0.1, hy: 0.1, hz: 0.1, R, N, ph, range: [sc - R - 2, sc + R + 2], move: (x, o) => { o.spin = -(w * x + ph * TAU); } });
  chaine(t, a - 17, a + 1, -1); const J = 11, y2 = 2 * R * Math.sin(NB), gradins = []; let bas = -0.1;   // tampons en gradins : ils suivent l'avancée de la dent, jamais de vide devant les roues
  for (let i = 0; i < J; i++) { const y1 = y2 - 0.05 + i * (h - y2) / J, th = i ? Math.asin(clamp((bas - R * Math.sin(NB)) / R, 0, 1)) : NB, x0 = sc - R * Math.cos(th) + hx + 0.08; if (x0 < mur - 0.02) gradins.push({ x0, y0: bas, y1 }); bas = y1; }
  gradins.forEach((q, i) => t.solid({ kind: i ? 'invisible' : 'tampon', s: (q.x0 + mur) / 2 + 0.15, y: y0 + (q.y0 + q.y1) / 2, hx: (mur - q.x0) / 2 + 0.15, hy: (q.y1 - q.y0) / 2, hz: W + 0.3, mu: 0.03, gradins }));
  t.solid({ kind: 'invisible', s: mur - 0.09, y: y0 + h / 2 - 0.1, hx: 0.09, hy: h / 2 - 0.15, hz: W + 0.4, mu: 0.03 }); t.gl.nor.push({ s: sc, a, mur, R, h, W, y0 }); return { a, haut: t.s };
}
/** Tambour denté : roue verticale enfouie dont les dents dépassent de la chaussée et roulent à v m/s (> 0 vers le haut). */
function tambour(t, s, { R = 5, N = 11, v = 2.6, sort = 0.27 } = {}) {
  const r = 0.36, yc = t.baseH(s) + sort - r - R, w = v / R, W = t.halfW(s) || LARGE, p = Math.atan(t.slope(s, 3));
  for (let k = 0; k < N; k++) t.solid({ type: 'log', kind: 'cran', r, hz: W - 0.25, s, y: yc, mu: 0.9, range: [s - 4, s + 4], move: (x, o) => { const q = p + w * x + k / N * TAU, c = Math.cos(q); if (c < 0.62) { o.off = true; } o.s = s + R * Math.sin(q); o.y = yc + R * c; } });
  t.gl.tam.push({ s, R, W });
}
/** Tapis de chaîne : sens 1 porte (+6 m/s), -1 retient (-4,5 m/s). */
function chaine(t, s0, s1, sens, { l0 = -99, l1 = 99 } = {}) { t.surface(s0, s1, { push: sens > 0 ? 6 : -4.5, l0, l1, paint: sens > 0 ? 'a' : 'b', name: 'chaine' }); t.gl.ch.push({ s0, s1, sens }); }
/** Grand ressort : la plaque du bout détend, vers l'avant et vers le haut, tant qu'on roule dessus. */
function detente(t, s, len, { ax = 9, ay = 5 } = {}) { t.field({ s0: s, s1: s + len, f: (x, p, y, l, o, w) => { if (y < w.terrain.height(p, l) + 1.9) { o.x = ax; o.y = ay; } } }); t.gl.res.push({ s, len }); }
/** Clavettes : quatre touches de laiton se lèvent tour à tour, au tic, et font sauter les roues. */
function touches(t, s, { h = 0.42, ph = 0 } = {}) {
  const W = t.halfW(s) || LARGE, y = t.baseH(s) - 0.06, L = 3, p0 = Math.atan(t.slope(s + 1.5, 1.5));
  for (let k = 0; k < 2; k++) t.solid({ kind: 'touche', s: s + L / 2, y, l: (k - 0.5) * W, hx: L / 2, hy: 0.09, hz: W / 2 - 0.12, mu: 0.9, range: [s - 2, s + L + 2], move: (x, o) => { const u = mod(x + (ph + k / 2) * MESURE, MESURE), a = p0 + h * smooth(0, 0.26, u) * (1 - smooth(0.8, 1.6, u)); o.pitch = a; o.s = s + Math.cos(a) * L / 2; o.y = y + Math.sin(a) * L / 2; } });
}
const bloc = (t, kind, s, l, o = {}) => t.solid({ kind, s, l, dy: o.hy ?? 0.8, hx: 0.6, hy: 0.8, hz: 0.6, mu: 0.3, ...o });

/* ============================ tracé ============================ */
const palier = (t, len, pct = 2) => t.go(len, pct, { ease: Math.min(5, len / 3) }), rampe = (t, len, pct) => t.go(len, pct, { ease: Math.min(7, len / 3) }), descente = (t, len, pct) => t.go(len, -pct, { ease: 9 });
/** Toits bombés en enfilade : une bosse de h m par élément, onde de L m, pente moyenne pct. */
function toits(t, H, L, pct = 1) { H.forEach((h, i) => { const a = t.s; for (let x = 0.25; x < L; x += 0.5) t.go(0.5, pct + h * Math.PI / L * Math.sin(x / L * TAU) * 100, { ease: 0 }); t.gl.toits.push({ s0: a, s1: t.s }); if (i < H.length - 1) t.spot(t.s, 0); }); return t; }
function tremplin(t, len, h) { t.ramp(len, h); t.gl.trem.push({ s0: t.s, s1: t.s + len }); return t; }
/** Complète les emplacements de bidons : jamais plus de 60 m sans, hors des trous, des machines et des murs. */
function relais(t, s0) {
  const G = t.gl, libre = (s) => Math.abs(t.slope(s, 3)) < 0.4 && ![...G.trap.map((q) => [q.s - 2, q.s + q.len + 2]), ...G.rou.map((q) => [q.s - 10, q.s + 10]), ...G.aig.map((q) => [q.s - 14, q.s + 14]), ...G.nor.map((q) => [q.a - 2, q.a + 18]), ...G.res.map((q) => [q.s - 2, q.s + 26]), ...G.coups.map((q) => [q.s - 2, q.s + 2]), ...G.bal.map((q) => [q.s - 2, q.s + 2])].some(([a, b]) => s > a && s < b);
  const S = [s0, ...t.spots.map((p) => p.s).filter((s) => s >= s0), t.s].sort((a, b) => a - b);
  for (let i = 1; i < S.length; i++) for (let a = S[i - 1]; S[i] - a > 60;) { let m = a + Math.min(50, (S[i] - a) / 2); for (let k = 0; k < 24 && !libre(m); k++) m += (k % 2 ? 1 : -1) * (k + 1); if (libre(m)) t.spot(m, 0); a = Math.max(m, a + 20); }
}
/* ============================ bords : balcons et terrasses maçonnés, puis la mer de nuages ============================ */
function bords(t) {
  const large = (s, k) => 1.6 * noise1(s / 21, k);
  const mont = (d, s) => { const e = 10 + large(s, 3) * 1.4; return d < 4.6 ? -0.02 * d : d < e ? 0.75 : d < e + 7 ? -7 : d < e + 18 ? -22 : -120; };
  const mur = (d, s) => { const e = 9 + large(s, 5); return d < 0.6 ? 0 : d < e ? 3.1 : d < e + 8 ? -8 : d < e + 20 ? -26 : -120; };
  const vide = (d, s) => (d < 0.6 ? 0 : d < 3.6 + large(s, 7) * 0.8 ? -14.5 : d < 9 ? -31 : d < 16 ? -48 : -120);
  Object.assign(t.edgeFns, { jardin: mont, muraille: mur, vide, rail: vide });
}
/* ============================ couleurs et formes ============================ */
const C = { creme: '#fff0cf', creme2: '#f4d9a4', laiton: '#efb743', laiton2: '#c98330', bleu: '#2b52c4', bleu2: '#1f3a96', ciel: '#7fb4e6', rouge: '#e0412f', rouge2: '#b02c34', herbe: '#8fb34a', herbe2: '#6f9640', roche: '#e9c48a', nuit: '#33306e' };
/** Roue dentée dressée, rayon 1, n dents, axe z ; blanche : la teinte vient de l'instance. */
function dentee(kit, n, rais) {
  const b = kit.sculpt(), e = 0.17; b.lathe([[0.72, -e / 2], [0.9, -e / 2], [0.9, e / 2], [0.72, e / 2], [0.72, -e / 2]], [0, 0, 0], '#ffffff', { axis: 'z', seg: 26 });
  for (let i = 0; i < n; i++) { const a = i / n * TAU; b.box([0.13, 2 * Math.PI * 0.9 / n * 0.56, e], [Math.cos(a) * 0.94, Math.sin(a) * 0.94, 0], '#ffffff', { rot: [0, 0, a] }); }
  for (let i = 0; i < rais; i++) { const a = i / rais * TAU; b.box([0.62, 0.11, e * 0.6], [Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0], '#e2d6e6', { rot: [0, 0, a] }); } b.cyl(0.2, 0.2, e * 1.5, [0, 0, 0], '#ffffff', { axis: 'z', seg: 14 }); b.cyl(0.09, 0.09, e * 1.9, [0, 0, 0], '#b9a7c9', { axis: 'z', seg: 8 }); return b.geometry();
}
/** Cadran d'émail, axe z, face vers +z. */
function cadran(b, R, y = 0, z = 0, fin = true) {
  if (!fin) { b.cyl(R * 1.12, R * 1.12, R * 0.16, [0, y, z - R * 0.06], C.laiton, { axis: 'z', seg: 14, open: true }); b.cyl(R, R, 0.1, [0, y, z + R * 0.04], C.creme, { axis: 'z', seg: 14 }); b.box([R * 0.1, R * 0.7, 0.3], [0, y + R * 0.3, z + R * 0.05], C.bleu2); b.box([R * 0.55, R * 0.12, 0.3], [R * 0.22, y, z + R * 0.05], C.rouge); return; }
  b.cyl(R * 1.12, R * 1.12, R * 0.16, [0, y, z - R * 0.06], C.laiton, { axis: 'z', seg: 32 }); b.cyl(R, R, 0.1, [0, y, z + R * 0.04], C.creme, { axis: 'z', seg: 32 }); b.torus(R * 0.93, R * 0.045, [0, y, z + R * 0.05], C.bleu, { seg: 32, tseg: 4 }); b.cyl(R * 0.36, R * 0.36, 0.1, [0, y, z + R * 0.05], C.ciel, { axis: 'z', seg: 24 });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.box([R * (i % 3 ? 0.13 : 0.22), R * (i % 3 ? 0.055 : 0.09), 0.12], [Math.cos(a) * R * 0.75, y + Math.sin(a) * R * 0.75, z + R * 0.055], i % 3 ? C.bleu2 : C.rouge, { rot: [0, 0, a] }); }
}
const dome = (b, r, y, c = C.bleu, x = 0, z = 0, seg = 11) => { b.lathe([[r * 1.12, 0], [r * 1.12, r * 0.14], [r, r * 0.16], [r * 0.94, r * 0.5], [r * 0.7, r * 0.86], [r * 0.32, r * 1.08], [0.02, r * 1.2]], [x, y, z], c, { seg }); b.cyl(r * 0.12, 0.02, r * 0.75, [x, y + r * 1.45, z], C.laiton, { seg: 6 }); b.ball(r * 0.13, [x, y + r * 1.26, z], C.laiton, { detail: 0 }); };
/** Tour d'horloge carrée, face vers +z ; h = hauteur du cadran au-dessus du pied, bas = profondeur sous le pied. */
function tourelle(b, r, h, bas = 60, teinte = C.bleu) {
  b.box([r * 2, h + bas, r * 2], [0, (h - bas) / 2, 0], C.creme); for (let y = 2; y < h - r * 1.6; y += 7) b.box([r * 2.14, 0.5, r * 2.14], [0, y, 0], C.laiton); b.both((k) => b.box([r * 0.3, h + bas, r * 2.1], [k * r * 0.9, (h - bas) / 2, 0], C.creme2));
  for (let y = 4.5; y < h - r * 2; y += 7) for (const x of [-0.42, 0.42]) { b.box([r * 0.36, 2.6, 0.3], [x * r, y, r], C.bleu2); b.cyl(r * 0.18, r * 0.18, 0.3, [x * r, y + 1.3, r], C.bleu2, { axis: 'z', seg: 10 }); }
  b.box([r * 2.5, 0.9, r * 2.5], [0, h - r * 1.35, 0], C.laiton); b.box([r * 2.3, r * 2.7, r * 2.3], [0, h, 0], C.creme); cadran(b, r * 0.98, h, r * 1.2); b.box([r * 2.6, 0.9, r * 2.6], [0, h + r * 1.4, 0], C.laiton); dome(b, r * 1.05, h + r * 1.5, teinte);
}
/** La même, vue de très loin. */
function tourette(b, r, h, teinte) { b.box([r * 2, h, r * 2], [0, h / 2, 0], C.creme); b.box([r * 2.5, 1.2, r * 2.5], [0, h - r * 1.35, 0], C.laiton); b.box([r * 2.3, r * 2.7, r * 2.3], [0, h, 0], C.creme); cadran(b, r * 0.98, h, r * 1.2, false); b.box([r * 2.6, 0.9, r * 2.6], [0, h + r * 1.4, 0], C.laiton); b.lathe([[r * 1.12, 0], [r, r * 0.5], [r * 0.6, r], [0.02, r * 1.9]], [0, h + r * 1.5, 0], teinte, { seg: 8 }); }
/** Piton de maçonnerie coiffé d'une pelouse, sommet à y = 0. */
function piton(b, x, y, z, r, h, seed) { const P = [[r * 0.55, -h], [r * 0.62, -h * 0.45], [r * 0.86, -r * 0.5], [r, -r * 0.16], [r, 0]]; b.lathe(P, [x, y, z], seed % 2 ? C.roche : C.creme2, { seg: 9 }); b.cyl(r * 1.03, r * 0.9, r * 0.12, [x, y + r * 0.05, z], C.herbe, { seg: 9 }); b.cyl(r * 0.93, r * 0.93, r * 0.12, [x, y - r * 0.34, z], C.laiton2, { seg: 9 }); }
/** Assemble des pièces posées au sol en un seul maillage. */
function lot(ctx, m) {
  const T = ctx.terrain, b = ctx.kit.sculpt(), o = ctx.toWorld(m, 0, T.baseH(m));
  return { b, pose(s, l, y, yaw, fn) { const p = ctx.toWorld(s, l, y ?? T.height(s, l)); b.at([p.x - o.x, p.y - o.y, p.z - o.z], [0, yaw - p.h, 0], () => fn(b)); }, fin(cast = true, see = 0) { if (!b.parts.length) return; const n = ctx.one(b.mesh({ cast }), m, 0, { y: o.y, yaw: o.h }); if (see) n.userData.see = see; return n; } };
}
/** Un cadran posé dans le monde : ses aiguilles sont animées avec toutes les autres. */
function aiguilles(ctx, s, l, y, yaw, R, z) { const p = ctx.toWorld(s, l, y), a = yaw - p.h; ctx.cad.push({ s, x: p.x + Math.sin(a) * z, y, z: p.z + Math.cos(a) * z, a, R }); }
const topiaire = (b, k) => { b.cyl(0.42, 0.5, 0.5, [0, 0.25, 0], C.bleu, { seg: 8 }); b.cyl(0.09, 0.09, 0.8, [0, 0.8, 0], '#8a5a3a', { seg: 5 }); b.ball(0.75, [0, 1.6, 0], C.herbe2, { detail: 1 }); if (k > 0.5) b.ball(0.48, [0, 2.6, 0], C.herbe, { detail: 1 }); };
const lampadaire = (b) => { b.cyl(0.24, 0.12, 0.6, [0, 0.3, 0], C.laiton2, { seg: 8 }); b.cyl(0.09, 0.07, 4.2, [0, 2.4, 0], C.bleu2, { seg: 6 }); b.cyl(0.62, 0.62, 0.26, [0, 4.8, 0], C.laiton, { axis: 'z', seg: 14 }); b.cyl(0.5, 0.5, 0.3, [0, 4.8, 0], C.creme, { axis: 'z', seg: 14 }); b.box([0.07, 0.4, 0.34], [0, 4.94, 0], C.bleu2); b.box([0.3, 0.07, 0.34], [0.1, 4.8, 0], C.rouge); };
const kiosque = (b) => { b.cyl(2.3, 2.3, 0.5, [0, 0.25, 0], C.creme, { seg: 10 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.cyl(0.16, 0.13, 2.7, [Math.cos(a) * 1.85, 1.8, Math.sin(a) * 1.85], C.laiton, { seg: 6 }); } dome(b, 2.1, 3.1, C.rouge); };
const maison = (b, k) => { const c = k > 0.5 ? C.bleu : C.rouge; b.box([4.6, 3.4, 3.8], [0, 1.6, 0], C.creme); b.plate([[-2.7, 0], [2.7, 0], [1.5, 1.7], [-1.5, 1.7]], 4.4, [0, 3.3, 0], c); b.box([3.2, 0.25, 3.4], [0, 5.05, 0], C.laiton); b.cyl(0.85, 0.85, 0.3, [0, 3.95, 2.2], C.laiton, { axis: 'z', seg: 14 }); b.cyl(0.68, 0.68, 0.34, [0, 3.95, 2.22], C.creme, { axis: 'z', seg: 14 }); b.box([0.08, 0.5, 0.1], [0, 4.15, 2.42], C.bleu2); b.box([0.34, 0.08, 0.1], [0.14, 3.95, 2.42], C.bleu2); for (const x of [-1.35, 1.35]) { b.box([0.95, 1.5, 0.14], [x, 1.6, 1.92], C.laiton); b.box([0.7, 1.25, 0.18], [x, 1.6, 1.94], '#ffdf8a', { unlit: true }); } b.box([0.95, 2.1, 0.16], [0, 1, 1.93], C.bleu2); b.cyl(0.28, 0.24, 1.6, [1.4, 5.6, -0.8], C.rouge2, { seg: 7 }); };
/** Portique d'un pendule : colonne côté montagne, bras en console, roue d'échappement au sommet. */
function potence(b, q) {
  const H = q.y - q.sol, z = -(q.W + 2.6), L = q.l - z + 1.3; b.cyl(1.15, 0.95, 1.6, [0, 0.4, z], C.creme, { seg: 10 }); b.box([1, H + 3, 1], [0, H / 2, z], C.bleu); for (let y = 3; y < H; y += 3.4) b.box([1.22, 0.3, 1.22], [0, y, z], C.laiton); b.box([0.8, 0.95, L], [0, H + 0.75, z + L / 2 - 0.4], C.bleu); b.box([0.95, 0.25, L], [0, H + 1.3, z + L / 2 - 0.4], C.laiton);
  b.box([0.5, 5, 0.5], [0, H - 1.6, z + 2.2], C.laiton2, { rot: [-0.85, 0, 0] }); b.cyl(0.62, 0.62, 1.2, [0, H, q.l], C.rouge, { axis: 'x', seg: 12 }); b.box([0.5, 1.2, 0.5], [0, H + 0.5, q.l], C.laiton2); b.ball(0.75, [0, H + 2.2, z], C.laiton, { detail: 1 }); b.cyl(0.14, 0.02, 1.6, [0, H + 3.4, z], C.laiton, { seg: 6 });
}
/* ============================ décor d'un tronçon ============================ */
function decor(ctx, s0, s1, k) {
  const T = ctx.terrain, G = T.gl, W = (s) => T.halfW(s), dans = (a, b) => (q) => (q.s ?? q.s0) >= a && (q.s ?? q.s0) < b;
  const pris = (s, r) => G.deco.some((q) => Math.abs(q.s - s) < r) || G.nor.some((q) => Math.abs(q.s - s) < r + 9) || G.rou.some((q) => Math.abs(q.s - s) < q.R + 1) || G.aig.some((q) => Math.abs(q.s - s) < q.L + 2) || T.gates.some((q) => Math.abs(q.s - s) < 7) || G.trap.some((q) => Math.abs(q.s + 3 - s) < 6) || G.trem.some((q) => s > q.s0 - 4 && s < q.s1 + 12);
  for (let a = s0, c = Math.round(s0 / 80); a < s1; a += 80, c++) {
    const e = Math.min(a + 80, s1), P = lot(ctx, (a + e) / 2), ici = dans(a, e);
    for (const q of G.deco.filter(ici)) P.pose(q.s, 0, q.sol, 0, (b) => { if (q.k === 'potence') potence(b, q); else { const z = -(q.W + 1.9); b.cyl(1, 0.85, 1.2, [0, 0.3, z - 0.3], C.creme, { seg: 10 }); b.box([0.9, PV + 0.9, 0.9], [-0.95, (PV + 0.9) / 2, z], C.bleu); b.box([0.9, PV + 0.9, 0.9], [0.95, (PV + 0.9) / 2, z], C.bleu); b.cyl(0.45, 0.45, 3.2, [0, PV, z], C.laiton, { axis: 'x', seg: 10 }); b.lathe([[1.5, 0], [1.25, 0.5], [0.95, 1.5], [0.6, 1.9], [0.02, 2]], [0, PV + 1.4, z - 0.4], C.laiton, { seg: 12 }); b.box([2.6, 0.3, 0.7], [0, PV + 1.1, z], C.rouge); } });
    for (let s = Math.ceil(a / 3) * 3; s < e; s += 3) if (T.isRail(s, 1) && T.isRail(s + 3, 1)) { const p = Math.atan((T.baseH(s + 3) - T.baseH(s)) / 3), L = 3.05 / Math.cos(p); P.pose(s, W(s) + 0.3, T.baseH(s), 0, (b) => { b.box([0.34, 1.05, 0.34], [0, 0.5, 0], C.creme); b.at([1.5, (T.baseH(s + 3) - T.baseH(s)) / 2, 0], [0, 0, p], () => { b.box([L, 0.17, 0.36], [0, 0.94, 0], C.laiton); b.box([L, 0.1, 0.12], [0, 0.5, 0], C.bleu); }); }); }
    const mur = T.height(a + 40, -W(a + 40) - 3) > T.baseH(a + 40) + 2;
    for (let j = 0; j < 12; j++) { const i = j % 9, s = a + 80 * hash(c, j, 61), h = hash(c, j, 62), l = -(W(s) + (i < 5 ? 2 + 1.8 * h : 6.6 + 2.3 * h)), y = T.height(s, l), H = T.baseH(s); if (s > e || y < H - 1.5 || pris(s, i < 5 ? 2.5 : 5)) continue; const v = hash(c, j, 63);
      if (i < 5) P.pose(s, l, y, 0, (b) => (v < 0.34 && !mur ? lampadaire(b) : topiaire(b, v))); else if (i < 7 && Math.abs(T.slope(s, 3)) < 0.3 && T.height(s + 2.4, l) > H - 1.6 && s > 30) P.pose(s, l, y - 0.5, -0.3 + 0.3 * v, (b) => (v < 0.3 ? kiosque(b) : maison(b, h))); else P.pose(s, l, y, 0, (b) => topiaire(b, h)); }
    for (const q of G.nor.filter(ici)) P.pose(q.mur, 0, q.y0, 0, (b) => { b.box([0.5, 0.5, W(q.s) * 2 + 0.6], [0.3, q.h - 0.32, 0], C.laiton); for (let i = -2; i <= 2; i++) b.box([0.3, q.h - 3.6, 0.9], [0.12, q.h / 2 + 1.25, i * 2], i % 2 ? C.creme : C.bleu); });
    for (const q of G.res.filter(ici)) P.pose(q.s + q.len + 0.2, 0, T.baseH(q.s + q.len) - 0.6, 0, (b) => { for (const z of [-3.4, 0, 3.4]) { const L = []; for (let i = 0; i <= 40; i++) L.push([Math.cos(i * 0.75) * 0.95 - 0.7, -7 + i * 0.19, z + Math.sin(i * 0.75) * 0.95]); b.tube(L, 0.17, C.rouge, { steps: 90, seg: 5 }); } b.box([1.6, 0.4, W(q.s) * 2 + 0.4], [-0.7, 0.75, 0], C.laiton); });
    for (const g of T.gates.filter(ici)) { P.pose(g.s, 0, T.baseH(g.s), 0, (b) => { b.both((z) => { if (z > 0) { b.box([1, 1.3, 0.8], [0, 0.5, g.W + 1.1], C.creme); b.ball(0.5, [0, 1.5, g.W + 1.1], C.laiton, { detail: 1 }); } else { b.box([1.8, 9, 1.8], [0, 4.4, -g.W - 1.8], C.creme); for (const y of [1, 4.2, 7.6]) b.box([2.1, 0.4, 2.1], [0, y, -g.W - 1.8], C.laiton); dome(b, 1.2, 9, C.rouge, 0, -g.W - 1.8); } }); }); }
    P.fin();
  }
  for (const g of T.gates) if (g.s >= s0 && g.s < s1) [-1, 1].forEach((q, i) => { // plaques en forme de clef de remontage : laiton au repos, rouge vif quand on appuie
    const f = ctx.kit.sculpt(), w = g.W - 0.6; f.box([g.len, 0.07, 0.24], [0, 0, w / 2 - 0.1], '#fff'); f.box([g.len, 0.07, 0.24], [0, 0, 0.1 - w / 2], '#fff'); f.box([0.24, 0.07, w], [g.len / 2, 0, 0], '#fff'); f.box([0.24, 0.07, w], [-g.len / 2, 0, 0], '#fff'); f.cyl(0.55, 0.55, 0.08, [-0.2, 0, 0], '#fff', { seg: 14 }); f.box([1.6, 0.08, 0.3], [0.8, 0, 0], '#fff'); f.both((z) => f.torus(0.5, 0.15, [-1.1, 0, z * 0.6], '#fff', { axis: 'y', seg: 12, tseg: 4 }));
    const off = ctx.kit.glow(C.bleu), on = ctx.kit.glow(C.rouge), m = new ctx.THREE.Mesh(f.geometry(), off); ctx.one(m, g.s - g.plate, q * (w / 2 + 0.35), { y: T.baseH(g.s - g.plate) + 0.06 }); ctx.onFrame(() => { const h = ctx.world.held[g.id + 'gd'[i]] || [0, 0]; m.material = h[0] || h[1] ? on : off; });
  });
  fond(ctx, s0, s1);
}
/** Au-delà des terrasses : engrenages grands comme des immeubles, tours, pitons. */
const TEINTES = ['#f0b742', '#3a63d2', '#ffe9bd', '#e4513a', '#d99a3c'];
function fond(ctx, s0, s1) {
  const T = ctx.terrain, roue = (s, l, y, R, n, i, sens, ph) => { const p = ctx.toWorld(s, l, y); ctx.rou.push({ s, x: p.x, y, z: p.z, h: p.h, R, n, c: TEINTES[i % 5], sens, ph }); };
  for (let a = Math.ceil(s0 / 95) * 95, c; a < s1; a += 95) { // un train de trois roues : grande, petite, grande
    c = Math.round(a / 95); if (T.col !== null && Math.abs(a - T.col - 10) < 70) continue; const R = 11 + 9 * hash(c, 71), l = -(30 + 22 * hash(c, 72)), y = T.baseH(a) - 5 + 9 * hash(c, 73), i = Math.floor(hash(c, 74) * 5), q = 0.35 + 0.9 * hash(c, 75), D = R * 1.44;
    roue(a, l, y, R, 32, i, 1, 0); roue(a + Math.cos(q) * D, l, y + Math.sin(q) * D, R / 2, 16, i + 1, -1, q + Math.PI / 16 + 2 * q); if (hash(c, 76) > 0.4) roue(a - Math.cos(0.5) * D, l - 3, y - Math.sin(0.5) * D, R / 2, 16, i + 2, -1, 0.3);
  }
  for (let a = Math.ceil(s0 / 150) * 150, c; a < s1; a += 150) {
    c = Math.round(a / 150); const P = lot(ctx, a), H = T.baseH(a), nuage = -52; if (T.col === null || a < T.col - 90 || a > T.col + 60) if (hash(c, 81) > 0.25) { const r = 4 + 2.5 * hash(c, 82), h = 13 + 12 * hash(c, 83), l = -(44 + 22 * hash(c, 84)), s = a + 40; P.pose(s, l, H - 6, -0.45, (b) => tourelle(b, r, h, 60, c % 2 ? C.rouge : C.bleu)); aiguilles(ctx, s, l, H - 6 + h, -0.45, r * 0.98, r * 1.32); }
    for (let i = 0; i < 5; i++) { const d = i === 4 ? 1 : -1, l = d * (110 + 330 * hash(c, i, 85)), r = 14 + 26 * hash(c, i, 86), y = H - 34 + 52 * hash(c, i, 87) - (d > 0 ? 36 : 0), s = a + 150 * hash(c, i, 88), v = hash(c, i, 89); P.pose(Math.min(s, T.s - 1), l, y, 0, (b) => { piton(b, 0, 0, 0, r, 90, c + i); if (v < 0.4) b.at([0, 0, 0], [0, -0.5, 0], () => tourette(b, r * 0.24, r * 1.1, i % 2 ? C.bleu : C.rouge)); else if (v < 0.7) dome(b, r * 0.5, 0, i % 2 ? C.rouge : C.bleu, 0, 0, 8); else for (let j = 0; j < 3; j++) b.ball(r * 0.16, [(hash(j, i, 90) - 0.5) * r, r * 0.12, (hash(j, i, 91) - 0.5) * r], C.herbe2, { detail: 0 }); }); }
    P.fin(false, 950);
  }
}
/* ============================ scène : ce qui bat, ce qui flotte ============================ */
function instances(ctx, geo, mat, N, ordre) { const m = new ctx.THREE.InstancedMesh(geo, mat, N); m.frustumCulled = false; m.instanceColor = new ctx.THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3); m.count = 0; if (ordre) m.renderOrder = ordre; ctx.scene.add(m); return m; }
function scene(ctx) {
  const { THREE, kit, terrain: T, stage, world } = ctx; ctx.rou = []; ctx.cad = []; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), K = new THREE.Color(), blanc = kit.mat('#fff', { vertex: true });
  { const e = 44 * Math.PI / 180, z = 118 * Math.PI / 180; stage.sunDir = new THREE.Vector3(Math.cos(e) * Math.cos(z), Math.sin(e), Math.cos(e) * Math.sin(z)); }   // triche d'affiche : le disque dore l'horizon, la lumière vient de derrière la caméra
  const sol = (s) => (T.baseH(Math.max(0, s - 60)) + T.baseH(s) + T.baseH(Math.min(T.s - 1, s + 60))) / 3; let mer = null; ctx.sheet({ y: (t, w) => { const y = sol(w.vehicles[0].p[0]) - 44; mer = mer === null || Math.abs(y - mer) > 25 ? y : lerp(mer, y, 0.02); return mer; }, c1: '#f7c99c', c2: '#ffe2b8', c3: '#fff6e2', scale: 0.0052, speed: [0.006, 0.003], amt: 0.55, amt3: 0.22 });
  const RG = instances(ctx, dentee(kit, 32, 7), blanc, 30), RP = instances(ctx, dentee(kit, 16, 5), blanc, 50);
  const ag = kit.sculpt(); ag.plate([[-0.05, -0.2], [0.05, -0.2], [0.07, 0.55], [0, 1], [-0.07, 0.55]], 0.05, [0, 0, 0], '#fff'); const AG = instances(ctx, ag.geometry(), kit.mat('#fff'), 40);
  const zg = new THREE.BoxGeometry(2, 0.05, 2), Z = instances(ctx, zg, kit.glow('#fff'), 40), CR = [new THREE.Color(C.laiton2), new THREE.Color(C.rouge), new THREE.Color(C.creme)];
  ctx.onFrame((t, dt, { s }) => {
    const n = cran(t); let a = 0, b = 0; for (const r of ctx.rou) { if (r.s < s - 120 || r.s > s + 460) continue; const m = r.n === 32 ? RG : RP, i = r.n === 32 ? a++ : b++; if (i >= m.instanceMatrix.count) continue; Q.setFromEuler(E.set(0, -r.h, r.sens * n * TAU / r.n * 0.5 + r.ph, 'YXZ')); m.setMatrixAt(i, M.compose(V.set(r.x, r.y, r.z), Q, S.set(r.R, r.R, r.R * 0.8))); m.setColorAt(i, K.set(r.c)); }
    RG.count = Math.min(a, 30); RP.count = Math.min(b, 50); let c = 0; for (const q of ctx.cad) { if (q.s < s - 170 || q.s > s + 700 || c > 38) continue; for (const [k, w] of [[0.82, n / 40], [0.55, n / 480 + 0.17]]) { Q.setFromEuler(E.set(0, q.a, -w * TAU, 'YXZ')); AG.setMatrixAt(c, M.compose(V.set(q.x, q.y, q.z), Q, S.set(q.R * (k > 0.6 ? 1 : 1.35), q.R * k, 1))); AG.setColorAt(c++, K.set(k > 0.6 ? C.bleu2 : C.rouge)); } } AG.count = c;
    let z = 0; for (const q of T.gl.zones) { if (q.s < s - 40 || q.s > s + 200 || z > 39) continue; const al = q.al(t), y = T.baseH(q.s), h = T.toWorld(q.s, q.l, y + 0.045, V); Q.setFromEuler(E.set(0, -h, Math.atan(T.slope(q.s, 1)), 'YXZ')); Z.setMatrixAt(z, M.compose(V, Q, S.set(q.a, 1, q.b))); Z.setColorAt(z++, al > 0.5 ? CR[mod(t * 4, 1) < 0.55 ? 1 : 2] : CR[0]); } Z.count = z;
    for (const m of [RG, RP, AG, Z]) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  });
  // cumulus : grappes sur la mer de nuages
  { const G = 22, B = 8, PAS = 95, m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 5), kit.mat('#fff3e0'), G * B); m.frustumCulled = false; ctx.scene.add(m); let vu = null; ctx.onFrame((t, dt, { s }) => { const g0 = Math.floor(s / PAS) - 2; if (g0 === vu) return; vu = g0; for (let i = 0; i < G * B; i++) { const g = g0 + Math.floor(i / B), j = i % B, x = clamp((g + 0.6 * hash(g, 31)) * PAS, 0, T.s - 1), d = mod(g, 5) === 4 ? 1 : -1, e = 70 + 300 * hash(g, 33) ** 1.3, u = (j - (B - 1) / 2) / B, r = (9 + e * 0.05) * (1 - 2.6 * u * u) * (0.7 + 0.6 * hash(g * B + j, 35)), p = ctx.toWorld(x, d * e, T.baseH(x)); m.setMatrixAt(i, M.compose(V.set(p.x + u * (50 + e * 0.3), p.y - 43 + r * 0.35, p.z + (hash(g * B + j, 37) - 0.5) * 24), Q.identity(), S.set(r * 1.25, r * 0.75, r))); } m.instanceMatrix.needsUpdate = true; }); }
  // dirigeables
  { const b = kit.sculpt(); b.lathe([[0.02, -9], [1.6, -7.6], [2.9, -4], [3.3, 0], [2.7, 4.4], [1.3, 7.8], [0.02, 9]], [0, 0, 0], C.creme, { axis: 'x', seg: 12 }); for (const x of [-4.6, 0, 4.4]) b.lathe([[3.02, -0.7], [3.42, 0], [3.02, 0.7]].map(([r, y]) => [r * (x ? 0.93 : 1), y]), [x, 0, 0], C.rouge, { axis: 'x', seg: 12 }); b.box([3, 3.2, 0.2], [-7.6, 2, 0], C.bleu, { shear: -1.2, taper: [0.6, 1] }); b.box([3, 3.2, 0.2], [-7.6, -2, 0], C.bleu, { rot: [Math.PI, 0, 0], shear: -1.2, taper: [0.6, 1] }); b.box([3, 0.2, 6.4], [-7.6, 0, 0], C.bleu); b.box([4.4, 1.3, 1.6], [0.6, -4.1, 0], C.laiton, { bevel: 0.2 }); b.box([3.4, 0.5, 1.7], [0.7, -4, 0], C.nuit); for (const x of [-1, 2]) b.box([0.1, 1.2, 1], [x, -3.2, 0], C.laiton2);
    const m = instances(ctx, b.geometry(), blanc, 3); m.count = 3; ctx.onFrame((t, dt, { s }) => { for (let i = 0; i < 3; i++) { const L = 700, u = mod(t * (3 + i) + i * 260 - s, L), x = clamp(s + u - 60, 0, T.s - 1), l = -(85 + 70 * i), p = ctx.toWorld(x, l, T.baseH(s) + 24 + 13 * i + 2 * Math.sin(t * 0.4 + i * 2)); m.setMatrixAt(i, M.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(0, -p.h + 0.2, 0.03 * Math.sin(t * 0.5 + i), 'YXZ')), S.setScalar(1 + 0.3 * i))); } m.instanceMatrix.needsUpdate = true; }); }
  // poussière et étincelles des coups de marteau
  let av = null; ctx.onFrame((t, dt, { s, view }) => { if (av !== null) for (const q of T.gl.coups) if (Math.abs(q.s - s - 20) < 60) { const u = q.u(t), v = q.u(av); if (v < q.o && u >= q.o && u - q.o < 0.3) { ctx.fx.puff(q.s, T.baseH(q.s) + 0.3, q.l, { n: 9, color: [C.creme, '#ffd98a', C.laiton], size: 0.7, up: 2.4, spread: 4.5, life: 0.7 }); view.shake(null, 0.25); } } av = t; });
  // tour d'ouverture et cadran du col
  { const P = lot(ctx, 58), s = 60, l = -30, h = 23; P.pose(s, l, -4, -0.5, (b) => tourelle(b, 6.4, h, 60)); aiguilles(ctx, s, l, -4 + h, -0.5, 6.3, 8.5); P.fin(true, 500); }
  { const s = T.col + 20, l = -(T.halfW(T.col) + 24), y = T.baseH(T.col) + 9, P = lot(ctx, T.col), R = 17; P.pose(s, l, y, -0.62, (b) => { b.box([20, 90, 7], [0, -52, -4], C.creme); for (let i = 0; i < 5; i++) b.box([21, 0.8, 8], [0, -12 - i * 9, -4], C.laiton); cadran(b, R, 0, 0); b.both((k) => { b.box([4, 34, 5], [k * (R + 4), -6, -2], C.creme); b.box([4.6, 0.8, 5.6], [k * (R + 4), 11, -2], C.laiton); dome(b, 2.4, 11.4, C.rouge, k * (R + 4), -2); }); b.at([0, 0, 0], null, () => { for (let i = 0; i < 9; i++) { const a = Math.PI * (0.12 + 0.76 * i / 8); b.ball(1.1, [Math.cos(a) * (R + 3), Math.sin(a) * (R + 3), -1], i % 2 ? C.bleu : C.laiton, { detail: 1 }); } dome(b, 4, R + 2, C.bleu, 0, -2); }); }); aiguilles(ctx, s, l, y, -0.62, R * 0.98, R * 0.08 + 0.5); P.fin(true, 700); }
  { const tx = kit.canvasTex(640, 300, (g, w, h) => { g.fillStyle = C.creme; g.fillRect(0, 0, w, h); g.strokeStyle = C.bleu; g.lineWidth = 12; g.strokeRect(16, 16, w - 32, h - 32); g.fillStyle = C.bleu2; g.textAlign = 'center'; g.font = '400 70px Staatliches, "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('La Grande Horloge', w / 2, 112); g.font = '700 88px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(Math.round(3120 + T.baseH(T.col)).toLocaleString('fr-FR') + ' m', w / 2, 204); g.font = '600 40px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillStyle = C.rouge; g.fillText('hors catégorie', w / 2, 256); });
    const b = kit.sculpt(); b.both((k) => b.box([0.24, 3.9, 0.24], [k * 1.95, 1.95, -0.1], C.laiton2)); b.box([4.7, 2.3, 0.14], [0, 2.75, 0], C.bleu); b.box([4.9, 0.2, 0.4], [0, 4, 0], C.laiton); const g = new THREE.Group(), f = new THREE.Mesh(new THREE.PlaneGeometry(4.48, 2.1), new THREE.MeshBasicMaterial({ map: tx })); f.position.set(0, 2.75, 0.085); g.add(b.mesh(), f); ctx.one(g, T.col + 4, -T.halfW(T.col) - 2, { yaw: -0.4 }); }
}
/* ============================ mécanismes, vus de près ============================ */
const seul = (b) => b.mesh();
const looks = {
  lentille(kit, o) { const b = kit.sculpt(), r = o.r; b.lathe([[0.01, -0.5], [r * 0.7, -0.5], [r * 1.02, -0.14], [r * 1.02, 0.14], [r * 0.7, 0.5], [0.01, 0.5]], [0, 0, 0], C.laiton, { axis: 'x', seg: 20 }); b.both((k) => { b.cyl(r * 0.62, r * 0.62, 0.06, [k * 0.51, 0, 0], C.rouge, { axis: 'x', seg: 18 }); b.cyl(r * 0.34, r * 0.34, 0.08, [k * 0.53, 0, 0], C.creme, { axis: 'x', seg: 14 }); }); b.box([0.26, o.R - r * 0.9, 0.3], [0, (o.R + r * 0.9) / 2, 0], C.creme); for (const y of [2.4, 3.4]) b.box([0.42, 0.24, 0.5], [0, y, 0], C.rouge); return seul(b); },
  rouage(kit, o) { const b = kit.sculpt(), R = o.R, r = R * 0.86; b.cyl(r * 0.94, r, 0.7, [0, 0, 0], C.laiton, { seg: 36 }); b.cyl(r * 0.5, r * 0.5, 0.72, [0, 0.012, 0], C.creme, { seg: 28 }); b.cyl(r * 0.42, r * 0.42, 0.74, [0, 0.02, 0], C.laiton, { seg: 24 }); for (let i = 0; i < 12; i++) { const a = Math.PI / 4 + i * Math.PI / 6; b.box([R * 0.2, 0.7, R * 0.24], [Math.cos(a) * R * 0.9, 0, -Math.sin(a) * R * 0.9], C.laiton2, { rot: [0, a, 0] }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, q = r * 0.74; b.at([Math.cos(a) * q, 0.365, -Math.sin(a) * q], [0, a - o.sens * Math.PI / 2 + Math.PI, 0], () => b.plate([[-1, -0.7], [0.2, -0.7], [1.1, 0], [0.2, 0.7], [-1, 0.7], [-0.1, 0]], 0.03, [0, 0, 0], i % 2 ? C.bleu : C.rouge, { rot: [-Math.PI / 2, 0, 0] })); } if (!o.moyeu) b.cyl(1, 0.9, 0.78, [0, 0.02, 0], C.rouge, { seg: 6 }); b.cyl(1.6, 1.3, 40, [0, -20.4, 0], C.bleu, { seg: 10 }); b.cyl(2.6, 1.6, 2, [0, -1.4, 0], C.laiton2, { seg: 10 }); return seul(b); },
  moyeu(kit) { const b = kit.sculpt(); b.cyl(0.9, 0.7, 0.4, [0, -0.6, 0], C.bleu, { seg: 8 }); b.cyl(0.62, 0.5, 1.2, [0, 0, 0], C.rouge, { seg: 8 }); b.cyl(0.8, 0.8, 0.2, [0, 0.62, 0], C.laiton, { seg: 8 }); b.ball(0.5, [0, 0.95, 0], C.laiton, { detail: 1 }); return seul(b); },
  aiguille(kit, o) { const b = kit.sculpt(), L = o.hx, z = o.hz; b.box([L * 2, 0.7, z * 2], [0, 0, 0], C.bleu); b.both((k) => b.box([L * 2.01, 0.74, 0.3], [0, 0.005, k * (z - 0.14)], C.laiton)); b.cyl(3.6, 3.4, 0.72, [0, 0.008, 0], C.laiton, { seg: 22 }); b.cyl(2.7, 2.7, 0.75, [0, 0.01, 0], C.creme, { seg: 20 }); b.cyl(1.2, 1.2, 0.78, [0, 0.012, 0], C.rouge, { seg: 12 }); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) b.plate([[-0.9, -1.3], [0, -1.3], [0.9, 0], [0, 1.3], [-0.9, 1.3], [0, 0]], 0.03, [k * (4.9 + i * 2.1), 0.365, 0], i === 2 ? C.rouge : C.creme, { rot: [-Math.PI / 2, 0, k > 0 ? 0 : Math.PI] }); b.cyl(2, 1.5, 44, [0, -22.4, 0], C.creme, { seg: 10 }); b.cyl(3.2, 1.9, 2.4, [0, -1.6, 0], C.laiton2, { seg: 12 }); return seul(b); },
  butoir(kit, o) { const b = kit.sculpt(), n = 8, w = o.hz * 2 / n; for (let i = 0; i < n; i++) b.box([0.44, 0.95, w], [0, 0.2, -o.hz + (i + 0.5) * w], i % 2 ? C.creme : C.rouge); b.box([0.54, 0.16, o.hz * 2], [0, 0.72, 0], C.laiton); for (const k of [-0.8, 0, 0.8]) b.box([0.3, 1.4, 0.3], [0, -0.1, k * o.hz], C.laiton2); return seul(b); },
  marteau(kit, o) { const b = kit.sculpt(), z = o.hz, y = o.hy; b.lathe([[y * 0.86, -z], [y * 1.12, -z + 0.12], [y * 1.12, -z + 0.5], [y * 0.95, -z + 0.62], [y * 0.95, z - 0.62], [y * 1.12, z - 0.5], [y * 1.12, z - 0.12], [y * 0.86, z], [0.01, z], [0.01, -z], [y * 0.86, -z]], [0, 0, 0], C.laiton, { axis: 'z', seg: 8, rot: [0, 0, Math.PI / 8] }); for (const k of [-0.45, 0, 0.45]) b.cyl(y * 1.05, y * 1.05, 0.34, [0, 0, k * z], C.rouge, { axis: 'z', seg: 8, rot: [0, 0, Math.PI / 8] }); b.box([0.5, o.d, 0.5], [0, o.d / 2, 0], C.creme); b.box([0.55, 0.6, o.bras + 0.4], [0, o.d, -o.bras / 2 + 0.2], C.creme); b.box([0.7, 0.75, 0.8], [0, o.d, 0], C.laiton2); b.cyl(0.6, 0.6, 1, [0, o.d, -o.bras], C.rouge, { axis: 'x', seg: 12 }); return seul(b); },
  battant(kit, o) { const G = new kit.THREE.Group(), L = o.hx * 2, z = o.hz, b = kit.sculpt(); b.box([L, 0.32, z * 2], [0, 0, 0], C.laiton2); b.box([L - 0.5, 0.05, z * 2 - 0.4], [0, 0.15, 0], C.bleu); b.both((k) => b.cyl(0.22, 0.22, 0.7, [k * L * 0.32, 0.02, o.k * z], C.laiton, { axis: 'x', seg: 8 })); const n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i < n; i++) b.box([0.42, 0.05, z * 1.5], [(i + 0.5) / n * (L - 0.6) - L / 2 + 0.3, 0.165, 0], C.creme, { rot: [0, 0.5, 0] });
    const a = kit.sculpt(); a.box([L - 0.45, 0.05, z * 2 - 0.35], [0, 0.175, 0], C.rouge, { unlit: true }); a.box([0.7, 0.06, z * 1.3], [0, 0.18, 0], C.creme, { unlit: true }); const q = a.mesh(); q.visible = false; G.add(b.mesh(), q); G.userData.anim = (t) => { q.visible = o.al(t) > 0 && mod(t * 4, 1) < 0.6; }; return G; },
  dent(kit, o) { const b = kit.sculpt(), x = o.hx, z = o.hz, y = o.hy - 0.35; b.box([x * 2, 0.7, z * 2], [0, y, 0], C.laiton, { bevel: 0.1 }); b.box([x * 2 - 0.5, 0.06, z * 2 - 0.6], [0, y + 0.335, 0], C.creme); for (let i = 0; i < 6; i++) b.box([0.18, 0.07, z * 2 - 1.2], [(i - 2.5) * x * 0.3, y + 0.34, 0], C.laiton2); b.box([x * 1.96, 1.8, z * 1.96], [0, y - 1.25, 0], C.rouge); for (let i = 0; i < 4; i++) b.box([x * 1.99, 1.8, 0.5], [0, y - 1.26, (i - 1.5) * z * 0.5], C.creme); b.cyl(0.42, 0.42, 1.9, [0, y, -z - 0.8], C.rouge, { axis: 'z', seg: 10 }); return seul(b); },
  granderoue(kit, o) { const b = kit.sculpt(), R = o.R; b.at([0, 0, 0], null, () => { b.lathe([[R * 0.9, -0.3], [R * 1.1, -0.3], [R * 1.1, 0.3], [R * 0.9, 0.3], [R * 0.9, -0.3]], [0, 0, 0], C.bleu, { axis: 'z', seg: 40 }); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; b.box([0.8, 0.72, 0.6], [Math.cos(a) * R * 1.15, Math.sin(a) * R * 1.15, 0], C.bleu, { rot: [0, 0, a] }); } for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.box([R * 0.92, 0.5, 0.36], [Math.cos(a) * R * 0.46, Math.sin(a) * R * 0.46, 0], i % 2 ? C.laiton : C.creme, { rot: [0, 0, a] }); } b.cyl(1.2, 1.2, 1, [0, 0, 0], C.laiton, { axis: 'z', seg: 14 }); b.cyl(0.6, 0.6, 1.2, [0, 0, 0], C.rouge, { axis: 'z', seg: 8 }); }); return seul(b); },
  cran(kit, o) { const b = kit.sculpt(); b.cyl(o.r, o.r, o.hz * 2, [0, 0, 0], C.laiton, { axis: 'z', seg: 8 }); for (const k of [-0.7, 0, 0.7]) b.cyl(o.r * 1.06, o.r * 1.06, 0.4, [0, 0, k * o.hz], C.rouge, { axis: 'z', seg: 8 }); return seul(b); },
  touche(kit, o) { const b = kit.sculpt(), x = o.hx, z = o.hz; b.box([x * 2, 0.18, z * 2], [0, 0, 0], C.bleu); b.box([0.5, 0.2, z * 2], [x - 0.25, 0.005, 0], C.rouge); b.box([x * 1.2, 0.2, 0.3], [-0.2, 0.005, 0], C.creme); b.box([x * 1.9, 1.6, z * 1.9], [0, -0.88, 0], C.laiton2); return seul(b); },
  tampon(kit, o) { const b = kit.sculpt(), w = o.hz * 2 / 9, G = o.gradins, m = (G[0].y0 + G[0].y1) / 2; for (const [k, q] of G.entries()) if (k % 2 === 0) { const y1 = (G[k + 1] || q).y1, x = q.x0 - G[0].x0 - o.hx, L = o.hx - x; for (let i = 0; i < 9; i++) b.box([L, y1 - q.y0 - 0.02, w - 0.05], [x + L / 2, (q.y0 + y1) / 2 - m, -o.hz + (i + 0.5) * w], (i + (k >> 1)) % 2 ? C.creme : C.rouge); } return seul(b); },
  cheminee(kit, o) { const b = kit.sculpt(); b.box([1.2, 1.5, 1.2], [0, 0, 0], C.rouge); b.box([1.4, 0.22, 1.4], [0, 0.74, 0], C.creme); b.cyl(0.4, 0.34, 0.5, [0, 1.05, 0], C.laiton, { seg: 8 }); b.box([1.34, 0.2, 1.34], [0, -0.55, 0], C.creme); return seul(b); },
  porte(kit, o) { const b = kit.sculpt(), y = o.hy, z = o.hz; for (let i = -3; i <= 3; i++) b.box([0.3, y * 2, 0.34], [0, 0, i * z / 3.3], i % 2 ? C.bleu : C.laiton); for (const h of [-0.8, 0.86]) b.box([0.46, 0.4, z * 2], [0, h * y, 0], C.laiton); b.cyl(1.25, 1.25, 0.44, [0, 0.1, 0], C.creme, { axis: 'x', seg: 20 }); b.torus(1.25, 0.16, [0, 0.1, 0], C.rouge, { axis: 'x', seg: 20 }); b.box([0.5, 1, 0.12], [0, 0.55, 0], C.bleu2); b.box([0.5, 0.12, 0.7], [0, 0.1, 0.3], C.bleu2); return seul(b); },
};
/* ============================ sons ============================ */
const tete = (w) => Math.max(0, ...w.vehicles.map((v) => v.p[0]));
function sonner(L, t, s0) {
  const g = t.gl, n = (q) => (q.s ?? q.s0) >= s0;
  if (!s0) L.push({ name: 'vent', type: 'boucle', s: 0, l: 0, range: 1e6, when: () => 0.16 }, { name: 'bois', type: 'coup', s: (T, w) => tete(w) + 44, l: -14, range: 64, when: (T) => (mod(T, TIC) < 0.2 ? 0.3 : 0) }, { name: 'cloche', type: 'coup', s: (T, w) => tete(w) + 40, l: -20, range: 64, when: (T) => (mod(T, MESURE) < 0.3 ? 0.3 : 0) });   // le tic-tac suit le meneur, une cloche marque la mesure
  for (const q of g.coups.filter(n)) L.push({ name: 'presse', type: 'coup', s: q.s, l: q.l, range: 60, when: (T) => { const u = q.u(T) - q.o; return u >= 0 && u < 0.3 ? 1 : 0; } }, { name: 'cloche', type: 'coup', s: q.s, l: q.l - 0.5, range: 80, when: (T) => { const u = q.u(T) - q.o; return u >= 0 && u < 0.3 ? 1 : 0; } });
  for (const q of g.trap.filter(n)) L.push({ name: 'alarme', type: 'coup', s: q.s, l: 0, range: 45, when: (T) => (q.al(T) && q.u(T) < q.o && mod(q.u(T) - q.o, 0.5) < 0.25 ? 0.6 : 0) }, { name: 'bois', type: 'coup', s: q.s, l: 1, range: 45, when: (T) => { const u = q.u(T) - q.o; return u >= 0 && u < 0.3 ? 1 : 0; } });
  for (const q of [...g.ch.filter(n).map((c) => (c.s0 + c.s1) / 2), ...g.rou.filter(n).map((c) => c.s), ...g.nor.filter(n).map((c) => c.s), ...g.tam.filter(n).map((c) => c.s)]) L.push({ name: 'convoyeur', type: 'boucle', s: q, l: 0, range: 45, when: () => 0.7 });
  for (const q of g.res.filter(n)) L.push({ name: 'geyser', type: 'coup', s: q.s + q.len, l: 0, range: 50, when: (T, w) => (w.vehicles.some((v) => v.p[0] > q.s && v.p[0] < q.s + q.len) ? 1 : 0) });
  for (const q of t.gates) if (q.s >= s0) L.push({ name: 'cloche', type: 'coup', s: q.s, l: 0, range: 60, when: (T, w) => (w.fired[q.id] !== undefined ? 1 : 0) });
}

/** Façades : [mur, arcade] par section, pour que chaque quartier de l'horloge ait sa couleur. */
const FACADES = [['#f3d096', '#2446b0'], ['#f3d096', '#2446b0'], ['#4a78d8', '#ffeec8'], ['#e2664a', '#ffe2ae'], ['#f0c258', '#a83a3c'], ['#3557c0', '#f2b63c'], ['#f7e3bd', '#d8473a'], ['#d9583f', '#2446b0'], ['#5b86dc', '#ffeec8']];
let BORNES = [];                                       // abscisses des sections (pour la seule peinture)
const lin = (h) => `vec3(${[1, 3, 5].map((i) => (((parseInt(h.slice(i, i + 2), 16) / 255 + 0.055) / 1.055) ** 2.4).toFixed(3)).join(',')})`;

export default {
  id: 'horloge', name: 'La Grande Horloge', cat: 'Hors catégorie', alt: 3120,
  devise: 'Ici, c\'est l\'heure qui décide.', piege: 'Le temps : pendules, trappes et marteaux battent la même mesure de six secondes, et le vide n\'attend pas.',
  conseils: ['Écoute : quatre tics font une mesure, et chaque machine revient au même tic.', 'Dalle qui clignote en rouge : le marteau ou la trappe part dans une seconde et demie.', 'Sur un rouage, vise le côté qui te porte et corrige la dérive au volant.'],
  g: 11, terrain: { seed: 77, W: LARGE, edgeFns: { jardin: () => 0, muraille: () => 0 } }, looks,
  pal: {
    sky: ['#2f7cc4', '#8fd0dc', '#ffe3ad'], cloud: '#fff4dc', cloudAmt: 0.4, sun: '#fff8dd', halo: '#ffc765', sunAz: -46, sunEl: 13, sunSize: 0.06,
    fog: '#ffdba6', fogD: 0.00085, shade: '#8c80cc', light: '#fff8ea',
    ground: '#93b84c', ground2: '#a9ca5b', rock: '#f3d096', rock2: '#e6b874', rockAt: 0.34, track: '#fff0d0', track2: '#f8dcae', edge: '#d9962f', ruts: 1,
    a: '#2f5bd0', b: '#df4431', c: '#efb743', pole: '#2b52c4', pole2: '#fff0cf', dust: '#f6dcae',
  },
  ui: { fond: '#1f3a96', encre: '#fff0cf', accent: '#f2b63c' },
  far: null, weather: { n: 130, color: '#fff3c4', size: 0.06, fall: -0.12, sway: 1.1, wind: [0.5, 0.2] },
  vue: { s: 20, l: 0, yaw: 54, h: 5.4, d: 25, up: 7, look: 14 },
  musique: { bpm: 160, gamme: 'eolien', base: 'D', humeur: 'mécanique d\'horloge, clavecin, carillon et kick au quart de seconde' },
  sons: [],
  shader: { get color() { return `
    vec3 mu1=${lin(FACADES[0][0])},ar1=${lin(FACADES[0][1])}; ${BORNES.map((x, i) => (i ? `if(q.x>${x.toFixed(1)}){mu1=${lin(FACADES[i % 9][0])};ar1=${lin(FACADES[i % 9][1])};}` : '')).join('')}
    float al=abs(l),e=-d;
    bool face=rk>.5&&d>.012;
    if(face){ float u=abs(N.x)>.86?l:q.x, U=mod(u,6.)-3., V=mod(vWY,8.), top=4.4+sqrt(max(0.,2.9-U*U)); c=mu1*mix(1.,.86,step(.72,n2));                    // façades : arcades bleues, bandeaux de laiton
      if(vFogDepth<260.){ float A=step(abs(U),1.7)*step(1.3,V)*step(V,top), B=step(abs(U),2.05)*step(1.,V)*step(V,top+.4); c=mix(c,vec3(1.,.93,.78),B); c=mix(c,ar1*mix(.72,1.,step(U,-.2)),A); c=mix(c,cE,step(V,.55)); }
      c=mix(c,mix(vec3(1.,.93,.78),cE,step(.035,d)),step(d,.05)); }
    else if(d>.35&&d<30.){ c=mix(cG,cG2,step(.5,fract((q.x+l*.5)*.16))); c=mix(c,vec3(1.,.93,.78),step(d,.9)); }
    float sg=step(.5,vP.x)-step(.5,vP.y), z=step(.5,vP.z), tu=step(.5,vP.x)*z;
    if(tr>.5&&abs(sg)<.5&&z<.5){ float p=fract(q.x+.05), m1=step(p,.13)*step(.3,e)*step(e,.85), m5=step(fract((q.x+.13)/5.),.056)*step(.3,e)*step(e,1.6); c=mix(c,cA,max(m1,m5)); }                      // la chaussée est graduée comme un cadran : une minute par mètre
    if(z>.5&&tu<.5&&!face&&d<.3){ c=mix(cC,cC*vec3(1.05,1.12,1.3),step(.55,n1*.5+n2*.5)); c=mix(c,cE*.86,max(step(fract(q.x/3.),.03),step(abs(fract(l/3.5)-.5),.018))); }
    if(tu>.5&&!face&&d<.3){ vec2 p=vec2(q.x*.8,l*.9); p.y+=.5*step(1.,mod(floor(p.x),2.)); vec2 f=fract(p)-vec2(0.,.5); float h=h21(floor(p)); c=mix(cA,cA*vec3(1.35,1.22,1.12),step(.6,h)); c=mix(c,cA*vec3(.6,.62,.8),step(.62,length(f*vec2(.62,1.))+.1*step(.9,f.x))); c=mix(c,cC,step(e,.35)); }   // tuiles en écailles
    if(!face&&abs(sg)>.5&&tu<.5){ float w=abs(al-2.62); vec3 k=sg>0.?cA:cB; c=mix(vec3(1.,.9,.7),k,step(.5,fract((q.x+sg*w*1.15-uT*(sg>0.?6.:-4.5))/3.))); c=mix(c,cE*.8,step(2.3,w)); }`; } },
  scene, decorate: decor,
  build(t) {
    this.sons.length = 0; t.gl = { deco: [], zones: [], bal: [], rou: [], aig: [], coups: [], trap: [], nor: [], tam: [], ch: [], res: [], toits: [], trem: [] }; bords(t);
    t.paintFn = (s, l, h, P, q, d) => { if (d < 0.35 && t.gl.toits.some((z) => s > z.s0 && s < z.s1)) P[q + 1] = P[q + 3] = 1; };
    let a; const spot = (d = 8, l = 0) => t.spot(t.s - d, l), laiton = (s0, s1) => t.surface(s0, s1, { paint: 'c' });
    /* 1. Le Parvis : la mesure s'apprend sans vide, un seul balancier */
    t.mark('Le Parvis'); t.edges('jardin', 'rail'); palier(t, 26, 3); t.bend(-20, 110); spot(4); toits(t, [1.5, 1.9], 28, 4);
    a = t.s; rampe(t, 44, 28); spot(4); a = t.s; palier(t, 42); balancier(t, a + 22, { A: 4.2 }); t.edel(a + 12, a + 34, 3); spot(5);
    a = t.s; descente(t, 46, 15); t.spot(a + 20, 0).edel(a + 14, a + 40, 3, { l: 2.4, l2: -2.4 }); t.flat(8); spot(3); rampe(t, 40, 40); a = t.s; palier(t, 26); touches(t, a + 12); spot(5);
    /* 2. Les Toits : tuiles bleues, cheminées, première trappe (d'un seul côté) */
    t.mark('Les Toits'); t.edges('jardin', 'vide'); a = t.s; toits(t, [2.2, 3, 2.4], 30, 3); palier(t, 8); spot(3); a = t.s; palier(t, 26); trappe(t, a + 10, 6, { l0: 0 }); t.edel(a + 8, a + 18, 3, { l: 2.6, v: 2 }); spot(4);
    rampe(t, 40, 42); spot(2); palier(t, 10); a = t.s; t.bend(24, 90); descente(t, 62, 25); for (const [d, l] of [[16, 2.4], [32, -2.4], [48, 2.2]]) bloc(t, 'cheminee', a + d, l); t.edel(a + 12, a + 52, 5, { l: -1.5, l2: -2 }); t.spot(a + 24, 0); t.flat(9); spot(4);
    toits(t, [3, 3.8], 34, 8); palier(t, 8); spot(3); rampe(t, 27, 54); palier(t, 22); spot(8); a = t.s; descente(t, 30, 16); t.flat(6); spot(3);
    /* 3. Les Balanciers */
    t.mark('Les Balanciers'); t.edges('muraille', 'vide'); a = t.s; t.bend(20, 100); rampe(t, 92, 33); [24, 42, 60, 78].forEach((d, i) => { balancier(t, a + d, { ph: i * 0.3 - 0.25, A: 4.8 }); t.edel(a + d - 3, a + d + 3, 2, { l: i % 2 ? 3 : -3 }); }); t.spot(a + 10, 0).spot(a + 51, 0);
    a = t.s; palier(t, 34); balancier(t, a + 14, { l: -2.6, A: 2.7, R: 11 }); balancier(t, a + 22, { l: 2.6, A: 2.7, R: 11, ph: 0.5 }); t.edel(a + 10, a + 26, 4); spot(5);
    a = t.s; descente(t, 44, 24); t.spot(a + 24, 0).edel(a + 12, a + 38, 3); toits(t, [3.2, 4.2], 34, 5); palier(t, 8); spot(3);
    a = t.s; t.bend(-20, 90); rampe(t, 66, 42); balancier(t, a + 26, { A: 5 }); balancier(t, a + 44, { A: 5, ph: 0.35 }); t.spot(a + 12, 0); palier(t, 22); spot(8);
    /* 4. Le Ressort : descente en spirale, détente, rebonds */
    t.mark('Le Ressort'); t.edges('jardin', 'vide'); a = t.s; t.bend(-48, 120); descente(t, 88, 27); t.bend(20, 60); chaine(t, a + 30, a + 52, -1, { l0: 0 }); chaine(t, a + 56, a + 78, -1, { l1: 0 }); t.spot(a + 26, 0).spot(a + 70, 1.5).edel(a + 30, a + 50, 3, { l: -2.8 }).edel(a + 56, a + 76, 3, { l: 2.8 });
    a = t.s; t.go(16, -4); spot(6); detente(t, t.s + 1, 7); tremplin(t, 8, 1.4); t.flat(8, { ease: 3 }); a = t.s; t.gap(8, { depth: 60 }); t.edel(a - 5, a + 18, 6, { arc: 3, v: 2 }); t.flat(8, { ease: 0 }).step(-0.8); descente(t, 34, 14); t.flat(12); spot(5);
    toits(t, [3.4, 4.4, 3.2], 32, 5); palier(t, 12); spot(4); a = t.s; rampe(t, 34, 46); a = t.s; palier(t, 42); trappe(t, a + 26, 5.5, { l0: -LARGE + 3.6 }); t.edel(a + 25, a + 33, 3, { l: 1.5, v: 2 }); spot(5);
    /* 5. Les Rouages couchés */
    t.mark('Les Rouages'); t.edges('jardin', 'vide'); a = t.s; t.flat(30, { ease: 4 }); laiton(a + 4, a + 29); rouage(t, a + 18, { tours: 3.5 }); t.edel(a + 9, a + 25, 4, { l: 2.6 }); spot(2);
    a = t.s; rampe(t, 42, 42); tambour(t, a + 16); t.spot(a + 26, 0); a = t.s; t.bend(20, 60); palier(t, 12); spot(6); a = t.s; t.flat(50, { ease: 4 }); laiton(a + 4, a + 48); rouage(t, a + 17, { tours: 1.7, sens: -1 }); rouage(t, a + 34.5, { tours: 1.7, sens: 1, ph: Math.PI / 12 }); t.edel(a + 9, a + 43, 6, { l: -2.6, l2: 2.6 }); spot(2);
    a = t.s; t.bend(-16, 70); descente(t, 52, 22); touches(t, a + 30, { ph: 0.25 }); t.spot(a + 18, 0).edel(a + 10, a + 46, 4); t.flat(8); spot(3);
    a = t.s; t.go(58, 32); chaine(t, a + 5, a + 28, 1, { l0: 0 }); chaine(t, a + 5, a + 28, -1, { l1: 0 }); chaine(t, a + 31, a + 54, 1, { l1: 0 }); chaine(t, a + 31, a + 54, -1, { l0: 0 }); t.edel(a + 8, a + 25, 3, { l: 2.6 }).edel(a + 34, a + 51, 3, { l: -2.6 }); t.spot(a + 29.5, 0);
    a = t.s; t.flat(34, { ease: 5 }); laiton(a + 5, a + 30); rouage(t, a + 18, { tours: 1.6, moyeu: true }); t.edel(a + 12, a + 24, 3, { l: 3, v: 2 }); spot(2); toits(t, [2.7, 3.3], 32, 3); palier(t, 6); spot(3);
    /* 6. Le Carillon : la porte à deux remonte le poids moteur, puis les marteaux */
    t.mark('Le Carillon'); t.edges('muraille', 'rail'); a = t.s; t.flat(40, { ease: 5 }); t.gate(a + 32); t.spot(a + 8, 0); t.bend(22, 110); t.edges(null, 'vide').width(4.7);
    a = t.s; t.go(86, 29); carillon(t, [a + 20, a + 33, a + 46, a + 59, a + 72], { cote: [1, -1, 0, 1, -1], v: 1e9 }); [20, 33, 46, 59, 72].forEach((d, i) => t.edel(a + d - 2, a + d + 2, 2, { l: i % 2 ? 2.7 : -2.7 })); t.spot(a + 9, 0).spot(a + 39, 0).spot(a + 80, 0);
    palier(t, 14); spot(5); a = t.s; descente(t, 66, 26); carillon(t, [a + 28, a + 50], { v: 13, cote: [1, -1] }); t.edel(a + 24, a + 32, 3, { l: -2.7 }).edel(a + 46, a + 54, 3, { l: 2.7 }); t.spot(a + 12, 0).spot(a + 39, 0); t.flat(8); spot(3); rampe(t, 30, 55); palier(t, 20); spot(6); a = t.s; toits(t, [3.6, 4.4], 34, 4); balancier(t, a + 34, { A: 4.6, ph: 0.1 }); palier(t, 8); spot(3);
    a = t.s; rampe(t, 46, 44); t.spot(a + 24, 0); a = t.s; palier(t, 54); marteau(t, a + 27, { ph: 0.3 }); marteau(t, a + 43, { ph: 0.08 }); t.spot(a + 12, 0); spot(5);
    /* 7. L'Aiguille */
    t.mark("L'Aiguille"); t.edges('jardin', 'vide'); a = t.s; t.bend(-24, 100); descente(t, 44, 28); t.spot(a + 22, 0).edel(a + 10, a + 38, 3); a = t.s; t.flat(62, { ease: 5 }); laiton(a + 16, a + 46); aiguille(t, a + 31); t.edel(a + 23, a + 39, 5, { v: 2 }); t.spot(a + 12, 0); spot(6);
    a = t.s; t.bend(20, 80); rampe(t, 62, 41); balancier(t, a + 24, { A: 4.6, ph: 0.25 }); tambour(t, a + 42, { v: 3 }); t.spot(a + 12, 0); a = t.s; palier(t, 44); trappe(t, a + 10, 5.5, { l0: -1.6 }); trappe(t, a + 26, 5.5, { l1: 1.6, ph: 0.5 }); t.edel(a + 9, a + 17, 3, { l: -2.7 }).edel(a + 25, a + 33, 3, { l: 2.7 }); spot(6);
    toits(t, [3.2, 4, 3.2], 29, 3); palier(t, 6); spot(3);
    /* 8. La Crémaillère : roues à marches et murs, puis le cadran */
    t.mark('La Crémaillère'); t.edges('muraille', 'vide'); palier(t, 24); spot(4); { const n = noria(t, 5.4); t.edel(n.haut - 10, n.haut - 4, 3); t.spot(n.haut - 3, 0); } rampe(t, 30, 55); palier(t, 20); spot(8);
    a = t.s; t.bend(-18, 90); descente(t, 56, 29); t.spot(a + 26, 0).edel(a + 12, a + 48, 4); t.flat(6); spot(2); rampe(t, 29, 54); a = t.s; palier(t, 44); balancier(t, a + 8, { A: 4.8, ph: 0.5 }); balancier(t, a + 19, { A: 4.8, ph: 0.75 }); spot(5); { const n = noria(t, 5.4, { ph: 0.125 }); t.edel(n.haut - 10, n.haut - 4, 3); t.spot(n.haut - 3, 0); }
    a = t.s; rampe(t, 66, 42); marteau(t, a + 20, { cote: 1 }); marteau(t, a + 34, { cote: -1, ph: 0.25 }); marteau(t, a + 48, { cote: 1, ph: 0.5 }); t.spot(a + 8, 0).spot(a + 41, 0); palier(t, 10); a = t.s; t.flat(33, { ease: 3 }); laiton(a + 3, a + 30); rouage(t, a + 17, { tours: 1.4, sens: -1, ph: 0.2 }); t.edel(a + 10, a + 24, 3, { l: -2.8, v: 2 }); spot(3); a = t.s; descente(t, 30, 22); t.flat(5); spot(2); t.edges('jardin', 'jardin').width(LARGE); rampe(t, 32, 57); palier(t, 8); t.summit(); t.flat(84);
    BORNES = t.marks.map((m) => m.s); BORNES.push(t.col + 40); relais(t, 24); sonner(this.sons, t, 0);
  },
  /** Les Heures sup' : la même mécanique, resserrée d'un cran à chaque tour. */
  endless(t, k, r) {
    const q = Math.min(k - 1, 10), s0 = t.s, sg = () => (r() < 0.5 ? -1 : 1), spot = (d = 6, l = 0) => t.spot(t.s - d, l); let a, c = sg(), virage = 0; if (k === 1) { t.mark('Les Heures sup\''); t.edges('jardin', 'vide'); }
    const tourne = () => { const d = virage ? -virage : c * (14 + 8 * r()); virage = virage ? 0 : d; t.bend(d, 90); };
    tourne(); a = t.s; rampe(t, 62, 30 + q); balancier(t, a + 22, { A: 4.6, ph: r() }); balancier(t, a + 44, { A: 4.6, ph: r() }); t.edel(a + 18, a + 48, 4, { l: c * 2.5 }); t.spot(a + 8, 0).spot(a + 33, 0); palier(t, 14); spot();
    toits(t, [3, 3.4 + q * 0.1, 3.8 + q * 0.1].slice(1), 31, 2); palier(t, 8); spot(3);
    const M = [
      () => { a = t.s; t.flat(36, { ease: 5 }); t.surface(a + 5, a + 34, { paint: 'c' }); rouage(t, a + 19, { tours: Math.max(1.6, 2.6 - q * 0.12), sens: c, moyeu: k > 3 }); t.edel(a + 12, a + 26, 4, { l: 2.8 * c }); spot(3); },
      () => { a = t.s; palier(t, 40, 0); trappe(t, a + 10, 5.5, { l0: 0, ph: r() }); trappe(t, a + 24, 5.5, { l1: 0, ph: r() }); t.edel(a + 9, a + 16, 3, { l: -2.7 }).edel(a + 23, a + 30, 3, { l: 2.7 }); spot(4); },
      () => { a = t.s; t.flat(58, { ease: 5 }); t.surface(a + 14, a + 46, { paint: 'c' }); aiguille(t, a + 30, { ph: r() }); t.edel(a + 22, a + 38, 5, { v: 2 }); t.spot(a + 9, 0); spot(5); },
    ];
    M[k % 3](); tourne(); a = t.s; descente(t, 52 + q * 2, 24 + q * 0.4); chaine(t, a + 22, a + 42, -1, c < 0 ? { l1: 0 } : { l0: 0 }); t.edel(a + 14, a + 46, 5, { l: -c * 2.6 }); t.spot(a + 18, -c); t.flat(9); spot(3);
    rampe(t, 27, Math.min(58, 48 + q * 2)); palier(t, 18); spot(6); a = t.s; t.go(24 + 13 * Math.min(5, 2 + k), 20 + q * 0.7); const n = Math.min(5, 2 + k); carillon(t, Array.from({ length: n }, (_, i) => a + 18 + i * 13), { cote: [c, -c], v: 1e9, ph: r() }); for (let i = 0; i < n; i++) t.edel(a + 17 + i * 13, a + 19 + i * 13, 1, { l: (i % 2 ? c : -c) * 2.7 }); t.spot(a + 6, 0).spot(t.s - 4, 0);
    palier(t, 12); spot(4); if (k % 2) { a = t.s; rampe(t, 36, 34); tambour(t, a + 18, { v: 3 }); t.spot(a + 28, 0); palier(t, 16); } else { palier(t, 12); spot(3); const z = noria(t, 5.4, { ph: r() }); t.spot(z.haut - 3, 0); }
    a = t.s; descente(t, 40, 20 + q * 0.5); t.spot(a + 20, 0); t.flat(12); spot(4); relais(t, s0); sonner(this.sons, t, s0);
  },
};
