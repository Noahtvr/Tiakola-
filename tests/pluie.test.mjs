import test from 'node:test';
import assert from 'node:assert/strict';
import { Regles, partieVide, jouer, poser, types } from './aide.mjs';

function deuxGruesPosees(xGauche = 300, xDroite = 560) {
  const partie = partieVide();
  poser(partie, 0, xGauche, 200);
  poser(partie, 1, xDroite, 200);
  jouer(partie, 1.5);
  return partie;
}

/** Trempe la grue demandée en lui laissant tomber une goutte dessus. */
function tremper(partie, qui) {
  const grue = partie.grues[qui];
  Regles.ajouterGoutte(partie, { x: grue.x, y: grue.y - 60, vx: 0, vy: 140 });
  const evenements = jouer(partie, 0.6);
  assert.deepEqual(evenements.filter((e) => e.type === 'trempe').map((e) => e.qui), [qui]);
}

test('une goutte trempe la grue sur laquelle elle tombe', () => {
  const partie = deuxGruesPosees();
  tremper(partie, 1);
  assert.equal(partie.grues[1].trempee, true);
  assert.equal(partie.grues[0].trempee, false);
  assert.equal(partie.gouttes.length, 0);
});

test('le fil essuie les gouttes avant qu’elles ne tombent plus bas', () => {
  const partie = deuxGruesPosees();
  const milieu = partie.fil.noeuds[15];
  Regles.ajouterGoutte(partie, { x: milieu.x, y: 60, vx: 0, vy: 140 });
  const evenements = jouer(partie, 2.5);
  assert.deepEqual(types(evenements), ['essuie']);
  assert.equal(partie.gouttes.length, 0);
  assert.deepEqual(partie.grues.map((g) => g.trempee), [false, false]);
});

test('une goutte essuyée ne compte pas comme une petite grue', () => {
  const partie = deuxGruesPosees();
  const milieu = partie.fil.noeuds[15];
  Regles.ajouterGoutte(partie, { x: milieu.x, y: milieu.y - 30, vx: 0, vy: 140 });
  jouer(partie, 1);
  assert.equal(partie.prises.length, 0);
});

test('une grue trempée répond mal et tombe', () => {
  const seche = deuxGruesPosees(200, 440);
  const trempee = deuxGruesPosees(200, 440);
  tremper(trempee, 0);
  jouer(seche, 0.6);
  const departSeche = seche.grues[0].x;
  const departTrempee = trempee.grues[0].x;
  jouer(seche, 0.4, [{ direction: { x: 1, y: 0 } }, {}]);
  jouer(trempee, 0.4, [{ direction: { x: 1, y: 0 } }, {}]);
  const avanceSeche = seche.grues[0].x - departSeche;
  const avanceTrempee = trempee.grues[0].x - departTrempee;
  assert.ok(avanceTrempee < avanceSeche * 0.45, `${avanceTrempee.toFixed(1)} contre ${avanceSeche.toFixed(1)}`);
  jouer(trempee, 2);
  assert.ok(trempee.grues[0].y > 290, `y = ${trempee.grues[0].y.toFixed(1)}`);
});

test('mouillée, une grue répond mal au doigt aussi', () => {
  const partie = deuxGruesPosees(200, 440);
  tremper(partie, 0);
  const depart = partie.grues[0].x;
  Regles.avancer(partie, [{ glisse: { x: 100, y: 0 } }, {}], 1 / 60);
  jouer(partie, 0.8);
  assert.ok(partie.grues[0].x - depart < 45, `avance de ${(partie.grues[0].x - depart).toFixed(1)}`);
});

test('l’autre grue la sèche en venant la toucher', () => {
  const partie = deuxGruesPosees();
  tremper(partie, 1);
  const evenements = jouer(partie, 1.2, () => {
    const [a, b] = partie.grues;
    return [{ direction: { x: b.x - a.x, y: b.y - a.y } }, {}];
  });
  assert.deepEqual(types(evenements).filter((t) => t === 'seche'), ['seche']);
  assert.equal(partie.grues[1].trempee, false);
});

test('tout juste séchée, une grue est à l’abri un instant, puis plus', () => {
  const partie = deuxGruesPosees(300, 350);
  tremper(partie, 1); // les deux grues se touchent déjà : elle sèche aussitôt
  assert.equal(partie.grues[1].trempee, false);
  const faireGoutter = () => {
    const g = partie.grues[1];
    Regles.ajouterGoutte(partie, { x: g.x, y: g.y - 30, vx: 0, vy: 160 });
    return types(jouer(partie, 0.3));
  };
  assert.ok(!faireGoutter().includes('trempe'));
  poser(partie, 0, 120, 200); // on s'éloigne pour ne pas sécher tout de suite
  poser(partie, 1, 380, 200);
  jouer(partie, 3);
  assert.ok(faireGoutter().includes('trempe'));
});

test('deux grues trempées peuvent encore se rejoindre et se sécher', () => {
  const partie = deuxGruesPosees(340, 520);
  tremper(partie, 0);
  tremper(partie, 1);
  const evenements = jouer(partie, 4, [{ direction: { x: 1, y: 0 } }, { direction: { x: -1, y: 0 } }]);
  assert.ok(types(evenements).includes('seche'));
  assert.deepEqual(partie.grues.map((g) => g.trempee), [false, false]);
});
