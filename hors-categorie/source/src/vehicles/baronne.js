// La Baronne : dameuse Belle Époque à chenilles. Lourde et lente, elle colle à tout et ne se retourne jamais ; tracteur et ancre de la cordée.
import { clamp, lerp, smooth, TAU } from '../core/math.js';

const LAITON = '#dd9f36', OR = '#f8d98a', CREME = '#f9ecd0', IVOIRE = '#fff6df', PRUNE = '#45304f', FER = '#6b5472', NUIT = '#2a1f3a', BOIS = '#94502d', AUBIER = '#c98a4e';
const ROUX = '#b8622f', BRUN = '#6b3426', POIL = '#fdf5e6', BABINE = '#f7e2c4', ROSE = '#e58a78';

/* ================= Chenilles : 5 galets par côté, liés par une bande de patins ================= */
const RS = 0.36, RB = 0.285, RG = 0.268, ZC = 0.85, NP = 32;     // rayon au sol, intérieur de la bande, galet, axe des chenilles, patins par côté
const CDM = 0.2, phys = ([x, y, z]) => [x, y - CDM, z];          // hauteur du centre de masse dans le repère du modèle ; toutes les cotes ci-dessous sont dans ce repère
const GALETS = [[1.45, -0.15, 3.2, 0.14], [0.85, -0.32, 1.45], [0.12, -0.32, 1.15], [-0.62, -0.32, 1.15], [-1.31, -0.2, 2.4, 0.18]]; // avant → arrière : x, y, fréquence, débattement propre aux deux bouts relevés

/** Boucle intérieure de la bande autour des centres C, parcourue dans le sens de la marche : [[x, y, longueur cumulée]…], fermée.
 *  Dessous, elle épouse chaque galet ; dessus, elle est tendue sur les plus hauts, avec une flèche `mou` et une onde. */
function boucle(C, mou, onde) {
  const P = [], n = C.length, dir = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  const add = (x, y) => { const q = P.at(-1); P.push([x, y, q ? q[2] + Math.hypot(x - q[0], y - q[1]) : 0]); }, polaire = (c, a, r) => add(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r);
  const coin = (c, d, e, bout) => { // du brin de direction d au brin de direction e : arc sur le galet si c'est convexe, coude sinon
    const a = Math.atan2(d[0], -d[1]); let t = Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]); if (bout && t > 0) t -= TAU;
    if (t > 0) polaire(c, a + t / 2, RB / Math.cos(t / 2)); else for (let i = 0, k = Math.ceil(0.01 - t / 0.36); i <= k; i++) polaire(c, a + t * i / k, RB);
  };
  const H = [C[n - 1]]; // enveloppe haute, de l'arrière vers l'avant
  for (let i = n - 2; i >= 0; i--) { while (H.length > 1) { const a = H.at(-2), b = H.at(-1); if ((b[0] - a[0]) * (C[i][1] - b[1]) < (b[1] - a[1]) * (C[i][0] - b[0])) break; H.pop(); } H.push(C[i]); }
  const bas = C.slice(1).map((c, i) => dir(C[i], c)), haut = H.slice(1).map((c, i) => dir(H[i], c));
  coin(C[0], haut.at(-1), bas[0], 1); for (let i = 1; i < n - 1; i++) coin(C[i], bas[i - 1], bas[i]); coin(C[n - 1], bas.at(-1), haut[0], 1);
  haut.forEach((d, i) => {
    const a = H[i], b = H[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(l / 0.3));
    for (let j = 1; j < k; j++) { const u = j / k; add(lerp(a[0], b[0], u) - d[1] * RB, lerp(a[1], b[1], u) + d[0] * RB - 4 * u * (1 - u) * (mou * l + onde(u))); }
    if (haut[i + 1]) coin(b, d, haut[i + 1]);
  });
  add(P[0][0], P[0][1]); return P;
}

