/*
 * Prévenir : chaque bonne affaire s'affiche dans le terminal et part sur les messageries réglées dans alertes.env.
 *
 * Les titres et les descriptions sont écrits par des inconnus. Chaque canal les neutralise à sa façon : ils ne peuvent ni
 * mettre en forme, ni notifier du monde, ni commander le terminal. Les adresses, qui contiennent les clés, ne sortent
 * jamais dans un message d'erreur.
 */

import { setTimeout as dormir } from 'node:timers/promises';

const ESSAIS = 3;
const DELAI_MAX = 20_000;
/** Au-delà, on n'attend pas la messagerie : la surveillance passe avant. */
const ATTENTE_MAX = 60;
/** À partir de ce rabais, en %, l'alerte invite à se méfier. */
const SUSPECT = 75;

const euros = (montant, devise, decimales) => new Intl.NumberFormat('fr-FR', {
  style: 'currency', currency: devise, maximumFractionDigits: decimales,
}).format(montant);

/** Met sur une ligne un texte écrit par un inconnu, sans caractère de commande, et le coupe sans casser d'emoji. */
function couper(texte, longueur) {
  const signes = [...texte.replace(/\s+/g, ' ').replace(/\p{Cc}/gu, '').trim()];
  return signes.length > longueur ? `${signes.slice(0, longueur - 1).join('')}…` : signes.join('');
}

/** Le contenu d'une alerte, en texte brut : chaque canal l'habille. */
function rediger({ recherche, annonce, avis, verifiee, description }) {
  const { titre, prix, devise, marque, taille, etat } = annonce;
  const semblables = marque ? 'même catégorie, marque et état' : 'même catégorie et même état';
  return {
    titre: `−${avis.rabais} % · ${couper(titre, 100)}`,
    prix: `${euros(prix, devise, 2)} au lieu de ${euros(avis.habituel, devise, 0)} environ (protection comprise, hors livraison)`,
    lignes: [
      couper([marque, taille, etat].filter(Boolean).join(' · '), 150),
      avis.rabais >= SUSPECT && 'Prix anormalement bas : contrefaçon, simple accessoire ou annonce piège possible. Regarde bien les photos et les avis du vendeur.',
      description && `« ${couper(description, 300)} »`,
    ].filter(Boolean),
    origine: couper(verifiee
      ? `Moins chère que ${avis.plusCheres} des ${avis.annonces} annonces de ${semblables}. Recherche « ${recherche} ».`
      : `Prix estimé d’après les ${avis.annonces} annonces de la recherche « ${recherche} », sans autre vérification.`, 200),
  };
}

/** Envoie du JSON. Attend et recommence quand la messagerie le demande ou quand elle est en panne. */
async function poster(url, corps, attente) {
  for (let essai = 1; ; essai++) {
    let statut = 0, contenu = {}, probleme;
    try {
      const reponse = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.timeout(DELAI_MAX),
      });
      statut = reponse.status;
      contenu = await reponse.json().catch(() => ({}));
      if (reponse.ok) return contenu;
      probleme = `refus ${statut}${contenu.description ?? contenu.message ? ` : ${contenu.description ?? contenu.message}` : ''}`;
    } catch (erreur) {
      probleme = `injoignable (${erreur.cause?.code ?? erreur.name})`;
    }
    const passager = statut === 0 || statut === 429 || statut >= 500;
    const demandee = contenu.retry_after ?? contenu.parameters?.retry_after ?? 0; // en secondes
    if (!passager || essai === ESSAIS || demandee > ATTENTE_MAX) throw Object.assign(new Error(probleme), { definitif: !passager, statut });
    await dormir(demandee * 1000 || attente * essai);
  }
}

function terminal(afficher) {
  return {
    nom: 'Terminal',
    dire: async (texte) => afficher(texte),
    async envoyer(affaire) {
      const { titre, prix, lignes, origine } = rediger(affaire);
      afficher(`${[titre, prix, ...lignes, origine, affaire.annonce.lien].join('\n    ')}\n`);
    },
  };
}

