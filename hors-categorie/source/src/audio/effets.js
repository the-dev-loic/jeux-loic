// Tous les sons ponctuels : chocs, corde, ramassages, KO, atouts, alertes, interface. Les notes sont prises dans la gamme du col et accordées à la musique.
import { clamp } from './synthese.js';
import { matiere, genreAtout } from './moteurs.js';

const lisse = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, hasard = (a, b) => a + (b - a) * Math.random(), var2 = () => (Math.random() * 3) | 0;
export const CLES = ['celesta', 'guitare', 'marimba'].flatMap((i) => [54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87, 90].map((m) => `${i}:${m}`)).concat(
  ['terre', 'neige', 'sable', 'bois', 'roche', 'glace', 'metal', 'tole'].flatMap((m) => [0, 1, 2].map((i) => `choc:${m}:${i}`)), [0, 1, 2].map((i) => `fx:contact:${i}`),
  ['ressort', 'glouglou', 'lance', 'lache', 'rupture', 'loin', 'porte', 'declic', 'toc', 'froisse', 'siffle', 'tousse', 'plouf', 'bulles', 'gresille', 'avalanche', 'tourne', 'demarreur', 'vitesse', 'petard', 'voile', 'bond', 'echasse', 'crampon', 'turbo', 'decharge', 'replie', 'piece', 'presse'].map((n) => `fx:${n}`), ['boucle:vent', 'boucle:grince', 'boucle:frotte'], [57, 60, 63, 66, 69, 72, 75, 78, 81].map((m) => `solo:${m}`), [39, 42, 45, 48].map((m) => `power:${m}`), ['perc:gonfle:0', 'perc:roulement:0', 'perc:tambour:0', 'perc:tic:0', 'perc:taiko:0', 'perc:crash:0']);
export const CLES_UI = ['fx:clic', 'fx:survol', 'fx:loin', 'fx:piece', ...[60, 63, 66, 69, 72, 75, 78, 81].flatMap((m) => [`celesta:${m}`, `marimba:${m}`])];

export class Effets {
  constructor(T, musique) { this.T = T; this.M = musique; this.vus = new Map(); this.chaine = [0, 0]; this.dernier = [-9, -9]; this.alerte = 0; this.grince = null; this.vent = null; this.gronde = null; this.cliquet = 0; this.tenues = {}; }
  /** Limite les rafales : vrai si le son `cle` peut repartir (délai minimal, ou coup nettement plus fort). */
  libre(cle, delai, force = 1) { const t = this.T.ctx.currentTime, a = this.vus.get(cle); if (a && t - a.t < delai && force < a.f * 1.6) return false; if (a && t - a.t < 0.025) return false; this.vus.set(cle, { t, f: force }); return true; }
  /** Petite phrase : [[instant s, durée s, degré], …] dans la gamme en cours. */
  phrase(inst, L, { g = 0.4, oct = 0, bus = this.T.effets, pan = 0, t = 0 } = {}) { const q = Math.max(t, this.T.ctx.currentTime), ton = this.M.ton; for (const [a, d, x, v = 1] of L) this.T.note(inst, ton.no(x, oct), { t: q + a, d, g: g * v, bus, pan }); }

