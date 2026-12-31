// Les cases de la tour. Une bande en a sept ; la lumière monte de la bande du bas à celle du haut et chaque case la change.
// v : valeurs aux niveaux 1, 2 et 3. op(p, v, c, m) : p puissance qui arrive, c contexte (voir nuit.js), m effets sur le monstre touché.
// genre : « plus » (fond clair), « fois » (fond couleur), « art » (cases à effet). rare : 1 courante, 2 rare, 3 très rare.
const ajoute = (p, v) => p + v;
export const CASES = {
  plus: { nom: 'Plus', genre: 'plus', rare: 1, op: ajoute, texte: (v) => `Ajoute ${v}.` },
  fois: { nom: 'Fois', genre: 'fois', rare: 2, op: (p, v) => p * v, texte: (v) => `Multiplie par ${v}.` },

  gel: { nom: 'Gel', genre: 'art', rare: 1, v: [2, 5, 10], op: (p, v, c, m) => { m.gel = 1; return p + v; }, texte: (v) => `Ajoute ${v}. Le monstre touché ne bouge pas ce tour.` },
  braise: { nom: 'Braise', genre: 'art', rare: 1, v: [3, 6, 11], op: (p, v, c, m) => { m.feu = 1; return p + v; }, texte: (v) => `Ajoute ${v}. Le monstre touché perd encore un quart du rayon à chaque tour.` },
  souffle: { nom: 'Souffle', genre: 'art', rare: 1, v: [1, 4, 9], op: (p, v, c, m) => { m.pousse = (m.pousse || 0) + 1; return p + v; }, texte: (v) => `Ajoute ${v}. Le monstre touché recule d'un pas.` },
  vrille: { nom: 'Vrille', genre: 'art', rare: 1, v: [4, 8, 14], op: (p, v, c, m) => { m.perce = 1; return p + v; }, texte: (v) => `Ajoute ${v}. Le rayon ignore les carapaces.` },
  filon: { nom: 'Filon', genre: 'art', rare: 1, v: [3, 6, 11], op: (p, v, c, m) => { m.or = (m.or || 0) + 2; return p + v; }, texte: (v) => `Ajoute ${v}. Un monstre tué ici donne 2 éclats de plus.` },
  vitrail: { nom: 'Vitrail', genre: 'art', rare: 2, v: [2, 5, 10], op: (p, v, c, m) => { m.soin = (m.soin || 0) + 1; return p + v; }, texte: (v) => `Ajoute ${v}. Un monstre tué ici répare une vitre.` },
  rouage: { nom: 'Rouage', genre: 'art', rare: 2, v: [2, 5, 10], op: (p, v, c, m) => { m.cran = (m.cran || 0) + 1; return p + v; }, texte: (v) => `Ajoute ${v}. Un monstre tué ici donne un cran au tour suivant.` },
  dynamo: { nom: 'Dynamo', genre: 'art', rare: 2, v: [1, 4, 8], op: (p, v, c, m) => { (m.dynamos ||= []).push([c.i, c.j]); return p + v; }, texte: (v) => `Ajoute ${v}. Gagne 1 pour toujours chaque fois que son rayon touche.` },
  pile: { nom: 'Pile', genre: 'art', rare: 1, v: [3, 5, 8], op: (p, v, c, m) => { (m.piles ||= []).push([c.i, c.j]); return p + v * (1 + (c.e.piles[c.i + ':' + c.j] || 0)); }, texte: (v) => `Ajoute ${v}, et ${v} de plus par tour sans toucher. Se vide quand elle touche.` },
  de: { nom: 'Dé', genre: 'art', rare: 1, v: [9, 16, 28], op: (p, v, c) => p + c.de(v), texte: (v) => `Ajoute de 1 à ${v}. Change à chaque tour.` },
  jumelle: { nom: 'Jumelle', genre: 'art', rare: 1, v: [3, 5, 8], op: (p, v, c) => p + v * c.vues('jumelle'), texte: (v) => `Ajoute ${v} par Jumelle visible sur la tour.` },
  foule: { nom: 'Foule', genre: 'art', rare: 1, v: [2, 3, 5], op: (p, v, c) => p + v * c.e.monstres.length, texte: (v) => `Ajoute ${v} par monstre en mer.` },
  creux: { nom: 'Creux', genre: 'art', rare: 2, v: [1, 2, 3], op: (p, v, c) => p + v * c.vides(), texte: (v) => `Ajoute ${v} par case vide visible sur la tour.` },
  entraide: { nom: 'Entraide', genre: 'art', rare: 2, v: [1, 2, 3], op: (p, v, c) => p + v * c.voisines(), texte: (v) => v > 1 ? `Ajoute ${v} fois ses deux voisines.` : 'Ajoute ses deux voisines de bande.' },
  longuevue: { nom: 'Longue-vue', genre: 'art', rare: 1, v: [2, 4, 7], op: (p, v, c) => p + v * c.distance(), texte: (v) => `Ajoute ${v} par pas entre le monstre et le phare.` },

  miroir: { nom: 'Miroir', genre: 'art', rare: 2, v: [0, 4, 9], texte: (v) => 'Refait la case du dessous' + (v ? `, puis ajoute ${v}.` : '.') },
  loupe: { nom: 'Loupe', genre: 'art', rare: 2, v: [2, 3, 4], texte: (v) => `Le nombre de la case du dessus compte ${v} fois.` },
  prisme: { nom: 'Prisme', genre: 'art', rare: 3, v: [50, 75, 100], op: (p, v, c, m) => { m.prisme = (m.prisme || 0) + v; return p; }, texte: (v) => `Les deux voies voisines reçoivent aussi ${v} % de ce rayon.` },
  couronne: { nom: 'Couronne', genre: 'art', rare: 2, v: [3, 4, 5], op: (p, v, c) => c.voie === 2 ? p * v : p, texte: (v) => `Multiplie par ${v} dans la voie du milieu.` },
  digue: { nom: 'Digue', genre: 'art', rare: 2, v: [3, 4, 5], op: (p, v, c) => c.voie === 0 || c.voie === 4 ? p * v : p, texte: (v) => `Multiplie par ${v} dans les voies du bord.` },
  rempart: { nom: 'Rempart', genre: 'art', rare: 2, v: [3, 4, 5], op: (p, v, c) => { const d = c.distance(); return d && d <= 2 ? p * v : p; }, texte: (v) => `Multiplie par ${v} si le monstre est à 2 pas ou moins.` },
  pair: { nom: 'Pair', genre: 'art', rare: 2, v: [2, 3, 4], op: (p, v) => p % 2 ? p : p * v, texte: (v) => `Multiplie par ${v} si la puissance qui arrive est paire.` },
  arc: { nom: 'Arc-en-ciel', genre: 'art', rare: 3, v: [0, 1, 2], op: (p, v, c) => p * Math.max(1, c.sortes() + v), texte: (v) => `Multiplie par le nombre de cases différentes dans sa voie${v ? `, plus ${v}` : ''}.` },
  foyer: { nom: 'Foyer', genre: 'art', rare: 3, v: [4, 6, 9], op: (p, v) => p * Math.max(1, Math.min(v, Math.floor(p / 10))), texte: (v) => `Multiplie par 1 pour chaque dizaine de puissance, ${v} au plus.` },
  fusee: { nom: 'Fusée', genre: 'art', rare: 2, v: [5, 8, 12], op: (p, v, c, m) => { if (c.e.fusees[c.i + ':' + c.j]) return p; (m.fusees ||= []).push([c.i, c.j]); return p * v; }, texte: (v) => `Multiplie par ${v}, une seule fois par nuit. Part dès qu'elle touche.` },
  ancre: { nom: 'Ancre', genre: 'art', rare: 1, v: [10, 18, 30], op: ajoute, texte: (v) => `Ajoute ${v}. Sa bande coûte 2 crans par case.` },
};
export const estArt = (t) => !!t && CASES[t.k].genre === 'art';
/** Ce qui est écrit sur la case : signe et nombre, ou nombre à côté de l'icône. */
export function signe(t) {
  if (t.k === 'plus') return '+' + t.v;
  if (t.k === 'fois') return '×' + t.v;
  if (t.k === 'miroir') return t.v ? '+' + t.v : '';
  if (t.k === 'arc') return t.v ? '+' + t.v : '';
  if (t.k === 'prisme') return t.v + '%';
  if (['loupe', 'couronne', 'digue', 'rempart', 'pair', 'foyer', 'fusee'].includes(t.k)) return '×' + t.v;
  if (t.k === 'entraide') return t.v > 1 ? '×' + t.v : '';
  return '+' + t.v;
}
export const texteCase = (t) => CASES[t.k].texte(t.v);
export const niveau = (t) => t.n || 1;
export function peutMonter(t) { return !!t && (t.k === 'plus' || t.k === 'fois' ? t.k === 'plus' || t.v < 5 : niveau(t) < 3); }
/** La case améliorée d'un niveau (la Dynamo garde ce qu'elle a gagné). */
export function monter(t) {
  if (t.k === 'plus') return { k: 'plus', v: t.v + Math.max(2, Math.round(t.v * .6)) };
  if (t.k === 'fois') return { k: 'fois', v: t.v + 1 };
  const n = niveau(t), d = CASES[t.k].v; return { k: t.k, v: d[n] + (t.k === 'dynamo' ? t.v - d[n - 1] : 0), n: n + 1 };
}
/** Une case neuve. acte : 0, 1, 2… fait grossir les plus. */
export const neuve = (k, v) => k === 'plus' || k === 'fois' ? { k, v } : { k, v: CASES[k].v[0], n: 1 };
/** Écriture courte : « +4 », « x2 », « gel », « gel2 », « . » pour une case vide. */
export function lire(s) {
  if (!s || s === '.') return null;
  if (s[0] === '+') return { k: 'plus', v: +s.slice(1) };
  if (s[0] === 'x') return { k: 'fois', v: +s.slice(1) };
  const m = /^([a-z]+)(\d?)$/.exec(s), n = +(m[2] || 1); return { k: m[1], v: CASES[m[1]].v[n - 1], n };
}
export const bande = (s) => ({ c: s.trim().split(/\s+/).map(lire), r: 0 });
