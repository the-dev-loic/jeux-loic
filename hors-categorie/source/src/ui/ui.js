// Interface de Hors Catégorie : écrans, scène de fond, départ des parties, liaison avec le jeu, le son, le réseau et les défis.
import { maps, mapList, cars, carList } from '../catalogue.js'; import { save, persist, styleDe, garderStyle } from '../save.js'; import { change, look } from '../style.js';
import { TOUCHES, calme, h, lireClavier, lutin } from './dom.js'; import { Commandes } from './commandes.js'; import { Hud } from './hud.js'; import { plate } from './profil.js'; import { nomCol, theme } from './pieces.js'; import * as boot from './boot.js';
import { titre } from './titre.js'; import { cols, defisDuCol } from './cols.js'; import { garage } from './garage.js'; import { ligne } from './ligne.js'; import { resultats } from './resultats.js'; import { panne, pause, petitEcran, reglages } from './feuilles.js';

const ECRANS = { titre, cols, garage, ligne, resultats }, FEUILLES = { pause, reglages, petitEcran, panne, defis: defisDuCol }, CAMERAS = ['trois', 'profil', 'chasse'];
/** Conseils des premières ascensions ; ensuite viennent ceux du col. */
const DEBUT = ['En l’air, le gaz relève le nez et le frein le baisse.', 'Sur le profil en haut de l’écran, chaque goutte rouge est un bidon : c’est là qu’il faut arriver.', 'Plein gaz dans un mur, on bascule en arrière. Prends ton élan avant, puis dose.'];
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
/** Laisse le navigateur dessiner ce qui vient de changer avant un long calcul. */
const peinture = () => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 160); });

