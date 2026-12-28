import test from 'node:test';
import assert from 'node:assert/strict';
import { apprendre, bonneAffaire, jugerEntreElles } from '../js/cote.js';

const REGLES = { remise: 40, gain: 5, selection: 5 };
const juger = (jugee, connues, regles = REGLES) => {
  const avis = apprendre(connues)(jugee);
  return avis && { ...avis, bonne: bonneAffaire(avis, regles) };
};

let suivant = 1;
const annonce = (titre, prix, { etat = 'Très bon état', taille = 'M', marque = 'Ralph Lauren' } = {}) => (
  { id: suivant++, titre, prix, etat, taille, marque }
);

/** Vingt annonces semblables : autant au-dessus qu'en dessous de leur prix habituel, de 60 % à 167 %. */
const ECARTS = [0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1].flatMap((e) => [e, 1 / e]);
const rayon = (titre, habituel, details) => ECARTS.map((e) => annonce(titre, habituel * e, details));

/** Le bot estime : on lui demande de tomber à 15 % près. */
const proche = (obtenu, attendu) => assert.ok(Math.abs(obtenu / attendu - 1) < 0.15, `${obtenu} devrait être proche de ${attendu}`);

test('le prix habituel est celui des annonces semblables', () => {
  const avis = juger(annonce('Pull Ralph Lauren', 20), rayon('Pull Ralph Lauren', 40));
  assert.deepEqual(avis, { habituel: 40, rabais: 50, gain: 20, aussiBasses: 0, annonces: 20, plusCheres: 20, bonne: true });
});

test('l’avis dit combien d’annonces connues sont plus chères', () => {
  const connues = Array.from({ length: 30 }, (_, i) => annonce('Pull', 10 + i)); // de 10 à 39 €
  assert.equal(juger(annonce('Pull', 15), connues).plusCheres, 24);
});

test('dans une même recherche, une casquette vaut le prix d’une casquette et un pull celui d’un pull', () => {
  const connues = [...rayon('Pull Ralph Lauren', 40), ...rayon('Pull torsadé', 40), ...rayon('Casquette Ralph Lauren', 12), ...rayon('Casquette unie', 12)];
  const casquette = juger(annonce('Casquette beige', 10), connues);
  proche(casquette.habituel, 12);
  assert.equal(casquette.bonne, false);
  const pull = juger(annonce('Pull bleu', 18), connues);
  proche(pull.habituel, 40);
  assert.equal(pull.bonne, true);
});

test('un article fatigué vaut moins qu’un article neuf', () => {
  const connues = [...rayon('Levis 501', 50, { etat: 'Neuf avec étiquette' }), ...rayon('Levis 501', 50, { etat: 'Neuf avec étiquette' }), ...rayon('Levis 501', 15, { etat: 'Satisfaisant' })];
  const avis = juger(annonce('Levis 501', 13, { etat: 'Satisfaisant' }), connues);
  proche(avis.habituel, 15);
  assert.equal(avis.bonne, false);
});

test('une veste usée est estimée sans en avoir jamais vu, à partir des vestes neuves et des pulls usés', () => {
  const neuf = { etat: 'Neuf avec étiquette' }, use = { etat: 'Satisfaisant' };
  const connues = [...rayon('Pull', 60, neuf), ...rayon('Pull', 30, use), ...rayon('Veste', 120, neuf)];
  const avis = juger(annonce('Veste', 50, use), connues);
  proche(avis.habituel, 60);
  assert.equal(avis.bonne, false);
  assert.equal(juger(annonce('Veste', 25, use), connues).bonne, true);
});

test('une annonce sans marque vaut le prix des annonces sans marque', () => {
  const connues = [...rayon('Pull laine', 40), ...rayon('Pull laine', 40), ...rayon('Pull laine', 10, { marque: '' })];
  const avis = juger(annonce('Pull laine', 9, { marque: '' }), connues);
  proche(avis.habituel, 10);
  assert.equal(avis.bonne, false);
});

test('une taille enfant vaut le prix des tailles enfant, même quand cette taille-là est nouvelle', () => {
  const enfants = rayon('Polo Ralph Lauren', 12).map((a, i) => ({ ...a, taille: `${i % 10 + 4} ans / ${i % 10 + 100} cm` }));
  const avis = juger(annonce('Polo Ralph Lauren', 11, { taille: '16 ans / 176 cm' }), [...rayon('Polo Ralph Lauren', 35), ...rayon('Polo Ralph Lauren', 35), ...enfants]);
  proche(avis.habituel, 12);
  assert.equal(avis.bonne, false);
});

test('les accents et les majuscules ne séparent pas deux annonces semblables', () => {
  const connues = [...rayon('Pull', 40), ...rayon('Pull', 40), ...rayon('VESTE MATELASSÉE', 90)];
  proche(juger(annonce('veste matelassee', 50), connues).habituel, 90);
});

test('les prix fantaisistes ne déplacent pas le prix habituel', () => {
  proche(juger(annonce('Pull', 20), [...rayon('Pull', 40), annonce('Pull', 999), annonce('Pull', 999)]).habituel, 40);
});

