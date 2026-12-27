// Banc node : deux vraies parties (src/game.js, rendu remplacé par des bouchons) reliées par la fausse salle, en temps virtuel.
import { registerHooks } from 'node:module'; import { FausseSalle, Trajet } from './salle.js';
const js = (s) => 'data:text/javascript,' + encodeURIComponent(s), REEL = process.env.HC_REEL === '1';
const VUE = js(`export class View { constructor(st, C, W, cars) { this.W = W; this.cars = cars; this.trace = []; this.cams = [{}, {}]; this.fx = { puff() {} }; this.actors = cars.map((v) => ({ v, root: { visible: true } })); W.on((k, d) => (this.ev ||= []).push([+W.t.toFixed(4), k, d])); }
  snap() { const e = [this.W.t]; for (const v of this.cars) e.push([...v.p, ...v.v, ...v.q]); this.trace.push(e); } frame() {} shake() {} deco() {} dispose() {} }`);
const STAGE = js('export class Stage { constructor() { this.scale = 1; this.r = { shadowMap: {} }; } resize() {} shadows() {} }');
registerHooks({ resolve(s, c, next) { const r = next(s, c); if (r.url.endsWith('/render/stage.js')) return { ...r, url: STAGE }; if (r.url.endsWith('/render/view.js')) return { ...r, url: VUE }; if (!REEL && r.url.endsWith('/src/catalogue.js')) return { ...r, url: new URL('./catalogue.js', import.meta.url).href }; return r; } });
let actuel = null; Object.assign(globalThis, { screen: { width: 1200, height: 800 }, innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1, addEventListener() {}, requestAnimationFrame(f) { actuel.raf.push(f); return 1; } });
export const { Game } = await import('../../game.js'); export const { Net } = await import('../coop.js'); export const { save } = await import('../../save.js'); export const { maps, cars } = await import('../../catalogue.js');
export const alea = (g) => { let a = g >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Ordonnanceur à temps virtuel (ms). */
export class Temps {
  constructor() { this.t = 0; this.T = []; this.k = 0; }
  a(t, f) { const e = { t, k: this.k++, f }; const T = this.T; let i = T.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (T[p].t < e.t || (T[p].t === e.t && T[p].k < e.k)) break; T[i] = T[p]; i = p; } T[i] = e; return e; }
  prendre() { const T = this.T, r = T[0], e = T.pop(); if (T.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= T.length) break; if (c + 1 < T.length && (T[c + 1].t < T[c].t || (T[c + 1].t === T[c].t && T[c + 1].k < T[c].k))) c++; if (e.t < T[c].t || (e.t === T[c].t && e.k < T[c].k)) break; T[i] = T[c]; i = c; } T[i] = e; } return r; }
  async jusqua(fin, quand = null) { while (this.T.length && this.T[0].t <= fin) { const e = this.prendre(); this.t = e.t; e.f(); await new Promise((r) => setImmediate(r)); if (quand && quand()) return true; } this.t = Math.max(this.t, fin); return !quand; }
}
/** Le réseau : chaque sens a son propre trajet (latence, gigue, pertes). */
export class Reseau {
  constructor(T, o, hasard) { Object.assign(this, { T, o, hasard, C: [], J: new Map(), muet: new Set() }); }
  poster(de, m) { for (const c of this.C) if (c !== de) { const k = de.nom + c.nom, j = this.J.get(k) || this.J.set(k, new Trajet({ ...this.o, hasard: this.hasard })).get(k); if (this.muet.has(de.nom) || this.muet.has(c.nom)) continue; const t = j.arrivee(this.T.t, m.k === 'etat' && de.dernier !== m); if (t === null) { this.T.a(this.T.t + 250, () => { if (de.der === m) this.T.a(this.T.t + 60, () => c.salle.recevoir(m)); }); de.der = m; continue; } de.der = m; this.T.a(t, () => c.dans(() => c.salle.recevoir(m))); } }
}
export class Client {
  constructor(T, res, nom, { decal = 0, mur = 0, derive = 0, fps = 60, accrocs = 0.002, hasard, chargement = 300 }) {
    Object.assign(this, { T, res, nom, decal, mur, derive, fps, accrocs, hasard, raf: [], vivant: true }); res.C.push(this);
    this.salle = new FausseSalle({ peer: nom + 'q7rt2wacd4fnx', mur: () => T.t + mur, plus: (f, ms) => T.a(T.t + ms, () => this.vivant && this.dans(f)), image: (f) => this.images.push(f), poster: (m) => { if (this.vivant) res.poster(this, m); } }); this.images = [];
    const env = { use: async () => this.salle, now: () => this.now(), wall: () => T.t + mur, later: (f, ms) => T.a(T.t + ms, () => this.vivant && this.dans(f)), every: (f, ms) => { let on = true; const g = () => { if (!on || !this.vivant) return; this.dans(f); T.a(T.t + ms, g); }; T.a(T.t + ms, g); return () => { on = false; }; } };
    this.dans(() => { this.game = new Game({ clientWidth: 1200, clientHeight: 700 }); this.net = new Net(this.game, env); }); this.chargement = chargement; T.a(T.t + hasard() * 16, () => this.image());
  }
  now() { return this.T.t * (1 + this.derive) + this.decal; }
  dans(f) { const p = actuel; actuel = this; try { return f(); } finally { actuel = p; } }
  image() {
    if (!this.vivant) return; if (!this.gele) this.dans(() => { const I = this.images; this.images = []; for (const f of I) f(); const L = this.raf; this.raf = []; for (const f of L) f(this.now()); }); this.tImg = this.T.t; this.apres?.();
    const h = this.hasard, d = 1000 / this.fps + (h() - 0.5) * 2 + (h() < this.accrocs ? 60 + h() * 120 : 0); this.T.a(this.T.t + d, () => this.image());
  }
}
/** Deux clients réunis en salon, prêts à partir. */
export async function monter({ map = 'plat', cars: V = ['proto', 'proto'], lat = [40, 200], perte = 0.05, uniforme = false, graine = 1, fps = [60, 60], accrocs = 0.002, noms = ['b', 'a'] } = {}) {
  const T = new Temps(), h = alea(graine), res = new Reseau(T, { lat, perte, uniforme }, h);
  const A = new Client(T, res, noms[0], { decal: 12345.6, mur: 1.7e12, derive: 3e-5, fps: fps[0], accrocs, hasard: h }), B = new Client(T, res, noms[1], { decal: 987654.3, mur: 1.7e12 + 4321, derive: -4e-5, fps: fps[1], accrocs, hasard: h });
  const attendre = async (p) => { let r, fini = false; p.then((x) => { r = x; fini = true; }); await T.jusqua(T.t + 30000, () => fini); return r; };
  const code = await attendre(A.net.host()), ok = await attendre(B.net.join(code)); A.net.choose({ car: V[0], color: 0, map }); B.net.choose({ car: V[1], color: 1 }); await T.jusqua(T.t + 2500); A.net.ready(true); B.net.ready(true); await T.jusqua(T.t + 700);
  return { T, res, A, B, code, ok, attendre };
}
/** Lance la course ; `pose(k, car, W)` place chaque véhicule, `pilote[k](t, input, car, W)` est appelé avant chaque pas. */
export async function partir(S, { pose = null, pilote = [] } = {}) {
  const { T, A, B } = S; for (const c of [A, B]) c.game.on('state', (s) => { if (s !== 'pret') return; const k = c.net.me, G = c.game; if (!c.net.vif) return; T.a(T.t, () => { if (pose) pose(k, G.cars[k], G.world); if (pilote[k]) G.bots[k] = { drive: () => pilote[k](G.world.t, G.cars[k].input, G.cars[k], G.world) }; }); });
  S.lance = A.net.start(); await T.jusqua(T.t + 15000, () => A.game.state === 'course' && B.game.state === 'course'); S.t0 = T.t; return S;
}
/** Référence : la même scène dans un seul monde à deux véhicules locaux. */
export function reference({ map, cars: V, pose, pilote, duree }) {
  const c = { raf: [] }; actuel = c; const G = new Game({ clientWidth: 1200, clientHeight: 700 }); G.prepare({ map, mode: 'duo', players: V.map((car, i) => ({ car, color: i, kind: 'local', up: {} })) }); G.cars.forEach((v, k) => pose && pose(k, v, G.world)); G.bots = pilote.map((f, k) => (f ? { drive: () => f(G.world.t, G.cars[k].input, G.cars[k], G.world) } : null)); G.go(); G.last = 1000; for (let t = 1000; t < 1000 + duree * 1000; t += 1000 / 60) { const L = c.raf; c.raf = []; for (const f of L) f(t); } return G;
}
/** Position vraie (interpolée) du véhicule k dans une trace. */
export function lireTrace(tr, k, t) { let a = 0, b = tr.length - 1; if (t <= tr[0][0]) return tr[0][k + 1]; if (t >= tr[b][0]) return tr[b][k + 1]; while (b - a > 1) { const m = (a + b) >> 1; if (tr[m][0] <= t) a = m; else b = m; } const u = (t - tr[a][0]) / Math.max(1e-9, tr[b][0] - tr[a][0]), P = tr[a][k + 1], Q = tr[b][k + 1]; return P.map((x, i) => x + (Q[i] - x) * u); }
/** Écart entre l'ombre vue chez `vu` et le véhicule vrai chez `vrai` (m), sur [t0, t1] en temps de course. */
export function ecarts(vu, vrai, k, t0 = 0, t1 = 1e9) { const E = [], a = vu.game.view.trace, b = vrai.game.view.trace, fin = b.at(-1)[0]; for (const e of a) { if (e[0] < t0 || e[0] > t1 || e[0] > fin) continue; const q = lireTrace(b, k, e[0]), p = e[k + 1]; E.push(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); } return stat(E); }
export const stat = (E) => { if (!E.length) return { n: 0 }; const S = [...E].sort((a, b) => a - b), q = (x) => +S[Math.min(S.length - 1, Math.floor(x * S.length))].toFixed(3); return { n: S.length, moy: +(E.reduce((a, b) => a + b, 0) / E.length).toFixed(3), p50: q(0.5), p95: q(0.95), max: q(1) }; };
/** Écart entre les deux temps de course au même instant réel (ms). */
export const desync = (S) => { const f = (c) => c.game.world.t * 1000 + c.game.acc * 1000 - c.tImg; return f(S.A) - f(S.B); };
