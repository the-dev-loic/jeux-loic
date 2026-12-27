// Tortillard : locomotive-chalet de montagne, sur pneus. Longue, posée, tout en régularité ; sa roue dentée la hisse à allure fixe, mais elle talonne sur les bosses.
import { clamp, lerp, TAU } from '../core/math.js';

const LAITON = '#e0a13a', OR = '#f9dc8e', CREME = '#fbeed0', NUIT = '#2b2140', PRUNE = '#4a3560', ACIER = '#cdbfd8', BOIS = '#8f4f2e', AUBIER = '#e2ae6c', BRAISE = '#ff9a3c';
const TAUPE = '#7d65a3', MUFLE = '#b394bd', ROSE = '#f29a94', DENT = '#fff6df';
const { cos, sin, exp, sign, hypot, atan2, min, max, abs, PI } = Math;

/* Cotes du modèle : x avant, sol à y = 0. La physique est rapportée au centre de masse, à CDM du sol. */
const CDM = 0.74, phys = ([x, y, z]) => [x, y - CDM, z];
const RG = 0.48, RP = 0.4, ZG = 0.82, ZP = 0.78, ZB = 1.05, MANI = 0.19;             // grandes roues, petites roues, plan des bielles, manivelle
const ESSIEUX = [[1.5, RP, ZP, 1], [0.5, RG, ZG, 0], [-0.55, RG, ZG, 0], [-1.45, RP, ZP, 0]]; // avant → arrière : x, rayon, z, braquage
const TC = 3.6, VC = 9.6;                                                            // Crémaillère : durée, allure (m/s)

/** Robe → nuances (tout découle de main et accent). */
function nuances(kit, { main, accent }) {
  const T = kit.THREE, mix = (a, b, k) => '#' + new T.Color(a).lerp(new T.Color(b), k).getHexString();
  return { main, accent, clair: mix(main, '#fff', 0.28), sombre: mix(main, NUIT, 0.42), ombre: mix(accent, NUIT, 0.35) };
}
/** Facettes [couleur, p0, p1, p2, …] convexes, sens direct vues de dehors. */
function peau(kit, b, F) {
  const T = kit.THREE; for (const [c, ...p] of F) { const P = []; for (let i = 1; i < p.length - 1; i++) P.push(...p[0], ...p[i], ...p[i + 1]); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); b.geo(g, [0, 0, 0], c); } return b;
}
const doux = (kit, b, p, scale, c, seg = 8, rings = 6) => b.geo(new kit.THREE.SphereGeometry(1, seg, rings), p, c, { smooth: true, scale });

