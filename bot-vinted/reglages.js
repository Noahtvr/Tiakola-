/*
 * Les réglages du bot. Change ce que tu veux, enregistre, puis relance le bot (Ctrl+C, puis node bot.js).
 */
export default {
  // Ce que le bot surveille : voici cinq exemples, à remplacer par les tiens. Fais ta recherche sur vinted.fr avec tes
  // filtres (catégorie, marque, taille, état, prix maximum…), puis copie ici l'adresse de la page.
  recherches: [
    { nom: "Jean Levi's 501", lien: "https://www.vinted.fr/catalog?search_text=501&catalog[]=183&catalog[]=257&brand_ids[]=10" },
    { nom: "Veste Barbour", lien: "https://www.vinted.fr/catalog?catalog[]=1037&catalog[]=1206&brand_ids[]=46805" },
    { nom: "Polaire Patagonia", lien: "https://www.vinted.fr/catalog?catalog[]=1086&catalog[]=1858&brand_ids[]=90804" },
    { nom: "Dr. Martens 1460", lien: "https://www.vinted.fr/catalog?search_text=1460&brand_ids[]=309" },
    { nom: "Cocotte Le Creuset", lien: "https://www.vinted.fr/catalog?catalog[]=3507&brand_ids[]=448540" },
  ],

  // Une annonce est signalée quand elle remplit ces trois conditions à la fois.
  // Trop d'alertes ? Augmente remise ou gain. Pas assez ? Baisse-les.
  remise: 40, //    au moins 40 % moins chère que d'habitude
  gain: 10, //      et au moins 10 € moins chère
  selection: 5, //  et parmi les 5 % d'annonces les plus en dessous de leur prix habituel

  // Une annonce dont le titre contient un de ces mots n'est jamais signalée (accents et majuscules n'y changent rien).
  motsExclus: [
    "réservé", "réservée", "vendu", "vendue", "reserved", "sold", "recherche", "cherche",
    "troué", "trouée", "taché", "tachée", "abîmé", "abîmée", "déchiré", "déchirée", "cassé", "cassée",
    "HS", "en panne", "pour pièces", "à réparer", "boîte vide", "boîte seule",
    "réplique", "contrefaçon", "fake", "copie", "imitation",
  ],

  // Minutes entre deux passages (2 au minimum : Vinted ne rafraîchit pas ses résultats plus vite).
  pause: 3,
};
