// Banque : toutes les recettes de sons du jeu. fabrique('famille:arg:arg') → { x: Float32Array | [gauche, droite], sr, base?, boucle? }
// Calcul pur et déterministe. La classe Banque les prépare hors du fil principal (worker), avec repli par petites tranches.
import { SR, SRB, TAU, alea, graineDe, hz, cents, clamp, vide, modes, bruit, glisse, fin, sature, norme, nappe, spectre, filtre, soutenu, replie, boucleMoteur, boucleTurbine, espace, rang, formants, corde, ampli } from './synthese.js';

const N22 = 65536;                                           // longueur des boucles : 2,97 s à SRB
const MICRO = (f) => formants([[380, 0.6, 1.2], [2300, 1, 1.3]], 0.4)(f) / (1 + (f / 5200) ** 4), CAISSON = (f) => formants([[90, 0.9, 1.2], [650, 1, 1.2], [1900, 0.5, 1.3]], 0.35)(f) / (1 + (f / 3400) ** 3);

/* ---------- instruments pincés et frappés : (Hz) → { m: modes, ens: [[cents, retard]], doigt: [niveau, Hz, durée], att, grain, trem } ---------- */
const PINCES = {
  guitare: (f) => ({ m: corde(f, 20, clamp(4.2 * (196 / f) ** 0.45, 1.5, 4.5), 0.13, 0.75, 0.13, MICRO, 8e-5), ens: [[-5, 0], [4, 0.009], [0, 0.003]], doigt: [0.22, 2600, 0.008], grain: 1.5 }),
  basse: (f) => ({ m: corde(f, 22, clamp(2.6 * (55 / f) ** 0.3, 1.2, 2.8), 0.2, 0.7, 0.2, CAISSON, 6e-5), doigt: [0.16, 1300, 0.01], grain: 2 }),
  marimba: (f) => { const T = clamp(1.3 * (220 / f) ** 0.65, 0.3, 2.2); return { m: [[f, 1, T], [f * 3.94, 0.2, T * 0.26], [f * 9.4, 0.06, T * 0.1]], doigt: [0.3, 480, 0.03] }; },
  celesta: (f) => { const T = clamp(2.1 * (523 / f) ** 0.4, 1, 2.6); return { m: [[f, 1, T], [f * 2.003, 0.06, T * 0.5], [f * 2.76, 0.13, T * 0.2], [f * 5.4, 0.05, T * 0.07], [f * 8.9, 0.02, 0.06]], doigt: [0.05, 3200, 0.012] }; },
  cloche: (f) => { const T = clamp(3.2 * (784 / f) ** 0.4, 1.4, 4); return { m: [[f, 1, T], [f * 1.003, 0.4, T * 0.9], [f * 2.01, 0.42, T * 0.55], [f * 3.02, 0.22, T * 0.35], [f * 4.18, 0.12, T * 0.2], [f * 5.44, 0.06, T * 0.12]], doigt: [0.06, 4200, 0.01] }; },
  glas: (f) => ({ m: [[f * 0.5, 0.3, 4.6], [f, 1, 3.6], [f * 1.002, 0.5, 3.4], [f * 1.19, 0.4, 2.6], [f * 1.5, 0.26, 1.8], [f * 2, 0.6, 1.9], [f * 2.52, 0.16, 1], [f * 3.02, 0.2, 0.8], [f * 4.17, 0.1, 0.5]], doigt: [0.12, 2600, 0.02] }),
};
function pince(nom, midi, r) {
  const f = hz(midi), o = PINCES[nom](f), T = Math.min(3.2, Math.max(...o.m.map((m) => m[2])) * 1.05), x = vide(T);
  for (const [c, dt] of o.ens || [[0, 0]]) modes(x, SR, dt, o.m.map(([h, a, t]) => [h * cents(c), a, t]));
  if (o.doigt) bruit(x, SR, 0, o.doigt[2], o.doigt[0] * 2, { type: 'bas', f: o.doigt[1], q: 0.7, a: 0.001 }, r); if (o.att) { const n = o.att * SR; for (let i = 0; i < n; i++) x[i] *= i / n; } if (o.trem) for (let i = 0; i < x.length; i++) x[i] *= 1 - o.trem[1] * (0.5 - 0.5 * Math.cos(TAU * o.trem[0] * i / SR)); if (o.grain) sature(x, o.grain);
  return { x: norme(fin(x, SR, 0.05), SR), sr: SR, base: f };
}

/* ---------- instruments soutenus (bouclables) ---------- */
const TENUS = {
  solo: { voix: [0, 5], timbre: (k, f) => (k % 2 ? 1 : 0.72) / k ** 0.78 * (0.5 + 1 / Math.sqrt(1 + (1.1 * (f / 1500 - 1500 / f)) ** 2)) / (1 + (f / 3700) ** 4), clair: [1400, 3600], raide: 3, att: 0.009, chute: 0.7, glisse: -75, vib: [5.3, 15, 0.3], trem: 0.05, souffle: 0.012, soufflePos: 6, chiff: 9 },
};
/* ---------- nappes ---------- */
const NAPPES = {
  super: { p: rang(40, (k) => [k, 1]), t: (f, k) => 1 / k ** 0.85 / (1 + (f / 6500) ** 4), l: 24 },
};
function nappes(nom, midi, r) { const f = hz(midi), o = NAPPES[nom]; return { x: norme(nappe(N22, SRB, f, o.p.map(([k, a]) => [k, a * o.t(f * k, k)]), o.l, r, { etale: o.etale ?? 1 }), SRB, o.cible || 0.12), sr: SRB, base: f, boucle: [0, N22 / SRB] }; }

