// Pendant la course : bande de profil, réglette par joueur, atout et corde, annonces, consignes, borne de départ.
// Rien n'est relu dans la mise en page à chaque image, et chaque valeur n'est écrite que si elle change.
import { BLANC, TOUCHES, calme, classe, dire, h, icone, lisible, metres, nombre, pct, regle, typo } from './dom.js';
import { save } from '../save.js'; import { look } from '../style.js'; import { Bande, encreSur } from './profil.js'; import { slopeColor } from '../render/show.js'; import { cars } from '../catalogue.js';

const BAS = 0.2, POIDS = { defi: 5, casse: 4, secours: 4, tonneau: 3, vol: 2, cabre: 2, info: 1 }, sec = (t) => t.toFixed(1).replace('.', ',') + '\u00a0s';
export class Hud {
  constructor(ui) { this.ui = ui; this.el = null; this.A = []; }

  monter() {
    this.demonter(); const { ui } = this, { game } = ui, c = this.cfg = game.cfg, P = c.players, n = this.n = P.length, net = this.net = c.mode === 'net', seul = this.seul = net || c.mode === 'ia', T = game.course.t; this.t = 0; this.v3 = null; this.auCol = false; this.moi = net ? c.me : 0; this.max = 12; this.S = P.map(() => 12);
    this.J = P.map((p, i) => { const d = cars[p.car], r = look(d, p.color, p.style).main || BLANC, couleur = n > 1 ? r : BLANC; return { n: String(i + 1), couleur, encre: lisible(couleur), nom: net ? (i === c.me ? 'Toi' : 'Équipier') : d.name, ko: false }; });
    this.bande = new Bande(h('canvas.bande', { 'aria-hidden': 'true' })); this.nPick = -1; const bit = 1 << this.moi; this.pris = (p) => ((game.world.taken[p.id] || 0) & bit) !== 0; this.bande.regler(T, []);
    const ordre = net && c.me ? [1, 0] : P.map((_, i) => i); this.blocs = []; for (const i of ordre) this.blocs[i] = this.bloc(i); this.cordeau = n > 1 ? h('div.cordeau', {}, icone('corde'), h('span')) : null; this.bourse = h('b', { txt: '0' }); this.consigne = h('p.consigne', { role: 'status', hidden: true }); this.lieu = h('p.lieu', { role: 'status' }); this.section = -1;
    this.annonces = P.slice(0, net ? 1 : n).map((_, i) => h('div.annonce', { 'data-i': i, role: 'status' })); this.noms = n > 1 ? this.J.map((j) => h('div.jalon', { vars: { c: j.couleur, e: j.encre }, 'aria-hidden': 'true', hidden: true, txt: j.n })) : []; this.loin = seul ? h('div.loin', { hidden: true }, h('b'), h('span'), icone('avant')) : null;
    this.reglette = h('div.reglette', {}, this.blocs[ordre[0]].el, this.cordeau, n > 1 && this.blocs[ordre[1]].el); const onglet = h('div.onglet', {}, h('span.bourse', { title: 'Edelweiss ramassés' }, icone('edelweiss'), this.bourse), h('button.carre.pause', { 'aria-label': 'Pause', onclick: () => ui.pause() }, icone('pause')));
    this.el = h('div.hud', { 'data-n': n }, this.bande.c, this.reglette, onglet, n > 1 && !net && h('i.cesure'), this.lieu, this.noms, this.loin, this.consigne, this.annonces); ui.racine.append(this.el); this.pastilles();
    this.ro = new ResizeObserver(([e]) => { this.bande.taille(e.contentRect.width, e.contentRect.height); this.sous = this.reglette.getBoundingClientRect().bottom + 36; ui.cmd.sale = true; }); this.ro.observe(this.bande.c); this.image(0);
  }
  demonter() { this.ro?.disconnect(); this.el?.remove(); this.zone?.remove(); clearTimeout(this.tLieu); this.zone = this.el = this.borne = this.decompte = null; this.A = []; this.pads = false; }

