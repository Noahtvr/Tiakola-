import test from 'node:test';
import assert from 'node:assert/strict';
import './aide.mjs';
import '../js/broderie.js';
import '../js/titre.js';
import '../js/dessin.js';
import '../js/scene.js';

const { Scene } = globalThis;

// Largeur et hauteur de l'écran, et la hauteur où commence « Nuit 1 terminée ».
const ECRANS = {
  couché: [845, 390, 266], debout: [390, 845, 590], tablette: [663, 497, 360], large: [980, 337, 205],
  'couché et court': [891, 370, 194], 'debout et court': [495, 667, 327], 'étroit et court': [482, 685, 335],
};

for (const [nom, [largeur, hauteur, bas]] of Object.entries(ECRANS)) {
  test(`écran ${nom} : la tenture se glisse entre les deux grues et le texte`, () => {
    const { pieces, cote, haut } = Scene.placerLaTenture(largeur, hauteur, bas);
    assert.equal(pieces.length, 6);
    for (const { x, y } of pieces) {
      assert.ok(x > 6 && x + cote < largeur - 6, `pièce de ${x.toFixed(0)} à ${(x + cote).toFixed(0)}`);
      assert.ok(y >= 88, 'les grues ont la place de voler au-dessus');
      assert.ok(y + haut < bas - 6, `le bas de la pièce est à ${(y + haut).toFixed(0)}, le texte à ${bas}`);
    }
    assert.ok(cote > 60, `des pièces de ${cote.toFixed(0)} : on distingue encore les motifs`);
  });
}