/* ================= Machine ================= */
function caisse(kit, { main, accent, clair, sombre, ombre }) {
  const b = kit.sculpt();
  // longerons, ventre à pignon, marchepied d'un seul trait : il saute par-dessus les grandes roues
  b.plate([[-2.0, 0.6], [-1.85, 0.42], [-0.3, 0.42], [-0.02, 0.24], [0.26, 0.42], [1.75, 0.42], [1.9, 0.6], [1.9, 0.98], [-2.0, 0.98]], 1.0, [0, 0, 0], NUIT);
  const M = [[1.96, 1.0], [1.12, 1.0], [0.98, 1.16], [-1.04, 1.16], [-1.18, 1.0], [-2.02, 1.0]]; b.plate([...M, ...M.map(([x, y]) => [x, y + 0.075]).reverse()], 2.1, [0, 0, 0], accent); b.plate([...M.map(([x, y]) => [x, y + 0.02]), ...M.map(([x, y]) => [x, y + 0.05]).reverse()], 2.14, [0, 0, 0], OR);
  // chaudière penchée, comme sur les vraies pentes : elle est à niveau quand ça grimpe
  b.at([0.62, 1.6, 0], [0, 0, -0.21], () => {
    b.lathe([[0.43, -0.85], [0.43, 0.5]], [0, 0, 0], main, { axis: 'x', seg: 12 }); for (const x of [-0.45, 0.02, 0.5]) b.cyl(0.45, 0.45, 0.07, [x, 0, 0], LAITON, { axis: 'x', seg: 12, open: true });
    b.lathe([[0.47, 0.52], [0.47, 0.96], [0.36, 1.02]], [0, 0, 0], NUIT, { axis: 'x', seg: 12 }); b.lathe([[0.36, 1.02], [0.3, 1.08], [0, 1.12]], [0, 0, 0], accent, { axis: 'x', seg: 10 }); b.cyl(0.08, 0.05, 0.08, [1.15, 0, 0], OR, { axis: 'x', seg: 6 });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; b.box([0.07, 0.05, 0.05], [1.04, sin(a) * 0.4, cos(a) * 0.4], LAITON); }
    b.lathe([[0.22, 0], [0.2, 0.18], [0.12, 0.3], [0, 0.34]], [-0.1, 0.4, 0], LAITON, { seg: 10 }); b.cone(0.06, 0.12, [-0.1, 0.76, 0], OR, { seg: 4 });
    b.both((k) => b.tube([[-0.8, 0.2, k * 0.47], [0.85, 0.2, k * 0.52]], 0.022, OR, { seg: 3, steps: 1 }));
  });
  // grand phare sur la porte, cylindres vapeur obliques
  b.at([1.62, 1.78, 0], [0, 0, 0], () => { b.lathe([[0.1, -0.14], [0.2, -0.02], [0.22, 0.1], [0.18, 0.1]], [0, 0, 0], LAITON, { axis: 'x', seg: 10 }); b.cyl(0.18, 0.18, 0.03, [0.09, 0, 0], '#fff1bd', { axis: 'x', seg: 10, unlit: true }); });
  b.both((k) => b.at([1.45, 0.82, k * ZB], [0, 0, 0.36], () => { b.lathe([[0.1, -0.25], [0.145, -0.17]], [0, 0, 0], LAITON, { axis: 'x', seg: 8 }); b.cyl(0.13, 0.13, 0.36, [0, 0, 0], main, { axis: 'x', seg: 8, open: true }); b.lathe([[0.145, 0.17], [0, 0.25]], [0, 0, 0], LAITON, { axis: 'x', seg: 8 }); }));
  // soc rayé : étrave en V
  { const F = [], n = 8, haut = (z) => [2.0 - abs(z) * 0.05, 0.76, z * 0.86], bas = (z) => [2.12 - abs(z) * 0.13, 0.27, z]; for (let i = 0; i < n; i++) { const z = lerp(-1, 1, i / n), y = lerp(-1, 1, (i + 1) / n); F.push([i % 2 ? CREME : accent, haut(z), haut(y), bas(y), bas(z)], [NUIT, bas(z), bas(y), [1.93, 0.4, y * 0.9], [1.93, 0.4, z * 0.9]], [ombre, haut(y), haut(z), [1.92, 0.76, z * 0.86], [1.92, 0.76, y * 0.86]]); } peau(kit, b, F); }
  // cabine-chalet : panneaux à cœur, tableau de chauffe, poteaux, toit à deux pans et frise dentelée
  b.box([1.02, 0.1, 1.4], [-0.6, 1.22, 0], BOIS); b.box([0.08, 0.72, 1.36], [-0.16, 1.55, 0], sombre);
  b.cyl(0.2, 0.2, 0.05, [-0.22, 1.42, 0], NUIT, { axis: 'x', seg: 8 }); b.cyl(0.14, 0.14, 0.05, [-0.23, 1.42, 0], BRAISE, { axis: 'x', seg: 8, unlit: true }); b.both((k) => b.cyl(0.09, 0.09, 0.05, [-0.22, 1.76, k * 0.36], OR, { axis: 'x', seg: 6 }));
  const coeur = [[0, -0.15], [0.14, 0], [0.14, 0.08], [0.07, 0.12], [0, 0.07], [-0.07, 0.12], [-0.14, 0.08], [-0.14, 0]];
  b.both((k) => {
    b.plate([[-1.12, 1.18], [-0.1, 1.18], [-0.1, 1.64], [-0.3, 1.5], [-0.92, 1.5], [-1.12, 1.64]], 0.08, [0, 0, k * 0.72], main); b.plate(coeur, 0.03, [-0.61, 1.34, k * 0.77], CREME); b.box([0.66, 0.05, 0.14], [-0.61, 1.515, k * 0.72], LAITON);
    for (const x of [-1.07, -0.14]) b.box([0.07, 0.86, 0.07], [x, 1.98, k * 0.68], CREME);
    b.box([1.42, 0.075, 0.9], [-0.6, 2.51, k * 0.41], accent, { rot: [k * 0.3, 0, 0] });
    const n = 6, L = 1.42 / n, P = [[0.71, 0]]; for (let i = 0; i < n; i++) P.unshift([0.71 - (i + 0.5) * L, -0.09], [0.71 - (i + 1) * L, 0]); b.plate([...P, [-0.71, 0.05], [0.71, 0.05]].reverse(), 0.03, [-0.6, 2.36, k * 0.83], CREME);
  });
  for (const x of [-1.2, 0.0]) b.at([x, 2.37, 0], [0, PI / 2, 0], () => b.plate([[-0.74, 0], [0.74, 0], [0, 0.23]], 0.05, [0, 0, 0], main)); b.box([1.5, 0.07, 0.1], [-0.6, 2.65, 0], CREME);
  // tender : bac à bûches, fente et glissières de la roue dentée, feux
  b.plate([[-1.98, 1.06], [-1.2, 1.06], [-1.2, 1.36], [-1.32, 1.46], [-2.04, 1.46]], 1.42, [0, 0, 0], main); b.box([0.7, 0.03, 1.2], [-1.62, 1.47, 0], NUIT); b.both((k) => { b.box([0.72, 0.07, 0.03], [-1.62, 1.27, k * 0.72], accent); b.box([0.84, 0.05, 0.08], [-1.64, 1.47, k * 0.69], LAITON); });
  b.box([0.06, 0.98, 0.24], [-2.02, 0.94, 0], NUIT); b.both((k) => { b.box([0.09, 1.08, 0.05], [-2.06, 0.94, k * 0.15], LAITON); b.cyl(0.1, 0.1, 0.06, [-2.06, 1.28, k * 0.52], LAITON, { axis: 'x', seg: 8, open: true }); b.cyl(0.075, 0.075, 0.04, [-2.09, 1.28, k * 0.52], '#ff5540', { axis: 'x', seg: 8, unlit: true }); });
  b.box([0.14, 0.2, 1.6], [-2.03, 0.8, 0], sombre); b.both((k) => b.cyl(0.11, 0.11, 0.07, [-2.13, 0.8, k * 0.6], clair, { axis: 'x', seg: 6 }));
  // buste du mécano : salopette et bretelles
  doux(kit, b, [-0.66, 1.44, 0.16], [0.27, 0.36, 0.31], TAUPE, 8, 5); b.lathe([[0.28, -0.24], [0.31, 0], [0.29, 0.06]], [-0.66, 1.44, 0.16], accent, { seg: 9 }); b.box([0.06, 0.24, 0.3], [-0.4, 1.54, 0.16], accent, { rot: [0, 0, 0.2] }); b.both((k) => b.cyl(0.03, 0.03, 0.03, [-0.375, 1.64, 0.16 + k * 0.11], OR, { axis: 'x', seg: 6 }));
  return b;
}
/** Cheminée à bulbe. Repère : sa base (elle se gonfle à chaque coup de piston). */
const cheminee = (kit, { main, accent }) => kit.sculpt().lathe([[0.21, -0.08], [0.15, 0.08], [0.14, 0.22]], [0, 0, 0], NUIT, { seg: 10 }).lathe([[0.14, 0.22], [0.31, 0.46]], [0, 0, 0], main, { seg: 10 }).lathe([[0.31, 0.46], [0.33, 0.5], [0.31, 0.55]], [0, 0, 0], OR, { seg: 10 }).lathe([[0.31, 0.55], [0.2, 0.7], [0.23, 0.76], [0.16, 0.76], [0.1, 0.6]], [0, 0, 0], accent, { seg: 10 });
/** Roue à rayons, face visible en +z ; `mani` ajoute manivelle et contrepoids. */
function roue(kit, r, w, jante, moyeu, n, mani) {
  const b = kit.sculpt(), h = w / 2, seg = mani ? 13 : 11; b.geo(new kit.THREE.CircleGeometry(r * 0.95, seg), [0, 0, -h], NUIT, { rot: [0, PI, 0] }).lathe([[r * 0.95, -h], [r * 0.97, h], [r * 0.7, h]], [0, 0, 0], NUIT, { axis: 'z', seg });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.cyl(0.05, 0.05, w * 0.92, [cos(a) * r * 0.97, sin(a) * r * 0.97, 0], PRUNE, { axis: 'z', seg: 3, open: true, rot: [0, 0, a + PI / 2] }); }
  b.lathe([[r * 0.72, h * 1.04], [r * 0.56, h * 0.7]], [0, 0, 0], jante, { axis: 'z', seg }).geo(new kit.THREE.CircleGeometry(r * 0.57, seg), [0, 0, h * 0.42], PRUNE);
  for (let i = 0; i < n; i++) b.box([r * 1.2, r * 0.12, 0.05], [0, 0, h * 0.62], jante, { rot: [0, 0, (i + 0.5) / n * PI] }); b.lathe([[r * 0.2, h * 0.5], [0, h * 1.1]], [0, 0, 0], moyeu, { axis: 'z', seg: 7 });
  if (mani) { b.box([0.14, 0.4, 0.04], [-0.2, 0, h * 0.85], moyeu); b.cyl(0.055, 0.055, ZB - ZG - h * 0.6 + 0.05, [MANI, 0, (ZB - ZG + h * 0.6 + 0.05) / 2], OR, { axis: 'z', seg: 5 }); } return b;
}
/** Roue dentée de crémaillère, axe z. */
function pignon(kit, { accent }) { const P = [], n = 9, R = 0.35; for (let i = 0; i < n; i++) for (const [u, r] of [[0, 0.26], [0.3, R], [0.6, R], [0.85, 0.26]]) { const a = (i + u) / n * TAU; P.push([cos(a) * r, sin(a) * r]); } const b = kit.sculpt().plate(P, 0.13, [0, 0, 0], LAITON); b.cyl(0.2, 0.2, 0.16, [0, 0, 0], accent, { axis: 'z', seg: 10 }); for (let i = 0; i < 3; i++) b.box([0.4, 0.05, 0.18], [0, 0, 0], OR, { rot: [0, 0, i * PI / 3] }); return b; }

