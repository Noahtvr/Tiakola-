/*
 * Les gestes à deux : ce qui se passe quand l'un tient et l'autre visse, quand on porte ensemble,
 * quand on se lance un outil. Uniquement des calculs, sans dessin ni réseau.
 */
(function (racine) {
  'use strict';

  const borner = (v, min, max) => Math.min(max, Math.max(min, v));

  /* ---------- Tenir et visser ---------- */

  const DROITE = 0.3;           // jusqu'où la planche peut pencher sans gêner la vis
  const PATIENCE = 1.3;         // tours donnés de travers avant que la vis ne ripe pour de bon
  const VITESSE_MAX = 2.6;      // tours par seconde
  const RIPES_MAX = 2;

  /** La planche que l'un tient. `doigt` et `devers` vont de -1 à 1 ; devers 0 = bien droite. */
  const planche = (germe) => ({ phase: germe, doigt: 0, devers: 0 });
  const estDroite = (devers) => Math.abs(devers) <= DROITE;

  /** Plus l'autre visse vite, plus la planche bouge : il faut suivre du doigt. `doigt` null = lâchée. */
  function tenir(p, { doigt, vitesse }, dt) {
    p.phase += (0.35 + 1.15 * vitesse) * dt;
    const pousse = 0.5 * Math.sin(p.phase) + 0.32 * Math.sin(1.7 * p.phase + 1.3);
    p.doigt = doigt === null ? Math.max(-1, p.doigt - 1.6 * dt) : p.doigt + (doigt - p.doigt) * Math.min(1, 14 * dt);
    p.devers = borner(p.doigt + pousse, -1, 1);
  }

  /** La vis que l'autre tourne. `faite` monte de 0 à 1. */
  const vis = (tours) => ({ tours, faite: 0, vitesse: 0, ripe: 0, fautes: 0 });

  /** `angle` : de combien le doigt vient de tourner, en radians, positif dans le sens des aiguilles. */
  function tourner(v, angle, devers, dt) {
    const evenements = [];
    const elan = borner(angle / (2 * Math.PI) / dt, 0, VITESSE_MAX);
    v.vitesse += (elan - v.vitesse) * Math.min(1, 9 * dt);
    if (v.vitesse < 0.02) v.vitesse = 0;
    if (v.faite >= 1) return evenements;
    if (estDroite(devers)) {
      v.faite = Math.min(1, v.faite + (v.vitesse * dt) / v.tours);
      v.ripe = Math.max(0, v.ripe - 0.25 * dt);
      if (v.faite >= 1) evenements.push('finie');
    } else if (v.vitesse > 0.2) {
      v.ripe += v.vitesse * dt;
      evenements.push('ripe');
      if (v.ripe > PATIENCE) {
        v.ripe = 0;
        if (v.fautes < RIPES_MAX) { v.fautes++; evenements.push('faute'); }
      }
    }
    return evenements;
  }

  /* ---------- Porter ---------- */

  const PENTE = 1.9;            // à quel point le vase accélère quand la planche penche
  const ADHERENCE = 0.075;      // en dessous de cette pente, le vase ne démarre pas
  const FROTTEMENT = 0.9;
  const MARGE = 0.035;          // on peut frôler un obstacle
  const FAUTES_PORTER = 3;

  /** La traversée, calculée par le téléphone de gauche. `objet` : où est le vase, de -1 à 1. */
  const traversee = ({ obstacles, vitesse, longueur, guetteur = 1 }) => ({
    obstacles, vitesse, longueur, guetteur, distance: 0, objet: 0, glisse: 0, absent: 0, touches: [], casses: 0, chocs: 0, fautes: 0, fini: false,
  });

  /** La hauteur de la planche à un endroit, de 0 (en bas) à 1 (en haut). */
  const hauteurEn = ([gauche, droite], x) => (gauche * (1 - x) + droite * (1 + x)) / 2;

  /** Où est un obstacle par rapport à la planche : il entre du côté du guetteur et sort de l'autre. */
  const position = (obstacle, distance, guetteur) => (1 + obstacle.x - distance) * (guetteur ? 1 : -1);

  /**
   * Ce que le guetteur doit crier : passer au-dessus (« sol ») ou en dessous (« plafond ») du prochain obstacle,
   * et de ceux du même genre qui le suivent de près. Null tant que rien n'est assez proche.
   */
  function consigne({ obstacles, vitesse, preavis }, distance) {
    const enVue = (o) => o && distance > o.x - o.larg / 2 - vitesse * preavis;
    const de = obstacles.findIndex((o) => distance < o.x + 2 + o.larg / 2);
    if (!enVue(obstacles[de])) return null;
    const { type } = obstacles[de];
    let a = de;
    while (enVue(obstacles[a + 1]) && obstacles[a + 1].type === type) a++;
    const hauteurs = obstacles.slice(de, a + 1).map((o) => o.haut);
    return { de, a, type, haut: type === 'sol' ? Math.max(...hauteurs) : Math.min(...hauteurs) };
  }

  function porter(e, mains, dt) {
    const evenements = [];
    if (e.fini) return evenements;
    e.distance += e.vitesse * dt;
    const faute = () => { e.fautes = Math.min(FAUTES_PORTER, e.fautes + 1); };

    e.obstacles.forEach((o, i) => {
      if (e.touches.includes(i)) return;
      const milieu = position(o, e.distance, e.guetteur);
      const [de, a] = [Math.max(-1, milieu - o.larg / 2), Math.min(1, milieu + o.larg / 2)];
      if (de >= a) return;
      const bouts = [hauteurEn(mains, de), hauteurEn(mains, a)];
      const heurte = o.type === 'sol' ? Math.min(...bouts) < o.haut - MARGE : Math.max(...bouts) > o.haut + MARGE;
      if (!heurte) return;
      e.touches.push(i);
      e.chocs++;
      faute();
      e.glisse += milieu > 0 ? -0.45 : 0.45;
      evenements.push({ type: 'choc', i });
    });

    if (e.absent > 0) {
      e.absent = Math.max(0, e.absent - dt);
      if (e.absent === 0) { e.objet = 0; e.glisse = 0; evenements.push({ type: 'revient' }); }
    } else {
      const pente = mains[0] - mains[1];
      if (Math.abs(e.glisse) < 0.03 && Math.abs(pente) < ADHERENCE) e.glisse = 0;
      else e.glisse = (e.glisse + PENTE * pente * dt) * Math.exp(-FROTTEMENT * dt);
      e.objet += e.glisse * dt;
      if (Math.abs(e.objet) > 1) {
        evenements.push({ type: 'tombe', cote: e.objet > 0 ? 1 : 0 });
        e.absent = 1.6;
        e.casses++;
        faute();
      }
    }

    if (e.distance >= e.longueur) { e.fini = true; evenements.push({ type: 'arrive' }); }
    return evenements;
  }

  /** La hauteur d'une main qui suit le doigt ; `cible` null : on a lâché, ça retombe. */
  function main(h, cible, dt) {
    if (cible === null) return Math.max(0, h - 0.55 * dt);
    return h + borner(cible - h, -1.7 * dt, 1.7 * dt);
  }

  /* ---------- Se passer les outils ---------- */

  const tousLesOutils = (depart) => [...depart[0], ...depart[1]];

  /** Les outils qui sont de ce côté, d'après le départ et tout ce qu'on s'est envoyé depuis. */
  function outilsChez(cote, depart, envois) {
    return tousLesOutils(depart).filter((outil, i) => {
      const passages = (envois[0][i]?.[0] || 0) + (envois[1][i]?.[0] || 0);
      return (depart[cote].includes(outil) ? passages : passages + 1) % 2 === 0;
    });
  }

  const PLACE = 66; // la place que prend un outil sur l'établi, en pixels

  /**
   * Fait glisser les outils lâchés sur l'établi. `cote` 0 : l'autre téléphone est à droite.
   * Rend ceux qui viennent de partir chez l'autre.
   */
  function glisser(outils, { largeur, hauteur, marge, cote }, dt) {
    const partis = [];
    for (const o of outils) {
      if (o.parti) continue;
      if (o.tenu) { o.arrive = false; continue; } // une fois en main, il peut repartir tout de suite
      const frein = Math.exp(-3.4 * dt);
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.vx *= frein;
      o.vy *= frein;
      if (Math.abs(o.vx) + Math.abs(o.vy) < 4) { o.vx = 0; o.vy = 0; }
      const reste = cote === 0 ? largeur - o.x : o.x; // distance au bord de l'autre
      if (reste < 12 && !o.arrive) {
        o.parti = true;
        partis.push({ id: o.id, y: Math.round(borner(o.y / hauteur, 0, 1) * 1000) });
        continue;
      }
      if (reste > marge) o.arrive = false;
      const [gauche, droite] = cote === 0 ? [marge, Infinity] : [-Infinity, largeur - marge];
      if (o.x < gauche) { o.x = gauche; o.vx = Math.abs(o.vx) * 0.4; }
      if (o.x > droite) { o.x = droite; o.vx = -Math.abs(o.vx) * 0.4; }
      if (o.y < marge) { o.y = marge; o.vy = Math.abs(o.vy) * 0.4; }
      if (o.y > hauteur - marge) { o.y = hauteur - marge; o.vy = -Math.abs(o.vy) * 0.4; }
    }
    ecarter(outils.filter((o) => !o.tenu && !o.parti && !o.arrive), { largeur, hauteur, marge }, dt);
    return partis;
  }

  /** Deux outils posés l'un sur l'autre se poussent doucement, sinon celui du dessous disparaît. */
  function ecarter(outils, { largeur, hauteur, marge }, dt) {
    outils.forEach((a, i) => outils.slice(i + 1).forEach((b, j) => {
      let [dx, dy] = [b.x - a.x, b.y - a.y];
      if (Math.hypot(dx, dy) < 1) [dx, dy] = [Math.cos(2.4 * (i + j) + 1), Math.sin(2.4 * (i + j) + 1)];
      const d = Math.hypot(dx, dy);
      if (d >= PLACE) return;
      const pas = ((PLACE - d) / 2) * Math.min(1, 9 * dt);
      for (const [o, sens] of [[a, -1], [b, 1]]) {
        // Pousser n'est pas lancer : on reste du bon côté du bord partagé.
        if (o.x >= marge && o.x <= largeur - marge) o.x = borner(o.x + (sens * dx * pas) / d, marge, largeur - marge);
        o.y = borner(o.y + (sens * dy * pas) / d, marge, hauteur - marge);
      }
    }));
  }

  /** Un outil qui entre par le bord de l'autre, à la hauteur où il est parti (`y` en millièmes). */
  function arriver(id, y, { largeur, hauteur, cote }) {
    const sens = cote === 0 ? -1 : 1;
    return { id, x: cote === 0 ? largeur + 20 : -20, y: (y / 1000) * hauteur, vx: 470 * sens, vy: 0, arrive: true };
  }

  /* ---------- Les touchers dont le navigateur avale le clic ---------- */

  const DERAPAGE = 14;   // au-delà, en pixels, le toucher est devenu un glissé
  const DOUBLON = 700;   // un clic qui arrive après coup ne compte pas deux fois

  /**
   * Un navigateur n'envoie pas de clic quand on touche un bouton juste après un glissé rapide,
   * ni quand un autre doigt est déjà posé. On suit donc chaque doigt, pour rendre le clic s'il ne vient pas.
   */
  function touchers() {
    const poses = new Map();     // les doigts posés sur un bouton, tant qu'ils n'ont pas glissé
    const attendus = new Set();  // les touchers finis, dont on attend encore le clic
    let rendu = null;
    return {
      poser(doigt, cible, x, y) {
        if (rendu && rendu.cible === cible) rendu = null;
        if (cible) poses.set(doigt, { cible, x, y });
        else poses.delete(doigt);
      },
      bouger(doigt, x, y) {
        const p = poses.get(doigt);
        if (p && Math.hypot(x - p.x, y - p.y) > DERAPAGE) poses.delete(doigt);
      },
      annuler(doigt) { poses.delete(doigt); },
      /** Le doigt se lève. Rend de quoi réclamer le clic, ou null si ce n'était pas un toucher. */
      lever(doigt) {
        const p = poses.get(doigt) ?? null;
        poses.delete(doigt);
        if (p) attendus.add(p);
        return p;
      },
      /** Le navigateur envoie un clic. Faux s'il répète un clic déjà rendu. */
      cliquer(cible, instant) {
        if (rendu && rendu.cible === cible && instant - rendu.instant < DOUBLON) { rendu = null; return false; }
        for (const p of attendus) if (p.cible === cible) { attendus.delete(p); break; }
        return true;
      },
      /** Le clic n'est pas venu : ce qu'il faut cliquer, ou null s'il est venu entre-temps. */
      rendre(p, instant) {
        if (!attendus.delete(p)) return null;
        rendu = { cible: p.cible, instant };
        return p.cible;
      },
    };
  }

  racine.Gestes = {
    planche, tenir, estDroite, vis, tourner, traversee, porter, hauteurEn, position, consigne, main,
    tousLesOutils, outilsChez, glisser, arriver, DROITE, PATIENCE, touchers,
  };
})(globalThis);
