// Cordée en ligne à deux : salon à code, horloge commune, véhicule distant, état partagé.
// Transport : uniquement la présence de la salle (état absolu, ~30 envois/s, des paquets peuvent sauter).
// - Chacun simule SON véhicule, qui fait foi, et publie son état daté en temps de course (world.t, commun aux deux).
// - L'autre véhicule (« l'ombre ») est simulé ici aussi, avec ses dernières commandes connues. À chaque paquet, on rejoue la
//   physique depuis l'instant du paquet jusqu'à maintenant, chocs et corde compris, et l'écart est résorbé en ~0,1 s.
// - Les faits (bidon, déclencheur, corde, départ…) passent par un journal numéroté et acquitté : une fois, dans l'ordre.
// Pour l'interface : state, code, isHost, me, mate, pick, want (ma demande), why (message en français), countdown (s avant le feu).
import { relais } from './relais.js';
import { World, DT } from '../core/world.js';
import { Vehicle } from '../core/vehicle.js';
import { clamp } from '../core/math.js';
import { maps, cars } from '../catalogue.js';
import { save, persist, levels, styleDe } from '../save.js';
import { styleSur } from '../style.js';

const V = 1, LETTRES = 'BCDFGHJKLMNPQRSTVWXZ', RIEN = () => {};                          // ni O/0/I/1, ni voyelle (pas de mot malheureux)
const KO = ['', 'tete', 'retourne', 'chute', 'panne', 'noye', 'brule', 'ecrase', 'avalanche', 'abandon'], FIG = ['atout', 'sec', 'vol', 'tonneau', 'cabre'];
const UP = ['moteur', 'pneus', 'suspension', 'reservoir'], VEUX = [null, 'rejouer', 'refuge'];
const DIT = { limit_reached: 'Trop de salons ouverts, réessaie dans un instant.', upstream_error: 'Connexion perdue, réessaie.' }, FINI = /^(not_|revoked|capability_|transform)/;
const ENV = {
  use: () => relais(), now: () => performance.now(), wall: () => Date.now(), later: (f, ms) => setTimeout(f, ms),
  every: (f, ms) => { const i = setInterval(f, ms); return () => clearInterval(i); },
};
// Tout ce qui arrive est vérifié : un champ hors bornes fait jeter le paquet (ou l'événement).
const faux = () => { throw new RangeError('champ invalide'); };
const nb = (x, a, b) => (typeof x === 'number' && x >= a && x <= b ? x : faux());
const cle = (T, x) => (typeof x === 'string' && Object.hasOwn(T, x) ? x : faux());
const nom = (x) => (typeof x === 'string' && /^[A-Za-z][\w.-]{0,30}$/.test(x) ? x : faux());
const ent = (x, k = 1) => Math.round(x * k);
// Le style suit la fiche (6 signes) ; absent ou douteux, c'est le style d'origine. is = sa place : 6 au départ, 9 dans la carte.
const lireFiche = (a, is = 6) => ({ style: styleSur(a[is]), car: cle(cars, a[0]), color: nb(a[1], 0, 9) | 0, up: Object.fromEntries(UP.map((k, i) => [k, nb(a[2 + i], 0, 5) | 0])) });
const ecrireFiche = (p) => [p.car, p.color, ...UP.map((k) => p.up[k] || 0)];

/* ---------- horloge commune ---------- */
/** Décalage d'horloge (l'autre − moi) d'après le trajet le plus rapide jamais vu dans chaque sens : NTP à filtre de minimum.
 *  Le minimum fuit de 0,1 ms/s, de quoi suivre la dérive de deux quartz sans oublier un bon trajet. */
class Horloge {
  constructor() { this.a = Infinity; this.tr = -1e9; this.n = 0; this.off = 0; this.sur = false; this.lag = null; }
  get mien() { return this.a < Infinity ? this.a : null; }
  /** te = départ (son horloge), tr = arrivée (la mienne), sien = son meilleur trajet dans l'autre sens (null s'il n'en a pas) */
  note(te, tr, sien) {
    const d = tr - te, dt = tr - this.tr; this.tr = tr; if (dt > 3000) { this.a = Infinity; this.n = 0; }   // long silence : une horloge a pu dormir
    this.a = Math.min(this.a + dt * 1e-4, d); if (sien === null) return; if (++this.n > 12) this.sur = true;
    if (!this.sur || this.n > 12) this.off = (sien - this.a) / 2; const l = Math.max(0, d + this.off); this.lag = this.lag === null ? l : this.lag + (l - this.lag) * 0.08;
  }
}

/* ---------- véhicule distant ---------- */
const N = 128, MUET = new Set(FIG), TAU = 0.1;                                          // N = pas gardés pour rejouer (~1 s)
const tourner = (q, a, b, c) => { const [x, y, z, s] = q; q[0] = x + (a * s + b * z - c * y) / 2; q[1] = y + (b * s + c * x - a * z) / 2; q[2] = z + (c * s + a * y - b * x) / 2; q[3] = s - (a * x + b * y + c * z) / 2; const l = 1 / Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] *= l; };

