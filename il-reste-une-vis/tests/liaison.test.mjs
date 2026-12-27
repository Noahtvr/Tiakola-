import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/regles.js';
import '../js/liaison.js';

const { Liaison, Regles } = globalThis;

/** Un petit monde où chaque téléphone reçoit l'état des autres en retard, mais toujours dans l'ordre. */
function monde({ retard = () => 0.15, graine = 1 } = {}) {
  const h = Regles.hasard(graine);
  const m = { t: 0, noeuds: [], courrier: [] };
  const recopier = (v) => JSON.parse(JSON.stringify(v));

  m.ajouter = (siege, options = {}) => {
    const noeud = { siege, liaison: Liaison.creer({ siege, alea: h.flottant, ...options }), vus: new Map(), present: true, dernier: '', arrivees: new Map() };
    m.noeuds.push(noeud);
    for (const autre of m.noeuds) if (autre !== noeud && autre.present) noeud.vus.set(autre, recopier(autre.liaison.moi));
    return noeud.liaison;
  };
  const noeudDe = (liaison) => m.noeuds.find((n) => n.liaison === liaison);
  m.partir = (liaison) => {
    const parti = noeudDe(liaison);
    parti.present = false;
    m.courrier.push({ a: m.t + retard(h), faire: () => { for (const n of m.noeuds) n.vus.delete(parti); } });
  };
  m.revenir = (liaison) => {
    const noeud = noeudDe(liaison);
    noeud.present = true;
    noeud.dernier = '';
  };
  m.avancer = (secondes) => {
    const fin = m.t + secondes;
    while (m.t < fin) {
      m.t += 0.05;
      m.courrier = m.courrier.filter((c) => { if (c.a > m.t) return true; c.faire(); return false; });
      for (const n of m.noeuds) {
        if (!n.present) continue;
        n.liaison.recevoir([...n.vus.values()], m.t);
        n.liaison.battre(m.t);
        const etat = JSON.stringify(n.liaison.moi);
        if (etat === n.dernier) continue;
        n.dernier = etat;
        const copie = recopier(n.liaison.moi);
        for (const autre of m.noeuds) {
          if (autre === n) continue;
          const a = Math.max(n.arrivees.get(autre) ?? 0, m.t + retard(h));
          n.arrivees.set(autre, a);
          m.courrier.push({ a, faire: () => { if (n.present) autre.vus.set(n, copie); } });
        }
      }
    }
  };
  return m;
}

/** Deux téléphones déjà reliés. */
function duo(options) {
  const m = monde(options);
  const a = m.ajouter('aaaaaa');
  const b = m.ajouter('bbbbbb');
  a.appeler(); b.appeler();
  m.avancer(2);
  assert.ok(a.relie && b.relie);
  return { m, a, b };
}

/* ---------- Se trouver ---------- */

test('deux téléphones prêts se relient, un à gauche et un à droite', () => {
  const { a, b } = duo();
  assert.equal(a.autre.siege, 'bbbbbb');
  assert.equal(b.autre.siege, 'aaaaaa');
  assert.notEqual(a.cote, b.cote);
});

test('un téléphone seulement ouvert n’est pas relié tant qu’on n’a pas caressé le chien', () => {
  const m = monde();
  const a = m.ajouter('aaaaaa');
  const b = m.ajouter('bbbbbb');
  a.appeler();
  m.avancer(5);
  assert.equal(a.relie, false);
  assert.equal(a.enFace, true, 'on voit quand même que l’autre page est ouverte');
  b.appeler();
  m.avancer(1);
  assert.ok(a.relie && b.relie);
});

test('avec trois, quatre ou cinq téléphones, chacun a au plus une moitié, et elle est d’accord', () => {
  for (let graine = 1; graine <= 60; graine++) for (const combien of [3, 4, 5]) {
    const m = monde({ graine, retard: (h) => h.entre(0.05, 0.6) });
    const tous = Array.from({ length: combien }, (_, i) => m.ajouter(`siege${'cabed'[i]}`));
    const h = Regles.hasard(graine * 31);
    for (const l of h.melanger(tous)) { l.appeler(); m.avancer(h.entre(0, 0.4)); }
    m.avancer(12);
    const relies = tous.filter((l) => l.relie);
    assert.equal(relies.length, 2 * Math.floor(combien / 2), `graine ${graine}, ${combien} téléphones`);
    for (const l of relies) assert.equal(tous.find((x) => x.moi.siege === l.autre.siege).autre.siege, l.moi.siege);
  }
});

