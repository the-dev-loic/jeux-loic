// La partition : rock rapide et hardstyle, de 150 à 160 à la noire. Le gros kick arrive dès la cinquième seconde et revient sans arrêt.
// Un thème original de huit mesures, « la grimpe » : ça monte, ça glisse, ça remonte plus haut, ça bascule au col.
// Il est écrit en degrés (0 = tonique, 7 = octave) : chaque col lui donne son mode, son mètre, ses accords et sa couleur.
import { clamp } from './synthese.js';

// notes : [croche de départ, durée en croches, degré], une ligne par mesure ; les temps forts arrivent souvent une double croche en avance
export const THEME = {
  8: [[[0, 3, 0], [3, 0.5, 1], [3.5, 1.5, 3], [5, 3, 2]], [[0, 1.5, 0], [1.5, 6, -3]], [[0, 3, 0], [3, 0.5, 1], [3.5, 2.5, 3], [6, 2, 4]], [[0, 1.5, 5], [1.5, 2, 3], [3.5, 4, 4]],
    [[0, 3, 4], [3, 0.5, 5], [3.5, 2.5, 7], [6, 2, 6]], [[0, 1.5, 4], [1.5, 2, 2], [3.5, 4, 3]], [[0, 1.5, 5], [1.5, 1, 4], [2.5, 1, 3], [3.5, 2.5, 1], [6, 2, 2]], [[0, 7, 0]]],
};
// cellules rythmiques des couplets (deux mesures)
const CELLULES = { 8: [[[1.5, 1.5, 1, 1.5, 2.5], [1.5, 2.5, 4]], [[3, 0.5, 2.5, 2], [2, 6]], [[1.5, 1.5, 3, 2], [3.5, 4.5]], [[1, 1, 1.5, 2.5, 2], [1.5, 1.5, 5]], [[2, 1.5, 2.5, 2], [1.5, 6.5]]] };
const ARC = [0.76, 0.66, 0.8, 0.84, 1, 0.86, 0.9, 0.74];     // nuance de la phrase

/** Reprise ornée : broderies sur les tenues, levées, notes redoublées. */
export function orne(theme, n, r) {
  return theme.map((M, i) => { const S = []; for (const [t, l, d] of M) { if (l >= n / 2 && i < 7 && r() < 0.65) { const b = t + l - 2; S.push([t, l - 2, d], [b, 0.5, d + 1], [b + 0.5, 0.5, d], [b + 1, 1, d - 1 + (r() < 0.5 ? 2 : 0)]); } else if (l === 2 && r() < 0.28) S.push([t, 1, d + (r() < 0.5 ? 1 : -1)], [t + 1, 1, d]); else { if (t >= 2 && r() < 0.16) S.push([t - 0.5, 0.5, d - 1]); S.push([t, l, d]); } } return S; });
}
/** Couplet inventé : une idée, sa marche, un sommet, une cadence. sons(i, t) → degrés de l'accord entendu à la croche t de la mesure i. */
export function developpe(n, r, sons) {
  const L = CELLULES[n], a = r.dans(L), b = r.dans(L), trait = (monte) => Array.from({ length: 8 }, () => (r() < 0.7 ? (r() < monte ? 1 : -1) : (r() < monte ? 1 : -1) * (2 + Math.floor(r() * 2)))), cA = trait(0.62), cB = trait(0.36), sol = (d, i, t) => { const S = sons(i, t).flatMap((x) => [x - 7, x, x + 7, x + 14]); return S.reduce((p, x) => (Math.abs(x - d) < Math.abs(p - d) ? x : p), 99); }, out = [];
  let d0 = 2 + Math.floor(r() * 3); [[a, cA, 0], [a, cA, 1], [b, cA, 3], [b, cB, 2]].forEach(([cel, trace, haut], u) => { let d = clamp(d0 + haut, -1, 7), k = 0; for (let q = 0; q < 2; q++) { const i = u * 2 + q, M = []; let t = 0; for (const l of cel[q]) { if (k) d += trace[(k - 1) % 8]; if (d > 8) d -= 3; if (d < -3) d += 3; const pose = t + Math.min(l / 2, 1); if (t % (n / 2) === 0 || l >= 2.5) d = sol(d, i, pose); if (u === 3 && q === 1 && t + l >= n) d = sol(4, i, pose); M.push([t, l, d]); t += l; k++; } out.push(M); } });
  return out;
}

