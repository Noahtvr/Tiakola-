/*
 * Les mots du jeu : le nom et le sens des six motifs, les questions posées entre deux motifs,
 * et les astuces données quand le fil lâche.
 * Pour changer une question, il suffit de la réécrire ici. Il y en a cinq par motif, une par nuit.
 */
(function (racine) {
  'use strict';

  const MOTIFS = [
    {
      nom: 'Seigaiha', traduction: 'les vagues',
      sens: 'On brode ces vagues pour souhaiter des jours calmes.',
      questions: [
        'Quel est le dernier moment où tu t’es dit : là, on est bien ?',
        'Où irais-tu trois jours sans téléphone, tous les deux ?',
        'Quand ta journée est ratée, qu’est-ce que l’autre peut faire de mieux ?',
        'Quelle dispute vous fait rire, maintenant qu’elle est loin ?',
        'À quoi ressemblerait une journée parfaite où il ne se passe rien ?',
      ],
    },
    {
      nom: 'Asanoha', traduction: 'la feuille de chanvre',
      sens: 'Le chanvre pousse droit et vite : on brode sa feuille sur les habits des nouveau-nés.',
      questions: [
        'Qu’est-ce que l’autre t’a appris sans le faire exprès ?',
        'À huit ans, tu étais quel genre d’enfant ?',
        'Quel goût de l’autre a fini par devenir le tien ?',
        'Sur quoi as-tu changé d’avis grâce à l’autre ?',
        'Qu’aimerais-tu apprendre à faire à deux cette année ?',
      ],
    },
    {
      nom: 'Shippō', traduction: 'les sept trésors',
      sens: 'Des cercles qui se tiennent tous entre eux : c’est le motif de la bonne entente.',
      questions: [
        'Quelle expression n’a de sens que pour vous deux ?',
        'Quelle qualité de l’autre rattrape un de tes défauts ?',
        'S’il fallait élire votre plat national, ce serait lequel ?',
        'Quelle corvée ferais-tu toute ta vie pour que l’autre n’y touche plus ?',
        'À quel moment avez-vous formé une sacrée équipe ?',
      ],
    },
    {
      nom: 'Yagasuri', traduction: 'les plumes de flèche',
      sens: 'Une flèche tirée ne revient pas en arrière : c’est un motif de mariage.',
      questions: [
        'Qu’as-tu pensé dans les dix premières minutes de votre rencontre ?',
        'Quel message as-tu failli ne jamais envoyer ?',
        'Qu’as-tu osé faire parce que l’autre était là ?',
        'Si vous partiez demain matin sans prévenir, ce serait pour où ?',
        'Quelle décision prise à deux referais-tu sans hésiter ?',
      ],
    },
    {
      nom: 'Kikkō', traduction: 'la carapace de tortue',
      sens: 'La tortue vit très longtemps : c’est le motif de ce qui dure.',
      questions: [
        'Quelle manie de l’autre te fera encore sourire dans vingt ans ?',
        'S’il ne restait qu’une photo de vous deux, laquelle garderais-tu ?',
        'Quelle histoire raconterez-vous encore à quatre-vingts ans ?',
        'Quel petit rituel ne faut-il jamais abandonner ?',
        'Quelle promesse minuscule peux-tu tenir toute ta vie ?',
      ],
    },
    {
      nom: 'Tatewaku', traduction: 'la vapeur qui monte',
      sens: 'Elle s’élève quoi qu’il arrive : c’est le motif des beaux élans.',
      questions: [
        'Quel compliment de l’autre as-tu gardé en mémoire ?',
        'Qu’est-ce que l’autre fait si bien que tu aimes juste regarder ?',
        'De quoi rêves-tu en ce moment, même si ça te paraît trop grand ?',
        'Si l’argent ne comptait pas, que feriez-vous de l’année prochaine ?',
        'De quoi as-tu envie de dire merci à l’autre ?',
      ],
    },
  ];

  const ASTUCES = [
    'Les ciseaux visent le milieu du fil : volez entre eux et lui.',
    'Juste après le nœud, le fil est à l’abri deux secondes. C’est le moment de chasser les ciseaux.',
    'Partagez-vous le ciel : une grue surveille le haut, l’autre le bas.',
  ];

  /** La question d'un motif pour une nuit donnée ; elles reviennent au bout de cinq nuits. */
  function question(motif, nuit) {
    const { questions } = MOTIFS[motif];
    return questions[(nuit - 1) % questions.length];
  }

  /** Espaces insécables avant la ponctuation double, pour qu'elle ne passe jamais seule à la ligne. */
  function typo(texte) {
    return texte
      .replace(/ ([?!;])/g, '\u202f$1')
      .replace(/ :/g, '\u00a0:')
      .replace(/« /g, '«\u00a0')
      .replace(/ »/g, '\u00a0»');
  }

  racine.Textes = { MOTIFS, ASTUCES, question, typo };
})(globalThis);
