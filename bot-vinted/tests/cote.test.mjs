import test from 'node:test';
import assert from 'node:assert/strict';
import { apprendre } from '../js/cote.js';

const REGLES = { remise: 40, gain: 5, selection: 5 };
const juger = (jugee, connues, regles = REGLES) => apprendre(connues)(jugee, regles);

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
  assert.deepEqual(avis, { habituel: 40, rabais: 50, annonces: 20, raisons: [], bonne: true });
});

test('dans une même recherche, une casquette vaut le prix d’une casquette et un pull celui d’un pull', () => {
  const connues = [...rayon('Pull Ralph Lauren', 40), ...rayon('Pull torsadé', 40), ...rayon('Casquette Ralph Lauren', 12)];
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

test('l’avis dit ce qui joue sur le prix, du plus fort au plus faible', () => {
  const neuf = { etat: 'Neuf avec étiquette' };
  const connues = [...rayon('Pull bleu', 40), ...rayon('Veste bleu', 160), ...rayon('Pull noir', 60, neuf), ...rayon('Veste noir', 240, neuf)];
  const { raisons } = juger(annonce('Veste bleu', 100, neuf), connues);
  assert.equal(raisons[0].trait, 'veste');
  assert.ok(raisons[0].effet > 50 && Number.isInteger(raisons[0].effet), `effet de « veste » : ${raisons[0].effet} %`);
  assert.ok(raisons.length <= 3);
});

test('un mot qui ne change presque rien au prix n’est pas donné comme raison', () => {
  const connues = [...rayon('Pull bleu', 40), ...rayon('Pull bleu', 40), ...rayon('Pull noir', 48), ...rayon('Casquette noir', 12)];
  assert.deepEqual(juger(annonce('Casquette noir', 6), connues).raisons.map((r) => r.trait), ['casquette']);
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
