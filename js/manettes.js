/*
 * Qui conduit quoi. Un doigt conduit la grue du côté où il se pose, et la garde ensuite
 * où qu'il aille ; au clavier, ZQSD pour la grue blanche et les flèches pour la rouge.
 * Aucun accès à la page ici : js/jeu.js y branche les vrais doigts et les vraies touches.
 */
(function (racine) {
  'use strict';

  const ELAN = 1.35; // la grue va un peu plus loin que le doigt, pour ne pas avoir à traverser l'écran
  const PAR_IMAGE = 6; // ce que vaut une touche tenue pendant une image, pour savoir qui a déjà bougé

  // Les codes désignent la place des touches : KeyW est le Z d'un clavier français.
  const TOUCHES = {
    KeyW: [0, 0, -1], KeyA: [0, -1, 0], KeyS: [0, 0, 1], KeyD: [0, 1, 0],
    ArrowUp: [1, 0, -1], ArrowLeft: [1, -1, 0], ArrowDown: [1, 0, 1], ArrowRight: [1, 1, 0],
  };

  function creer() {
    const doigts = new Map(); // numéro du doigt → { qui : la grue conduite, cote : la moitié d'écran où il s'est posé }
    const enfoncees = new Set();
    let cadre = { largeur: 1, echelle: 1 };
    let glisses = [null, null];
    let chemins = [0, 0];

    const tenue = (qui) => [...doigts.values()].some((doigt) => doigt.qui === qui);

    return {
      /** `largeur` de la zone de jeu en pixels, `echelle` : pixels par unité du monde. */
      regler(nouveau) { cadre = nouveau; },

      /** Un doigt se pose à `x` pixels du bord gauche. Rend la grue qu'il va conduire. */
      poser(id, x) {
        const cote = x < cadre.largeur / 2 ? 0 : 1;
        const qui = tenue(cote) && !tenue(1 - cote) ? 1 - cote : cote;
        // On reprend sa grue à qui la conduisait depuis l'autre bord. Du même bord, on la partage :
        // c'est le plus souvent la paume qui effleure l'écran, et le pouce ne doit rien sentir.
        for (const [autre, doigt] of doigts) if (doigt.qui === qui && doigt.cote !== cote) doigts.delete(autre);
        doigts.set(id, { qui, cote });
        return qui;
      },

      /** Un doigt glisse de (dx, dy) pixels. */
      glisser(id, dx, dy) {
        const doigt = doigts.get(id);
        if (!doigt) return;
        const g = (glisses[doigt.qui] ??= { x: 0, y: 0 });
        g.x += (dx * ELAN) / cadre.echelle;
        g.y += (dy * ELAN) / cadre.echelle;
      },

      lever(id) { doigts.delete(id); },

      /** Rend la grue à qui appartient la touche, ou -1. */
      touche(code, enfoncee) {
        const touche = TOUCHES[code];
        if (!touche) return -1;
        if (enfoncee) enfoncees.add(code);
        else enfoncees.delete(code);
        return touche[0];
      },

      toutLacher() {
        doigts.clear();
        enfoncees.clear();
        glisses = [null, null];
      },

      /** Les commandes de cette image, une par grue, telles que les attend Regles.avancer. */
      lire() {
        const commandes = [0, 1].map((qui) => {
          const commande = {};
          const glisse = glisses[qui];
          if (glisse) {
            commande.glisse = glisse;
            chemins[qui] += Math.hypot(glisse.x, glisse.y);
          }
          let x = 0;
          let y = 0;
          for (const code of enfoncees) {
            const [sienne, dx, dy] = TOUCHES[code];
            if (sienne === qui) { x += dx; y += dy; }
          }
          if (x || y) {
            commande.direction = { x, y };
            chemins[qui] += PAR_IMAGE;
          }
          return commande;
        });
        glisses = [null, null];
        return commandes;
      },

      /** Le chemin déjà demandé à cette grue : zéro tant que personne ne s'en est occupé. */
      distance: (qui) => chemins[qui],
      oublier() { chemins = [0, 0]; },
    };
  }

  racine.Manettes = { ELAN, creer };
})(globalThis);
