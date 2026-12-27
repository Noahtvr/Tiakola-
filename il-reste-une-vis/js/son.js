/*
 * Les sons, tous fabriqués ici : aucun fichier à charger. Du bois, du métal, et un chien.
 * `cote` : -1 à gauche, 1 à droite.
 */
(function (racine) {
  'use strict';

  const GAMME = [0, 2, 4, 7, 9]; // cinq notes, aucune fausse
  const note = (n) => 392 * 2 ** (Math.floor(n / 5) + GAMME[((n % 5) + 5) % 5] / 12);

  function creer({ contexte = null } = {}) {
    let ctx = null;
    let sortie = null;
    let maitre = null;
    let bruit = null;
    let muet = false;
    let dernierCran = 0;

    function preparer(nouveau) {
      ctx = nouveau;
      maitre = ctx.createGain();
      maitre.gain.value = muet ? 0 : 0.9;
      const limiteur = ctx.createDynamicsCompressor();
      limiteur.threshold.value = -12;
      limiteur.ratio.value = 8;
      limiteur.attack.value = 0.003;
      limiteur.connect(maitre).connect(ctx.destination);
      sortie = limiteur;
      bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const b = bruit.getChannelData(0);
      for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
    }

    /** À appeler depuis un vrai geste : les navigateurs l'exigent. */
    function reveiller() {
      try {
        if (!ctx) {
          const Contexte = racine.AudioContext || racine.webkitAudioContext;
          if (!Contexte) return;
          preparer(new Contexte());
        }
        if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
      } catch { /* pas de son ici : on joue en silence */ }
    }

    const vers = (cote) => {
      if (!cote || !ctx.createStereoPanner) return sortie;
      const p = ctx.createStereoPanner();
      p.pan.value = cote * 0.5;
      p.connect(sortie);
      return p;
    };

    /** Une note qui s'éteint. `glisse` : la fréquence d'arrivée, si elle change en route. */
    function ton(f, { quand = 0, duree = 0.2, force = 0.3, onde = 'sine', glisse = 0, cote = 0, attaque = 0.004 } = {}) {
      const t = ctx.currentTime + quand;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = onde;
      o.frequency.setValueAtTime(f, t);
      if (glisse) o.frequency.exponentialRampToValueAtTime(glisse, t + duree);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(force, t + attaque);
      g.gain.exponentialRampToValueAtTime(0.0004, t + duree);
      o.connect(g).connect(vers(cote));
      o.start(t);
      o.stop(t + duree + 0.02);
    }

    /** Un souffle filtré : frottement, choc, froissement. */
    function souffle({ quand = 0, duree = 0.1, force = 0.3, f = 1200, q = 1, glisse = 0, type = 'bandpass', attaque = 0.002, cote = 0 } = {}) {
      const t = ctx.currentTime + quand;
      const s = ctx.createBufferSource();
      const filtre = ctx.createBiquadFilter();
      const g = ctx.createGain();
      s.buffer = bruit;
      filtre.type = type;
      filtre.Q.value = q;
      filtre.frequency.setValueAtTime(f, t);
      if (glisse) filtre.frequency.exponentialRampToValueAtTime(glisse, t + duree);
      // Plus le filtre est étroit, moins il laisse passer de bruit : on compense, sinon un téléphone n'en rend rien.
      const plein = force * (type === 'bandpass' ? Math.min(5, 0.6 * Math.sqrt((ctx.sampleRate / 2) * (q / f))) : 1);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(plein, t + attaque);
      g.gain.exponentialRampToValueAtTime(0.0004, t + duree);
      s.connect(filtre).connect(g).connect(vers(cote));
      s.start(t, Math.random() * 0.8);
      s.stop(t + duree + 0.02);
    }

    /** Une lame de bois frappée, comme sur un marimba. */
    function lame(f, { quand = 0, force = 0.32, cote = 0 } = {}) {
      ton(f, { quand, duree: 0.55, force, cote });
      ton(f * 3.93, { quand, duree: 0.09, force: force * 0.4, cote });
      souffle({ quand, duree: 0.018, force: force * 0.5, f: 2400, cote });
    }

    const sons = {
      /** On touche quelque chose. */
      toc() { lame(330, { force: 0.22 }); },
      /** Une pièce trouve sa place. */
      pose({ rang = 0 } = {}) { lame(note(rang), { force: 0.3 }); souffle({ duree: 0.03, force: 0.2, f: 900 }); },
      retire() { ton(620, { duree: 0.11, force: 0.28, glisse: 380, onde: 'triangle' }); },
      /** C'est vissé, c'est fini. */
      clac() { souffle({ duree: 0.05, force: 0.5, f: 1500, q: 0.8 }); ton(150, { duree: 0.14, force: 0.45, glisse: 80, onde: 'triangle' }); [0, 2].forEach((n, i) => lame(note(n), { quand: 0.07 + i * 0.09 })); },
      /** Un cran de vis. Plus on approche de la fin, plus c'est aigu. */
      cran({ faite = 0 } = {}) {
        if (ctx.currentTime - dernierCran < 0.035) return;
        dernierCran = ctx.currentTime;
        souffle({ duree: 0.022, force: 0.28, f: 1500 + faite * 1600, q: 4 });
      },
      /** La vis ripe. */
      ripe() {
        if (ctx.currentTime - dernierCran < 0.09) return;
        dernierCran = ctx.currentTime;
        souffle({ duree: 0.1, force: 0.42, f: 3400, q: 7, glisse: 2300 });
      },
      faute() { ton(180, { duree: 0.26, force: 0.36, glisse: 90, onde: 'sawtooth' }); souffle({ duree: 0.12, force: 0.3, f: 500 }); },
      /** Un outil part chez l'autre, ou en arrive. */
      lance({ cote = 0 } = {}) { souffle({ duree: 0.22, force: 0.34, f: 700, glisse: 2600, q: 1.4, attaque: 0.05, cote }); },
      arrive({ cote = 0 } = {}) { souffle({ duree: 0.18, force: 0.24, f: 2600, glisse: 700, q: 1.4, attaque: 0.03, cote }); lame(349, { quand: 0.14, force: 0.26, cote }); },
      /** Une ampoule s'allume, ou claque. */
      lumiere({ rang = 0 } = {}) { ton(note(5 + rang), { duree: 0.9, force: 0.13 }); ton(note(5 + rang) * 2, { duree: 0.4, force: 0.05 }); },
      gresille() { for (let i = 0; i < 4; i++) souffle({ quand: i * 0.05, duree: 0.03, force: 0.34, f: 4200, q: 2 }); },
      /** La colle a bientôt fini de sécher. */
      tic() { souffle({ duree: 0.02, force: 0.26, f: 2100, q: 5 }); },
      choc({ cote = 0 } = {}) { souffle({ duree: 0.16, force: 0.4, f: 760, q: 0.7, cote }); ton(250, { duree: 0.2, force: 0.34, glisse: 110, onde: 'triangle', cote }); },
      casse({ cote = 0 } = {}) { for (let i = 0; i < 7; i++) souffle({ quand: i * 0.028 + Math.random() * 0.02, duree: 0.09, force: 0.3, f: 2600 + Math.random() * 3600, q: 6, cote }); },
      compte({ rang = 0 } = {}) { lame(rang ? 330 : 660, { force: 0.36 }); },
      /** Une vis retrouvée, quand on est d'accord. */
      accord() { [0, 2, 4, 5].forEach((n, i) => lame(note(n), { quand: i * 0.085, force: 0.26 })); },
      desaccord() { lame(392, { force: 0.28 }); lame(330, { quand: 0.17, force: 0.28 }); },
      drap() { souffle({ duree: 0.5, force: 0.2, f: 900, glisse: 2400, q: 0.6, attaque: 0.15 }); },
      devoile() { [0, 2, 4, 5, 7, 9].forEach((n, i) => lame(note(n), { quand: i * 0.075, force: 0.28 })); souffle({ duree: 0.45, force: 0.22, f: 1400, glisse: 5200, q: 0.6, attaque: 0.05 }); },
      effondre() { for (let i = 0; i < 5; i++) { ton(340 - i * 28, { quand: i * 0.09, duree: 0.16, force: 0.3, glisse: 130, onde: 'triangle' }); souffle({ quand: i * 0.09, duree: 0.09, force: 0.36, f: 520 + i * 160, q: 0.8 }); } },
      /** Une vis tombe par terre et rebondit. */
      vis({ quand = 0 } = {}) { [0, 0.11, 0.18, 0.22].forEach((d, i) => ton(2300 + i * 180, { quand: quand + d, duree: 0.07, force: 0.26 / (i + 1), onde: 'triangle' })); },
      /** Rallonge aboie : deux syllabes, la seconde plus courte. */
      aboie({ cote = 0 } = {}) {
        for (const [quand, f] of [[0, 330], [0.2, 370]]) {
          ton(f, { quand, duree: 0.12, force: 0.32, glisse: f * 0.55, onde: 'sawtooth', cote, attaque: 0.012 });
          ton(f * 1.9, { quand, duree: 0.09, force: 0.14, glisse: f, onde: 'square', cote, attaque: 0.01 });
          souffle({ quand, duree: 0.09, force: 0.2, f: 1100, q: 1.2, cote });
        }
      },
      /** On le caresse : un petit soupir. */
      caresse() { ton(560, { duree: 0.16, force: 0.2, glisse: 820, attaque: 0.03 }); ton(760, { quand: 0.15, duree: 0.2, force: 0.17, glisse: 520, attaque: 0.02 }); },
    };

    if (contexte) preparer(contexte);
    return {
      reveiller,
      jouer(nom, options) {
        if (!ctx || (ctx.state !== 'running' && !contexte)) return;
        try { sons[nom](options); } catch { /* un son raté n'arrête pas le jeu */ }
      },
      couper(oui) {
        muet = oui;
        if (maitre) maitre.gain.setTargetAtTime(oui ? 0 : 0.9, ctx.currentTime, 0.02);
      },
      noms: Object.keys(sons),
    };
  }

  racine.Son = { creer };
})(globalThis);
