/*
 * Un faux Vinted, sur cette machine, qui se comporte comme le vrai depuis septembre 2026 :
 * la page d'accueil donne un jeton, l'API l'exige, et chaque annonce a la structure complète d'une vraie réponse.
 */
import { createServer } from 'node:http';

const euros = (montant) => ({ amount: montant.toFixed(2), currency_code: 'EUR' });

/** Une annonce telle que l'API la renvoie. `prix` est le prix demandé ; Vinted ajoute 0,70 € + 5 %. */
export function annonceBrute({ id, titre, prix, marque = '', taille = '', etat = 'Très bon état', ...reste }) {
  const frais = Math.round((0.7 + prix * 0.05) * 100) / 100;
  const photo = {
    id: 1, image_no: 1, is_main: true, width: 600, height: 800, dominant_color: '#70716C', dominant_color_opaque: '#D4D4D3',
    url: `https://images1.vinted.net/t/${id}/f800/1.webp?s=abc`, full_size_url: `https://images1.vinted.net/tc/${id}/1.webp?s=abc`,
    high_resolution: { id: String(id), orientation: null }, thumbnails: [], extra: {},
  };
  return {
    id, title: titre, url: `/items/${id}-annonce`, price: euros(prix), service_fee: euros(frais), total_item_price: euros(prix + frais),
    item_box: {
      item_id: id, first_line: marque || titre, second_line: [taille, etat].filter(Boolean).join(' · '),
      accessibility_label: titre, exposures: [], ff_exposures: [],
    },
    photo, photos: [photo], user: { id: 1000001, login: 'vendeur', business: false },
    favourite_count: 0, view_count: 0, is_favourite: false, promoted: false, content_source: 'search',
    show_1st_time_seller_discount: false, search_tracking_params: { score: 1 }, ...reste,
  };
}

/**
 * La page publique d'une annonce, réduite à ce que le bot y lit. Comme sur le vrai site, une annonce vendue
 * n'a plus de bloc ld+json : seul l'état de la page (du JSON dans une chaîne) dit qu'on ne peut plus l'acheter.
 */
const pageAnnonce = ({ description, vendue = false, reservee = false }) => {
  const enVente = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Product', name: 'annonce', description,
    offers: { '@type': 'Offer', price: 10, priceCurrency: 'EUR', availability: 'InStock' },
  })}</script>`;
  const etat = JSON.stringify(JSON.stringify({ can_buy: !vendue && !reservee, instant_buy: !vendue, is_reserved: reservee, is_hidden: false }));
  return `<!DOCTYPE html><html><head><meta property="og:title" content="annonce | Vinted"/>${vendue ? '' : enVente}</head>`
    + `<body><script>self.__next_f.push([1,${etat}])</script></body></html>`;
};

export async function ouvrirFauxVinted(t) {
  const faux = {
    adresse: '',
    /** search_text → annonces brutes, la plus récente en premier ; ou un nombre : le statut de l'erreur à renvoyer. */
    rayons: {},
    /** id → { description, vendue, reservee } ; sans fiche, la page répond 404. */
    fiches: {},
    /** Ce qui a été demandé, dans l'ordre : { chemin, params, entetes, quand }. */
    recu: [],
    /** Chemin → réponse imposée { statut, entetes, corps }, ou { coupure: true } pour couper en pleine réponse. */
    pannes: {},
    jeton: 'jeton-1',
    accueils: 0,
    demandes: (chemin) => faux.recu.filter((r) => r.chemin === chemin),
  };

  const serveur = createServer((requete, reponse) => {
    const url = new URL(requete.url, 'http://faux');
    faux.recu.push({ chemin: url.pathname, params: Object.fromEntries(url.searchParams), entetes: requete.headers, quand: Date.now() });
    const repondre = (statut, corps, entetes = {}) => {
      reponse.writeHead(statut, entetes);
      reponse.end(typeof corps === 'string' ? corps : JSON.stringify(corps));
    };

    const panne = faux.pannes[url.pathname];
    if (panne?.coupure) {
      reponse.writeHead(200);
      reponse.write('{"items":[');
      return setTimeout(() => requete.destroy(), 10);
    }
    if (panne) return repondre(panne.statut, panne.corps ?? '', panne.entetes);

    if (url.pathname === '/') {
      faux.accueils++;
      // Le vrai site efface d'abord le jeton, puis en donne un neuf, dans la même réponse.
      return repondre(200, '<html lang="fr-FR"></html>', { 'set-cookie': [
        'access_token_web=; path=/; max-age=0', `access_token_web=${faux.jeton}; path=/; secure; HttpOnly`,
        'anon_id=0000-1111; path=/', 'anonymous-iso-locale=fr-FR; path=/',
      ] });
    }

    if (url.pathname === '/svc-catalogue/items') {
      if (!requete.headers.cookie?.includes(`access_token_web=${faux.jeton}`)) {
        return repondre(401, { code: 'UNAUTHORIZED', message: 'Invalid token' });
      }
      const page = Number(url.searchParams.get('page') ?? 1);
      const parPage = Number(url.searchParams.get('per_page'));
      const rayon = faux.rayons[url.searchParams.get('search_text')] ?? [];
      if (typeof rayon === 'number') return repondre(rayon, '');
      return repondre(200, {
        items: rayon.slice((page - 1) * parPage, page * parPage),
        pagination: { current_page: page, per_page: parPage, time: 1793318912, total_entries: rayon.length, total_pages: Math.ceil(rayon.length / parPage) },
        search_tracking_params: {},
      });
    }

    const fiche = faux.fiches[/^\/items\/(\d+)/.exec(url.pathname)?.[1]];
    return fiche ? repondre(200, pageAnnonce(fiche)) : repondre(404, '');
  });

  await new Promise((pret) => serveur.listen(0, '127.0.0.1', pret));
  t.after(() => { serveur.closeAllConnections(); serveur.close(); });
  faux.adresse = `http://127.0.0.1:${serveur.address().port}`;
  return faux;
}
