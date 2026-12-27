import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/manettes.js';

const { Manettes } = globalThis;
const LARGEUR = 800;
const presque = (reel, voulu) => assert.ok(Math.abs(reel - voulu) < 1e-9, `${reel} au lieu de ${voulu}`);
const neuves = () => {
  const m = Manettes.creer();
  m.regler({ largeur: LARGEUR, echelle: 1 });
  return m;
};

test('un doigt posé à gauche conduit la grue blanche, à droite la grue rouge', () => {
  const m = neuves();
  assert.equal(m.poser(1, 100), 0);
  assert.equal(m.poser(2, 700), 1);
  m.glisser(1, 10, 0);
  m.glisser(2, 0, -10);
  const [blanche, rouge] = m.lire();
  assert.ok(blanche.glisse.x > 0 && blanche.glisse.y === 0);
  assert.ok(rouge.glisse.x === 0 && rouge.glisse.y < 0);
});

test('les petits glissements s’additionnent, puis repartent de zéro une fois lus', () => {
  const m = neuves();
  m.poser(1, 100);
  m.glisser(1, 4, 2);
  m.glisser(1, 6, 3);
  const [blanche] = m.lire();
  assert.equal(blanche.glisse.x / blanche.glisse.y, 2);
  presque(blanche.glisse.x, 10 * Manettes.ELAN);
  assert.equal(m.lire()[0].glisse, undefined);
});

test('le même geste a le même effet sur un petit et sur un grand écran', () => {
  const m = neuves();
  m.poser(1, 100);
  m.glisser(1, 10, 0);
  const petit = m.lire()[0].glisse.x;
  m.regler({ largeur: LARGEUR * 2, echelle: 2 });
  m.glisser(1, 20, 0);
  presque(m.lire()[0].glisse.x, petit);
});

test('un doigt garde sa grue même s’il traverse tout l’écran', () => {
  const m = neuves();
  m.poser(1, 390);
  m.glisser(1, 300, 0);
  m.glisser(1, 50, 0);
  const [blanche, rouge] = m.lire();
  presque(blanche.glisse.x, 350 * Manettes.ELAN);
  assert.equal(rouge.glisse, undefined);
});

test('deux doigts du même côté : le second prend la grue restée libre', () => {
  const m = neuves();
  assert.equal(m.poser(1, 100), 0);
  assert.equal(m.poser(2, 200), 1);
});

test('un doigt posé de son côté reprend sa grue à celui qui l’occupait', () => {
  const m = neuves();
  m.poser(1, 100);
  m.poser(2, 200); // occupe la rouge
  assert.equal(m.poser(3, 700), 1);
  m.glisser(2, 50, 0);
  m.glisser(3, 0, 7);
  const [, rouge] = m.lire();
  assert.equal(rouge.glisse.x, 0);
  presque(rouge.glisse.y, 7 * Manettes.ELAN);
});

test('la paume qui effleure l’écran ne prend pas la grue au pouce qui glisse', () => {
  const m = neuves();
  m.poser(1, 100);
  m.poser(2, 700);
  assert.equal(m.poser(3, 20), 0);
  m.glisser(1, 30, 0);
  presque(m.lire()[0].glisse.x, 30 * Manettes.ELAN);
  m.lever(3);
  m.glisser(1, 10, 0);
  presque(m.lire()[0].glisse.x, 10 * Manettes.ELAN);
});

test('un doigt levé rend la grue ; un doigt inconnu ne dérange rien', () => {
  const m = neuves();
  m.poser(1, 100);
  m.lever(1);
  m.glisser(1, 10, 10);
  m.lever(42);
  assert.deepEqual(m.lire(), [{}, {}]);
  assert.equal(m.poser(2, 150), 0);
});

test('ZQSD conduit la grue blanche, les flèches conduisent la rouge', () => {
  const m = neuves();
  assert.equal(m.touche('KeyD', true), 0);
  assert.equal(m.touche('ArrowLeft', true), 1);
  assert.equal(m.touche('ArrowUp', true), 1);
  const [blanche, rouge] = m.lire();
  assert.deepEqual(blanche.direction, { x: 1, y: 0 });
  assert.deepEqual(rouge.direction, { x: -1, y: -1 });
});

test('une touche relâchée ne pousse plus, deux touches opposées s’annulent', () => {
  const m = neuves();
  m.touche('KeyW', true);
  m.touche('KeyS', true);
  assert.equal(m.lire()[0].direction, undefined);
  m.touche('KeyW', false);
  assert.deepEqual(m.lire()[0].direction, { x: 0, y: 1 });
  m.touche('KeyS', false);
  assert.equal(m.lire()[0].direction, undefined);
});

test('une touche qui ne sert à rien n’appartient à personne', () => {
  const m = neuves();
  assert.equal(m.touche('KeyP', true), -1);
  assert.deepEqual(m.lire(), [{}, {}]);
});

test('tout lâcher : ni doigt ni touche ne reste enfoncé après une pause', () => {
  const m = neuves();
  m.poser(1, 100);
  m.glisser(1, 10, 0);
  m.touche('ArrowDown', true);
  m.toutLacher();
  assert.deepEqual(m.lire(), [{}, {}]);
  m.glisser(1, 10, 0);
  assert.deepEqual(m.lire(), [{}, {}]);
});

test('on sait qui a déjà fait voler sa grue, pour retirer le mode d’emploi', () => {
  const m = neuves();
  assert.deepEqual([m.distance(0), m.distance(1)], [0, 0]);
  m.poser(1, 100);
  m.glisser(1, 30, 40);
  m.lire();
  presque(m.distance(0), 50 * Manettes.ELAN);
  assert.equal(m.distance(1), 0);
  m.touche('ArrowUp', true);
  m.lire();
  m.lire();
  assert.ok(m.distance(1) > 0);
  m.oublier();
  assert.deepEqual([m.distance(0), m.distance(1)], [0, 0]);
});
