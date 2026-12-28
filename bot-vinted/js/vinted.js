/*
 * Tout ce qui parle à Vinted : un lien de recherche devient une demande, une réponse devient des annonces.
 * Le bot lit Vinted en visiteur anonyme. Il ne se connecte à aucun compte et n'achète rien.
 */

import { setTimeout as dormir } from 'node:timers/promises';

/** Le bot dit ce qu'il est, sans se faire passer pour un navigateur. */
const AGENT = 'bot-bonnes-affaires/1.0 (usage personnel)';
const DELAI_MAX = 20_000;

/** Ce que toute recherche demande : les annonces les plus récentes, 96 par page. */
const BASE = { order: 'newest_first', per_page: '96' };
/** Le numéro de chaque état dans les filtres de Vinted. */
const ETATS = { 'Neuf avec étiquette': '6', 'Neuf sans étiquette': '1', 'Très bon état': '2', 'Bon état': '3', Satisfaisant: '4' };

/**
 * L'adresse d'une recherche, telle que copiée dans le navigateur → la demande à envoyer à l'API. Les prix du lien n'en
 * font pas partie : le bot apprendrait que rien ne dépasse le maximum. Ils disent seulement quoi signaler.
 */
export function lireLien(lien) {
  const url = URL.canParse(lien) ? new URL(lien) : null;
  const site = /^(?:www\.|m\.)?(vinted\.(?:[a-z]{2}|co\.uk))$/.exec(url?.hostname)?.[1];
  if (!site) throw new Error(`« ${lien} » n'est pas un lien vers un site Vinted européen.`);

  const demande = new URLSearchParams(BASE);
  const listes = new Map();
  const ajouter = (nom, id) => listes.set(nom, [...(listes.get(nom) ?? []), id]);

  const chemin = /^\/(catalog|brand)\/(\d+)/.exec(url.pathname);
  if (chemin) ajouter(chemin[1], chemin[2]);
  for (const [cle, valeur] of url.searchParams) {
    const liste = /^(catalog|\w+(?=_ids))(?:_ids)?(?:\[\])?$/.exec(cle)?.[1];
    if (liste) ajouter(liste, valeur);
    else if (cle === 'search_text') demande.set(cle, valeur);
  }
  for (const [nom, ids] of listes) demande.set(`attribute_ids[${nom}]`, ids.join(','));

  if (demande.size === 2) {
    throw new Error(`« ${lien} » ne contient aucune recherche. Fais ta recherche sur Vinted, puis copie l'adresse de la page de résultats.`);
  }
  const prix = (cle) => Number(url.searchParams.get(cle)?.replace(',', '.')) || 0;
  return { site, demande, prixMin: prix('price_from'), prixMax: prix('price_to') || Infinity };
}

/**
 * La recherche des annonces comparables à celle-ci : même catégorie, même marque, même état, et les mots de la recherche
 * d'origine sauf si `texte` est faux. Un état écrit dans une autre langue que le français n'est pas filtré.
 */
export function comparables({ site, demande }, { etat }, { categorie, marque }, { texte = true } = {}) {
  const filtres = {
    search_text: texte && demande.get('search_text'),
    'attribute_ids[catalog]': categorie, 'attribute_ids[brand]': marque, 'attribute_ids[status]': ETATS[etat],
  };
  return { site, demande: new URLSearchParams(Object.entries({ ...BASE, ...filtres }).filter(([, valeur]) => valeur)) };
}

/** Vinted ne veut pas répondre. On ne contourne pas, on n'insiste pas : `repos` dit combien de ms il demande d'attendre. */
export class Refus extends Error {
  constructor(message, repos = 0) {
    super(message);
    this.repos = repos;
  }
}

const A_METTRE_A_JOUR = 'Vinted a changé son site : le bot doit être mis à jour';

function lireJson(texte) {
  try {
    return JSON.parse(texte);
  } catch {
    return null;
  }
}

/** Une annonce de l'API, réduite à ce que le bot utilise. Rend null si elle n'a pas de prix. */
function lireAnnonce(brute, site) {
  const prix = Number(brute.total_item_price?.amount ?? brute.price?.amount);
  if (!(prix > 0)) return null;
  const titre = brute.title.trim();
  // Première ligne : la marque, ou le titre s'il n'y en a pas. Seconde : « taille · état », ou l'état seul.
  const marque = brute.item_box?.first_line ?? '';
  const details = (brute.item_box?.second_line ?? '').split(' · ');
  // Quand le titre est juste la marque, le libellé complet tranche : « Barbour, marque: Barbour, état: … ».
  const sansMarque = marque.trim() === titre && !brute.item_box?.accessibility_label?.includes(`: ${titre},`);
  return {
    id: brute.id,
    titre,
    marque: sansMarque ? '' : marque,
    taille: details.length > 1 ? details[0] : '',
    etat: details.at(-1),
    prix, // protection acheteurs comprise, hors livraison
    prixAffiche: Number(brute.price?.amount ?? prix), // celui du vendeur, que filtre Vinted
    devise: brute.price?.currency_code ?? 'EUR',
    photo: brute.photo?.url ?? '',
    lien: new URL(brute.url, `https://www.${site}`).href,
  };
}

