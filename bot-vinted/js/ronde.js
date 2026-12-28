/*
 * La ronde : un passage sur toutes les recherches. Le bot lit les nouvelles annonces, repère les affaires, vérifie
 * qu'elles sont encore en vente, et prévient.
 */

import { apprendre, jugerEntreElles, MINIMUM, mots } from './cote.js';
import { lireLien, Refus } from './vinted.js';

const MINUTE = 60_000;
/** Pages de 96 annonces lues au plus par recherche et par passage. */
const PAGES_MAX = 5;
/** Le premier passage découvre des centaines d'annonces d'un coup : il ne signale que les meilleures. */
const PREMIERES = 3;
/** Quand Vinted refuse de répondre, le bot s'arrête, deux fois plus longtemps à chaque nouveau refus. */
const REPOS_MIN = 10 * MINUTE;
const REPOS_MAX = 120 * MINUTE;
/** Vinted garde ses résultats deux minutes environ : revenir plus tôt ne montre rien de neuf. */
const PAUSE_MIN = 2;
/** Passages ratés d'affilée avant de prévenir : un silence ne doit pas passer pour une absence d'affaires. */
const PATIENCE = 3;

const heure = (instant) => new Date(instant).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const economie = ({ annonce, avis }) => avis.habituel - annonce.prix;
const compter = (nombre, nom) => `${nombre || 'aucune'} ${nom}${nombre > 1 ? 's' : ''}`;

/** Vérifie les réglages et complète ceux qui manquent. Une faute de frappe ne doit pas donner un bot qui ne signale jamais rien. */
export function lireReglages({ recherches, motsExclus = [], remise = 40, gain = 10, selection = 5, pause = 3 }) {
  if (!recherches?.length) throw new Error('Il faut au moins une recherche.');
  for (const [nom, valeur] of Object.entries({ remise, gain, selection, pause })) {
    if (typeof valeur !== 'number' || !(valeur >= 0)) throw new Error(`« ${nom} » doit être un nombre, sans guillemets.`);
  }
  if (!Array.isArray(motsExclus)) throw new Error('« motsExclus » doit être une liste de mots entre crochets.');
  const cibles = recherches.map(({ nom, lien }, rang) => {
    const cible = lireLien(lien);
    return { nom: nom ?? cible.demande.get('search_text') ?? `Recherche ${rang + 1}`, lien, ...cible };
  });
  return { cibles, motsExclus, remise, gain, selection, pause: Math.max(PAUSE_MIN, pause) };
}

/** Prépare la ronde. Chaque appel de la fonction rendue fait un passage, et dit combien de ms attendre avant le suivant. */
export function creerRonde({ reglages, vinted, memoire, canaux, afficher }) {
  const exclus = reglages.motsExclus.map((expression) => ` ${mots(expression).join(' ')} `);
  let refus = 0; // refus de Vinted d'affilée
  let rates = 0; // passages sans aucune réponse, d'affilée
  let fichesDes = 0; // l'heure à partir de laquelle on peut relire des pages d'annonces

  async function prevenir(envoyer) {
    for (const canal of canaux) {
      try {
        await envoyer(canal);
      } catch (erreur) {
        afficher(`${canal.nom} : ${erreur.message}.`);
      }
    }
  }

  /** Les annonces d'une recherche, de la plus récente à la plus ancienne, jusqu'à en retrouver une déjà vue. */
  async function lire(cible, vues) {
    const annonces = new Map();
    for (let page = 1; page <= PAGES_MAX; page++) {
      const lues = await vinted.chercher(cible, page);
      for (const annonce of lues) annonces.set(annonce.id, annonce);
      if (!lues.length || vues.has(lues.at(-1).id)) break;
    }
    return [...annonces.values()];
  }

  /** La description, et si l'annonce est encore en vente. Si Vinted ne veut pas la montrer, on signale l'affaire sans. */
  async function lireFiche(annonce) {
    try {
      if (Date.now() >= fichesDes) return await vinted.lireFiche(annonce);
    } catch (erreur) {
      if (erreur instanceof Refus) fichesDes = Date.now() + Math.max(erreur.repos, 60 * MINUTE);
    }
    return { description: '', disponible: true };
  }

  const signalable = ({ id, titre }) => {
    const texte = ` ${mots(titre).join(' ')} `;
    return !memoire.dejaSignalee(id) && !exclus.some((expression) => texte.includes(expression));
  };

  async function surveiller(cible) {
    const connues = memoire.connues(cible.lien);
    const premier = !connues.length;
    const annonces = await lire(cible, new Set(connues.map((a) => a.id)));
    const aJuger = memoire.retenir(cible.lien, annonces);
    if (premier) {
      afficher(`${cible.nom} : ${compter(annonces.length, 'annonce')} pour apprendre les prix.`
        + (annonces.length < MINIMUM ? ` C'est trop peu, il en faut ${MINIMUM} : élargis cette recherche.` : ''));
    }

    const juger = apprendre(connues);
    const avis = premier ? jugerEntreElles(aJuger, reglages) : aJuger.map((annonce) => juger(annonce, reglages));
    const affaires = aJuger
      .map((annonce, rang) => ({ recherche: cible.nom, annonce, avis: avis[rang] }))
      .filter(({ annonce, avis }) => avis?.bonne && signalable(annonce))
      .sort((a, b) => economie(b) - economie(a));

    let signalees = 0;
    for (const affaire of affaires) {
      if (premier && signalees === PREMIERES) break;
      const { description, disponible } = await lireFiche(affaire.annonce);
      if (!disponible) continue;
      memoire.signaler(affaire.annonce.id);
      await prevenir((canal) => canal.envoyer({ ...affaire, description }));
      signalees++;
    }
    return { nouvelles: aJuger.length, signalees };
  }

  return async function ronde() {
    const total = { nouvelles: 0, signalees: 0 };
    let reponses = 0, probleme;
    for (const cible of reglages.cibles) {
      try {
        const { nouvelles, signalees } = await surveiller(cible);
        total.nouvelles += nouvelles;
        total.signalees += signalees;
        reponses++;
      } catch (erreur) {
        probleme = erreur;
        afficher(`${cible.nom} : ${erreur.message}.`);
        if (erreur instanceof Refus) break;
      }
    }
    memoire.enregistrer();

    if (reponses) {
      if (rates >= PATIENCE) await prevenir((canal) => canal.dire('Vinted répond de nouveau : la surveillance repart.'));
      rates = 0;
    } else if (++rates === PATIENCE) {
      await prevenir((canal) => canal.dire(`Je n'arrive plus à lire Vinted. ${probleme.message}. Je continue d'essayer, et je te dirai quand ça repart.`));
    }

    refus = probleme instanceof Refus ? refus + 1 : 0;
    const attente = refus
      ? Math.max(probleme.repos, Math.min(REPOS_MAX, REPOS_MIN * 2 ** (refus - 1)))
      : reglages.pause * MINUTE;
    const suite = refus ? 'Je laisse Vinted tranquille jusqu\'à' : 'Prochain passage à';
    afficher(`${heure(Date.now())}  ${compter(total.nouvelles, 'nouvelle')}, ${compter(total.signalees, 'affaire')}. ${suite} ${heure(Date.now() + attente)}.`);
    return attente;
  };
}
