import test from 'node:test';
import assert from 'node:assert/strict';
for (const f of ['regles', 'textes', 'traits', 'chien', 'meubles', 'piece']) await import(`../js/${f}.js`);

const { Piece } = globalThis;
const ECRANS = [[412, 780], [375, 553], [390, 660], [360, 512], [844, 340], [667, 277]];

test('la moitié d’un meuble rejoint l’autre, même entre un grand et un petit téléphone', () => {
  for (const [l1, h1] of ECRANS) for (const [l2, h2] of ECRANS) {
    if ((l1 > h1) !== (l2 > h2)) continue;
    const commun = { l: Math.min(l1, l2), h: Math.min(h1, h2) };
    for (let colis = 0; colis < 5; colis++) {
      const [a, b] = [Piece.cadrer(colis, l1, h1, commun), Piece.cadrer(colis, l2, h2, commun)];
      assert.equal(a.k, b.k);
      assert.equal(h1 - a.y, h2 - b.y, 'posés à la même hauteur au-dessus du bas de l’écran');
      assert.equal(h1 - a.plafond, h2 - b.plafond, 'et pendus à la même hauteur');
    }
  }
});

test('un meuble tient dans son écran, et sous la carte', () => {
  for (const [l, h] of ECRANS) for (let colis = 0; colis < 5; colis++) {
    const c = Piece.cadrer(colis, l, h);
    assert.ok(c.large <= (l > h ? l / 2 : l), `${colis} en ${l}x${h} : ${c.large} de large`);
    const haut = colis === 1 ? c.plafond : c.y - c.haut;
    assert.ok(haut >= (l > h ? 0 : h * 0.39), `${colis} en ${l}x${h} commence à ${haut}`);
  }
});

test('le parquet a la même épaisseur des deux côtés du bord', () => {
  const plinthe = (svg, h) => h - Number(svg.match(/y="([\d.]+)"/)[1]);
  assert.equal(plinthe(Piece.sol(412, 780, 72), 780), plinthe(Piece.sol(375, 553, 72), 553));
});
