// Le fil du jeu : quel écran, quand, et ce que font les boutons.
import { Traversee } from './traversee.js';
import { Nuit, commencer } from './nuit.js';
import { monter, peutMonter, bande, CASES, texteCase, signe } from './cases.js';
import { TROUVAILLES } from './trouvailles.js';
import { GARDIENS } from './gardiens.js';
import { MERS } from './mers.js';
import { VueNuit, nb, calme } from './vue-nuit.js';
import * as E from './ecrans.js';
import { encrer } from './encres.js';
import { Son } from './son.js';
import { S, charger, sauver, exporter, importer, vu } from './sauvegarde.js';
import { rangDe, ouvertes, gagner, PALIERS } from './rang.js';
import { nuitDuJour, commencerJour, dateDe, serie } from './jour.js';
import { CHAPITRES } from './enigmes.js';

const racine = document.getElementById('jeu'), scene = document.createElement('div'); scene.className = 'scene-jeu'; racine.append(scene);
let partie = null, vue = null, ecran = null, bloque = 0;
const TOTAL = CHAPITRES.reduce((s, c) => s + c.l.length, 0);

// ---------- affichage
const mesurer = () => document.documentElement.style.setProperty('--u', racine.clientWidth / 390 + 'px');
const teindre = (i) => encrer(S.reglages.encre >= 0 ? S.reglages.encre : i);
const encreDe = (t, n = t.n) => MERS[t.mer].encres[n % 3];
/** o : { html, clic(d, el), pret(), encre, musique } ; clic reçoit les data-* du bouton touché. */
function montrer(o, sec) {
  const poser = () => { vue?.detruire(); vue = null; ecran = o; if (o.encre !== undefined) teindre(o.encre); if (typeof o.html === 'string') { scene.innerHTML = o.html; scene.firstElementChild.scrollTop = o.haut || 0; } if (o.musique !== undefined) Son.musique(...[].concat(o.musique)); o.pret?.(); };
  if (sec || calme()) return poser(); rideau(poser);
}
function rideau(milieu) {
  bloque = 1; const r = document.createElement('div'); r.className = 'rideau'; r.innerHTML = '<i></i>'.repeat(6); racine.append(r); const l = [...r.children], a = (de, vers, d) => Promise.all(l.map((x, i) => x.animate([{ transform: `translateX(${(i % 2 ? 1 : -1) * de}%)` }, { transform: `translateX(${(i % 2 ? 1 : -1) * vers}%)` }], { duration: 210, delay: i * 16, easing: d, fill: 'both' }).finished.catch(() => {})));
  a(101, 0, 'cubic-bezier(.3,0,.2,1)').then(() => { try { milieu(); } catch (e) { console.error(e); } return new Promise((f) => setTimeout(f, 40)); }).then(() => a(0, -101, 'cubic-bezier(.6,0,.7,.4)')).then(() => { r.remove(); bloque = 0; });
}
/** Redessine l'écran en cours sans transition ni retour en haut. */
const refaire = (html) => { const y = scene.firstElementChild?.scrollTop || 0; scene.innerHTML = html; scene.firstElementChild.scrollTop = y; };
scene.addEventListener('click', (ev) => { const b = ev.target.closest('button, .dos'); if (!b || bloque || b.disabled || !ecran?.clic || !Object.keys(b.dataset).length) return; Son.reveiller(); if (b.dataset.a !== 'allumer') Son.jouer('choix'); ecran.clic(b.dataset, b); });

let glisse = null; scene.addEventListener('pointerdown', (e) => { glisse = e.clientX; }); scene.addEventListener('pointerup', (e) => { if (glisse !== null && ecran?.balayer && Math.abs(e.clientX - glisse) > 50) ecran.balayer(e.clientX < glisse ? 1 : -1); glisse = null; });

