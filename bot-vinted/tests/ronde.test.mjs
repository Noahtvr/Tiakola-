import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { annonceBrute, ouvrirFauxVinted } from './faux-vinted.mjs';
import { creerVinted } from '../js/vinted.js';
import { ouvrirMemoire } from '../js/memoire.js';
import { creerRonde, lireReglages } from '../js/ronde.js';

const MINUTE = 60_000;
const API = '/svc-catalogue/items';
/** Une demande d'annonces comparables se reconnaît à son filtre de catégorie. */
const estComparaison = (params) => 'attribute_ids[catalog]' in params;

let suivant = 1;
/** Des annonces ordinaires, entre 40 et 60 €. */
const banales = (nombre, details) => Array.from({ length: nombre }, (_, i) => annonceBrute({ id: suivant++, titre: 'Veste Barbour', prix: 40 + (i * 7) % 21, ...details }));
/** Une annonce à prix cassé, avec sa page. */
function cassee(faux, prix, { fiche, ...details } = {}) {
  const annonce = annonceBrute({ id: suivant++, titre: 'Veste Barbour', prix, ...details });
  faux.fiches[annonce.id] = { description: 'Comme neuve.', ...fiche };
  return annonce;
}

/** Un bot complet sur un faux Vinted. `alertes` et `messages` : ce que reçoit une messagerie ; `affiche` : le terminal. */
async function preparer(t, { reglages, noms = ['barbour'], filtres = '', canaux = [] } = {}) {
  const faux = await ouvrirFauxVinted(t);
  const dossier = mkdtempSync(join(tmpdir(), 'bot-vinted-'));
  t.after(() => rmSync(dossier, { recursive: true }));
  const fichier = join(dossier, 'memoire.json');
  const alertes = [], messages = [], affiche = [];
  const espion = { nom: 'Espion', dire: async (texte) => { messages.push(texte); }, envoyer: async (affaire) => { alertes.push(affaire); } };
  const demarrer = ({ voulues = noms, ...changes } = {}) => creerRonde({
    reglages: lireReglages({ recherches: voulues.map((nom) => ({ nom, lien: `https://www.vinted.fr/catalog?search_text=${nom}${filtres}` })), ...reglages, ...changes }),
    vinted: creerVinted({ adresse: () => faux.adresse, souffle: 0 }),
    memoire: ouvrirMemoire(fichier),
    canaux: [...canaux, espion],
    afficher: (texte) => affiche.push(texte),
  });
  const pages = () => faux.demandes(API).filter((d) => !estComparaison(d.params)).map((d) => Number(d.params.page));
  return { faux, alertes, messages, affiche, demarrer, ronde: demarrer(), pages };
}
const ids = (alertes) => alertes.map((a) => a.annonce.id);

test('au premier passage, le bot apprend sur cinq pages et signale les affaires, la meilleure d’abord', async (t) => {
  const { faux, ronde, alertes, pages } = await preparer(t);
  const affaires = [20, 12, 18, 14].map((prix) => cassee(faux, prix));
  faux.rayons.barbour = [...banales(300), ...affaires, ...banales(300)];
  assert.equal(await ronde(), 3 * MINUTE);
  assert.deepEqual(pages(), [1, 2, 3, 4, 5]);
  assert.deepEqual(ids(alertes), [affaires[1].id, affaires[3].id, affaires[2].id, affaires[0].id]);
  assert.equal(alertes[0].recherche, 'barbour');
  assert.ok(alertes[0].avis.rabais > 70, `rabais : ${alertes[0].avis.rabais}`);
});

test('le bot vérifie d’abord les plus gros rabais, pas les plus grosses économies : un prix élevé est souvent mal estimé', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const manteau = { titre: 'Manteau Barbour', categorie: '1208' };
  const manteaux = banales(100).map((_, i) => annonceBrute({ id: suivant++, prix: 180 + i % 40, ...manteau }));
  const tentants = Array.from({ length: 15 }, (_, i) => cassee(faux, 124 + i / 4, manteau)); // 75 € de moins, mais pas 40 %
  const veste = cassee(faux, 18);
  faux.rayons.barbour = [...tentants, veste, ...banales(150), ...manteaux];
  await ronde();
  assert.deepEqual(ids(alertes), [veste.id]);
});

