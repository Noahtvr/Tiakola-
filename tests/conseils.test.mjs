import test from 'node:test';
import assert from 'node:assert/strict';
import { Regles, RIEN, partieVide, jouer } from './aide.mjs';
import '../js/conseils.js';

const { Conseils } = globalThis;

/** Fait vivre la partie et les conseils ensemble ; rend tout ce qui a été dit, et où était la chose montrée. */
function ecouter(partie, conseils, secondes) {
  const dits = [];
  for (let t = 0; t < secondes; t += 1 / 60) {
    const evenements = Regles.avancer(partie, RIEN, 1 / 60);
    const conseil = conseils.suivant(partie, evenements, 1 / 60);
    if (conseil) dits.push({ ...conseil, lieu: { ...conseil.cible() } });
  }
  return dits;
}

test('la première volée apprend à se servir du fil, et montre une petite grue', () => {
  const partie = partieVide();
  Regles.ajouterVolante(partie, { x: 200, y: 60, vx: 0, vy: 5 });
  const [conseil, ...reste] = ecouter(partie, Conseils.creer([]), 1);
  assert.match(conseil.texte, /fil/);
  assert.equal(conseil.cible(), partie.volantes[0]);
  assert.equal(reste.length, 0);
});

test('on ne pointe pas une petite grue encore hors de l’écran', () => {
  const partie = partieVide();
  Regles.ajouterVolante(partie, { x: -60, y: 100, vx: 40, vy: 0 });
  const conseils = Conseils.creer([]);
  assert.equal(ecouter(partie, conseils, 1).length, 0);
  assert.equal(ecouter(partie, conseils, 1.5).length, 1);
});

test('un conseil déjà vu ne revient pas, même dans une autre partie', () => {
  const vus = [];
  const premiere = partieVide();
  Regles.ajouterVolante(premiere, { x: 200, y: 60, vx: 0, vy: 5 });
  ecouter(premiere, Conseils.creer(vus), 1);
  assert.deepEqual(vus, ['fil']);
  const seconde = partieVide();
  Regles.ajouterVolante(seconde, { x: 200, y: 60, vx: 0, vy: 5 });
  assert.equal(ecouter(seconde, Conseils.creer(vus), 1).length, 0);
});

test('la première goutte et les premiers ciseaux sont annoncés avant de faire mal', () => {
  const pluie = partieVide();
  Regles.ajouterGoutte(pluie, { x: 60, y: -12, vx: 0, vy: 130 });
  const [goutte] = ecouter(pluie, Conseils.creer(['fil']), 1);
  assert.match(goutte.texte, /eau/);
  assert.ok(goutte.lieu.y > 0 && goutte.lieu.y < 60, `annoncée à y = ${goutte.lieu.y}`);

  const lames = partieVide();
  Regles.ajouterCiseaux(lames, { x: 100, y: -30, vitesse: 82 });
  const [ciseaux] = ecouter(lames, Conseils.creer(['fil']), 1.2);
  assert.match(ciseaux.texte, /coup d’aile/);
  assert.equal(ciseaux.cible(), lames.ciseaux[0]);
  assert.ok(ciseaux.lieu.y > 0 && ciseaux.lieu.y < 60);
});

test('le premier danger ralentit le temps, un simple rappel non', () => {
  const partie = partieVide();
  Regles.ajouterGoutte(partie, { x: 60, y: -12, vx: 0, vy: 130 });
  const [conseil] = ecouter(partie, Conseils.creer(['fil']), 1);
  assert.equal(conseil.ralenti, true);
});

test('une grue trempée apprend à se rejoindre', () => {
  const partie = partieVide();
  Regles.ajouterGoutte(partie, { x: partie.grues[0].x, y: partie.grues[0].y - 60, vx: 0, vy: 150 });
  const dits = ecouter(partie, Conseils.creer(['fil', 'pluie']), 1);
  assert.equal(dits.length, 1);
  assert.match(dits[0].texte, /[Rr]ejoignez-vous/);
  assert.equal(dits[0].cible(), partie.grues[0]);
});

test('le vent s’annonce à la première rafale', () => {
  const partie = partieVide({ motif: 3 });
  const dits = ecouter(partie, Conseils.creer(['fil', 'pluie']), 5);
  assert.equal(dits.length, 1);
  assert.match(dits[0].texte, /vent/);
});

test('le fil coupé : le conseil vient tout de suite la première fois', () => {
  const partie = partieVide();
  Regles.ajouterCiseaux(partie, { x: 422, y: 215, vitesse: 120 });
  const dits = ecouter(partie, Conseils.creer(['fil', 'ciseaux']), 1.2);
  assert.ok(partie.fil.coupe !== null);
  assert.equal(dits.length, 1);
  assert.match(dits[0].texte, /renouer/);
});

test('… et les fois suivantes seulement si le fil reste coupé', () => {
  const partie = partieVide();
  const conseils = Conseils.creer(['fil', 'ciseaux', 'noeud']);
  Regles.ajouterCiseaux(partie, { x: 422, y: 215, vitesse: 120 });
  assert.equal(ecouter(partie, conseils, 1.2).length, 0);
  assert.ok(partie.fil.coupe !== null);
  assert.equal(ecouter(partie, conseils, 4).length, 1);
});

test('un seul conseil à la fois : le suivant attend que le premier soit lu', () => {
  const partie = partieVide();
  Regles.ajouterVolante(partie, { x: 200, y: 60, vx: 0, vy: 2 });
  Regles.ajouterGoutte(partie, { x: 60, y: 5, vx: 0, vy: 20 });
  const conseils = Conseils.creer([]);
  assert.equal(ecouter(partie, conseils, 1).length, 1);
  assert.equal(ecouter(partie, conseils, Conseils.DUREE).length, 1);
});

test('le fil coupé passe avant tout : son conseil remplace celui qu’on lisait', () => {
  const partie = partieVide();
  jouer(partie, 1); // le temps que le fil retombe
  Regles.ajouterVolante(partie, { x: 200, y: 60, vx: 0, vy: 2 });
  Regles.ajouterCiseaux(partie, { x: 422, y: 220, vitesse: 70 });
  const dits = ecouter(partie, Conseils.creer(['ciseaux']), 2);
  assert.deepEqual(dits.map((d) => d.cle), ['fil', 'noeud']);
});

test('le conseil pour renouer reste tant que le fil est coupé, et s’en va dès qu’il est renoué', () => {
  const partie = partieVide();
  Regles.ajouterCiseaux(partie, { x: 422, y: 215, vitesse: 120 });
  const [conseil] = ecouter(partie, Conseils.creer(['fil', 'ciseaux']), 1.2);
  assert.equal(conseil.tant(), true);
  jouer(partie, 1.5, [{ direction: { x: 1, y: 0 } }, { direction: { x: -1, y: 0 } }]);
  assert.equal(partie.fil.coupe, null);
  assert.equal(conseil.tant(), false);
});

test('une fois la petite grue attrapée, le conseil ne montre plus rien du doigt', () => {
  const partie = partieVide();
  jouer(partie, 1);
  const { x, y } = partie.fil.noeuds[15];
  Regles.ajouterVolante(partie, { x, y: y - 60, vx: 0, vy: 60 });
  const [conseil] = ecouter(partie, Conseils.creer([]), 0.1);
  assert.ok(conseil.cible());
  jouer(partie, 1.5);
  assert.equal(partie.prises.length, 1);
  assert.equal(conseil.cible(), null);
});
