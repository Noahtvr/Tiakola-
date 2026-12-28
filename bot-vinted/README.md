# Bot Vinted

Il surveille tes recherches Vinted, apprend ce que les articles valent d'habitude, et te prévient quand une annonce passe
nettement en dessous. Les alertes s'affichent dans le terminal et, si tu veux, arrivent sur Discord ou Telegram.

```
−58 % · Veste Barbour Bedale
    52,20 € au lieu de 124 € environ (protection comprise, hors livraison)
    Barbour · M · Très bon état
    « Portée deux hivers, aucun défaut. Le zip fonctionne parfaitement. »
    Moins chère que 92 des 95 annonces de même catégorie, marque et état. Recherche « Veste Barbour ».
    https://www.vinted.fr/items/…
```

## Le lancer

1. Installe [Node.js](https://nodejs.org), la version marquée LTS (n'importe laquelle depuis la 20.12 convient).
2. Ouvre un terminal dans ce dossier. Sous Windows 11 : clic droit dans le dossier, « Ouvrir dans le Terminal ». Sous
   Windows 10 : Maj + clic droit, « Ouvrir la fenêtre PowerShell ici ». Sur Mac : ouvre Terminal, tape `cd ` avec
   l'espace, glisse le dossier dans la fenêtre, puis Entrée.
3. Tape `node bot.js`, puis Entrée. Il n'y a rien d'autre à installer.

Le premier passage dure quelques minutes : le bot lit jusqu'à 480 annonces par recherche pour apprendre les prix, puis
signale les meilleures affaires du moment. Ensuite il repasse toutes les 3 minutes et signale les nouvelles affaires.
Il tourne tant que la fenêtre reste ouverte et l'ordinateur allumé. `Ctrl+C` l'arrête. Il reprend où il en était quand tu
le relances.

## Choisir ce qu'il surveille

Tout est dans [`reglages.js`](reglages.js), à ouvrir avec un éditeur de texte. Les cinq recherches livrées sont des
exemples : fais les tiennes sur vinted.fr avec tes filtres (catégorie, marque, taille, état, prix maximum), puis colle
l'adresse de la page.

```js
{ nom: "Jean 501 en 32", lien: "https://www.vinted.fr/catalog?search_text=levis%20501&size_ids[]=…" },
```

Une recherche précise donne de meilleures alertes. « Nike » mélange des chaussettes et des baskets de collection ;
« Nike Pegasus 41 » se juge bien. Avec un prix maximum, le bot lit quand même toutes les annonces pour connaître les vrais
prix, et ne signale que celles qui entrent dans ton budget. Trop d'alertes ? Augmente `remise` ou `gain`. Pas assez ?
Baisse-les.

## Recevoir les alertes sur son téléphone

Le premier lancement crée un fichier `alertes.env`. Remplis Discord, Telegram ou les deux, puis relance : le bot t'envoie
un bonjour pour confirmer que ça marche.

- **Discord.** Sur un serveur à toi : réglages d'un salon, Intégrations, Webhooks, Nouveau webhook, Copier l'URL. Colle-la
  après `DISCORD_WEBHOOK=`.
- **Telegram.** Écris à [@BotFather](https://t.me/BotFather), envoie `/newbot`, et colle le jeton qu'il te donne après
  `TELEGRAM_JETON=`. Envoie ensuite un message à ton nouveau bot et relance : le terminal te donne la dernière ligne à
  copier.

Ces clés permettent d'écrire à ta place. `alertes.env` reste sur ta machine : git l'ignore.

## Comment il juge

En deux temps :

1. **Il trie.** Il apprend dans les annonces de ta recherche de combien chaque mot du titre, la taille, l'état et la marque
   font monter ou baisser le prix. Il repère ainsi les nouvelles annonces qui ont l'air bien trop peu chères.
2. **Il vérifie.** Il ouvre les plus prometteuses et compare chacune à une centaine d'annonces de même catégorie, même
   marque et même état. Il ne te signale que celles qui restent à la fois 40 % et 10 € en dessous du prix habituel, et
   parmi les 5 % les plus en dessous. Par prudence, il ne compte jamais un prix habituel plus haut que le prix du milieu
   de ces annonces.

Vinted ferme ses pages à qui en ouvre trop. Le bot n'en ouvre donc pas plus de vingt par quart d'heure, toutes recherches
confondues : les nouvelles affaires d'abord, puis la meilleure annonce de chaque recherche. Les autres attendent leur
tour : après le premier lancement, des affaires un peu plus anciennes peuvent donc encore arriver pendant une heure.

Ce qu'il ne sait pas faire :

- **Repérer une contrefaçon.** Un prix très bas sur une marque recherchée est souvent mauvais signe. Regarde les photos,
  les avis du vendeur, et paie toujours par Vinted.
- **Connaître les prix de vente.** Il ne voit que les prix demandés, souvent un peu plus hauts que ce que les gens paient.
- **Regarder les photos.** Une tache visible mais pas écrite lui échappe.
- **Reconnaître un accessoire.** Deux poignées rangées parmi les casseroles ont l'air d'une casserole bradée. Si ça revient,
  ajoute le mot à `motsExclus`.

## Avec Vinted

Le bot lit Vinted comme un visiteur, sans ton compte. Il n'achète rien et n'écrit à personne. Il dit qu'il est un bot,
laisse 2,5 secondes entre deux demandes, et s'arrête 10 minutes à 2 heures quand Vinted refuse de répondre.

Les [conditions générales](https://www.vinted.fr/terms_and_conditions) de Vinted interdisent d'utiliser des robots sur le
site sans son accord, et prévoient le blocage des comptes qui ne les respectent pas. Le bot n'utilise pas ton compte : le
risque réaliste est un blocage temporaire de ta connexion. C'est à toi de voir. Garde-le pour ton usage personnel, et
lance-le depuis chez toi : les serveurs loués et les VPN sont bloqués plus vite.

## Si ça coince

| Ce que tu vois | Ce qu'il faut faire |
| --- | --- |
| `node` n'est pas reconnu | Installe Node.js, puis ferme et rouvre le terminal. |
| `SyntaxError` et `reglages.js:12` | Une virgule ou un guillemet manque à la ligne 12, ou juste au-dessus. |
| « Vinted refuse de répondre » | Rien : il attend et réessaie. Si ça dure, coupe ton VPN et vérifie que vinted.fr s'ouvre dans ton navigateur. |
| « Vinted a changé son site » | Le bot doit être mis à jour, dans `js/vinted.js`. |
| « C'est trop peu, il en faut 15 » | Ta recherche est trop étroite pour connaître les prix. Enlève un filtre. |
| Tu veux repartir de zéro | Supprime `memoire.json`. |

## Dans le code

`bot.js` lance tout. `js/vinted.js` parle à Vinted, `js/cote.js` estime les prix, `js/ronde.js` enchaîne les passages,
`js/memoire.js` retient ce qui a été vu, `js/alertes.js` prévient. `npm test` lance les tests, qui utilisent un faux Vinted
local et ne sortent pas sur Internet.