test('on peut changer de moitié : le lien se défait des deux côtés', () => {
  const { m, a, b } = duo();
  a.detacher();
  m.avancer(3);
  assert.equal(a.relie, false);
  assert.equal(b.relie, false);
  assert.equal(b.moi.pret, 1, 'l’autre attend toujours');
});

test('échanger les côtés les échange sur les deux téléphones', () => {
  const { m, a, b } = duo();
  const avant = [a.cote, b.cote];
  b.echanger();
  m.avancer(1);
  assert.deepEqual([a.cote, b.cote], [avant[1], avant[0]]);
  a.echanger();
  m.avancer(1);
  assert.deepEqual([a.cote, b.cote], avant);
});

/* ---------- La partie commune ---------- */

test('un colis ouvert d’un côté s’ouvre de l’autre, avec le même lot', () => {
  const { m, a, b } = duo();
  a.commencer(2);
  m.avancer(1);
  assert.equal(b.moi.partie.colis, 2);
  assert.deepEqual(b.moi.partie, a.moi.partie);
  assert.equal(b.moi.pas.rang, 0);
});

test('deux colis ouverts au même instant : les deux téléphones finissent sur le même', () => {
  for (let graine = 1; graine <= 40; graine++) {
    const { m, a, b } = duo({ graine, retard: (h) => h.entre(0.05, 0.5) });
    a.commencer(0);
    b.commencer(3);
    m.avancer(3);
    assert.deepEqual(a.moi.partie, b.moi.partie, `graine ${graine}`);
  }
});

test('on n’avance que quand les deux ont fini', () => {
  const { m, a, b } = duo();
  a.commencer(0);
  m.avancer(1);
  a.valider(1);
  m.avancer(1);
  assert.equal(a.rangCommun, 0);
  assert.equal(b.rangCommun, 0);
  b.valider(1);
  m.avancer(1);
  assert.equal(a.rangCommun, 1);
  assert.equal(b.rangCommun, 1);
});

test('le rang ne redescend jamais, et une vieille partie ne compte pas', () => {
  const { m, a, b } = duo();
  a.commencer(0);
  m.avancer(1);
  a.valider(4); a.valider(2);
  assert.equal(a.moi.pas.rang, 4);
  b.valider(4);
  m.avancer(1);
  a.commencer(1);
  assert.equal(a.rangCommun, 0);
  assert.equal(a.autrePas.rang, 0, 'l’avancement de l’ancienne partie est oublié');
  m.avancer(1);
  assert.equal(b.moi.pas.rang, 0);
});

test('quand l’un revient à l’appartement, l’autre aussi', () => {
  const { m, a, b } = duo();
  a.commencer(1);
  m.avancer(1);
  b.quitter();
  m.avancer(1);
  assert.equal(a.moi.partie.colis, -1);
  assert.equal(b.moi.partie.colis, -1);
});

/* ---------- Les pannes ---------- */

test('une coupure d’une seconde passe inaperçue, une longue se voit', () => {
  const { m, a, b } = duo();
  m.partir(b);
  m.avancer(1);
  assert.equal(a.relie, true);
  m.avancer(3);
  assert.equal(a.relie, false);
  m.revenir(b);
  m.avancer(1);
  assert.ok(a.relie && b.relie);
});

test('après une coupure, la partie reprend là où elle en était', () => {
  const { m, a, b } = duo();
  a.commencer(3);
  m.avancer(1);
  a.valider(3); b.valider(3);
  m.avancer(1);
  m.partir(b);
  m.avancer(8);
  m.revenir(b);
  m.avancer(1);
  assert.equal(a.rangCommun, 3);
  assert.equal(b.rangCommun, 3);
});

