// Les écrans autour des nuits. Chaque fonction rend du HTML ; app.js branche les boutons.
import { NB } from './nuit.js';
import { CASES, signe, texteCase, niveau } from './cases.js';
import { TROUVAILLES } from './trouvailles.js';
import { MONSTRES } from './monstres.js';
import { GARDIENS } from './gardiens.js';
import { MERS } from './mers.js';
import { ETAPES, VENTS } from './traversee.js';
import { ENCRES, tons } from './encres.js';
import { PALIERS, FIN, MAX, rangDe, ouvertes } from './rang.js';
import { icone, portrait } from './icones.js';
import { image } from './betes.js';
import { caseHTML, nb } from './vue-nuit.js';
import { S } from './sauvegarde.js';
import { VERSION } from './version.js';

export const MONSTRE = (mer) => MONSTRES[MERS[mer].chef].nom;
export const s_ = (n) => n > 1 ? 's' : '';
export const tuile = (t, classe = '') => { const h = caseHTML(t); return `<span class="tuile case ${h.classe} ${classe}"><span class="dedans">${h.dedans}</span></span>`; };
export const nomCase = (t) => CASES[t.k].nom + (niveau(t) > 1 ? ' ' + niveau(t) : '');
const retour = (titre, plus = '') => `<header class="barre"><button class="rond" data-a="retour" aria-label="Retour">${icone('retour')}</button><h1>${titre}</h1>${plus}</header>`;
const JOURS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const dateLongue = (c) => { const [, m, j] = c.split('-').map(Number); return `${j === 1 ? '1er' : j} ${JOURS[m - 1]}`; };

/** La tour vue en entier, sept cases par bande. o.mode(t, i, j) rend une classe, ou null pour une case qu'on ne peut pas toucher. */
export function tourelle(bandes, mode = null) {
  return `<div class="tourelle" style="--n:${bandes.length}">${bandes.map((b, i) => `<div class="rang">${Array.from({ length: NB }, (_, p) => { const j = (p - b.r + 2 * NB) % NB, t = b.c[j], h = caseHTML(t), m = mode ? mode(t, i, j) : null; return `<button class="case ${h.classe} ${m ?? 'fixe'}" data-i="${i}" data-j="${j}" ${m === null ? 'tabindex="-1"' : ''} aria-label="${t ? nomCase(t) + ' ' + signe(t) : 'Case vide'}"><span class="dedans">${h.dedans}</span></button>`; }).join('')}</div>`).reverse().join('')}</div>`;
}

export function accueil(o) {
  const p = S.partie, r = rangDe(S.xp), n = Object.keys(S.enigmes).length;
  const l = [['jouer', p ? 'Reprendre' : 'Jouer', p ? `Nuit ${Math.max(1, p.phase === 'nuit' ? p.n : p.n + 1)}, ${GARDIENS[p.gardien].nom}` : 'Une traversée de 9 nuits'], ['enigmes', 'Énigmes', `${n} sur ${o.enigmes}`], ['jour', 'Nuit du jour', o.jour ? `${nb(o.jour.score)} points${o.serie > 1 ? `, ${o.serie} jours de suite` : ''}` : dateLongue(o.date)], ['carnet', 'Carnet', `Rang ${r.r}`]];
  return `<section class="accueil"><button class="rond reglage" data-a="reglages" aria-label="Réglages">${icone('reglages')}</button><h1>Tour<br>à tour</h1>
    <div class="scene"><div class="faisceau"></div><div class="dome"></div><div class="lanterne"><i></i><i></i><i></i></div><div class="galerie"></div><nav class="fut">${l.map(([a, t, s]) => `<button data-a="${a}"><b>${t}</b><small>${s}</small></button>`).join('')}</nav></div>
    <div class="ressac">${image('baudroie', 0)}${[[24, 0, 'a'], [56, 9, 'b'], [90, 17, 'c']].map(([y, d, c]) => `<svg class="flots flot ${c}" viewBox="0 0 390 150" preserveAspectRatio="none"><path d="${flot(y, 5, d)}"/></svg>`).join('')}</div></section>`;
}
const flot = (y, a, d) => { let s = `M-60 200V${y}`; for (let x = -60; x <= 450; x += 5) s += `L${x} ${(y + a * Math.sin((x + d) / 12)).toFixed(1)}`; return s + 'V200Z'; };

