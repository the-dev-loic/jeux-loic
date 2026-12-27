// Le son du jeu : écoute la partie, fait vivre moteurs, effets, ambiances et musique. Rien ne démarre avant unlock() ; muet sans erreur si Web Audio manque.
import { save } from '../save.js';
import { clamp } from './synthese.js';
import { Table } from './table.js';
import { Musique } from './musique.js';
import { Effets, CLES, CLES_UI } from './effets.js';
import { Ambiances } from './ambiances.js';
import { VoixVehicule, clesVehicule, profil } from './moteurs.js';

const lisse = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, val = (x, t, w) => (typeof x === 'function' ? x(t, w) : x), nav = typeof document !== 'undefined';
export class Son {
  /** test : { ctx, direct } pour un rendu hors ligne. */
  constructor(game, test = null) {
    this.game = game; this.test = test; this.vol = { son: save.opt?.son ?? 0.8, musique: save.opt?.musique ?? 0.5, genre: save.opt?.genre }; this.T = null; this.voix = []; this.choixMenu = null; this.I = 0.15; this.D = 0; this.cartes = null; this.averti = new Set();
    const sur = (k, f) => { try { game?.on?.(k, (d) => this.essaie(k, () => f(d))); } catch { /* jeu factice */ } }; sur('state', () => this.synchro()); sur('event', (e) => this.evenement(e)); sur('frame', (dt) => this.image(dt)); sur('fin', (r) => this.T && !game.demo && this.fx.fin(r));
  }
  /** Une panne de son ne doit jamais arrêter le jeu. */
  essaie(ou, f) { if (!this.T || this.dort) return undefined; try { return f(); } catch (e) { if (!this.averti.has(ou)) { this.averti.add(ou); console.warn('son :', ou, e); } return undefined; } }

