// Ambiances : les sources déclarées par la map (`sons`), placées dans l'espace, et un fond discret propre à chaque lieu.
import { clamp } from './synthese.js';

const lisse = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, nu = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// boucles : couches [clé, niveau, vitesse] ; semis = petits sons au hasard [clé, variantes, niveau, attente min, max]
const BOUCLES = {
  vent: { c: [['boucle:amb-vent', 0.34, 0.92], ['boucle:amb-vent', 0.22, 1.21]] }, eau: { c: [['boucle:amb-eau', 0.38, 1], ['boucle:amb-eau', 0.2, 0.62]] },
  lave: { c: [['boucle:amb-lave', 0.62, 1]] }, convoyeur: { c: [['boucle:amb-convoyeur', 0.4, 1]], semis: ['perc:chaine', 2, 0.1, 1.5, 4] },
  avalanche: { c: [['boucle:amb-avalanche', 0.42, 0.9]] }, glace: { c: [['boucle:amb-glace', 0.34, 1]], semis: ['perc:glacon', 2, 0.12, 1.2, 4.5] }, foret: { c: [['boucle:amb-foret', 0.26, 1]], semis: ['fx:oiseau', 6, 0.16, 0.7, 3.4] },
};
const COUPS = { presse: ['fx:presse', 1, 0.75, 0.2], geyser: ['fx:geyser', 1, 0.6], bois: ['fx:tronc', 3, 0.55], roche: ['fx:eboulis', 3, 0.6], craquement: ['fx:craquement', 3, 0.62], vague: ['fx:vague', 2, 0.55], alarme: ['fx:alarme', 1, 0.3], cloche: ['cloche', 0, 0.4] };
const NOMS = [[/vent|souffl|rafal|blizzard|bise/, 'vent'], [/vague|houle|deferl|ressac/, 'vague'], [/geyser|vapeur|\bjet|fumer/, 'geyser'], [/lave|magma|braise/, 'lave'], [/press|pilon|marteau/, 'presse'], [/convoy|tapis|moteur|machine|engren|broyeur/, 'convoyeur'], [/craqu|serac|fissur|crevass/, 'craquement'], [/glac|gel|cristal/, 'glace'], [/foret|oiseau|arbre|insect/, 'foret'], [/bois|planche|tronc|rondin/, 'bois'], [/roch|pierre|eboul|bloc|bombe/, 'roche'], [/alarm|siren|klaxon|corne/, 'alarme'], [/cloch|carillon|clarin|sonnail/, 'cloche'], [/eau|mer\b|torrent|cascad|rivier/, 'eau']];
const FONDS = { meleze: [['foret', 0.7], ['vent', 0.4]], marees: [['eau', 0.6], ['vent', 0.35]], carriere: [['convoyeur', 0.26], ['vent', 0.4]], seracs: [['glace', 0.7], ['vent', 0.4]], chaudiere: [['lave', 0.6]], orgues: [['vent', 0.75]], lanternes: [['foret', 0.8], ['eau', 0.2]], horloge: [['vent', 0.4], ['convoyeur', 0.2]] };
const sorte = (s) => { const n = nu(s.name || s.nom || s.kind); return BOUCLES[n] || COUPS[n] ? n : NOMS.find(([r]) => r.test(n))?.[1]; };
const clesSorte = (n) => { const b = BOUCLES[n], c = COUPS[n], K = []; if (b) { K.push(...b.c.map((x) => x[0])); if (b.semis) for (let i = 0; i < b.semis[1]; i++) K.push(`${b.semis[0]}:${i}`); } if (n === 'cloche') K.push('glas:60', 'glas:63', 'glas:66', 'glas:69', 'glas:72'); else if (c) for (let i = 0; i < c[1]; i++) K.push(`${c[0]}:${i}`); return K; };

