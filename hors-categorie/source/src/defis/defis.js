// Défis : 42 missions (4 par col, 5 de cordée, 5 partout), leur suivi en course et leurs primes en edelweiss.
// Fiche = { id, map?, coop?, commun?, traite?, titre, texte, prix, suivre(x, R) }. À chaque partie, `suivre` équipe un suivi neuf `x` :
//   x.v = véhicule suivi (un suivi par joueur local ; aucun si `coop` ou `commun`), x.p = meilleur progrès de la partie (0-1)
//   x.image(dt) à chaque image, x.ev(type, e) à chaque événement, x.coupe() quand la continuité est rompue (KO, secours, refuge)
// Le défi est réussi dès que image ou ev renvoie true. `traite` = d'une traite : tentative close au premier KO, secours ou refuge.
// Un suivi lit l'état du jeu et n'y touche jamais. Aucune abscisse en dur : sections (t.mark), col, objets de la carte.
import { save, persist } from '../save.js';

const plat = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); // sans accents ni majuscules
const typo = (s) => s.replace(/'/g, '’').replace(/(\d) /g, '$1\u00a0'); // apostrophe courbe, espace insécable après un nombre
const F = { x: 0, y: 0, z: 0 };

/** Ce que les suivis peuvent lire d'une partie en cours. */
class Partie {
  constructor(jeu) {
    const c = jeu.cfg, T = jeu.course.t; Object.assign(this, { jeu, T, W: jeu.world, cars: jeu.cars, map: c.map, col: T.col, t: jeu.world.t, refuges: jeu.refuges, suivis: [], replis: [] });
    this.miens = c.players.flatMap((p, i) => (p.kind === 'local' && (c.mode !== 'net' || i === c.me) ? [i] : [])); // ni l'IA, ni l'équipier en ligne
    this.reperes = T.marks.filter((m) => m.s < T.col);
  }
  /** Section dont le nom contient `mot` → [début, fin]. Si la carte ne l'a plus : la fraction [a, b] du parcours. */
  zone(mot, a, b) { const M = this.reperes, k = M.findIndex((m) => mot.test(plat(m.name))); if (k >= 0) return [M[k].s, M[k + 1]?.s ?? this.col]; this.replis.push(mot.source); return [a * this.col, b * this.col]; }
  debout() { return this.cars.every((v) => !v.ko); }
  /** Poussée {x, y, z} (m/s²) des champs de la carte (vent, geysers, chapeaux, ressort) à l'endroit du véhicule. */
  champ(v) { F.x = F.y = F.z = 0; this.W.fieldAt(v.p[0], v.p[1], v.p[2], F, 1); return F; }
  /** Sa part verticale. */
  souffle(v) { return this.champ(v).y; }
  /** Gués : portions d'au moins 10 m que l'eau recouvre à un moment ou à un autre. */
  gues(v) {
    const H = this.T.hazards.filter((h) => h.kind === 'eau'), h0 = this.W.ride(v), L = []; let a = null; if (H.length) for (let s = 24; s <= this.col; s += 2) {
      const y = this.T.baseH(s) + h0; let eau = false; for (let t = 0; t < 30 && !eau; t += 1.5) eau = H.some((h) => h.depth(t, s, y, 0, this.W) > 0); if (eau) a ??= s; else if (a !== null) { if (s - a >= 10) L.push([a, s]); a = null; }
    } return L;
  }
  /** Murs : portions d'au moins `long` m où la pente reste à `pct` ou plus. */
  murs(pct, long) { const L = []; let a = null; for (let s = 12; s <= this.col; s++) { if (this.T.slope(s, 2) >= pct) a ??= s; else if (a !== null) { if (s - a >= long) L.push([a, s]); a = null; } } return L; }
  /** Solides de ce genre, regroupés quand ils se touchent (à 3 m près) le long de la piste : [{s0, s1, o: [solides]}]. */
  ouvrages(genre) { const L = []; for (const o of this.T.solids.filter((q) => q.kind === genre && q.s < this.col).sort((p, q) => p.s - q.s)) { const g = L.at(-1); if (g && o.s - o.hx < g.s1 + 3) { g.s1 = Math.max(g.s1, o.s + o.hx); g.o.push(o); } else L.push({ s0: o.s - o.hx, s1: o.s + o.hx, o: [o] }); } return L; }
}

/* ---------- briques de suivi ---------- */
/** Atteindre l'abscisse b, tant que `tient(dt)` reste vrai. */
const atteindre = (x, b, tient) => { x.image = (dt) => { if (tient && !tient(dt)) { x.mort = true; return false; } return (x.p = Math.max(x.p, x.v.p[0] / b)) >= 1; }; };
/** Parcourir [a, b] d'un bout à l'autre sans KO, `tient()` restant vrai. Raté ? On retente en repassant avant a. Renvoie de quoi rater. */
const traverser = (x, [a, b], tient) => {
  let arme = false; const rate = () => { arme = false; }; x.coupe = rate;
  x.image = () => { const s = x.v.p[0]; if (s < a) { arme = true; return false; } if (!arme) return false; if (tient && !tient()) { rate(); return false; } x.p = Math.max(x.p, Math.min(1, (s - a) / (b - a))); return s >= b; }; return rate;
};
/** Ce qui est fait en l'air ne compte qu'une fois reposé : deux roues au sol pendant 0,6 s, sans KO. */
const reception = (v) => { let n = 0, t = 0; return { max(k) { n = Math.max(n, k); t = 0; }, plus(k) { n += k; t = 0; }, rend(dt) { if (!n || v.ground < 2 || (t += dt) < 0.6) return 0; const r = n; n = 0; return r; }, vide() { n = t = 0; } }; };
/** S'envoler moins de 1,2 s après avoir roulé sur un élan (`sur()` vrai), franchir m mètres et se reposer. `sur` absent : tout saut compte. */
const bond = (x, m, sur) => {
  const r = reception(x.v), t0 = sur ? 9 : 0; let s0 = 0, d = 0, t = t0; x.coupe = () => { r.vide(); d = 0; s0 = x.v.p[0]; t = t0; };
  x.ev = (k) => { if (k === 'vol') r.max(d); }; x.image = (dt) => { const v = x.v; if (sur && sur()) t = 0; else if (sur && v.ground) t += dt; if (v.ground) s0 = v.p[0]; else d = t < 1.2 ? v.p[0] - s0 : 0; return (x.p = Math.max(x.p, r.rend(dt) / m)) >= 1; };
};
/** Vrai tant que le véhicule est en l'air grâce à un souffle de plus de `min` m/s² (par défaut : plus fort que la pesanteur de la carte), pris entre a et b. */
const porte = (x, R, min = R.W.g, [a, b] = [0, Infinity]) => { let k = false; return () => { const s = x.v.p[0]; if (s >= a && s <= b && R.souffle(x.v) > min) k = true; else if (x.v.ground) k = false; return k && !x.v.ground; }; };
/** Enchaîner n tonneaux d'un même vol, porté par un souffle, et se reposer. */
const salto = (x, R, m) => { const r = reception(x.v), vole = porte(x, R); let n = 0, k = false; x.coupe = () => { r.vide(); n = 0; k = false; }; x.ev = (e) => { if (e === 'tonneau' && k) r.max(++n); }; x.image = (dt) => { k = vole(); if (x.v.ground) n = 0; return (x.p = Math.max(x.p, r.rend(dt) / m)) >= 1; }; };
const tronc = (o) => !!o && o.type === 'log';

/* ---------- fiches ---------- */
const FICHES = [
  /* ----- Col du Mélèze ----- */
  { id: 'meleze-1', map: 'meleze', titre: 'Sortie de scierie', texte: 'Quitter les prés de la scierie et atteindre la coulée aux troncs.', prix: 80,
    suivre(x, R) { atteindre(x, R.zone(/tronc/, 0.13, 0.33)[0]); } },
  { id: 'meleze-2', map: 'meleze', titre: 'Pas une écharde', texte: 'Remonter toute la coulée aux troncs sans en percuter un seul.', prix: 200,
    suivre(x, R) { const rate = traverser(x, R.zone(/tronc/, 0.13, 0.33), () => !x.v.wheels.some((q) => q.on && tronc(q.sol))); x.ev = (k, e) => { if (k === 'choc' && tronc(e.sol)) rate(); }; } },
  { id: 'meleze-3', map: 'meleze', titre: 'Tout droit dans la dalle', texte: 'Gravir le grand mur par la dalle lisse de droite, jamais par les rondins.', prix: 160,
    suivre(x, R) { const D = R.T.surfaces.find((z) => z.name === 'dalle' && z.s1 < R.col); traverser(x, D ? [D.s0, D.s1] : R.zone(/mur/, 0.46, 0.5), () => x.v.p[2] > (D ? D.l0 - 0.6 : 0)); } },
  { id: 'meleze-4', map: 'meleze', traite: true, titre: 'À l\'ancienne', texte: 'Atteindre le col sans KO ni refuge, et sans jamais utiliser l\'atout.', prix: 400,
    suivre(x, R) { atteindre(x, R.col); x.ev = (k) => { if (k === 'atout') x.mort = true; }; } },
  /* ----- Passe des Marées ----- */
  { id: 'marees-1', map: 'marees', titre: 'Les horaires de la mer', texte: 'Traverser un gué d\'un bord à l\'autre sans que l\'eau freine le véhicule.', prix: 80,
    suivre(x, R) { const S = R.gues(x.v).map((z) => { const y = { v: x.v, p: 0 }; traverser(y, z, () => x.v.wet <= 0); return y; }); x.coupe = () => S.forEach((y) => y.coupe()); x.image = () => { let ok = false; for (const y of S) { ok = y.image() || ok; x.p = Math.max(x.p, y.p); } return ok; }; } },
  { id: 'marees-2', map: 'marees', titre: 'À saute-barge', texte: 'Traverser le cimetière des barques sans que l\'eau freine le véhicule.', prix: 200,
    suivre(x, R) { traverser(x, R.zone(/barque|cimetiere/, 0.41, 0.55), () => x.v.wet <= 0); } },
  { id: 'marees-3', map: 'marees', titre: 'Correspondance immédiate', texte: 'Franchir le chenal par le tablier du pont tournant.', prix: 160,
    suivre(x, R) { // rouler sur le tablier, sans tomber dans le chenal (le survoler ne compte pas)
      const o = R.T.solids.find((q) => q.kind === 'pont' && q.s < R.col), z = o ? [o.s - o.hx, o.s + o.hx] : R.zone(/pont/, 0.29, 0.41); let dessus = !o;
      traverser(x, z, () => { if (o && x.v.wheels.some((q) => q.on && q.sol === o)) dessus = true; return o ? x.v.p[1] > o.y : x.v.wet <= 0; }); const f = x.image; x.image = () => { if (o && x.v.p[0] < z[0]) dessus = false; return f() && dessus; };
    } },
  { id: 'marees-4', map: 'marees', traite: true, titre: 'Le phare à pied sec', texte: 'Atteindre le col sans KO ni refuge, en passant moins de 2 secondes dans l\'eau en tout.', prix: 400,
    suivre(x, R) { let t = 0; atteindre(x, R.col, (dt) => (t += x.v.wet > 0 ? dt : 0) < 2); } },
  /* ----- Les Grandes Orgues ----- */
  { id: 'orgues-1', map: 'orgues', titre: 'Cause toujours, le vent', texte: 'Traverser Les Dunes rouges sans jamais se retrouver à plus de 3 m du milieu de la piste.', prix: 80,
    suivre(x, R) { traverser(x, R.zone(/dune/, 0.1, 0.23), () => Math.abs(x.v.p[2]) <= 3); } },
  { id: 'orgues-2', map: 'orgues', titre: 'Essorage refusé', texte: 'Traverser toute La Tornade sans se faire soulever par un seul tourbillon.', prix: 200,
    suivre(x, R) { traverser(x, R.zone(/tornade/, 0.73, 0.88), () => R.souffle(x.v) <= R.W.g); } },
  { id: 'orgues-3', map: 'orgues', titre: 'Soufflé au tonneau', texte: 'Faire un tonneau dans la colonne d\'air de La Soufflerie et retomber sur ses roues.', prix: 160,
    suivre(x, R) { // la colonne porte sans soulever : 2 m/s² suffisent à dire qu'on est dedans
      const c = R.T.deco.find((q) => q.kind === 'ascendance' && q.s < R.col), r = reception(x.v), vole = porte(x, R, 2, c ? [c.s - c.R, c.s + c.R] : R.zone(/soufflerie/, 0.36, 0.46)); let k = false; x.coupe = () => { r.vide(); k = false; };
      x.ev = (e) => { if (e === 'tonneau' && k) r.max(1); }; x.image = (dt) => { k = vole(); return r.rend(dt) >= 1; };
    } },
  { id: 'orgues-4', map: 'orgues', traite: true, titre: 'Orchestre sans les vents', texte: 'Atteindre le col sans KO ni refuge, en passant moins de 7 secondes en tout dans le vent de travers.', prix: 400,
    suivre(x, R) { let t = 0; atteindre(x, R.col, (dt) => (t += Math.abs(R.champ(x.v).z) > 2 ? dt : 0) < 7); } },
  /* ----- Le Bois des Lanternes ----- */
  { id: 'lanternes-1', map: 'lanternes', titre: 'Coups de chapeau', texte: 'Rebondir sur 4 chapeaux différents dans la même partie.', prix: 80,
    suivre(x, R) { // un chapeau compte une fois reposé ailleurs ; on peut en enchaîner plusieurs sans toucher terre
      const C = R.T.solids.filter((o) => o.kind === 'trampoline' && o.s < R.col), vu = new Set(), sur = new Set(); x.coupe = () => sur.clear();
      x.image = () => { const v = x.v, [s, , l] = v.p; if (R.souffle(v) > R.W.g) { const o = C.find((q) => Math.hypot(s - q.s, l - q.l) <= q.r); if (o) sur.add(o); } else if (sur.size && v.ground > 1) { for (const o of sur) vu.add(o); sur.clear(); } return (x.p = Math.min(1, vu.size / 4)) >= 1; };
    } },
  { id: 'lanternes-2', map: 'lanternes', titre: 'La lune sans se mouiller', texte: 'Traverser tout L\'Étang des Lunes sans toucher l\'eau une seule fois.', prix: 200,
    suivre(x, R) { traverser(x, R.zone(/etang/, 0.47, 0.57), () => x.v.wet <= 0); } },
  { id: 'lanternes-3', map: 'lanternes', titre: 'Omelette aux champignons', texte: 'Rebondir sur un chapeau, enchaîner 2 tonneaux et retomber sur ses roues.', prix: 160,
    suivre(x, R) { salto(x, R, 2); } },
  { id: 'lanternes-4', map: 'lanternes', traite: true, titre: 'Freins laissés au vestiaire', texte: 'Atteindre le col sans KO ni refuge, et sans jamais toucher au frein.', prix: 400,
    suivre(x, R) { atteindre(x, R.col, () => !x.v.input.brake); } },
  /* ----- Carrière de Minuit ----- */
  { id: 'carriere-1', map: 'carriere', titre: 'Trois coups de presse', texte: 'Passer sous 3 presses différentes dans la même partie.', prix: 80,
    suivre(x, R) { const P = R.T.solids.filter((o) => o.crush), vu = new Set(); let sous = null; x.coupe = () => { sous = null; }; x.image = () => { const [s, , l] = x.v.p; if (sous && s > sous.s + sous.hx + 1) { vu.add(sous); sous = null; } for (const o of P) if (Math.abs(s - o.s) < o.hx && Math.abs(l - o.l) < o.hz) sous = o; return (x.p = vu.size / 3) >= 1; }; } },
  { id: 'carriere-2', map: 'carriere', titre: 'Onde verte', texte: 'Traverser toute la section des presses sans descendre sous 15 km/h.', prix: 200,
    suivre(x, R) { traverser(x, R.zone(/presse/, 0.3, 0.42), () => x.v.speed * 3.6 > 15); } },
  { id: 'carriere-3', map: 'carriere', titre: 'Le saut de minuit', texte: 'S\'envoler juste après un tapis roulant, franchir 15 m d\'un bond et se reposer sans KO.', prix: 160,
    suivre(x, R) { bond(x, 15, R.T.surfaces.some((z) => z.push > 0) && (() => x.v.wheels.some((q) => q.on && q.surf?.push > 0))); } },
  { id: 'carriere-4', map: 'carriere', traite: true, titre: 'Avant le douzième coup', texte: 'Atteindre le col en moins de 3 min 30, sans KO ni refuge.', prix: 400,
    suivre(x, R) { atteindre(x, R.col, () => R.jeu.elapsed < 210); } },
  /* ----- Glacier des Séracs ----- */
  { id: 'seracs-1', map: 'seracs', titre: 'Ça tient. Ça tenait.', texte: 'Franchir 2 crevasses sur des ponts de neige dans la même partie.', prix: 80,
    suivre(x, R) { const P = R.ouvrages('pont'), vu = new Set(); let sur = null; x.coupe = () => { sur = null; }; x.image = () => { const v = x.v; for (const q of v.wheels) if (q.on && q.sol?.kind === 'pont') sur = P.find((g) => g.o.includes(q.sol)) || sur; if (sur && v.ground > 1 && v.p[0] > sur.s1 + 1) { vu.add(sur); sur = null; } return (x.p = vu.size / 2) >= 1; }; } },
  { id: 'seracs-2', map: 'seracs', titre: 'La montagne aux trousses', texte: 'Traverser le couloir de l\'avalanche sans la laisser revenir à moins de 5 m.', prix: 200,
    suivre(x, R) { const H = R.T.hazards.filter((h) => h.kind === 'avalanche'); traverser(x, R.zone(/avalanche/, 0.44, 0.64), () => H.every((h) => x.v.p[0] - (typeof h.s1 === 'function' ? h.s1(R.W.t, R.W) : h.s1) > 5)); } },
  { id: 'seracs-3', map: 'seracs', titre: 'Patinage libre', texte: 'Traverser le damier de glace sans lâcher les gaz ni toucher au frein.', prix: 160,
    suivre(x, R) { traverser(x, R.zone(/damier/, 0.26, 0.35), () => x.v.input.gas > 0.5 && !x.v.input.brake); } },
  { id: 'seracs-4', map: 'seracs', traite: true, titre: 'Sobriété glaciale', texte: 'Atteindre le col sans KO ni refuge en laissant au moins 2 bidons derrière soi.', prix: 400,
    suivre(x, R) { const B = R.T.pickups.filter((p) => p.kind === 'bidon' && p.s < R.col), moi = 1 << x.i; atteindre(x, R.col, () => B.filter((p) => (R.W.taken[p.id] || 0) & moi).length <= B.length - 2); } },
  /* ----- La Chaudière ----- */
  { id: 'chaudiere-1', map: 'chaudiere', titre: 'Baptême de vapeur', texte: 'Se faire soulever à 3 m du sol par un geyser et se reposer sans KO.', prix: 80,
    suivre(x, R) { const r = reception(x.v), vole = porte(x, R), h0 = R.W.ride(x.v); x.coupe = r.vide; x.image = (dt) => { if (vole()) r.max(x.v.p[1] - R.T.baseH(x.v.p[0]) - h0); return (x.p = Math.max(x.p, r.rend(dt) / 3)) >= 1; }; } },
  { id: 'chaudiere-2', map: 'chaudiere', titre: 'Entre deux souffles', texte: 'Traverser d\'affilée toutes les coulées des Pulsations sans toucher la lave.', prix: 200,
    suivre(x, R) { traverser(x, R.zone(/pulsation/, 0.42, 0.56), () => x.v.wet <= 0); } },
  { id: 'chaudiere-3', map: 'chaudiere', titre: 'Crêpe à la vapeur', texte: 'Enchaîner 2 tonneaux sur le souffle d\'un geyser et retomber sur ses roues.', prix: 160,
    suivre(x, R) { salto(x, R, 2); } },
  { id: 'chaudiere-4', map: 'chaudiere', traite: true, titre: 'Plus haut que le feu', texte: 'Dépasser le col de 400 m, sans KO ni refuge.', prix: 400,
    suivre(x, R) { atteindre(x, R.col + 400); } },
  /* ----- La Grande Horloge ----- */
  { id: 'horloge-1', map: 'horloge', titre: 'Entre le tic et le tac', texte: 'Traverser Les Balanciers sans se cogner à un seul pendule.', prix: 80,
    suivre(x, R) { const rate = traverser(x, R.zone(/balancier/, 0.24, 0.36)); x.ev = (k, e) => { if (k === 'choc' && e.sol?.kind === 'lentille') rate(); }; } },
  { id: 'horloge-2', map: 'horloge', titre: 'L\'aiguille sans la botte', texte: 'Traverser la section de L\'Aiguille en moins de 28 secondes, en roulant sur la grande aiguille.', prix: 200,
    suivre(x, R) { // le chronomètre part à l'entrée de la section
      const z = R.zone(/aiguille/, 0.74, 0.85), o = R.T.solids.find((q) => q.kind === 'aiguille' && q.s < R.col); let t0 = R.W.t, dessus = !o; traverser(x, z, () => R.W.t - t0 < 28);
      const f = x.image; x.image = () => { if (x.v.p[0] < z[0]) { t0 = R.W.t; dessus = !o; } else if (o && x.v.wheels.some((q) => q.on && q.sol === o)) dessus = true; return f() && dessus; };
    } },
  { id: 'horloge-3', map: 'horloge', titre: 'Le coucou prend son envol', texte: 'S\'envoler au grand ressort, franchir 30 m d\'un bond et se reposer sans KO.', prix: 160,
    suivre(x, R) { bond(x, 30, R.T.fields.some((f) => f.s0 < R.col) && (() => R.champ(x.v).x > 0)); } },
  { id: 'horloge-4', map: 'horloge', traite: true, titre: 'Ponctuel comme un Suisse', texte: 'Atteindre le col en moins de 3 min 45, sans KO ni refuge.', prix: 400,
    suivre(x, R) { atteindre(x, R.col, () => R.jeu.elapsed < 225); } },
  /* ----- cordée ----- */
  { id: 'cordee-1', coop: true, titre: 'Chacun sa plaque', texte: 'Ouvrir une porte à deux, chacun sur sa plaque.', prix: 80,
    suivre(x, R) { x.ev = (k, e) => k === 'declenche' && R.debout() && R.T.gates.some((g) => g.id === e.id); } },
  { id: 'cordee-2', coop: true, titre: 'Personne ne reste en bas', texte: 'Ramener un équipier KO en atteignant un bidon.', prix: 100,
    suivre(x, R) { x.ev = (k, e) => k === 'bidon' && R.W.coop && R.miens.includes(e.i) && !!R.cars[1 - e.i].ko; } },
  { id: 'cordee-3', coop: true, titre: 'Dépanneuse des cimes', texte: 'Tracter son équipier sur 300 m, corde tendue, toutes parties confondues.', prix: 160,
    suivre(x, R) { const avant = +save.defis[x.d.id] || 0; x.p = avant; x.image = () => (x.p = avant + R.miens.reduce((s, i) => s + R.cars[i].stat.tow, 0) / 300) >= 1; } },
  { id: 'cordee-4', coop: true, titre: 'La corde ou rien', texte: 'Gravir à deux une pente de 40 % ou plus, de bas en haut, sans décrocher la corde.', prix: 160,
    suivre(x, R) { // les deux étaient encordés au pied du mur et le sont encore en haut
      const M = R.murs(0.4, 12); let bas = null; x.coupe = () => { bas = null; };
      x.image = () => {
        if (!R.W.rope.on || !R.debout()) { bas = null; return false; } const p = R.cars.map((v) => v.p[0]); bas = bas ? bas.map((b, i) => Math.min(b, p[i])) : p;
        const s0 = Math.max(...bas), s = Math.min(...p); for (const [a, b] of M) if (a >= s0 && s > a) { x.p = Math.max(x.p, Math.min(1, (s - a) / (b - a))); if (s >= b) return true; } return false;
      };
    } },
  { id: 'cordee-5', coop: true, titre: 'Photo de famille', texte: 'Franchir le col à deux, à moins de 2 secondes d\'écart.', prix: 300,
    suivre(x, R) { // l'instant où chacun passe la ligne, en roulant (un secours au-delà du col ne compte pas)
      const av = R.cars.map((v) => v.p[0]), t = [null, null]; x.coupe = () => { t[0] = t[1] = null; R.cars.forEach((v, i) => { av[i] = v.p[0]; }); };
      x.image = () => { if (!R.debout()) return false; R.cars.forEach((v, i) => { const s = v.p[0]; if (s < R.col) t[i] = null; else if (av[i] < R.col && s - av[i] < 5) t[i] = R.W.t; av[i] = s; }); x.p = Math.max(x.p, Math.min(...av) / R.col * 0.98); return t[0] !== null && t[1] !== null && Math.abs(t[0] - t[1]) <= 2; };
    } },
  /* ----- partout (2,45 s : ce que le tableau de bord affiche « 2,5 s ») ----- */
  { id: 'partout-1', titre: 'Les vapeurs du fond', texte: 'Atteindre un bidon avec moins de 5 % de carburant.', prix: 80,
    suivre(x) { x.ev = (k, e) => { if (k !== 'bidon') return false; x.p = Math.max(x.p, Math.min(1, (0.3 - e.low) / 0.25)); return e.low < 0.05; }; } },
  { id: 'partout-2', titre: 'Roues avant en congé', texte: 'Tenir un cabré pendant 2,5 secondes.', prix: 120,
    suivre(x) { x.image = () => (x.p = Math.max(x.p, x.v.whT / 2.45)) >= 1; } },
  { id: 'partout-3', titre: 'Au-dessus de ses moyens', texte: 'Rester 2,5 secondes en l\'air et se reposer sans KO.', prix: 120,
    suivre(x) { const r = reception(x.v); x.coupe = r.vide; x.ev = (k, e) => { if (k === 'vol') r.max(e.t); }; x.image = (dt) => (x.p = Math.max(x.p, r.rend(dt) / 2.45)) >= 1; } },
  { id: 'partout-4', titre: 'Sens dessus dessous', texte: 'Réussir 3 tonneaux bien reçus dans la même partie.', prix: 180,
    suivre(x) { const r = reception(x.v); let n = 0; x.coupe = r.vide; x.ev = (k) => { if (k === 'tonneau') r.plus(1); }; x.image = (dt) => (x.p = (n += r.rend(dt)) / 3) >= 1; } },
  { id: 'partout-5', commun: true, titre: 'Mon premier quatre mille', texte: 'Cumuler 4 000 m de dénivelé positif, toutes parties confondues.', prix: 250,
    suivre(x, R) { // le calcul de Terrain.stats, au fil de l'eau, avec les seuls véhicules du joueur ; un trajet fait en secours ne compte pas
      const avant = +save.defis[x.d.id] || 0; let s = 12, d = 0, saut = false; x.p = avant; x.coupe = () => { saut = true; };
      x.image = () => { const m = Math.max(...R.miens.map((i) => R.cars[i].stat.max)); if (saut) { saut = false; while (s + 2 <= m) s += 2; } for (; s + 2 <= m; s += 2) d += Math.max(0, R.T.baseH(s + 2) - R.T.baseH(s)); return (x.p = avant + d / 4000) >= 1; };
    } },
];
for (const d of FICHES) { d.titre = typo(d.titre); d.texte = typo(d.texte); }

/* ---------- moteur ---------- */
export class Defis {
  constructor(jeu) {
    this.jeu = jeu; this.abonnes = []; this.R = null; jeu.on('state', (s) => this.etat(s)); jeu.on('frame', () => { if (jeu.state === 'course') this.image(); }); jeu.on('event', (e) => this.evenement(e)); jeu.on('fin', () => { this.image(); this.noter(); });
  }
  /** Défis d'un col + cordée + partout (tous les défis sans argument). */
  list(mapId) { return FICHES.filter((d) => !mapId || !d.map || d.map === mapId).map((d) => ({ id: d.id, titre: d.titre, texte: d.texte, prix: d.prix, fait: this.fait(d), progres: this.progres(d), coop: !!d.coop, groupe: d.map ? 'col' : d.coop ? 'cordee' : 'partout' })); }
  /** fn({id, titre, prix}) à chaque réussite. Renvoie de quoi se désabonner. */
  on(fn) { this.abonnes.push(fn); return () => { this.abonnes = this.abonnes.filter((f) => f !== fn); }; }
  total() { return { faits: FICHES.filter((d) => this.fait(d)).length, n: FICHES.length }; }
  fait(d) { return save.defis[d.id] === true; }
  progres(d) { if (this.fait(d)) return 1; let p = +save.defis[d.id] || 0; for (const x of this.R?.suivis || []) if (x.d === d) p = Math.max(p, x.p); return Math.min(0.99, Math.max(0, p)); }

  etat(s) {
    const G = this.jeu, R = this.R; if (G.demo || s === 'menu') this.fermer(); // démo, fond de titre, retour au menu
    else if (R?.W !== G.world) { this.fermer(); this.ouvrir(); } // prepare ou restart : tout repart de zéro
    else if (G.refuges > R.refuges) { R.refuges = G.refuges; this.rompre(); }
  }
  ouvrir() {
    const R = this.R = new Partie(this.jeu), duo = R.cars.length > 1, dubas = R.cars.every((v) => v.p[0] < 40); for (const d of FICHES) {
      if (this.fait(d) || (d.map && d.map !== R.map) || (d.coop && !duo) || (d.traite && !dubas) || !R.miens.length) continue;
      for (const i of d.coop || d.commun ? [-1] : R.miens) { const x = { d, i, v: R.cars[i], p: 0, image: null, ev: null, coupe: null, mort: false }; R.suivis.push(x); this.essai(x, () => d.suivre(x, R)); }
    }
  }
  fermer() { if (!this.R) return; this.noter(); this.R = null; }
  image() { const R = this.R; if (!R || this.jeu.world !== R.W) return; const dt = R.W.t - R.t; R.t = R.W.t; if (dt > 0) for (const x of R.suivis) if (x.image && !x.v?.ko) this.essai(x, x.image, dt); }
  evenement(e) {
    const R = this.R; if (!R || this.jeu.world !== R.W || this.jeu.state !== 'course') return;
    for (const x of R.suivis) if (x.ev && (x.i < 0 || e.i < 0 || x.i === e.i)) this.essai(x, x.ev, e.type, e); if (e.type === 'ko' || e.type === 'secours') this.rompre(e.i);
  }
  /** Continuité rompue pour le joueur i (tous si absent). */
  rompre(i) { for (const x of this.R.suivis) if (i === undefined || x.i < 0 || x.i === i) { if (x.coupe) x.coupe(); if (x.d.traite) x.mort = true; } }
  /** Un défi en panne ne doit jamais arrêter la partie. */
  essai(x, f, a, b) { if (x.mort) return; let ok = false; try { ok = f(a, b) === true; } catch (err) { x.mort = true; console.warn('Défi hors service :', x.d.id, err); } if (ok) this.reussir(x.d); }
  reussir(d) {
    if (this.fait(d)) return; save.defis[d.id] = true; save.edel += d.prix; persist(); for (const x of this.R.suivis) if (x.d === d) x.mort = true;
    for (const f of [...this.abonnes]) f({ id: d.id, titre: d.titre, prix: d.prix });
  }
  /** Garde le meilleur progrès de la partie. */
  noter() { if (!this.R) return; for (const { d, p } of this.R.suivis) if (!this.fait(d) && p > (+save.defis[d.id] || 0)) save.defis[d.id] = Math.round(Math.min(p, 1) * 1e4) / 1e4; persist(); }
}
