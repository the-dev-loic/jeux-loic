// Troisième bande-son, au choix dans les réglages : gabber mélodique, de 180 à 200 à la noire. Même contrat que styles.js.
// Chaque col a son refrain de huit mesures, joué devant tout le reste, d'abord presque nu (pont) puis sous les kicks.
// Trois kicks : K saturé qui hurle, C sec et claquant, R rond et grave ; H = K une quinte plus haut. Le motif change à chaque mesure et d'une section à l'autre.
import { selon, ensemble, motif, racine, chante, bat, roulement, grimpe, hache, enfle, eclat } from './styles.js';
import { partout } from './techno.js';

const COUP = '....X.......X...', SONS = { K: 'gab', H: 'gab', C: 'gabsec', R: 'gabrond' };
/** Chaque kick étouffe le précédent, sinon les roulements feraient de la bouillie. */
const kick = (L, v = 1) => motif(L, (m, t, c) => [racine(m, m.accordA(t), 41) + (c === 'H' ? 7 : 0), v, { i: SONS[c], fin: 0.012 }]);
/** Refrain : un chiffre = degré de la gamme ; '.' prolonge, '_' coupe. */
const refrain = (L, oct, o) => motif(L, (m, t, c) => [m.no(+c, oct), t % 4 ? 0.92 : 1.05, o]);
const tenu = (m, j) => { for (const n of m.pose(m.accordA(0), 60)) j(0, m.n * 1.02, n, 0.8, { vif: 0.12, fin: 0.3 }); };
const parSection = (P) => (m, j) => P[m.sec]?.(m, j);

// huit mesures de kicks : F franc, G galop, S syncopé, D en dialogue
const F = ['K...K...K...K...', 'K...K...H...K...', 'K...K...K...K.K.', 'K...K...H.H.CCCC', 'K...K...K...K...', 'K...K...H...K...', 'K...K...K.K.K.K.', 'K.K.K.K.CCCCCCCC'];
const G = ['K..KK...K..KK...', 'K..KK...H...K...', 'K..KK...K..KK.K.', 'K...H...K..KCCCC', 'K..KK...K..KK...', 'K..KK...H..HK...', 'K..KK..KK..KK..K', 'K.K.H.H.CCCCCCCC'];
const S = ['K..K..K.K..K..K.', 'K..K..K.H...K...', 'K..K..K.K..K..K.', 'R...R...K.K.CCCC', 'K..K..K.K..K..K.', 'H..H..K.K...K...', 'K..K..K.K..K..K.', 'R...K...CCCCKKKK'];
const D = ['R...C...R...C...', 'R...C.C.R...C...', 'K...K...K...K...', 'K...K...H.H.CCCC', 'R...C...R.R.C...', 'R...C.C.R...C.C.', 'K...K...H...H...', 'K.K.K.K.CCCCCCCC'];

