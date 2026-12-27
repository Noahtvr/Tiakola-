/*
 * Le trait : tout ce qui se dessine, en « ligne claire ». Un seul trait noir, des aplats, pas d'ombre.
 * Chaque fonction rend un morceau de SVG. Avec `notice`, les couleurs disparaissent :
 * il ne reste que du noir sur blanc, comme sur une vraie notice.
 */
(function (racine) {
  'use strict';

  const COULEURS = {
    bouleau: '#f0d09b', bouleauFonce: '#dcb274', carton: '#d3a267', cartonClair: '#e4bd88', cartonFonce: '#ad7b43',
    tomate: '#e23a2b', zinc: '#ccd4da', zincFonce: '#a3aeb7', soleil: '#ffd34d', chocolat: '#7d4a2c', caramel: '#cf8d55', rose: '#f39aae', ciel: '#8fc7ea', feuille: '#5f9e54',
  };
  const K = COULEURS;
  const arrondi = (v) => Math.round(v * 100) / 100;

  /* ---------- Les briques ---------- */

  const chemin = (d, f = 'none', e = 2.5, plus = '') => `<path d="${d}" fill="${f}" stroke-width="${e}"${plus}/>`;
  const rond = (x, y, r, f = 'none', e = 2.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke-width="${e}"/>`;
  const boite = (x, y, l, h, f = 'none', r = 0, e = 2.5) => `<rect x="${x}" y="${y}" width="${l}" height="${h}" rx="${r}" fill="${f}" stroke-width="${e}"/>`;
  const placer = (contenu, x, y, { angle = 0, taille = 1, plus = '' } = {}) => `<g transform="translate(${arrondi(x)} ${arrondi(y)}) rotate(${arrondi(angle)}) scale(${taille})"${plus}>${contenu}</g>`;
  /** Retire les couleurs d'un dessin : tous ses aplats deviennent blancs, sauf le noir. */
  const enNotice = (svg) => svg.replace(/fill="#(?!000)[0-9a-f]{3,6}"/g, 'fill="#fff"');
  /** Ne garde que la silhouette. */
  const enSilhouette = (svg, f = '#000') => svg.replace(/fill="(?!none)[^"]*"/g, `fill="${f}"`).replace(/stroke="#fff"/g, `stroke="${f}"`);

  /** Une tête de vis vue de face. */
  const teteDeVis = (x, y, r, angle = 25, f = K.zinc) => placer(rond(0, 0, r, f, Math.max(1.2, r * 0.3)) + chemin(`M${-r * 0.55} 0H${r * 0.55}M0 ${-r * 0.55}V${r * 0.55}`, 'none', Math.max(1.1, r * 0.28)), x, y, { angle });

  /* ---------- Les lettres en planches ---------- */

  // Chaque lettre : sa largeur, puis ses planches, dans une grille haute de 6.
  const LETTRES = {
    A: [3.2, [[0, 6, 1.6, 0], [1.6, 0, 3.2, 6], [0.7, 4, 2.5, 4]]],
    B: [2.8, [[0, 0, 2.4, 0], [2.4, 0, 2.4, 3], [0, 6, 2.8, 6], [2.8, 3, 2.8, 6], [0, 3, 2.8, 3], [0, 0, 0, 6]]],
    E: [2.6, [[0, 0, 2.6, 0], [0, 6, 2.6, 6], [0, 3, 2.1, 3], [0, 0, 0, 6]]],
    G: [2.8, [[0, 0, 2.8, 0], [0, 6, 2.8, 6], [2.8, 3.3, 2.8, 6], [1.5, 3.3, 2.8, 3.3], [0, 0, 0, 6]]],
    I: [0, [[0, 0, 0, 6]]],
    K: [2.8, [[0.2, 3.5, 2.6, 0], [0.8, 2.7, 2.8, 6], [0, 0, 0, 6]]],
    L: [2.5, [[0, 6, 2.5, 6], [0, 0, 0, 6]]],
    N: [3, [[0, 0, 3, 6], [3, 0, 3, 6], [0, 0, 0, 6]]],
    O: [3, [[0, 0, 3, 0], [0, 6, 3, 6], [3, 0, 3, 6], [0, 0, 0, 6]]],
    R: [2.8, [[1, 3.2, 2.8, 6], [0, 0, 2.6, 0], [2.6, 0, 2.6, 3.2], [0, 3.2, 2.6, 3.2], [0, 0, 0, 6]]],
    S: [2.7, [[0, 0, 0, 3], [2.7, 3, 2.7, 6], [0, 0, 2.7, 0], [0, 3, 2.7, 3], [0, 6, 2.7, 6]]],
    T: [3, [[1.5, 0, 1.5, 6], [0, 0, 3, 0]]],
    U: [2.8, [[0, 6, 2.8, 6], [0, 0, 0, 6], [2.8, 0, 2.8, 6]]],
    V: [3.2, [[0, 0, 1.6, 6], [1.6, 6, 3.2, 0]]],
    0: [2.8, [[0, 0, 2.8, 0], [0, 6, 2.8, 6], [2.8, 0, 2.8, 6], [0, 0, 0, 6]]],
    1: [1, [[0, 1, 1, 0], [1, 0, 1, 6]]],
    2: [2.7, [[2.7, 0, 2.7, 3], [0, 3, 0, 6], [0, 0, 2.7, 0], [0, 3, 2.7, 3], [0, 6, 2.7, 6]]],
    3: [2.7, [[0, 0, 2.7, 0], [0.6, 3, 2.7, 3], [0, 6, 2.7, 6], [2.7, 0, 2.7, 6]]],
    4: [2.7, [[0, 0, 0, 3.4], [0, 3.4, 2.7, 3.4], [2.7, 0, 2.7, 6]]],
    5: [2.7, [[0, 0, 0, 3], [2.7, 3, 2.7, 6], [0, 0, 2.7, 0], [0, 3, 2.7, 3], [0, 6, 2.7, 6]]],
    6: [2.7, [[2.7, 3, 2.7, 6], [0, 0, 2.7, 0], [0, 3, 2.7, 3], [0, 6, 2.7, 6], [0, 0, 0, 6]]],
    7: [2.7, [[2.7, 0, 1, 6], [0, 0, 2.7, 0]]],
    8: [2.8, [[0, 0, 2.8, 0], [0, 6, 2.8, 6], [0, 3, 2.8, 3], [2.8, 0, 2.8, 6], [0, 0, 0, 6]]],
    9: [2.7, [[0, 0, 0, 3], [0, 0, 2.7, 0], [0, 3, 2.7, 3], [0, 6, 2.7, 6], [2.7, 0, 2.7, 6]]],
  };
  const EPAISSEUR = 1.22;
  const ECART = 0.62;
  const ESPACE = 1.9;
  // Å porte une rondelle, les autres accents sont des chutes de bois.
  const ACCENTS = { Å: ['A', 'rondelle'], É: ['E', 'aigu'] };

  function planche(x1, y1, x2, y2, e, f, trait) {
    const long = Math.hypot(x2 - x1, y2 - y1) || 1;
    const [ux, uy] = [(x2 - x1) / long, (y2 - y1) / long];
    const [ax, ay, bx, by] = [x1 - ux * e / 2, y1 - uy * e / 2, x2 + ux * e / 2, y2 + uy * e / 2];
    const [px, py] = [-uy * e / 2, ux * e / 2];
    const p = [[ax + px, ay + py], [bx + px, by + py], [bx - px, by - py], [ax - px, ay - py]].map((c) => c.map(arrondi).join(' '));
    return chemin(`M${p.join('L')}Z`, f, trait);
  }

  /**
   * Un mot en planches, haut de `h` pixels : vissées si on donne leurs `tons` et leur `trait`, noires sinon.
   * Rend son dessin et sa largeur ; chaque lettre est dans un groupe à elle, pour pouvoir la faire bouger.
   */
  function mot(texte, h, { tons = ['#000'], trait = 0, bancales = [] } = {}) {
    const u = h / (6 + EPAISSEUR);
    const e = EPAISSEUR * u;
    let x = e / 2;
    let svg = '';
    [...texte].forEach((signe, i) => {
      if (signe === ' ') { x += (ESPACE - ECART) * u; return; }
      const [lettre, accent] = ACCENTS[signe] || [signe];
      const [largeur, planches] = LETTRES[lettre];
      const y = e / 2;
      let dessin = planches.map(([x1, y1, x2, y2], n) => planche(x1 * u, y + y1 * u, x2 * u, y + y2 * u, e, tons[(i * 3 + n) % tons.length], trait)).join('');
      if (trait) {
        // Une vis à chaque bout de planche, sans doubler celles qui se superposent.
        const coins = new Map();
        for (const [x1, y1, x2, y2] of planches) for (const [cx, cy] of [[x1, y1], [x2, y2]]) coins.set(`${cx} ${cy}`, [cx, cy]);
        const bancale = bancales.includes(i);
        for (const [cx, cy] of coins.values()) {
          const absente = bancale && cy === 6;
          dessin += absente ? rond(arrondi(cx * u), arrondi(y + cy * u), arrondi(e * 0.13), '#000', 0) : teteDeVis(cx * u, y + cy * u, arrondi(e * 0.24), (cx * 71 + cy * 37 + i * 19) % 90);
        }
      }
      if (accent === 'rondelle') dessin += placer(trait ? rond(0, 0, arrondi(e * 0.62), K.zinc, trait) + rond(0, 0, arrondi(e * 0.24), '#fff', trait * 0.8) : rond(0, 0, arrondi(e * 0.5), 'none', arrondi(e * 0.42)), (largeur / 2) * u, -e * (trait ? 0.72 : 0.62));
      if (accent === 'aigu') dessin += planche(largeur * 0.45 * u, -e * 0.55, largeur * 0.75 * u, -e * 1.05, e * 0.55, tons[0], trait);
      svg += `<g class="lettre" data-i="${i}" transform="translate(${arrondi(x)} 0)"><g class="pend">${dessin}</g></g>`;
      x += (largeur + EPAISSEUR + ECART) * u;
    });
    return { svg: `<g stroke="#000" stroke-linejoin="round">${svg}</g>`, largeur: x - e / 2 - ECART * u, hauteur: h };
  }

  /* ---------- Les pieds tournés ---------- */

  // Chaque forme : sa hauteur par rapport aux autres, puis son contour pour une hauteur `l`.
  const FORMES = [
    [30, (l) => `M0 0A16 ${l / 2} 0 0 1 0 ${l}A16 ${l / 2} 0 0 1 0 0Z`],                                                       // boule
    [11, (l) => `M-16 0H16Q21 0 21 ${l / 2}T16 ${l}H-16Q-21 ${l} -21 ${l / 2}T-16 0Z`],                                        // assiette
    [28, (l) => `M-5 0H5C6 ${l * 0.45} 9 ${l * 0.8} 18 ${l}H-18C-9 ${l * 0.8} -6 ${l * 0.45} -5 0Z`],                          // jupe
    [28, (l) => `M-18 0H18C9 ${l * 0.2} 6 ${l * 0.55} 5 ${l}H-5C-6 ${l * 0.55} -9 ${l * 0.2} -18 0Z`],                         // entonnoir
    [26, (l) => `M-6.5 0H6.5V${l}H-6.5Z`],                                                                                     // tube
    [42, (l) => `M0 0C12 ${l * 0.22} 12 ${l * 0.78} 0 ${l}C-12 ${l * 0.78} -12 ${l * 0.22} 0 0Z`],                             // olive
    [25, (l) => `M-15 0H15V${l}H-15Z`],                                                                                        // cube
  ];
  const HAUTEUR_PIED = 130;
  const nombres = (d) => d.replace(/-?\d+\.\d{3,}/g, (n) => String(arrondi(Number(n))));

  /** Un pied tourné qui pend sous l'origine, haut de 130 : une platine, quatre formes, un patin. */
  function pied(profil, f = K.bouleau, e = 2.5) {
    const place = HAUTEUR_PIED - 8 - 7 - 3 * profil.length;
    const total = profil.reduce((n, v) => n + FORMES[v][0], 0);
    let y = 8;
    let svg = '';
    for (const v of profil) {
      const l = (FORMES[v][0] / total) * place;
      svg += boite(-4, arrondi(y - 1), 8, 5, f, 0, e * 0.8);
      y += 3;
      svg += `<g transform="translate(0 ${arrondi(y)})">${chemin(nombres(FORMES[v][1](l)), f, e)}</g>`;
      y += l;
    }
    return boite(-9, arrondi(y - 1), 18, 8, '#000', 2, 1) + svg + boite(-17, 0, 34, 8, K.zinc, 1.5, e);
  }

  /* ---------- La quincaille ---------- */

  const filets = (de, a) => Array.from({ length: Math.floor((a - de) / 6) }, (_, i) => `M-6 ${de + 5 + i * 6}L6 ${de + 1 + i * 6}`).join('');
  const visDeCote = (tete, bas) => chemin(`M-4.5 -10V${bas - 8}L0 ${bas}L4.5 ${bas - 8}V-10Z`, K.zinc) + chemin(filets(-6, bas - 8), 'none', 2)
    + (tete === 'ronde' ? chemin('M-14 -10C-14 -26 14 -26 14 -10Z', K.zinc) : chemin('M-14 -22H14L5 -10H-5Z', K.zinc));

  const PIECES = {
    'ronde-courte': () => placer(visDeCote('ronde', 12), 0, 5),
    'ronde-longue': () => placer(visDeCote('ronde', 34), 0, -5),
    'plate-courte': () => placer(visDeCote('plate', 12), 0, 5),
    'plate-longue': () => placer(visDeCote('plate', 34), 0, -5),
    rondelle: () => rond(0, 0, 20, K.zinc) + rond(0, 0, 6.5, '#fff'),
    bague: () => rond(0, 0, 20, K.zinc) + rond(0, 0, 14, '#fff'),
    ecrou: () => chemin('M-11 -19H11L22 0L11 19H-11L-22 0Z', K.zinc) + rond(0, 0, 9, '#fff'),
    cheville: () => chemin('M-7 -20L-5 26H5L7 -20Z', K.tomate) + chemin('M-10 -26H10V-19H-10Z', K.tomate) + chemin('M0 -8V26M-9 -10L-6 -6M9 -10L6 -6M-9 1L-6 5M9 1L6 5M-8 12L-5 16M8 12L5 16', 'none', 2),
    tourillon: () => boite(-8, -26, 16, 52, K.bouleau, 4) + chemin('M-3 -18V18M3 -18V18', 'none', 1.8),
    clou: () => chemin('M-2.5 -26V20L0 28L2.5 20V-26Z', K.zinc, 2) + chemin('M-11 -28H11V-24H-11Z', K.zinc, 2),
    punaise: () => chemin('M-1.5 0V20L0 24L1.5 20V0Z', K.zinc, 2) + chemin('M-19 0C-19 -8 -12 -9 -9 -9L-7 -22H7L9 -9C12 -9 19 -8 19 0Z', K.soleil),
    cle: () => chemin('M-20 -24H4Q14 -24 14 -14V28H5V-11Q5 -15 1 -15H-20Z', K.zincFonce),
    equerre: () => chemin('M-24 -24H-9V9H24V24H-24Z', K.zinc) + [[-16.5, -15], [-16.5, 2], [2, 16.5], [16, 16.5]].map(([x, y]) => rond(x, y, 3, '#fff', 2)).join(''),
  };
  const quincaille = (sorte) => PIECES[sorte]();

  /* ---------- Les outils ---------- */

  // Chaque outil tient dans un carré de 100 de côté centré sur l'origine.
  const OUTILS = {
    marteau: () => chemin('M-6 -20H6L8 46Q0 50 -8 46Z', K.bouleau) + chemin('M-8 -38H18V-42H34V-14H18V-20H-8C-18 -20 -26 -14 -30 -6C-34 -24 -24 -38 -8 -38Z', K.zinc),
    maillet: () => boite(-6, -14, 12, 62, K.bouleau, 4) + boite(-32, -46, 64, 34, K.bouleauFonce, 6) + chemin('M-20 -46V-12M20 -46V-12', 'none', 2),
    tournevis: () => chemin('M-4 -8V-40L-6 -48H6L4 -40V-8Z', K.zinc) + chemin('M-11 0Q-11 -10 0 -10T11 0V38Q11 48 0 48T-11 38Z', K.tomate) + chemin('M-4 4V38M4 4V38', 'none', 2),
    pince: () => chemin('M2 -4C-20 10 -24 30 -18 48H-8C-12 30 -6 16 8 4Z', K.ciel) + chemin('M-2 -4C20 10 24 30 18 48H8C12 30 6 16 -8 4Z', K.ciel) + chemin('M-1 -48C-14 -42 -14 -16 -8 -2H-1Z', K.zinc) + chemin('M1 -48C14 -42 14 -16 8 -2H1Z', K.zinc) + rond(0, 0, 5, K.zinc),
    'cle-plate': () => chemin('M-7 -22V20A15 15 0 1 0 7 20V-22C18 -26 20 -40 12 -48L6 -36H-6L-12 -48C-20 -40 -18 -26 -7 -22Z', K.zinc) + rond(0, 33, 6.5, '#fff'),
    'cle-molette': () => chemin('M-8 -12L-6 44Q0 50 6 44L10 -12Z', K.zinc) + chemin('M-22 -46L-12 -48L-8 -32H14V-20Q10 -8 -4 -8Q-24 -14 -22 -46Z', K.zinc) + chemin('M6 -48H16V-32H6Z', K.zinc) + boite(-6, -26, 14, 8, K.soleil, 2) + rond(0, 36, 4, '#fff', 2),
    scie: () => chemin('M-18 -48L-2 -48L20 16H-10Z', K.zinc) + chemin('M-18 -48L-22 -42L-17 -40L-21 -33L-16 -31L-20 -24L-15 -22L-19 -15L-14 -13L-18 -6L-13 -4L-17 3L-12 5L-15 12L-10 16', K.zinc, 2) + chemin('M-14 14H26Q32 34 20 48H-6Q-18 36 -14 14Z', K.bouleau) + chemin('M-2 24H12Q14 34 8 39H0Q-6 32 -2 24Z', '#fff'),
    metre: () => chemin('M-34 24H-48V14H-34Z', K.soleil) + chemin('M-34 -30H16Q34 -30 34 -12V32H-34Z', K.soleil) + rond(-2, 0, 17, K.tomate) + chemin('M-34 24H34', 'none') + chemin('M-46 24V32', 'none', 3),
    equerre: () => chemin('M-30 -46H-14V26H46V42H-30Z', K.zinc) + chemin('M-20 -36H-14M-20 -26H-14M-20 -16H-14M-20 -6H-14M-20 4H-14M-20 14H-14M-2 26V32M8 26V32M18 26V32M28 26V32M38 26V32', 'none', 2),
    niveau: () => boite(-13, -48, 26, 96, K.soleil, 3) + boite(-8, -16, 16, 32, '#d6f0a0', 6) + rond(0, -1, 5, '#fff', 2) + rond(0, -34, 6, '#d6f0a0', 2) + rond(0, 34, 6, '#d6f0a0', 2),
    perceuse: () => chemin('M-40 -29H-22V-25H-40Z', K.zinc) + chemin('M-24 -36H-10V-18H-24Z', K.zincFonce) + chemin('M4 -10H22L28 26H8Z', K.tomate) + chemin('M-10 -42H26Q36 -42 36 -28T26 -12H-10Z', K.tomate) + boite(0, 26, 38, 18, '#000', 3) + chemin('M2 -10Q-4 -2 4 4', 'none') + chemin('M6 -34H24M6 -27H24', 'none', 2),
    rouleau: () => chemin('M-32 -34H-38V-14H2V8', 'none', 5) + boite(-32, -46, 66, 24, '#fff', 6) + boite(-6, 6, 16, 42, K.feuille, 6),
    pinceau: () => chemin('M-14 -20C-16 -34 -8 -38 0 -50C8 -38 16 -34 14 -20Z', K.caramel) + chemin('M-4 -22V-34M4 -22V-34', 'none', 2) + boite(-16, -21, 32, 16, K.zinc, 2) + chemin('M-12 -5H12Q6 16 7 40Q7 48 0 48T-7 40Q-6 16 -12 -5Z', K.ciel) + rond(0, 40, 2.5, '#fff', 1.8),
    cutter: () => chemin('M-7 -20V-38L7 -50V-20Z', K.zinc) + chemin('M-7 -28L7 -36', 'none', 1.8) + chemin('M-11 -22H11L13 40Q13 48 4 48H-6Q-13 48 -12 40Z', K.soleil) + boite(-4, -10, 8, 34, '#000', 3, 1) + boite(-6, -2, 12, 10, K.tomate, 2, 2),
  };
  const outil = (nom) => OUTILS[nom]();

  /* ---------- Les symboles des bornes ---------- */

  // Ils vont par deux : le second ressemble au premier, pour qu'il faille bien les décrire.
  const SPIRALE = 'M1 2C1 -3 9 -3 9 4C9 13 -7 13 -7 2C-7 -11 16 -12 16 4C16 12 12 17 6 18';
  const SYMBOLES = [
    `${SPIRALE}H-20`,
    `${SPIRALE}H-14Q-20 18 -19 10L-21 -4M-19 10L-13 -5`,
    'M0 -18V20M-14 -14V-4Q-14 4 0 4T14 -4V-14',
    'M0 -20V20M0 6H-8Q-14 6 -14 0V-8M0 -1H7Q13 -1 13 -7V-14',
    'M-19 0A19 18 0 0 1 19 0ZM0 0V13Q0 19 6 19T12 14',
    'M-19 0A19 18 0 0 1 19 0ZM-6 0V13Q-6 19 0 19T6 13V0',
    'M0 -3C-6 -10 -13 -6 -13 1C-13 7 -20 7 -22 1C-22 13 -6 15 0 3C6 15 22 13 22 1C20 7 13 7 13 1C13 -6 6 -10 0 -3Z',
    'M-22 -4C-18 -14 -4 -12 0 6C4 -12 18 -14 22 -4',
  ];
  const symbole = (i, e = 3.2, f = 'none') => chemin(SYMBOLES[i], f, e, ' stroke-linecap="round"');

  /* ---------- Les fils ---------- */

  const TEINTES_FIL = ['#e23a2b', '#3f7fd6', '#ffc61a', '#3f9d57', '#f08fb0'];
  // Par-dessus la gaine : une couleur, une épaisseur, un pointillé. Reconnaissable sans la couleur.
  const GAINES = {
    uni: [],
    raye: [['#000', 10, '3 9']],
    pois: [['#000', 6, '0.1 13', 'round']],
    blocs: [['#000', 10, '14 14']],
    ligne: [['#000', 2.6, '']],
    tirets: [['#000', 3.2, '9 7']],
  };
  /** Un fil le long d'un chemin. `teinte` null : en noir et blanc, comme dans la notice. */
  function fil(d, { motif, teinte }, plus = '') {
    const trait = (couleur, l, tirets = '', bout = 'butt') => `<path d="${d}" fill="none" stroke="${couleur}" stroke-width="${l}" stroke-linecap="${bout}"${tirets ? ` stroke-dasharray="${tirets}"` : ''}/>`;
    return `<g${plus}>${trait('#000', 15, '', 'round')}${trait(teinte === null ? '#fff' : TEINTES_FIL[teinte], 10, '', 'round')}${GAINES[motif].map((g) => trait(...g)).join('')}</g>`;
  }

  /* ---------- Ce qu'on porte, et ce qu'on évite ---------- */

  // Posés sur l'origine, vers le haut.
  const CHARGES = [
    // Un vase et sa fleur.
    () => chemin('M2 -58C-4 -72 -2 -80 4 -88', 'none', 3) + [0, 72, 144, 216, 288].map((a) => placer(chemin('M0 0C-8 -6 -7 -15 0 -16C7 -15 8 -6 0 0Z', K.tomate, 2), 4, -90, { angle: a })).join('') + rond(4, -90, 5, K.soleil, 2)
      + chemin('M-12 -60H12C10 -46 26 -40 26 -22C26 -6 14 0 12 0H-12C-14 0 -26 -6 -26 -22C-26 -40 -10 -46 -12 -60Z', K.ciel) + chemin('M-25 -28Q0 -18 25 -28M-24 -15Q0 -5 24 -15', 'none', 2),
    // Un bocal, et quelqu'un dedans.
    () => chemin('M-20 -58H20C18 -52 34 -44 34 -26C34 -8 22 0 16 0H-16C-22 0 -34 -8 -34 -26C-34 -44 -18 -52 -20 -58Z', '#dff1fb') + chemin('M-32 -34H32C36 -16 24 0 16 0H-16C-24 0 -36 -16 -32 -34Z', K.ciel) + chemin('M-14 -18C-6 -28 8 -26 14 -18L22 -25V-10L14 -17C8 -8 -6 -8 -14 -18Z', K.tomate, 2) + rond(-7, -19, 1.6, '#000', 0) + chemin('M-24 -62H24V-56H-24Z', '#dff1fb'),
    // La pile d'assiettes.
    () => [0, 1, 2, 3, 4, 5].map((i) => chemin(`M${-30 + (i % 2) * 5} ${-10 - i * 9}H${30 + (i % 2) * 5}C${26 + (i % 2) * 5} ${-2 - i * 9} ${14 + (i % 2) * 5} ${-1 - i * 9} 10 ${-1 - i * 9}H-6C${-14 + (i % 2) * 5} ${-1 - i * 9} ${-26 + (i % 2) * 5} ${-2 - i * 9} ${-30 + (i % 2) * 5} ${-10 - i * 9}Z`, i % 2 ? K.rose : '#fff', 2)).join(''),
    // Le gâteau.
    () => chemin('M-38 0H38V-6H-38Z', K.zinc) + boite(-32, -30, 64, 24, K.rose, 3) + boite(-21, -52, 42, 22, '#fff', 3) + chemin('M-32 -24C-28 -14 -24 -14 -20 -24C-16 -14 -12 -14 -8 -24C-4 -14 0 -14 4 -24C8 -14 12 -14 16 -24C20 -14 24 -14 28 -24L32 -22', 'none', 2) + chemin('M-2 -52V-68H2V-52Z', K.soleil, 2) + chemin('M0 -84C-7 -76 -4 -70 0 -70S7 -76 0 -84Z', K.tomate, 2),
    // Le chien, qui dort.
    () => chemin('M-44 0C-52 -30 -30 -44 0 -42C32 -44 50 -28 46 0Z', K.chocolat) + chemin('M40 -8C54 -10 58 -24 50 -32', 'none', 5) + chemin('M-50 0C-54 -14 -44 -24 -30 -24C-14 -24 -8 -12 -10 0Z', K.chocolat) + chemin('M-52 -2C-56 -10 -46 -14 -38 -10C-32 -7 -32 0 -36 0H-48Q-52 0 -52 -2Z', K.caramel) + rond(-51, -7, 4, '#000', 0) + chemin('M-36 -16Q-32 -13 -28 -16', 'none', 2.5) + chemin('M-22 -24C-8 -24 -6 -8 -12 -4C-20 -4 -24 -14 -22 -24Z', '#5f3620'),
  ];
  const charge = (i) => CHARGES[i]();

  // Un obstacle large de `l` et haut de `h` pixels : posé sur l'origine s'il est au sol, pendu à l'origine sinon.
  const OBSTACLES = {
    carton: (l, h) => boite(-l / 2, -h, l, h, K.carton) + chemin(`M${-l / 2} ${-h}L${-l / 2 - 12} ${-h - 10}M${l / 2} ${-h}L${l / 2 + 12} ${-h - 10}M${-l / 2} ${-h * 0.62}H${l / 2}`, 'none') + chemin(`M-8 ${-h}H8V${-h * 0.62}H-8Z`, K.cartonClair) + placer(chemin('M-9 12V-4H-15L0 -18L15 -4H9V12Z', '#000', 0), 0, -h * 0.3),
    pile(l, h) {
      const n = Math.max(4, Math.round(h / 26));
      const tons = [K.tomate, K.ciel, K.soleil, '#fff', K.feuille, K.rose];
      return Array.from({ length: n }, (_, i) => {
        const [d, r] = [((i * 37) % 11) - 5, ((i * 53) % 9) * 0.01 * l];
        return boite(arrondi(-l / 2 + d + r), arrondi(-(h / n) * (i + 1)), arrondi(l - 2 * r), arrondi(h / n), tons[i % tons.length], 2) + chemin(`M${arrondi(-l / 2 + d + r + 8)} ${arrondi(-(h / n) * (i + 1))}V${arrondi(-(h / n) * i)}`, 'none', 2);
      }).join('');
    },
    // Un autre chien, assis, qui n'a pas l'intention de bouger.
    chien(l, h) {
      const u = h / 150;
      return placer(chemin('M34 -4C54 -4 58 -26 48 -38', 'none', 5) + chemin('M-22 0C-26 -40 -20 -76 -6 -92H20C42 -70 46 -30 38 0Z', '#fff') + chemin('M10 0C8 -22 22 -36 38 -30C46 -20 44 -6 38 0Z', '#fff') + chemin('M20 -70C34 -62 38 -46 34 -40C24 -42 16 -56 20 -70Z', '#000', 1) + chemin('M-22 0V-40M-6 0V-34', 'none') + chemin('M-34 -110C-42 -112 -46 -104 -42 -98C-36 -90 -20 -90 -14 -84H16C30 -96 28 -138 0 -142C-16 -142 -20 -122 -34 -110Z', '#fff') + chemin('M4 -140C24 -140 32 -112 26 -98C14 -98 4 -118 4 -140Z', '#000', 1) + rond(-40, -106, 5, '#000', 0) + rond(-12, -118, 3, '#000', 0), 0, 0, { taille: arrondi(u) });
    },
    ampoule: (l, h) => chemin(`M0 0V${-h + 56}`.replace('-', ''), 'none', 3) + placer(chemin('M-9 -56H9V-42H-9Z', K.zinc) + chemin('M-9 -42C-9 -32 -22 -30 -22 -18C-22 -4 -10 0 0 0S22 -4 22 -18C22 -30 9 -32 9 -42Z', K.soleil), 0, h),
    linge: (l, h) => chemin(`M${-l} ${h - 74}Q0 ${h - 34} ${l} ${h - 74}M${-l} 0V${h - 74}M${l} 0V${h - 74}`, 'none', 2.5) + placer(chemin('M-26 0H-4V34L-14 48H-34Q-40 38 -30 34L-26 28Z', K.tomate) + chemin('M8 2H28V38L16 50H-2Q-6 42 4 36L8 32Z', '#fff') + chemin('M8 12H28M8 20H28', K.ciel, 2.5) + chemin('M-16 -8V5M18 -8V7', 'none', 4), 0, h - 50),
  };
  const obstacle = (quoi, l, h) => OBSTACLES[quoi](arrondi(l), arrondi(h));

  racine.Traits = {
    COULEURS, chemin, rond, boite, placer, enNotice, enSilhouette, teteDeVis, planche, mot, pied, HAUTEUR_PIED,
    quincaille, outil, symbole, fil, TEINTES_FIL, charge, obstacle,
  };
})(globalThis);
