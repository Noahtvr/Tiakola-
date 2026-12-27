/*
 * Rallonge, le chien : un teckel si long qu'il est toujours à moitié sur chaque téléphone.
 * L'origine est le bord partagé, au niveau du sol. À gauche on dessine l'arrière, à droite l'avant.
 */
(function (racine) {
  'use strict';

  const { chemin, rond, placer, COULEURS: K } = racine.Traits;
  const FONCE = '#5b3420';

  const queue = (x, y, d) => `<g class="queue" data-pivot="${x} ${y}">${chemin(d, K.chocolat)}</g>`;

  /* ---------- Debout ---------- */

  // Le haut des pattes se fond dans le corps : l'aplat d'abord, puis le trait, ouvert en haut.
  const patte = (x, contour, bout, f) => `<g class="patte" data-pivot="${x} -52">${placer(chemin(`${contour}Z`, f, 0) + chemin(contour) + chemin(bout, K.caramel), x, 0)}</g>`;
  const patteArriere = (x, f) => patte(x, 'M-22 -62C-29 -43 -20 -32 -10 -24L-11 -10C-14 -3 -10 0 -5 0H18C24 0 24 -10 14 -12L8 -14L12 -30C26 -36 30 -48 26 -62', 'M-11 -10C-14 -3 -10 0 -5 0H18C24 0 24 -10 14 -12L6 -14Q-3 -14 -11 -10Z', f);
  const patteAvant = (x, f) => patte(x, 'M-14 -58L-9 -10C-12 -3 -8 0 -4 0H20C26 0 26 -10 16 -12L9 -14L14 -58', 'M-9 -10C-12 -3 -8 0 -4 0H20C26 0 26 -10 16 -12L8 -14Q0 -14 -9 -10Z', f);

  const arriereDebout = () => patteArriere(-118, FONCE)
    + queue(-176, -86, 'M-170 -96C-196 -100 -214 -122 -212 -152C-212 -160 -203 -160 -202 -152C-200 -128 -186 -112 -164 -110Z')
    + chemin('M2 -106H-120C-158 -108 -184 -92 -184 -66C-184 -48 -170 -40 -150 -40L2 -40', K.chocolat)
    + patteArriere(-152, K.chocolat)
    + chemin('M-174 -62C-180 -80 -172 -94 -160 -99M-126 -62C-120 -76 -126 -90 -137 -96', 'none');

  const oeil = (humeur) => ({
    normal: rond(172, -152, 4.6, '#000', 0) + rond(173.5, -154, 1.5, '#fff', 0),
    content: chemin('M165 -150Q172 -160 179 -150', 'none', 3),
    surpris: rond(172, -152, 7.5, '#fff', 2.2) + rond(174, -152, 3.6, '#000', 0),
    dort: chemin('M165 -153Q172 -146 179 -153', 'none', 3),
  })[humeur];

  const tete = (humeur) => `<g class="tete" data-pivot="134 -118">${
    (humeur === 'content' ? chemin('M206 -122C206 -104 212 -96 220 -98C228 -100 226 -114 222 -126Z', '#ee6b86') : '')
    + chemin('M120 -146C120 -178 158 -188 180 -168C194 -160 214 -156 234 -152C247 -148 247 -132 234 -127C214 -120 190 -114 168 -114C140 -112 120 -122 120 -146Z', K.chocolat)
    + chemin('M192 -142C208 -148 226 -152 240 -145C247 -138 242 -130 234 -127C216 -120 198 -116 184 -115C178 -126 182 -137 192 -142Z', K.caramel, 0)
    + chemin('M238 -129C222 -118 208 -120 196 -126', 'none')
    + chemin('M120 -146C120 -178 158 -188 180 -168C194 -160 214 -156 234 -152C247 -148 247 -132 234 -127C214 -120 190 -114 168 -114', 'none')
    + rond(170, -167, 4.5, K.caramel, 0) + oeil(humeur)
    + '<ellipse cx="242" cy="-146" rx="9" ry="7.5" fill="#000" stroke-width="0"/>'
    + `<g class="oreille" data-pivot="142 -164">${chemin('M152 -170C130 -178 110 -150 106 -120C103 -96 118 -84 131 -92C148 -102 160 -132 162 -152C163 -162 160 -167 152 -170Z', FONCE)}</g>`
  }</g>`;

  const collier = (x, y, a) => placer(chemin('M-24 -7H24V7H-24Z', K.tomate) + placer(rond(0, 0, 9, K.soleil) + rond(0, 0, 3, '#fff', 2), 6, 15), x, y, { angle: a });

  const avantDebout = (humeur) => patteAvant(98, FONCE)
    + chemin('M-2 -106H84C104 -106 116 -118 122 -140L168 -118C166 -100 170 -82 164 -64C158 -46 140 -40 118 -40H-2', K.chocolat)
    + chemin('M165 -80C170 -58 152 -41 126 -40C132 -58 144 -72 165 -80Z', K.caramel)
    + patteAvant(126, K.chocolat)
    + collier(141, -115, -58)
    + tete(humeur);

  /* ---------- Couché ---------- */

  const arriereCouche = () => queue(-176, -20, 'M-168 -30C-196 -30 -216 -22 -232 -8C-238 -2 -232 4 -224 2C-208 -8 -190 -12 -168 -10Z')
    + chemin('M2 -64H-112C-156 -66 -186 -46 -186 -16C-186 -4 -178 0 -168 0H2', K.chocolat)
    + chemin('M-172 0C-184 -26 -168 -46 -142 -46C-116 -46 -104 -26 -112 -10H-92C-82 -10 -82 0 -92 0Z', K.chocolat)
    + chemin('M-112 -10H-92C-82 -10 -82 0 -92 0H-122Q-122 -8 -112 -10Z', K.caramel);

  const avantCouche = (humeur) => `${chemin('M-2 -64H96C130 -64 156 -50 160 -20C160 -6 152 0 142 0H-2', K.chocolat)
    + chemin('M112 -12H196C206 -12 206 0 196 0H112Z', K.chocolat) + chemin('M172 -12H196C206 -12 206 0 196 0H172Q166 -6 172 -12Z', K.caramel)
  }<g transform="translate(-14 98)">${collier(132, -146, -66)}${tete(humeur)}</g>`;

  const arriere = ({ pose = 'debout' } = {}) => (pose === 'couche' ? arriereCouche() : arriereDebout());
  const avant = ({ pose = 'debout', humeur = 'normal' } = {}) => (pose === 'couche' ? avantCouche(humeur) : avantDebout(humeur));

  /**
   * Fait vivre un chien déjà dessiné. `joie` de 0 à 1 : il remue la queue, les oreilles suivent.
   * `marche` : il avance.
   */
  function animer(dessin, t, { joie = 0, marche = 0 } = {}) {
    const tourner = (element, angle) => element?.setAttribute('transform', `rotate(${angle.toFixed(2)} ${element.dataset.pivot})`);
    tourner(dessin.querySelector('.queue'), Math.sin(t * (3 + joie * 15)) * (4 + joie * 22));
    tourner(dessin.querySelector('.oreille'), Math.sin(t * (1.4 + joie * 8)) * (1.5 + joie * 8));
    tourner(dessin.querySelector('.tete'), Math.sin(t * 1.1) * 1.2 - joie * 5);
    dessin.querySelectorAll('.patte').forEach((patte, i) => tourner(patte, marche * Math.sin(t * 11 + i * Math.PI) * 24));
  }

  racine.Chien = { arriere, avant, animer };
})(globalThis);