/* ---------- percussions ---------- */
const alt = (r, L, d = 0.06) => L.map(([f, a, t]) => [f * (1 + (r() - 0.5) * d), a * (0.8 + 0.4 * r()), t * (0.85 + 0.3 * r())]);
const pluie = (x, r, n, d, f) => { for (let i = 0; i < n; i++) f(d * r() ** 1.5, i); return x; };
const tole = (r, n, f0, f1, t0, t1) => Array.from({ length: n }, () => { const u = r(); return [f0 * (f1 / f0) ** u, (0.4 + 0.6 * r()) / (1 + u * 1.6), t1 + (t0 - t1) * (1 - u) * (0.6 + 0.8 * r())]; });
const FER = [[1040, 1, 1.4], [1047, 0.7, 1.2], [1910, 0.7, 1], [2760, 0.6, 0.8], [2768, 0.4, 0.8], [3480, 0.5, 0.6], [4390, 0.4, 0.5], [5600, 0.3, 0.4], [7300, 0.2, 0.3]];
const FUT = [[112, 1, 0.5], [187, 0.8, 0.4], [243, 0.6, 0.35], [331, 0.5, 0.3], [455, 0.4, 0.25], [700, 0.3, 0.2], [1180, 0.2, 0.12]];
const PERC = { // [durée, (x, r) => …]
  // batterie
  boum: [1.1, (x, r) => { let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += (36 + 95 * Math.exp(-t / 0.055)) / SR; x[i] = Math.tanh(3 * Math.sin(TAU * p)) * Math.min(1, t / 0.001) * Math.exp(-t / 0.34); } bruit(x, SR, 0, 0.05, 0.5, { type: 'bas', f: 900 }, r); fin(x, SR, 0.08); }],
  caisse: [0.42, (x, r) => { glisse(x, SR, 0, 0.27, 1, 165, 56, 0.018); modes(x, SR, 0, alt(r, [[104, 0.25, 0.1], [212, 0.14, 0.06]], 0.03)); bruit(x, SR, 0, 0.018, 1.7, { f: 3100, a: 0.0005 }, r); bruit(x, SR, 0, 0.05, 0.5, { type: 'bas', f: 600 }, r); }],
  claire: [0.5, (x, r) => { glisse(x, SR, 0, 0.17, 0.9, 268, 188, 0.012); modes(x, SR, 0, alt(r, [[190, 0.35, 0.15], [331, 0.4, 0.11], [478, 0.16, 0.07]], 0.02)); bruit(x, SR, 0, 0.42, 1.25, { f: 3300, q: 0.45, a: 0.0008 }, r); bruit(x, SR, 0, 0.06, 1.5, { f: 2300, q: 0.7, a: 0.0004 }, r); }],
  charley: [0.12, (x, r) => { modes(x, SR, 0, tole(r, 12, 5200, 13800, 0.12, 0.05), 0.5); bruit(x, SR, 0, 0.09, 1, { type: 'haut', f: 7200, a: 0.0006 }, r); }],
  ouvert: [0.7, (x, r) => { modes(x, SR, 0, tole(r, 18, 4600, 13800, 0.7, 0.25), 0.4); bruit(x, SR, 0, 0.6, 1, { type: 'haut', f: 6800, a: 0.001 }, r); }],
  crash: [2.4, (x, r) => { modes(x, SR, 0, tole(r, 44, 1500, 13800, 3.4, 1.1), 0.3); bruit(x, SR, 0, 3, 1, { type: 'haut', f: 3400, a: 0.002 }, r); bruit(x, SR, 0, 0.12, 0.8, { f: 4200, q: 0.6 }, r); }],
  racle: [0.75, (x, r) => { let p = 0; for (let i = 0; i < 0.62 * SR; i++) { const t = i / SR, u = t / 0.62; p += (90 + 520 * u * u) / SR; const z = p % 1; x[i] = (Math.exp(-z * 7) - 0.14 + 0.25 * (r() - 0.5)) * Math.min(1, t / 0.05) * Math.min(1, (0.62 - t) / 0.05) * (0.35 + 0.65 * u); } filtre(x, SR, 'bande', (t) => 900 + 3000 * Math.min(1, t / 0.62), 1.3); sature(x, 3); }],
  tambour: [0.7, (x, r) => { glisse(x, SR, 0, 0.45, 1, 128, 84, 0.03); modes(x, SR, 0, alt(r, [[134, 0.35, 0.22], [180, 0.2, 0.16], [223, 0.1, 0.1]], 0.03)); bruit(x, SR, 0, 0.06, 0.6, { type: 'bas', f: 700 }, r); bruit(x, SR, 0, 0.025, 0.25, { f: 1800 }, r); }],
  taiko: [1.3, (x, r) => { glisse(x, SR, 0, 0.95, 1, 98, 60, 0.05, { h2: 0.12 }); modes(x, SR, 0, alt(r, [[95, 0.4, 0.5], [128, 0.3, 0.35], [175, 0.16, 0.25]], 0.03)); bruit(x, SR, 0, 0.09, 0.9, { type: 'bas', f: 500 }, r); bruit(x, SR, 0, 0.02, 0.4, { f: 1300 }, r); }],
  tom: [0.6, (x, r) => { glisse(x, SR, 0, 0.42, 1, 165, 118, 0.03, { h2: 0.1 }); modes(x, SR, 0, alt(r, [[188, 0.4, 0.25], [252, 0.25, 0.18]], 0.03)); bruit(x, SR, 0, 0.05, 0.7, { type: 'bas', f: 900 }, r); bruit(x, SR, 0, 0.012, 0.3, { f: 2200 }, r); }],
  maracas: [0.12, (x, r) => { bruit(x, SR, 0, 0.05, 1, { a: 0.016, f: 6200, q: 0.9 }, r); bruit(x, SR, 0.012, 0.04, 0.4, { f: 8800, q: 1 }, r); }],
  tambourin: [0.35, (x, r) => { modes(x, SR, 0, tole(r, 12, 4200, 11000, 0.26, 0.12), 0.4); bruit(x, SR, 0, 0.05, 0.7, { a: 0.003, type: 'haut', f: 4500 }, r); }],
  claque: [0.2, (x, r) => { for (const t of [0, 0.011, 0.021]) bruit(x, SR, t, 0.02, 0.9, { f: 1250, q: 1.3 }, r); bruit(x, SR, 0.022, 0.13, 0.7, { f: 1400, q: 1 }, r); }],
  enclume: [1.5, (x, r) => { modes(x, SR, 0, alt(r, FER, 0.012), 0.5); bruit(x, SR, 0, 0.012, 0.8, { f: 4000 }, r); }],
  tuyau: [0.9, (x, r) => { const f = r.dans([311, 349, 392]); modes(x, SR, 0, [[f, 1, 0.8], [f * 2.756, 0.6, 0.5], [f * 5.404, 0.35, 0.28], [f * 8.933, 0.15, 0.14]]); bruit(x, SR, 0, 0.01, 0.5, { f: 2500 }, r); }],
  chaine: [0.4, (x, r) => pluie(x, r, 16, 0.26, (t) => modes(x, SR, t, tole(r, 3, 2300, 7500, 0.07, 0.03), 0.2 + 0.5 * r()))],
  vapeur: [0.5, (x, r) => { bruit(x, SR, 0, 0.36, 1, { a: 0.03, type: 'haut', f: 3200, q: 0.6 }, r); bruit(x, SR, 0, 0.2, 0.5, { a: 0.01, f: 6500, f1: 4200 }, r); }],
  tic: [0.08, (x, r) => { modes(x, SR, 0, alt(r, [[3100, 1, 0.032], [5200, 0.6, 0.022], [7400, 0.3, 0.016]])); bruit(x, SR, 0, 0.004, 0.5, { type: 'haut', f: 5000 }, r); }],
  glacon: [0.35, (x, r) => { modes(x, SR, 0, tole(r, 7, 1700, 6800, 0.28, 0.08), 0.6); bruit(x, SR, 0, 0.012, 0.5, { type: 'haut', f: 3500 }, r); }],
  sonnaille: [0.7, (x, r) => { const f = r.entre(430, 760); modes(x, SR, 0, [1, 1.51, 1.98, 2.54, 3.29, 4.02, 5.13].map((q, i) => [f * q, 1 / (1 + i * 0.5), 0.55 / (1 + i * 0.25)])); bruit(x, SR, 0, 0.015, 0.3, { f: 2400 }, r); }],
  gonfle: [2.4, (x, r) => { const y = Float32Array.from(x, () => r() * 2 - 1); filtre(y, SR, 'haut', 2400, 0.7); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = y[i] * (t < 1.7 ? (t / 1.7) ** 2.6 : 10 ** (-3 * (t - 1.7) / 0.75)); } }],
  roulement: [1.9, (x, r) => { for (let t = 0; t < 1.45; t += 0.062 + 0.012 * r()) { const g = 0.12 + 0.88 * (t / 1.45) ** 2; glisse(x, SR, t, 0.42, g, 92, 68, 0.03); bruit(x, SR, t, 0.05, g * 0.5, { type: 'bas', f: 420 }, r); } }],
};