/* ================= Modelage : facettes [couleur, p0, p1, p2, …], polygones convexes en sens direct vus de dehors ================= */
function peau(kit, b, F, miroir) { // miroir = posée aussi en −z
  const T = kit.THREE, P = [], C = [], k = new T.Color(), g = new T.BufferGeometry();
  for (const [c, ...p] of F) { k.set(c); for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) { P.push(...q); C.push(k.r, k.g, k.b); } }
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); for (const s of miroir ? [1, -1] : [1]) { b.geo(g.clone(), [0, 0, 0], '#fff', { scale: [1, 1, s] }); b.parts.at(-1).c.set(C); } return b;
}
/** Repeint la dernière pièce, facette par facette : fn(centre) → couleur ou rien. */
function peint(kit, b, fn) {
  const { p, c } = b.parts.at(-1), k = new kit.THREE.Color(), m = (i) => (p[i] + p[i + 3] + p[i + 6]) / 3;
  for (let i = 0; i < p.length; i += 9) { const q = fn(m(i), m(i + 1), m(i + 2)); if (q) { k.set(q); for (let j = 0; j < 9; j += 3) c.set([k.r, k.g, k.b], i + j); } }
}
const pareil = (a, b) => a.every((x, e) => Math.abs(x - b[e]) < 1e-6);
/** Nappe entre anneaux de points ; c(i, j) = couleur (rien = pas de facette) ; inv = retourne les faces. */
const nappe = (A, c, inv) => { const F = []; for (let i = 0; i + 1 < A.length; i++) A[i].forEach((p, j) => { const k = (j + 1) % A[i].length, q = [p, A[i + 1][j], A[i + 1][k], A[i][k]].filter((a, m, Q) => !pareil(a, Q[(m + 1) % 4])), col = c(i, j); if (col) F.push([col, ...(inv ? q.reverse() : q)]); }); return F; };
/** Pièce tournée à n pans : S = [[rayon, cote, couleur de la bande suivante, couleur du fond]…], axe x|y|z. */
const tourne = (n, axe, [x, y, z], S) => {
  const A = S.map(([r, t]) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r; return axe === 'y' ? [x + c, y + t, z + s] : axe === 'x' ? [x + t, y - c, z + s] : [x + c, y - s, z + t]; }));
  const F = nappe(A, (i, j) => (typeof S[i][2] === 'function' ? S[i][2](j) : S[i][2])), f = S.at(-1); if (f[0] && f[2]) F.push([f[2], ...A.at(-1).slice().reverse()]); if (S[0][3]) F.push([S[0][3], ...A[0]]); return F;
};
/** Capitonnage : losanges bombés de h, P(u, v, h) en demi-mailles, boutons dorés aux nœuds. tour = fermé sur lui-même. */
const capitons = (P, nu, nv, h, clair, creux, tour) => {
  const F = [], U = nu * 2, V = nv * 2, dans = ([i, j]) => (tour || (i >= 0 && i <= U)) && j >= 0 && j <= V, bord = (i, j) => (!tour && (i === 0 || i === U)) || j === 0 || j === V;
  for (let i = 0; i < U + (tour ? 0 : 1); i++) for (let j = 0; j <= V; j++) {
    if ((i + j) % 2 === 0) { if (!bord(i, j)) F.push([OR, P(i, j - 0.17, h * 0.4), P(i + 0.15, j, h * 0.4), P(i, j + 0.17, h * 0.4), P(i - 0.15, j, h * 0.4)]); continue; }
    const c = P(i, j, bord(i, j) ? 0 : h), K = [[i, j - 1], [i + 1, j], [i, j + 1], [i - 1, j]]; K.forEach((a, k) => { const d = K[(k + 1) % 4]; if (dans(a) && dans(d)) F.push([k === 1 || k === 2 ? clair : creux, c, P(...a, 0), P(...d, 0)]); });
  } return F;
};
/** Volume souple ombré en doux : boule étirée, k < 1 = plus carrée. */
function boule(kit, b, pos, r, color, seg = 8, ring = 6, k = 1) {
  const g = new kit.THREE.SphereGeometry(1, seg, ring), a = g.attributes.position; if (k !== 1) for (let i = 0; i < a.count; i++) a.setXYZ(i, ...[a.getX(i), a.getY(i), a.getZ(i)].map((v) => Math.sign(v) * Math.abs(v) ** k)); return b.geo(g, pos, color, { smooth: true, scale: r });
}
/** Robe → nuances. Une robe pâle prend l'accent pour ses parties sombres : pas de gris. */
function nuances(kit, { main, accent }) {
  const T = kit.THREE, c = new T.Color(main), pale = c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.4, mix = (a, b, k) => '#' + new T.Color(a).lerp(new T.Color(b), k).getHexString();
  return { main, vif: pale ? accent : main, clair: mix(main, '#fff', pale ? 0.5 : 0.08), creux: pale ? mix(main, accent, 0.2) : main, sombre: pale ? mix(accent, NUIT, 0.15) : mix(main, NUIT, 0.32), plume: [accent, mix(accent, '#fff', 0.3)], velours: [mix(accent, '#fff', 0.14), mix(accent, NUIT, 0.18), mix(accent, NUIT, 0.45)] };
}

