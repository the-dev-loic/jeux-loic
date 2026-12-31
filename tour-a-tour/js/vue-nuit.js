// L'écran d'une nuit : la mer, la tour, le doigt et le récit de ce qui se passe. Aucune règle ici, tout vient de nuit.js.
import { VOIES, NB, LOIN } from './nuit.js';
import { CASES, signe, texteCase, estArt } from './cases.js';
import { MONSTRES } from './monstres.js';
import { GARDIENS } from './gardiens.js';
import { dessin, boite, largeur, nombre, image } from './betes.js';
import { icone, portrait } from './icones.js';
import { Son } from './son.js';

export const nb = (n) => n < 10000 ? String(n) : n < 1e6 ? (n / 1e3).toFixed(n < 1e5 ? 1 : 0).replace('.', ',').replace(',0', '') + 'k' : n < 1e9 ? (n / 1e6).toFixed(n < 1e8 ? 1 : 0).replace('.', ',').replace(',0', '') + 'M' : (n / 1e9).toFixed(1).replace('.', ',') + 'G';
const borne = (x, a, b) => Math.max(a, Math.min(b, x));
const html = (s) => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };
export const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SVG = (t) => document.createElementNS('http://www.w3.org/2000/svg', t);

/** Contenu d'une case de la tour (partagé avec les écrans de gestion). */
export function caseHTML(t, e, i, j) {
  if (!t) return { classe: '', dedans: '' };
  const g = CASES[t.k].genre; let s = signe(t); if (t.k === 'de' && e) s = '+' + e.valeurDe(i, j, t.v); if (t.k === 'pile' && e && e.piles[i + ':' + j]) s = '+' + t.v * (1 + e.piles[i + ':' + j]);
  return { classe: g + (s.length > 3 ? ' long' : ''), dedans: g === 'art' ? icone(t.k, 24) + (s ? `<span>${s}</span>` : '') : s };
}

export class VueNuit {
  /** o : { titre, or, fini(e), change(e), sac(), vitesse, nbSac, aide } */
  constructor(racine, e, o) {
    this.e = e; this.o = o; this.B = new Map(); this.dec = e.bandes.map(() => 0); this.occupe = 0; this.vif = 1; this.or = o.or || 0; this.total = Math.max(1, ...e.file.map((f) => f.t), e.tour);
    this.el = html(`<section class="nuit"><header class="tete"><div><h1><button class="sortir" aria-label="Sortir">${icone('retour')}${o.titre}</button></h1><div class="progres"></div></div><div class="avoir"><div class="vitres"><i class="moins"></i><span></span>${icone('carreau')}</div><div class="or"><span></span>${icone(e.infini ? 'etoile' : 'eclat')}</div></div></header>
      <div class="mer"><svg class="vagues"></svg><div class="viseurs"></div><div class="rayons"></div><div class="annonces"></div><div class="betes"></div><canvas class="etincelles"></canvas></div>
      <div class="phare"><div class="bulle" hidden></div><div class="rail"></div><div class="mur"><div class="fenetres"></div><div class="bandes"></div><div class="pied"><div class="crans"></div><div class="boutons"><div class="gauche"></div><button class="allumer">Allumer</button><button class="rond sac" aria-label="${e.enigme ? 'Recommencer' : 'Mes trouvailles'}">${icone(e.enigme ? 'recommencer' : 'sac')}</button></div></div></div></div></section>`);
    racine.replaceChildren(this.el); const q = (s) => this.el.querySelector(s);
    Object.assign(this, { mer: q('.mer'), betes: q('.betes'), rayons: q('.rayons'), viseurs: q('.viseurs'), annonces: q('.annonces'), fen: q('.fenetres'), bandes: q('.bandes'), crans: q('.crans'), bulle: q('.bulle'), toile: q('.etincelles'), bouton: q('.allumer'), pv: q('.vitres span'), moins: q('.moins'), orEl: q('.or span') });
    if (e.enigme) { q('.avoir').innerHTML = `<button class="rond indice" aria-label="Indice">${icone('ampoule2')}</button>`; q('.indice').onclick = () => { if (!this.occupe) { Son.jouer('choix'); o.indice(); } }; }
    q('.sac').onclick = () => { if (this.occupe) return; Son.jouer('choix'); o.sac(); }; q('.sortir').onclick = () => { Son.jouer('choix'); o.titreTouche?.(); };
    this.bouton.onclick = () => this.allumer();
    this.el.addEventListener('pointerdown', (ev) => { if (this.occupe) this.vif = 3; if (!ev.target.closest('.case,.bete,.pouvoir')) this.dire(null); });
    this.gauche(q('.gauche')); this.monterBandes(); this.mesurer(); this.synchro(true);
    this._r = () => { this.mesurer(); this.synchro(true); }; addEventListener('resize', this._r); this._k = (ev) => this.clavier(ev); addEventListener('keydown', this._k);
  }
  /** Sur ordinateur : flèches pour choisir et tourner une bande, Espace pour allumer, Retour arrière pour tout remettre. */
  clavier(ev) {
    if (this.occupe || document.querySelector('.tiroir')) return; const n = this.lignes.length, k = ev.key; let i = this.choisie ?? n - 1;
    if (k === 'ArrowUp' || k === 'ArrowDown') { i = (i + (k === 'ArrowUp' ? 1 : n - 1)) % n; this.lignes.forEach((l, j) => l.classList.toggle('choisie', j === i)); this.choisie = i; }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { const d = k === 'ArrowRight' ? 1 : -1, r = this.dec[i] + d; if (this.e.tourner(i, this.e.bandes[i].r + d + NB)) { Son.jouer('cran', { bande: i, sens: d }); this.dec[i] = ((r + 3) % NB + NB) % NB - 3; this.poserBande(i); this.prevoir(); this.o.change?.(this.e); } else Son.jouer('bloque'); this.choisie = i; this.lignes.forEach((l, j) => l.classList.toggle('choisie', j === i)); }
    else if (k === ' ' || k === 'Enter') { if (document.activeElement?.closest?.('button')) document.activeElement.blur(); this.allumer(); } else if (k === 'Backspace') this.annuler(); else return; ev.preventDefault();
  }
  detruire() { removeEventListener('resize', this._r); removeEventListener('keydown', this._k); cancelAnimationFrame(this.raf); this.mort = 1; }