/* ---------- guitares en accord et étage hardstyle : (note grave, hasard) → son(s) à SRB, ou SR pour les frappes ---------- */
const deuxPrises = (f) => [f(0), f(1)];                       // la même partie jouée deux fois, une à gauche, une à droite
function gabber(midi, r, { tenue, chute = 0.1, etages, milieu, bande = 1100, plonge = 14, clac = 1 }) {
  const s2 = SR * 2, f = hz(midi), x = vide(tenue + chute + 0.02, s2); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / s2; p += f * (1 + 3 * Math.exp(-t / 0.035) + plonge * Math.exp(-t / 0.006)) / s2; x[i] = Math.sin(TAU * p) * Math.min(1, t / 0.0005) * (t < tenue ? 1 : Math.max(0, 1 - (t - tenue) / chute)); } bruit(x, s2, 0, 0.014, clac, { f: 3400, a: 0.0002 }, r);
  for (const g of etages) { const [y, z] = [['bande', bande, 0.5], ['bas', f * 2.4, 0.9]].map(([k, h, q]) => filtre(Float32Array.from(x), s2, k, h, q)); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(g * (0.35 * x[i] + milieu * y[i] + 0.8 * z[i]) + 0.2) - Math.tanh(0.2); }
  filtre(x, s2, 'bas', 6500, 0.7); filtre(x, s2, 'haut', 30, 0.7); return norme(fin(Float32Array.from({ length: x.length >> 1 }, (_, i) => x[2 * i]), SR, 0.02), SR);
}
const ACCORDS = {
  /** Accord de puissance (fondamentale, quinte, octave) tenu dans l'ampli saturé. */
  power: (midi, r) => deuxPrises((c) => { const x = vide(3.3, SRB * 2); [0, 7, 12].forEach((h, i) => modes(x, SRB * 2, i * 0.005 + 0.004 * r(), corde(hz(midi + h) * cents(r.entre(-4, 4)), 14, 5.5 - i, r.entre(0.12, 0.2), 1, 0.1, (f) => 1 / (1 + (f / 2800) ** 2), 5e-5).map(([f, a, t]) => [f, a, t, r() * TAU]), i ? 0.75 : 1)); bruit(x, SRB * 2, 0, 0.02, 0.5, { f: 2200 }, r); return norme(fin(ampli(x, SRB, 8, { serre: 240, grave: 75, presence: c ? 3000 : 2400, eclat: 1.9 }), SRB, 0.4), SRB); }),
  /** La même, étouffée de la paume : sec et grave. */
  chug: (midi, r) => deuxPrises((c) => { const x = vide(0.36, SRB * 2); [0, 7].forEach((h, i) => modes(x, SRB * 2, i * 0.003, corde(hz(midi + h) * cents(r.entre(-4, 4)), 12, 0.3, 0.08, 0.7, 0.5, (f) => 1 / (1 + (f / 1500) ** 2), 5e-5), i ? 0.6 : 1)); bruit(x, SRB * 2, 0, 0.012, 0.6, { f: 1500 }, r); return norme(fin(ampli(x, SRB, 7, { serre: 150, haut: 3600, presence: c ? 2100 : 1700, eclat: 1.3 }), SRB, 0.05), SRB); }),
  /** Kick hardstyle : un « toc » qui plonge en quelques millisecondes, puis une queue accordée, saturée deux fois. */
  dur: (midi, r) => {
    const s2 = SR * 2, f = hz(midi), x = vide(0.3, s2); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / s2; p += f * (1 + 1.5 * Math.exp(-t / 0.04) + 13 * Math.exp(-t / 0.0065)) / s2; x[i] = Math.sin(TAU * p) * Math.min(1, t / 0.0008) * (t < 0.15 ? 1 : Math.max(0, 1 - (t - 0.15) / 0.1) ** 1.4); } bruit(x, s2, 0, 0.008, 0.5, { f: 3000, a: 0.0003 }, r);
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(9 * x[i] + 0.35) - Math.tanh(0.35); const [y, w, z] = [['bande', 700, 0.7], ['bande', 2300, 0.8], ['bas', f * 2.2, 0.8]].map(([k, h, q]) => filtre(Float32Array.from(x), s2, k, h, q)); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(2.1 * (0.3 * x[i] + 1.9 * y[i] + 4.6 * w[i] + 0.9 * z[i])); filtre(x, s2, 'bas', 9000, 0.7); return norme(fin(Float32Array.from({ length: x.length >> 1 }, (_, i) => x[2 * i]), SR, 0.03), SR);
  },
  /** Kick hard techno : plus grave et plus long que le hardstyle, écrasé en bloc ; du coffre avant tout. */
  tek: (midi, r) => {
    const s2 = SR * 2, f = hz(midi), x = vide(0.36, s2); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / s2; p += f * (1 + 2.4 * Math.exp(-t / 0.028) + 15 * Math.exp(-t / 0.005)) / s2; x[i] = Math.sin(TAU * p) * Math.min(1, t / 0.0006) * (t < 0.17 ? 1 - 0.5 * t : Math.max(0, 1 - (t - 0.17) / 0.17) ** 1.6 * 0.915); } bruit(x, s2, 0, 0.012, 0.8, { f: 3600, a: 0.0002 }, r);
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(6 * x[i] + 0.25) - Math.tanh(0.25); const [y, w, z] = [['bande', 420, 0.6], ['bande', 2600, 0.7], ['bas', f * 1.9, 0.9]].map(([k, h, q]) => filtre(Float32Array.from(x), s2, k, h, q)); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(1.8 * (0.15 * x[i] + 0.7 * y[i] + 2.6 * w[i] + 1.35 * z[i])); filtre(x, s2, 'bas', 8000, 0.7); return norme(fin(Float32Array.from({ length: x.length >> 1 }, (_, i) => x[2 * i]), SR, 0.03), SR);
  },
  /** Kicks gabber : une boîte à rythmes écrasée en série. gab hurle jusqu'au coup suivant ; gabsec claque et s'arrête ; gabrond garde du coffre et peu d'aigu. */
  gab: (midi, r) => gabber(midi, r, { tenue: 0.24, etages: [12, 5, 3], milieu: 0.75 }),
  gabsec: (midi, r) => gabber(midi, r, { tenue: 0.07, chute: 0.05, etages: [9, 5], milieu: 1.3, bande: 1700, plonge: 22, clac: 2 }),
  gabrond: (midi, r) => gabber(midi, r, { tenue: 0.2, chute: 0.14, etages: [4], milieu: 0.25, clac: 0.7 }),
  /** Hoover : dents de scie désaccordées avec leur octave grave, qui montent en glissant et tournoient. */
  hoover: (midi, r) => deuxPrises((c) => {
    const s2 = SRB * 2, x = vide(1.15, s2), f = hz(midi); for (const [h, d, a] of [[0, -14, 1], [0, 13, 1], [0, 1, 0.8], [-12, -6, 0.9], [-12, 8, 0.7], [7, 4, 0.35]]) { let p = r(); const q = r() * TAU, e = cents(d) * 2 ** (h / 12); for (let i = 0; i < x.length; i++) { const t = i / s2, w = f * e * 2 ** ((-5 * Math.exp(-t / 0.045) + 0.13 * Math.sin(TAU * 5.6 * t + q + c)) / 12) / s2; p += w; p -= Math.floor(p); let z = 2 * p - 1; if (p < w) { const u = p / w; z -= u + u - u * u - 1; } else if (p > 1 - w) { const u = (p - 1) / w; z -= u * u + u + u + 1; } x[i] += a * z; } }
    for (let i = 0; i < x.length; i++) x[i] *= Math.min(1, i / s2 / 0.006); return norme(fin(ampli(x, SRB, 2.4, { serre: 110, grave: 130, haut: 5600, presence: 1900, eclat: 0.7 }), SRB, 0.06), SRB);
  }),
  /** Grondement : une double croche de sous-grave râpeux, le sillage du kick. */
  grondement: (midi, r) => {
    const s2 = SRB * 2, f = hz(midi), x = vide(0.13, s2); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / s2; p += f / s2; x[i] = (Math.sin(TAU * p) + 0.45 * Math.sin(2 * TAU * p) + 0.5 * (r() - 0.5)) * Math.min(1, t / 0.014) * (t < 0.075 ? 1 : Math.max(0, 1 - (t - 0.075) / 0.05)); }
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(3.5 * x[i]); filtre(x, s2, 'bas', 260, 0.8); filtre(x, s2, 'bas', 700, 0.7); return norme(fin(Float32Array.from({ length: x.length >> 1 }, (_, i) => x[2 * i]), SRB, 0.01), SRB);
  },
  /** Ligne acide : dent de scie, filtre résonant qui se referme, saturation. */
  acide: (midi) => {
    const s2 = SRB * 2, f = hz(midi), x = vide(0.34, s2), K = Math.floor(9000 / f); for (let k = 1; k <= K; k++) { const w = TAU * f * k / s2, a = 0.6 / k; for (let i = 0; i < x.length; i++) x[i] += a * Math.sin(w * i); } filtre(x, s2, 'bas', (t) => 240 + 2700 * Math.exp(-t / 0.075), 7); for (let i = 0; i < x.length; i++) x[i] *= Math.min(1, i / s2 / 0.002) * Math.exp(-i / s2 / 0.22); return norme(fin(ampli(x, SRB, 5, { serre: 50, grave: 55, haut: 5200, presence: 1700, eclat: 0.6 }), SRB, 0.03), SRB);
  },
  /** Accord de rave : quatre dents de scie désaccordées, coup de filtre, saturé. */
  stab: (midi, r) => deuxPrises(() => {
    const s2 = SRB * 2, x = vide(0.42, s2); for (const h of [0, 3, 7, 10, 12]) for (const d of [-9, 8]) { const f = hz(midi + h) * cents(d + r.entre(-2, 2)), K = Math.min(22, Math.floor(7000 / f)), q = r() * TAU; for (let k = 1; k <= K; k++) { const w = TAU * f * k / s2, a = 0.2 / k; for (let i = 0; i < x.length; i++) x[i] += a * Math.sin(w * i + q * k); } }
    filtre(x, s2, 'bas', (t) => 500 + 4200 * Math.exp(-t / 0.09), 1.6); for (let i = 0; i < x.length; i++) x[i] *= Math.min(1, i / s2 / 0.002) * Math.exp(-i / s2 / 0.16); return norme(fin(ampli(x, SRB, 2.2, { serre: 160, grave: 170, haut: 6000, presence: 2200, eclat: 0.5 }), SRB, 0.04), SRB);
  }),
  /** Basse à contretemps : elle enfle puis se coupe net, juste avant le kick suivant. */
  rebond: (midi, r) => {
    const s2 = SRB * 2, f = hz(midi), x = vide(0.24, s2); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / s2; p += f * (1 + 0.12 * Math.exp(-t / 0.02)) / s2; x[i] = (Math.sin(TAU * p) + 0.5 * Math.sin(2 * TAU * p) + 0.3 * Math.sin(3 * TAU * p) + 0.2 * Math.sin(5 * TAU * p)) * (0.3 + 0.7 * Math.min(1, t / 0.12)); }
    const y = ampli(x, SRB, 8, { serre: 60, grave: 40, haut: 3600, presence: 1100, eclat: 1.6, biais: 0.3 }); for (let i = 0; i < y.length; i++) { const t = i / SRB; y[i] *= Math.min(1, t / 0.012) * (0.45 + 0.55 * Math.min(1, t / 0.13)) * (t < 0.175 ? 1 : Math.max(0, 1 - (t - 0.175) / 0.02)); } return norme(y, SRB);
  },
};
const accord = (nom, a, r) => ({ x: ACCORDS[nom](+a, r), sr: /^(dur|tek|gab.*)$/.test(nom) ? SR : SRB, base: hz(+a) });

