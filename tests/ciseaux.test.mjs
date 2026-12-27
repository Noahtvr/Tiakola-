import test from 'node:test';
import assert from 'node:assert/strict';
import { Regles, partieVide, jouer, poser, types, distance } from './aide.mjs';

function filEntreDeux(xGauche = 300, xDroite = 560) {
  const partie = partieVide();
  poser(partie, 0, xGauche, 200);
  poser(partie, 1, xDroite, 200);
  jouer(partie, 1.5);
  return partie;
}

const milieu = (partie) => partie.fil.noeuds[15];
const compter = (evenements, type) => types(evenements).filter((t) => t === type).length;

/** Lance des ciseaux droit sur le fil et les laisse couper. */
function couper(partie) {
  const m = milieu(partie);
  Regles.ajouterCiseaux(partie, { x: m.x, y: m.y + 70, vitesse: 90 });
  const evenements = jouer(partie, 1.6);
  assert.equal(compter(evenements, 'coupe'), 1);
  return evenements;
}

/** Les deux grues volent l'une vers l'autre pendant une seconde et demie. */
function seRetrouver(partie) {
  return jouer(partie, 1.5, () => {
    const [a, b] = partie.grues;
    if (distance(a, b) < 45) return [{}, {}];
    return [
      { direction: { x: b.x - a.x, y: b.y - a.y } },
      { direction: { x: a.x - b.x, y: a.y - b.y } },
    ];
  });
}

test('les ciseaux cherchent le fil, où qu’il aille', () => {
  const partie = filEntreDeux();
  Regles.ajouterCiseaux(partie, { x: 20, y: 60, vitesse: 90 });
  const depart = distance(partie.ciseaux[0], milieu(partie));
  jouer(partie, 2);
  // Le fil change de place : ils doivent tourner pour le suivre.
  poser(partie, 0, 560, 90);
  poser(partie, 1, 780, 90);
  jouer(partie, 1);
  const avant = distance(partie.ciseaux[0], milieu(partie));
  jouer(partie, 2);
  assert.ok(avant < depart + 300);
  assert.ok(distance(partie.ciseaux[0], milieu(partie)) < avant - 120);
});

test('couper le fil coûte une bobine, une seule', () => {
  const partie = filEntreDeux();
  assert.equal(partie.bobines, 3);
  couper(partie);
  assert.equal(partie.bobines, 2);
  assert.equal(partie.fil.coupe !== null, true);
  // D'autres ciseaux arrivent alors que le fil est déjà par terre : rien de plus à perdre.
  Regles.ajouterCiseaux(partie, { x: 430, y: 300, vitesse: 90 });
  const evenements = jouer(partie, 2);
  assert.equal(compter(evenements, 'coupe'), 0);
  assert.equal(partie.bobines, 2);
});

test('un fil coupé n’attrape plus rien et n’essuie plus rien', () => {
  const partie = filEntreDeux();
  couper(partie);
  jouer(partie, 1);
  const bout = partie.fil.noeuds[6];
  Regles.ajouterVolante(partie, { x: bout.x, y: bout.y, vx: 0, vy: 0 });
  Regles.ajouterGoutte(partie, { x: bout.x, y: bout.y, vx: 0, vy: 0 });
  const evenements = jouer(partie, 0.5);
  assert.deepEqual(types(evenements), []);
  assert.equal(partie.prises.length, 0);
});

test('un fil coupé ne retient plus personne', () => {
  const partie = filEntreDeux();
  couper(partie);
  jouer(partie, 2, [{ direction: { x: -1, y: 0 } }, { direction: { x: 1, y: 0 } }]);
  assert.ok(distance(partie.grues[0], partie.grues[1]) > Regles.LONGUEUR * 1.8);
});

test('se rejoindre renoue le fil, et il attrape de nouveau', () => {
  const partie = filEntreDeux();
  couper(partie);
  const evenements = seRetrouver(partie);
  assert.equal(compter(evenements, 'renoue'), 1);
  assert.equal(partie.fil.coupe, null);
  assert.equal(partie.bobines, 2);
  jouer(partie, 1.2, [{ direction: { x: -1, y: 0 } }, { direction: { x: 1, y: 0 } }]);
  const m = milieu(partie);
  Regles.ajouterVolante(partie, { x: m.x, y: m.y, vx: 0, vy: 0 });
  jouer(partie, 0.2);
  assert.equal(partie.prises.length, 1);
});

test('les petites grues déjà prises restent sur le fil quand il est coupé', () => {
  const partie = filEntreDeux();
  for (let i = 0; i < 4; i++) Regles.ajouterVolante(partie, { x: milieu(partie).x, y: milieu(partie).y, vx: 0, vy: 0 });
  jouer(partie, 0.2);
  couper(partie);
  assert.equal(partie.prises.length, 4);
});

test('un fil tout juste renoué ne craint rien pendant un instant', () => {
  const partie = filEntreDeux();
  couper(partie);
  seRetrouver(partie);
  const m = milieu(partie);
  Regles.ajouterCiseaux(partie, { x: m.x, y: m.y + 25, vitesse: 90 });
  const evenements = jouer(partie, 0.4);
  assert.equal(compter(evenements, 'coupe'), 0);
  assert.equal(partie.bobines, 2);
});

test('un coup d’aile chasse les ciseaux, qui ne coupent plus rien', () => {
  const partie = filEntreDeux();
  const blanche = partie.grues[0];
  Regles.ajouterCiseaux(partie, { x: blanche.x - 90, y: blanche.y, vitesse: 90 });
  const evenements = jouer(partie, 6);
  assert.equal(compter(evenements, 'chasse'), 1);
  assert.equal(compter(evenements, 'coupe'), 0);
  assert.equal(partie.ciseaux.length, 0);
  assert.equal(partie.bobines, 3);
});

test('après avoir coupé, les ciseaux s’en vont', () => {
  const partie = filEntreDeux();
  couper(partie);
  jouer(partie, 6);
  assert.equal(partie.ciseaux.length, 0);
});

test('on peut renouer trois fois ; la coupure suivante met fin au motif', () => {
  const partie = filEntreDeux();
  for (const reste of [2, 1, 0]) {
    couper(partie);
    assert.equal(partie.bobines, reste);
    assert.equal(partie.etat, 'jeu');
    seRetrouver(partie);
    assert.equal(partie.fil.coupe, null);
    jouer(partie, 3, [{ direction: { x: -1, y: 0 } }, { direction: { x: 1, y: 0 } }]);
  }
  const evenements = couper(partie);
  assert.equal(partie.etat, 'perdue');
  assert.equal(types(evenements).at(-1), 'perdu');
  assert.equal(partie.bobines, 0);
});

test('une rencontre se signale une fois, pas à chaque image', () => {
  const partie = filEntreDeux();
  const premiere = seRetrouver(partie);
  assert.equal(compter(premiere, 'rencontre'), 1);
  assert.equal(compter(jouer(partie, 2), 'rencontre'), 0);
  jouer(partie, 0.8, [{ direction: { x: -1, y: 0 } }, { direction: { x: 1, y: 0 } }]);
  assert.equal(compter(seRetrouver(partie), 'rencontre'), 1);
});