/* ================= Carrosserie ================= */
/** Tout ce qui ne bouge pas. */
function caisse(kit, { main, clair, creux, sombre, velours: [vc, vs, vn] }) {
  const T = kit.THREE, b = kit.sculpt();
  // châssis entre les chenilles, puis tablier : une seule courbe d'aile de l'avant à l'arrière, liseré de laiton
  b.plate([[-1.5, -0.1], [-1.32, -0.36], [1.3, -0.36], [1.66, 0], [1.66, 0.36], [-1.5, 0.36]], 1.12, [0, 0, 0], NUIT);
  const aile = [[1.82, 0.6], [1.6, 0.46], [1.3, 0.41], [-1.25, 0.41], [-1.5, 0.37], [-1.68, 0.26]]; b.plate([...aile.map(([x, y], i) => [x, y - (i ? 0.075 : 0.03)]), ...aile.slice().reverse()], 2.24, [0, 0, 0], sombre); peint(kit, b, (x, y, z) => (Math.abs(z) > 1.11 ? LAITON : null));
  // caisse de coupé : ventre rentré, ceinture, corniche débordante, flancs capitonnés
  const plan = (y, x0, x1, w, c) => [[x1, y, w - c], [x1 - c, y, w], [x0 + c, y, w], [x0, y, w - c], [x0, y, c - w], [x0 + c, y, -w], [x1 - c, y, -w], [x1, y, c - w]];
  const E = [plan(0.4, -1.12, 0.4, 0.62, 0.1), plan(0.52, -1.25, 0.52, 0.78, 0.14), plan(0.98, -1.25, 0.52, 0.8, 0.14), plan(1.0, -1.33, 0.6, 0.88, 0.16), plan(1.06, -1.33, 0.6, 0.88, 0.16), plan(1.1, -1.22, 0.49, 0.76, 0.14)];
  peau(kit, b, [...nappe(E, (i) => [sombre, main, LAITON, CREME, sombre][i]), [sombre, ...E[5].slice().reverse()]]); for (const x of [-1.11, 0.02]) peau(kit, b, capitons((i, j, h) => [x + i * 0.18, 0.52 + j * 0.115, 0.782 + j * 0.005 + h], 1, 2, 0.06, clair, creux), 1);
  // baie éclairée, cadre de laiton, rideaux à embrasses
  const X = -0.365, baie = (m, z) => [[-0.34, 0.53], [0.34, 0.53], [0.34, 0.82], [0.24, 0.925], [0, 0.96], [-0.24, 0.925], [-0.34, 0.82]].map(([x, y]) => [X + x + Math.sign(x) * m, y + (y < 0.7 ? -m * 0.4 : m), z]);
  peau(kit, b, nappe([baie(0.03, 0.78), baie(0.03, 0.865), baie(-0.02, 0.865), baie(-0.02, 0.81)], (i) => (i === 1 ? OR : LAITON), 1), 1); b.both((k) => b.geo(new T.PlaneGeometry(0.62, 0.36), [X, 0.71, k * 0.815], '#ffd37a', { rot: [0, k > 0 ? 0 : Math.PI, 0], unlit: true }));
  for (const k of [-1, 1]) peau(kit, b, [[vc, 0.82, [0.32, 0.53], [0.32, 0.82], [0.23, 0.91], [0, 0.945], [0.1, 0.86], [0.2, 0.7], [0.13, 0.53]], [vs, 0.824, [0.32, 0.53], [0.26, 0.7], [0.2, 0.7], [0.13, 0.53]], [OR, 0.828, [0.32, 0.67], [0.32, 0.725], [0.19, 0.725], [0.185, 0.67]]].map(([c, z, ...p]) => [c, ...(k > 0 ? p : p.reverse()).map(([u, y]) => [X + k * u, y, z])]), 1);
  // bergère sur l'impériale : couronne capitonnée, dossier haut, devant ouvert, bourrelet doré ; la Baronne est assise dedans
  const bord = (a) => 1.12 + 0.16 * smooth(0.25, 1.2, a) + 0.17 * smooth(1.5, 2.6, a), siege = (i, j, h, r = 0.68 + j * 0.03) => { const a = i / 24 * TAU; return [-0.44 + Math.cos(a) * (r + h), lerp(1.07, bord(Math.min(a, TAU - a)), j / 2), -Math.sin(a) * (r + h)]; };
  const anneau = (j, r, y) => Array.from({ length: 12 }, (_, i) => { const p = siege(i * 2, j, 0, r); p[1] += y; return p; });
  peau(kit, b, [...capitons(siege, 12, 1, 0.07, vc, vs, 1), ...nappe([anneau(2, 0.74, 0), anneau(2, 0.795, 0.03), anneau(2, 0.76, 0.08), anneau(2, 0.68, 0.075), anneau(2, 0.64, 0), anneau(0, 0.62, 0.02)], (i) => [LAITON, OR, OR, vn, vn][i], 1)]);
  b.geo(new T.SphereGeometry(1, 10, 5, 0, TAU, 0, 1.9), [-0.46, 1.14, 0], ROUX, { smooth: true, scale: [0.48, 0.38, 0.49] }); peint(kit, b, (x, y, z) => (x > -0.36 && Math.abs(z) < 0.32 ? POIL : null));
  // chaudière cerclée, cheminée tulipe, tonnelet-réservoir, projecteurs et lanternes
  peau(kit, b, tourne(10, 'x', [0, 0.73, 0], [[0.32, 0.5, main], [0.32, 0.64, LAITON], [0.33, 0.72, main], [0.32, 1.22, LAITON], [0.33, 1.32, sombre], [0.2, 1.46, LAITON], [0.12, 1.53, OR]]));
  b.at([1.04, 1.0, 0], [0, 0, 0.08], () => peau(kit, b, tourne(8, 'y', [0, 0, 0], [[0.17, 0, LAITON], [0.11, 0.08, PRUNE], [0.1, 0.46, LAITON], [0.14, 0.5, PRUNE], [0.12, 0.55, LAITON], [0.25, 0.76, OR], [0.19, 0.78, NUIT], [0.08, 0.6, NUIT]])));
  peau(kit, b, tourne(9, 'z', [-1.54, 0.68, 0], [[0.2, -0.6, BOIS, AUBIER], [0.24, -0.46, LAITON], [0.255, -0.36, BOIS], [0.28, 0, BOIS], [0.255, 0.36, LAITON], [0.24, 0.46, BOIS], [0.2, 0.6, AUBIER]])); b.torus(0.075, 0.022, [-1.58, 0.14, 0], OR, { tseg: 3, seg: 7 });
  b.both((k) => {
    b.cyl(0.035, 0.035, 0.34, [1.38, 0.58, k * 0.62], LAITON, { seg: 4 }); peau(kit, b, tourne(8, 'x', [1.38, 0.86, k * 0.62], [[0.07, -0.16, LAITON, LAITON], [0.16, -0.06, LAITON], [0.19, 0.06, OR], [0.155, 0.07]]));
    b.geo(new T.CircleGeometry(0.17, 8), [1.445, 0.86, k * 0.62], '#fff0b8', { rot: [0, Math.PI / 2, 0], unlit: true }); b.box([0.05, 0.1, 0.16], [-1.68, 0.3, k * 0.95], '#ff5a3c', { unlit: true });
  }); return b;
}
/** Lame galbée : tôle creuse à fronton et coquille, anneau d'attelage. Repère : articulation sur le châssis. */
function lame(kit, { main, sombre }) {
  const b = kit.sculpt(), n = 10, H = (z) => 0.64 + 0.14 * Math.exp(-((z / 0.36) ** 2)) + 0.07 * smooth(0.75, 1.13, Math.abs(z)), face = (z, h) => 0.6 - 0.2 * (1 - (2 * h - 1) ** 2) + 0.05 * smooth(0.5, 1.13, Math.abs(z)) + (h > 0.8 ? 0.03 : 0);
  const S = Array.from({ length: n + 1 }, (_, j) => { const z = lerp(-1.13, 1.13, j / n), pt = (h, e = 0) => [face(z, h) - e, -0.22 + h * H(z), z]; return [pt(0), pt(0.11), pt(0.5), pt(0.87), pt(1), pt(1, 0.05), pt(0.5, 0.05), pt(0, 0.05)]; });
  peau(kit, b, [...nappe(S, (i, j) => (j === 0 || j === 3 || j === 4 || j === 7 ? LAITON : j < 3 ? main : sombre), 1), [LAITON, ...S[0].slice().reverse()], [LAITON, ...S[n]]]);
  const x = face(0, 1) - 0.02, Q = Array.from({ length: 10 }, (_, i) => { const a = lerp(-0.25, Math.PI + 0.25, i / 9), r = i % 2 ? 0.23 : 0.19; return [x, 0.54 + Math.sin(a) * r, Math.cos(a) * r]; }); peau(kit, b, Q.slice(1).flatMap((q, i) => { const c = i % 2 ? OR : LAITON; return [[c, [x + 0.05, 0.52, 0], q, Q[i]], [c, [x - 0.05, 0.52, 0], Q[i], q]]; }));
  b.both((k) => { b.box([0.46, 0.08, 0.09], [0.17, 0, k * 0.42], LAITON); b.box([0.5, 0.05, 0.06], [0.28, 0.33, k * 0.7], LAITON, { rot: [0, 0, 0.1] }); }); b.torus(0.075, 0.022, [0.42, 0.2, 0], OR, { tseg: 3, seg: 7, axis: 'x' }); return b;
}

