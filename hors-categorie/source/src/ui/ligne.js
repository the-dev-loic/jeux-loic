// Cordée en ligne : créer ou rejoindre avec un code à 4 lettres, se préparer, partir ensemble.
import { maps, cars } from '../catalogue.js'; import { h, icone, lisible, remplacer } from './dom.js'; import { garderStyle, styleDe } from '../save.js'; import { change, look } from '../style.js'; import { entete, theme } from './pieces.js';

export function ligne(ui) {
  const { net } = ui, S = ui.sel, corps = h('div.contenu'), el = h('section.ecran.ligne', { 'aria-label': 'Cordée en ligne' }, entete(ui), h('div.salon', {}, corps)); let dispo = null, message = '', occupe = false, saisi = ''; theme(maps[S.map], el);
  const p = (txt, cl = '') => h('p' + (cl && '.' + cl), { txt }), avis = (txt) => h('p.avis', { role: 'status', txt }), grand = (txt, onclick, o = {}) => h('button.fleche.grande', { 'data-premier': true, onclick, ...o }, h('b', { txt })), petit = (txt, onclick) => h('button.carre.long', { onclick }, txt), tete = (t, s) => h('div.tete', {}, h('h2', { txt: t }), s && h('p', { txt: s }));
  const choisir = () => net.choose({ car: S.car, color: S.color, style: styleDe(S.car), map: S.map });
  /** Véhicule et robe identiques à ceux de l'hôte : l'invité change de robe d'office, sinon personne ne s'y retrouve. */
  function distinguer() {
    const o = net.mate, c = cars[S.car], n = (c.colors || []).length; if (net.isHost || !o || net.state !== 'salon' || o.car !== S.car || n < 2) return false; const lui = look(c, o.color, o.style).main; if (look(c, S.color, styleDe(S.car)).main !== lui) return false;
    garderStyle(S.car, 0, change(styleDe(S.car), 0, 0)); for (let i = 1; i <= n; i++) { const k = (S.color + i) % n; if (c.colors[k].main !== lui) { S.color = k; break; } } ui.noter(); message = `Même véhicule que ton équipier : tu prends la robe ${c.colors[S.color].name || 'suivante'}.`; choisir(); return true;
  }

  async function creer() { if (occupe) return; occupe = true; message = ''; rendre(); const c = await net.host().catch(() => null); occupe = false; if (c) choisir(); else message = net.why || 'La cordée n’a pas pu être créée. Attends quelques secondes et réessaie.'; rendre(); ui.viser(corps); }
  async function rejoindre() {
    if (occupe) return; if (saisi.length !== 4) { message = 'Le code fait 4 lettres. Demande-le à ton équipier.'; rendre(); return; } occupe = true; message = ''; rendre(); const ok = await net.join(saisi).catch(() => false); occupe = false; if (ok) choisir(); else message = net.why || `Aucune cordée n’attend avec le code ${saisi}. Vérifie les lettres avec ton équipier.`; rendre(); if (ok) ui.viser(corps);
  }
  async function copier() {
    let ok = false; try { await navigator.clipboard.writeText(net.code); ok = true; } catch { const s = getSelection(), r = document.createRange(), c = corps.querySelector('.code'); if (c) { r.selectNodeContents(c); s.removeAllRanges(); s.addRange(r); try { ok = document.execCommand('copy'); } catch { /* presse-papiers fermé */ } s.removeAllRanges(); } }
    message = ok ? `Code ${net.code} copié, envoie-le à ton équipier.` : `Le navigateur refuse la copie : dicte le code ${[...net.code].join(' ')}.`; rendre();
  }
  function quitter() { net.leave(); message = ''; chercher(); }

  /* ---------- étapes ---------- */
  const E = {
    cherche: () => [tete('Cordée en ligne'), p('Recherche de la liaison…', 'attente')],
    absente: () => [tete('Cordée en ligne'), p('Pour jouer sur deux appareils, il faut le petit serveur fourni : dans le dossier du jeu, lance « node serveur.mjs », puis ouvrez tous les deux l’adresse qu’il affiche. Sans lui, la cordée se joue avec l’IA ou à deux sur ce clavier.'), h('div.actions.colonne', {}, grand('Cordée avec l’IA', () => { S.mode = 'ia'; ui.aller('cols'); }), petit('Cordée à deux ici', () => { S.mode = 'duo'; if (ui.troppetit()) ui.ouvrir('petitEcran'); else ui.aller('cols'); }), petit('Chercher à nouveau', chercher))],
    choix() {
      const i = h('input.saisie', { id: 'code-cordee', maxlength: 4, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', placeholder: 'BCDF', 'aria-describedby': 'aide-code' }); i.value = saisi; i.addEventListener('input', () => { i.value = saisi = i.value.toUpperCase().replace(/[^A-Z]/g, ''); });
      return [tete('Cordée en ligne', 'Chacun son écran, une seule corde.'), h('div.deux', {}, h('div', {}, h('h3', { txt: 'Ouvrir la voie' }), p('Tu choisis le col, et tu reçois un code à donner à ton équipier.'), grand(occupe ? 'Un instant…' : 'Créer', creer, { disabled: occupe, 'data-son': 'valide' })), h('form', { onsubmit: (e) => { e.preventDefault(); rejoindre(); } }, h('h3', {}, h('label', { for: 'code-cordee', txt: 'Suivre la trace' })), h('p', { id: 'aide-code', txt: 'Tape les 4 lettres que voit ton équipier.' }), h('div.accole', {}, i, h('button.fleche.haute', { type: 'submit', disabled: occupe }, 'Rejoindre')))), avis(message)];
    },
    attente: () => [tete('En attente de ton équipier', 'Il ouvre cette même page, va dans « Cordée en ligne » et tape ce code.'), h('div.code', { 'aria-label': `Code ${[...(net.code || '')].join(' ')}` }, [...(net.code || '')].map((x) => h('span', { txt: x }))), h('div.actions', {}, grand('Copier le code', copier), petit('Annuler', quitter)), avis(message)],
    perdu: () => [tete('Corde rompue'), p('La liaison avec ton équipier est coupée. Vérifiez que vos deux pages restent ouvertes, puis recréez une cordée.'), h('div.actions.colonne', {}, grand('Refaire une cordée', quitter), petit('Continuer avec l’IA', () => { net.leave(); S.mode = 'ia'; ui.aller('cols'); }))],
    salon() {
      if (distinguer()) return null; const o = net.mate, m = net.mine || {}, pret = !!m.ready, M = maps[net.pick?.map] || maps[S.map], tous = pret && o?.ready; theme(M, el);
      return [tete('Au pied du col', net.code ? `Cordée ${net.code}` : ''), h('div.grimpeurs', {}, fiche({ car: S.car, color: S.color, style: styleDe(S.car), ready: pret }, true), fiche(o, false)), h('div.col-choisi', {}, icone('sommet'), h('div', {}, h('b', { txt: M.name }), h('p', { txt: net.isHost ? 'Tu choisis le col' : 'Choisi par ton équipier' })), net.isHost && petit('Changer de col', () => ui.aller('cols', { net: true }))),
        h('div.actions', {}, tous && net.isHost ? grand('Partir ensemble', () => net.start(), { 'data-son': 'valide' }) : grand(pret ? 'Attends-moi' : 'Je suis prêt', () => net.ready(!pret), { 'data-son': 'valide', 'aria-pressed': pret }), petit('Quitter la cordée', quitter)), avis(o?.occupe ? 'Ton équipier est encore en course.' : tous ? (net.isHost ? 'Tout le monde est prêt.' : 'Prêts tous les deux : ton équipier donne le départ.') : pret ? 'Ton équipier finit de se préparer.' : message || (o?.ready ? 'Ton équipier t’attend.' : 'Choisis ton véhicule, puis signale que tu es prêt.'))];
    },
  };
  /** q vient de l'autre joueur : seuls des identifiants connus sont affichés. */
  function fiche(q, moi) {
    const v = q && cars[q.car], r = (v && look(v, q.color, q.style).main) || '#ffffff'; return h('div.grimpeur', { vars: { c: r, e: lisible(r) } }, h('span.num', { txt: moi ? 'Toi' : 'Équipier' }), h('div', {}, h('b', { txt: v?.name || 'Il arrive…' })), q && h('span.etat' + (q.ready ? '.oui' : ''), {}, q.ready && icone('coche'), q.ready ? 'Prêt' : 'Se prépare'), moi && h('button.carre.long', { onclick: () => ui.aller('garage', { net: true }) }, 'Changer'));
  }
  function rendre() {
    const s = net.state || 'off', quoi = s === 'off' ? (dispo === null ? 'cherche' : dispo ? 'choix' : 'absente') : s === 'course' ? null : s; if (!quoi) return; const L = E[quoi](); if (!L) return; const a = document.activeElement, cle = a?.id || (corps.contains(a) ? a.textContent : ''); remplacer(corps, L);
    if (cle) { const b = document.getElementById(cle) || [...corps.querySelectorAll('button')].find((x) => x.textContent === cle) || corps.querySelector('[data-premier]'); b?.focus({ preventScroll: true }); }
  }
  async function chercher() { dispo = null; rendre(); dispo = await net.available().catch(() => false); if (ui.ecran?.el === el) { rendre(); if (!corps.contains(document.activeElement)) ui.viser(corps); } }
  return { el, retour() { if (net.state === 'off') return ui.aller('titre'); if (net.state === 'attente' || net.state === 'perdu') { quitter(); return true; } net.leave(); return ui.aller('titre'); }, entree() { ui.lever(); if (net.state === 'off') chercher(); else { choisir(); rendre(); } },
    reseau() { if (net.state === 'off') net.available().then((d) => { if (d !== dispo && dispo !== null) { dispo = d; } rendre(); }); else rendre(); }, cadre: (w, k) => (w > k ? [-0.24, 0] : [0, -0.28]) };
}
