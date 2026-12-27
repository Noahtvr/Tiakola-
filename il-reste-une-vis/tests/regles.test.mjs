import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/regles.js';

const { Regles } = globalThis;
const GRAINES = Array.from({ length: 400 }, (_, i) => i * 7919 + 13);
const uniques = (liste) => new Set(liste.map((v) => JSON.stringify(v))).size === liste.length;
const compter = (liste) => liste.reduce((n, v) => ({ ...n, [v]: (n[v] || 0) + 1 }), {});

/* ---------- Le hasard commun ---------- */

test('la même graine donne la même épreuve sur les deux téléphones', () => {
  for (const { type, niveau } of Regles.recette(4, true)) {
    assert.deepEqual(Regles.epreuve(type, niveau, 4217), Regles.epreuve(type, niveau, 4217), type);
  }
});

test('deux graines voisines donnent deux épreuves différentes', () => {
  for (const type of ['pieces', 'sachet', 'fils', 'passer', 'porter']) {
    assert.notDeepEqual(Regles.epreuve(type, 1, 100), Regles.epreuve(type, 1, 101), type);
  }
});

test('chaque étape d’un même lot a sa propre graine', () => {
  const graines = [];
  for (let colis = 0; colis < 5; colis++) for (let lot = 0; lot < 1000; lot += 37) for (let etape = 0; etape < 8; etape++) graines.push(Regles.graineDe({ colis, lot }, etape));
  assert.ok(uniques(graines));
});

/* ---------- Le numéro de lot, pour jouer sans liaison ---------- */

test('le numéro de lot contient le meuble et le hasard, et se relit', () => {
  for (const [colis, lot] of [[0, 0], [2, 7], [4, 999]]) {
    const numero = Regles.numero(colis, lot);
    assert.match(numero, /^[1-5]\d{3}$/);
    assert.deepEqual(Regles.lireNumero(numero), { colis, lot });
  }
});

test('un numéro qui n’existe pas est refusé', () => {
  for (const faux of ['', '12', '0123', '6123', '12345', 'abcd', null]) assert.equal(Regles.lireNumero(faux), null);
});

/* ---------- Les recettes ---------- */

test('chaque meuble commence par le coloris et finit par le drap', () => {
  for (let colis = 0; colis < 5; colis++) for (const direct of [true, false]) {
    const types = Regles.recette(colis, direct).map((e) => e.type);
    assert.equal(types[0], 'coloris');
    assert.equal(types.at(-1), 'drap');
    assert.ok(types.includes('questions'));
  }
});

test('avec la liaison, chaque meuble se porte à deux ; sans elle, rien ne la réclame', () => {
  const enDirect = ['passer', 'visser', 'porter'];
  for (let colis = 0; colis < 5; colis++) {
    assert.ok(Regles.recette(colis, true).some((e) => e.type === 'porter'));
    assert.ok(Regles.recette(colis, true).some((e) => ['passer', 'visser'].includes(e.type)));
    assert.ok(!Regles.recette(colis, false).some((e) => enDirect.includes(e.type)));
  }
});

/* ---------- Les pièces à reconnaître ---------- */

test('pièces : six modèles tous différents, et les deux bons en font partie', () => {
  for (const graine of GRAINES) for (const niveau of [1, 2, 3]) {
    for (const { profils, bons } of Regles.epreuve('pieces', niveau, graine).cotes) {
      assert.equal(profils.length, 6);
      assert.ok(uniques(profils), `doublon, graine ${graine}`);
      assert.equal(bons.length, 2);
      assert.notEqual(bons[0], bons[1]);
      for (const b of bons) assert.ok(profils[b]);
    }
  }
});

test('pièces : les deux établis n’ont pas les mêmes modèles', () => {
  for (const graine of GRAINES) {
    const [a, b] = Regles.epreuve('pieces', 1, graine).cotes;
    assert.notDeepEqual(a.profils, b.profils);
  }
});

test('pièces : plus le niveau monte, plus les modèles se ressemblent', () => {
  const ecart = (a, b) => a.filter((v, i) => v !== b[i]).length;
  const moyenne = (niveau) => {
    let total = 0; let n = 0;
    for (const graine of GRAINES) for (const { profils, bons } of Regles.epreuve('pieces', niveau, graine).cotes) {
      profils.forEach((p, i) => { if (i !== bons[0]) { total += ecart(p, profils[bons[0]]); n++; } });
    }
    return total / n;
  };
  assert.ok(moyenne(1) > moyenne(2) + 0.2);
  assert.ok(moyenne(2) > moyenne(3) + 0.1);
});

