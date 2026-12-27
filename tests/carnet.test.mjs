import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/textes.js';
import '../js/carnet.js';

const { Carnet, Textes } = globalThis;
const CIBLES = [20, 25, 30, 35, 40, 50];

/** Un localStorage minimal ; `casse` imite un navigateur qui refuse d'enregistrer. */
function stockage(contenu = null, { casse = false } = {}) {
  return {
    contenu,
    getItem() { if (casse) throw new Error('refusé'); return this.contenu; },
    setItem(cle, valeur) { if (casse) throw new Error('refusé'); this.contenu = String(valeur); },
  };
}

test('un carnet neuf ouvre la première nuit, au premier motif', () => {
  const { nuit, motif, grues } = Carnet.neuf();
  assert.deepEqual({ nuit, motif, grues }, { nuit: 1, motif: 0, grues: 0 });
});

test('finir un motif compte ses grues et passe au suivant', () => {
  const carnet = Carnet.neuf();
  assert.deepEqual(Carnet.finirMotif(carnet, 20), { nuitFinie: false, voeu: false });
  assert.deepEqual([carnet.nuit, carnet.motif, carnet.grues], [1, 1, 20]);
});

test('le sixième motif clôt la nuit', () => {
  const carnet = Carnet.neuf();
  const suites = CIBLES.map((cible) => Carnet.finirMotif(carnet, cible));
  assert.deepEqual(suites.map((s) => s.nuitFinie), [false, false, false, false, false, true]);
  assert.deepEqual([carnet.nuit, carnet.motif, carnet.grues], [2, 0, 200]);
});

test('le vœu arrive à la fin de la cinquième nuit, puis tous les mille grues', () => {
  const carnet = Carnet.neuf();
  const voeux = [];
  for (let nuit = 1; nuit <= 10; nuit++) {
    for (const cible of CIBLES) if (Carnet.finirMotif(carnet, cible).voeu) voeux.push(nuit);
  }
  assert.deepEqual(voeux, [5, 10]);
});

test('la progression survit à la fermeture de la page', () => {
  const local = stockage();
  const avant = Carnet.creerMemoire(local);
  Carnet.finirMotif(avant.carnet, 20);
  avant.garder();
  const apres = Carnet.creerMemoire(local);
  assert.deepEqual([apres.carnet.nuit, apres.carnet.motif, apres.carnet.grues], [1, 1, 20]);
});

test('une sauvegarde illisible ou absurde redonne un carnet neuf', () => {
  const neuf = Carnet.neuf();
  for (const contenu of ['', '{', 'null', '[]', '"oui"', '{"nuit":-3,"motif":2,"grues":10}', '{"nuit":1,"motif":9,"grues":0}', '{"nuit":"2","motif":0,"grues":200}', '{"nuit":1,"motif":0,"grues":null}']) {
    assert.deepEqual(Carnet.creerMemoire(stockage(contenu)).carnet, neuf, contenu);
  }
});

test('si le navigateur refuse d’enregistrer, on joue quand même', () => {
  const memoire = Carnet.creerMemoire(stockage(null, { casse: true }));
  Carnet.finirMotif(memoire.carnet, 20);
  assert.doesNotThrow(() => memoire.garder());
  assert.equal(memoire.carnet.grues, 20);
  assert.doesNotThrow(() => Carnet.creerMemoire(undefined).garder());
});

test('entre deux appareils, la progression la plus avancée l’emporte', () => {
  const ici = { ...Carnet.neuf(), nuit: 1, motif: 2, grues: 45, son: false };
  const ailleurs = { ...Carnet.neuf(), nuit: 2, motif: 1, grues: 220, son: true };
  assert.equal(Carnet.fusionner(ici, ailleurs).grues, 220);
  assert.equal(Carnet.fusionner(ailleurs, ici).grues, 220);
  assert.equal(Carnet.fusionner(ici, ailleurs).son, false, 'le réglage du son reste celui de cet appareil');
  assert.deepEqual(Carnet.fusionner(ici, null), ici);
  assert.deepEqual(Carnet.fusionner(ici, { grues: 'mille' }), ici);
});

test('cinq nuits de jeu ne posent jamais deux fois la même question', () => {
  const posees = new Set();
  for (let nuit = 1; nuit <= 5; nuit++) for (let motif = 0; motif < 6; motif++) posees.add(Textes.question(motif, nuit));
  assert.equal(posees.size, 30);
  assert.equal(Textes.question(3, 6), Textes.question(3, 1));
});

