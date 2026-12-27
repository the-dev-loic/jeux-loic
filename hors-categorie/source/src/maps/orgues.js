// Les Grandes Orgues : un canyon de grès où le vent joue de la pierre.
// Code couleur : sable clair rayé = ça souffle ; pierre nue sous les tuyaux = abri ; filets turquoise = ça porte ; rouge et crème = ça balaye.
import { smooth, lerp, clamp, hash, bell, noise2 } from '../core/math.js';

const TAU = Math.PI * 2, HP = Math.PI / 2;
/* ================= le vent ================= */
const cyc = (t, c) => { const u = (t / c.T + c.ph) % 1; return u < 0 ? u + 1 : u; };
/** Force de la rafale, 0 à 1 (pendant la fin du cycle). */
const rafale = (t, c) => { const u = cyc(t, c); return smooth(c.o, c.o + 0.35 / c.T, u) * smooth(1, 1 - 0.4 / c.T, u); };
/** Annonce : la manche à air se tend pendant les 1,8 s qui précèdent, puis retombe. */
const tension = (t, c) => { const u = cyc(t, c); return Math.max(0.72 * smooth(c.o - 1.8 / c.T, c.o - 0.5 / c.T, u), rafale(t, c)) * smooth(1, 1 - 0.3 / c.T, u); };
/** Part exposée au point s (0 à l'abri des tuyaux). */
const expose = (c, s, l) => { let e = smooth(c.s0, c.s0 + 2, s) * smooth(c.s1, c.s1 - 2, s); for (const [a, b, m = 99] of c.abris) if (l < m) e *= 1 - smooth(a - 0.8, a + 0.8, s) * smooth(b + 0.8, b - 0.8, s); return e; };
/** Zone de rafales sur [s0, s1] : ax le long de la piste, az en travers (+ = vers le vide). abris : [début, fin, l max]. */
function vent(t, s0, s1, { az = 7, ax = 0, T = 5.6, ph = 0, o = 0.68, abris = [], mu = 0.66, sol = true } = {}) {
  const c = { kind: 'vent', s: (s0 + s1) / 2, l: 0, s0, s1, L: 0, az, ax, T, ph, o, abris }; t.deco.push(c);
  if (sol) { let a = s0; for (const [b, d, m] of [...abris, [s1, s1]]) { if (b - a > 1) t.surface(a, b, { mu, roll: 0.03, paint: ax ? 'b' : 'a', name: 'sable soufflé', dust: '#fbe3b4' }); if (m !== undefined && d > b) t.surface(b, d, { mu, roll: 0.03, l0: m, paint: 'b', name: 'sable soufflé', dust: '#fbe3b4' }); a = d; } }
  t.field({ s0, s1, f: (x, s, y, l, out) => { const e = rafale(x, c); if (e <= 0) return; const k = e * expose(c, s, l); out.z = az * k; out.x = ax * k; } }); return c;
}
/** Colonne d'air ascendante de rayon R : elle souffle sans arrêt et porte les sauts. */
function ascendance(t, s, l, { R = 3, a = 8, h = 7, fond = 0 } = {}) {
  const y0 = t.baseH(s), c = { kind: 'ascendance', s, l, R, h: h + fond, y: y0 - fond }; t.deco.push(c);
  t.field({ s0: s - R, s1: s + R, f: (x, p, y, q, out) => { const u = y - y0; if (u > h || Math.hypot(p - s, q - l) > R) return; out.y = a * smooth(h, h * 0.5, u) * (0.88 + 0.12 * Math.sin(x * 1.7 + s)); } }); return c;
}
/** Tornade de sable : elle soulève et jette du côté où elle va. mode 'traverse' : va et vient en travers ; 'descend' : dévale la piste en changeant de couloir. */
const oeil = (t, c, o = {}) => {
  const u = cyc(t, c), k = Math.floor(t / c.T + c.ph) & 1 ? -1 : 1;
  if (c.mode === 'traverse') { const v = clamp(u / 0.8, 0, 1); o.l = k * lerp(-12.5, 12.5, v); o.s = c.s + 3 * Math.sin(v * TAU); o.f = smooth(0, 0.13, u) * smooth(0.8, 0.69, u); o.d = k; }
  else { const v = clamp(u / 0.86, 0, 1); o.s = lerp(c.s1, c.s0, v); o.l = 2.3 * k * Math.sin(v * TAU * c.n); o.f = smooth(0, 0.13, u) * smooth(0.86, 0.8, u); o.d = k * (Math.cos(v * TAU * c.n) > 0 ? 1 : -1); } return o;
};
const OE = {};
function tornade(t, s0, s1, { mode = 'traverse', T = 8, ph = 0, R = 3.2, n = 1.5 } = {}) {
  const c = { kind: 'tornade', s: (s0 + s1) / 2, l: 0, s0, s1, mode, T, ph, R, n }; t.deco.push(c);
  t.field({ s0: s0 - R - 3, s1: s1 + R + 3, f: (x, s, y, l, out) => { const e = oeil(x, c, OE); if (e.f < 0.5) return; const dx = s - e.s, dz = l - e.l, d = Math.hypot(dx, dz); if (d > R || y - t.baseH(s) > 5) return; const k = e.f * smooth(R, R * 0.45, d), i = 1 / Math.max(d, 0.3); out.y = 25 * k; out.x = -dz * 9 * i * k; out.z = (dx * 5 * i + 17 * e.d) * k; } }); return c;
}
/* ================= obstacles ================= */
/** Moulin au bord de la piste : ses ailes balayent la file de gauche ; la droite reste libre. gros : hélice à trois pales au-dessus de toute la route. */
function moulin(t, s, { T = 9, ph = 0, gros = false } = {}) {
  const W = t.halfW(s), R = gros ? 7.6 : 8, n = gros ? 3 : 4, y = t.baseH(s) + (gros ? 8.15 : 8.2), l = gros ? 0 : -W - 1.9, c = { kind: 'moulin', s, l, y, R, n, T, ph, gros }; t.deco.push(c); const r0 = R * 0.2, hy = (R - r0) / 2, m = (R + r0) / 2;
  for (let i = 0; i < n; i++) t.solid({ kind: 'invisible', id: t.id('aile'), s, l, y, hx: 0.16, hy, hz: R * 0.085, mu: 0.25, range: [s - 1.5, s + 1.5], move: (x, o) => { const a = TAU * ((gros ? -1 : 1) * (x / T + ph) + i / n); o.roll = a; o.y = y + Math.cos(a) * m; o.l = l + Math.sin(a) * m; } }); return c;
}
/** Rocher en équilibre sur sa cheminée : il oscille, tombe, dévale sa file et se brise en bas. */
const OSC = 1.7, SAUT = 0.9;
const chute = (x, c, o) => { const u = cyc(x, c) * c.T, v = u - OSC; o.u = u; if (v < 0) { o.s = c.s1; o.l = c.l0; o.h = c.haut; o.roll = 0.13 * Math.sin(u * 9) * smooth(0, OSC, u); return o; } const w = clamp(v / SAUT, 0, 1); o.s = c.s1 - c.v * Math.max(0, v - SAUT * 0.5); o.l = lerp(c.l0, c.l, smooth(0, 1, w)); o.h = lerp(c.haut, 0, w * w); o.roll = 0; return o; };
function rocher(t, s0, s1, l, { ph = 0, v = 7.5, r = 1 } = {}) {
  const D = (s1 - s0) / v + SAUT * 0.5, W = t.halfW(s1), c = { kind: 'rocher', s: s1, s0, s1, l, l0: -W - 1.6, haut: 4.2, r, v, T: OSC + D + 1.6, ph }; t.deco.push(c); const q = {};
  t.solid({ type: 'ball', kind: 'rocher', id: t.id('roc'), r, s: s1, l: c.l0, dy: r, mu: 0.6, crush: true, range: [s0 - r - 1, s1 + r + 1], move: (x, o, w) => { chute(x, c, q); if (q.u > OSC + D) { o.off = true; return; } const b = w.terrain.baseH(q.s), g = w.terrain.height(q.s, clamp(q.l, -W, W)); o.s = q.s; o.l = q.l; o.y = Math.max(b + q.h, g + (q.h > 0 ? q.h : 0)) + r; o.roll = q.roll; o.spin = Math.max(0, s1 - q.s) / r; } }); return c;
}
/** Pont suspendu : n lattes de 2,4 m qui se balancent d'un bout à l'autre ; plus le vent souffle, plus il danse. */
const PAS = 2.4;
const latte = (x, c, i, o) => { const u = (i + 0.5) / c.n, b = 4 * u * (1 - u), w = TAU * x / c.per + c.ph * TAU - u * 1.3; o.dy = -c.fl * b + 0.1 * b * Math.sin(w * 1.7); o.dl = c.amp * b * Math.sin(w); o.roll = -c.amp * 0.11 * b * Math.cos(w + 0.5); o.pitch = -4 * c.fl * (1 - 2 * u) / (c.n * PAS); return o; };
function pont(t, n, { amp = 0.6, per = 4.4, ph = 0, hz = 2.7, fl = 1.1, pct = 0 } = {}) {
  const L = n * PAS, s = t.s + 1, p = Math.atan(pct / 100), q = {}; t.go(L + 2, pct, { ease: 1 }); t.gap(L, { s }); const c = { kind: 'pont', s: s + L / 2, l: 0, L, s0: s, n, amp, per, ph, hz, fl, y: t.baseH(s), pct: pct / 100 }; t.deco.push(c);
  for (let i = 0; i < n; i++) { const x0 = s + PAS * (i + 0.5); t.solid({ kind: 'invisible', id: t.id('latte'), s: x0, l: 0, dy: -0.16, hx: PAS / 2 - 0.04, hy: 0.16, hz, mu: 0.95, range: [x0 - 2, x0 + 2], move: (x, o) => { latte(x, c, i, q); o.y += q.dy; o.l = q.dl; o.roll = q.roll; o.pitch = p + q.pitch; } }); } return c;
}
/** L'arche rongée : ses dalles tombent une demi-seconde après le passage, puis l'ascendance du gouffre les remonte. */
const TOMBE = (u) => (u < 0 ? 0 : 6 * smooth(0, 2, u) * smooth(6.2, 4, u));
function arche(t, n, { pas = 3.2, hz = 2.6, l = () => 0, delai = 0.45, pct = 5 } = {}) {
  const L = n * pas + 0.4, s = t.s + 0.5, p = Math.atan(pct / 100); t.go(L + 1, pct, { ease: 4 }); t.gap(L, { s }); const c = { kind: 'arche', s: s + L / 2, l: 0, L, D: [], hz, pas, delai, y: t.baseH(s + L / 2) }; t.deco.push(c);
  for (let i = 0; i < n; i++) { const x0 = s + 0.2 + pas * (i + 0.5), z = l(i), id = t.id('dalle'); t.trigger({ id, s0: x0 - pas / 2 + 0.1, s1: x0 + pas / 2 - 0.1, l0: z - hz - 0.3, l1: z + hz + 0.3, y0: -1, y1: 3 }); c.D.push(t.solid({ kind: 'invisible', id: id + 'x', s: x0, l: z, dy: -0.8, hx: pas / 2 - 0.05, hy: 0.8, hz, pitch: p, mu: 1, move: (x, o, w) => { const f = w.fired[id]; if (f === undefined) return; const u = x - f - delai; o.y -= TOMBE(u); o.roll = u > 0 ? 0.06 * Math.sin(u * 3 + i) * bell(u / 6.2) : 0; } })); } return c;
}
/** Le gouvernail du Grand Moulin barre la route ; les deux plaques font pivoter le moulin, qui l'emporte vers l'amont. */
const PIVOT = 1.7;
function gouvernail(t, s) {
  t.gate(s, { h: 3.2, hx: 0.3 }); const g = t.gates.at(-1), o = t.solids.at(-1), hz = o.hz, y = o.y; o.range = [s - 2, s + 2 * hz + 1];
  o.move = (x, q, w) => { const u = w.since(g.id); if (u < 0) return; const a = 1.52 * smooth(0, PIVOT, u); q.yaw = a; q.s = s + hz * Math.sin(a); q.l = -hz + hz * Math.cos(a); q.y = y; }; t.deco.push({ kind: 'grandmoulin', s, l: 0, id: g.id, W: g.W });
}

