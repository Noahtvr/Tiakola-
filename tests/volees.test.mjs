// Les volées de petites grues : assez pour jouer, jamais trop. Ces tests simulent de longues parties.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Regles } from './aide.mjs';

test('il y a toujours des petites grues à attraper, à tous les motifs', () => {
  for (const nuit of [1, 5]) {
    for (let motif = 0; motif < 6; motif++) {
      for (const [largeur, hauteur] of [[844, 390], [390, 844]]) {
        const partie = Regles.creerPartie({ largeur, hauteur, motif, nuit, graine: 3 });
        partie.bobines = 99;
        // Les deux grues restent collées dans un coin : elles n'attrapent presque rien.
        let vide = 0;
        let pireVide = 0;
        for (let i = 0; i < 60 * 32 && partie.etat === 'jeu'; i++) {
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
      for (let i = 0; i < 60 * 32 && partie.etat === 'jeu'; i++) {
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

test('le ciel ne se remplit pas, même si personne n’attrape rien', () => {
  const partie = Regles.creerPartie({ largeur: 844, hauteur: 390, motif: 5, nuit: 7, graine: 3 });
  partie.bobines = 999;
  let pire = 0;
  for (let i = 0; i < 60 * 18; i++) {
    Regles.avancer(partie, [{ direction: { x: -1, y: -1 } }, { direction: { x: -1, y: -1 } }], 1 / 60);
    pire = Math.max(pire, partie.volantes.length);
  }
  assert.ok(pire > 8 && pire < 19, `${pire} petites grues en même temps`);
});
