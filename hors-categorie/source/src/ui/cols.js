// Choix du col : une affiche par col, dans un ruban que l'on fait glisser. Le premier plan de chaque affiche est découpé selon le vrai profil de la montée.
import { maps, mapList, cars } from '../catalogue.js'; import { save } from '../save.js';
import { calme, clamp, duree, h, icone, km, metres, nombre } from './dom.js'; import { chiffre, entete, largeur, nomCol, reperes, somme, theme } from './pieces.js'; import { plate, profilSVG, relief } from './profil.js';

export function record(map) { const b = save.best[map.id]; if (!b || !(b.s > 0)) return 'Jamais grimpé'; return b.col ? `Col franchi en ${duree(b.col)}, record ${metres(b.s)}` : `Record ${metres(b.s)}`; }
export function cols(ui, { erreur = '', net = false } = {}) {
  let k = Math.max(0, mapList.findIndex((m) => m.id === ui.sel.map)), pret = false, minuteur = 0; const ruban = h('div.ruban', { tabindex: -1 }), A = mapList.map((m, i) => affiche(ui, m, i, net));
  for (const a of A) ruban.append(a.el); const rep = reperes(mapList, k, (i) => vers(i), 'Les cols'), pousse = (d) => h(`button.pousse.${d < 0 ? 'av' : 'ap'}`, { 'aria-label': d < 0 ? 'Col précédent' : 'Col suivant', onclick: () => vers(k + d) }, icone(d < 0 ? 'arriere' : 'avant'));
  const alerte = h('p.alerte', { role: 'alert', hidden: !erreur, txt: erreur }), G = pousse(-1), D = pousse(1), el = h('section.ecran.cols', { 'aria-label': 'Choix du col' }, ruban, entete(ui, { milieu: rep.el, retour: net ? 'Salon' : 'Accueil' }), G, D, alerte);
  const large = () => ruban.clientWidth || innerWidth, etat = () => { rep.maj(k); G.disabled = k === 0; D.disabled = k === A.length - 1; A.forEach((a, i) => { a.el.inert = i !== k; }); };
  function vers(i, brusque) { i = clamp(i, 0, A.length - 1); if (i === k && !brusque) return; ruban.scrollTo({ left: i * large(), behavior: brusque || calme.matches ? 'instant' : 'smooth' }); if (i !== k) choisir(i); }
  /** L'affiche i passe au premier plan : on la montre à plat, puis la scène 3D prend sa place. */
  async function choisir(i) {
    const tenait = A[k].el.contains(document.activeElement); A[k].cache(); k = i; ui.sel.map = mapList[i].id; etat(); if (tenait) ui.viser(A[i].el); alerte.hidden = true; clearTimeout(minuteur); ui.jeton++; ui.musique(mapList[i].id); minuteur = setTimeout(monter, pret ? 380 : 0);
  }
  async function monter() { const i = k, ok = await ui.scene({ map: mapList[i].id, players: ui.joueurs(net ? 'solo' : undefined), mode: 'solo', demo: 'pose' }); if (ui.ecran?.el !== el) return; pret = true; if (ok && i === k) { alerte.hidden = true; A[i].montre(); } else if (ui.game.off && i === k) { alerte.textContent = 'La route de ce col ne s’affiche pas. Choisis-en un autre.'; alerte.hidden = false; } }
  let t = 0; ruban.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { const i = Math.round(ruban.scrollLeft / large()); if (i !== k && A[i]) choisir(i); }, 90); }, { passive: true });
  // à la souris, on attrape l'affiche comme au doigt
  let x0 = null; ruban.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.target.closest('button')) return; x0 = [e.clientX, ruban.scrollLeft]; }); const fin = (e) => { if (!x0) return; const d = x0[0] - e.clientX; x0 = null; ruban.classList.remove('tenu'); if (Math.abs(d) > 8) vers(Math.abs(d) > 70 ? k + Math.sign(d) : k, Math.abs(d) <= 70); }; ruban.addEventListener('pointermove', (e) => { if (!x0) return; ruban.classList.add('tenu'); ruban.scrollLeft = x0[1] + x0[0] - e.clientX; }); for (const n of ['pointerup', 'pointerleave', 'pointercancel']) ruban.addEventListener(n, fin);
  const taille = () => { for (const a of A) a.taille(large(), innerHeight); ruban.scrollTo({ left: k * large(), behavior: 'instant' }); };
  return { el, k: () => k, retour: () => (net ? ui.aller('ligne') : ui.aller('titre')), naviguer: (dx) => { if (!dx) return false; vers(k + dx); return true; }, taille, entree() { taille(); etat(); choisir(k); ui.lever(); }, sortie() { clearTimeout(minuteur); clearTimeout(t); }, cadre: (w, h2) => (w > h2 ? [0.05, -0.22, 1.3] : [0.02, -0.3, 1.45]) };
}