test('un téléphone qui recharge la page avec sa mémoire retrouve sa place et ses fautes', () => {
  const { m, a, b } = duo();
  a.commencer(3);
  m.avancer(1);
  b.noter(1, { fautes: 2 });
  a.valider(4); b.valider(4);
  m.avancer(1);
  const souvenir = JSON.parse(JSON.stringify(b.souvenir()));
  m.partir(b);
  m.avancer(0.5);
  const c = m.ajouter('zzzzzz', { souvenir });
  assert.equal(c.moi.siege, 'bbbbbb');
  c.appeler();
  m.avancer(1);
  assert.ok(a.relie && c.relie);
  assert.equal(c.moi.pas.rang, 4);
  assert.deepEqual(c.moi.pas.fautes, [0, 2]);
});

test('un téléphone qui revient sans mémoire reprend au début de l’étape de l’autre', () => {
  const { m, a, b } = duo();
  a.commencer(3);
  m.avancer(1);
  a.valider(5); b.valider(5);
  m.avancer(1);
  m.partir(b);
  m.avancer(1);
  const c = m.ajouter('cccccc');
  c.appeler();
  m.avancer(6);
  assert.ok(a.relie && c.relie);
  assert.equal(c.moi.partie.cle, a.moi.partie.cle);
  assert.equal(c.moi.pas.rang, 4);
  assert.equal(a.rangCommun, 4);
});

test('le fantôme d’une page rechargée ne cache pas la nouvelle', () => {
  const { m, a, b } = duo();
  const souvenir = JSON.parse(JSON.stringify(b.souvenir()));
  const c = m.ajouter('zzzzzz', { souvenir }); // l'ancienne page b est encore annoncée par le réseau
  m.avancer(1);
  assert.ok(a.relie && c.relie, 'reliés malgré le fantôme');
  m.partir(b);
  m.avancer(1);
  assert.ok(a.relie && c.relie, 'et toujours une fois le fantôme parti');
});

test('deux onglets dupliqués, au même nom, finissent par se trouver', () => {
  const m = monde();
  const a = m.ajouter('aaaaaa');
  const b = m.ajouter('aaaaaa');
  a.appeler(); b.appeler();
  m.avancer(12);
  assert.notEqual(a.moi.siege, b.moi.siege);
  assert.ok(a.relie && b.relie);
});

test('un souvenir abîmé ou trop vieux est ignoré', () => {
  for (const souvenir of [null, 'x', {}, { siege: '<b>', partie: 3 }, { siege: 'bbbbbb', quand: 0 }]) {
    const l = Liaison.creer({ siege: 'aaaaaa', alea: Math.random, souvenir, maintenant: 1e12 });
    assert.equal(l.moi.siege, 'aaaaaa');
    assert.equal(l.moi.partie.colis, -1);
  }
});

/* ---------- Ce qui arrive de l'autre téléphone n'est jamais cru sur parole ---------- */

test('les données d’un autre jeu, ou sans queue ni tête, sont ignorées', () => {
  const l = Liaison.creer({ siege: 'aaaaaa', alea: Math.random });
  l.appeler();
  l.recevoir([null, 3, 'x', [], {}, { jeu: 'autre' }, { jeu: Liaison.JEU, siege: '<img src=x>' }, { jeu: Liaison.JEU }], 1);
  l.battre(1);
  assert.equal(l.enFace, false);
  assert.equal(l.relie, false);
});

test('les valeurs reçues sont ramenées dans leurs bornes', () => {
  const lu = Liaison.lire({
    jeu: Liaison.JEU, siege: 'bbbbbb', pret: 1, avec: 'aaaaaa<script>', echange: 1.5, mur: 99, taille: [1e9, 'a'], libre: { scene: '<b>', h: -5 },
    partie: { n: -3, cle: '../..', colis: 42, lot: 1e9 },
    pas: { cle: {}, rang: 1e9, fautes: [9, -1, 'x', 1], coloris: 77, pieces: [[1, 2, 3, 99], 'x'], lampes: [5, 0], votes: 'mtx', temps: Infinity, envois: [[1, 5000], 'x'] },
    vif: { a: 1, b: NaN, c: '2', 'd-1': 4, e: 1e99 },
  });
  assert.equal(lu.avec, '');
  assert.ok(Number.isInteger(lu.echange) && Number.isInteger(lu.mur) && lu.mur < 6);
  for (const cote of lu.taille) assert.ok(cote >= 200 && cote <= 3000);
  assert.deepEqual(lu.libre, { scene: '', h: 0 });
  assert.ok(lu.partie.n >= 0 && lu.partie.colis >= -1 && lu.partie.colis <= 4 && lu.partie.lot <= 999);
  assert.equal(lu.partie.cle, '');
  assert.ok(lu.pas.rang <= 40);
  for (const f of lu.pas.fautes) assert.ok(f >= 0 && f <= 3);
  assert.equal(lu.pas.votes, '');
  assert.ok(Number.isFinite(lu.pas.temps));
  assert.deepEqual(Object.keys(lu.vif).sort(), ['a', 'e']);
  assert.ok(Math.abs(lu.vif.e) <= 1e6);
});

