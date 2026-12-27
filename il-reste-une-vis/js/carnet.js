/*
 * Le carnet : les meubles déjà montés et les réglages de ce téléphone.
 * Gardé dans le navigateur ; sur claude.ai, les meubles le sont aussi en ligne, pour passer d'un appareil à l'autre.
 */
(function (racine) {
  'use strict';

  const { Regles } = racine;
  const CLE = 'il-reste-une-vis';
  const NB_MURS = 6;

  function creer(stockage) {
    let lu = {};
    try {
      lu = JSON.parse(stockage.getItem(CLE)) || {};
    } catch { /* sauvegarde absente, illisible ou interdite : on repart à neuf */ }

    let page = null;
    let file = Promise.resolve();
    let quandChange = () => {};

    const c = {
      nid: Regles.lireNid(lu.nid),
      son: lu.son !== false,
      mur: Number.isInteger(lu.mur) && lu.mur >= 0 && lu.mur < NB_MURS ? lu.mur : -1,
      vus: Array.isArray(lu.vus) ? lu.vus.filter((v) => typeof v === 'string') : [],

      dejaVu: (quoi) => c.vus.includes(quoi),
      marquerVu(quoi) {
        if (!c.vus.includes(quoi)) c.vus.push(quoi);
        garder();
      },
      regler(reglages) {
        Object.assign(c, reglages);
        garder();
      },

      /** Range un meuble qu'on vient de monter. */
      ranger(colis, montage) {
        c.nid[colis] = Regles.lireResultat(montage);
        garder();
        return c.envoyer();
      },

      /** Ajoute ce que l'autre téléphone a monté sans nous. Rend vrai si on a appris quelque chose. */
      accueillir(nid) {
        const fusion = Regles.fusionnerNids(c.nid, Regles.lireNid(nid));
        if (fusion.every((m, i) => m === c.nid[i])) return false;
        c.nid = fusion;
        garder();
        return true;
      },

      /** Relit la sauvegarde en ligne, puis l'écrit s'il manque quelque chose. Une seule à la fois. */
      envoyer() {
        if (page) file = file.then(synchroniser).catch(() => { /* hors ligne : ce sera pour la prochaine fois */ });
        return file;
      },

      async brancher(claude, prevenir = () => {}) {
        try {
          const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
          const id = db && await user?.id();
          if (!id) return;
          page = db.doc(`data/users/${id}/nid`);
          quandChange = prevenir;
          await c.envoyer();
        } catch { /* pas de sauvegarde en ligne ici : celle du navigateur suffit */ }
      },
    };

    async function synchroniser() {
      const lecture = await page.get();
      const enLigne = Regles.lireNid(lecture.data()?.nid);
      if (c.accueillir(enLigne)) quandChange();
      const manque = c.nid.some((m, i) => (m?.quand ?? -1) > (enLigne[i]?.quand ?? -1));
      if (manque && !lecture.metadata.fromCache) await page.set({ nid: c.nid });
    }

    function garder() {
      try {
        stockage.setItem(CLE, JSON.stringify({ nid: c.nid, son: c.son, mur: c.mur, vus: c.vus }));
      } catch { /* navigation privée : on joue sans sauvegarde */ }
    }

    return c;
  }

  racine.Carnet = { creer };
})(globalThis);