// ---------- accueil
function accueil(sec) {
  const date = dateDe(); montrer({ html: E.accueil({ enigmes: TOTAL, date, jour: S.jours[date], serie: serie(S.jours, date) }), encre: partie ? encreDe(partie) : 0, musique: 'menu', pret: conseiller, clic: ({ a }) => ({ conseil: () => { S.conseil = 1; sauver(); scene.querySelector('.conseil')?.remove(); }, jouer: () => partie ? suivre() : S.tuto ? choixGardien() : premiere(), enigmes: () => listeEnigmes(), jour: () => pageJour(), carnet: () => carnet('rang'), reglages: () => reglages() })[a]?.() }, sec);
}
/** Sur iPhone, dans Safari : comment l'installer. Une fois lu, on n'en parle plus. */
function conseiller() {
  const seul = navigator.standalone || matchMedia('(display-mode: standalone)').matches, ios = /iPhone|iPad/.test(navigator.userAgent); if (seul || !ios || S.conseil) return;
  scene.firstElementChild.insertAdjacentHTML('beforeend', '<div class="conseil"><p>Pour jouer en plein écran et en mode avion : Partager, puis « Sur l’écran d’accueil ».</p><button data-a="conseil">Compris</button></div>');
}
/** Vrai quand tous les fichiers sont gardés sur l'appareil. */
async function horsLigne() { if (!location.protocol.startsWith('http')) return true; try { const r = await navigator.serviceWorker?.getRegistration(); if (!r?.active) return false; return (await caches.keys()).some((k) => k.startsWith('tour-a-tour-')) && !!(await caches.match('js/vue-nuit.js')); } catch { return false; } }
function choixGardien() {
  const l = Object.keys(GARDIENS), r = rangDe(S.xp).r; let k = S.gardien in GARDIENS ? S.gardien : 'nine', v = Math.min(S.vent, (S.vents[k] ?? -1) + 1);
  const page = () => E.gardiens(k, v, r), tourner = (d) => { k = l[(l.indexOf(k) + d + l.length) % l.length]; v = Math.max(0, Math.min(10, (S.vents[k] ?? -1) + 1, S.vent)); refaire(page()); };
  montrer({ html: page(), encre: 0, clic: ({ a }) => ({ retour: () => accueil(), avant: () => tourner(-1), apres: () => tourner(1), moinsvent: () => { v--; refaire(page()); }, plusvent: () => { v++; refaire(page()); }, partir: () => { S.gardien = k; S.vent = v; partir(k, v); } })[a]?.(),
    balayer: tourner });
}
function partir(k, v) { partie = Traversee.nouvelle({ graine: (Math.random() * 2 ** 31) | 0, gardien: k, vent: v, ouvertes: ouvertes(rangDe(S.xp).r) }); S.records.parties++; garder(); suivre(); }
function premiere() {
  partie = Traversee.nouvelle({ graine: 20261231, gardien: 'nine', ouvertes: ouvertes(0) }); S.records.parties++; partie.choisir(0); const n = partie.nuit;
  partie.nuit = commencer({ ...JSON.parse(JSON.stringify(n)), tour: 0, ids: 0, monstres: [], bandes: GARDIENS.nine.tour.map(bande), file: [{ t: 1, k: 'banc', v: 4, pas: 4, plus: { pv: 12 } }, { t: 2, k: 'meduse', v: 1 }, { t: 2, k: 'banc', v: 3 }, { t: 3, k: 'murene', v: 0 }, { t: 4, k: 'meduse', v: 3 }, { t: 4, k: 'crevette', v: 1 }, { t: 5, k: 'banc', v: 2 }, { t: 6, k: 'murene', v: 4 }, { t: 6, k: 'meduse', v: 1 }] }); garder(); suivre();
}
const GUIDE = [
  { si: (e) => e.tour === 1 && e.bandes[3].r !== 1, titre: 'Fais glisser la bande du haut', texte: 'D’une case vers la droite : le ×2 arrive devant le monstre.', ou: (v) => v.lignes[3] },
  { si: (e) => e.tour === 1, titre: 'Ses yeux sont des croix', texte: 'Le rayon est assez fort, il va mourir. Allume.', ou: (v) => v.bouton },
  { si: (e) => e.tour === 2, titre: '3 crans par tour', texte: 'Ce sont les points blancs. Décaler une bande d’une case en prend un.', ou: (v) => v.crans },
  { si: (e) => e.tour === 3, titre: 'La lumière monte', texte: 'Elle part de la lampe, ajoute les +, multiplie par les ×. Le total est tout en haut.', ou: (v) => v.fen },
  { si: (e) => e.tour === 4, titre: 'Un doute ?', texte: 'Touche un monstre ou une case pour lire ce qu’il fait.', ou: (v) => v.betes },
];
function guide(v) { if (S.tuto || partie?.n !== 1) return; v.el.querySelectorAll('.montre').forEach((x) => x.classList.remove('montre')); const g = GUIDE.find((x) => x.si(v.e)); if (!g) return; v.dire(g.titre, g.texte); g.ou(v).classList.add('montre'); }

