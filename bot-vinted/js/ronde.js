/*
 * La ronde : un passage sur toutes les recherches. Le bot lit les nouvelles annonces et repère celles qui ont l'air d'une
 * affaire. Il vérifie les plus prometteuses une par une : encore en vente ? moins chère aussi que les annonces de même
 * catégorie, même marque et même état ? Puis il prévient.
 */

import { apprendre, bonneAffaire, jugerEntreElles, MINIMUM, mots } from './cote.js';
import { comparables, lireLien, Refus } from './vinted.js';

const MINUTE = 60_000;
/** Pages de 96 annonces lues au plus par recherche et par passage. */
const PAGES_MAX = 5;
/** Annonces vérifiées au plus par recherche et par passage. Vinted refuse vite celui qui ouvre trop de pages d'annonces. */
const VERIFIEES = 4;
/** Les suivantes attendent, dix au plus : à chaque passage, la meilleure d'entre elles est vérifiée en plus des nouvelles. */
const ATTENTE_MAX = 10;
/** Les plus gros rabais d'abord. Pas les plus grosses économies : les prix élevés sont les plus mal estimés. */
const parRabais = (a, b) => b.avis.rabais - a.avis.rabais;
/** Le choix de celles à vérifier est plus large que les réglages : à ce stade, le prix habituel est mal connu. */
const elargir = ({ remise, gain, selection }) => ({ remise: 0.75 * remise, gain: 0.75 * gain, selection: 3 * selection });
/** Quand Vinted refuse de répondre, le bot s'arrête, deux fois plus longtemps à chaque nouveau refus. */
const REPOS_MIN = 10 * MINUTE;
const REPOS_MAX = 120 * MINUTE;
/** Les pages d'annonces se ferment avant les recherches. Elles rouvrent en vingt minutes. */
const REPOS_FICHES = 20 * MINUTE;
/** Vinted garde ses résultats deux minutes environ : revenir plus tôt ne montre rien de neuf. */
const PAUSE_MIN = 2;
/** Passages ratés d'affilée avant de prévenir : un silence ne doit pas passer pour une absence d'affaires. */
const PATIENCE = 3;

const heure = (instant) => new Date(instant).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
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
  const attentes = new Map(); // recherche → les annonces prometteuses qui attendent d'être vérifiées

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

  /** La page de l'annonce. Si Vinted ne veut pas la montrer, on fait sans. */
  async function lireFiche(annonce) {
    try {
      if (Date.now() >= fichesDes) return await vinted.lireFiche(annonce);
    } catch (erreur) {
      if (erreur instanceof Refus) fichesDes = Date.now() + Math.max(erreur.repos, REPOS_FICHES);
    }
    return { description: '', disponible: true };
  }

  /** L'avis sur une annonce face à celles de même catégorie, même marque et même état. Rien si on n'en trouve pas assez. */
  async function comparer(cible, annonce, fiche) {
    if (!fiche.categorie) return null;
    try {
      for (const texte of [true, false]) {
        const trouvees = await vinted.chercher(comparables(cible, annonce, fiche, { texte }));
        const avis = apprendre(trouvees.filter(({ id }) => id !== annonce.id), { semblables: true })(annonce);
        if (avis) return avis;
      }
    } catch { /* Vinted n'a pas répondu : on fait sans. */ }
    return null;
  }

  const signalable = ({ prixMin, prixMax }, { titre, prixAffiche }) => {
    const texte = ` ${mots(titre).join(' ')} `;
    return prixAffiche >= prixMin && prixAffiche <= prixMax && !exclus.some((expression) => texte.includes(expression));
  };

  /** Vérifie une annonce prometteuse et la signale si elle tient. Rend le nombre d'alertes : 1 ou 0. */
  async function verifier(cible, { annonce, avis }) {
    if (memoire.dejaSignalee(annonce.id)) return 0;
    const fiche = await lireFiche(annonce);
    if (!fiche.disponible) return 0;
    const comparaison = await comparer(cible, annonce, fiche);
    const definitif = comparaison ?? avis;
    if (!bonneAffaire(definitif, reglages)) return 0;
    memoire.signaler(annonce.id);
    await prevenir((canal) => canal.envoyer({
      recherche: cible.nom, annonce, avis: definitif, verifiee: Boolean(comparaison), description: fiche.description,
    }));
    return 1;
  }

  async function surveiller(cible) {
    const connues = memoire.connues(cible.lien);
    const premier = !connues.length;
    const annonces = await lire(cible, new Set(connues.map((a) => a.id)));
    const aJuger = memoire.retenir(cible.lien, annonces);
    if (premier) {
      afficher(`${cible.nom} : ${compter(annonces.length, 'annonce')} pour apprendre les prix.`
        + (annonces.length < MINIMUM ? ` C'est trop peu, il en faut ${MINIMUM} : élargis cette recherche.` : ''));
    }

    let avis = [];
    if (premier) avis = jugerEntreElles(aJuger);
    else if (aJuger.length) avis = aJuger.map(apprendre(connues));
    const prometteuses = aJuger
      .map((annonce, rang) => ({ annonce, avis: avis[rang] }))
      .filter(({ annonce, avis }) => avis && bonneAffaire(avis, elargir(reglages)) && signalable(cible, annonce))
      .sort(parRabais);

    let signalees = 0;
    for (const prometteuse of prometteuses.splice(0, VERIFIEES)) signalees += await verifier(cible, prometteuse);
    const enAttente = attentes.get(cible) ?? [];
    if (enAttente.length && Date.now() >= fichesDes) signalees += await verifier(cible, enAttente.shift());
    attentes.set(cible, [...enAttente, ...prometteuses].sort(parRabais).slice(0, ATTENTE_MAX));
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
