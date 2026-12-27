/*
 * Jouer chez soi sans compte : un ordinateur sert le jeu et relie les téléphones branchés sur le même Wi-Fi.
 *   node il-reste-une-vis/serveur.mjs [port]
 * Aucune dépendance. Il imite la capacité « room » de claude.ai : la page ne voit pas la différence.
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DOSSIER = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const TAILLE_MAX = 8192;

/** Le morceau qui tourne dans la page : `claude.use('room')`, avec le même mode d'emploi que sur claude.ai. */
function salonDansLaPage() {
  const moi = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => 'abcdefghijklmnopqrstuvwxyz234567'[v % 32]).join('');
  const pairs = new Map([[moi, { peer: moi, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze({}), updatedAt: Date.now() }]]);
  const oreilles = new Set(); const vigies = new Set();
  let photo = Object.freeze([...pairs.values()]);
  let relie = false; let prevu = false; let envoi = null; let dernier = 0;

  const prevenir = () => {
    photo = Object.freeze([...pairs.values()].map(Object.freeze));
    if (prevu) return;
    prevu = true;
    requestAnimationFrame(() => { prevu = false; for (const f of oreilles) f({ peers: photo, joined: [], left: [], updated: [] }); });
  };
  const signaler = (oui) => { if (oui !== relie) { relie = oui; for (const f of vigies) f(relie); } };
  const poster = () => {
    if (envoi) return;
    envoi = setTimeout(() => {
      envoi = null;
      dernier = Date.now();
      fetch(`/__salon?qui=${moi}`, { method: 'POST', body: JSON.stringify(pairs.get(moi).presence) }).catch(() => {});
    }, Math.max(0, 33 - (Date.now() - dernier)));
  };

  const source = new EventSource(`/__salon?qui=${moi}`);
  source.onopen = () => {
    for (const cle of [...pairs.keys()]) if (cle !== moi) pairs.delete(cle); // le serveur redit qui est encore là
    signaler(true);
    poster();
  };
  source.onerror = () => signaler(false);
  source.onmessage = ({ data }) => {
    const { qui, presence } = JSON.parse(data);
    if (presence) pairs.set(qui, { peer: qui, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: Object.freeze(presence), updatedAt: Date.now() });
    else pairs.delete(qui);
    prevenir();
  };

  const room = Object.freeze({
    async presence(patch) {
      const suite = { ...pairs.get(moi).presence };
      for (const [cle, v] of Object.entries(patch)) if (v === null) delete suite[cle]; else suite[cle] = JSON.parse(JSON.stringify(v));
      if (new Blob([JSON.stringify(suite)]).size > 4096) throw Object.assign(new Error('presence too large'), { code: 'invalid_argument' });
      pairs.set(moi, { ...pairs.get(moi), presence: Object.freeze(suite), updatedAt: Date.now() });
      prevenir();
      if (relie) poster();
    },
    peers: () => photo,
    onPeers(f) { oreilles.add(f); prevenir(); return () => oreilles.delete(f); },
    connected: () => relie,
    onConnection(f) { vigies.add(f); queueMicrotask(() => f(relie)); return () => vigies.delete(f); },
  });
  window.claude = Object.freeze({ use: async (nom) => (nom === 'room' ? room : null) });
}

/** `retard` (en millisecondes, fixe ou calculé) sert à essayer le jeu avec un réseau lent. */
export function demarrer({ port = 0, retard = () => 0, transformer = (chemin, corps) => corps } = {}) {
  const salon = new Map();
  const arrivees = new Map();
  // Les messages d'une même page arrivent en retard, mais toujours dans l'ordre.
  const diffuser = (qui, presence) => {
    const quand = Math.max(arrivees.get(qui) ?? 0, Date.now() + retard());
    arrivees.set(qui, quand);
    const message = `data: ${JSON.stringify({ qui, presence })}\n\n`;
    setTimeout(() => { for (const [autre, { reponse }] of salon) if (autre !== qui) reponse.write(message); }, quand - Date.now());
  };

  const serveur = http.createServer(async (demande, reponse) => {
    const url = new URL(demande.url, 'http://ici');
    if (url.pathname === '/__salon.js') {
      reponse.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' });
      reponse.end(`(${salonDansLaPage})();`);
      return;
    }
    if (url.pathname === '/__salon') {
      const qui = url.searchParams.get('qui') ?? '';
      if (!/^[a-z2-7]{16}$/.test(qui)) { reponse.writeHead(400).end(); return; }
      if (demande.method === 'POST') {
        let corps = '';
        for await (const morceau of demande) if ((corps += morceau).length > TAILLE_MAX) { reponse.writeHead(413).end(); return; }
        try {
          const presence = JSON.parse(corps);
          if (salon.has(qui)) { salon.get(qui).presence = presence; diffuser(qui, presence); }
          reponse.writeHead(204).end();
        } catch { reponse.writeHead(400).end(); }
        return;
      }
      reponse.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      reponse.write(': bonjour\n\n');
      for (const [autre, { presence }] of salon) if (presence) reponse.write(`data: ${JSON.stringify({ qui: autre, presence })}\n\n`);
      salon.set(qui, { reponse, presence: null });
      demande.on('close', () => { if (salon.get(qui)?.reponse === reponse) { salon.delete(qui); diffuser(qui, null); } });
      return;
    }
    const chemin = normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!TYPES[extname(chemin)] || chemin.includes('..') || chemin.includes('/.')) { reponse.writeHead(404).end(); return; }
    try {
      let corps = transformer(chemin, await readFile(join(DOSSIER, chemin), 'utf8'));
      if (extname(chemin) === '.html') corps = corps.replace('<script src=', '<script src="/__salon.js"></script>\n<script src=');
      reponse.writeHead(200, { 'content-type': TYPES[extname(chemin)], 'cache-control': 'no-store' });
      reponse.end(corps);
    } catch { reponse.writeHead(404).end(); }
  });
  return new Promise((resoudre) => { serveur.listen(port, () => resoudre({ port: serveur.address().port, salon, fermer: () => { serveur.closeAllConnections(); serveur.close(); } })); });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { port } = await demarrer({ port: Number(process.argv[2]) || 8020 });
  const adresses = Object.values(networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log('Sur les deux téléphones, branchés sur le même Wi-Fi que cet ordinateur, ouvrez :');
  for (const adresse of adresses.length ? adresses : ['localhost']) console.log(`  http://${adresse}:${port}`);
}