test('un état normal se relit à l’identique', () => {
  const { m, a, b } = duo();
  a.commencer(3);
  a.noter(1, { fautes: 1, pieces: [[0, 1, 2, 3], [4, 5, 6, 0]] });
  a.moi.pas.votes = 'mt';
  a.moi.vif = { h: 0.42 };
  a.moi.pas.envois = [[2, 340], null, [1, 12]];
  m.avancer(1);
  assert.deepEqual(b.autre, a.moi);
});

/* ---------- Ce qui part sur le réseau ---------- */

test('on n’envoie que ce qui a changé', () => {
  const { a } = duo();
  a.changements();
  assert.equal(a.changements(), null);
  a.moi.vif = { h: 0.5 };
  assert.deepEqual(a.changements(), { vif: { h: 0.5 } });
  assert.equal(a.changements(), null);
});

test('l’état complet reste sous la limite de quatre kilo-octets', () => {
  const l = Liaison.creer({ siege: 'aaaaaa', alea: Math.random });
  l.appeler();
  l.commencer(4);
  for (let e = 0; e < 8; e++) l.noter(e, { fautes: 2, pieces: [[6, 6, 6, 6], [6, 6, 6, 6]], lampes: [1, 1, 1, 1, 1] });
  Object.assign(l.moi.pas, { votes: 'mtm', temps: 3599.99, envois: Array(14).fill([99, 1000]) });
  l.moi.vif = Object.fromEntries('abcdefghijkl'.split('').map((c) => [c, -0.123456789]));
  l.moi.nid = Array(5).fill({ vis: 14, coloris: [6, 6], pieces: [[[6, 6, 6, 6], [6, 6, 6, 6]], [[6, 6, 6, 6], [6, 6, 6, 6]]], lampes: [[1, 1, 1, 1, 1], [1, 1, 1, 1, 1]], quand: 1.8e12, temps: 3599 });
  assert.ok(Buffer.byteLength(JSON.stringify(l.moi)) < 3000, `${Buffer.byteLength(JSON.stringify(l.moi))} octets`);
});

/* ---------- Sans liaison ---------- */

test('sans liaison, on avance seul de son côté avec le même lot', () => {
  const l = Liaison.creer({ siege: 'aaaaaa', alea: Math.random });
  l.jouerSeul({ colis: 2, lot: 345, cote: 1 });
  assert.equal(l.seul, true);
  assert.equal(l.cote, 1);
  assert.deepEqual({ colis: l.moi.partie.colis, lot: l.moi.partie.lot }, { colis: 2, lot: 345 });
  l.valider(1);
  assert.equal(l.rangCommun, 1);
  l.battre(3);
  assert.equal(l.relie, false);
  l.quitter();
  assert.equal(l.seul, false);
});

/* ---------- Deux téléphones qui n'ont pas la même taille ---------- */

test('un dessin à cheval se règle sur le plus petit des deux écrans', () => {
  const { m, a, b } = duo();
  a.moi.taille = [412, 780];
  b.moi.taille = [375, 553];
  a.aDeux('accueil', 412, 780, 380);
  b.aDeux('accueil', 375, 553, 171);
  m.avancer(1);
  const commun = { l: 375, h: 553, libre: 171 };
  assert.deepEqual(a.aDeux('accueil', 412, 780, 380), commun);
  assert.deepEqual(b.aDeux('accueil', 375, 553, 171), commun);
});