/* ---------- effets ---------- */
const CHOCS = { // matières
  terre: (x, r) => { glisse(x, SR, 0, 0.17, 1, 120, 56, 0.03); bruit(x, SR, 0, 0.13, 1.1, { type: 'bas', f: 430 }, r); pluie(x, r, 12, 0.16, (t) => bruit(x, SR, t, 0.012, 0.3 * r(), { f: r.entre(1300, 3600), q: 1.4 }, r)); },
  neige: (x, r) => { glisse(x, SR, 0, 0.14, 0.7, 105, 55, 0.03); bruit(x, SR, 0, 0.17, 1.3, { type: 'bas', f: 650, a: 0.006 }, r); bruit(x, SR, 0, 0.09, 0.5, { f: 2300, a: 0.008 }, r); },
  sable: (x, r) => { glisse(x, SR, 0, 0.13, 0.7, 100, 58, 0.03); bruit(x, SR, 0, 0.22, 0.9, { f: 1500, f1: 700, a: 0.008 }, r); bruit(x, SR, 0, 0.12, 1, { type: 'bas', f: 320 }, r); },
  bois: (x, r) => { modes(x, SR, 0, alt(r, [[165, 1, 0.13], [390, 0.8, 0.1], [640, 0.5, 0.075], [1180, 0.35, 0.05], [2050, 0.2, 0.03]], 0.14)); bruit(x, SR, 0, 0.018, 0.7, { f: 2400 }, r); },
  roche: (x, r) => { modes(x, SR, 0, alt(r, [[140, 0.8, 0.08], [310, 0.6, 0.06], [820, 0.4, 0.05], [1700, 0.4, 0.03], [2900, 0.3, 0.02]], 0.2)); bruit(x, SR, 0, 0.1, 1, { type: 'bas', f: 900 }, r); pluie(x, r, 14, 0.28, (t) => modes(x, SR, t, alt(r, [[1500, 0.25, 0.02], [2900, 0.2, 0.015], [4400, 0.12, 0.012]], 0.5), r())); },
  glace: (x, r) => { modes(x, SR, 0, tole(r, 9, 1500, 7000, 0.24, 0.05), 0.4); modes(x, SR, 0, [[190, 0.8, 0.09]]); bruit(x, SR, 0, 0.04, 0.6, { type: 'haut', f: 2800 }, r); pluie(x, r, 8, 0.25, (t) => modes(x, SR, t, tole(r, 2, 2600, 8000, 0.06, 0.02), 0.25 * r())); },
  metal: (x, r) => { modes(x, SR, 0, alt(r, FUT, 0.05)); modes(x, SR, 0, tole(r, 9, 700, 4200, 0.55, 0.14), 0.35); bruit(x, SR, 0, 0.03, 0.6, { f: 2000 }, r); },
  tole: (x, r) => { modes(x, SR, 0, tole(r, 18, 170, 3300, 0.24, 0.05), 0.5); glisse(x, SR, 0, 0.12, 0.7, 115, 72, 0.02); bruit(x, SR, 0, 0.06, 0.6, { f: 1200 }, r); },
};
const bulle = (x, r, t, f, g, d = 0.08) => glisse(x, SR, t, d, g, f, f * 1.9, d, { a: 0.006, forme: 'geo' });
const EFFETS = { // [durée, (x, r) => …]
  contact: [0.7, (x, r) => { CHOCS.tole(x, r); modes(x, SR, 0.028, tole(r, 14, 230, 4200, 0.4, 0.07), 0.35); bruit(x, SR, 0.01, 0.2, 0.35, { f: 2600, f1: 1500, q: 1.5 }, r); glisse(x, SR, 0, 0.16, 0.9, 96, 58, 0.03); pluie(x, r, 9, 0.35, (t) => modes(x, SR, t + 0.05, tole(r, 2, 2500, 7500, 0.09, 0.03), 0.16 * r())); }],
  frotte: [0.4, (x, r) => { bruit(x, SR, 0, 0.3, 1, { f: 2100, f1: 1300, q: 1.6, a: 0.02 }, r); modes(x, SR, 0, tole(r, 6, 800, 3200, 0.2, 0.08), 0.2); }],
  ressort: [0.5, (x, r) => { glisse(x, SR, 0, 0.23, 1, 98, 60, 0.035); bruit(x, SR, 0, 0.11, 0.9, { type: 'bas', f: 360 }, r); glisse(x, SR, 0.03, 0.1, 0.07, 640, 470, 0.05, { h2: 0.4 }); pluie(x, r, 7, 0.22, (t) => modes(x, SR, t + 0.03, tole(r, 3, 420, 2600, 0.07, 0.03), 0.14 * r())); }],
  glouglou: [0.95, (x, r) => { for (let i = 0; i < 6; i++) { const t = 0.02 + i * 0.125 + r() * 0.02, f = 165 * 1.13 ** i; bulle(x, r, t, f, 1, 0.1); bulle(x, r, t + 0.004, f * 2.6, 0.22, 0.06); bruit(x, SR, t, 0.07, 0.25, { f: 900 + 120 * i, q: 1.5, a: 0.015 }, r); } }],
  lance: [0.4, (x, r) => { bruit(x, SR, 0, 0.13, 0.7, { f: 800, f1: 2900, q: 1.3, a: 0.07 }, r); modes(x, SR, 0.17, alt(r, [[2350, 1, 0.07], [3900, 0.7, 0.06], [5650, 0.4, 0.04]]), 0.8); modes(x, SR, 0.215, alt(r, [[2050, 1, 0.05], [3500, 0.5, 0.04]]), 0.5); glisse(x, SR, 0.17, 0.08, 0.5, 190, 120, 0.02); }],
  lache: [0.3, (x, r) => { modes(x, SR, 0, alt(r, [[1950, 1, 0.05], [3300, 0.6, 0.04]]), 0.7); bruit(x, SR, 0.03, 0.16, 0.4, { f: 1500, f1: 500, a: 0.03 }, r); }],
  rupture: [0.8, (x, r) => { bruit(x, SR, 0, 0.05, 1.6, { f: 1900, q: 0.8, a: 0.0005 }, r); modes(x, SR, 0, tole(r, 6, 900, 4200, 0.08, 0.03), 0.5); glisse(x, SR, 0.01, 0.42, 0.6, 330, 150, 0.09, { h2: 0.5 }); bruit(x, SR, 0.05, 0.3, 0.5, { f: 2400, f1: 500, a: 0.05, q: 1.2 }, r); }],
  loin: [0.3, (x, r) => { for (const t of [0, 0.11]) modes(x, SR, t, [[196, 1, 0.1], [392, 0.25, 0.05]]); }],
  porte: [1.7, (x, r) => { for (let i = 0; i < 10; i++) { const t = i * 0.1; modes(x, SR, t, alt(r, [[420, 0.6, 0.07], [980, 0.6, 0.06], [2100, 0.4, 0.04], [3600, 0.25, 0.03]], 0.12), 0.45); } bruit(x, SR, 0, 0.5, 0.7, { type: 'bas', f: 170, a: 0.08, tenue: 0.75 }, r); glisse(x, SR, 0, 1, 0.08, 300, 370, 0.5, { a: 0.1, h2: 0.6 }); const y = vide(0.6); CHOCS.bois(y, r); CHOCS.metal(y, r); for (let i = 0; i < y.length; i++) x[Math.round(1.04 * SR) + i] += y[i] * 0.8; }],
  declic: [0.25, (x, r) => { modes(x, SR, 0, alt(r, [[640, 1, 0.05], [1500, 0.5, 0.03]])); modes(x, SR, 0.05, alt(r, [[480, 0.8, 0.07], [1150, 0.4, 0.04]])); }],
  toc: [1, (x, r) => { modes(x, SR, 0, [[238, 0.9, 0.16], [517, 1, 0.13], [1083, 0.45, 0.07], [1900, 0.2, 0.03]]); bruit(x, SR, 0, 0.01, 0.4, { f: 2200 }, r); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += (320 + 70 * Math.sin(TAU * 13 * t) * Math.exp(-t * 3)) / SR; x[i] += 0.17 * Math.sin(TAU * p) * Math.min(1, t / 0.03) * 10 ** (-3 * t / 0.85); } }],
  froisse: [0.9, (x, r) => { pluie(x, r, 24, 0.5, (t, i) => modes(x, SR, t, tole(r, 6, 180, 3600, 0.2, 0.04), 0.5 * (1 - i / 40))); glisse(x, SR, 0, 0.2, 1, 105, 55, 0.04); bruit(x, SR, 0, 0.3, 0.6, { f: 1500, f1: 600 }, r); }],
  siffle: [1.7, (x, r) => { let p = 0; for (let i = 0; i < SR; i++) { const t = i / SR; p += (1240 * (0.26) ** t + 14 * Math.sin(TAU * 6 * t)) / SR; x[i] += 0.5 * (Math.sin(TAU * p) + 0.08 * Math.sin(2 * TAU * p)) * Math.min(1, t / 0.06) * Math.min(1, (1 - t) / 0.12) * (1 - 0.55 * t); } glisse(x, SR, 1.1, 0.3, 0.8, 84, 45, 0.04); bruit(x, SR, 1.1, 0.24, 0.9, { type: 'bas', f: 260 }, r); }],
  tousse: [1.3, (x, r) => { for (const [t, g] of [[0, 1], [0.13, 0.85], [0.31, 0.7], [0.36, 0.45], [0.6, 0.5]]) { glisse(x, SR, t, 0.09, g, 118, 58, 0.025, { h2: 0.4 }); bruit(x, SR, t, 0.06, g * 0.8, { type: 'bas', f: 850 }, r); } bruit(x, SR, 0.68, 0.5, 0.16, { type: 'haut', f: 2600, a: 0.05 }, r); modes(x, SR, 0.7, alt(r, [[310, 0.4, 0.12], [690, 0.4, 0.1]])); }],
  plouf: [1.1, (x, r) => { bruit(x, SR, 0, 0.5, 1, { type: 'bas', f: 2600, f1: 500, a: 0.012 }, r); bruit(x, SR, 0.05, 0.6, 0.5, { type: 'haut', f: 2400, a: 0.08 }, r); glisse(x, SR, 0, 0.2, 0.8, 140, 62, 0.04); pluie(x, r, 14, 0.6, (t) => bulle(x, r, 0.12 + t, r.entre(380, 1300), 0.25 * r(), 0.05)); }],
  bulles: [1.6, (x, r) => { glisse(x, SR, 0, 0.3, 0.8, 130, 62, 0.06); bruit(x, SR, 0, 0.6, 0.9, { type: 'bas', f: 900, f1: 220, a: 0.03 }, r); pluie(x, r, 22, 1.2, (t) => bulle(x, r, 0.1 + t, r.entre(190, 720), r.entre(0.15, 0.55), r.entre(0.05, 0.12))); }],
  gresille: [1.5, (x, r) => { bruit(x, SR, 0, 0.5, 0.9, { type: 'bas', f: 240, f1: 900, a: 0.12 }, r); const y = vide(1.4); bruit(y, SR, 0, 1.2, 1, { type: 'haut', f: 2600, a: 0.03 }, r); let g = 0; for (let i = 0; i < y.length; i++) { if (!(i % 90)) g = r() ** 2.5; x[i] += y[i] * g * 1.4; } }],
  avalanche: [2.4, (x, r) => { const y = Float32Array.from(vide(2.4), () => r() * 2 - 1); filtre(y, SR, 'bas', (t) => 160 + 900 * Math.min(1, t / 0.5) * Math.exp(-t * 0.9), 0.8); for (let i = 0; i < y.length; i++) { const t = i / SR; x[i] += 2.2 * y[i] * Math.min(1, t / 0.35) * 10 ** (-3 * Math.max(0, t - 0.5) / 2); } pluie(x, r, 20, 1.4, (t) => glisse(x, SR, t, 0.16, 0.5 * r(), 110, 52, 0.04)); }],
  tourne: [0.55, (x, r) => { const y = Float32Array.from(x, () => r() * 2 - 1); filtre(y, SR, 'bande', (t) => 420 + 1500 * Math.sin(Math.PI * Math.min(1, t / 0.5)) ** 2, 1.6); for (let i = 0; i < x.length; i++) x[i] = y[i] * Math.sin(Math.PI * Math.min(1, i / SR / 0.52)) ** 2; }],
  demarreur: [0.7, (x, r) => { let p = 0, q = 0; for (let i = 0; i < 0.62 * SR; i++) { const t = i / SR, w = Math.sin(TAU * 8.5 * t); p += (92 + 14 * w) / SR; q += (930 + 150 * w) / SR; const e = Math.min(1, t / 0.03) * Math.min(1, (0.62 - t) / 0.06); x[i] += e * ((0.7 + 0.3 * w) * ((p % 1) * 2 - 1) * 0.6 + 0.12 * Math.sin(TAU * q)); } filtre(x, SR, 'bas', 1500, 0.8); bruit(x, SR, 0, 0.5, 0.15, { f: 1400, tenue: 0.1 }, r); }],
  vitesse: [0.12, (x, r) => { modes(x, SR, 0, alt(r, [[210, 1, 0.05], [560, 0.5, 0.035], [1500, 0.2, 0.02]])); bruit(x, SR, 0.01, 0.05, 0.3, { f: 900 }, r); }],
  petard: [0.35, (x, r) => { glisse(x, SR, 0, 0.12, 1, 170, 66, 0.02); bruit(x, SR, 0, 0.08, 1.4, { type: 'bas', f: 1300, a: 0.0008 }, r); sature(x, 1.8); }],
  maillon: [0.2, (x, r) => { modes(x, SR, 0, alt(r, [[310, 0.7, 0.07], [690, 1, 0.08], [1420, 0.6, 0.055], [2650, 0.4, 0.035]], 0.14)); glisse(x, SR, 0, 0.05, 0.6, 150, 95, 0.02); bruit(x, SR, 0, 0.012, 0.4, { f: 2600 }, r); }],
  // atouts
  voile: [0.7, (x, r) => { for (const [t, g] of [[0, 1], [0.12, 0.55], [0.21, 0.4], [0.29, 0.25]]) { bruit(x, SR, t, 0.09, g, { type: 'bas', f: 950, a: 0.008 }, r); glisse(x, SR, t, 0.07, g * 0.7, 135, 70, 0.03); } bruit(x, SR, 0.02, 0.45, 0.5, { f: 700, f1: 1500, a: 0.12, q: 1 }, r); }],
  bond: [0.8, (x, r) => { let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += (150 + 260 * Math.min(1, t / 0.18) + 60 * Math.sin(TAU * 24 * t) * Math.exp(-t * 6)) / SR; x[i] += 0.8 * (Math.sin(TAU * p) + 0.35 * Math.sin(2 * TAU * p) + 0.12 * Math.sin(3 * TAU * p)) * Math.min(1, t / 0.006) * 10 ** (-3 * t / 0.6); } bruit(x, SR, 0, 0.22, 0.9, { type: 'haut', f: 1800, a: 0.004 }, r); glisse(x, SR, 0, 0.12, 0.9, 120, 60, 0.03); }],
  echasse: [0.8, (x, r) => { let p = 0; for (let i = 0; i < 0.42 * SR; i++) { const t = i / SR; p += (170 + 330 * (t / 0.42) ** 0.8) / SR; x[i] += 0.5 * ((p % 1) * 2 - 1) * Math.min(1, t / 0.02) * Math.min(1, (0.42 - t) / 0.03); } filtre(x, SR, 'bande', (t) => 600 + 1300 * Math.min(1, t / 0.42), 1.2); for (const t of [0.14, 0.28, 0.42]) modes(x, SR, t, alt(r, [[520, 0.7, 0.05], [1350, 0.6, 0.05], [2700, 0.4, 0.03]]), t > 0.4 ? 0.9 : 0.4); glisse(x, SR, 0.42, 0.1, 0.5, 130, 80, 0.02); }],
  crampon: [0.8, (x, r) => { for (const [t, g] of [[0, 1], [0.09, 0.8]]) { modes(x, SR, t, tole(r, 9, 2100, 7800, 0.5, 0.16), 0.3 * g); bruit(x, SR, t, 0.12, 0.6 * g, { f: 3600, f1: 6500, q: 1.4, a: 0.02 }, r); } pluie(x, r, 8, 0.12, (t) => modes(x, SR, 0.1 + t, tole(r, 3, 900, 3400, 0.08, 0.04), 0.3)); glisse(x, SR, 0.1, 0.1, 0.6, 140, 80, 0.02); }],
  turbo: [1, (x, r) => { let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += (480 + 2100 * (1 - Math.exp(-t * 4))) / SR; x[i] += 0.28 * (Math.sin(TAU * p) + 0.3 * Math.sin(2.01 * TAU * p)) * Math.min(1, t / 0.08) * 10 ** (-3 * Math.max(0, t - 0.35) / 0.7); } bruit(x, SR, 0, 0.7, 1.3, { type: 'bas', f: 260, f1: 1300, a: 0.09, tenue: 0.12 }, r); glisse(x, SR, 0.03, 0.25, 0.9, 85, 50, 0.05); }],
  decharge: [0.5, (x, r) => { const y = vide(0.45); bruit(y, SR, 0, 0.34, 1, { type: 'haut', f: 2300, a: 0.01 }, r); for (let i = 0; i < y.length; i++) x[i] = y[i] * (0.65 + 0.35 * Math.sin(TAU * 26 * i / SR)); }],
  replie: [0.4, (x, r) => { bruit(x, SR, 0, 0.13, 0.9, { type: 'bas', f: 800, a: 0.02 }, r); modes(x, SR, 0.12, alt(r, [[430, 0.5, 0.06], [1050, 0.4, 0.04]])); }],
  // interface
  clic: [0.1, (x, r) => { modes(x, SR, 0, [[1180, 1, 0.045], [2400, 0.35, 0.025]]); bruit(x, SR, 0, 0.004, 0.3, { f: 3500 }, r); }],
  survol: [0.07, (x) => modes(x, SR, 0, [[1680, 1, 0.035], [3300, 0.15, 0.02]])],
  piece: [0.6, (x, r) => { for (const [t, f] of [[0, 3150], [0.07, 4210]]) modes(x, SR, t, [[f, 1, 0.45], [f * 1.48, 0.5, 0.3], [f * 2.1, 0.25, 0.15]]); }],
  // coups d'ambiance
  presse: [1.9, (x, r) => { bruit(x, SR, 0, 0.24, 0.32, { type: 'haut', f: 2400, a: 0.12 }, r); const y = vide(1.6); glisse(y, SR, 0, 0.55, 1.6, 92, 42, 0.05); modes(y, SR, 0, tole(r, 14, 120, 2600, 0.9, 0.12), 0.55); bruit(y, SR, 0, 0.1, 1.2, { type: 'bas', f: 900 }, r); for (let i = 0; i < y.length; i++) x[Math.round(0.24 * SR) + i] += y[i] || 0; }],
  geyser: [2.8, (x, r) => { bruit(x, SR, 0, 1.4, 1, { type: 'haut', f: 1500, a: 0.35, tenue: 0.7 }, r); bruit(x, SR, 0, 1.2, 1.3, { type: 'bas', f: 210, f1: 480, a: 0.25, tenue: 0.6 }, r); pluie(x, r, 26, 1.3, (t) => bulle(x, r, 0.9 + t, r.entre(500, 1700), 0.16 * r(), 0.05)); }],
  tronc: [1.3, (x, r) => { bruit(x, SR, 0, 0.3, 0.3, { f: 520, f1: 260, q: 4, a: 0.1 }, r); for (const [t, g] of [[0.16, 1], [0.43, 0.7], [0.62, 0.5], [0.76, 0.3]]) { const y = vide(0.3); CHOCS.bois(y, r); for (let i = 0; i < y.length; i++) x[Math.round(t * SR) + i] += y[i] * g; glisse(x, SR, t, 0.14, g * 0.6, 100, 62, 0.02); } }],
  eboulis: [2, (x, r) => { bruit(x, SR, 0, 1.3, 0.8, { type: 'bas', f: 240, a: 0.15 }, r); pluie(x, r, 13, 1.2, (t) => { const y = vide(0.35), g = 0.3 + 0.7 * r(), i0 = Math.round(t * SR); CHOCS.roche(y, r); for (let i = 0; i < y.length; i++) x[i0 + i] += y[i] * g; }); }],
  craquement: [1.8, (x, r) => { bruit(x, SR, 0, 0.03, 1.3, { type: 'haut', f: 1500, a: 0.0006 }, r); glisse(x, SR, 0, 0.5, 0.9, 88, 40, 0.06); for (const [t0, g] of [[0.01, 0.55], [0.2 + 0.1 * r(), 0.25]]) { let p = 0; for (let i = 0, k = Math.round(t0 * SR); k < x.length; i++, k++) { const t = i / SR; p += (260 + 0.9 / (t + 0.018) ** 2) / SR; x[k] += g * Math.sin(TAU * p) * 10 ** (-3 * t / 0.6); } } pluie(x, r, 10, 0.7, (t) => modes(x, SR, t, tole(r, 2, 1800, 7000, 0.05, 0.02), 0.25 * r())); }],
  vague: [4.4, (x, r) => { const y = Float32Array.from(x, () => r() * 2 - 1), z = Float32Array.from(y); filtre(y, SR, 'bas', (t) => 260 + 3300 * Math.exp(-(((t - 1.35) / 0.75) ** 2)) + 700 * Math.min(1, t / 1.3), 0.6); filtre(z, SR, 'haut', 3000, 0.7); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = y[i] * (t < 1.25 ? (t / 1.25) ** 2 : 10 ** (-2.4 * (t - 1.25) / 3)) + 0.12 * z[i] * Math.min(1, t / 1.6) ** 3 * 10 ** (-3 * Math.max(0, t - 1.6) / 2.6); } glisse(x, SR, 1.15, 0.5, 0.35, 95, 45, 0.08); }],
  alarme: [1.25, (x, r) => { for (const [t0, f] of [[0, 392], [0.56, 311]]) { let p = 0; for (let i = 0, k = Math.round(t0 * SR); i < 0.54 * SR; i++, k++) { const t = i / SR, e = Math.min(1, t / 0.03) * Math.min(1, (0.54 - t) / 0.06); p += f * (1 - 0.04 * Math.exp(-t / 0.05)) / SR; let s = 0; for (let h = 1; h <= 9; h++) s += Math.sin(TAU * p * h) / h ** 0.8 / (1 + (h * f / 1500) ** 4); x[k] += e * s * 0.5; } } bruit(x, SR, 0, 0.9, 0.04, { f: 1800 }, r); }],
  oiseau: [0.9, (x, r) => { const n = 2 + Math.floor(r() * 4), f0 = r.entre(2300, 4300), pas = r.entre(0.09, 0.16); for (let k = 0; k < n; k++) { const a = f0 * r.entre(0.85, 1.25), b = a * r.entre(0.7, 1.35), m = r.entre(18, 42), pr = r() < 0.4 ? r.entre(80, 260) : 0; let p = 0; const d = r.entre(0.05, 0.11), i0 = Math.round(k * pas * SR); for (let i = 0; i < d * SR && i0 + i < x.length; i++) { const u = i / SR / d; p += (a + (b - a) * u + pr * Math.sin(TAU * m * u * d)) / SR; x[i0 + i] += Math.sin(TAU * p) * Math.sin(Math.PI * u) ** 1.4; } } }],
};

