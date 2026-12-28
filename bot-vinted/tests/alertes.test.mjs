import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { ouvrirCanaux } from '../js/alertes.js';

const AFFAIRE = {
  recherche: 'Barbour',
  annonce: {
    id: 42, titre: 'Veste Barbour Bedale', marque: 'Barbour', taille: 'M', etat: 'Satisfaisant', prix: 45.2, devise: 'EUR',
    photo: 'https://images1.vinted.net/t/42/f800/1.webp', lien: 'https://www.vinted.fr/items/42-veste-barbour',
  },
  avis: { habituel: 100.4, rabais: 55, annonces: 95, plusCheres: 83, bonne: true },
  verifiee: true,
  description: 'Portée deux fois.\n\n  Taille normalement.',
};
const affaire = ({ annonce, avis, ...reste }) => ({
  ...AFFAIRE, ...reste, annonce: { ...AFFAIRE.annonce, ...annonce }, avis: { ...AFFAIRE.avis, ...avis },
});

/** Un faux serveur Discord et Telegram. `reponses[chemin]` : ce qu'il répond aux prochaines requêtes, puis tout va bien. */
async function ouvrirMessagerie(t) {
  const messagerie = { adresse: '', recu: [], reponses: {} };
  const serveur = createServer(async (requete, reponse) => {
    let corps = '';
    for await (const morceau of requete) corps += morceau;
    messagerie.recu.push({ chemin: requete.url, corps: corps && JSON.parse(corps) });
    const { statut = 200, contenu = { ok: true, result: [] }, coupure } = messagerie.reponses[requete.url]?.shift() ?? {};
    if (coupure) return requete.socket.destroy();
    reponse.writeHead(statut, { 'Content-Type': 'application/json' });
    reponse.end(JSON.stringify(contenu));
  });
  await new Promise((pret) => serveur.listen(0, '127.0.0.1', pret));
  t.after(() => { serveur.closeAllConnections(); serveur.close(); });
  messagerie.adresse = `http://127.0.0.1:${serveur.address().port}`;
  return messagerie;
}

const WEBHOOK = '/api/webhooks/1/secret-discord';
const TELEGRAM = '/bot99:secret-telegram';

/** Ouvre les canaux réglés par `config`, et rend ce qui s'affiche dans le terminal. */
async function ouvrir(t, choix) {
  const messagerie = await ouvrirMessagerie(t);
  const affiche = [];
  const config = {
    ...(choix.discord && { DISCORD_WEBHOOK: messagerie.adresse + WEBHOOK }),
    ...(choix.telegram && { TELEGRAM_JETON: '99:secret-telegram', TELEGRAM_DISCUSSION: choix.discussion ?? '777' }),
  };
  Object.assign(messagerie.reponses, choix.reponses);
  const canaux = await ouvrirCanaux(config, 'Bonjour', { telegram: messagerie.adresse, afficher: (texte) => affiche.push(texte), attente: 5 });
  const [terminal, ...autres] = canaux;
  return { messagerie, affiche, terminal, autres, canal: autres[0], recu: (chemin) => messagerie.recu.filter((r) => r.chemin === chemin).map((r) => r.corps) };
}

test('le terminal affiche de quoi décider d’un coup d’œil', async (t) => {
  const { terminal, autres, affiche } = await ouvrir(t, {});
  assert.deepEqual(autres, []);
  affiche.length = 0;
  await terminal.envoyer(AFFAIRE);
  assert.deepEqual(affiche.join('\n').replace(/[\u00a0\u202f]/g, ' ').split('\n').map((l) => l.trim()), [
    '−55 % · Veste Barbour Bedale',
    '45,20 € au lieu de 100 € environ (protection comprise, hors livraison)',
    'Barbour · M · Satisfaisant',
    '« Portée deux fois. Taille normalement. »',
    'Moins chère que 83 des 95 annonces de même catégorie, marque et état. Recherche « Barbour ».',
    'https://www.vinted.fr/items/42-veste-barbour',
    '', // une ligne vide sépare l'alerte de la suite
  ]);
});

test('le titre d’un vendeur ne peut pas commander le terminal', async (t) => {
  const { terminal, affiche } = await ouvrir(t, {});
  affiche.length = 0;
  await terminal.envoyer(affaire({ annonce: { titre: 'Veste\u001b[2J\u0007 bleue\r\n' }, description: '\u001b]0;piège\u0007' }));
  assert.match(affiche.join('\n'), /Veste.*bleue/);
  assert.doesNotMatch(affiche.join('\n').replaceAll('\n', ''), /\p{Cc}/u);
});

