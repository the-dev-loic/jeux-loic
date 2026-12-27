# Hors Catégorie

Jeu de grimpe mécanique en 3D, dans le navigateur. Huit cols, neuf véhicules à personnaliser (peinture, enjoliveurs, accessoires), seul ou encordés à deux.

## Jouer

Double-clique sur **`index.html`** (Chrome, Edge, Firefox ou Safari récents). Rien à installer, aucune connexion requise.

Trois façons de jouer en cordée, avec de vraies collisions et une corde pour se tracter :

- **avec l'IA** : elle t'attend, et te secourt si tu es KO ;
- **à deux sur le même clavier** (ou deux manettes) ;
- **en ligne, chacun sur son appareil** : dans ce dossier, lance `node serveur.mjs` (Node 18 ou plus), puis ouvrez tous les deux l'adresse affichée. L'un crée un code, l'autre le tape. Sur le même wifi, un téléphone peut rejoindre un ordinateur. À distance, héberge ce dossier sur un serveur Node.

## Commandes

| | Joueur 1 | Joueur 2 |
|---|---|---|
| Gaz, frein | Z S (W S en QWERTY) | ↑ ↓ |
| Direction | Q D (A D en QWERTY) | ← → |
| Atout du véhicule | Espace | Maj droite |
| Corde | E | Entrée |

En solo, les deux jeux de touches fonctionnent. Échap : pause. C : caméra. R : recommencer. Manettes et écran tactile pris en charge.

À savoir : en l'air, le gaz relève le nez et le frein le baisse. Gaz et frein ensemble servent de frein à main ; en cordée, ils treuillent l'équipier qui est derrière.

## Sur téléphone, sans connexion

`hors-categorie-telephone.html` contient tout le jeu en un seul fichier. Android : copie-le sur le téléphone et ouvre-le avec Chrome. Solo et avec l'IA, commandes tactiles.

## Musique

Trois bandes-son au choix dans les réglages (menu ou pause) : Hardstyle, Hard techno ou Gabber. En techno et en gabber, les basses se coupent quand tu décolles et retombent avec toi.

## Carburant et difficulté

Les bidons s'espacent de plus en plus. Un bot a parcouru chaque col avec chaque véhicule pour vérifier que c'est faisable avec le carburant réel (`npm run preuve` refait le test). Après le col commence la zone hors catégorie, sans fin et de plus en plus dure.

## Modifier le jeu

- `source/` : tout le code, en modules, sans construction obligatoire. `node serveur.mjs source` sert cette version.
- `npm install` puis `npm run construire` refait `index.html`, `jeu.js` et `jeu.css`.
- Ajouter un col ou un véhicule : `source/docs/CREER.md`. Après avoir touché à une map ou à un véhicule, `npm run calibrer` replace les bidons.
- `npm run essais-reseau` et `npm run essais-defis` : tests.

Licences des éléments tiers (three.js, polices Staatliches et Barlow Condensed) : `licences.txt`.