  /* ---------- événements du jeu ---------- */
  joue(e, p, W) { // p = { pan, att } ; W = monde
    const T = this.T, { v } = e, c = T.ctx.currentTime, map = this.map; const f = this['ev_' + e.type]; if (f) f.call(this, e, p, W, T, c, map);
  }
  ev_choc({ v, vi, sol, ny }, p, W, T, c, map) {
    if (!(vi > 1.6) || !this.libre('choc' + p.i, 0.085, vi)) return; const k = lisse(1.5, 13, vi), s = sol ? matiere(null, sol, map) : matiere(W?.terrain?.surfaceAt?.(v.p[0], v.p[2]), null, map), m = { herbe: 'terre', gravier: 'terre', eau: 'sable' }[s] || s, dur = m === 'roche' || m === 'metal' || m === 'bois' || m === 'glace';
    T.coup(`choc:${m}:${var2()}`, { g: (0.2 + 0.34 * k) * p.att, vite: hasard(0.92, 1.1) * (1.12 - 0.26 * k), bas: 900 + 9000 * k, pan: p.pan, prio: vi > 5 ? 1 : 0 }); if (v && vi > 3.4 && (dur || ny < 0.6 || v.body > 0)) T.coup(`choc:tole:${var2()}`, { g: (0.04 + 0.27 * k) * p.att, vite: hasard(0.9, 1.15) * Math.cbrt(900 / (v.m || 900)), bas: 1200 + 9000 * k, pan: p.pan });
  }
  ev_contact({ vi, s, l }, p, W, T) { if (!this.libre('contact', 0.11, vi)) return; const k = lisse(1.2, 9, vi); T.coup(`fx:contact:${var2()}`, { g: (0.16 + 0.6 * k) * p.att, vite: hasard(0.9, 1.12) * (1.1 - 0.2 * k), bas: 1600 + 9000 * k, pan: p.pan, prio: 2 }); if (vi < 3) T.coup('fx:frotte', { g: 0.16 * p.att, vite: hasard(0.85, 1.2), pan: p.pan, prio: 0 }); }
  /** Atterrissage, détecté image par image : vy = vitesse d'enfoncement, air = temps de vol. */
  atterrit(v, vy, air, p) { if (!this.libre('sol' + p.i, 0.2, vy)) return; const k = clamp(lisse(1.2, 11, vy) * 0.8 + lisse(0.3, 2.2, air) * 0.35, 0, 1); this.T.coup('fx:ressort', { g: (0.13 + 0.33 * k) * p.att, vite: hasard(0.94, 1.06) * (1.15 - 0.25 * k) * Math.cbrt(900 / (v.m || 900)), bas: 700 + 7000 * k, pan: p.pan }); }
  ev_corde({ on, casse, loin }, p, W, T, c) { if (casse) { T.coup('fx:rupture', { g: 0.6, prio: 2 }); this.phrase('marimba', [[0.14, 0.3, 1], [0.3, 0.5, -3]], { g: 0.24 }); } else if (loin) T.coup('fx:loin', { g: 0.3, prio: 2 }); else { T.coup(on ? 'fx:lance' : 'fx:lache', { g: 0.42, vite: hasard(0.96, 1.05), prio: 2 }); if (on) this.phrase('guitare', [[0.18, 0.6, 0], [0.25, 0.8, 4]], { g: 0.18 }); } }
  ev_declenche({ id }, p, W, T, c) {
    const porte = W?.terrain?.gates?.find?.((g) => g.id === id); if (porte) { const q = this.place(porte.s, 0); T.coup('fx:porte', { g: 0.55 * q.att, pan: q.pan, prio: 2 }); this.phrase('celesta', [[0.05, 0.5, 0], [0.17, 0.5, 2], [0.29, 0.5, 4], [0.41, 1.2, 7]], { g: 0.24, oct: 1 }); return; }
    if (/aval|coulee/i.test(id) || /^av0?$/.test(id)) { T.coup('fx:avalanche', { g: 0.75, bus: T.loin, prio: 2 }); this.phrase('solo', [[0, 0.9, 1], [0.02, 0.9, 0]], { g: 0.22 }); }
  }
  ev_sec(e, p, W, T) { T.coup('fx:tousse', { g: 0.5 * p.att, pan: p.pan, prio: 2 }); }
  ev_atout({ v }, p, W, T, c) { const n = genreAtout(v.def), G = { voile: 0.5, bond: 0.5, echasse: 0.4, crampon: 0.42, turbo: 0.55 }; T.coup(`fx:${n}`, { g: G[n] * p.att, pan: p.pan, vite: hasard(0.97, 1.04), prio: 2 }); }
  ev_tonneau({ v }, p, W, T) { const n = clamp(v?.stat?.flips || 1, 1, 6); T.coup('fx:tourne', { g: 0.42 * p.att, pan: p.pan, vite: 1 + 0.05 * n }); this.phrase('celesta', [[0.06, 0.4, n - 1], [0.16, 0.4, n + 1], [0.26, 0.9, n + 3]], { g: 0.2 * p.att, oct: 1, pan: p.pan * 0.5 }); }
  ev_vol({ t }, p) { if (t > 1.1) this.phrase('celesta', [[0.05, 0.35, 0], [0.13, 0.7, 4]], { g: 0.13 * p.att, oct: 1, pan: p.pan * 0.5 }); }
  ev_cabre({ t }, p) { this.phrase('marimba', [[0, 0.3, 4], [0.09, 0.5, Math.min(9, 5 + Math.floor(t))]], { g: 0.34 * p.att, oct: 1, pan: p.pan * 0.5 }); }
  /** Edelweiss : la note monte d'un degré à chaque fleur enchaînée, puis carillonne en haut. */
  ev_edel(e, p, W, T, c) { const i = Math.max(0, p.i), k = c - this.dernier[i] < 1.5 ? this.chaine[i] + 1 : 0; this.chaine[i] = k; this.dernier[i] = c; const d = k < 15 ? k : [14, 11, 9, 11][k % 4], n = this.M.ton.no(d, 1); T.note('celesta', Math.min(96, n), { g: 0.42, d: 0.5, fin: 0.5, pan: p.pan * 0.5 + (i ? 0.15 : -0.1), bus: T.effets }); T.note('celesta', Math.min(96, n) + 12, { t: c + 0.012, g: 0.13, d: 0.2, fin: 0.25, pan: p.pan * 0.5 }); }
  ev_bidon({ low = 0.5 }, p, W, T, c) {
    T.coup('fx:glouglou', { g: 0.5 * p.att, pan: p.pan, prio: 2 }); const A = this.M.accord(0), q = c + 0.1, soulage = 1 - lisse(0.05, 0.4, low); [...A, A[0] + 12, A[1] + 12, A[2] + 12].forEach((n, k) => { T.note('guitare', n, { t: q + k * 0.045, g: 0.26 + 0.1 * soulage, d: 1.6, fin: 0.5, pan: p.pan * 0.4 }); if (k > 2) T.note('celesta', n + 12, { t: q + k * 0.045 + 0.02, g: 0.1 + 0.08 * soulage, d: 1.2, fin: 0.5 }); });
    if (soulage > 0.4) for (const n of A) T.note('solo', n, { t: q + 0.05, d: 0.9, vif: 0.18, fin: 0.5, g: 0.12 * soulage }); this.M.T.efface?.(0.6, 0.7);
  }
  ev_ko({ v, why }, p, W, T, c) {
    const S = { tete: [['fx:toc', 0.62], ['choc:tole:1', 0.3]], retourne: [['fx:froisse', 0.6]], chute: [['fx:siffle', 0.55, 'loin']], panne: [['fx:decharge', 0.16], ['fx:declic', 0.3]], noye: [['fx:bulles', 0.7]], brule: [['fx:gresille', 0.6]], ecrase: [['fx:presse', 0.6, 0, 1, 0.22], ['fx:froisse', 0.5]], avalanche: [['fx:avalanche', 0.8, 'loin']], abandon: [['fx:declic', 0.3]] }[why] || [['fx:froisse', 0.5]];
    for (const [cle, g, bus, vite = 1, decale = 0] of S) T.coup(cle, { g: g * p.att, bus: bus ? T.loin : T.effets, vite, decale, pan: p.pan, prio: 2 }); const fini = !W?.vehicles?.some?.((x) => !x.ko), t = c + (why === 'chute' ? 1.15 : 0.35); // la glissade du thème : trois, deux, un… et la quinte du bas
    this.phrase('solo', fini ? [[0, 0.17, 3], [0.2, 0.17, 2], [0.4, 0.22, 0], [0.68, 1.3, -3]] : [[0, 0.2, 0, 0.8], [0.24, 0.6, -3, 0.8]], { t, g: 0.3 }); if (fini) { T.coup('perc:tambour:0', { t: t + 0.68, g: 0.4, bus: T.loin }); T.efface(0.35, 2.4); }
  }
  ev_secours(e, p, W, T, c) { T.coup('fx:lance', { g: 0.4, pan: p.pan, prio: 2 }); this.phrase('guitare', [[0.1, 0.5, 0], [0.2, 0.5, 1], [0.3, 0.5, 3], [0.4, 1.2, 4], [0.5, 1.2, 7]], { g: 0.3 }); }
  /** Le col : le sommet du thème, harmonisé, sur un roulement et un carillon. */
  ev_col(e, p, W, T, c) {
    if (!this.libre('col', 4)) return; T.efface(0.22, 3.4); const n = this.M.ton, t = c + 0.3, u = 0.135, L = [[0, 2.8, 4], [3, 0.9, 5], [4, 1.8, 7], [6, 1.8, 8], [8, 9, 9]], G = { bus: T.effets }; T.coup('perc:roulement:0', { t: c, g: 0.34, vite: 1.05 }); T.coup('perc:gonfle:0', { t: c, g: 0.2, vite: 1.15, bus: T.loin });
    const maj = (d) => { const x = n.no(d); return d === 9 ? n.no(7) + 4 : x; }; for (const [a, l, d] of L) { T.note('solo', maj(d), { ...G, t: t + a * u, d: l * u, g: 0.46, pan: -0.12 }); T.note('solo', maj(d === 9 ? 7 : d - 2), { ...G, t: t + a * u, d: l * u, g: 0.3, pan: 0.15 }); } // tierce majeure au sommet : la lumière
    const f = t + 8 * u; T.note('power', 38 + ((n.no(0) - 38) % 12), { ...G, t: f, d: 9 * u, g: 0.34, fin: 0.6 }); T.coup('perc:crash:0', { t: f, g: 0.3 }); T.coup('perc:taiko:0', { t: f, g: 0.6 }); T.coup('perc:tambour:0', { t: f, g: 0.4 }); [n.no(7), n.no(7) + 4, n.no(4, 1), n.no(7, 1), n.no(7, 1) + 4].forEach((x, k) => T.note('celesta', x + 12 > 98 ? x : x + 12, { t: f + 0.05 + k * 0.075, g: 0.26, d: 1.8, fin: 0.8, pan: -0.4 + 0.2 * k }));
  }
  /** Fin de course : une cadence ; plus lumineuse si c'est un record. */
  fin(r = {}) { const t = this.T.ctx.currentTime + 0.25; if (r.record || r.col) this.phrase('celesta', [[0, 0.4, 4], [0.14, 0.4, 5], [0.28, 0.4, 7], [0.42, 1.6, 9], [0.42, 1.6, 11]], { t, g: 0.26, oct: 1 }); else this.phrase('guitare', [[0, 0.5, 4], [0.2, 0.5, 2], [0.4, 0.5, 1], [0.6, 1.8, 0], [0.62, 1.8, -3]], { t, g: 0.28 }); }

