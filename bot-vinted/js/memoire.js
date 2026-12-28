/*
 * La mémoire du bot, dans un fichier : les annonces vues par chaque recherche, qui servent à connaître les prix, celles
 * qui attendent d'être vérifiées et celles déjà signalées. Rien sur les vendeurs.
 */

import { readFileSync, renameSync, writeFileSync } from 'node:fs';

/** Les annonces gardées par recherche. Au-delà, les plus anciennes s'effacent : les prix d'il y a six mois ne servent plus. */
const ANNONCES_MAX = 1500;
const SIGNALEES_MAX = 5000;

/** Un fichier absent ou abîmé n'est pas grave : le bot réapprend les prix au premier passage. */
function lire(fichier) {
  try {
    const { recherches, signalees, attente = [] } = JSON.parse(readFileSync(fichier, 'utf8'));
    return { recherches: new Map(Object.entries(recherches)), signalees: new Set(signalees), attente };
  } catch {
    return { recherches: new Map(), signalees: new Set(), attente: [] };
  }
}

const resumer = ({ id, titre, marque, taille, etat, prix }) => ({ id, titre, marque, taille, etat, prix });

export function ouvrirMemoire(fichier) {
  const { recherches, signalees, attente } = lire(fichier);
  const connues = (lien) => recherches.get(lien) ?? [];

  const memoire = {
    /** Les annonces prometteuses à vérifier : { lien, annonce, avis, pressee }. */
    attente,

    /** Les annonces déjà vues par cette recherche, les plus récentes d'abord. */
    connues,

    /** Retient ces annonces et rend celles qu'il faut juger : les nouvelles, et celles dont le prix a baissé. */
    retenir(lien, annonces) {
      const avant = new Map(connues(lien).map((a) => [a.id, a]));
      const aJuger = annonces.filter(({ id, prix }) => !(avant.get(id)?.prix <= prix));
      for (const { id, prix } of annonces) if (avant.has(id)) avant.get(id).prix = prix;
      const nouvelles = annonces.filter(({ id }) => !avant.has(id)).map(resumer);
      recherches.set(lien, [...nouvelles, ...avant.values()].slice(0, ANNONCES_MAX));
      return aJuger;
    },

    dejaSignalee: (id) => signalees.has(id),

    signaler(id) {
      signalees.add(id);
      if (signalees.size > SIGNALEES_MAX) signalees.delete(signalees.values().next().value);
    },

    /** Écrit à côté puis renomme : une coupure de courant ne laisse jamais un fichier à moitié écrit. */
    enregistrer() {
      writeFileSync(`${fichier}.tmp`, JSON.stringify({
        recherches: Object.fromEntries(recherches), signalees: [...signalees], attente: memoire.attente,
      }));
      renameSync(`${fichier}.tmp`, fichier);
    },
  };
  return memoire;
}