/* ---------- boucles de bruit : roulement, dérapage, vent, ambiances ---------- */
const onde = (N, r, n, bas = 0) => { const L = Array.from({ length: n }, (_, k) => [k + 1, r() * TAU, r()]), s = L.reduce((a, l) => a + l[2], 0); return (i) => bas + (1 - bas) * (0.5 + 0.5 * L.reduce((a, [k, p, g]) => a + g * Math.cos(TAU * k * i / N + p), 0) / s); };
const module_ = (x, f) => { for (let i = 0; i < x.length; i++) x[i] *= f(i); return x; };
const grains = (x, sr, r, n, d, f0, f1, q, g) => { for (let k = 0; k < n; k++) { const y = vide(d * (0.5 + r()) * 1.3, sr); bruit(y, sr, 0, y.length / sr / 1.3, g * (0.2 + 0.8 * r() ** 2), { f: f0 * (f1 / f0) ** r(), q, a: 0.0008 }, r); replie(x, y, Math.floor(r() * x.length)); } return x; };
const mele = (x, y, g) => { for (let i = 0; i < x.length; i++) x[i] += y[i] * g; return x; };
const bruitS = (r, m, N = N22, sr = SRB) => norme(spectre(N, sr, m, r), sr, 0.15);
const B = (f, c, q) => 1 / Math.sqrt(1 + (q * (f / c - c / f)) ** 2);
const BOUCLES = {
  'roule-terre': (r) => grains(bruitS(r, (f) => 1 / (1 + (f / 230) ** 1.5)), SRB, r, 520, 0.006, 700, 4200, 1.2, 0.5),
  'roule-gravier': (r) => grains(bruitS(r, (f) => 0.6 / (1 + (f / 260) ** 1.4)), SRB, r, 900, 0.005, 1100, 5600, 1.3, 0.75),
  'roule-sable': (r) => module_(bruitS(r, (f) => 0.6 / (1 + (f / 180) ** 2) + 0.4 * B(f, 2600, 0.7)), onde(N22, r, 24, 0.75)),
  'roule-neige': (r) => grains(bruitS(r, (f) => 1 / (1 + (f / 320) ** 1.8)), SRB, r, 420, 0.014, 500, 1900, 1.1, 0.6),
  'roule-glace': (r) => mele(bruitS(r, (f) => 0.25 / (1 + (f / 200) ** 2) + 0.35 * B(f, 4200, 0.9)), norme(nappe(N22, SRB, 1520, [[1, 1], [1.37, 0.7], [1.83, 0.5], [2.6, 0.3]], 60, r), SRB, 0.05), 1),
  'roule-bois': (r) => { const x = bruitS(r, (f) => B(f, 130, 1.2) + 0.12 * B(f, 700, 1)); for (let k = 0; k < 26; k++) { const y = vide(0.14, SRB); modes(y, SRB, 0, alt(r, [[150, 1, 0.08], [370, 0.7, 0.06], [720, 0.35, 0.04]], 0.14), 0.5 + 0.3 * r()); replie(x, y, Math.round((k + 0.08 * r()) * N22 / 26)); } return x; },
  'roule-metal': (r) => { const x = bruitS(r, (f) => 0.5 * B(f, 160, 1.4) + 0.3 * B(f, 1900, 1.2)); for (let k = 0; k < 90; k++) { const y = vide(0.12, SRB); modes(y, SRB, 0, alt(r, [[420, 0.6, 0.05], [1130, 0.6, 0.06], [2350, 0.35, 0.04]], 0.03), 0.35 + 0.2 * r()); replie(x, y, Math.round(k * N22 / 90)); } return x; },
  'roule-eau': (r) => module_(bruitS(r, (f) => 0.5 * B(f, 500, 0.8) + 0.5 * B(f, 3000, 0.7)), onde(N22, r, 40, 0.5)),
  'roule-herbe': (r) => module_(bruitS(r, (f) => 1 / (1 + (f / 210) ** 1.7) + 0.08 * B(f, 3000, 0.8)), onde(N22, r, 18, 0.7)),
  'patine-terre': (r) => module_(grains(bruitS(r, (f) => 0.5 * B(f, 420, 0.8) + 0.5 * B(f, 1800, 0.8)), SRB, r, 1300, 0.006, 900, 6000, 1.2, 0.8), (i) => 0.75 + 0.25 * Math.sin(TAU * 62 * i / N22)),
  'patine-neige': (r) => module_(grains(bruitS(r, (f) => B(f, 900, 0.7)), SRB, r, 700, 0.012, 600, 2600, 1, 0.6), (i) => 0.75 + 0.25 * Math.sin(TAU * 55 * i / N22)),
  'patine-glace': (r) => module_(mele(bruitS(r, (f) => B(f, 3600, 1.1) + 0.2 * B(f, 300, 1)), norme(nappe(N22, SRB, 1880, [[1, 1], [1.5, 0.3], [2.02, 0.5]], 34, r), SRB, 0.1), 1), (i) => 0.7 + 0.3 * Math.sin(TAU * 96 * i / N22)),
  'patine-dur': (r) => mele(bruitS(r, (f) => 0.35 * B(f, 1500, 0.8)), norme(nappe(N22, SRB, 655, [[1, 1], [2, 0.6], [3, 0.45], [4, 0.2], [1.06, 0.4], [2.13, 0.3]], 26, r), SRB, 0.14), 1),
  frotte: (r) => grains(bruitS(r, (f) => B(f, 1700, 1.2) + 0.3 * B(f, 420, 1.5)), SRB, r, 380, 0.01, 900, 3800, 3, 0.7),
  grince: (r) => { const x = new Float32Array(N22); for (let i = 0; i < N22;) { const a = 0.35 + 0.65 * r() ** 2, n = 3 + Math.floor(r() * 9), pas = r.entre(0.014, 0.034) * SRB; for (let k = 0; k < n && i < N22; k++) { const y = vide(0.05, SRB), g = a * Math.sin(Math.PI * (k + 0.5) / n); modes(y, SRB, 0, alt(r, [[420, 0.6, 0.035], [770, 1, 0.035], [1240, 0.8, 0.028], [2150, 0.35, 0.018]], 0.05), g); replie(x, y, Math.round(i)); i += pas * (0.9 + 0.2 * r()) * (1 - 0.4 * k / n); } i += r.entre(0.03, 0.2) * SRB; } return x; },
  flamme: (r) => module_(bruitS(r, (f) => 1 / (1 + (f / 420) ** 1.3)), onde(N22, r, 60, 0.45)),
  toile: (r) => module_(bruitS(r, (f) => 1 / (1 + (f / 700) ** 1.5)), (i) => 0.35 + 0.65 * Math.abs(Math.sin(Math.PI * 34 * i / N22 + 1.1 * Math.sin(TAU * 3 * i / N22))) ** 2),
  vent: (r) => module_(bruitS(r, (f) => 1 / (1 + (f / 260) ** 1.4) + 0.35 * B(f, 520, 2.5), 131072), onde(131072, r, 9, 0.55)),
  // ambiances de map
  'amb-vent': (r) => { const N = 131072, a = module_(bruitS(r, (f) => B(f, 340, 1.4) + 0.3 / (1 + (f / 150) ** 2), N), onde(N, r, 5, 0.25)), b = module_(bruitS(r, (f) => B(f, 860, 3.2), N), onde(N, r, 7, 0)); return mele(a, b, 0.55); },
  'amb-eau': (r) => { const N = 131072, x = module_(bruitS(r, (f) => 0.8 * B(f, 620, 0.7) + 0.5 * B(f, 2800, 0.7), N), onde(N, r, 30, 0.6)); for (let k = 0; k < 150; k++) { const y = vide(0.09, SRB); glisse(y, SRB, 0, 0.05, 0.12 * r(), r.entre(420, 1500), r.entre(900, 2600), 0.05, { a: 0.004, forme: 'geo' }); replie(x, y, Math.floor(r() * N)); } return x; },
  'amb-lave': (r) => { const N = 131072, x = module_(bruitS(r, (f) => 1 / (1 + (f / 85) ** 2.2) + 0.03 * B(f, 900, 0.8), N), onde(N, r, 8, 0.5)); for (let k = 0; k < 16; k++) { const y = vide(0.4, SRB), f = r.entre(62, 140); glisse(y, SRB, 0, 0.26, 0.4 + 0.4 * r(), f, f * 1.7, 0.2, { a: 0.02, forme: 'geo' }); bruit(y, SRB, 0.12, 0.08, 0.35 * r(), { type: 'bas', f: 700 }, r); replie(x, y, Math.floor(r() * N)); } return grains(x, SRB, r, 160, 0.005, 1200, 5200, 1.5, 0.35); },
  'amb-convoyeur': (r) => { const x = mele(bruitS(r, (f) => 0.6 * B(f, 210, 1.2) + 0.25 * B(f, 1500, 0.9)), norme(nappe(N22, SRB, 49.8, [[1, 0.6], [2, 1], [3, 0.4], [4, 0.6], [6, 0.35], [8, 0.2]], 4, r), SRB, 0.1), 1); for (let k = 0; k < 15; k++) { const y = vide(0.16, SRB), g = k % 5 ? 0.35 : 0.7; modes(y, SRB, 0, alt(r, [[260, 0.8, 0.08], [610, 0.7, 0.07], [1480, 0.4, 0.05]], 0.04), g); replie(x, y, Math.round(k * N22 / 15)); } return x; },
  'amb-glace': (r) => { const N = 131072, x = module_(bruitS(r, (f) => 0.7 * B(f, 1150, 2) + 0.35 * B(f, 420, 1.2) + 0.15 * B(f, 5200, 1), N), onde(N, r, 6, 0.2)); for (let k = 0; k < 12; k++) { const y = vide(0.8, SRB); modes(y, SRB, 0, tole(r, 3, 1900, 6400, 0.7, 0.2), 0.12 * r()); replie(x, y, Math.floor(r() * N)); } return x; },
  'amb-foret': (r) => { const N = 131072; return module_(bruitS(r, (f) => 0.5 * B(f, 420, 0.9) + 0.5 * B(f, 3300, 0.8), N), onde(N, r, 6, 0.3)); },
  'amb-avalanche': (r) => { const N = 131072, x = module_(bruitS(r, (f) => 1 / (1 + (f / 120) ** 1.5) + 0.05 * B(f, 1500, 0.7), N), onde(N, r, 26, 0.55)); for (let k = 0; k < 46; k++) { const y = vide(0.25, SRB); glisse(y, SRB, 0, 0.18, 0.5 * r(), r.entre(80, 130), r.entre(42, 60), 0.04); replie(x, y, Math.floor(r() * N)); } return x; },
};