  /* ---------- sons continus ---------- */
  /** o : { vit, air, reserve (0-1, la plus basse des joueurs locaux vivants), cordeT, treuil, avalanche (0-1), pan, marche, dt } */
  maj(o) {
    const T = this.T, c = T.ctx.currentTime, on = o.marche ? 1 : 0; this.vent ||= T.boucle('boucle:vent', { bus: T.ambiance, bas: 400 }); const w = clamp(o.vit / 24, 0, 1.3), a = clamp(o.air / 1.1, 0, 1); this.vent.filtre(300 + 1500 * w + 1300 * a * w, 0.12); this.vent.regle(on * clamp(0.3 * w ** 1.7 + 0.2 * a * w, 0, 0.6), 0.85 + 0.35 * w, 0.12);
    const T1 = on * lisse(1200, 17000, o.cordeT || 0) ** 0.7; if (T1 > 0.01 || this.grince) { this.grince ||= T.boucle('boucle:grince', { bus: T.effets }); this.grince.regle(0.34 * T1, 0.72 + 0.6 * T1, 0.07); }
    if (o.treuil && on) { this.cliquet -= o.dt; if (this.cliquet <= 0) { this.cliquet = 0.115; T.coup('perc:tic:0', { g: 0.13, vite: 0.62, prio: 0 }); } }
    const av = on * (o.avalanche || 0); if (av > 0.01 || this.gronde) { this.gronde ||= T.boucle('boucle:amb-avalanche', { bus: T.ambiance, bas: 500 }); this.gronde.filtre(180 + 1600 * av * av, 0.2); this.gronde.regle(0.62 * av, 0.8 + 0.25 * av, 0.25); }
    // réserve : deux petites notes de bois, calées sur la musique, qui se resserrent
    if (on && o.reserve < 0.2 && o.reserve > 0) { if (c > this.alerte - 0.05) { const P = this.M.periode, n = o.reserve < 0.06 ? 1 : o.reserve < 0.12 ? 2 : 4, t = Math.max(c, this.M.temps(c)), g = 0.2 + 0.12 * (1 - o.reserve / 0.2); if (t - c < 0.35 || !this.alerte) { T.note('marimba', this.M.ton.no(4, 1), { t, g, d: 0.3 }); T.note('marimba', this.M.ton.no(o.reserve < 0.1 ? 1 : 0, 1), { t: t + P / 2, g: g * 0.8, d: 0.3 }); this.alerte = t + P * n; } } } else this.alerte = 0;
  }
  /** Ce qui dévale tout près (tronc, boulet) : on l'entend rouler avant de le voir. m : { force 0-1, vit, bois, pan } ou null */
  devale(m) { const k = m ? (m.bois ? 'boucle:roule-bois' : 'boucle:roule-gravier') : this.rk; if (!k) return; if (this.rk !== k) { this.roule?.stop(0.1); this.roule = this.T.boucle(k, { bus: { e: (this.rp ||= this.sortieRoule()) } }); this.rk = k; } if (m && this.rp.pan) this.rp.pan.setTargetAtTime(m.pan, this.T.ctx.currentTime, 0.1); this.roule.regle(m ? 0.75 * m.force : 0, m ? 0.5 + 0.035 * Math.min(16, m.vit) : 0.6, 0.08); }
  sortieRoule() { const T = this.T, p = T.panneau(0) || T.ctx.createGain(); p.connect(T.effets.e); return p; }
  coupe() { if (this.roule) { this.roule.stop(0.15); this.roule = null; this.rk = null; } for (const k of ['vent', 'grince', 'gronde']) { this[k]?.stop(0.15); this[k] = null; } this.alerte = 0; }