export function gardiens(k, vent, rang) {
  const g = GARDIENS[k], ferme = g.rang > rang, max = S.vents[k] ?? -1, l = Object.keys(GARDIENS);
  return `<section class="page gardiens">${retour('Qui garde le phare ?')}
    <div class="buste"><button class="rond" data-a="avant" aria-label="Gardien précédent">${icone('retour')}</button><div class="medaillon ${ferme ? 'ferme' : ''}">${portrait(k, 200)}</div><button class="rond" data-a="apres" aria-label="Gardien suivant">${icone('suite')}</button></div>
    <div class="points">${l.map((x) => `<i class="${x === k ? 'ici' : ''}"></i>`).join('')}</div>
    <h2>${ferme ? '???' : g.nom}</h2>${ferme ? `<p class="centre">Arrive au rang ${g.rang}. Tu es au rang ${rang}.</p>` : `<p class="metier">${g.metier}</p>
    <ul class="don"><li>${icone('carreau')}<span>${g.vitres} vitres, lampe ${g.lampe}, ${g.crans} crans</span></li><li>${icone('etoile')}<span>${g.don}</span></li><li>${icone('dynamo')}<span><b>${g.pouvoir.nom}</b> ${g.pouvoir.texte} Se charge en tuant ${g.pouvoir.charge} monstres.</span></li></ul>`}
    ${max >= 0 && !ferme ? `<div class="vent"><button class="rond" data-a="moinsvent" ${vent ? '' : 'disabled'} aria-label="Moins de vent">${icone('trait')}</button><div><b>Vent ${vent}</b><small>${vent ? VENTS[vent] : 'Mer calme. Chaque victoire lève un vent plus fort.'}</small></div><button class="rond" data-a="plusvent" ${vent > max || vent >= 10 ? 'disabled' : ''} aria-label="Plus de vent">${icone('vent')}</button></div>` : ''}
    <footer><button class="cta" data-a="partir" ${ferme ? 'disabled' : ''}>Partir</button></footer></section>`;
}

const especes = (file) => [...new Set(file.map((f) => f.k))].sort((a, b) => (MONSTRES[b].chef || 0) - (MONSTRES[a].chef || 0) || MONSTRES[b].cout - MONSTRES[a].cout);
export function route(t) {
  const pas = ['lune', 'tempete', 'port', 'chef'], seule = (a, e) => a < t.acte || a === t.acte && e < t.etape ? 'fait' : a === t.acte && e === t.etape ? 'ici' : '', actes = t.auLarge ? [t.acte] : [0, 1, 2];
  return `<div class="route">${actes.map((a) => `<span>${ETAPES.map((_, e) => `<i class="${seule(a, e)}">${icone(pas[e], 16)}</i>`).join('')}</span>`).join('')}</div>`;
}
export function cap(t) {
  const mer = MERS[t.mer], carte = (o, i) => {
    if (o.type === 'port') return `<button class="carte" data-i="${i}">${icone('port', 40)}<span><b>Port</b><small>Dépense tes ${t.eclats} éclat${s_(t.eclats)} : cases, trouvailles, réparations.</small></span></button>`;
    if (o.type === 'refuge') return `<button class="carte" data-i="${i}">${icone('refuge', 40)}<span><b>Refuge</b><small>Répare des vitres ou améliore une case.</small></span></button>`;
    const l = especes(t.apercu(o)), n = { nuit: 'Nuit calme', tempete: 'Tempête', chef: MONSTRES[mer.chef].nom }[o.type], g = { nuit: 'À gagner : une case.', tempete: 'Un colosse et plus de monstres. À gagner : une trouvaille et une case.', chef: `${MONSTRES[mer.chef].texte} À gagner : une trouvaille et une bande de plus.` }[o.type];
    return `<button class="carte nuitee" data-i="${i}"><span><b>${n}</b><small>${g}</small></span><span class="faune">${l.slice(0, 5).map((k) => image(k, 0)).join('')}</span></button>`;
  };
  return `<section class="page cap">${`<header class="barre"><button class="rond" data-a="accueil" aria-label="Accueil">${icone('retour')}</button>${route(t)}<button class="rond" data-a="sac" aria-label="Mes trouvailles">${icone('sac')}</button></header>`}
    <div class="titre"><h1>${t.offre[0].type === 'port' ? 'Halte' : `Nuit ${t.n + 1}`}</h1><p>${mer.nom}</p></div><div class="cartes">${t.offre.map(carte).join('')}</div>${etat(t)}</section>`;
}
export const etat = (t) => `<div class="etat"><span>${icone('carreau', 18)}${t.vitres}/${t.vitresMax}</span><span>${icone('ampoule', 18)}${t.lampe}</span><span>${icone('eclat', 18)}${t.eclats}</span></div>`;

