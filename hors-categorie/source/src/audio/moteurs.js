// La voix d'un véhicule : moteur, turbine, chenilles, pneus sur le sol, patinage, tôle qui frotte, atout en cours.
// Le moteur est un fondu entre des boucles calculées à quatre régimes, en charge et au lâcher ; seules celles qu'on entend existent.
import { clamp, cents } from './synthese.js';

const nb = (x, d) => (Number.isFinite(+x) && x !== null && x !== '' ? +x : d), lisse = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const texte = (d) => [d.id, d.name, d.type, d.devise, d.genre].join(' ').toLowerCase();
/** Lit def.son avec indulgence. */
export function profil(def = {}) {
  const s = def.son || {}, bas = clamp(nb(s.bas, 42), 12, 200), haut = clamp(nb(s.haut, bas * 4.5), bas * 1.4, 900);
  return { cyl: clamp(Math.round(nb(s.cyl, 4)), 0, 12), bas, haut, rauque: clamp(nb(s.rauque, 0.4), 0, 1), sifflet: clamp(nb(s.sifflet, 0), 0, 1), chenilles: !!(s.chenilles ?? ((def.spec?.wheels?.length || 0) >= 6 || /dameuse|chenill|ratrac/.test(texte(def)))) };
}
const NB = 4, bandes = (p) => Array.from({ length: NB }, (_, k) => p.bas * (p.haut / p.bas) ** (k / (NB - 1)));
const cleMoteur = (p, f, charge) => 'moteur:' + JSON.stringify({ cyl: p.cyl || 1, bas: p.bas, rauque: p.rauque, f: Math.round(f * 100) / 100, charge, diesel: p.chenilles ? 1 : 0, graine: p.cyl * 7 + Math.round(p.bas) });
/** Sons à préparer pour ce véhicule. */
export const clesVehicule = (def) => { const p = profil(def); return [...(p.cyl ? bandes(p).flatMap((f) => [cleMoteur(p, f, 1), cleMoteur(p, f, 0)]) : []), ...(p.sifflet > 0.04 ? ['turbine:1'] : []), ...(p.chenilles ? [0, 1, 2].map((i) => `fx:maillon:${i}`) : [])]; };

/* ---------- matières : du nom d'une surface ou d'un objet au son qu'il fait ---------- */
const MATIERES = [[/glac|verglas|serac|givre|\bgele|\bice\b/, 'glace'], [/neige|poudr|cornich|snow|nev/, 'neige'], [/sable|cendre|plage|dune|sand|scorie|vase/, 'sable'], [/bois|planch|tronc|rondin|poutre|passerel|madrier|caiss|ponton|arbre|barri|pont|buche|souche|trempl|epave|\bmat\b|estacade|racine/, 'bois'], [/metal|fer\b|acier|tole|grille|presse|tapis|convoy|bidon|fut\b|wagon|grue|benne|chain|porte|herse|plaque|engren|rail|rouleau|marteau|godet|boulet|barge|bascule|monte|signal|garde/, 'metal'], [/\beaux?\b|\bgue\b|flaque|algue|mouill|maree|ruisseau/, 'eau'], [/herbe|\bpres?\b|mousse|alpage|gazon|prairie/, 'herbe'], [/gravi|eboul|pierrier|caillou/, 'gravier'], [/roch|roc\b|pierre|basalt|lave|dalle|bloc|boule|galet|orgue|bombe|pile|borne|souffleur|crout|socle/, 'roche'], [/terre|boue|piste|chemin/, 'terre']];
const SOLS = { meleze: 'terre', marees: 'sable', carriere: 'gravier', seracs: 'neige', chaudiere: 'gravier', orgues: 'sable', lanternes: 'terre', horloge: 'metal' }, SOLIDES = { orgues: 'roche', lanternes: 'bois', horloge: 'metal', seracs: 'glace', chaudiere: 'roche', carriere: 'metal' }, vues = new WeakMap(); // matières par défaut de chaque lieu
const nu = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nomme = (s) => { const n = nu(s); return n && MATIERES.find(([r]) => r.test(n))?.[1]; };
/** Matière d'une surface (w.surf) ou d'un solide (w.sol). */
export function matiere(surf, sol, map) {
  const o = sol || surf; if (!o) return SOLS[map] || 'terre'; let m = vues.get(o); if (m && m.map === map) return m.v;
  let v = sol ? (map === 'seracs' && !/porte/.test(sol.kind) ? 'glace' : nomme(sol.kind)) || (sol.type === 'ball' ? 'roche' : SOLIDES[map] || 'bois') : nomme(typeof o.name === 'string' ? o.name : ''); if (!v) v = o.push ? 'metal' : o.surfaces ? SOLS[map] || 'terre' : o.mu < 0.5 ? 'glace' : o.roll > 0.06 ? 'sable' : SOLS[map] || 'terre'; vues.set(o, { map, v }); return v;
}
const ROULE = { roche: 'terre' }, PATINE = { glace: 'glace', neige: 'neige', sable: 'neige', bois: 'dur', metal: 'dur', roche: 'dur', eau: 'neige' }, FORT = { terre: 0.8, gravier: 0.9, sable: 0.75, neige: 0.85, glace: 0.55, bois: 1.1, metal: 0.8, eau: 0.9, herbe: 0.65 };
const ATOUTS = [['voile', /voil|parach|plan(e|er|eur)|aile|delta|cape|jupe/], ['echasse', /echass|jambe|patte|sureleve|telescop|verin/], ['crampon', /crampon|griffe|pointe|pic\b|adher|grappin|mord/], ['turbo', /turbo|boost|postcomb|fusee|propuls|reacteur|souffle|tuyere/], ['bond', /bond|saut|ressort|rebond|detente|puce/]], PARID = { choucas: 'voile', marmotte: 'bond', dahu: 'echasse', baronne: 'crampon', foehn: 'turbo' };
export const genreAtout = (def) => { const a = def?.ability || {}, f = (s) => ATOUTS.find(([, r]) => r.test(nu(s)))?.[0]; return f(a.name) || PARID[def?.id] || f(a.desc) || 'bond'; };
const TENUE = { voile: ['boucle:toile', 0.34], turbo: ['boucle:flamme', 0.5], crampon: ['boucle:roule-metal', 0.22] };