export class UI {
  constructor({ game, son, net, defis }) {
    Object.assign(this, { game, son, net, defis }); this.racine = document.getElementById('ui'); this.touches = TOUCHES; this.racine.insertAdjacentHTML('afterbegin', lutin()); const L = save.last, id = (T, k, d) => (Object.hasOwn(T, k) ? k : d);
    this.sel = { mode: ['solo', 'duo', 'ia'].includes(L.mode) ? L.mode : 'solo', map: id(maps, L.map, mapList[0].id), car: id(cars, L.car, carList[0].id), car2: id(cars, L.car2, carList[1].id), color: +L.color || 0, color2: +L.color2 || 0 };
    this.rideau = h('div.rideau', { 'aria-hidden': 'true', hidden: true }); this.racine.append(this.rideau); this.ecran = this.feuille = this.cible = null; this.jeton = 0; this.cle = ''; this.primes = []; this.nc = 0; this.cmd = new Commandes(this); this.hud = new Hud(this);
  }
  start() {
    const { game, racine } = this; lireClavier().then(() => this.hud.etiquettes()); this.volumes();
    for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => this.geste(), { capture: true });
    racine.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (b && !b.closest('.mains')) this.sonner(b.dataset.son || 'clic'); }, true); racine.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const b = e.target.closest?.('button'); if (b && b !== this.dessus) this.sonner('survol'); this.dessus = b; });
    game.on('frame', (dt) => { this.cmd.image(); this.hud.image(dt); this.glisser(dt); this.ecran?.image?.(dt); }); game.on('event', (e) => this.hud.evenement(e)); game.on('state', (s) => this.etat(s)); game.on('fin', (r) => { this.fermerFeuille(true); this.aller('resultats', { r, primes: this.primes }); });
    this.defis.on((d) => { this.primes.push(d); this.hud.defi(d); }); this.net.on?.(() => this.reseau()); addEventListener('resize', () => { this.cadrer(); this.ecran?.taille?.(); });
    game.canvas.addEventListener('webglcontextlost', () => { this.pause(); this.ouvrir('panne'); }); game.canvas.addEventListener('webglcontextrestored', () => { if (this.feuille?.nom === 'panne') { this.fermerFeuille(true); if (game.state === 'pause') this.ouvrir('pause'); } });
    this.aller('titre');
  }

  /* ---------- son ---------- */
  sonner(k) { if (k !== 'muet') this.son.ui(k); }
  geste() { if (this.eveil) return; this.eveil = true; this.son.unlock(); this.volumes(); }
  volumes() { this.son.volume({ son: +save.opt.son, musique: +save.opt.musique }); this.son.genre(save.opt.genre); }
  musique(id) { if (id !== this.air) { this.air = id; this.son.menu(id); } }

  /* ---------- écrans et feuilles ---------- */
  vider() { const e = this.ecran; if (!e) return; this.ecran = null; e.sortie?.(); if (e.fixe) e.el.hidden = true; else e.el.remove(); }
  aller(nom, o = {}) {
    this.fermerFeuille(true); this.cmd.fermer(); this.hud.demonter(); this.vider(); const e = this.ecran = ECRANS[nom](this, o); e.nom = nom; if (e.fixe) e.el.hidden = false; else this.racine.insertBefore(e.el, this.rideau);
    this.racine.dataset.ecran = nom; e.entree?.(); this.cadrer(); if (nom !== 'titre') this.viser(e.el); return e;
  }
  ouvrir(nom, o = {}) { this.fermerFeuille(true); this.avantFeuille = document.activeElement; const f = this.feuille = FEUILLES[nom](this, o); f.nom = nom; this.racine.append(f.el); if (this.ecran) this.ecran.el.inert = true; this.viser(f.el); return f; }
  fermerFeuille(muet) { const f = this.feuille; if (!f) return false; this.feuille = null; f.el.remove(); if (this.ecran) this.ecran.el.inert = false; if (!muet) { if (this.avantFeuille?.isConnected) this.avantFeuille.focus({ preventScroll: true }); f.suite?.(); } return true; }
  viser(el) { (el.querySelector('[data-premier]:not(:disabled)') || el.querySelector('button:not([hidden]):not(:disabled)'))?.focus({ preventScroll: true }); }
  retour() { return this.feuille ? (this.feuille.nom === 'pause' ? this.reprendre() : this.fermerFeuille()) : this.ecran?.retour?.(); }
  valider() { const c = this.feuille || this.ecran, a = document.activeElement; if (c) (a && a !== c.el && c.el.contains(a) ? a : c.el.querySelector('[data-premier]:not(:disabled)'))?.click(); }
  /** Déplace le focus vers le bouton le plus proche dans une direction (flèches du clavier, croix de la manette). */
  naviguer(dx, dy) {
    const c = this.feuille || this.ecran, a = document.activeElement; if (!c) return false; if (c.naviguer?.(dx, dy)) return true;
    if (a?.type === 'range' && dx) { a.value = +a.value + dx * a.step * 2; a.dispatchEvent(new Event('input', { bubbles: true })); return true; }
    const L = [...c.el.querySelectorAll('button:not(:disabled),input')].filter((b) => b.offsetParent && !b.closest('[inert]')); if (!L.length) return false; if (!L.includes(a)) { this.viser(c.el); return true; }
    const r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; let m = null, min = 1e9;
    for (const b of L) { // d'abord ce qui est en face, puis ce qui est proche
      if (b === a) continue; const q = b.getBoundingClientRect(), ex = Math.max(q.left - r.right, r.left - q.right, 0), ey = Math.max(q.top - r.bottom, r.top - q.bottom, 0), u = q.left + q.width / 2 - x, v = q.top + q.height / 2 - y; if ((dx ? u * dx : v * dy) < 6 || (dx ? ey > 1 && ex < 1 : ey < 1)) continue;
      const d = dx ? ex + ey * 4 + Math.abs(v) * 0.2 : ey + ex * 2 + Math.abs(u) * 0.2; if (d < min) { min = d; m = b; }
    } if (m) { m.focus(); m.scrollIntoView({ block: 'nearest', inline: 'nearest' }); this.sonner('survol'); } return true;
  }

  /* ---------- scène de fond ---------- */
  /** Monte une partie derrière l'interface ; résout à true si elle est prête et toujours demandée. Une même scène n'est pas remontée. */
  async scene(cfg) {
    const n = ++this.jeton, cle = JSON.stringify(cfg), { game } = this; if (cfg.demo && cle === this.cle && game.state === 'menu') { if (cfg.demo === 'pose') this.viserVue(this.vueCol()); this.cadrer(); return true; } this.cible = null; await peinture(); if (n !== this.jeton) return false;
    this.monte = true; try { game.off = false; game.prepare(cfg); game.lastCan = null; this.cle = cfg.demo ? cle : ''; } catch (e) { console.error('Ce col ne se monte pas :', cfg.map, e); game.off = true; this.cle = ''; } finally { this.monte = false; }
    if (game.off) return false; this.cadrer(); await peinture(); return n === this.jeton;
  }
  vueCol() { return { s: 16, ...(maps[this.game.cfg.map].vue || {}), ...(calme.matches ? { sway: 0 } : {}) }; }
  /** La caméra des menus glisse vers un nouveau point de vue au lieu de sauter ; vueNette() l'y pose d'un coup. */
  viserVue(v) { const c = this.cible = { l: 0, yaw: 60, h: 6, d: 26, up: 3, look: 6, sway: 1, ...v }, V = this.game.view; if (V?.vue && Math.abs(V.vue.s - c.s) > 45) V.vue = { ...c, h: c.h + 2, d: c.d * 1.5, yaw: c.yaw - 25 }; }   // trop loin pour glisser : on coupe, puis on s'approche
  vueNette() { if (this.cible && this.game.view) this.game.view.vue = { ...this.cible }; }
  glisser(dt) { const a = this.cible, v = this.game.view?.vue; if (!a || !v || this.game.demo !== 'pose') return; const k = calme.matches ? 1 : 1 - Math.exp(-dt * 4.5); for (const q in a) { const x = v[q] ?? a[q]; v[q] = x + (a[q] - x) * k; } }
  /** Place l'image 3D dans la partie libre de l'affiche : [décalage x, décalage y, recul] en fractions de l'écran. */
  cadrer() {
    const { game } = this, V = game.view; if (!V) return; const w = innerWidth, k = innerHeight, f = game.demo || game.state === 'fin' ? this.ecran?.cadre?.(w, k) : null;
    for (const { cam } of V.cams) if (f) { const [x, y, z = 1] = f; cam.setViewOffset(w, k, w * (0.5 - z * (0.5 + x)), k * (0.5 - z * (0.5 + y)), w * z, k * z); } else if (cam.view) cam.clearViewOffset();
  }
  /** Le rideau : l'affiche du col, imprimée à plat, avec un conseil à lire pendant que la route se monte. */
  async tirer(map, conseil = '') {
    const r = this.rideau, [a, b] = nomCol(map); r.replaceChildren(); r.insertAdjacentHTML('afterbegin', plate(map)); r.append(h('div.carton', {}, h('p.nom', {}, a && h('span', { txt: a + ' ' }), h('b', { txt: b })), conseil && h('p.conseil', { txt: conseil }))); theme(map, r); clearTimeout(this.tR); r.hidden = false; r.className = 'rideau'; await attend(calme.matches ? 0 : 240);
  }
  lever() { const r = this.rideau; if (r.hidden || r.classList.contains('leve')) return; r.classList.add('leve'); this.tR = setTimeout(() => { r.hidden = true; }, calme.matches ? 0 : 420); }

  /* ---------- parties ---------- */
  joueurs(mode = this.sel.mode) { const s = this.sel; if (mode !== 'solo') this.distinguer(); const a = { car: s.car, color: s.color, style: styleDe(s.car, 0), kind: 'local' }; return mode === 'solo' ? [a] : [a, { car: s.car2, color: s.color2, style: styleDe(s.car2, 1), kind: mode === 'duo' ? 'local' : 'ia' }]; }
  /** Même véhicule et même peinture pour deux : le second reprend une robe libre. Renvoie true si quelque chose a changé. */
  distinguer() {
    const s = this.sel, c = cars[s.car], n = (c.colors || []).length, un = look(c, s.color, styleDe(s.car, 0)).main; if (s.car !== s.car2 || n < 2 || look(c, s.color2, styleDe(s.car, 1)).main !== un) return false;
    garderStyle(s.car, 1, change(styleDe(s.car, 1), 0, 0)); for (let i = 1; i <= n; i++) { const k = (s.color2 + i) % n; if (c.colors[k].main !== un) { s.color2 = k; break; } } return true;
  }
  noter() { Object.assign(save.last, this.sel); persist(); }
  /** Deux paires de mains sur un petit écran tactile, sans manette : mieux vaut proposer autre chose. */
  troppetit() { let m = 0; try { m = [...(navigator.getGamepads?.() || [])].filter(Boolean).length; } catch { /* manettes interdites ici */ } return this.cmd.tactile && !m && (innerWidth < 700 || innerHeight < 480); }
  /** Lance l'ascension choisie. */
  async grimper() {
    const { sel } = this, M = maps[sel.map], n = save.stats.runs + this.nc++, C = n < DEBUT.length ? DEBUT : M.conseils || []; if (this.occupe) return; if (sel.mode === 'duo' && this.troppetit()) { this.ouvrir('petitEcran'); return; }
    this.occupe = true; this.noter(); await this.tirer(M, C.length ? C[n % C.length] : M.devise); this.vider(); const ok = await this.scene({ map: sel.map, players: this.joueurs(), mode: sel.mode }); this.occupe = false;
    if (ok) this.partir(); else if (this.game.off) { this.aller('cols', { erreur: 'La route de ce col ne s’affiche pas. Choisis-en un autre.' }); this.lever(); }
  }
  /** La partie montée passe au premier plan : HUD et commandes. */
  enRoute() {
    const { game } = this; this.fermerFeuille(true); this.vider(); this.racine.dataset.ecran = 'course'; if (game.view) game.view.vue = null; this.cadrer(); this.musique(null); this.cmd.ouvrir(game.cfg.players.flatMap((p, i) => (p.kind === 'local' ? [i] : []))); this.hud.monter(); this.hud.max = Math.max(12, ...game.cars.map((v) => v.stat.max)); this.lever();
  }
  /** Borne de départ, puis gaz. */
  async partir(vite = false) { const { game } = this, n = this.depart = {}; this.primes = []; this.enRoute(); if (await this.hud.compte(vite, () => this.depart === n && game.state === 'pret' && !this.feuille)) game.go(); }
  /** Changements venus du jeu lui-même ou du réseau (départ, pause, reprise décidés à deux). */
  etat(s) {
    const { game, hud } = this; if (s === 'menu') { this.cadrer(); return; } if (this.monte) return;
    if (s === 'pret') { this.jeton++; this.cle = ''; this.cible = null; game.lastCan = null; this.primes = []; this.enRoute(); if (game.cfg.mode === 'net') hud.feu(() => this.net.countdown); }
    else if (s === 'course') { hud.feu(null); if (!hud.el) this.enRoute(); else if (this.feuille || !this.cmd.actif) { this.fermerFeuille(true); this.cmd.ouvrir(this.cmd.locaux); } }
    else if (s === 'pause' && this.feuille?.nom !== 'pause') { this.cmd.fermer(); this.ouvrir('pause'); }
  }
  pause() { const { game } = this; if (this.feuille || !this.hud.el) return; if (game.state === 'course') game.pause(true); else if (game.state === 'pret') { this.cmd.fermer(); this.ouvrir('pause'); } }
  reprendre() { if (this.feuille?.nom !== 'pause') return false; const { game } = this; this.fermerFeuille(true); this.cmd.ouvrir(this.cmd.locaux); if (game.state === 'pause') game.pause(false); else if (game.state === 'pret' && game.cfg.mode !== 'net') this.partir(true); return true; }
  /** Garde les edelweiss déjà ramassés quand on quitte une ascension en route. */
  encaisser() { const W = this.game.world, s = this.game.state; if (W && !this.game.demo && (s === 'course' || s === 'pause')) { save.edel += W.edel; W.edel = 0; persist(); } }
  /** Recommence la même ascension. En ligne, l'hôte relance et l'invité propose. */
  async recommencer() {
    const { game } = this, c = game.cfg; if (!c || game.demo || this.occupe) return; if (c.mode === 'net') { if (this.net.state !== 'course' || this.net.isHost) await this.tirer(maps[c.map]); game.restart(); return; } this.occupe = true; this.depart = null; this.encaisser(); this.fermerFeuille(true); this.cmd.relacher(); await this.tirer(maps[c.map]); this.hud.demonter(); const ok = await this.scene({ map: c.map, players: c.players, mode: c.mode }); this.occupe = false; if (ok) this.partir(true); else { this.aller('cols'); this.lever(); }
  }
  /** Arrête l'ascension et montre les résultats ; en ligne, quitte la course et laisse l'équipier continuer. */
  abandonner() { const { game } = this, net = game.cfg.mode === 'net'; this.depart = null; this.fermerFeuille(true); if (net) { this.encaisser(); game.quit(); this.aller('ligne'); } else if (game.state === 'pret') this.aller('cols'); else game.finish(); }
  perteFocus() { if (this.game.state === 'course' && this.game.cfg.mode !== 'net' && this.hud.el) this.pause(); }
  camera(m) { const o = save.opt; o.cam = m || CAMERAS[(CAMERAS.indexOf(o.cam) + 1) % CAMERAS.length]; persist(); if (!this.feuille) this.hud.annonce('info', { trois: 'Caméra trois-quarts', profil: 'Caméra de profil', chasse: 'Caméra de poursuite' }[o.cam], { duree: 1000 }); }
  changeDeMain() { if (this.hud.el) this.hud.pastilles(); }

  /* ---------- en ligne ---------- */
  reseau() {
    const { net } = this, avant = this.vuNet; this.vuNet = net.state; if (net.state === 'course' && avant !== 'course') this.tirer(maps[net.pick?.map] || maps[this.sel.map], 'Vous partez ensemble : la borne donne le départ aux deux écrans.');
    if (net.state === 'perdu' && avant === 'course') this.hud.annonce('casse', 'Équipier décroché, tu continues seul', { ton: 'rouge', duree: 3200, i: this.hud.moi }); this.ecran?.reseau?.(); this.feuille?.reseau?.();
    if (avant === 'course' && net.state === 'salon' && !this.hud.el) this.lever();   // la route n'a pas pu se monter chez l'un des deux
  }
}