  bloc(i) {
    const j = this.J[i], seul = this.n < 2, b = { cuve: h('i'), bidon: h('b'), vit: h('b', { txt: '0' }), alt: seul ? h('b') : null, pente: h('span.pente'), ko: h('span.ko') }; b.loin = h('span.bidon', {}, h('span.mot', { txt: 'Bidon à' }), b.bidon);
    b.el = h('div.bloc', { 'data-i': i }, !seul && h('span.num', { txt: j.n, vars: { c: j.couleur, e: j.encre }, title: j.nom }), h('div.jauge', { role: 'img', 'aria-label': 'Carburant' }, icone('goutte'), h('span.cuve', {}, b.cuve)), b.loin, h('span.vit', {}, b.vit, h('small', { txt: 'km/h' })), seul && h('span.alt', {}, icone('sommet'), b.alt), b.pente, b.ko); return b;
  }
  /** Atout et corde : grandes touches sur écran tactile, sinon étiquettes avec la vraie touche du clavier ou de la manette. */
  pastilles() {
    const { ui } = this, { cmd } = ui, L = cmd.locaux, corde = this.n > 1; this.zone?.remove(); cmd.groupes = []; this.pads = cmd.tactile;
    if (this.pads) { const { zone, sorties } = cmd.pads(L.length, corde); this.zone = zone; this.A = L.map((i, k) => ({ i, ...sorties[k] })); }
    else { const e = (q) => h('div.etiquette.' + q, {}, h('kbd'), h('i.charge'), icone(q), h('span.nom')); this.A = L.map((i) => ({ i, atout: e('atout'), corde: corde ? e('corde') : null })); const aide = save.stats.runs < 4 && this.t < 10; this.zone = h('div.etiquettes', { 'data-n': L.length }, this.A.map((a, k) => h('div', {}, a.atout, a.corde, aide && (a.aide = h('div.etiquette.aide'))))); }
    for (const a of this.A) { const ab = cars[this.cfg.players[a.i].car].ability; a.atout.hidden = !ab; a.atout.querySelector('.nom').textContent = ab?.name || ''; a.nomC = a.corde?.querySelector('.nom'); } ui.racine.append(this.zone); this.etiquettes();
  }
  etiquettes() { if (this.pads) return; const S = this.ui.cmd.sources; this.A.forEach((a, k) => { const m = S[k] === 'manette'; dire(a.atout.querySelector('kbd'), m ? 'A' : k ? TOUCHES.ShiftRight : TOUCHES.Space); if (a.corde) dire(a.corde.querySelector('kbd'), m ? 'X' : k ? TOUCHES.Enter : TOUCHES.KeyE); if (a.aide) a.aide.replaceChildren(...(m ? [['RT', 'Gaz'], ['LT', 'Frein'], ['Stick', 'Direction']] : k ? [['↑', 'Gaz'], ['↓', 'Frein'], ['← →', 'Direction']] : [[TOUCHES.KeyW, 'Gaz'], [TOUCHES.KeyS, 'Frein'], [`${TOUCHES.KeyA} ${TOUCHES.KeyD}`, 'Direction']]).flatMap(([t, mot]) => [h('kbd', { txt: t }), mot])); }); }

