// Le séquenceur : il lit la partition (styles.js), invente les couplets, dose les couches selon la course et planifie un peu en avance sur l'horloge audio.
import { alea, clamp } from './synthese.js';
import { STYLES, THEME, orne, developpe } from './styles.js';
import { TECHNO } from './techno.js';
import { GABBER } from './gabber.js';
/** Les bandes-son au choix du joueur. */
export const GENRES = { hardstyle: STYLES, techno: TECHNO, gabber: GABBER };

/* ---------- théorie ---------- */
const ECHELLES = { ionien: [0, 2, 4, 5, 7, 9, 11], dorien: [0, 2, 3, 5, 7, 9, 10], phrygien: [0, 1, 3, 5, 7, 8, 10], lydien: [0, 2, 4, 6, 7, 9, 11], mixolydien: [0, 2, 4, 5, 7, 9, 10], eolien: [0, 2, 3, 5, 7, 8, 10], locrien: [0, 1, 3, 5, 6, 8, 10], harmonique: [0, 2, 3, 5, 7, 8, 11], melodique: [0, 2, 3, 5, 7, 9, 11], andalou: [0, 1, 4, 5, 7, 8, 10], hongrois: [0, 2, 3, 6, 7, 8, 11] };
const ALIAS = [[/locri/, 'locrien'], [/domin|hijaz|andal|espagn/, 'andalou'], [/phryg/, 'phrygien'], [/dori/, 'dorien'], [/mixo/, 'mixolydien'], [/lydi/, 'lydien'], [/harmoni/, 'harmonique'], [/melod/, 'melodique'], [/hongr|tzig/, 'hongrois'], [/majeur|ioni|major/, 'ionien'], [/mineur|eoli|aeol|minor/, 'eolien']];
const nu = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Lit un nom de mode, quelle que soit l'orthographe (ou une liste de sept demi-tons). */
export function echelle(g, defaut = 'dorien') { if (Array.isArray(g) && g.length === 7 && g.every(Number.isFinite)) return g; const s = nu(g), a = s && ALIAS.find(([r]) => r.test(s)); return ECHELLES[a ? a[1] : defaut] || ECHELLES.dorien; }
/** « D », « C# », « Eb », « ré », « Mi bémol », ou un numéro MIDI → classe de hauteur 0-11. */
export function tonique(b, defaut = 'D') {
  if (Number.isFinite(b)) return ((Math.round(b) % 12) + 12) % 12; const s = nu(b), F = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 }, A = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }; let m = /^(do|re|mi|fa|sol|la|si)/.exec(s), p; if (m) p = F[m[1]]; else { m = /^[a-g]/.exec(s); if (!m) return b === defaut ? 2 : tonique(defaut, defaut); p = A[m[0]]; }
  const r = s.slice(m[0].length); if (/^\s*(#|♯|diese)/.test(r)) p++; else if (/^\s*(b|♭|bemol)/.test(r)) p--; return (p + 12) % 12;
}
const mod = (a, n) => ((a % n) + n) % n;
export class Ton { // une tonalité : degrés → hauteurs, et accords toujours « propres »
  constructor(pc, ech) { this.t = pc < 9 ? pc + 60 : pc + 48; this.e = ech; }          // tonique entre la2 et sol#4 (57-68)
  no(d, oct = 0) { const k = Math.round(d); return this.t + 12 * (oct + Math.floor(k / 7)) + this.e[mod(k, 7)]; }
  /** Notes d'un accord (degrés). La quinte diminuée est évitée (on descend d'une tierce : même couleur, bonne basse). riche = septième mineure ou neuvième, jamais de demi-ton. */
  sons(d, riche = 0) { const q = (a, b) => this.no(b) - this.no(a); if (q(d, d + 4) < 7) d -= 2; if (q(d, d + 4) > 7) return [d, d + 2, d + 5]; const A = [d, d + 2, d + 4]; if (riche) { if (q(d, d + 6) === 10) A.push(d + 6); else if (q(d, d + 8) === 14) A.push(d + 8); } return A; }
  basse(d) { return this.sons(d)[0]; }
}

/* ---------- un morceau en cours ---------- */
const SUITE = ['A!', 'B', 'A2!', 'pont', 'B!', 'A']; // ! = sous le kick hardstyle ; les deux mesures d'avant sont une montée
class Morceau {
  constructor(M, S, nom, info, { pose = false, graine = 1 } = {}) {
    this.S = S; const T = this.T = M.T; this.M = M; this.nom = nom; this.pose = pose; this.r = alea(graine); this.n = S.n; this.ton = new Ton(tonique(info.base, S.base), echelle(info.gamme, S.gamme));
    let b = clamp(+info.bpm || S.bpm, 40, 220); if (pose) b *= S.bpmPose / S.bpm; this.croche = 30 / b; this.bpm = b;
    const c = T.ctx; this.D = c.createGain(); this.W = c.createGain(); this.D.gain.value = this.W.gain.value = 0; this.D.connect(T.baisse); this.W.connect(T.mou.mus); this.pompes = [this.D, this.W].map((g) => { const x = c.createGain(); x.connect(g); return x; }); this.niveau = S.niveau * (pose ? S.niveauPose ?? 1 : 1);
    this.graves = [this.D, this.W].map((g) => { const x = c.createGain(); x.connect(g); return x; }); const vers = { sec: this.D, mou: this.W }, graves = { sec: this.graves[0], mou: this.graves[1] }, pompe = { sec: this.pompes[0], mou: this.pompes[1] }, sortie = (p, c0, pan, k = 1) => T.bus(p.grave ? graves : p.pompe ? pompe : vers, p.mou || 0, { g: p.g * c0 * k, pan });
    this.P = Object.entries(S.parties).filter(([, p]) => !pose || !p.dg).map(([k, p]) => { // une nappe se lit deux fois, à gauche et à droite, décalée : large et vivante
      const u = { k, ...p, c: pose || (!p.s && !p.dg) ? 1 : 0 }, pan = p.pan || 0; if (!/^nappe/.test(p.i || '')) { u.bus = sortie(p, u.c, pan); return u; } const w = pan ? 0.35 : 0.75; u.cotes = (T.leger ? [pan] : [clamp(pan - w, -1, 1), clamp(pan + w, -1, 1)]).map((x) => sortie(p, u.c, x, 0.75)); return u; });
    this.file = []; this.k = -1; this.sec = null; this.t = 0; this.dur = 0; this.tenue = 6;
  }
  /** Sons nécessaires : { coeur: ceux des premières mesures, suite: le reste, dans l'ordre où la course les réclame }. */
  cles() {
    const vus = new Set(), tout = ['A', 'A2', 'B', 'pont'], etape = (I, D, dur, secs = tout) => this.sonde(I, D, dur, secs).filter((c) => !vus.has(c) && vus.add(c)); const coeur = etape(0.2, 0, 1, this.pose ? ['A'] : ['intro']);
    return { coeur, suite: [...(this.S.suite ? ['perc:boum:0'] : []), ...[[0.2, 0, 2], [0.4, 0, 0], [0.8, 0, 0], [0.8, 1, 1], [0.8, 1, 2]].flatMap((e) => etape(...e))] };
  }
  /** Joue huit mesures de chaque section dans le vide et relève les sons touchés (pour les instruments mélodiques : toute l'étendue). */
  sonde(I, D, dur, secs) {
    const C = new Set(), R = new Map(); for (const p of this.P) { if (!this.pose && ((p.s && I < p.s[0]) || (p.dg && D < p.dg[0]))) continue; const j = (q, d, n, v, o) => { if (d <= 0) return; if (o?.i) { C.add(this.M.T.cle(o.i, n)); return; } const e = R.get(p.i) || [n, n]; R.set(p.i, [Math.min(e[0], n), Math.max(e[1], n)]); }; j.p = (q, nom) => C.add(`perc:${nom}:0`).add(`perc:${nom}:1`); for (const sec of secs) for (let i = 0; i < 8; i++) p.joue(this.mesureVide(i, sec, I, D, dur), j); }
    for (const [inst, [a, b]] of R) { const s = inst.startsWith('nappe') ? 4 : 3; for (let m = Math.round(a / s) * s; m <= b + s / 2; m += s) C.add(`${inst}:${m}`); } return [...C];
  }
  mesureVide(i, sec, I, D, dur) { const S = this.S, acc = this.accords(sec, i), r = this.rs ||= alea(77); return this.contexte({ sec, i, acc, suiv: this.accords(sec, (i + 1) % 8)[0].d, chant: sec === 'pont' || sec === 'intro' ? [] : sec === 'B' ? [[0, 2, -3], [2, 2, 9], [4, S.n - 4, 4]] : [[0, 0.5, -4], ...THEME[S.n][i]], I, D, dur, montee: i % 2, neuf: 1, r }); }
  accords(sec, i) { const L = this.S[sec === 'B' || sec === 'pont' ? 'B' : 'A'][i % 8], n = this.n; return (Array.isArray(L) ? L : [L]).map((d, k, a) => ({ d, t: k * n / a.length, l: n / a.length })); }
  contexte(o) {
    const { ton } = this, X = { n: this.n, c: this.croche, calme: this.pose, ...o, no: (d, oct) => ton.no(d, oct), sons: (d, s) => ton.sons(typeof d === 'object' ? d.d : d, s), accordA: (t) => { let a = o.acc[0]; for (const x of o.acc) if (x.t <= t + 0.01) a = x; return a.d; } };
    X.grave = (d) => { let m = ton.no(ton.sons(d).includes(d) ? d : ton.basse(d), -2); while (m < 36) m += 12; while (m > 50) m -= 12; return m; };
    X.pose = (a, centre, sept) => { const D = X.sons(a, sept), av = (sept !== undefined && this.voix) || null; // sept donné : accords tenus, conduits d'une mesure à l'autre
      let best = null, bs = 1e9; for (let v = -10; v < 12; v++) { const N = D.map((_, k) => { const q = v + k, w = Math.floor(q / D.length); return ton.no(D[q - w * D.length] + 7 * w); }), c = N.reduce((x, y) => x + y, 0) / N.length; if (Math.abs(c - centre) > 9) continue; let s = Math.abs(c - centre) * 0.8; if (av && av.length === N.length && Math.abs(av.centre - centre) < 4) for (let k = 0; k < N.length; k++) s += Math.abs(N[k] - av[k]); if (s < bs) { bs = s; best = N; } } best ||= D.map((d) => ton.no(d)); if (sept !== undefined) { this.voix = best; this.voix.centre = centre; } return best; };
    return X;
  }
  section() { // la forme : thème, couplets inventés, reprises ornées, respiration ; à peine deux sections de suite sans le gros kick
    const { r, S, n, ton } = this, k = ++this.k; if (!this.pose && k === 0) return { sec: 'pont', L: 2, chant: null, intro: 1, vers: true }; const F = S.suite || SUITE, k0 = k - (this.pose ? 0 : 1), nom = F[k0 % F.length], fort = nom.endsWith('!'), vers = F[(k0 + 1) % F.length].endsWith('!'), sec = nom.replace('!', '');
    return { sec, fort, vers, L: sec === 'pont' ? S.pont || 4 : 8, chant: sec === 'A' ? (k > 6 ? orne(THEME[n], n, r).map((m, i) => (i % 2 ? m : THEME[n][i])) : THEME[n]) : sec === 'A2' ? orne(THEME[n], n, r) : sec === 'B' ? developpe(n, r, (i, t) => ton.sons(this.accords('B', i).findLast((a) => a.t <= t).d)) : null };
  }
  /**
   * L'étage hardstyle : 0 fermé (rock), 1 montée (deux mesures), 2 drop. Il s'ouvre à chaque section marquée !, et reste ouvert tant que dure un danger ;
   * il se referme par blocs de quatre mesures. tenue = mesures écoulées depuis le dernier changement.
   */
  etage(i, { L, fort, vers }) {
    const av = this.dur, S = this.S.danger; this.tenue++; if (av === 1) { if (this.tenue < 2) return 1; this.tenue = 0; return 2; }
    const ouvre = fort || (!av && vers && i >= L - 2) || (!this.pose && this.M.D > S - (av ? 0.1 : 0)); if (ouvre === !!av || (av && this.tenue % 4)) return av; this.tenue = 0; return ouvre ? 1 : 0;
  }
  mesure() { // écrit une mesure dans la file
    if (!this.sec || this.i >= this.sec.L) { this.sec = this.section(); this.i = 0; } const { sec, L, chant, intro } = this.sec, i = this.i++, t0 = this.t, c = this.croche, sw = this.S.swing * c, { I, D } = this.M, r = this.r, dur = this.etage(i, this.sec), neuf = dur !== this.dur; this.dur = dur; const nom = intro ? 'A' : sec, suite = i + 1 < L ? this.accords(nom, i + 1) : this.accords('A', 0);
    const m = this.contexte({ sec, i, acc: this.accords(nom, i), suiv: suite[0].d, chant: chant?.[i] || [], I: this.pose ? 0 : I, D: this.pose ? 0 : D, dur, neuf, montee: dur === 1 ? this.tenue : 0, r }); this.t = t0 + m.n * c; this.debut = t0; this.acc = m.acc;
    const quand = (t) => t0 + t * c + (Math.abs((t % 1) - 0.5) < 0.01 && m.n === 8 ? sw * 0.5 : t % 2 === 1 && m.n === 8 ? sw : 0) + (dur === 2 ? 0 : 0.004 * r.gauss()); // au drop, tout tombe pile
    for (const p of this.P) { if (p.c < 0.02) continue; const j = (t, l, midi, v = 0.8, o) => { if (l > 0) this.file.push({ q: quand(t), p, midi, l: l * c, v: clamp(v, 0, 1.2), o }); }; j.p = (t, cle, v = 0.8, vite = 1) => this.file.push({ q: quand(t), p, cle, v, vite }); p.joue(m, j); }
    if (dur === 2) for (let k = 0; k < m.n; k += 2) for (const { gain } of this.pompes) { const q = t0 + k * c; gain.setValueAtTime(1, q); gain.linearRampToValueAtTime(0.3, q + 0.008); gain.linearRampToValueAtTime(1, q + 1.5 * c); }
    this.file.sort((a, b) => a.q - b.q);
  }
  /** En techno et en gabber, le grave se coupe quand le véhicule s'envole et revient d'un bloc quand il touche le sol, avec une détonation calée sur la double croche. */
  vole(haut, force = 1) {
    if (!this.S.suite || this.pose || !this.debut || haut === !!this.haut) return; this.haut = haut; const { T } = this, t = T.ctx.currentTime, p = this.croche / 2, q = haut ? t : this.debut + Math.ceil((t + 0.01 - this.debut) / p) * p;
    for (const { gain } of this.graves) { gain.cancelScheduledValues(t); if (haut) gain.setTargetAtTime(0, t, 0.05); else gain.setValueAtTime(1, q); } if (!haut && force > 0) T.coup('perc:boum:0', { t: q, g: 0.5 * force, bus: this.D, prio: 2 });
  }
  demarre(t) { this.t = t; this.debut = t; }
  tic(t, horizon) {
    while (this.t < t + horizon) { if (this.t < t - 0.5) this.t = t + 0.05; this.mesure(); } const T = this.T; let e; while ((e = this.file[0]) && e.q < t + horizon) { this.file.shift(); if (e.q < t - 0.08) continue; const { p } = e; if (e.cle) { T.coup(`perc:${e.cle}:${this.r() < 0.5 ? 0 : 1}`, { t: e.q, g: e.v, vite: e.vite, bus: p.bus, prio: 2 }); continue; } if (p.cotes) p.cotes.forEach((bus) => T.note(p.i, e.midi, { t: e.q, d: e.l, g: e.v, bus, decale: this.r(), ...e.o })); else T.note(e.o?.i || p.i, e.midi, { t: e.q, d: e.l, g: e.v, bus: p.bus, ...e.o }); }
  }
  /** Ouvre et ferme les couches en douceur. */
  couches(I, D, t) { if (this.pose) return; for (const p of this.P) { if (!p.s && !p.dg) continue; const [a, b] = p.s || p.dg, x = clamp(((p.s ? I : D) - a) / (b - a), 0, 1), v = x * x * (3 - 2 * x); if (Math.abs(v - p.c) > 0.03 || (v === 0) !== (p.c === 0)) { const tau = v > p.c ? 0.5 : 1.4; p.c = v; for (const u of p.cotes || [p.bus]) u.regle(p.g * v * (p.cotes ? 0.75 : 1), tau, t); } } }
  fondu(v, tau, t) { for (const g of [this.D, this.W]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v * this.niveau, t, tau); } }
  ferme() { for (const p of this.P) for (const u of p.cotes || [p.bus]) u.ferme(); for (const g of [...this.pompes, ...this.graves, this.D, this.W]) g.disconnect(); }
}

