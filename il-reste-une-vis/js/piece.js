/*
 * La pièce : un mur par téléphone, le même parquet, et le meuble au milieu, à cheval sur les deux écrans.
 */
(function (racine) {
  'use strict';

  const { boite, chemin } = racine.Traits;
  const { Meubles, Chien } = racine;

  const MURS = [
    { nom: 'Rose jambon', f: '#f5a9bd' },
    { nom: 'Bleu de travail', f: '#86aef0' },
    { nom: 'Jaune chips', f: '#f8d25a' },
    { nom: 'Vert petit pois', f: '#a8cf72' },
    { nom: 'Mauve cerné', f: '#c7aeea' },
    { nom: 'Orange amer', f: '#f9a066' },
  ];

  const hauteurSol = (h) => Math.round(Math.min(92, Math.max(46, h * 0.13)));
  const seuil = (cote, l) => (cote ? 0 : l); // le bord partagé

  const PAS_PARQUET = 170;

  /** Le parquet et sa plinthe. Les joints sont dans un groupe à part, pour pouvoir les faire défiler. */
  function sol(l, h, s = hauteurSol(h)) {
    const y = h - s;
    const rangs = 3;
    let joints = '';
    for (let r = 0; r < rangs; r++) {
      const [haut, bas] = [y + (s / rangs) * r, y + (s / rangs) * (r + 1)].map((v) => v.toFixed(1));
      for (let x = -PAS_PARQUET + r * 67; x < l + PAS_PARQUET; x += PAS_PARQUET) joints += `M${x} ${haut}V${bas}`;
      if (r) joints += `M${-PAS_PARQUET} ${haut}H${l + PAS_PARQUET}`;
    }
    return boite(-9, y, l + 18, s + 9, '#e6bd84') + `<g class="joints">${chemin(joints, 'none', 1.8)}</g>` + boite(-9, y - 11, l + 18, 11, '#fff');
  }

  // Ce que chaque meuble occupe de part et d'autre du bord, et en hauteur, chien compris quand il est dessus ou dessous.
  const TAILLES = [[172, 212], [176, 350], [128, 372], [162, 288], [164, 236]];

  /**
   * Où et à quelle échelle montrer un meuble dans un écran de l × h, en laissant la place d'une carte :
   * au-dessus en portrait, sur le côté extérieur en paysage. Tout se mesure depuis le bas, dans la place `commun`
   * aux deux téléphones (voir Liaison.aDeux) : le calcul donne la même chose des deux côtés du bord.
   */
  function cadrer(colis, l, h, commun = { l, h }) {
    const s = hauteurSol(commun.h);
    const assise = Math.round(s * 0.62);
    const couche = commun.l > commun.h * 1.15;
    const place = Math.round(couche ? commun.h : commun.h * 0.6);
    const k = Math.min(((couche ? commun.l * 0.5 : commun.l) - 14) / TAILLES[colis][0], (place - assise - (couche ? 12 : 0)) / TAILLES[colis][1], 2.1);
    return { l, s, y: h - assise, k, plafond: h - place, haut: TAILLES[colis][1] * k, large: TAILLES[colis][0] * k };
  }

  /**
   * Un meuble à sa place, son milieu sur le bord partagé : l'écran n'en montre que la moitié. On le dessine quand même
   * en entier, parce qu'un meuble de travers déborde un peu chez l'autre. La suspension pend `plafond` pixels plus bas,
   * et son fil continue `dessus` pixels au-dessus du dessin.
   */
  function meuble(colis, cote, montage, { l, y, k, plafond = 0, dessus = 0 }) {
    const suspendu = colis === 1;
    return `<g class="meuble" transform="translate(${seuil(cote, l)} ${suspendu ? plafond : y}) scale(${k.toFixed(3)})">${Meubles.entier(colis, montage, suspendu ? (plafond + dessus) / k : 0)}</g>`;
  }

  /** Où le chien vient essayer chaque meuble : sa pose, sa hauteur et sa taille, dans les unités du meuble. */
  const ESSAIS = [
    { pose: 'couche', y: -104, k: 0.66 },
    { pose: 'debout', y: 0, k: 0.7 },
    { pose: 'couche', y: 14, k: 0.56 },
    { pose: 'debout', y: 16, k: 0.66 },
    { pose: 'couche', y: -96, k: 0.66 },
  ];

  /** Rallonge, son milieu sur le bord partagé lui aussi. */
  const chien = (cote, { l, y, k = 1, ...etat }) => `<g class="chien" transform="translate(${seuil(cote, l)} ${y}) scale(${k.toFixed(3)})">${Chien.arriere(etat)}${Chien.avant(etat)}</g>`;

  /** L'appartement tel qu'il est aujourd'hui, un peu en retrait derrière le chien. */
  function nid(cote, meubles, { l, y, haut }) {
    const k = Math.min(l / 640, haut / 400);
    const poser = (colis, ou, taille = 1) => {
      const m = meubles[colis];
      return m ? `<g transform="translate(${(cote ? ou : 1 - ou) * l} ${y}) scale(${(k * taille).toFixed(3)})">${Meubles.entier(colis, m)}</g>` : '';
    };
    return cote ? poser(0, 0.76, 0.76) + poser(4, 0.3) : poser(2, 0.8, 0.94) + poser(3, 0.3);
  }

  racine.Piece = { MURS, PAS_PARQUET, hauteurSol, seuil, sol, cadrer, meuble, ESSAIS, chien, nid };
})(globalThis);