test('un mot vu sur une seule annonce, hors de prix, ne dit presque rien', () => {
  const connues = [...rayon('Pull', 40), annonce('Pull licorne', 400)];
  const { rabais } = juger(annonce('Pull licorne', 40), connues);
  assert.ok(rabais < 20, `rabais : ${rabais}`);
});

/** Un jean ordinaire vaut 30 €. Chacun de ces mots, quand il est seul, le fait valoir un peu plus. */
const MOTS_CLES = ['premium', 'straight', 'vintage', 'streetwear'];
const jeans = (seul) => [...Array.from({ length: 5 }, () => rayon('Jean', 30)).flat(), ...MOTS_CLES.flatMap((mot) => rayon(`Jean ${mot}`, seul))];

test('face à des annonces comparables, un titre bourré de mots-clés ne vaut pas plus que le prix du milieu', () => {
  const connues = jeans(40), [bourre, vraie] = [annonce(`Jean ${MOTS_CLES.join(' ')}`, 25), annonce('Jean', 12)];
  const avis = apprendre(connues, { semblables: true })(bourre);
  proche(avis.habituel, 34);
  assert.equal(bonneAffaire(avis, REGLES), false);
  assert.equal(bonneAffaire(apprendre(connues, { semblables: true })(vraie), REGLES), true);
});

test('des titres bourrés de mots-clés n’ont pas l’air d’affaires, et n’éclipsent pas une vraie', () => {
  const connues = [...jeans(60), ...Array.from({ length: 10 }, (_, i) => annonce(`Jean ${MOTS_CLES.join(' ')}`, 25 + i % 3))];
  const avis = apprendre(connues, { semblables: true })(annonce('Jean', 17));
  assert.ok(avis.aussiBasses < 1, `${avis.aussiBasses} % seraient aussi en dessous de leur prix habituel`);
});

test('trop peu d’annonces connues : pas d’avis', () => {
  assert.equal(juger(annonce('Pull', 1), rayon('Pull', 40).slice(0, 14)), null);
});

test('la remise demandée est un plancher', () => {
  const connues = Array.from({ length: 40 }, () => annonce('Pull', 100));
  assert.equal(juger(annonce('Pull', 61), connues).bonne, false);
  assert.equal(juger(annonce('Pull', 60), connues).bonne, true);
});

test('une économie de quelques euros n’est pas une affaire, même à −50 %', () => {
  const connues = Array.from({ length: 40 }, () => annonce('Chaussettes', 8));
  assert.deepEqual([juger(annonce('Chaussettes', 4), connues).rabais, juger(annonce('Chaussettes', 4), connues).bonne], [50, false]);
  assert.equal(juger(annonce('Chaussettes', 3), connues).bonne, true);
});

test('un prix bas mais courant n’est pas une affaire', () => {
  // Trois annonces sur vingt sont à 10 € : à ce prix-là, on en trouve quand on veut.
  const connues = rayon('Pull', 40).map((a, i) => (i < 3 ? { ...a, prix: 10 } : a));
  const avis = juger(annonce('Pull', 10), connues);
  assert.ok(avis.rabais > 60);
  assert.equal(avis.bonne, false);
  assert.equal(juger(annonce('Pull', 10), connues, { ...REGLES, selection: 15 }).bonne, true);
});

/** Cent pulls aux titres tous différents : neuf sur dix entre 35 et 45 €, un sur dix à 24 €. */
const divers = () => Array.from({ length: 100 }, (_, i) => annonce(`Pull alpha${i} beta${i} gamma${i} delta${i}`, i % 10 ? 35 + i % 11 : 24));

test('des titres tous différents ne font pas passer un prix courant pour une exception', () => {
  // À 25 €, une annonce sur dix est aussi basse : ce n'est pas l'une des 5 % les plus en dessous.
  const regles = { remise: 30, gain: 5, selection: 5 };
  assert.equal(juger(annonce('Pull', 25), divers(), regles).bonne, false);
  assert.equal(juger(annonce('Pull', 25), divers(), { ...regles, selection: 12 }).bonne, true);
  assert.equal(juger(annonce('Pull', 15), divers(), regles).bonne, true);
});

test('des annonces découvertes ensemble se jugent entre elles, chacune sans compter pour elle-même', () => {
  const regles = { remise: 40, gain: 5, selection: 5 };
  const affaire = annonce('Pull epsilon zeta eta theta', 12), ordinaires = divers();
  const avis = jugerEntreElles([...ordinaires, affaire]);
  assert.deepEqual(avis.flatMap((a, rang) => (bonneAffaire(a, regles) ? [rang] : [])), [100]);
  proche(avis[100].habituel, 40);
  assert.deepEqual([avis[100].annonces, avis[100].plusCheres], [100, 100]);
  // Même dans une toute petite recherche, une annonce n'est pas « aussi basse qu'elle-même ».
  const peu = [...Array.from({ length: 15 }, () => annonce('Pull', 40)), annonce('Pull', 10)];
  assert.equal(bonneAffaire(jugerEntreElles(peu)[15], regles), true);
  assert.deepEqual(jugerEntreElles(peu.slice(0, 14)), Array(14).fill(null));
});
