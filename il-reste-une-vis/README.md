# Il reste une vis

Un jeu à deux, chacun sur son téléphone. Posez-les côte à côte : ils forment une seule pièce, et un teckel passe de l'un à l'autre.
Vous y montez des meubles en kit. Chacun a la notice de l'autre : il faut se parler.

![Deux téléphones côte à côte, un mur rose et un mur bleu. Un teckel très long passe d'un écran à l'autre, debout sur une pile de cinq cartons : BANKÅL, ÉTINLÅ, ÅLENVER, KOINSSÉ et KIGRINSS.](docs/apercu.jpg)

## Relier les deux téléphones

| Où | Comment |
|---|---|
| **Sur claude.ai** | Ouvrez la page du jeu sur les deux téléphones, connectés à Claude. Le même compte convient. |
| **Chez vous, sans compte** | Sur un ordinateur, lancez `node il-reste-une-vis/serveur.mjs`, puis ouvrez l'adresse affichée sur les deux téléphones, branchés au même Wi-Fi. |
| **Sans liaison** | Touchez « Jouer avec un numéro » et tapez le même numéro des deux côtés. Les téléphones ne se voient pas, mais chacun a la notice de l'autre. |

Ensuite, posez-les côte à côte et caressez le chien des deux côtés. Un petit et un grand téléphone vont très bien ensemble : le dessin se règle sur le plus petit.

La page ne peut pas garder l'écran allumé. Avant de jouer, réglez le verrouillage automatique des téléphones sur quelques minutes. Si l'un d'eux se verrouille quand même, la partie se met en pause des deux côtés, puis reprend où vous en étiez.

## Monter un meuble

| Étape | Ce qu'il faut faire |
|---|---|
| La couleur | choisir en secret celle de sa moitié |
| Les pieds, la quincaille, les fils | décrire à l'autre ce que montre sa notice, avant que la colle ne sèche |
| Les outils | se les lancer d'un téléphone à l'autre et les raccrocher au bon endroit |
| Les vis | l'un tient la planche droite, l'autre tourne |
| Qui de nous deux ? | répondre en secret, et tomber d'accord |
| La traversée | porter la planche à deux ; un seul voit venir les obstacles |
| Le grand moment | tirer le drap ensemble |

Il y a cinq meubles, de quatre à dix minutes chacun. Une faute laisse une vis de côté, un accord en retrouve une, et il en reste toujours au moins une.
Sans liaison, les étapes où l'on se passe quelque chose d'un écran à l'autre sont sautées.

Les meubles montés restent dans votre pièce. Si la liaison coupe, le jeu attend et reprend où vous en étiez.

## Changer les questions

Elles sont dans [`js/textes.js`](js/textes.js), neuf par meuble. Mettez la même version sur les deux téléphones.

## Dans le code

Du HTML, du CSS et du JavaScript, sans dépendance ni étape de construction.

| Fichier | Rôle |
|---|---|
| `js/regles.js` | les recettes de montage, les épreuves tirées au sort, le compte des vis |
| `js/liaison.js` | ce que chaque téléphone dit de lui, et ce qu'il croit de l'autre |
| `js/salon.js` | la capacité `room` de claude.ai, branchée sur la liaison |
| `js/gestes.js` | tenir, visser, lancer, porter : les calculs |
| `js/epreuves.js` | les étapes, à l'écran |
| `js/jeu.js` | l'enchaînement des écrans |
| `js/traits.js`, `js/chien.js`, `js/meubles.js`, `js/piece.js` | tout ce qui se dessine |
| `js/son.js` | tout ce qui s'entend, fabriqué à la volée |
| `js/carnet.js` | les meubles montés et leur sauvegarde |
| `js/textes.js` | les questions et les explications |
| `serveur.mjs` | le jeu à la maison : il sert la page et relie les téléphones |

Aucun téléphone ne commande l'autre. Chacun publie où il en est, et l'écran s'en déduit : un message perdu ou une page rechargée ne bloquent rien.

Les tests tournent sans navigateur : `npm test` à la racine du dépôt (Node 20 ou plus récent).