class Ombre {
  constructor(net, W, m, g, up) {
    Object.assign(this, { net, W, m, g, pk: null, neuf: false, saut: false, loin: false, n: 0, vie: 0, vieMoi: 0, espere: -1, espT: 0, koAt: 0, corde: [0, 0, 0], appuis: [], relais: false, vue: net.game.view });
    this.T = new Float64Array(N); this.X = new Float64Array(N * 9); this.D = new Float64Array(9); this.E = new Float64Array(12);
    // banc de rejeu : une copie du véhicule distant, seule dans un monde silencieux (le mien n'y est qu'un figurant)
    const c = this.c = new Vehicle(g.def, up), moi = new Vehicle(m.def); c.idx = g.idx; moi.idx = m.idx; moi.ghost = true; moi.step = RIEN;
    const F = this.F = W.fork(g.idx ? [moi, c] : [c, moi]); for (const k of Object.keys(W)) if (!(k in F)) F[k] = W[k]; F.collide = F.pull = F.touch = F.knock = F.fire = RIEN;
    this.garder(); this.greffer();
  }
  /** Pendant la physique, l'ombre est un vrai corps (elle encaisse et pousse) ; pour tout le reste, elle reste `ghost`. */
  greffer() {
    const { W, g, m, vue } = this, P = World.prototype;
    g.step = (w, dt) => this.pas(dt);
    W.step = (dt) => { g.ghost = false; try { P.step.call(W, dt); } finally { g.ghost = true; } this.net.apres(); };
    W.touch = (v) => { g.ghost = true; P.touch.call(W, v); g.ghost = false; if (v === g) W.terrain.triggers.forEach((q, i) => { if (q.hold && W.held[q.id]) W.held[q.id][g.idx] = this.appuis.includes(i) ? 1 : 0; }); };
    W.knock = (v, why) => { if (v !== g) P.knock.call(W, v, why); };                     // son KO vient de lui
    W.collide = (a, b) => { if (!this.loin) P.collide.call(W, a, b); };                 // gros écart à résorber : on ne balaie pas le joueur
    W.pull = (a, b, dt) => { g.input.rope = 0; P.pull.call(W, a, b, dt); };
    W.rescue = (v, p) => { if (v === m && g.ko) W.revive(g, p.s - 5, v.p[2] > 0 ? -2.2 : 2.2, 0.7); }; // montré tout de suite, confirmé par son prochain état
    W.revive = (o, ...a) => { P.revive.call(W, o, ...a); if (o === m) { this.vieMoi++; return; } this.espere = this.vie + 1; this.espT = W.t + 1.5; this.raz(); };
    W.emit = (y, d = {}) => { if (!this.relais) { if (d.v !== g) this.noter(y, d); else if (MUET.has(y) || (y === 'choc' && Math.abs(g.p[0] - m.p[0]) > 30)) return; } P.emit.call(W, y, d); };
    if (!vue) return; const { shake, frame } = vue; // caméra : ignorer les secousses lointaines, suivre l'équipier quand je suis KO
    if (shake) vue.shake = (v, a) => { if (v !== g || Math.abs(g.p[0] - m.p[0]) < 30) shake.call(vue, v, a); };
    if (frame) vue.frame = (k, dt, o = {}) => frame.call(vue, k, dt, m.ko && m.koT > 1.8 && !g.ko && o.me === m.idx ? { ...o, me: g.idx } : o);
  }
  detacher() { for (const k of ['step', 'touch', 'knock', 'collide', 'pull', 'rescue', 'revive', 'emit']) delete this.W[k]; delete this.g.step; if (this.vue) { delete this.vue.shake; delete this.vue.frame; } this.g.ghost = true; }
  /** L'équipier a décroché : son véhicule sort du monde, la partie devient un solo. `cars` garde ses deux places (indices stables). */
  retirer() {
    this.detacher(); const { W, g, m, vue } = this, a = vue?.actors?.[g.idx]; if (a) { vue.fx?.puff(g.p[0], g.p[1], g.p[2], { n: 14, color: ['#fff3d6', '#c9bfd6'], size: 0.6, up: 2, spread: 2.5, life: 1 }); a.root.visible = false; }
    if (W.rope.on) { W.rope.on = false; W.emit('corde', { on: false }); } W.vehicles = [m]; W.coop = false; for (const h of Object.values(W.held)) h[g.idx] = 0; g.ko ||= 'abandon'; g.koT = 99; g.v.fill(0); g.w.fill(0);
  }
  /* --- mémoire des pas --- */
  garder() { const { D, g } = this; for (let j = 0; j < 3; j++) { D[j] = g.p[j]; D[3 + j] = g.v[j]; D[6 + j] = g.w[j]; } }
  raz() { this.X.fill(0); this.E.fill(0); this.loin = false; this.garder(); }
  /** Un pas de l'ombre : vraie physique + rappel vers la trajectoire reçue. */
  pas(dt) {
    const { g, W, X, D, E } = this, i = this.n++ % N, o = i * 9; this.T[i] = W.t;
    for (let j = 0; j < 3; j++) { X[o + j] = g.p[j] - D[j]; X[o + 3 + j] = g.v[j] - D[3 + j]; X[o + 6 + j] = g.w[j] - D[6 + j]; }  // ce que choc, corde et atouts lui ont fait : à rejouer
    Vehicle.prototype.step.call(g, W, dt); const k = 1 - Math.exp(-dt / TAU); for (let j = 0; j < 3; j++) { g.p[j] += E[j] * k; g.v[j] += E[3 + j] * k; g.w[j] += E[6 + j] * k; }
    tourner(g.q, E[9] * k, E[10] * k, E[11] * k); g.rotM(); for (let j = 0; j < 12; j++) E[j] *= 1 - k; if (this.loin) this.loin = Math.hypot(E[0], E[1], E[2]) > 1; this.garder();
  }
  /** Avant chaque pas du monde : un paquet neuf ? Rejouer jusqu'à maintenant et mesurer l'écart. */
  recaler() {
    const { W, g, c, F, T, X, E, pk: k } = this; if (!k) return; const age = W.t - k.t; if (age > 0.6) { g.input.gas = 0; g.input.brake = age > 1.2 ? 0.7 : 0; } // sans nouvelles : il lève le pied, puis freine
    if (!this.neuf) return; this.neuf = false; c.copy(g); c.input = g.input;
    for (let j = 0; j < 3; j++) { c.p[j] = k.p[j]; c.v[j] = k.v[j]; c.w[j] = k.w[j]; } for (let j = 0; j < 4; j++) c.q[j] = k.q[j]; c.rotM(); c.wheels.forEach((w, i) => { w.comp = k.r[i * 2]; w.om = k.r[i * 2 + 1]; }); c.thr = k.thr; c.fuel = k.fuel; c.loose = k.loose; c.abOn = k.abOn; c.abT = k.abT;
    F.t = k.t; F.fired = W.fired; F.taken = W.taken; F.held = W.held; let i = Math.max(0, this.n - N); while (i < this.n && T[i % N] <= k.t + 1e-5) i++;
    for (const fin = this.n; i < fin; i++) { const h = T[i % N] - F.t, o = (i % N) * 9; if (h < 1e-5) continue; for (let j = 0; j < 3; j++) { c.p[j] += X[o + j]; c.v[j] += X[o + 3 + j]; c.w[j] += X[o + 6 + j]; } F.step(Math.min(h, 1 / 40)); F.t = T[i % N]; }
    const d = clamp(W.t - F.t, -0.3, 0.3); for (let j = 0; j < 3; j++) { c.p[j] += c.v[j] * d; E[j] = c.p[j] - g.p[j]; E[3 + j] = c.v[j] - g.v[j]; E[6 + j] = c.w[j] - g.w[j]; } const loin = Math.hypot(E[0], E[1], E[2]);
    if (this.saut || loin > 4) { const { ko, koT, stat } = g; g.copy(c); Object.assign(g, { ko, koT, stat }); this.saut = false; this.raz(); return; }
    const [ax, ay, az, aw] = c.q, [bx, by, bz, bw] = g.q, x = ax * bw - aw * bx - ay * bz + az * by, y = ay * bw - aw * by - az * bx + ax * bz, z = az * bw - aw * bz - ax * by + ay * bx, w = aw * bw + ax * bx + ay * by + az * bz, l = Math.hypot(x, y, z), a = l > 1e-6 ? 2 * Math.atan2(l, Math.abs(w)) / l * (w < 0 ? -1 : 1) : 0;
    E[9] = x * a; E[10] = y * a; E[11] = z * a; this.loin = loin > 1; g.thr = c.thr; g.loose = c.loose; g.abOn = c.abOn || (g.abOn > 0 ? 1e-4 : 0); g.abT = c.abT; g.wheels.forEach((q, i) => { q.om = c.wheels[i].om; });
  }
  /* --- état échangé : entiers seulement --- */
  etat() {
    const { W, m } = this, I = m.input, s = [this.vieMoi, ent(W.t, 1e4)], f = (L, k) => { for (const x of L) s.push(ent(x, k)); }; f(m.p, 1e3); f(m.q, 1e4); f(m.v, 100); f(m.w, 100);
    s.push(ent(clamp(I.gas, 0, 1), 15) | ent(clamp(I.brake, 0, 1), 15) << 4 | ent(clamp(I.steer, -1, 1) + 1, 15) << 8, ent(m.thr, 100), Math.ceil(m.fuel * 1e3), ent(m.loose, 100), m.ko ? Math.max(1, KO.indexOf(m.ko)) : 0, Math.ceil(m.abOn * 100), Math.ceil(m.abT * 100), ent(W.rope.len, 100));
    for (const w of m.wheels) s.push(ent(w.comp, 1e3), ent(w.om, 10)); if (!m.ko) W.terrain.triggers.forEach((q, i) => { if (q.hold && W.held[q.id]?.[m.idx]) s.push(i); }); return s;
  }
  stats() { const s = this.m.stat; return [ent(s.max, 100), ent(s.air, 100), s.flips, ent(s.tow, 10), ent(s.top, 100), ent(s.wheelie, 100)]; }
  recevoir(s, x) {
    let i = 0; const { W, g } = this, f = (a, b, k = 1) => nb(s[i++], a, b) / k, v3 = (m, k) => [f(-m, m, k), f(-m, m, k), f(-m, m, k)];
    const o = { vie: f(0, 1e4), t: f(0, 1e9, 1e4), p: [f(-1e5, 1e9, 1e3), f(-1e8, 1e9, 1e3), f(-4e5, 4e5, 1e3)], q: [f(-10001, 10001, 1e4), f(-10001, 10001, 1e4), f(-10001, 10001, 1e4), f(-10001, 10001, 1e4)], v: v3(12000, 100), w: v3(3000, 100), cmd: f(0, 8191), thr: f(0, 100, 100), fuel: f(0, 1000, 1000), loose: f(0, 100, 100), ko: f(0, KO.length - 1), abOn: f(0, 1e5, 100), abT: f(0, 1e5, 100), len: f(0, 3000, 100), r: g.wheels.flatMap(() => [f(-500, 3000, 1e3), f(-9999, 9999, 10)]) };
    const app = s.slice(i, i + 6).map((n) => nb(n, 0, 1e5)), l = Math.hypot(...o.q); if (l < 0.5) faux(); for (let j = 0; j < 4; j++) o.q[j] /= l;
    if (o.vie !== this.vie) { const prevu = this.espere === o.vie; this.vie = o.vie; if (!prevu) World.prototype.revive.call(W, g, o.p[0], o.p[2], o.fuel); this.espere = -1; this.saut = true; } // on l'a relevé
    else if (this.espere >= 0) { if (W.t < this.espT) return; this.espere = -1; }      // relevé ici, sa confirmation est en route
    this.pk = o; this.neuf = true; this.appuis = app; const I = g.input; I.gas = (o.cmd & 15) / 15; I.brake = (o.cmd >> 4 & 15) / 15; I.steer = clamp((o.cmd >> 8) / 15 - 1, -1, 1); g.fuel = o.fuel;
    if (W.rope.on && g.p[0] > this.m.p[0]) W.rope.len += (clamp(o.len, 4, 12) - W.rope.len) * 0.1;   // le premier de cordée tient la longueur (treuil)
    if (o.ko && !g.ko) { g.ko = KO[o.ko]; g.koT = 0; g.loose = 1; this.dire('ko', { v: g, why: g.ko }); } else if (!o.ko) g.ko = null;
    if (Array.isArray(x)) Object.assign(g.stat, { max: nb(x[0], 0, 1e8) / 100, air: nb(x[1], 0, 1e8) / 100, flips: nb(x[2], 0, 1e5), tow: nb(x[3], 0, 1e8) / 10, top: nb(x[4], 0, 1e5) / 100, wheelie: nb(x[5], 0, 1e8) / 100 });
  }
  /* --- faits --- */
  dire(y, d) { this.relais = true; try { this.W.emit(y, d); } finally { this.relais = false; } }
  /** Exécute fn (atout, déclencheur) sur l'ombre sans toucher à son mouvement : l'effet est déjà dans l'état reçu. */
  figer(fn) { const { g } = this, a = [[...g.p], [...g.q], [...g.v], [...g.w]]; try { fn(); } catch { /* script de map ou d'atout */ } ['p', 'q', 'v', 'w'].forEach((k, i) => a[i].forEach((x, j) => { g[k][j] = x; })); g.rotM(); this.garder(); }
  /** Ce qui m'arrive et que l'autre doit savoir. */
  noter(y, d) {
    const { net, W, m } = this, t = ent(W.t, 1e4);
    if (y === 'declenche') { W.fired[d.id] = t / 1e4; net.dire('d', d.id, t); } else if (y === 'edel') net.dire('e', d.p.id); else if (y === 'col') net.dire('o', t); else if (y === 'ko') this.koAt = W.t;
    else if (y === 'bidon') net.dire('b', d.p.id, t, ent(d.low, 100), m.p[2] > 0 ? -1 : 1); else if (FIG.includes(y)) net.dire('f', FIG.indexOf(y), ent(d.t ?? d.dir ?? 0, 100));
    else if (y === 'corde' && !d.loin) { this.corde = [this.corde[0] + 1, t, m.idx]; net.dire('c', this.corde[0], t, d.on ? 1 : 0, ent(W.rope.len, 100), d.casse ? 1 : 0); }
  }
  evt(y, a) {
    const { W, g, m } = this, T = W.terrain, P = () => T.pickups.find((p) => p.id === nom(a[0])), G = this.net.game;
    if (y === 'd') { const id = nom(a[0]), t = nb(a[1], 0, 1e9) / 1e4, neuf = W.fired[id] === undefined; W.fired[id] = Math.min(t, W.fired[id] ?? Infinity); if (neuf) { const q = T.triggers.find((q) => q.id === id && q.on); if (q) this.figer(() => q.on(W, g)); this.dire('declenche', { id }); } }
    else if (y === 'e') { const p = P(), id = a[0]; if (((W.taken[id] || 0) & 3) === 3) return; W.taken[id] = 3; W.edel += p?.v || 1; if (p) this.dire('edel', { v: g, p }); }
    else if (y === 'b') { const p = P(), t = nb(a[1], 0, 1e9) / 1e4, low = nb(a[2], 0, 100) / 100, l = nb(a[3], -1, 1); if (!p) return; W.taken[p.id] = (W.taken[p.id] || 0) | 1 << g.idx; g.fuel = 1; this.dire('bidon', { v: g, p, low }); if (m.ko && t >= this.koAt) W.revive(m, p.s - 5, 2.2 * l, 0.7); }
    else if (y === 'o') { const t = nb(a[0], 0, 1e9) / 1e4; g.top = true; this.dire('col', { v: g }); if (G.col) G.col.t = Math.min(G.col.t, Math.max(0, t - this.net.race.t0)); }
    else if (y === 'f') { const k = FIG[nb(a[0], 0, FIG.length - 1)], x = nb(a[1], -1e6, 1e6) / 100, A = g.def.ability; if (k === 'atout' && A) { this.figer(() => A.start?.(g, W)); g.abOn = A.time || 0; } this.dire(k, k === 'tonneau' ? { v: g, dir: x } : { v: g, t: x }); }
    else if (y === 'c') { // dernier geste gagne : version, puis instant, puis indice
      const c = [nb(a[0], 0, 1e6), nb(a[1], 0, 1e9), g.idx], o = this.corde, i = c.findIndex((x, i) => x !== o[i]); if (i < 0 || c[i] < o[i]) return; this.corde = c; const r = W.rope, on = !!nb(a[2], 0, 1), ch = r.on !== on; r.on = on; r.len = clamp(nb(a[3], 0, 3000) / 100, 4, 12); r.cd = W.t + 0.35; if (ch) this.dire('corde', a[4] ? { on, casse: true } : { on });
    }
  }
}