test('la place libre commune est la plus petite des deux, même si elle est sur le grand écran', () => {
  const { m, a, b } = duo();
  a.moi.taille = [412, 780];
  b.moi.taille = [375, 553];
  a.aDeux('questions', 412, 730, 90);
  b.aDeux('questions', 375, 503, 130);
  m.avancer(1);
  assert.deepEqual(a.aDeux('questions', 412, 730, 90), { l: 375, h: 503, libre: 90 });
  assert.deepEqual(b.aDeux('questions', 375, 503, 130), { l: 375, h: 503, libre: 90 });
});

test('le premier arrivé sur un écran se cale déjà sur la taille de l’autre', () => {
  const { m, a, b } = duo();
  a.moi.taille = [412, 780];
  b.moi.taille = [375, 553];
  b.aDeux('drap', 375, 503);
  m.avancer(1);
  assert.deepEqual(a.aDeux('rapport', 412, 780), { l: 375, h: 553, libre: 553 }, 'la place libre du drap ne compte pas ici');
});

test('deux téléphones pareils gardent toute leur place', () => {
  const { m, a, b } = duo();
  for (const l of [a, b]) { l.moi.taille = [390, 660]; l.aDeux('catalogue', 390, 660, 560); }
  m.avancer(1);
  assert.deepEqual(a.aDeux('catalogue', 390, 660, 560), { l: 390, h: 660, libre: 560 });
});

test('sans voisin, ou si l’un est debout et l’autre couché, chacun garde sa place', () => {
  const l = Liaison.creer({ siege: 'aaaaaa', alea: Math.random });
  assert.deepEqual(l.aDeux('accueil', 412, 780, 380), { l: 412, h: 780, libre: 380 });
  const { m, a, b } = duo();
  a.moi.taille = [412, 780];
  b.moi.taille = [780, 340];
  b.aDeux('accueil', 780, 340, 340);
  m.avancer(1);
  assert.deepEqual(a.aDeux('accueil', 412, 780, 380), { l: 412, h: 780, libre: 380 });
});

/* ---------- Avant même de caresser le chien ---------- */

test('dès qu’une seule autre page est ouverte, chacun montre déjà sa moitié du chien', () => {
  const creer = (siege) => Liaison.creer({ siege, alea: () => 0.5 });
  const [a, b, c] = ['aaaaaa', 'bbbbbb', 'cccccc'].map(creer);
  b.recevoir([], 0);
  assert.equal(b.cote, 0, 'tout seul, on montre l’arrière');
  a.recevoir([b.moi], 0);
  b.recevoir([a.moi], 0);
  assert.deepEqual([a.cote, b.cote], [0, 1]);
  assert.equal(b.relie, false);
  b.recevoir([a.moi, c.moi], 1);
  assert.equal(b.cote, 0, 'à trois, on ne sait pas encore avec qui on jouera');
});

test('une page rechargée se remet en place toute seule, mais pas une page oubliée depuis longtemps', () => {
  const a = Liaison.creer({ siege: 'aaaaaa' });
  const b = Liaison.creer({ siege: 'bbbbbb' });
  a.appeler(); b.appeler();
  for (let t = 0; t < 1; t += 0.04) { a.recevoir([b.moi], t); b.recevoir([a.moi], t); a.battre(t); b.battre(t); }
  assert.equal(b.relie, true);
  const souvenir = JSON.parse(JSON.stringify(b.souvenir()));

  const revenue = Liaison.creer({ siege: 'cccccc', souvenir, maintenant: souvenir.quand + 60e3 });
  assert.equal(revenue.moi.pret, 1, 'une minute après, inutile de recaresser le chien');
  for (let t = 1; t < 3; t += 0.04) { a.recevoir([revenue.moi], t); revenue.recevoir([a.moi], t); a.battre(t); revenue.battre(t); }
  assert.equal(revenue.relie, true);

  const oubliee = Liaison.creer({ siege: 'cccccc', souvenir, maintenant: souvenir.quand + 3600e3 });
  assert.equal(oubliee.moi.pret, 0, 'une heure après, on redemande');
});