/* ================= Firmin, taupe et mécano ================= */
/** Tête à bésicles. Repère : base du cou. */
function tete(kit, { main, accent, ombre }) {
  const b = kit.sculpt(); doux(kit, b, [0, 0.24, 0], [0.31, 0.3, 0.33], TAUPE, 9, 6); doux(kit, b, [0.27, 0.15, 0], [0.27, 0.15, 0.19], MUFLE, 7, 5); doux(kit, b, [0.4, 0.06, 0], [0.12, 0.06, 0.1], NUIT, 5, 3); b.box([0.03, 0.09, 0.11], [0.47, 0.045, 0], DENT);
  doux(kit, b, [0.53, 0.2, 0], [0.09, 0.085, 0.11], ROSE, 6, 4); b.both((k) => { doux(kit, b, [0.2, 0.1, k * 0.2], [0.11, 0.08, 0.07], ROSE, 5, 3); b.box([0.02, 0.02, 0.24], [0.42, 0.17, k * 0.24], CREME, { rot: [0, k * -0.35, k * 0.12] }); b.box([0.02, 0.02, 0.22], [0.42, 0.11, k * 0.23], CREME, { rot: [0, k * -0.35, k * -0.2] }); });
  b.cyl(0.335, 0.335, 0.07, [0, 0.3, 0], ombre, { seg: 12, open: true }); b.both((k) => { b.lathe([[0.13, -0.1], [0.155, 0.05], [0.12, 0.05]], [0.27, 0.32, k * 0.15], LAITON, { axis: 'x', seg: 10 }); b.geo(new kit.THREE.CircleGeometry(0.125, 10), [0.312, 0.32, k * 0.15], DENT, { rot: [0, PI / 2, 0] }); });
  b.lathe([[0.2, -0.05], [0.31, -0.02], [0.27, 0.07]], [0, 0, 0], accent, { seg: 9 }); b.cone(0.13, 0.24, [0.2, -0.08, 0], accent, { seg: 4, rot: [0, 0, PI + 0.25] });
  b.at([-0.04, 0.45, 0], [0.1, 0, 0.12], () => { b.cyl(0.29, 0.28, 0.08, [0, 0, 0], accent, { seg: 10, open: true }); b.lathe([[0.28, 0.04], [0.34, 0.13], [0.29, 0.2], [0, 0.22]], [0, 0, 0], main, { seg: 10 }); b.box([0.24, 0.035, 0.4], [0.33, -0.02, 0], NUIT, { taper: [1, 0.85], rot: [0, 0, -0.18] }); b.box([0.03, 0.08, 0.08], [0.3, 0.05, 0], OR); }); return b;
}
/** Bras tendu selon +x depuis l'épaule : manche, grosse main fouisseuse à griffes. */
function bras(kit) { const b = kit.sculpt(); b.cyl(0.1, 0.075, 0.3, [0.14, 0, 0], TAUPE, { axis: 'x', seg: 6, open: true }); doux(kit, b, [0.36, 0, 0], [0.12, 0.06, 0.13], ROSE, 6, 4); for (let i = -1; i < 2; i++) b.cone(0.03, 0.11, [0.49, 0, i * 0.075], DENT, { seg: 4, rot: [0, -i * 0.25, -PI / 2] }); return b; }