const MANTEAU = { categorie: '1208' };
/** Des affaires, de la meilleure à la moins bonne, rangées dans cinq catégories : dans une seule, elles ne seraient plus rares. */
const RAYONS = ['1206', '1208', '1210', '1212', '1214'].map((categorie) => ({ categorie }));
const affairesDe = (faux, nombre, prix = 8, rayons = RAYONS) => Array.from({ length: nombre }, (_, i) => cassee(faux, prix + i / 4, rayons[i % rayons.length]));
const fonds = (rayons = RAYONS) => rayons.flatMap((rayon) => banales(95, rayon));
/** Une horloge que le test avance à la main. */
function horloge(t) {
  const depart = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: depart });
  return (minutes) => t.mock.timers.setTime(depart + minutes * MINUTE);
}

test('au premier passage, le bot ouvre quinze pages d’annonces ; les suivantes attendent un quart d’heure', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const affaires = affairesDe(faux, 18), attendues = affaires.map(({ id }) => id), aller = horloge(t);
  faux.rayons.barbour = [...affaires, ...fonds()];
  await ronde();
  assert.deepEqual(ids(alertes), attendues.slice(0, 15));
  aller(14);
  await ronde();
  assert.equal(alertes.length, 15);
  aller(16);
  await ronde();
  assert.deepEqual(ids(alertes), attendues);
});

/** Le bot après son premier passage : quinze affaires signalées, trois en attente dans deux recherches. */
async function apresQuinzePages(t) {
  const bot = await preparer(t, { noms: ['barbour', 'veste'] });
  const { faux, ronde, alertes } = bot;
  const barbour = affairesDe(faux, 9), veste = affairesDe(faux, 9, 12), aller = horloge(t);
  faux.rayons.barbour = [...barbour, ...fonds()];
  faux.rayons.veste = [...veste, ...fonds()];
  await ronde();
  assert.equal(alertes.length, 15);
  const autres = ['1216', '1218'].map((categorie) => ({ categorie }));
  const nouvelles = affairesDe(faux, 6, 14, autres);
  faux.rayons.barbour.unshift(...nouvelles, ...fonds(autres).slice(0, 80));
  faux.rayons.barbour.push(...fonds(autres));
  return { ...bot, aller, nouvelles, enAttente: [veste[7], barbour[8], veste[8]] };
}

test('cinq pages restent libres pour les nouvelles affaires, qui passent avant toutes celles qui attendent', async (t) => {
  const { ronde, alertes, aller, nouvelles, enAttente } = await apresQuinzePages(t);
  aller(3);
  await ronde();
  assert.deepEqual(ids(alertes.slice(15)), nouvelles.slice(0, 5).map(({ id }) => id));
  aller(16);
  await ronde();
  // La sixième nouvelle compte comme le tour de Barbour : l'autre recherche passe ensuite.
  assert.deepEqual(ids(alertes.slice(20)), [nouvelles[5], ...enAttente].map(({ id }) => id));
});

test('si Vinted refuse la vingtième page, les nouvelles affaires suivantes partent sans vérification, sans attendre', async (t) => {
  const { faux, ronde, alertes, aller, nouvelles } = await apresQuinzePages(t);
  faux.pannes[nouvelles[4].url] = { statut: 429 };
  aller(3);
  await ronde();
  assert.deepEqual(alertes.slice(15).map((a) => a.annonce.id), nouvelles.map(({ id }) => id));
  assert.deepEqual(alertes.slice(15).map((a) => a.verifiee), [true, true, true, true, false, false]);
});

test('la meilleure annonce de chaque recherche passe d’abord : une recherche pleine de faux rabais ne bloque pas les autres', async (t) => {
  const { faux, ronde, alertes } = await preparer(t, { noms: ['barbour', 'veste'] });
  const affaires = affairesDe(faux, 16), seule = cassee(faux, 18);
  faux.rayons.barbour = [...affaires, ...fonds()];
  faux.rayons.veste = [seule, ...fonds()];
  await ronde();
  assert.deepEqual(alertes.slice(0, 3).map((a) => [a.recherche, a.annonce.id]), [['barbour', affaires[0].id], ['veste', seule.id], ['barbour', affaires[1].id]]);
});

test('quarante annonces attendent au plus : les moins prometteuses n’occupent pas le bot des heures', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const rayons = Array.from({ length: 12 }, (_, i) => ({ categorie: String(1206 + 2 * i) })), aller = horloge(t);
  const affaires = affairesDe(faux, 44, 5, rayons);
  faux.rayons.barbour = [...affaires, ...fonds(rayons)];
  for (const minutes of [0, 16, 32, 48, 64]) {
    aller(minutes);
    await ronde();
  }
  assert.deepEqual(ids(alertes), affaires.slice(0, 40).map(({ id }) => id));
});

