/*
 * Les règles : ce que chaque téléphone affiche à chaque étape, et combien de vis il reste à la fin.
 * Rien ne circule entre les téléphones pour préparer une étape : la même graine donne la même
 * épreuve des deux côtés. `cote` vaut 0 pour le téléphone de gauche et 1 pour celui de droite.
 */
(function (racine) {
  'use strict';

  /* ---------- Le hasard commun ---------- */

  /** Un hasard qui se rejoue à l'identique : même graine, même suite. */
  function hasard(graine) {
    let a = graine >>> 0;
    const flottant = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const entier = (n) => Math.floor(flottant() * n);
    return {
      flottant,
      entier,
      entre: (min, max) => min + flottant() * (max - min),
      parmi: (liste) => liste[entier(liste.length)],
      melanger(liste) {
        const copie = [...liste];
        for (let i = copie.length - 1; i > 0; i--) {
          const j = entier(i + 1);
          [copie[i], copie[j]] = [copie[j], copie[i]];
        }
        return copie;
      },
    };
  }

  const graineDe = ({ colis, lot }, etape) => ((colis + 1) * 1000 + lot) * 100 + etape;

  /** Quatre chiffres à se dicter quand les téléphones ne sont pas reliés : le meuble, puis le hasard. */
  const numero = (colis, lot) => String((colis + 1) * 1000 + lot);

  function lireNumero(texte) {
    if (!/^[1-5]\d{3}$/.test(texte ?? '')) return null;
    return { colis: Number(texte[0]) - 1, lot: Number(texte.slice(1)) };
  }

  /* ---------- Les étapes de chaque meuble ---------- */

  const EN_DIRECT = [
    'pieces:1 visser:1',
    'fils:1 passer:1',
    'sachet:1 visser:2 pieces:2',
    'pieces:2 passer:2 sachet:2',
    'fils:2 visser:3 pieces:3',
  ];
  const SANS_LIAISON = [
    'pieces:1 sachet:1',
    'fils:1 sachet:1',
    'sachet:2 pieces:2',
    'pieces:2 fils:2',
    'fils:2 pieces:3 sachet:3',
  ];

  /** La suite des étapes d'un meuble. `direct` : les deux téléphones sont reliés. */
  function recette(colis, direct) {
    const texte = direct
      ? `coloris ${EN_DIRECT[colis]} questions:${colis + 1} porter:${colis + 1} drap`
      : `coloris ${SANS_LIAISON[colis]} questions:${colis + 1} drap`;
    return texte.split(' ').map((mot) => {
      const [type, niveau = '1'] = mot.split(':');
      return { type, niveau: Number(niveau) };
    });
  }

  // Le temps que la colle met à sécher, en secondes, selon le niveau.
  const COLLE = { pieces: [100, 80, 70], sachet: [90, 85, 80], fils: [90, 85], passer: [70, 60] };
  const colle = (type, niveau) => COLLE[type]?.[niveau - 1] ?? null;

  /* ---------- Les épreuves ---------- */

  const NB_FORMES = 7; // boule, assiette, jupe, entonnoir, tube, olive, cube (voir js/traits.js)
  const ETAGES = 4;

  /** Six pieds tournés presque pareils, dont deux à retrouver dans le bon ordre. */
  function pieces(h, niveau) {
    const tirer = (sauf) => {
      let v;
      do v = h.entier(NB_FORMES); while (sauf.includes(v));
      return v;
    };
    const dessiner = () => {
      const profil = [];
      while (profil.length < ETAGES) profil.push(tirer(profil.slice(-1)));
      return profil;
    };
    const modifier = (profil, fois) => {
      const copie = [...profil];
      for (let i = 0; i < fois; i++) {
        const etage = h.entier(ETAGES);
        if (niveau === 3 && h.flottant() < 0.5 && etage > 0) [copie[etage - 1], copie[etage]] = [copie[etage], copie[etage - 1]];
        else copie[etage] = tirer([copie[etage]]);
      }
      return copie;
    };
    const cotes = [0, 1].map(() => {
      const modele = dessiner();
      const profils = [modele];
      while (profils.length < 6) {
        const nouveau = modifier(modele, [3, 2, 1][niveau - 1]);
        if (!profils.some((p) => String(p) === String(nouveau))) profils.push(nouveau);
      }
      const ranges = h.melanger(profils.map((_, i) => i));
      return { profils: ranges.map((i) => profils[i]), bons: h.melanger([0, 1, 2, 3, 4, 5]).slice(0, 2) };
    });
    return { cotes };
  }

  const SORTES = {
    'ronde-courte': 'vis', 'ronde-longue': 'vis', 'plate-courte': 'vis', 'plate-longue': 'vis',
    rondelle: 'trou', ecrou: 'trou', bague: 'trou',
    cheville: 'baton', tourillon: 'baton',
    clou: 'pointe', punaise: 'pointe',
    cle: 'coude', equerre: 'coude',
  };
  const familleDe = (sorte) => SORTES[sorte];

  /** Un tas de quincaille, et la liste de ce qu'il faut en sortir. */
  function sachet(h, niveau) {
    const [nbSortes, total] = [[3, 11], [4, 13], [4, 14]][niveau - 1];
    const cotes = [0, 1].map(() => {
      const ordre = h.melanger(Object.keys(SORTES));
      const premiere = ordre[0];
      // Un sosie de la première pièce demandée, qui restera dans le tas quoi qu'il arrive.
      const sosie = ordre.find((s) => s !== premiere && familleDe(s) === familleDe(premiere));
      const voulues = ordre.filter((s) => s !== sosie).slice(0, nbSortes);
      const liste = voulues.map((sorte, i) => [sorte, i === 0 ? 2 : 1 + h.entier(niveau === 1 ? 2 : 3)]);
      while (liste.reduce((n, [, q]) => n + q, 0) > total - 4) liste.find(([, q]) => q > 1)[1]--;
      const tas = liste.flatMap(([sorte, n]) => Array(n).fill(sorte));
      tas.push(sosie, premiere, sosie);
      const reste = ordre.filter((s) => s !== sosie && !voulues.includes(s));
      while (tas.length < total) tas.push(h.flottant() < 0.35 ? h.parmi(voulues) : h.parmi(reste));
      return { tas: h.melanger(tas), liste };
    });
    return { cotes };
  }

  const MOTIFS_FIL = ['uni', 'raye', 'pois', 'zigzag', 'tresse', 'tirets'];
  const NB_TEINTES_FIL = 5;

  /** Des fils à brancher sur des bornes aux symboles bizarres. Les bornes 2n et 2n+1 se ressemblent. */
  function fils(h, niveau) {
    const n = niveau === 1 ? 4 : 5;
    const cotes = [0, 1].map(() => {
      const paires = h.melanger([0, 1, 2, 3]).slice(0, 3);
      const bornes = h.melanger(paires.flatMap((p) => [2 * p, 2 * p + 1]));
      const motifs = h.melanger(MOTIFS_FIL).slice(0, n);
      return {
        fils: motifs.map((motif) => ({ motif, teinte: h.entier(NB_TEINTES_FIL) })),
        bornes,
        plan: h.melanger([0, 1, 2, 3, 4, 5]).slice(0, n),
      };
    });
    return { cotes };
  }

  const OUTILS = ['marteau', 'maillet', 'tournevis', 'pince', 'cle-plate', 'cle-molette', 'scie', 'metre', 'equerre', 'niveau', 'perceuse', 'rouleau', 'pinceau', 'cutter'];

  /** Des outils rangés n'importe comment sur les deux établis, à raccrocher chacun à sa place. */
  function passer(h, niveau) {
    const n = niveau === 1 ? 4 : 5;
    const choix = h.melanger(OUTILS);
    const places = [choix.slice(0, n), choix.slice(n, 2 * n)];
    const enTrop = niveau === 1 ? [] : choix.slice(2 * n, 2 * n + 2);
    const depart = [0, 1].map((cote) => h.melanger([places[cote][0], ...places[1 - cote].slice(1), ...enTrop.slice(cote, cote + 1)]));
    return { places: places.map((p) => h.melanger(p)), depart };
  }

  /** L'un tient la planche, l'autre visse, puis on échange. */
  function visser(h, niveau) {
    const premier = h.entier(2);
    const nb = niveau === 3 ? 4 : 2;
    const tours = [5, 7, 5][niveau - 1];
    return { manches: Array.from({ length: nb }, (_, i) => ({ visseur: (premier + i) % 2, tours, germe: h.entre(0, 6.28) })) };
  }

  /**
   * On traverse l'appartement en portant le meuble. Les distances se comptent en demi-planches :
   * la planche va de -1 (bout gauche) à 1 (bout droit). `guetteur` est le côté par où arrivent les obstacles :
   * lui seul les voit venir, `preavis` secondes à l'avance.
   * `haut` : au sol, la hauteur à dépasser ; au plafond, la hauteur à ne pas dépasser (0 en bas, 1 en haut).
   */
  function porter(h, niveau) {
    const vitesse = [0.55, 0.6, 0.65, 0.7, 0.75][niveau - 1];
    const obstacles = [];
    let x = vitesse * 3;
    let type = h.parmi(['sol', 'plafond']);
    for (let i = 0; i < niveau + 3; i++) {
      const suivant = i > 0 && h.flottant() < 0.6 ? { sol: 'plafond', plafond: 'sol' }[type] : type;
      const larg = suivant === 'sol' ? h.entre(0.24, 0.4) : 0.2;
      // Quand il faut changer de hauteur, l'obstacle d'avant a quitté la planche depuis plus d'une seconde.
      if (i > 0) x += (obstacles.at(-1).larg + larg) / 2 + (suivant === type ? h.entre(0.85, 1.3) : 2 + vitesse * h.entre(1.3, 1.9));
      const quoi = suivant === 'sol' ? h.parmi(['carton', 'pile', 'chien']) : h.parmi(['ampoule', 'linge']);
      obstacles.push({ type: suivant, quoi, x, larg, haut: suivant === 'sol' ? h.entre(0.5, 0.68) : h.entre(0.3, 0.45) });
      type = suivant;
    }
    return { vitesse, obstacles, longueur: x + 2.4, charge: niveau - 1, guetteur: niveau % 2, preavis: [2.6, 2.4, 2.2, 2, 1.8][niveau - 1] };
  }

  const QUESTIONS_PAR_COLIS = 9;
  const DERNIERE_QUESTION = 8; // celle du lit, à laquelle on ne peut pas se tromper
  const LIT = 4;

  function questions(h, niveau) {
    const toutes = Array.from({ length: QUESTIONS_PAR_COLIS }, (_, i) => i);
    if (niveau - 1 !== LIT) return { questions: h.melanger(toutes).slice(0, 3) };
    return { questions: [...h.melanger(toutes.filter((q) => q !== DERNIERE_QUESTION)).slice(0, 2), DERNIERE_QUESTION] };
  }

  const NB_COLORIS = 7;
  const coloris = (h) => ({ choix: h.melanger(Array.from({ length: NB_COLORIS }, (_, i) => i)).slice(0, 4) });

  const PREPARER = { pieces, sachet, fils, passer, visser, porter, questions, coloris, drap: () => ({}) };

  function epreuve(type, niveau, graine) {
    return { type, niveau, ...PREPARER[type](hasard(graine), niveau) };
  }

  /* ---------- Les fautes ---------- */

  const MAX_FAUTES = 2;

  const COMPTER = {
    pieces: ({ cotes }, cote, reponse) => cotes[cote].bons.filter((b, i) => reponse[i] !== b).length,
    sachet({ cotes }, cote, reponse) {
      const ecarts = Object.fromEntries(cotes[cote].liste);
      for (const sorte of reponse) ecarts[sorte] = (ecarts[sorte] || 0) - 1;
      return Object.values(ecarts).reduce((n, e) => n + Math.abs(e), 0);
    },
    fils: ({ cotes }, cote, reponse) => cotes[cote].plan.filter((b, i) => reponse[i] !== b).length,
    passer: ({ places }, cote, reponse) => places[cote].filter((outil) => !reponse.includes(outil)).length,
  };

  /** Combien de fautes dans ce que ce côté a monté. Deux au plus : on ne s'acharne pas. */
  const juger = (ep, cote, reponse) => Math.min(MAX_FAUTES, COMPTER[ep.type](ep, cote, reponse));

  /** Chacun répond « moi » (m) ou « toi » (t) : on est d'accord si on désigne la même personne. */
  const accord = (a, b) => (a === 'm' && b === 't') || (a === 't' && b === 'm');

  /** Vrai pour la question où toutes les réponses se valent. */
  const sansErreur = (colis, question) => colis === LIT && question === DERNIERE_QUESTION;

  function accords(a, b, { colis = -1, questions: posees = [] } = {}) {
    return [...a.votes].filter((v, i) => b.votes[i] && (accord(v, b.votes[i]) || sansErreur(colis, posees[i]))).length;
  }

  /** Il en reste toujours une. Chaque faute en ajoute une, chaque accord en retrouve une. */
  function visRestantes(a, b, contexte) {
    const fautes = [...a.fautes, ...b.fautes].reduce((n, f) => n + (f || 0), 0);
    return Math.max(1, 1 + fautes - accords(a, b, contexte));
  }

  const solidite = (vis) => (vis <= 2 ? 'solide' : vis <= 4 ? 'bancal' : 'ecroule');

  /* ---------- Un meuble fini ---------- */

  const NB_COLIS = 5;
  const borner = (v, min, max, defaut) => (Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : defaut);

  /** Deux pieds de quatre étages chacun, ou rien. */
  function lirePieces(brut) {
    const bon = Array.isArray(brut) && brut.length === 2
      && brut.every((p) => Array.isArray(p) && p.length === ETAGES && p.every((v) => Number.isInteger(v) && v >= 0 && v < NB_FORMES));
    return bon ? brut.map((p) => [...p]) : [];
  }

  /** Ce qu'on retient d'un meuble pour le redessiner : [gauche, droite] pour tout ce qui a deux moitiés. */
  function resultat(partie, [gauche, droite], { quand = 0, ...contexte } = {}) {
    return {
      vis: visRestantes(gauche, droite, { colis: partie.colis, ...contexte }),
      coloris: [gauche.coloris, droite.coloris],
      pieces: [gauche.pieces, droite.pieces],
      lampes: [gauche.lampes, droite.lampes],
      temps: Math.round(Math.max(gauche.temps, droite.temps)),
      quand,
    };
  }

  function lireResultat(brut) {
    if (!brut || !Number.isInteger(brut.vis) || brut.vis < 1) return null;
    const deux = (v, lire) => [0, 1].map((i) => lire(Array.isArray(v) ? v[i] : null));
    return {
      vis: Math.min(99, brut.vis),
      coloris: deux(brut.coloris, (c) => borner(c, 0, NB_COLORIS - 1, 0)),
      pieces: deux(brut.pieces, lirePieces),
      lampes: deux(brut.lampes, (v) => (Array.isArray(v) ? v.slice(0, 6).map((x) => borner(x, 0, 1, 0)) : [])),
      temps: borner(brut.temps, 0, 36000, 0),
      quand: Number.isFinite(brut.quand) ? Math.min(1e14, Math.max(0, brut.quand)) : 0,
    };
  }

  /** L'appartement : le dernier résultat de chacun des cinq meubles, ou null s'il est encore dans son carton. */
  const lireNid = (brut) => Array.from({ length: NB_COLIS }, (_, i) => lireResultat(Array.isArray(brut) ? brut[i] : null));

  /** De deux appartements, garde pour chaque meuble le montage le plus récent. */
  const fusionnerNids = (a, b) => a.map((ici, i) => ((b[i]?.quand ?? -1) > (ici?.quand ?? -1) ? b[i] : ici));

  /* ---------- Avancer à deux ---------- */

  // Le rang d'un joueur monte de deux par étape : une fois quand il est prêt, une fois quand il a fini.
  function ouEnEstOn(rangA, rangB) {
    const commun = Math.min(rangA, rangB);
    return { etape: Math.floor(commun / 2), phase: commun % 2 ? 'pendant' : 'avant' };
  }

  /** Le rang de quelqu'un qui revient en cours de route : au début de l'étape où en est l'autre. */
  const rangDeReprise = (rang) => rang - (rang % 2);

  racine.Regles = {
    hasard, graineDe, numero, lireNumero, recette, colle, epreuve, juger, accord, accords, sansErreur, visRestantes, solidite,
    resultat, lireResultat, lirePieces, lireNid, fusionnerNids, ouEnEstOn, rangDeReprise, familleDe, NB_COLIS, NB_FORMES, OUTILS, SORTES: Object.keys(SORTES), QUESTIONS_PAR_COLIS, DERNIERE_QUESTION, NB_COLORIS,
  };
})(globalThis);