  // ---------- mesures
  mesurer() {
    const W = this.el.clientWidth, H = this.el.clientHeight, u = this.u = W / 390, R = this.e.bandes.length, bh = borne((H / u - 181 - 385) / R, 39, 61);
    this.el.style.setProperty('--bh', bh * u + 'px'); this.LW = 68 * u; const haut = this.el.querySelector('.tete').getBoundingClientRect().height; this.HM = this.mer.clientHeight;
    this.haut = Math.max(haut + 30 * u, 60 * u); this.pas = (this.HM - this.haut - 15 * u) / LOIN; this.S = Math.min(74 * u, this.pas * 1.32);
    const v = this.mer.querySelector('.vagues'); v.setAttribute('viewBox', `0 0 ${W} ${this.HM}`); v.innerHTML = Array.from({ length: LOIN }, (_, i) => { const y = this.haut + (i + 1) * this.pas - 4 * u; let d = ''; for (let x = -10; x <= W + 10; x += 6) d += (d ? 'L' : 'M') + x + ' ' + (y + 3.4 * u * Math.sin((x / u + i * 19) / 7.2)).toFixed(1); return `<path d="${d}"/>`; }).join('');
    const c = this.toile, k = Math.min(2, devicePixelRatio || 1); c.width = W * k; c.height = this.HM * k; this.ctx = c.getContext('2d'); this.ctx.scale(k, k);
    [...this.fen.children].forEach((f, i) => { f.style.left = this.X(i) + 'px'; });
  }
  X(v) { return this.el.clientWidth / 2 + (v - 2) * this.LW; }
  Y(pas) { return this.haut + (LOIN - pas + .5) * this.pas; }
  place(m) { const l = largeur(m.k); return [this.X(m.voie + (l - 1) / 2), this.Y(m.pas) - (l > 1 ? this.pas * .35 : 0)]; }