/* ================= verbes de tracé (avancent le curseur) ================= */
const sable = (t, s0, s1, o = {}) => t.surface(s0, s1, { roll: 0.12, mu: 0.85, paint: 'c', name: 'sable rouge', dust: '#e8794a', ...o });
const palier = (t, len = 14, pct = 8, l = 0) => t.go(len, pct).spot(t.s - Math.min(6, len / 2), l);
/** Collines rondes : n bosses de h m tous les w m. */
const collines = (t, n, h, w, l = 0, ed = true) => { const N = Math.round(w * 2), a = t.s; t.go(3, 0, { ease: 3 }); for (let i = 0; i < n; i++) for (let j = 0; j < N; j++) t.go(0.5, 100 * Math.PI * h / w * Math.sin((j + 0.5) / N * TAU), { ease: 0 }); for (let i = 0; i < n; i++) { const c = a + 3 + w * (i + 0.5); if (i % 2 === 0) t.spot(c, l); if (ed) t.edel(c - w * 0.12, c + w * 0.2, 2, { l, arc: 0.9 }); } return t; };
/** Dunes : dos long au vent, face courte et raide sous le vent. */
const dunes = (t, n, h, w, l = 0) => { const N = Math.round(w * 2), a = t.s, k = 0.62; t.go(3, 0, { ease: 3 }); for (let i = 0; i < n; i++) for (let j = 0; j < N; j++) { const u = (j + 0.5) / N; t.go(0.5, u < k ? 50 * Math.PI * h / (w * k) * Math.sin(u / k * Math.PI) : -50 * Math.PI * h / (w * (1 - k)) * Math.sin((u - k) / (1 - k) * Math.PI), { ease: 0 }); } for (let i = 0; i < n; i++) { const c = a + 3 + w * (i + k); if (i % 2 === 0) t.spot(c - w * 0.3, l); t.edel(c - 3, c + w * 0.3, 3, { l, arc: 1.1 }); } return t; };
/** Vraie descente, entrée et sortie arrondies. */
const plonge = (t, len, pct, { l = 0, n = Math.round(len / 15) } = {}) => { const a = t.s; t.go(len, -pct, { ease: 13 }); for (let d = 22; d < len - 8; d += 44) t.spot(a + d, l); if (n) t.edel(a + 12, a + len - 6, n, { l }); return t; };
/** Emplacements de bidon manquants : comble les intervalles trop longs, hors obstacles et murs. */
function comble(t, de = 0) { const S = t.spots.filter((p) => p.s >= de).sort((a, b) => a.s - b.s); for (let i = 1; i < S.length; i++) { const a = S[i - 1].s, d = S[i].s - a, n = Math.ceil(d / 50) - 1; for (let j = 1; j <= n; j++) for (const e of [0, 5, -5, 10, -10, 15]) { const s = a + d * j / (n + 1) + e; if (t.slope(s, 3) < 0.46 && !t.deco.some((c) => c.kind !== 'vent' && c.kind !== 'rocher' && c.kind !== 'tornade' && Math.abs(c.s - s) < (c.L || 4) / 2 + 3)) { t.spot(s); break; } } } }
const bruits = (D) => D.flatMap((c) => {
  if (c.kind === 'vent') { const n = Math.max(1, Math.round((c.s1 - c.s0) / 60)); return Array.from({ length: n }, (_, i) => ({ name: 'vent', type: 'boucle', s: lerp(c.s0, c.s1, (i + 0.5) / n), l: -4, range: 48, when: (t) => 0.06 + 0.45 * tension(t, c) + 0.49 * rafale(t, c) })); }
  if (c.kind === 'tornade') return [{ name: 'vent', type: 'boucle', s: c.s, l: 0, range: 55, when: (t) => { const o = oeil(t, c, {}); return o.f * (c.mode === 'traverse' ? smooth(13, 2, Math.abs(o.l)) : 0.9); } }];
  if (c.kind === 'ascendance') return [{ name: 'vent', type: 'boucle', s: c.s, l: c.l, range: 26, when: () => 0.55 }];
  if (c.kind === 'moulin') return [{ name: 'bois', type: 'coup', s: c.s, l: c.l, range: 46, when: (t) => { const u = ((t / c.T + c.ph) * c.n + (c.gros ? 0.12 : 0.6)) % 1; return u < 0.15 ? 1 : 0; } }];
  if (c.kind === 'pont') return [{ name: 'bois', type: 'coup', s: c.s, l: 0, range: 32, when: (t) => (((t / c.per + c.ph) * 2) % 1 < 0.15 ? 0.6 : 0) }];
  if (c.kind === 'arche') return [{ name: 'craquement', type: 'coup', s: c.s, l: 0, range: 50, when: (t, w) => (w && c.D.some((o) => { const u = w.since(o.id.slice(0, -1)); return u >= 0 && u < 0.3; }) ? 1 : 0) }, { name: 'vent', type: 'boucle', s: c.s, l: 0, range: 26, when: () => 0.4 }];
  if (c.kind === 'rocher') return [{ name: 'craquement', type: 'coup', s: c.s, l: c.l0, range: 55, when: (t) => { const u = cyc(t, c) * c.T; return u > 0.1 && u < 0.6 ? 0.7 : 0; } }, { name: 'roche', type: 'coup', s: c.s, l: c.l, range: 60, when: (t) => { const u = cyc(t, c) * c.T - OSC - SAUT; return u > 0 && u < 0.4 ? 1 : 0; } }];
  if (c.kind === 'grandmoulin') return [{ name: 'bois', type: 'coup', s: c.s, l: -5, range: 60, when: (t, w) => { const u = w ? w.since(c.id) : -1; return u >= 0 && u < 0.5 ? 1 : 0; } }]; return [];
});