test('une annonce qui attend son tour n’est pas signalée deux fois si son prix baisse entre-temps', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const affaires = affairesDe(faux, 16), derniere = affaires.at(-1), aller = horloge(t);
  faux.rayons.barbour = [...affaires, ...fonds()];
  await ronde();
  faux.rayons.barbour[15] = annonceBrute({ id: derniere.id, titre: 'Veste Barbour', prix: 7, categorie: '1206' });
  aller(3);
  await ronde();
  assert.deepEqual(alertes.slice(15).map(({ annonce }) => [annonce.id, annonce.prixAffiche]), [[derniere.id, 7]]);
  aller(16);
  await ronde();
  assert.equal(alertes.length, 16);
});

test('quand Vinted ferme ses pages d’annonces, seules les nouvelles affaires partent sans vérification ; les autres attendent', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const affaires = affairesDe(faux, 3), aller = horloge(t);
  const manteaux = Array.from({ length: 16 }, (_, i) => annonceBrute({ id: suivant++, titre: 'Veste Barbour', prix: 95 + i, categorie: '1220' }));
  faux.rayons.barbour = [...affaires, ...fonds(), ...manteaux];
  faux.pannes[affaires[1].url] = { statut: 429 };
  assert.equal(await ronde(), 3 * MINUTE);
  assert.deepEqual(alertes.map((a) => [a.annonce.id, a.verifiee]), [[affaires[0].id, true]]);
  delete faux.pannes[affaires[1].url];
  // Le manteau est à un tiers sous le prix de la recherche : prometteur, mais pas encore une affaire.
  const nouvelle = cassee(faux, 12), manteau = cassee(faux, 32, { categorie: '1220' });
  faux.rayons.barbour.unshift(nouvelle, manteau);
  aller(3);
  await ronde();
  assert.deepEqual(alertes.slice(1).map((a) => [a.annonce.id, a.verifiee]), [[nouvelle.id, false]]);
  assert.equal(faux.demandes(affaires[2].url).length + faux.demandes(nouvelle.url).length + faux.demandes(manteau.url).length, 0);
  aller(21);
  await ronde();
  assert.deepEqual(alertes.slice(2).map((a) => [a.annonce.id, a.verifiee]), [[affaires[1].id, true], [affaires[2].id, true], [manteau.id, true]]);
});

test('si Vinted refuse une comparaison, le bot s’arrête aussitôt, et reprend plus tard où il en était', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const affaires = affairesDe(faux, 3);
  faux.rayons.barbour = [...affaires, ...fonds()];
  faux.pannes[API] = (url) => (url.searchParams.has('attribute_ids[catalog]') ? { statut: 429 } : null);
  assert.equal(await ronde(), 10 * MINUTE);
  assert.equal(faux.demandes(API).filter((d) => estComparaison(d.params)).length, 1);
  assert.deepEqual(alertes, []);
  delete faux.pannes[API];
  assert.equal(await ronde(), 3 * MINUTE);
  assert.deepEqual(alertes.map((a) => [a.annonce.id, a.verifiee]), affaires.map(({ id }) => [id, true]));
});

test('si Vinted refuse une recherche, le bot n’ouvre plus rien, et garde les affaires déjà repérées', async (t) => {
  const { faux, ronde, alertes } = await preparer(t, { noms: ['barbour', 'veste'] });
  const affaire = cassee(faux, 12);
  faux.rayons.barbour = [affaire, ...banales(200)];
  faux.rayons.veste = banales(20);
  faux.pannes[API] = (url) => (url.searchParams.get('search_text') === 'veste' ? { statut: 429 } : null);
  assert.equal(await ronde(), 10 * MINUTE);
  assert.equal(faux.demandes(affaire.url).length, 0);
  delete faux.pannes[API];
  await ronde();
  assert.deepEqual(ids(alertes), [affaire.id]);
});

/** Des gilets, entre 10 et 16 €. Le vendeur peut les appeler « veste » : seule la catégorie les distingue. */
const GILET = { categorie: '1207' };
const gilets = (nombre, titre = 'Veste Barbour') => Array.from({ length: nombre }, (_, i) => annonceBrute({ id: suivant++, titre, prix: 10 + i % 7, ...GILET }));

