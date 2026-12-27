/*
 * Le salon : le fil qui relie pour de bon les pages ouvertes en même temps.
 * Sur claude.ai, c'est la capacité « room » de la page ; chez soi, serveur.mjs en fournit une pareille.
 * Chaque page y affiche son état, et lit celui des autres.
 */
(function (racine) {
  'use strict';

  const CADENCE = 1 / 25; // on n'écrit pas plus souvent que ça
  const REPRISE = 2;      // en dessous, en secondes, une coupure est une simple reprise de connexion

  /**
   * `etat` vaut « cherche » (pas encore de réponse), « ouvert », « coupe » (ça va revenir)
   * ou « absent » (pas de liaison possible ici : il reste le numéro de lot).
   */
  function brancher(claude, liaison) {
    let room = null;
    let voisins = [];
    let dernierEnvoi = -Infinity;
    let coupeDepuis = null;

    const salon = {
      etat: 'cherche',
      /** À appeler à chaque image, avec l'heure en secondes. */
      battre(t) {
        coupeDepuis = salon.etat === 'coupe' ? coupeDepuis ?? t : null;
        // Tant qu'on ne joue pas ensemble, une reprise de connexion n'efface pas l'autre pour si peu.
        const reprise = coupeDepuis !== null && t - coupeDepuis < REPRISE && !liaison.relie;
        liaison.recevoir(salon.etat === 'ouvert' || reprise ? voisins : [], t);
        liaison.battre(t);
        if (t - dernierEnvoi >= CADENCE) salon.pousser(t);
      },
      /** Envoie ce qui a changé, sans attendre son tour. */
      pousser(t) {
        const patch = room && liaison.changements();
        if (!patch) return;
        dernierEnvoi = t;
        room.presence(patch).catch(() => {
          // Refusé : on ne sait plus ce que l'autre a reçu, tout repartira dans une seconde.
          liaison.oublierLesEnvois();
          dernierEnvoi = t + 1 - CADENCE;
        });
      },
    };
    const abandonner = () => { salon.etat = 'absent'; room = null; };

    (async () => {
      try {
        const ouvert = await claude?.use?.('room');
        if (!ouvert) { abandonner(); return; }
        room = ouvert;
        room.onPeers(({ peers }) => { voisins = peers.filter((p) => !p.sameTab).map((p) => p.presence); }, abandonner);
        room.onConnection((oui) => {
          if (oui) salon.etat = 'ouvert';
          else if (salon.etat === 'ouvert') salon.etat = 'coupe';
        }, abandonner);
      } catch { abandonner(); }
    })();

    return salon;
  }

  racine.Salon = { brancher };
})(globalThis);