const bilan = (t) => t.gain ? `<p>+${t.gain.eclats + t.gain.prime} éclats${t.gain.cassees ? `, ${t.gain.cassees} vitre${s_(t.gain.cassees)} cassée${s_(t.gain.cassees)}` : ', aucune vitre cassée'}.</p>` : '';
/** Choisir une case puis où la poser. s : { choix, i, j } */
export function choisirCase(t, s, offres, titre, achat = false) {
  const c = s.choix === null ? null : offres[s.choix], mode = c ? (x, i, j) => s.i === i && s.j === j ? 'visee' : 'libre' : () => 'lisible', b = c && s.i !== null ? t.bandes.map((l, i) => i === s.i ? { ...l, c: l.c.map((x, j) => j === s.j ? c : x) } : l) : t.bandes, vieille = c && s.i !== null ? t.bandes[s.i].c[s.j] : null;
  return `<section class="page choix"><div class="titre petit"><h1>${titre}</h1>${achat ? '' : bilan(t)}</div>
    ${offres.length > 1 || !achat ? `<div class="cartes trois">${offres.map((x, i) => `<button class="carte ${i === s.choix ? 'prise' : ''}" data-c="${i}">${tuile(x)}<span><b>${nomCase(x)}</b><small>${texteCase(x)}</small></span></button>`).join('')}</div>` : `<div class="cartes"><div class="carte prise">${tuile(c)}<span><b>${nomCase(c)}</b><small>${texteCase(c)}</small></span></div></div>`}
    <p class="aide">${!c ? 'La lumière monte : les + en bas, les × en haut.' : s.i === null ? 'Touche la case de la tour à remplacer.' : vieille ? `Remplace ${nomCase(vieille)} ${signe(vieille)}.` : 'Remplit une case vide.'}</p>
    ${tourelle(b, mode)}<footer>${achat ? `<button class="lien" data-a="renoncer">Renoncer</button>` : `<button class="lien" data-a="passer">Passer, +3 éclats</button>`}<button class="cta" data-a="poser" ${c && s.i !== null ? '' : 'disabled'}>Poser</button></footer></section>`;
}
export function trouvaille(t, choix) {
  return `<section class="page choix"><div class="titre"><h1>Une trouvaille</h1>${bilan(t)}</div><div class="cartes">${t.offre.map((k, i) => `<button class="carte ${i === choix ? 'prise' : ''}" data-c="${i}">${icone(k, 38)}<span><b>${TROUVAILLES[k].nom}</b><small>${TROUVAILLES[k].texte}</small></span></button>`).join('')}</div><footer><button class="lien" data-a="passer">Laisser, +8 éclats</button><button class="cta" data-a="prendre" ${choix === null ? 'disabled' : ''}>Prendre</button></footer></section>`;
}
export function nouvelleBande(t, choix) {
  return `<section class="page choix"><div class="titre"><h1>La tour grandit</h1><p>Choisis la bande à poser tout en haut.</p></div><div class="cartes bandes3">${t.offre.map((c, i) => `<button class="carte ${i === choix ? 'prise' : ''}" data-c="${i}"><span class="rang">${c.map((x) => tuile(x)).join('')}</span></button>`).join('')}</div>${tourelle(choix === null ? t.bandes : [...t.bandes, { c: t.offre[choix], r: 0 }], (x, i) => i === t.bandes.length ? 'visee' : null)}<footer><button class="cta" data-a="prendre" ${choix === null ? 'disabled' : ''}>Poser</button></footer></section>`;
}
export function port(t) {
  const px = (o) => `<em class="${o.prix > t.eclats ? 'cher' : ''}">${o.vendu ? 'vendu' : `${o.prix} ${icone('eclat', 13)}`}</em>`, l = t.offre;
  const un = (o, i) => o.t === 'case' ? `<button class="article" data-i="${i}" ${o.vendu ? 'disabled' : ''}>${tuile(o.c)}<b>${nomCase(o.c)}</b>${px(o)}</button>` : o.t === 'trouvaille' ? `<button class="article" data-i="${i}" ${o.vendu ? 'disabled' : ''}>${icone(o.k, 36)}<b>${TROUVAILLES[o.k].nom}</b>${px(o)}</button>` : `<button class="article large" data-i="${i}" ${o.vendu ? 'disabled' : ''}>${icone(o.t === 'reparer' ? 'carreau' : 'etoile', 28)}<b>${o.t === 'reparer' ? `Réparer ${o.n} vitres` : 'Améliorer une case'}</b>${px(o)}</button>`;
  return `<section class="page port"><div class="titre petit"><h1>Port</h1></div>${etat(t)}<div class="etal">${l.map(un).join('')}</div><div class="fiche"></div><footer><button class="lien" data-a="sac">Ma tour</button><button class="cta" data-a="repartir">Repartir</button></footer></section>`;
}
export function refuge(t) {
  const peu = t.vitres >= t.vitresMax;
  return `<section class="page refuge"><div class="titre"><h1>Refuge</h1><p>Une seule chose avant de repartir.</p></div>${tourelle(t.bandes, () => 'lisible')}<p class="aide"></p><div class="cartes"><button class="carte" data-a="reparer" ${peu ? 'disabled' : ''}>${icone('carreau', 40)}<span><b>Réparer ${Math.min(t.offre.reparer, t.vitresMax - t.vitres) || t.offre.reparer} vitres</b><small>${peu ? 'Toutes tes vitres sont intactes.' : `Tu en as ${t.vitres} sur ${t.vitresMax}.`}</small></span></button><button class="carte" data-a="ameliorer">${icone('etoile', 40)}<span><b>Améliorer une case</b><small>Un + grossit, un × gagne 1, un effet monte de niveau.</small></span></button></div></section>`;
}
export function ameliorer(t, s, monter, peut) {
  const x = s.i === null ? null : t.bandes[s.i].c[s.j], y = x && monter(x), b = x ? t.bandes.map((l, i) => i === s.i ? { ...l, c: l.c.map((c, j) => j === s.j ? y : c) } : l) : t.bandes;
  return `<section class="page choix"><div class="titre"><h1>Améliorer</h1><p>Touche une case de ta tour.</p></div><div class="cartes">${x ? `<div class="carte prise avant-apres">${tuile(x)}${icone('suite', 22)}${tuile(y)}<span><b>${nomCase(y)}</b><small>${texteCase(y)}</small></span></div>` : ''}</div>${tourelle(b, (c, i, j) => s.i === i && s.j === j ? 'visee' : c && peut(c) ? 'libre' : null)}<footer><button class="lien" data-a="renoncer">Retour</button><button class="cta" data-a="valider" ${x ? '' : 'disabled'}>Améliorer</button></footer></section>`;
}
export function sac(t, e) {
  const l = t.trouvailles;
  return `<div class="tiroir"><div class="dos" data-a="fermer"></div><div class="feuille"><header><h2>${l.length ? `${l.length} trouvaille${s_(l.length)}` : 'Aucune trouvaille'}</h2><button class="rond" data-a="fermer" aria-label="Fermer">${icone('fermer')}</button></header>
    ${etat(e ? { ...t, vitres: e.vitres, vitresMax: e.vitresMax, eclats: t.eclats + e.gagnes, lampe: e.lampe } : t)}<ul class="liste">${l.map((k) => `<li>${icone(k, 28)}<span><b>${TROUVAILLES[k].nom}</b><small>${TROUVAILLES[k].texte}</small></span></li>`).join('') || '<li class="rien">Les tempêtes, les chefs et le port en donnent.</li>'}</ul>
    ${tourelle(e ? e.bandes : t.bandes, () => 'lisible')}<p class="aide info">Touche une case pour lire son effet.</p><button class="lien danger" data-a="abandon">Abandonner cette traversée</button></div></div>`;
}
const NOUVEAU = { case: (k) => [tuile({ k, v: CASES[k].v[0], n: 1 }), CASES[k].nom, 'Nouvelle case'], trouvaille: (k) => [icone(k, 34), TROUVAILLES[k].nom, 'Nouvelle trouvaille'], gardien: (k) => [portrait(k, 44), GARDIENS[k].nom, 'Nouveau gardien'], encre: (k) => [`<span class="pastille" style="background:${ENCRES[k].fond};border-color:${ENCRES[k].encre}"></span>`, ENCRES[k].nom, 'Nouvelles encres'] };
export const nouveaute = (x) => { const [i, n, g] = NOUVEAU[x.t](x.k); return `<li>${i}<span><b>${n}</b><small>${g}</small></span></li>`; };
export function fin(o) {
  return `<section class="page fin"><div class="titre"><h1>${o.titre}</h1><p>${o.texte}</p></div><dl class="chiffres">${o.chiffres.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
    <div class="xp"><div><b>Rang ${o.avant.r}</b><span>+${o.gain} d’expérience</span></div><div class="jauge"><i style="width:${o.avant.pour ? 100 * o.avant.reste / o.avant.pour : 100}%"></i></div></div><ul class="liste neuf"></ul><footer>${o.boutons}</footer></section>`;
}

