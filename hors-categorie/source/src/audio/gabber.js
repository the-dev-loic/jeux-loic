// Troisième bande-son, au choix dans les réglages : gabber, de 180 à 200 à la noire.
// Un kick écrasé dont la queue remplit tout le temps, des roulements de kick en fin de phrase, un hoover qui chante le thème. Même contrat que styles.js.
import { selon, ensemble, motif, racine, chante, bat, roulement, grimpe, enfle, eclat } from './styles.js';
import { rave, partout } from './techno.js';

const COUP = '....X.......X...';
/** Kick : chaque coup étouffe le précédent, sinon les roulements feraient de la bouillie. */
const kick = (L) => motif(L, (m, t, c) => [racine(m, m.accordA(t), 41), c === 'K' ? 1 : 0.85, { fin: 0.012 }]);
/** Riff de hoover : un chiffre = degré de la gamme ; '.' prolonge, '_' coupe. */
const riff = (L) => motif(L, (m, t, c) => [m.no(+c, 0), 0.95, { fin: 0.05 }]);
const KICKS = ['K...K...K...K...', 'K...K...K...K...', 'K...K...K...K...', 'K...K...K.K.K.K.', 'K...K...K...K...', 'K...K...K...K...', 'K...K...K...K...', 'K...K...K.K.KkKk'];
const bande = (ligne) => ({
  gab: { i: 'gab', g: 0.404, grave: 1, mou: 0, joue: selon({ drop: kick(KICKS) }) },
  claire: { g: 0.327, pan: 0.04, mou: 0.14, joue: selon({ doux: bat({ claque: COUP }), monte: roulement, drop: bat({ claque: COUP, claire: COUP }) }) },
  cymbales: { g: 0.145, pan: 0.18, mou: 0.05, joue: ensemble(eclat, selon({ doux: bat({ charley: '..x.' }), monte: null, drop: bat({ charley: 'o.o.', ouvert: '..X.' }) })) },
  hoover: { i: 'hoover', g: 0.3, pompe: 1, mou: 0.24, joue: selon({ doux: riff(ligne), monte: null, drop: (m, j) => (m.sec === 'B' ? riff(ligne) : chante({ dans: 'A A2', o: { fin: 0.06 } }))(m, j) }) },
  super: { i: 'nappe:super', g: 0.714, pompe: 1, mou: 0.26, joue: selon({ monte: grimpe, drop: chante({ dans: 'A A2', oct: 1, coupe: true, o: { vif: 0.008, fin: 0.07 } }) }) },
  rave: { i: 'stab', g: 0.19, pompe: 1, mou: 0.24, joue: selon({ monte: null, drop: (m, j) => m.sec === 'B' && rave(['..S...S...S...S.', '..S...S...S.S.S.'])(m, j) }) },
  montee: { g: 0.185, mou: 0.3, joue: selon({ monte: ensemble(enfle('gonfle', 1.7, 0.9, 1.1), enfle('racle', 0.62, 0.7)) }) },
});
const A = [0, 2, 3, 3, 2, 5, 6, 0], SUITE = ['B!', 'A!', 'pont', 'B!', 'A2!', 'pont'];
const style = (bpm, gamme, base, ligne, couleur = {}, B = [0, 0, 0, 0, 0, 0, 5, 6]) => ({ bpm, gamme, base, n: 8, swing: 0, niveau: 2.6, niveauPose: 0.9, bpmPose: bpm, danger: 0.5, suite: SUITE, A, B, parties: { ...bande(ligne), ...couleur } });
export const GABBER = {
  menu: style(180, 'eolien', 'E', ['0.....2.0...4...', '0.....2.5...4...']),
  meleze: style(182, 'eolien', 'D', ['0...0.2.4...2...', '0...0.2.5.4.2...'], { sonnailles: partout({ sonnaille: 'x...x...x..x..x.' }, 0.09, -0.35) }),
  marees: style(180, 'eolien', 'F', ['0.....4...2.....', '0.....5...4.2...'], { ressac: partout({ maracas: 'xoXo' }, 0.055, -0.3) }),
  carriere: style(190, 'phrygien', 'D', ['0..0..1.0..0..3.', '0..0..1.0.3.1...'], { forge: partout({ enclume: ['..x...x...x...x.', '..x...x...x.x.xx'] }, 0.09, -0.28, 0.2) }),
  seracs: style(185, 'eolien', 'E', ['4.....2.0.......', '5.....4.2...0...'], { celesta: { i: 'celesta', g: 0.1, pan: 0.4, mou: 0.3, joue: selon({ doux: riff('0.4.7.4.'), monte: null }) } }),
  chaudiere: style(200, 'phrygien', 'E', ['0.0.0.1.0.0.0.3.', '0.0.0.1.4.3.1.0.'], { peaux: partout({ tom: ['..o.....o...o...', '..o.....o.xoxoxo'] }, 0.22, -0.1) }, [0, 0, 1, 0, 0, 0, 1, 0]),
};
