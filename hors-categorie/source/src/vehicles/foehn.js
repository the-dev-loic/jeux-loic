// Föhn : bolide de record, du nom du vent chaud des Alpes. Long, bas, fuselé : grisant une fois lancé, délicat dans les bosses.
import { clamp, lerp, smooth } from '../core/math.js';

/* ---------- formes : tout le bolide est taillé dans des gouttes d'eau ---------- */
const RAD = Math.PI / 180, TON = { ombre: '#3b2a52', laiton: '#dfa347', cuivre: '#b8652f', creme: '#fff0d0', cuir: '#8f4a2c', cuir2: '#c98350', pelage: '#e6a75f', pelage2: '#c98245', truffe: '#b8465a', ambre: '#ffc53d', encre: '#2a1f3a', pneu: '#2c2239', pneu2: '#43355a', verre: '#c4ece6' };
const AV = { x: 1.22, y: -0.16, z: 0.94, r: 0.46, w: 0.22 }, AR = { x: -1.26, y: -0.14, z: 0.92, r: 0.48, w: 0.28 }, NEZ = 2.2, LONG = 4.34;
/** Profil de goutte sur t∈[0,1] : arrondi jusqu'à m, puis fuite en puissance p. */
const goutte = (t, m, p) => (t < m ? Math.sqrt(Math.max(0, 1 - (1 - t / m) ** 2)) : 1 - ((t - m) / (1 - m)) ** p);
const bombe = (c, e = 0.87) => Math.sign(c) * Math.abs(c) ** e, grille = (n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
/** Coupe du fuselage : t = 0 au nez, 1 à la queue → axe c, hauteurs up/dn, demi-largeur w. */
const coupe = (t) => ({ x: NEZ - LONG * t, c: 0.1 * smooth(0, 0.25, t) - 0.1 + 0.12 * smooth(0.55, 1, t), up: 0.42 * goutte(t, 0.36, 1.9), dn: 0.46 * goutte(t, 0.4, 2.6) * lerp(0.6, 1, smooth(0, 0.3, t)), w: 0.57 * goutte(t, 0.34, 1.7) });
/** Point de la coque ; a en degrés : −90 ventre, 0 flanc droit, 90 dos, 180 flanc gauche. k = décollement. */
const coque = (t, a, k = 0) => { const q = coupe(t), s = bombe(Math.sin(a * RAD)), c = bombe(Math.cos(a * RAD)); return [q.x, q.c + ((s > 0 ? q.up : q.dn) + k) * s, (q.w + k) * c]; };
const dos = (x, z = 0) => { const q = coupe((NEZ - x) / LONG); return q.c + q.up * (1 - Math.min(1, Math.abs(z / q.w)) ** 2.3) ** 0.435; };
const moins = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Peau lisse P(u,a) → [x,y,z] sur la grille U × A : normales continues, une teinte par maille (null = vide). sens 0 = vers l'extérieur. */
function peau(kit, b, U, A, P, teinte, sens = 0) {
  const { THREE } = kit, lo = Math.min(...U) + 4e-3, hi = Math.max(...U) - 4e-3, lots = new Map();
  const S = U.map((u) => A.map((a) => { const c = clamp(u, lo, hi), n = unit(croix(moins(P(c + 2e-3, a), P(c - 2e-3, a)), moins(P(c, a + 0.3), P(c, a - 0.3)))); return [...P(u, a), ...n]; }));
  const L = S.flat(), g = [0, 1, 2].map((k) => L.reduce((s, p) => s + p[k], 0) / L.length), k = sens || Math.sign(L.reduce((s, p) => s + [0, 1, 2].reduce((d, i) => d + (p[i] - g[i]) * p[i + 3], 0), 0));
  const loin = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 1e-4;
  const tri = (o, p, q, r) => { if (loin(p, q) && loin(q, r) && loin(r, p)) for (const s of k > 0 ? [p, q, r] : [p, r, q]) { o.p.push(s[0], s[1], s[2]); o.n.push(s[3] * k, s[4] * k, s[5] * k); } };
  for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < A.length - 1; j++) {
    const c = typeof teinte === 'function' ? teinte(i, j) : teinte; if (!c) continue; if (!lots.has(c)) lots.set(c, { p: [], n: [] });
    const o = lots.get(c); tri(o, S[i][j], S[i + 1][j], S[i + 1][j + 1]); tri(o, S[i][j], S[i + 1][j + 1], S[i][j + 1]);
  }
  for (const [c, o] of lots) { const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); b.geo(h, [0, 0, 0], c, { smooth: true }); }
  return b;
}
const miroir = (H) => [...H, ...H.slice(0, -1).reverse().map((a) => 180 - a)];   // demi-section → tour complet

