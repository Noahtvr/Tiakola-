// Petits outils partagés par les tests.
import '../js/regles.js';

export const { Regles } = globalThis;

export const RIEN = [{}, {}];

/** Une partie sur un écran de téléphone couché, sans aucune apparition au hasard. */
export function partieVide(options = {}) {
  const partie = Regles.creerPartie({ largeur: 844, hauteur: 390, motif: 0, nuit: 1, graine: 7, ...options });
  partie.apparitions = false;
  return partie;
}

/** Fait tourner la partie image par image et rend tous les événements survenus. */
export function jouer(partie, secondes, commandes = RIEN) {
  const evenements = [];
  for (let i = 0; i < Math.round(secondes * 60); i++) {
    const ordre = typeof commandes === 'function' ? commandes(i / 60) : commandes;
    evenements.push(...Regles.avancer(partie, ordre, 1 / 60));
  }
  return evenements;
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const types = (evenements) => evenements.map((e) => e.type);

export function longueurDuFil(partie) {
  const n = partie.fil.noeuds;
  let total = 0;
  for (let i = 1; i < n.length; i++) total += distance(n[i - 1], n[i]);
  return total;
}

/** Pose une grue à un endroit précis, immobile. */
export function poser(partie, qui, x, y) {
  Object.assign(partie.grues[qui], { x, y, vx: 0, vy: 0 });
  Object.assign(partie.grues[qui].but, { x, y });
}
