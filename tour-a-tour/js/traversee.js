// Une traversée : trois mers, trois nuits par mer, une halte avant chaque chef. Comme la nuit, tout l'état tient dans l'objet.
import { hasard, entier, parmi, melange, pese } from './alea.js';
import { CASES, neuve, monter, peutMonter, bande } from './cases.js';
import { TROUVAILLES } from './trouvailles.js';
import { GARDIENS } from './gardiens.js';
import { MERS, vagues, taille, merDe } from './mers.js';
import { MONSTRES } from './monstres.js';
import { commencer, Nuit } from './nuit.js';

export const ETAPES = ['nuit', 'choix', 'halte', 'chef'];
export const VENTS = [
  '', 'Les monstres ont un peu plus de vies à chaque degré.', 'Une seule case au choix de moins après les tempêtes.', 'Tu commences avec 3 vitres de moins.', 'Le port est un quart plus cher.', 'Les chefs ont un quart de vies en plus.',
  'Les refuges réparent moitié moins.', 'Un monstre de plus au premier tour.', 'Une case de ta tour de départ est cassée.', 'Les tempêtes ont deux colosses.', 'Les chefs avancent un tour plus tôt.',
];
export class Traversee {
  constructor(d) { Object.assign(this, { v: 1, alea: 1, gardien: 'nine', vent: 0, acte: 0, etape: 0, n: 0, mer: 0, vitres: 20, vitresMax: 20, lampe: 3, crans: 3, eclats: 6, bandes: [], trouvailles: [], vues: [], phase: 'cap', offre: null, nuit: null,
    type: 'nuit', secours: 0, charge: 0, bilan: { tues: 0, record: 0, nuits: 0, chefs: 0, tours: 0, cassees: 0 }, mers: [], ouvertes: null, fini: null }, d); }
  static depuis(d) { const t = new Traversee(typeof d === 'string' ? JSON.parse(d) : JSON.parse(JSON.stringify(d))); if (t.nuit) t.nuit = new Nuit(t.nuit); return t; }
  a(k) { return this.trouvailles.includes(k); }
  reparer(n) { this.vitres = Math.min(this.vitresMax, this.vitres + n); }

  static nouvelle({ graine, gardien = 'nine', vent = 0, ouvertes = null }) {
    const g = GARDIENS[gardien], t = new Traversee({ alea: graine, gardien, vent, ouvertes, vitres: g.vitres - (vent >= 3 ? 3 : 0), vitresMax: g.vitres, lampe: g.lampe, crans: g.crans });
    t.bandes = (g.tour || t.auHasard()).map((b) => bande(b));
    if (vent >= 8) { const l = t.bandes.flatMap((b, i) => b.c.map((c, j) => [i, j, c])).filter(([, , c]) => c && c.k === 'plus' && c.v >= 2), [i, j] = parmi(t, l); t.bandes[i].c[j] = null; }
    t.mer = merDe(t, 0); t.preparer(); return t;
  }
  auHasard() { const l = ['+1', '+2', '+3', '+4', '.', '.', '+1', '+2'], arts = this.permises('art').filter((k) => CASES[k].rare < 3); return [0, 1, 2, 3].map((i) => melange(this, [parmi(this, l), parmi(this, l), parmi(this, l), '.', '.', i === 3 ? 'x2' : parmi(this, ['+3', '+4', '+2']), i === 3 ? 'x2' : parmi(this, arts)]).join(' ')); }
  /** Cases ou trouvailles déjà débloquées par le joueur (ouvertes : liste des clés encore fermées exclues). */
  permises(genre) { return Object.keys(CASES).filter((k) => CASES[k].genre === genre && (!this.ouvertes || this.ouvertes.includes(k))); }
  get etapeNom() { return ETAPES[this.etape]; }

  // ---------- cap : ce qui vient
  preparer() {
    this.phase = 'cap'; const s = this.etapeNom, nuit = (type, m = this.mer) => ({ type, mer: m, alea: Math.floor(hasard(this) * 2 ** 31), n: this.n + 1 });
    if (s === 'nuit') this.offre = [nuit('nuit')]; else if (s === 'choix') this.offre = [nuit('nuit'), nuit('tempete')]; else if (s === 'halte') this.offre = [{ type: 'port' }, { type: 'refuge' }]; else this.offre = [nuit('chef')];
  }
  /** Les arrivées d'une nuit proposée (pour montrer qui vient). */
  apercu(o) { return vagues({ alea: o.alea }, { mer: o.mer, type: o.type, n: o.n, vent: this.vent }); }
  choisir(i) {
    const o = this.offre[i]; this.type = o.type;
    if (o.type === 'port') { this.phase = 'port'; this.offre = this.etal(); return; }
    if (o.type === 'refuge') { this.phase = 'refuge'; this.offre = { reparer: Math.round(this.vitresMax * (this.vent >= 6 ? .2 : .4)) }; return; }
    this.n++; const u = taille(this.n, this.vent), file = this.apercu(o);
    for (const f of file) { const d = MONSTRES[f.k]; if (f.colosse) f.plus = { pv: Math.round(u * d.pv * 2.2), gros: 1 }; if (d.chef && this.vent >= 5) f.plus = { pv: Math.round(u * d.pv * 1.25) }; }
    this.phase = 'nuit'; this.offre = null;
    this.nuit = commencer({ alea: o.alea ^ 0x5bd1e995, n: this.n, unite: u, lampe: this.lampe, cransBase: this.crans, vitres: this.vitres, vitresMax: this.vitresMax, bandes: this.bandes, trouvailles: [...this.trouvailles], gardien: this.gardien, charge: this.charge, file, secours: this.secours, type: o.type, mer: o.mer });
  }

