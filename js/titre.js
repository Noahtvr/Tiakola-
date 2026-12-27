/*
 * Le titre « au bout du fil », écrit d'un seul trait en cursive par le fil rouge.
 * Quand la partie commence, les deux grues tirent dessus et il redevient un simple fil.
 */
(function (racine) {
  'use strict';

  /*
   * Chaque lettre est une suite de points où passe le fil, la ligne d'écriture étant à y = 0
   * et la hauteur d'un « u » valant 1. `l` : sa largeur. Les majuscules O et U sont les variantes
   * qui s'attachent par le haut, après un b ou un o.
   */
  const LETTRES = {
    a: { l: 1.58, p: [[0.42, 0.13], [0.78, 0.5], [0.97, 0.94], [0.62, 1.04], [0.2, 0.76], [0.1, 0.33], [0.38, 0], [0.78, 0.2], [1.0, 0.7], [1.07, 1.0], [1.03, 0.5], [1.1, 0.13], [1.32, 0], [1.58, 0.14]] },
    u: { l: 1.68, p: [[0.27, 0.68], [0.4, 1.0], [0.36, 0.55], [0.4, 0.15], [0.64, 0], [0.95, 0.27], [1.13, 0.8], [1.18, 1.0], [1.14, 0.5], [1.21, 0.13], [1.43, 0], [1.68, 0.14]] },
    b: { l: 1.26, p: [[0.3, 0.62], [0.62, 1.4], [0.66, 1.95], [0.48, 2.15], [0.33, 1.8], [0.3, 1.0], [0.32, 0.33], [0.56, 0], [0.9, 0.2], [0.98, 0.66], [0.86, 0.98], [0.98, 0.84], [1.26, 0.92]] },
    O: { l: 1.16, p: [[0.52, 1.0], [0.2, 0.76], [0.13, 0.34], [0.42, 0], [0.8, 0.2], [0.92, 0.62], [0.7, 0.97], [0.74, 0.82], [1.16, 0.95]] },
    U: { l: 1.58, p: [[0.24, 0.98], [0.24, 0.5], [0.3, 0.14], [0.54, 0], [0.85, 0.27], [1.03, 0.8], [1.08, 1.0], [1.04, 0.5], [1.11, 0.13], [1.33, 0], [1.58, 0.14]] },
    t: { l: 0.98, p: [[0.3, 0.75], [0.5, 1.6], [0.42, 0.9], [0.42, 0.25], [0.66, 0], [0.98, 0.14]], barre: [0.12, 0.92, 1.1] },
    d: { l: 1.6, p: [[0.42, 0.13], [0.78, 0.5], [0.97, 0.94], [0.62, 1.04], [0.2, 0.76], [0.1, 0.33], [0.38, 0], [0.78, 0.2], [1.02, 0.95], [1.12, 1.75], [1.14, 2.1], [1.06, 1.3], [1.05, 0.5], [1.12, 0.13], [1.34, 0], [1.6, 0.14]] },
    f: { l: 1.05, p: [[0.35, 0.65], [0.66, 1.45], [0.69, 1.95], [0.51, 2.15], [0.36, 1.8], [0.33, 0.9], [0.32, -0.2], [0.36, -0.75], [0.52, -0.92], [0.66, -0.66], [0.58, -0.15], [0.5, 0.04], [0.78, 0.04], [1.05, 0.18]] },
    i: { l: 0.88, p: [[0.27, 0.72], [0.38, 1.0], [0.35, 0.5], [0.42, 0.13], [0.64, 0], [0.88, 0.14]], point: [0.36, 1.5] },
    l: { l: 0.95, p: [[0.33, 0.65], [0.64, 1.45], [0.67, 1.95], [0.49, 2.15], [0.34, 1.8], [0.31, 0.9], [0.36, 0.25], [0.6, 0], [0.95, 0.16]] },
    ' ': { l: 0.78, p: [[0.38, 0.02], [0.78, 0.12]] },
  };
  const PENTE = 0.2;
  const PAS_FIL = 4.5;

  const largeurDe = (mots) => [...mots].reduce((somme, lettre) => somme + LETTRES[lettre].l, 0);

  /** Courbe douce passant par tous les points (Catmull-Rom centripète, qui ne fait pas de boucles parasites). */
  function lisser(points) {
    const courbe = [];
    const ecart = (a, b) => Math.max(1e-4, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];
      const p0 = points[i - 1] || { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y };
      const p3 = points[i + 2] || { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
      const t1 = ecart(p0, p1);
      const t2 = t1 + ecart(p1, p2);
      const t3 = t2 + ecart(p2, p3);
      for (let k = 0; k < 16; k++) {
        const t = t1 + ((t2 - t1) * k) / 16;
        const entre = (a, b, ta, tb) => ({
          x: ((tb - t) * a.x + (t - ta) * b.x) / (tb - ta),
          y: ((tb - t) * a.y + (t - ta) * b.y) / (tb - ta),
        });
        const a1 = entre(p0, p1, 0, t1);
        const a2 = entre(p1, p2, t1, t2);
        const a3 = entre(p2, p3, t2, t3);
        courbe.push(entre(entre(a1, a2, 0, t2), entre(a2, a3, t1, t3), t1, t2));
      }
    }
    courbe.push({ ...points.at(-1) });
    return courbe;
  }

  /** Redistribue `nombre` nœuds à égale distance le long d'une ligne. */
  function repartir(ligne, nombre) {
    const cumul = [0];
    for (let i = 1; i < ligne.length; i++) {
      cumul.push(cumul[i - 1] + Math.hypot(ligne[i].x - ligne[i - 1].x, ligne[i].y - ligne[i - 1].y));
    }
    const total = cumul.at(-1);
    const noeuds = [];
    let i = 1;
    for (let k = 0; k < nombre; k++) {
      const d = (total * k) / (nombre - 1);
      while (i < ligne.length - 1 && cumul[i] < d) i++;
      const t = (d - cumul[i - 1]) / (cumul[i] - cumul[i - 1] || 1);
      noeuds.push({
        x: ligne[i - 1].x + (ligne[i].x - ligne[i - 1].x) * t,
        y: ligne[i - 1].y + (ligne[i].y - ligne[i - 1].y) * t,
      });
    }
    return { noeuds, total };
  }

  /** Écrit une ligne de mots à partir de (x, y) ; `s` : la hauteur d'un « u ». */
  function ecrire(mots, x, y, s, { passage, barres, points }) {
    const placer = (u, v) => ({ x: x + (u + PENTE * v) * s, y: y - v * s });
    let u = 0;
    passage.push(placer(0, 0.12));
    for (const lettre of mots) {
      const { l, p, barre, point } = LETTRES[lettre];
      for (const [pu, pv] of p) passage.push(placer(u + pu, pv));
      if (barre) barres.push([placer(u + barre[0], barre[2]), placer(u + barre[1], barre[2])]);
      if (point) points.push(placer(u + point[0], point[1]));
      u += l;
    }
  }

  /**
   * Dispose le titre et ses deux grues sur un écran de cette taille : une ligne s'il est large, deux sinon.
   * Tout tient au-dessus de `bas`, la hauteur où commence l'étiquette.
   */
  function composer(largeur, hauteur, bas = Infinity) {
    const trace = { passage: [], barres: [], points: [] };
    let grues;

    if (largeur > hauteur * 1.15) {
      const mots = 'au bOUt du fil';
      const l = largeurDe(mots);
      const s = Math.min((largeur - 190) / (l + 1.4), hauteur * 0.12, (bas - 20) / 4);
      const x = (largeur - l * s) / 2 - PENTE * s;
      const y = Math.min(hauteur * 0.46, bas - s * 1.2 - 8);
      grues = [{ x: x - s * 0.9 - 34, y: y - s * 0.35, tourne: 1 }, { x: x + (l + 0.9) * s + 34, y: y - s * 0.35, tourne: -1 }];
      trace.passage.push(racine.Regles.bec(grues[0]), { x: x - s * 0.45, y: y + s * 0.05 });
      ecrire(mots, x, y, s, trace);
      trace.passage.push({ x: x + (l + 0.45) * s, y: y - s * 0.42 }, racine.Regles.bec(grues[1]));
    } else {
      const [dessus, dessous] = ['au bOUt', 'du fil'];
      const s = Math.min((largeur - 70) / (largeurDe(dessus) + 0.6), hauteur * 0.08, (bas - 60) / 8.3);
      const xHaut = (largeur - largeurDe(dessus) * s) / 2 - PENTE * s;
      const xBas = (largeur - largeurDe(dessous) * s) / 2 - PENTE * s;
      const yHaut = Math.min(hauteur * 0.3, bas - s * 5 - 21);
      const yBas = yHaut + s * 3.1;
      grues = [{ x: Math.max(52, xHaut + s * 0.6), y: yHaut - s * 3.3, tourne: 1 }, { x: Math.min(largeur - 52, xBas + (largeurDe(dessous) + 0.6) * s), y: yBas + s * 1.9, tourne: -1 }];
      const depart = racine.Regles.bec(grues[0]);
      const arrivee = racine.Regles.bec(grues[1]);
      trace.passage.push(depart, { x: depart.x + s * 0.7, y: depart.y + s * 0.75 }, { x: xHaut + s * 0.3, y: yHaut - s * 1.75 }, { x: xHaut - s * 0.32, y: yHaut - s * 0.75 });
      ecrire(dessus, xHaut, yHaut, s, trace);
      const finHaut = xHaut + largeurDe(dessus) * s;
      trace.passage.push(
        { x: finHaut + s * 0.35, y: yHaut + s * 0.1 }, { x: finHaut + s * 0.1, y: yHaut + s * 0.62 },
        { x: largeur / 2, y: yHaut + s * 0.72 }, { x: xBas - s * 0.35, y: yHaut + s * 1.35 }, { x: xBas - s * 0.75, y: yBas - s * 0.55 },
      );
      ecrire(dessous, xBas, yBas, s, trace);
      const finBas = xBas + largeurDe(dessous) * s;
      trace.passage.push(
        { x: finBas + s * 0.42, y: yBas + s * 0.25 }, { x: finBas + s * 0.12, y: yBas + s * 0.85 }, { x: arrivee.x - s * 0.95, y: arrivee.y - s * 0.3 },
        { x: arrivee.x - s * 1.05, y: arrivee.y + s * 0.22 }, { x: arrivee.x - s * 0.55, y: arrivee.y + s * 0.3 }, arrivee,
      );
    }

    const courbe = lisser(trace.passage);
    const { total } = repartir(courbe, 2);
    return { fil: repartir(courbe, Math.round(total / PAS_FIL)).noeuds, barres: trace.barres, points: trace.points, grues };
  }

  /* ---------- Le titre se défait ---------- */

  const DUREE = 1.5;
  const PAS = 1 / 120;
  const borner = (k) => Math.max(0, Math.min(1, k));

  function commencerADerouler(fil, longueurFinale) {
    const noeuds = fil.map(({ x, y }) => ({ x, y, px: x, py: y }));
    const { total } = repartir(fil, 2);
    return { noeuds, depart: total, arrivee: longueurFinale, bouts: [{ ...fil[0] }, { ...fil.at(-1) }], temps: 0, reste: 0 };
  }

  /** Garde un nœud sur quelques-uns, élan compris : une chaîne de cinq cents mailles ne se tend jamais vraiment. */
  function alleger(noeuds, nombre) {
    return Array.from({ length: nombre }, (_, i) => {
      const place = (i / (nombre - 1)) * (noeuds.length - 1);
      const k = Math.min(noeuds.length - 2, Math.floor(place));
      const melange = (cle) => noeuds[k][cle] + (noeuds[k + 1][cle] - noeuds[k][cle]) * (place - k);
      return { x: melange('x'), y: melange('y'), px: melange('px'), py: melange('py') };
    });
  }

  /** Raccourcit le fil pendant que ses deux bouts rejoignent les becs. Rend `true` quand c'est fini. */
  function derouler(d, becGauche, becDroit, dt) {
    d.reste += Math.min(dt, 0.05);
    while (d.reste >= PAS && d.temps < DUREE) {
      // À mi-chemin les lettres ont disparu : plus besoin d'autant de nœuds.
      if (d.temps > DUREE * 0.5 && d.noeuds.length > 61) d.noeuds = alleger(d.noeuds, 61);
      const n = d.noeuds;
      const dernier = n.length - 1;
      d.reste -= PAS;
      d.temps = Math.min(DUREE, d.temps + PAS);
      const t = d.temps / DUREE;
      const adoucir = (k) => k * k * (3 - 2 * k);
      // Le fil se tend d'abord entre les deux grues ; elles ne se rapprochent qu'ensuite, et il retombe.
      const repos = (d.depart + (d.arrivee - d.depart) * adoucir(Math.min(1, t / 0.6))) / dernier;
      const doux = adoucir(borner((t - 0.2) / 0.65));
      for (let i = 1; i < dernier; i++) {
        const p = n[i];
        const vx = (p.x - p.px) * 0.96;
        const vy = (p.y - p.py) * 0.975;
        p.px = p.x; p.py = p.y;
        p.x += vx; p.y += vy + 620 * PAS * PAS;
      }
      const placerBout = (noeud, de, vers) => { noeud.x = de.x + (vers.x - de.x) * doux; noeud.y = de.y + (vers.y - de.y) * doux; };
      placerBout(n[0], d.bouts[0], becGauche);
      placerBout(n[dernier], d.bouts[1], becDroit);
      for (let tour = 0; tour < 40; tour++) {
        for (let k = 0; k < dernier; k++) {
          const i = tour % 2 ? dernier - 1 - k : k;
          const a = n[i];
          const b = n[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const ecart = Math.hypot(dx, dy) || 1e-6;
          const correction = (ecart - repos) / ecart;
          const pa = i === 0 ? 0 : i + 1 === dernier ? 1 : 0.5;
          const pb = i + 1 === dernier ? 0 : i === 0 ? 1 : 0.5;
          a.x += dx * correction * pa; a.y += dy * correction * pa;
          b.x -= dx * correction * pb; b.y -= dy * correction * pb;
        }
      }
    }
    return d.temps >= DUREE;
  }

  racine.Titre = { composer, repartir, commencerADerouler, derouler };
})(globalThis);