/** `adresse` : où joindre un hôte (les tests le détournent). `souffle` : pause minimale entre deux requêtes, en ms. */
export function creerVinted({ adresse = (hote) => `https://${hote}`, souffle = 2500 } = {}) {
  const sessions = new Map();
  let libre = 0;

  async function demander(url, entetes) {
    await dormir(Math.max(0, libre - Date.now()));
    libre = Date.now() + souffle;
    let reponse, texte;
    try {
      reponse = await fetch(url, {
        headers: { 'User-Agent': AGENT, 'Accept-Language': 'fr-FR,fr;q=0.9', ...entetes },
        signal: AbortSignal.timeout(DELAI_MAX),
      });
      texte = await reponse.text();
    } catch (erreur) {
      throw new Error(`Vinted est injoignable (${erreur.cause?.code ?? erreur.name})`);
    }
    const { status: statut, headers } = reponse;
    if (statut === 403 || statut === 429) {
      throw new Refus(`Vinted refuse de répondre (${statut})`, Number(headers.get('retry-after')) * 1000 || 0);
    }
    return { statut, texte, cookies: headers.getSetCookie() };
  }

  /** La page d'accueil donne à chaque visiteur un jeton anonyme, que l'API exige ensuite. */
  async function session(site) {
    if (!sessions.has(site)) {
      const accueil = await demander(`${adresse(`www.${site}`)}/`, { Accept: 'text/html' });
      const cookies = {};
      for (const ligne of accueil.cookies) {
        const [, nom, valeur] = /^([^=]+)=([^;]*)/.exec(ligne);
        if (valeur) cookies[nom] = valeur;
      }
      if (!cookies.access_token_web) throw new Refus('Vinted demande une vérification que le bot ne passe pas');
      sessions.set(site, {
        Cookie: Object.entries(cookies).map((c) => c.join('=')).join('; '),
        Locale: cookies['anonymous-iso-locale'] ?? 'fr-FR',
      });
    }
    return sessions.get(site);
  }

  async function interroger(site, url) {
    const { statut, texte } = await demander(url, { Accept: 'application/json', ...await session(site) });
    const corps = lireJson(texte);
    const expire = statut === 401 || ['UNAUTHORIZED', 100].includes(corps?.code);
    if (expire) sessions.delete(site);
    return { statut: expire ? 401 : statut, corps };
  }

  return {
    /** Une page de résultats (96 annonces au plus), la plus récente en premier. */
    async chercher({ site, demande }, page = 1) {
      const url = `${adresse(`api.${site}`)}/svc-catalogue/items?${demande}&page=${page}`;
      let { statut, corps } = await interroger(site, url);
      if (statut === 401) ({ statut, corps } = await interroger(site, url));

      if (statut === 401) throw new Refus('Vinted refuse le jeton qu’il vient de donner');
      if (statut === 400) throw new Error('Vinted ne comprend pas un filtre de ce lien');
      if (statut === 404) throw new Error(A_METTRE_A_JOUR);
      if (statut !== 200) throw new Error(`Vinted est en panne (${statut})`);
      if (!corps) throw new Refus('Vinted a répondu par une page de vérification');
      if (!Array.isArray(corps.items)) throw new Error(A_METTRE_A_JOUR);

      const annonces = corps.items.map((brute) => lireAnnonce(brute, site)).filter(Boolean);
      return [...new Map(annonces.map((a) => [a.id, a])).values()];
    },

    /** La page publique d'une annonce : sa description, si elle est encore en vente, et les numéros de sa catégorie et de sa marque. */
    async lireFiche({ lien }) {
      const { hostname, pathname } = new URL(lien);
      const { statut, texte } = await demander(adresse(hostname) + pathname, { Accept: 'text/html' });
      const fiche = lireJson(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s.exec(texte)?.[1]);
      // Le reste est dans l'état de la page, du JSON dans une chaîne : \"can_buy\":true. Sans lui, on suppose l'annonce en vente.
      const partie = /can_buy\\?":false/.test(texte) && !/can_buy\\?":true/.test(texte);
      return {
        description: fiche?.description ?? '',
        disponible: !partie && ![404, 410].includes(statut),
        categorie: /catalog_id\\?":\\?"?(\d+)/.exec(texte)?.[1] ?? '',
        marque: /brand_dto\\?":\{\\?"id\\?":\\?"?(\d+)/.exec(texte)?.[1] ?? '',
      };
    },
  };
}