function affiche(ui, map, i, net) {
  const R = relief(map), [a, b] = nomCol(map), D = ui.defis.list(map.id) || [], faits = D.filter((d) => d.fait).length, s = ui.sel, v = s.mode === 'solo' || net ? cars[s.car].name : `${cars[s.car].name} et ${cars[s.car2].name}`;
  const ciel = h('div.ciel', { svg: plate(map) }), coupe = h('div.coupe', { role: 'img', 'aria-label': R ? `Profil : ${km(R.col - 12)}, ${metres(R.bilan.dplus)} de dénivelé, pente maximale ${R.raide} %` : 'Profil indisponible' }), nom = h('h2.nom', {}, a && h('span', { txt: a + ' ' }), h('b', { txt: b }));
  const grimper = net ? h('button.fleche.grande', { 'data-premier': true, 'data-son': 'valide', onclick: () => { ui.net.choose({ map: map.id }); ui.aller('ligne'); } }, h('b', { txt: 'Choisir ce col' })) : h('button.fleche.grande', { 'data-premier': true, 'data-son': 'valide', onclick: () => ui.grimper() }, h('b', { txt: 'Grimper' }));
  const cote = h('p.cote', {}, map.cat && h('b', { txt: map.cat[0].toUpperCase() + map.cat.slice(1) + ',' }), h('span', { txt: R ? `de ${nombre(map.alt || 0)} à ${metres(R.altCol)}` : metres(map.alt || 0) }));
  const chiffres = R && h('dl.chiffres', {}, chiffre(km(R.col - 12), 'jusqu’au col'), chiffre(metres(R.bilan.dplus), 'de dénivelé'), chiffre(R.raide + '\u00a0%', 'au plus raide'));
  const texte = h('div.texte', {}, h('div.rangee', {}, nom, chiffres), h('div.rangee', {}, h('div.mots', {}, cote, map.piege && h('p.piege', { txt: map.piege }), h('p.record', {}, icone('fanion'), record(map))),
    h('div.actions', {}, grimper, !net && h('button.carre', { onclick: () => { ui.noter(); ui.aller('garage'); } }, h('span', { txt: 'Garage' }), h('b', { txt: v })), D.length > 0 && h('button.carre', { onclick: () => ui.ouvrir('defis', { map }) }, h('span', { txt: 'Défis' }), h('b', { txt: `${faits} sur ${D.length}` })))));
  const el = h('article.affiche', { 'aria-label': map.name, 'data-i': i }, ciel, h('div.pied', {}, coupe, texte)); theme(map, el); const T = getComputedStyle(el); let der = '';
  return {
    el, montre() { ciel.classList.add('ote'); }, cache() { ciel.classList.remove('ote'); },
    taille(W, H) {
      const cle = W + '|' + H; if (cle === der) return; der = cle; const paysage = W > H * 1.05, marge = paysage ? Math.max(28, W * 0.03) : 18, lw = W - 2 * marge; const g = paysage ? Math.min(H * 0.19, 190, (lw - 40 - (chiffres?.offsetWidth || 260)) / largeur(`${a} ${b}`)) : Math.min(H * 0.155, 160, lw / largeur(b)); nom.style.fontSize = g.toFixed(1) + 'px'; el.style.setProperty('--marge', marge + 'px'); nom.classList.toggle('empile', !paysage);
      if (R) { const h2 = Math.round(clamp(H * (paysage ? 0.31 : 0.2), 104, 300)), bande = paysage ? 32 : 28; coupe.innerHTML = profilSVG(R, { W, H: h2, crete: 48, base: h2 - bande - 4, bande, fond: T.getPropertyValue('--t-fond') || '#fff', chiffres: paysage ? 34 : 27, record: save.best[map.id]?.s ? save.best[map.id].s + 12 : 0 }); coupe.style.height = h2 + 'px'; }
    },
  };
}

/* ---------- feuille des défis ---------- */
const GROUPES = { col: 'Sur ce col', cordee: 'En cordée', partout: 'Partout' };
export function defisDuCol(ui, { map }) {
  const L = ui.defis.list(map.id) || [], G = new Map(); for (const d of L) { const g = GROUPES[d.groupe] || (d.coop ? GROUPES.cordee : GROUPES.col); (G.get(g) || G.set(g, []).get(g)).push(d); }
  const el = h('section.feuille.defis', { role: 'dialog', 'aria-modal': 'true', 'aria-label': `Défis, ${map.name}` }, h('div.contenu', {}, h('div.tete', {}, h('h2', { txt: 'Défis' }), h('p', { txt: map.name })), [...G].map(([g, D]) => h('div.groupe', {}, h('h3', { txt: g }), h('ul', {}, D.map((d) => fiche(d))))), h('div.actions.bas', {}, h('button.fleche.arriere', { 'data-premier': true, onclick: () => ui.fermerFeuille() }, h('b', { txt: 'Retour au col' }))))); theme(map, el); return { el };
}
export function fiche(d) { const p = d.fait ? 1 : clamp(+d.progres || 0, 0, 1); return h('li.defi' + (d.fait ? '.fait' : ''), {}, h('div', {}, h('b', { txt: d.titre }), h('p', { txt: d.texte })), d.fait ? h('span.valide', {}, icone('coche'), 'Réussi') : somme(d.prix), !d.fait && p > 0 && h('span.jaugette', { vars: { k: p.toFixed(3) }, role: 'img', 'aria-label': `Avancement ${Math.round(p * 100)} %` }, h('i'))); }