test('sans marque, sans taille ni description, l’alerte n’a pas de trou', async (t) => {
  const { terminal, affiche } = await ouvrir(t, {});
  affiche.length = 0;
  await terminal.envoyer(affaire({ annonce: { marque: '', taille: '' }, description: '' }));
  const lignes = affiche.join('\n').trim().split('\n').map((l) => l.trim());
  assert.equal(lignes[2], 'Satisfaisant');
  assert.equal(lignes[3], 'Moins chère que 83 des 95 annonces de même catégorie et même état. Recherche « Barbour ».');
  assert.equal(lignes.length, 5);
});

test('une affaire que le bot n’a pas pu vérifier le dit', async (t) => {
  const { terminal, affiche } = await ouvrir(t, {});
  affiche.length = 0;
  await terminal.envoyer(affaire({ verifiee: false, avis: { annonces: 812 } }));
  assert.match(affiche.join('\n'), /Prix estimé d’après les 812 annonces de la recherche « Barbour », sans autre vérification\./);
  assert.doesNotMatch(affiche.join('\n'), /Moins chère que/);
});

test('un prix anormalement bas vient avec une mise en garde', async (t) => {
  const { terminal, affiche } = await ouvrir(t, {});
  affiche.length = 0;
  await terminal.envoyer(affaire({ avis: { rabais: 74 } }));
  assert.doesNotMatch(affiche.join(), /anormalement/);
  await terminal.envoyer(affaire({ avis: { rabais: 75 } }));
  assert.match(affiche.join(), /anormalement bas.*contrefaçon.*accessoire/i);
});

test('Discord reçoit la photo, le lien et le texte', async (t) => {
  const { canal, recu } = await ouvrir(t, { discord: true });
  assert.equal(canal.nom, 'Discord');
  await canal.envoyer(AFFAIRE);
  const { embeds: [{ color, ...carte }], ...message } = recu(WEBHOOK).at(-1);
  assert.deepEqual(message, { allowed_mentions: { parse: [] } });
  assert.ok(Number.isInteger(color));
  carte.description = carte.description.replace(/[\u00a0\u202f]/g, ' ');
  carte.footer.text = carte.footer.text.replace(/[\u00a0\u202f]/g, ' ');
  carte.title = carte.title.replace(/[\u00a0\u202f]/g, ' ');
  assert.deepEqual(carte, {
    title: '−55 % · Veste Barbour Bedale',
    url: 'https://www.vinted.fr/items/42-veste-barbour',
    description: '**45,20 € au lieu de 100 € environ \\(protection comprise, hors livraison\\)**\nBarbour · M · Satisfaisant\n« Portée deux fois. Taille normalement. »',
    image: { url: 'https://images1.vinted.net/t/42/f800/1.webp' },
    footer: { text: 'Moins chère que 83 des 95 annonces de même catégorie, marque et état. Recherche « Barbour ».' },
  });
});

test('sur Discord, un vendeur ne peut ni mentionner, ni mettre en forme, ni glisser un lien', async (t) => {
  const { canal, recu } = await ouvrir(t, { discord: true });
  await canal.envoyer(affaire({ annonce: { titre: '@everyone **promo** [gratuit](http://piege.example)' }, description: '<@123> `code` ~~barré~~ https://piege.example' }));
  const { allowed_mentions: mentions, embeds: [carte] } = recu(WEBHOOK).at(-1);
  assert.deepEqual(mentions, { parse: [] });
  assert.match(carte.title, /\\@everyone \\\*\\\*promo\\\*\\\* \\\[gratuit\\\]\\\(http\\:\/\/piege\.example\\\)$/);
  assert.match(carte.description, /« \\<\\@123\\> \\`code\\` \\~\\~barré\\~\\~ https\\:\/\/piege\.example »/);
});

test('un titre interminable est coupé avant la limite de Discord', async (t) => {
  const { canal, recu } = await ouvrir(t, { discord: true });
  await canal.envoyer(affaire({ annonce: { titre: '*👗'.repeat(200), photo: '' }, description: 'mot '.repeat(500) }));
  const { embeds: [carte] } = recu(WEBHOOK).at(-1);
  assert.ok(carte.title.length <= 256 && carte.title.endsWith('…') && carte.title.isWellFormed(), `${carte.title.length} : ${carte.title}`);
  assert.match(carte.description, /« (mot )+m?o?t?… »$/);
  assert.equal('image' in carte, false);
});