export function enigmes(chapitres, faites) {
  return `<section class="page">${retour('Énigmes')}<p class="chapeau">Tous les monstres doivent mourir avant la fin des tours. Aucune vitre ne doit casser.</p>${chapitres.map((c, i) => { const n = c.l.filter((x) => faites[x.id]).length, ouvert = i === 0 || chapitres[i - 1].l.filter((x) => faites[x.id]).length >= 12; return `<section class="chapitre ${ouvert ? '' : 'ferme'}"><header><h2>${c.nom}</h2><span>${ouvert ? `${n}/${c.l.length}` : icone('cadenas', 18)}</span></header><p>${ouvert ? c.texte : `Résous 12 énigmes de « ${chapitres[i - 1].nom} ».`}</p>${ouvert ? `<div class="grille">${c.l.map((x, j) => `<button data-e="${x.id}" class="${faites[x.id] ? 'faite' : ''}">${j + 1}</button>`).join('')}</div>` : ''}</section>`; }).join('')}</section>`;
}
export function jour(o) {
  return `<section class="page">${retour('Nuit du jour')}<div class="titre"><h1>${dateLongue(o.date)}</h1><p>La même nuit pour tout le monde. Tiens le plus longtemps possible.</p></div><div class="cartes"><div class="carte"><span class="medaillon mini">${portrait(o.gardien, 56)}</span><span><b>${GARDIENS[o.gardien].nom}, ${MERS[o.mer].nom}</b><small>${o.trouvailles.map((k) => TROUVAILLES[k].nom).join(', ')}</small></span></div></div>${tourelle(o.bandes, () => 'lisible')}<p class="aide"></p>
    <dl class="chiffres"><div><dt>${o.fait ? nb(o.fait.score) : '—'}</dt><dd>ton score</dd></div><div><dt>${o.serie}</dt><dd>jour${s_(o.serie)} de suite</dd></div><div><dt>${nb(o.mieux)}</dt><dd>meilleur score</dd></div></dl><footer>${o.fait ? `<button class="lien" data-a="partager">Partager</button>` : ''}<button class="cta" data-a="commencer">${o.fait ? 'Rejouer' : 'Commencer'}</button></footer></section>`;
}
export function carnet(onglet) {
  const r = rangDe(S.xp), ok = new Set(ouvertes(r.r)), O = [['rang', 'Rangs'], ['monstres', 'Monstres'], ['cases', 'Cases'], ['trouvailles', 'Trouvailles'], ['records', 'Records']]; let c = '';
  if (onglet === 'rang') c = `<div class="xp"><div><b>Rang ${r.r}</b><span>${r.pour ? `${r.reste} sur ${r.pour}` : 'Rang maximum'}</span></div><div class="jauge"><i style="width:${r.pour ? 100 * r.reste / r.pour : 100}%"></i></div></div><ul class="liste paliers">${PALIERS.map((l, i) => l.map((x) => { const [im, n, g] = NOUVEAU[x.t](x.k), o = i <= r.r; return `<li class="${o ? '' : 'ferme'}"><em>${i}</em>${o ? im : `<span class="cache">${icone('cadenas', 22)}</span>`}<span><b>${o ? n : g.replace('Nouvelle ', '').replace('Nouveau ', '').replace('Nouvelles ', '').replace(/^./, (x) => x.toUpperCase())}</b><small>${o ? (x.t === 'case' ? texteCase({ k: x.k, v: CASES[x.k].v[0] }) : x.t === 'trouvaille' ? TROUVAILLES[x.k].texte : x.t === 'gardien' ? GARDIENS[x.k].don : 'À choisir dans les réglages.') : `Rang ${i}`}</small></span></li>`; }).join('')).join('')}</ul>`;
  if (onglet === 'monstres') c = `<ul class="liste bestiaire">${Object.values(MONSTRES).map((m) => S.vus['m:' + m.k] ? `<li>${image(m.k, 0)}<span><b>${m.nom}</b><small>${m.texte}</small></span></li>` : `<li class="ferme"><span class="cache">${icone('cadenas', 22)}</span><span><b>???</b><small>Pas encore rencontré.</small></span></li>`).join('')}</ul>`;
  if (onglet === 'cases') c = `<ul class="liste">${Object.keys(CASES).map((k) => ok.has(k) ? `<li>${tuile(k === 'plus' ? { k, v: 3 } : k === 'fois' ? { k, v: 2 } : { k, v: CASES[k].v[0], n: 1 })}<span><b>${CASES[k].nom}</b><small>${CASES[k].v ? texteCase({ k, v: CASES[k].v[0] }) + ` Niveaux : ${CASES[k].v.join(', ')}.` : k === 'plus' ? 'Ajoute son nombre à la puissance.' : 'Multiplie la puissance.'}</small></span></li>` : `<li class="ferme"><span class="cache">${icone('cadenas', 22)}</span><span><b>???</b><small>Rang ${PALIERS.findIndex((l) => l.some((x) => x.k === k))}</small></span></li>`).join('')}</ul>`;
  if (onglet === 'trouvailles') c = `<ul class="liste">${Object.values(TROUVAILLES).map((t) => ok.has(t.k) ? `<li>${icone(t.k, 30)}<span><b>${t.nom}</b><small>${t.texte}</small></span></li>` : `<li class="ferme"><span class="cache">${icone('cadenas', 22)}</span><span><b>???</b><small>Rang ${PALIERS.findIndex((l) => l.some((x) => x.k === t.k))}</small></span></li>`).join('')}</ul>`;
  if (onglet === 'records') { const R = S.records; c = `<dl class="chiffres deux"><div><dt>${R.gagnees}</dt><dd>traversée${s_(R.gagnees)} gagnée${s_(R.gagnees)}</dd></div><div><dt>${R.parties}</dt><dd>traversée${s_(R.parties)} tentée${s_(R.parties)}</dd></div><div><dt>${nb(R.rayon)}</dt><dd>rayon le plus fort</dd></div><div><dt>${nb(R.tues)}</dt><dd>monstre${s_(R.tues)} tué${s_(R.tues)}</dd></div><div><dt>${R.nuits}</dt><dd>nuit${s_(R.nuits)} gagnée${s_(R.nuits)}</dd></div><div><dt>${R.large || '—'}</dt><dd>nuit la plus lointaine</dd></div></dl><ul class="liste">${Object.keys(GARDIENS).filter((k) => GARDIENS[k].rang <= r.r).map((k) => `<li>${portrait(k, 44)}<span><b>${GARDIENS[k].nom}</b><small>${S.vents[k] >= 0 ? `Gagné jusqu’au vent ${S.vents[k]}.` : 'Pas encore de victoire.'}</small></span></li>`).join('')}</ul>`; }
  return `<section class="page">${retour('Carnet')}<nav class="onglets">${O.map(([k, n]) => `<button data-o="${k}" class="${k === onglet ? 'ici' : ''}">${n}</button>`).join('')}</nav>${c}</section>`;
}
export function reglages(rang, quitter) {
  const R = S.reglages, choix = (n, k, l) => `<div class="reglage-l"><b>${n}</b><div class="segments">${l.map(([v, t]) => `<button data-r="${k}" data-v="${v}" class="${R[k] === v ? 'ici' : ''}">${t}</button>`).join('')}</div></div>`;
  return `<section class="page">${retour('Réglages')}${choix('Effets', 'effets', [[0, 'Non'], [.4, 'Bas'], [.8, 'Oui']])}${choix('Musique', 'musique', [[0, 'Non'], [.25, 'Bas'], [.5, 'Oui']])}${choix('Vitesse', 'vitesse', [[1, 'Normale'], [1.6, 'Rapide'], [2.6, 'Éclair']])}
    <div class="reglage-l"><b>Encres</b><div class="nuancier"><button data-r="encre" data-v="-1" class="${R.encre === -1 ? 'ici' : ''}">Selon la mer</button>${ENCRES.map((e, i) => (e.rang || 0) <= rang ? `<button data-r="encre" data-v="${i}" class="pastille ${R.encre === i ? 'ici' : ''}" style="background:${e.fond};border-color:${e.encre}" aria-label="${e.nom}"></button>` : '').join('')}</div></div>
    <div class="reglage-l"><b>Sauvegarde</b><p>Elle reste sur cet appareil. Copie-la pour la garder ou la passer sur un autre.</p><div class="segments"><button data-a="copier">Copier</button><button data-a="coller">Coller</button></div><p class="aide retourcopie"></p></div>
    <p class="aide horsligne"></p><p class="aide version">Tour à tour ${VERSION}. Police Rubik (licence OFL).</p>${quitter ? '<footer><button class="cta" data-a="quitter">Quitter</button></footer>' : ''}</section>`;
}
