// node src/defis/test.mjs            → chaque défi rejoué à la main (réussite, ratés proches, crédit unique) puis une vraie partie du bot
// node src/defis/test.mjs --bot [maps] [--cars a,b] [--max 240]  → vraies parties du bot sur les cartes, avec les défis obtenus
// node src/defis/test.mjs --eco 20 [--cars choucas]              → N parties d'un « joueur moyen » (bot myope et maladroit) : gains, achats
// Le jeu testé est le vrai src/game.js ; seul le rendu 3D est remplacé par des coquilles vides.
import { registerHooks } from 'node:module';
const VIDE = 'export class Stage{resize(){}setPalette(){return{}}dispose(){}render(){}} export class View{constructor(){this.cams=[{},{}]}snap(){}frame(){}deco(){}dispose(){}}';
registerHooks({ resolve: (s, c, n) => (/render\/(stage|view)\.js$/.test(s) ? { url: 'data:text/javascript,' + encodeURIComponent(VIDE), shortCircuit: true } : n(s, c)) });
Object.assign(globalThis, { innerWidth: 900, innerHeight: 600, devicePixelRatio: 1, screen: { width: 900, height: 600 }, addEventListener() {}, requestAnimationFrame() {} });
const { Game } = await import('../game.js'), { save, levels, price, buy } = await import('../save.js'), { hash } = await import('../core/math.js'), { Bot } = await import('../core/bot.js'), { Defis } = await import('./defis.js'), { mapList, carList } = await import('../catalogue.js');

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
let bons = 0, rates = 0; const verif = (nom, ok, detail = '') => { if (ok) bons++; else { rates++; console.log('  RATÉ', nom, detail); } };
const pannes = []; console.warn = (...a) => { pannes.push(a.map(String).join(' ')); };
const jeu = new Game({ clientWidth: 900, clientHeight: 600 }), effacer = () => { jeu.quit(); Object.assign(save, { edel: 0, up: {}, best: {}, defis: {}, stats: { km: 0, dplus: 0, runs: 0 } }); };
const defis = new Defis(jeu), recus = []; defis.on((d) => recus.push(d.id));
const prix = Object.fromEntries(defis.list().map((d) => [d.id, d.prix])), fiche = (id) => defis.list().find((d) => d.id === id);

/* ---------- pilote à la main : place les véhicules sans physique, une image toutes les 1/30 s ---------- */
class Main {
  constructor(map, { n = 1, mode = n > 1 ? 'duo' : 'solo', me = null, kinds = ['local', 'local'], demo = false, up } = {}) { this.o = { map, mode, me, demo, players: Array.from({ length: n }, (_, i) => ({ car: carList[i].id, color: i, kind: kinds[i], up })) }; this.neuf(); }
  neuf() { jeu.prepare(this.o); if (!this.o.demo) jeu.go(); return this; }
  get T() { return jeu.course.t; } get W() { return jeu.world; } get col() { return this.T.col; }
  c(i = 0) { return jeu.cars[i]; }
  sec(mot) { const M = this.T.marks.filter((m) => m.s < this.col), k = M.findIndex((m) => mot.test(m.name)); if (k < 0) throw new Error('section absente : ' + mot); return [M[k].s, M[k + 1]?.s ?? this.col]; }
  image(dt = 1 / 30) { this.W.t += dt; jeu.elapsed += dt; jeu.emit('frame', dt); return this; }
  attend(t, fn) { for (let u = 0; u < t; u += 1 / 30) { fn?.(this.c()); this.image(); } return this; }
  pose(s, i = 0, h = 0) { const c = this.c(i); c.p[0] = s; c.p[1] = this.T.baseH(s) + this.W.ride(c) + h; c.stat.max = Math.max(c.stat.max, s); return this; }
  /** Roule jusqu'à s (tous les véhicules de `i`) ; fn(véhicule, s) à chaque image pour truquer l'état. */
  va(s, { v = 14, i = [0], l = null, fn = null, ecart = 0 } = {}) {
    const dt = 1 / 30; for (let fini = false; !fini;) { fini = true; i.forEach((k, n) => { const c = this.c(k), but = s - n * ecart; if (c.p[0] < but) { this.pose(Math.min(but, c.p[0] + v * dt), k); c.v[0] = v; if (l !== null) c.p[2] = l; c.ground = c.wheels.length; c.airT = 0; if (c.p[0] < but) fini = false; } fn?.(c, c.p[0]); }); this.image(dt); } return this;
  }
  ev(k, d = {}) { this.W.emit(k, d); return this; }
  ko(i = 0, why = 'tete') { this.W.knock(this.c(i), why); return this; }
  bidon(low = 0.4, i = 0) { const p = { id: 'test', kind: 'bidon', s: this.c(i).p[0], l: 0 }; this.c(i).fuel = low; this.W.grab(p, this.c(i), 1 << i); return this; }
  /** Un saut : `t` secondes en l'air, puis réception (ou pas). */
  saut(t, { tonneaux = 0, v = 14, h = 1, recu = true, i = 0 } = {}) { const c = this.c(i); c.ground = 0; for (let u = 0; u < t; u += 1 / 30) { c.airT = u + 1 / 30; this.pose(c.p[0] + v / 30, i, h); this.image(); } for (let k = 0; k < tonneaux; k++) this.ev('tonneau', { v: c, dir: 1 }); c.ground = 4; if (t > 0.55) this.ev('vol', { v: c, t }); c.airT = 0; if (recu) this.attend(0.8); else this.attend(0.3).ko(i); return this; }
  fin() { jeu.finish(); return this; }
}

