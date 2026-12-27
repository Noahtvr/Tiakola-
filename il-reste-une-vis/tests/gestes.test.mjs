import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/regles.js';
import '../js/gestes.js';

const { Regles, Gestes } = globalThis;
const DT = 1 / 60;
const GRAINES = Array.from({ length: 40 }, (_, i) => i * 131 + 7);
const borner = (v, a, b) => Math.min(b, Math.max(a, v));

/** Une valeur vue avec un temps de retard, comme à travers le réseau et le temps de réaction. */
function enRetard(secondes, depart = 0) {
  const file = Array(Math.max(1, Math.round(secondes / DT))).fill(depart);
  return (v) => { file.push(v); return file.shift(); };
}

/* ---------- Tenir et visser ---------- */

/** Deux robots : l'un garde la planche droite, l'autre tourne quand on lui dit « vas-y ». */
function visserADeux({ tours, germe }, { vitesse = 1.1, reaction = 0.25, reseau = 0.15, ecoute = true, tient = true, max = 60 } = {}) {
  const planche = Gestes.planche(germe);
  const vis = Gestes.vis(tours);
  const versTenue = enRetard(reseau); const versVis = enRetard(reseau);
  const oeil = enRetard(reaction); const oreille = enRetard(reaction + 0.25);
  let doigt = 0; let t = 0; let fini = false; let avant = 0;
  while (!fini && t < max) {
    t += DT;
    // Celui qui tient corrige ce qu'il a vu il y a un instant, en anticipant un peu le mouvement.
    const vu = oeil(planche.devers);
    doigt = borner(doigt - vu * 3.5 * DT - (vu - avant) * 0.25, -1, 1);
    avant = vu;
    Gestes.tenir(planche, { doigt: tient ? doigt : null, vitesse: versTenue(vis.vitesse) }, DT);
    const vasY = oreille(Gestes.estDroite(planche.devers) ? 1 : 0);
    const angle = !ecoute || vasY ? vitesse * 2 * Math.PI * DT : 0;
    for (const e of Gestes.tourner(vis, angle, versVis(planche.devers), DT)) if (e === 'finie') fini = true;
  }
  return { t, fini, fautes: vis.fautes };
}

test('visser : à deux et en s’écoutant, on y arrive vite et presque sans faute', () => {
  const essais = GRAINES.flatMap((g) => Regles.epreuve('visser', 1, g).manches.map((m) => visserADeux(m)));
  assert.ok(essais.every((e) => e.fini));
  const moyenne = essais.reduce((n, e) => n + e.t, 0) / essais.length;
  assert.ok(moyenne > 4 && moyenne < 14, `durée moyenne ${moyenne.toFixed(1)} s`);
  assert.ok(essais.reduce((n, e) => n + e.fautes, 0) / essais.length < 0.35);
});

test('visser : si personne ne tient la planche, la vis n’avance pas et finit par riper', () => {
  const { fini, fautes } = visserADeux({ tours: 5, germe: 1 }, { tient: false, ecoute: false, max: 12 });
  assert.equal(fini, false);
  assert.equal(fautes, 2, 'pas plus de deux fautes par vis');
});

test('visser : foncer sans écouter coûte plus cher', () => {
  const total = (options) => GRAINES.reduce((n, g) => n + visserADeux(Regles.epreuve('visser', 1, g).manches[0], options).fautes, 0);
  assert.ok(total({ ecoute: false, vitesse: 2.4 }) > total({}) + 8);
});

test('visser : tourner à l’envers ne dévisse rien', () => {
  const vis = Gestes.vis(5);
  for (let i = 0; i < 60; i++) Gestes.tourner(vis, 0.12, 0, DT);
  const { faite } = vis;
  assert.ok(faite > 0);
  for (let i = 0; i < 60; i++) Gestes.tourner(vis, -0.12, 0, DT);
  assert.ok(vis.faite >= faite);
});

test('visser : une planche lâchée tombe', () => {
  const planche = Gestes.planche(0);
  for (let i = 0; i < 90; i++) Gestes.tenir(planche, { doigt: null, vitesse: 0 }, DT);
  assert.equal(Gestes.estDroite(planche.devers), false);
});

/* ---------- Porter ---------- */

/**
 * Deux porteurs. Le guetteur voit venir l'obstacle et l'annonce ; l'autre l'entend un peu plus tard.
 * À la sortie, c'est l'inverse : l'autre voit que c'est passé, et le dit.
 * Le téléphone de gauche calcule tout ; la main droite lui arrive en retard.
 */
