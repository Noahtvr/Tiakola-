import test from 'node:test';
import assert from 'node:assert/strict';
import { lireReglages } from '../js/ronde.js';

const lien = 'https://www.vinted.fr/catalog?search_text=levis%20501';

test('ce qui n’est pas réglé prend une valeur raisonnable', () => {
  const { cibles, ...regles } = lireReglages({ recherches: [{ nom: 'Levi’s', lien }] });
  assert.deepEqual(regles, { remise: 40, gain: 10, selection: 5, pause: 3, motsExclus: [] });
  assert.deepEqual([cibles.length, cibles[0].nom, cibles[0].lien, cibles[0].site], [1, 'Levi’s', lien, 'vinted.fr']);
});

test('une recherche sans nom prend celui de ses mots, ou son numéro', () => {
  const { cibles } = lireReglages({ recherches: [{ lien }, { lien: 'https://www.vinted.fr/catalog?brand_ids[]=53' }] });
  assert.deepEqual(cibles.map((c) => c.nom), ['levis 501', 'Recherche 2']);
});

test('un réglage inutilisable est expliqué, plutôt que de laisser le bot tourner pour rien', () => {
  const avec = (reglages) => () => lireReglages({ recherches: [{ lien }], ...reglages });
  assert.throws(avec({ recherches: [] }), /au moins une recherche/);
  assert.throws(avec({ recherches: undefined }), /au moins une recherche/);
  assert.throws(avec({ recherches: [{ lien: 'https://www.leboncoin.fr' }] }), /leboncoin.*Vinted/);
  for (const nom of ['remise', 'gain', 'selection', 'pause']) {
    for (const valeur of ['quarante', '40 %', null, NaN, -1]) assert.throws(avec({ [nom]: valeur }), new RegExp(`« ${nom} ».*nombre`), `${nom} : ${valeur}`);
  }
  assert.throws(avec({ motsExclus: 'réservé' }), /« motsExclus ».*liste/);
});

test('deux minutes de pause au minimum, pour ne pas harceler Vinted', () => {
  assert.equal(lireReglages({ recherches: [{ lien }], pause: 0.1 }).pause, 2);
  assert.equal(lireReglages({ recherches: [{ lien }], pause: 15 }).pause, 15);
});

test('les réglages livrés avec le bot sont utilisables', async () => {
  const { default: livres } = await import('../reglages.js');
  const { cibles, motsExclus } = lireReglages(livres);
  assert.ok(cibles.length > 0 && motsExclus.length > 0);
});