/* ---------- scénarios : [réussite, …ratés proches] ---------- */
const eau = (v) => (c) => { c.wet = v; }, roues = (m, o) => m.c().wheels.forEach((w) => Object.assign(w, { on: true, sol: null, surf: null, ...o })), presses = (m) => m.T.solids.filter((q) => q.crush);
const dalle = (m) => m.T.surfaces.find((z) => z.name === 'dalle'), tablier = (m) => m.T.solids.find((q) => q.kind === 'pont'), ponts = (m) => { const L = []; for (const o of m.T.solids.filter((q) => q.kind === 'pont')) if (!L.some((q) => Math.abs(q.s - o.s) < 20)) L.push(o); return L; };
const traverse = (m, o) => { m.va(o.s - o.hx - 1, { l: o.l }); roues(m, { sol: o }); m.va(o.s + o.hx); roues(m); return m.va(o.s + 18); }; // passe sur un pont de neige
const SC = {
  'meleze-1': ['meleze', (m) => m.va(m.sec(/troncs/)[0] + 1), (m) => m.va(m.sec(/troncs/)[0] - 5)],
  'meleze-2': ['meleze', (m) => m.va(m.sec(/troncs/)[1] + 1),
    (m) => { const [a, b] = m.sec(/troncs/); m.va((a + b) / 2).ev('choc', { v: m.c(), vi: 3, sol: m.T.solids.find((o) => o.type === 'log') }).va(b + 1); }, (m) => { const [a, b] = m.sec(/troncs/); m.pose(a + 30).image().va(b + 1); }, (m) => { const [a, b] = m.sec(/troncs/); m.va(a + 40).ko(); m.W.revive(m.c(), a + 60, 0, 1); m.va(b + 1); }],
  'meleze-3': ['meleze', (m) => m.va(dalle(m).s0 - 3).va(dalle(m).s1 + 1, { l: dalle(m).l0 + 1 }), (m) => { const D = dalle(m); m.va(D.s0 - 3).va((D.s0 + D.s1) / 2, { l: D.l0 + 1 }).va(D.s1 + 1, { l: -2 }); }],
  'meleze-4': ['meleze', (m) => m.va(m.col + 1), (m) => m.va(400).ko(), (m) => m.va(500).ev('atout', { v: m.c() }).va(m.col + 1), (m) => { save.edel = 500; m.va(300).bidon().va(400).ko().attend(0.1).fin(); verif('refuge accepté', jeu.refuge()); m.va(m.col + 1); }],
  'marees-1': ['marees', (m) => m.va(m.sec(/Guet/)[0] + 40, { fn: eau(0) }), (m) => m.va(m.sec(/Souffleurs/)[0], { fn: eau(0.1) })],
  'marees-2': ['marees', (m) => m.va(m.sec(/Barques/)[1] + 1, { fn: eau(0) }), (m) => { const [a, b] = m.sec(/Barques/); m.va(a + 20, { fn: eau(0) }).va(a + 21, { fn: eau(0.2) }).va(b + 1, { fn: eau(0) }); }],
  'marees-3': ['marees', (m) => franchir(m, true, 1.2), (m) => franchir(m, false, 1.2), (m) => franchir(m, true, -2)],
  'marees-4': ['marees', (m) => m.va(900, { fn: eau(0) }).va(920, { fn: eau(0.1) }).va(m.col + 1, { fn: eau(0) }), (m) => m.va(900, { fn: eau(0) }).va(935, { fn: eau(0.1) }).va(m.col + 1, { fn: eau(0) }), (m) => m.va(900, { fn: eau(0) }).ko().va(m.col + 1)],
  'orgues-1': ['orgues', (m) => m.va(m.sec(/Dunes/)[1] + 1, { l: 2.8 }), (m) => { const [a, b] = m.sec(/Dunes/); m.va(a + 200).va(a + 201, { l: 3.3 }).va(b + 1, { l: 0 }); }, (m) => { const [a, b] = m.sec(/Dunes/); m.pose(a + 5).image().va(b + 1); }, (m) => { const [a, b] = m.sec(/Dunes/); m.va(a + 40).ko(); m.W.revive(m.c(), a + 60, 0, 1); m.va(b + 1); }],
  'orgues-2': ['orgues', (m) => { m.T.fields = []; m.va(m.sec(/Tornade/)[1] + 1); }, (m) => { const [a, b] = m.sec(/Tornade/); tourbillon(m, a); m.T.fields = []; m.va(b + 1); }, (m) => { const [a, b] = m.sec(/Tornade/); m.T.fields = []; m.pose(a + 5).image().va(b + 1); }],
  'orgues-3': ['orgues', (m) => colonne(m, 1), (m) => colonne(m, 1, false), (m) => colonne(m, 0).saut(1.4, { tonneaux: 1 }), (m) => m.va(150).saut(1.5, { tonneaux: 1 })],
  'orgues-4': ['orgues', (m) => rafales(m, 6).va(m.col + 1), (m) => rafales(m, 8).va(m.col + 1), (m) => rafales(m, 2).va(900).ko().va(m.col + 1)],
  'lanternes-1': ['lanternes', (m) => coiffer(m, 4), (m) => coiffer(m, 3), (m) => { const o = chapeaux(m)[0]; for (let k = 0; k < 4; k++) { m.pose(o.s - o.r - 2).image(); m.va(o.s + o.r + 3, { l: o.l }); } }, (m) => { const o = chapeaux(m)[3]; coiffer(m, 3).va(o.s, { l: o.l }).ko(0, 'retourne').attend(1); }],
  'lanternes-2': ['lanternes', (m) => m.va(m.sec(/Étang/)[1] + 1, { fn: eau(0) }), (m) => { const [a, b] = m.sec(/Étang/); m.va(a + 30, { fn: eau(0) }).va(a + 31, { fn: eau(0.1) }).va(b + 1, { fn: eau(0) }); }, (m) => { const [a, b] = m.sec(/Étang/); m.pose(a + 5).image().va(b + 1, { fn: eau(0) }); }],
  'lanternes-3': ['lanternes', (m) => champignon(m, 2), (m) => champignon(m, 1).saut(1.4, { tonneaux: 1 }), (m) => champignon(m, 2, false), (m) => m.va(200).saut(1.8, { tonneaux: 2 })],
  'lanternes-4': ['lanternes', (m) => m.va(m.col + 1), (m) => { m.va(700).c().input.brake = 1; m.image().c().input.brake = 0; m.va(m.col + 1); }, (m) => m.va(700).ko().va(m.col + 1)],
  'carriere-1': ['carriere', (m) => { for (const o of presses(m).slice(0, 3)) m.va(o.s + 4, { l: o.l }); }, (m) => { for (const o of presses(m).slice(0, 2)) m.va(o.s + 4, { l: o.l }); }, (m) => { const P = presses(m); m.va(P[0].s + 4, { l: P[0].l }).va(P[1].s + 4, { l: P[1].l }).va(P[2].s, { l: P[2].l }).ko(0, 'ecrase').attend(1); }, (m) => { presses(m).slice(0, 3).forEach((o, k) => m.va(o.s + 4, { l: k ? o.l : -Math.sign(o.l) * 3 })); }],
  'carriere-2': ['carriere', (m) => m.va(m.sec(/Presses/)[1] + 1, { v: 9 }), (m) => { const [a, b] = m.sec(/Presses/); m.va(a + 50, { v: 9 }).va(a + 52, { v: 3 }).va(b + 1, { v: 9 }); }],
  'carriere-3': ['carriere', (m) => tapis(m).saut(1.3), (m) => tapis(m).saut(1.3, { recu: false }), (m) => tapis(m).saut(0.9), (m) => m.va(200).saut(1.6), (m) => tapis(m, 20).saut(1.6)],
  'carriere-4': ['carriere', (m) => m.va(m.col + 1, { v: 18 }), (m) => m.va(m.col + 1, { v: 9 }), (m) => m.va(900, { v: 18 }).ko().va(m.col + 1, { v: 18 })],
  'seracs-1': ['seracs', (m) => { for (const o of ponts(m).slice(0, 2)) traverse(m, o); }, (m) => { const o = ponts(m)[0]; traverse(m, o); m.pose(o.s - 20).image(); traverse(m, o); }, (m) => { const P = ponts(m); traverse(m, P[0]).va(P[1].s); roues(m, { sol: P[1] }); m.attend(0.3); roues(m); m.ko(0, 'chute').attend(0.5); }, (m) => m.va(m.col)],
  'seracs-2': ['seracs', (m) => m.va(m.sec(/Avalanche/)[1] + 1), (m) => { const [a, b] = m.sec(/Avalanche/), h = m.T.hazards.find((q) => q.kind === 'avalanche'), f = h.s1; m.va(a + 40); h.s1 = () => a + 60; m.va(a + 80); h.s1 = f; m.va(b + 1); }],
  'seracs-3': ['seracs', (m) => { m.c().input.gas = 1; m.va(m.sec(/Damier/)[1] + 1); }, (m) => { const [a, b] = m.sec(/Damier/), I = m.c().input; I.gas = 1; m.va(a + 30); I.brake = 1; m.image(); I.brake = 0; m.va(b + 1); }, (m) => { const [a, b] = m.sec(/Damier/), I = m.c().input; I.gas = 1; m.va(a + 60); I.gas = 0; m.image(); I.gas = 1; m.va(b + 1); }],
  'seracs-4': ['seracs', (m) => bidons(m, 2), (m) => bidons(m, 1), (m) => { bidons(m, 2, 900).ko().va(m.col + 1); }],
  'chaudiere-1': ['chaudiere', (m) => geyser(m, 4), (m) => geyser(m, 1.5), (m) => geyser(m, 4, 0, false), (m) => m.va(150).saut(1.5, { h: 4 })],
  'chaudiere-2': ['chaudiere', (m) => m.va(m.sec(/Pulsations/)[1] + 1, { fn: eau(0) }), (m) => { const [a, b] = m.sec(/Pulsations/); m.va(a + 90, { fn: eau(0) }).va(a + 91, { fn: eau(0.1) }).va(b + 1, { fn: eau(0) }); }],
  'chaudiere-3': ['chaudiere', (m) => geyser(m, 4, 2), (m) => geyser(m, 4, 1).saut(1.4, { tonneaux: 1 }), (m) => geyser(m, 4, 2, false), (m) => m.va(150).saut(1.5, { tonneaux: 2 })],
  'chaudiere-4': ['chaudiere', (m) => m.va(m.col + 402), (m) => m.va(m.col + 380), (m) => m.va(m.col + 100).ko().va(m.col + 402)],
  'horloge-1': ['horloge', (m) => { const [a, b] = m.sec(/Balanciers/); m.va(a + 50).ev('choc', { v: m.c(), vi: 3, sol: null }).va(b + 1); }, (m) => { const [a, b] = m.sec(/Balanciers/); m.va(a + 50).ev('choc', { v: m.c(), vi: 3, sol: m.T.solids.find((o) => o.kind === 'lentille') }).va(b + 1); }, (m) => { const [a, b] = m.sec(/Balanciers/); m.pose(a + 5).image().va(b + 1); }],
  'horloge-2': ['horloge', (m) => tourner(m), (m) => tourner(m, { v: 9 }), (m) => tourner(m, { attente: 8 }), (m) => tourner(m, { dessus: false })],
  'horloge-3': ['horloge', (m) => ressort(m).saut(2.4), (m) => ressort(m).saut(2.4, { recu: false }), (m) => ressort(m).saut(1.8), (m) => m.va(200).saut(2.6), (m) => ressort(m, 20).saut(2.6)],
  'horloge-4': ['horloge', (m) => m.va(m.col + 1, { v: 14 }), (m) => m.va(m.col + 1, { v: 12.5 }), (m) => m.va(900, { v: 18 }).ko().va(m.col + 1, { v: 18 })],
  'cordee-1': ['meleze', (m) => m.va(100, { i: [0, 1] }).ev('declenche', { id: m.T.gates[0].id }), (m) => m.ev('declenche', { id: 'planche1' }), (m) => m.ko(1).ev('declenche', { id: m.T.gates[0].id })],
  'cordee-2': ['meleze', (m) => m.va(100, { i: [0, 1] }).ko(1).va(140).bidon(0.4, 0), (m) => m.va(100, { i: [0, 1] }).bidon(0.4, 0), (m) => { m.va(100, { i: [0, 1] }); m.c(1).ko = 'abandon'; m.W.coop = false; m.bidon(0.4, 0); }, (m) => { save.edel = 500; m.va(100, { i: [0, 1] }).bidon().ko(1).ko(0).attend(0.1).fin(); verif('refuge accepté', jeu.refuge()); m.attend(1); }],
  'cordee-3': ['meleze', (m) => { m.c(0).stat.tow = 160; m.c(1).stat.tow = 60; m.image(); m.neuf(); m.c(1).stat.tow = 90; m.image(); }, (m) => { m.c(0).stat.tow = 200; m.image().fin(); m.neuf(); m.c(0).stat.tow = 90; m.image(); }],
  'cordee-4': ['marees', (m) => encordes(m, -5, 10), (m) => encordes(m, 8, 10), (m) => { const [, b] = mur(m); encordes(m, -5, -2); m.W.rope.on = false; m.image(); m.W.rope.on = true; m.va(b + 10, { i: [0, 1], ecart: 6 }); }],
  'cordee-5': ['meleze', (m) => m.va(m.col + 20, { i: [0, 1], ecart: 10 }), (m) => m.va(60).va(m.col + 60, { i: [0, 1], ecart: 45 }), (m) => { m.va(m.col - 30, { i: [0, 1], ecart: 10 }).ko(1).va(m.col + 5); m.W.revive(m.c(1), m.col + 1, 2, 1); m.attend(1); }],
  'partout-1': ['meleze', (m) => m.va(100).bidon(0.04), (m) => m.va(100).bidon(0.06)],
  'partout-2': ['meleze', (m) => cabre(m, 2.7), (m) => { cabre(m, 2).c().whT = 0; cabre(m, 2); }],
  'partout-3': ['meleze', (m) => m.va(100).saut(2.6), (m) => m.va(100).saut(2.35), (m) => m.va(100).saut(2.8, { recu: false })],
  'partout-4': ['meleze', (m) => m.va(100).saut(1.4, { tonneaux: 1 }).saut(2, { tonneaux: 2 }), (m) => m.va(100).saut(1.4, { tonneaux: 1 }).saut(1.4, { tonneaux: 1 }).saut(1.4, { tonneaux: 1, recu: false }), (m) => m.va(100).saut(1.4, { tonneaux: 2 }).neuf().va(100).saut(1.4, { tonneaux: 1 })],
  'partout-5': ['chaudiere', (m) => cumul(m, 8), (m) => cumul(m, 5)],
};
/** Passe le chenal du pont tournant à h m du tablier, en roulant dessus ou en le survolant. */
function franchir(m, dessus, h) { const o = tablier(m); m.va(o.s - o.hx - 1); roues(m, { sol: dessus ? o : null }); return m.va(o.s + o.hx + 1, { fn: (c) => { c.p[1] = o.y + h; } }); }
/** Premier mur d'au moins 12 m à 45 %. */
function mur(m) { let a = null; for (let s = 24; s < m.col; s++) { if (m.T.slope(s, 2) >= 0.4) a ??= s; else if (a !== null) { if (s - a >= 12) return [a, s]; a = null; } } throw new Error('aucun mur à 40 %'); }
function encordes(m, da, db) { const [a, b] = mur(m); m.va(a + da, { i: [0, 1], ecart: 6 }); m.W.rope.on = true; return m.va(b + db, { i: [0, 1], ecart: 6 }); }
function cabre(m, t) { m.c().whT = 0; return m.attend(t, (c) => { c.whT += 1 / 30; }); }
function cumul(m, n) { for (let i = 0; i < n; i++) { m.va(m.col, { v: 60 }).fin(); m.neuf(); } }
/** Prend tous les bidons sauf `n`, puis file jusqu'à s (le col). */
function bidons(m, n, s = m.col + 1) { const B = m.T.pickups.filter((p) => p.kind === 'bidon' && p.s < m.col); for (const p of B.slice(n)) if (p.s < s) { m.va(p.s); m.W.taken[p.id] = 1; } return m.va(s); }
/** Roule jusqu'au bout du premier tapis roulant favorable, puis `plus` mètres après. */
function tapis(m, plus = 0) { const z = m.T.surfaces.find((q) => q.push > 0); m.va(z.s1 - 2); roues(m, { surf: z }); m.va(z.s1); roues(m); return m.va(z.s1 + 6 + plus); }
/** Pris par la première tornade après a, quand elle souffle assez pour soulever. */
function tourbillon(m, a) { const f = m.T.fields.find((q) => q.s0 > a), s = (f.s0 + f.s1) / 2, G = { x: 0, y: 0, z: 0 }, c = m.c(); m.va(s - 1); m.pose(s); for (let k = 0; k < 2000 && G.y < 15; k++) { G.x = G.y = G.z = 0; m.W.t += 0.02; c.p[2] = (k % 17) / 2 - 4; m.W.fieldAt(s, c.p[1], c.p[2], G, 1); } verif('tornade active', G.y >= 15); m.image(1 / 120); c.p[2] = 0; return m; }
/** Dans la colonne d'air de La Soufflerie, à 3 m du sol. */
function colonne(m, tonneaux, recu = true) { const o = m.T.deco.find((q) => q.kind === 'ascendance'); m.va(o.s - 1).c().ground = 0; m.pose(o.s, 0, 3).image(); return m.saut(1.4, { h: 3, tonneaux, recu, v: 8 }); }
/** Roule t secondes dans un vent de travers continu (et nulle part ailleurs). */
function rafales(m, t) { m.T.fields = [{ s0: 400, s1: 400 + 14 * t, f: (T, s, y, l, o) => { o.z = 6; } }]; return m.va(410 + 14 * t); }
const chapeaux = (m) => m.T.solids.filter((o) => o.kind === 'trampoline').sort((p, q) => p.s - q.s);
/** Passe sur les n premiers chapeaux. */
function coiffer(m, n) { for (const o of chapeaux(m).slice(0, n)) m.va(o.s + o.r + 3, { l: o.l }); return m; }
/** Projeté par le premier chapeau. */
function champignon(m, tonneaux, recu = true) { const o = chapeaux(m)[0]; m.va(o.s, { l: o.l }).c().ground = 0; return m.image().saut(1.8, { tonneaux, recu }); }
/** Traverse la section de L'Aiguille, sur l'aiguille ou à côté. */
function tourner(m, { v = 14, attente = 0, dessus = true } = {}) { const b = m.sec(/Aiguille/)[1], o = m.T.solids.find((q) => q.kind === 'aiguille'); m.va(o.s - 8, { v }).attend(attente); roues(m, { sol: dessus ? o : null }); m.va(o.s + 8, { v }); roues(m); return m.va(b + 1, { v }); }
/** Roule sur la plaque du grand ressort, puis `plus` mètres après. */
function ressort(m, plus = 0) { const f = m.T.fields[0]; return m.va(f.s1 + 2 + plus); }
/** Soulevé à h m par le premier geyser venu. */
function geyser(m, h, tonneaux = 0, recu = true) {
  const f = m.T.fields[0], s = (f.s0 + f.s1) / 2, G = { x: 0, y: 0, z: 0 }, c = m.c(); m.va(s - 1); for (let k = 0; k < 800 && G.y < 15; k++) { G.x = G.y = G.z = 0; c.p[2] = (k % 17) / 2 - 4; m.W.fieldAt(s, c.p[1], c.p[2], G, 1); if (G.y < 15) m.W.t += 0.03; }
  verif('geyser actif', G.y >= 15); m.pose(s, 0, 0.3); c.ground = 0; m.image(1 / 120); return m.saut(1.4, { h, tonneaux, recu, v: 6 });
}

