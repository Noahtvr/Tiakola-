import test from 'node:test';
import assert from 'node:assert/strict';
import { Regles, distance } from './aide.mjs';
import '../js/titre.js';

const { Titre } = globalThis;
// Largeur et hauteur ; puis, sur les téléphones où la barre du navigateur rogne l'écran, la hauteur où commence l'étiquette.
const ECRANS = {
  couche: [844, 390], debout: [390, 844], tablette: [663, 497], large: [980, 337],
  'couché et court': [891, 370, 205], 'debout et court': [495, 667, 383], 'étroit et court': [482, 685, 390],
};
const longueur = (fil) => fil.slice(1).reduce((somme, p, i) => somme + distance(p, fil[i]), 0);

for (const [nom, [largeur, hauteur, bas]] of Object.entries(ECRANS)) {
  test(`écran ${nom} : le titre et ses deux grues tiennent dans l’image`, () => {
    const titre = Titre.composer(largeur, hauteur, bas);
    const plancher = bas ?? hauteur * 0.78;
    for (const p of [...titre.fil, ...titre.points]) {
      assert.ok(p.x > 6 && p.x < largeur - 6 && p.y > 6 && p.y < plancher - 4, `fil en ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
    }
    for (const g of titre.grues) {
      assert.ok(g.x > 30 && g.x < largeur - 30 && g.y > 34 && g.y < plancher - 18, `grue en ${g.x.toFixed(0)}, ${g.y.toFixed(0)}`);
    }
  });

  test(`écran ${nom} : un seul fil, d’un bec à l’autre`, () => {
    const titre = Titre.composer(largeur, hauteur, bas);
    const pas = titre.fil.slice(1).map((p, i) => distance(p, titre.fil[i]));
    const moyen = pas.reduce((a, b) => a + b) / pas.length;
    assert.ok(Math.max(...pas) < moyen * 1.2, `un saut de ${Math.max(...pas).toFixed(1)} pour un pas de ${moyen.toFixed(1)}`);
    assert.ok(distance(titre.fil[0], Regles.bec(titre.grues[0])) < 0.5);
    assert.ok(distance(titre.fil.at(-1), Regles.bec(titre.grues[1])) < 0.5);
  });

  test(`écran ${nom} : tiré par les grues, le titre devient le fil du jeu`, () => {
    const titre = Titre.composer(largeur, hauteur, bas);
    const partie = Regles.creerPartie({ largeur, hauteur });
    const [gauche, droite] = partie.grues.map(Regles.bec);
    const deroulement = Titre.commencerADerouler(titre.fil, Regles.LONGUEUR);
    let fini = false;
    let images = 0;
    while (!fini && images < 60 * 4) {
      fini = Titre.derouler(deroulement, gauche, droite, 1 / 60);
      images++;
      for (const p of deroulement.noeuds) {
        assert.ok(p.x > -60 && p.x < largeur + 60 && p.y > -60 && p.y < hauteur + 60, `image ${images} : un nœud s’envole en ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
      }
    }
    assert.ok(images / 60 > 0.8 && images / 60 < 2, `durée : ${(images / 60).toFixed(2)} s`);
    assert.ok(longueur(deroulement.noeuds) < Regles.LONGUEUR * 1.12, `longueur : ${longueur(deroulement.noeuds).toFixed(0)}`);
    assert.ok(distance(deroulement.noeuds[0], gauche) < 0.5);
    assert.ok(distance(deroulement.noeuds.at(-1), droite) < 0.5);
  });
}

test('sur un écran ordinaire, l’étiquette ne change rien au titre', () => {
  assert.deepEqual(Titre.composer(390, 844, 600), Titre.composer(390, 844));
  assert.deepEqual(Titre.composer(844, 390, 280), Titre.composer(844, 390));
});

test('le fil du jeu reprend la forme où le titre l’a laissé', () => {
  const partie = Regles.creerPartie({ largeur: 844, hauteur: 390 });
  const [a, b] = partie.grues.map(Regles.bec);
  // Un arc vers le bas et la droite, décrit avec beaucoup plus de nœuds que le fil du jeu.
  const arc = Array.from({ length: 301 }, (_, i) => {
    const t = i / 300;
    return { x: a.x + (b.x - a.x) * t + Math.sin(t * Math.PI) * 40, y: a.y + Math.sin(t * Math.PI) * 90 };
  });
  Regles.poserLeFil(partie, arc);
  const milieu = partie.fil.noeuds[Math.floor(partie.fil.noeuds.length / 2)];
  assert.ok(Math.abs(milieu.y - (a.y + 90)) < 4, `milieu à ${(milieu.y - a.y).toFixed(1)} sous les becs`);
  assert.ok(distance(partie.fil.noeuds[0], a) < 1e-6 && distance(partie.fil.noeuds.at(-1), b) < 1e-6);
  Regles.avancer(partie, [{}, {}], 1 / 60);
  const apres = partie.fil.noeuds[Math.floor(partie.fil.noeuds.length / 2)];
  assert.ok(distance(apres, { x: (a.x + b.x) / 2 + 40, y: a.y + 90 }) < 8, 'le fil ne sursaute pas à la première image');
});
