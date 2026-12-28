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
const PRUDENCE = 1;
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

const enPourcent = (effet) => Math.round(100 * (Math.exp(effet) - 1));

/**
 * Apprend les prix d'une recherche dans les annonces connues. Rend de quoi juger une annonce : une bonne affaire est au
 * moins `remise` % et `gain` € sous son prix habituel, et parmi les `selection` % les plus en dessous.
 */
export function apprendre(connues) {
  if (connues.length < MINIMUM) return () => null;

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

  return function juger(annonce, { remise, gain, selection }) {
    const siens = traits(annonce).filter((trait) => effets.has(trait)).map((trait) => ({ trait, effet: effets.get(trait) }));
    const habituel = Math.round(100 * Math.exp(siens.reduce((somme, { effet }) => somme + effet, centre))) / 100;
    const rabais = Math.round(100 * (1 - annonce.prix / habituel));
    const ecart = Math.log(annonce.prix / habituel) + 0.01; // à 1 % près, c'est le même écart
    const aussiBasses = 100 * ecarts.filter((e) => e <= ecart).length / ecarts.length;
    return {
      habituel,
      rabais,
      annonces: connues.length,
      raisons: siens
        .filter(({ trait, effet }) => trait !== TOUTES && Math.abs(enPourcent(effet)) >= 20)
        .sort((a, b) => Math.abs(b.effet) - Math.abs(a.effet))
        .slice(0, 3)
        .map(({ trait, effet }) => ({ trait, effet: enPourcent(effet) })),
      bonne: rabais >= remise && habituel - annonce.prix >= gain && aussiBasses <= selection,
    };
  };
}

/**
 * Juge des annonces qu'on découvre toutes en même temps, les unes d'après les autres. Chacune est jugée sans avoir servi à
 * apprendre : sinon les mots rares de son titre expliqueraient à eux seuls son prix bas, et l'affaire passerait inaperçue.
 */
export function jugerEntreElles(annonces, regles) {
  const parts = 10;
  const juges = Array.from({ length: parts }, (_, part) => apprendre(annonces.filter((_, rang) => rang % parts !== part)));
  return annonces.map((annonce, rang) => juges[rang % parts](annonce, regles));
}