test('quand une messagerie demande d’attendre, l’alerte repart après', async (t) => {
  const { autres, messagerie, recu } = await ouvrir(t, { discord: true, telegram: true });
  messagerie.reponses[WEBHOOK] = [{ statut: 429, contenu: { message: 'You are being rate limited.', retry_after: 0.05, global: false } }];
  messagerie.reponses[`${TELEGRAM}/sendPhoto`] = [{ statut: 429, contenu: { ok: false, error_code: 429, description: 'Too Many Requests: retry after 1', parameters: { retry_after: 0.05 } } }];
  for (const canal of autres) {
    const debut = Date.now();
    await canal.envoyer(AFFAIRE);
    assert.ok(Date.now() - debut >= 49, `${canal.nom} n’a pas attendu`);
  }
  assert.equal(recu(WEBHOOK).length, 3); // le bonjour, le refus, la bonne
  assert.equal(recu(`${TELEGRAM}/sendPhoto`).length, 2);
});

test('une messagerie qui demande une heure d’attente ne fige pas le bot', { timeout: 3000 }, async (t) => {
  const { canal, messagerie } = await ouvrir(t, { discord: true });
  messagerie.reponses[WEBHOOK] = [{ statut: 429, contenu: { message: 'You are being rate limited.', retry_after: 3600 } }];
  await assert.rejects(canal.envoyer(AFFAIRE), /rate limited/);
});

test('une panne passagère ne perd pas l’alerte', async (t) => {
  const { canal, messagerie, recu } = await ouvrir(t, { discord: true });
  messagerie.reponses[WEBHOOK] = [{ statut: 502 }, { coupure: true }];
  await canal.envoyer(AFFAIRE);
  assert.equal(recu(WEBHOOK).length, 4);
});

test('une panne qui dure est signalée, sans montrer les adresses secrètes', async (t) => {
  const { autres, messagerie } = await ouvrir(t, { discord: true, telegram: true });
  messagerie.reponses[WEBHOOK] = Array(9).fill({ statut: 503 });
  messagerie.reponses[`${TELEGRAM}/sendPhoto`] = Array(9).fill({ coupure: true });
  assert.equal(autres.length, 2);
  for (const canal of autres) {
    await assert.rejects(canal.envoyer(AFFAIRE), (erreur) => {
      assert.match(erreur.message, /injoignable|503/);
      assert.doesNotMatch(`${erreur.message} ${erreur.stack}`, /secret/);
      return true;
    });
  }
});

test('Telegram reçoit la photo, le texte et un bouton vers l’annonce', async (t) => {
  const { canal, recu } = await ouvrir(t, { telegram: true });
  assert.equal(canal.nom, 'Telegram');
  await canal.envoyer(AFFAIRE);
  const [{ caption, ...message }] = recu(`${TELEGRAM}/sendPhoto`);
  assert.deepEqual(message, {
    chat_id: '777',
    photo: 'https://images1.vinted.net/t/42/f800/1.webp',
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [[{ text: 'Voir sur Vinted', url: 'https://www.vinted.fr/items/42-veste-barbour' }]] },
  });
  assert.deepEqual(caption.replace(/[\u00a0\u202f]/g, ' ').split('\n'), [
    '<b>−55 % · Veste Barbour Bedale</b>',
    '<b>45,20 € au lieu de 100 € environ (protection comprise, hors livraison)</b>',
    'Barbour · M · Satisfaisant',
    '« Portée deux fois. Taille normalement. »',
    'Moins chère que 83 des 95 annonces de même catégorie, marque et état. Recherche « Barbour ».',
  ]);
});

test('sur Telegram, le texte d’un vendeur reste du texte', async (t) => {
  const { canal, recu } = await ouvrir(t, { telegram: true });
  await canal.envoyer(affaire({ annonce: { titre: 'Pull <b>"L"</b> & <a href="http://piege.example">lien</a>' } }));
  assert.match(recu(`${TELEGRAM}/sendPhoto`)[0].caption, /Pull &lt;b&gt;"L"&lt;\/b&gt; &amp; &lt;a href="http:\/\/piege\.example"&gt;lien&lt;\/a&gt;<\/b>/);
});

test('si Telegram ne peut pas prendre la photo, ou s’il n’y en a pas, l’alerte part sans elle', async (t) => {
  const { canal, messagerie, recu } = await ouvrir(t, { telegram: true });
  messagerie.reponses[`${TELEGRAM}/sendPhoto`] = [{ statut: 400, contenu: { ok: false, error_code: 400, description: 'Bad Request: wrong type of the web page content' } }];
  await canal.envoyer(AFFAIRE);
  await canal.envoyer(affaire({ annonce: { photo: '' } }));
  assert.equal(recu(`${TELEGRAM}/sendPhoto`).length, 1);
  const messages = recu(`${TELEGRAM}/sendMessage`).slice(1); // après le bonjour
  assert.equal(messages.length, 2);
  for (const message of messages) {
    assert.match(message.text, /Veste Barbour Bedale/);
    assert.equal(message.reply_markup.inline_keyboard[0][0].url, AFFAIRE.annonce.lien);
  }
});