/* ---------- gestes d'arrangement : (m, j) → notes. m = mesure en cours, j(t, durée, midi, nuance, options), j.p(motif de percussion) ---------- */
const PALIERS = [0.3, 0.5];
/** Joue la version qui va avec l'allure (doux, plein, lancé), puis celles de la montée et du drop quand l'étage hardstyle s'ouvre. fin = relance de la huitième mesure ; null = se tait. */
export const selon = ({ doux = null, plein = doux, lance = plein, monte = null, drop = lance, fin = null }) => (m, j) => { const f = m.dur === 2 ? drop : m.dur ? monte : m.calme ? plein : m.I < PALIERS[0] ? doux : fin && m.i % 8 === 7 ? fin : m.I < PALIERS[1] ? plein : lance; f?.(m, j); };
export const ensemble = (...G) => (m, j) => { for (const g of G) g(m, j); };
/** Fondamentale de l'accord d, dans l'octave qui finit à `haut`. */
export const racine = (m, d, haut) => { let x = m.grave(d); while (x > haut) x -= 12; while (x <= haut - 12) x += 12; return x; };
/** Lit un motif, un signe par double croche ('.' prolonge, '_' coupe). jeu(m, t, signe) → [midi(s), nuance, options]. Un accord qui change en route est toujours rejoué. */
export const motif = (L, jeu) => (m, j) => {
  const M = Array.isArray(L) ? L[(m.i % 8) % L.length] : L, N = m.n * 2; let av = null;
  for (let k = 0; k < N; k++) { let c = M[k % M.length]; if (c === '.' && av && m.acc.some((a) => a.t && a.t * 2 === k)) c = av; if (c === '.' || c === '_') continue; let q = k + 1; while (q < N && M[q % M.length] === '.' && !m.acc.some((a) => a.t * 2 === q)) q++; av = c; const [x, v, o] = jeu(m, k / 2, c), h = 0.92 + 0.16 * m.r(); for (const n of [].concat(x)) j(k / 2, (q - k) / 2, n, v * h, o); }
};
/** Guitares saturées. P accord de puissance tenu ; C, c étouffé. */
const riff = (L) => motif(L, (m, t, c) => [racine(m, m.accordA(t), 49), c === 'c' ? 0.6 : 0.95, { i: c === 'P' ? 'power' : 'chug', fin: 0.14 }]);
/** Basse. R, r fondamentale ; o octave ; 5 quinte ; > note de passage vers l'accord suivant. */
const basse = (L) => motif(L, (m, t, c) => {
  const d = m.accordA(t), x = racine(m, d, 43), y = racine(m, m.suiv, 43); if (c !== '>') return [c === 'o' ? x + 12 : c === '5' ? x + 7 : x, c === 'R' ? 1 : 0.74, { fin: 0.07 }];
  let n = m.no(m.suiv + (x > y || (x === y && m.i % 2) ? 1 : -1), -2); while (n - y > 6) n -= 12; while (y - n > 6) n += 12; return [n, 0.7, { fin: 0.07 }];
});
/** Étage hardstyle : un kick par temps, accordé sur la fondamentale, et la basse à contretemps. */
export const kick = (L) => motif(L, (m, t, c) => [racine(m, m.accordA(t), 39), c === 'K' ? 1 : 0.8]);
/** Accords hachés entre les kicks : c'est ce qui fait pomper. */
export const hache = (centre, v = 0.7) => (m, j) => { for (let t = 1; t < m.n; t += 2) for (const n of m.pose(m.accordA(t), centre)) j(t, 0.8, n, v, { vif: 0.012, fin: 0.07 }); };
/** Le chant, une note à la fois. coupe : les tenues sont hachées en 3-3-2, comme un lead de hardstyle. voix = harmonisé (-2 : à la tierce dessous) ; echo : [retard en croches, niveau]. */
export const chante = ({ oct = 0, lie = 0.96, dans = 'A A2 B', voix = 0, v = 1, echo = null, coupe = false, o } = {}) => (m, j) => {
  if (!dans.split(' ').includes(m.sec)) return;
  m.chant.forEach(([t, l, d], k) => { let x = d; if (voix) { const S = m.sons(m.accordA(t + Math.min(l / 2, 1))).flatMap((y) => [y - 7, y, y + 7]); x = S.filter((y) => y <= d - 2 && y >= d - 5).sort((p, q) => Math.abs(p - d - voix) - Math.abs(q - d - voix))[0] ?? d - 2; } const L = Math.min(l, (m.chant[k + 1]?.[0] ?? 99) - t) * lie, g = v * ARC[m.i % 8] * (t ? 0.93 : 1) * (0.95 + 0.1 * m.r()) * (m.calme ? 0.95 : 0.85 + 0.25 * m.I); if (!coupe || l < 1.5) j(t, L, m.no(x, oct), g, o); else for (let q = 0, k = 0; q < L - 0.2; k++) { const e = Math.min([1.5, 1.5, 1][k % 3], L - q); j(t + q, e * 0.86, m.no(x, oct), g * (k ? 0.9 : 1), o); q += e; } if (echo && l >= 1) j(t + echo[0], L * 0.8, m.no(x, oct), g * echo[1], o); });
};
/** Arpège : dessin = rangs dans l'accord (chaîne, '.' = silence), un signe tous les `pas` croches. Les cordes sont étouffées quand l'accord change. */
export const arpege = (dessins, { oct = 0, pas = 1, lie = 1.4, chance = 1, acc = 4 } = {}) => (m, j) => { const D = dessins[(m.i + (m.i > 3 ? 1 : 0)) % dessins.length]; for (let k = 0; k * pas < m.n; k++) { const c = D[k % D.length]; if (c === '.' || m.r() > chance) continue; const t = k * pas, S = m.sons(m.accordA(t)), q = +c, fin = m.acc.find((a) => a.t + a.l > t + 0.01); j(t, Math.min(pas * lie, fin.t + fin.l - t + 0.1), m.no(S[q % S.length] + 7 * Math.floor(q / S.length), oct), (t % (m.n === 6 ? 3 : acc) === 0 ? 0.95 : 0.66) * (0.9 + 0.2 * m.r()), { fin: 0.25 }); } };
/** Percussions : { nom: motif | [motifs] }, motif en doubles croches. X fort, x normal, o doux, ',' effleuré, ? parfois. */
export const bat = (P, { vite = 1 } = {}) => (m, j) => { for (const [nom, mo] of Object.entries(P)) { const L = Array.isArray(mo) ? mo : [mo], s = L[(m.i % 8) % L.length]; for (let k = 0; k < m.n * 2; k++) { const c = s[k % s.length], g = c === 'X' ? 1 : c === 'x' ? 0.7 : c === 'o' ? 0.42 : c === ',' ? 0.22 : c === '?' && m.r() < 0.35 ? 0.4 : 0; if (g) j.p(k / 2, nom, g * (0.9 + 0.2 * m.r()), vite * (0.985 + 0.03 * m.r())); } } };
const ostinato = (L, { oct = 0, pas = 0.5, lie = 0.8, degres = [0, 4, 7] } = {}) => (m, j) => { for (let k = 0; k * pas < m.n; k++) { const c = L[k % L.length]; if (c === '.') continue; const t = k * pas; j(t, pas * lie, m.no(degres[+c], oct), (t % 2 === 0 ? 0.95 : 0.66) * (0.88 + 0.24 * m.r()), { vif: 0.012, fin: 0.09 }); } };
/** Relance de fin de phrase : caisse claire puis toms, de l'aigu au grave, sur la dernière moitié de la mesure. */
const relance = (m, j) => { const N = m.n, L = [['claire', 1], ['claire', 1], ['tom', 1.35], ['tom', 1.35], ['tom', 1.1], ['tom', 1.1], ['tom', 0.88], ['tom', 0.88]].slice(-N); L.forEach(([nom, vite], k) => j.p(N / 2 + k / 2, nom, 0.6 + 0.4 * ((k + 1) / L.length) - (k % 2 ? 0.14 : 0), vite)); };
/** Avancée dans la montée, de 0 à 1 (elle dure deux mesures ; m.montee : laquelle). */
const pente = (m, t) => (m.montee * m.n + t) / (2 * m.n);
/** Roulement de la montée : de plus en plus serré, de plus en plus fort, et un silence juste avant le drop. */
export const roulement = (m, j) => { for (let t = 0; t < m.n - (m.montee ? 0.5 : 0);) { const x = pente(m, t); j.p(t, 'claire', 0.3 + 0.65 * x * x); t += x < 0.5 ? 1 : x < 0.75 ? 0.5 : 0.25; } };
/** Même accélération au synthé, sur la dominante : la tension avant le drop. */
export const grimpe = (m, j) => { for (let t = 0; t < m.n - (m.montee ? 0.5 : 0); t += 0.5) for (const d of [4, 8]) j(t, 0.36, m.no(d, m.montee), 0.2 + 0.65 * pente(m, t) ** 2, { vif: 0.008, fin: 0.05 }); };
/** Son qui enfle (crete : seconde où il culmine) pour éclater pile sur le drop. */
export const enfle = (cle, crete, g = 0.8, vite = 1) => (m, j) => { const t = (2 - m.montee) * m.n - crete / vite / m.c; if (t >= 0 && t < m.n) j.p(t, cle, g, vite); };
export const eclat = (m, j) => { if (m.dur !== 1 && (m.neuf || m.i % 8 === 0 || (m.dur && m.i % 4 === 0))) j.p(0, 'crash', m.dur ? 1 : 0.75); };

