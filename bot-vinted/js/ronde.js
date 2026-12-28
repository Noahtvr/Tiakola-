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
/** Vinted ferme ses pages d'annonces à qui en ouvre trop : pendant les essais, à partir de la 26e en un quart d'heure. */
const FICHES_MAX = 20;
const FICHES_DUREE = 15 * MINUTE;
/** Sur ces vingt pages, cinq restent libres pour les affaires pressées. */
const FICHES_LIBRES = 5;
/** Annonces prometteuses gardées au plus. Les dernières sont rarement de vraies affaires. */
const ATTENTE_MAX = 40;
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
  const cibles = new Map(reglages.cibles.map((cible) => [cible.lien, cible]));
  const exclus = reglages.motsExclus.map((expression) => ` ${mots(expression).join(' ')} `);
  let refus = 0; // refus de Vinted d'affilée
  let rates = 0; // passages sans aucune réponse, d'affilée
  let fichesDes = 0; // l'heure à partir de laquelle on peut relire des pages d'annonces
  let ouvertures = []; // l'heure des dernières pages d'annonces ouvertes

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
    if (Date.now() < fichesDes) return { description: '', disponible: true };
    ouvertures.push(Date.now());
    try {
      return await vinted.lireFiche(annonce);
    } catch (erreur) {
      if (erreur instanceof Refus) {
        fichesDes = Date.now() + Math.max(erreur.repos, REPOS_FICHES);
        afficher(`Vinted ne montre plus ses pages d'annonces jusqu'à ${heure(fichesDes)} environ. D'ici là, les nouvelles affaires arrivent sans vérification.`);
      }
    }
    return { description: '', disponible: true };
  }

  /** L'avis sur une annonce face à celles de même catégorie, même marque et même état. Rien si on n'en trouve pas assez, ou si Vinted est en panne. */
  async function comparer(cible, annonce, fiche) {
    if (!fiche.categorie) return null;
    try {
      for (const texte of [true, false]) {
        const trouvees = await vinted.chercher(comparables(cible, annonce, fiche, { texte }));
        const avis = apprendre(trouvees.filter(({ id }) => id !== annonce.id), { semblables: true })(annonce);
        if (avis) return avis;
      }
    } catch (erreur) {
      if (erreur instanceof Refus) throw erreur;
    }
    return null;
  }

  const signalable = ({ prixMin, prixMax }, { titre, prixAffiche }) => {
    const texte = ` ${mots(titre).join(' ')} `;
    return prixAffiche >= prixMin && prixAffiche <= prixMax && !exclus.some((expression) => texte.includes(expression));
  };

  /** Vérifie une annonce prometteuse et la signale si elle tient. Rend le nombre d'alertes, 1 ou 0, ou null si elle doit attendre. */
  async function verifier({ lien, annonce, avis, pressee }) {
    if (memoire.dejaSignalee(annonce.id)) return 0;
    const cible = cibles.get(lien);
    const fiche = await lireFiche(annonce);
    if (!pressee && Date.now() < fichesDes) return null; // Vinted vient de fermer ses pages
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

  /** Lit une recherche et met ses annonces prometteuses en attente. Rend le nombre de nouvelles annonces. */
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
    memoire.attente.push(...aJuger
      .map((annonce, rang) => ({ lien: cible.lien, annonce, avis: avis[rang] }))
      .filter(({ avis }) => avis && bonneAffaire(avis, elargir(reglages)))
      // Une nouvelle annonce déjà sous les seuils peut partir en quelques minutes. Celles du premier passage étaient là avant.
      .map((prometteuse) => ({ ...prometteuse, pressee: !premier && bonneAffaire(prometteuse.avis, reglages) })));
    return aJuger.length;
  }

  /**
   * Range la file d'attente : les pressées, puis la meilleure annonce de chaque recherche, puis la deuxième de chacune…
   * La meilleure a le plus gros rabais, pas la plus grosse économie : les prix élevés sont les plus mal estimés.
   */
  function ranger() {
    const placees = new Map(); // lien → combien d'annonces de cette recherche ont déjà une place
    memoire.attente = memoire.attente
      .filter(({ lien, annonce }) => cibles.has(lien) && signalable(cibles.get(lien), annonce))
      .sort((a, b) => b.pressee - a.pressee || b.avis.rabais - a.avis.rabais)
      .map((prometteuse) => {
        const tour = placees.get(prometteuse.lien) ?? 0;
        placees.set(prometteuse.lien, tour + 1);
        return { ...prometteuse, tour };
      })
      .sort((a, b) => b.pressee - a.pressee || a.tour - b.tour)
      .slice(0, ATTENTE_MAX);
  }

  /** Si Vinted a fermé ses pages, les pressées partent sans vérification. Les autres attendent. */
  function peutPasser({ pressee }) {
    if (Date.now() < fichesDes) return pressee;
    ouvertures = ouvertures.filter((instant) => instant > Date.now() - FICHES_DUREE);
    return ouvertures.length < FICHES_MAX - (pressee ? 0 : FICHES_LIBRES);
  }

  return async function ronde() {
    const total = { nouvelles: 0, signalees: 0 };
    let reponses = 0, probleme;
    for (const cible of reglages.cibles) {
      try {
        total.nouvelles += await surveiller(cible);
        reponses++;
      } catch (erreur) {
        probleme = erreur;
        afficher(`${cible.nom} : ${erreur.message}.`);
        if (erreur instanceof Refus) break;
      }
    }
    ranger();
    try {
      const { attente } = memoire;
      while (!(probleme instanceof Refus) && attente.length && peutPasser(attente[0])) {
        const signalee = await verifier(attente[0]);
        if (signalee === null) break;
        total.signalees += signalee;
        attente.shift();
      }
    } catch (erreur) {
      probleme = erreur;
      afficher(`${erreur.message}.`);
    }
    memoire.enregistrer();

    if (reponses) {
      if (rates >= PATIENCE) await prevenir((canal) => canal.dire('Vinted répond de nouveau : la surveillance repart.'));
      rates = 0;
    } else if (++rates === PATIENCE) {
      await prevenir((canal) => canal.dire(`Je n'arrive plus à lire Vinted. ${probleme.message}. Je continue d'essayer, et je te dirai quand ça repart.`));
    }

    refus = probleme instanceof Refus ? refus + 1 : 0;
    const repos = refus
      ? Math.max(probleme.repos, Math.min(REPOS_MAX, REPOS_MIN * 2 ** (refus - 1)))
      : reglages.pause * MINUTE;
    const suite = refus ? 'Je laisse Vinted tranquille jusqu\'à' : 'Prochain passage à';
    afficher(`${heure(Date.now())}  ${compter(total.nouvelles, 'nouvelle')}, ${compter(total.signalees, 'affaire')}. ${suite} ${heure(Date.now() + repos)}.`);
    return repos;
  };
}