/* ================= La pilote ================= */
/** Tête altière, collier de perles et capeline. Repère : base du cou. */
function tete(kit, { main, sombre, velours }) {
  const b = kit.sculpt(); boule(kit, b, [-0.05, 0.1, 0], [0.26, 0.29, 0.27], POIL, 7, 4);
  boule(kit, b, [0.05, 0.42, 0], [0.35, 0.32, 0.34], ROUX, 10, 7); peint(kit, b, (x, y, z) => (Math.abs(z) < 0.09 && x > 0.05 ? POIL : x > 0.2 && y < 0.31 ? POIL : x > 0.13 && y < 0.56 && Math.abs(z) < 0.31 ? BRUN : null));
  boule(kit, b, [0.47, 0.3, 0], [0.27, 0.165, 0.215], POIL, 8, 6, 0.72); boule(kit, b, [0.42, 0.11, 0], [0.2, 0.08, 0.12], ROSE, 6, 4); boule(kit, b, [0.72, 0.42, 0], [0.085, 0.08, 0.12], NUIT, 6, 4);
  b.both((k) => { boule(kit, b, [0.3, 0.5, k * 0.152], [0.07, 0.085, 0.072], '#fff', 6, 6); peint(kit, b, (x, y) => (y < 0.46 ? ROSE : null)); boule(kit, b, [0.352, 0.492, k * 0.17], [0.028, 0.05, 0.04], NUIT, 5, 4); });
  b.at([-0.03, 0.08, 0], [0, 0, -0.16], () => { peau(kit, b, tourne(10, 'y', [0, 0, 0], [[0.3, -0.055, velours[2]], [0.292, 0.06]])); for (let i = 0; i < 9; i++) { const a = lerp(-2, 2, i / 8); boule(kit, b, [Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32], [0.056, 0.06, 0.056], IVOIRE, 5, 3); } });
  const cercle = (r, y, w = 0) => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.cos(a) * r * 1.05, y + w * (Math.cos(2 * a) + 0.5 * Math.cos(a)), Math.sin(a) * r]; }), R = [cercle(0.27, -0.03), cercle(0.5, -0.02, -0.055), cercle(0.27, 0), cercle(0.26, 0.09), cercle(0.22, 0.21)]; // capeline : dessous, bord ondulé, ruban, calotte
  b.at([0, 0.65, 0], [-0.14, 0, 0.17], () => peau(kit, b, [...nappe(R, (i) => [sombre, main, OR, main][i]), [main, ...R[4].slice().reverse()]])); return b;
}
/** Plume d'autruche : quille recourbée, barbes en dents, large dans le plan x-y. */
function plume(kit, { plume: [c, c2] }) {
  const Q = [[0, 0, 0.02], [-0.04, 0.15, 0.09], [-0.12, 0.29, 0.07], [-0.23, 0.39, 0.13], [-0.37, 0.44, 0.09], [-0.51, 0.42, 0.13], [-0.62, 0.33, 0.085], [-0.68, 0.21, 0.09], [-0.66, 0.1, 0.04], [-0.6, 0.06, 0.01]];
  return peau(kit, kit.sculpt(), nappe(Q.map(([x, y, w], i) => { const a = Q[Math.max(0, i - 1)], d = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(d[0] - a[0], d[1] - a[1]), nx = -(d[1] - a[1]) / l * w, ny = (d[0] - a[0]) / l * w; return [[x + nx, y + ny, 0], [x, y, 0.035], [x - nx, y - ny, 0], [x, y, -0.035]]; }), (i, j) => (j === 0 || j === 3 ? c2 : c)));
}
/** Goutte molle pendue par le haut : oreilles, bajoues, paupières, langue et bave. */
function molle(kit) { const b = kit.sculpt(), g = new kit.THREE.SphereGeometry(1, 6, 4), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const u = (1 - a.getY(i)) / 2, w = 0.5 + 0.62 * u; a.setXYZ(i, a.getX(i) * w, -u, a.getZ(i) * w); } return b.geo(g, [0, 0, 0], '#fff', { smooth: true }); }
/** Levier de direction et la patte qui le tient. Repère : pied du levier. */
function levier(kit) {
  const T = kit.THREE, b = kit.sculpt(); b.tube([[0, -0.05, 0], [-0.05, 0.28, 0]], 0.022, LAITON, { seg: 4, steps: 1 }).geo(new T.OctahedronGeometry(0.05), [-0.055, 0.33, 0], IVOIRE); boule(kit, b, [-0.06, 0.22, 0], [0.105, 0.08, 0.095], POIL, 6, 4);
  return b.geo(new T.CylinderGeometry(0.075, 0.13, 0.42, 6, 1, true), [-0.27, 0.19, 0], ROUX, { smooth: true, rot: [0, 0, -1.4] });
}

