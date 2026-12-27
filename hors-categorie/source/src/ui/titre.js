// Accueil : le lettrage est déjà dans la page ; ici, le menu, la bourse et la scène vivante derrière.
import { maps, cars } from '../catalogue.js'; import { styleDe } from '../save.js'; import { h, icone } from './dom.js'; import { bourse } from './pieces.js'; import * as boot from './boot.js';

let coin = null, branche = false;
export function titre(ui) {
  const el = document.getElementById('titre'), menu = document.getElementById('menu'), S = ui.sel, depart = document.getElementById('depart');
  const va = { grimper: () => ui.grimper(), solo: () => partir('solo'), duo: () => (ui.troppetit() ? ui.ouvrir('petitEcran') : partir('duo')), ia: () => partir('ia'), net: () => ui.aller('ligne') }, partir = (mode) => { ui.sel.mode = mode; ui.aller('cols'); };
  if (!branche) { branche = true; menu.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) va[b.dataset.va]?.(); }); menu.querySelector('.grande').dataset.premier = ''; }
  coin?.remove(); coin = h('div.coin', {}, bourse(), h('button.carre.long', { onclick: () => ui.ouvrir('reglages') }, icone('reglages'), 'Réglages')); el.append(coin);
  const m = S.mode, a = cars[S.car].name, b = cars[S.car2].name; document.getElementById('dernier').textContent = `${maps[S.map].name}, ${m === 'solo' ? a : m === 'ia' ? `${a} et ${b} (IA)` : `${a} et ${b}`}`;
  const J = [{ car: S.car, color: S.color, style: styleDe(S.car, 0), kind: 'ia' }, { car: S.car2, color: S.color2, style: styleDe(S.car2, 1), kind: 'ia' }];
  return {
    el, fixe: true, naviguer: null, retour: () => false,
    // mode « net » : la caméra suit un seul véhicule, l'image de l'affiche ne se scinde jamais
    async entree() { ui.musique(null); const ok = await ui.scene({ map: S.map, players: J, mode: 'net', me: 0, demo: 'bot' }); if (ui.ecran?.nom !== 'titre') return; boot.termine(); menu.hidden = false; if (ok) depart.dataset.etat = 'pret'; ui.lever(); },
    image() { const g = ui.game, c = g.cfg; if (g.demo !== 'bot') return; const v = g.cars[c.me]; if (v?.ko && v.koT > 1.4 && !g.cars[1 - c.me].ko) c.me = 1 - c.me; },
    cadre: (w, k) => (w / k > 1.15 ? [0.08, -0.22, 1.2] : w / k > 0.72 ? [0.02, -0.24, 1.2] : [0.04, -0.31, 1.3]),
  };
}