/* ---------- la musique du jeu ---------- */
export class Musique {
  constructor(table) { this.T = table; this.I = 0.2; this.D = 0; this.actuel = null; this.partants = []; this.cible = null; this.graine = 1; this.genre = 'hardstyle'; this.ton = new Ton(2, ECHELLES.dorien); this.gap = 0.05; }
  /** Fait entendre un morceau (fondu enchaîné quand il est prêt). id : une map, 'menu' ou null ; pose : version calme. */
  async joue(id, info = {}, { pose = false, retard = 0 } = {}) {
    this.demande = [id, info, { pose }]; const G = GENRES[this.genre]; if (G !== STYLES) info = {}; // les maps ne règlent que la bande-son d'origine
    const nom = STYLES[id] ? id : id ? 'menu' : null, cle = nom && `${this.genre}/${id}/${pose ? 1 : 0}/${info.base}/${info.gamme}/${info.bpm}`; if (cle === this.cible) return; this.cible = cle; if (!nom) { this.sors(); return; }
    const m = new Morceau(this, G[nom], nom, info, { pose: pose || nom === 'menu', graine: this.graine++ }), { coeur, suite } = m.cles(), T = this.T; T.banque.prepare(suite); await T.banque.prepare(coeur, true); if (this.cible !== cle) { m.ferme(); return; } this.utiles = new Set([...coeur, ...suite]);
    const t = T.ctx.currentTime + 0.1 + (this.actuel ? 0.25 : 0) + retard; this.sors(); this.actuel = m; this.ton = m.ton; m.demarre(t); m.fondu(1, pose ? 0.5 : 0.3, t); if (!pose) m.couches(this.I, this.D, t);
  }
  /** Change de bande-son, tout de suite si un morceau joue. */
  choisit(genre) { if (!Object.hasOwn(GENRES, genre) || genre === this.genre) return; this.genre = genre; return this.demande && this.joue(...this.demande); }
  sors(tau = 0.45) { const a = this.actuel; if (!a) return; a.fondu(0, tau, this.T.ctx.currentTime); a.finAt = this.T.ctx.currentTime + tau * 7; this.partants.push(a); this.actuel = null; }
  /** Libère les instruments du morceau précédent (la banque les recalcule en un clin d'œil s'il revient). */
  menage() { const u = this.utiles, fixe = this.fixes; if (u && fixe) this.T.banque.oublie((c) => u.has(c) || fixe.has(c) || /^(fx|choc|boucle|moteur|turbine|espace|glas)/.test(c)); }
  regle(I, D) { this.I = clamp(I, 0, 1); this.D = clamp(D, 0, 1); }
  /** À appeler souvent (~25 fois/s) : planifie ~120 ms d'avance, davantage si le fil principal traîne. */
  tic() {
    const t = this.T.ctx.currentTime; if (this.der !== undefined) this.gap = Math.max(t - this.der, this.gap * 0.97); this.der = t; const h = clamp(this.gap * 1.8 + 0.04, 0.12, 0.6), a = this.actuel; if (a) { a.couches(this.I, this.D, t); if (this.T.vol.musique > 0) a.tic(t, h); }
    if (this.partants.length) this.partants = this.partants.filter((m) => { if (t > m.finAt) { m.ferme(); this.menage(); return false; } m.tic(t, h); return true; });
  }
  /** Accord entendu maintenant (hauteurs MIDI), pour accorder les effets à la musique. */
  accord(oct = 0) { const a = this.actuel, t = this.T.ctx.currentTime; let d = 0; if (a?.acc && t >= a.debut) { const q = (t - a.debut) / a.croche; for (const x of a.acc) if (x.t <= q) d = x.d; } return this.ton.sons(d).map((x) => this.ton.no(x, oct)); }
  /** Prochain temps (noire, ou noire pointée) après t. */
  temps(t) { const a = this.actuel; if (!a || !a.debut) return t; const p = a.croche * 4; return a.debut + Math.ceil((t - a.debut) / p) * p; }
  get periode() { const a = this.actuel; return a ? a.croche * 4 : 0.5; }
}
