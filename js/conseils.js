/*
 * Le mode d'emploi, donné au moment où il sert : chaque danger s'explique la première fois
 * qu'il se présente, puis plus jamais. Seul le fil coupé a droit à un rappel si personne ne réagit.
 */
(function (racine) {
  'use strict';

  const DUREE = 3.4;     // secondes pour lire un conseil
  const PATIENCE = 2.5;  // au-delà, on rappelle comment renouer
  const VISIBLE = 14;    // à cette distance du bord, on voit assez une chose pour la montrer

  const visible = (partie, { x, y }) => x > VISIBLE && x < partie.largeur - VISIBLE && y > VISIBLE && y < partie.hauteur - VISIBLE;
  const milieu = ({ grues: [g, d] }) => ({ x: (g.x + d.x) / 2, y: (g.y + d.y) / 2 });
  const encoreLa = (partie, chose) => [partie.grues, partie.volantes, partie.gouttes, partie.ciseaux].some((liste) => liste.includes(chose));

  /*
   * `cible` : ce que le conseil montre du doigt. `quand` : le moment de le donner.
   * `tant` : si présent, le conseil reste affiché tant que c'est vrai, et disparaît aussitôt après.
   */
  const CONSEILS = [
    {
      cle: 'noeud', texte: 'Rejoignez-vous pour renouer', urgent: true,
      quand: (p) => p.fil.coupe !== null && milieu(p),
      cible: (p) => milieu(p),
      tant: (p) => p.fil.coupe !== null && p.etat === 'jeu',
    },
    {
      cle: 'sechage', texte: 'Rejoignez-vous pour sécher',
      quand: (p) => p.grues.find((g) => g.trempee),
      tant: (p) => p.grues.some((g) => g.trempee),
    },
    {
      cle: 'ciseaux', texte: 'Chassez-les d’un coup d’aile avant qu’ils touchent le fil', ralenti: true,
      quand: (p) => p.ciseaux.find((c) => c.etat === 'approche' && visible(p, c)),
    },
    {
      cle: 'pluie', texte: 'Le papier craint l’eau : essuyez-la avec le fil', ralenti: true,
      quand: (p) => p.gouttes.find((g) => visible(p, g)),
    },
    {
      cle: 'vent', texte: 'Le vent pousse tout : tenez bon',
      quand: (p, evenements) => evenements.some((e) => e.type === 'vent') && {},
      cible: () => null,
    },
    {
      cle: 'fil', texte: 'Attrapez-les avec le fil',
      quand: (p) => p.volantes.find((v) => visible(p, v)),
    },
  ];

  /** `vus` : les clés déjà expliquées ; la liste est complétée sur place. */
  function creer(vus) {
    let reste = 0;
    let actuel = null;

    function donner(conseil, partie, trouve) {
      actuel = conseil;
      reste = conseil.tant ? Infinity : DUREE;
      return {
        cle: conseil.cle, texte: conseil.texte, ralenti: Boolean(conseil.ralenti), reste,
        cible: conseil.cible ? () => conseil.cible(partie) : () => (encoreLa(partie, trouve) ? trouve : null),
        tant: conseil.tant ? () => conseil.tant(partie) : null,
      };
    }

    return {
      /** À appeler à chaque image ; rend le conseil à afficher maintenant, ou null. */
      suivant(partie, evenements, dt) {
        reste -= dt;
        if (actuel?.tant && !actuel.tant(partie)) reste = 0;
        const libre = reste <= 0;
        if (partie.etat !== 'jeu') return null;

        for (const conseil of CONSEILS) {
          if (vus.includes(conseil.cle) || !(libre || (conseil.urgent && actuel !== conseil))) continue;
          const trouve = conseil.quand(partie, evenements);
          if (!trouve) continue;
          vus.push(conseil.cle);
          return donner(conseil, partie, trouve);
        }

        const { coupe, coupeA } = partie.fil;
        return libre && coupe !== null && partie.temps - coupeA > PATIENCE ? donner(CONSEILS[0], partie) : null;
      },
    };
  }

  racine.Conseils = { DUREE, creer };
})(globalThis);
