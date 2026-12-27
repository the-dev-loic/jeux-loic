// Table de mixage : bus moteurs / effets / ambiance / musique, réverbération du lieu, compresseur et garde-fou de crête.
// Trois gestes suffisent au reste du son : coup() (son bref), note() (instrument accordé), boucle() (son tenu, pilotable).
import { clamp, hz } from './synthese.js';
import { Banque, estTenu } from './banque.js';

const MAX = 34;                                               // sons brefs simultanés : au-delà, les moins importants se taisent
export class Table {
  constructor(ctx, { direct = false } = {}) {
    const c = this.ctx = ctx; this.banque = new Banque(ctx, { direct }); this.n = 0; this.brefs = 0; this.lieu = null; this.vol = { son: 0, musique: 0 }; this.leger = !direct && !!globalThis.matchMedia?.('(pointer: coarse)')?.matches && ((globalThis.navigator?.deviceMemory ?? 8) <= 4 || (globalThis.navigator?.hardwareConcurrency ?? 8) <= 4); // téléphones modestes : nappes simples, réverbération courte
    const G = (v, vers) => { const g = c.createGain(); g.gain.value = v; if (vers) g.connect(vers); return g; };
    // sortie : somme → compresseur → garde-fou (courbe droite jusqu'à 0,8 puis arrondie, jamais au-dessus de 0,94) → coupure générale
    this.sortie = G(0, c.destination); const garde = c.createWaveShaper(), K = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); K[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.14 * Math.tanh((a - 0.8) / 0.14)); } garde.curve = K; garde.connect(this.sortie);
    this.post = G(0.5 * 0.82, garde); const comp = this.comp = c.createDynamicsCompressor(); comp.threshold.value = -15; comp.knee.value = 12; comp.ratio.value = 4.5; comp.attack.value = 0.003; comp.release.value = 0.2; comp.connect(this.post); this.mix = G(1, comp);
    // volumes, avant et après réverbération, pour que « 0 » soit vraiment le silence
    this.sec = { son: G(0, this.mix), mus: G(0, this.mix) }; this.rev = G(1); this.mou = { son: G(0, this.rev), mus: G(0, this.rev) };
    this.voile = c.createBiquadFilter(); this.voile.type = 'lowpass'; this.voile.frequency.value = 19000; this.voile.Q.value = 0.5; this.voile.connect(this.sec.mus); this.baisse = G(1, this.voile); // voile = pause ; baisse = s'efface devant une fanfare
    this.moteurs = this.bus('son', 0.1); this.effets = this.bus('son', 0.16); this.loin = this.bus('son', 0.55); this.ambiance = this.bus('son', 0.12); this.ui = this.bus('son', 0.08);
  }
  /** Bus : { e (entrée), regle(v, tau), ferme() }. vers : 'son' | 'mus' | { sec, mou } ; mou = part de réverbération. */
  bus(vers, mou = 0, { g = 1, pan = 0 } = {}) {
    const c = this.ctx, e = c.createGain(); e.gain.value = g; let s = e; const N = [e]; if (pan) { s = this.panneau(pan); if (s) { e.connect(s); N.push(s); } else s = e; } const o = vers.sec ? vers : { sec: vers === 'mus' ? this.baisse : this.sec.son, mou: this.mou[vers] }; s.connect(o.sec); if (mou) { const m = c.createGain(); m.gain.value = mou; s.connect(m); m.connect(o.mou); N.push(m); }
    return { e, regle: (v, tau = 0.05, t = c.currentTime) => { e.gain.setTargetAtTime(v, t, tau); }, ferme: () => N.forEach((n) => n.disconnect()) };
  }
  panneau(p) { const c = this.ctx; if (!c.createStereoPanner) return null; const n = c.createStereoPanner(); n.pan.value = clamp(p, -1, 1); return n; }
  volume({ son, musique }, tau = 0.04) { const t = this.ctx.currentTime, n = (x) => clamp(+x || 0, 0, 1), f = (x) => n(x) ** 1.6, fm = (x) => 0.7 * n(x) ** 1.1; if (son !== undefined) { this.vol.son = son; for (const g of [this.sec.son, this.mou.son]) g.gain.setTargetAtTime(f(son), t, tau); } if (musique !== undefined) { this.vol.musique = musique; for (const g of [this.sec.mus, this.mou.mus]) g.gain.setTargetAtTime(fm(musique), t, tau); } }
  coupe(oui, tau = 0.02) { this.sortie.gain.cancelScheduledValues(0); this.sortie.gain.setTargetAtTime(oui ? 0 : 1, this.ctx.currentTime, tau); }
  /** Change de réverbération en fondu. */
  async espace(nom) {
    if (this.lieu === nom) return; this.lieu = nom; const c = this.ctx, cle = `espace:${nom}:${c.sampleRate}${this.leger ? ':court' : ''}`; await this.banque.prepare([cle], true); const b = this.banque.prends(cle); if (this.lieu !== nom || !b) return;
    const v = c.createConvolver(), g = c.createGain(), t = c.currentTime, a = this.salle; v.buffer = b; g.gain.value = 0; this.rev.connect(v); v.connect(g); g.connect(this.mix); g.gain.setTargetAtTime(0.9, t, 0.3); this.salle = { v, g }; if (a) { a.g.gain.cancelScheduledValues(0); a.g.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { try { this.rev.disconnect(a.v); a.v.disconnect(); a.g.disconnect(); } catch { /* déjà fermé */ } }, 2500); }
  }
  /** Son bref. t : 0 = tout de suite ; bas = coupe-haut (Hz) ; prio 0-2 ; vite = vitesse de lecture ; tau : extinction à partir de `duree`. */
  coup(cle, { t = 0, g = 1, pan = 0, vite = 1, bas = 0, bus = this.effets, prio = 1, duree = 0, tau = 0.03, decale = 0 } = {}) {
    if (!(g > 0.004) || this.brefs > MAX * (prio > 1 ? 1.5 : prio ? 1 : 0.6)) return null; const b = this.banque.prends(cle); if (!b) return null; const c = this.ctx, q = Math.max(t, c.currentTime), s = c.createBufferSource(), v = c.createGain(), N = [v]; s.buffer = b; s.playbackRate.value = vite; let n = s;
    if (bas) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = clamp(bas, 60, 18000); n.connect(f); n = f; N.push(f); } v.gain.value = g; n.connect(v); n = v; if (Math.abs(pan) > 0.04) { const p = this.panneau(pan); if (p) { n.connect(p); n = p; N.push(p); } } n.connect(bus.e || bus);
    s.start(q, decale); if (duree) { v.gain.setValueAtTime(g, q + duree); v.gain.setTargetAtTime(0, q + duree, tau); s.stop(q + duree + tau * 7); } this.suis(s, N, 1); return s;
  }
  suis(s, N, bref = 0) { this.n += N.length + 1; this.brefs += bref; s.onended = () => { this.n -= N.length + 1; this.brefs -= bref; s.disconnect(); for (const n of N) n.disconnect(); }; }
  /** Clé de la banque la plus proche d'une hauteur (un son calculé tous les 3 demi-tons, 4 pour les nappes). */
  cle(inst, midi) { return inst.startsWith('nappe') ? `${inst}:${Math.round(midi / 4) * 4}` : `${inst}:${Math.round(midi / 3) * 3}`; }
  /** Note d'instrument. d = durée (s) ; vif = attaque (s, instruments tenus et nappes) ; fin = extinction (s). */
  note(inst, midi, { t = 0, d = 0.5, g = 0.5, bus = this.effets, vif = 0, fin = 0, pan = 0, decale = 0, vite = 1 } = {}) {
    const b = this.banque.prends(this.cle(inst, midi)); if (!b || !(g > 0.0005)) return null; const c = this.ctx, q = Math.max(t, c.currentTime), s = c.createBufferSource(), v = c.createGain(), N = [v], nappe = inst.startsWith('nappe'), tenu = nappe || estTenu(inst); s.buffer = b; s.playbackRate.value = hz(midi) / b.base * vite;
    let n = v; s.connect(v); if (Math.abs(pan) > 0.04) { const p = this.panneau(pan); if (p) { v.connect(p); n = p; N.push(p); } } n.connect(bus.e || bus);
    if (tenu) { const a = vif || (nappe ? 0.4 : 0.006), r = fin || (nappe ? 0.6 : 0.09); s.loop = true; s.loopStart = b.debut; s.loopEnd = b.fin; v.gain.setValueAtTime(0, q); v.gain.linearRampToValueAtTime(g, q + a); v.gain.setValueAtTime(g, q + Math.max(a, d)); v.gain.setTargetAtTime(0, q + Math.max(a, d), r / 3); s.start(q, nappe ? decale * b.duration : 0); s.stop(q + Math.max(a, d) + r * 2.2); }
    else { v.gain.value = g; s.start(q); const L = b.duration / s.playbackRate.value; if (fin && d < L) { v.gain.setValueAtTime(g, q + d); v.gain.setTargetAtTime(0, q + d, fin / 3); s.stop(q + d + fin * 2.2); } }
    this.suis(s, N); return s;
  }
  /** Son tenu pilotable : { regle(g, vite, tau), filtre(hz), stop() }. Le lecteur n'existe que lorsqu'il s'entend. */
  boucle(cle, { bus = this.effets, bas = 0, type = 'lowpass', q = 0.7 } = {}) {
    const T = this, c = this.ctx, v = c.createGain(); v.gain.value = 0; let f = null, src = null, muet = 0; if (bas) { f = c.createBiquadFilter(); f.type = type; f.frequency.value = bas; f.Q.value = q; f.connect(v); } v.connect(bus.e || bus); this.n += f ? 2 : 1;
    const arrete = (tau = 0.05) => { if (!src) return; const s = src; src = null; try { s.stop(c.currentTime + tau * 6); } catch { /* déjà arrêté */ } };
    return { g: 0, noeuds: () => (src ? 1 : 0) + (f ? 2 : 1), regle(g, vite = 1, tau = 0.04) {
      const t = c.currentTime; if (g < 0.0015) { if (this.g) { v.gain.setTargetAtTime(0, t, tau); this.g = 0; muet = t; } else if (src && t - muet > tau * 6 + 0.2) arrete(0.01); return; }
      if (!src) { const b = T.banque.prends(cle); if (!b) return; src = c.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = b.debut; src.loopEnd = b.fin; src.playbackRate.value = vite; src.connect(f || v); src.start(t, Math.random() * b.duration); T.n++; const s = src; s.onended = () => { T.n--; s.disconnect(); }; this.vite = vite; }
      if (Math.abs(g - this.g) > 0.002) { v.gain.setTargetAtTime(g, t, tau); this.g = g; } if (Math.abs(vite - this.vite) > 0.0008 * vite) { src.playbackRate.setTargetAtTime(vite, t, tau); this.vite = vite; }
    }, filtre(h, tau = 0.05) { if (f && Math.abs(h - (this.h || 0)) > h * 0.02) { this.h = h; f.frequency.setTargetAtTime(clamp(h, 40, 18000), c.currentTime, tau); } }, stop(tau = 0.08) { v.gain.cancelScheduledValues(0); v.gain.setTargetAtTime(0, c.currentTime, tau); this.g = 0; arrete(tau); T.n -= f ? 2 : 1; setTimeout(() => { v.disconnect(); f?.disconnect(); }, tau * 6000 + 300); } };
  }
  ferme() { this.banque.ferme(); try { this.sortie.disconnect(); } catch { /* contexte fermé */ } }
}
