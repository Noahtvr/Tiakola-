import test from 'node:test';
import assert from 'node:assert/strict';
import { comparables, creerVinted, lireLien, Refus } from '../js/vinted.js';
import { annonceBrute, numeroMarque, ouvrirFauxVinted } from './faux-vinted.mjs';

const RECHERCHE = lireLien('https://www.vinted.fr/catalog?search_text=nike');
const API = '/svc-catalogue/items';

async function ouvrir(t, { souffle = 0 } = {}) {
  const faux = await ouvrirFauxVinted(t);
  return { faux, vinted: creerVinted({ adresse: () => faux.adresse, souffle }) };
}

test('une annonce arrive avec ce qu’il faut pour la juger : le prix payé, l’état, la taille, le lien', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.rayons.nike = [annonceBrute({ id: 10590400585, titre: ' nike black airforces ', prix: 39.99, marque: 'Nike', taille: '38' })];
  assert.deepEqual(await vinted.chercher(RECHERCHE), [{
    id: 10590400585, titre: 'nike black airforces', marque: 'Nike', taille: '38', etat: 'Très bon état',
    prix: 42.69, prixAffiche: 39.99, devise: 'EUR', photo: 'https://images1.vinted.net/t/10590400585/f800/1.webp?s=abc',
    lien: 'https://www.vinted.fr/items/10590400585-annonce',
  }]);
});

test('sans marque ni taille, le titre n’est pas pris pour une marque, ni l’état pour une taille', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.rayons.nike = [annonceBrute({ id: 1, titre: 'Comparatore centesimale', prix: 9, etat: 'Bon état' })];
  const [{ marque, taille, etat }] = await vinted.chercher(RECHERCHE);
  assert.deepEqual({ marque, taille, etat }, { marque: '', taille: '', etat: 'Bon état' });
});

test('une annonce dont le titre est juste la marque garde sa marque', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.rayons.nike = [annonceBrute({ id: 1, titre: 'Barbour ', prix: 50, marque: 'Barbour', taille: 'S' }), annonceBrute({ id: 2, titre: 'Barbour ', prix: 50, taille: 'S' })];
  assert.deepEqual((await vinted.chercher(RECHERCHE)).map(({ marque }) => marque), ['Barbour', '']);
});

test('une annonce affichée deux fois compte une fois, et une annonce sans prix ne gêne pas les autres', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  const seule = annonceBrute({ id: 1, titre: 'pull', prix: 9 });
  faux.rayons.nike = [seule, { ...seule, promoted: true }, { ...seule, id: 2, price: null, total_item_price: null }, annonceBrute({ id: 3, titre: 'veste', prix: 20 })];
  assert.deepEqual((await vinted.chercher(RECHERCHE)).map((a) => a.id), [1, 3]);
});

test('les pages suivantes se demandent par leur numéro', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.rayons.nike = Array.from({ length: 100 }, (_, i) => annonceBrute({ id: i + 1, titre: 'pull', prix: 9 }));
  assert.equal((await vinted.chercher(RECHERCHE)).length, 96);
  assert.deepEqual((await vinted.chercher(RECHERCHE, 2)).map((a) => a.id), [97, 98, 99, 100]);
});

test('le marché du pays est demandé, et chaque requête dit qu’elle vient d’un bot', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  await vinted.chercher(RECHERCHE);
  assert.equal(faux.demandes(API)[0].entetes.locale, 'fr-FR');
  assert.equal(faux.recu.length, 2);
  for (const { entetes } of faux.recu) assert.match(entetes['user-agent'], /^bot-/);
});

test('la page d’accueil n’est ouverte qu’une fois pour plusieurs recherches', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  await vinted.chercher(RECHERCHE);
  await vinted.chercher(RECHERCHE);
  assert.equal(faux.accueils, 1);
});

test('un jeton expiré est remplacé, et la recherche aboutit', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.rayons.nike = [annonceBrute({ id: 1, titre: 'pull', prix: 9 })];
  await vinted.chercher(RECHERCHE);
  faux.jeton = 'jeton-2';
  assert.equal((await vinted.chercher(RECHERCHE)).length, 1);
  assert.equal(faux.accueils, 2);
});

test('un jeton expiré est aussi reconnu quand Vinted l’annonce dans une réponse 200', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.pannes[API] = { statut: 200, corps: { code: 'UNAUTHORIZED', message: 'Authorization failed.' } };
  await assert.rejects(vinted.chercher(RECHERCHE), Refus);
  assert.equal(faux.accueils, 2);
});

test('un jeton refusé aussitôt donné n’est pas redemandé en boucle', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.pannes[API] = { statut: 401 };
  await assert.rejects(vinted.chercher(RECHERCHE), Refus);
  assert.equal(faux.accueils, 2);
});

for (const [cas, chemin, panne, repos] of [
  ['l’API répond 403', API, { statut: 403 }, 0],
  ['trop de requêtes, revenez dans deux minutes', API, { statut: 429, entetes: { 'retry-after': '120' } }, 120_000],
  ['une page anti-robot à la place des annonces', API, { statut: 200, corps: '<html>Vérification…</html>' }, 0],
  ['l’accueil répond 403', '/', { statut: 403 }, 0],
  ['l’accueil ne donne pas de jeton', '/', { statut: 200, corps: '<html>Vérification…</html>' }, 0],
]) {
  test(`un refus est reconnu comme tel, sans insister : ${cas}`, async (t) => {
    const { faux, vinted } = await ouvrir(t);
    faux.pannes[chemin] = panne;
    await assert.rejects(vinted.chercher(RECHERCHE), (erreur) => erreur instanceof Refus && erreur.repos === repos);
    assert.equal(faux.demandes(chemin).length, 1);
  });
}