const ESPACES = { // réverbérations par lieu
  meleze: { d: 1.5, aigu: 0.45, echos: [[0.17, 0.35], [0.31, 0.2]] }, marees: { d: 1.1, aigu: 0.5, echos: [[0.09, 0.25]] }, carriere: { d: 1.8, aigu: 0.55, echos: [[0.13, 0.6], [0.24, 0.4], [0.39, 0.25]] },
  seracs: { d: 2.4, aigu: 0.85, echos: [[0.07, 0.4], [0.19, 0.3]] }, chaudiere: { d: 2.1, aigu: 0.2, echos: [[0.05, 0.4], [0.11, 0.3]] }, orgues: { d: 1.9, aigu: 0.5, echos: [[0.15, 0.55], [0.29, 0.35], [0.46, 0.2]] }, lanternes: { d: 1.3, aigu: 0.35, echos: [[0.08, 0.25]] }, horloge: { d: 2.2, aigu: 0.6, echos: [[0.1, 0.4], [0.21, 0.25]] }, menu: { d: 1.9, aigu: 0.5, echos: [[0.03, 0.2]] },
};
const DUREE_FONDU = 0.03;
/** Calcule un son d'après sa clé, par exemple 'guitare:57', 'power:45', 'nappe:super:60', 'perc:taiko:1', 'choc:bois:2', 'fx:porte', 'boucle:vent', 'moteur:{json}', 'espace:seracs:48000'. */
export function fabrique(cle) {
  const i = cle.indexOf(':'), fam = i < 0 ? cle : cle.slice(0, i), a = i < 0 ? '' : cle.slice(i + 1), r = alea(graineDe(cle));
  if (fam === 'moteur') return boucleMoteur(JSON.parse(a));
  if (fam === 'turbine') return boucleTurbine(+a || 1);
  if (fam === 'espace') { const [n, sr, court] = a.split(':'), e = ESPACES[n] || ESPACES.menu; return { x: espace(+sr, court ? { ...e, d: e.d * 0.55 } : e), sr: +sr }; }
  if (fam === 'nappe') { const [n, m] = a.split(':'); return nappes(n, +m, r); }
  if (PINCES[fam]) return pince(fam, +a, r);
  if (ACCORDS[fam]) return accord(fam, a, r);
  if (TENUS[fam]) { const o = soutenu(+a, TENUS[fam], r); norme(o.x, SRB); return { ...o, sr: SRB }; }
  if (fam === 'boucle') return { x: norme(BOUCLES[a](r), SRB, 0.14), sr: SRB, boucle: [0, BOUCLES[a].d || 0] };
  const [n] = a.split(':'), [d, f] = fam === 'perc' ? PERC[n] : fam === 'choc' ? [0.5, CHOCS[n]] : EFFETS[n], x = vide(d); f(x, r); let m = 0; norme(fin(x, SR, DUREE_FONDU), SR); for (const v of x) m = Math.max(m, Math.abs(v)); if (m > 1.1) for (let k = 0; k < x.length; k++) x[k] *= 1.1 / m;
  return { x, sr: SR };
}
export const NOMS = { pinces: Object.keys(PINCES), tenus: Object.keys(TENUS), accords: Object.keys(ACCORDS), nappes: Object.keys(NAPPES), perc: Object.keys(PERC), chocs: Object.keys(CHOCS), effets: Object.keys(EFFETS), boucles: Object.keys(BOUCLES) };
export const estTenu = (nom) => !!TENUS[nom];