  // ---------- la tour
  monterBandes() {
    const e = this.e, n = e.bandes.length; this.fen.innerHTML = '<b></b>'.repeat(VOIES); this.bandes.innerHTML = ''; this.lignes = [];
    for (let i = n - 1; i >= 0; i--) { const l = html(`<div class="bande">${'<div class="case"><div class="dedans"></div></div>'.repeat(NB)}</div>`); this.bandes.append(l); this.lignes[i] = l; this.glisser(l, i); }
  }
  remplir() { const e = this.e; this.lignes.forEach((l, i) => { [...l.children].forEach((c, j) => { if (!c.classList.contains('case')) return; const t = e.bandes[i].c[j], h = caseHTML(t, e, i, j), k = i + ':' + j; c.className = 'case ' + h.classe + (t && e.eteintes[k] >= e.tour ? ' eteinte' : '') + (t && e.fusees[k] ? ' usee' : ''); c.innerHTML = `<div class="dedans">${h.dedans}</div>` + (e.taches[k] ? `<div class="tache">${icone('huile', 20)}</div>` : ''); c._d = c.firstChild; });
    const tenue = e.tenue(i); let x = l.querySelector('.tenue'); if (tenue && !x) l.append(html('<div class="tenue"></div>')); else if (!tenue && x) x.remove(); this.poserBande(i); }); }
  /** Place les sept cases ; celles des bords ne montrent qu'un bout, leur contenu se serre dedans. */
  poserBande(i) {
    const r = this.e.r0[i] + this.dec[i], cs = this.lignes[i].children, u = this.u, W = this.el.clientWidth;
    for (let j = 0; j < NB; j++) { const s = ((j - 1 + r + 1.5) % NB + NB) % NB - 1.5, x = W / 2 + (s - 2) * this.LW - 32 * u, c = cs[j]; c.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`; const f = s < 0 ? Math.min(1, -s) : s > 4 ? -Math.min(1, s - 4) : 0; c._d.style.transform = f ? `translateX(${(f * 22.5 * u).toFixed(1)}px) scale(${1 - .42 * Math.abs(f)})` : ''; c.classList.toggle('bout', Math.abs(f) > .6); }
  }
  portee(i, sens) { const e = this.e, r = e.bandes[i].r; let k = 0; for (let n = 1; n <= 3; n++) { e.bandes[i].r = (e.r0[i] + sens * n + 7 * NB) % NB; if (e.reste() >= 0) k = n; } e.bandes[i].r = r; return k; }
  glisser(l, i) {
    let x0 = 0, base = 0, kd = 0, kg = 0, id = null, der = 0, bouge = 0, t0 = 0, vx = 0, xa = 0, ta = 0;
    const e = this.e;
    l.addEventListener('pointerdown', (ev) => {
      if (this.occupe || id !== null) return; Son.reveiller();
      if (e.tenue(i)) { this.secouer(l); Son.jouer('bloque'); this.dire('Bande tenue', 'Un monstre la bloque. Elle tournera de nouveau quand il sera mort.'); return; }
      id = ev.pointerId; l.setPointerCapture(id); x0 = xa = ev.clientX; t0 = ta = performance.now(); base = this.dec[i]; der = Math.round(base); bouge = 0; vx = 0; kd = this.portee(i, 1); kg = this.portee(i, -1); cancelAnimationFrame(l._a); l.classList.add('prise');
    });
    l.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== id) return; const dx = ev.clientX - x0; if (Math.abs(dx) > 5) { bouge = 1; this.dire(null); } if (!bouge) return;
      const n = performance.now(); if (n > ta) { vx = vx * .6 + (ev.clientX - xa) / (n - ta) * .4; xa = ev.clientX; ta = n; }
      let d = base + dx / this.LW; const libre = kd >= 3 && kg >= 3;
      if (!libre) { if (d > kd) d = kd + Math.min(.32, (d - kd) * .28); if (d < -kg) d = -kg - Math.min(.32, (-kg - d) * .28); }
      this.dec[i] = d; this.poserBande(i); const c = Math.round(d); if (!libre && Math.abs(d - c) > .3 && (d > kd || d < -kg) && !l._b) { l._b = 1; Son.jouer('bloque'); this.secouer(this.crans); } else if (d <= kd && d >= -kg) l._b = 0;
      if (c !== der && e.tourner(i, e.r0[i] + c + 7 * NB)) { Son.jouer('cran', { bande: i, sens: c > der ? 1 : -1 }); vibrer(); der = c; this.prevoir(); }
    });
    const fin = (ev) => {
      if (ev.pointerId !== id) return; id = null; l.classList.remove('prise'); l._b = 0;
      if (!bouge) { const c = ev.target.closest?.('.case') || document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.case'); if (c && performance.now() - t0 < 500) this.direCase(i, [...l.children].indexOf(c)); }
      let but = der; if (bouge && Math.abs(vx) > .45 && Math.sign(vx) === Math.sign(this.dec[i] - der) && Math.abs(this.dec[i] - der) > .12) { const n = der + Math.sign(vx); if (e.tourner(i, e.r0[i] + n + 7 * NB)) { but = n; Son.jouer('cran', { bande: i, sens: Math.sign(vx) }); } }
      const de = this.dec[i], t1 = performance.now(); const anim = (n) => { const k = Math.min(1, (n - t1) / 130), q = 1 - (1 - k) ** 3; this.dec[i] = de + (but - de) * q; this.poserBande(i); if (k < 1) l._a = requestAnimationFrame(anim); else { this.dec[i] = ((but + 3) % NB + NB) % NB - 3; this.poserBande(i); } }; anim(t1);
      this.prevoir(); this.o.change?.(e);
    };
    l.addEventListener('pointerup', fin); l.addEventListener('pointercancel', fin);
  }
  annuler() { if (this.occupe) return; this.e.remettre(); Son.jouer('choix'); const de = [...this.dec], t1 = performance.now(); const a = (n) => { const k = Math.min(1, (n - t1) / 160); this.dec = de.map((d) => d * (1 - k) ** 3); this.dec.forEach((_, i) => this.poserBande(i)); if (k < 1) requestAnimationFrame(a); }; a(t1); this.prevoir(); }
  secouer(el) { el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], 220); }

  // ---------- informations
  dire(titre, texte = '') { this.bulle.hidden = !titre; if (titre) this.bulle.innerHTML = `<b>${titre}</b>${texte}`; }
  direCase(i, j) { const t = this.e.bandes[i].c[j]; if (!t) return this.dire(null); this.dire(CASES[t.k].nom + (t.n > 1 ? ' ' + t.n : ''), texteCase(t) + (this.e.fusees[i + ':' + j] ? ' Déjà partie cette nuit.' : '')); }
  direBete(m) { const d = MONSTRES[m.k], l = []; if (m.arm) l.push(`Carapace ${nb(m.arm)}.`); if (m.gros) l.push('Colosse.'); if (m.feu) l.push(`Brûle de ${nb(m.feu)}.`); this.dire(`${d.nom} <span>${nb(m.pv)}</span>`, `${d.texte} ${l.join(' ')} ${d.atq ? `Casse ${d.atq} vitre${d.atq > 1 ? 's' : ''}.` : ''}`); }
  gauche(el) {
    const e = this.e, g = GARDIENS[e.gardien]; this.annul = html(`<button class="rond annuler" aria-label="Remettre les bandes">${icone('annuler')}</button>`); this.annul.onclick = () => this.annuler();
    if (!g || e.enigme) { el.append(this.annul); return; }
    this.pouv = html(`<button class="rond pouvoir" aria-label="${g.pouvoir.nom}"><svg class="anneau" viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><circle cx="26" cy="26" r="23" stroke-dasharray="144.5" stroke-dashoffset="144.5"/></svg>${portrait(e.gardien, 40)}</button>`); el.append(this.pouv);
    this.pouv.onclick = () => { if (this.occupe) return; const a = e.manoeuvre(); Son.jouer(a ? 'choix' : 'refus'); this.dire(g.pouvoir.nom + (e.actif ? ' : prêt' : ''), g.pouvoir.texte + (a ? '' : ` Encore ${g.pouvoir.charge - e.charge} monstre${g.pouvoir.charge - e.charge > 1 ? 's' : ''}.`)); if (a) { this.dec = this.e.bandes.map((b, i) => { const d = (b.r - e.r0[i] + 14) % NB; return d > 3 ? d - NB : d; }); this.dec.forEach((_, i) => this.poserBande(i)); this.prevoir(); this.o.change?.(e); } };
  }

  // ---------- les bêtes
  creer(m) {
    const l = largeur(m.k), d = MONSTRES[m.k], k = (l > 1 ? this.LW : this.S * (d.taille || 1) * (m.gros ? 1.22 : 1)) / 100, [nx, ny] = nombre(m.k), vb = boite(m.k).split(' ').map(Number), yj = l > 1 ? nombre(m.k)[2] * .5 : 16;
    const el = html(`<div class="bete" data-id="${m.id}"><div class="flotte" style="animation-delay:-${(m.id * .37 % 2.6).toFixed(2)}s"><svg class="b" viewBox="${vb.join(' ')}" style="width:${vb[2] * k}px;height:${vb[3] * k}px;left:${vb[0] * k}px;top:${vb[1] * k}px">${dessin(m.k)}<g class="extra"></g><text x="${nx}" y="0"></text><g class="jauge"><rect x="${nx - 19}" y="${ny + yj}" width="38" height="5" rx="2.500" fill="var(--clair)" opacity=".32"/><rect class="plein" x="${nx - 19}" y="${ny + yj}" width="38" height="5" rx="2.500" fill="var(--clair)"/></g></svg><div class="marques" style="top:${(l > 1 ? 58 : 44) * k}px"></div></div></div>`);
    if (d.sens) el.querySelector('.extra').innerHTML = '<path class="fleche" d="M-10 0L8 0M0-8L8 0L0 8" fill="none" stroke="var(--clair)" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/>';
    if (m.k === 'roi') el.querySelector('.extra').innerHTML = [0, 1, 2].map((i) => `<circle class="point" cx="${(i - 1) * 88}" cy="-6" r="13" fill="none" stroke="var(--clair)" stroke-width="4"/>`).join('');
    el.addEventListener('click', () => { if (!this.occupe) { const x = this.e.monstres.find((y) => y.id === m.id); if (x) this.direBete(x); } });
    el.svg = el.querySelector('svg'); el.txt = el.querySelector('text'); el.k = m.k; el.pos = this.place(m); el.style.transform = `translate3d(${el.pos[0]}px,${el.pos[1]}px,0)`; this.betes.append(el); this.B.set(m.id, el); this.chiffrer(el, m.pv); return el;
  }
  chiffrer(el, n) { const s = nb(Math.max(0, n)), [x, y, c] = nombre(el.k), t = c * [1, 1, 1, .84, .68, .58, .5][Math.min(6, s.length)] / Math.min(1, MONSTRES[el.k].taille || 1); el.txt.textContent = s; el.txt.setAttribute('font-size', t.toFixed(1)); el.txt.setAttribute('y', (y + t * .36).toFixed(1)); el.n = n; }
  marquer(el, m) {
    const e = this.e, l = []; if (m.arm) l.push(icone('rempart', 11) + nb(m.arm)); if (m.coque) l.push(icone('refuge', 11)); if (m.gele === e.tour - 1 && m.gel !== 1 && 0) l.push(icone('gel', 11)); if (m.feu) l.push(icone('braise', 11) + nb(m.feu)); if (m.gros) l.push(icone('chef', 11));
    if (m.vague) l.push(icone(m.vague > 0 ? 'suite' : 'retour', 11) + 'vague'); const d = MONSTRES[m.k], tous = m.tous || d.tous; if (tous > 1 && !d.chef) { const r = tous - (m.age || 0) % tous; if (r > 1) l.push(icone('sablier', 11)); }
    const z = el.querySelector('.marques'), h = l.map((x) => `<i>${x}</i>`).join(''); if (z.innerHTML !== h) z.innerHTML = h; z.style.translate = m.pas === 1 ? `0 ${-12 * this.u}px` : '';
    const f = el.querySelector('.fleche'); if (f) { f.setAttribute('transform', `translate(${m.sens * 40} 34) rotate(${m.sens > 0 ? 45 : 135})`); el.querySelector('.corps').setAttribute('transform', m.sens > 0 ? 'scale(-1 1)' : ''); el.txt.setAttribute('x', nombre(m.k)[0] * (m.sens > 0 ? -1 : 1)); }
    el.querySelectorAll('.point').forEach((c, i) => c.setAttribute('fill', i === m.faible ? 'var(--clair)' : 'none'));
  }
  /** Remet l'écran d'accord avec l'état, et montre ce qui se passerait si on allumait. */
  synchro(tout) {
    const e = this.e, vus = new Set(); if (tout) { this.betes.innerHTML = ''; this.B.clear(); }
    for (const m of e.monstres) { vus.add(m.id); let el = this.B.get(m.id); if (!el) el = this.creer(m); if (el.n !== m.pv) this.chiffrer(el, m.pv); const p = this.place(m); if (p[0] !== el.pos[0] || p[1] !== el.pos[1]) { el.pos = p; el.style.transform = `translate3d(${p[0]}px,${p[1]}px,0)`; } this.marquer(el, m); }
    for (const [id, el] of this.B) if (!vus.has(id)) { el.remove(); this.B.delete(id); }
    if (!this.occupe) this.dec = e.bandes.map((b, i) => { const d = (b.r - e.r0[i] + 14) % NB; return d > 3 ? d - NB : d; });
    this.remplir(); if (!e.enigme) this.pv.textContent = Math.max(0, e.vitres); this.orEl.textContent = e.infini ? nb(e.score || 0) : this.or + e.gagnes; this.sacNb(); const u = this.u, loin = e.a('vigie') ? 2 : 1;
    this.annonces.innerHTML = e.file.filter((f) => f.t <= e.tour + loin && !f.pas).map((f) => { const l = largeur(f.k); return `<div class="annonce" style="left:${this.X(f.v + (l - 1) / 2)}px;top:${this.haut - 13 * u - (f.t - e.tour - 1) * 20 * u}px">${image(f.k, (l > 1 ? 66 : 27) * u)}</div>`; }).join('');
    const n = 5, fait = e.enigme ? 0 : Math.min(n, Math.ceil(e.tour / this.total * n)); const pr = this.el.querySelector('.progres'); if (e.enigme) pr.innerHTML = `<b>${e.limite - e.tour + 1 > 1 ? `encore ${e.limite - e.tour + 1} tours` : 'dernier tour'}</b>`; else if (pr.dataset.n !== String(fait)) { pr.dataset.n = fait; pr.innerHTML = Array.from({ length: n }, (_, i) => `<svg viewBox="0 0 15 8" class="${i < fait ? 'fait' : ''}"><path d="M1.500 4q3-5 6 0t6 0" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round"/></svg>`).join(''); }
    this.prevoir();
  }
  sacNb() { const s = this.el.querySelector('.sac'), n = this.e.trouvailles.length; let x = s.querySelector('.nb'); if (n && !x) s.append(x = html('<span class="nb"></span>')); if (x) x.textContent = n; }
  prevoir() {
    const e = this.e, p = this.p = e.prevoir(), reste = e.reste(), u = this.u;
    p.L.forEach((l, v) => { const f = this.fen.children[v], s = nb(l.p), m = e.premier(v); f.textContent = s; f.style.fontSize = [24, 26, 26, 23, 19, 17, 15][Math.min(6, s.length)] * u + 'px'; f.className = l.ombre ? 'ombre' : m ? '' : 'seule'; });
    this.viseurs.innerHTML = p.L.map((l, v) => { const m = e.premier(v); if (!m || !l.p) return ''; const y = this.place(m)[1] + (largeur(m.k) > 1 ? 34 * u : this.S * .42); return `<i class="viseur ${p.vies[m.id] <= 0 ? 'mortel' : ''}" style="left:${this.X(v)}px;height:${Math.max(0, this.HM - y - 6 * u)}px"></i>`; }).join('');
    for (const m of e.monstres) { const el = this.B.get(m.id); if (!el) continue; const v = p.vies[m.id]; el.classList.toggle('condamne', v <= 0); const b = v > 0 && v < m.pv; el.classList.toggle('blesse', b); if (b) el.querySelector('.plein').setAttribute('width', (38 * v / Math.max(m.max, m.pv)).toFixed(1)); const c = p.coups.filter((x) => x === m.id).length, z = el.querySelector('.menace'); if (c && !z) { const k = this.S / 100; el.firstChild.append(html(`<div class="menace" style="top:${-58 * k}px">−${MONSTRES[m.k].atq}</div>`)); } else if (!c && z) z.remove(); }
    this.moins.textContent = p.vitres < 0 ? '−' + -p.vitres : '';
    const total = Math.min(e.crans, 12); let h = ''; for (let i = 0; i < total; i++) h += `<i class="${i >= reste ? 'pris' : ''}"></i>`; if (this.crans.dataset.h !== h) { this.crans.dataset.h = h; this.crans.innerHTML = h; }
    const bouge = e.bandes.some((b, i) => b.r !== e.r0[i]); if (this.pouv) { if (bouge && !this.annul.isConnected) { this.annul.className = 'annuler petit'; this.crans.append(this.annul); } else if (bouge) this.crans.append(this.annul); else this.annul.remove(); } else this.annul.style.opacity = bouge ? 1 : .35;
    if (this.pouv) { const g = GARDIENS[e.gardien].pouvoir; this.pouv.querySelectorAll('circle')[1].style.strokeDashoffset = 144.5 * (1 - e.charge / g.charge); this.pouv.classList.toggle('pret', e.charge >= g.charge && !e.actif); this.pouv.classList.toggle('actif', !!e.actif); }
    this.o.guide?.(this); Son.tension(borne(e.monstres.reduce((s, m) => s + (m.pas <= 2 ? .3 : .06), 0), 0, 1));
  }

  // ---------- le récit
  d(ms) { return ms / this.vif / (this.o.vitesse || 1); }
  attendre(ms) { return new Promise((r) => setTimeout(r, this.d(ms))); }
  anim(el, images, ms, o = {}) { return el.animate(images, { duration: Math.max(1, this.d(ms)), easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'none', ...o }).finished.catch(() => {}); }
  async allumer() {
    const e = this.e; if (this.occupe || e.fini) return; Son.reveiller(); this.occupe = 1; this.vif = 1; this.bouton.disabled = true; this.dire(null); this.viseurs.innerHTML = ''; this.moins.textContent = ''; for (const el of this.B.values()) el.querySelector('.menace')?.remove();
    const ev = [], avant = e.score || 0; e.jouer(ev); this.dus = (e.score || 0) - avant; this.points = 0; this.o.change?.(e);
    try { await this.raconter(ev); } catch (x) { console.error(x); }
    if (this.mort) return; this.occupe = 0; this.bouton.disabled = false;
    if (e.fini) { this.B.forEach((el) => el.classList.remove('condamne', 'blesse')); this.o.fini(e); } else this.synchro();
  }
  async raconter(ev) {
    const c = ev.findIndex((x) => x.t === 'reponse'), tir = ev.slice(1, c < 0 ? undefined : c), suite = c < 0 ? [] : ev.slice(c + 1);
    await this.charger(ev[0].L);
    const voies = []; for (const x of tir) { if (x.t === 'rayon') voies.push([x]); else voies.at(-1).push(x); }
    this.rangMort = 0; Son.jouer('rayon', { force: borne(Math.log10(1 + Math.max(...voies.map((v) => v[0].p)) / this.e.unite) / 1.6, .1, 1) });
    await Promise.all(voies.map((v, i) => this.tirer(v, i * 45)));
    this.rayons.innerHTML = ''; await this.repondre(suite);
  }
  /** La lumière monte de bande en bande ; les fenêtres comptent. */
  async charger(L) {
    const n = this.e.bandes.length, F = [...this.fen.children], vues = this.lignes.map((l, i) => L.map((x) => { const q = x.etapes[i]; return q.j === undefined ? null : l.children[q.j]; }));
    L.forEach((l, v) => { F[v].textContent = nb(l.base); F[v].className = l.vise ? '' : 'seule'; });
    for (let i = 0; i < n; i++) {
      let fois = false, un = false; L.forEach((l, v) => { const q = l.etapes[i], c = vues[i][v]; if (!c) return; un = true; if (q.fois) fois = true; F[v].textContent = nb(q.p); this.anim(c, [{ filter: 'none', opacity: 1 }, { opacity: .45, offset: .35 }, { opacity: 1 }], 190); this.anim(c._d, [{ scale: 1 }, { scale: q.fois ? 1.42 : 1.2, offset: .4 }, { scale: 1 }], 200); });
      if (un) { Son.jouer('charge', { rang: i, fois }); await this.attendre(fois ? 135 : 95); }
    }
    let saut = false; L.forEach((l, v) => { if (l.p !== l.haut) saut = true; F[v].textContent = nb(l.p); F[v].style.fontSize = [24, 26, 26, 23, 19, 17, 15][Math.min(6, nb(l.p).length)] * this.u + 'px'; if (l.p !== l.haut) this.anim(F[v], [{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: .4 }, { transform: 'scale(1)' }], 200); }); if (saut) { Son.jouer('charge', { rang: n, fois: true }); await this.attendre(130); }
  }
  largeurRayon(p) { return (9 + 49 * borne(Math.log(1 + p / this.e.unite) / Math.log(10), 0, 1)) * this.u; }
  async tirer(evs, delai) {
    const [r, ...l] = evs; if (!r.p) return; await this.attendre(delai); const v = r.v, w = this.largeurRayon(r.p), x = this.X(v), bas = this.HM + 12 * this.u;
    const el = html(`<div class="rayon" style="left:${x - w / 2}px;width:${w}px;height:${bas}px;transform:scaleY(0)"></div>`); this.rayons.append(el); let h = 0;
    const jusque = async (y, ms) => { const n = borne((bas - y) / bas, 0, 1.2); if (n === h) return; await this.anim(el, [{ transform: `scaleY(${h})` }, { transform: `scaleY(${n})` }], ms, { fill: 'forwards' }); h = n; };
    if (r.vers) { const b = this.B.get(r.vers); if (b) { el.style.transformOrigin = '50% 100%'; const [bx, by] = b.pos, dx = bx - x, dy = bas - by; el.style.rotate = Math.atan2(dx, dy) + 'rad'; } }
    let der = 0; for (const q of l) {
      if (q.id && q.id !== der && ['touche', 'mort', 'carapace', 'coque'].includes(q.t)) { const b = this.B.get(q.id); if (b && q.v === v) { await jusque(b.pos[1] + (largeur(b.k) > 1 ? 24 * this.u : this.S * .3), der ? 60 : 120); der = q.id; if (w > 24 * this.u) this.eclat(x, b.pos[1] + (largeur(b.k) > 1 ? 20 * this.u : this.S * .34), w * .95); } }
      await this.vivre(q, v);
    }
    if (!der || l.some((q) => q.t === 'mort' && q.v === v) && !l.some((q) => q.t === 'touche' && q.v === v)) await jusque(-10, der ? 90 : 150);
    await this.attendre(60); await this.anim(el, [{ transform: `scaleY(${h}) scaleX(1)`, opacity: 1 }, { transform: `scaleY(${h}) scaleX(0)`, opacity: 1 }], 120, { fill: 'forwards' }); el.remove();
  }
  eclat(x, y, r) { const n = 16; let s = ''; for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI, q = i % 2 ? .66 : 1; s += (i ? 'L' : 'M') + (50 + 50 * q * Math.cos(a)).toFixed(1) + ' ' + (50 + 50 * q * Math.sin(a)).toFixed(1); } const el = html(`<div class="eclair" style="left:${x}px;top:${y}px"><svg viewBox="0 0 100 100" width="${r * 2}" height="${r * 2}" style="left:${-r}px;top:${-r}px"><path d="${s}Z" fill="var(--clair)"/></svg></div>`); this.rayons.append(el); this.anim(el.firstChild, [{ scale: .3, rotate: '0deg' }, { scale: 1, rotate: '14deg', offset: .45 }, { scale: .9, rotate: '18deg' }], 260); }
  /** Montre un événement. */
  async vivre(q, v) {
    const b = q.id ? this.B.get(q.id) : null, u = this.u;
    switch (q.t) {
      case 'touche': if (b) { this.chiffrer(b, q.pv); if (q.d) { Son.jouer('touche'); this.anim(b.svg, [{ transform: 'translateY(0) scale(1)' }, { transform: `translateY(${-5 * u}px) scale(.94,1.05)`, offset: .3 }, { transform: 'none' }], 200); this.volet(b.pos[0], b.pos[1] - 34 * u, '−' + nb(q.d)); } await this.attendre(70); } break;
      case 'mort': if (b) { this.B.delete(q.id); Son.jouer(q.chef ? 'gros-mort' : 'mort', { rang: this.rangMort++ }); this.eclater(b, q.chef); if (q.chef) { this.secouerTout(9); vibrer(30); } await this.attendre(q.chef ? 420 : 85); } break;
      case 'carapace': if (b) { Son.jouer('carapace'); this.anim(b.svg, [{ transform: 'none' }, { transform: 'scale(1.09,.93)', offset: .3 }, { transform: 'none' }], 180); this.volet(b.pos[0], b.pos[1] - 34 * u, icone('rempart', 18 * u)); await this.attendre(80); } break;
      case 'coque': if (b) { Son.jouer('carapace'); this.volet(b.pos[0], b.pos[1] - 34 * u, icone('refuge', 18 * u)); this.anim(b.svg, [{ transform: 'none' }, { transform: 'scale(.9)', offset: .3 }, { transform: 'none' }], 200); await this.attendre(80); } break;
      case 'gel': if (b) { Son.jouer('gel'); this.volet(b.pos[0] + 22 * u, b.pos[1] - 26 * u, icone('gel', 20 * u)); } break;
      case 'feu': if (b) { Son.jouer('feu'); this.volet(b.pos[0] - 22 * u, b.pos[1] - 26 * u, icone('braise', 20 * u)); } break;
      case 'pousse': if (b) { Son.jouer('pousse'); await this.aller(b, [b.pos[0], this.Y(q.pas)], 170); } break;
      case 'points': this.points = (this.points ?? 0) + q.n; this.volet(this.X(q.voie), this.Y(q.pas) - 26 * u, '+' + q.n); this.orEl.textContent = nb((this.e.score || 0) - this.dus + this.points); break;
      case 'eclat': { const y = this.Y(q.pas), x = this.X(q.voie + (b ? (largeur(b.k) - 1) / 2 : 0)); this.monnaie(x, y, q.n); break; }
      case 'repare': Son.jouer('repare'); this.pv.textContent = +this.pv.textContent + q.n; this.anim(this.pv.parentNode, [{ scale: 1 }, { scale: 1.25, offset: .4 }, { scale: 1 }], 240); break;
      case 'ricochet': { const x1 = this.X(q.v), x2 = this.X(q.w), y = this.HM * .45, el = html(`<div class="rayon" style="left:${Math.min(x1, x2)}px;width:${Math.abs(x2 - x1)}px;bottom:auto;top:${y}px;height:${Math.max(6 * u, this.largeurRayon(q.p) * .5)}px"></div>`); this.rayons.append(el); this.anim(el, [{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 0 }], 240).then(() => el.remove()); await this.attendre(80); break; }
      case 'eteint': case 'tache': { const c = this.lignes[q.i].children[q.j]; if (q.t === 'eteint') c.classList.add('eteinte'); else if (!c.querySelector('.tache')) c.append(html(`<div class="tache">${icone('huile', 20)}</div>`)); this.anim(c, [{ opacity: 1 }, { opacity: .2, offset: .5 }, { opacity: q.t === 'eteint' ? .32 : 1 }], 260); break; }
      case 'vitre': await this.briser(q); break;
      case 'pare': Son.jouer('carapace'); this.volet(this.X(2), this.HM - 30 * u, icone('carreau', 22 * u)); break;
      case 'secours': this.volet(this.X(2), this.HM - 60 * u, 'Carreau de secours'); await this.attendre(300); break;
      case 'naissance': if (!this.B.has(q.id)) { const el = this.creer(q.m); this.marquer(el, q.m); Son.jouer(MONSTRES[q.m.k].chef ? 'boss' : 'avance'); this.anim(el, [{ transform: `translate3d(${el.pos[0]}px,${el.pos[1] - this.pas * .8}px,0) scale(.6)`, opacity: 0 }, { transform: `translate3d(${el.pos[0]}px,${el.pos[1]}px,0)`, opacity: 1 }], MONSTRES[q.m.k].chef ? 520 : 240); } break;
      case 'brule': if (b) { Son.jouer('feu'); this.chiffrer(b, q.pv); this.volet(b.pos[0], b.pos[1] - 30 * u, icone('braise', 15 * u) + nb(q.d)); await this.attendre(110); } break;
      case 'gonfle': if (b) { this.chiffrer(b, q.pv); this.anim(b.svg, [{ transform: 'none' }, { transform: 'scale(1.14)', offset: .5 }, { transform: 'none' }], 260); } break;
      case 'soigne': for (const [id, pv] of q.a) { const x = this.B.get(id); if (x) { this.chiffrer(x, pv); this.anim(x.svg, [{ transform: 'none' }, { transform: 'scale(1.08)', offset: .5 }, { transform: 'none' }], 260); } } await this.attendre(60); break;
      case 'choc': if (b) { this.B.delete(q.id); await this.anim(b, [{ transform: `translate3d(${b.pos[0]}px,${b.pos[1]}px,0)` }, { transform: `translate3d(${b.pos[0]}px,${this.HM - 10 * u}px,0) scale(1.05)` }], 170, { easing: 'cubic-bezier(.6,0,1,.6)' }); this.eclater(b, 0, this.HM - 12 * u); } break;
      case 'frappe': if (b) await this.anim(b, [{ transform: `translate3d(${b.pos[0]}px,${b.pos[1]}px,0)` }, { transform: `translate3d(${b.pos[0]}px,${b.pos[1] + 26 * u}px,0)`, offset: .45 }, { transform: `translate3d(${b.pos[0]}px,${b.pos[1]}px,0)` }], 260); break;
      case 'fuit': if (b) { this.B.delete(q.id); this.anim(b, [{ transform: `translate3d(${b.pos[0]}px,${b.pos[1]}px,0)`, opacity: 1 }, { transform: `translate3d(${b.pos[0]}px,${b.pos[1] - this.pas}px,0)`, opacity: 0 }], 240).then(() => b.remove()); } break;
      case 'vague': { Son.jouer('pousse'); const de = [...this.dec], t1 = performance.now(), D = this.d(300); await new Promise((r) => { const a = (n) => { const k = Math.min(1, (n - t1) / D); this.dec = de.map((x) => x + q.d * (1 - (1 - k) ** 3)); this.dec.forEach((_, i) => this.poserBande(i)); if (k < 1) requestAnimationFrame(a); else r(); }; requestAnimationFrame(a); }); break; }
      case 'colere': this.secouerTout(7); Son.jouer('boss'); await this.attendre(260); break;
      case 'avance': Son.jouer('avance'); await Promise.all(q.l.map(([id, voie, pas], i) => { const x = this.B.get(id); return x && this.aller(x, this.place({ k: x.k, voie, pas }), 240, i * 12); })); break;
    }
  }
  async repondre(l) { let i = 0; const n = l.findIndex((q) => q.t === 'naissance' || q.t === 'tour'); for (const q of l) { if (n >= 0 && i++ >= n) { this.vivre(q, 2); continue; } await this.vivre(q, 2); } await this.attendre(l.some((q) => q.t === 'naissance') ? 200 : 40); }
  async aller(b, p, ms, delai = 0) { const [x, y] = b.pos; b.pos = p; b.style.transform = `translate3d(${p[0]}px,${p[1]}px,0)`; await this.anim(b, [{ transform: `translate3d(${x}px,${y}px,0)` }, { transform: `translate3d(${p[0]}px,${p[1]}px,0)` }], ms, { delay: this.d(delai), fill: 'backwards', easing: 'cubic-bezier(.4,0,.2,1)' }); }
  volet(x, y, h) { const el = html(`<div class="vole" style="left:${x}px;top:${y}px">${h}</div>`); this.mer.append(el); this.anim(el, [{ transform: 'translate(-50%,-30%) scale(.7)', opacity: 0 }, { transform: 'translate(-50%,-70%) scale(1)', opacity: 1, offset: .25 }, { transform: 'translate(-50%,-120%)', opacity: 0 }], 620).then(() => el.remove()); }
  monnaie(x, y, n) { const u = this.u, bx = this.el.clientWidth - 30 * u, by = this.haut - 34 * u; for (let i = 0; i < Math.min(n, 8); i++) { const el = html(`<div class="vole">${icone('eclat', 13 * u)}</div>`); el.style.left = el.style.top = '0'; this.mer.append(el); const a = i * 2.4, r = 20 * u; this.anim(el, [{ transform: `translate(${x}px,${y}px) scale(.4)` }, { transform: `translate(${x + r * Math.cos(a)}px,${y + r * Math.sin(a)}px) scale(1)`, offset: .3 }, { transform: `translate(${bx}px,${by}px) scale(.8)` }], 520 + i * 40, { easing: 'cubic-bezier(.5,0,.6,1)' }).then(() => { el.remove(); Son.jouer('eclat', { rang: i }); this.orEl.textContent = +this.orEl.textContent + (i === 0 ? n - Math.min(n, 8) + 1 : 1); }); } }
  async briser(q) { const u = this.u; Son.jouer('vitre'); vibrer(25); this.secouerTout(6); this.pv.textContent = q.vitres; this.anim(this.pv.parentNode, [{ scale: 1, color: 'var(--clair)' }, { scale: 1.3, offset: .3, color: 'var(--clair)' }, { scale: 1 }], 380); const b = this.B.get(q.id), x = b ? b.pos[0] : this.X(2); this.gerbe(x, this.HM - 8 * u, 5 + 3 * q.n, 'clair', 1); this.volet(x, this.HM - 34 * u, '−' + q.n); await this.attendre(190); }
  secouerTout(a) { if (calme()) return; this.anim(this.el, [{ transform: 'none' }, { transform: `translate(${a}px,${-a * .6}px)` }, { transform: `translate(${-a}px,${a * .5}px)` }, { transform: `translate(${a * .5}px,0)` }, { transform: 'none' }], 230); }

