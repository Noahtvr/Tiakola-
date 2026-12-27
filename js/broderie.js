/*
 * Les six motifs sashiko, décrits point par point.
 * Le sashiko est une broderie japonaise au point avant, en coton blanc sur tissu indigo.
 * Ici non plus, aucun affichage : on calcule où tombe chaque point, js/dessin.js les coud.
 */
(function (racine) {
  'use strict';

  const PERIODE = 14;   // un point (9) et le blanc qui le suit (5)
  const TOUR = Math.PI * 2;

  /** Coud le long d'une courbe : `en(t)` donne sa position pour t de 0 à 1. */
  function coudre(points, longueur, en) {
    const n = Math.max(1, Math.round(longueur / PERIODE));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const avant = en(t - 0.005);
      const apres = en(t + 0.005);
      points.push({ ...en(t), angle: Math.atan2(apres.y - avant.y, apres.x - avant.x) });
    }
  }

  function segment(points, x1, y1, x2, y2) {
    coudre(points, Math.hypot(x2 - x1, y2 - y1), (t) => ({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t }));
  }

  function arc(points, cx, cy, rayon, de, a) {
    coudre(points, rayon * Math.abs(a - de), (t) => {
      const angle = de + (a - de) * t;
      return { x: cx + rayon * Math.cos(angle), y: cy + rayon * Math.sin(angle) };
    });
  }

  /** Six petits points en étoile. */
  function fleur(points, x, y) {
    for (let i = 0; i < 6; i++) {
      const angle = (i * TOUR) / 6;
      points.push({ x: x + Math.cos(angle) * 9, y: y + Math.sin(angle) * 9, angle });
    }
  }

  const MOTIFS = [
    /* Seigaiha, les vagues : des écailles de cercles concentriques, chaque rang couvre le précédent. */
    function vagues(points, largeur, hauteur) {
      const R = 58;
      for (let rang = -1; rang * (R / 2) < hauteur + R; rang++) {
        const y = rang * (R / 2) + R * 0.6;
        const decalage = rang % 2 ? R : 0;
        for (let x = (largeur / 2) % (2 * R) - 2 * R + decalage; x < largeur + R; x += 2 * R) {
          const couvrent = [[x - R, y + R / 2], [x + R, y + R / 2], [x, y + R], [x - 2 * R, y + R], [x + 2 * R, y + R]];
          for (const rayon of [R, R * 0.77, R * 0.54, R * 0.31]) {
            const visible = (angle) => couvrent.every(([cx, cy]) => (
              Math.hypot(x + rayon * Math.cos(angle) - cx, y + rayon * Math.sin(angle) - cy) >= R - 0.5
            ));
            // Le dôme est symétrique : on descend de son sommet jusqu'à ce qu'un cercle voisin le cache.
            let ouverture = 0;
            while (ouverture < Math.PI && visible(-Math.PI / 2 + ouverture + 0.02)) ouverture += 0.02;
            if (ouverture > 0.1) arc(points, x, y, rayon, -Math.PI / 2 - ouverture, -Math.PI / 2 + ouverture);
          }
        }
      }
    },

    /* Asanoha, la feuille de chanvre : un réseau de triangles, chaque centre relié à ses trois sommets. */
    function chanvre(points, largeur, hauteur) {
      const s = 68;
      const h = (s * Math.sqrt(3)) / 2;
      const rangs = Math.ceil(hauteur / h / 2) + 1;
      const colonnes = Math.ceil(largeur / s / 2) + 2;
      for (let j = -rangs; j <= rangs; j++) {
        for (let i = -colonnes; i <= colonnes; i++) {
          const x = largeur / 2 + (i + Math.abs(j % 2) / 2) * s;
          const y = hauteur / 2 + j * h;
          segment(points, x, y, x + s, y);
          segment(points, x, y, x + s / 2, y + h);
          segment(points, x, y, x - s / 2, y + h);
          const versLeBas = [x + s / 2, y + h / 3];
          segment(points, ...versLeBas, x, y);
          segment(points, ...versLeBas, x + s, y);
          segment(points, ...versLeBas, x + s / 2, y + h);
          const versLeHaut = [x, y + (2 * h) / 3];
          segment(points, ...versLeHaut, x, y);
          segment(points, ...versLeHaut, x - s / 2, y + h);
          segment(points, ...versLeHaut, x + s / 2, y + h);
        }
      }
    },

    /* Shippō, les sept trésors : des cercles qui se recouvrent par quarts. */
    function tresors(points, largeur, hauteur) {
      const R = 46;
      const JOUR = 0.2; // on laisse un vide là où quatre cercles se touchent, sinon les points s'empilent
      const rangs = Math.ceil(hauteur / R / 2) + 1;
      const colonnes = Math.ceil(largeur / R / 2) + 1;
      for (let j = -rangs; j <= rangs; j++) {
        for (let i = -colonnes; i <= colonnes; i++) {
          if ((i + j) % 2) continue;
          for (let quart = 0; quart < 4; quart++) {
            arc(points, largeur / 2 + i * R, hauteur / 2 + j * R, R, (quart * TOUR) / 4 + JOUR, ((quart + 1) * TOUR) / 4 - JOUR);
          }
        }
      }
    },

    /* Yagasuri, les plumes de flèche : des colonnes d'empennages, une sur deux tête en bas. */
    function fleches(points, largeur, hauteur) {
      const l = 54;
      const pas = 22;
      const colonnes = Math.ceil(largeur / l / 2) + 1;
      for (let c = -colonnes; c <= colonnes; c++) {
        const x = largeur / 2 + c * l;
        const sens = c % 2 ? -1 : 1;
        segment(points, x - l / 2, -7, x - l / 2, hauteur + 7);
        // Quatre barbes, un blanc, quatre barbes : une flèche tous les cinq pas.
        for (let y = (c % 2 ? -2.5 : -5) * pas; y < hauteur + 5 * pas; y += 5 * pas) {
          segment(points, x, y - pas * 0.4, x, y + pas * 3.6);
          for (let b = 0; b < 4; b++) {
            for (const cote of [-1, 1]) {
              segment(points, x + cote * 3, y + b * pas - sens * 6, x + cote * (l / 2 - 4), y + b * pas + sens * 7);
            }
          }
        }
      }
    },

    /* Kikkō, la carapace de tortue : des hexagones emboîtés autour d'une fleur. */
    function carapace(points, largeur, hauteur) {
      const a = 40;
      const l = a * Math.sqrt(3);
      const sommet = (x, y, rayon, k) => [x + rayon * Math.sin((k * TOUR) / 6), y - rayon * Math.cos((k * TOUR) / 6)];
      const rangs = Math.ceil(hauteur / a / 3) + 1;
      const colonnes = Math.ceil(largeur / l / 2) + 2;
      for (let j = -rangs; j <= rangs; j++) {
        for (let i = -colonnes; i <= colonnes; i++) {
          const x = largeur / 2 + (i + Math.abs(j % 2) / 2) * l;
          const y = hauteur / 2 + j * a * 1.5;
          // Chaque côté est partagé par deux hexagones : chacun n'en coud que trois.
          for (let k = 0; k < 3; k++) segment(points, ...sommet(x, y, a, k), ...sommet(x, y, a, k + 1));
          for (let k = 0; k < 6; k++) segment(points, ...sommet(x, y, a * 0.66, k), ...sommet(x, y, a * 0.66, k + 1));
          fleur(points, x, y);
        }
      }
    },

    /* Tatewaku, la vapeur qui monte : des ondulations en miroir, une fleur dans chaque renflement. */
    function vapeur(points, largeur, hauteur) {
      const l = 62;
      const onde = 160;
      const colonnes = Math.ceil(largeur / l / 2) + 1;
      for (let c = -colonnes; c <= colonnes; c++) {
        const x = largeur / 2 + (c + 0.5) * l;
        const sens = c % 2 ? -1 : 1;
        for (const double of [-4.5, 4.5]) {
          for (let y = -onde; y < hauteur + onde; y += onde / 2) {
            coudre(points, onde / 2 + 6, (t) => ({
              x: x + double + sens * 17 * Math.sin(((y + (t * onde) / 2) / onde) * TOUR),
              y: y + (t * onde) / 2,
            }));
          }
        }
        for (let y = -onde + (c % 2 ? 0.25 : 0.75) * onde; y < hauteur + onde; y += onde) fleur(points, x + l / 2, y);
      }
    },
  ];

  /** Tous les points d'un motif sur un tissu de cette taille : [{ x, y, angle }]. */
  function points(motif, largeur, hauteur) {
    const tous = [];
    MOTIFS[motif](tous, largeur, hauteur);
    return tous.filter((p) => p.x > 5 && p.x < largeur - 5 && p.y > 5 && p.y < hauteur - 5);
  }

  /** Un motif à broder en `parts` fois égales. */
  function creerOuvrage(lesPoints, parts) {
    return { total: lesPoints.length, parts, faites: 0, reste: [...lesPoints] };
  }

  /** Brode une part de plus, au plus près de (x, y), et rend les points ajoutés, du plus proche au plus loin. */
  function broder(ouvrage, x, y) {
    if (ouvrage.faites === ouvrage.parts) return [];
    ouvrage.faites++;
    const dejaBrodes = ouvrage.total - ouvrage.reste.length;
    const quota = Math.round((ouvrage.total * ouvrage.faites) / ouvrage.parts) - dejaBrodes;
    ouvrage.reste.sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y));
    return ouvrage.reste.splice(0, quota);
  }

  racine.Broderie = { points, creerOuvrage, broder };
})(globalThis);
