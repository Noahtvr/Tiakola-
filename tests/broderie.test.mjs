import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/broderie.js';

const { Broderie } = globalThis;
const ECRANS = [[844, 390], [390, 844], [663, 497]];
const MOTIFS = [0, 1, 2, 3, 4, 5];

function pourChaqueMotif(verifier) {
  for (const [largeur, hauteur] of ECRANS) {
    for (const motif of MOTIFS) verifier(Broderie.points(motif, largeur, hauteur), largeur, hauteur, `motif ${motif + 1}, ${largeur}x${hauteur}`);
  }
}

test('chaque motif couvre tout l’écran, sans trou', () => {
  pourChaqueMotif((points, largeur, hauteur, nom) => {
    const zones = new Map();
    for (const p of points) {
      const cle = `${Math.floor((p.x / largeur) * 5)}-${Math.floor((p.y / hauteur) * 5)}`;
      zones.set(cle, (zones.get(cle) || 0) + 1);
    }
    assert.equal(zones.size, 25, nom);
    assert.ok(Math.min(...zones.values()) >= 12, `${nom} : une zone n’a que ${Math.min(...zones.values())} points`);
  });
});

test('aucun point ne dépasse du tissu', () => {
  pourChaqueMotif((points, largeur, hauteur, nom) => {
    for (const p of points) assert.ok(p.x > 4 && p.x < largeur - 4 && p.y > 4 && p.y < hauteur - 4, nom);
  });
});

test('deux points ne sont jamais cousus au même endroit', () => {
  pourChaqueMotif((points, largeur, hauteur, nom) => {
    const cases = new Map();
    for (const p of points) {
      const [cx, cy] = [Math.floor(p.x / 6), Math.floor(p.y / 6)];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (const q of cases.get(`${cx + i},${cy + j}`) || []) {
          assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 2.5, `${nom} : doublon en ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`);
        }
      }
      const cle = `${cx},${cy}`;
      cases.set(cle, [...(cases.get(cle) || []), p]);
    }
  });
});

test('un motif reste assez léger pour un téléphone', () => {
  pourChaqueMotif((points, largeur, hauteur, nom) => {
    assert.ok(points.length > 700 && points.length < 3200, `${nom} : ${points.length} points`);
  });
});

test('chaque prise brode sa part, et la dernière finit le motif', () => {
  const points = Broderie.points(2, 844, 390);
  const ouvrage = Broderie.creerOuvrage(points, 30);
  const vus = new Set();
  const parts = [];
  for (let i = 0; i < 30; i++) {
    const nouveaux = Broderie.broder(ouvrage, (i * 137) % 844, (i * 71) % 390);
    parts.push(nouveaux.length);
    for (const p of nouveaux) {
      assert.ok(!vus.has(p), 'point brodé deux fois');
      vus.add(p);
    }
  }
  assert.equal(vus.size, points.length);
  assert.ok(Math.max(...parts) - Math.min(...parts) <= 1, `parts de ${Math.min(...parts)} à ${Math.max(...parts)}`);
  assert.deepEqual(Broderie.broder(ouvrage, 10, 10), []);
});

test('la broderie pousse autour de l’endroit de la prise', () => {
  const ouvrage = Broderie.creerOuvrage(Broderie.points(0, 844, 390), 20);
  const nouveaux = Broderie.broder(ouvrage, 200, 100);
  const plusLoin = Math.max(...nouveaux.map((p) => Math.hypot(p.x - 200, p.y - 100)));
  // Un vingtième de la surface tient dans un disque de 73 de rayon.
  assert.ok(plusLoin < 95, `point le plus loin : ${plusLoin.toFixed(1)}`);
});