export class Ambiances {
  constructor(T, musique, place) { this.T = T; this.M = musique; this.place = place; this.L = []; this.F = []; this.vus = new Set(); this.map = null; this.nb = 0; this.acc = 0; this.oreilles = []; }
  monte(map) { this.demonte(); this.map = map; for (const [n] of FONDS[map?.id] || [['vent']]) this.T.banque.prepare(clesSorte(n)); this.recense(); this.F = (FONDS[map?.id] || [['vent', 0.4]]).map(([n, g]) => ({ ...this.source(n), g })); }
  source(n) { const r = BOUCLES[n]; return { n, r, voix: null, k: 0, semis: 1 + Math.random() * 2 }; }
  /** Relit map.sons : le tableau peut être remplacé, vidé puis rempli sur place (nouvelle partie), ou s'allonger en course (zone hors catégorie). */
  recense() {
    const S = this.map?.sons; if (!Array.isArray(S)) return; if (S !== this.ref || S.length < this.nb || S[0] !== this.tete) { for (const o of this.L) this.tais(o); this.L = []; this.vus.clear(); this.nb = 0; } this.ref = S; this.tete = S[0]; const neufs = new Set();
    for (; this.nb < S.length; this.nb++) { const s = S[this.nb]; if (!s) continue; let n = sorte(s); if (n === 'lave' && this.map.id === 'seracs') n = 'avalanche'; if (!n) continue; const boucle = s.type ? /boucle|loop/.test(s.type) : !!BOUCLES[n], id = `${n}|${s.s}|${s.l}`; if (boucle) { if (this.vus.has(id)) continue; this.vus.add(id); } neufs.add(n); this.L.push({ s, n, boucle, r: BOUCLES[n] || null, voix: null, haut: true, err: 0, semis: 1, k: 0 }); } // deux boucles au même endroit n'en font qu'une
    if (neufs.size) this.T.banque.prepare([...neufs].flatMap(clesSorte));
  }
  valeur(o, t, w) { const f = o.s.when; if (f === undefined || f === null) return o.boucle ? 1 : 0; if (typeof f !== 'function') return clamp(+f || 0, 0, 1); if (o.err > 3) return 0; try { return clamp(+f(t, w) || 0, 0, 1); } catch { o.err++; return 0; } }
  lieu(o, t, w) { // { d: distance, s (null = partout), l, R: portée }
    const { s } = o; let a = s.s, l = s.l || 0; try { if (typeof a === 'function') a = a(t, w); if (typeof l === 'function') l = l(t, w); } catch { o.err++; a = undefined; } const r = s.range; if (Array.isArray(r) && r.length > 1) { const e = this.ici(a ?? (r[0] + r[1]) / 2, l), x = e.s; return { d: x < r[0] ? r[0] - x : x > r[1] ? x - r[1] : 0, s: Number.isFinite(a) ? a : clamp(x, r[0], r[1]), l, R: 40 }; }
    if (!Number.isFinite(a) || +r > 400) return { d: 0, s: null, l, R: 1 }; const e = this.ici(a, l); return { d: Math.hypot(a - e.s, l - e.l), s: a, l, R: Number.isFinite(+r) && +r > 0 ? +r : 60 };
  }
  ici(s, l) { let best = this.oreilles[0] || { s: 0, l: 0 }, d = 1e9; for (const o of this.oreilles) { const x = Math.hypot(o.s - s, o.l - l); if (x < d) { d = x; best = o; } } return best; }
  /** ~20 fois par seconde. oreilles : [{ s, l }] ; g : niveau général (menus, pause). */
  maj(t, w, oreilles, g, dt) {
    this.oreilles = oreilles; if ((this.acc += dt) > 0.5) { this.acc = 0; this.recense(); } let fort = 0;
    for (const o of this.L) {
      if (o.err > 3) { this.tais(o); continue; } const p = this.lieu(o, t, w); if (p.d > p.R * 1.05 && !o.voix) { if (!o.boucle) o.haut = true; continue; } const v = this.valeur(o, t, w), a = 1 - lisse(p.R * 0.1, p.R, p.d);
      if (o.boucle) { const x = v * a * g; if (o.r) fort = Math.max(fort, x); this.tiens(o, x, p, dt); } else if (!o.haut && v > 0.05) { o.haut = true; this.frappe(o.n, (v < 0.25 ? 0.75 : 0.4 + 0.6 * v) * a * g, p); } else if (v < 0.02) o.haut = false;
    }
    for (const f of this.F) this.tiens(f, f.g * g * (1 - 0.6 * fort), null, dt);
  }
  tiens(o, x, p, dt) { // boucle : couches + semis
    const { T } = this; if (!o.r) { o.semis -= dt; if (x > 0.05 && o.semis < 0) { o.semis = 2.5; this.frappe(o.n, x * 0.6, p || { d: 0, R: 1, s: null }); } return; } if (x < 0.004 && !o.voix) return; const q = p && p.s !== null ? this.place(p.s, p.l) : { pan: 0 };
    if (!o.voix) { const c = T.ctx, g = c.createGain(), pan = p ? T.panneau(q.pan) : null; if (pan) { g.connect(pan); pan.connect(T.ambiance.e); } else g.connect(T.ambiance.e); o.voix = { g, pan, B: o.r.c.map(([cle]) => T.boucle(cle, { bus: { e: g } })), mort: 0 }; }
    o.r.c.forEach(([, g, vite], i) => o.voix.B[i].regle(g * x, vite, 0.18)); if (o.voix.pan) o.voix.pan.pan.setTargetAtTime(q.pan, T.ctx.currentTime, 0.12); if (x < 0.004) { if ((o.voix.mort += dt) > 1.5) this.tais(o); } else o.voix.mort = 0;
    if (o.r.semis && x > 0.03 && (o.semis -= dt) < 0) { const [cle, n, g, a, b] = o.r.semis; o.semis = a + (b - a) * Math.random(); T.coup(`${cle}:${(Math.random() * n) | 0}`, { g: g * Math.min(1, x * 1.6) * (0.4 + 0.6 * Math.random()), pan: p ? clamp(q.pan + 0.5 * (Math.random() - 0.5), -0.9, 0.9) : 1.5 * (Math.random() - 0.5), vite: 0.86 + 0.3 * Math.random(), bus: T.loin, prio: 0 }); }
  }
  frappe(n, g, p) { const { T } = this, c = COUPS[n], q = p.s !== null ? this.place(p.s, p.l) : { pan: 0 }, loin = clamp(p.d / p.R, 0, 1), o = { bus: loin > 0.45 ? T.loin : T.effets, pan: q.pan, prio: 1 }; if (!c) { const b = BOUCLES[n]; if (b) T.coup(b.c[0][0], { ...o, g: b.c[0][1] * g, duree: 1.2, tau: 0.3 }); return; } if (n === 'cloche') { const m = this.M.ton.no([0, 4, 2][(Math.random() * 3) | 0]); T.note('glas', m, { t: 0, g: c[2] * g, d: 4, pan: q.pan, bus: T.loin }); return; } T.coup(`${c[0]}:${(Math.random() * c[1]) | 0}`, { ...o, decale: c[3] || 0, g: c[2] * g, vite: 0.94 + 0.12 * Math.random(), bas: 1200 + 15000 * (1 - loin) ** 1.6 }); }
  tais(o) { if (!o.voix) return; const { g, pan, B } = o.voix; for (const b of B) b.stop(0.15); setTimeout(() => { g.disconnect(); pan?.disconnect(); }, 1500); o.voix = null; }
  demonte() { for (const o of [...this.L, ...this.F]) this.tais(o); this.L = []; this.F = []; this.ref = null; this.nb = 0; this.vus.clear(); }
}