export default {
  id: 'baronne', name: 'La Baronne', pilote: { nom: 'La Baronne', espece: 'saint-bernard' }, devise: 'Je ne grimpe pas : je m\'élève.',
  notes: { puissance: 4, adherence: 5, stabilite: 5, autonomie: 3 },
  colors: [{ name: 'Grenat d\'opéra', main: '#a8213f', accent: '#1e7f86' }, { name: 'Vert paon', main: '#0f6b62', accent: '#e8694c' }, { name: 'Dragée', main: '#f0a8b6', accent: '#7a2c62' }, { name: 'Bal blanc', main: '#f3ead6', accent: '#3a4fa6' }],
  son: { cyl: 3, bas: 26, haut: 92, rauque: 0.7, sifflet: 0.3 },
  spec: {
    mass: 2050, size: [3.6, 1.3, 1.9], engine: { F: 16500, P: 130e3, vmax: 17.9, rev: 0.5, brake: 7 }, drag: 0.006, burn: 0.0248, crr: 0.018, bodyMu: 0.25, headV: 2.6,
    susp: { damp: 1.35, travel: 0.28 }, steer: { lat: 4.1, max: 0.45 }, align: { k: 56, c: 13 }, air: { up: 4.2, down: 4.6, damp: 1.1, max: 4 },
    wheels: [1, -1].flatMap((s) => GALETS.map(([x, y, freq, travel]) => ({ pos: phys([x, y, s * ZC]), r: RS, w: 0.46, mu: 1.4, freq, ...(travel && { travel }) }))), // à droite de l'avant à l'arrière, puis à gauche
    spheres: [[1.93, 0.08, 0.82, 0.3], [1.93, 0.08, -0.82, 0.3], [1.2, -0.08, 0, 0.3], [-0.5, -0.08, 0, 0.3], [-1.9, -0.1, 0.7, 0.26], [-1.9, -0.1, -0.7, 0.26], [-0.5, 0.82, 0.58, 0.3], [-0.5, 0.82, -0.58, 0.3], [1.02, 1.52, 0, 0.22]].map(([x, y, z, r]) => ({ c: phys([x, y, z]), r })), // lame, ventre, rouleau, caisse, cheminée
    boxes: [[[0.08, -0.05, 0], [1.72, 0.46, 1.1]], [[2.02, 0.12, 0], [0.21, 0.36, 1.14]], [[-1.9, -0.12, 0], [0.26, 0.22, 0.98]], [[-0.6, 0.86, 0], [1.2, 0.46, 0.84]], [[1.06, 0.74, 0], [0.48, 0.33, 0.5]]].map(([c, h]) => ({ c: phys(c), h })), // chenilles, lame, rouleau, caisse, chaudière
    head: { c: phys([-0.28, 1.69, 0]), r: 0.32 }, hitch: { front: phys([2, 0.18, 0]), rear: phys([-1.64, 0.16, 0]) },
  },
  ability: {
    name: 'Crampons', desc: 'Quatre secondes de griffes : adhérence presque doublée ; gaz lâchés, elle s\'ancre même dans 60 %.', time: 4, cooldown: 8, tick(v) { v.grip = 2; },
    always(v) { // la bande lie les 5 galets d'un côté ; griffes plantées et gaz lâchés, les chenilles sont bloquées
      const W = v.wheels, ancre = v.abOn > 0 && v.input.gas < 0.1 && v.speed < 2.5;
      for (let k = 0; k < 10; k += 5) { let om = 0; for (let i = k; i < k + 5; i++) om += W[i].om / 5; for (let i = k; i < k + 5; i++) { const w = W[i]; w.libre ??= w.iI; w.iI = ancre ? 1e-6 : w.libre; w.om = ancre ? 0 : om; } }
    },
  },

  build(kit, look = {}) {
    const T = kit.THREE, N = nuances(kit, { ...this.colors[0], ...look }), body = new T.Group(), modele = new T.Group(), D = new T.Object3D(); modele.position.y = -CDM; body.add(modele);
    const groupe = (dans, x, y, z, ...o) => { const g = new T.Group(); g.position.set(x, y, z); g.add(...o); dans.add(g); return g; };
    const lot = (b, n, dans = modele) => { const q = new T.InstancedMesh(b.geometry(), kit.mat('#fff', { vertex: true }), n); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.instanceMatrix.setUsage(T.DynamicDrawUsage); dans.add(q); return q; }, lotF = (F, n) => lot(peau(kit, kit.sculpt(), F), n);
    const pose = (m, i, p, r, s) => { D.position.set(...p); D.rotation.set(...r); D.scale.set(...s); D.updateMatrix(); m.setMatrixAt(i, D.matrix); m.instanceMatrix.needsUpdate = true; };
    modele.add(caisse(kit, N).mesh());
    // galets en cocarde (face vue +z), patins à barrette de laiton, griffes d'ivoire (une au bord, une au milieu)
    const galets = lotF(tourne(10, 'z', [0, 0, 0], [[RG, -0.2, PRUNE, NUIT], [RG, 0.2, LAITON], [0.2, 0.2, (j) => (j % 2 ? N.vif : CREME)], [0.08, 0.13, OR], [0, 0.24]]), 10);
    const coupe = (z) => [[-0.116, 0, z], [0.116, 0, z], [0.036, 0.075, z], [-0.036, 0.075, z]], patins = lotF([...nappe([coupe(-0.24), coupe(0.24)], (_, j) => [NUIT, PRUNE, LAITON, PRUNE][j], 1), [FER, ...coupe(0.24)], [FER, ...coupe(-0.24).reverse()]], NP * 2);
    const griffes = lotF([[0.24, 0.37], [-0.02, -0.04]].flatMap(([z, pointe]) => [[0.055, -0.2, z], [-0.055, -0.2, z], [0, 0, z - 0.09]].map((p, i, Q) => [IVOIRE, p, [0, 1, pointe], Q[(i + 1) % 3]])), NP * 2);
    // rouleau cannelé au bout de ses bras, lame, tête et plume
    const etoile = (z) => Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU, r = i % 2 ? 0.195 : 0.23; return [Math.cos(a) * r, Math.sin(a) * r, z]; }), ferrure = kit.sculpt(); ferrure.both((k) => ferrure.box([0.56, 0.08, 0.07], [-0.23, -0.13, k * 0.5], LAITON, { rot: [0, 0, 0.55] }));
    const bras = groupe(modele, -1.48, -0.05, 0, ferrure.mesh()), rouleau = groupe(bras, -0.46, -0.28, 0, peau(kit, kit.sculpt(), [...nappe([etoile(-0.98), etoile(0.98)], (_, j) => (j % 4 < 2 ? PRUNE : LAITON), 1), [LAITON, ...etoile(0.98)], [LAITON, ...etoile(-0.98).reverse()]]).mesh());
    const soc = groupe(modele, 1.56, -0.02, 0, lame(kit, N).mesh()), crane = groupe(modele, -0.36, 1.34, 0, tete(kit, N).mesh()), aigrette = groupe(crane, -0.1, 0.72, 0.2, plume(kit, N).mesh());
    // oreilles, bajoues, paupières (deux de chaque), langue et bave ; leviers ; vapeur
    const mou = lot(molle(kit), 8, crane); [BRUN, BRUN, BABINE, BABINE, ROUX, ROUX, '#e5627c', '#d5eef7'].forEach((c, i) => mou.setColorAt(i, new T.Color(c)));
    const leviers = lot(levier(kit), 2), vapeur = lot(boule(kit, kit.sculpt(), [0, 0, 0], [1, 0.85, 1], CREME, 6, 4), 4, body), bouffees = Array.from({ length: 4 }, () => ({ age: 9, p: [0, 0, 0], v: [0, 0, 0] })); vapeur.castShadow = vapeur.receiveShadow = false;

    const moyeux = GALETS.map(() => [0, 0]); let L0 = 0;           // centres des galets du côté traité ; longueur nominale de la bande
    const poseXY = (m, i, x, y, z, ux, uy, ky = 1, s = 1) => m.instanceMatrix.array.set([ux * s, uy * s, 0, 0, -uy * ky, ux * ky, 0, 0, 0, 0, s, 0, x, y, z, 1], i * 16);
    /** Place galets, patins et griffes d'un côté (0 = droite, 1 = gauche) d'après le débattement réel ; renvoie la distance défilée. */
    const chenille = (v, cote, sortie) => {
      const s = cote ? -1 : 1, z = s * ZC; let d = 0, k = 0; for (let i = 0; i < 5; i++) { const w = v.wheels[cote * 5 + i]; moyeux[i][0] = w.pos[0]; moyeux[i][1] = w.pos[1] + CDM + w.comp - w.sag - v.lift; d += w.ang * RS / 5; }
      const allure = clamp(Math.abs(v.speed) / 8, 0, 1), P = boucle(moyeux, 0.024, (u) => 0.012 * allure * Math.sin(u * 11 - d * 4)), L = P.at(-1)[2]; L0 ||= L;
      const sur = (q) => { q = ((q % L) + L) % L; if (P[k][2] > q) k = 0; while (P[k + 1][2] < q) k++; const a = P[k], b = P[k + 1], u = (q - a[2]) / (b[2] - a[2] || 1); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]; };
      moyeux.forEach(([x, y], i) => { const a = i * 0.4 - d / RG; poseXY(galets, cote * 5 + i, x, y, z, Math.cos(a), Math.sin(a), 1, s); });
      for (let i = 0; i < NP; i++) { // un patin = un maillon rigide entre deux points de la bande
        const q = (i / NP + d / L0) * L, a = sur(q - 0.1), b = sur(q + 0.1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, j = cote * NP + i;
        poseXY(patins, j, x, y, z, ux, uy); if (sortie > 0) poseXY(griffes, j, x - uy * 0.04, y + ux * 0.04, z, ux, uy, 0.2 * sortie, s);
      } return d;
    };

    const S = { griffes: 0, rouleau: -0.33, vx: 0, vy: 0, ax: 0, ay: 0, saut: 0, dsaut: 0, ko: 0, barre: 0, nez: 0.1, souffle: 0, n: 0 };
    return { body, wheels: this.spec.wheels.map(() => new T.Group()), anim(v, dt, t, actor) {
      const h = Math.min(dt, 0.05), vers = (cle, but, k) => (S[cle] += (but - S[cle]) * (1 - Math.exp(-k * h))), ko = v.ko ? 1 : 0, vent = clamp(v.speed / 16, -0.3, 1), p = v.pitch;
      S.griffes = clamp(S.griffes + (v.abOn > 0 ? 8 : -5) * h, 0, 1); griffes.visible = S.griffes > 0; chenille(v, 1, S.griffes); const d = chenille(v, 0, S.griffes); for (const m of [galets, patins, griffes]) m.instanceMatrix.needsUpdate = true;
      // rouleau : traîne sur le sol deviné sous les deux derniers galets
      const [, , , g, r] = moyeux, sol = r[1] - RS + 0.23 + clamp((r[1] - g[1]) / (r[0] - g[0]), -0.5, 0.5) * (-1.94 - r[0]); vers('rouleau', v.ground > 2 ? clamp(sol, -0.42, -0.1) : -0.42, 16); bras.rotation.z = -(S.rouleau + 0.33) / 0.46; rouleau.rotation.z = -d / 0.23;
      // secousse ressentie par les parties molles : +1 en chute libre, −1 à l'écrasement (ressort peu amorti)
      if (dt > 1e-3) { vers('ay', clamp((v.v[1] - S.vy) / dt, -40, 60), 22); vers('ax', clamp((v.v[0] - S.vx) / dt, -20, 20), 10); S.vy = v.v[1]; S.vx = v.v[0]; }
      S.dsaut += ((clamp(-S.ay / 11, -1.2, 1) - S.saut) * 170 - S.dsaut * 9) * h; S.saut = clamp(S.saut + S.dsaut * h, -1.4, 1.5); const f = S.saut, vol = Math.max(0, f), K = vers('ko', ko, 5), b = vers('barre', v.input.steer * (1 - ko), 9);
      // port de tête : museau levé en montée, tenu à l'horizontale en descente ; KO, il pend par-dessus bord
      vers('nez', ko ? -0.34 : 0.1 + p * (p > 0 ? 0.5 : -0.75), 6); crane.rotation.set(-b * 0.12, -b * 0.42 - K * 1.05, clamp(S.nez, -0.6, 0.75) + f * 0.12 + Math.sin(t * 1.7) * 0.015 * (1 - ko)); crane.position.set(-0.36 + K * 0.06, 1.34 + f * 0.035, K * 0.24);
      const paupiere = lerp(clamp(0.105 - vol * 0.09 + (t % 3.7 < 0.13 ? 0.12 : 0), 0.02, 0.19), 0.19, K);
      for (const k of [1, -1]) {
        const i = k > 0 ? 0 : 1, bat = 0.05 * Math.sin(t * 13 + i) * Math.max(0, vent);
        pose(mou, i, [-0.05, 0.66, k * 0.27], [-k * (0.3 + vol * 1.5 + bat), 0, -0.12 - vent * 0.5 - S.ax * 0.02], [0.17, 0.42 - Math.min(0, f) * 0.05, 0.06]);
        pose(mou, 2 + i, [0.5, 0.37, k * 0.165], [-k * (0.1 + vol * 1.25 + bat), 0, -0.05 - vent * 0.25 - S.ax * 0.015], [0.19, 0.36 - f * 0.05, 0.085]);
        pose(mou, 4 + i, [0.31, 0.61, k * 0.154], [0, 0, 0.1], [0.09, paupiere, 0.09]); pose(leviers, i, [0.38, 1.07, k * 0.33], [0, k * 0.1, -k * b * 0.24 + K * 0.3], [1, 1, 1]);
      }
      mou.count = K > 0.05 ? 8 : 6; pose(mou, 6, [0.62, 0.17, 0], [0, 0, 0.45], [0.05, 0.36 * K, 0.1]); pose(mou, 7, [0.6, 0.08, 0.17], [0, 0, 0.36], [0.03, K * (0.38 + 0.12 * Math.sin(t * 2.3)), 0.03]);
      aigrette.rotation.set(0.1, -0.5, -vent * 0.35 + f * 0.35 + Math.sin(t * 6) * 0.04 * (0.4 + vent)); soc.rotation.z = -K * 0.16 + f * 0.03 - v.input.brake * 0.03;
      // vapeur : chaque bouffée reste où elle est née ; suivie en repère piste, puis ramenée dans celui de la caisse
      S.souffle += h * (0.8 + v.thr * 2.6 + S.griffes * 2) * (1 - ko * 0.5); if (S.souffle > 0.55) { S.souffle = 0; const q = bouffees[S.n = (S.n + 1) % 4]; q.age = 0; v.pt(phys([0.98, 1.78, 0]), q.p); q.v = [v.v[0] * 0.35, 2.3 + Math.max(0, v.v[1] * 0.5), v.v[2] * 0.3 - 0.9]; }
      const R = v.R, o = actor ? [actor.s, actor.y, actor.l] : v.p;
      bouffees.forEach((q, i) => { q.age += h * 1.25; const e = q.p.map((x, j) => (q.p[j] = x + q.v[j] * h) - o[j]), k = q.age < 1 && Math.hypot(...e) < 9 ? (0.11 + 0.24 * q.age) * Math.sin(Math.min(1, q.age * 1.4 + 0.25) * Math.PI) ** 0.7 : 0; pose(vapeur, i, [0, 1, 2].map((c) => R[c] * e[0] + R[3 + c] * e[1] + R[6 + c] * e[2]), [0, i, 0], [k, k, k]); });
    } };
  },
};