/* ---------- carrosserie ---------- */
function carrosserie(kit, main, acc) {
  const b = kit.sculpt(), S = (U, A, P, c, s) => peau(kit, b, U, A, P, c, s);
  // fuselage : dos couleur robe, ventre sombre, trois filets de vitesse décalés, bande centrale du capot
  const H = [-90, -42, -12, 8, 13, 20, 25, 32, 37, 52, 68, 82, 90], U = [0.085, 0.12, 0.165, 0.22, 0.29, 0.36, 0.43, 0.51, 0.59, 0.67, 0.75, 0.83, 0.92, 1], filet = { 3: [0.1, 0.96], 5: [0.2, 0.9], 7: [0.34, 0.82] };
  S(U, miroir(H), coque, (i, j) => { const h = Math.min(j, 23 - j), f = filet[h], t = (U[i] + U[i + 1]) / 2; return h < 1 ? TON.ombre : (f && t > f[0] && t < f[1]) || (h === 11 && t < 0.44) ? acc : main; });
  // calandre en éventail : côtes de laiton qui rayonnent depuis le bas du nez
  const E = [-90, -45]; for (let i = 0; i <= 12; i++) { const a = -18 + i * 18; E.push(a - 3.2, a + 3.2); } E.push(225, 270);
  S([0, 0.018, 0.045, 0.085], E, coque, (i, j) => (j < 2 || j > 26 || j % 2 ? TON.ombre : TON.laiton));
  b.tube(grille(13, -28, 208).map((a) => coque(0.085, a, 0.006)), 0.026, TON.laiton, { steps: 14, seg: 4, smooth: true });
  // poste de pilotage : fond sombre, bourrelet de cuir, saute-vent
  const bord = (a, k = 1) => { const x = -0.27 + 0.39 * k * Math.cos(a), z = 0.27 * k * Math.sin(a); return [x, dos(x, z) + 0.02, z]; };
  S([0, 1], grille(12, 0, 360), (u, a) => bord(a * RAD, u), TON.encre, -1); b.tube(grille(11, 0, 11 / 12 * 2 * Math.PI).map((a) => bord(a)), 0.05, TON.cuir, { closed: true, steps: 14, seg: 4, smooth: true });
  const vitre = (u, a) => { const c = Math.cos(a * RAD), x = -0.08 + 0.4 * c - 0.13 * u * c, z = (0.33 - 0.05 * u) * Math.sin(a * RAD); return [x, lerp(dos(-0.08 + 0.4 * c, 0.33 * Math.sin(a * RAD)), 0.59 * c ** 0.25, u), z]; }, G = [-66, -44, -24, -8, 8, 24, 44, 66];
  for (const s of [-1, 1]) S([0, 1], G, vitre, (i, j) => (j === 4 || j === 1 ? '#f4fffc' : TON.verre), s); b.tube(G.map((a) => vitre(1, a)), 0.014, TON.laiton, { steps: 8, seg: 3 });
  // appuie-tête profilé d'où jaillit la grande dérive dorsale
  S([0, 0.03, 0.1, 0.25, 0.5, 0.75, 1], miroir([-90, -20, 20, 55, 90]), (t, a) => { const g = goutte(t, 0.16, 1.5); return [lerp(-0.68, -1.75, t), 0.24 + 0.4 * g * bombe(Math.sin(a * RAD)), 0.18 * g * bombe(Math.cos(a * RAD))]; }, main);
  const av = (y) => -0.76 - 1.42 * clamp((y - 0.56) / 0.66, 0, 1) ** 0.66, ar = (y) => -2.04 - 0.5 * clamp((y - 0.1) / 1.12, 0, 1) ** 1.5, rond = (y) => Math.sqrt(Math.max(0, 1 - (y / 1.22) ** 9));
  S([0.1, 0.44, 0.56, 0.62, 0.68, 0.74, 0.8, 0.86, 0.98, 1.1, 1.18, 1.22], [0, 40, 100, 150, 180, 210, 260, 320, 360], (y, a) => { const m = (av(y) + ar(y)) / 2, c = (av(y) - ar(y)) / 2 * rond(y), k = Math.cos(a * RAD); return [m + c * k, y, (0.08 - 0.035 * y) * rond(y) * Math.sin(a * RAD) * (1 + 0.5 * k)]; }, (i) => (i === 2 || i === 4 || i === 6 ? acc : main));
  b.both((s) => {
    // ailettes porteuses vers les carénages de roue
    for (const [x, y, c, z0, z1] of [[1.17, 0.05, 0.28, 0.42, 0.88], [-1.3, 0.09, 0.42, 0.2, 0.84]]) S([0, 0.25, 0.6, 1], grille(8, 0, 360), (u, a) => { const l = c * (0.72 + 0.5 * (1 - u) ** 2); return [x + l * Math.cos(a * RAD), y + 0.05 * Math.sin(a * RAD) * (1 + 0.5 * Math.cos(a * RAD)), s * lerp(z0, z1, u)]; }, main);
    // long échappement latéral : quatre sorties du capot, un seul tube, bout évasé
    b.tube([[0.72, -0.02, 0.6], [0.3, 0.0, 0.625], [-0.3, 0.06, 0.6], [-0.9, 0.2, 0.52], [-1.5, 0.27, 0.46], [-1.98, 0.32, 0.47]].map(([x, h, z]) => [x, h, s * z]), 0.06, TON.laiton, { steps: 10, seg: 6, smooth: true });
    for (let i = 0; i < 4; i++) { const x = 0.86 - i * 0.2; b.tube([[x + 0.1, 0.17, s * 0.5], [x + 0.03, 0.12, s * 0.6], [x - 0.07, 0.0, s * 0.62]], 0.042, TON.laiton, { steps: 2, seg: 5, smooth: true }); }
    b.cyl(0.095, 0.06, 0.24, [-2.05, 0.325, s * 0.473], TON.cuivre, { axis: 'x', seg: 8, open: true, smooth: true }); b.geo(new kit.THREE.CircleGeometry(0.088, 8), [-2.13, 0.33, s * 0.473], TON.encre, { rot: [0, -Math.PI / 2, 0] });
    // phares-obus
    b.lathe([[0.005, -0.3], [0.075, -0.13], [0.105, 0.02], [0.1, 0.07]], [1.56, 0.27, s * 0.33], main, { axis: 'x', seg: 9, smooth: true }); b.geo(new kit.THREE.CircleGeometry(0.094, 9), [1.635, 0.27, s * 0.33], '#fff6d2', { rot: [0, Math.PI / 2, 0], unlit: true });
  });
  // rivets, anneaux de corde, feu arrière
  const { Vector3, Euler, Quaternion, ConeGeometry, CircleGeometry } = kit.THREE, rivet = new ConeGeometry(0.026, 0.016, 6, 1, true);
  for (const [t, n, a0] of [[0.205, 10, 24], [0.46, 8, 44]]) for (let i = 0; i < n; i++) { const a = lerp(a0, 180 - a0, i / (n - 1)), p = coque(t, a, 0.006), q = coque(t, a, 0.05), N = new Vector3(...q).sub(new Vector3(...p)).normalize(), e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), N)); b.geo(rivet, p, TON.laiton, { rot: [e.x, e.y, e.z] }); }
  b.torus(0.07, 0.02, [2.2, -0.16, 0], TON.laiton, { seg: 7, tseg: 3 }); b.torus(0.06, 0.018, [-2.17, 0.12, 0], TON.laiton, { seg: 7, tseg: 3 }); b.cyl(0.05, 0.062, 0.1, [-2.1, 0.34, 0], TON.laiton, { axis: 'x', seg: 8, open: true }); b.geo(new CircleGeometry(0.052, 8), [-2.145, 0.34, 0], '#ff3b55', { rot: [0, -Math.PI / 2, 0], unlit: true });
  return b;
}
/** Carénage de roue, repère du moyeu (roue de rayon 1) : pivote et monte avec elle. */
const carenage = (kit, main, acc) => peau(kit, kit.sculpt(), [0, 0.02, 0.08, 0.17, 0.29, 0.42, 0.6, 0.8, 1], miroir([-90, 0, 14, 24, 55, 90]), (t, a) => { const g = goutte(t, 0.42, 1.8), y = Math.sin(a * RAD); return [lerp(1.3, -1.75, t), 0.26 + 0.06 * t + (y > 0 ? 0.83 : 0.1) * g * bombe(y, 0.8), g ** 0.8 * bombe(Math.cos(a * RAD), 0.8)]; }, (i, j) => (j === 2 || j === 7 ? acc : j === 0 || j === 9 ? TON.ombre : main));
/** Roue : pneu lisse à filet clair, flasque en rayons de soleil (rappel de la calandre). k = côté extérieur. */
function roue(kit, { r, w }, k, main, acc) {
  const h = w / 2, P = [[0.9 * r, -h], [r, -0.26 * w], [r, 0.26 * w], [0.86 * r, h], [0.76 * r, h], [0.68 * r, h - 0.01], [0.18 * r, h + 0.03], [0, h + 0.06]], n = P.length - 1, T = [TON.pneu, null, TON.pneu, TON.creme, TON.laiton, null, TON.laiton];
  return kit.sculpt().at([0, 0, 0], [0, k > 0 ? 0 : Math.PI, 0], (b) => {
    peau(kit, b, grille(n), grille(16, 0, 360), (u, a) => { const i = Math.min(n - 1, Math.floor(u * n + 1e-6)), f = u * n - i, q = lerp(P[i][0], P[i + 1][0], f); return [q * Math.cos(a * RAD), q * Math.sin(a * RAD), lerp(P[i][1], P[i + 1][1], f)]; }, (i, j) => T[i] || (i === 5 ? [acc, main] : [TON.pneu, TON.pneu2])[j % 2]);
    b.geo(new kit.THREE.CircleGeometry(0.9 * r, 14), [0, 0, -h], TON.pneu, { rot: [0, Math.PI, 0] });
  });
}