/** Magasin de sons : prépare en tâche de fond, rend l'AudioBuffer quand il est prêt (null sinon, et le demande). */
export class Banque {
  constructor(ctx, { direct = false } = {}) { this.ctx = ctx; this.direct = direct; this.sons = new Map(); this.file = []; this.vus = new Set(); this.presses = new Set(); this.attentes = []; this.ouvrier = null; this.occupe = 0; if (!direct) this.embauche(); }
  embauche() {
    try {
      const code = globalThis.__ATELIER, o = code ? new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))) : new Worker(new URL('./atelier.js', import.meta.url), { type: 'module' }), repli = () => { if (this.ouvrier !== o) return; this.ouvrier = null; this.occupe = 0; o.terminate(); if (this.encours) this.file.unshift(...this.encours); this.encours = null; this.pousse(); };
      this.ouvrier = o; o.onmessage = ({ data }) => { this.vivant = true; this.range(data.cle, data.son); this.encours = this.encours?.filter((c) => c !== data.cle); this.occupe--; this.pousse(); }; o.onerror = repli; setTimeout(() => { if (!this.vivant) repli(); }, 4000);
    } catch { this.ouvrier = null; }
  }
  /** Demande des sons ; renvoie une promesse tenue quand tous sont prêts. urgent = en tête de file. */
  prepare(cles, urgent = false) {
    const N = [...new Set(cles)].filter((c) => !this.sons.has(c)), neufs = N.filter((c) => !this.vus.has(c)); for (const c of neufs) this.vus.add(c); if (this.direct) { for (const c of neufs) this.range(c, this.calcule(c)); return Promise.resolve(); }
    if (urgent) { this.file = this.file.filter((c) => !N.includes(c)); this.file.unshift(...N.filter((c) => !this.encours?.includes(c))); } else this.file.push(...neufs); this.pousse(); return N.length ? new Promise((ok) => this.attentes.push({ r: new Set(N), ok })) : Promise.resolve();
  }
  calcule(c) { try { return fabrique(c); } catch (e) { console.warn('son', c, e); return null; } }
  pousse() {
    if (!this.file.length) return;
    if (this.ouvrier) { while (this.occupe < 2 && this.file.length) { const c = this.file.shift(); (this.encours ||= []).push(c); this.occupe++; this.ouvrier.postMessage(c); } return; }
    if (this.tour) return; const suite = () => { this.tour = 0; const c = this.file.shift(); if (c) this.range(c, this.calcule(c)); this.pousse(); }; this.tour = globalThis.requestIdleCallback ? requestIdleCallback(suite, { timeout: 120 }) : setTimeout(suite, 12);
  }
  range(cle, son) {
    let b = null; if (son) { const X = Array.isArray(son.x) ? son.x : [son.x]; try { b = this.ctx.createBuffer(X.length, X[0].length, son.sr); X.forEach((x, i) => (b.copyToChannel ? b.copyToChannel(x, i) : b.getChannelData(i).set(x))); b.base = son.base; b.debut = son.boucle?.[0] || 0; b.fin = son.boucle?.[1] || b.duration; } catch (e) { console.warn('son', cle, e); b = null; } }
    this.sons.set(cle, b); this.attentes = this.attentes.filter((a) => { a.r.delete(cle); if (a.r.size) return true; a.ok(); return false; });
  }
  prends(cle) { const b = this.sons.get(cle); if (b !== undefined) return b; if (!this.vus.has(cle)) this.prepare([cle], true); else if (!this.presses.has(cle) && this.file.includes(cle)) { this.presses.add(cle); this.file = [cle, ...this.file.filter((c) => c !== cle)]; } return this.sons.get(cle) || null; }
  /** Rend la mémoire des sons qui ne servent plus. garde : (cle) => bool */
  oublie(garde) { for (const c of [...this.sons.keys()]) if (!garde(c)) { this.sons.delete(c); this.vus.delete(c); this.presses.delete(c); } }
  ferme() { this.ouvrier?.terminate(); this.ouvrier = null; this.file = []; }
}
