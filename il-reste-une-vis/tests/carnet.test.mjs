import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/regles.js';
import '../js/carnet.js';
import '../js/textes.js';

const { Regles, Carnet, Textes } = globalThis;
const montage = (vis, quand) => ({ vis, coloris: [1, 2], pieces: [[], []], lampes: [[], []], temps: 60, quand });
const stockage = (depart = {}) => ({ boite: { ...depart }, getItem(c) { return this.boite[c] ?? null; }, setItem(c, v) { this.boite[c] = v; } });

/* ---------- Se souvenir de l'appartement ---------- */

test('un appartement neuf est vide, et se retrouve après avoir rangé un meuble', () => {
  const s = stockage();
  const a = Carnet.creer(s);
  assert.deepEqual(a.nid, [null, null, null, null, null]);
  a.ranger(2, montage(3, 1000));
  const b = Carnet.creer(s);
  assert.equal(b.nid[2].vis, 3);
  assert.equal(b.nid[0], null);
});

test('un même meuble remonté remplace l’ancien, même s’il est moins réussi', () => {
  const a = Carnet.creer(stockage());
  a.ranger(0, montage(1, 1000));
  a.ranger(0, montage(6, 2000));
  assert.equal(a.nid[0].vis, 6);
  a.accueillir([montage(2, 1500)]);
  assert.equal(a.nid[0].vis, 6, 'un vieux montage venu de l’autre téléphone ne gagne pas');
  a.accueillir([montage(2, 3000), montage(4, 10)]);
  assert.deepEqual([a.nid[0].vis, a.nid[1].vis], [2, 4]);
});

test('les réglages et les explications déjà lues restent sur ce téléphone', () => {
  const s = stockage();
  const a = Carnet.creer(s);
  assert.equal(a.dejaVu('fils'), false);
  a.marquerVu('fils');
  a.regler({ son: false, mur: 3 });
  const b = Carnet.creer(s);
  assert.equal(b.dejaVu('fils'), true);
  assert.deepEqual([b.son, b.mur], [false, 3]);
});

test('une sauvegarde abîmée ou interdite n’empêche pas de jouer', () => {
  for (const texte of ['{', 'null', '[]', '{"nid":"x","vus":3,"mur":"rouge"}']) {
    const a = Carnet.creer(stockage({ 'il-reste-une-vis': texte }));
    assert.deepEqual(a.nid, [null, null, null, null, null]);
    assert.deepEqual([a.son, a.mur], [true, -1]);
  }
  const interdit = { getItem() { throw new Error('non'); }, setItem() { throw new Error('non'); } };
  const a = Carnet.creer(interdit);
  assert.doesNotThrow(() => a.ranger(0, montage(1, 5)));
  assert.equal(a.nid[0].vis, 1);
});

/** Une base de poche, comme celle de claude.ai. */
function fausseBase(depart = null) {
  const b = { contenu: depart, ecritures: 0, depuisCache: false };
  b.claude = {
    use: async (nom) => ({
      user: { id: async () => 'u1' },
      db: { doc: (chemin) => ({
        get: async () => ({ data: () => (b.contenu ? structuredClone(b.contenu) : undefined), metadata: { fromCache: b.depuisCache } }),
        set: async (v) => { b.chemin = chemin; b.contenu = structuredClone(v); b.ecritures++; },
      }) },
    })[nom] ?? null,
  };
  return b;
}

test('sur claude.ai, l’appartement suit d’un appareil à l’autre', async () => {
  const base = fausseBase({ nid: [montage(1, 9000)] });
  const a = Carnet.creer(stockage());
  a.ranger(3, montage(5, 100));
  let prevenu = 0;
  await a.brancher(base.claude, () => { prevenu++; });
  assert.deepEqual([a.nid[0].vis, a.nid[3].vis], [1, 5]);
  assert.equal(prevenu, 1);
  assert.equal(base.chemin, 'data/users/u1/nid');
  assert.deepEqual([base.contenu.nid[0].vis, base.contenu.nid[3].vis], [1, 5]);
  await a.ranger(4, montage(2, 10000));
  assert.equal(base.contenu.nid[4].vis, 2);
  const avant = base.ecritures;
  await a.envoyer();
  assert.equal(base.ecritures, avant, 'rien de neuf : on n’écrit pas');
});

test('on n’écrit jamais en ligne à partir d’une lecture périmée', async () => {
  const base = fausseBase(null);
  base.depuisCache = true;
  const a = Carnet.creer(stockage());
  a.ranger(3, montage(5, 100));
  await a.brancher(base.claude);
  assert.equal(base.ecritures, 0);
});

test('sans sauvegarde en ligne, rien ne casse', async () => {
  for (const claude of [undefined, { use: async () => null }, { use: async () => { throw new Error('non'); } }]) {
    const a = Carnet.creer(stockage());
    await a.brancher(claude);
    await a.ranger(1, montage(2, 5));
    assert.equal(a.nid[1].vis, 2);
  }
});

/* ---------- Les textes ---------- */

test('neuf questions par meuble, toutes différentes, à compléter après « Qui de nous deux »', () => {
  assert.equal(Textes.QUESTIONS.length, Regles.NB_COLIS);
  const toutes = Textes.QUESTIONS.flat();
  assert.equal(toutes.length, Regles.NB_COLIS * Regles.QUESTIONS_PAR_COLIS);
  assert.equal(new Set(toutes).size, toutes.length);
  for (const q of toutes) {
    assert.match(q, /^[a-zàéèêç].*\u00a0\?$/, q);
    assert.ok(q.length <= 62, `${q.length} signes : ${q}`);
  }
  assert.match(Textes.QUESTIONS[4][Regles.DERNIERE_QUESTION], /aime l’autre/);
});

test('chaque étape a son titre et son mode d’emploi, chaque meuble ses trois verdicts', () => {
  for (const type of ['coloris', 'pieces', 'sachet', 'fils', 'passer', 'visser', 'questions', 'porter', 'drap']) {
    assert.ok(Textes.ETAPES[type].titre && Textes.ETAPES[type].explication, type);
  }
  for (const v of Textes.VERDICTS) for (const s of ['solide', 'bancal', 'ecroule']) assert.ok(v[s], s);
  assert.equal(Textes.VERDICTS.length, Regles.NB_COLIS);
});

test('la typographie française est respectée partout', () => {
  const tout = JSON.stringify([Textes.QUESTIONS, Textes.ETAPES, Textes.VERDICTS]);
  assert.doesNotMatch(tout, /[^ ] [?!:;»]/, 'espace simple avant une ponctuation double');
  assert.doesNotMatch(tout, /« /, 'espace simple après un guillemet');
  assert.doesNotMatch(tout, /[a-zà-ÿ]'[a-zà-ÿ]/i, 'apostrophe droite');
  assert.doesNotMatch(tout, /—/, 'tiret long');
});
