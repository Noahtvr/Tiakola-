/*
 * Le carnet : où en sont les deux joueurs, et comment on s'en souvient.
 * Enregistré dans le navigateur ; sur la page publiée, aussi en ligne, pour passer d'un appareil à l'autre.
 */
(function (racine) {
  'use strict';

  const CLE = 'au-bout-du-fil';
  const MOTIFS_PAR_NUIT = 6;
  const VOEU = 1000;

  /**
   * `partie` : combien de fois on est reparti de zéro. `voeux` : combien de vœux déjà faits.
   * `vus` : les conseils déjà donnés, qu'on ne redonne pas.
   */
  function neuf() {
    return { partie: 1, nuit: 1, motif: 0, grues: 0, voeux: 0, son: true, vus: [] };
  }

  const entier = (v, min, defaut) => (Number.isInteger(v) && v >= min ? v : defaut);

  /** Remet d'aplomb un carnet lu quelque part, ou rend null s'il n'a pas de sens. */
  function verifier(brut) {
    if (!brut || typeof brut !== 'object') return null;
    const { partie, nuit, motif, grues, voeux, son, vus } = brut;
    const valide = Number.isInteger(nuit) && nuit >= 1
      && Number.isInteger(motif) && motif >= 0 && motif < MOTIFS_PAR_NUIT
      && Number.isInteger(grues) && grues >= 0;
    if (!valide) return null;
    return {
      partie: entier(partie, 1, 1), nuit, motif, grues, voeux: entier(voeux, 0, 0),
      son: son !== false, vus: Array.isArray(vus) ? vus.filter((v) => typeof v === 'string') : [],
    };
  }

  /** Compte les grues d'un motif fini et avance au suivant. */
  function finirMotif(carnet, cible) {
    carnet.grues += cible;
    carnet.motif = (carnet.motif + 1) % MOTIFS_PAR_NUIT;
    const nuitFinie = carnet.motif === 0;
    if (nuitFinie) carnet.nuit++;
    return { nuitFinie };
  }

  /** Mille grues attrapées et pas encore de vœu : il attend, même si la page a été fermée entre-temps. */
  const voeuDu = (carnet) => Math.floor(carnet.grues / VOEU) > carnet.voeux;

  function exaucer(carnet) {
    carnet.voeux = Math.floor(carnet.grues / VOEU);
  }

  function repartir(carnet) {
    return { ...neuf(), partie: carnet.partie + 1, son: carnet.son };
  }

  /** Vrai si `a` est plus avancé que `b` : une partie recommencée d'abord, puis les grues, puis les vœux. */
  function devance(a, b) {
    if (!b) return a.partie > 1 || a.grues > 0;
    const cle = ['partie', 'grues', 'voeux'].find((c) => a[c] !== b[c]);
    return cle !== undefined && a[cle] > b[cle];
  }

  /** De deux progressions, garde la plus avancée ; le réglage du son reste celui d'ici. */
  function fusionner(ici, ailleurs) {
    const autre = verifier(ailleurs);
    if (!autre || !devance(autre, ici)) return ici;
    const vus = autre.partie === ici.partie ? [...new Set([...ici.vus, ...autre.vus])] : autre.vus;
    return { ...autre, son: ici.son, vus };
  }

  function creerMemoire(stockage) {
    let lu = null;
    try {
      lu = verifier(JSON.parse(stockage.getItem(CLE)));
    } catch { /* sauvegarde absente, illisible ou interdite : on repart d'un carnet neuf */ }
    return {
      carnet: lu || neuf(),
      envoyer: null,
      /** À appeler après chaque changement. */
      garder() {
        try {
          stockage.setItem(CLE, JSON.stringify(this.carnet));
        } catch { /* navigation privée : la partie continue, sans sauvegarde */ }
        return this.envoyer?.();
      },
    };
  }

  /**
   * Relie le carnet à la sauvegarde en ligne de claude.ai, si la page y tourne.
   * On relit toujours avant d'écrire : la progression la plus avancée gagne, d'où qu'elle vienne.
   */
  async function brancher(memoire, claude, quandRepris = () => {}) {
    try {
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      const id = db && await user?.id();
      if (!id) return;
      const page = db.doc(`data/users/${id}/progression`);

      const synchroniser = async () => {
        const lue = await page.get();
        const enLigne = verifier(lue.data());
        const meilleur = fusionner(memoire.carnet, enLigne);
        if (meilleur !== memoire.carnet) {
          memoire.carnet = meilleur;
          quandRepris();
        } else if (!lue.metadata.fromCache && devance(memoire.carnet, enLigne)) {
          await page.set({ ...memoire.carnet });
        }
      };

      await synchroniser();
      // Une écriture à la fois ; un échec n'empêche pas la suivante.
      let file = Promise.resolve();
      memoire.envoyer = () => {
        file = file.then(synchroniser).catch(() => {});
        return file;
      };
    } catch { /* pas de sauvegarde en ligne ici : celle du navigateur suffit */ }
  }

  racine.Carnet = { VOEU, neuf, finirMotif, voeuDu, exaucer, repartir, fusionner, creerMemoire, brancher };
})(globalThis);
