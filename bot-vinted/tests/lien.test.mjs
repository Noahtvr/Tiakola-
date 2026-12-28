import test from 'node:test';
import assert from 'node:assert/strict';
import { lireLien } from '../js/vinted.js';

const demande = (lien) => Object.fromEntries(lireLien(lien).demande);

test('un lien copié depuis Vinted garde tous ses filtres, sous les noms que l’API attend', () => {
  const lien = 'https://www.vinted.fr/catalog?search_text=nike%20tech&catalog[]=1206&catalog[]=79'
    + '&brand_ids[]=53&size_ids[]=208&size_ids[]=209&status_ids[]=6&color_ids[]=1&material_ids[]=44'
    + '&price_from=10&price_to=60&currency=EUR';
  assert.deepEqual(demande(lien), {
    order: 'newest_first',
    per_page: '96',
    search_text: 'nike tech',
    'attribute_ids[catalog]': '1206,79',
    'attribute_ids[brand]': '53',
    'attribute_ids[size]': '208,209',
    'attribute_ids[status]': '6',
    'attribute_ids[color]': '1',
    'attribute_ids[material]': '44',
  });
});

test('la catégorie ou la marque peuvent être dans l’adresse elle-même', () => {
  assert.equal(demande('https://www.vinted.fr/catalog/1206-vestes?price_to=50')['attribute_ids[catalog]'], '1206');
  assert.equal(demande('https://www.vinted.fr/brand/53-nike')['attribute_ids[brand]'], '53');
});

test('un filtre écrit sans crochets n’est pas perdu en silence', () => {
  assert.equal(demande('https://www.vinted.fr/catalog?search_text=lego&size_ids=208')['attribute_ids[size]'], '208');
});

test('les plus récentes d’abord, même si le lien était trié autrement ou ouvert à la page 3', () => {
  const lue = demande('https://www.vinted.fr/catalog?search_text=lego&order=price_low_to_high&page=3&time=1793318912&search_id=42');
  assert.deepEqual(lue, { order: 'newest_first', per_page: '96', search_text: 'lego' });
});

test('les prix du lien ne limitent pas ce que le bot lit : il apprendrait que rien ne dépasse le maximum', () => {
  const prix = (suite) => { const { prixMin, prixMax } = lireLien(`https://www.vinted.fr/catalog?search_text=lego${suite}`); return [prixMin, prixMax]; };
  assert.deepEqual(demande('https://www.vinted.fr/catalog?search_text=lego&price_from=10&price_to=60&currency=EUR'), demande('https://www.vinted.fr/catalog?search_text=lego'));
  assert.deepEqual(prix('&price_from=10&price_to=60'), [10, 60]);
  assert.deepEqual(prix('&price_to=12,50'), [0, 12.5]);
  assert.deepEqual(prix(''), [0, Infinity]);
  assert.deepEqual(prix('&price_from=&price_to='), [0, Infinity]);
});

test('le pays vient du lien', () => {
  assert.equal(lireLien('https://www.vinted.fr/catalog?search_text=lego').site, 'vinted.fr');
  assert.equal(lireLien('https://vinted.be/catalog?search_text=lego').site, 'vinted.be');
  assert.equal(lireLien('https://www.vinted.co.uk/catalog?search_text=lego').site, 'vinted.co.uk');
});

for (const [cas, lien] of [
  ['du texte', 'levis 501'],
  ['un autre site', 'https://www.leboncoin.fr/recherche?text=levis'],
  ['un site qui imite Vinted', 'https://www.vinted.fr.exemple.com/catalog?search_text=levis'],
  ['une annonce au lieu d’une recherche', 'https://www.vinted.fr/items/10590400585-nike-black-airforces'],
  ['une recherche sans aucun filtre', 'https://www.vinted.fr/catalog?order=newest_first'],
  ['rien qu’un prix : ce serait tout Vinted', 'https://www.vinted.fr/catalog?price_to=10'],
]) {
  test(`un lien inutilisable est refusé en le nommant : ${cas}`, () => {
    assert.throws(() => lireLien(lien), (erreur) => erreur.message.includes(lien));
  });
}