function porterADeux(epreuve, { reaction = 0.35, voix = 0.8, reseau = 0.15, parle = true, adresse = 0.05, max = 60, graine = 1 } = {}) {
  const h = Regles.hasard(graine);
  const etat = Gestes.traversee(epreuve);
  const mains = [0.5, 0.5]; const cibles = [0.5, 0.5];
  const versGauche = enRetard(reseau, 0.5);
  const yeux = [0, 1].map(() => enRetard(reaction, null)); const oreilles = [0, 1].map(() => enRetard(voix, null));
  const suivies = [null, null];
  let t = 0;
  while (!etat.fini && t < max) {
    t += DT;
    const ordre = Gestes.consigne(epreuve, etat.distance);
    const obstacle = ordre && epreuve.obstacles[ordre.de];
    const ou = ordre && Gestes.position(obstacle, etat.distance, etat.guetteur);
    for (const cote of [0, 1]) {
      const chezMoi = ordre && (cote ? ou > -0.1 : ou < 0.1);
      const vu = yeux[cote](cote === etat.guetteur || chezMoi ? ordre : null);
      const entendu = oreilles[cote](ordre);
      for (const su of parle ? [entendu, vu] : [vu]) {
        if (!su || (suivies[cote] && su.a <= suivies[cote].a)) continue;
        suivies[cote] = su;
        cibles[cote] = borner((su.type === 'sol' ? su.haut + 0.17 : su.haut - 0.17) + h.entre(-adresse, adresse), 0.02, 0.98);
      }
      // Chacun remonte un peu quand le vase glisse vers lui.
      const penche = etat.objet * (cote ? 1 : -1) * 0.14;
      mains[cote] = Gestes.main(mains[cote], borner(cibles[cote] + penche, 0, 1), DT);
    }
    Gestes.porter(etat, [mains[0], versGauche(mains[1])], DT);
  }
  return { etat, t };
}

test('porter : le guetteur a le temps de prévenir, et change de côté d’un meuble à l’autre', () => {
  const guetteurs = [1, 2, 3, 4, 5].map((niveau) => Regles.epreuve('porter', niveau, 3).guetteur);
  assert.deepEqual([...new Set(guetteurs)].sort(), [0, 1]);
  const epreuve = Regles.epreuve('porter', 1, 3);
  const [o] = epreuve.obstacles;
  const contact = o.x - o.larg / 2;
  assert.equal(Gestes.consigne(epreuve, contact - epreuve.vitesse * (epreuve.preavis - 0.1)).type, o.type);
  assert.equal(Gestes.consigne(epreuve, contact - epreuve.vitesse * (epreuve.preavis + 0.1)), null);
  assert.equal(Gestes.consigne(epreuve, epreuve.longueur), null, 'plus rien à crier à l’arrivée');
  assert.ok(epreuve.preavis >= 1.8);
});

test('porter : deux personnes qui se parlent arrivent au bout avec peu de casse', () => {
  for (const [niveau, plafond] of [[1, 0.5], [2, 0.7], [3, 0.9], [4, 1.1], [5, 1.3]]) {
    let fautes = 0;
    for (const g of GRAINES) {
      const { etat } = porterADeux(Regles.epreuve('porter', niveau, g), { graine: g });
      assert.ok(etat.fini);
      fautes += etat.fautes;
    }
    assert.ok(fautes / GRAINES.length <= plafond, `niveau ${niveau} : ${(fautes / GRAINES.length).toFixed(2)} faute par traversée`);
  }
});

test('porter : sans se parler, on casse nettement plus', () => {
  const total = (options) => GRAINES.reduce((n, g) => n + porterADeux(Regles.epreuve('porter', 2, g), options).etat.fautes, 0);
  assert.ok(total({ parle: false }) > total({}) + GRAINES.length * 0.6);
});

test('porter : un vase bien calé ne bouge pas, une planche penchée le fait glisser vers le bas', () => {
  const calme = { obstacles: [], vitesse: 0.5, longueur: 100 };
  const etat = Gestes.traversee(calme);
  for (let i = 0; i < 300; i++) Gestes.porter(etat, [0.5, 0.53], DT);
  assert.equal(etat.objet, 0);
  for (let i = 0; i < 40; i++) Gestes.porter(etat, [0.8, 0.4], DT);
  assert.ok(etat.objet > 0.1, 'le côté droit est plus bas : il part à droite');
});

