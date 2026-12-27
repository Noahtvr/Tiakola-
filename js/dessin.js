/*
 * Tout ce qui se voit : le tissu et ses broderies, le fil, les grues de papier, les dangers.
 * Aucune règle ici. Les distances sont celles du monde (voir js/regles.js), pas des pixels.
 * La lumière vient toujours d'en haut à gauche ; ce qui vole projette une ombre plate sur le tissu.
 */
(function (racine) {
  'use strict';

  const TOUR = Math.PI * 2;
  const ECRU = '#f4ecda';
  const ENCRE = '#121b42';
  const FIL = { sombre: '#a11a1a', base: '#f2412e', clair: '#ffa08d' };

  // Un bain d'indigo de plus à chaque motif : le tissu fonce au fil de la nuit.
  const TISSUS = ['#31519f', '#2c4994', '#274188', '#22397b', '#1d316e', '#192a61'];

  const PAPIERS = {
    blanche: { clair: '#ffffff', moyen: '#e9e6df', ombre: '#c3cbe0', sombre: '#98a4c6' },
    rouge: { clair: '#ff8068', moyen: '#f04331', ombre: '#c12723', sombre: '#8c171b' },
  };
  const PAPIERS_MOUILLES = {
    blanche: { clair: '#c5d3ea', moyen: '#a6b7d6', ombre: '#8496bd', sombre: '#6577a3' },
    rouge: { clair: '#c25a5c', moyen: '#a23540', ombre: '#7d2434', sombre: '#5c1829' },
  };

  // Une couleur de papier par motif ; le dernier les mélange toutes.
  const TEINTES = [
    ['#ffb3cb', '#ea7fa3'], ['#ffe07a', '#e6b83c'], ['#bfe89a', '#8cc463'], ['#ffbe85', '#ec9049'], ['#dcc8ff', '#b195e6'],
  ];
  const teinteDe = (motif, id) => TEINTES[motif < 5 ? motif : id % 5];

  function poly(c, couleur, ...points) {
    c.fillStyle = couleur;
    c.strokeStyle = couleur;
    c.lineWidth = 0.7;
    c.lineJoin = 'round';
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
    c.stroke();
  }

  /* ---------- Les grues ---------- */

  /** Le bout d'une aile selon le battement : 1 en haut, -1 en bas. */
  function boutDAile(battement) {
    return [-5 - 9 * (1 - Math.abs(battement)), battement > 0 ? -6 - 33 * battement : -6 - 30 * battement];
  }

  /** Une grue en papier plié, tournée vers la droite ; `tourne` va de 1 à -1 quand elle se retourne. */
  function grue(c, { x, y, tourne = 1, battement = 0.6, papier = 'blanche', trempee = false, penche = 0, echelle = 1 }) {
    const p = (trempee ? PAPIERS_MOUILLES : PAPIERS)[papier];
    const [ax, ay] = boutDAile(trempee ? -0.75 : battement);
    const [bx, by] = boutDAile(trempee ? -0.6 : battement * 0.92);
    c.save();
    c.translate(x, y);
    // Vue de face un instant pendant le demi-tour : jamais tout à fait plate.
    c.scale((Math.sign(tourne) || 1) * Math.max(0.12, Math.abs(tourne)) * echelle, echelle);
    c.rotate(penche);
    // L'aile du fond.
    poly(c, p.sombre, [-5, 0], [14, -3], [bx + 9, by + 2]);
    poly(c, p.ombre, [5, -2], [14, -3], [bx + 9, by + 2]);
    // La queue.
    poly(c, p.ombre, [-4, 7], [-10, 0], [-34, -20]);
    poly(c, p.clair, [-10, 0], [-11, -5], [-34, -20]);
    // Le cou et la tête.
    poly(c, p.ombre, [3, 7], [9, 1], [23, -27]);
    poly(c, p.clair, [9, 1], [14, -3], [23, -27]);
    poly(c, p.moyen, [23, -27], [18.5, -16.5], [29.5, -9]);
    // Le ventre.
    poly(c, p.ombre, [-13, -1], [1, -5], [2, 14]);
    poly(c, p.moyen, [1, -5], [14, -2], [2, 14]);
    // L'aile de devant, pliée en deux.
    poly(c, p.moyen, [-12, 1], [1, 0], [ax, ay]);
    poly(c, p.clair, [1, 0], [11, -2], [ax, ay]);
    c.strokeStyle = p.ombre;
    c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(1, 0); c.lineTo(ax, ay); c.stroke();
    c.restore();
  }

  /** L'ombre portée : mêmes pans que la grue, réunis en une seule tache pour ne pas se foncer entre eux. */
  function ombreDeGrue(c, { x, y, tourne = 1, battement = 0.6 }) {
    const aile = boutDAile(battement);
    const pans = [
      [[-13, -1], [1, -5], [14, -2], [2, 14]], [[-4, 7], [-34, -20], [-11, -5]],
      [[3, 7], [23, -27], [14, -3]], [[23, -27], [29.5, -9], [18.5, -16.5]], [[-12, 1], [11, -2], aile],
    ];
    c.save();
    c.translate(x + 9, y + 15);
    c.scale((Math.sign(tourne) || 1) * Math.max(0.12, Math.abs(tourne)), 1);
    c.beginPath();
    for (const pan of pans) {
      const aire = pan.reduce((somme, [px, py], i) => {
        const [qx, qy] = pan[(i + 1) % pan.length];
        return somme + px * qy - qx * py;
      }, 0);
      (aire < 0 ? [...pan].reverse() : pan).forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
      c.closePath();
    }
    c.fill();
    c.restore();
  }

  /** Une petite grue, à peine quelques plis. */
  function petiteGrue(c, { x, y, sens = 1, battement = 0.5, teinte, penche = 0, echelle = 1 }) {
    const [clair, fonce] = teinte;
    const aile = -2 - 14 * battement;
    c.save();
    c.translate(x, y);
    c.scale(sens * echelle, echelle);
    c.rotate(penche);
    poly(c, fonce, [-1, 0], [7, -1], [2, aile * 0.9]);
    poly(c, fonce, [-2, 3], [-5, -1], [-15, -8]);
    poly(c, clair, [2, 3], [5, -1], [11, -11]);
    poly(c, fonce, [11, -11], [9, -7], [14.5, -4]);
    poly(c, fonce, [-6, -1], [0, -2], [1, 6]);
    poly(c, clair, [0, -2], [6, -1], [1, 6]);
    poly(c, clair, [-5, 0], [5, -1], [-3, aile]);
    c.restore();
  }

  /* ---------- Les dangers ---------- */

  function goutte(c, { x, y, penche = 0 }) {
    c.save();
    c.translate(x, y);
    c.rotate(penche);
    const forme = () => {
      c.beginPath();
      c.moveTo(0, -13);
      c.bezierCurveTo(2.5, -7, 7.5, -2.5, 7.5, 2.5);
      c.arc(0, 2.5, 7.5, 0, Math.PI);
      c.bezierCurveTo(-7.5, -2.5, -2.5, -7, 0, -13);
      c.closePath();
    };
    forme();
    c.fillStyle = '#6cc4f5';
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = '#b9ecff';
    c.beginPath(); c.ellipse(-3.2, 0, 5.4, 11, 0.25, 0, TOUR); c.fill();
    c.restore();
    forme();
    c.strokeStyle = '#e9fbff';
    c.lineWidth = 1.2;
    c.stroke();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.ellipse(-3, 1.5, 1.5, 2.6, 0.3, 0, TOUR); c.fill();
    c.restore();
  }

  /** Des ciseaux à broder en forme de cigogne : le bec coupe. `ouverture` en radians. */
  function ciseaux(c, { x, y, cap, ouverture = 0.35 }) {
    c.save();
    c.translate(x, y);
    c.rotate(cap);
    const branche = (cote) => {
      c.save();
      c.scale(1, cote);
      c.rotate(-ouverture / 2);
      // L'anneau et la patte.
      c.lineWidth = 7.4; c.strokeStyle = ENCRE;
      const poignee = () => { c.beginPath(); c.moveTo(1, -1); c.quadraticCurveTo(-8, 3, -13, 7); c.moveTo(-15.6, 11.5); c.arc(-20, 11, 6, 0.1, TOUR); };
      poignee(); c.stroke();
      c.lineWidth = 4.2; c.strokeStyle = cote > 0 ? '#c4d0e6' : '#93a5c8';
      poignee(); c.stroke();
      // La lame.
      c.beginPath(); c.moveTo(-3, -4.5); c.quadraticCurveTo(14, -6, 33, 0); c.lineTo(-1, 3); c.closePath();
      c.lineWidth = 3.2; c.strokeStyle = ENCRE; c.stroke();
      c.fillStyle = cote > 0 ? '#f2f6fd' : '#b4c2de'; c.fill();
      c.restore();
    };
    c.lineCap = 'round';
    c.lineJoin = 'round';
    branche(-1);
    branche(1);
    // Le pivot, qui fait l'œil.
    c.fillStyle = ENCRE; c.beginPath(); c.arc(0, 0, 4.6, 0, TOUR); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0.6, -0.8, 2, 0, TOUR); c.fill();
    c.restore();
  }

  /* ---------- Le fil ---------- */

  /** Trace une ligne souple passant près de tous les nœuds. */
  function suivre(c, noeuds, de = 0, a = noeuds.length - 1) {
    c.beginPath();
    c.moveTo(noeuds[de].x, noeuds[de].y);
    for (let i = de + 1; i < a; i++) {
      c.quadraticCurveTo(noeuds[i].x, noeuds[i].y, (noeuds[i].x + noeuds[i + 1].x) / 2, (noeuds[i].y + noeuds[i + 1].y) / 2);
    }
    c.lineTo(noeuds[a].x, noeuds[a].y);
  }

  /** Un fil de coton retors ; `coupe` le sépare en deux après ce nœud. */
  function fil(c, noeuds, { coupe = null, abri = false, epaisseur = 1 } = {}) {
    const morceaux = coupe === null ? [[0, noeuds.length - 1]] : [[0, coupe], [coupe + 1, noeuds.length - 1]];
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const passer = (couleur, largeur, tirets = []) => {
      c.strokeStyle = couleur;
      c.lineWidth = largeur * epaisseur;
      c.setLineDash(tirets);
      for (const [de, a] of morceaux) if (a > de) { suivre(c, noeuds, de, a); c.stroke(); }
    };
    c.save();
    c.translate(4, 7);
    passer('rgba(9, 14, 40, .34)', 4);
    c.restore();
    if (abri) passer('rgba(255, 236, 214, .5)', 11);
    passer(FIL.sombre, 5.2);
    passer(FIL.base, 3.9);
    passer(FIL.clair, 1.5, [2.6, 5]);
    c.restore();
  }

  /** Le petit nœud qui reste là où le fil a été renoué. */
  function noeudDeReprise(c, { x, y }) {
    c.save();
    c.translate(x, y);
    c.lineWidth = 2.6;
    c.strokeStyle = FIL.sombre;
    for (const cote of [-1, 1]) {
      c.beginPath(); c.ellipse(cote * 5.5, -2, 5, 3, cote * 0.5, 0, TOUR); c.stroke();
    }
    c.strokeStyle = FIL.base;
    c.lineWidth = 1.7;
    for (const cote of [-1, 1]) {
      c.beginPath(); c.ellipse(cote * 5.5, -2, 5, 3, cote * 0.5, 0, TOUR); c.stroke();
    }
    c.fillStyle = FIL.base;
    c.beginPath(); c.arc(0, 0, 3.2, 0, TOUR); c.fill();
    c.restore();
  }

  racine.Dessin = { TISSUS, ECRU, ENCRE, FIL, teinteDe, grue, ombreDeGrue, petiteGrue, goutte, ciseaux, fil, noeudDeReprise };
})(globalThis);
