/*
 * Le jugement : une annonce est-elle nettement moins chère que ce que valent d'habitude les annonces comme elle ?
 *
 * Une recherche mélange des pulls et des casquettes, du neuf et de l'usé, de l'adulte et de l'enfant. Comparée à la
 * moyenne de la recherche, n'importe quelle casquette aurait l'air d'une affaire. Le bot apprend donc, dans les annonces
 * déjà vues, de combien chaque trait (un mot du titre, la taille, l'état, la marque) fait monter ou baisser le prix.
 * Le prix habituel d'une annonce est le prix courant de la recherche, corrigé par ses traits :
 *
 *     25 € courants, « veste » +120 %, « Satisfaisant » −40 % : 25 × 2,2 × 0,6 = 33 €
 *
 * C'est une régression sur le logarithme des prix, où les effets se multiplient, résolue un trait après l'autre.
 */

/** En dessous de ce nombre d'annonces, pas d'avis. */
export const MINIMUM = 15;
/** Un trait rare pèse peu : on fait comme si on l'avait vu tant de fois de plus, sans effet. */
const PRUDENCE = 3;
/** Un écart plus grand ne compte pas davantage : une annonce à 999 € ne déplace pas le prix habituel. */
const ECART_MAX = 0.5;

const TOURS_MAX = 60;
const PRECISION = 0.002;

/** Le trait que toutes les annonces ont en commun. */
const TOUTES = '';

function mediane(valeurs) {
  const triees = valeurs.toSorted((a, b) => a - b);
  const milieu = triees.length >> 1;
  return triees.length % 2 ? triees[milieu] : (triees[milieu - 1] + triees[milieu]) / 2;
}

/** Les mots d'un texte, sans accents ni majuscules. */
export const mots = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];

const traits = ({ titre, taille, etat, marque }) => [...new Set([TOUTES, ...mots(titre), ...mots(taille), etat, marque || 'sans marque'])];

/** Apprend l'effet de chaque trait dans ces annonces. Rend de quoi mesurer l'écart d'une annonce à son prix habituel (−0,7 : moitié prix). */
function regresser(connues) {
  const centre = mediane(connues.map((a) => Math.log(a.prix)));
  const ecarts = connues.map((a) => Math.log(a.prix) - centre); // ce que les traits n'expliquent pas (encore)
  const porteurs = new Map(); // trait → le rang des annonces qui l'ont
  connues.forEach((annonce, rang) => {
    for (const trait of traits(annonce)) porteurs.set(trait, porteurs.get(trait) ?? []).get(trait).push(rang);
  });
  const effets = new Map([...porteurs.keys()].map((trait) => [trait, 0]));

  for (let tour = 0, bouge = Infinity; tour < TOURS_MAX && bouge > PRECISION; tour++) {
    bouge = 0;
    for (const [trait, rangs] of porteurs) {
      const effet = effets.get(trait);
      let somme = -PRUDENCE * effet;
      for (const rang of rangs) somme += Math.max(-ECART_MAX, Math.min(ECART_MAX, ecarts[rang]));
      const pas = somme / (rangs.length + PRUDENCE);
      effets.set(trait, effet + pas);
      for (const rang of rangs) ecarts[rang] -= pas;
      bouge = Math.max(bouge, Math.abs(pas));
    }
  }
  return (annonce) => traits(annonce).reduce((ecart, trait) => ecart - (effets.get(trait) ?? 0), Math.log(annonce.prix) - centre);
}

/**
 * L'écart de chacune de ces annonces à son prix habituel, mesuré sans elle. Sinon les mots rares de son titre
 * expliqueraient à eux seuls son prix, et une affaire aurait l'air normale.
 */
function mesurerEntreElles(annonces) {
  const parts = 10;
  const mesures = Array.from({ length: parts }, (_, part) => regresser(annonces.filter((_, rang) => rang % parts !== part)));
  return annonces.map((annonce, rang) => mesures[rang % parts](annonce));
}

/** L'avis sur une annonce. `autres` : celles auxquelles on la compare, chacune avec son écart. */
function donnerAvis(annonce, ecart, autres) {
  const habituel = Math.round(100 * annonce.prix / Math.exp(ecart)) / 100;
  return {
    habituel,
    rabais: Math.round(100 * (1 - annonce.prix / habituel)), // en %
    gain: habituel - annonce.prix, // en euros
    aussiBasses: 100 * autres.filter((autre) => autre.ecart <= ecart + 0.01).length / autres.length, // en %, à 1 % près
    annonces: autres.length,
    plusCheres: autres.filter((autre) => autre.prix > annonce.prix).length,
  };
}

/** Une bonne affaire est au moins `remise` % et `gain` € sous son prix habituel, et parmi les `selection` % les plus en dessous. */
export const bonneAffaire = (avis, { remise, gain, selection }) => avis.rabais >= remise && avis.gain >= gain && avis.aussiBasses <= selection;

/**
 * Apprend les prix dans les annonces connues. Rend de quoi donner un avis sur une nouvelle annonce. Si elles sont toutes
 * `semblables`, le prix habituel ne dépasse pas leur prix médian : un titre bourré de mots-clés le ferait gonfler.
 */
export function apprendre(connues, { semblables = false } = {}) {
  if (connues.length < MINIMUM) return () => null;
  const plafond = semblables ? mediane(connues.map(({ prix }) => prix)) : Infinity;
  const plafonner = ({ prix }, ecart) => Math.max(ecart, Math.log(prix / plafond));
  const mesurer = regresser(connues);
  const ecarts = mesurerEntreElles(connues);
  const autres = connues.map((autre, rang) => ({ prix: autre.prix, ecart: plafonner(autre, ecarts[rang]) }));
  return (annonce) => donnerAvis(annonce, plafonner(annonce, mesurer(annonce)), autres);
}

/** Un avis sur chacune de ces annonces, qu'on découvre toutes en même temps, d'après les autres. */
export function jugerEntreElles(annonces) {
  if (annonces.length <= MINIMUM) return annonces.map(() => null);
  const ecarts = mesurerEntreElles(annonces);
  const toutes = annonces.map(({ prix }, rang) => ({ prix, ecart: ecarts[rang] }));
  return annonces.map((annonce, rang) => donnerAvis(annonce, ecarts[rang], toutes.toSpliced(rang, 1)));
}