test('pièces : une faute par pièce fausse ou manquante', () => {
  const epreuve = Regles.epreuve('pieces', 1, 5);
  const [a, b] = epreuve.cotes[1].bons;
  const autre = [0, 1, 2, 3, 4, 5].find((i) => i !== a && i !== b);
  assert.equal(Regles.juger(epreuve, 1, [a, b]), 0);
  assert.equal(Regles.juger(epreuve, 1, [b, a]), 2, 'l’ordre compte');
  assert.equal(Regles.juger(epreuve, 1, [a, autre]), 1);
  assert.equal(Regles.juger(epreuve, 1, [a, null]), 1);
  assert.equal(Regles.juger(epreuve, 1, []), 2);
});

/* ---------- Le sachet ---------- */

test('sachet : le tas contient toujours de quoi remplir la liste, et des pièces en trop', () => {
  for (const graine of GRAINES) for (const niveau of [1, 2, 3]) {
    for (const { tas, liste } of Regles.epreuve('sachet', niveau, graine).cotes) {
      const dispo = compter(tas);
      assert.ok(uniques(liste.map(([sorte]) => sorte)));
      let voulu = 0;
      for (const [sorte, n] of liste) {
        assert.ok(n >= 1 && n <= 3);
        assert.ok(dispo[sorte] >= n, `il manque des pièces, graine ${graine}`);
        voulu += n;
      }
      assert.ok(tas.length > voulu);
      assert.ok(tas.length <= 14, `tas trop gros : ${tas.length}`);
    }
  }
});

test('sachet : au moins une pièce du tas ressemble à une pièce demandée sans en être', () => {
  for (const graine of GRAINES) for (const { tas, liste } of Regles.epreuve('sachet', 1, graine).cotes) {
    const voulues = new Set(liste.map(([sorte]) => sorte));
    const familles = new Set([...voulues].map(Regles.familleDe));
    assert.ok(tas.some((sorte) => !voulues.has(sorte) && familles.has(Regles.familleDe(sorte))), `graine ${graine}`);
  }
});

test('sachet : une faute par pièce en trop ou en moins, deux au plus', () => {
  const epreuve = Regles.epreuve('sachet', 1, 9);
  const juste = epreuve.cotes[0].liste.flatMap(([sorte, n]) => Array(n).fill(sorte));
  assert.equal(Regles.juger(epreuve, 0, juste), 0);
  assert.equal(Regles.juger(epreuve, 0, [...juste].reverse()), 0, 'l’ordre ne compte pas');
  assert.equal(Regles.juger(epreuve, 0, juste.slice(1)), 1);
  assert.equal(Regles.juger(epreuve, 0, [...juste, juste[0]]), 1);
  assert.equal(Regles.juger(epreuve, 0, []), 2);
});

/* ---------- Les fils ---------- */

test('fils : chaque fil a sa borne, et des bornes qui se ressemblent embrouillent tout', () => {
  for (const graine of GRAINES) for (const niveau of [1, 2]) {
    for (const { fils, bornes, plan } of Regles.epreuve('fils', niveau, graine).cotes) {
      assert.equal(fils.length, niveau === 1 ? 4 : 5);
      assert.equal(bornes.length, 6);
      assert.ok(uniques(bornes));
      assert.ok(uniques(fils.map((f) => f.motif)), 'deux fils au même motif : impossible à dire');
      assert.equal(plan.length, fils.length);
      assert.ok(uniques(plan));
      for (const b of plan) assert.ok(b >= 0 && b < 6);
      const paires = compter(bornes.map((b) => Math.floor(b / 2)));
      assert.ok(Object.values(paires).filter((n) => n === 2).length >= 2);
    }
  }
});

test('fils : une faute par fil mal branché, deux au plus', () => {
  const epreuve = Regles.epreuve('fils', 1, 3);
  const { plan } = epreuve.cotes[0];
  assert.equal(Regles.juger(epreuve, 0, plan), 0);
  assert.equal(Regles.juger(epreuve, 0, [plan[0], plan[1], plan[2], null]), 1);
  assert.equal(Regles.juger(epreuve, 0, [plan[1], plan[0], plan[3], plan[2]]), 2);
  assert.equal(Regles.juger(epreuve, 0, []), 2);
});

/* ---------- Les outils à se passer ---------- */