/* ---------- Colette, lynx aviatrice ---------- */
function tete(kit) { // origine au centre du crâne
  const { THREE } = kit, b = kit.sculpt(), rond = (r, n = 10, a = 0, l = 2 * Math.PI) => new THREE.CircleGeometry(r, n, a, l);
  b.geo(new THREE.SphereGeometry(0.228, 9, 7, Math.PI / 2, Math.PI), [0, 0, 0], TON.pelage, { smooth: true, scale: [1, 0.96, 1.05] });
  b.geo(new THREE.SphereGeometry(0.1, 8, 6), [0.2, -0.085, 0], TON.creme, { smooth: true, scale: [1, 0.78, 1.25] }); b.geo(new THREE.OctahedronGeometry(0.036), [0.297, -0.04, 0], TON.truffe, { scale: [0.7, 0.8, 1.2] });
  b.both((s) => { // yeux ambrés, favoris, oreilles à pinceaux, lunettes relevées
    b.at([0, 0, 0], [0, -s * 0.42, 0.1], () => { const y = Math.PI / 2, f = (r, x, h, c, o) => b.geo(rond(r, o?.n, o?.a, o?.l), [x, h, 0], c, { rot: [0, y, 0], scale: o?.s }); f(0.078, 0.226, 0.012, TON.encre, { s: [1, 1.08, 1] }); f(0.063, 0.234, 0.008, TON.ambre, { s: [1, 1.08, 1] }); f(0.036, 0.24, 0.006, TON.encre, { s: [0.75, 1.3, 1] }); f(0.014, 0.245, 0.034, '#ffffff', { n: 5 }); });
    b.cone(0.085, 0.27, [0.05, -0.16, s * 0.2], TON.creme, { seg: 4, rot: [s * 2.55, 0, 0.5], scale: [1, 1, 0.55] }); b.cone(0.06, 0.2, [-0.02, -0.12, s * 0.235], TON.pelage2, { seg: 4, rot: [s * 2.2, 0, 0.45], scale: [1, 1, 0.55] });
    b.at([-0.03, 0.2, s * 0.135], [s * 0.42, 0, 0.12], () => { b.cone(0.105, 0.25, [0, 0.1, 0], TON.pelage, { seg: 4, scale: [0.6, 1, 1] }); b.cone(0.066, 0.17, [0.036, 0.075, 0], TON.creme, { seg: 4, scale: [0.6, 1, 1] }); b.cone(0.03, 0.2, [-0.012, 0.29, 0], TON.encre, { seg: 4, rot: [0, 0, 0.18] }); });
    b.at([0.172, 0.182, s * 0.078], [0, 0, -0.75], () => { b.cyl(0.078, 0.066, 0.06, [0, 0, 0], TON.laiton, { seg: 8, open: true }); b.geo(rond(0.064, 8), [0, 0.022, 0], TON.verre, { rot: [-Math.PI / 2, 0, 0] }); });
  });
  // casque de cuir, couture claire, liseré de mouton ; sangle des lunettes
  const k = 0.66, X = [Math.cos(k), Math.sin(k)], R = 0.25; peau(kit, b, [0, 0.34, 0.68, 0.79, 0.93, 1], [-10, 10, 45, 80, 115, 150, 170, 190, 215, 250, 285, 320, 350], (u, a) => { const q = u * 1.93, s = R * Math.sin(q), c = R * Math.cos(q), f = s * Math.cos(a * RAD); return [f * X[0] - c * X[1], f * X[1] + c * X[0], 1.06 * s * Math.sin(a * RAD)]; }, (i, j) => (i === 2 ? TON.encre : i === 4 || j % 6 === 0 ? TON.cuir2 : TON.cuir));
  return b;
}
/** Paupières, charnière en y = 0 : clignent, se plissent à fond de train, se ferment au KO. */
function paupieres(kit) { const b = kit.sculpt(); b.both((s) => b.at([0, 0, 0], [0, -s * 0.42, 0], () => b.geo(new kit.THREE.CircleGeometry(0.084, 9), [0.249, -0.088, 0], TON.pelage2, { rot: [0, Math.PI / 2, 0], scale: [1, 1.06, 1] }))); return b; }
function buste(kit, laine) { // origine au bassin ; l'écharpe fait un tour de cou
  const b = kit.sculpt(); b.lathe([[0.17, -0.06], [0.2, 0.1], [0.215, 0.28], [0.16, 0.4], [0.07, 0.46]], [0, 0, 0], TON.cuir, { seg: 10, smooth: true, scale: [0.85, 1, 1.12] }); b.torus(0.12, 0.06, [0.01, 0.45, 0], laine, { axis: 'y', seg: 10, tseg: 4, smooth: true }); return b;
}
function volant(kit) { // axe x ; les gants sont solidaires de la jante
  const b = kit.sculpt(); b.torus(0.165, 0.02, [0, 0, 0], TON.ombre, { axis: 'x', seg: 11, tseg: 3 }); b.box([0.02, 0.03, 0.31], [0, 0, 0], TON.laiton).box([0.02, 0.16, 0.03], [0, -0.08, 0], TON.laiton); b.both((s) => b.ball(0.055, [-0.01, 0.045, s * 0.16], TON.creme, { detail: 0 })); return b;
}
/** Très longue écharpe : ruban de n maillons traîné par le vent relatif. Nœuds p et vitesses u en repère piste, centrés sur la voiture. */
function echarpe(kit, c1, c2, n = 17, pas = 0.165) {
  const { THREE } = kit, F = n * 24, G = new THREE.BufferGeometry(), C = new THREE.Color(), attr = (k) => { const a = new THREE.BufferAttribute(new Float32Array(F * 3), 3); G.setAttribute(k, a); return a; }, pos = attr('position'), nor = attr('normal'), col = attr('color');
  for (let i = 0; i < F; i++) { C.set(Math.floor(i / 24) % 3 === 2 ? c2 : c1); col.setXYZ(i, C.r, C.g, C.b); }
  const mesh = new THREE.Mesh(G, kit.mat('#fff', { vertex: true })); mesh.castShadow = true; mesh.frustumCulled = false;
  const p = [], u = grille(n).map(() => [0, 0, 0]), S = grille(n).map(() => []), rot = (R, [x, y, z]) => [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z], inv = (R, [x, y, z]) => [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z];
  /** Repousse un point (repère caisse) hors de la dérive, du fuselage et du sol. */
  const degage = (v, [x, y, z]) => {
    if (x < -0.5 && x > -2.65 && y < 1.27 && z < 0.2) z = 0.2;
    if (x > NEZ - LONG) { const q = coupe(clamp((NEZ - x) / LONG, 0, 1)), d = ((Math.abs(y - q.c) / (q.up + 0.06)) ** 2.3 + (Math.abs(z) / (q.w + 0.06)) ** 2.3) ** 0.435; if (d < 1 && d > 0.05) { y = q.c + (y - q.c) / d; z /= d; } }
    return [x, v.ground > 1 ? Math.max(y, -0.56) : y, z];
  };
  return { mesh, step(v, dt, t, attache) { // attache en repère caisse
    const R = v.R, m = clamp(Math.round(dt * 60), 1, 3), h = dt / m, brise = v.ko ? 0 : 1; for (let i = p.length; i <= n; i++) p.push(rot(R, [attache[0] - i * pas, attache[1], attache[2] + i * 0.012])); p[0] = rot(R, attache);
    for (let s = 0; s < m && dt > 1e-3; s++) { // vent relatif + brise (le föhn souffle toujours un peu) + battement qui court le long du ruban
      const T = t - dt + (s + 1) * h, wx = -v.v[0] - 6 * brise, W = Math.hypot(wx, v.v[1], v.v[2]), w = [wx, -v.v[1] + (1.9 + 0.09 * W) * brise, 0.05 * W - v.v[2]], f = 4.5 + W * 0.3, k = 1 - Math.exp(-7 * h);
      for (let i = 1; i <= n; i++) {
        const o = p[i], c = p[i - 1], q = [0, 0, 0], g = W * Math.min(1, i / 6), b = [0, g * 0.25 * Math.sin(T * f - i * 0.6), g * 0.17 * Math.sin(T * f * 0.8 - i * 0.5 + 1)];
        for (let j = 0; j < 3; j++) { u[i][j] += (w[j] + b[j] - u[i][j]) * k - (j === 1 ? 10 * h : 0); q[j] = o[j] + u[i][j] * h; }
        const d = unit(moins(q, c)), e = p[i] = rot(R, degage(v, inv(R, [c[0] + d[0] * pas, c[1] + d[1] * pas, c[2] + d[2] * pas]))); for (let j = 0; j < 3; j++) u[i][j] += (e[j] - q[j]) / h * 0.5;
      }
    }
    let B = rot(R, [0, 1, 0.35]); // largeur du ruban, transportée de proche en proche avec une torsion douce ; section en losange aplati
    for (let i = 0; i <= n; i++) {
      const q = p[i], D = unit(moins(p[Math.min(n, i + 1)], p[Math.max(0, i - 1)])), e = B[0] * D[0] + B[1] * D[1] + B[2] * D[2]; B = unit([B[0] - D[0] * e, B[1] - D[1] * e, B[2] - D[2] * e]);
      let N = croix(D, B); const a = 0.13 * Math.sin(t * 3 - i * 0.5), l = 0.075 + 0.045 * i / n; B = unit([B[0] + N[0] * a, B[1] + N[1] * a, B[2] + N[2] * a]); N = croix(D, B);
      for (let j = 0; j < 4; j++) { const x = [l, 0, -l, 0][j], y = [0, 0.018, 0, -0.018][j]; S[i][j] = inv(R, [q[0] + B[0] * x + N[0] * y, q[1] + B[1] * x + N[1] * y, q[2] + B[2] * x + N[2] * y]); }
    }
    for (let i = 0, o = 0; i < n; i++) for (let j = 0; j < 4; j++) { const A = S[i][j], b = S[i][(j + 1) % 4], c = S[i + 1][(j + 1) % 4], d = S[i + 1][j], N = unit(croix(moins(c, A), moins(d, b))); for (const q of [A, c, d, A, b, c]) { nor.setXYZ(o, N[0], N[1], N[2]); pos.setXYZ(o++, q[0], q[1], q[2]); } }
    pos.needsUpdate = nor.needsUpdate = true;
  } };
}

