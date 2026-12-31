// Les monstres. pv, arm : en unités de la nuit (elle grossit d'une nuit à l'autre). atq : vitres cassées en arrivant.
// tous : bouge tous les n tours. pas : pas franchis à chaque fois. cout : poids dans une vague. or : éclats donnés.
// Crochets : naitre(e, m), touche(e, m, ev) s'il survit au rayon, tour(e, m, ev) avant de bouger, mort(e, m, ev).
import { entier, parmi } from './alea.js';

export const MONSTRES = {
  banc: { nom: 'Banc de sardines', pv: .5, atq: 1, cout: .5, texte: 'Fragile, mais jamais seul.' },
  crevette: { nom: 'Crevette', pv: .3, atq: 1, pas: 2, cout: .45, texte: 'Avance de 2 pas.' },
  meduse: { nom: 'Méduse', pv: 1, atq: 2, cout: 1, texte: 'Si elle survit au rayon, elle éteint la case du haut de sa voie au tour suivant.',
    touche(e, m, ev) { const i = e.bandes.length - 1, j = e.vue(i, m.voie); e.eteintes[i + ':' + j] = e.tour + 1; ev.push({ t: 'eteint', i, j, de: m.id }); } },
  crabe: { nom: 'Crabe', pv: .8, arm: .35, atq: 2, cout: 1.15, taille: .87, texte: 'Sa carapace retire une partie du rayon.' },
  murene: { nom: 'Murène', pv: .9, atq: 3, cout: 1.15, sens: true, texte: 'Avance en diagonale, dans le sens de sa flèche.' },
  oursin: { nom: 'Oursin', pv: 1.1, atq: 3, tous: 2, cout: 1.1, texte: 'Un pas tous les 2 tours. S’il survit au rayon, il casse une vitre.',
    touche(e, m, ev) { e.casser(1, ev, m); } },
  poulpe: { nom: 'Poulpe', pv: 1.4, atq: 3, tous: 2, cout: 1.6, texte: 'Tient une bande : elle ne tourne plus tant qu’il est là.',
    naitre(e, m) { const l = e.bandes.map((_, i) => i).filter((i) => !e.monstres.some((x) => x.tient === i)); m.tient = l.length > 1 ? parmi(e, l) : -1; } },
  baudroie: { nom: 'Baudroie', pv: 2.3, atq: 5, tous: 2, cout: 2.1, taille: 1.12, texte: 'Énorme et lente : un pas tous les 2 tours.' },
  seiche: { nom: 'Seiche', pv: .9, atq: 2, cout: 1.2, texte: 'À chaque pas, tache d’encre une case de sa voie. La tache part avec elle.',
    tour(e, m, ev) { const l = e.bandes.map((_, i) => [i, e.vue(i, m.voie)]).filter(([i, j]) => e.bandes[i].c[j] && !e.taches[i + ':' + j]); if (!l.length) return; const [i, j] = parmi(e, l); e.taches[i + ':' + j] = m.id; ev.push({ t: 'tache', i, j, de: m.id }); },
    mort(e, m) { for (const k in e.taches) if (e.taches[k] === m.id) delete e.taches[k]; } },
  globe: { nom: 'Poisson-globe', pv: .6, atq: 3, cout: 1.1, taille: .91, texte: 'Gonfle à chaque tour.',
    tour(e, m, ev) { const g = Math.max(1, Math.round(e.unite * .35)); m.pv += g; m.max += g; ev.push({ t: 'gonfle', id: m.id, pv: m.pv, g }); } },
  hippo: { nom: 'Hippocampe', pv: .7, atq: 1, cout: 1.1, texte: 'Soigne tous les autres à chaque tour.',
    tour(e, m, ev) { const g = Math.max(1, Math.round(e.unite * .25)); const l = e.monstres.filter((x) => x !== m && x.pv < x.max); for (const x of l) x.pv = Math.min(x.max, x.pv + g); if (l.length) ev.push({ t: 'soigne', de: m.id, a: l.map((x) => [x.id, x.pv]) }); } },
  homard: { nom: 'Homard', pv: .75, atq: 3, cout: 1.3, taille: .87, texte: 'Les × ne lui font rien : seuls les + comptent.' },
  requin: { nom: 'Requin', pv: 1.2, atq: 4, pas: 2, cout: 1.7, taille: .94, texte: 'Avance de 2 pas.' },
  bernard: { nom: 'Bernard-l’ermite', pv: .8, atq: 2, cout: 1.25, texte: 'Sa coquille arrête entièrement le premier rayon.', naitre(e, m) { m.coque = 1; } },
  etoile: { nom: 'Étoile de mer', pv: 1.1, atq: 2, cout: 1.15, texte: 'Repousse en entier si elle survit au tour.',
    tour(e, m, ev) { if (m.pv < m.max) { m.pv = m.max; ev.push({ t: 'soigne', de: m.id, a: [[m.id, m.pv]] }); } } },
  raie: { nom: 'Raie', pv: .9, atq: 2, cout: 1.15, taille: .87, texte: 'Glisse dessous : un rayon qui a déjà touché un monstre ne l’atteint pas.' },
  tortue: { nom: 'Tortue', pv: 1.9, arm: .25, atq: 4, tous: 2, cout: 2, taille: 1.02, texte: 'Carapace épaisse, un pas tous les 2 tours.' },
  anemone: { nom: 'Anémone', pv: 1.1, atq: 1, cout: 1.2, arret: 3, texte: 'S’arrête à 3 pas et casse une vitre à chaque tour.' },
  nautile: { nom: 'Nautile', pv: 1.7, atq: 2, cout: 1.4, texte: 'Attire les rayons des deux voies voisines.' },
  coffre: { nom: 'Coffre à pattes', pv: 1.5, atq: 0, cout: .4, or: 8, fuite: true, texte: 'S’enfuit vers le large. Rapporte 8 éclats.' },

  // Chefs : l voies de large, pv en commun. Restent au pied du phare et frappent à chaque tour.
  calmar: { nom: 'Grand Calmar', chef: 1, l: 3, pv: 6, atq: 3, tous: 3, texte: 'Attrape une bande différente à chaque tour.',
    tour(e, m, ev) { const l = e.bandes.map((_, i) => i).filter((i) => i !== m.tient); m.tient = parmi(e, l); ev.push({ t: 'tient', de: m.id, i: m.tient }); }, naitre(e, m) { m.tient = -1; } },
  roi: { nom: 'Roi des crabes', chef: 1, l: 3, pv: 4, atq: 3, tous: 3, texte: 'Un seul point faible, qui change de voie à chaque tour.',
    naitre(e, m) { m.faible = 1; }, tour(e, m, ev) { m.faible = parmi(e, [0, 1, 2].filter((x) => x !== m.faible)); ev.push({ t: 'faible', de: m.id, f: m.faible }); } },
  baleine: { nom: 'Vieille Baleine', chef: 2, l: 5, pv: 9, atq: 4, tous: 4, texte: 'Un tour sur deux, sa vague fait tourner toutes les bandes d’une case.',
    naitre(e, m) { m.vague = 0; }, tour(e, m, ev) { if (m.vague) { for (const b of e.bandes) b.r = (b.r + m.vague + 7) % 7; ev.push({ t: 'vague', de: m.id, d: m.vague }); m.vague = 0; } else m.vague = entier(e, 0, 1) ? 1 : -1; } },
  tete: { nom: 'Murène à trois têtes', chef: 1, pv: 2.1, atq: 2, tous: 3, texte: 'Une tête coupée repousse au bout de 2 tours s’il en reste une.' },
  lune: { nom: 'Poisson-lune', chef: 2, l: 3, pv: 6.5, atq: 4, tous: 3, texte: 'Son ombre éteint une voie, une autre à chaque tour.',
    naitre(e, m) { m.ombre = -1; }, tour(e, m, ev) { m.ombre = parmi(e, [0, 1, 2, 3, 4].filter((x) => x !== m.ombre)); ev.push({ t: 'ombre', de: m.id, v: m.ombre }); } },
  reine: { nom: 'Reine des méduses', chef: 2, l: 3, pv: 6, atq: 3, tous: 3, texte: 'Chaque quart de vie perdu libère une méduse.', naitre(e, m) { m.quart = 3; },
    touche(e, m, ev) { while (m.quart > 0 && m.pv <= m.max * m.quart / 4) { m.quart--; e.pondre('meduse', ev, m); } } },
  leviathan: { nom: 'Léviathan', chef: 3, l: 5, pv: 11, atq: 5, tous: 4, texte: 'Trois colères : il tient une bande, puis éteint une voie, puis accélère.',
    naitre(e, m) { m.tient = -1; m.ombre = -1; m.colere = 1; }, tour(e, m, ev) {
      const c = m.pv > m.max * 2 / 3 ? 1 : m.pv > m.max / 3 ? 2 : 3; if (c !== m.colere) { m.colere = c; ev.push({ t: 'colere', de: m.id, c }); }
      m.tient = -1; m.ombre = -1; m.tous = 4; if (c === 1) { m.tient = entier(e, 0, e.bandes.length - 1); ev.push({ t: 'tient', de: m.id, i: m.tient }); } else if (c === 2) { m.ombre = entier(e, 0, 4); ev.push({ t: 'ombre', de: m.id, v: m.ombre }); } else m.tous = 2; } },
};
for (const k in MONSTRES) MONSTRES[k].k = k;
