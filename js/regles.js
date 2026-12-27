/*
 * Les règles du jeu, sans aucun affichage : tout ce fichier tourne aussi dans Node,
 * c'est lui que vérifient les tests.
 *
 * Le monde a toujours la même surface, quelle que soit la forme de l'écran ;
 * toutes les distances sont donc données dans cette unité, jamais en pixels.
 */
(function (racine) {
  'use strict';

  const AIRE = 330000;
  const PAS = 1 / 120;          // la physique avance toujours par pas fixes
  const LONGUEUR = 300;         // longueur du fil, d'un bec à l'autre
  const NOEUDS = 30;
  const MARGE = 24;             // les grues restent à cette distance des bords

  const VITESSE_CLAVIER = 400;
  const RAIDEUR = 190;          // rappel de la grue vers l'endroit visé par le doigt
  const FREIN = 27;
  const LAISSE = 110;           // l'endroit visé ne s'éloigne jamais plus que ça de la grue
  const LAISSE_TENDUE = 45;     // … et encore moins quand le fil la retient

  const PESANTEUR_FIL = 620;
  const AMORTI_FIL = 0.985;
  const TOURS_FIL = 40;

  const RAYON_PRISE = 15;       // distance à laquelle le fil attrape une petite grue
  const PAUSE_SERIE = 1.2;      // au-delà, deux prises ne font plus partie de la même série
  const FOULE = 12;             // jamais plus de petites grues que ça en l'air

  const RAYON_GRUE = 18;
  const RAYON_GOUTTE = 7;
  const TOUCHE = 58;            // deux grues à cette distance se touchent du bec
  const ABRI = 2.2;             // secondes de répit après s'être rejoints
  const AGILITE_TREMPEE = 0.3;  // le papier mouillé ne garde qu'un tiers de sa vivacité
  const CHUTE_TREMPEE = 80;

  const BOBINES = 3;
  const RAYON_CISEAUX = 17;
  const POINTE = 16;            // distance entre le pivot des ciseaux et l'endroit où ils coupent
  const VIRAGE = 2.4;           // radians par seconde
  const DELAI_NOEUD = 0.35;     // le temps de voir la coupure avant de pouvoir renouer

  const CALME = 2;              // secondes sans danger au début d'un motif
  const RAFALE = 3;             // durée d'une rafale, puis répit
  const REPIT = 3.4;

  // Les six motifs d'une nuit : 20 + 25 + 30 + 35 + 40 + 50 = 200 petites grues, mille en cinq nuits.
  // `pluie` : gouttes par seconde sur un téléphone couché. `ciseaux` : secondes entre deux paires.
  const MOTIFS = [
    { cible: 20, vitesse: 58, cadence: 3.4, volees: ['ligne', 'eparses', 'pointe'] },
    { cible: 25, vitesse: 62, cadence: 3.2, volees: ['pointe', 'ligne', 'colonne'], pluie: 1.6 },
    { cible: 30, vitesse: 64, cadence: 3.0, volees: ['ronde', 'pointe', 'ligne', 'colonne'], ciseaux: 6.5, paires: 1 },
    { cible: 35, vitesse: 68, cadence: 2.8, volees: ['pointe', 'ronde', 'colonne', 'ligne'], pluie: 1, vent: true },
    { cible: 40, vitesse: 72, cadence: 2.8, volees: ['colonne', 'ronde', 'pointe', 'ligne'], pluie: 1.8, ciseaux: 6.5, paires: 1 },
    { cible: 50, vitesse: 76, cadence: 2.6, volees: ['ronde', 'pointe', 'colonne', 'ligne', 'eparses'], pluie: 1.5, ciseaux: 5.5, paires: 2, vent: true },
  ];

  function dimensionsMonde(largeurPx, hauteurPx) {
    const echelle = Math.sqrt((largeurPx * hauteurPx) / AIRE);
    return { largeur: largeurPx / echelle, hauteur: hauteurPx / echelle, echelle };
  }

  /** Chaque nuit ajoute un dixième de vitesse, jusqu'à la septième. */
  function reglages(motif, nuit) {
    const base = MOTIFS[motif];
    const allure = 1 + 0.1 * (Math.min(nuit, 7) - 1);
    return {
      pluie: 0, ciseaux: 0, paires: 0, vent: false,
      ...base,
      allure,
      vitesse: base.vitesse * allure,
      cadence: base.cadence / allure,
    };
  }

  const borner = (v, min, max) => Math.max(min, Math.min(max, v));

  /** Hasard rejouable : la même graine donne toujours la même partie. */
  function creerHasard(graine) {
    let a = graine >>> 0;
    const suivant = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      entre: (min, max) => min + (max - min) * suivant(),
      parmi: (liste) => liste[Math.floor(suivant() * liste.length)],
      pileOuFace: () => (suivant() < 0.5 ? -1 : 1),
    };
  }

  /* ---------- Les grues ---------- */

  function creerGrue(x, y, sens) {
    return { x, y, vx: 0, vy: 0, but: { x, y }, sens, tourne: sens, clavier: false, trempee: false, abri: 0 };
  }

  /** Le bout du bec, là où le fil est noué. `tourne` passe de 1 à -1 quand la grue se retourne. */
  function bec(grue) {
    return { x: grue.x + 29 * grue.tourne, y: grue.y - 9 };
  }

  function dansLeCadre(partie, point) {
    point.x = borner(point.x, MARGE, partie.largeur - MARGE);
    point.y = borner(point.y, MARGE, partie.hauteur - MARGE);
  }

  const agilite = (grue) => (grue.trempee ? AGILITE_TREMPEE : 1);

  function avancerGrue(partie, grue, commande) {
    const direction = commande.direction;
    grue.abri = Math.max(0, grue.abri - PAS);
    if (grue.trempee) grue.but.y += CHUTE_TREMPEE * PAS;
    if (direction && (direction.x || direction.y)) {
      const allure = (VITESSE_CLAVIER * agilite(grue)) / Math.max(1, Math.hypot(direction.x, direction.y));
      grue.but.x += direction.x * allure * PAS;
      grue.but.y += direction.y * allure * PAS;
      grue.clavier = true;
    } else if (grue.clavier) {
      grue.but.x = grue.x + grue.vx * 0.04;
      grue.but.y = grue.y + grue.vy * 0.04;
      grue.clavier = false;
    }
    retenirLeBut(partie, grue, LAISSE);

    // Le vent écarte la grue de l'endroit visé, sans jamais l'emporter plus loin.
    grue.vx += ((grue.but.x + partie.vent * 50 - grue.x) * RAIDEUR - grue.vx * FREIN) * PAS;
    grue.vy += ((grue.but.y - grue.y) * RAIDEUR - grue.vy * FREIN) * PAS;
    grue.x += grue.vx * PAS;
    grue.y += grue.vy * PAS;
    dansLeCadre(partie, grue);
  }

  function retenirLeBut(partie, grue, laisse) {
    const dx = grue.but.x - grue.x;
    const dy = grue.but.y - grue.y;
    const d = Math.hypot(dx, dy);
    if (d > laisse) {
      grue.but.x = grue.x + (dx / d) * laisse;
      grue.but.y = grue.y + (dy / d) * laisse;
    }
    dansLeCadre(partie, grue.but);
  }

  /** Déplace une grue de force : ce que visait le doigt se déplace avec elle. */
  function entrainer(partie, grue, dx, dy) {
    grue.x += dx; grue.y += dy;
    grue.but.x += dx; grue.but.y += dy;
    dansLeCadre(partie, grue);
    retenirLeBut(partie, grue, LAISSE_TENDUE);
  }

  /** Les deux grues se regardent toujours ; en se croisant, elles se retournent. */
  function orienterLesGrues([gauche, droite]) {
    const ecart = droite.x - gauche.x;
    if (Math.abs(ecart) > 14) {
      gauche.sens = Math.sign(ecart);
      droite.sens = -gauche.sens;
    }
    for (const g of [gauche, droite]) g.tourne += (g.sens - g.tourne) * (1 - Math.exp(-14 * PAS));
  }

  /** Le fil ne s'étire pas : au bout de sa longueur, chacun retient l'autre. */
  function retenirParLeFil(partie) {
    if (partie.fil.coupe !== null) return;
    const [g, d] = partie.grues;
    for (let tour = 0; tour < 2; tour++) {
      const a = bec(g);
      const b = bec(d);
      const ecart = Math.hypot(b.x - a.x, b.y - a.y);
      if (ecart <= LONGUEUR) return;
      const ux = (b.x - a.x) / ecart;
      const uy = (b.y - a.y) / ecart;
      const trop = (ecart - LONGUEUR) / 2;
      entrainer(partie, g, ux * trop, uy * trop);
      entrainer(partie, d, -ux * trop, -uy * trop);
      const fuite = (d.vx - g.vx) * ux + (d.vy - g.vy) * uy;
      if (fuite > 0) {
        g.vx += ux * fuite / 2; g.vy += uy * fuite / 2;
        d.vx -= ux * fuite / 2; d.vy -= uy * fuite / 2;
      }
    }
  }

  /* ---------- Le fil ---------- */

  function creerFil(a, b) {
    const noeuds = [];
    for (let i = 0; i < NOEUDS; i++) {
      const t = i / (NOEUDS - 1);
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t + Math.sin(t * Math.PI) * 40;
      noeuds.push({ x, y, px: x, py: y });
    }
    // `coupe` : numéro du brin sectionné, ou null. `reprises` : les brins renoués, pour y dessiner un nœud.
    return { noeuds, coupe: null, coupeA: 0, abri: 0, reprises: [] };
  }

  /** Donne au fil la forme d'une ligne quelconque tendue entre les deux becs, sans élan. */
  function poserLeFil(partie, ligne) {
    const n = partie.fil.noeuds;
    n.forEach((noeud, i) => {
      const place = (i / (n.length - 1)) * (ligne.length - 1);
      const k = Math.min(ligne.length - 2, Math.floor(place));
      const t = place - k;
      noeud.x = ligne[k].x + (ligne[k + 1].x - ligne[k].x) * t;
      noeud.y = ligne[k].y + (ligne[k + 1].y - ligne[k].y) * t;
      noeud.px = noeud.x;
      noeud.py = noeud.y;
    });
  }

  function avancerFil(partie) {
    const { noeuds: n, coupe } = partie.fil;
    const dernier = n.length - 1;
    partie.fil.abri = Math.max(0, partie.fil.abri - PAS);
    for (let i = 1; i < dernier; i++) {
      const p = n[i];
      const vx = (p.x - p.px) * AMORTI_FIL;
      const vy = (p.y - p.py) * AMORTI_FIL;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + partie.vent * 900 * PAS * PAS;
      p.y += vy + PESANTEUR_FIL * PAS * PAS;
    }
    Object.assign(n[0], bec(partie.grues[0]));
    Object.assign(n[dernier], bec(partie.grues[1]));

    const repos = LONGUEUR / dernier;
    for (let tour = 0; tour < TOURS_FIL; tour++) {
      for (let k = 0; k < dernier; k++) {
        // Un tour sur deux dans l'autre sens, sinon le fil penche d'un côté.
        const i = tour % 2 ? dernier - 1 - k : k;
        if (i === coupe) continue;
        const a = n[i];
        const b = n[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const ecart = (d - repos) / d;
        const poidsA = i === 0 ? 0 : i + 1 === dernier ? 1 : 0.5;
        const poidsB = i + 1 === dernier ? 0 : i === 0 ? 1 : 0.5;
        a.x += dx * ecart * poidsA; a.y += dy * ecart * poidsA;
        b.x -= dx * ecart * poidsB; b.y -= dy * ecart * poidsB;
      }
    }
  }

  /**
   * Le point du fil le plus proche : sa distance et sa place, de 0 (bec gauche) à 1 (bec droit).
   * Coupé, le fil n'est plus à portée de rien.
   */
  function auPlusPresDuFil(partie, x, y) {
    const n = partie.fil.noeuds;
    let proche = { distance: Infinity, t: 0 };
    if (partie.fil.coupe !== null) return proche;
    for (let i = 0; i < n.length - 1; i++) {
      const a = n[i];
      const dx = n[i + 1].x - a.x;
      const dy = n[i + 1].y - a.y;
      const k = borner(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const distance = Math.hypot(a.x + dx * k - x, a.y + dy * k - y);
      if (distance < proche.distance) proche = { distance, t: (i + k) / (n.length - 1) };
    }
    return proche;
  }

  /* ---------- Les petites grues ---------- */

  /** Une petite grue suit sa route (vx, vy), en flottant un peu ou en tournant dans une ronde. */
  function ajouterVolante(partie, { x, y, vx, vy, flotte = 0, phase = 0, rayon = 0, rotation = 0 }) {
    const volante = { id: partie.prochainId++, x, y, vx, vy, route: { x, y }, age: 0, flotte, phase, rayon, rotation };
    situerVolante(volante);
    partie.volantes.push(volante);
  }

  function situerVolante(v) {
    v.x = v.route.x + v.rayon * Math.cos(v.phase + v.rotation * v.age);
    v.y = v.route.y + v.rayon * Math.sin(v.phase + v.rotation * v.age) + v.flotte * Math.sin(v.phase + v.age * 2.4);
  }

  /** Les volées : chacune appelle une façon différente de tenir le fil. */
  const VOLEES = {
    // Une pointe de cinq, comme les vraies grues en migration.
    pointe(partie, vitesse, cote) {
      const { hasard, hauteur } = partie;
      const y = hasard.entre(95, hauteur - 95);
      for (let i = -2; i <= 2; i++) {
        const x = depuisLeBord(partie, cote, Math.abs(i) * 27);
        ajouterVolante(partie, { x, y: y + i * 24, vx: -cote * vitesse, vy: 0, flotte: 5, phase: i });
      }
    },
    // Une rangée qui descend comme des feuilles : il faut un fil à plat.
    ligne(partie, vitesse) {
      const { hasard, largeur } = partie;
      const x = hasard.entre(50, largeur - 50 - 4 * 36);
      for (let i = 0; i < 5; i++) {
        ajouterVolante(partie, { x: x + i * 36, y: -16 - (i % 2) * 10, vx: 0, vy: vitesse * 0.7, flotte: 6, phase: i * 1.3 });
      }
    },
    // Une colonne qui traverse : il faut un fil debout.
    colonne(partie, vitesse, cote) {
      const { hasard, hauteur } = partie;
      const y = hasard.entre(55, hauteur - 55 - 3 * 36);
      for (let i = 0; i < 4; i++) {
        ajouterVolante(partie, { x: depuisLeBord(partie, cote, (i % 2) * 10), y: y + i * 36, vx: -cote * vitesse, vy: 0, flotte: 6, phase: i });
      }
    },
    // Une ronde de six autour de rien.
    ronde(partie, vitesse, cote) {
      const { hasard, hauteur } = partie;
      const y = hasard.entre(95, hauteur - 95);
      const rotation = hasard.pileOuFace() * 0.9;
      for (let i = 0; i < 6; i++) {
        ajouterVolante(partie, { x: depuisLeBord(partie, cote, 44), y, vx: -cote * vitesse * 0.8, vy: 0, rayon: 44, rotation, phase: (i * Math.PI) / 3 });
      }
    },
    // Trois étourdies, chacune de son côté.
    eparses(partie, vitesse) {
      const { hasard, hauteur } = partie;
      for (let i = 0; i < 3; i++) {
        const cote = hasard.pileOuFace();
        ajouterVolante(partie, { x: depuisLeBord(partie, cote, i * 40), y: hasard.entre(70, hauteur - 70), vx: -cote * vitesse, vy: 0, flotte: 20, phase: hasard.entre(0, 6) });
      }
    },
  };

  /** Une abscisse juste hors de l'écran, à gauche (-1) ou à droite (1). */
  function depuisLeBord(partie, cote, recul) {
    return cote < 0 ? -16 - recul : partie.largeur + 16 + recul;
  }

  function lancerLesVolees(partie) {
    const videOuPresque = partie.volantes.length === 0;
    if (!videOuPresque && (partie.temps < partie.prochaineVolee || partie.volantes.length >= FOULE)) return;
    const { hasard, reglage } = partie;
    VOLEES[hasard.parmi(reglage.volees)](partie, reglage.vitesse, hasard.pileOuFace());
    partie.prochaineVolee = partie.temps + reglage.cadence * hasard.entre(0.85, 1.15);
  }

  function avancerVolantes(partie) {
    for (const v of partie.volantes) {
      v.age += PAS;
      v.route.x += (v.vx + partie.vent * 70) * PAS;
      v.route.y += v.vy * PAS;
      situerVolante(v);
    }
    partie.volantes = partie.volantes.filter(({ route, vx, vy }) => !(
      (vx < 0 && route.x < -80) || (vx > 0 && route.x > partie.largeur + 80) || (vy > 0 && route.y > partie.hauteur + 40)
    ));
  }

  function attraper(partie) {
    for (const volante of [...partie.volantes]) {
      const { distance, t } = auPlusPresDuFil(partie, volante.x, volante.y);
      if (distance > RAYON_PRISE) continue;
      partie.volantes.splice(partie.volantes.indexOf(volante), 1);
      partie.serie = partie.temps - partie.dernierePrise < PAUSE_SERIE ? partie.serie + 1 : 1;
      partie.dernierePrise = partie.temps;
      partie.prises.push({ id: volante.id, t });
      partie.evenements.push({ type: 'prise', x: volante.x, y: volante.y, t, serie: partie.serie, rang: partie.prises.length });
      if (partie.prises.length === partie.reglage.cible) {
        partie.etat = 'gagnee';
        partie.evenements.push({ type: 'motif' });
        return;
      }
    }
  }

  /* ---------- Le vent ---------- */

  /** Une rafale, un répit, puis une rafale dans l'autre sens. `partie.vent` va de -1 à 1. */
  function souffler(partie) {
    if (!partie.reglage.vent) return;
    const cycle = Math.floor(partie.temps / (REPIT + RAFALE));
    const depuis = partie.temps - cycle * (REPIT + RAFALE) - REPIT;
    const sens = cycle % 2 ? -1 : 1;
    if (depuis <= 0) {
      partie.vent = 0;
      return;
    }
    if (partie.vent === 0) partie.evenements.push({ type: 'vent', sens });
    partie.vent = sens * Math.sin((Math.PI * depuis) / RAFALE) ** 2 || sens * 1e-9;
  }

  /* ---------- La pluie ---------- */

  function pleuvoir(partie) {
    const { reglage, hasard, largeur, grues } = partie;
    if (!reglage.pluie || partie.temps < partie.prochaineGoutte) return;
    // Une goutte sur trois tombe au-dessus d'une grue : rester immobile finit toujours par mouiller.
    const x = hasard.entre(0, 1) < 0.35 ? hasard.parmi(grues).x + hasard.entre(-30, 30) : hasard.entre(12, largeur - 12);
    ajouterGoutte(partie, { x, y: -12, vx: 0, vy: hasard.entre(120, 155) * reglage.allure });
    partie.prochaineGoutte = partie.temps + hasard.entre(0.5, 1.5) / (reglage.pluie * reglage.allure * (largeur / 844));
  }

  function ajouterGoutte(partie, { x, y, vx, vy }) {
    partie.gouttes.push({ id: partie.prochainId++, x, y, vx, vy });
  }

  /** Le fil essuie les gouttes ; celles qui passent trempent le papier. */
  function avancerPluie(partie) {
    partie.gouttes = partie.gouttes.filter((goutte) => {
      goutte.x += (goutte.vx + partie.vent * 110) * PAS;
      goutte.y += goutte.vy * PAS;
      if (goutte.y > partie.hauteur + 20) return false;
      if (partie.etat !== 'jeu') return true;

      if (auPlusPresDuFil(partie, goutte.x, goutte.y).distance < RAYON_GOUTTE + 2) {
        partie.evenements.push({ type: 'essuie', x: goutte.x, y: goutte.y });
        return false;
      }
      const qui = partie.grues.findIndex((g) => Math.hypot(g.x - goutte.x, g.y - goutte.y) < RAYON_GRUE + RAYON_GOUTTE);
      if (qui < 0) return true;
      const grue = partie.grues[qui];
      if (grue.trempee || grue.abri > 0) {
        partie.evenements.push({ type: 'essuie', x: goutte.x, y: goutte.y });
      } else {
        grue.trempee = true;
        partie.evenements.push({ type: 'trempe', qui, x: grue.x, y: grue.y });
      }
      return false;
    });
  }

  /* ---------- Les ciseaux ---------- */

  function lancerDesCiseaux(partie) {
    const { reglage, hasard, largeur, hauteur, fil, ciseaux } = partie;
    if (!reglage.ciseaux || partie.temps < partie.prochainsCiseaux || fil.coupe !== null) return;
    if (ciseaux.filter((c) => c.etat === 'approche').length >= reglage.paires) return;
    // Ils entrent par le bord le plus éloigné du fil parmi quelques-uns tirés au sort.
    const milieu = fil.noeuds[Math.floor(fil.noeuds.length / 2)];
    const entrees = Array.from({ length: 5 }, () => {
      const surLeCote = hasard.entre(0, 1) < hauteur / (largeur + hauteur);
      return surLeCote
        ? { x: hasard.pileOuFace() < 0 ? -30 : largeur + 30, y: hasard.entre(40, hauteur - 40) }
        : { x: hasard.entre(40, largeur - 40), y: hasard.pileOuFace() < 0 ? -30 : hauteur + 30 };
    });
    const loin = (p) => Math.hypot(p.x - milieu.x, p.y - milieu.y);
    const entree = entrees.reduce((a, b) => (loin(b) > loin(a) ? b : a));
    ajouterCiseaux(partie, { ...entree, vitesse: 82 * reglage.allure, vise: hasard.entre(0.3, 0.7) });
    partie.evenements.push({ type: 'ciseaux', ...entree });
    partie.prochainsCiseaux = partie.temps + (reglage.ciseaux / reglage.allure) * hasard.entre(0.85, 1.2);
  }

  /** Des ciseaux visent un endroit du fil : 0,5 pour le milieu. */
  function ajouterCiseaux(partie, { x, y, vitesse, vise = 0.5 }) {
    const paire = { id: partie.prochainId++, x, y, vitesse, vise, etat: 'approche', cap: 0, vx: 0, vy: 0, tour: 0, age: 0 };
    paire.cap = capVersLeFil(partie, paire);
    partie.ciseaux.push(paire);
  }

  function capVersLeFil(partie, paire) {
    const n = partie.fil.noeuds;
    const cible = n[Math.round(paire.vise * (n.length - 1))];
    return Math.atan2(cible.y - paire.y, cible.x - paire.x);
  }

  function avancerCiseaux(partie) {
    for (const paire of partie.ciseaux) {
      paire.age += PAS;
      if (paire.etat === 'approche') {
        if (partie.fil.coupe !== null || partie.etat !== 'jeu') {
          paire.etat = 'repart';
        } else {
          const ecart = capVersLeFil(partie, paire) - paire.cap;
          paire.cap += borner(Math.atan2(Math.sin(ecart), Math.cos(ecart)), -VIRAGE * PAS, VIRAGE * PAS);
        }
      }
      if (paire.etat !== 'assomme') {
        const allure = paire.vitesse * (paire.etat === 'repart' ? 1.6 : 1);
        paire.vx = Math.cos(paire.cap) * allure;
        paire.vy = Math.sin(paire.cap) * allure;
      }
      paire.x += paire.vx * PAS;
      paire.y += paire.vy * PAS;
      paire.cap += paire.tour * PAS;
      if (paire.etat === 'approche') rencontrerCiseaux(partie, paire);
    }
    partie.ciseaux = partie.ciseaux.filter((c) => c.etat === 'approche'
      || (c.x > -60 && c.x < partie.largeur + 60 && c.y > -60 && c.y < partie.hauteur + 60));
  }

  function rencontrerCiseaux(partie, paire) {
    const qui = partie.grues.findIndex((g) => Math.hypot(g.x - paire.x, g.y - paire.y) < RAYON_GRUE + RAYON_CISEAUX);
    if (qui >= 0) {
      const grue = partie.grues[qui];
      const angle = Math.atan2(paire.y - grue.y, paire.x - grue.x);
      paire.etat = 'assomme';
      paire.vx = Math.cos(angle) * 420 + grue.vx * 0.4;
      paire.vy = Math.sin(angle) * 420 + grue.vy * 0.4;
      paire.tour = 14 * (Math.cos(angle) < 0 ? -1 : 1);
      partie.evenements.push({ type: 'chasse', qui, x: paire.x, y: paire.y });
      return;
    }
    if (partie.fil.abri > 0) return;
    const x = paire.x + Math.cos(paire.cap) * POINTE;
    const y = paire.y + Math.sin(paire.cap) * POINTE;
    const { distance, t } = auPlusPresDuFil(partie, x, y);
    if (distance < 7) {
      paire.etat = 'repart';
      couperLeFil(partie, t, x, y);
    }
  }

  function couperLeFil(partie, t, x, y) {
    const { fil } = partie;
    fil.coupe = borner(Math.floor(t * (fil.noeuds.length - 1)), 2, fil.noeuds.length - 4);
    fil.coupeA = partie.temps;
    partie.evenements.push({ type: 'coupe', x, y });
    if (partie.bobines === 0) {
      partie.etat = 'perdue';
      partie.evenements.push({ type: 'perdu' });
    } else {
      partie.bobines--;
    }
  }

  /* ---------- Se rejoindre ---------- */

  /** Le seul remède du jeu : se toucher. Ça sèche le papier et ça renoue le fil. */
  function seRejoindre(partie) {
    const { grues: [g, d], fil } = partie;
    const ecart = Math.hypot(d.x - g.x, d.y - g.y);
    if (ecart > TOUCHE) {
      if (ecart > TOUCHE + 14) partie.ensemble = false;
      return;
    }
    const lieu = { x: (g.x + d.x) / 2, y: (g.y + d.y) / 2 };
    if (!partie.ensemble) {
      partie.ensemble = true;
      partie.evenements.push({ type: 'rencontre', ...lieu });
    }
    if (fil.coupe !== null && partie.temps - fil.coupeA > DELAI_NOEUD) {
      fil.reprises.push(fil.coupe);
      fil.coupe = null;
      fil.abri = ABRI;
      partie.evenements.push({ type: 'renoue', ...lieu });
    }
    if (g.trempee || d.trempee) {
      for (const grue of partie.grues) {
        grue.trempee = false;
        grue.abri = ABRI;
      }
      partie.evenements.push({ type: 'seche', ...lieu });
    }
  }

  /* ---------- La partie ---------- */

  function creerPartie({ largeur, hauteur, motif = 0, nuit = 1, graine = 1 }) {
    const grues = [
      creerGrue(largeur / 2 - 105, hauteur * 0.5, 1),
      creerGrue(largeur / 2 + 105, hauteur * 0.5, -1),
    ];
    return {
      largeur, hauteur, motif, nuit,
      reglage: reglages(motif, nuit),
      hasard: creerHasard(graine),
      temps: 0, reste: 0, etat: 'jeu', apparitions: true,
      grues,
      fil: creerFil(bec(grues[0]), bec(grues[1])),
      volantes: [], prochaineVolee: 0, prochainId: 1,
      prises: [], serie: 0, dernierePrise: -Infinity,
      gouttes: [], prochaineGoutte: CALME,
      ciseaux: [], prochainsCiseaux: CALME + 0.5,
      vent: 0, bobines: BOBINES, ensemble: false,
      evenements: [],
    };
  }

  function pas(partie, commandes) {
    partie.temps += PAS;
    souffler(partie);
    if (partie.etat === 'jeu' && partie.apparitions) {
      lancerLesVolees(partie);
      pleuvoir(partie);
      lancerDesCiseaux(partie);
    }
    partie.grues.forEach((grue, qui) => avancerGrue(partie, grue, commandes[qui]));
    orienterLesGrues(partie.grues);
    retenirParLeFil(partie);
    avancerFil(partie);
    avancerVolantes(partie);
    avancerPluie(partie);
    avancerCiseaux(partie);
    if (partie.etat !== 'jeu') return;
    seRejoindre(partie);
    attraper(partie);
  }

  /**
   * Avance la partie de `dt` secondes et rend ce qui s'est passé.
   * `commandes` : une par grue, { glisse: {x, y} } pour un doigt, { direction: {x, y} } pour un clavier.
   */
  function avancer(partie, commandes, dt) {
    partie.evenements = [];
    commandes.forEach((commande, qui) => {
      if (!commande.glisse) return;
      const grue = partie.grues[qui];
      grue.but.x += commande.glisse.x * agilite(grue);
      grue.but.y += commande.glisse.y * agilite(grue);
      retenirLeBut(partie, grue, LAISSE);
    });
    partie.reste += Math.min(dt, 0.05);
    while (partie.reste >= PAS) {
      partie.reste -= PAS;
      pas(partie, commandes);
    }
    return partie.evenements;
  }

  /** L'écran a changé de forme (téléphone tourné) : chacun garde sa place, en proportion. */
  function redimensionner(partie, largeur, hauteur) {
    const kx = largeur / partie.largeur;
    const ky = hauteur / partie.hauteur;
    const deplacer = (p) => { p.x *= kx; p.y *= ky; };
    partie.largeur = largeur;
    partie.hauteur = hauteur;
    for (const grue of partie.grues) { deplacer(grue); deplacer(grue.but); }
    for (const volante of partie.volantes) { deplacer(volante.route); situerVolante(volante); }
    [...partie.gouttes, ...partie.ciseaux].forEach(deplacer);
    retenirParLeFil(partie);
    partie.fil.noeuds = creerFil(bec(partie.grues[0]), bec(partie.grues[1])).noeuds;
  }

  racine.Regles = { LONGUEUR, dimensionsMonde, bec, creerPartie, avancer, redimensionner, poserLeFil, ajouterVolante, ajouterGoutte, ajouterCiseaux };
})(globalThis);