test('une annonce moins chère que la recherche, mais au prix de sa catégorie, n’est pas signalée', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  faux.rayons.barbour = [...banales(400), ...gilets(16)];
  await ronde();
  assert.deepEqual(alertes, []);
  const gilet = cassee(faux, 13, GILET), veste = cassee(faux, 12.5);
  faux.rayons.barbour.unshift(gilet, veste);
  await ronde();
  assert.deepEqual(alertes.map(({ annonce, verifiee }) => [annonce.id, verifiee]), [[veste.id, true]]);
  const { habituel, annonces, plusCheres } = alertes[0].avis;
  assert.ok(habituel > 45 && habituel < 60, `les vestes valent 53 € environ, protection comprise, pas ${habituel}`);
  assert.equal(annonces, 95); // la première page des vestes, sans l'annonce elle-même
  assert.equal(plusCheres, 95);
});

test('le bot compare d’abord avec les mots de la recherche : un 501 vaut plus qu’un autre jean de la marque', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  faux.rayons.ailleurs = banales(100).map((a) => annonceBrute({ id: a.id, titre: 'Veste', prix: 10 + a.id % 7 }));
  faux.rayons.barbour = banales(100);
  await ronde();
  const affaire = cassee(faux, 15);
  faux.rayons.barbour.unshift(affaire);
  await ronde();
  assert.deepEqual(ids(alertes), [affaire.id]);
});

test('quand les mots de la recherche laissent trop peu d’annonces comparables, le bot compare sans eux', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  faux.rayons.barbour = banales(100);
  faux.rayons.ailleurs = gilets(40, 'Gilet').map((a) => annonceBrute({ id: a.id, titre: a.title, prix: 20 + a.id % 5, ...GILET }));
  await ronde();
  const normale = cassee(faux, 19, GILET), affaire = cassee(faux, 8, GILET);
  faux.rayons.barbour.unshift(normale, affaire);
  await ronde();
  assert.deepEqual(alertes.map(({ annonce, verifiee, avis }) => [annonce.id, verifiee, avis.annonces]), [[affaire.id, true, 41]]);
});

test('une annonce au prix courant n’est pas signalée parce que son titre est bourré de mots-clés', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const mots = ['premium', 'straight', 'vintage', 'streetwear'];
  faux.rayons.barbour = [...mots.flatMap((mot) => banales(10).map((a, i) => annonceBrute({ id: suivant++, titre: `Veste Barbour ${mot}`, prix: 60 + i }))), ...banales(400)];
  await ronde();
  const bourree = cassee(faux, 40, { titre: `Veste Barbour ${mots.join(' ')}` });
  faux.rayons.barbour.unshift(bourree);
  await ronde();
  assert.equal(faux.demandes(bourree.url).length, 1);
  assert.deepEqual(alertes, []);
});

test('le premier tri est large : une affaire que la recherche seule sous-estime est vérifiée, puis signalée', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const manteaux = Array.from({ length: 16 }, (_, i) => annonceBrute({ id: suivant++, titre: 'Veste Barbour', prix: 95 + i, ...MANTEAU }));
  faux.rayons.barbour = [...banales(400), ...manteaux];
  await ronde();
  assert.deepEqual(alertes, []);
  // Un tiers sous le prix de la recherche : trop peu pour être signalées d'office.
  const manteau = cassee(faux, 32, MANTEAU), veste = cassee(faux, 32), inconnue = cassee(faux, 32, { categorie: '9999' });
  faux.rayons.barbour.unshift(manteau, veste, inconnue);
  await ronde();
  assert.deepEqual(ids(alertes), [manteau.id]);
  assert.ok(alertes[0].avis.rabais > 60, `rabais : ${alertes[0].avis.rabais}`);
  assert.equal(faux.demandes(veste.url).length + faux.demandes(inconnue.url).length, 2);
});

test('sans comparaison possible, l’affaire est signalée quand même, et l’alerte le sait', async (t) => {
  const { faux, ronde, alertes, affiche } = await preparer(t);
  faux.rayons.barbour = banales(100);
  await ronde();
  const unique = cassee(faux, 12, { categorie: '9999' });
  faux.rayons.barbour.unshift(unique);
  await ronde();
  const autre = cassee(faux, 12);
  faux.rayons.barbour.unshift(autre);
  faux.pannes[API] = (url) => (url.searchParams.has('attribute_ids[catalog]') ? { statut: 503 } : null);
  assert.equal(await ronde(), 3 * MINUTE);
  assert.deepEqual(alertes.map(({ annonce, verifiee, avis }) => [annonce.id, verifiee, avis.annonces > 95]), [[unique.id, false, true], [autre.id, false, true]]);
  assert.doesNotMatch(affiche.join('\n'), /503/);
});