/* ---------- le groupe ---------- */
const COUP = '....X.......X...';
const KICKS = ['K...K...K...K...', 'K...K...K...K.k.', 'K...K...K...K...', 'K...K...K.k.K.k.'];
const bande = {
  basse: { i: 'basse', g: 0.172, mou: 0.02, joue: selon({ doux: basse(['R.r.R.r.R.r.R.>.', 'R.r.o.r.R.r.o.>.']), lance: basse(['R.rrR.rrR.rrR.>.', 'R.rrR.rro.rrR.>.']), monte: basse('R.r.'), drop: null }) },
  caisse: { g: 0.336, mou: 0.03, joue: selon({ doux: bat({ caisse: ['X...x...X.X.x...', 'X...x..xX.X.x.x.'] }), lance: bat({ caisse: ['X.xxX.x.X.xxX.x.', 'X.xxX.x.X.xxXxxx'] }), fin: bat({ caisse: 'X...X...X.X.X.X.' }), drop: null }) },
  claire: { g: 0.388, pan: 0.04, mou: 0.14, joue: selon({ doux: bat({ claire: [COUP, '....X..,....X..,'], claque: COUP }), fin: ensemble(bat({ claire: '....X...........' }), relance), monte: roulement, drop: bat({ claire: COUP, claque: COUP }) }) },
  cymbales: { g: 0.156, pan: 0.2, mou: 0.08, joue: ensemble(eclat, selon({ doux: bat({ charley: 'x.o.', ouvert: '..o.' }), lance: bat({ charley: 'xoxo', ouvert: '..x.', tambourin: COUP }), drop: bat({ charley: 'o,o,', ouvert: '..X.' }) })) },
  sature: { i: 'power', pompe: 1, g: 0.228, mou: 0.06, joue: selon({ doux: riff(['C.c.C.c.C.c.C.cc', 'C.c.C.c.C.c.P...']), lance: riff(['C.ccC.ccC.ccC.cc', 'C.ccC.ccP...P...']), monte: riff('C.c.'), drop: riff('P.......') }) },
  chant: { i: 'solo', g: 0.4, pan: -0.05, mou: 0.2, joue: chante({ echo: [1.5, 0.16] }) },
  tierce: { i: 'solo', pompe: 1, g: 0.226, pan: 0.36, mou: 0.2, joue: selon({ doux: chante({ dans: 'A A2', voix: -2 }) }) },
  // l'étage hardstyle
  dur: { i: 'dur', g: 0.383, mou: 0.01, joue: selon({ drop: kick(KICKS) }) },
  rebond: { i: 'rebond', g: 0.299, mou: 0.01, joue: selon({ drop: kick('__K.') }) },
  super: { i: 'nappe:super', pompe: 1, g: 0.933, mou: 0.26, joue: selon({ monte: grimpe, drop: chante({ oct: 1, coupe: true, o: { vif: 0.008, fin: 0.09 } }) }) },
  hache: { i: 'nappe:super', g: 0.293, mou: 0.16, joue: selon({ drop: hache(64) }) },
  pluie: { i: 'nappe:super', pompe: 1, g: 0.176, pan: -0.3, mou: 0.24, joue: selon({ doux: arpege(['0123', '0213'], { oct: 1, pas: 0.5, lie: 0.7 }) }) },
  montee: { g: 0.171, mou: 0.3, joue: selon({ monte: ensemble(enfle('gonfle', 1.7, 0.9, 1.1), enfle('racle', 0.62, 0.7)) }) },
  peril: { i: 'nappe:super', pompe: 1, g: 0.395, pan: 0.2, mou: 0.2, dg: [0.35, 0.7], joue: ostinato('0.1.0.2.0.1.0.12') },
};
/** dose : niveau relatif de chaque musicien (0 = absent) ; couleur : parties propres au col. */
const groupe = (dose, couleur) => Object.fromEntries(Object.entries({ ...bande, ...couleur }).filter(([k]) => dose[k] !== 0).map(([k, p]) => [k, { ...p, g: p.g * (dose[k] ?? 1) }]));