export default {
  id: 'tortillard', name: 'Tortillard', pilote: { nom: 'Firmin', espece: 'taupe' }, devise: 'En retard, mais en haut.',
  notes: { puissance: 3, adherence: 3, stabilite: 5, autonomie: 4 },
  colors: [{ name: 'Rouge de service', main: '#cf3b2b', accent: '#2f7f86' }, { name: 'Express des sapins', main: '#1f6e50', accent: '#f39a3d' }, { name: 'Beurre et cassis', main: '#f4dd9c', accent: '#8a2f5c' }, { name: 'Bleu de chauffe', main: '#2f5fb3', accent: '#f7cf4a' }],
  son: { cyl: 2, bas: 22, haut: 78, rauque: 0.55, sifflet: 0.45 },
  spec: {
    mass: 1700, size: [4.1, 1.3, 1.7], engine: { F: 13600, P: 104e3, vmax: 18, rev: 0.5, brake: 8 }, drag: 0.005, burn: 0.0236, crr: 0.012, headV: 2.4,
    susp: { freq: 2.1, damp: 0.7, travel: 0.15 }, steer: { lat: 4, max: 0.36 }, align: { k: 52, c: 13 }, air: { up: 2.8, down: 3.2, damp: 1, max: 2.6 },
    wheels: [1, -1].flatMap((s) => ESSIEUX.map(([x, r, z, steer]) => ({ pos: phys([x, r, s * z]), r, w: r === RG ? 0.3 : 0.26, drive: r === RG ? 1 : 0.25, steer }))), // à droite de l'avant à l'arrière, puis à gauche
    spheres: [[1.82, 0.64, 0.55, 0.26], [1.82, 0.64, -0.55, 0.26], [0, 0.5, 0, 0.29], [-1.9, 0.66, 0.55, 0.26], [-1.9, 0.66, -0.55, 0.26], [1.3, 2.2, 0, 0.27], [0.5, 1.68, 0, 0.42], [0, 2.32, 0.5, 0.24], [0, 2.32, -0.5, 0.24], [-1.15, 2.32, 0.5, 0.24], [-1.15, 2.32, -0.5, 0.24]].map(([x, y, z, r]) => ({ c: phys([x, y, z]), r })), // soc, ventre, tampons, cheminée, chaudière, toit
    boxes: [[[-0.02, 0.72, 0], [2.08, 0.36, 1.02]], [[0.75, 1.5, 0], [0.98, 0.42, 0.46]], [[-0.6, 1.85, 0], [0.68, 0.74, 0.86]], [[-1.64, 1.26, 0], [0.42, 0.22, 0.72]], [[1.33, 2.15, 0], [0.24, 0.34, 0.24]]].map(([c, h]) => ({ c: phys(c), h })), // châssis, chaudière, chalet, tender, cheminée
    head: { c: phys([-0.56, 1.9, 0.1]), r: 0.29 }, hitch: { front: phys([2.1, 0.62, 0]), rear: phys([-2.14, 0.66, 0]) },
  },
  ability: {
    name: 'Crémaillère', desc: 'La roue dentée mord la piste : allure fixe, même dans le plus raide, à la montée comme à la descente. Roues au sol seulement.', time: TC, cooldown: 7,
    can: (v) => v.ground > 3, start(v) { v.abData.vit = clamp(v.speed, 1, 20); },
    tick(v, W, dt) { // toutes les roues tournent à la vitesse du pignon ; l'allure rejoint VC en douceur, le frein la réduit
      if (v.ko || v.fuel <= 0 || (!v.ground && v.airT > 0.12)) { v.abOn = dt; return; }
      const d = v.abData; d.vit += clamp(VC * (1 - v.input.brake) - d.vit, -7 * dt, 8 * dt); v.grip = 2.3; v.fuel -= v.spec.burn * (1 - v.spec.idle) * (1 - v.thr) * W.burnK * dt; // elle consomme à plein régime, gaz ou pas
    },
    always(v, W, dt) { // la vapeur monte tant qu'on garde les gaz roues au sol, et retombe dès qu'on lâche ; les bielles lient les grandes roues
      const Q = v.wheels, on = v.abOn > 0, d = v.abData; d.vap = clamp((d.vap || 0) + (v.input.gas > 0.4 && v.ground ? 0.45 : -0.6) * dt, 0, 1); if (!on) v.boost = 0.74 + 0.26 * d.vap;
      for (const w of Q) { w.libre ??= w.iI; w.iI = on ? 1e-6 : w.libre; if (on) w.om = d.vit / w.r; } if (!on) for (const i of [1, 5]) Q[i].om = Q[i + 1].om = (Q[i].om + Q[i + 1].om) / 2;
    },
  },

  build(kit, look = {}) {
    const T = kit.THREE, N = nuances(kit, { main: look.main || this.colors[0].main, accent: look.accent || this.colors[0].accent }), body = new T.Group(), modele = new T.Group(), D = new T.Object3D(); modele.position.y = -CDM; body.add(modele);
    const groupe = (dans, x, y, z, ...o) => { const g = new T.Group(); g.position.set(x, y, z); g.add(...o); dans.add(g); return g; };
    const lot = (b, n, dans = modele) => { const q = new T.InstancedMesh(b.geometry(), kit.mat('#fff', { vertex: true }), n); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.instanceMatrix.setUsage(T.DynamicDrawUsage); dans.add(q); return q; };
    const pose = (m, i, p, r, s) => { D.position.set(...p); D.rotation.set(...r); D.scale.set(...s); D.updateMatrix(); m.setMatrixAt(i, D.matrix); m.instanceMatrix.needsUpdate = true; };
    modele.add(caisse(kit, N).mesh()); const tube = groupe(modele, 1.3, 1.86, 0, cheminee(kit, N).mesh()), denture = groupe(modele, -1.96, 1.0, 0, pignon(kit, N).mesh()), crane = groupe(modele, -0.6, 1.66, 0, tete(kit, N).mesh()); crane.scale.setScalar(1.12);
    const grandes = lot(roue(kit, RG, 0.3, N.main, N.accent, 3, true), 4), petites = lot(roue(kit, RP, 0.26, N.accent, N.main, 2), 4), bielles = lot(kit.sculpt().box([1, 0.085, 0.05], [0.5, 0, 0], ACIER), 6), membres = lot(bras(kit), 2);
    // bûches : la pile dit ce qu'il reste de carburant
    const buches = lot(kit.sculpt().cyl(0.12, 0.12, 0.78, [0, 0, 0], BOIS, { axis: 'x', seg: 6, open: true }).geo(new T.CircleGeometry(0.12, 6), [-0.39, 0, 0], AUBIER, { rot: [0, -PI / 2, 0] }).geo(new T.CircleGeometry(0.12, 6), [0.39, 0, 0], AUBIER, { rot: [0, PI / 2, 0] }), 9); for (let i = 0; i < 9; i++) pose(buches, i, i < 5 ? [-1.63, 1.59, [0, 1, -1, 2, -2][i] * 0.25] : [-1.61, 1.79, [0.5, -0.5, 1.5, -1.5][i - 5] * 0.25], [i * 1.3, 0, 0], [1, 1, 1]);
    // yeux derrière les verres : pupilles, reflets, paupières
    const yeux = lot(doux(kit, kit.sculpt(), [0, 0, 0], [1, 1, 1], '#fff', 6, 4), 6, crane); [NUIT, NUIT, '#ffffff', '#ffffff', MUFLE, MUFLE].forEach((c, i) => yeux.setColorAt(i, new T.Color(c))); yeux.castShadow = false;
    const NV = 6, vapeur = lot(doux(kit, kit.sculpt(), [0, 0, 0], [1, 1, 1], CREME, 6, 4), NV, body), bouffees = Array.from({ length: NV }, () => ({ age: 9, p: [0, 0, 0], v: [0, 0, 0], k: 1 })); vapeur.castShadow = vapeur.receiveShadow = false;

    /** Roue i de l'instance : s = côté (la face visible regarde toujours dehors), a = angle, y = braquage. */
    const tourne = (m, i, x, y, z, s, a, br) => { const c = cos(a), q = sin(a), C = cos(br), Z = -sin(br); m.instanceMatrix.array.set([s * c * C, s * q, s * c * Z, 0, -q * C, c, -q * Z, 0, -s * Z, 0, s * C, 0, x, y, z, 1], i * 16); };
    const barre = (i, a, b, z) => { const l = hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l; bielles.instanceMatrix.array.set([ux * l, uy * l, 0, 0, -uy, ux, 0, 0, 0, 0, 1, 0, a[0], a[1], z, 1], i * 16); };
    const S = { barre: 0, dent: 0, ko: 0, nez: 0, dehors: 0, ay: 0, vy: 0, coup: 0, gonfle: 0, saut: 0, dsaut: 0, reg: 0, n: 0, souffle: 0, feu: 0 };
    return { body, wheels: this.spec.wheels.map(() => new T.Group()), anim(v, dt, t, actor) {
      const h = min(dt, 0.05), vers = (cle, but, k) => (S[cle] += (but - S[cle]) * (1 - exp(-k * h))), ko = v.ko ? 1 : 0, K = vers('ko', ko, 5), on = v.abOn > 0 && !ko, dent = vers('dent', on ? 1 : 0, on ? 16 : 6), b = vers('barre', v.input.steer * (1 - ko), 9), ang = v.wheels[1].ang;
      // roues, manivelles calées à 90° d'un côté à l'autre, bielles
      for (const s of [1, -1]) {
        const j = s > 0 ? 0 : 1, th = -ang + j * PI / 2, y = (i) => { const w = v.wheels[j * 4 + i]; return w.pos[1] + CDM + w.comp - w.sag - v.lift; }, A = th + j * PI;
        for (const i of [0, 3]) { const [x, , z, br] = ESSIEUX[i]; tourne(petites, j * 2 + (i ? 1 : 0), x, y(i), s * z, s, -v.wheels[j * 4 + i].ang, -b * 0.42 * br); }
        const m = [1, 2].map((i) => { const [x, , z] = ESSIEUX[i], c = y(i); tourne(grandes, j * 2 + i - 1, x, c, s * z, s, A, 0); return [x + cos(th) * MANI, c + sin(th) * MANI]; });
        const c = 1.0 + cos(th) * MANI, crosse = [c, 0.82 + (c - 1.45) * 0.376]; barre(j * 3, m[1], m[0], s * ZB); barre(j * 3 + 1, m[0], crosse, s * (ZB + 0.055)); barre(j * 3 + 2, crosse, [1.3, 0.764], s * ZB);
      }
      for (const m of [grandes, petites, bielles]) m.instanceMatrix.needsUpdate = true; buches.count = clamp(Math.ceil(v.fuel * 9), 0, 9);
      // la roue dentée descend sur ses glissières et engrène
      denture.position.y = lerp(1.0, 0.35, dent) + (on ? 0.012 * sin(t * 40) : 0); denture.rotation.z = -ang * RG / 0.33;
      // secousse des parties molles (ressort) ; coups de piston : 4 par tour
      if (dt > 1e-3) { vers('ay', clamp((v.v[1] - S.vy) / dt, -40, 60), 22); S.vy = v.v[1]; } S.dsaut += ((clamp(-S.ay / 11, -1.2, 1) - S.saut) * 170 - S.dsaut * 9) * h; S.saut = clamp(S.saut + S.dsaut * h, -1.4, 1.5); const f = S.saut;
      S.souffle += h * (0.9 + v.thr * 1.6); const coup = Math.floor(abs(ang) * 0.32 + S.souffle); if (coup !== S.coup) {
        S.coup = coup; S.gonfle = 1; const q = bouffees[S.n = (S.n + 1) % NV]; q.age = ko && S.n % 2 ? 9 : 0; q.k = 0.75 + 0.5 * max(v.thr, on ? 1 : 0); v.pt(phys([1.3, 2.6, 0]), q.p); q.v = [v.v[0] * 0.45, 1.8 + max(0, v.v[1] * 0.6), v.v[2] * 0.3 - 0.8];
      }
      vers('gonfle', 0, 9); const g = S.gonfle; tube.scale.set(1 + g * 0.16, 1 - g * 0.1 + f * 0.05, 1 + g * 0.16); tube.rotation.z = clamp(-v.speed * 0.006 - f * 0.05, -0.15, 0.1);
      // Firmin : se penche dehors pour voir la voie, museau en l'air dans les côtes ; KO, il pend à la portière
      vers('dehors', ko ? 0.66 : b < -0.3 ? -0.3 : on ? 0.28 : 0.46 + 0.16 * clamp(abs(v.pitch) * 2 + v.speed / 24, 0, 1), 5); vers('nez', ko ? -0.5 : (on ? 0.22 : 0.02) + v.pitch * (v.pitch > 0 ? 0.35 : -0.7), 6);
      crane.position.set(-0.6 + v.thr * 0.04, 1.62 + f * 0.05 - K * 0.1, S.dehors); crane.rotation.set(S.dehors * 0.3 + K * 0.35 + sin(t * 1.9) * 0.02, -b * 0.45 - K * 0.25, clamp(S.nez, -0.6, 0.6) + f * 0.12 + g * 0.05 * (1 - K));
      const ferme = lerp(clamp((t % 3.3 < 0.12 ? 0.13 : 0.03) + (on ? 0.045 : 0) - max(0, f) * 0.03, 0.01, 0.13), 0.13, K), gros = 1 + 0.25 * max(0, f) - (on ? 0.2 : 0);
      for (const k of [1, -1]) { const i = k > 0 ? 0 : 1, z = k * 0.15 - b * 0.035, y = 0.32 + clamp(v.pitch * 0.05 + f * 0.03, -0.03, 0.03); pose(yeux, i, [0.31, y, z], [0, 0, 0], [0.022, 0.066 * gros, 0.058 * gros]); pose(yeux, 2 + i, [0.328, y + 0.028, z + 0.02], [0, 0, 0], [0.012, 0.02, 0.018]); pose(yeux, 4 + i, [0.305, 0.445 - ferme, k * 0.15], [k * (on ? -0.25 : 0.1), 0, 0], [0.04, ferme, 0.128]); }
      // main droite au régulateur, main gauche au cordon du sifflet quand la crémaillère mord
      vers('reg', v.thr, 10); pose(membres, 0, [-0.55, 1.6, 0.42], [0, -0.35 + K * 0.2, lerp(0.3 - S.reg * 0.5, -1.2, K)], [1, 1, 1]); pose(membres, 1, [-0.55, 1.6, -0.12], [0, 0.3, lerp(lerp(-0.1 + f * 0.6 - b * 0.2, 1.15 + 0.12 * sin(t * 22), dent), -1.3, K)], [1, 1, 1]);
      // vapeur : chaque bouffée reste où elle est née, en repère piste, puis ramenée dans celui de la caisse
      const R = v.R, o = actor ? [actor.s, actor.y, actor.l] : v.p; bouffees.forEach((q, i) => { q.age += h * 0.95; const e = q.p.map((x, j) => (q.p[j] = x + q.v[j] * h) - o[j]), k = q.age < 1 && hypot(...e) < 10 ? q.k * (0.13 + 0.32 * q.age) * sin(min(1, q.age * 1.3 + 0.28) * PI) ** 0.7 : 0; pose(vapeur, i, [0, 1, 2].map((c) => R[c] * e[0] + R[3 + c] * e[1] + R[6 + c] * e[2]), [0, i, 0], [k, k * 0.88, k]); });
    } };
  },
};