test('un prix maximum dans le lien trie les alertes, sans fausser les prix appris', async (t) => {
  const { faux, ronde, alertes } = await preparer(t, { filtres: '&price_from=12&price_to=30', reglages: { selection: 20 } });
  faux.rayons.barbour = banales(200).map((a) => annonceBrute({ id: a.id, titre: 'Veste Barbour', prix: 100 + a.id % 20 }));
  await ronde();
  const affaires = [9, 10, 11, 12, 30, 31].map((prix) => cassee(faux, prix));
  faux.rayons.barbour.unshift(...affaires);
  await ronde();
  assert.deepEqual(ids(alertes), [affaires[3].id, affaires[4].id]);
  assert.ok(alertes[0].avis.habituel > 100, `habituel : ${alertes[0].avis.habituel}`);
});

test('au premier passage, les mots rares d’un titre ne cachent pas une affaire', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const affaire = cassee(faux, 20, { titre: 'Veste Barbour Bedale olive 1989 C42 tartan' });
  faux.rayons.barbour = [...banales(100), affaire, ...banales(100)];
  await ronde();
  assert.deepEqual(ids(alertes), [affaire.id]);
});

test('ensuite une page suffit, et chaque nouvelle affaire est signalée une seule fois', async (t) => {
  const { faux, ronde, alertes, pages } = await preparer(t);
  faux.rayons.barbour = banales(200);
  await ronde();
  assert.deepEqual(ids(alertes), []);
  faux.recu.length = 0;
  const affaire = cassee(faux, 15);
  faux.rayons.barbour.unshift(...banales(3), affaire, ...banales(2));
  await ronde();
  await ronde();
  assert.deepEqual(ids(alertes), [affaire.id]);
  assert.deepEqual(pages(), [1, 1]);
});

test('après une longue absence, le bot remonte jusqu’aux annonces déjà vues et signale les affaires manquées', async (t) => {
  const { faux, ronde, alertes, pages } = await preparer(t);
  faux.rayons.barbour = banales(200);
  await ronde();
  faux.recu.length = 0;
  const affaires = [12, 13, 14, 15].map((prix) => cassee(faux, prix));
  faux.rayons.barbour.unshift(...banales(100), ...affaires, ...banales(40));
  await ronde();
  assert.deepEqual(pages(), [1, 2]);
  assert.deepEqual(ids(alertes), affaires.map(({ id }) => id));
});

test('une petite recherche est lue en entier, sans doublon', async (t) => {
  const { faux, ronde, pages, affiche } = await preparer(t);
  faux.rayons.barbour = banales(100);
  faux.rayons.barbour.splice(96, 0, faux.rayons.barbour[95]); // la page a glissé d'une annonce pendant la lecture
  await ronde();
  assert.deepEqual(pages(), [1, 2, 3]);
  assert.match(affiche.join('\n'), /barbour.*100 annonces/);
});

test('le bot redémarré se souvient de ce qu’il a vu et signalé', async (t) => {
  const { faux, demarrer, alertes, pages } = await preparer(t);
  faux.rayons.barbour = [cassee(faux, 15), ...banales(200)];
  await demarrer()();
  assert.equal(alertes.length, 1);
  faux.recu.length = 0;
  const nouvelle = cassee(faux, 14);
  faux.rayons.barbour.unshift(nouvelle);
  await demarrer()();
  assert.deepEqual(ids(alertes.slice(1)), [nouvelle.id]);
  assert.deepEqual(pages(), [1]);
});

test('le bot redémarré reprend sa file d’attente, sans les recherches retirées des réglages', async (t) => {
  const { faux, demarrer, alertes } = await preparer(t, { noms: ['barbour', 'veste'] });
  const affaires = affairesDe(faux, 17), vestes = affairesDe(faux, 17, 9);
  faux.rayons.barbour = [...affaires, ...fonds()];
  faux.rayons.veste = [...vestes, ...fonds()];
  await demarrer()();
  assert.equal(alertes.length, 15);
  await demarrer({ voulues: ['barbour'] })();
  assert.deepEqual(alertes.slice(15).map((a) => [a.recherche, a.annonce.id]), affaires.slice(8).map(({ id }) => ['barbour', id]));
});

