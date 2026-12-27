/*
 * Les textes. Pour changer les questions, c'est ici : neuf par meuble, à la suite de « Qui de nous deux ».
 * On ne sait pas qui joue : rien n'est accordé au masculin ou au féminin. L'autre s'appelle toujours « ta moitié ».
 */
(function (racine) {
  'use strict';

  const QUESTIONS = [
    [ // la table basse
      'garde toujours la télécommande ?',
      'finit l’assiette de l’autre ?',
      'dit « allez, un dernier épisode » ?',
      's’endort avant la fin du film ?',
      'oublie une tasse dans chaque pièce ?',
      'laisse « juste un fond » dans la bouteille ?',
      'demande « on mange quoi ? » en premier ?',
      'cache le chocolat pour ne pas partager ?',
      'met ses pieds sur la table ?',
    ],
    [ // la suspension
      'laisse la lumière allumée partout ?',
      'se réveille de bonne humeur ?',
      'a les pieds froids, et les pose sur l’autre ?',
      'chante sous la douche ?',
      'éteint son réveil cinq fois ?',
      'a ses meilleures idées à deux heures du matin ?',
      'garde son calme quand tout disjoncte ?',
      'vide le ballon d’eau chaude ?',
      'éclaire une pièce rien qu’en entrant ?',
    ],
    [ // l'étagère
      'garde tout, « au cas où » ?',
      'achète des livres sans finir les précédents ?',
      'se souvient de toutes les dates ?',
      'raconte la même histoire à chaque dîner ?',
      'a le plus de photos de l’autre ?',
      'lit la notice jusqu’au bout ?',
      'fait semblant d’avoir vu ce grand classique ?',
      'retrouve ce que l’autre a perdu ?',
      'offre les meilleurs cadeaux ?',
    ],
    [ // la commode
      'pique les pulls de l’autre ?',
      'occupe le plus de tiroirs ?',
      'dit « j’arrive » sans bouger ?',
      'a raison, en général ?',
      's’excuse avant de savoir pourquoi ?',
      'plie le linge comme il faut ?',
      'fait sa valise à minuit la veille ?',
      'boude le plus longtemps ?',
      'cherche des chaussettes assorties, en vain ?',
    ],
    [ // le lit
      'a fait le premier pas ?',
      'prend toute la couette ?',
      'ronfle, mais refuse de l’admettre ?',
      'a dit « je t’aime » en premier ?',
      'fait le plus rire l’autre ?',
      'veut un câlin sans oser le demander ?',
      'pleure le plus facilement devant un film ?',
      's’inquiète quand l’autre rentre tard ?',
      'aime l’autre le plus fort ?', // toutes les réponses sont bonnes
    ],
  ];

  const ETAPES = {
    coloris: {
      titre: 'La couleur',
      explication: 'Choisis en secret la couleur de ta moitié du meuble. À la fin, vous verrez si ça va ensemble.',
    },
    pieces: {
      titre: 'Les pieds',
      explication: 'Tu as la notice de ta moitié, et ta moitié a la tienne. Décrivez-vous les pieds, forme après forme, et monte les deux bons.',
    },
    sachet: {
      titre: 'La quincaille',
      explication: 'Ta moitié sait ce qui doit aller dans ton sachet. Décrivez-vous les pièces et comptez bien : il y a des sosies.',
    },
    fils: {
      titre: 'Les fils',
      explication: 'Ta moitié sait où brancher tes fils, mais sa notice est en noir et blanc. Oubliez les couleurs, parlez des motifs.',
    },
    passer: {
      titre: 'Les outils',
      explication: 'Raccroche tes outils au mur. Ceux qui te manquent sont chez ta moitié : lancez-vous-les, d’un téléphone à l’autre.',
    },
    visser: {
      titre: 'Les vis',
      explication: 'D’un côté on tient la planche bien droite, de l’autre on tourne la vis avec le doigt. Si ça penche, ça ripe : parlez-vous. Ensuite, on échange.',
    },
    questions: {
      titre: 'Qui de nous deux ?',
      explication: 'Répondez en secret : moi, ou toi. Chaque fois que vous désignez la même personne, on retrouve une vis.',
    },
    porter: {
      titre: 'La traversée',
      explication: 'Portez la planche à deux, chaque téléphone par un bout, sans rien renverser. Un seul voit les obstacles arriver : il faut prévenir l’autre.',
    },
    drap: {
      titre: 'Le grand moment',
      explication: 'Attrapez le drap et tirez-le vers le haut, en même temps.',
    },
  };

  const VERDICTS = [
    {
      solide: 'Elle tient debout. Même quand on la regarde.',
      bancal: 'Très stable, tant qu’on ne pose rien dessus.',
      ecroule: 'Disons que c’est une sculpture.',
    },
    {
      solide: 'Elle éclaire. On dirait presque un vrai salon.',
      bancal: 'Il suffit de pencher un peu la tête.',
      ecroule: 'À admirer de loin, et jamais d’en dessous.',
    },
    {
      solide: 'Droite, ou presque. Elle peut porter tous vos souvenirs.',
      bancal: 'Elle penche, mais avec du caractère.',
      ecroule: 'Les livres sont très bien par terre, au fond.',
    },
    {
      solide: 'Les tiroirs s’ouvrent. Et ils se referment !',
      bancal: 'Un tiroir sur deux s’ouvre. C’est déjà la moitié.',
      ecroule: 'Elle gardera vos affaires. Toutes. Pour toujours.',
    },
    {
      solide: 'Il ne grince pas. Enfin, pas encore.',
      bancal: 'On y roule vers le milieu, et personne ne s’en plaint.',
      ecroule: 'Le matelas par terre, il paraît que ça revient.',
    },
  ];

  /** Colle les ponctuations doubles et les guillemets au mot voisin, pour qu'ils ne passent jamais seuls à la ligne. */
  const propre = (texte) => texte.replace(/ (?=[?!:;»])/g, '\u00a0').replace(/« /g, '«\u00a0');
  const soigner = (v) => (typeof v === 'string' ? propre(v) : Array.isArray(v) ? v.map(soigner) : Object.fromEntries(Object.entries(v).map(([c, x]) => [c, soigner(x)])));

  racine.Textes = { propre, QUESTIONS: soigner(QUESTIONS), ETAPES: soigner(ETAPES), VERDICTS: soigner(VERDICTS) };
})(globalThis);