export class VoixVehicule {
  constructor(T, v, i, map, jumeau) {
    this.T = T; this.v = v; this.i = i; this.map = map; const p = this.p = profil(v.def), c = T.ctx; this.d = cents(jumeau ? 46 : 0); this.r = 0; this.vie = 0; this.charge = 0; this.rap = 0; this.dRap = 1; this.turbine = 0.15; this.phase = 0; this.t = 0; this.trou = 0; this.lance = -1; this.air = 0; this.vy = 0; this.genre = genreAtout(v.def);
    this.F = c.createBiquadFilter(); this.F.type = 'lowpass'; this.F.frequency.value = 600; this.F.Q.value = 0.6; this.G = c.createGain(); this.G.gain.value = 0; this.pan = T.panneau(0) || c.createGain(); this.F.connect(this.G); this.G.connect(this.pan); this.pan.connect(T.moteurs.e);
    this.panSol = T.panneau(0) || c.createGain(); this.panSol.connect(T.effets.e); this.f = bandes(p); const mot = { bus: { e: this.F } }, sol = { bus: { e: this.panSol } }; this.sol = sol;
    this.B = p.cyl ? this.f.map((f) => [T.boucle(cleMoteur(p, f, 1), mot), T.boucle(cleMoteur(p, f, 0), mot)]) : []; this.H = p.sifflet > 0.04 ? T.boucle('turbine:1', { bus: { e: this.G } }) : null; this.frot = T.boucle('boucle:frotte', sol); this.roul = null; this.pat = null; this.rapports = p.chenilles || p.sifflet > 0.6 || !p.cyl ? [1.02] : p.cyl <= 2 ? [0.36, 0.66, 1.02] : [0.28, 0.49, 0.74, 1.02];
  }
  noeuds() { return 5 + [...this.B.flat(), this.H, this.frot, this.roul, this.pat, this.ten].reduce((a, b) => a + (b ? b.noeuds() : 0), 0); }
  demarreur() { if (this.lance < 0) { this.lance = 0; this.T.coup('fx:demarreur', { g: 0.26, vite: 0.85 + 0.35 * Math.min(1, this.p.bas / 60), pan: this.oP || 0 }); } }
  /** e : { marche (moteur audible), pan, att (0-1), pause } */
  maj(dt, e) {
    const { v, p, T } = this, E = v.spec.engine, now = T.ctx.currentTime; this.t += dt; let vr = 0, n = 0, gl = 0, sol = 0, lourd = null, N = -1;
    for (const w of v.wheels) { if (w.drive > 0) { vr += Math.abs(w.om) * w.r; n++; } if (w.on) { sol++; if (Math.abs(w.slip) > gl) gl = Math.abs(w.slip); if (w.N > N) { N = w.N; lourd = w; } } }
    const vit = Math.hypot(v.v[0], v.v[1] * 0.5), vivant = !v.ko, plein = v.fuel > 0, tourne = e.marche && vivant && plein, thr = tourne ? clamp(v.thr || 0, 0, 1) : 0; vr = n ? vr / n : 0; if (vr < 0.05 && (v.ghost || !n)) vr = Math.abs(v.v[0]); const x = vr / (E.vmax || 22);
    // vie du moteur : démarre, tourne, s'éteint en toussant
    if (tourne) { if (this.lance >= 0) { this.lance += thr > 0.3 ? dt * 3 : dt; if (this.lance > 0.5) this.lance = -1; } if (this.lance < 0) { if (this.vie < 0.05) this.coupGaz = 0.45; this.vie = Math.min(1, this.vie + dt * 5); } } else this.vie = Math.max(0, this.vie - dt * (!e.marche ? 8 : plein ? 2.6 : 1.3)); this.coupGaz = Math.max(0, (this.coupGaz || 0) - dt);
    // boîte de vitesses : on monte à la limite, on rétrograde quand ça peine
    this.dRap += dt; const R = this.rapports, z = x / R[this.rap]; if (z > 0.95 && this.rap < R.length - 1 && this.dRap > 0.42) { this.rap++; this.dRap = 0; if (sol) T.coup('fx:vitesse', { g: 0.13 * e.att, pan: e.pan, prio: 0 }); } else if (this.rap && x / R[this.rap - 1] < (thr > 0.6 ? 0.68 : 0.54) && this.dRap > 0.5) { this.rap--; this.dRap = 0; }
    const cible = p.chenilles ? 0.1 + 0.52 * thr + 0.36 * x : Math.max(x / R[this.rap], thr * (x < 0.14 ? 0.36 : 0.2)); this.r += (clamp(tourne ? Math.max(cible, this.coupGaz > 0.12 ? 0.4 : 0) : 0, 0, 1.04) - this.r) * (1 - Math.exp(-dt * (cible > this.r ? 9 : 5.5))); const pente = clamp((v.pitch || 0) * 1.7, 0, 1), effort = thr * (sol ? 0.6 + 0.4 * clamp(pente + 0.5 * (1 - x) - gl * 0.05, 0, 1) : 0.46); this.charge += (effort * (this.dRap < 0.1 ? 0.3 : 1) - this.charge) * (1 - Math.exp(-dt * 13));
    let g = this.vie * (0.38 + 0.22 * this.r + 0.42 * this.charge) * e.att; const limite = this.r > 0.965 && thr > 0.6 && (v.airT > 0.15 || gl > 5); if (limite && (this.t * 13) % 1 < 0.42) g *= 0.4; if (!tourne && this.vie > 0 && e.marche) { this.trou -= dt; if (this.trou < -0.06) this.trou = 0.03 + Math.random() * 0.1; if (this.trou > 0) g *= 0.15; } // ratés
    const noye = v.wet > 0.35 ? 0.3 : 1, r = clamp(this.r + 0.006 * Math.sin(this.t * 7.1 + this.i) + 0.005 * Math.sin(this.t * 11.7), 0, 1.05), f = (p.bas + (p.haut - p.bas) * r), pos = clamp((NB - 1) * Math.log(f / p.bas) / Math.log(p.haut / p.bas), 0, NB - 1), a = Math.sin(this.charge * Math.PI / 2), b = Math.cos(this.charge * Math.PI / 2) * 0.8, comb = p.cyl ? 1 - 0.5 * lisse(0.4, 1, p.sifflet) : 0;
    this.G.gain.setTargetAtTime(g * 0.62, now, 0.025); if (this.pan.pan) this.pan.pan.setTargetAtTime(e.pan, now, 0.08); if (this.panSol.pan) this.panSol.pan.setTargetAtTime(e.pan, now, 0.08); this.oP = e.pan; const h = (600 + 800 * r + 1500 * r * r + (1500 + 3800 * p.rauque) * this.charge ** 1.2) * noye * (0.35 + 0.65 * e.att); if (Math.abs(h - (this.h || 0)) > 20) { this.h = h; this.F.frequency.setTargetAtTime(h, now, 0.04); }
    this.B.forEach(([on, off], k) => { const w = this.vie > 0.01 ? Math.sqrt(Math.max(0, 1 - Math.abs(pos - k))) * comb : 0, vite = f * this.d / this.f[k]; on.regle(w * a, vite, 0.03); off.regle(w * b, vite, 0.03); });
    // turbine : lente à lancer, longue à retomber
    const lever = v.boost > 1 ? 0.25 : 0, ct = tourne ? 0.16 + (0.5 * thr + 0.3 * x) * (1 + lever) + lever * 0.4 : 0; this.turbine += clamp(ct - this.turbine, -0.75 * dt, (0.9 + lever * 4) * dt); if (this.H) this.H.regle(this.vie * p.sifflet * (0.1 + 1.25 * this.turbine ** 1.4), (0.34 + 0.86 * this.turbine) * this.d, 0.05);
    // au lâcher : soupape, pétarade
    if (thr > 0.75) this.plein = Math.min(1, (this.plein || 0) + dt * 2); else if (thr < 0.25 && this.plein > 0.6) { this.plein = 0; if (tourne && this.r > 0.5) { if (p.sifflet > 0.12) T.coup('fx:decharge', { g: 0.2 * p.sifflet * e.att, pan: e.pan, prio: 0 }); else if (p.rauque > 0.35 && Math.random() < p.rauque) T.coup('fx:petard', { t: now + 0.08 + Math.random() * 0.15, g: 0.24 * p.rauque * e.att, pan: e.pan, vite: 0.85 + 0.3 * Math.random(), prio: 0 }); } }
    if (p.chenilles && e.marche) { this.phase += Math.min(vr, 17) * dt / 0.82; let k = 0; while (this.phase >= 1 && k++ < 3) { this.phase -= 1; this.pair = !this.pair; T.coup(`fx:maillon:${(Math.random() * 3) | 0}`, { t: now + dt * (1 - Math.min(1, this.phase * 0.5)), g: (this.pair ? 0.15 : 0.1) * (sol ? 1 : 0.55) * e.att, pan: e.pan, vite: (this.pair ? 0.92 : 1.02) + 0.08 * Math.random(), prio: 0 }); } }
    this.pneus(dt, e, { vit, gl, sol, lourd, now });
  }
  pneus(dt, e, { vit, gl, sol, lourd }) {
    const { v, T } = this, marche = e.marche || (e.decor ? 1 : 0); if (lourd) this.mat = matiere(lourd.surf, lourd.sol, this.map); const m = this.mat || 'terre', part = marche ? sol / v.wheels.length : 0; this.sur = sol ? m : this.sur;
    const change = (o, cle) => { if (o && o.cle === cle) return o; if (o) o.stop(0.09); const b = T.boucle(cle, this.sol); b.cle = cle; return b; };
    const gr = part * 0.42 * (FORT[m] || 0.8) * Math.min(1.25, (vit / 17) ** 1.25) * e.att * (vit > 0.4 ? 1 : 0); if (gr > 0.003 || this.roul) { this.roul = change(this.roul, `boucle:roule-${ROULE[m] || m}`); this.roul.regle(gr, 0.7 + 0.55 * Math.min(1.4, vit / 17), 0.05); }
    const k = lisse(1.4, 7.5, gl) * part * e.att; if (k > 0.01 || this.pat) { this.pat = change(this.pat, `boucle:patine-${PATINE[m] || 'terre'}`); this.pat.regle(k * 0.4, 0.78 + 0.035 * Math.min(14, gl), 0.04); }
    this.frot.regle(v.body > 0.02 && marche ? 0.34 * Math.min(1, vit / 9) * e.att : 0, 0.8 + 0.03 * vit, 0.03);
    const on = v.abOn > 0 && marche, t = TENUE[this.genre]; if (t && (on || this.ten)) { this.ten ||= T.boucle(t[0], this.sol); this.ten.regle(on ? t[1] * e.att * (this.genre === 'crampon' ? Math.min(1, vit / 8) * part : 1) : 0, this.genre === 'turbo' ? 1.15 : 0.9 + 0.02 * vit, 0.06); } if (this.avOn && !on) T.coup(this.genre === 'turbo' ? 'fx:decharge' : 'fx:replie', { g: 0.26 * e.att, pan: e.pan }); this.avOn = on;
  }
  ferme() { for (const b of [...this.B.flat(), this.H, this.frot, this.roul, this.pat, this.ten]) b?.stop(0.06); this.G.gain.cancelScheduledValues(0); this.G.gain.setTargetAtTime(0, this.T.ctx.currentTime, 0.05); setTimeout(() => { for (const n of [this.F, this.G, this.pan, this.panSol]) n.disconnect(); }, 600); }
}