/** Ajoute r rad/s de tangage (+ = nez vers le haut). */
const cabre = (v, r) => { v.w[0] += v.R[2] * r; v.w[1] += v.R[5] * r; v.w[2] += v.R[8] * r; };

export default {
  id: 'foehn', name: 'Föhn', pilote: { nom: 'Colette', espece: 'lynx' }, devise: 'Le vent chaud n\'attend personne.',
  notes: { puissance: 5, adherence: 2, stabilite: 2, autonomie: 2 },
  colors: [{ name: 'Vent chaud', main: '#e2522b', accent: '#ffe2b0', echarpe: '#1c8f9c' }, { name: 'Nuit bleue', main: '#27408b', accent: '#f2b33d', echarpe: '#e2522b' }, { name: 'Névé', main: '#eef0e2', accent: '#d8432f', echarpe: '#f2a922' }, { name: 'Absinthe', main: '#2f8f6b', accent: '#f7c6c0', echarpe: '#7b3f8f' }],
  son: { cyl: 8, bas: 48, haut: 262, rauque: 0.3, sifflet: 0.75 },
  spec: {
    mass: 1100, size: [3.5, 0.9, 1.7], drag: 0.0034, burn: 0.034, bodyMu: 0.3, wind: 0.8,
    engine: { F: 7200, P: 122e3, vmax: 30, rev: 0.5, brake: 13 }, susp: { freq: 2.1, damp: 0.56, travel: 0.25 }, steer: { lat: 5.2, max: 0.42 },
    align: { k: 56, c: 7, kAir: 22, cAir: 5 }, air: { up: 4.2, down: 5.6, damp: 0.9, max: 4 },
    wheels: [[AV, 1], [AV, -1], [AR, 1], [AR, -1]].map(([q, s]) => ({ pos: [q.x, q.y, s * q.z], r: q.r, w: q.w, ...(q === AV ? { drive: 0.25, steer: 1, mu: 1.05 } : { drive: 1, mu: 0.85 }) })),
    spheres: [{ c: [1.9, -0.02, 0], r: 0.24 }, { c: [0.85, -0.16, 0.2], r: 0.3 }, { c: [0.85, -0.16, -0.2], r: 0.3 }, { c: [0.05, -0.16, 0], r: 0.3 }, { c: [-0.65, -0.1, 0], r: 0.3 }, { c: [-2.0, 0.12, 0], r: 0.14 }, { c: [-2.02, 0.96, 0], r: 0.18 }, { c: [-1.25, 0.2, 0.92], r: 0.2 }, { c: [-1.25, 0.2, -0.92], r: 0.2 }],
    boxes: [{ c: [0.1, -0.05, 0], h: [2.05, 0.36, 0.48] }, { c: [-1.35, 0.08, 0], h: [0.76, 0.27, 1.08] }, { c: [1.15, -0.02, 0], h: [0.6, 0.27, 1.06] }, { c: [-1.6, 0.66, 0], h: [0.62, 0.46, 0.1] }],
    head: { c: [-0.36, 0.76, 0], r: 0.25 }, hitch: { front: [2.25, -0.16, 0], rear: [-2.2, 0.12, 0] },
  },
  ability: {
    name: 'Turbo', desc: 'Une seconde et demie de poussée énorme : le nez s\'allège, tiens-le.', time: 1.5, cooldown: 6,
    start(v) { if (v.ground > 1) cabre(v, 1.2); },
    tick(v, W, dt) { // le couple de cabrage cesse dès que l'avant décolle ; en l'air, les flammes poussent encore un peu
      v.boost = 1.9; if (!v.ground) for (const i of [0, 1, 2]) v.v[i] += v.R[i * 3] * 2.5 * dt; else if (v.wheels[0].on || v.wheels[1].on) cabre(v, 10 * dt);
    },
    always(v, W, dt) { // profil d'avion : en l'air et vite il plane, la dérive ramène le nez vers la trajectoire et le volant infléchit un peu le vol
      if (v.ground || v.airT < 0.08 || v.ko) return; const vit = Math.max(0, v.v[0]), u = Math.min(1, (vit / 27) ** 2);
      v.v[1] += 3 * u * Math.max(0, v.R[4]) * dt; v.v[2] += 3.2 * Math.min(1, vit / 20) * v.input.steer * dt; cabre(v, clamp(Math.atan2(v.v[1], v.v[0]) - v.pitch, -0.6, 0.6) * 3 * u * dt);
    },
  },
  build(kit, look = {}) {
    const { THREE } = kit, { main, accent, echarpe: laine } = { ...this.colors[0], ...look }, body = new THREE.Group(), vec = (x, y, z) => new THREE.Vector3(x, y, z);
    const pose = (n, x = 0, y = 0, z = 0, dans = body) => { n.position.set(x, y, z); dans.add(n); return n; }, lot = (geo, n, m = kit.mat('#fff', { vertex: true })) => { const q = new THREE.InstancedMesh(geo, m, n); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; return pose(q); };
    pose(carrosserie(kit, main, accent).mesh()); const gouttes = lot(carenage(kit, main, accent).geometry(), 4), ruban = echarpe(kit, laine, accent); body.add(ruban.mesh);
    const corps = pose(buste(kit, laine).mesh(), -0.5, 0.02, 0), crane = pose(tete(kit).mesh(), 0.02, 0.7, 0, corps), cils = pose(paupieres(kit).mesh(), 0.01, 0.098, 0, crane), direction = pose(volant(kit).mesh(), 0.03, 0.43, 0); direction.rotation.order = 'ZYX';
    const bras = lot(kit.sculpt().lathe([[0.02, -0.56], [0.062, -0.46], [0.056, 0.46], [0.02, 0.56]], [0, 0, 0], TON.cuir, { seg: 5, smooth: true }).geometry(), 4);
    // flammes du turbo : trois gouttes d'aplat emboîtées par échappement (profil retourné : on voit le fond, les couleurs s'emboîtent)
    const feu = lot(kit.sculpt().lathe([[0, 0], [0.5, -0.12], [0.44, -0.42], [0, -1]], [0, 0, 0], '#fff', { axis: 'x', seg: 5 }).geometry(), 6, kit.glow('#fff')); feu.castShadow = feu.receiveShadow = feu.visible = false;
    ['#ff4b2b', '#ffa42b', '#fff3c0'].forEach((c, k) => { for (const s of [0, 1]) feu.setColorAt(k * 2 + s, new THREE.Color(c)); });
    const M = new THREE.Matrix4(), V = vec(), W = vec(), Q = new THREE.Quaternion(), E = new THREE.Euler(), HAUT = vec(0, 1, 0), epaule = vec(), coude = vec(), gant = vec(), e = { t: 0, pli: 0.1, regard: 0, feu: 0, saut: 0 };
    const place = (lot, i, x, y, z, rx, ry, rz, sx, sy, sz) => lot.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), W.set(sx, sy, sz)));
    const os = (i, A, B) => { const l = V.subVectors(B, A).length(); Q.setFromUnitVectors(HAUT, V.multiplyScalar(1 / l)); bras.setMatrixAt(i, M.compose(V.addVectors(A, B).multiplyScalar(0.5), Q, W.set(1, l, 1))); };
    return {
      body, wheels: this.spec.wheels.map((q) => roue(kit, q, Math.sign(q.pos[2]), main, accent).mesh()),
      anim(v, dt, _, actor) { // horloge propre : vivante aussi dans les menus, où le temps de course est figé
        const t = e.t += dt, st = actor ? actor.steer : v.input.steer, vit = Math.max(0, v.speed), vers = (cle, but, r) => { e[cle] += (but - e[cle]) * (1 - Math.exp(-r * dt)); }, turbo = v.abOn > 0 && !v.ko; let c = 0;
        v.wheels.forEach((w, i) => { const y = w.comp - w.sag - v.lift; c += y / 4; place(gouttes, i, w.pos[0], w.pos[1] + y, w.pos[2], 0, -st * 0.42 * w.steer, 0, w.r, w.r, w.steer ? 0.165 : 0.195); }); gouttes.instanceMatrix.needsUpdate = true;
        // Colette : couchée sur le volant avec la vitesse, redressée au frein, affaissée au KO ; suit des yeux le virage et le point de chute
        vers('pli', v.ko ? 0.62 : 0.06 + 0.42 * smooth(3, 24, vit) + (turbo ? 0.08 : 0) - 0.2 * v.input.brake, 5); vers('saut', clamp(c * 0.5, -0.05, 0.08), 12); vers('regard', v.ko ? 0.2 : st * 0.42 + (vit < 1 ? 0.3 * Math.sin(t * 0.8) : 0), 6);
        const vise = smooth(2, 7, vit) * clamp(Math.atan2(v.v[1], Math.abs(v.v[0]) + 0.1) - v.pitch, -0.45, 0.45), clos = v.ko || t % 3.7 < 0.13 ? 1 : turbo ? 0.42 : 0.3 * smooth(15, 26, vit);
        corps.position.y = 0.02 - e.saut; corps.rotation.set(st * 0.1, 0, -e.pli); crane.rotation.set(v.ko ? 0.25 : st * 0.12, -e.regard, v.ko ? -0.45 : e.pli * 0.85 + vise * 0.8); cils.visible = clos > 0.05; cils.scale.y = Math.max(clos, 0.01); direction.rotation.set(st * 1.1, 0, -0.45);
        corps.updateMatrix(); direction.updateMatrix(); for (const i of [0, 1]) { // bras à deux os, de l'épaule au gant
          const s = i ? -1 : 1; epaule.set(0.03, 0.33, s * 0.2).applyMatrix4(corps.matrix); gant.set(-0.01, 0.045, s * 0.16).applyMatrix4(direction.matrix); const h = Math.sqrt(Math.max(0, 0.0625 - epaule.distanceToSquared(gant) / 4));
          coude.addVectors(epaule, gant).multiplyScalar(0.5); coude.y -= h * 0.75; coude.z += s * h * 0.66; os(i * 2, epaule, coude); os(i * 2 + 1, coude, gant);
        } bras.instanceMatrix.needsUpdate = true;
        V.set(-0.1, 0.45, 0.1).applyMatrix4(corps.matrix); ruban.step(v, dt, t, [V.x, V.y, V.z]);
        vers('feu', turbo ? 1 : 0, 16); feu.visible = e.feu > 0.04; if (feu.visible) for (let j = 0; j < 6; j++) {
          const s = j % 2 ? -1 : 1, n = j >> 1, g = [0.3, 0.21, 0.12][n], l = e.feu * (1.05 + 0.22 * Math.sin(t * 41 + s + n) + 0.14 * Math.sin(t * 67 + n * 2)) * [1, 0.72, 0.42][n]; place(feu, j, -2.145, 0.33, s * 0.474, 0, s * 0.06, -0.1, l, g * (0.7 + 0.3 * e.feu), g);
        } feu.instanceMatrix.needsUpdate = true;
      },
    };
  },
};
