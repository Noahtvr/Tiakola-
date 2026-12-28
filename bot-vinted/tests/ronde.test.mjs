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
async function preparer(t, { reglages, noms = ['barbour'], canaux = [] } = {}) {
  const faux = await ouvrirFauxVinted(t);
  const dossier = mkdtempSync(join(tmpdir(), 'bot-vinted-'));
  t.after(() => rmSync(dossier, { recursive: true }));
  const fichier = join(dossier, 'memoire.json');
  const alertes = [], messages = [], affiche = [];
  const espion = { nom: 'Espion', dire: async (texte) => { messages.push(texte); }, envoyer: async (affaire) => { alertes.push(affaire); } };
  const demarrer = () => creerRonde({
    reglages: lireReglages({ recherches: noms.map((nom) => ({ nom, lien: `https://www.vinted.fr/catalog?search_text=${nom}` })), ...reglages }),
    vinted: creerVinted({ adresse: () => faux.adresse, souffle: 0 }),
    memoire: ouvrirMemoire(fichier),
    canaux: [...canaux, espion],
    afficher: (texte) => affiche.push(texte),
  });
  return { faux, alertes, messages, affiche, demarrer, ronde: demarrer(), pages: () => faux.demandes(API).map((d) => Number(d.params.page)) };
}
const ids = (alertes) => alertes.map((a) => a.annonce.id);

test('au premier passage, le bot apprend sur cinq pages et ne signale que les trois meilleures affaires', async (t) => {
  const { faux, ronde, alertes, pages } = await preparer(t);
  const affaires = [20, 12, 18, 14, 16].map((prix) => cassee(faux, prix));
  faux.rayons.barbour = [...banales(300), ...affaires, ...banales(300)];
  assert.equal(await ronde(), 3 * MINUTE);
  assert.deepEqual(pages(), [1, 2, 3, 4, 5]);
  assert.deepEqual(ids(alertes), [affaires[1].id, affaires[3].id, affaires[4].id]);
  assert.equal(alertes[0].recherche, 'barbour');
  assert.ok(alertes[0].avis.rabais > 70, `rabais : ${alertes[0].avis.rabais}`);
});

test('les affaires qui font économiser le plus d’euros passent en premier', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const chaussettes = cassee(faux, 4, { titre: 'Chaussettes Barbour' }), veste = cassee(faux, 25);
  faux.rayons.barbour = [chaussettes, veste, ...banales(150), ...banales(150).map((a) => annonceBrute({ id: a.id, titre: 'Chaussettes Barbour', prix: 20 }))];
  await ronde();
  assert.deepEqual(ids(alertes), [veste.id, chaussettes.id]);
  assert.ok(alertes[0].avis.rabais < alertes[1].avis.rabais);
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

test('après une longue absence, le bot remonte jusqu’aux annonces déjà vues et signale toutes les affaires', async (t) => {
  const { faux, ronde, alertes, pages } = await preparer(t);
  faux.rayons.barbour = banales(200);
  await ronde();
  faux.recu.length = 0;
  const affaires = [12, 13, 14, 15, 16].map((prix) => cassee(faux, prix));
  faux.rayons.barbour.unshift(...banales(100), ...affaires, ...banales(40));
  await ronde();
  assert.deepEqual(pages(), [1, 2]);
  assert.deepEqual(ids(alertes), ids(affaires.map((annonce) => ({ annonce }))));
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

test('si Vinted refuse la page d’une annonce, l’alerte part sans description et le bot n’insiste pas', async (t) => {
  const { faux, ronde, alertes } = await preparer(t);
  const affaires = [12, 13].map((prix) => cassee(faux, prix));
  for (const { url } of affaires) faux.pannes[url] = { statut: 403 };
  faux.rayons.barbour = [...affaires, ...banales(200)];
  assert.equal(await ronde(), 3 * MINUTE);
  assert.deepEqual(alertes.map((a) => [a.annonce.id, a.description]), affaires.map(({ id }) => [id, '']));
  assert.equal(affaires.reduce((n, { url }) => n + faux.demandes(url).length, 0), 1);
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