/* ---------- salon et partie ---------- */
/** Salon à code tenu dans la salle commune de la page : ma présence porte le code (`g`), je n'écoute que ceux qui portent le même.
 *  Volontairement sans `room.join` : les salons nommés ne sont pas ouverts à toutes les pages ni à tous les visiteurs, et les deux joueurs doivent utiliser la même voie. */
const OCCUPANT = new WeakMap(); // salon en cours dans chaque salle commune
function salon(lobby, code) {
  const cles = new Set(['b', 'g']), offs = new Set(), S = {}; let fin = false, src = null, vus = null; OCCUPANT.set(lobby, S); lobby.presence({ b: null, g: code })?.catch?.(() => {});
  S.peers = () => { const L = lobby.peers(); if (L !== src) { src = L; vus = L.filter((p) => p.sameTab || p.presence?.g === code); } return vus; };
  S.connected = () => lobby.connected?.() ?? true;
  S.presence = (o) => { if (fin || OCCUPANT.get(lobby) !== S) return Promise.resolve(); for (const k in o) cles.add(k); return lobby.presence({ ...o, g: code }); };
  S.onPeers = (fn, err) => { const off = lobby.onPeers(() => { if (!fin) fn({ peers: S.peers() }); }, err); offs.add(off); return () => { offs.delete(off); off(); }; };
  S.leave = () => { if (fin) return Promise.resolve(); fin = true; for (const f of [...offs]) f(); if (OCCUPANT.get(lobby) !== S) return Promise.resolve(); OCCUPANT.delete(lobby); return lobby.presence(Object.fromEntries([...cles].map((k) => [k, null]))); };
  return S;
}
export class Net {
  constructor(game, env = {}) {
    const L = save.last || {}; this.game = game; this.env = { ...ENV, ...env }; this.cbs = []; this.state = 'off'; this.code = null; this.isHost = false; this.me = 0; this.mate = null; this.why = ''; this.want = null;
    this.mine = { car: Object.hasOwn(cars, L.car) ? L.car : Object.keys(cars)[0], color: L.color | 0, map: Object.hasOwn(maps, L.map) ? L.map : Object.keys(maps)[0], ready: false }; this.mine.style = styleDe(this.mine.car);
    this.ok = null; this.lobby = null; this.room = null; this.role = 0; this.sid = ent(Math.random() * 9e5); this.tk = 0; this.nr = 0; this.id = null; this.C = new Map(); this.muets = new Map(); this.duo = null; this.race = null; this.omb = null; this.essai = null; this.q = []; this.sq = this.rk = 0; this.hor = new Horloge(); this.fiche(); this.enrober();
    this.open = Promise.resolve().then(this.env.use).catch(() => null).then((r) => { this.lobby = r; this.ok = !!r; r?.onConnection?.(RIEN, (e) => { if (FINI.test(e?.code)) { this.ok = false; this.avis(); } }); this.avis(); });
    game.on?.('state', (s) => this.etatJeu(s)); game.on?.('frame', () => this.image());
    if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', () => { if (document.hidden && this.vif && game.state === 'course') game.pause(true); }); addEventListener('pagehide', () => this.leave()); }
  }
  /* --- pour l'interface --- */
  on(f) { this.cbs.push(f); return () => { this.cbs = this.cbs.filter((x) => x !== f); }; }
  avis() { for (const f of [...this.cbs]) f(this); }
  get pick() { return { map: this.isHost || !this.duo?.map ? this.mine.map : this.duo.map }; }
  get countdown() { const f = this.race?.feu; return f ? Math.max(0, (f.at - this.hote()) / 1000) : 0; }
  /** Premier avis en 1,5 s au plus ; s'il change ensuite, `on` prévient. */
  async available() { if (this.ok === null) await Promise.race([this.open, this.attendre(1500)]); return this.ok === true; }
  async host() {
    for (let k = 0; k < 5; k++) { let c = ''; while (c.length < 4) c += LETTRES[Math.floor(Math.random() * LETTRES.length)]; if (!(await this.entrer(c, 1))) return null; const R = this.room; await this.attendre(500); if (this.room !== R) return null; if (this.duo || ![...this.C.values()].some((p) => p.ok)) return c; this.leave(); } // code déjà pris : un autre
    return null;
  }
  async join(code) { code = String(code || '').toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 4) { this.why = 'Le code fait quatre lettres.'; this.avis(); return false; } const E = { res: RIEN, t0: 0, plein: 0 }, fin = new Promise((r) => { E.res = r; }); if (!(await this.entrer(code, 0, E))) return false; return fin; }
  leave() { if (this.vif) this.perdre(); const R = this.room; this.essai?.res(false); this.essai = null; this.tk++; if (!R) return; this.sortir(); R.presence({ b: 1 })?.catch?.(RIEN); this.env.later(() => R.leave()?.catch?.(RIEN), 1500); this.maj(); }
  choose({ car, color, map, style } = {}) { const m = this.mine; if (car !== undefined && Object.hasOwn(cars, car)) m.car = car; if (color !== undefined) m.color = clamp(color | 0, 0, 9); m.style = style === undefined ? styleDe(m.car) : styleSur(style); if (map !== undefined && Object.hasOwn(maps, map)) m.map = map; this.fiche(); this.envoyer(); this.avis(); }
  ready(b = true) { this.mine.ready = !!b; this.fiche(); this.envoyer(); this.avis(); }
  start() { const m = this.mine, o = this.mate; if (this.state !== 'salon' || !this.isHost || !m.ready || !o?.ready) return false; this.lancer(m.map, [{ car: m.car, color: m.color, style: m.style, up: levels(m.car) }, { car: o.car, color: o.color, style: o.style, up: o.up }]); return true; }
  /* --- salle --- */
  attendre(ms) { return new Promise((r) => this.env.later(r, ms)); }
  get tag() { return this.id + '.' + this.sid; }
  get vif() { return !!this.race && !this.race.seul; }
  async entrer(code, role, essai = null) {
    this.leave(); const tk = this.tk; this.why = ''; if (this.ok === null) await Promise.race([this.open, this.attendre(8000)]); if (tk !== this.tk) return false; if (!this.ok) { this.why = 'La cordée en ligne n\'est pas disponible ici.'; this.avis(); return false; }
    const R = salon(this.lobby, code);
    if (tk !== this.tk) { R.leave()?.catch?.(RIEN); return false; }
    this.code = code; this.role = role; this.essai = essai; if (essai) essai.t0 = this.env.now(); this.sid++; this.id = null; this.C = new Map(); this.brancher(R); this.tB = this.env.now(); this.stop = this.env.every(() => this.battre(), 100); this.battre(); this.maj(); return true;
  }
  brancher(R) { this.room = R; this.vu = null; this.off = R.onPeers(() => this.recv(), (e) => this.coupure(R, e)); this.envoyer(); }
  sortir() { this.off?.(); this.stop?.(); this.off = this.stop = this.room = this.code = this.duo = this.mate = null; this.mine.ready = false; this.want = null; this.fiche(); }
  /** La plateforme a fermé le salon : on tente d'y revenir (même `peer`), sinon la partie continue seul. */
  async coupure(R, e) {
    for (let k = 1; k < 5 && this.room === R && !FINI.test(e?.code); k++) { await this.attendre(300 * k); if (this.room !== R) return; try { this.brancher(salon(this.lobby, this.code)); return; } catch (x) { e = x; } }
    if (this.room === R) { if (FINI.test(e?.code)) this.ok = false; this.leave(); this.why = DIT.upstream_error; this.avis(); }
  }
  fiche() { const m = this.mine; this.carte = [...ecrireFiche({ ...m, up: levels(m.car) }), m.map, m.ready ? 1 : 0, Math.max(0, VEUX.indexOf(this.want)), m.style]; }
  /** Publie mon état absolu. ~300 octets au repos, < 700 en course. */
  envoyer() {
    const { room: R, duo: d, race: r, omb: O } = this; if (!R) return; const now = this.tEnv = this.env.now(), en = O && r && !r.seul;
    R.presence({ h: [V, this.sid, this.role], w: d ? d.tag : '', c: this.carte, r: r ? [r.n, r.seul ? 5 : r.ph, r.era] : null, k: [ent(now, 10) / 10, d && this.hor.mien !== null ? ent(this.hor.mien, 10) / 10 : null, this.rk], s: en ? O.etat() : null, x: en ? O.stats() : null, e: this.q.length ? this.q.slice(0, 12) : null })?.catch?.(RIEN);
  }
  lire(p) {
    const P = p.presence, o = { src: P, id: p.peer, at: p.updatedAt, ok: false };
    try {
      if (P.h[0] !== V) return o; o.tag = p.peer + '.' + nb(P.h[1], 0, 1e7); o.role = nb(P.h[2], 0, 1); o.w = typeof P.w === 'string' ? P.w.slice(0, 90) : ''; o.bye = !!P.b; o.te = nb(P.k[0], 0, 1e13); o.sien = P.k[1] === null ? null : nb(P.k[1], -1e13, 1e13); o.ack = nb(P.k[2], 0, 1e9);
      o.f = lireFiche(P.c, 9); o.map = cle(maps, P.c[6]); o.pret = !!P.c[7]; o.want = VEUX[nb(P.c[8], 0, 2)]; o.r = P.r ? [nb(P.r[0], 0, 1e6), nb(P.r[1], 0, 9), nb(P.r[2], 0, 1e4)] : null; o.s = Array.isArray(P.s) ? P.s : null; o.x = P.x; o.e = Array.isArray(P.e) ? P.e.slice(0, 16) : []; o.ok = true;
    } catch { /* illisible : ignoré */ } return o;
  }
  recv() {
    const L = this.room?.peers(); if (!L || L === this.vu) return; this.vu = L; const C = new Map();
    for (const p of L) { if (p.sameTab) this.id = p.peer; else if (p.kind === 'viewer') { const o = this.C.get(p.peer); C.set(p.peer, o?.src === p.presence ? o : this.lire(p)); } }
    this.C = C; const p = this.duo && C.get(this.duo.id); if (p?.ok && p.tag === this.duo.tag) this.paquet(p);
  }
  paquet(p) {
    const d = this.duo, now = this.env.now(); if (p.te <= d.te || p.bye) return; d.te = p.te; d.vu = now; d.sursis = false; d.lie = p.w === this.tag; if (!d.lie) return; d.eu = now;
    this.hor.note(p.te, now - clamp(this.env.wall() - p.at, 0, 250), p.sien); while (this.q.length && this.q[0][0] <= p.ack) this.q.shift(); const r = this.race, O = this.omb;
    for (const e of p.e) if (Array.isArray(e) && e[0] === this.rk + 1) { this.rk++; try { this.evt(e[1], e.slice(2)); } catch { /* fait invalide : compté, ignoré */ } } if (this.duo !== d) return;
    d.r = p.r; d.map = p.map; const m = { ...p.f, ready: p.pret, want: p.want, occupe: !!p.r && !(r && p.r[0] === r.n), map: p.map }, c = JSON.stringify(m); this.mate = { ...m, ping: this.hor.lag === null ? null : ent(this.hor.lag * 2) }; if (c !== d.c || now - (d.tP || 0) > 2000) { d.c = c; d.tP = now; this.avis(); }
    if (!r || r.seul || r !== this.race || !p.r || p.r[0] !== r.n) return; if (p.r[1] === 5) this.perdre(); else if (O && p.s && p.r[2] === r.era) try { O.recevoir(p.s, p.x); } catch { /* état invalide : ignoré */ }
  }
  /** Qui est avec qui. L'hôte choisit un seul invité ; un troisième se voit refusé et s'en va. */
  salon() {
    const now = this.env.now(), d = this.duo, E = this.essai, L = [...this.C.values()].filter((p) => p.ok && !p.bye && this.muets.get(p.tag) !== p.te).sort((a, b) => (a.id < b.id ? -1 : 1)); if (!this.id) return;
    if (d) {
      const p = this.C.get(d.id), r = this.race, lim = !r || r.seul ? 4000 : r.ph < 3 ? 25000 : this.game.state === 'pause' ? 20000 : 4000; if (p?.ok && p.tag === d.tag && !p.bye) d.la = now;
      if (p?.bye || now - d.la > 2000 || now - d.vu > lim || (d.eu && !d.lie && now - d.eu > 1000)) this.rompre();
    } else { const c = this.role ? L.find((p) => p.w === this.tag) : L.find((p) => p.role); if (c) this.lier(c); else if (this.role && L.some((p) => p.role && p.id < this.id)) this.role = 0; }
    if (!E || !this.room) return; const h = this.duo && this.C.get(this.duo.id), non = (t) => { this.leave(); this.why = t; this.avis(); };
    if (this.duo?.lie) { this.essai = null; this.maj(); E.res(true); } else if (h?.w && h.w !== this.tag) { E.plein ||= now; if (now - E.plein > 1200) non('Cordée complète : ils sont déjà deux.'); } else { E.plein = 0; if (now - E.t0 > (h ? 12000 : 6000)) non(h ? 'L\'hôte ne répond pas.' : 'Aucune cordée à ce code.'); }
  }
  lier(c) { const now = this.env.now(); this.duo = { id: c.id, tag: c.tag, te: -1, vu: now, la: now, lie: false, eu: 0, r: null, map: null }; this.q = []; this.sq = this.rk = 0; this.hor = new Horloge(); this.envoyer(); this.paquet(c); this.maj(); }
  rompre() { this.muets.set(this.duo.tag, this.duo.te); this.duo = this.mate = null; this.role = 1; this.q = []; if (this.vif) this.perdre(); this.maj(); }
  maj() { const r = this.race, s = r ? (r.seul ? 'perdu' : 'course') : !this.room || this.essai ? 'off' : this.duo?.lie ? 'salon' : 'attente', me = r ? r.me : this.role ? 0 : 1; if (s === this.state && me === this.me && this.isHost === !me) return; this.state = s; this.me = me; this.isHost = !me; this.avis(); }
  /** ~10 fois par seconde, même onglet caché ou jeu à l'arrêt. */
  battre() {
    const now = this.env.now(), d = this.duo; if (now - this.tB > 1500 && d && !d.sursis) { d.sursis = true; d.vu = d.la = now; } this.tB = now;  // c'est cette page qui dormait : un seul sursis
    this.recv(); this.salon(); if (!this.room) return; this.allumer(); this.feuVert(); if (!this.race) this.fiche(); if (now - this.tEnv > 90) this.envoyer(); this.maj();
  }
  image() { if (!this.room) return; const c = this.game.state === 'course'; if (!c) this.recv(); this.allumer(); if (this.race && !c && this.env.now() - this.tEnv > 45) this.envoyer(); }
  /* --- journal --- */
  dire(...ev) { if (this.duo) this.q.push([++this.sq, ...ev]); }
  purger() { this.q = this.q.map((e) => (/[a-z]/.test(e[1]) ? [e[0], '-'] : e)); }       // les faits d'une manche finie ne comptent plus
  evt(y, a) {
    const r = this.race, plus = (f) => this.env.later(f, 0);                               // hors de la boucle de jeu
    if (y === 'S') { const n = nb(a[0], 1, 1e6), map = cle(maps, a[1]), P = [lireFiche(a[2]), lireFiche(a[3])]; if (n > this.nr) plus(() => this.charger(n, map, P)); }
    else if (!r || r.seul) return;
    else if (y === 'Q') plus(() => { if (this.race !== r) return; if (this.game.state === 'fin') { this.finCourse(); this.maj(); } else this.perdre(); });
    else if (y === 'G') { const at = this.bientot(a[0]), tb = nb(a[1], 0, 1e9); this.armer(at, tb); }
    else if (y === 'P') { const v = nb(a[0], 0, 1e6), on = !!nb(a[1], 0, 1); if (v < r.pv || (v === r.pv && !on)) return; const F = on ? null : [this.bientot(a[2]), nb(a[3], 0, 1e9)]; r.pv = v; if (F) this.armer(...F); else plus(() => { if (this.game.state === 'pret' || this.game.state === 'fin') r.gel = true; else { r.feu = null; this.o.pause(true); } }); }
    else if (y === 'R') { const A = [nb(a[0], 0, 1e4), nb(a[1], 0, 1), nb(a[2], 0, 1e8), nb(a[3], 0, 1e9), this.bientot(a[4]), nb(a[5], 0, 1e9)]; plus(() => { if (this.race === r && !r.seul && this.omb) this.abri(...A); }); }
    else if (y === 'F') { const [t, ...M] = a.slice(0, 3).map((x) => nb(x, 0, 1e9)); plus(() => { const G = this.game; if (this.race !== r || r.seul || G.state === 'fin') return; G.elapsed = Math.max(0, t / 1e4 - r.t0); G.cars.forEach((v, i) => { v.stat.max = M[i] / 100; }); this.clore(); }); }
    else this.omb?.evt(y, a);
  }
  bientot(at) { const d = nb(at, -1e13, 1e13) - this.hote(); return d < -8000 || d > 15000 ? faux() : at; }
  /* --- horloge de course --- */
  hote(t = this.env.now()) { return (this.race ? this.race.me : this.role ? 0 : 1) ? t + this.hor.off : t; }
  wt(t) { const T = this.race.T; return T.tb / 1e4 + (this.hote(t) - T.at) / 1000; }
  /** Avant chaque pas physique : paquets, temps commun (≤ 5 ms de rattrapage par pas), recalage de l'ombre.
   *  Si l'appareil peine (< 20 images/s, le jeu écrête), `speedK` monte peu à peu pour que la physique tienne le temps réel. */
  step() {
    const r = this.race, G = this.game, W = G.world; if (!r || r.seul || !r.T || !this.omb) return; this.recv(); if (this.race !== r || r.seul) return;
    const e = this.wt(G.last || this.env.now()) - (G.acc || 0) - W.t, u = clamp(e * 0.15, -0.005, 0.005); W.t += u; G.speedK = clamp((G.speedK || 1) + 0.01 * u / DT, 1, 1.6); G.elapsed = Math.max(0, W.t - r.t0); if (!G.finishAt) r.att = 0; this.omb.recaler();
  }
  apres() { if (!(this.game.acc >= 2 * DT) && this.env.now() - this.tEnv > 10) this.envoyer(); }  // dernier pas de l'image
  /* --- déroulé d'une partie --- */
  lancer(map, P) { const n = this.nr + 1; this.purger(); this.dire('S', n, map, [...ecrireFiche(P[0]), styleSur(P[0].style)], [...ecrireFiche(P[1]), styleSur(P[1].style)]); this.charger(n, map, P); }
  charger(n, map, P) {
    this.finCourse(); const G = this.game, r = this.race = { n, map, P, me: this.role ? 0 : 1, ph: 1, era: 0, pv: 0, feu: null, T: null, t0: 0.5, att: 0, gel: false, seul: false }; this.nr = n; this.mine.ready = false; this.want = null; this.fiche(); this.envoyer(); this.maj();
    this.env.later(() => { // laisse l'interface s'afficher avant le gros du chargement
      if (this.race !== r) return; this.prep = true;
      try { if (r.seul) { this.solo(P[r.me], map); return; } G.prepare({ map, mode: 'net', me: r.me, players: P.map((p, i) => ({ ...p, kind: i === r.me ? 'local' : 'net' })) }); const o = 1 - r.me; r.t0 = G.world.t; this.omb = new Ombre(this, G.world, G.cars[r.me], G.cars[o], P[o].up); G.net = this; r.ph = 2; this.envoyer(); }
      catch (e) { console.error('[cordée]', e); this.dire('Q'); this.finCourse(); this.maj(); } finally { this.prep = false; }
    }, 60);
  }
  solo(p, map) { this.prep = true; try { this.game.prepare({ map, mode: 'solo', me: null, players: [{ ...p, kind: 'local' }] }); } finally { this.prep = false; } this.o.go(); }
  /** L'hôte donne le départ quand les deux ont fini de charger. */
  feuVert() { const r = this.race, o = this.duo?.r; if (!r || r.seul || r.me || r.ph !== 2 || r.feu || !o || o[0] !== r.n || o[1] !== 2) return; const at = ent(this.hote() + 3200), tb = ent(this.game.world.t, 1e4); this.dire('G', at, tb); this.armer(at, tb); this.envoyer(); }
  armer(at, tb) { this.race.feu = { at, tb }; this.avis(); }
  allumer() { const r = this.race, f = r?.feu, G = this.game; if (!f || r.seul || this.hote() < f.at) return; r.feu = null; r.T = f; r.ph = 3; r.att = 0; if (G.state === 'pause') this.o.pause(false); else this.o.go(); if (r.gel) { r.gel = false; this.o.pause(true); } else if (globalThis.document?.hidden) G.pause(true); this.avis(); }
  /** En cordée, départ, pause, rejouer, refuge et fin se décident à deux. */
  enrober() {
    const G = this.game, o = this.o = {}, w = (k, f) => { const q = G[k]; if (!q) return; o[k] = q.bind(G); G[k] = (...a) => (this.vif ? f(...a) : o[k](...a)); };
    w('go', RIEN); w('finish', () => this.finir()); w('restart', () => this.demander('rejouer')); w('refuge', () => this.demander('refuge'));
    w('pause', (b = G.state === 'course') => {
      const r = this.race; if (b && G.state === 'course') { o.pause(true); this.dire('P', ++r.pv, 1); this.envoyer(); } else if (!b && G.state === 'pause' && !r.feu) { const at = ent(this.hote() + 700), tb = ent(Math.max(G.world.t, Math.min(this.omb.pk?.t || 0, G.world.t + 1)), 1e4); this.dire('P', ++r.pv, 0, at, tb); this.armer(at, tb); this.envoyer(); }
    });
    const R = G.restart; if (R) G.restart = () => { const c = G.cfg; if (this.vif || c?.mode !== 'net' || c.demo) return R(); if (this.race) this.finCourse(); const p = c.players[c.me]; this.solo(p, c.map); this.maj(); }; // « rejouer » après avoir perdu l'équipier : en solo
  }
  /** Rejouer / refuge : l'hôte décide. L'invité transmet sa demande (`want`, lue par l'hôte dans `mate.want`). */
  demander(q) {
    const r = this.race, G = this.game, W = G.world; if (!r.me) { if (q === 'rejouer') { this.lancer(r.map, r.P); return true; } const p = this.mate?.want === 'refuge' ? 1 : 0, c = G.lastCan; if (!c || !this.omb || (!p && save.edel < G.refugeCost())) return false; const A = [r.era + 1, p, ent(c.s, 10), ent(c.t, 1e4), ent(this.hote() + 1500), ent(W.t, 1e4)]; this.purger(); this.dire('R', ...A); this.abri(...A); this.envoyer(); return true; }
    if (q === 'refuge' && (!G.lastCan || save.edel < G.refugeCost())) return false; this.want = this.want === q ? null : q; this.fiche(); this.envoyer(); this.avis(); return false;
  }
  /** Repart du dernier bidon, chez les deux : celui qui l'a demandé paie. */
  abri(era, payeur, s, t, at, tb) {
    const G = this.game, W = G.world, r = this.race; if (r.me === payeur) { save.edel = Math.max(0, save.edel - G.refugeCost()); persist(); } G.refuges++; r.era = era; this.want = null; this.fiche(); s = Math.max(12, s / 10 - 2); t /= 1e4;
    W.fired = Object.fromEntries(Object.entries(W.fired).filter(([, x]) => x < t)); W.held = {}; W.rope.on = false; W.t = tb / 1e4; G.cars.forEach((v, i) => { v.ko = null; W.revive(v, s - i * 5, i ? 2 : 0, 1, true); }); G.finishAt = 0; r.ph = 2.5; this.armer(at, tb);
  }
  /** Les deux KO depuis 1,5 s : l'hôte tranche, l'invité attend son signal (2,5 s au plus). */
  finir() { const r = this.race; if (this.game.state !== 'course') return; if (!r.me) { const W = this.game.world; this.dire('F', ent(W.t, 1e4), ...this.game.cars.map((v) => ent(v.stat.max, 100))); this.clore(); } else { r.att ||= this.env.now(); if (this.env.now() - r.att > 2500) this.clore(); } }
  clore() { const r = this.race; r.ph = 4; r.T = null; r.att = 0; this.o.finish(); this.envoyer(); }
  etatJeu(s) { if (this.race && !this.prep && (s === 'menu' || s === 'pret')) { this.dire('Q'); this.finCourse(); this.envoyer(); this.maj(); } }  // retour au refuge : la course s'arrête pour moi
  finCourse() { this.omb?.detacher(); this.omb = this.race = this.game.net = null; this.game.speedK = 1; this.purger(); }
  /** L'équipier a décroché : la partie continue en solo, état `perdu` jusqu'au retour au menu. */
  perdre() { const r = this.race, G = this.game; r.seul = true; r.feu = null; this.omb?.retirer(); this.omb = null; G.net = null; G.speedK = 1; this.purger(); this.envoyer(); if (G.state === 'pret' && r.ph >= 2) this.o.go(); this.maj(); }
}
