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

test('il y a toujours des petites grues à attraper, à tous les motifs', () => {
  for (const nuit of [1, 5]) {
    for (let motif = 0; motif < 6; motif++) {
      for (const [largeur, hauteur] of [[844, 390], [390, 844]]) {
        const partie = Regles.creerPartie({ largeur, hauteur, motif, nuit, graine: 3 });
        partie.bobines = 99;
        // Les deux grues restent collées dans un coin : elles n'attrapent presque rien.
        let vide = 0;
        let pireVide = 0;
        for (let i = 0; i < 60 * 45 && partie.etat === 'jeu'; i++) {
          Regles.avancer(partie, [{ direction: { x: -1, y: -1 } }, { direction: { x: -1, y: -1 } }], 1 / 60);
          const visibles = partie.volantes.filter((v) => v.x > 0 && v.x < largeur && v.y > 0 && v.y < hauteur);
          vide = visibles.length ? 0 : vide + 1 / 60;
          pireVide = Math.max(pireVide, vide);
        }
        assert.ok(pireVide < 3.5, `nuit ${nuit}, motif ${motif + 1}, ${largeur}x${hauteur} : ${pireVide.toFixed(1)} s sans rien`);
      }
    }
  }
});

test('chaque petite grue reste assez longtemps à l’écran pour qu’on aille la chercher', () => {
  for (const nuit of [1, 5]) {
    for (let motif = 0; motif < 6; motif++) {
      const partie = Regles.creerPartie({ largeur: 844, hauteur: 390, motif, nuit, graine: 11 });
      partie.bobines = 99;
      const presence = new Map();
      for (let i = 0; i < 60 * 40 && partie.etat === 'jeu'; i++) {
        Regles.avancer(partie, [{ direction: { x: -1, y: -1 } }, { direction: { x: -1, y: -1 } }], 1 / 60);
        for (const v of partie.volantes) {
          const dedans = v.x > 20 && v.x < 824 && v.y > 20 && v.y < 370;
          if (dedans) presence.set(v.id, (presence.get(v.id) || 0) + 1 / 60);
        }
      }
      const parties = [...presence].filter(([id]) => !partie.volantes.some((v) => v.id === id)).map(([, s]) => s);
      const breves = parties.filter((s) => s < 2.5);
      assert.ok(parties.length > 15, `nuit ${nuit}, motif ${motif + 1} : ${parties.length} passages`);
      assert.ok(breves.length <= parties.length * 0.1, `nuit ${nuit}, motif ${motif + 1} : ${breves.length} passages trop brefs sur ${parties.length}`);
    }
  }
});