  /* ---------- à chaque image ---------- */
  image(dt) {
    if (!this.el) return; this.t += dt; const { game } = this.ui, H = game.hud(), { n, S, J } = this, T = game.course.t; if (T.pickups.length !== this.nPick) { this.nPick = T.pickups.length; this.bande.bidons = T.pickups.filter((p) => p.kind === 'bidon'); }
    let vivants = 0; for (let i = 0; i < n; i++) { const p = H.players[i]; S[i] = p.s; J[i].ko = !!p.ko; if (p.s > this.max && !p.ko) this.max = p.s; if (!p.ko) vivants++; this.ecrire(this.blocs[i], p); }
    this.bande.dessine(S, this.max, J, this.pris, dt); dire(this.bourse, nombre(H.edel)); classe(this.el, 'scinde', game.view.split && !this.net); const r = H.rope;
    if (this.cordeau) { dire(this.cordeau.lastChild, r.on ? (r.winch ? 'Treuil' : 'Encordés') : vivants < 2 ? 'Seul' : r.ok ? 'À portée' : 'Trop loin'); classe(this.cordeau, 'tenue', r.on); classe(this.cordeau, 'absente', !r.on && !r.ok); }
    for (const a of this.A) {
      if (a.aide && this.t > 10) { a.aide.remove(); a.aide = null; } const b = H.players[a.i].ability; if (b) { regle(a.atout, '--k', b.on ? '1' : b.k.toFixed(2)); classe(a.atout, 'pret', b.ready); classe(a.atout, 'actif', b.on); }
      if (a.corde) { dire(a.nomC, r.on ? 'Larguer' : r.ok ? 'S’encorder' : 'Trop loin'); classe(a.corde, 'pret', r.on || r.ok); classe(a.corde, 'actif', r.on); }
    }
    this.situer(H, T.marks || []); let mot = ''; if (this.decompte) mot = this.suivreFeu(); else if (n > 1) mot = this.equipe(H, vivants); if (this.consigne.hidden !== !mot) this.consigne.hidden = !mot; if (mot) dire(this.consigne, mot); if (n > 1) this.reperer(H, !mot);
  }
  ecrire(b, p) {
    classe(b.el, 'mort', p.ko); if (p.ko) { classe(b.el, 'bas', false); dire(b.ko, typo(p.why || 'KO')); return; } regle(b.cuve, '--k', p.fuel.toFixed(3)); classe(b.el, 'bas', p.fuel < BAS); classe(b.loin, 'vide', p.can === null); if (p.can !== null) dire(b.bidon, metres(Math.max(0, p.can)));
    dire(b.vit, String(Math.round(p.kmh))); if (b.alt) dire(b.alt, metres(p.alt)); const q = Math.round(p.slope); if (b.q !== q) { b.q = q; dire(b.pente, pct(q)); regle(b.pente, '--c', slopeColor(q)); regle(b.pente, '--e', encreSur(q)); classe(b.pente, 'mur', Math.abs(q) >= 45); }
  }
  /** À l'entrée d'une section, son nom sur un panneau de lieu-dit : dans le ciel, du côté du véhicule de tête. */
  situer(H, M) {
    let v = this.moi; if (!this.seul) for (let i = 0; i < this.n; i++) if (!H.players[i].ko && (H.players[v].ko || H.players[i].s > H.players[v].s)) v = i; const s = H.players[v].s; let k = this.section; while (k + 1 < M.length && M[k + 1].s <= s) k++; if (k === this.section) return; this.section = k;
    classe(this.lieu, 'second', v === 1); this.lieu.textContent = typo(M[k].name); this.lieu.classList.add('vue'); clearTimeout(this.tLieu); this.tLieu = setTimeout(() => this.lieu.classList.remove('vue'), 2800);
  }
  /** Un équipier à terre : ce qu'il faut faire pour le ramener. */
  equipe(H, vivants) {
    if (vivants !== 1 || !this.ui.game.world.coop) return ''; const k = H.players[0].ko ? 0 : 1, v = 1 - k, can = H.players[v].can, d = can === null ? '' : `, à ${metres(Math.max(0, can))}`;
    return (this.net ? v === this.moi : this.cfg.players[v].kind === 'local') ? `Atteins le prochain bidon pour secourir ${this.net ? 'ton équipier' : this.J[k].nom}${d}` : `${this.net ? 'Ton équipier' : this.J[v].nom} te secourt au prochain bidon${d}`;
  }
  /** Numéros au-dessus des véhicules au départ ; en ligne ou avec l'IA, flèche vers l'équipier hors champ. */
  reperer(H, libre) {
    const debut = this.t < 5 && libre; for (let i = 0; i < this.noms.length; i++) { const e = this.noms[i], q = debut ? this.projeter(i, 2.3) : null, ok = q && q[1] > this.sous; if (e.hidden === !!ok) e.hidden = !ok; if (ok) e.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`; }
    if (!this.loin) return; const a = 1 - this.moi, p = H.players[a], d = p.s - H.players[this.moi].s, hors = !p.ko && Math.abs(d) > 8 && !this.projeter(a, 0.5); if (this.loin.hidden === hors) this.loin.hidden = !hors; if (!hors) return; const [num, txt] = this.loin.children; classe(this.loin, 'derriere', d < 0); dire(num, this.J[a].n); dire(txt, metres(Math.abs(d))); regle(this.loin, '--c', this.J[a].couleur); regle(this.loin, '--e', this.J[a].encre);
  }
  /** Position à l'écran d'un véhicule, ou null s'il est hors champ. */
  projeter(i, dy) { const V = this.ui.game.view, A = V.actors?.[i], w = V.views?.[V.split && V.views.length > 1 ? i : 0]; if (!A || !w) return null; const q = (this.v3 ||= A.pos.clone()).copy(A.pos); q.y += dy; q.project(w.cam); return q.z > 1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 1 ? null : [(w.x + (q.x + 1) / 2 * w.w) * V.st.w, (1 - w.y - w.h + (1 - q.y) / 2 * w.h) * V.st.h]; }

  /* ---------- annonces : une à la fois, la plus importante d'abord ---------- */
  annonce(type, txt, { i = 0, duree = 1500, ton = '', ico = null } = {}) {
    const z = this.el && (this.annonces[Math.max(0, i)] || this.annonces[0]); if (!z) return; const poids = POIDS[type] || 1, t = performance.now(); if (z.fin > t + 250 && z.poids > poids) return;
    clearTimeout(z.minuteur); z.poids = poids; z.fin = t + duree; z.className = 'annonce vue ' + ton; z.replaceChildren(...(ico ? [icone(ico)] : []), h('span', { txt })); z.minuteur = setTimeout(() => z.classList.remove('vue'), duree);
  }
  evenement(e) {
    if (!this.el) return; const i = e.i ?? 0, mien = this.cfg.players[i]?.kind === 'local', o = { i: this.net ? 0 : i };
    switch (e.type) {
      case 'tonneau': if (mien) this.annonce('tonneau', e.dir > 0 ? 'Tonneau arrière' : 'Tonneau avant', o); break;
      case 'vol': if (mien && e.t > 1.3) this.annonce('vol', `Vol de ${sec(e.t)}`, o); break;
      case 'cabre': if (mien && e.t > 1.6) this.annonce('cabre', `Cabré ${sec(e.t)}`, o); break;
      case 'bidon': if (mien) this.annonce('info', e.low < 0.08 ? 'Plein, sauvé de justesse' : 'Plein', { ...o, ico: 'goutte', duree: 1100 }); break;
      case 'sec': if (mien) this.annonce('casse', 'Panne sèche', { ...o, ton: 'rouge' }); break;
      case 'corde': if (e.casse) this.annonce('casse', 'Corde cassée', { ton: 'rouge', ico: 'corde' }); else if (e.loin) this.annonce('info', 'Trop loin pour la corde', { duree: 1100 }); break;
      case 'secours': if (!e.refuge) this.annonce('secours', this.net ? (mien ? 'Te revoilà' : 'Équipier secouru') : `${this.J[i]?.nom} est de retour`, { ...o, ton: 'jaune' }); break;
      case 'col': if (!this.auCol) { this.auCol = true; this.annonce('defi', 'Col franchi, place au hors catégorie', { ...o, ton: 'jaune', ico: 'sommet', duree: 3200 }); } break;
      default:
    }
  }
  defi(d) { this.annonce('defi', `${d.titre}, +${nombre(d.prix)}`, { ton: 'jaune', ico: 'edelweiss', duree: 2600, i: this.net ? 0 : this.moi }); }

  /* ---------- borne de départ ---------- */
  chiffrer(n) { // n = 3, 2, 1 ; 0 = la borne s'envole
    const b = this.borne ||= this.el.appendChild(h('div.compte', { role: 'timer' }, h('i'), h('b'))); if (b.n === n) return; b.n = n; this.ui.sonner(n ? 'clic' : 'valide'); if (!n) { b.classList.add('part'); this.borne = null; setTimeout(() => b.remove(), 280); return; }
    b.lastChild.textContent = n; b.style.setProperty('--c', `var(--p${[1, 1, 2, 4][n]})`); if (!calme.matches) { b.classList.remove('pose'); void b.offsetWidth; b.classList.add('pose'); }
  }
  /** Décompte local. Résout à false si l'on a quitté entre-temps. */
  async compte(vite, reste) { for (const n of vite ? [1] : [3, 2, 1]) { this.chiffrer(n); await new Promise((r) => setTimeout(r, vite ? 420 : 560)); if (!reste()) { this.borne?.remove(); this.borne = null; return false; } } this.chiffrer(0); return true; }
  /** Départ en ligne : la borne suit le décompte commun ; fn = secondes avant le feu, null = c'est parti. */
  feu(fn) { if (!fn && this.borne && this.decompte) this.chiffrer(0); this.decompte = fn; }
  suivreFeu() { const r = this.decompte(); if (!(r > 0)) return this.borne ? '' : 'Ton équipier prépare la route'; if (r <= 3) this.chiffrer(Math.max(1, Math.ceil(r))); return ''; }
}
