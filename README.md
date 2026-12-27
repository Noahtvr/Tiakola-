# Au bout du fil

Un jeu à deux, sur le même écran. Chacun dirige une grue en papier ; un fil rouge les relie.
À vous deux, attrapez mille petites grues, et vous aurez droit à un vœu.

Chacun préfère son téléphone ? L'autre jeu de ce dépôt se joue sur deux : [**Il reste une vis**](il-reste-une-vis/).

![Deux grues en origami, une blanche et une rouge, tendent un fil rouge couvert de petites grues violettes sur un tissu indigo à moitié brodé.](docs/apercu.jpg)

## Jouer

Ouvrez `index.html` dans un navigateur. Rien à installer.

| | Grue blanche | Grue rouge |
|---|---|---|
| Téléphone ou tablette | un doigt sur la moitié gauche | un doigt sur la moitié droite |
| Clavier | Z Q S D | flèches |

Au clavier, c'est la place des touches qui compte : sur un clavier QWERTY, Z Q S D devient W A S D.
Échap met en pause.

- **Le fil** attrape les petites grues et essuie la pluie. Chaque prise brode un morceau du tissu.
- **Vos grues** chassent les ciseaux d'un coup d'aile, mais le papier craint l'eau.
- **Papier trempé ou fil coupé ?** Rejoignez-vous.

Il y a six motifs par nuit. Entre deux motifs, le jeu vous pose une question, et chacun répond à son tour.
Une nuit rapporte 200 grues : le vœu arrive à la fin de la cinquième. La partie se sauvegarde toute seule.

Pour jouer sur un téléphone, il faut une adresse web. Sur GitHub : *Settings → Pages*, puis choisissez la branche à publier.

## Changer les questions

Elles sont dans [`js/textes.js`](js/textes.js), cinq par motif, une par nuit. Réécrivez celles que vous voulez, puis rechargez la page.

## Dans le code

Du HTML, du CSS et du JavaScript, sans dépendance ni étape de construction. Seule la police vient d'internet ;
sans connexion, le jeu prend une police du système.

| Fichier | Rôle |
|---|---|
| `js/regles.js` | le fil, les grues, les dangers, la difficulté |
| `js/broderie.js` | les six motifs, point par point |
| `js/titre.js` | le titre écrit d'un seul fil, qui se défait pour lancer la partie |
| `js/manettes.js` | qui conduit quelle grue |
| `js/conseils.js` | les explications, données au bon moment |
| `js/carnet.js` | la progression et sa sauvegarde |
| `js/textes.js` | les questions et les noms des motifs |
| `js/dessin.js`, `js/scene.js` | tout ce qui se voit |
| `js/son.js` | tout ce qui s'entend, fabriqué à la volée |
| `js/jeu.js` | l'enchaînement des écrans |

Les règles se testent sans navigateur : `npm test` (Node 20 ou plus récent).