/* ================= bords propres à la map ================= */
const pose = (a, h, d) => h * smooth(a, a + 0.7, d);
const EDGES = {
  // gradins de grès : marches décalées par blocs de 6 m
  gradin: (d, s) => { const k = Math.floor(s / 6), e = (i) => hash(k, i, 3) * 1.3, f = (i) => 0.75 + 0.5 * hash(k, i); return pose(1.6 + e(1), 1.3 * f(1), d) + pose(5.5 + e(2), 1.8 * f(2), d) + pose(11 + 2 * e(3), 2.4 * f(3), d) - 0.22 * Math.max(d - 16, 0); },
  // cour plate au pied des moulins, puis gradins
  cour: (d, s) => 0.04 * Math.min(d, 6) + pose(8 + hash(Math.floor(s / 6), 4), 1.6, d) + pose(14, 2.2, d) - 0.2 * Math.max(d - 18, 0),
  dune: (d, s) => 0.5 * Math.min(d, 3) + 0.17 * clamp(d - 3, 0, 14) - 0.2 * Math.max(d - 17, 0) + noise2(s * 0.05, d * 0.09, 5) * Math.min(d, 16) * 0.12,
  // ourlet bas : retient un peu, ne cache pas la piste à la caméra
  ourlet: (d) => (d < 1.5 ? 0.42 * Math.sin(HP * Math.min(d / 1.1, 1)) : 0.42 - 1.4 * Math.min(d - 1.5, 16) - 0.6 * Math.max(d - 17.5, 0)),
  // rebord franc de 70 cm : arrête une dérive, laisse voir les roues
  muret: (d) => (d < 1.7 ? 0.7 * Math.min(d / 0.5, 1) : 0.7 - 1.3 * Math.min(d - 1.7, 16) - 0.6 * Math.max(d - 17.7, 0)),
  falaise: (d, s) => { const k = Math.floor(s / 5); return 1.6 * Math.min(d, 1.4) + 2.4 * clamp(d - 1.4, 0, 1.3 + hash(k, 2)) - 0.24 * Math.max(d - 6, 0); },
};
/* ================= palette et sol ================= */
const PAL = {
  sky: ['#087f9c', '#27b3bd', '#d6f0d8'], cloud: '#fff6df', cloudAmt: 0.5, sun: '#fffbe6', halo: '#fff0bd', sunAz: 62, sunEl: 50, sunSize: 0.045,
  fog: '#f0d3a8', fogD: 0.00062, shade: '#8f4a86', light: '#fff8ea',
  ground: '#cf5a34', ground2: '#dd7440', rock: '#b23f31', rock2: '#cc5637', rockAt: 0.3,
  track: '#f1c888', track2: '#e0ad6c', edge: '#fff0cb', ruts: 1, a: '#fff0c4', b: '#ffe6ac', c: '#d9582f',
  far: '#b5493a', far2: '#d06a44', cap: '#e79a5c', capAt: 1e6, pole: '#f2572b', pole2: '#fff4dc', dust: '#f3cf98',
};
const glsl = (h) => `vec3(${[1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(4); }).join(',')})`;
// Strates du grès sur tout ce qui est raide ; sable soufflé rayé dans le sens du vent ; rides du sable rouge.
/** Teinte du sol par section : [début, fin, ton 1, ton 2, strates]. */
const TONS = { Village: ['#dba046', '#e8b75a', [1, 1, 1]], Dunes: ['#d0432c', '#e25d38', [1, 0.94, 0.9]], Soufflerie: ['#a83f58', '#bf5562', [0.94, 0.84, 1.12]], Carrefour: ['#dba046', '#e8b75a', [1.02, 1.02, 0.95]], Tornade: ['#e39a4c', '#efb264', [1.04, 1.04, 0.92]], Mur: ['#b13c44', '#c5524c', [1, 0.86, 0.92]], Plateau: ['#e0a04a', '#ecb65f', [1.04, 1.06, 0.96]] };
const SOL = (Z) => `{ float raide=step(.24,1.-N.y+(n2-.5)*.08)*max(step(.15,d),step(N.y,.5)); float e=vWY*.34+(n1-.5)*1.1+q.x*.004; float k=fract(e*.5);
  vec3 st=mix(cR,cR2,step(.3,k)); st=mix(st,${glsl('#e58a4a')},step(.62,k)); st=mix(st,${glsl('#f3bd77')},step(.86,k)); st=mix(st,${glsl('#96323a')},step(.955,k));
${Z.map(([a, b, g1, g2, m]) => `  { float z=smoothstep(${(a - 14).toFixed(1)},${(a + 14).toFixed(1)},q.x+(n1-.5)*40.)*(1.-smoothstep(${(b - 14).toFixed(1)},${(b + 14).toFixed(1)},q.x+(n1-.5)*40.)); z=step(.5,z); c=mix(c,mix(${glsl(g1)},${glsl(g2)},step(.56,n1*.55+n2*.45)),z*step(.15,d)); st=mix(st,st*vec3(${m.map((x) => x.toFixed(2)).join(',')}),z); }`).join('\n')}
  c=mix(c,st,raide);
  float w1=vno(vec2(q.x*1.5,q.y*.2-uT*1.5)); c=mix(c,mix(${glsl('#f9dc9c')},${glsl('#fff8de')},step(.5,w1)),step(.5,vP.x)*step(d,.3)); c=mix(c,${glsl('#f0b268')},step(.5,vP.x)*step(.8,w1)*step(d,.3));
  float w2=vno(vec2(q.x*.2-uT*1.5,q.y*1.5)); c=mix(c,mix(${glsl('#f9dc9c')},${glsl('#fff8de')},step(.5,w2)),step(.5,vP.y)*step(d,.3)); c=mix(c,${glsl('#f0b268')},step(.5,vP.y)*step(.8,w2)*step(d,.3));
  float rd=fract(q.x*.62+(n2-.5)*1.3+(n1-.5)*2.); c=mix(c,mix(${glsl('#cf4f2c')},${glsl('#ea7c46')},step(.5,rd)),step(.5,vP.z));
  float rs=fract(q.x*.2+l*.05+(n1-.5)*3.); c=mix(c,c*vec3(1.1,1.12,1.1),step(.72,rs)*step(1.2,d)*(1.-raide));
}`;
/* ================= sculptures ================= */
const G1 = '#b23f31', G2 = '#d2613b', G3 = '#eb9552', G4 = '#f6c680', BRUN = '#6d2f3c', CREME = '#fff3d8', ROUGE = '#ee4b2a', TURQ = '#1fa79f', TURQ2 = '#8fe3d2';
/** Un tuyau d'orgue : fût strié de strates, bouche sombre, chapeau clair. */
function tuyau(b, r, h, x, z, i = 0, y0 = -1.5, seg = 7) {
  const H = h - y0, c = [[0, 0.36 + 0.12 * hash(i, 1), G1], [0, 0.76 + 0.08 * hash(i, 2), i & 1 ? G3 : G2], [0, 1, G4]]; let a = 0; c.forEach(([, e, k], j) => { const q = j === 2 ? 1.06 : 1 - 0.04 * j; b.cyl(r * q, r * q, H * (e - a), [x, y0 + H * (a + e) / 2, z], k, { seg, open: true }); a = e; });
  b.cone(r * 1.06, r * 0.75, [x, h + r * 0.37, z], '#ffe6b4', { seg, open: true }); if (!(i % 2)) b.plate([[-0.42 * r, 0], [0.42 * r, 0], [0, 1.5 * r]], 0.08, [x, y0 + H * 0.42, z + r * 0.93], BRUN); return b;
}
const FORMES = (kit) => {
  const S = kit.sculpt, o = {}, set = (k, f) => { const b = S(); f(b); o[k] = b.geometry().attributes; };
  set('orgue', (b) => [[0, 0, 7.6], [1.55, 0.35, 5.7], [-1.5, 0.5, 6.4], [0.75, 1.45, 4], [-0.85, 1.6, 4.8], [2.9, -0.4, 4.1], [-2.8, -0.3, 3.2]].forEach(([x, z, h], i) => tuyau(b, 0.82 - 0.03 * i, h, x, z, i)));
  set('loin', (b) => [[0, 0, 7.6], [1.6, 0.3, 5.6], [-1.6, 0.4, 6.3], [3.1, -0.3, 3.9], [-3, -0.2, 3.2]].forEach(([x, z, h], i) => { const H = h + 1.5; b.cyl(0.92, 0.9, H * 0.55, [x, H * 0.275 - 1.5, z], i & 1 ? G1 : G2, { seg: 6, open: true }); b.cyl(0.88, 0.86, H * 0.45, [x, H * 0.775 - 1.5, z], i & 1 ? G3 : G4, { seg: 6, open: true }); b.cone(0.88, 0.62, [x, h + 0.31, z], '#ffe6b4', { seg: 6, open: true }); }));
  set('fin', (b) => [[0, 0, 5], [1.1, 0.4, 3.6], [-1, 0.5, 2.7]].forEach(([x, z, h], i) => tuyau(b, 0.6, h, x, z, i + 3)));
  set('fut', (b) => tuyau(b, 0.92, 6, 0, 0, 0)); set('fut2', (b) => tuyau(b, 0.92, 6, 0, 0, 1)); set('bande', (b) => { b.box([1, 0.07, 0.34], [0, 0.03, 0], TURQ); b.box([0.94, 0.08, 0.1], [0, 0.04, 0], CREME); });
  set('cactus', (b) => { const V = '#23897c', C = '#36a58d'; b.ball(0.62, [0, 0.5, 0], V, { detail: 0 }); b.ball(0.52, [0.05, 1.25, 0], C, { detail: 0 }); b.ball(0.4, [0, 1.9, 0.04], V, { detail: 0 }); b.ball(0.33, [0.62, 1.55, 0.1], C, { detail: 0 }); b.ball(0.26, [0.82, 2.05, 0.12], V, { detail: 0 }); b.ball(0.3, [-0.55, 1.1, -0.1], C, { detail: 0 }); b.cone(0.2, 0.3, [0, 2.35, 0.04], '#ff5f7e', { seg: 5 }); b.cone(0.15, 0.24, [0.84, 2.36, 0.12], '#ffd34d', { seg: 5 }); });
  set('eventail', (b) => { for (let i = 0; i < 6; i++) { const a = -1.1 + i * 0.44; b.box([0.24, 1.5 + 0.3 * (i % 2), 0.1], [Math.sin(a) * 0.75, 0.15 + Math.cos(a) * 0.75, 0], i % 2 ? '#2f9a80' : '#54b88f', { rot: [0, 0, -a], taper: [0.25, 1] }); } b.ball(0.16, [0, 0.5, 0.16], '#ff5f7e', { detail: 0 }); });
  set('roc', (b) => { b.cyl(0.9, 0.75, 0.5, [0, 0.1, 0], G1, { seg: 7 }); b.cyl(0.72, 0.8, 0.34, [0.06, 0.5, 0], G3, { seg: 7 }); b.cyl(0.62, 0.4, 0.3, [0, 0.8, 0.04], G2, { seg: 7 }); });
  const maison = (mur, toit) => (b) => { b.box([3.2, 2.7, 2.8], [0, 1.1, 0], mur, { taper: [0.9, 0.9] }); b.box([3.3, 0.35, 2.9], [0, 2.45, 0], toit, { taper: [0.94, 0.94] }); b.box([1.7, 1.5, 1.8], [0.5, 3.2, -0.2], mur, { taper: [0.9, 0.9] }); b.box([1.8, 0.28, 1.9], [0.5, 3.95, -0.2], toit); b.box([0.7, 1.4, 0.12], [-0.6, 0.6, 1.36], BRUN); b.box([0.6, 0.6, 0.12], [0.7, 1.4, 1.32], TURQ); b.box([1.5, 0.1, 0.9], [-0.6, 1.5, 1.75], ROUGE, { rot: [0.25, 0, 0] }); };
  set('maison1', maison('#fff0d2', TURQ)); set('maison2', maison('#f7cf92', ROUGE));
  set('tour', (b) => { b.cyl(1.75, 1.15, 7, [0, 2.9, 0], '#fff0d2', { seg: 10, open: true }); b.cyl(1.82, 1.7, 1, [0, -0.1, 0], G2, { seg: 10, open: true }); b.cyl(1.36, 1.3, 0.5, [0, 5.2, 0], TURQ, { seg: 10, open: true }); b.cone(1.6, 1.9, [0, 7.3, 0], ROUGE, { seg: 10 }); b.box([0.8, 1.6, 0.2], [-1.66, 0.9, 0], BRUN, { rot: [0, HP, 0] }); b.box([0.5, 0.7, 0.2], [-1.4, 3.6, 0], TURQ, { rot: [0, HP, 0.08] }); b.cyl(0.24, 0.24, 1.6, [-1.5, 6.4, 0], BRUN, { axis: 'x', seg: 6 }); b.ball(0.34, [-2.35, 6.4, 0], '#ffd34d', { detail: 0 }); });
  for (const [n, c] of [['fleche', TURQ], ['chute', ROUGE]]) set(n, (b) => b.plate([[-0.7, -0.5], [0.1, 0], [-0.7, 0.5], [-0.2, 0.5], [0.7, 0], [-0.2, -0.5]].map(([x, y]) => [n === 'chute' ? -x : x, y]), 0.04, [0, 0.04, 0], c, { rot: [HP, 0, 0] }));
  set('mat', (b) => { b.cyl(0.09, 0.06, 4.9, [0, 1.9, 0], CREME, { seg: 6 }); b.cyl(0.1, 0.1, 0.7, [0, 1.6, 0], ROUGE, { seg: 6 }); b.ball(0.14, [0, 4.4, 0], '#ffd34d', { detail: 0 }); b.cyl(0.3, 0.22, 0.4, [0, 0, 0], G1, { seg: 6 }); });
  set('cheminee', (b) => { b.cyl(1.1, 0.55, 3.2, [0, 1.1, 0], G1, { seg: 8, open: true }); b.cyl(0.55, 0.5, 1, [0, 3.2, 0], G3, { seg: 8, open: true }); b.cyl(0.5, 0.95, 0.5, [0, 3.95, 0], G4, { seg: 8 }); });
  set('borne', (b) => { b.box([0.4, 0.95, 0.4], [0, 0.35, 0], ROUGE, { taper: [0.7, 0.7] }); b.box([0.36, 0.26, 0.36], [0, 0.72, 0], CREME); });
  return o;
};
/** Fond les pièces fixes par tranches de 120 m : un appel de dessin par tranche. L : {g, s, l, dy|y, yaw, k:[x,y,z], tilt} */
function fondre(ctx, L) {
  const { THREE, terrain: T, kit } = ctx, B = new Map(), Q = new THREE.Quaternion(), E = new THREE.Euler(), v = new THREE.Vector3();
  for (const p of L) { const w = ctx.toWorld(p.s, p.l, p.y ?? T.height(p.s, p.l) + (p.dy || 0)), k = p.k || [1, 1, 1], c = Math.floor(p.s / 120); Q.setFromEuler(E.set(p.tilt || 0, -w.h + (p.yaw || 0), p.pitch || 0, 'YXZ')); (B.get(c) || B.set(c, []).get(c)).push([p.g, new THREE.Matrix4().compose(new THREE.Vector3(w.x, w.y, w.z), Q, new THREE.Vector3(...k))]); }
  for (const [c, A] of B) {
    const n = A.reduce((x, q) => x + q[0].position.array.length, 0), P = new Float32Array(n), N = new Float32Array(n), C = new Float32Array(n); let o = 0; for (const [g, m] of A) { const p = g.position.array, r = g.normal.array; for (let i = 0; i < p.length; i += 3) { v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m).toArray(P, o + i); v.set(r[i], r[i + 1], r[i + 2]).transformDirection(m).toArray(N, o + i); } C.set(g.color.array, o); o += p.length; }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.computeBoundingSphere(); const M = new THREE.Mesh(G, kit.mat('#fff', { vertex: true })); M.castShadow = true; M.userData.c = c * 120; ctx.scene.add(M); ctx.scatter.items.push(M);
  }
}
/* ================= solides ================= */
const looks = {
  rocher(kit, o) { const b = kit.sculpt(), r = o.r; [[-0.78, 0.5, 0.62, 0.36, G1], [-0.42, 0.86, 0.95, 0.4, G3], [0, 1, 1, 0.46, G2], [0.42, 0.95, 0.84, 0.4, G4], [0.78, 0.66, 0.46, 0.36, G1]].forEach(([y, a, c, h, k]) => b.cyl(r * a, r * c, r * h, [0, y * r, 0], k, { seg: 9 })); const m = b.mesh(), g = new kit.THREE.Group(); m.rotation.x = 0.5; g.add(m); return g; },
  porte(kit, o) { // gouvernail : cadre de bois et toile rayée
    const b = kit.sculpt(), n = 7, w = 2 * o.hz / n; for (let i = 0; i < n; i++) b.box([0.16, 2.5, w * 0.98], [0, 0.1, -o.hz + w * (i + 0.5)], i % 2 ? CREME : ROUGE, { unlit: true }); for (const y of [-1.3, 1.45]) b.box([0.5, 0.26, o.hz * 2 + 0.1], [0, y, 0], BRUN); for (const z of [-1, 0, 1]) b.box([0.42, 3, 0.26], [0, 0, z * (o.hz - 0.1)], BRUN); b.cyl(0.8, 0.8, 0.44, [0, 0.1, 0], TURQ, { axis: 'x', seg: 12 }); b.cyl(0.42, 0.42, 0.5, [0, 0.1, 0], '#ffd34d', { axis: 'x', seg: 10 }); return b.mesh();
  },
};
/* ================= tout ce que le vent fait bouger : un maillage instancié par famille ================= */
function vivant(ctx) {
  const { THREE, terrain: T, kit, fx } = ctx, X = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), vie = (ctx.vie = { ailes: [], manches: [], kites: [] });
  const fam = (g, n, m, cast = false) => { const M = new THREE.InstancedMesh(g, m, n); M.setColorAt(0, C.set('#fff')); M.frustumCulled = false; M.castShadow = cast; ctx.scene.add(M); let k = 0; return { put(x, y, z, e, sx, sy, sz, c) { if (k >= n) return; X.compose(V.set(x, y, z), Q.setFromEuler(E.set(e[0], e[1], e[2], 'YXZ')), S.set(sx, sy, sz)); M.setMatrixAt(k, X); M.setColorAt(k++, C.set(c)); }, fin() { M.count = k; k = 0; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; } }; };
  const toile = new THREE.MeshToonMaterial({ gradientMap: kit.RAMP, vertexColors: true, emissive: '#5a3a34' }), pale = kit.sculpt(); pale.box([0.03, 0.98, 0.026], [0, 0.49, 0], '#b98d74'); for (let i = 0; i < 5; i++) pale.box([0.012, 0.15, 0.165], [0, 0.275 + 0.16 * i, 0], i % 2 ? '#ffffff' : '#fff1cf'); for (let i = 0; i < 2; i++) pale.box([0.02, 0.8, 0.012], [0, 0.59, (i - 0.5) * 0.165], '#b98d74');
  const dalle = kit.sculpt(); dalle.box([1, 0.3, 1], [0, 0.35, 0], '#f1c888', { taper: [1, 1] }); dalle.box([0.99, 0.34, 0.97], [0, 0.03, 0], G2); dalle.box([0.94, 0.36, 0.86], [0, -0.32, 0], G1); dalle.box([0.8, 0.3, 0.6], [0, -0.62, 0], G3, { rot: [0, 0, Math.PI], taper: [0.5, 0.4] });
  const kite = kit.sculpt(); kite.plate([[0, 0.9], [0.62, 0.1], [0, 0]], 0.03, [0, 0, 0], '#ffffff'); kite.plate([[0, 0.9], [-0.62, 0.1], [0, 0]], 0.03, [0, 0, 0], '#e9e2c8'); kite.plate([[0.62, 0.1], [0, -0.95], [0, 0.1]], 0.03, [0, 0, 0], '#ffd34d'); kite.plate([[-0.62, 0.1], [0, -0.95], [0, 0.1]], 0.03, [0, 0, 0], '#f0a83c'); for (let i = 0; i < 3; i++) kite.box([0.34, 0.12, 0.03], [0.1 * Math.sin(i * 2), -1.25 - 0.38 * i, 0], i % 2 ? '#ffffff' : '#ffd34d', { rot: [0, 0, 0.4 - 0.7 * (i % 2)] });
  const F = {
    pales: fam(pale.geometry(), 120, kit.glow('#fff', { vertex: true }), true), dalles: fam(dalle.geometry(), 40, toile, true), kites: fam(kite.geometry(), 40, kit.glow('#fff', { vertex: true })), blocs: fam(new THREE.BoxGeometry(1, 1, 1), 420, new THREE.MeshToonMaterial({ gradientMap: kit.RAMP }), true),
    manche: fam(new THREE.CylinderGeometry(0.86, 1, 1, 8, 1, true).rotateZ(-HP).translate(0.5, 0, 0), 150, new THREE.MeshToonMaterial({ gradientMap: kit.RAMP, side: 2 })),
    filets: fam(new THREE.OctahedronGeometry(0.5, 0), 260, kit.glow('#fff')), trombe: fam(new THREE.CylinderGeometry(1, 0.8, 1, 9, 1, true), 48, new THREE.MeshToonMaterial({ gradientMap: kit.RAMP, side: 2, emissive: '#6e3f2c' })),
  };
  const H = new Map(), at = (o, s, l, y) => { let w = H.get(o); if (!w) H.set(o, (w = ctx.toWorld(s, l, y))); return w; }, L = [], W3 = (s, l, y) => ctx.toWorld(s, l, y), ec = {}, q = {};
  /** Barre entre deux points de la piste : cordes et poteaux. */
  const barre = (a, b, e, c) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz); F.blocs.put((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, [0, Math.atan2(-dz, dx), Math.asin(dy / d)], d, e, e, c); };
  ctx.onFrame((t, dt, { s }) => {
    const pres = (c, a = 60, b = 260) => (c.s1 ?? c.s) > s - a && (c.s0 ?? c.s) < s + b;
    for (const c of T.deco) {
      if (!pres(c)) continue;
      if (c.kind === 'vent') { // filets : quelques-uns rasent le sol pendant l'annonce, tous filent pendant la rafale
        const e = rafale(t, c), a = tension(t, c); if (a < 0.03) continue; const s0 = Math.max(c.s0, s - 25), s1 = Math.min(c.s1, s + 95), n = Math.round((s1 - s0) * 0.95); if (s1 < s0) continue; const W = T.halfW((s0 + s1) / 2) + 4;
        for (let i = 0; i < n; i++) { const x = lerp(s0, s1, hash(i, 3)), u = (hash(i, 5) + t * (c.ax ? 1.3 : 1.15)) % 1; if (hash(i, 9) > 0.25 + 0.75 * e) continue; let p = x, l, yaw; if (c.ax) { p = c.ax > 0 ? lerp(s0, s1, (hash(i, 3) + t * 0.3) % 1) : lerp(s1, s0, (hash(i, 3) + t * 0.3) % 1); l = lerp(-W + 3, W - 3, hash(i, 7)); } else l = lerp(-W, W + 3, u) * Math.sign(c.az); const f = expose(c, p, l); if (f < 0.4) continue; const w = W3(p, l, T.height(p, clamp(l, -W + 4, W - 4)) + 0.25 + (0.3 + 1.9 * e) * hash(i, 11)); yaw = c.ax ? -w.h : -w.h - HP; const k = c.ax ? 1 : Math.min(1, u * 6, (1 - u) * 5); F.filets.put(w.x, w.y, w.z, [0, yaw, 0], (1.1 + 3.2 * e) * k * Math.max(a, 0.4), 0.1, 0.1, i % 3 ? '#fffbe8' : '#ffd98f'); }
        if (dt && e > 0.3 && Math.random() < dt * 9) { const p = clamp(s + 40 * Math.random(), c.s0, c.s1), l = c.ax ? 4 - 8 * Math.random() : -4 + 6 * Math.random(); if (expose(c, p, l) > 0.5) fx.puff(p, T.height(p, l) + 0.3, l, { n: 1, color: ['#fbe3b4', '#f3b877'], size: 0.55, up: 0.5, spread: 0.7, life: 0.7 }); }
      } else if (c.kind === 'ascendance' || c.kind === 'arche') { // spirales turquoise qui montent
        const R = c.R || 2.4, h = c.h || 9, w = at(c, c.s, c.l, c.kind === 'arche' ? c.y - 9 : c.y), n = c.kind === 'arche' ? 14 : 26; for (let i = 0; i < n; i++) { const u = (i / n + t * 0.42) % 1, a = i * 2.4 + t * 1.6, r = R * (0.45 + 0.5 * hash(i, 2)), dx = c.kind === 'arche' ? (hash(i, 4) - 0.5) * c.L : 0, hx = Math.cos(w.h), hz = Math.sin(w.h), k = Math.min(1, u * 5, (1 - u) * 4); F.filets.put(w.x + Math.cos(a) * r + dx * hx, w.y + u * h, w.z + Math.sin(a) * r + dx * hz, [0, a, 0.1], 0.14, 2.1 * k, 0.14, i % 3 ? TURQ2 : '#e8fff4'); }
        if (c.D) for (const o of c.D) { const P = ctx.world.at(o), z = W3(P.s, P.l, P.y); F.dalles.put(z.x, z.y, z.z, [P.roll, -z.h, P.pitch], o.hx * 2, 1.6, o.hz * 2, '#ffffff'); }
      } else if (c.kind === 'tornade') {
        oeil(t, c, ec); if (ec.f < 0.02) continue; const y0 = T.height(ec.s, clamp(ec.l, -12, 12)), w = W3(ec.s, ec.l, y0), hx = Math.cos(w.h), hz = Math.sin(w.h); for (let i = 0; i < 12; i++) { const u = i / 11, r = (0.55 + 0.25 * u + 3.3 * u ** 1.7) * ec.f, b = 0.25 + 0.9 * u, dx = Math.sin(t * 2.3 - i * 0.55) * b, dz = Math.cos(t * 1.9 - i * 0.5) * b; F.trombe.put(w.x + dx, w.y + 0.3 + u * 10.5 * ec.f, w.z + dz, [0.09 * Math.sin(t * 3 + i), -t * 7 + i, 0.09 * Math.cos(t * 3 + i)], r, 0.95 * ec.f, r, ['#fff0c4', '#f3b877', '#e0683a'][i % 3]); }
        for (let i = 0; i < 16; i++) { const a = -t * 6 + i * 0.393 * 2.7, r = c.R * (0.75 + 0.35 * hash(i, 1)) * ec.f; F.filets.put(w.x + Math.cos(a) * r, w.y + 0.2 + 1.6 * hash(i, 2), w.z + Math.sin(a) * r, [0, -a - HP, 0], 1.3, 0.12, 0.12, i % 2 ? '#fff7dc' : '#ee7a45'); }
        if (dt && Math.random() < dt * 14) fx.puff(ec.s, y0 + 0.2, ec.l, { n: 1, color: ['#fff0c4', '#f3b877'], size: 0.7, up: 1.2, spread: 3.5, life: 0.7 });
      } else if (c.kind === 'pont') {
        const y = (x) => c.y + c.pct * (x - c.s0), P = [[], []]; for (const k of [-1, 1]) for (const e of [0, 1]) { const x = c.s0 + (e ? c.L + 0.35 : -0.35), a = W3(x, k * (c.hz + 0.25), y(x) - 0.6), b = W3(x, k * (c.hz + 0.25), y(x) + (k < 0 ? 2 : 0.95)); barre(a, b, 0.34, e ? TURQ : ROUGE); P[(k + 1) / 2][e] = b; }
        let A = [P[0][0], P[1][0]]; for (let i = 0; i < c.n; i++) { latte(t, c, i, q); const x = c.s0 + PAS * (i + 0.5), w = W3(x, q.dl, y(x) - 0.16 + q.dy); for (const k of [-0.5, 0.5]) { const p = k * PAS * 0.5; F.blocs.put(w.x + Math.cos(w.h) * p, w.y + p * (q.pitch + c.pct), w.z + Math.sin(w.h) * p, [q.roll, -w.h, q.pitch + Math.atan(c.pct)], PAS / 2 - 0.09, 0.3, c.hz * 2, (i * 2 + (k > 0)) % 3 ? '#d98a4e' : '#f0b26a'); } [-1, 1].forEach((k, j) => { const z = q.dl + k * (c.hz - 0.05), yy = y(x) + q.dy - k * q.roll * c.hz, b = W3(x, z, yy + (k < 0 ? 1.25 : 0.7)); barre(A[j], b, 0.09, CREME); barre(W3(x, z, yy - 0.1), b, 0.07, BRUN); A[j] = b; }); } [0, 1].forEach((j) => barre(A[j], P[j][1], 0.09, CREME));
      } else if (c.kind === 'moulin') { const w = at(c, c.s, c.l, c.y); for (let i = 0; i < c.n; i++) F.pales.put(w.x, w.y, w.z, [TAU * ((c.gros ? -1 : 1) * (t / c.T + c.ph) + i / c.n), -w.h, 0], c.R, c.R, c.R, i % 2 ? '#fff3d8' : '#f0502e'); }
    }
    for (const m of vie.ailes) { if (m.s < s - 90 || m.s > s + 420) continue; const w = at(m, m.s, m.l, m.y), y = m.yaw + (m.id ? 1.52 * smooth(0, PIVOT, ctx.world.since(m.id)) : 0), v = m.id ? Math.max(0, ctx.world.since(m.id) - PIVOT * 0.6) * 1.6 : t * m.v, a = -w.h + y; for (let i = 0; i < 4; i++) F.pales.put(w.x - Math.cos(a) * m.av, w.y, w.z + Math.sin(a) * m.av, [v + i * HP + m.s, a, 0], m.R, m.R, m.R, m.c); }
    for (const m of vie.manches) { // cinq anneaux : pend au calme, se raidit pendant l'annonce, claque dans la rafale
      if (m.s < s - 40 || m.s > s + 170) continue; const w = at(m, m.s, m.l, m.y), e = Math.max(0.06, tension(t, m.c)), g = rafale(t, m.c), th = (m.c.ax ? (m.c.ax > 0 ? 0 : Math.PI) : -HP) - w.h; let x = w.x, y = w.y, z = w.z, r = 0.46; for (let i = 0; i < 5; i++) { const p = -1.42 * (1 - e) * smooth(-1.5, 1.5, i) - 0.05 - (0.05 + 0.12 * g) * Math.sin(t * (6 + 9 * g) - i * 1.1) * i * 0.4, yw = th + (0.04 + 0.1 * g) * Math.sin(t * 8 - i) * i * 0.5, k = 0.56; F.manche.put(x, y, z, [0, yw, p], k, r, r, i % 2 ? CREME : ROUGE); x += Math.cos(yw) * Math.cos(p) * k; y += Math.sin(p) * k; z -= Math.sin(yw) * Math.cos(p) * k; r *= 0.88; }
    }
    for (const m of vie.kites) { if (m.s < s - 60 || m.s > s + 330) continue; const w = at(m, m.s, m.l, m.y), p = m.ph, x = w.x + 1.8 * Math.sin(t * 0.7 + p), y = w.y + 1.1 * Math.sin(t * 1.1 + p * 2), z = w.z + 1.4 * Math.cos(t * 0.6 + p); F.kites.put(x, y, z, [0.25, -w.h - HP * 0.75 + 0.2 * Math.sin(t + p), 0.3 * Math.sin(t * 0.9 + p)], m.k, m.k, m.k, m.c); barre({ x: w.x - 3, y: m.sol, z: w.z }, { x, y: y - m.k * 0.4, z }, 0.045, CREME); }
    for (const k in F) F[k].fin();
  });
}
/** Orgues géantes à l'horizon : elles suivent en partie le joueur, donc l'une d'elles reste toujours en vue. */
function geantes(ctx) {
  const { THREE, kit } = ctx, G = [[-20, 2300, 1.1], [-52, 2000, 1], [-86, 2200, 0.9], [14, 2600, 0.95]].map(([az, d, k], v) => {
    const b = kit.sculpt(), n = 13; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) / n, h = (560 - 560 * Math.abs(u) ** 1.3 * 1.25 + 120 * (hash(i, v, 8) - 0.5)), r = 27 + 9 * hash(i, v), y0 = -340, x = u * 760 + 12 * (hash(i, v, 2) - 0.5), z = 60 * (hash(i, v, 3) - 0.5), S = [['#a94a4c', 0.34], ['#c4614c', 0.6], ['#db8456', 0.86], ['#efb273', 1]]; let a = 0; for (const [c, e] of S) { const H = (h - y0) * (e - a); b.cyl(r * (1.12 - 0.12 * a), r * (1.12 - 0.12 * e), H, [x, y0 + (h - y0) * (a + e) / 2, z], c, { seg: 9, open: true }); a = e; } b.cone(r * 1.04, r * 1.1, [x, h + r * 0.55, z], '#fbd79a', { seg: 9 }); if (i % 2) b.plate([[-0.45 * r, 0], [0.45 * r, 0], [0, 2.4 * r]], 3, [x, h * 0.3, z + r * 1.03], '#7d3448'); }
    b.cyl(520, 400, 260, [0, -230, 0], '#a94a4c', { seg: 14, open: true }); b.cyl(400, 330, 90, [0, -60, 0], '#c4614c', { seg: 14 });
    const m = new THREE.Mesh(b.geometry(), new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: kit.RAMP, fog: false })), a = az * Math.PI / 180; m.scale.setScalar(k); m.rotation.y = -a - HP; m.frustumCulled = true; ctx.scene.add(m); return { m, x: Math.cos(a) * d, z: Math.sin(a) * d };
  });
  ctx.onFrame((t, dt, { cam }) => { for (const { m, x, z } of G) m.position.set(x + cam.position.x * 0.84, cam.position.y * 0.72 - 30, z + cam.position.z * 0.84); });
}
function panneau(ctx, s, alt) {
  const { kit, THREE } = ctx, b = kit.sculpt(), G = new THREE.Group(); b.both((k) => b.box([0.16, 3.3, 0.16], [k * 1.75, 1.35, -0.06], BRUN)); b.box([4.4, 1.75, 0.1], [0, 2.3, 0], CREME, { bevel: 0.04 }); b.box([4.6, 0.14, 0.34], [0, 3.28, 0], ROUGE); for (let i = 0; i < 7; i++) tuyau(b, 0.24, 0.6 + 0.35 * Math.sin((i + 0.5) / 7 * Math.PI) + 0.12 * (i & 1), -1.8 + i * 0.6, 0.22, i, -0.2); G.add(b.mesh());
  const tx = kit.canvasTex(860, 340, (g) => { const N = 'LES GRANDES ORGUES', f = (px) => `400 ${px}px "Staatliches", "Barlow Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.fillStyle = '#0f6f7c'; g.font = f(120); g.font = f(Math.floor(120 * Math.min(1, 770 / g.measureText(N).width))); g.fillText(N, 430, 150); g.fillStyle = ROUGE; g.fillRect(170, 186, 520, 7); g.fillStyle = '#0f6f7c'; g.font = '600 84px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(alt.toLocaleString('fr-FR') + ' m', 430, 286); }), f = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.62), new THREE.MeshBasicMaterial({ map: tx, transparent: true })); f.position.set(0, 2.3, 0.062); G.add(f); return ctx.one(G, s, -(ctx.terrain.halfW(s) - 0.4), { yaw: -0.62 });
}
/** Objet posé à plat sur la piste, dans le sens de la pente. */
const aPlat = (ctx, b, s, l, o = {}) => { const g = new ctx.THREE.Group(), m = b.mesh({ cast: false }); m.rotation.z = Math.atan(ctx.terrain.slope(s, 1.5)); g.add(m); const n = ctx.one(g, s, l, o); n.userData.see = 170; return n; };
export default {
  id: 'orgues', name: 'Les Grandes Orgues', cat: '1re catégorie', alt: 980,
  devise: 'Le vent joue. Tiens la note.', piege: 'Le vent : regarde les manches à air, elles se tendent avant chaque rafale.',
  conseils: ['Manche à air tendue : reste derrière les tuyaux de pierre et laisse passer la rafale.', 'Les filets turquoise montent du gouffre : ils portent les sauts trop longs.', 'Sous les moulins, la file de droite est libre ; celle de gauche paie mieux.'],
  g: 11, terrain: { seed: 58, W: 5.25, edgeFns: EDGES }, ui: { fond: '#0f7f8c', encre: '#fff1cf', accent: '#f2572b' }, pal: PAL, sons: [],
  vue: { s: 640, l: -1, yaw: 50, h: 7, d: 27, up: 4.5, look: 12 }, musique: { bpm: 154, gamme: 'phrygien', base: 'E', humeur: 'mode espagnol, galop de tambours et de maracas' },
  looks, tons: [], get shader() { return { color: SOL(this.tons) }; }, weather: { n: 240, color: '#fff0c4', size: 0.1, fall: 0.25, sway: 0.8, wind: [-1.2, 3.4], square: true },
  far: { near: 130, fn: (x, z, dz, { ry, smooth: S }) => { // mesas : fond de canyon, puis deux étages de plateaux à flancs raides
    const D = Math.abs(dz), n = noise2(x / 430, z / 430, 4) * 0.62 + noise2(x / 165, z / 165, 9) * 0.38, e = S(0.02, 0.1, n) * 0.55 + S(0.26, 0.33, n) * 0.45, m = noise2(x / 90, z / 90, 2) * 9; if (dz > 0) return Math.max(-190, ry - 150 + m + 110 * e * S(260, 480, D) - 0.1 * Math.max(0, D - 600));
    return ry - 100 + m + (150 + 60 * S(600, 1100, D)) * e * S(170, 320, D) - 0.04 * Math.max(0, D - 500);
  } },
  build(t) {
    let a, b;
    /* 1 — Le Village des Ailes : premières collines, une rafale sans danger, un moulin qui balaye à gauche */
    t.mark('Le Village des Ailes').edges('cour', 'muret').go(26, 12); collines(t, 2, 2.2, 28); a = t.s; t.go(38, 28); vent(t, a + 6, a + 34, { az: 5, ph: 0.2 }); palier(t);
    t.bend(-34, 90); a = t.s; t.go(34, 18); moulin(t, a + 20, { ph: 0.1 }); t.edel(a + 11, a + 29, 5, { l: -2.8, v: 2 }); palier(t); t.edges('gradin', 'muret').go(34, 42); palier(t, 12); plonge(t, 46, 20);
    /* 2 — Les Dunes rouges : le sable freine, la crête décolle, la rafale déporte en l'air */
    t.mark('Les Dunes rouges').edges('dune', 'muret').bend(46, 110); a = t.s; dunes(t, 2, 3.2, 36); for (let i = 0; i < 2; i++) sable(t, a + 5 + 36 * i, a + 24 + 36 * i, { l1: i & 1 ? 99 : 0, l0: i & 1 ? 0 : -99 });
    palier(t, 12); a = t.s; t.go(44, 40); sable(t, a + 5, a + 40, { l1: -0.4 }); t.edel(a + 8, a + 38, 5, { l: -2.6 }); palier(t, 14); a = t.s; dunes(t, 3, 4.2, 42); vent(t, a + 20, a + 118, { az: 8, ph: 0.5, o: 0.7, sol: false });
    a = t.s; t.go(36, 45); rocher(t, a + 3, a + 34, -1.8, { ph: 0.3 }); palier(t); plonge(t, 54, 24);
    /* 3 — Les Premiers Tuyaux : corniche, rafales vers le vide, abris derrière les colonnes */
    t.mark('Les Premiers Tuyaux').edges('falaise', 'vide').bend(-56, 100); palier(t, 14); a = t.s; t.go(84, 34); vent(t, a, a + 84, { az: 10, abris: [[a + 14, a + 24], [a + 42, a + 52], [a + 72, a + 80]] }); this.vue.s = a + 20; palier(t, 14); t.edges('falaise', 'ourlet');
    a = t.s; plonge(t, 60, 15, { l: -2 }); vent(t, a + 8, a + 54, { az: 9, ph: 0.45, abris: [[a + 24, a + 34]] }); t.edges('falaise', 'vide').go(28, 52); palier(t); collines(t, 2, 3, 32); t.bend(50, 96); a = t.s; t.go(66, 36); vent(t, a, a + 66, { az: 11.5, ph: 0.15, T: 5.2, abris: [[a + 16, a + 25], [a + 42, a + 51]] }); palier(t); t.go(24, 55); palier(t);
    /* 4 — La Soufflerie : grande descente vent dans le dos, saut porté, puis la remontée face au vent */
    t.mark('La Soufflerie').edges('gradin', 'ourlet'); a = t.s; plonge(t, 96, 28); vent(t, a + 10, a + 92, { az: 0, ax: 3.2, T: 6, o: 0.5, mu: 0.8 }); t.edges('gradin', 'vide'); a = t.s; t.ramp(9, 1.5, { s: a + 5 }).gap(7, { s: a + 14 }); t.go(14, -3).go(28, -9); ascendance(t, a + 17.5, 0, { R: 4.5, a: 6.5, fond: 14 }); t.edel(a + 13, a + 26, 6, { arc: 2.4, v: 2 });
    t.edges('gradin', 'muret'); plonge(t, 34, 18); t.bend(-52, 100); a = t.s; t.go(78, 29); vent(t, a + 4, a + 74, { az: 0, ax: -3, T: 6.4, o: 0.6, ph: 0.3, mu: 0.8, abris: [[a + 16, a + 28, -0.4], [a + 44, a + 56, -0.4]] }); palier(t); t.go(28, 52); palier(t);
    /* 5 — Les Ponts de lattes */
    t.mark('Les Ponts de lattes').edges('falaise', 'vide').go(16, 3); pont(t, 11, { amp: 0.7, hz: 2.5 }); t.edel(t.s - 24, t.s - 4, 5); palier(t, 16, 4); t.edges('gradin', 'vide'); collines(t, 2, 3.6, 34); t.go(40, 44); palier(t, 16, 5); t.go(8, 0); a = t.s; pont(t, 15, { amp: 1.15, ph: 0.4, per: 4.8, hz: 2.3 }); vent(t, a + 4, t.s - 4, { az: 7, ph: 0.6, o: 0.72, sol: false }); t.edel(a + 8, t.s - 8, 6);
    palier(t, 16, 4); t.bend(48, 96).go(36, 46); palier(t); arche(t, 5); palier(t, 14); t.edges('gradin', 'muret'); plonge(t, 44, 20);
    /* 6 — Le Carrefour des Moulins : balayages, grande hélice à trois pales, porte à deux */
    t.mark('Le Carrefour des Moulins').edges('cour', 'muret'); a = t.s; t.go(58, 30); moulin(t, a + 16, { ph: 0.3 }); moulin(t, a + 42, { ph: 0.62, T: 8 }); t.edel(a + 9, a + 50, 7, { l: -2.8, v: 2 }); palier(t); collines(t, 2, 4, 36); palier(t, 12); a = t.s; t.go(30, 8); moulin(t, a + 18, { gros: true, T: 9.5 });
    t.go(30, 44); palier(t, 12); a = t.s; t.flat(42); gouvernail(t, a + 24); t.bend(-50, 96).go(32, 50); palier(t); t.edges('cour', 'vide'); a = t.s; t.go(30, 6); moulin(t, a + 16, { gros: true, T: 8.4, ph: 0.4 }); t.edges('gradin', 'ourlet'); plonge(t, 64, 26);
    /* 7 — La Tornade */
    t.mark('La Tornade').edges('dune', 'muret'); a = t.s; t.go(40, 6); tornade(t, a + 22, a + 22, { T: 7.5 }); a = t.s; dunes(t, 3, 3.6, 38); sable(t, a + 40, a + 62, { l0: 0 }); t.go(38, 42); palier(t); t.edges('dune', 'vide'); a = t.s; t.go(72, 24); tornade(t, a + 6, a + 70, { mode: 'descend', T: 12, R: 3.4 });
    palier(t); t.edges('dune', 'ourlet').bend(44, 96); a = t.s; plonge(t, 70, 17); tornade(t, a + 26, a + 26, { T: 8, ph: 0.3 }); tornade(t, a + 54, a + 54, { T: 8, ph: 0.8 }); t.edges('dune', 'muret'); collines(t, 2, 4.4, 38);
    /* 8 — Le Mur des Grandes Orgues */
    t.mark('Le Mur des Grandes Orgues').edges('falaise', 'vide').go(30, 56); palier(t); a = t.s; t.go(76, 38); vent(t, a, a + 76, { az: 9, T: 5.6, ph: 0.3, abris: [[a + 14, a + 25], [a + 39, a + 50], [a + 63, a + 73]] }); palier(t); a = t.s; t.go(48, 46); rocher(t, a + 3, a + 46, -1.9, { ph: 0.1 }); rocher(t, a + 3, a + 46, 1.9, { ph: 0.6 }); palier(t);
    arche(t, 6, { hz: 2.2, l: (i) => (i % 2 ? 0.7 : -0.7) }); palier(t, 14); t.edges('falaise', 'ourlet'); plonge(t, 52, 22); t.edges('falaise', 'vide').go(6, 0).go(28, 60, { ease: 6 }).go(30, 44).go(14, 16).width(7).edges('dune', 'vide').go(10, 0); t.edel(t.s - 62, t.s - 26, 6).summit().flat(74);
    comble(t); this.sons = bruits(t.deco); this.tons = t.marks.flatMap((m, i) => { const n = Object.keys(TONS).find((x) => m.name.includes(x)); return n ? [[m.s, t.marks[i + 1]?.s ?? t.col + 40, ...TONS[n]]] : []; }); this.tons.push([t.col + 40, 1e6, ...TONS.Plateau]);
  },
  /* Le Haut Plateau : dunes, mesas et vents de plus en plus serrés, autour de l'altitude du col. */
  endless(t, k, r) {
    const Y = t.baseH(t.col), q = Math.min(k, 9), s0 = t.s, T = 5.6 - 0.12 * q, haut = () => t.y > Y + 6, va = (len, p) => t.go(len, haut() ? -p * 0.75 : p);
    if (k === 1) t.mark('Le Haut Plateau'); t.edges('dune', 'muret').width(Math.max(4.4, 5.25 - 0.1 * q)).bend(k % 2 ? -60 : 60, 180);
    const M = [
      () => { const a = t.s; dunes(t, 3, 3 + 0.12 * q, 36); if (k > 1) vent(t, a + 8, t.s - 4, { az: 5.5, T, ph: r(), sol: false }); },
      () => { t.edges('gradin', 'vide'); const a = t.s; va(66, 26 + q); vent(t, a, a + 66, { az: 10 + 0.15 * q, T, ph: r(), abris: [[a + 14, a + 23], [a + 42, a + 51]] }); },
      () => { t.edges('gradin', 'vide').go(10, 2); pont(t, Math.min(16, 9 + q), { amp: Math.min(1.3, 0.75 + 0.07 * q), ph: r() }); },
      () => { t.edges('cour', 'muret'); const a = t.s; t.go(34, 6); moulin(t, a + 20, { gros: r() < 0.5, ph: r(), T: 9.4 - 0.15 * q }); },
      () => { t.edges('dune', 'muret'); const a = t.s; t.go(34, 3); tornade(t, a + 20, a + 20, { T: 8 - 0.15 * q, ph: r() }); collines(t, 2, 3 + 0.12 * q, 34); },
      () => { t.edges('gradin', 'vide').go(10, 3); arche(t, Math.min(8, 4 + (q >> 1)), { hz: 2.4, pct: 2, delai: Math.max(0.3, 0.46 - 0.015 * q) }); },
      () => { t.edges('gradin', 'muret'); const a = t.s; t.go(44, 38); rocher(t, a + 3, a + 42, r() < 0.5 ? -1.8 : 1.8, { ph: r() }); palier(t, 14, 2); plonge(t, haut() ? 78 : 54, 25 + 0.5 * q); },
    ];
    for (let i = M.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [M[i], M[j]] = [M[j], M[i]]; }
    for (const m of M) { palier(t, 16 + 4 * r(), 2, r() * 3 - 1.5); if (t.s - s0 < 420) m(); } palier(t, 14, 2); comble(t, s0); this.sons.push(...bruits(t.deco.filter((c) => c.s > s0)));
  },
  scene(ctx) { vivant(ctx); geantes(ctx); },
  decorate(ctx, s0, s1, k) {
    const { terrain: T, kit, vie } = ctx, D = T.deco.filter((c) => c.s >= s0 && c.s < s1), P = [], smp = {}; if (T.baked < T.n) T.bake(); const F = (ctx.formes ||= FORMES(kit)), W = (s) => T.halfW(s);
    const occupe = D.filter((c) => /pont|arche|moulin|ascendance|rocher|grandmoulin/.test(c.kind)).map((c) => [c.s - (c.L || (c.kind === 'ascendance' ? 9 : 6)) / 2 - 3, c.s + (c.L || (c.kind === 'ascendance' ? 9 : 8)) / 2 + 3]), libre = (s, m = 0) => !occupe.some(([a, b]) => s > a - m && s < b + m);
    const exposes = D.filter((c) => c.kind === 'vent'), sect = (n) => { const i = T.marks.findIndex((m) => m.name.includes(n)); return i < 0 ? [1e9, 0] : [T.marks[i].s, T.marks[i + 1]?.s ?? 1e9]; }, dans = (s, ...N) => N.some((n) => { const [a, b] = sect(n); return s >= a && s < b; });
    /** Semis d'une forme : n pièces pour 100 m, à d m du bord. */
    const semer = (g, n, cote, d, t, { creux = 0.1, pente = 0.7, ou = () => true, yaw = null, marge = 0 } = {}, z = P.length) => { for (let i = 0, N = Math.round(n * (s1 - s0) / 100); i < N; i++) { const h = (j) => hash(i + k * 997, z * 37 + 5, j), s = lerp(s0, s1, h(1)), u = h(2), l = cote * (W(s) + lerp(d[0], d[1], u * (0.4 + 0.6 * u))); T.sample(s, l, smp); if (1 - smp.ny > pente || !libre(s, marge) || !ou(s, l, smp.h)) continue; const f = lerp(t[0], t[1], h(3)); P.push({ g, s, l, dy: -creux * f, yaw: yaw === null ? h(5) * TAU : yaw + (h(5) - 0.5) * 0.7, k: [f, f * lerp(0.85, 1.2, h(7)), f] }); } };
    const ailes = (s, l, y, R, o = {}) => vie.ailes.push({ s, l, y, R, av: 0.4, yaw: 0, v: 0.6 + 0.5 * hash(s | 0, 3), c: [CREME, TURQ2, '#ffb08a'][(s | 0) % 3], ...o });
    const village = (a, n, pas, d = [7, 17]) => { for (let i = 0; i < n; i++) { const s = a + i * pas + 5 * hash(i, a | 0), l = -(W(s) + lerp(d[0], d[1], hash(i, a | 0, 2))); if (s < 5 || !libre(s, 2)) continue; if (i % 3 === 1) { const f = 1.05 + 0.5 * hash(i, a | 0, 4), y = T.height(s, l), yaw = -0.5 + 0.4 * hash(i, 6); P.push({ g: F.tour, s, l, dy: -0.4, yaw, k: [f, f, f] }); ailes(s, l, y - 0.4 + 6.4 * f, 4.6 * f, { av: 2.4 * f, yaw }); } else P.push({ g: i % 2 ? F.maison1 : F.maison2, s, l, dy: -0.3, yaw: 0.3 * (hash(i, 8) - 0.5) + (i % 2 ? 0 : 0.4), k: [1, 1, 1].map((x) => x * (0.9 + 0.3 * hash(i, a | 0, 9))) }); } };
    for (const c of D) {
      if (c.kind === 'vent') { let der = -99; for (let s = c.s0 - 3; s < c.s1; s += 4) { const b = c.abris.some(([a, d, m]) => m === undefined && s > a - 3 && s < d + 2); if (b || s - der < 21) continue; der = s; const l = -(W(s) + 0.9), y = T.height(s, l); P.push({ g: F.mat, s, l, dy: -0.2 }); vie.manches.push({ c, s, l, y: y + 4.05 }); }
        for (const [a, b, m] of c.abris) { // tuyaux serrés au ras de la piste, bande turquoise au sol
          const n = m === undefined ? Math.round((b - a) / 1.7) : 4; for (let i = 0; i < n; i++) { const x = m === undefined ? a + (i + 0.5) * (b - a) / n : b + 0.9 + 0.5 * (i & 1), l = m === undefined ? -(W(x) + 0.95 + 0.3 * (i & 1)) : -(W(x) + 1.4) + 1.35 * i, h = 0.95 + 0.4 * Math.sin((i + 0.5) / n * Math.PI) + 0.12 * (i & 1); if (m !== undefined && l > -W(x) - 0.6) continue; P.push({ g: i & 1 ? F.fut2 : F.fut, s: x, l, y: T.baseH(x), k: [1, h * (m === undefined ? 1.15 : 0.9), 1] }); }
          const s = (a + b) / 2, l1 = m ?? W(s) - 0.3; for (const l of [-W(s) + 0.3, l1]) P.push({ g: F.bande, s, l, dy: 0, pitch: Math.atan(T.slope(s, (b - a) / 2)), k: [b - a, 1, 1] }); } }
      if (c.kind === 'moulin') { const p = kit.sculpt(), y0 = c.y - 8.2, X = c.gros ? 1.6 : 1.5, z = c.gros ? -(W(c.s) + 3.6) - c.l : 0, h = c.y - y0; p.cyl(1.55, 1.05, h + 1.6, [X + 0.4, h / 2 - 8.2 - 0.4, z], '#fff0d2', { seg: 10, open: true }); p.cyl(1.7, 1.6, 1.5, [X + 0.4, -8.2, z], G2, { seg: 10, open: true }); p.cyl(1.36, 1.27, 0.7, [X + 0.4, -3, z], ROUGE, { seg: 10, open: true }); p.cone(1.5, 1.8, [X + 0.4, 1.5, z], TURQ, { seg: 10 }); if (c.gros) { p.box([0.55, 0.5, -z + 0.6], [X + 0.3, 0, z / 2], BRUN); p.tube([[X + 0.3, -2.6, z + 1], [X + 0.3, -0.2, z * 0.45]], 0.16, BRUN); } p.cyl(0.3, 0.3, X + 0.3, [X / 2 - 0.1, 0, 0], BRUN, { axis: 'x', seg: 7 }); p.cyl(0.62, 0.62, 0.4, [-0.1, 0, 0], '#ffd34d', { axis: 'x', seg: 9 }); ctx.one(p, c.s, c.l, { y: c.y }).userData.see = 330;
        const b = kit.sculpt(), w = W(c.s); for (let i = 0; i < (c.gros ? 6 : 3); i++) b.box([0.7, 0.05, w * 2 / 6 - 0.12], [0, 0.03, -w + (i + 0.5) * w / 3], i % 2 ? CREME : ROUGE); aPlat(ctx, b, c.s, 0, { dy: 0.02 }); }
      if (c.kind === 'rocher') { P.push({ g: F.cheminee, s: c.s1, l: c.l0, y: T.baseH(c.s1) }); for (let s = c.s0; s <= c.s1; s += 7) P.push({ g: F.chute, s, l: c.l, dy: 0.03, pitch: Math.atan(T.slope(s, 1.5)) }); }
      if (c.kind === 'ascendance') for (let i = 0; i < 4; i++) for (const l of [-2.2, 0, 2.2]) { const s = c.s - 5.2 - i * 2.1; P.push({ g: F.fleche, s, l, dy: 0.05, pitch: Math.atan((T.height(s + 0.6, l) - T.height(s - 0.6, l)) / 1.2), k: [1.5, 1, 1.5] }); }
      if (c.kind === 'pont' || c.kind === 'arche') for (const e of [-1, 1]) for (const z of [-1, 1]) { const s = c.s + e * (c.L / 2 + 1.1), l = z * (W(s) - 0.2); P.push({ g: F.borne, s, l }); }
      if (c.kind === 'grandmoulin') { const l = -(c.W + 3.4), y = T.baseH(c.s); P.push({ g: F.tour, s: c.s, l, y: y - 0.3, yaw: 0, k: [1.5, 1.5, 1.5] }); ailes(c.s, l, y + 9.3, 6.6, { av: 3.4, yaw: -0.2, id: c.id, c: '#ff8a5e' }); }
      if (c.kind === 'tornade' && c.mode === 'traverse') for (const z of [-1, 1]) for (const e of [-1, 1]) P.push({ g: F.borne, s: c.s + e * 3.4, l: z * (W(c.s) - 0.2) });
    }
    if (!k) { village(8, 26, 10.5); const [a] = sect('Carrefour'); village(a + 6, 34, 12.5, [9, 19]); village(T.col + 14, 6, 9, [6, 12]); }
    const rideau = (s) => dans(s, 'Tuyaux', 'Soufflerie', 'Ponts', 'Mur') && noise2(s / 42, 3, 7) > -0.12;
    semer(F.orgue, 7.5, -1, [3.5, 11], [0.7, 1.1], { creux: 0.5, pente: 0.95, yaw: 0, ou: rideau, marge: 1 }); semer(F.loin, 5, -1, [24, 60], [1.1, 2.1], { creux: 0.8, pente: 0.95, ou: (s) => !dans(s, 'Village', 'Carrefour') }); semer(F.loin, 2.6, -1, [66, 128], [2, 3.6], { creux: 0.8, pente: 0.95 });
    semer(F.loin, 5, 1, [26, 120], [1, 2.2], { creux: 0.8, pente: 0.95, ou: (s, l, y) => y < T.baseH(s) - 16 }); semer(F.fin, 6, -1, [2.2, 16], [0.55, 1.1], { creux: 0.3, pente: 0.9, ou: (s) => !dans(s, 'Village', 'Carrefour') });
    semer(F.cactus, 11, -1, [1.6, 26], [0.8, 1.6], { pente: 0.5 }); semer(F.eventail, 12, -1, [0.9, 18], [0.7, 1.3], { pente: 0.55 }); semer(F.eventail, 5, 1, [0.9, 5], [0.45, 0.6], { pente: 0.5 }); semer(F.roc, 13, -1, [0.8, 30], [0.4, 1.3], { pente: 0.8 }); semer(F.roc, 6, 1, [0.9, 26], [0.3, 0.7], { pente: 0.9 });
    for (let i = 0, n = Math.round((s1 - s0) / 34); i < n; i++) { const s = lerp(s0, s1, (i + hash(i, k, 2)) / n), l = -(W(s) + 9 + 26 * hash(i, k, 3)), y = T.height(s, l); vie.kites.push({ s, l, sol: y, y: y + 12 + 9 * hash(i, k, 4), ph: i * 2.1, k: 1.5 + 0.9 * hash(i, k, 5), c: [ROUGE, TURQ, CREME, '#ff7f9a'][i % 4] }); }
    fondre(ctx, P);
    for (const g of T.gates) if (g.s >= s0 && g.s < s1) for (const c of [-1, 1]) { const b = kit.sculpt(), w = g.W - 0.9; b.box([g.len - 0.5, 0.08, w], [0, 0.02, 0], BRUN, { bevel: 0.03 }); b.box([g.len - 1, 0.1, w - 0.5], [0, 0.03, 0], TURQ, { bevel: 0.03, unlit: true }); for (let i = 0; i < 4; i++) b.box([1.5, 0.12, 0.5], [Math.cos(i * HP) * 0.95, 0.04, Math.sin(i * HP) * 0.95], CREME, { rot: [0, -i * HP, 0], unlit: true }); b.cyl(0.4, 0.4, 0.15, [0, 0.04, 0], ROUGE, { seg: 8 }); const m = ctx.one(b.mesh({ cast: false }), g.s - g.plate, c * (g.W / 2 + 0.1), { dy: 0.01 }), y = m.position.y, id = g.id + (c < 0 ? 'g' : 'd'); ctx.onFrame(() => { const h = ctx.world.held[id]; m.position.y = y - (h && (h[0] || h[1]) ? 0.07 : 0); }); }
    if (!k) panneau(ctx, T.col + 1, Math.round(this.alt + T.baseH(T.col)));
  },
};