if (!args.includes('--bot') && !args.includes('--eco')) {
  const L = defis.list(); console.log(`${L.length} défis`); verif('identifiants uniques', new Set(L.map((d) => d.id)).size === L.length); verif('un scénario par défi', L.every((d) => SC[d.id]), L.filter((d) => !SC[d.id]).map((d) => d.id).join());
  for (const d of L) verif('fiche ' + d.id, d.titre.length <= 28 && /^[A-ZÀÉÊ][^'"]*\.$/.test(d.texte) && d.texte.length <= 110 && d.prix > 0 && typeof d.coop === 'boolean' && d.progres === 0 && !d.fait, JSON.stringify(d));
  for (const m of mapList) { const l = defis.list(m.id); verif('liste ' + m.id, l.length === 14 && l.filter((d) => d.groupe === 'col').length === 4 && l.filter((d) => d.coop).length === 5); new Main(m.id, { n: 2 }); verif('sections de ' + m.id, !defis.R.replis.length, 'repli sur une fraction : ' + defis.R.replis.join()); }

  for (const [id, [map, ok, ...non]] of Object.entries(SC)) {
    if (!fiche(id)) continue; const n = fiche(id).coop ? 2 : 1, joue = (f, k) => { effacer(); recus.length = 0; try { f(new Main(map, { n })); } catch (e) { verif(id + ' ' + k, false, e.stack.split('\n').slice(0, 3).join(' | ')); } };
    joue(ok, 'réussite'); const e = save.edel, du = recus.reduce((a, q) => a + prix[q], 0); verif(id + ' réussit', recus.filter((q) => q === id).length === 1 && fiche(id).fait && fiche(id).progres === 1, JSON.stringify({ recus, p: fiche(id).progres }));
    if (!['cordee-2', 'partout-5'].includes(id)) verif(id + ' crédité une fois', e === du, `${e} ≠ ${du}`); recus.length = 0; const avant = save.edel; try { ok(new Main(map, { n })); } catch { /* déjà signalé */ } verif(id + ' pas recrédité', !recus.includes(id) && save.edel - avant === recus.reduce((a, q) => a + prix[q], 0) + (id === 'partout-5' ? 0 : 0), JSON.stringify(recus));
    non.forEach((f, k) => { joue(f, 'raté ' + (k + 1)); verif(`${id} raté ${k + 1}`, !recus.includes(id) && !fiche(id).fait && fiche(id).progres < 1, JSON.stringify(recus)); });
  }
  /* sections ou objets disparus : repli sur une fraction du parcours */
  for (const [id, prep] of Object.entries({ 'meleze-1': null, 'meleze-2': null, 'meleze-3': (T) => { T.surfaces = T.surfaces.filter((z) => z.name !== 'dalle'); }, 'marees-2': null, 'marees-3': (T) => { T.solids = T.solids.filter((o) => o.kind !== 'pont'); }, 'orgues-1': null, 'orgues-2': (T) => { T.fields = []; }, 'lanternes-2': null, 'horloge-1': null, 'horloge-2': (T) => { T.solids = T.solids.filter((o) => o.kind !== 'aiguille'); }, 'carriere-2': null, 'seracs-2': null, 'seracs-3': null, 'chaudiere-2': null })) {
    effacer(); recus.length = 0; const m = new Main(id.split('-')[0]); m.T.marks = []; prep?.(m.T); defis.fermer(); defis.ouvrir(); verif(id + ' se replie', defis.R.replis.length > 0); m.c().input.gas = 1; m.va(m.col + 1, { l: 3, fn: eau(0) }); verif(id + ' réussit sans sa section', recus.includes(id));
  }
  /* règles communes */
  effacer(); recus.length = 0; new Main('meleze', { demo: 'bot' }).bidon(0.01).saut(3); verif('démo ignorée', !recus.length && !defis.R);
  effacer(); recus.length = 0; new Main('meleze', { n: 2, mode: 'ia', kinds: ['local', 'ia'] }).bidon(0.01, 1); verif('exploit de l\'IA ignoré', !recus.length); new Main('meleze', { n: 2, mode: 'ia', kinds: ['local', 'ia'] }).bidon(0.01, 0); verif('exploit du joueur avec IA compté', recus.join() === 'partout-1');
  for (const me of [0, 1]) { effacer(); recus.length = 0; const m = new Main('meleze', { n: 2, mode: 'net', me, kinds: me ? ['net', 'local'] : ['local', 'net'] }); m.ev('bidon', { v: m.c(1 - me), p: { s: 50 }, low: 0.01 }); verif('équipier en ligne ignoré ' + me, !recus.length); m.ev('bidon', { v: m.c(me), p: { s: 50 }, low: 0.01 }); verif('joueur en ligne compté ' + me, recus.join() === 'partout-1'); }
  effacer(); recus.length = 0; { const m = new Main('meleze'); jeu.prepare({ ...m.o, from: 1500 }); jeu.go(); m.va(m.col + 1); verif('départ avancé : pas de défi « d\'une traite »', !recus.includes('meleze-4')); }
  effacer(); recus.length = 0; new Main('meleze', { n: 2 }).bidon(0.01, 1); verif('second joueur local compté', recus.join() === 'partout-1');
  effacer(); { const m = new Main('chaudiere', { n: 2, mode: 'ia', kinds: ['local', 'ia'] }).va(100).ko(); m.W.revive(m.c(), 1500, 0, 1); m.pose(1500).image().va(1510); verif('trajet en secours hors D+', fiche('partout-5').progres * 4000 < 60, fiche('partout-5').progres * 4000); }
  effacer(); recus.length = 0; { const off = defis.on(() => recus.push('x')); off(); new Main('meleze').bidon(0.01); verif('désabonnement', recus.join() === 'partout-1'); }
  effacer(); { const m = new Main('meleze').va(200); m.fin(); const p = fiche('meleze-1').progres; verif('progrès gardé', p > 0.2 && p < 1 && save.defis['meleze-1'] > 0.2, p); jeu.quit(); new Main('meleze'); verif('progrès gardé à la partie suivante', Math.abs(fiche('meleze-1').progres - p) < 1e-3); }
  { new Main('meleze', { n: 2 }); const t0 = performance.now(), N = 60000; for (let i = 0; i < N; i++) { jeu.world.t += 1 / 60; jeu.emit('frame', 1 / 60); } const us = (performance.now() - t0) / N * 1000; console.log(`coût du suivi : ${us.toFixed(1)} µs par image (${defis.R.suivis.length} suivis)`); verif('coût par image', us < 60, us); }
  verif('aucun défi en panne', !pannes.length, pannes.slice(0, 3).join(' | '));
}

/* ---------- vraies parties, conduites par le bot ---------- */
/** Joue une partie complète avec la boucle du jeu ; `bourde` = maladresses par seconde. Renvoie { r, gagnes }. */
function partie(map, car, { max = 240, plans = 12, seed = 1, horizon = 1.4, every = 0.12, bourde = 0 } = {}) {
  jeu.prepare({ map, players: [{ car, color: 0, kind: 'local' }] }); jeu.go(); recus.length = 0; const W = jeu.world, v = jeu.cars[0], bot = new Bot(W, v, { plans, seed, horizon, every }), pas = W.step.bind(W); let j = 0, fin = 0, I = null, r = null, s = 0, t = 0;
  W.step = (dt) => { if (W.t < fin) Object.assign(v.input, I); else { bot.drive(); if (bourde && hash(seed, ++j) < bourde * dt) { fin = W.t + 0.35 + 0.5 * hash(seed, j, 9); const q = hash(seed, j, 8); I = q < 0.45 ? { gas: 1, brake: 0, steer: 0 } : q < 0.7 ? { gas: 0, brake: 1, steer: 0 } : { gas: 1, brake: 0, steer: q < 0.85 ? -1 : 1 }; } } pas(dt); };
  const off = jeu.on('fin', (x) => { r = x; }); let now = jeu.last; while (jeu.state === 'course' && jeu.elapsed < max) { jeu.loop(now += 1000 / 60); if (jeu.elapsed - t > 25) { if (v.stat.max - s < 4) break; s = v.stat.max; t = jeu.elapsed; } } if (jeu.state === 'course') jeu.finish(); off(); return { r, gagnes: [...recus] };
}
const somme = (L) => L.reduce((a, q) => a + prix[q], 0);
if (args.includes('--eco')) { // achète dès que possible l'amélioration la moins chère
  effacer(); const N = +opt('eco', 20) || 20, car = opt('cars', carList[0].id), CLES = ['moteur', 'pneus', 'suspension', 'reservoir'], niv = () => CLES.reduce((a, c) => a + levels(car)[c], 0); let ramasse = 0, primes = 0, premier = 0;
  for (let k = 0; k < N; k++) {
    const map = mapList[(k >> 2) % mapList.length].id, u = Math.min(1, k / 20), { r, gagnes } = partie(map, car, { max: 200, seed: k * 31 + 1, plans: 9, horizon: 0.58 + 0.12 * u, every: 0.42 - 0.08 * u, bourde: 0.45 - 0.23 * u }); ramasse += r.edel; primes += somme(gagnes);
    for (;;) { const c = CLES.reduce((a, b) => (levels(car)[b] < levels(car)[a] ? b : a)); if (!buy(car, c)) break; premier ||= k + 1; } console.log(`partie ${k + 1} ${map} : ${r.dist} m, ${r.edel} edelweiss${gagnes.length ? ', ' + gagnes.map((g) => `${g} +${prix[g]}`).join(', ') : ''} → bourse ${save.edel}, ${niv()} niveaux sur 20`);
  }
  console.log(`${N} parties : ${ramasse} ramassés (${(ramasse / N).toFixed(0)} par partie) + ${primes} de primes ; premier achat partie ${premier || '—'} ; véhicule complet = ${4 * [0, 1, 2, 3, 4].reduce((a, l) => a + price(l), 0)} edelweiss`); process.exit(0);
}
{
  const bot = args.includes('--bot'), M = bot && args[args.indexOf('--bot') + 1] && !args[args.indexOf('--bot') + 1].startsWith('--') ? args[args.indexOf('--bot') + 1].split(',') : bot ? mapList.map((m) => m.id) : ['meleze'], C = opt('cars', carList[0].id).split(',');
  for (const map of M) for (const car of C) {
    effacer(); const T0 = performance.now(), { r, gagnes } = partie(map, car, { max: +opt('max', bot ? 240 : 45) }), du = somme(gagnes), L = defis.list(map).filter((d) => !d.coop);
    console.log(`bot ${map} ${car} : ${r.dist} m, D+ ${r.dplus}, ${r.edel} edelweiss, ${r.time.toFixed(0)} s${r.cars[0].why ? ', ' + r.cars[0].why : ''} (${((performance.now() - T0) / 1000).toFixed(0)} s de calcul)\n   ${L.map((d) => `${d.id} ${d.fait ? 'OK' : (d.progres * 100).toFixed(0) + '%'}`).join(' · ')}`);
    verif('crédit de la partie', save.edel === r.edel + du, `${save.edel} ≠ ${r.edel} + ${du}`); if (!fiche('partout-5').fait) verif('D+ cumulé = D+ du jeu', Math.abs(fiche('partout-5').progres * 4000 - r.dplus) < 1.5, `${fiche('partout-5').progres * 4000} / ${r.dplus}`); verif('aucun défi en panne', !pannes.length, pannes.slice(0, 3).join(' | '));
  }
}
console.log(rates ? `ÉCHEC : ${rates} vérifications ratées, ${bons} bonnes` : `OK : ${bons} vérifications`); process.exit(rates ? 1 : 0);
