// Une partie : boucle à pas fixe, joueurs (local, IA, réseau), KO/secours, résultats. Ne touche pas au DOM (sauf le canvas).
import { Course } from './core/course.js';
import { World, DT } from './core/world.js';
import { Vehicle } from './core/vehicle.js';
import { Bot } from './core/bot.js';
import { Stage } from './render/stage.js';
import { View } from './render/view.js';
import { maps, cars } from './catalogue.js';
import { save, persist, levels } from './save.js';
import { clamp } from './core/math.js';
import { look } from './style.js';

export const WHY = { tete: 'Tête contre le sol', retourne: 'Sur le toit', chute: 'Dans le vide', panne: 'Panne sèche', noye: 'Moteur noyé', brule: 'Grillé par la lave', ecrase: 'Écrasé', avalanche: 'Emporté par l\'avalanche', abandon: 'Abandon' };
export class Game {
  constructor(canvas) {
    this.canvas = canvas; this.subs = {}; this.state = 'menu'; this.acc = 0; this.last = 0; this.speedK = 1; const q = save.opt.qualite, small = Math.min(screen?.width || 900, screen?.height || 900) < 560; this.stage = new Stage(canvas, { quality: q === 'auto' ? (small ? 1 : 2) : +q }); this.ft = 16; this.portrait = false; this.net = null; this.resize(); addEventListener('resize', () => this.resize()); this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }
  on(k, f) { (this.subs[k] ||= []).push(f); return () => { this.subs[k] = this.subs[k].filter((x) => x !== f); }; }
  emit(k, d) { for (const f of this.subs[k] || []) f(d); }
  resize() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.portrait = h > w * 1.05; this.stage.resize(w, h, devicePixelRatio || 1); }
  /** Prépare une partie. players: [{car, color, kind:'local'|'ia'|'net', up?}] ; mode: 'solo'|'duo'|'ia'|'net' */
  prepare({ map, players, mode = 'solo', me = null, demo = false, from = 12 }) {
    if (this.view) this.view.dispose(); const M = maps[map], C = this.course = new Course(M), W = this.world = new World(C.t, { g: M.g || 11, coop: players.length > 1 }); this.cfg = { map, players, mode, me, demo }; this.players = players; this.demo = demo; this.elapsed = 0; this.refuges = 0; this.col = null; this.lastCan = null; this.counted = { d: 0, up: 0 };
    // demo : false (vraie partie) | 'pose' (véhicules à l'arrêt, caméra map.vue) | 'bot' (IA au volant, fond de titre)
    if (M.start) M.start(W); this.cars = players.map((p, i) => W.add(new Vehicle(cars[p.car], p.kind === 'net' ? p.up || {} : p.up || levels(p.car)), from + (players.length > 1 ? (i ? 0 : 1.2) : 0), players.length > 1 ? (i ? 2.1 : -2.1) : 0)); this.cars.forEach((v, i) => { v.ghost = players[i].kind === 'net'; });
    this.bots = players.map((p, i) => (p.kind === 'ia' || demo === 'bot' ? new Bot(W, this.cars[i], { horizon: 1.1, plans: 9, every: 0.15, slice: 2, mate: this.cars[1 - i], lead: i === 0 && (demo === 'bot' || p.kind === 'ia') }) : null)); this.view = new View(this.stage, C, W, this.cars, players.map((p) => look(cars[p.car], p.color, p.style))); this.view.cams.forEach((c) => { c.mode = save.opt.cam; });
    W.on((k, d) => this.event(k, d)); this.finishAt = 0; this.acc = 0; this.deco = []; for (let i = 0; i < 60; i++) W.step(DT); this.view.snap(); this.view.snap(); if (demo === 'pose') this.view.vue = { s: from + 4, ...(M.vue || {}) }; this.state = demo ? 'menu' : 'pret'; this.emit('state', this.state); return this;
  }
  go() { this.state = 'course'; this.emit('state', this.state); }
  pause(b = this.state === 'course') { if (this.state !== 'course' && this.state !== 'pause') return; this.state = b ? 'pause' : 'course'; this.emit('state', this.state); }
  restart() { const c = this.cfg; this.prepare(c); this.go(); }
  /** Repart du dernier bidon atteint (coûte des edelweiss, hors classement). */
  refuge() { const c = this.refugeCost(); if (save.edel < c || !this.lastCan) return false; save.edel -= c; persist(); this.refuges++; this.world.fired = Object.fromEntries(Object.entries(this.world.fired).filter(([, t]) => t < this.lastCan.t)); const s = Math.max(12, this.lastCan.s - 2); this.cars.forEach((v, i) => { if (v.ghost) return; v.ko = null; this.world.revive(v, s - i * 5, i ? 2 : 0, 1, true); }); this.finishAt = 0; this.go(); return true; }
  refugeCost() { return 15 * (this.refuges + 1); }
  quit() { this.state = 'menu'; this.emit('state', this.state); }
  event(k, d) {
    if (k === 'bidon') this.lastCan = { s: d.p.s, t: this.world.t }; if (k === 'col' && !this.col) this.col = { t: this.elapsed, v: d.v }; this.emit('event', { type: k, ...d, i: d.v ? this.cars.indexOf(d.v) : -1 });
  }
  /** Commande d'un joueur local. c: gas|brake|steer|ability|rope */
  set(i, c, v) { const p = this.cars?.[i]; if (p && this.players[i].kind === 'local') p.input[c] = Number.isFinite(+v) ? clamp(+v, -1, 1) : 0; }
  loop(now) {
    requestAnimationFrame(this.loop); const raw = Math.min(100, now - this.last || 16); this.last = now; const net = this.cfg?.mode === 'net', dt = Math.min(raw / 1000, net ? 0.1 : 0.05); if (!this.view || this.off) return; this.emit('frame', dt); if (this.state === 'pause') { this.draw(0.0001); return; }
    if (this.state === 'course' || this.demo === 'bot') { this.elapsed += this.state === 'course' ? dt : 0; this.acc += dt * this.speedK; let n = 0; while (this.acc >= DT && n++ < (net ? 12 : 8)) { for (const b of this.bots) if (b) b.drive(); if (this.net) this.net.step(DT); this.world.step(DT); this.view.snap(); this.acc -= DT; } if (n > (net ? 12 : 8)) this.acc = 0; this.progress(); } this.adapt(raw); this.draw(dt);   // adapt d'abord : redimensionner vide le canvas
  }
  /** Véhicule suivi par la caméra : le mien en ligne et avec l'IA (l'équipier si je suis KO), null = écran partagé. */
  followed() { const c = this.cfg; if (this.demo) return null; if (c.mode === 'net') return c.me; if (c.mode !== 'ia') return null; const i = c.players.findIndex((p) => p.kind === 'local'); if (i < 0) return null; const v = this.cars[i], o = this.cars[1 - i]; return v.ko && v.koT > 1.4 && o && !o.ko ? 1 - i : i; }
  draw(dt) { const me = this.followed(); this.view.frame(clamp(this.acc / DT, 0, 1), dt, { me, portrait: this.portrait, mode: this.demo ? null : save.opt.cam }); }
  progress() {
    const s = Math.max(...this.cars.map((v) => v.p[0])); this.deco.push(...this.course.ensure(s)); this.course.bake(50); while (this.deco.length && this.course.t.baked >= Math.min(this.course.t.n, this.deco[0].s1 * 2 + 1)) this.view.deco(this.deco.shift());
    if (this.demo) { if (this.cars.every((v) => v.ko && v.koT > 1.5)) this.prepare(this.cfg); return; } const A = this.cars.filter((v) => !v.ko); if (!A.length && !this.finishAt) this.finishAt = this.world.t + 1.5; if (A.length) this.finishAt = 0; if (this.finishAt && this.world.t > this.finishAt) this.finish();
  }
  finish() {
    this.state = 'fin'; const T = this.course.t, m = this.cfg.map, s = Math.max(...this.cars.map((v) => v.stat.max)), d = Math.round(s - 12), up = T.stats(12, s).dplus, b = (save.best[m] ||= { s: 0, col: null }), clean = this.refuges === 0, rec = clean && d > b.s; const r = this.result = { map: m, mode: this.cfg.mode, dist: d, dplus: up, alt: Math.round((this.course.map.alt || 0) + T.baseH(s)), edel: this.world.edel, time: this.elapsed, col: this.col, colS: T.col - 12, record: rec, best: b.s, refuges: this.refuges, cars: this.cars.map((v) => ({ id: v.id, why: v.ko, whyText: WHY[v.ko] || '', ...v.stat, max: Math.round(v.stat.max - 12) })) };
    if (rec) b.s = d; if (this.col && clean && (!b.col || this.col.t < b.col)) b.col = Math.round(this.col.t * 10) / 10; save.edel += this.world.edel; this.world.edel = 0; const k = this.counted; save.stats.km += Math.max(0, d - k.d) / 1000; save.stats.dplus += Math.max(0, up - k.up); if (clean) save.stats.runs++; this.counted = { d, up }; persist(); this.emit('fin', r); this.emit('state', this.state);
  }
  /** Instantané pour le HUD (appelable à chaque image, sans allocation lourde). */
  hud() {
    const W = this.world, T = this.course.t, P = T.pickups; return { t: this.elapsed, edel: W.edel, rope: { on: W.rope.on, T: W.rope.T, winch: W.rope.winch, ok: this.cars.length > 1 && Math.abs(this.cars[0].p[0] - this.cars[1].p[0]) < 14 }, col: T.col, players: this.cars.map((v, i) => { let can = null; for (const p of P) if (p.kind === 'bidon' && p.s > v.p[0] - 1 && !((W.taken[p.id] || 0) & (1 << i))) { can = p.s - v.p[0]; break; } const A = v.def.ability; return { s: v.p[0], l: v.p[2], alt: (this.course.map.alt || 0) + T.baseH(v.p[0]), kmh: Math.abs(v.speed) * 3.6, slope: T.slope(v.p[0], 2) * 100, fuel: v.fuel, can, ko: v.ko, koT: v.koT, why: WHY[v.ko], air: v.airT, ability: A ? { name: A.name, ready: v.abT <= 0, k: 1 - clamp(v.abT / ((A.cooldown || 4) + (A.time || 0)), 0, 1), on: v.abOn > 0 } : null }; }) };
  }
  adapt(ms) { // résolution dynamique : vise ~55 images/s, puis coupe les ombres en dernier recours
    this.ft += (ms - this.ft) * 0.03; this.fc = (this.fc || 0) + 1; if (this.fc % 80) return; const S = this.stage; let k = S.scale;
    if (this.ft > 22) { if (k <= 0.56) { if (this.ft > 30 && S.r.shadowMap.enabled) S.shadows(false); return; } if (this.up) this.kMax = k * 0.95; k *= 0.86; this.up = false; } else if (this.ft < 17.8 && k < (this.kMax || 1)) { k = Math.min(this.kMax || 1, k * 1.07); this.up = true; } else return; S.scale = k; this.resize();
  }
}
