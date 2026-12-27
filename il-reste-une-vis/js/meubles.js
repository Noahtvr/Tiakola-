/*
 * Les cinq meubles, tels qu'on les a montés : bons ou mauvais pieds, ampoules allumées ou non,
 * chaque moitié de la couleur choisie par celui ou celle qui l'a montée, et de travers s'il reste trop de vis.
 * L'origine est le bord partagé, au niveau du sol ; un meuble mesure à peu près 330 de large.
 */
(function (racine) {
  'use strict';

  const { chemin, rond, boite, placer, pied, HAUTEUR_PIED, teteDeVis, COULEURS: K } = racine.Traits;
  const { solidite } = racine.Regles;

  const COLIS = [
    { nom: 'BANKÅL', quoi: 'Table basse', temps: '4 min' },
    { nom: 'ÉTINLÅ', quoi: 'Suspension', temps: '5 min' },
    { nom: 'ÅLENVER', quoi: 'Étagère', temps: '7 min' },
    { nom: 'KOINSSÉ', quoi: 'Commode', temps: '8 min' },
    { nom: 'KIGRINSS', quoi: 'Grand lit', temps: '10 min' },
  ];

  const COLORIS = [
    { nom: 'Blanc cassé', f: '#f6efe0' },
    { nom: 'Rouge de honte', f: '#e2483d' },
    { nom: 'Bleu nuit blanche', f: '#4a63bd' },
    { nom: 'Vert de rage', f: '#66a85f' },
    { nom: 'Jaune d’œuf', f: '#f8c93f' },
    { nom: 'Rose bonbon', f: '#f291b2' },
    { nom: 'Bois qui travaille', f: '#dcaa68' },
  ];
  const teinte = (i) => (COLORIS[i] || COLORIS[6]).f;

  const MODELE = [[4, 0, 1, 5], [4, 0, 1, 5]];
  const jambes = (liste) => (liste?.length === 2 ? liste : MODELE);
  const deBout = (profil, x, haut, f) => placer(pied(profil, f, 2.5 / (haut / HAUTEUR_PIED)), x, -haut, { taille: haut / HAUTEUR_PIED });

  const signe = (cote) => (cote ? 1 : -1);
  /** Un aplat qui déborde d'un cheveu, pour que les deux moitiés se touchent sans liseré. */
  const aplat = (d, f) => `<path d="${d}" fill="${f}" stroke="${f}" stroke-width="1.4"/>`;

  /* Chaque meuble dessine sa moitié `cote`, avec `s` = -1 à gauche et 1 à droite. `mal` : 0 solide, 1 bancal, 2 écroulé. */
  const DESSINS = [
    // BANKÅL, la table basse.
    ({ s, cote, f, pieces, mal }) => {
      const [devant, derriere] = jambes(pieces);
      const [xa, xb] = [s * 132, s * 70];
      const plateau = aplat(`M0 -104H${s * 156}Q${s * 166} -104 ${s * 166} -95T${s * 156} -86H0Z`, f) + chemin(`M0 -104H${s * 156}Q${s * 166} -104 ${s * 166} -95T${s * 156} -86H0`);
      return deBout(derriere, xb, 84, f) + deBout(devant, xa, 86, f) + plateau
        + (mal && cote ? boite(118, -4, 30, 5, '#fff', 1, 2) : ''); // un papier plié sous le pied
    },
    // ÉTINLÅ, la suspension. Elle pend : son origine est au plafond, elle descend.
    ({ s, f, lampes, mal }) => {
      const eteinte = (i) => lampes.length && !lampes[i];
      const bras = [[150, 96], [108, 150], [62, 106], [26, 160]];
      const ampoule = ([x, y], i) => {
        const pend = mal === 2 && i === 1 ? 26 : 0;
        return chemin(`M${s * x} 60V${y - 14 + pend}`, 'none', 2.5)
          + placer((eteinte(i) ? '' : rond(0, 16, 30, 'rgba(255,240,170,.55)', 0)) + boite(-6, -14, 12, 12, K.zinc, 2) + chemin('M-6 -2C-6 6 -15 8 -15 18C-15 28 -7 33 0 33S15 28 15 18C15 8 6 6 6 -2Z', eteinte(i) ? '#8b949b' : '#ffe27a'), s * x, y + pend);
      };
      return chemin(`M0 0V50`, 'none', 6) + bras.map(ampoule).join('')
        + aplat(`M0 48H${s * 160}Q${s * 170} 48 ${s * 170} 57T${s * 160} 66H0Z`, f) + chemin(`M0 48H${s * 160}Q${s * 170} 48 ${s * 170} 57T${s * 160} 66H0`);
    },
    // ÅLENVER, l'étagère.
    ({ s, cote, f, pieces, mal }) => {
      const etages = [-306, -226, -146, -66];
      const [devant] = jambes(pieces);
      const planches = etages.map((y, i) => {
        const chute = mal && i === (cote ? 1 : 2) ? mal * 9 : 0;
        return aplat(`M0 ${y}L${s * 118} ${y + chute}V${y + chute + 12}L0 ${y + 12}Z`, f) + chemin(`M0 ${y}L${s * 118} ${y + chute}V${y + chute + 12}L0 ${y + 12}`);
      }).join('');
      const livres = (x, y, tailles, tons) => tailles.map((h, i) => boite(x + i * 13, y - h, 12, h, tons[i % tons.length], 1, 2)).join('');
      const objets = cote
        ? placer(racine.Traits.charge(0), 74, -306, { taille: 0.62 }) + livres(20, -226, [46, 52, 40], [K.soleil, '#fff', K.tomate]) + placer(racine.Traits.charge(1), 62, -146 + (mal ? 2 : 0), { taille: 0.7 }) + livres(66, -66, [50, 44, 50], ['#fff', K.ciel, K.feuille])
        : livres(-104, -306, [44, 50, 42, 48], [K.tomate, K.ciel, '#fff', K.soleil]) + placer(chemin('M-16 0L-12 -22H12L16 0Z', K.tomate) + chemin('M0 -22C-4 -40 -24 -44 -26 -34C-16 -30 -8 -26 0 -22C2 -44 20 -52 26 -40C16 -36 8 -30 0 -22C-6 -44 -4 -56 6 -60C10 -48 6 -34 0 -22Z', K.feuille), -52, -226) + boite(-96, -194, 44, 48, '#fff') + placer(chemin('M0 6C-14 -4 -8 -14 0 -7C8 -14 14 -4 0 6Z', K.tomate, 2), -74, -168) + livres(-60, -66, [46, 52], [K.soleil, K.rose]);
      return chemin(`M${s * 108} -330V-46H${s * 122}V-330Z`, f) + deBout(devant, s * 100, 56, f) + objets + planches + (mal === 2 ? placer(teteDeVis(0, 0, 6), s * 60, -6) : '');
    },
    // KOINSSÉ, la commode.
    ({ s, cote, f, pieces, mal }) => {
      const [devant] = jambes(pieces);
      let chaussette = ''; // elle dépasse du tiroir coincé, par-dessus celui d'en dessous
      const tiroirs = [-196, -142, -88].map((y, i) => {
        const coince = mal && i === (cote ? 0 : 1);
        const sorti = mal === 2 && i === 2 && !cote;
        if (coince) chaussette = placer(chemin('M-9 0H9V20L0 32H-15Q-20 25 -13 21L-9 17Z', cote ? K.ciel : K.rose, 2) + chemin('M-9 7H9', 'none', 2), s * 38, y + 43, { taille: 1.15 });
        const dessin = boite(cote ? 8 : -138, 0, 130, 46, f, 3) + rond(s * 73, 23, 5.5, K.soleil);
        return (coince ? chemin(`M${s * 8} ${y}H${s * 138}V${y + 46}H${s * 8}Z`, '#000', 0) : '') + placer(dessin, sorti ? s * 10 : 0, y + (sorti ? 5 : 0), { angle: coince ? s * mal * 2.6 : 0 });
      }).join('') + chaussette;
      return deBout(devant, s * 124, 40, f) + aplat(`M0 -204H${s * 146}V-34H0Z`, f) + chemin(`M0 -204H${s * 146}V-34H0`) + tiroirs
        + aplat(`M0 -218H${s * 156}V-204H0Z`, f) + chemin(`M0 -218H${s * 156}V-204H0`)
        + (cote ? placer(racine.Traits.charge(3), 92, -218, { taille: 0.62 }) : chemin('M-128 -218V-262H-84V-218Z', '#fff') + placer(rond(0, 0, 8, K.bouleau, 2) + rond(18, 2, 8, K.caramel, 2) + chemin('M-10 22Q-10 10 0 10T10 22M8 24Q8 12 18 12T28 24', 'none', 2), -115, -246));
    },
    // KIGRINSS, le grand lit. Vu du pied : deux oreillers, deux couettes, et une guirlande.
    ({ s, cote, f, pieces, lampes, mal }) => {
      const [devant] = jambes(pieces);
      const guirlande = Array.from({ length: 5 }, (_, i) => {
        const x = s * (22 + i * 27);
        const y = -214 + 22 * Math.sin(((i + 0.5) / 5) * Math.PI) ;
        const allumee = !lampes.length || lampes[i];
        return (allumee ? rond(x, y, 13, 'rgba(255,240,170,.6)', 0) : '') + rond(x, y, 6, allumee ? '#ffe27a' : '#8b949b', 2);
      }).join('');
      const couette = teinte(cote ? 4 : 5);
      return aplat(`M0 -186H${s * 128}Q${s * 150} -186 ${s * 150} -164V-40H0Z`, f) + chemin(`M0 -186H${s * 128}Q${s * 150} -186 ${s * 150} -164V-40H0`)
        + chemin(`M0 -214Q${s * 75} -170 ${s * 150} -214`, 'none', 2) + guirlande
        + deBout(devant, s * 136, 46, f)
        + chemin(`M${s * 26} -92C${s * 20} -126 ${s * 34} -134 ${s * 76} -132S${s * 134} -124 ${s * 128} -92Z`, '#fff')
        + aplat(`M0 -96H${s * 142}Q${s * 158} -96 ${s * 158} -80V-46H0Z`, couette === f ? '#fff' : couette) + chemin(`M0 -96H${s * 142}Q${s * 158} -96 ${s * 158} -80V-46H0`)
        + chemin(`M0 -80H${s * 158}`, 'none', 2)
        + aplat(`M0 -46H${s * 154}V-30H0Z`, f) + chemin(`M0 -46H${s * 154}V-30H0`)
        + (mal === 2 ? chemin(`M${s * 60} -30L${s * 66} -20L${s * 74} -30`, 'none', 2) : '');
    },
  ];

  const PENTES = [[1.6, 5], [1.8, 5], [1.2, 3.4], [1.2, 3.2], [1.4, 4.2]];

  /** Une moitié de meuble. `montage` : { coloris, pieces, lampes, vis }, avec [gauche, droite] dans chacun. */
  function moitie(colis, cote, montage) {
    const mal = ['solide', 'bancal', 'ecroule'].indexOf(solidite(montage.vis ?? 1));
    const dessin = DESSINS[colis]({ s: signe(cote), cote, f: teinte(montage.coloris?.[cote]), pieces: montage.pieces?.[cote], lampes: montage.lampes?.[cote] ?? [], mal });
    return dessin;
  }

  /** De combien le meuble entier penche, en degrés : la gauche descend quand c'est négatif. */
  function pente(colis, { vis = 1 } = {}) {
    const mal = ['solide', 'bancal', 'ecroule'].indexOf(solidite(vis));
    return mal ? PENTES[colis][mal - 1] : 0;
  }

  /** Le meuble en entier. La suspension a une attache au plafond, `corde` plus haut ; elle seule reste droite. */
  function entier(colis, montage, corde = 0) {
    const attache = colis === 1 ? (corde ? chemin(`M0 ${-corde}V6`, 'none', 6) : '') + chemin(`M-26 ${-2 - corde}H26V${8 - corde}H-26Z`, K.zinc) : '';
    return `<g transform="rotate(${pente(colis, montage)})">${moitie(colis, 0, montage)}${moitie(colis, 1, montage)}</g>${attache}`;
  }

  racine.Meubles = { COLIS, COLORIS, teinte, entier, pente, MODELE };
})(globalThis);