function discord(webhook, attente) {
  const neutre = (texte) => texte.replace(/[\\*_~`|>#[\]()<@:]/g, '\\$&');
  const envoyer = (message) => poster(webhook, { ...message, allowed_mentions: { parse: [] } }, attente);
  return {
    nom: 'Discord',
    reglage: 'DISCORD_WEBHOOK',
    dire: (texte) => envoyer({ content: neutre(texte) }),
    envoyer(affaire) {
      const { titre, prix, lignes, origine } = rediger(affaire);
      const { lien, photo } = affaire.annonce;
      return envoyer({ embeds: [{
        title: neutre(titre), url: lien, color: 0x1f9d6b,
        description: [`**${neutre(prix)}**`, ...lignes.map(neutre)].join('\n'),
        ...(photo && { image: { url: photo } }),
        footer: { text: origine },
      }] });
    },
  };
}

function telegram(adresse, discussion, attente) {
  const neutre = (texte) => texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const envoyer = (methode, message) => poster(`${adresse}/${methode}`, { chat_id: discussion, ...message }, attente);
  return {
    nom: 'Telegram',
    reglage: 'TELEGRAM_JETON et TELEGRAM_DISCUSSION',
    dire: (texte) => envoyer('sendMessage', { text: texte }),
    async envoyer(affaire) {
      const { titre, prix, lignes, origine } = rediger(affaire);
      const { lien, photo } = affaire.annonce;
      const texte = [`<b>${neutre(titre)}</b>`, `<b>${neutre(prix)}</b>`, ...lignes.map(neutre), neutre(origine)].join('\n');
      const suite = { parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'Voir sur Vinted', url: lien }]] } };
      const sansPhoto = () => envoyer('sendMessage', { text: texte, ...suite });
      if (!photo) return sansPhoto();
      try {
        return await envoyer('sendPhoto', { photo, caption: texte, ...suite });
      } catch (erreur) {
        if (erreur.statut !== 400) throw erreur;
        return sansPhoto(); // Telegram n'a pas pu lire la photo
      }
    },
  };
}

/** Telegram ne laisse un bot écrire qu'à qui lui a déjà écrit : on lit ce message pour trouver l'identifiant à recopier. */
async function trouverDiscussion(adresse, attente) {
  const { result: messages = [] } = await poster(`${adresse}/getUpdates`, {}, attente);
  const chat = messages.findLast((m) => m.message)?.message.chat;
  return chat
    ? `Telegram : le dernier message reçu vient de ${couper(chat.first_name ?? chat.title, 60)}. Si c'est toi, ajoute cette ligne dans alertes.env puis relance le bot :\nTELEGRAM_DISCUSSION=${chat.id}`
    : 'Telegram : envoie d\'abord un message à ton bot (« bonjour » suffit), puis relance.';
}

/**
 * Ouvre le terminal et les messageries réglées, et y dit bonjour pour vérifier qu'elles marchent.
 * Une messagerie mal réglée est écartée avec une explication. Une panne de réseau, elle, peut passer.
 */
export async function ouvrirCanaux(config, bonjour, { telegram: api = 'https://api.telegram.org', afficher = console.log, attente = 2000 } = {}) {
  const canaux = [terminal(afficher)];
  if (config.DISCORD_WEBHOOK) canaux.push(discord(config.DISCORD_WEBHOOK, attente));
  if (config.TELEGRAM_JETON) {
    const adresse = `${api}/bot${config.TELEGRAM_JETON}`;
    if (config.TELEGRAM_DISCUSSION) canaux.push(telegram(adresse, config.TELEGRAM_DISCUSSION, attente));
    else afficher(await trouverDiscussion(adresse, attente).catch((erreur) => `Telegram : ${erreur.message}. Vérifie TELEGRAM_JETON dans alertes.env.`));
  }

  const ouverts = [];
  for (const canal of canaux) {
    try {
      await canal.dire(bonjour);
      ouverts.push(canal);
    } catch (erreur) {
      afficher(`${canal.nom} : ${erreur.message}.${erreur.definitif ? ` Vérifie ${canal.reglage} dans alertes.env.` : ''}`);
      if (!erreur.definitif) ouverts.push(canal);
    }
  }
  return ouverts;
}
