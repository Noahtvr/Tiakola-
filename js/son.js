/*
 * Les sons, tous fabriqués ici : aucun fichier à charger.
 * La voix du jeu est une corde pincée, comme celles d'un koto. Chaque prise joue la note suivante
 * de la gamme : plus la série est longue, plus elle monte.
 */
(function (racine) {
  'use strict';

  const GAMME = [0, 2, 5, 7, 9];                       // cinq notes, aucune fausse
  const TONIQUES = [293.66, 329.63, 246.94, 293.66, 261.63, 329.63]; // une couleur par motif
  const DUREE_CORDE = 1.7;

  /** La fréquence de la n-ième note de la gamme (n peut être négatif). */
  function note(n, tonique) {
    const octave = Math.floor(n / GAMME.length);
    return tonique * 2 ** (octave + GAMME[n - octave * GAMME.length] / 12);
  }

  /**
   * Une corde pincée (Karplus-Strong) : un souffle court qui tourne en rond dans une boucle
   * de la longueur de l'onde, et que chaque tour adoucit.
   */
  function pincer(frequence, taux) {
    const periode = Math.max(2, Math.round(taux / frequence - 0.5));
    const total = Math.round(taux * DUREE_CORDE);
    const y = new Float32Array(total);
    let doux = 0;
    for (let i = 0; i < periode; i++) {
      doux += (Math.random() * 2 - 1 - doux) * 0.55;
      y[i] = doux;
    }
    // Pincée près du bout, la corde perd quelques harmoniques : c'est ce qui la fait sonner « koto ».
    const appui = Math.max(1, Math.round(periode * 0.18));
    for (let i = periode - 1; i >= appui; i--) y[i] -= y[i - appui] * 0.7;
    const garde = 0.9965 ** (440 / Math.max(110, frequence));
    for (let i = periode; i < total; i++) y[i] = garde * 0.5 * (y[i - periode] + (y[i - periode - 1] || 0));
    let pic = 0;
    for (const v of y) pic = Math.max(pic, Math.abs(v));
    for (let i = 0; i < total; i++) y[i] = (y[i] / pic) * Math.min(1, (total - i) / (taux * 0.2));
    // La boucle tombe sur un nombre entier d'échantillons : la vitesse de lecture rattrape la justesse.
    return { y, vitesse: (frequence * (periode + 0.5)) / taux };
  }

  /** `contexte` sert aux vérifications hors ligne ; sinon le son naît au premier geste, comme l'exigent les navigateurs. */
  function creer({ contexte = null } = {}) {
    let ctx = null;
    let entree = null;
    let echo = null;
    let souffle = null;
    let vent = null;
    let muet = false;
    let maitre = null;
    let tonique = TONIQUES[0];
    let prochaineNote = 0;
    let pasAmbiance = 0;
    let aPreparer = -5;
    let retenu = null; // un son demandé avant que le navigateur n'autorise le contexte
    const cordes = new Map();

    function preparer(nouveau) {
      ctx = nouveau;
      maitre = ctx.createGain();
      maitre.gain.value = muet ? 0 : 0.8;
      const limiteur = ctx.createDynamicsCompressor();
      limiteur.threshold.value = -14;
      limiteur.ratio.value = 6;
      limiteur.attack.value = 0.004;
      limiteur.release.value = 0.2;
      limiteur.connect(maitre).connect(ctx.destination);
      entree = ctx.createGain();
      entree.connect(limiteur);

      // Un écho feutré, comme dans une pièce en bois.
      echo = ctx.createGain();
      const retard = ctx.createDelay(1);
      retard.delayTime.value = 0.27;
      const voile = ctx.createBiquadFilter();
      voile.type = 'lowpass';
      voile.frequency.value = 1700;
      const retour = ctx.createGain();
      retour.gain.value = 0.34;
      const niveau = ctx.createGain();
      niveau.gain.value = 0.3;
      echo.connect(retard).connect(voile).connect(retour).connect(retard);
      voile.connect(niveau).connect(limiteur);

      souffle = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const bruit = souffle.getChannelData(0);
      for (let i = 0; i < bruit.length; i++) bruit[i] = Math.random() * 2 - 1;

      // Le vent souffle tout le temps, à volume nul.
      const boucle = ctx.createBufferSource();
      boucle.buffer = souffle;
      boucle.loop = true;
      const filtre = ctx.createBiquadFilter();
      filtre.type = 'bandpass';
      filtre.frequency.value = 420;
      filtre.Q.value = 0.8;
      vent = { gain: ctx.createGain(), filtre };
      vent.gain.gain.value = 0;
      boucle.connect(filtre).connect(vent.gain).connect(limiteur);
      boucle.start();
    }

    /** À appeler depuis un vrai geste (doigt levé, clic, touche). */
    function reveiller() {
      try {
        if (!ctx) {
          const Contexte = racine.AudioContext || racine.webkitAudioContext;
          if (!Contexte) return;
          preparer(new Contexte());
          if (retenu) sons[retenu.nom](retenu.options);
          retenu = null;
        }
        if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
      } catch { /* pas de son ici : le jeu continue en silence */ }
    }

    function tendre(frequence) {
      const cle = Math.round(frequence);
      if (!cordes.has(cle)) {
        const { y, vitesse } = pincer(frequence, ctx.sampleRate);
        const tampon = ctx.createBuffer(1, y.length, ctx.sampleRate);
        tampon.getChannelData(0).set(y);
        cordes.set(cle, { tampon, vitesse });
      }
      return cordes.get(cle);
    }

    /** Joue `frequence` dans `quand` secondes ; `cote` de -1 (gauche) à 1 (droite). */
    function corde(frequence, { quand = 0, force = 0.5, cote = 0, reverberation = 0.6 } = {}) {
      const { tampon, vitesse } = tendre(frequence);
      const source = ctx.createBufferSource();
      source.buffer = tampon;
      source.playbackRate.value = vitesse;
      const gain = ctx.createGain();
      gain.gain.value = force;
      let fin = gain;
      if (ctx.createStereoPanner) {
        const panoramique = ctx.createStereoPanner();
        panoramique.pan.value = cote * 0.6;
        fin = gain.connect(panoramique);
      }
      source.connect(gain);
      fin.connect(entree);
      const envoi = ctx.createGain();
      envoi.gain.value = reverberation;
      fin.connect(envoi).connect(echo);
      source.start(ctx.currentTime + quand);
    }

    /** Un son simple qui glisse d'une hauteur à l'autre. */
    function glissade(de, a, duree, { quand = 0, force = 0.3, forme = 'sine' } = {}) {
      const t = ctx.currentTime + quand;
      const source = ctx.createOscillator();
      const gain = ctx.createGain();
      source.type = forme;
      source.frequency.setValueAtTime(de, t);
      source.frequency.exponentialRampToValueAtTime(a, t + duree);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(force, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      source.connect(gain).connect(entree);
      source.start(t);
      source.stop(t + duree + 0.02);
    }

    /** Un froissement : du bruit filtré autour d'une hauteur. */
    function froisser(hauteur, duree, { quand = 0, force = 0.3, serre = 1.2, type = 'bandpass' } = {}) {
      const t = ctx.currentTime + quand;
      const source = ctx.createBufferSource();
      const filtre = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = souffle;
      filtre.type = type;
      filtre.frequency.value = hauteur;
      filtre.Q.value = serre;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(force, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      source.connect(filtre).connect(gain).connect(entree);
      source.start(t, Math.random());
      source.stop(t + duree + 0.02);
    }

    const accord = (notes, ecart, options = {}) => notes.forEach((n, i) => corde(note(n, tonique), { quand: (options.quand || 0) + i * ecart, force: 0.42, ...options.voix }));

    const sons = {
      prise({ serie, cote }) {
        // Treize notes à monter, puis la série tourne sur les quatre plus hautes.
        const n = serie <= 13 ? serie : 10 + (serie % 4);
        corde(note(n + 2, tonique), { force: 0.42, cote });
        froisser(5200, 0.05, { force: 0.05 });
      },
      essuie() { glissade(700 + Math.random() * 250, 1500, 0.08, { force: 0.16 }); },
      trempe() {
        froisser(700, 0.32, { force: 0.5, type: 'lowpass', serre: 0.5 });
        glissade(330, 95, 0.28, { force: 0.34 });
      },
      seche() {
        for (let i = 0; i < 4; i++) froisser(2600 + i * 500, 0.07, { quand: i * 0.06, force: 0.14 });
        accord([5, 7, 9], 0.06);
      },
      rencontre() { accord([7, 9], 0.07, { voix: { force: 0.3 } }); },
      renoue() { accord([3, 5, 7, 10], 0.055); },
      chasse() {
        for (const [f, force] of [[2380, 0.09], [3710, 0.07], [5230, 0.05]]) glissade(f, f * 0.985, 0.34, { force });
        froisser(260, 0.12, { force: 0.5, type: 'lowpass', serre: 0.6 });
      },
      ciseaux() { for (const quand of [0, 0.13]) froisser(4300, 0.045, { quand, force: 0.13, serre: 3 }); },
      coupe() {
        froisser(5200, 0.06, { force: 0.5, serre: 2 });
        froisser(3400, 0.09, { quand: 0.05, force: 0.5, serre: 2 });
        glissade(420, 70, 0.5, { quand: 0.06, force: 0.3, forme: 'triangle' });
      },
      motif() {
        // Un glissé sur toutes les cordes, puis la dernière qui résonne.
        for (let i = 0; i <= 14; i++) corde(note(i, tonique), { quand: 0.12 + i * 0.05, force: 0.26 + i * 0.01, cote: i / 7 - 1 });
        accord([0, 5, 10], 0.02, { quand: 1.05 });
      },
      perdu() { [4, 2, 1, -5].forEach((n, i) => corde(note(n, tonique), { quand: 0.25 + i * 0.3, force: 0.46 })); },
      oui({ qui }) { accord(qui ? [7, 10] : [5, 8], 0.07, { voix: { cote: qui ? 0.8 : -0.8 } }); },
      nuit() { [0, 3, 5, 7, 10, 12, 15].forEach((n, i) => corde(note(n, tonique), { quand: i * 0.16, force: 0.4 })); },
      envol() {
        for (let i = 0; i < 26; i++) corde(note(5 + (i % 11) + Math.floor(i / 9), tonique), { quand: i * 0.085, force: 0.22, cote: Math.sin(i) });
        for (let i = 0; i < 16; i++) froisser(1500 + (i % 5) * 420, 0.09, { quand: i * 0.12, force: 0.1 });
      },
    };

    if (contexte) preparer(contexte);

    return {
      reveiller,
      couper(oui) {
        muet = oui;
        if (ctx) maitre.gain.setTargetAtTime(oui ? 0 : 0.8, ctx.currentTime, 0.02);
      },
      dormir() { ctx?.suspend?.()?.catch?.(() => {}); },
      /** Accorde l'instrument pour ce motif. */
      motif(m) {
        if (tonique !== TONIQUES[m]) cordes.clear();
        tonique = TONIQUES[m];
        aPreparer = -5;
      },
      /** Joue un des sons ci-dessus ; avant le premier geste, le dernier demandé attend son tour. */
      jouer(nom, options = {}) {
        if (muet) return;
        if (ctx) sons[nom](options);
        else retenu = { nom, options };
      },
      /** À appeler à chaque image : quelques notes éparses, et le vent. */
      ambiance(dt, force = 0) {
        if (!ctx || muet) return;
        // Une corde par image : elles sont toutes prêtes bien avant qu'on en ait besoin.
        if (aPreparer <= 15) tendre(note(aPreparer++, tonique));
        vent.gain.gain.setTargetAtTime(force * force * 0.5, ctx.currentTime, 0.12);
        vent.filtre.frequency.setTargetAtTime(320 + force * 620, ctx.currentTime, 0.2);
        prochaineNote -= dt;
        if (prochaineNote > 0) return;
        pasAmbiance += [-2, -1, 1, 2, 3][Math.floor(Math.random() * 5)];
        if (pasAmbiance < -4 || pasAmbiance > 4) pasAmbiance = 0;
        corde(note(pasAmbiance, tonique), { force: 0.13, cote: Math.random() - 0.5, reverberation: 1 });
        if (Math.random() < 0.3) corde(note(pasAmbiance + 5, tonique), { quand: 0.18, force: 0.09, reverberation: 1 });
        prochaineNote = 1.4 + Math.random() * 2.2;
      },
    };
  }

  racine.Son = { creer, note, pincer };
})(globalThis);