const bande = (chant, kB, kA) => ({
  // la mélodie, devant
  hoover: { i: 'hoover', g: 0.3, mou: 0.22, joue: selon({ doux: null, drop: parSection({ B: refrain(chant, 0, { fin: 0.05 }), A: chante({ o: { fin: 0.05 } }), A2: chante({ o: { fin: 0.05 } }) }) }) },
  lead: { i: 'nappe:super', g: 0.75, pan: 0.04, mou: 0.32, joue: selon({ doux: refrain(chant, 1, { vif: 0.03, fin: 0.2 }), monte: refrain(chant, 1, { vif: 0.01, fin: 0.12 }), drop: parSection({ B: refrain(chant, 1, { vif: 0.008, fin: 0.1 }), A: chante({ oct: 1, coupe: true, o: { vif: 0.008, fin: 0.08 } }), A2: chante({ oct: 1, coupe: true, o: { vif: 0.008, fin: 0.08 } }) }) }) },
  cloche: { i: 'celesta', g: 0.274, pan: -0.25, mou: 0.4, joue: selon({ doux: refrain(chant, 1, { fin: 0.3 }), drop: null }) },
  accords: { i: 'nappe:super', g: 0.253, pompe: 1, mou: 0.3, joue: selon({ doux: tenu, monte: tenu, drop: hache(62) }) },
  tension: { i: 'nappe:super', g: 0.486, mou: 0.26, joue: selon({ monte: grimpe }) },
  // les kicks
  gab: { i: 'gab', g: 0.404, grave: 1, mou: 0, joue: selon({ doux: kick(['R.......R.......', 'R.......R...R...'], 0.6), monte: null, drop: parSection({ B: kick(kB), A: kick(kA), A2: kick(kA) }) }) },
  claire: { g: 0.315, pan: 0.04, mou: 0.14, joue: selon({ doux: bat({ claque: COUP }), monte: roulement, drop: bat({ claque: COUP, claire: COUP }) }) },
  cymbales: { g: 0.145, pan: 0.18, mou: 0.05, joue: ensemble(eclat, selon({ doux: bat({ charley: '..x.' }), monte: null, drop: bat({ charley: 'o.o.', ouvert: '..X.' }) })) },
  montee: { g: 0.192, mou: 0.3, joue: selon({ monte: ensemble(enfle('gonfle', 1.7, 0.9, 1.1), enfle('racle', 0.62, 0.7)) }) },
});
const A = [0, 2, 3, 3, 2, 5, 6, 0], SUITE = ['B!', 'A!', 'pont', 'B!', 'A2!', 'pont'];
const style = (bpm, gamme, base, B, chant, kB, kA, couleur = {}) => ({ bpm, gamme, base, n: 8, swing: 0, niveau: 2.6, niveauPose: 0.95, bpmPose: bpm, danger: 0.5, suite: SUITE, pont: 8, A, B, parties: { ...bande(chant, kB, kA), ...couleur } });
export const GABBER = {
  // hymne, fait pour être retenu
  menu: style(180, 'eolien', 'E', [0, 5, 2, 6, 0, 5, 3, 4], ['4..4..2.4...7...', '5..5..2.5...7...', '4..4..2.6...4...', '3..3..1.3..2..1.', '4..4..2.4...7...', '9..9..7.5...7...', '7..5..3.5...3...', '4...6...8.6.4...'], F, G),
  // ça grimpe de mesure en mesure
  meleze: style(182, 'eolien', 'D', [0, 6, 5, 6, 0, 6, 5, 4], ['0.2.4...4.2.4...', '3.1.3...6.3.1...', '2.0.2...5.2.0...', '1.3.6...8.6.3...', '7...4.2.4...7...', '8...6.3.6...8...', '9...7.5.7...9...', '8...6...4.6.8...'], G, F, { sonnailles: partout({ sonnaille: 'x...x...x..x..x.' }, 0.09, -0.35) }),
  // vagues qui descendent et remontent
  marees: style(180, 'eolien', 'F', [0, 3, 6, 2, 5, 3, 4, 0], ['4.....2.0.2.4...', '5.....3.0.3.5...', '6.....3.1.3.6...', '6.....4.2.4.6...', '7.....5.2.5.7...', '5.....3.5.7.5...', '4.....6.8.6.4...', '4...2...0.......'], S, F, { ressac: partout({ maracas: 'xoXo' }, 0.055, -0.3) }),
  // martelé, mode sombre
  carriere: style(190, 'phrygien', 'D', [0, 0, 1, 0, 0, 3, 1, 0], ['0.0.4.0.0.2.4.2.', '0.0.4.0.7...4...', '1.1.5.1.1.3.5.3.', '0.0.4.0.4.2.0...', '7.7.4.7.7.4.2.4.', '7.7.5.7.7.5.3.5.', '8.8.5.8.5.3.1...', '0...4...2...0...'], D, G, { forge: partout({ enclume: ['..x...x...x...x.', '..x...x...x.x.xx'] }, 0.09, -0.28, 0.2) }),
  // longues notes, le plus chanté
  seracs: style(185, 'eolien', 'E', [5, 6, 0, 0, 5, 6, 2, 4], ['7.......5...7...', '8.......6...8...', '9.......7...4...', '7...4...2...4...', '9.......7...5...', '8...6...3...6...', '6.......4...6...', '8.....6.4...6...'], F, S),
  // mode espagnol, au galop
  orgues: style(186, 'phrygien', 'E', [0, 1, 0, 6, 5, 6, 1, 0], ['4.4.5.4.2...4...', '5.5.6.5.3...5...', '7...4.5.4.2.0...', '6...3.4.3.1.3...', '9.9.7.5.7...9...', '8.8.6.3.6...8...', '8.7.5.3.5.3.1...', '4...2.1.0.......'], G, S, { galop: partout({ maracas: 'X.xoX.xo' }, 0.05, -0.3) }),
  // sautillant : la mélodie rebondit d'octave en octave
  lanternes: style(182, 'dorien', 'F', [0, 3, 0, 6, 2, 3, 4, 0], ['0.7.4.7.2...4...', '3.7.5.7.3...5...', '0.7.4.9.7...4...', '6.8.6.3.1...3...', '9.6.4.6.9...8...', '7.5.3.5.7...5...', '8.6.4.6.8.6.4...', '7...4...7.......'], S, F, { lucioles: partout({ sonnaille: '..x...x...x.x...' }, 0.07, 0.35) }),
  // carillon : la sonnerie descend, l'heure tombe
  horloge: style(195, 'eolien', 'D', [0, 5, 6, 0, 3, 5, 6, 4], ['4...2...3...0...', '5...4...2...0...', '6...5...3...1...', '4...7...9...7...', '7.7.5.5.3.3.5.5.', '9.9.7.7.5.5.7.7.', '8.8.6.6.8.8.9.9.', '8...6...4...6...'], F, D, { tictac: partout({ tic: 'X.o.x.o.' }, 0.09, 0.3) }),
  // arpèges à toute allure
  chaudiere: style(200, 'phrygien', 'E', [0, 1, 0, 1, 3, 1, 0, 1], ['0.4.7.4.0.4.7.4.', '1.5.8.5.1.5.8.5.', '0.4.7.4.9.7.4.2.', '8.5.3.5.8...5...', '7.5.3.5.7.5.3.5.', '8.5.3.1.5.3.1.3.', '7...4...2...4...', '1...3...5...8...'], S, D, { peaux: partout({ tom: ['..o.....o...o...', '..o.....o.xoxoxo'] }, 0.22, -0.1) }),
};
