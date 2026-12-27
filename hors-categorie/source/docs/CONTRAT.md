# Hors Catégorie — contrat commun

Jeu de grimpe mécanique 3D dans le navigateur (three.js, modules ES, sans build). Solo ou « cordée » à deux, avec vraies collisions et corde.
**Œuvre originale** : noms, véhicules, pilotes, cols, visuels et musique sont inventés. N'imite aucun jeu, personnage, marque ou logo existant, et n'en cite aucun.

Direction artistique : **affiche de voyage alpine des années 30, en 3D**. Aplats francs, 3 tons d'ombre nets, grandes formes lisibles, ombres colorées (jamais grises), silhouettes fortes, peu de petits détails. Pas de texture photo, pas de noir pur, pas de dégradé sale.

## Règles de travail
- Tu écris **uniquement ton ou tes fichiers** (dits dans ta mission). Ne modifie pas `src/core`, `src/render`, `src/game.js`, `tools/` ni les fichiers des autres : signale un manque ou un bug dans ton rapport final.
- Textes visibles en **français correct, accents compris**. Code court, lisible, sans dépendance nouvelle. Pas de `Math.random`, `Date`, ni variable globale mutable dans ce qui touche la physique : tout est fonction de `(t, w)`. Le bot simule le futur, et deux navigateurs doivent voir la même chose.
- Machine : 2 cœurs, pas de GPU, un seul Chrome à la fois (verrou automatique, donc attente possible). **Simule beaucoup (node, rapide), capture peu** (planche de 3-4 vues par appel, 6 à 10 captures au total). Lance `tools/q.sh` devant les commandes de capture. Ne tue aucun processus que tu n'as pas lancé.
- Lis ce contrat, puis seulement les fichiers utiles. Exemples minimaux : `tools/proto.js`.
- Rapport final : 10 lignes max, faits et chiffres (résultats des outils), ce qui reste fragile.

## Repères et unités
Mètres, secondes, radians. Piste **déroulée** : `s` = avancée, `y` = altitude, `l` = latéral (`l<0` côté montagne/gauche, `l>0` côté vallée/caméra). La physique vit dans cet espace droit ; le rendu l'enroule selon les virages. Repère local d'un véhicule ou d'un objet : x avant, y haut, z droite (= +l). Caméra : derrière à droite, côté vallée, en 3/4.
Vitesses usuelles 10-20 m/s, gravité 11. Départ en `s=12`, les 24 premiers mètres sont plats et déjà posés.