test('outils : chacun trouve les siens, presque tous chez l’autre', () => {
  for (const graine of GRAINES) for (const niveau of [1, 2]) {
    const { places, depart } = Regles.epreuve('passer', niveau, graine);
    const n = niveau === 1 ? 4 : 5;
    const tous = [...depart[0], ...depart[1]];
    assert.ok(uniques(tous), 'un outil ne peut pas être à deux endroits');
    for (const cote of [0, 1]) {
      assert.equal(places[cote].length, n);
      for (const outil of places[cote]) assert.ok(tous.includes(outil));
      const dejaLa = places[cote].filter((o) => depart[cote].includes(o)).length;
      assert.equal(dejaLa, 1, 'un seul outil est déjà du bon côté');
      assert.ok(depart[cote].length <= 7);
    }
    assert.ok(places[0].every((o) => !places[1].includes(o)));
  }
});

test('outils : une faute par outil pas raccroché, deux au plus', () => {
  const epreuve = Regles.epreuve('passer', 1, 3);
  assert.equal(Regles.juger(epreuve, 0, epreuve.places[0]), 0);
  assert.equal(Regles.juger(epreuve, 0, epreuve.places[0].slice(1)), 1);
  assert.equal(Regles.juger(epreuve, 0, []), 2);
});

/* ---------- Visser et porter ---------- */

test('visser : chacun visse et chacun tient, autant de fois', () => {
  for (const graine of GRAINES) for (const niveau of [1, 2, 3]) {
    const { manches } = Regles.epreuve('visser', niveau, graine);
    const visseurs = manches.map((m) => m.visseur);
    assert.equal(visseurs.filter((v) => v === 0).length, visseurs.filter((v) => v === 1).length);
    for (const m of manches) assert.ok(m.tours >= 4 && m.tours <= 9);
  }
});

test('porter : on a toujours le temps de lever ou de baisser entre deux obstacles', () => {
  for (const graine of GRAINES) for (const niveau of [1, 2, 3, 4, 5]) {
    const { obstacles, vitesse, longueur } = Regles.epreuve('porter', niveau, graine);
    assert.ok(obstacles.length >= 4 && obstacles.length <= 9);
    assert.ok(obstacles[0].x / vitesse >= 2.5, 'le premier arrive trop vite');
    assert.ok(longueur > obstacles.at(-1).x);
    assert.ok(longueur / vitesse <= 45, 'trop long à porter');
    obstacles.forEach((o, i) => {
      assert.ok(['sol', 'plafond'].includes(o.type));
      assert.ok(o.haut >= 0.2 && o.haut <= 0.8);
      if (!i) return;
      const avant = obstacles[i - 1];
      const temps = (o.x - avant.x - avant.larg / 2 - o.larg / 2) / vitesse;
      // Il faut changer de hauteur de l'un à l'autre, à une vitesse de main raisonnable.
      const chemin = Math.max(0, o.type === 'sol' ? o.haut - (avant.type === 'plafond' ? avant.haut : 1) : (avant.type === 'sol' ? avant.haut : 0) - o.haut);
      assert.ok(temps >= 0.6 + chemin / 0.5, `trop serré, graine ${graine}`);
      // Et si l'un se passe par-dessus et l'autre par-dessous, le premier est sorti depuis plus d'une seconde.
      if (o.type !== avant.type) assert.ok(temps - 2 / vitesse >= 1.2, `contrordre trop rapide, graine ${graine}`);
    });
  }
});

/* ---------- Les questions et les vis ---------- */

test('questions : trois par meuble, toutes différentes', () => {
  for (const graine of GRAINES) {
    const { questions } = Regles.epreuve('questions', 1, graine);
    assert.equal(questions.length, 3);
    assert.ok(uniques(questions));
    for (const q of questions) assert.ok(q >= 0 && q < Regles.QUESTIONS_PAR_COLIS);
  }
});

test('on est d’accord quand les deux désignent la même personne', () => {
  assert.equal(Regles.accord('m', 't'), true);
  assert.equal(Regles.accord('t', 'm'), true);
  assert.equal(Regles.accord('m', 'm'), false);
  assert.equal(Regles.accord('t', 't'), false);
  assert.equal(Regles.accord('m', ''), false);
});

const pas = (o = {}) => ({ fautes: [], votes: '', ...o });