  // ---------- après la nuit
  finirNuit() {
    const e = this.nuit, b = this.bilan; b.tues += e.tues; b.record = Math.max(b.record, e.record); b.tours += e.tour; b.cassees += e.cassees; this.secours = e.secours; this.charge = e.charge;
    if (e.fini === 'perdu') { this.fini = 'perdu'; this.phase = 'fin'; this.vitres = 0; this.nuit = null; return; }
    this.vitres = e.vitres; this.bandes = e.bandes.map((x) => ({ c: x.c, r: x.r })); this.eclats += e.gagnes; b.nuits++; if (this.type === 'chef') b.chefs++;
    const prime = { nuit: 6, tempete: 10, chef: 14 }[this.type]; this.eclats += prime;
    GARDIENS[this.gardien].matin?.(this); for (const k of this.trouvailles) TROUVAILLES[k].matin?.(this);
    this.gain = { eclats: e.gagnes, prime, cassees: e.cassees, record: e.record }; this.nuit = null; this.butin = this.type === 'nuit' ? ['case'] : this.type === 'tempete' ? ['trouvaille', 'case'] : ['trouvaille', 'bande'];
    if (this.type === 'chef') this.reparer(Math.ceil(this.vitresMax * .35));
    this.suite();
  }
  suite() {
    const b = this.butin?.shift(); if (!b) return this.avancer();
    this.phase = b; this.offre = b === 'case' ? this.cases(3 + (this.a('catalogue') ? 1 : 0) - (this.vent >= 2 && this.type === 'tempete' ? 1 : 0)) : b === 'trouvaille' ? this.trouver(3, this.type === 'chef') : this.nouvellesBandes();
    if (!this.offre.length) this.suite();
  }
  avancer() {
    this.etape++;
    if (this.etape >= ETAPES.length) { this.mers.push(this.mer); this.etape = 0; this.acte++; if (this.acte === 3 && !this.auLarge) { this.fini = 'gagne'; this.phase = 'fin'; return; } this.mer = merDe(this, this.acte, this.mer); }
    this.preparer();
  }
  /** Après la victoire : continuer sans fin. */
  continuer() { this.fini = null; this.auLarge = 1; this.mer = merDe(this, this.acte, this.mer); this.preparer(); }

  // ---------- ce qu'on propose
  plusDe(n = this.n) { return Math.max(3, Math.round(2.6 + n * 1.25 + entier(this, -1, 2) * (1 + n / 6))); }
  uneCase(vus, mini = 0) {
    const w = (k) => [0, 5, 2.4, .8 + .35 * this.acte][CASES[k].rare];
    for (let i = 0; i < 40; i++) {
      const r = hasard(this); let t; const g = mini ? 1 : r;
      if (g < .34) t = neuve('plus', this.plusDe()); else if (g < .50) t = neuve('fois', hasard(this) < .12 + .1 * this.acte ? 3 : 2); else { t = neuve(pese(this, this.permises('art'), w)); if (mini || hasard(this) < .12 + .22 * this.acte) t = monter(t); }
      if (!vus.some((x) => x.k === t.k && (x.k !== 'plus' || x.v === t.v))) return t;
    }
    return neuve('plus', this.plusDe() + 1);
  }
  cases(n) { const l = []; if (this.gardien === 'iris') l.push(this.uneCase(l, 1)); while (l.length < n) l.push(this.uneCase(l)); return melange(this, l); }
  trouver(n, chef) {
    const l = [], dispo = Object.keys(TROUVAILLES).filter((k) => !this.a(k) && (!this.ouvertes || this.ouvertes.includes(k)));
    while (l.length < n && dispo.length) { const k = pese(this, dispo, (x) => (chef ? [0, 1, 4, 2.4] : [0, 5, 2.6, .5])[TROUVAILLES[x].rare]); l.push(k); dispo.splice(dispo.indexOf(k), 1); } return l;
  }
  nouvellesBandes() {
    const v = () => '+' + Math.max(2, Math.round(this.plusDe() * .75)), arts = this.permises('art'), art = () => parmi(this, arts.filter((k) => CASES[k].rare < 3));
    return [melange(this, [v(), v(), v(), v(), '.', '.', 'x2']), melange(this, ['x2', 'x2', v(), v(), '.', '.', '.']), melange(this, [art(), art(), 'x2', v(), v(), '.', '.'])].map((l) => bande(l.join(' ')).c);
  }
  etal() {
    const k = (this.vent >= 4 ? 1.25 : 1) * (this.gardien === 'mouette' ? .75 : 1), px = (x) => Math.round(x * k), l = [];
    for (const t of this.cases(3)) l.push({ t: 'case', c: t, prix: px(t.k === 'plus' ? 7 : t.k === 'fois' ? 6 + t.v * 3 : 6 + 3 * CASES[t.k].rare + (t.n > 1 ? 4 : 0)) });
    for (const x of this.trouver(3)) l.push({ t: 'trouvaille', k: x, prix: px([0, 15, 23, 32][TROUVAILLES[x].rare]) });
    l.push({ t: 'reparer', n: 6, prix: px(8) }, { t: 'monter', prix: px(10) }); return l;
  }
  // ---------- ce que le joueur en fait
  poser(t, i, j) { this.bandes[i].c[j] = t; this.vues.push(t.k); }
  prendre(k) { this.trouvailles.push(k); TROUVAILLES[k].prise?.(this); }
  ajouterBande(c) { this.bandes.push({ c, r: 0 }); }
  ameliorer(i, j) { if (!peutMonter(this.bandes[i].c[j])) return false; this.bandes[i].c[j] = monter(this.bandes[i].c[j]); return true; }
}
