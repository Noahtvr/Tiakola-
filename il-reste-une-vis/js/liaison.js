/*
 * La liaison : comment deux téléphones se trouvent, partagent la même partie et se retrouvent après une coupure.
 * Chaque téléphone ne publie que son propre état, en entier : si un message se perd, le suivant le remplace.
 * Ce fichier ne connaît pas le réseau ; js/salon.js s'en charge.
 */
(function (racine) {
  'use strict';

  const { Regles } = racine;

  const JEU = 'vis-1';
  const COUPURE = 3;       // secondes sans nouvelles avant de dire que l'autre a décroché
  const DESACCORD = 1.5;   // secondes laissées à l'autre pour confirmer qu'on est bien ensemble
  const ABANDON = 3;       // secondes d'absence avant d'accepter quelqu'un d'autre
  const SOSIE = 8;         // secondes avant de changer de nom si une autre page porte le même
  const MEMOIRE = 3 * 3600e3;
  const RETOUR = 15 * 60e3; // au-delà, une page rechargée attend une nouvelle caresse
  const NB_MURS = 6;
  const RANG_MAX = 40;

  const partieVide = () => ({ n: 0, cle: '', colis: -1, lot: 0 });
  /** Où en est quelqu'un dans la partie : son rang (voir Regles.ouEnEstOn), ses fautes, ses choix. */
  const pasVide = (cle = '', rang = 0) => ({ cle, rang, fautes: [], coloris: -1, pieces: [], lampes: [], votes: '', temps: 0, envois: [] });

  /* ---------- Relire ce qui arrive : rien n'est cru sur parole ---------- */

  const entier = (v, min, max, defaut) => (Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : defaut);
  const reel = (v, min, max, defaut) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut);
  const mot = (v, forme) => (typeof v === 'string' && forme.test(v) ? v : '');
  const liste = (v, max, chacun) => (Array.isArray(v) ? v.slice(0, max).map(chacun) : []);
  const objet = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const SIEGE = /^[a-z0-9]{6,12}$/;
  const CLE = /^[a-z0-9]{0,8}$/;
  const couche = ([l, h]) => l > h * 1.15; // comme dans style.css

  function lirePartie(brut) {
    const p = objet(brut);
    return { n: entier(p.n, 0, 1e6, 0), cle: mot(p.cle, CLE), colis: entier(p.colis, -1, 4, -1), lot: entier(p.lot, 0, 999, 0) };
  }

  function lirePas(brut) {
    const p = objet(brut);
    return {
      cle: mot(p.cle, CLE),
      rang: entier(p.rang, 0, RANG_MAX, 0),
      fautes: liste(p.fautes, 12, (f) => entier(f, 0, 3, 0)),
      coloris: entier(p.coloris, -1, Regles.NB_COLORIS - 1, -1),
      pieces: Regles.lirePieces(p.pieces),
      lampes: liste(p.lampes, 6, (v) => entier(v, 0, 1, 0)),
      votes: mot(p.votes, /^[mt]{0,3}$/),
      temps: reel(p.temps, 0, 36000, 0),
      envois: liste(p.envois, 14, (e) => (Array.isArray(e) ? [entier(e[0], 0, 99, 0), entier(e[1], 0, 1000, 500)] : null)),
    };
  }

  /** Remet d'aplomb l'état d'un autre téléphone, ou rend null si ce n'est pas un des nôtres. */
  function lire(brut) {
    const e = objet(brut);
    if (e.jeu !== JEU || !mot(e.siege, SIEGE)) return null;
    const vif = {};
    for (const [cle, v] of Object.entries(objet(e.vif)).slice(0, 16)) if (/^[a-z]{1,8}$/.test(cle) && Number.isFinite(v)) vif[cle] = reel(v, -1e6, 1e6, 0);
    return {
      jeu: JEU,
      siege: e.siege,
      vie: entier(e.vie, 1, 1e6, 1),
      pret: e.pret === 1 ? 1 : 0,
      avec: mot(e.avec, SIEGE),
      echange: entier(e.echange, 0, 1e6, 0),
      mur: entier(e.mur, -1, NB_MURS - 1, -1),
      taille: [0, 1].map((i) => entier(objet(e.taille)[i] ?? e.taille?.[i], 200, 3000, [390, 660][i])),
      libre: { scene: mot(objet(e.libre).scene, /^[a-z]{1,12}$/), h: entier(objet(e.libre).h, 0, 3000, 0) },
      partie: lirePartie(e.partie),
      pas: lirePas(e.pas),
      vif,
      nid: Regles.lireNid(e.nid),
    };
  }

  /* ---------- Un téléphone ---------- */

  function creer({ siege, alea = Math.random, souvenir = null, maintenant = Date.now() }) {
    const nouveauNom = () => Array.from({ length: 8 }, () => Math.floor(alea() * 36).toString(36)).join('');
    const garde = objet(souvenir);
    const valable = mot(garde.siege, SIEGE) && maintenant - garde.quand < MEMOIRE;
    const moi = {
      jeu: JEU,
      siege: valable ? garde.siege : siege,
      vie: valable ? entier(garde.vie, 1, 1e6, 1) + 1 : 1, // une page rechargée passe devant son propre fantôme
      pret: valable && garde.pret === 1 && maintenant - garde.quand < RETOUR ? 1 : 0,
      avec: '',
      echange: valable ? entier(garde.echange, 0, 1e6, 0) : 0,
      mur: valable ? entier(garde.mur, -1, NB_MURS - 1, -1) : -1,
      taille: [390, 660],
      libre: { scene: '', h: 0 },
      partie: valable ? lirePartie(garde.partie) : partieVide(),
      pas: valable ? lirePas(garde.pas) : pasVide(),
      vif: {},
      nid: Regles.lireNid(null),
    };

    let voisins = [];
    let vuEnsemble = -Infinity; // la dernière fois qu'on s'est vus d'accord
    let brouilleDepuis = null;
    let sosieDepuis = null;
    const boudes = new Map();
    const envoye = new Map();

    const l = {
      moi,
      autre: null,        // le dernier état connu de l'autre
      relie: false,
      enFace: false,      // une autre page est ouverte, prête ou non
      seul: false,        // partie jouée sans liaison
      coteSeul: 0,

      /** L'autre téléphone. Avant d'être reliés, on se fie à la page voisine s'il n'y en a qu'une. */
      get voisin() { return l.autre ?? (voisins.length === 1 ? voisins[0] : null); },

      /** 0 à gauche, 1 à droite. */
      get cote() {
        if (l.seul) return l.coteSeul;
        const lui = l.voisin;
        return lui ? (Number(moi.siege > lui.siege) + moi.echange + lui.echange) % 2 : 0;
      },

      /** Le mur d'à côté : -1 si l'autre n'a pas choisi, null si on ne le connaît pas encore. */
      get murVoisin() { return l.voisin?.mur ?? null; },

      /**
       * La place qui existe sur les deux écrans, en largeur, en hauteur et sous le texte. Un dessin à cheval s'y tient :
       * sinon, entre un grand et un petit téléphone, ses moitiés ne se rejoindraient pas. On donne la place qu'on a ici.
       */
      aDeux(scene, large, haut, libre = haut) {
        const ici = Math.max(0, Math.round(libre));
        moi.libre = { scene, h: ici };
        const lui = l.voisin;
        if (!lui || couche(moi.taille) !== couche(lui.taille)) return { l: large, h: haut, libre: ici };
        const [enL, enH] = [0, 1].map((i) => Math.max(0, moi.taille[i] - lui.taille[i]));
        return { l: large - enL, h: haut - enH, libre: lui.libre.scene === scene ? Math.min(ici, lui.libre.h) : Math.max(0, ici - enH) };
      },

      /** L'avancement de l'autre dans cette partie ; celui d'une ancienne partie ne compte pas. */
      get autrePas() {
        return l.autre && l.autre.pas.cle === moi.partie.cle ? l.autre.pas : pasVide(moi.partie.cle);
      },

      get rangCommun() {
        return l.seul ? moi.pas.rang : Math.min(moi.pas.rang, l.autrePas.rang);
      },

      appeler() { moi.pret = 1; },

      detacher() {
        moi.pret = 0;
        moi.avec = '';
        l.relie = false;
        l.autre = null;
        vuEnsemble = -Infinity;
      },

      echanger() { moi.echange++; },

      /** Les états bruts de toutes les autres pages ouvertes. */
      recevoir(bruts, t) {
        const parSiege = new Map();
        let sosie = false;
        for (const brut of bruts) {
          const etat = lire(brut);
          if (!etat) continue;
          if (etat.siege === moi.siege) { sosie = true; continue; }
          const connu = parSiege.get(etat.siege);
          if (!connu || etat.vie > connu.vie) parSiege.set(etat.siege, etat);
        }
        voisins = [...parSiege.values()].sort((a, b) => (a.siege < b.siege ? -1 : 1));
        l.enFace = voisins.length > 0;
        // Un onglet dupliqué porte le même nom que nous : l'un des deux doit en changer.
        sosieDepuis = sosie ? sosieDepuis ?? t : null;
        if (sosieDepuis !== null && t - sosieDepuis > SOSIE && !l.relie) {
          moi.siege = nouveauNom();
          sosieDepuis = null;
        }
      },

      /** À appeler régulièrement : décide avec qui on joue, et à quoi. */
      battre(t) {
        if (l.seul || !moi.pret) { l.relie = false; return; }
        const libre = (v) => v.pret && !v.avec && !(boudes.get(v.siege) > t);

        if (moi.avec) {
          const lui = voisins.find((v) => v.siege === moi.avec);
          if (lui?.pret && lui.avec === moi.siege) {
            l.autre = lui;
            vuEnsemble = t;
            brouilleDepuis = null;
          } else {
            brouilleDepuis ??= t;
            const attente = t - brouilleDepuis;
            if (lui) {
              vuEnsemble = -Infinity;
              const seTait = lui.pret && !lui.avec; // il n'a pas encore répondu
              if (attente > (seTait ? ABANDON : DESACCORD)) {
                if (seTait) boudes.set(lui.siege, t + 5);
                lacher();
              }
            } else if (attente > ABANDON && voisins.some(libre)) {
              lacher();
            }
          }
        }

        if (!moi.avec) {
          // Deux par deux, par ordre de nom. Seul le premier de chaque paire se propose, l'autre répond :
          // comme personne ne se propose à un nom plus petit que le sien, on ne tourne jamais en rond.
          const pretendant = voisins.find((v) => v.pret && v.avec === moi.siege);
          const libres = [...voisins.filter(libre).map((v) => v.siege), moi.siege].sort();
          const place = libres.indexOf(moi.siege);
          moi.avec = pretendant?.siege || (place % 2 === 0 && libres[place + 1]) || '';
          brouilleDepuis = null;
        }

        l.relie = t - vuEnsemble <= COUPURE;
        if (l.relie) accorderLaPartie();
      },

      /* ----- La partie ----- */

      commencer(colis) {
        ouvrir({ colis, lot: Math.floor(alea() * 1000) });
      },

      quitter() {
        l.seul = false;
        ouvrir({ colis: -1, lot: 0 });
      },

      jouerSeul({ colis, lot, cote }) {
        l.detacher();
        l.seul = true;
        l.coteSeul = cote;
        ouvrir({ colis, lot });
      },

      valider(rang) { moi.pas.rang = Math.max(moi.pas.rang, rang); },

      /** Garde ce qu'on a monté à cette étape, pour le dessin et le compte des vis. */
      noter(etape, { fautes = 0, ...reste }) {
        while (moi.pas.fautes.length < etape) moi.pas.fautes.push(0);
        moi.pas.fautes[etape] = fautes;
        Object.assign(moi.pas, reste);
      },

      /* ----- Ce qui part et ce qui reste ----- */

      /** Les morceaux de l'état qui ont changé depuis le dernier appel, ou null. */
      changements() {
        const patch = {};
        for (const [cle, valeur] of Object.entries(moi)) {
          const texte = JSON.stringify(valeur);
          if (envoye.get(cle) === texte) continue;
          envoye.set(cle, texte);
          patch[cle] = valeur;
        }
        return Object.keys(patch).length ? patch : null;
      },

      oublierLesEnvois() { envoye.clear(); },

      souvenir: () => ({ siege: moi.siege, vie: moi.vie, pret: moi.pret, echange: moi.echange, mur: moi.mur, partie: moi.partie, pas: moi.pas, quand: Date.now() }),
    };

    function lacher() {
      moi.avec = '';
      vuEnsemble = -Infinity;
      brouilleDepuis = null;
    }

    function ouvrir({ colis, lot }) {
      const n = Math.max(moi.partie.n, l.autre?.partie.n ?? 0) + 1;
      moi.partie = { n, cle: nouveauNom().slice(0, 6), colis, lot };
      moi.pas = pasVide(moi.partie.cle);
      moi.vif = {};
    }

    /** La partie la plus récente gagne ; si les deux viennent d'en ouvrir une, c'est celle de gauche. */
    function accorderLaPartie() {
      const sienne = l.autre.partie;
      const egales = sienne.n === moi.partie.n;
      if (sienne.n < moi.partie.n || (egales && (sienne.cle === moi.partie.cle || l.cote === 0))) return;
      moi.partie = { ...sienne };
      const rang = l.autre.pas.cle === sienne.cle ? Regles.rangDeReprise(l.autre.pas.rang) : 0;
      moi.pas = pasVide(sienne.cle, rang);
      moi.vif = {};
    }

    return l;
  }

  racine.Liaison = { JEU, NB_MURS, creer, lire };
})(globalThis);
