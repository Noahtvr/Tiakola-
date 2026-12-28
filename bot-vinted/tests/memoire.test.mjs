import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ouvrirMemoire } from '../js/memoire.js';

const PULLS = 'https://www.vinted.fr/catalog?search_text=pull';
const VESTES = 'https://www.vinted.fr/catalog?search_text=veste';

function fichierVide(t) {
  const dossier = mkdtempSync(join(tmpdir(), 'bot-vinted-'));
  t.after(() => rmSync(dossier, { recursive: true }));
  return join(dossier, 'memoire.json');
}

const annonce = (id, prix = 20) => ({
  id, titre: `Pull ${id}`, marque: 'Barbour', taille: 'M', etat: 'Bon état', prix, devise: 'EUR', photo: 'https://images1.vinted.net/1.webp', lien: `https://www.vinted.fr/items/${id}`,
});
const ids = (annonces) => annonces.map((a) => a.id);

test('une annonce n’est à juger que la première fois qu’on la voit', (t) => {
  const memoire = ouvrirMemoire(fichierVide(t));
  assert.deepEqual(ids(memoire.retenir(PULLS, [annonce(2), annonce(1)])), [2, 1]);
  assert.deepEqual(ids(memoire.retenir(PULLS, [annonce(3), annonce(2), annonce(1)])), [3]);
  assert.deepEqual(ids(memoire.connues(PULLS)), [3, 2, 1]);
});

test('une annonce dont le prix baisse est à juger de nouveau, pas si son prix monte', (t) => {
  const memoire = ouvrirMemoire(fichierVide(t));
  memoire.retenir(PULLS, [annonce(1, 20), annonce(2, 20)]);
  assert.deepEqual(ids(memoire.retenir(PULLS, [annonce(1, 15), annonce(2, 25)])), [1]);
  assert.deepEqual(memoire.connues(PULLS).map((a) => a.prix), [15, 25]);
});

test('chaque recherche a sa propre mémoire', (t) => {
  const memoire = ouvrirMemoire(fichierVide(t));
  memoire.retenir(PULLS, [annonce(1)]);
  assert.deepEqual(memoire.connues(VESTES), []);
  assert.deepEqual(ids(memoire.retenir(VESTES, [annonce(1)])), [1]);
});

test('une annonce signalée l’est pour toutes les recherches', (t) => {
  const memoire = ouvrirMemoire(fichierVide(t));
  assert.equal(memoire.dejaSignalee(1), false);
  memoire.signaler(1);
  assert.equal(memoire.dejaSignalee(1), true);
});

test('la mémoire survit à un redémarrage, sans rien garder d’inutile', (t) => {
  const fichier = fichierVide(t);
  const avant = ouvrirMemoire(fichier);
  avant.retenir(PULLS, [annonce(1)]);
  avant.signaler(1);
  avant.attente = [{ lien: PULLS, annonce: annonce(2), avis: { rabais: 60 }, pressee: true }];
  avant.enregistrer();
  const apres = ouvrirMemoire(fichier);
  assert.deepEqual(apres.connues(PULLS), [{ id: 1, titre: 'Pull 1', marque: 'Barbour', taille: 'M', etat: 'Bon état', prix: 20 }]);
  assert.equal(apres.dejaSignalee(1), true);
  assert.deepEqual(apres.attente, avant.attente);
  assert.deepEqual(readdirSync(join(fichier, '..')), ['memoire.json']);
});

test('la mémoire oublie les annonces les plus anciennes', (t) => {
  const fichier = fichierVide(t);
  const memoire = ouvrirMemoire(fichier);
  for (let id = 1; id <= 1600; id++) memoire.retenir(PULLS, [annonce(id)]);
  assert.equal(memoire.connues(PULLS).length, 1500);
  assert.equal(memoire.connues(PULLS)[0].id, 1600);
  for (let id = 1; id <= 6000; id++) memoire.signaler(id);
  memoire.enregistrer();
  assert.equal(memoire.dejaSignalee(1), false);
  assert.equal(memoire.dejaSignalee(6000), true);
  assert.ok(readFileSync(fichier).length < 300_000);
});

test('la mémoire d’une version précédente du bot, sans file d’attente, reste lisible', (t) => {
  const fichier = fichierVide(t);
  writeFileSync(fichier, JSON.stringify({ recherches: { [PULLS]: [annonce(1)] }, signalees: [1] }));
  const memoire = ouvrirMemoire(fichier);
  assert.deepEqual([ids(memoire.connues(PULLS)), memoire.dejaSignalee(1), memoire.attente], [[1], true, []]);
});

test('un fichier abîmé ne bloque pas le bot : il réapprend', (t) => {
  const fichier = fichierVide(t);
  for (const contenu of ['', '{"recherches":{"x":[', '[]', 'null', '{"recherches":3}']) {
    writeFileSync(fichier, contenu);
    assert.deepEqual(ouvrirMemoire(fichier).connues(PULLS), [], `contenu : ${contenu}`);
  }
});