test('porter : le vase tombe, compte une faute, puis un autre prend sa place', () => {
  const etat = Gestes.traversee({ obstacles: [], vitesse: 0.5, longueur: 100 });
  const vus = [];
  for (let i = 0; i < 60 * 3; i++) vus.push(...Gestes.porter(etat, [1, 0], DT));
  assert.equal(vus.filter((e) => e.type === 'tombe').length >= 1, true);
  assert.ok(etat.fautes >= 1);
  for (let i = 0; i < 60 * 3; i++) Gestes.porter(etat, [0.5, 0.5], DT);
  assert.ok(Math.abs(etat.objet) < 1 && etat.absent === 0);
});

test('porter : un même obstacle ne compte qu’une fois, et jamais plus de trois fautes', () => {
  const epreuve = Regles.epreuve('porter', 5, 77);
  const etat = Gestes.traversee(epreuve);
  let chocs = 0;
  for (let i = 0; i < 60 * 60 && !etat.fini; i++) chocs += Gestes.porter(etat, [0.02, 0.02], DT).filter((e) => e.type === 'choc').length;
  assert.equal(chocs, epreuve.obstacles.filter((o) => o.type === 'sol').length);
  assert.ok(etat.fini && etat.fautes <= 3);
});

test('porter : la main ne se téléporte pas, et retombe quand on lâche', () => {
  assert.ok(Gestes.main(0, 1, 0.1) < 0.3);
  let h = 0.9;
  for (let i = 0; i < 60; i++) h = Gestes.main(h, null, DT);
  assert.ok(h < 0.5);
});

/* ---------- Se passer les outils ---------- */

const BORDS = { largeur: 390, hauteur: 300, marge: 34 };

test('outils : lancé vers l’autre téléphone, un outil quitte l’écran ; de l’autre côté, il rebondit', () => {
  for (const cote of [0, 1]) {
    const versLui = cote === 0 ? 1 : -1;
    const lance = { id: 'scie', x: 195, y: 150, vx: 900 * versLui, vy: 40 };
    const passes = [];
    for (let i = 0; i < 120; i++) passes.push(...Gestes.glisser([lance], { ...BORDS, cote }, DT));
    assert.equal(passes.length, 1);
    assert.equal(passes[0].id, 'scie');
    const rate = { id: 'scie', x: 195, y: 150, vx: -900 * versLui, vy: 0 };
    for (let i = 0; i < 240; i++) assert.deepEqual(Gestes.glisser([rate], { ...BORDS, cote }, DT), []);
    assert.ok(rate.x >= BORDS.marge - 1 && rate.x <= BORDS.largeur - BORDS.marge + 1);
  }
});

test('outils : poussé doucement jusqu’au bord, un outil passe aussi', () => {
  const o = { id: 'scie', x: 388, y: 150, vx: 0, vy: 0 };
  const passes = [];
  for (let i = 0; i < 30; i++) passes.push(...Gestes.glisser([o], { ...BORDS, cote: 0 }, DT));
  assert.equal(passes.length, 1);
});

test('outils : un outil qui arrive s’arrête loin du bord, à portée de doigt', () => {
  for (const cote of [0, 1]) {
    const o = Gestes.arriver('pince', 420, { ...BORDS, cote });
    for (let i = 0; i < 180; i++) assert.deepEqual(Gestes.glisser([o], { ...BORDS, cote }, DT), []);
    const duBord = cote === 0 ? BORDS.largeur - o.x : o.x;
    assert.ok(duBord > 60 && duBord < 220, `à ${duBord.toFixed(0)} px du bord`);
    assert.ok(Math.abs(o.vx) < 1);
    assert.ok(Math.abs(o.y - 126) < 2, 'il arrive à la hauteur d’où il est parti');
  }
});

test('outils : chaque outil est toujours d’un seul côté, quoi qu’on se soit envoyé', () => {
  const h = Regles.hasard(5);
  const { depart } = Regles.epreuve('passer', 2, 12);
  const tous = Gestes.tousLesOutils(depart);
  const envois = [Array(tous.length).fill(null), Array(tous.length).fill(null)];
  for (let i = 0; i < 300; i++) {
    const cote = h.entier(2);
    const ici = Gestes.outilsChez(cote, depart, envois);
    const la = Gestes.outilsChez(1 - cote, depart, envois);
    assert.equal(ici.length + la.length, tous.length);
    assert.ok(ici.every((o) => !la.includes(o)));
    if (!ici.length) continue;
    const k = tous.indexOf(h.parmi(ici));
    envois[cote][k] = [(envois[cote][k]?.[0] || 0) + 1, 500];
  }
});