test('il reste toujours une vis, plus une par faute, moins une par accord', () => {
  assert.equal(Regles.visRestantes(pas(), pas()), 1);
  assert.equal(Regles.visRestantes(pas({ fautes: [0, 2, 1] }), pas({ fautes: [0, 0, 1] })), 5);
  assert.equal(Regles.visRestantes(pas({ fautes: [0, 2], votes: 'mt' }), pas({ fautes: [0, 1], votes: 'tt' })), 3);
  assert.equal(Regles.visRestantes(pas({ votes: 'mmm' }), pas({ votes: 'ttt' })), 1, 'jamais moins d’une');
});

test('à la dernière question du lit, on est toujours d’accord', () => {
  const [a, b] = [pas({ fautes: [2], votes: 'ttm' }), pas({ fautes: [0], votes: 'ttm' })];
  assert.equal(Regles.visRestantes(a, b, { colis: 4, questions: [0, 1, Regles.DERNIERE_QUESTION] }), 2);
  assert.equal(Regles.visRestantes(a, b, { colis: 3, questions: [0, 1, Regles.DERNIERE_QUESTION] }), 3);
});

test('le lit finit toujours par la même question', () => {
  for (const graine of GRAINES) assert.equal(Regles.epreuve('questions', 5, graine).questions[2], Regles.DERNIERE_QUESTION);
});

test('plus il reste de vis, moins le meuble tient', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(Regles.solidite), ['solide', 'solide', 'bancal', 'bancal', 'ecroule', 'ecroule']);
});

/* ---------- L'appartement ---------- */

const P = [[0, 1, 2, 3], [4, 5, 6, 0]];

test('un meuble fini garde ce qu’il faut pour être redessiné', () => {
  const gauche = pas({ fautes: [0, 1], votes: 'mm', coloris: 2, pieces: P, lampes: [1, 0], temps: 61.4 });
  const droite = pas({ fautes: [0, 0], votes: 'tm', coloris: 5, pieces: P, lampes: [1, 1], temps: 60 });
  const r = Regles.resultat({ colis: 0, lot: 3 }, [gauche, droite], { quand: 1000 });
  assert.deepEqual(r, { vis: 1, coloris: [2, 5], pieces: [P, P], lampes: [[1, 0], [1, 1]], temps: 61, quand: 1000 });
  assert.deepEqual(Regles.lireResultat(JSON.parse(JSON.stringify(r))), r);
});

test('un appartement abîmé redevient lisible, meuble par meuble', () => {
  const bon = { vis: 2, coloris: [0, 1], pieces: [P, []], lampes: [[], [1]], temps: 10, quand: 5 };
  assert.deepEqual(Regles.lireNid([bon, 'x', { vis: -1 }, null]), [bon, null, null, null, null]);
  assert.deepEqual(Regles.lireNid(undefined), [null, null, null, null, null]);
  const tordu = Regles.lireResultat({ vis: 1e9, coloris: ['a', 99], pieces: [[[9, 9, 9, 9], [1]], 3], lampes: 'x', temps: -4, quand: NaN });
  assert.deepEqual(tordu, { vis: 99, coloris: [0, Regles.NB_COLORIS - 1], pieces: [[], []], lampes: [[], []], temps: 0, quand: 0 });
});

test('deux appartements réunis gardent le montage le plus récent de chaque meuble', () => {
  const r = (quand) => ({ vis: 1, coloris: [0, 0], pieces: [[], []], lampes: [[], []], temps: 0, quand });
  assert.deepEqual(Regles.fusionnerNids([r(5), null, r(1), null, null], [r(3), r(2), r(4), null, null]).map((x) => x?.quand ?? null), [5, 2, 4, null, null]);
});

/* ---------- Avancer à deux ---------- */

test('on change d’étape seulement quand les deux y sont', () => {
  assert.deepEqual(Regles.ouEnEstOn(0, 0), { etape: 0, phase: 'avant' });
  assert.deepEqual(Regles.ouEnEstOn(1, 0), { etape: 0, phase: 'avant' });
  assert.deepEqual(Regles.ouEnEstOn(1, 1), { etape: 0, phase: 'pendant' });
  assert.deepEqual(Regles.ouEnEstOn(2, 1), { etape: 0, phase: 'pendant' });
  assert.deepEqual(Regles.ouEnEstOn(2, 2), { etape: 1, phase: 'avant' });
});

test('celui qui revient reprend l’étape de l’autre à son début', () => {
  assert.equal(Regles.rangDeReprise(4), 4);
  assert.equal(Regles.rangDeReprise(5), 4);
  assert.equal(Regles.rangDeReprise(0), 0);
});
