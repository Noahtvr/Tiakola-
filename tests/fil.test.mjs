import test from 'node:test';
import assert from 'node:assert/strict';
import { Regles, partieVide, jouer, distance, longueurDuFil, poser } from './aide.mjs';

test('le monde a la même surface sur un téléphone, une tablette ou un ordinateur', () => {
  for (const [l, h] of [[844, 390], [390, 844], [1024, 768], [1920, 1080]]) {
    const monde = Regles.dimensionsMonde(l, h);
    assert.ok(Math.abs(monde.largeur * monde.hauteur - 330000) < 1, `${l}x${h}`);
    assert.ok(Math.abs(monde.largeur / monde.hauteur - l / h) < 1e-9, `${l}x${h}`);
    assert.ok(Math.abs(monde.largeur * monde.echelle - l) < 1e-6, `${l}x${h}`);
  }
});

test('chaque bout du fil reste dans le bec de sa grue', () => {
  const partie = partieVide();
  jouer(partie, 1.5, (t) => [
    { direction: { x: Math.sin(t * 5), y: Math.cos(t * 7) } },
    { direction: { x: Math.cos(t * 4), y: Math.sin(t * 6) } },
  ]);
  const noeuds = partie.fil.noeuds;
  assert.ok(distance(noeuds[0], Regles.bec(partie.grues[0])) < 1e-6);
  assert.ok(distance(noeuds.at(-1), Regles.bec(partie.grues[1])) < 1e-6);
});

test('le fil ne s’étire pas, même secoué', () => {
  const partie = partieVide();
  let pire = 0;
  for (let i = 0; i < 60 * 8; i++) {
    const t = i / 60;
    Regles.avancer(partie, [
      { direction: { x: Math.sign(Math.sin(t * 9)), y: Math.sign(Math.cos(t * 5)) } },
      { direction: { x: Math.sign(Math.cos(t * 8)), y: Math.sign(Math.sin(t * 11)) } },
    ], 1 / 60);
    pire = Math.max(pire, longueurDuFil(partie));
  }
  assert.ok(pire < Regles.LONGUEUR * 1.06, `longueur maximale : ${pire.toFixed(1)}`);
});

test('deux grues qui se fuient sont retenues par le fil', () => {
  const partie = partieVide();
  jouer(partie, 3, [{ direction: { x: -1, y: 0 } }, { direction: { x: 1, y: 0 } }]);
  const ecart = distance(Regles.bec(partie.grues[0]), Regles.bec(partie.grues[1]));
  assert.ok(ecart > Regles.LONGUEUR * 0.95, `écart : ${ecart.toFixed(1)}`);
  assert.ok(ecart < Regles.LONGUEUR * 1.03, `écart : ${ecart.toFixed(1)}`);
});

test('tirer sur le fil entraîne l’autre grue', () => {
  const partie = partieVide();
  const depart = partie.grues[1].x;
  jouer(partie, 2, [{ direction: { x: -1, y: 0 } }, {}]);
  assert.ok(partie.grues[1].x < depart - 40, `déplacement : ${(partie.grues[1].x - depart).toFixed(1)}`);
});

test('le fil pend entre deux grues proches', () => {
  const partie = partieVide();
  poser(partie, 0, 360, 150);
  poser(partie, 1, 484, 150);
  jouer(partie, 2);
  const milieu = partie.fil.noeuds[Math.floor(partie.fil.noeuds.length / 2)];
  assert.ok(milieu.y > 240, `milieu du fil à y = ${milieu.y.toFixed(1)}`);
});