test('un outil attrapé dès son arrivée et renvoyé aussitôt repart bien chez l’autre', () => {
  for (const cote of [0, 1]) {
    const bords = { largeur: 390, hauteur: 300, marge: 34, cote };
    const o = Gestes.arriver('scie', 500, bords);
    for (let i = 0; i < 3; i++) assert.deepEqual(Gestes.glisser([o], bords, 1 / 60), []);
    // Le doigt l'attrape au bord, puis le relance vers l'autre téléphone.
    o.tenu = true;
    assert.deepEqual(Gestes.glisser([o], bords, 1 / 60), []);
    Object.assign(o, { tenu: false, vx: cote ? -900 : 900 });
    let partis = [];
    for (let i = 0; i < 60 && !partis.length; i++) partis = Gestes.glisser([o], bords, 1 / 60);
    assert.deepEqual(partis.map((p) => p.id), ['scie'], `côté ${cote}`);
  }
});

test('des outils empilés s’écartent tout seuls, sans jamais passer chez l’autre', () => {
  for (const cote of [0, 1]) {
    const bords = { largeur: 390, hauteur: 300, marge: 34, cote };
    const auBord = cote ? 40 : 350;
    const pile = ['scie', 'pince', 'metre'].map((id) => ({ id, x: auBord, y: 150, vx: 0, vy: 0 }));
    for (let i = 0; i < 90; i++) assert.deepEqual(Gestes.glisser(pile, bords, 1 / 60), []);
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
      const ecart = Math.hypot(pile[a].x - pile[b].x, pile[a].y - pile[b].y);
      assert.ok(ecart > 55, `${pile[a].id} et ${pile[b].id} à ${ecart.toFixed(0)} px`);
    }
  }
});

test('un outil tenu à la main ne se fait pas pousser', () => {
  const bords = { largeur: 390, hauteur: 300, marge: 34, cote: 0 };
  const main = { id: 'scie', x: 200, y: 150, vx: 0, vy: 0, tenu: true };
  Gestes.glisser([main, { id: 'pince', x: 200, y: 150, vx: 0, vy: 0 }], bords, 1 / 60);
  assert.deepEqual([main.x, main.y], [200, 150]);
});

/* ---------- Les touchers dont le navigateur avale le clic ---------- */

test('un toucher suivi de son clic n’est pas compté deux fois', () => {
  const t = Gestes.touchers();
  t.poser(1, 'Allumer', 100, 100);
  const jeton = t.lever(1);
  assert.equal(t.cliquer('Allumer', 20), true);
  assert.equal(t.rendre(jeton, 90), null);
});

test('un toucher resté sans clic est rendu, et le clic en retard ne compte pas', () => {
  const t = Gestes.touchers();
  t.poser(1, 'Allumer', 100, 100);
  t.bouger(1, 104, 97);
  const jeton = t.lever(1);
  assert.equal(t.rendre(jeton, 90), 'Allumer');
  assert.equal(t.cliquer('Allumer', 300), false);
  assert.equal(t.cliquer('Allumer', 2000), true);
});

test('appuyer deux fois de suite sur le même bouton compte deux fois', () => {
  const t = Gestes.touchers();
  t.poser(1, 'Autre carton', 100, 100);
  assert.equal(t.rendre(t.lever(1), 90), 'Autre carton');
  t.poser(2, 'Autre carton', 100, 100);
  t.lever(2);
  assert.equal(t.cliquer('Autre carton', 250), true);
});

test('un glissé, un doigt annulé ou un toucher à côté des boutons ne cliquent rien', () => {
  const t = Gestes.touchers();
  t.poser(1, 'fil', 100, 100);
  t.bouger(1, 100, 130);
  t.bouger(1, 100, 100);
  assert.equal(t.lever(1), null);
  t.poser(2, 'fil', 100, 100);
  t.annuler(2);
  assert.equal(t.lever(2), null);
  t.poser(3, null, 100, 100);
  assert.equal(t.lever(3), null);
});

test('deux pouces à la fois : chacun a son toucher', () => {
  const t = Gestes.touchers();
  t.poser(1, 'pied', 40, 100);
  t.poser(2, 'Visser', 300, 100);
  const [a, b] = [t.lever(2), t.lever(1)];
  assert.equal(t.cliquer('pied', 10), true);
  assert.equal(t.rendre(a, 90), 'Visser');
  assert.equal(t.rendre(b, 95), null);
});