test('même la plus longue des alertes tient sous une photo Telegram (1024 caractères)', async (t) => {
  const { canal, recu } = await ouvrir(t, { telegram: true });
  const long = (n) => 'abcd <&> '.repeat(n);
  await canal.envoyer(affaire({
    recherche: long(50), annonce: { titre: long(50), marque: long(50), prix: 123456.78 }, description: long(200),
    avis: { rabais: 99, habituel: 9876543, annonces: 1500, plusCheres: 1499 },
  }));
  const texte = recu(`${TELEGRAM}/sendPhoto`)[0].caption.replace(/<\/?b>/g, '').replace(/&(lt|gt|amp);/g, '&');
  assert.ok(texte.length > 800 && texte.length <= 1024, `${texte.length} caractères`);
});

test('chaque messagerie réglée reçoit le bonjour, tel quel', async (t) => {
  const { recu, affiche } = await ouvrir(t, { discord: true, telegram: true });
  assert.deepEqual(recu(WEBHOOK), [{ content: 'Bonjour', allowed_mentions: { parse: [] } }]);
  assert.deepEqual(recu(`${TELEGRAM}/sendMessage`), [{ chat_id: '777', text: 'Bonjour' }]);
  assert.deepEqual(affiche, ['Bonjour']);
});

test('une messagerie mal réglée est écartée avec une explication, les autres marchent', async (t) => {
  const { autres, affiche } = await ouvrir(t, {
    discord: true, telegram: true, reponses: { [WEBHOOK]: [{ statut: 404, contenu: { message: 'Unknown Webhook', code: 10015 } }] },
  });
  assert.deepEqual(autres.map((c) => c.nom), ['Telegram']);
  assert.match(affiche.join('\n'), /Discord.*Unknown Webhook.*DISCORD_WEBHOOK/s);
  assert.doesNotMatch(affiche.join('\n'), /secret/);
});

test('une messagerie injoignable au démarrage est gardée : le réseau peut revenir', async (t) => {
  const { autres, affiche } = await ouvrir(t, { discord: true, reponses: { [WEBHOOK]: Array(9).fill({ coupure: true }) } });
  assert.deepEqual(autres.map((c) => c.nom), ['Discord']);
  assert.match(affiche.join('\n'), /Discord.*injoignable/);
});

test('sans identifiant de discussion, le bot donne la ligne à ajouter', async (t) => {
  const message = { message_id: 1, from: { id: 555, first_name: 'Camille' }, chat: { id: 555, first_name: 'Camille\u001b[2J', type: 'private' }, text: '/start' };
  const { autres, affiche } = await ouvrir(t, {
    telegram: true, discussion: '', reponses: { [`${TELEGRAM}/getUpdates`]: [{ contenu: { ok: true, result: [{ update_id: 1, message }] } }] },
  });
  assert.deepEqual(autres, []);
  assert.match(affiche.join('\n'), /Camille.*TELEGRAM_DISCUSSION=555/s);
  assert.doesNotMatch(affiche.join(' ').replaceAll('\n', ''), /\p{Cc}/u);
});

test('si personne n’a encore écrit au bot Telegram, il dit quoi faire', async (t) => {
  const { autres, affiche } = await ouvrir(t, { telegram: true, discussion: '' });
  assert.deepEqual(autres, []);
  assert.match(affiche.join('\n'), /Telegram.*envoie.*message.*relance/is);
});

test('un jeton Telegram faux est expliqué, sans le montrer', async (t) => {
  const refus = { statut: 401, contenu: { ok: false, error_code: 401, description: 'Unauthorized' } };
  for (const discussion of ['', '777']) {
    const { autres, affiche } = await ouvrir(t, { telegram: true, discussion, reponses: { [`${TELEGRAM}/getUpdates`]: [refus], [`${TELEGRAM}/sendMessage`]: [refus] } });
    assert.deepEqual(autres, []);
    assert.match(affiche.join('\n'), /Telegram.*Unauthorized.*TELEGRAM_JETON/s);
    assert.doesNotMatch(affiche.join('\n'), /secret/);
  }
});
