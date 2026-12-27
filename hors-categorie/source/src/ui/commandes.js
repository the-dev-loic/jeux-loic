// Commandes : clavier, écran tactile multi-points et manettes, fondus par joueur en gaz, frein, direction, atout et corde.
import { classe, clamp, h, icone } from './dom.js';

const C1 = { KeyW: 'gaz', KeyS: 'frein', KeyA: 'gauche', KeyD: 'droite', Space: 'atout', KeyE: 'corde' };
const C2 = { ArrowUp: 'gaz', ArrowDown: 'frein', ArrowLeft: 'gauche', ArrowRight: 'droite', ShiftRight: 'atout', ControlRight: 'atout', Enter: 'corde', NumpadEnter: 'corde' };
const CANAUX = ['gaz', 'frein', 'gauche', 'droite', 'atout', 'corde'], neuf = () => ({ gaz: 0, frein: 0, gauche: 0, droite: 0, atout: 0, corde: 0 });
const saisie = (e) => e && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.isContentEditable);

export class Commandes {
  constructor(ui) {
    this.ui = ui; this.game = ui.game; this.src = { c0: neuf(), c1: neuf(), t0: neuf(), t1: neuf(), m0: neuf(), m1: neuf() }; this.actif = false; this.locaux = [0]; this.tactile = matchMedia('(pointer: coarse)').matches; this.sources = [null, null]; this.avant = [{}, {}]; this.tenus = new Map(); this.doigts = new Map(); this.groupes = []; this.sale = true;
    addEventListener('keydown', (e) => this.touche(e, 1)); addEventListener('keyup', (e) => this.touche(e, 0));
    addEventListener('blur', () => this.perte()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.perte(); }); addEventListener('resize', () => { this.sale = true; });
    for (const t of ['contextmenu', 'gesturestart', 'dblclick']) addEventListener(t, (e) => { if (this.actif) e.preventDefault(); }, { passive: false });
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !this.tactile) { this.tactile = true; ui.changeDeMain(); } }, true);
  }
  get duo() { return this.locaux.length > 1; }
  /** Une course commence : `locaux` = rangs des joueurs pilotés sur cet appareil. */
  ouvrir(locaux) { this.relacher(); this.locaux = locaux.length ? locaux : [0]; this.actif = true; document.activeElement?.blur?.(); }
  fermer() { this.relacher(); this.actif = false; }
  perte() { this.relacher(); this.ui.perteFocus(); }
  /** Lâche tout : perte de focus, pause, changement d'écran. */
  relacher() { for (const s of Object.values(this.src)) for (const c of CANAUX) s[c] = 0; this.tenus.clear(); this.doigts.clear(); this.eclairer(); this.appliquer(); }
  utilise(k, quoi) { if (this.sources[k] !== quoi) { this.sources[k] = quoi; this.ui.hud?.etiquettes(); } }

  /* ---------- clavier ---------- */
  // Un appui plus bref qu'une image (jeu qui rame) reste tenu deux images : aucun coup de corde ou d'atout ne se perd.
  tenir(cle, s, c) { s[c] = 1; this.tenus.set(cle, { s, c, vu: 0, fin: false }); }
  lever(cle) { const t = this.tenus.get(cle); if (!t) return; if (t.vu < 2) t.fin = true; else { t.s[t.c] = 0; this.tenus.delete(cle); } }
  vieillir() { for (const [k, t] of this.tenus) if (++t.vu > 1 && t.fin) { t.s[t.c] = 0; this.tenus.delete(k); } let leve = false; for (const [k, f] of this.doigts) if (++f.vu > 1 && f.fin) { this.doigts.delete(k); leve = true; } if (leve) this.fondre(); }
  touche(e, bas) {
    if (saisie(e.target)) { if (bas && e.code === 'Escape') this.ui.retour(); return; }
    const c = e.code, a = C1[c], b = C2[c]; if (!bas) { this.lever('a' + c); this.lever('b' + c); return; } if (e.metaKey || e.altKey) return;
    if (this.actif) {
      if (a || b) { e.preventDefault(); if (e.repeat) return; if (c === 'ControlRight' && !this.ctrlSur) return; if (a) { this.tenir('a' + c, this.src.c0, a); this.utilise(0, 'clavier'); } if (b) { this.tenir('b' + c, this.src.c1, b); this.utilise(this.duo ? 1 : 0, 'clavier'); } if (this.tactile && this.ui.hud?.pads) { this.tactile = false; this.ui.changeDeMain(); } return; }
      if (e.repeat) return; if (c === 'Escape' || c === 'KeyP') { e.preventDefault(); this.ui.pause(); } else if (c === 'KeyC') this.ui.camera(); else if (c === 'KeyR' && !e.ctrlKey) this.ui.recommencer(); return;
    }
    if (e.ctrlKey) return; if (c === 'Escape') { e.preventDefault(); this.ui.retour(); } else if (c === 'KeyP') this.ui.reprendre(); else if (c === 'Enter' && e.target === document.body) this.ui.valider(); else if (a && c.startsWith('Key')) return; else if (c.startsWith('Arrow')) { const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[c]; if (this.ui.naviguer(...d)) e.preventDefault(); }
  }
  /** Ctrl + W ferme l'onglet : Ctrl droite n'est proposé que si la touche des gaz n'est pas un W. */
  get ctrlSur() { return this.ui.touches.KeyW !== 'W'; }

  /* ---------- manettes ---------- */
  sonder() {
    let L; try { L = [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected); } catch { return; }
    for (let k = 0; k < 2; k++) {
      const p = L[k], s = this.src['m' + k], o = this.avant[k]; if (!p) { if (o.la) { for (const c of CANAUX) s[c] = 0; o.la = false; } continue; } o.la = true;
      const b = (i) => p.buttons[i]?.value || (p.buttons[i]?.pressed ? 1 : 0), axe = (i) => { const v = p.axes[i] || 0; return Math.abs(v) < 0.2 ? 0 : (v - Math.sign(v) * 0.2) / 0.8; }, x = axe(0), y = axe(1), franc = (v) => (v > 0.06 ? v : 0);
      s.gaz = franc(b(7)); s.frein = franc(b(6)); s.gauche = Math.max(b(14), -x, 0); s.droite = Math.max(b(15), x, 0); s.atout = b(0) > 0.5 ? 1 : 0; s.corde = b(2) > 0.5 ? 1 : 0;
      const front = (n, v) => { const f = v && !o[n]; o[n] = v; return f; }, start = front('start', b(9) > 0.5), A = front('a', b(0) > 0.5), B = front('b', b(1) > 0.5), g = front('g', b(14) > 0.5 || x < -0.6), d = front('d', b(15) > 0.5 || x > 0.6), m = front('m', b(12) > 0.5 || y < -0.6), n = front('n', b(13) > 0.5 || y > 0.6);
      if (start || A || B || g || d || m || n || s.gaz) { this.ui.geste(); this.utilise(this.duo ? k : 0, 'manette'); }
      if (this.actif) { if (start) this.ui.pause(); continue; } if (start) this.ui.reprendre() || this.ui.valider(); else if (A) this.ui.valider(); else if (B) this.ui.retour(); else if (g || d) this.ui.naviguer(g ? -1 : 1, 0); else if (m || n) this.ui.naviguer(0, m ? -1 : 1);
    }
  }

  /* ---------- tactile ---------- */
  /** Construit les pads de n joueurs. Renvoie, par joueur, les éléments d'atout et de corde à tenir à jour. */
  pads(n, corde) {
    const b = (cl, mot, ...e) => h('button.touche.' + cl, { tabindex: -1, 'aria-label': mot }, ...e), zone = h('div.mains', { 'data-n': n }), sorties = []; this.groupes = [];
    for (let j = 0; j < n; j++) {
      const G = b('virage', 'Vers la montagne', icone('gauche')), D = b('virage', 'Vers la vallée', icone('droite')), F = b('pedale.frein', 'Frein', icone('frein'), h('span', { txt: 'Frein' })), Z = b('pedale.gaz', 'Gaz', icone('gaz'), h('span', { txt: 'Gaz' }));
      const A = b('plaque-t.atout', 'Atout', h('i.charge'), icone('atout'), h('span.nom')), C = corde ? b('plaque-t.corde', 'Corde', h('i.charge'), icone('corde'), h('span.nom')) : null, V = h('div.volant', {}, G, D), P = h('div.pedales', {}, F, Z);
      zone.append(h('div.flanc', {}, h('div.main', {}, C, V), h('div.main.dr', {}, A, P))); this.groupes.push({ t: 'volant', j, el: V, G, D }, { t: 'pedales', j, el: P, F, Z }, { t: 'atout', j, el: A }); if (C) this.groupes.push({ t: 'corde', j, el: C }); sorties.push({ atout: A, corde: C });
    }
    const pose = (e) => { const g = this.sous(e.clientX, e.clientY); if (!g) return; e.preventDefault(); try { zone.setPointerCapture(e.pointerId); } catch { /* pointeur déjà levé */ } this.ui.geste(); this.doigts.set(e.pointerId, { g, x: e.clientX, vu: 0, fin: false }); this.utilise(g.j, 'tactile'); this.fondre(); }, leve = (e) => { const f = this.doigts.get(e.pointerId); if (!f) return; if (f.vu < 2 && e.type === 'pointerup') f.fin = true; else if (!f.fin) { this.doigts.delete(e.pointerId); this.fondre(); } };
    zone.addEventListener('pointerdown', pose); zone.addEventListener('pointermove', (e) => { const f = this.doigts.get(e.pointerId); if (f && f.x !== e.clientX) { f.x = e.clientX; this.fondre(); } }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, leve); zone.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    this.sale = true; return { zone, sorties };
  }
  /** Groupe de touches sous le doigt (avec 26 px de tolérance) ; les rectangles ne sont relus qu'après un changement de taille. */
  sous(x, y) {
    if (this.sale) { for (const g of this.groupes) g.r = g.el.getBoundingClientRect(); this.sale = false; } let m = null, best = 26;
    for (const g of this.groupes) { const r = g.r, d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < best) { best = d; m = g; } } return m;
  }
  fondre() {
    const S = [this.src.t0, this.src.t1]; for (const s of S) for (const c of CANAUX) s[c] = 0;
    for (const { g, x } of this.doigts.values()) {
      const s = S[g.j], r = g.r, m = (r.left + r.right) / 2; if (g.t === 'volant') { const u = clamp((x - m) / (r.width / 2), -1, 1), f = Math.abs(u) < 0.06 ? 0 : clamp(0.45 + Math.abs(u) * 0.8, 0, 1); if (u < 0) s.gauche = f; else s.droite = f; }
      else if (g.t === 'pedales') { const d = x - m; if (d < 12) s.frein = 1; if (d > -12) s.gaz = 1; } else s[g.t] = 1;      // sur la jointure : les deux pédales (treuil)
    } this.eclairer(); this.appliquer();
  }
  eclairer() { for (const g of this.groupes) { const s = this.src['t' + g.j]; if (g.t === 'volant') { classe(g.G, 'appui', s.gauche); classe(g.D, 'appui', s.droite); } else if (g.t === 'pedales') { classe(g.F, 'appui', s.frein); classe(g.Z, 'appui', s.gaz); } else classe(g.el, 'appui', s[g.t]); } }

  /* ---------- vers le jeu ---------- */
  /** À chaque image : le plus fort de chaque source l'emporte. Seul en piste, tout pilote le même véhicule. */
  appliquer() {
    if (!this.game.cars) return; const S = this.src, L = this.locaux; for (let k = 0; k < L.length; k++) {
      let gaz = 0, frein = 0, g = 0, d = 0, at = 0, co = 0; for (const n in S) { if (L.length > 1 && n.charCodeAt(1) - 48 !== k) continue; const s = S[n]; gaz = Math.max(gaz, s.gaz); frein = Math.max(frein, s.frein); g = Math.max(g, s.gauche); d = Math.max(d, s.droite); at = Math.max(at, s.atout); co = Math.max(co, s.corde); }
      const G = this.game, i = L[k]; G.set(i, 'gas', gaz); G.set(i, 'brake', frein); G.set(i, 'steer', clamp(d - g, -1, 1)); G.set(i, 'ability', at); G.set(i, 'rope', co);
    }
  }
  image() { this.sonder(); if (!this.actif) return; this.appliquer(); this.vieillir(); }
}