/*
 * Une partie : { i: instrument, g: niveau, pan, mou: réverbération, pompe: s'efface sous chaque kick du drop, dg: seuils de danger [début, plein], joue }.
 * A, B : accords (degrés) sous le thème et sous le couplet. danger : au-delà, le kick hardstyle ne s'arrête plus.
 */
const EPIQUE = { A: [0, 2, 6, [3, 4], 2, [5, 6], [3, 6], 0], B: [5, 6, 0, 2, 5, 6, [3, 5], 6] };
export const STYLES = {
  // Euphorique, en majeur ; la sonnaille marque le temps.
  meleze: { bpm: 152, gamme: 'ionien', base: 'D', n: 8, swing: 0, niveau: 2.61, niveauPose: 0.95, bpmPose: 150, danger: 0.5, A: [0, 4, 3, [3, 4], 5, [0, 3], [1, 4], 0], B: [5, 3, 0, 4, 5, 3, [1, 3], 4], parties: groupe({}, { sonnailles: { g: 0.151, pan: -0.4, mou: 0.14, joue: selon({ doux: bat({ sonnaille: 'x...' }), monte: null }) } }) },
  // Course au large, en mineur ; maracas en doubles croches.
  marees: { bpm: 150, gamme: 'eolien', base: 'A', n: 8, swing: 0, niveau: 2.64, niveauPose: 0.94, bpmPose: 150, danger: 0.5, A: [0, 5, 3, [3, 4], 2, [2, 6], [3, 6], 0], B: [0, 5, 2, 6, 0, 5, 3, 4], parties: groupe({}, { ressac: { g: 0.106, pan: -0.3, mou: 0.1, joue: selon({ doux: bat({ maracas: 'XoxoXoxo' }), monte: null }) } }) },
  // Machine lourde : enclume sur la caisse claire, rouages en doubles croches.
  carriere: { bpm: 155, gamme: 'dorien', base: 'D', n: 8, swing: 0, niveau: 2.61, niveauPose: 0.95, bpmPose: 152, danger: 0.5, A: [0, 3, 6, [3, 4], 0, [2, 3], [3, 6], 0], B: [0, 3, 0, 3, 2, 6, 3, [3, 4]], parties: groupe({}, { forge: { g: 0.208, pan: -0.28, mou: 0.24, joue: selon({ doux: bat({ enclume: ['....X.......X...', '....X..x....X.x.'] }), monte: null }) }, rouages: { g: 0.111, pan: 0.36, mou: 0.08, joue: bat({ tic: 'X,o,x,o,X,o,x,ox', vapeur: ['......x.........', '..............x.'] }) } }) },
  // Hymne glacé en mineur, célesta en doubles croches ; l'avalanche verrouille le kick.
  seracs: { bpm: 150, gamme: 'eolien', base: 'E', n: 8, swing: 0, niveau: 2.64, niveauPose: 0.94, bpmPose: 150, danger: 0.5, ...EPIQUE, parties: groupe({ pluie: 0.6 }, { celesta: { i: 'celesta', g: 0.166, pan: 0.42, mou: 0.26, joue: selon({ doux: arpege(['0.2.4.32', '.2.4.3.5', '0.3.24.3', '.1.3.4.2'], { oct: 1, pas: 0.5, lie: 3 }), monte: null }) } }) },
  // Le plus violent : mode sombre, tambours de guerre.
  chaudiere: { bpm: 160, gamme: 'phrygien', base: 'E', n: 8, swing: 0, niveau: 2.53, niveauPose: 0.95, bpmPose: 156, danger: 0.5, A: [0, 0, 3, [1, 0], 2, [2, 1], 1, 0], B: [0, 1, 0, 6, 5, 1, 2, 1], parties: groupe({ sature: 1.25 }, { peaux: { g: 0.355, pan: -0.12, mou: 0.14, joue: selon({ doux: bat({ taiko: ['X.....x.X.....x.', 'X.....x.X..x..x.'], tom: ['..o.o..o..o.o..x', '..o.o..o..o.xoxo'] }), monte: null, drop: bat({ taiko: ['X...............', 'X.........x...x.'] }) }) } }) },
  // Canyon : mode espagnol, tambours et maracas au galop, vagues d'accords qui poussent comme le vent.
  orgues: { bpm: 154, gamme: 'phrygien', base: 'E', n: 8, swing: 0, niveau: 2.6, niveauPose: 0.95, bpmPose: 150, danger: 0.5, A: [0, 6, 5, [6, 5], 0, [2, 1], [6, 1], 0], B: [0, 1, 2, 1, 5, 6, 1, [1, 6]], parties: groupe({}, { galop: { g: 0.13, pan: -0.3, mou: 0.12, joue: selon({ doux: bat({ maracas: 'X.xoX.xo', tom: ['....x.......x.oo', '....x.....o.x.oo'] }), monte: null }) } }) },
  // Forêt lumineuse : dorien, célesta qui rebondit d'une oreille à l'autre.
  lanternes: { bpm: 150, gamme: 'dorien', base: 'F', n: 8, swing: 0, niveau: 2.63, niveauPose: 0.94, bpmPose: 148, danger: 0.5, A: [0, 2, 3, [3, 4], 2, [6, 3], [3, 4], 0], B: [0, 3, 6, 2, 0, 3, 4, 6], parties: groupe({ pluie: 0.7 }, { lucioles: { i: 'celesta', g: 0.16, pan: 0.4, mou: 0.3, joue: selon({ doux: arpege(['0..3.2.5', '.4..2.5.', '0..5.3.2', '.3..4.5.'], { oct: 1, pas: 0.5, lie: 3 }), monte: null }) } }) },
  // Horlogerie : tic-tac strict, cloches de bronze, hymne en mineur.
  horloge: { bpm: 160, gamme: 'eolien', base: 'D', n: 8, swing: 0, niveau: 2.58, niveauPose: 0.95, bpmPose: 156, danger: 0.5, A: [0, 5, 2, [6, 4], 5, [3, 6], [4, 6], 0], B: [5, 6, 0, 0, 3, 5, 6, 4], parties: groupe({}, { tictac: { g: 0.13, pan: 0.3, mou: 0.1, joue: bat({ tic: 'X.o.x.o.' }) }, bronze: { g: 0.16, pan: -0.3, mou: 0.3, joue: selon({ doux: bat({ enclume: ['X...............', 'X.......x.......'] }), monte: null }) } }) },
  // Écran-titre : le même groupe, tout de suite dans le bain.
  menu: { bpm: 150, gamme: 'eolien', base: 'E', n: 8, swing: 0, niveau: 2.51, niveauPose: 1, bpmPose: 150, danger: 2, ...EPIQUE, B: [5, 2, 6, 0, 5, 2, [3, 5], 6], parties: groupe({}, {}) },
};