  /* ---------- interface ---------- */
  ui(nom) {
    const T = this.T, bus = T.ui, k = String(nom || 'clic'); if (!this.libre('ui' + k, k === 'survol' ? 0.045 : 0.03, 0)) return;
    if (k === 'survol') T.coup('fx:survol', { g: 0.1, bus, vite: hasard(0.97, 1.03), prio: 2 });
    else if (k === 'valide') { T.coup('fx:clic', { g: 0.2, bus, prio: 2 }); this.phrase('celesta', [[0.01, 0.3, 0], [0.09, 0.7, 4]], { g: 0.24, oct: 1, bus }); }
    else if (k === 'refus') { T.coup('fx:loin', { g: 0.24, bus, prio: 2 }); this.phrase('marimba', [[0, 0.2, 1], [0.12, 0.4, -3]], { g: 0.26, bus }); }
    else if (k === 'achat') { T.coup('fx:piece', { g: 0.3, bus, prio: 2 }); this.phrase('celesta', [[0.08, 0.4, 0], [0.16, 0.4, 2], [0.24, 0.4, 4], [0.32, 1, 7]], { g: 0.22, oct: 1, bus }); }
    else T.coup('fx:clic', { g: 0.22, bus, vite: hasard(0.97, 1.03), prio: 2 });
  }
}