for (const [cas, panne, explication] of [
  ['l’API a déménagé', { statut: 404 }, /mis à jour/],
  ['la réponse a changé de forme', { statut: 200, corps: { articles: [] } }, /mis à jour/],
  ['un filtre du lien est refusé', { statut: 400, corps: { message: 'price_to is invalid' } }, /filtre/],
  ['Vinted est en panne', { statut: 503 }, /503/],
]) {
  test(`une panne est expliquée, et ce n’est pas un refus : ${cas}`, async (t) => {
    const { faux, vinted } = await ouvrir(t);
    faux.pannes[API] = panne;
    await assert.rejects(vinted.chercher(RECHERCHE), (erreur) => !(erreur instanceof Refus) && explication.test(erreur.message));
  });
}

test('sans réseau, le message le dit', async () => {
  const vinted = creerVinted({ adresse: () => 'http://127.0.0.1:1', souffle: 0 });
  await assert.rejects(vinted.chercher(RECHERCHE), /injoignable/);
});

test('une connexion coupée en pleine réponse est une panne de réseau, pas un refus de Vinted', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.pannes[API] = { coupure: true };
  await assert.rejects(vinted.chercher(RECHERCHE), (erreur) => !(erreur instanceof Refus) && /injoignable/.test(erreur.message));
});

test('le bot souffle entre deux requêtes', async (t) => {
  const { faux, vinted } = await ouvrir(t, { souffle: 80 });
  await vinted.chercher(RECHERCHE);
  await vinted.chercher(RECHERCHE);
  const [accueil, premiere, seconde] = faux.recu.map((r) => r.quand);
  assert.ok(premiere - accueil >= 70, `${premiere - accueil} ms`);
  assert.ok(seconde - premiere >= 70, `${seconde - premiere} ms`);
});

const ANNONCE = { lien: 'https://www.vinted.fr/items/7-annonce' };

test('la fiche d’une annonce donne sa description, et les numéros de sa catégorie et de sa marque', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.rayons.nike = [annonceBrute({ id: 7, titre: 'pull', prix: 9, marque: 'Nike', categorie: '1812' })];
  faux.fiches[7] = { description: 'Petit trou à la manche.\nPorté deux fois.' };
  assert.deepEqual(await vinted.lireFiche(ANNONCE), {
    description: 'Petit trou à la manche.\nPorté deux fois.', disponible: true, categorie: '1812', marque: numeroMarque('Nike'),
  });
});

test('une annonce sans marque a une fiche sans numéro de marque', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  faux.rayons.nike = [annonceBrute({ id: 7, titre: 'pull', prix: 9, categorie: '1812' })];
  faux.fiches[7] = { description: 'Pull' };
  const { categorie, marque } = await vinted.lireFiche(ANNONCE);
  assert.deepEqual([categorie, marque], ['1812', '']);
});

for (const [cas, fiche] of [
  ['vendue', { description: 'Pull', vendue: true }],
  ['réservée', { description: 'Pull', reservee: true }],
  ['supprimée', undefined],
]) {
  test(`une annonce ${cas} entre-temps est signalée comme indisponible`, async (t) => {
    const { faux, vinted } = await ouvrir(t);
    if (fiche) faux.fiches[7] = fiche;
    assert.equal((await vinted.lireFiche(ANNONCE)).disponible, false);
  });
}

test('une fiche illisible ne fait pas perdre l’annonce', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  for (const panne of [{ statut: 200, corps: '<html>autre chose</html>' }, { statut: 500 }]) {
    faux.pannes['/items/7-annonce'] = panne;
    assert.deepEqual(await vinted.lireFiche(ANNONCE), { description: '', disponible: true, categorie: '', marque: '' });
  }
});

test('les annonces comparables sont celles de même catégorie, même marque et même état, avec les mots de la recherche', async (t) => {
  const { faux, vinted } = await ouvrir(t);
  const pull = { titre: 'pull', prix: 9, marque: 'Nike', categorie: '1812', etat: 'Bon état' };
  faux.rayons.nike = [{}, { categorie: '79' }, { marque: 'Adidas' }, { etat: 'Satisfaisant' }, { taille: 'XXL' }].map((difference, i) => annonceBrute({ id: i + 1, ...pull, ...difference }));
  faux.rayons.adidas = [annonceBrute({ id: 6, ...pull })];
  const cible = lireLien('https://www.vinted.fr/catalog?search_text=nike&size_ids[]=208&price_to=10&status_ids[]=2');
  const fiche = { categorie: '1812', marque: numeroMarque('Nike') };
  const trouver = async (options) => (await vinted.chercher(comparables(cible, { etat: 'Bon état' }, fiche, options))).map((a) => a.id);
  assert.deepEqual(await trouver(), [1, 5]);
  assert.deepEqual(await trouver({ texte: false }), [1, 5, 6]);
});

test('sans numéro de marque, ou dans une autre langue, les comparables se cherchent avec ce qu’on sait', () => {
  const { site, demande } = comparables(lireLien('https://www.vinted.de/catalog?brand_ids[]=53'), { etat: 'Sehr gut' }, { categorie: '1812', marque: '' });
  assert.equal(site, 'vinted.de');
  assert.deepEqual(Object.fromEntries(demande), { order: 'newest_first', per_page: '96', 'attribute_ids[catalog]': '1812' });
});
