/*
 * Le chef d'orchestre : il relie les règles, le dessin, les sons, les doigts et la sauvegarde,
 * et fait passer d'un écran à l'autre. Pour avancer, il faut toujours être deux à dire oui.
 */
(function (racine) {
  'use strict';

  const { Regles, Scene, Titre, Manettes, Conseils, Carnet, Textes, Dessin, Son } = racine;
  const $ = (id) => document.getElementById(id);
  const RIEN = [{}, {}];
  const NOMS = ['la grue blanche', 'la grue rouge'];
  const DEROULEMENT = 1.5; // durée du titre qui se défait (voir js/titre.js)
  const AIDE_MAX = 3;      // un motif qui résiste donne une bobine de plus à chaque essai, jusqu'à trois

  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = Scene.creer($('toile'), { calme });
  const manettes = Manettes.creer();
  const son = Son.creer();

  let stockage = null;
  try { stockage = racine.localStorage; } catch { /* stockage interdit : le carnet s'en passe */ }
  const memoire = Carnet.creerMemoire(stockage);

  let ecran = 'accueil';
  let depuis = 0;                 // secondes passées sur cet écran
  let accords = [false, false];   // qui a déjà dit oui
  let partie = null;
  let conseils = null;
  let ralenti = 0;                // secondes de ralenti qui restent
  let elan = 1;                   // remonte de 0 à 1 quand la partie reprend
  let echecs = 0;                 // échecs d'affilée sur le même motif
  let astuce = 0;
  let deroulement = null;
  let envol = 0;
  let nuitFinie = false;
  const auDoigt = [0, 1].map(() => matchMedia('(pointer: coarse)').matches);

  /* ---------- Les écrans ---------- */

  // Les écrans où il faut dire oui à deux. `attente` : le temps de voir l'écran avant de pouvoir répondre.
  const OUI = {
    accueil: { texte: () => 'Je suis là', attente: 0.3, suite: () => (Carnet.voeuDu(memoire.carnet) ? montrer('voeu') : derouler()) },
    carte: { texte: () => 'C’est dit', attente: 1, suite: () => (nuitFinie ? finirLaNuit() : commencer()) },
    echec: { texte: () => 'On reprend', attente: 0.6, suite: () => commencer() },
    pause: { texte: () => 'Je suis là', attente: 0.2, suite: () => reprendre() },
    nuit: {
      texte: () => (Carnet.voeuDu(memoire.carnet) ? 'Faire un vœu' : 'On continue'), attente: 0.8,
      suite: () => (Carnet.voeuDu(memoire.carnet) ? montrer('voeu') : commencer()),
    },
    voeu: { texte: () => 'C’est fait', attente: 2.5, suite: () => lacherLesGrues() },
  };

  const papiers = [$('oui-blanche'), $('oui-rouge')];

  function montrer(nom) {
    ecran = nom;
    depuis = 0;
    accords = [false, false];
    document.body.dataset.ecran = nom;
    for (const section of document.querySelectorAll('.ecran')) section.hidden = section.id !== `ecran-${nom}`;
    $('barre').hidden = !['jeu', 'fini', 'lache'].includes(nom);
    $('accords').hidden = !OUI[nom];
    if (!OUI[nom]) return;
    ecrireLesPapiers();
    const depart = calme ? { opacity: 0 } : { opacity: 0, translate: '0 40px' };
    $('accords').animate([depart, { opacity: 1, translate: '0 0' }], { duration: 260, delay: OUI[nom].attente * 1000, fill: 'backwards', easing: 'ease-out' });
  }

  function ecrireLesPapiers() {
    papiers.forEach((papier, qui) => {
      const attend = accords[qui] && !accords[1 - qui];
      papier.setAttribute('aria-pressed', String(accords[qui]));
      papier.querySelector('span').textContent = OUI[ecran].texte();
      papier.querySelector('small').textContent = attend ? `on attend ${NOMS[1 - qui]}` : NOMS[qui];
    });
  }

  /** Une des deux personnes dit oui. */
  function accorder(qui) {
    const oui = OUI[ecran];
    if (!oui || accords[qui] || depuis < oui.attente) return;
    accords[qui] = true;
    son.jouer('oui', { qui });
    ecrireLesPapiers();
    if (!accords[1 - qui]) return;
    const ici = ecran;
    setTimeout(() => { if (ecran === ici && accords[0] && accords[1]) oui.suite(); }, 480);
  }

  /** Où commence, dans les unités de la scène, le texte posé en bas de l'écran : le dessin s'arrête au-dessus. */
  const hautDuTexte = () => document.querySelector(`#ecran-${ecran} > *`).offsetTop / scene.echelle;

  const dire = (id, texte) => { $(id).textContent = Textes.typo(texte); };
  const nombre = (n) => n.toLocaleString('fr-FR');
  const encore = () => Carnet.VOEU - (memoire.carnet.grues % Carnet.VOEU);
  const enAttente = () => memoire.carnet.grues - memoire.carnet.voeux * Carnet.VOEU; // celles qu'un vœu n'a pas encore emportées

  /* ---------- L'accueil ---------- */

  function accueillir(message = null) {
    const { nuit, motif, grues, voeux } = memoire.carnet;
    partie = null;
    deroulement = null;
    manettes.toutLacher();
    manettes.oublier();
    dire('accueil-message', message
      || (Carnet.voeuDu(memoire.carnet) && 'Mille grues attrapées : votre vœu vous attend.')
      || (grues > 0 && `Nuit ${nuit}, motif ${motif + 1} sur 6. Encore ${nombre(encore())} petites grues avant votre ${voeux ? 'prochain ' : ''}vœu.`)
      || 'Un jeu à deux, sur le même écran. Attrapez mille petites grues avec votre fil, et vous aurez droit à un vœu.');
    $('repartir').hidden = grues === 0;
    $('repartir').textContent = 'Repartir de zéro';
    montrer('accueil');
  }

  /** Les deux grues s'envolent, le titre se défait et devient le fil du jeu. */
  function derouler() {
    ouvrir();
    if (calme) { entrerEnJeu(); return; }
    const bas = hautDuTexte();
    const titre = scene.titreEnCours(bas);
    deroulement = { titre, bas, fil: Titre.commencerADerouler(titre.fil, Regles.LONGUEUR), becs: partie.grues.map(Regles.bec) };
    son.jouer('seche');
    montrer('deroule');
  }

  function dessinerDeroulement(dt) {
    const { titre, bas, fil, becs } = deroulement;
    const fini = Titre.derouler(fil, becs[0], becs[1], dt);
    const bouts = [fil.noeuds[0], fil.noeuds.at(-1)];
    const grues = bouts.map(({ x, y }, qui) => ({ x: x - 29 * titre.grues[qui].tourne, y: y + 9 }));
    scene.dessinerAccueil(dt, { bas, presents: [true, true], grues: enAttente(), deroulement: { noeuds: fil.noeuds, grues }, avance: Math.min(1, depuis / DEROULEMENT) });
    if (!fini) return;
    Regles.poserLeFil(partie, fil.noeuds);
    entrerEnJeu();
  }

  /* ---------- La partie ---------- */

  // Ce qui s'efface quand un motif commence. Depuis l'accueil, rien : c'est le titre qui fait la transition.
  const FONDUS = { carte: 'tissu', echec: 'tissu', nuit: 'ecran' };

  /** Prépare le motif où en est le carnet. `depuisIci` : les grues et le fil restent où ils sont. */
  function ouvrir(depuisIci = null) {
    const { nuit, motif, vus } = memoire.carnet;
    partie = Regles.creerPartie({ largeur: scene.largeur, hauteur: scene.hauteur, motif, nuit, graine: Math.floor(Math.random() * 2 ** 32) });
    partie.bobines += Math.min(AIDE_MAX, echecs);
    if (depuisIci) {
      partie.grues.forEach((grue, qui) => {
        const { x, y, sens, tourne } = depuisIci.grues[qui];
        Object.assign(grue, { x, y, but: { x, y }, sens, tourne });
      });
      Regles.poserLeFil(partie, depuisIci.fil.noeuds);
    }
    conseils = Conseils.creer(vus);
    scene.etiquettes = [];
    scene.preparer(motif, partie.reglage.cible, { fondu: FONDUS[ecran] });
    son.motif(motif);
    compter(partie.bobines);
  }

  function entrerEnJeu() {
    deroulement = null;
    ralenti = 0;
    manettes.lire(); // oublie ce qui a glissé avant
    montrer('jeu');
  }

  /** Enchaîne sur le motif suivant, ou reprend celui qu'on vient de manquer. */
  function commencer() {
    const avant = partie;
    const enchaine = ecran === 'carte';
    if (enchaine) scene.libererLaGuirlande(avant);
    ouvrir(enchaine ? avant : null);
    entrerEnJeu();
  }

  // Ce que l'on voit et entend de chaque événement des règles.
  const REACTIONS = {
    prise({ x, y, serie, rang }) {
      scene.broder(x, y);
      scene.effet('plis', x, y, { teinte: Dessin.teinteDe(partie.motif, partie.prises[rang - 1].id) });
      son.jouer('prise', { serie, cote: (2 * x) / partie.largeur - 1 });
    },
    motif() { finirLeMotif(); },
    essuie({ x, y }) { scene.effet('eclaboussure', x, y); son.jouer('essuie'); },
    trempe({ x, y }) { scene.effet('eclaboussure', x, y); son.jouer('trempe'); vibrer(40); },
    seche() { son.jouer('seche'); },
    rencontre({ x, y }) { scene.effet('coeur', x, y); son.jouer('rencontre'); },
    renoue() { son.jouer('renoue'); vibrer(20); },
    ciseaux() { son.jouer('ciseaux'); },
    chasse({ x, y }) { scene.effet('etincelles', x, y); son.jouer('chasse'); vibrer(15); },
    coupe({ x, y }) { scene.effet('brins', x, y); son.jouer('coupe'); vibrer([30, 40, 60]); },
    perdu() { son.jouer('perdu'); montrer('lache'); },
    vent() {},
  };

  function vibrer(duree) {
    try { navigator.vibrate?.(duree); } catch { /* pas de vibreur */ }
  }

  function jouer(dt) {
    ralenti = Math.max(0, ralenti - dt);
    elan = Math.min(1, elan + dt / 0.6);
    const allure = elan * (1 - 0.65 * Math.min(1, ralenti / 0.3));
    const bobines = partie.bobines;
    const evenements = Regles.avancer(partie, manettes.lire(), dt * allure);
    for (const evenement of evenements) REACTIONS[evenement.type](evenement);

    const conseil = conseils.suivant(partie, evenements, dt);
    if (conseil) {
      const texte = Textes.typo(conseil.texte);
      scene.etiqueter({ ...conseil, texte }, partie);
      $('annonce').textContent = texte;
      if (conseil.ralenti) ralenti = 2.2;
    }
    if (evenements.some(({ type }) => type === 'prise' || type === 'coupe')) compter(bobines);

    // Une grue passe sous le compteur : il se fait transparent.
    const cachee = partie.grues.some(({ x, y }) => y * scene.echelle < 64 && Math.abs(x - partie.largeur / 2) * scene.echelle < 160);
    $('barre').classList.toggle('discret', cachee);

    // Le mode d'emploi s'efface dès que chacun a pris sa grue en main.
    const aide = [0, 1].map((qui) => ({ doigt: auDoigt[qui], alpha: Math.max(0, Math.min(1, 2 - manettes.distance(qui) / 70)) }));
    scene.dessinerJeu(partie, dt, aide);
  }

  const BOBINE = '<svg viewBox="0 0 20 27" aria-hidden="true"><path fill="#d9b78c" d="M2 1h16v5H2zM2 21h16v5H2z"/><path fill="#a9835a" d="M6 6h8v15H6z"/><g class="coton"><path fill="#f2412e" d="M3.5 6.5h13v14h-13z"/><path stroke="#a11a1a" stroke-width="1.2" d="M3.5 9.5h13M3.5 13h13M3.5 16.5h13"/></g></svg>';

  /** Met à jour le compte des prises et les bobines de rechange ; `avant` : combien il en restait. */
  function compter(avant) {
    const { prises, reglage, bobines } = partie;
    $('compte').innerHTML = `<b>${prises.length}</b> sur ${reglage.cible}`;
    const total = 3 + Math.min(AIDE_MAX, echecs);
    const boite = $('bobines');
    if (boite.children.length !== total) boite.innerHTML = BOBINE.repeat(total);
    [...boite.children].forEach((bobine, i) => {
      bobine.classList.toggle('vide', i >= bobines);
      bobine.classList.toggle('part', i === bobines && bobines < avant);
    });
    boite.setAttribute('aria-label', `Bobines de fil en réserve : ${bobines}`);
  }

  function finirLeMotif() {
    const { nuit, motif, reglage, prises, fil } = partie;
    const { carnet } = memoire;
    nuitFinie = false;
    echecs = 0;
    // Si une progression plus avancée est arrivée d'un autre appareil entre-temps, c'est elle qui compte.
    if (carnet.nuit === nuit && carnet.motif === motif) {
      nuitFinie = Carnet.finirMotif(carnet, reglage.cible).nuitFinie;
      memoire.garder();
    }
    const lieu = fil.noeuds[Math.round(prises.at(-1).t * (fil.noeuds.length - 1))];
    scene.illuminer(lieu.x, lieu.y);
    son.jouer('motif');
    vibrer([20, 30, 20, 30, 40]);

    const { nom, traduction, sens } = Textes.MOTIFS[motif];
    $('carte-nom').innerHTML = `${nom} <small>${traduction}</small>`;
    dire('carte-sens', sens);
    dire('carte-question', Textes.question(motif, nuit));
    dire('carte-tour', `${(nuit + motif) % 2 ? 'La grue blanche' : 'La grue rouge'} répond en premier.`);
    montrer('fini');
  }

  function montrerLEchec() {
    const manque = partie.reglage.cible - partie.prises.length;
    echecs++;
    const aide = echecs <= AIDE_MAX ? 'On vous laisse une bobine de plus.' : 'Vous gardez vos bobines en plus.';
    dire('echec-bilan', `Il manquait ${manque > 1 ? `${manque} petites grues` : 'une petite grue'}. ${aide}`);
    dire('echec-astuce', Textes.ASTUCES[astuce++ % Textes.ASTUCES.length]);
    montrer('echec');
  }

  /* ---------- La pause ---------- */

  function mettreEnPause() {
    if (ecran !== 'jeu') return;
    manettes.toutLacher();
    son.ambiance(0, 0);
    montrer('pause');
    dessinerLesVignettes();
  }

  function reprendre() {
    manettes.toutLacher();
    elan = 0; // le temps repart doucement, pour retrouver sa grue
    entrerEnJeu();
  }

  /** Les trois règles, en images. */
  function dessinerLesVignettes() {
    for (const image of document.querySelectorAll('[data-vignette]')) {
      const { clientWidth: l, clientHeight: h } = image;
      if (!l) continue;
      image.width = l * 2;
      image.height = h * 2;
      const c = image.getContext('2d');
      c.scale(2, 2);
      c.translate(l / 2, h / 2);
      c.scale(l / 84, l / 84); // dessinées pour 84 pixels de large, plus petites sur les écrans courts
      const ligne = (x0, y0, x1, y1, creux) => Array.from({ length: 12 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 11, y: y0 + ((y1 - y0) * i) / 11 + Math.sin((i / 11) * Math.PI) * creux }));
      if (image.dataset.vignette === 'fil') {
        Dessin.fil(c, ligne(-44, -4, 44, -8, 16));
        Dessin.petiteGrue(c, { x: -14, y: -9, teinte: Dessin.teinteDe(0, 0), battement: 0.8 });
        Dessin.goutte(c, { x: 17, y: -6 });
      } else if (image.dataset.vignette === 'ciseaux') {
        c.scale(0.8, 0.8);
        Dessin.grue(c, { x: -22, y: 8, battement: 0.7 });
        Dessin.ciseaux(c, { x: 28, y: 2, cap: -0.5, ouverture: 0.9 });
      } else {
        c.scale(0.8, 0.8);
        Dessin.grue(c, { x: -30, y: 9, battement: 0.7 });
        Dessin.grue(c, { x: 30, y: 9, battement: 0.4, papier: 'rouge', tourne: -1 });
      }
    }
  }

  /* ---------- La fin de la nuit et le vœu ---------- */

  function finirLaNuit() {
    dire('nuit-titre', `Nuit ${partie.nuit} terminée`);
    const du = Carnet.voeuDu(memoire.carnet);
    dire('nuit-bilan', du ? '200 grues de plus, et cela fait mille.' : `200 grues de plus. Encore ${nombre(encore())} avant votre vœu.`);
    $('assez').hidden = du;
    son.jouer('nuit');
    montrer('nuit');
  }

  function lacherLesGrues() {
    Carnet.exaucer(memoire.carnet);
    memoire.garder();
    envol = 0;
    son.jouer('envol');
    montrer('envol');
  }

  /* ---------- Image par image ---------- */

  let avant = 0;
  let aRedessiner = true;

  function image(maintenant) {
    requestAnimationFrame(image);
    const dt = Math.min(0.05, Math.max(0, (maintenant - avant) / 1000));
    avant = maintenant;
    if (!scene.largeur) return;
    depuis += dt;
    if (ecran === 'pause') {
      if (aRedessiner) scene.dessinerJeu(partie, 0);
      aRedessiner = false;
      return;
    }
    aRedessiner = true;
    son.ambiance(dt, partie && ecran === 'jeu' ? Math.abs(partie.vent) : 0);

    if (ecran === 'accueil') scene.dessinerAccueil(dt, { bas: hautDuTexte(), presents: accords, grues: enAttente() });
    else if (ecran === 'deroule') dessinerDeroulement(dt);
    else if (ecran === 'jeu') jouer(dt);
    else if (ecran === 'nuit') scene.dessinerNuit(dt, { bas: hautDuTexte() });
    else if (ecran === 'voeu') scene.dessinerVoeu(dt, 0);
    else if (ecran === 'envol') {
      envol += dt;
      if (scene.dessinerVoeu(dt, envol)) accueillir('Votre vœu est parti avec elles. On en attrape mille autres ?');
    } else {
      // Motif fini ou fil lâché : tout continue de voler, plus rien ne se joue.
      Regles.avancer(partie, RIEN, dt);
      scene.dessinerJeu(partie, dt);
      if (ecran === 'fini' && depuis > 2.4) montrer('carte');
      if (ecran === 'lache' && depuis > 1.7) montrerLEchec();
    }
  }

  function redimensionner() {
    const { clientWidth: l, clientHeight: h } = document.documentElement;
    if (!l || !h) return;
    const { largeur, hauteur } = scene;
    // Assez de pixels pour être net, pas plus : au-delà, les vieux téléphones peinent.
    scene.redimensionner(l, h, Math.min(racine.devicePixelRatio || 1, 2, Math.sqrt(5e6 / (l * h))));
    manettes.regler({ largeur: l, echelle: scene.echelle });
    aRedessiner = true;
    if (!partie) return;
    Regles.redimensionner(partie, scene.largeur, scene.hauteur);
    scene.etiquettes = [];
    scene.preparer(partie.motif, partie.reglage.cible, { dejaFaites: partie.prises.length });
    if (partie.etat === 'gagnee') scene.illuminer(scene.largeur / 2, scene.hauteur / 2);
    if (ecran === 'deroule') entrerEnJeu();
    if (ecran === 'pause') dessinerLesVignettes();
    // Le téléphone vient de tourner : on se remet en place avant de continuer.
    if (Math.abs(Math.log((l / h) * (hauteur / largeur))) > 0.3) mettreEnPause();
  }

  /* ---------- Doigts, souris et clavier ---------- */

  const toile = $('toile');
  const positions = new Map();

  toile.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    racine.focus();
    const qui = manettes.poser(e.pointerId, e.clientX);
    auDoigt[qui] = true;
    positions.set(e.pointerId, { x: e.clientX, y: e.clientY });
    toile.setPointerCapture(e.pointerId);
  });
  toile.addEventListener('pointermove', (e) => {
    const p = positions.get(e.pointerId);
    if (!p) return;
    manettes.glisser(e.pointerId, e.clientX - p.x, e.clientY - p.y);
    p.x = e.clientX;
    p.y = e.clientY;
  });
  for (const fin of ['pointerup', 'pointercancel']) {
    toile.addEventListener(fin, (e) => { manettes.lever(e.pointerId); positions.delete(e.pointerId); });
  }

  // Deux doigts au même instant ne font pas deux « clics » : on écoute donc l'appui lui-même.
  papiers.forEach((papier, qui) => {
    papier.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      auDoigt[qui] = e.pointerType !== 'mouse';
      accorder(qui);
    });
    papier.addEventListener('click', (e) => { if (e.detail === 0) accorder(qui); });
  });

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape' && !e.repeat) {
      if (ecran === 'jeu') mettreEnPause();
      else if (ecran === 'pause') reprendre();
      return;
    }
    const qui = manettes.touche(e.code, true);
    if (qui < 0) return;
    e.preventDefault();
    auDoigt[qui] = false;
    if (!e.repeat) accorder(qui);
  });
  addEventListener('keyup', (e) => manettes.touche(e.code, false));

  // Les navigateurs n'autorisent le son qu'à partir d'un vrai geste.
  for (const geste of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(geste, () => son.reveiller(), { passive: true });
  for (const genant of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(genant, (e) => e.preventDefault());

  $('bouton-pause').addEventListener('click', mettreEnPause);
  $('quitter').addEventListener('click', () => accueillir());
  $('assez').addEventListener('click', () => accueillir('À demain ! Votre place est gardée.'));

  let effacer = 0;
  $('repartir').addEventListener('click', () => {
    if (performance.now() < effacer) {
      memoire.carnet = Carnet.repartir(memoire.carnet);
      memoire.garder();
      echecs = 0;
      effacer = 0;
      accueillir();
      return;
    }
    // Pas de fenêtre de confirmation : un second appui dans les quatre secondes.
    effacer = performance.now() + 4000;
    dire('repartir', 'Tout effacer ? Touchez encore');
    setTimeout(() => { $('repartir').textContent = 'Repartir de zéro'; }, 4000);
  });

  function reglerLeSon() {
    son.couper(!memoire.carnet.son);
    $('bouton-son').setAttribute('aria-pressed', String(!memoire.carnet.son));
    $('bouton-son').setAttribute('aria-label', memoire.carnet.son ? 'Couper le son' : 'Remettre le son');
  }
  $('bouton-son').addEventListener('click', () => {
    memoire.carnet.son = !memoire.carnet.son;
    memoire.garder();
    reglerLeSon();
  });

  addEventListener('blur', () => { manettes.toutLacher(); if (!auDoigt[0] || !auDoigt[1]) mettreEnPause(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    mettreEnPause();
    son.dormir();
  });

  let rendezVous = 0;
  addEventListener('resize', () => { clearTimeout(rendezVous); rendezVous = setTimeout(redimensionner, 120); });

  /* ---------- C'est parti ---------- */

  document.fonts?.load?.(`700 16px ${Scene.POLICE}`).catch(() => {});
  redimensionner();
  reglerLeSon();
  accueillir();
  requestAnimationFrame(image);

  // Sur la page publiée, la progression suit d'un appareil à l'autre.
  Carnet.brancher(memoire, racine.claude, () => {
    reglerLeSon();
    if (ecran === 'accueil') accueillir();
  });
})(globalThis);