---
## A. Une map — `src/maps/<id>.js` (export default)
```js
export default {
  id, name, cat: '2e catégorie', alt: 1240,          // altitude affichée au départ
  devise: 'phrase courte', piege: 'le danger propre à ce col, une phrase', conseils: ['3 conseils utiles'],
  g: 11, terrain: { seed: 7, W: 5.25, mu: 1, roll: 0.012, edgeFns: {} },     // W = demi-largeur
  pal: {…}, ui: { fond:'#', encre:'#', accent:'#' },  // ui = 3 couleurs pour l'affiche du menu (fond et encre bien contrastés)
  far: {…}|null, weather: {…}, phares: {…}, vue: { s, l, yaw, h, d, up, look },  // vue = plan large du menu, avec la route qui monte
  musique: { bpm, gamme: 'dorien', base: 'D', humeur: '…' }, sons: [ {…} ],
  build(t) {…},                    // le parcours jusqu'au col, finir par t.summit() puis ≥ 60 m plats
  endless(t, k, r) {…},            // zone hors catégorie : ajoute 350-500 m, difficulté croissante avec k=1,2,3… ; r() = hasard déterministe
  start(w) {…},                    // facultatif
  looks: { kind(kit, solide, pal) { return Object3D } },
  scene(ctx) {…},                  // visuels globaux (mer, lave, lumières)
  decorate(ctx, s0, s1, k) {…},    // décor d'un tronçon (appelé pour chaque morceau)
  shader: { color: 'GLSL facultatif' },   // injecté dans le sol, modifie `c` (vec3) ; dispo : q.x=s, q.y=l, d=distance au bord, N=normale, vWY=altitude, n1,n2,n3=bruits, uT=temps, vno(vec2)
};
```
### Tracer (tout est chaînable, le curseur `t.s` avance avec go/flat/step)
`t.go(len, pct, {ease=8})` pente en % · `t.flat(len)` · `t.step(h)` marche franche · `t.bend(deg, len)` virage (cumul entre −55° et +55° ; rayon ≥ 70 m ; en l'air on part tout droit, donc un saut en courbe déporte) · `t.width(W)` · `t.edges(gauche, droite)` parmi `mont` (talus doux), `paroi` (falaise montante), `vide` (à-pic mortel), `talus` (bourrelet qui retient), `plat`, `rail` (glissière solide), ou un type perso de `terrain.edgeFns` : `(d, s, l) => Δh`.
Relief ajouté sans avancer (départ = curseur, ou `{s}`) : `hump(len,h)`, `bumps(len,{amp,wave})`, `moguls(len,{amp,ws,wl})`, `rough(len,{amp,scale})`, `ramp(len,h,{l0,l1})` tremplin, `gap(len,{depth,wide})` trou, `cross(len,pct)` dévers, `lane(len,h,{l0,l1})` couloir haut/bas, `add(s0,s1,(s,l,u)=>Δh,{wide})`. Appelle-les **avant** le `go/flat` qui couvre leur longueur.
### Contenu
**Pose les objets APRÈS avoir tracé leur abscisse** (`dy`, `trigger`, `gate` lisent l'altitude du profil déjà tracé) ; garde les abscisses dans des variables (`const a = t.s; t.go(…); t.solid({ s: a + 12, … })`).
- `t.spot(s, l)` : emplacement de bidon **possible**, tous les 35-60 m, sur un endroit atteignable et pas trop raide. Le calibrage choisit lesquels servent et les espace de plus en plus. N'en crée jamais toi-même.
- `t.edel(s0, s1, n, {l, l2, arc, v})` : edelweiss (monnaie). Guide la trajectoire, récompense le risque. 60 à 120 par map.
- `t.surface(s0, s1, {mu, roll, push, l0, l1, paint:'a'|'b'|'c', name, dust})` : glace mu 0.25-0.45, sable roll 0.08-0.2, tapis `push` m/s.
- `t.solid({type:'box',hx,hy,hz | type:'ball',r | type:'log',r,hz, s,l, dy|y, pitch,yaw,roll, mu, kind, range:[a,b], move:(t,o,w)=>{o.s,o.y,o.l,o.pitch,o.yaw,o.roll,o.off,o.spin}, crush})`. `dy` = hauteur du centre au-dessus du profil. `range` **obligatoire** si l'objet se déplace de plus de 5 m. `crush:true` = écrase (presse). `kind` choisit le look ; `'invisible'` = pas de visuel.
- `t.trigger({id, s0,s1,l0,l1,y0,y1, hold})` puis `w.since(id)` (secondes écoulées, −1 si pas parti) dans `move`.
- `t.gate(s)` : porte à deux. En cordée, deux plaques à presser ensemble (gauche et droite) ; en solo une seule. Une par map, bien placée, sur 25 m plats. Look : kinds `porte` ; dessine aussi les plaques dans `decorate` (`ctx.terrain.gates` → `{id,s,plate,len,W}`).
- `t.hazard({kind, s0, s1, depth:(t,s,y,l,w)=>profondeur, ko:secondes|null, drag, buoy, why})` : eau, lave, avalanche… `s0/s1` peuvent être des fonctions `(t,w)`. why ∈ noye | brule | avalanche | ecrase.
- `t.field({s0,s1,f:(t,s,y,l,out,w)=>{out.x,out.y,out.z}})` : vent, geyser (accélération m/s²).
- `t.mark('nom')` : repère de section. `w.t` = temps, `w.fired`, `w.terrain.height(s,l)`.
```js
// planche qui lâche 0,5 s après le passage
const id = 'pl' + i; t.trigger({ id, s0: s - 1, s1: s + 1, y0: -1, y1: 4 });
t.solid({ kind: 'planche', s, dy: -0.15, hx: 1.2, hy: 0.15, hz: 4.6, move: (T, o, w) => { const u = w.since(id) - 0.5; if (u > 0) { o.y -= 6 * u * u; o.pitch = u * 0.9; if (u > 2.5) o.off = true; } } });
// tronc qui dévale en boucle
t.solid({ type: 'log', kind: 'tronc', r: 0.6, hz: 2.2, s: 300, l: 0, range: [220, 305], move: (T, o, w) => { const u = (T + 2) % 9; o.s = 300 - 9 * u; if (o.s < 222) { o.off = true; return; } o.y = w.terrain.height(o.s, o.l) + 0.6; o.spin = 9 * u / 0.6; } });
```
### Décor (`ctx`)
`ctx.put(sculpt, {s0,s1,n, side:-1|1|0, d:[min,max] m au-delà du bord, scale:[a,b], sink, slopeMax, yaw, seed, cast, tilt, where:(s,l,y,ny)=>bool})` semis instancié · `ctx.one(objet, s, l, {dy,yaw,y,scale})` pièce unique · `ctx.sheet({y, c1,c2,c3, scale, speed, amt})` nappe infinie (mer, lave) · `ctx.toWorld(s,l,y)` → `{x,y,z,h}` (tourner de `-h`) · `ctx.onFrame((t,dt,{s,cam})=>{})` · `ctx.fx.puff(s,y,l,{n,color,size,up,spread,life,grav})` · `ctx.scene`, `ctx.THREE`, `ctx.kit`, `ctx.P` (palette).
Côté vallée (`l>0`, entre caméra et piste) : rien de plus haut que 1 m à moins de 25 m du bord, sinon ça cache le jeu. Budget : ≤ 90 appels de dessin et ≤ 180 k triangles à l'écran, semis ≤ 900 instances visibles, géométries d'arbre ≤ 120 triangles.
Lointain `far: {base, amp, freq, seed, near, fn:(x,z,dz,{ry,ridged,fbm,noise2,smooth,lerp,clamp})=>y}` (relief 3D statique ; `dz` = écart à la route). Laisse du ciel : l'horizon doit occuper 25-40 % de l'image.
Palette `pal` : voir `PAL` dans `src/render/stage.js` (sky[haut,milieu,horizon], cloud, cloudAmt, sun, halo, sunAz, sunEl, sunSize, stars, aurora, fog, fogD, shade = teinte des ombres, light, ground, ground2, rock, rock2, rockAt, track, track2, edge, ruts, a, b, c, far, far2, cap, capAt, snow, snowY, pole, pole2, dust).
Météo : `{n,color,size,fall,sway,wind:[x,z],square}`. Phares (nuit) : `{color,power,dist,angle}`.
`sons: [{name, type:'boucle'|'coup', s, l, range, when:(t,w)=>0..1}]` ; boucle : vent, eau, lave, convoyeur, glace, foret ; coup (front montant de when) : presse, geyser, bois, roche, craquement, vague, alarme, cloche.
### Exigences de jeu
1. **2 000 à 2 600 m** jusqu'au col, D+ élevé, profil **propre à ta map** (pas une rampe uniforme) : 6 à 8 sections nommées, chacune avec une idée claire, qui montent en intensité. Le danger propre à la map apparaît tôt sous forme simple, puis se combine.
2. Vrai défi : pentes 30-60 % qui demandent de l'élan, passages où trop de gaz fait basculer, sauts dosés, choix de couloir gauche/droite (sûr et lent contre risqué et payant), timing. Toujours lisible : ce qui tue se voit au moins 1,5 s avant.
3. **Faisable** par les 3 châssis témoins `proto`, `lent` (lourd, 15 m/s max), `cabri` (3 roues, bascule facilement). Gabarit garanti des véhicules : ≤ 2,4 m de large, ≤ 4,4 m de long, ≤ 2,7 m de haut ; démarre dans 45 %, franchit 60 % × 25 m lancé à 14 m/s, monte une marche de 35 cm, 14 % sur mu 0,35. Pas de trou à plus de 7 m sans tremplin, plafond ≥ 3,3 m.
4. Un passage où être **deux** change tout (porte, traction, poussée, contrepoids), sans bloquer le solo.
5. **Relief varié, pas une montée continue** : 20 à 30 % du parcours en vraie descente (5-6 descentes de 25-90 m, −8 à −35 %, chacune avec une fonction : élan avant un mur, saut, slalom, freinage), au moins 5 suites de petites collines (hauteur 1,5-5 m, période 18-45 m) où l'on décolle si l'on va trop vite. Même rythme dans `endless()`. Longueur jusqu'au col : 2 400 à 3 000 m, D+ 400-650 m. Contrôle : `node tools/relief.mjs <id>`.
6. **À deux** : la vue se coupe en deux quand les joueurs s'éloignent ; aucun danger ne doit dépendre de « qui est devant », et un joueur qui traîne ne doit pas être condamné par le passage du premier (déclencheurs réarmables ou plates-formes qui reviennent).
### Tester
- `node tools/carte.mjs <id>` : relief, profil ASCII, bot sur les 3 témoins (cible : `ko:null`, arrivé). `--sans-fuel` ignore le carburant (utile tant que les bidons ne sont pas calibrés), `--far` teste la zone hors catégorie, `--rigs lent`, `--s0 600 --s1 900` pour une section. Un KO isolé du bot peut être de la malchance : relance avec `--plans 22`. Bloqué deux fois au même endroit = à corriger.
- `node tools/sim.mjs <id> proto --log --from 600 --to 900` : télémétrie.
- `tools/q.sh node tools/shot.mjs map <id> --s 120,480,900,1500 [--cars proto,proto] [--mode trois|profil|chasse] [--t 3] [--fire id1]` → `tools/out/map-<id>.png` (à lire avec Read).

---
## B. Un véhicule — `src/vehicles/<id>.js` (export default)
```js
export default {
  id, name, pilote: { nom, espece }, devise: 'phrase courte',
  notes: { puissance: 3, adherence: 4, stabilite: 3, autonomie: 3 },         // 1-5, pour le garage
  colors: [{ name, main:'#', accent:'#' }, …×4],                               // 4 robes bien distinctes
  son: { cyl: 4, bas: 42, haut: 190, rauque: 0.4, sifflet: 0 },                // moteur synthétisé : Hz au ralenti et à fond
  spec: { mass, size:[L,H,P] (inertie), inertia:1, engine:{F (N), P (W), vmax, rev, brake}, drag, susp:{freq,damp,travel}, steer:{lat,max}, align:{k,c,kAir,cAir}, air:{up,down,damp,max}, tank, burn, headV,
    wheels:[{ pos:[x,y,z], r, w, drive, brake, mu, steer:0|1, freq, damp, travel }],   // pos = moyeu à l'équilibre, origine = centre de masse
    spheres:[{c:[x,y,z], r}], boxes:[{c, h:[demi-tailles]}], head:{c, r}, hitch:{front:[], rear:[]} },
  ability: { name, desc, time, cooldown, can(v,W), start(v,W), tick(v,W,dt), end(v,W), always(v,W,dt) },
  build(kit, look) { … return { body: Object3D, wheels: [Object3D, … même ordre que spec.wheels], anim(v, dt, t, actor) {} }; },
};
```
- `spheres` = contact avec le décor (châssis, 5-9 boules, gardent 15-25 cm de garde au sol) ; `boxes` = pour les collisions avec l'autre véhicule ; `head` = tête du pilote : la cogner = KO, donc plutôt haute et exposée, mais protégée si le véhicule a un arceau.
- `drive` = part de couple (0 = roue libre). `F` = poussée max, `P` limite la poussée à haute vitesse. Bascule en arrière si F·h/m dépasse l'appui arrière : joue avec la hauteur du centre de masse (= hauteur des roues sous l'origine), l'empattement et `air`.
- Atout : l'état va dans `v.abData` (copié par le bot) ou les champs prévus : `v.boost` (×moteur, remis à 1 à chaque pas), `v.grip` (×adhérence, idem), `v.lift` (m de suspension en plus), `v.v`, `v.w`, `v.imp(jx,jy,jz, rx,ry,rz)`. `v.ground` = roues au sol, `v.airT`, `v.pitch`, `v.speed`, `W.g`, `W.t`.
- `look.main`, `look.accent` = robe choisie. Les nœuds de `wheels` sont placés, tournés (rotation z) et braqués par le moteur ; tout le reste (pilote, bras, écharpe, compression visible) s'anime dans `anim` avec `v.wheels[i].comp - v.wheels[i].sag` (débattement), `v.thr`, `v.input`, `v.ko`, `v.airT`, `v.abOn`. `actor` peut être null.
- Modelage : `kit.sculpt()` (voir `src/render/kit.js`) : `box, plate (profil latéral extrudé, la forme reine), cyl, cone, ball, lathe, torus, tube, at(pos,rot,fn), both(côté=>…)`, puis `.mesh()`. Une carrosserie = un seul `.mesh()`. ≤ 5 000 triangles roues comprises, ≤ 14 appels de dessin. Silhouette reconnaissable en ombre chinoise à 60 px, 2-3 couleurs franches, proportions un peu caricaturales, pilote animalier expressif visible (tête ≥ 45 cm) avec 1-2 accessoires.
### Tester
- `node tools/bench.mjs <id>` : toutes les lignes `ok`. C'est ta garantie que les maps sont faisables.
- `node tools/sim.mjs proto <id>` puis, si elles sont prêtes, les vraies maps.
- `tools/q.sh node tools/shot.mjs car <id> --yaw 35,90,145,270 [--hit] [--input '{"gas":1}'] [--t 1]` (`--hit` montre boîtes vertes et sphères roses), et en situation : `tools/q.sh node tools/shot.mjs map proto --s 60 --cars <id>,<id>`.

---
## C. Modules transverses
- **Jeu** (`src/game.js`) : `game.prepare({map, players:[{car,color,kind:'local'|'ia'|'net'}], mode:'solo'|'duo'|'ia'|'net', me, demo:false|'pose'|'bot'})`, `go()`, `pause()`, `restart()`, `refuge()`/`refugeCost()`, `quit()`, `set(i, 'gas'|'brake'|'steer'|'ability'|'rope', valeur)`, `hud()`, `state` = menu|pret|course|pause|fin, `on('state'|'event'|'fin'|'frame', fn)`. Événements : `{type, i (joueur), v, …}` avec type = choc(vi) contact(vi) corde(on,casse,loin) declenche(id) sec atout tonneau(dir) vol(t) cabre(t) ko(why) edel bidon(low = fuel avant) col secours. `game.world`, `game.cars`, `game.course.t` (terrain), `game.course.map`, `game.view`.
- **Sauvegarde** (`src/save.js`) : `save` (edel, up, best, defis, stats, opt, last), `persist()`, `levels(car)`, `price(niv)`, `buy(car, clé)`, `UPGRADES`.
- **Catalogue** : `mapList`, `carList`, `maps`, `cars` (`src/catalogue.js`). `slopeColor(pct)` et `SLOPES` (`src/render/show.js`) = échelle de couleurs des pentes, commune au HUD et aux bornes.
- **Son** (`src/audio/son.js`) : `new Son(game)`, `unlock()` (1er geste), `volume({son, musique})` 0-1, `menu(mapId|null)` musique du menu, `ui('clic'|'survol'|'valide'|'refus'|'achat')`. Se branche seul sur les événements du jeu.
- **En ligne** (`src/net/coop.js`) : `new Net(game)`, `await available()` → bool, `await host()` → code à 4 lettres, `await join(code)` → bool, `leave()`, `choose({car, color, map})`, `ready(bool)`, `on(fn)` (à chaque changement), `state` = off|attente|salon|course|perdu, `code`, `isHost`, `me` (0 = hôte, 1 = invité), `mate` = `{car, color, ready, ping}` ou null, `pick` = `{map}`, `start()` (hôte, quand les deux sont prêts), `step(dt)` appelé avant chaque pas physique pendant la course.
- **Défis** (`src/defis/defis.js`) : `new Defis(game)`, `list(mapId)` → `[{id, titre, texte, prix, fait, progres 0-1, coop}]`, `on(fn)` à chaque réussite `({id,titre,prix})`, `total()` → `{faits, n}`.
- **Interface** (`src/ui/ui.js`, `src/ui/ui.css`, `index.html`) : `new UI({game, son, net, defis})`, `start()`.
Page complète : `tools/q.sh node tools/play.mjs "/index.html" --at 3 [--w 390 --h 780 --touch] [--eval "js"] [--out nom]` ; `window.hc = {game, son, net, defis, ui}`. Partie sans interface : `/tools/play.html?map=meleze&cars=choucas,marmotte&auto=1&from=400` (`window.game`).