test('un mot exclu ajouté aux réglages vaut aussi pour les annonces qui attendaient déjà', async (t) => {
  const { faux, demarrer, alertes } = await preparer(t);
  const affaires = affairesDe(faux, 17), exclue = cassee(faux, 13, { titre: 'Veste Barbour sans manches', categorie: '1210' });
  faux.rayons.barbour = [...affaires, exclue, ...fonds()];
  await demarrer()();
  assert.equal(alertes.length, 15);
  await demarrer({ motsExclus: ['sans manches'] })();
  assert.deepEqual(ids(alertes.slice(15)), affaires.slice(15).map(({ id }) => id));
});

test('une annonce trouvée par deux recherches n’est signalée qu’une fois', async (t) => {
  const { faux, ronde, alertes } = await preparer(t, { noms: ['barbour', 'veste'] });
  const affaire = cassee(faux, 15);
  faux.rayons.barbour = [affaire, ...banales(100)];
  faux.rayons.veste = [affaire, ...banales(100)];
  await ronde();
  assert.deepEqual(ids(alertes), [affaire.id]);
});

test('une baisse de prix peut faire d’une annonce connue une affaire', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const annonce = cassee(faux, 50);
  faux.rayons.barbour = [annonce, ...banales(100)];
  await ronde();
  assert.deepEqual(ids(alertes), []);
  faux.rayons.barbour[0] = annonceBrute({ id: annonce.id, titre: annonce.title, prix: 15 });
  await ronde();
  assert.deepEqual(ids(alertes), [annonce.id]);
});

test('l’alerte donne la description, et une annonce déjà partie n’est pas signalée', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const vendue = cassee(faux, 10, { fiche: { vendue: true } }), reservee = cassee(faux, 11, { fiche: { reservee: true } });
  const retiree = cassee(faux, 12), libre = cassee(faux, 13, { fiche: { description: 'Portée deux fois.' } });
  delete faux.fiches[retiree.id];
  faux.rayons.barbour = [vendue, reservee, retiree, libre, ...banales(200)];
  await ronde();
  assert.deepEqual(alertes.map((a) => [a.annonce.id, a.description]), [[libre.id, 'Portée deux fois.']]);
});

test('si Vinted refuse la page d’une annonce, l’alerte part sans description, le bot n’insiste pas et le dit', async (t) => {
  const { faux, ronde, alertes, affiche } = await preparer(t);
  faux.rayons.barbour = banales(200);
  await ronde();
  const affaires = [12, 13].map((prix) => cassee(faux, prix));
  for (const { url } of affaires) faux.pannes[url] = { statut: 403 };
  faux.rayons.barbour.unshift(...affaires);
  assert.equal(await ronde(), 3 * MINUTE);
  assert.deepEqual(alertes.map((a) => [a.annonce.id, a.description]), affaires.map(({ id }) => [id, '']));
  assert.equal(affaires.reduce((n, { url }) => n + faux.demandes(url).length, 0), 1);
  assert.equal(affiche.filter((texte) => /ne montre plus ses pages d'annonces jusqu'à \d\d:\d\d/.test(texte)).length, 1);
});

test('après un refus, le bot rouvre les pages d’annonces au bout de vingt minutes', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  faux.rayons.barbour = banales(200);
  await ronde();
  const affaires = [12, 13, 14].map((prix) => cassee(faux, prix)), [refusee, sautee, relue] = affaires;
  faux.pannes[refusee.url] = { statut: 429 };
  const depart = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: depart });
  for (const [affaire, minutes] of [[refusee, 0], [sautee, 19], [relue, 21]]) {
    t.mock.timers.setTime(depart + minutes * MINUTE);
    faux.rayons.barbour.unshift(affaire);
    await ronde();
  }
  assert.deepEqual(affaires.map(({ url }) => faux.demandes(url).length), [1, 0, 1]);
  assert.deepEqual(alertes.map((a) => a.verifiee), [false, false, true]);
});

test('si la page d’une annonce est en panne, l’alerte part quand même', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const affaire = cassee(faux, 12);
  faux.pannes[affaire.url] = { coupure: true };
  faux.rayons.barbour = [affaire, ...banales(200)];
  await ronde();
  assert.deepEqual(alertes.map((a) => [a.annonce.id, a.description]), [[affaire.id, '']]);
});