test('la ponctuation française ne se retrouve jamais seule en début de ligne', () => {
  assert.equal(Textes.typo('Ça va ? Oui ! Tiens : « bonjour » ; bien.'), 'Ça va\u202f? Oui\u202f! Tiens\u00a0: «\u00a0bonjour\u00a0»\u202f; bien.');
});

/* ---------- Progression en ligne (page publiée sur claude.ai) ---------- */

/** Imite window.claude.use() tel que documenté : un document privé par personne, lu puis réécrit en entier. */
function claudeEnLigne({ contenu, enCache = false, id = 'p1' } = {}) {
  const serveur = { contenu, ecritures: 0, chemin: null };
  const page = {
    async get() {
      const corps = serveur.contenu && Object.freeze({ ...serveur.contenu });
      return { id: 'progression', exists: Boolean(corps), data: () => corps, metadata: { fromCache: enCache, hasPendingWrites: false } };
    },
    async set(corps) { serveur.contenu = { ...corps }; serveur.ecritures++; },
  };
  const modules = {
    db: { doc(chemin) { serveur.chemin = chemin; return page; } },
    user: { async id() { return id; } },
  };
  return { serveur, claude: { use: async (nom) => modules[nom] ?? null } };
}

test('en ligne, on reprend la progression plus avancée d’un autre appareil', async () => {
  const { serveur, claude } = claudeEnLigne({ contenu: { ...Carnet.neuf(), nuit: 2, motif: 1, grues: 220 } });
  const memoire = Carnet.creerMemoire(stockage());
  let prevenu = 0;
  await Carnet.brancher(memoire, claude, () => { prevenu++; });
  assert.equal(memoire.carnet.grues, 220);
  assert.equal(prevenu, 1);
  assert.equal(serveur.chemin, 'data/users/p1/progression');
  assert.equal(serveur.ecritures, 0, 'rien à réécrire');
});

test('en ligne, chaque motif fini est envoyé', async () => {
  const { serveur, claude } = claudeEnLigne();
  const memoire = Carnet.creerMemoire(stockage());
  await Carnet.brancher(memoire, claude);
  assert.equal(serveur.ecritures, 0, 'un carnet neuf ne s’envoie pas tout seul');
  Carnet.finirMotif(memoire.carnet, 20);
  await memoire.garder();
  Carnet.finirMotif(memoire.carnet, 25);
  await memoire.garder();
  assert.equal(serveur.contenu.grues, 45);
  assert.equal(serveur.contenu.motif, 2);
});

test('en ligne, une vieille progression n’écrase jamais une plus récente', async () => {
  const { serveur, claude } = claudeEnLigne();
  const memoire = Carnet.creerMemoire(stockage());
  await Carnet.brancher(memoire, claude);
  serveur.contenu = { ...Carnet.neuf(), nuit: 3, motif: 0, grues: 400 }; // l'autre téléphone a joué entre-temps
  Carnet.finirMotif(memoire.carnet, 20);
  await memoire.garder();
  assert.equal(serveur.contenu.grues, 400);
});

test('en ligne, une lecture non confirmée ne déclenche aucune écriture', async () => {
  const { serveur, claude } = claudeEnLigne({ enCache: true });
  const memoire = Carnet.creerMemoire(stockage());
  await Carnet.brancher(memoire, claude);
  Carnet.finirMotif(memoire.carnet, 20);
  await memoire.garder();
  assert.equal(serveur.ecritures, 0);
  assert.equal(memoire.carnet.grues, 20);
});

test('hors ligne, ou sans compte, tout continue avec la sauvegarde locale', async () => {
  const pannes = [
    undefined,
    { use: async () => null },
    { use: async () => { throw new Error('coupé'); } },
    claudeEnLigne({ id: null }).claude,
    { use: async (nom) => (nom === 'user' ? { id: async () => 'p1' } : { doc: () => ({ get: async () => { throw new Error('coupé'); }, set: async () => { throw new Error('coupé'); } }) }) },
  ];
  for (const claude of pannes) {
    const local = stockage();
    const memoire = Carnet.creerMemoire(local);
    await Carnet.brancher(memoire, claude);
    Carnet.finirMotif(memoire.carnet, 20);
    await memoire.garder();
    assert.equal(Carnet.creerMemoire(local).carnet.grues, 20);
  }
});