// ---------- la traversée
const garder = () => { S.partie = partie; sauver(); };
function suivre(sec) {
  const t = partie; if (!t) return accueil(sec);
  ({ cap: () => cap(sec), nuit: () => nuit(sec), case: () => choixCase(sec), trouvaille: () => choixTrouvaille(sec), bande: () => choixBande(sec), port: () => auPort(sec), refuge: () => auRefuge(sec), fin: () => finir(sec) })[t.phase]();
}
function cap(sec) { montrer({ html: E.cap(partie), encre: encreDe(partie), musique: ['port', { mer: partie.mer }], clic: (d) => { if (d.a === 'accueil') return accueil(); if (d.a === 'sac') return ouvrirSac(); if (d.i !== undefined) { partie.choisir(+d.i); garder(); suivre(); } } }, sec); }
function nuit(sec) {
  const t = partie, chef = t.type === 'chef';
  montrer({ encre: encreDe(t, t.n - 1), musique: [chef ? 'boss' : 'nuit', { mer: t.mer, graine: t.n }], clic: clicSac, pret() {
    vue = new VueNuit(scene, t.nuit, { titre: `Nuit ${t.n}`, or: t.eclats, vitesse: S.reglages.vitesse, sac: () => ouvrirSac(), titreTouche: () => accueil(), guide, change: () => { rencontrer(t.nuit); garder(); }, fini: (e) => finNuit(e, t) }); rencontrer(t.nuit);
    if (t.nuit.fini) finNuit(t.nuit, t); else banniere(chef ? E.MONSTRE(t.mer) : t.type === 'tempete' ? 'Tempête' : MERS[t.mer].nom);
  } }, sec);
}
const rencontrer = (e) => { for (const m of e.monstres) vu('m:' + m.k); };
function banniere(texte) { if (S.tuto === 0 && partie?.n === 1) return; const b = document.createElement('div'); b.className = 'banniere'; b.textContent = texte; racine.append(b); b.animate([{ transform: 'translateX(-101%)' }, { transform: 'none', offset: .22 }, { transform: 'none', offset: .78 }, { transform: 'translateX(101%)' }], { duration: 1250, delay: 260, fill: 'both', easing: 'cubic-bezier(.3,0,.2,1)' }).finished.then(() => b.remove(), () => b.remove()); }
async function finNuit(e, t) {
  if (partie !== t || t.phase !== 'nuit') return; const R = S.records; R.tues += e.tues; R.rayon = Math.max(R.rayon, e.record); if (e.fini === 'gagne') { R.nuits++; R.large = Math.max(R.large, t.n); } if (t.n === 1) S.tuto = 1;
  Son.jouer(e.fini === 'gagne' ? 'victoire' : 'defaite'); Son.tension(0); if (e.fini === 'gagne') banniere(e.cassees ? 'Nuit gagnée' : 'Sans une égratignure'); t.finirNuit(); garder(); await new Promise((r) => setTimeout(r, e.fini === 'gagne' ? 1350 : 900)); if (partie === t) suivre();
}
function choixCase(sec) {
  const t = partie, s = { choix: null, i: null, j: null }, page = () => E.choisirCase(t, s, t.offre, 'Choisis une case');
  montrer({ html: page(), encre: encreDe(t, t.n - 1), musique: ['port', { mer: t.mer }], clic: (d) => { if (d.c !== undefined) { s.choix = +d.c; refaire(page()); } else if (d.i !== undefined) { if (s.choix === null) return lireCase(t.bandes, d); s.i = +d.i; s.j = +d.j; Son.jouer('pose'); refaire(page()); } else if (d.a === 'poser') { t.poser(t.offre[s.choix], s.i, s.j); Son.jouer('pose'); t.suite(); garder(); suivre(); } else if (d.a === 'passer') { t.eclats += 3; t.suite(); garder(); suivre(); } } }, sec);
}
function choixTrouvaille(sec) { const t = partie; let c = null; montrer({ html: E.trouvaille(t, c), encre: encreDe(t, t.n - 1), musique: ['port', { mer: t.mer }], clic: (d) => { if (d.c !== undefined) { c = +d.c; refaire(E.trouvaille(t, c)); } else { if (d.a === 'prendre') { t.prendre(t.offre[c]); Son.jouer('debloque'); } else if (d.a === 'passer') t.eclats += 8; else return; t.suite(); garder(); suivre(); } } }, sec); }
function choixBande(sec) { const t = partie; let c = null; montrer({ html: E.nouvelleBande(t, c), encre: encreDe(t, t.n - 1), musique: ['port', { mer: t.mer }], clic: (d) => { if (d.c !== undefined) { c = +d.c; refaire(E.nouvelleBande(t, c)); } else if (d.a === 'prendre') { t.ajouterBande(t.offre[c]); Son.jouer('debloque'); t.suite(); garder(); suivre(); } } }, sec); }
function auPort(sec) {
  const t = partie; let vis = null, s = null, monte = null;
  const page = () => s ? E.choisirCase(t, s, [t.offre[vis].c], 'Où la poser ?', true) : monte ? E.ameliorer(t, monte, monter, peutMonter) : E.port(t);
  const fiche = () => { const o = t.offre[vis], f = scene.querySelector('.fiche'); scene.querySelectorAll('.article').forEach((x, i) => x.classList.toggle('prise', i === vis)); if (!f || !o) return; const x = o.t === 'case' ? texteCase(o.c) : o.t === 'trouvaille' ? TROUVAILLES[o.k].texte : o.t === 'reparer' ? `Tu as ${t.vitres} vitres sur ${t.vitresMax}.` : 'Un + grossit, un × gagne 1, un effet monte de niveau.'; const cher = o.prix > t.eclats, plein = o.t === 'reparer' && t.vitres >= t.vitresMax; f.innerHTML = `<p>${x}</p><button class="cta petit" data-a="acheter" ${cher || plein ? 'disabled' : ''}>${cher ? `Il manque ${o.prix - t.eclats} éclats` : plein ? 'Rien à réparer' : 'Acheter'}</button>`; };
  const payer = () => { const o = t.offre[vis]; t.eclats -= o.prix; o.vendu = 1; Son.jouer('achat'); vis = null; garder(); };
  montrer({ html: page(), encre: encreDe(t, t.n), musique: ['port', { mer: t.mer }], clic: (d) => {
    if (s) { if (d.i !== undefined) { s.i = +d.i; s.j = +d.j; Son.jouer('pose'); refaire(page()); } else if (d.a === 'poser') { t.poser(t.offre[vis].c, s.i, s.j); s = null; payer(); refaire(page()); } else if (d.a === 'renoncer') { s = null; refaire(page()); fiche(); } return; }
    if (monte) { if (d.i !== undefined) { monte = { i: +d.i, j: +d.j }; refaire(page()); } else if (d.a === 'valider') { t.ameliorer(monte.i, monte.j); monte = null; payer(); refaire(page()); } else if (d.a === 'renoncer') { monte = null; refaire(page()); } return; }
    if (d.a === 'sac') return ouvrirSac(); if (d.a === 'repartir') { t.avancer(); garder(); return suivre(); } if (d.i !== undefined && d.j === undefined) { vis = +d.i; return fiche(); }
    if (d.a === 'acheter') { const o = t.offre[vis]; if (o.prix > t.eclats) return; if (o.t === 'case') { s = { choix: 0, i: null, j: null }; refaire(page()); } else if (o.t === 'monter') { monte = { i: null, j: null }; refaire(page()); } else { if (o.t === 'trouvaille') { t.prendre(o.k); } else t.reparer(o.n); payer(); refaire(page()); } }
  } }, sec);
}
function auRefuge(sec) {
  const t = partie; let m = null; const page = () => m ? E.ameliorer(t, m, monter, peutMonter) : E.refuge(t);
  montrer({ html: page(), encre: encreDe(t, t.n), musique: ['port', { mer: t.mer }], clic: (d) => { if (m && d.i !== undefined) { m = { i: +d.i, j: +d.j }; refaire(page()); } else if (!m && d.i !== undefined) lireCase(t.bandes, d); else if (d.a === 'ameliorer') { m = { i: null, j: null }; refaire(page()); } else if (d.a === 'renoncer') { m = null; refaire(page()); } else if (d.a === 'reparer') { t.reparer(t.offre.reparer); Son.jouer('repare'); t.avancer(); garder(); suivre(); } else if (d.a === 'valider') { t.ameliorer(m.i, m.j); Son.jouer('debloque'); t.avancer(); garder(); suivre(); } } }, sec);
}
function lireCase(bandes, d) { const c = bandes[+d.i].c[+d.j], a = scene.querySelector('.info, .aide'); if (a) a.textContent = c ? `${E.nomCase(c)} ${signe(c)} : ${texteCase(c)}` : 'Case vide.'; }
function ouvrirSac() { const t = partie; if (!t || scene.querySelector('.tiroir')) return; const x = document.createElement('div'); x.innerHTML = E.sac(t, t.phase === 'nuit' ? t.nuit : null); const f = x.firstElementChild; scene.append(f); const anc = ecran.clic; ecran.clic = (d, el) => { if (!f.isConnected) { ecran.clic = anc; return anc(d, el); } clicSac(d, f, () => { ecran.clic = anc; }); }; if (!calme()) f.querySelector('.feuille').animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
function clicSac(d, f, fermer) {
  if (!f?.classList?.contains('tiroir')) return; if (d.a === 'fermer') { f.remove(); fermer?.(); } else if (d.i !== undefined) { const b = partie.phase === 'nuit' ? partie.nuit.bandes : partie.bandes, c = b[+d.i].c[+d.j]; f.querySelector('.info').textContent = c ? `${E.nomCase(c)} ${signe(c)} : ${texteCase(c)}` : 'Case vide.'; }
  else if (d.a === 'abandon') { const b = f.querySelector('[data-a=abandon]'); if (!b.dataset.sur) { b.dataset.sur = 1; b.textContent = 'Toucher encore pour abandonner'; return; } partie.fini = 'abandon'; partie.phase = 'fin'; partie.nuit = null; garder(); suivre(); }
}
function finir(sec) {
  const t = partie, gagne = t.fini === 'gagne', avant = rangDe(S.xp), total = gagner(t), gain = Math.max(0, total - (t.dejaXp || 0)), b = t.bilan; t.dejaXp = total; S.xp += gain;
  if (gagne) { S.records.gagnees++; S.vents[t.gardien] = Math.max(S.vents[t.gardien] ?? -1, t.vent); S.vent = Math.min(10, t.vent + 1); } const apres = rangDe(S.xp); if (gagne) { S.partie = t; t.phase = 'gagnee'; } else { S.partie = null; partie = null; } sauver();
  const titre = gagne ? 'Le phare a tenu' : t.fini === 'abandon' ? 'Traversée abandonnée' : 'Le phare s’éteint', texte = gagne ? `${GARDIENS[t.gardien].nom} a passé 9 nuits${t.vent ? `, vent ${t.vent}` : ''}.${t.vent < 10 ? ` Le vent ${t.vent + 1} se lève.` : ''}` : `Nuit ${t.n || 1}, ${MERS[t.mer].nom}.`;
  montrer({ html: E.fin({ titre, texte, chiffres: [[b.nuits, `nuit${E.s_(b.nuits)}`], [b.tues, `monstre${E.s_(b.tues)}`], [nb(b.record), 'rayon max']], avant, gain, boutons: (gagne ? '<button class="lien" data-a="large">Continuer au large</button>' : '<button class="lien" data-a="accueil">Accueil</button>') + `<button class="cta" data-a="${gagne ? 'finir' : 'encore'}">${gagne ? 'Rentrer' : 'Repartir'}</button>` }), encre: encreDe(t, Math.max(0, t.n - 1)), musique: 'menu',
    pret: () => monterRang(avant, apres), clic: ({ a }) => { if (a === 'accueil') accueil(); else if (a === 'encore') { partie = null; choixGardien(); } else if (a === 'finir') { partie = null; S.partie = null; sauver(); accueil(); } else if (a === 'large') { t.continuer(); garder(); suivre(); } } }, sec);
}
/** La jauge se remplit rang par rang et montre ce qui s'ouvre. */
async function monterRang(a, b) {
  const j = scene.querySelector('.xp .jauge i'), n = scene.querySelector('.xp b'), l = scene.querySelector('.neuf'); if (!j) return; await new Promise((r) => setTimeout(r, 420)); let de = a.pour ? a.reste / a.pour : 1;
  for (let r = a.r; r <= b.r; r++) { const vers = r < b.r ? 1 : b.pour ? b.reste / b.pour : 1; if (!j.isConnected) return; await j.animate([{ width: de * 100 + '%' }, { width: vers * 100 + '%' }], { duration: 260 + 500 * (vers - de), easing: 'ease-out', fill: 'forwards' }).finished; de = 0; if (r < b.r) { n.textContent = 'Rang ' + (r + 1); Son.jouer('rang'); for (const x of PALIERS[r + 1]) { l.insertAdjacentHTML('beforeend', E.nouveaute(x)); Son.jouer('debloque'); } } }
}

// ---------- nuit du jour
function pageJour() {
  const date = dateDe(), j = nuitDuJour(date); montrer({ html: E.jour({ ...j, fait: S.jours[date], serie: serie(S.jours, date), mieux: Math.max(0, ...Object.values(S.jours).map((x) => x.score)) }), encre: MERS[j.mer].encres[0], musique: ['port', { mer: j.mer }], clic: (d) => { if (d.a === 'retour') accueil(); else if (d.a === 'commencer') jouerJour(j); else if (d.a === 'partager') partager(date); else if (d.i !== undefined) lireCase(j.bandes, d); } });
}
function jouerJour(j) {
  montrer({ encre: MERS[j.mer].encres[0], musique: ['nuit', { mer: j.mer, graine: 1 }], pret() { const e = commencerJour(j); vue = new VueNuit(scene, e, { titre: E.dateLongue(j.date), vitesse: S.reglages.vitesse, titreTouche: () => pageJour(), sac: () => vue.dire(j.trouvailles.map((k) => TROUVAILLES[k].nom).join(', '), j.trouvailles.map((k) => TROUVAILLES[k].texte).join(' ')), change: () => rencontrer(e), fini: () => finJour(j, e) }); banniere('Tiens bon'); } });
}
async function finJour(j, e) {
  Son.jouer('defaite'); Son.tension(0); const officiel = !S.jours[j.date], avant = rangDe(S.xp), gain = officiel ? Math.min(60, 12 + Math.round(e.tour * 1.6)) : 0; if (officiel) S.jours[j.date] = { score: e.score, tour: e.tour }; S.xp += gain; S.records.tues += e.tues; S.records.rayon = Math.max(S.records.rayon, e.record); sauver(); await new Promise((r) => setTimeout(r, 900));
  const n = serie(S.jours, j.date); montrer({ html: E.fin({ titre: `${nb(e.score)} points`, texte: officiel ? `C’est ton score du jour.${n > 1 ? ` ${n} jours de suite.` : ''}` : `Pour le plaisir : ton score du jour reste ${nb(S.jours[j.date].score)}.`, chiffres: [[e.tour, `tour${E.s_(e.tour)}`], [e.tues, `monstre${E.s_(e.tues)}`], [nb(e.record), 'rayon max']], avant, gain, boutons: `<button class="lien" data-a="accueil">Accueil</button><button class="cta" data-a="${officiel ? 'partager' : 'encore'}">${officiel ? 'Partager' : 'Rejouer'}</button>` }), musique: 'menu', pret: () => monterRang(avant, rangDe(S.xp)), clic: ({ a }) => a === 'accueil' ? accueil() : a === 'partager' ? partager(j.date) : jouerJour(j) });
}
async function partager(date) { const j = S.jours[date], texte = `Tour à tour, nuit du ${E.dateLongue(date)} : ${j.score} points en ${j.tour} tours.`; try { if (navigator.share) await navigator.share({ text: texte }); else { await navigator.clipboard.writeText(texte); mot('Score copié'); } } catch { /* partage annulé */ } }
function mot(t) { const b = document.createElement('div'); b.className = 'mot'; b.textContent = t; racine.append(b); setTimeout(() => b.remove(), 1500); }

// ---------- énigmes
const toutes = CHAPITRES.flatMap((c, i) => c.l.map((x, j) => ({ ...x, chap: i, n: j + 1 })));
export const nuitEnigme = (x) => commencer({ alea: 1, unite: x.u || 10, lampe: x.l, cransBase: x.k, vitres: 1, vitresMax: 1, bandes: x.b.map((s) => bande(s)), file: x.m.map(([k, v, pas, pv, plus]) => ({ t: 1, k, v, pas, plus: { pv, ...plus } })), enigme: 1, limite: x.t });
function listeEnigmes(haut = 0) { montrer({ html: E.enigmes(CHAPITRES, S.enigmes), haut, encre: 3, musique: 'menu', clic: (d) => { if (d.a === 'retour') accueil(); else if (d.e) enigme(toutes.findIndex((x) => x.id === d.e)); } }); }
function enigme(i, sec) {
  const x = toutes[i], c = CHAPITRES[x.chap], relancer = () => enigme(i, true);
  montrer({ encre: (x.chap * 5 + 3) % 12, musique: ['nuit', { mer: x.chap % 8, graine: x.n }], pret() {
    const e = nuitEnigme(x), suivi = [null, true]; let aide = 0;
    const indice = () => { const sol = x.s[e.tour - 1]; if (!sol || !suivi[e.tour]) return vue.dire('Indice', 'Recommence l’énigme (flèche ronde), puis redemande un indice.'); const l = sol.map((r, i) => r !== e.r0[i] ? i + 1 : 0).filter(Boolean); if (aide !== e.tour) { aide = e.tour; vue.dire('Indice', !l.length ? 'Ne tourne rien à ce tour.' : l.length > 1 ? `Tourne les bandes ${l.slice(0, -1).join(', ')} et ${l.at(-1)}, en comptant depuis le bas.` : `Tourne seulement la bande ${l[0]}, en comptant depuis le bas.`); } else { e.remettre(); e.bandes.forEach((b, i) => { b.r = sol[i]; }); vue.synchro(); vue.dire('Solution', 'Il ne reste qu’à allumer.'); aide = 0; } };
    vue = new VueNuit(scene, e, { titre: `Énigme ${x.chap + 1}-${x.n}`, vitesse: S.reglages.vitesse, titreTouche: () => listeEnigmes(), sac: relancer, indice, change: () => { rencontrer(e); if (suivi[e.tour] === undefined) suivi[e.tour] = suivi[e.tour - 1] && x.s[e.tour - 2]?.every((r, i) => r === e.r0[i]); }, fini: async (f) => { if (f.fini === 'gagne') { const neuf = !S.enigmes[x.id]; S.enigmes[x.id] = 1; if (neuf) S.xp += 14; sauver(); Son.jouer('victoire'); banniere('Résolue'); await new Promise((r) => setTimeout(r, 1200)); const s = toutes[i + 1]; if (s && s.chap === x.chap) enigme(i + 1); else listeEnigmes(); } else { Son.jouer('defaite'); banniere('Pas tout à fait'); await new Promise((r) => setTimeout(r, 1100)); relancer(); } } }); rencontrer(e);
    if (x.n === 1 && !S.enigmes[x.id]) vue.dire(c.nom, c.texte);
  } }, sec);
}

// ---------- carnet et réglages
function carnet(o) { montrer({ html: E.carnet(o), encre: 6, musique: 'menu', clic: (d) => { if (d.a === 'retour') accueil(); else if (d.o) { scene.innerHTML = E.carnet(d.o); } } }); }
function reglages() {
  const page = () => E.reglages(rangDe(S.xp).r, FENETRE), etatReseau = async () => { const ok = await horsLigne(), l = scene.querySelector('.horsligne'); if (l) l.textContent = ok ? 'Prêt pour le mode avion.' : 'Pas encore prêt pour le mode avion : garde le jeu ouvert un instant avec du réseau.'; };
  montrer({ html: page(), pret: etatReseau, clic: async (d) => { if (d.a === 'retour') return accueil(); if (d.r) { S.reglages[d.r] = +d.v; appliquer(); if (d.r === 'encre') teindre(0); sauver(); refaire(page()); return etatReseau(); } if (d.a === 'quitter') return close(); const m = scene.querySelector('.retourcopie');
    if (d.a === 'copier') { try { await navigator.clipboard.writeText(exporter()); m.textContent = 'Copiée. Colle-la dans une note pour la garder.'; } catch { m.textContent = 'Copie refusée par le navigateur.'; } }
    if (d.a === 'coller') { let t = ''; try { t = await navigator.clipboard.readText(); } catch { t = prompt('Colle ta sauvegarde ici :') || ''; } if (importer(t)) { partie = S.partie && S.partie.phase !== 'gagnee' ? Traversee.depuis(S.partie) : null; appliquer(); accueil(); } else if (t) m.textContent = 'Ce texte n’est pas une sauvegarde de Tour à tour.'; } } });
}
const appliquer = () => Son.regler({ effets: S.reglages.effets, musique: S.reglages.musique });

// ---------- départ
// Extension Chrome et Edge seulement : F pour le plein écran, et Quitter dans les réglages.
const FENETRE = globalThis.chrome?.windows;
if (FENETRE) addEventListener('keydown', async (e) => { if (e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey) return; const w = await FENETRE.getCurrent(); FENETRE.update(w.id, { state: w.state === 'fullscreen' ? 'normal' : 'fullscreen' }); });
charger(); appliquer(); mesurer(); addEventListener('resize', mesurer);
if (S.partie) { try { partie = S.partie.phase === 'gagnee' ? null : Traversee.depuis(S.partie); } catch { partie = null; } S.partie = partie; }
document.addEventListener('visibilitychange', () => { if (document.hidden) { Son.pause(); sauver(); } else Son.reprendre(); }); addEventListener('pagehide', sauver);
for (const g of ['touchend', 'pointerdown', 'keydown']) addEventListener(g, (e) => { if (e.pointerType !== 'touch') Son.reveiller(); }, { passive: true }); // l'iPhone n'autorise le son qu'au doigt levé
document.addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('gesturestart', (e) => e.preventDefault());
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').catch(() => {});
document.fonts.ready.then(() => { accueil(true); window.PRET = true; });
window.TAT = { get S() { return S; }, get partie() { return partie; }, set partie(p) { partie = p; }, get vue() { return vue; }, suivre, accueil, choixGardien, listeEnigmes, enigme, pageJour, carnet, reglages, jouerJour, Traversee, Nuit };
