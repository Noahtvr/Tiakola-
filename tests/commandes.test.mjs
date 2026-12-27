import test from 'node:test';
import assert from 'node:assert/strict';
import { Regles, partieVide, jouer, poser, RIEN } from './aide.mjs';

test('glisser le doigt déplace sa grue et pas celle de l’autre', () => {
  const partie = partieVide();
  poser(partie, 0, 380, 200);
  poser(partie, 1, 500, 200);
  Regles.avancer(partie, [{ glisse: { x: 0, y: -60 } }, {}], 1 / 60);
  jouer(partie, 0.8);
  assert.ok(Math.abs(partie.grues[0].y - 140) < 4, `grue gauche à y = ${partie.grues[0].y.toFixed(1)}`);
  assert.ok(Math.abs(partie.grues[1].y - 200) < 4, `grue droite à y = ${partie.grues[1].y.toFixed(1)}`);
});

test('un glissement n’est compté qu’une fois, quelle que soit la cadence d’affichage', () => {
  const lente = partieVide();
  const rapide = partieVide();
  for (const p of [lente, rapide]) { poser(p, 0, 380, 200); poser(p, 1, 500, 200); }
  Regles.avancer(lente, [{ glisse: { x: 50, y: 0 } }, {}], 1 / 30);
  Regles.avancer(rapide, [{ glisse: { x: 50, y: 0 } }, {}], 1 / 144);
  jouer(lente, 0.8);
  jouer(rapide, 0.8);
  assert.ok(Math.abs(lente.grues[0].x - 430) < 3, `à 30 images/s : ${lente.grues[0].x.toFixed(1)}`);
  assert.ok(Math.abs(rapide.grues[0].x - 430) < 3, `à 144 images/s : ${rapide.grues[0].x.toFixed(1)}`);
});

test('au clavier, la grue avance tant que la touche est tenue puis s’arrête vite', () => {
  const partie = partieVide();
  poser(partie, 0, 300, 200);
  poser(partie, 1, 420, 200);
  jouer(partie, 0.5, [{ direction: { x: 0, y: -1 } }, {}]);
  const auRelachement = partie.grues[0].y;
  assert.ok(auRelachement < 130, `y = ${auRelachement.toFixed(1)}`);
  jouer(partie, 0.6, RIEN);
  assert.ok(auRelachement - partie.grues[0].y < 35, `glisse encore de ${(auRelachement - partie.grues[0].y).toFixed(1)}`);
});

test('en diagonale au clavier, on ne va pas plus vite', () => {
  const droit = partieVide();
  const biais = partieVide();
  for (const p of [droit, biais]) { poser(p, 0, 300, 300); poser(p, 1, 420, 200); }
  jouer(droit, 0.4, [{ direction: { x: 0, y: -1 } }, {}]);
  jouer(biais, 0.4, [{ direction: { x: 1, y: -1 } }, {}]);
  const parcouruDroit = 300 - droit.grues[0].y;
  const parcouruBiais = Math.hypot(biais.grues[0].x - 300, biais.grues[0].y - 300);
  assert.ok(Math.abs(parcouruDroit - parcouruBiais) < 3, `${parcouruDroit.toFixed(1)} contre ${parcouruBiais.toFixed(1)}`);
});

test('les grues ne sortent jamais de l’écran', () => {
  const partie = partieVide();
  for (const direction of [{ x: -1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }]) {
    jouer(partie, 3, [{ direction }, { direction }]);
    for (const g of partie.grues) {
      assert.ok(g.x > 0 && g.x < partie.largeur && g.y > 0 && g.y < partie.hauteur, `grue en ${g.x.toFixed(0)}, ${g.y.toFixed(0)}`);
    }
  }
});

test('retenue par le fil, une grue repart dès que le doigt change de sens', () => {
  const partie = partieVide();
  poser(partie, 0, 300, 200);
  poser(partie, 1, 590, 200);
  // Le doigt tire loin à gauche alors que le fil est déjà tendu…
  for (let i = 0; i < 30; i++) Regles.avancer(partie, [{ glisse: { x: -20, y: 0 } }, { direction: { x: 1, y: 0 } }], 1 / 60);
  const tendue = partie.grues[0].x;
  // … puis revient : la grue doit suivre sans attendre que le doigt ait refait tout le chemin.
  for (let i = 0; i < 12; i++) Regles.avancer(partie, [{ glisse: { x: 20, y: 0 } }, {}], 1 / 60);
  assert.ok(partie.grues[0].x > tendue + 60, `retour de ${(partie.grues[0].x - tendue).toFixed(1)} seulement`);
});
