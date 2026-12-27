// Deuxième bande-son, au choix dans les réglages : hard techno, de 145 à 156 à la noire.
// Tout tourne autour du grave : kick saturé, grondement en doubles croches dans son sillage, ligne acide. Les parties « grave » se taisent quand le véhicule
// s'envole et retombent avec lui (voir Morceau.vole). Même contrat que styles.js.
import { selon, ensemble, motif, racine, chante, arpege, bat, kick, roulement, grimpe, enfle, eclat } from './styles.js';

const COUP = '....X.......X...';
/** Ligne acide : un chiffre par double croche = degré de la gamme ; '.' prolonge, '_' coupe. */
const acide = (L, oct = -1) => motif(L, (m, t, c) => [m.no(+c, oct), t % 2 ? 0.75 : 1, { fin: 0.03 }]);
/** Accords de rave plaqués sur la fondamentale. */
export const rave = (L) => motif(L, (m, t, c) => { let x = racine(m, m.accordA(t), 64); return [x, c === 'S' ? 1 : 0.7, { fin: 0.05 }]; });
const bande = (ligne) => ({
  // le grave
  tek: { i: 'tek', g: 0.334, grave: 1, mou: 0, joue: selon({ drop: kick(['K...K...K...K...', 'K...K...K...K...', 'K...K...K...K...', 'K...K...K...K.k.']) }) },
  grondement: { i: 'grondement', g: 0.167, grave: 1, mou: 0, joue: selon({ drop: kick('_kkK') }) },
  acide: { i: 'acide', g: 0.24, grave: 1, pompe: 1, pan: 0.06, mou: 0.12, joue: selon({ monte: acide(ligne), drop: (m, j) => (m.sec === 'B' ? acide(ligne) : acide(ligne.map((s) => s.replace(/[1-9]/g, '0'))))(m, j) }) },
  // la batterie
  claire: { g: 0.29, pan: 0.04, mou: 0.16, joue: selon({ doux: bat({ claque: COUP }), monte: roulement, drop: bat({ claque: COUP, claire: COUP }) }) },
  cymbales: { g: 0.094, pan: 0.18, mou: 0.06, joue: ensemble(eclat, selon({ doux: bat({ charley: 'o.x.' }), monte: null, drop: bat({ charley: 'oxox', ouvert: '..X.' }) })) },
  // au-dessus
  rave: { i: 'stab', g: 0.25, pompe: 1, mou: 0.3, joue: selon({ doux: rave('S..S..S...S..s..'), monte: null, drop: (m, j) => m.sec === 'B' && rave(['S..S..S.........', 'S..S..S...S..s..'])(m, j) }) },
  super: { i: 'nappe:super', g: 0.62, pompe: 1, mou: 0.28, joue: selon({ monte: grimpe, drop: chante({ dans: 'A A2', oct: 1, coupe: true, o: { vif: 0.008, fin: 0.08 } }) }) },
  montee: { g: 0.125, mou: 0.3, joue: selon({ monte: ensemble(enfle('gonfle', 1.7, 0.9, 1.1), enfle('racle', 0.62, 0.6)) }) },
});
const A = [0, 2, 3, 3, 2, 5, 6, 0], B = [0, 0, 0, 0, 0, 0, 5, 6], SUITE = ['B!', 'A!', 'pont', 'B!', 'A2!', 'pont'];
const style = (bpm, gamme, base, ligne, couleur = {}) => ({ bpm, gamme, base, n: 8, swing: 0, niveau: 3.4, niveauPose: 0.9, bpmPose: bpm, danger: 0.5, suite: SUITE, A, B, parties: { ...bande(ligne), ...couleur } });
export const partout = (L, g, pan, mou = 0.1) => ({ g, pan, mou, joue: selon({ doux: bat(L), monte: null }) });
export const TECHNO = {
  menu: style(145, 'eolien', 'E', ['0.00_030_00_0070', '0.00_030_05_0032']),
  meleze: style(146, 'eolien', 'D', ['00_0_07_00_0_030', '00_0_07_05_0_020'], { sonnailles: partout({ sonnaille: '..x...x..x..x...' }, 0.114, -0.35) }),
  marees: style(145, 'eolien', 'F', ['0_00_0_30_00_7_0', '0_00_0_30_05_7_2'], { ressac: partout({ maracas: 'xoXoxoXo' }, 0.067, -0.3) }),
  carriere: style(152, 'phrygien', 'D', ['0000_010_000_310', '0000_010_007_310'], { forge: partout({ enclume: ['..x....x..x.....', '..x....x..x..x.x'], tic: 'x,o,' }, 0.119, -0.28, 0.24) }),
  seracs: style(148, 'eolien', 'E', ['0_70_0_70_30_0_2', '0_70_0_70_50_0_3'], { celesta: { i: 'celesta', g: 0.103, pan: 0.4, mou: 0.3, joue: selon({ doux: arpege(['0.2.4.32', '.2.4.3.5'], { oct: 1, pas: 0.5, lie: 2 }), monte: null }) } }),
  orgues: style(148, 'phrygien', 'E', ['0_00_010_00_0_10', '0_00_010_03_0_10'], { galop: partout({ maracas: 'X.xoX.xo', tom: ['......x.......x.', '......x...x...xx'] }, 0.12, -0.3) }),
  lanternes: style(145, 'dorien', 'F', ['00_30_00_70_0_30', '00_30_00_70_5_32'], { lucioles: { i: 'celesta', g: 0.105, pan: 0.4, mou: 0.32, joue: selon({ doux: arpege(['0..3.2.5', '.4..2.5.'], { oct: 1, pas: 0.5, lie: 3 }), monte: null }) } }),
  horloge: style(154, 'eolien', 'D', ['0_0_0_0_3_0_0_7_', '0_0_0_0_3_0_5_7_'], { tictac: partout({ tic: 'X.o.x.o.', enclume: ['x...............', 'x.......x.......'] }, 0.12, 0.3, 0.2) }),
  chaudiere: style(156, 'phrygien', 'E', ['00010000_0310000', '00010000_0317010'], { peaux: partout({ taiko: '......x.......x.', tom: ['..o..o....o..o..', '..o..o....o.xoxo'] }, 0.264, -0.1) }),
};