test('un titre qui contient un mot exclu n’est jamais signalé', async (t) => {
  const { faux, ronde, alertes } = await preparer(t, { reglages: { motsExclus: ['Réservé', 'pour pièces', 'hs'] } });
  const titres = ['Veste Barbour RESERVÉ Léa', 'Veste Barbour pour pièces', 'Veste Barbour HS'];
  const gardee = cassee(faux, 12, { titre: 'Veste Barbour thsirt pièces' });
  faux.rayons.barbour = [...titres.map((titre) => cassee(faux, 10, { titre })), gardee, ...banales(200)];
  await ronde();
  assert.deepEqual(ids(alertes), [gardee.id]);
});

test('les mots exclus livrés avec le bot épargnent les couleurs et les styles : « blanc cassé », jean troué', async (t) => {
  const { default: { motsExclus } } = await import('../reglages.js');
  const { faux, ronde, alertes } = await preparer(t, { reglages: { motsExclus } });
  const [casse, troue, dechire] = ['blanc cassé', 'jean troué', 'jean déchiré'].map((suite, i) => cassee(faux, 12 + i, { titre: `Veste Barbour ${suite}` }));
  faux.rayons.barbour = [casse, troue, dechire, cassee(faux, 11, { titre: 'Veste Barbour zip à réparer' }), ...banales(200)];
  await ronde();
  assert.deepEqual(ids(alertes), [casse.id, troue.id, dechire.id]);
});

test('une recherche en erreur n’arrête pas les autres', async (t) => {
  const { faux, ronde, alertes, affiche } = await preparer(t, { noms: ['cassee', 'barbour'] });
  faux.rayons.cassee = 400;
  const affaire = cassee(faux, 15);
  faux.rayons.barbour = [affaire, ...banales(100)];
  assert.equal(await ronde(), 3 * MINUTE);
  assert.deepEqual(ids(alertes), [affaire.id]);
  assert.match(affiche.join('\n'), /cassee.*filtre/);
});

test('une messagerie en panne n’empêche pas les autres de recevoir l’alerte', async (t) => {
  const muette = { nom: 'Muette', dire: async () => {}, envoyer: async () => { throw new Error('injoignable (ECONNRESET)'); } };
  const { faux, ronde, alertes, affiche } = await preparer(t, { canaux: [muette] });
  faux.rayons.barbour = [cassee(faux, 15), ...banales(100)];
  await ronde();
  assert.equal(alertes.length, 1);
  assert.match(affiche.join('\n'), /Muette.*injoignable/);
});

test('trop peu d’annonces pour connaître les prix : le bot le dit', async (t) => {
  const { faux, ronde, affiche } = await preparer(t);
  faux.rayons.barbour = banales(8);
  await ronde();
  assert.match(affiche.join('\n'), /barbour.*8 annonces.*15/s);
});

test('quand Vinted refuse, le bot arrête aussitôt et attend de plus en plus longtemps', async (t) => {
  const { faux, ronde } = await preparer(t, { noms: ['barbour', 'veste'] });
  faux.rayons.barbour = banales(20);
  faux.pannes[API] = { statut: 403 };
  const attentes = [];
  for (let i = 0; i < 6; i++) attentes.push(await ronde() / MINUTE);
  assert.deepEqual(attentes, [10, 20, 40, 80, 120, 120]);
  assert.equal(faux.demandes(API).length, 6); // une seule demande par passage : la seconde recherche n'est pas tentée
  delete faux.pannes[API];
  assert.equal(await ronde(), 3 * MINUTE);
  faux.pannes[API] = { statut: 429, entetes: { 'Retry-After': '3600' } };
  assert.equal(await ronde(), 60 * MINUTE);
});

test('après trois passages sans réponse, le bot prévient, puis prévient quand ça repart', async (t) => {
  const { faux, ronde, messages } = await preparer(t);
  faux.rayons.barbour = banales(20);
  await ronde();
  faux.pannes[API] = { statut: 503 };
  await ronde();
  await ronde();
  assert.deepEqual(messages, []);
  await ronde();
  await ronde();
  assert.equal(messages.length, 1);
  assert.match(messages[0], /panne \(503\)/);
  delete faux.pannes[API];
  await ronde();
  await ronde();
  assert.equal(messages.length, 2);
  assert.match(messages[1], /repart/);
});