  // ---------- éclats de forme
  eclater(b, chef, y) { b.remove(); const l = largeur(b.k); for (let i = 0; i < l; i++) this.gerbe(b.pos[0] + (i - (l - 1) / 2) * this.LW, y ?? b.pos[1], chef ? 16 : 11, 'encre', chef ? 1.5 : 1); }
  gerbe(x, y, n, encre, k = 1) { if (calme()) n = Math.min(n, 4); const s = getComputedStyle(document.documentElement), u = this.u, l = this.eclats_ ||= []; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (60 + 190 * Math.random()) * u * k; l.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70 * u, r: (3 + 6.500 * Math.random()) * u * k, a: Math.random() * 6, va: 8 * Math.random() - 4, f: i % 3, t: 0, d: .38 + .3 * Math.random(), c: s.getPropertyValue(i % 4 === 3 ? '--clair' : '--' + encre) }); } if (!this.raf) { this.tp = performance.now(); this.raf = requestAnimationFrame((t) => this.bouger(t)); } }
  bouger(t) {
    const dt = Math.min(.04, (t - this.tp) / 1000) * Math.min(2, this.vif); this.tp = t; const c = this.ctx, l = this.eclats_ = this.eclats_.filter((p) => (p.t += dt) < p.d); c.clearRect(0, 0, this.el.clientWidth, this.HM);
    for (const p of l) { p.vy += 420 * this.u * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; const r = p.r * (1 - (p.t / p.d) ** 2); c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.fillStyle = p.c; c.beginPath(); if (p.f === 0) c.arc(0, 0, r, 0, 7); else if (p.f === 1) { c.moveTo(0, -r * 1.2); c.lineTo(r, r); c.lineTo(-r, r); } else c.rect(-r * .8, -r * .8, r * 1.6, r * 1.6); c.fill(); c.restore(); }
    this.raf = l.length && !this.mort ? requestAnimationFrame((n) => this.bouger(n)) : 0;
  }
}
/** Petite vibration quand l'appareil le permet (Android ; l'iPhone l'ignore). */
export function vibrer(ms = 6) { try { navigator.vibrate?.(ms); } catch { /* rien */ } }
