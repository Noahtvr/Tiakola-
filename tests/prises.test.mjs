import test from 'node:test';
import assert from 'node:assert/strict';
import { Regles, partieVide, jouer, poser, types } from './aide.mjs';

/** Deux grues écartées, fil au repos ; rend un point situé sur le fil. */
function filTenduAuRepos(partie) {
  poser(partie, 0, 300, 200);
  poser(partie, 1, 560, 200);
  jouer(partie, 1.5);
  return partie.fil.noeuds[Math.floor(partie.fil.noeuds.length / 2)];
}

test('le fil attrape la petite grue qui le touche', () => {
  const partie = partieVide();
  const milieu = filTenduAuRepos(partie);
  Regles.ajouterVolante(partie, { x: milieu.x, y: milieu.y - 60, vx: 0, vy: 80 });
  const evenements = jouer(partie, 1.5);
  assert.deepEqual(types(evenements), ['prise']);
  assert.equal(partie.prises.length, 1);
  assert.equal(partie.volantes.length, 0);
});

test('une petite grue qui passe loin du fil n’est pas attrapée', () => {
  const partie = partieVide();
  const milieu = filTenduAuRepos(partie);
  // Les becs sont à y = 191 et le fil pend en dessous : à y = 130, rien ne peut la toucher.
  Regles.ajouterVolante(partie, { x: milieu.x - 100, y: 130, vx: 80, vy: 0 });
  jouer(partie, 2);
  assert.equal(partie.prises.length, 0);
  assert.equal(partie.volantes.length, 1);
});

test('il suffit de frôler le fil pour être attrapée', () => {
  const sousLeFil = (ecart) => {
    const partie = partieVide();
    filTenduAuRepos(partie);
    jouer(partie, 4); // plus aucun balancement
    const bas = partie.fil.noeuds.reduce((a, b) => (b.y > a.y ? b : a));
    Regles.ajouterVolante(partie, { x: bas.x, y: bas.y + ecart, vx: 0, vy: 0 });
    jouer(partie, 0.2);
    return partie.prises.length;
  };
  assert.equal(sousLeFil(12), 1);
  assert.equal(sousLeFil(30), 0);
});

test('c’est le fil qui attrape, pas le corps des grues', () => {
  const partie = partieVide();
  filTenduAuRepos(partie);
  const blanche = partie.grues[0];
  Regles.ajouterVolante(partie, { x: blanche.x - 12, y: blanche.y, vx: 0, vy: 0 });
  jouer(partie, 1);
  assert.equal(partie.prises.length, 0);
  assert.equal(partie.volantes.length, 1);
});

test('la dernière petite grue termine le motif, pile au nombre demandé', () => {
  const partie = partieVide();
  const milieu = filTenduAuRepos(partie);
  const cible = partie.reglage.cible;
  for (let i = 0; i < cible + 4; i++) Regles.ajouterVolante(partie, { x: milieu.x, y: milieu.y, vx: 0, vy: 0 });
  const evenements = jouer(partie, 0.5);
  assert.equal(partie.prises.length, cible);
  assert.equal(partie.etat, 'gagnee');
  assert.equal(types(evenements).filter((t) => t === 'motif').length, 1);
  assert.equal(types(evenements).at(-1), 'motif');
});

test('le motif fini, plus rien n’apparaît mais les grues volent encore', () => {
  const partie = partieVide();
  const milieu = filTenduAuRepos(partie);
  for (let i = 0; i < partie.reglage.cible; i++) Regles.ajouterVolante(partie, { x: milieu.x, y: milieu.y, vx: 0, vy: 0 });
  jouer(partie, 0.2);
  partie.apparitions = true;
  const y = partie.grues[0].y;
  const evenements = jouer(partie, 6, [{ direction: { x: 0, y: -1 } }, {}]);
  assert.deepEqual(evenements, []);
  assert.equal(partie.volantes.length, 0);
  assert.ok(partie.grues[0].y < y - 50);
});

test('des prises rapprochées forment une série, une pause la rompt', () => {
  const partie = partieVide();
  const milieu = filTenduAuRepos(partie);
  const poserSurLeFil = () => Regles.ajouterVolante(partie, { x: milieu.x, y: milieu.y, vx: 0, vy: 0 });
  poserSurLeFil();
  const [premiere] = jouer(partie, 0.3);
  poserSurLeFil();
  const [deuxieme] = jouer(partie, 0.3);
  jouer(partie, 3);
  poserSurLeFil();
  const [apresPause] = jouer(partie, 0.3);
  assert.deepEqual([premiere.serie, deuxieme.serie, apresPause.serie], [1, 2, 1]);
});
