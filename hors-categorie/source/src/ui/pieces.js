// Pièces communes aux écrans : couleurs d'un col, lettrage du nom, en-tête, bourse, repères.
import { save } from '../save.js'; import { ENCRE, contraste, h, icone, lisible, melange, nombre } from './dom.js';

/** Pose les couleurs d'un col sur un élément : fond, encre, accent, et un bouton principal toujours détaché du fond. */
export function theme(map, el) {
  const u = map?.ui || {}, fond = u.fond || '#ffffff', encre = lisible(fond, u.encre || ENCRE), accent = u.accent || '#e8c33c', bouton = contraste(accent, fond) >= 2.2 ? accent : encre, T = { fond, encre, accent, bouton, 'sur-bouton': lisible(bouton, bouton === encre ? fond : ENCRE), voile: melange(fond, encre, 0.16), 'sur-voile': lisible(melange(fond, encre, 0.16), encre) };
  if (el) for (const [k, v] of Object.entries(T)) el.style.setProperty('--t-' + k, v); return T;
}
/** « Col du Mélèze » → ['Col du', 'Mélèze'] : le dernier mot est composé en très grand. */
export function nomCol(map) { const m = String(map.name || map.id).trim().split(/\s+/), b = m.pop(); return [m.join(' '), b]; }
let regle = null;
/** Largeur d'un texte en Staatliches, pour un corps de 1 px. */
export function largeur(txt) { regle ||= document.createElement('canvas').getContext('2d'); regle.font = '100px Staatliches, "Barlow Condensed", sans-serif'; return regle.measureText(txt).width / 100; }

export const bourse = (n = save.edel) => h('span.bourse', { 'aria-label': `${nombre(n)} edelweiss` }, icone('edelweiss'), h('b', { txt: nombre(n) }));
export const somme = (n) => h('span.somme', {}, h('b', { txt: nombre(n) }), icone('edelweiss'));
export const flecheRetour = (txt, onclick) => h('button.fleche.arriere', { onclick, 'data-son': 'clic' }, h('b', { txt }));
export function entete(ui, { retour = 'Accueil', quand, milieu = null } = {}) { return h('header.entete', {}, flecheRetour(retour, quand || (() => ui.retour())), milieu || h('span'), bourse()); }
export function majBourse(el) { const b = el.querySelector('.entete .bourse'); if (b) b.replaceWith(bourse()); }

/** Rangée de bornes : une par choix, celle du choix courant est dressée. */
export function reperes(L, n, choisir, quoi) {
  const B = L.map((x, i) => h('button.repere', { 'aria-label': x.name, title: x.name, onclick: () => choisir(i) }, h('i'))), el = h('nav.reperes', { 'aria-label': quoi }, B); const maj = (k) => B.forEach((b, i) => { if (i === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); maj(n); return { el, maj };
}
export const chiffre = (val, mot) => h('div.chiffre', {}, h('dd', { txt: val }), h('dt', { txt: mot }));
/** Colonne de n crans dont `v` pleins et `plus` gagnés par les améliorations. */
export const crans = (v, plus = 0, n = 5) => h('span.crans', {}, Array.from({ length: n }, (_, i) => h(i < v ? 'i.plein' : i < v + plus ? 'i.gagne' : 'i')));
