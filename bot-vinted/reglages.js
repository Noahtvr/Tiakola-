/*
 * Les réglages du bot. Change ce que tu veux, enregistre, puis relance le bot (Ctrl+C, puis node bot.js).
 */
export default {
  // Ce que le bot surveille. Fais ta recherche sur vinted.fr avec tes filtres (taille, marque, état, prix maximum…),
  // puis copie ici l'adresse de la page. Plus une recherche est précise, mieux le bot connaît ses prix.
  recherches: [
    { nom: "Jean Levi's 501", lien: "https://www.vinted.fr/catalog?search_text=levis%20501" },
    { nom: "Veste Barbour", lien: "https://www.vinted.fr/catalog?search_text=veste%20barbour" },
    { nom: "Polaire Patagonia", lien: "https://www.vinted.fr/catalog?search_text=polaire%20patagonia" },
    { nom: "Dr. Martens 1460", lien: "https://www.vinted.fr/catalog?search_text=dr%20martens%201460" },
    { nom: "Cocotte Le Creuset", lien: "https://www.vinted.fr/catalog?search_text=cocotte%20le%20creuset" },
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