  /* ---------- interface publique ---------- */
  /** Au premier geste du joueur (peut être rappelé sans risque). */
  unlock() {
    if (this.T) { this.reprends(); return; } if (this.mort) return;
    try {
      const AC = this.test?.ctx ? null : globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC && !this.test?.ctx) { this.mort = true; return; } const c = this.test?.ctx || new AC({ latencyHint: 'interactive' }); this.ctx = c; if (!this.test) c.resume?.()?.catch?.(() => {});
      this.T = new Table(c, { direct: !!this.test?.direct }); this.M = this.T.M = new Musique(this.T); this.M.genre = this.vol.genre || 'hardstyle'; this.fx = new Effets(this.T, this.M); this.amb = new Ambiances(this.T, this.M, (s, l) => this.place(s, l)); this.fx.place = (s, l) => this.place(s, l);
      this.T.efface = (niveau, duree) => { const g = this.T.baisse.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(niveau, t, 0.05); g.setTargetAtTime(1, t + duree, 0.7); };
      this.T.volume(this.vol, 0.01); this.T.coupe(false, 0.05); this.T.banque.prepare(CLES_UI, true); this.T.banque.prepare(CLES); this.M.fixes = new Set([...CLES, ...CLES_UI]); if (!this.test) { this.M.graine = 1 + ((Math.random() * 1e5) | 0); this.veille(); } // couplets différents à chaque visite
      import('../catalogue.js').then((m) => { this.cartes = m.maps; this.synchro(); }).catch(() => {}); this.synchro();
    } catch (e) { console.warn('son indisponible', e); this.mort = true; this.T = null; }
  }
  /** Bande-son : 'hardstyle', 'techno' ou 'gabber'. */
  genre(g) { this.vol.genre = g; if (this.M) this.suis(this.M.choisit(g)); }
  volume(v = {}) { for (const k of ['son', 'musique']) if (Number.isFinite(v[k])) this.vol[k] = clamp(v[k], 0, 1); this.essaie('volume', () => this.T.volume(this.vol)); }
  /** Musique des menus : celle d'un col (version posée), ou celle du titre avec null. */
  menu(mapId = null) { this.choixMenu = mapId || null; this.essaie('menu', () => this.synchro()); }
  ui(nom) { this.essaie('ui', () => { const B = this.T.banque; if (B.sons.has('fx:clic')) this.fx.ui(nom); else { const t = performance.now(); this.suis(B.prepare(['fx:clic', 'fx:survol', 'fx:loin'], true).then(() => performance.now() - t < 450 && this.essaie('ui', () => this.fx.ui(nom)))); } }); } // le tout premier clic attend son échantillon
  suis(p) { p?.catch?.((e) => console.warn('son :', e)); }

  /* ---------- horloge et sommeil ---------- */
  veille() {
    const c = this.ctx; this.battement = setInterval(() => { if (c.state === 'running') this.essaie('musique', () => this.M.tic()); }, 40); if (!nav) return;
    const cache = () => { this.dort = document.hidden; clearTimeout(this.somme); if (this.dort) { this.T.coupe(true, 0.015); this.somme = setTimeout(() => { if (this.dort) c.suspend?.()?.catch?.(() => {}); }, 120); } else this.reprends(); };
    document.addEventListener('visibilitychange', cache); addEventListener('pagehide', () => { this.T.coupe(true, 0.01); }); addEventListener('pageshow', () => { if (!document.hidden) cache(); }); c.addEventListener?.('statechange', () => { if (c.state === 'running' && !document.hidden) this.T.coupe(false, 0.08); });
    for (const g of ['pointerdown', 'touchend', 'keydown']) addEventListener(g, () => { if (c.state !== 'running' && c.state !== 'closed' && !document.hidden) this.reprends(); }, { passive: true, capture: true }); // iOS rend la main au premier geste après une interruption
  }
  reprends() { const c = this.ctx; if (!c || this.test) return; this.dort = nav && document.hidden; if (this.dort) return; this.essaie('synchro', () => this.synchro()); if (c.state !== 'running') c.resume?.()?.then?.(() => { if (!this.dort) this.T.coupe(false, 0.08); })?.catch?.(() => {}); else this.T.coupe(false, 0.08); }

  /* ---------- écrans ---------- */
  /** Met le son d'accord avec l'écran en cours. Appelable à tout moment. */
  synchro() {
    if (!this.T) return; const g = this.game, st = g.state, map = g.course?.map, jeu = st !== 'menu' && !!g.world && !g.demo;
    if (jeu) { this.suis(this.T.espace(ESPACES.includes(map?.id) ? map.id : 'menu')); this.suis(this.M.joue(ESPACES.includes(map?.id) ? map.id : 'meleze', map?.musique || {}, { retard: st === 'pret' ? 0.2 : 0 })); }
    else { const id = this.choixMenu, C = id && this.cartes?.[id]; this.suis(this.T.espace(ESPACES.includes(id) ? id : 'menu')); if (!id || C || !this.cartes) this.suis(this.M.joue(ESPACES.includes(id) ? id : 'menu', C?.musique || {}, { pose: true })); }
    if (g.world !== this.monde || jeu !== this.enJeu) { this.monde = g.world; this.enJeu = jeu; this.monte(g, map, jeu); if (jeu) this.suis(this.T.banque.prepare(this.voix.flatMap((v) => clesVehicule(v.v.def)), true)); } // demandés en dernier, les moteurs passent en tête de file
    const p = st === 'pause', c = this.ctx.currentTime; this.T.voile.frequency.setTargetAtTime(p ? 850 : 19000, c, p ? 0.12 : 0.25); if (p !== this.enPause) { this.enPause = p; this.T.baisse.gain.cancelScheduledValues(c); this.T.baisse.gain.setTargetAtTime(p ? 0.6 : 1, c, 0.2); } if (!jeu || p || st === 'fin') this.fx.coupe();
    if (jeu && st === 'pret') { const k = [map?.id, ...this.voix.map((v) => v.v.id)].join(); if (k !== this.depart) for (const v of this.voix) v.demarreur(); this.depart = k; } // le démarreur ne tourne pas quand on recommence
  }
  /** Nouvelle partie : une voix par véhicule, les sons du lieu. */
  monte(g, map, jeu) {
    for (const v of this.voix) v.ferme(); this.voix = []; const T = this.T, cars = g.cars || []; this.fx.map = map?.id; if (map) this.amb.monte(map); if (!jeu) return;
    const cle = (v) => JSON.stringify(profil(v.def)); this.voix = cars.map((v, i) => new VoixVehicule(T, v, i, map?.id, i > 0 && cle(v) === cle(cars[0]))); this.etat = cars.map(() => ({ air: 0, vy: 0, wet: 0 })); this.I = 0.2; this.D = 0; this.plaques = {};
  }

  /* ---------- où est-ce ? ---------- */
  /** Véhicules suivis par une caméra locale. */
  oreilles() { const g = this.game, C = g.cars || [], P = g.players || [], me = g.cfg?.mode === 'net' ? g.cfg.me : null; if (me !== null && me !== undefined && C[me]) return [C[me]]; const L = C.filter((v, i) => !v.ko && (P[i]?.kind !== 'ia' || g.view?.split)); return L.length ? L : [C.find((v) => !v.ko) || C[0]].filter(Boolean); }
  /** Panoramique selon la caméra, atténuation selon la distance au joueur le plus proche. */
  place(s, l = 0) {
    const g = this.game, V = g.view?.views, T = g.course?.t; let k = 0, d = 1e9; const O = this.oreilles(); O.forEach((v, i) => { const x = Math.hypot(v.p[0] - s, v.p[2] - l); if (x < d) { d = x; k = i; } }); let pan = O[k] ? clamp((s - O[k].p[0]) * 0.02 + (l - O[k].p[2]) * 0.05, -0.8, 0.8) : 0; const split = g.view?.split && V?.length > 1;
    const cam = V?.[split ? Math.min(k, V.length - 1) : 0]?.cam, m = cam?.matrixWorld?.elements; if (m && T) { const o = {}; T.toWorld(s, l, T.baseH(s), o); const dx = o.x - m[12], dy = o.y - m[13], dz = o.z - m[14], r = dx * m[0] + dy * m[1] + dz * m[2]; pan = clamp(1.15 * r / (Math.hypot(dx, dy, dz) + 5), -0.85, 0.85); } if (split && V[0].w < 1) pan = clamp(pan * 0.5 + (k ? 0.45 : -0.45), -0.9, 0.9);
    return { pan, att: 1 / (1 + (Math.max(0, d - 6) / 26) ** 2), d };
  }

  /* ---------- la partie ---------- */
  evenement(e) { const g = this.game; if (g.demo || !this.fx) return; const v = e.v || e.a, p = v ? this.place(e.s ?? v.p[0], e.l ?? v.p[2]) : { pan: 0, att: 1 }; p.i = e.i ?? -1; this.fx.joue(e, p, g.world); }
  image(dt) {
    const g = this.game, W = g.world, st = g.state; if (!W || !g.cars || this.ctx.state !== 'running' && !this.test) return; if (W !== this.monde) this.synchro(); const course = st === 'course', marche = (course || st === 'pret') && !g.demo, O = this.oreilles(), humain = g.players?.some((p) => p.kind === 'local'); let vit = 0, air = 0, res = 1, av = 0, D = 0;
    this.voix.forEach((x, i) => this.essaie('moteur', () => {
      const v = x.v, p = this.place(v.p[0], v.p[2]), E = this.etat[i]; x.maj(dt, { marche, pan: p.pan * 0.8, att: O.includes(v) ? 1 : p.att }); if (!course) return; p.i = i;
      if (v.airT > 0) { E.air = Math.max(E.air, v.airT); } else { if (E.air > 0.16 && v.ground) { const T = g.course.t, pente = T.slope(v.p[0], 1.5); this.fx.atterrit(v, Math.max(0, pente * v.v[0] - E.vy), E.air, p); } E.air = 0; } if (v.airT > 0) E.vy = v.v[1];
      if ((v.wet || 0) > 0.25 && E.wet <= 0.25 && this.fx.libre('eau' + i, 0.7)) this.T.coup('fx:plouf', { g: 0.5 * p.att * clamp(0.3 + Math.abs(v.v[0]) / 14, 0.3, 1), pan: p.pan }); E.wet = (v.wet || 0) > 0.12 ? Math.max(E.wet, v.wet) : 0;
      if (O.includes(v)) { vit = Math.max(vit, Math.hypot(v.v[0], v.v[1])); air = Math.max(air, v.airT); const q = this.danger(W, v); av = Math.max(av, q.av); D = Math.max(D, q.D); if (!v.ko && (humain ? g.players[i]?.kind === 'local' : 1)) res = Math.min(res, v.fuel); }
    })); this.essaie('musique', () => { const a = this.M.actuel; if (course && air > 0.55) a?.vole(true); else if (!course || air === 0) a?.vole(false, course ? 1 : 0); });
    const col = g.course.t.col || 2000, s = O[0]?.p[0] || 0, prog = clamp(s / col, 0, 1), I = marche ? clamp(0.1 + 0.52 * clamp(vit / 18, 0, 1.15) + 0.2 * prog + 0.07 * lisse(0.3, 0.9, air) + (s > col ? 0.12 : 0), 0, 1) : 0.05; if (res < 0.2) D = Math.max(D, 0.42 + 0.25 * lisse(0.18, 0.03, res)); if (st === 'fin' || st === 'pause') D = 0; const pas = Math.max(dt, 0.001);
    this.I += (I - this.I) * (1 - Math.exp(-pas / (I > this.I ? 1.5 : 3.5))); this.D += (D - this.D) * (1 - Math.exp(-pas / (D > this.D ? 0.35 : 2.2))); this.M.regle(this.I, this.D);
    if (!g.demo) this.essaie('effets', () => this.fx.maj({ vit, air, reserve: res, cordeT: W.rope?.on ? W.rope.T : 0, treuil: W.rope?.on && W.rope.winch, avalanche: av, marche: course, dt })); if (course) this.essaie('portes', () => this.portes(W, s));
    this.ta = (this.ta || 0) + dt; if (this.ta > 0.05) { const gl = st === 'pause' ? 0.3 : g.demo || st === 'menu' ? 0.45 : 1, C = g.view?.vue ? [{ s: g.view.vue.s, l: g.view.vue.l || 0 }] : O.map((v) => ({ s: v.p[0], l: v.p[2] })); const pas = this.ta; this.ta = 0; this.essaie('ambiance', () => this.amb.maj(W.t, W, C, gl, pas)); if (course) this.essaie('mobiles', () => this.fx.devale(this.mobile(W, O))); } if (this.test) this.M.tic();
  }
  /** Danger alentour : avalanche ou front mobile derrière, eau ou lave tout près. */
  danger(W, v) {
    let D = 0, av = 0; const x = v.p[0], t = W.t; if (v.ko) return { D, av }; for (const h of W.terrain.hazards) { const a = val(h.s0, t, W), b = val(h.s1, t, W), mobile = typeof h.s1 === 'function' || typeof h.s0 === 'function'; if (!(b > a) || a > x + 60 || b < x - 95) continue; if (mobile) { const q = 1 - Math.max(0, x < a ? a - x : x - b) / 90, k = q * q * (3 - 2 * q); if (h.why === 'avalanche' || /aval/.test(h.kind)) av = Math.max(av, k); D = Math.max(D, 0.35 + 0.65 * k); } else if (h.ko !== null && x > a - 4 && x < b + 4) D = Math.max(D, 0.55 * lisse(-2.2, 0.1, h.depth(t, clamp(x, a, b), v.p[1], v.p[2], W))); } return { D, av };
  }
  /** Le tronc ou le boulet en mouvement le plus menaçant dans les parages. */
  mobile(W, O) { let m = null; for (const v of O) for (const o of W.near(v.p[0]) || []) { if (!o.move || o.type === 'box') continue; const P = W.at(o); if (P.off) continue; const vit = Math.hypot(P.vs, P.vy), d = Math.hypot(P.s - v.p[0], P.l - v.p[2], P.y - v.p[1]), force = Math.min(1, vit / 9) * (1 - lisse(4, 42, d)); if (force > 0.02 && (!m || force > m.force)) m = { force, vit, bois: o.type === 'log', pan: this.place(P.s, P.l).pan }; } return m; }
  /** Plaques des portes à deux : un déclic quand on les presse. */
  portes(W, s) { for (const g of W.terrain.gates || []) { if (Math.abs(g.s - s) > 45 || W.fired[g.id] !== undefined) continue; for (const k of ['g', 'd']) { const h = W.held[g.id + k], on = h ? h[0] || h[1] : 0; if (on && !this.plaques[g.id + k]) { const q = this.place(g.s - g.plate, k === 'g' ? -2 : 2); this.T.coup('fx:declic', { g: 0.45 * q.att, pan: q.pan, prio: 2 }); this.T.note('celesta', this.M.ton.no(k === 'g' ? 0 : 2, 1), { g: 0.16, d: 0.4, fin: 0.4 }); } this.plaques[g.id + k] = on; } } }
}
const ESPACES = ['meleze', 'marees', 'carriere', 'seracs', 'chaudiere', 'orgues', 'lanternes', 'horloge'];
