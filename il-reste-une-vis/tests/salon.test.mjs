import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/regles.js';
import '../js/liaison.js';
import '../js/salon.js';
import { demarrer } from '../serveur.mjs';

const { Liaison, Salon } = globalThis;
const souffler = (ms = 0) => new Promise((ok) => setTimeout(ok, ms));

/** Une capacité « room » de poche, pour vérifier ce qu'on en fait. */
function faussePiece() {
  const p = { envois: [], connexion: null, pairs: null, erreurs: [] };
  p.room = Object.freeze({
    presence: async (patch) => { p.envois.push(structuredClone(patch)); if (p.refus) throw Object.assign(new Error('non'), { code: 'upstream_error' }); },
    onPeers: (f, e) => { p.pairs = f; p.erreurs.push(e); return () => {}; },
    onConnection: (f, e) => { p.connexion = f; p.erreurs.push(e); return () => {}; },
  });
  p.claude = { use: async (nom) => (nom === 'room' ? p.room : null) };
  return p;
}
const liaison = (siege = 'aaaaaa') => Liaison.creer({ siege, alea: Math.random });
const pair = (etat, sameTab = false) => ({ sameTab, presence: Object.freeze(structuredClone(etat)) });

test('hors de claude.ai, on sait tout de suite qu’il n’y a pas de liaison', async () => {
  for (const claude of [undefined, {}, { use: async () => null }, { use: async () => { throw new Error('x'); } }]) {
    const salon = Salon.brancher(claude, liaison());
    await souffler();
    assert.equal(salon.etat, 'absent');
    assert.doesNotThrow(() => salon.battre(1));
  }
});

test('une fois le salon ouvert, deux téléphones s’y trouvent', async () => {
  const p = faussePiece(); const a = liaison('aaaaaa'); const b = liaison('bbbbbb');
  const salon = Salon.brancher(p.claude, a);
  assert.equal(salon.etat, 'cherche');
  await souffler();
  p.connexion(true);
  assert.equal(salon.etat, 'ouvert');
  a.appeler(); b.appeler();
  for (let t = 1; t < 3; t += 0.05) {
    p.pairs({ peers: [pair(a.moi, true), pair(b.moi)] });
    salon.battre(t);
    b.recevoir([a.moi], t); b.battre(t);
  }
  assert.ok(a.relie && b.relie);
  assert.equal(a.autre.siege, 'bbbbbb', 'on ne se prend pas soi-même pour l’autre');
});

test('l’état part en entier la première fois, puis seulement ce qui change, sans se presser', async () => {
  const p = faussePiece(); const a = liaison();
  const salon = Salon.brancher(p.claude, a);
  await souffler();
  p.connexion(true);
  salon.battre(1);
  assert.deepEqual(Object.keys(p.envois[0]).sort(), Object.keys(a.moi).sort());
  for (let i = 0; i < 60; i++) { a.moi.vif = { h: i / 60 }; salon.battre(1 + i / 60); }
  assert.ok(p.envois.length > 15 && p.envois.length <= 27, `${p.envois.length} envois en une seconde`);
  assert.deepEqual(Object.keys(p.envois.at(-1)), ['vif']);
});

test('une coupure se voit au bout de quelques secondes, un refus définitif tout de suite', async () => {
  const p = faussePiece(); const a = liaison('aaaaaa'); const b = liaison('bbbbbb');
  const salon = Salon.brancher(p.claude, a);
  await souffler();
  p.connexion(true);
  a.appeler(); b.appeler();
  let t = 1;
  for (; t < 3; t += 0.05) { p.pairs({ peers: [pair(b.moi)] }); salon.battre(t); b.recevoir([a.moi], t); b.battre(t); }
  assert.ok(a.relie);
  p.connexion(false);
  assert.equal(salon.etat, 'coupe');
  salon.battre(t + 1);
  assert.ok(a.relie);
  salon.battre(t + 4);
  assert.equal(a.relie, false);
  p.connexion(true);
  salon.battre(t + 4.1);
  assert.ok(a.relie);
  p.erreurs[0]({ code: 'revoked' });
  assert.equal(salon.etat, 'absent');
});

test('une micro-coupure n’efface pas l’autre de l’accueil, une vraie si', async () => {
  const p = faussePiece(); const a = liaison('aaaaaa'); const b = liaison('bbbbbb');
  const salon = Salon.brancher(p.claude, a);
  await souffler();
  p.connexion(true);
  p.pairs({ peers: [pair(b.moi)] });
  salon.battre(10);
  assert.ok(a.enFace);
  p.connexion(false);
  salon.battre(10.1);
  salon.battre(11.5);
  assert.ok(a.enFace, 'claude.ai refait sa connexion de temps en temps : ça ne dure qu’un instant');
  salon.battre(12.5);
  assert.equal(a.enFace, false);
  p.connexion(true);
  salon.battre(12.6);
  assert.ok(a.enFace);
});

test('en pleine partie, la coupure se voit toujours en trois secondes', async () => {
  const p = faussePiece(); const a = liaison('aaaaaa'); const b = liaison('bbbbbb');
  const salon = Salon.brancher(p.claude, a);
  await souffler();
  p.connexion(true);
  a.appeler(); b.appeler();
  let t = 1;
  for (; t < 3; t += 0.05) { p.pairs({ peers: [pair(b.moi)] }); salon.battre(t); b.recevoir([a.moi], t); b.battre(t); }
  p.connexion(false);
  const debut = t;
  while (a.relie && t < debut + 10) { salon.battre(t); t += 0.05; }
  assert.ok(t - debut > 2.5 && t - debut < 3.3, `vue après ${(t - debut).toFixed(1)} s`);
  for (let i = 0; i < 20; i++) { salon.battre(t); t += 0.05; assert.equal(a.relie, false); }
});

test('une page qui se cache envoie son dernier état sans attendre son tour', async () => {
  const p = faussePiece(); const a = liaison();
  const salon = Salon.brancher(p.claude, a);
  salon.pousser(0);
  await souffler();
  p.connexion(true);
  salon.battre(1);
  a.moi.vif = { z: 1 };
  salon.battre(1.01);
  assert.equal(p.envois.length, 1);
  salon.pousser(1.01);
  assert.deepEqual(p.envois.at(-1), { vif: { z: 1 } });
  salon.pousser(1.02);
  assert.equal(p.envois.length, 2, 'rien de neuf, rien à dire');
});

test('un envoi refusé repart en entier, une seconde plus tard', async () => {
  const p = faussePiece(); p.refus = true;
  const a = liaison();
  const salon = Salon.brancher(p.claude, a);
  await souffler();
  p.connexion(true);
  salon.battre(1);
  await souffler();
  salon.battre(1.5);
  assert.equal(p.envois.length, 1, 'on n’insiste pas tout de suite');
  p.refus = false;
  a.moi.vif = { h: 1 };
  salon.battre(2.1);
  assert.deepEqual(Object.keys(p.envois.at(-1)).sort(), Object.keys(a.moi).sort());
  await souffler();
});

/* ---------- Le petit serveur pour jouer chez soi ---------- */

test('le serveur donne la page avec son salon, et rien d’autre que le jeu', async () => {
  const s = await demarrer();
  try {
    const lire = (chemin) => fetch(`http://127.0.0.1:${s.port}${chemin}`);
    assert.equal((await lire('/js/regles.js')).status, 200);
    assert.match(await (await lire('/__salon.js')).text(), /window\.claude/);
    for (const non of ['/../package.json', '/%2e%2e/package.json', '/serveur.mjs', '/tests/salon.test.mjs', '/.git/config', '/rien.js', '/__salon?qui=x']) {
      assert.ok([400, 404].includes((await lire(non)).status), non);
    }
  } finally { s.fermer(); }
});

test('le serveur transmet l’état d’une page aux autres, et prévient quand elle s’en va', async () => {
  const s = await demarrer();
  const ouvrir = async (qui) => {
    const controle = new AbortController();
    const reponse = await fetch(`http://127.0.0.1:${s.port}/__salon?qui=${qui}`, { signal: controle.signal });
    const recus = [];
    (async () => {
      try { for await (const m of reponse.body.pipeThrough(new TextDecoderStream())) for (const l of m.split('\n')) if (l.startsWith('data: ')) recus.push(JSON.parse(l.slice(6))); } catch { /* fermé */ }
    })();
    return { recus, partir: () => controle.abort(), dire: (o) => fetch(`http://127.0.0.1:${s.port}/__salon?qui=${qui}`, { method: 'POST', body: JSON.stringify(o) }) };
  };
  try {
    const [a, b] = [await ouvrir('a'.repeat(16)), await ouvrir('b'.repeat(16))];
    await a.dire({ bonjour: 1 });
    await souffler(60);
    assert.deepEqual(b.recus, [{ qui: 'a'.repeat(16), presence: { bonjour: 1 } }]);
    assert.deepEqual(a.recus, [], 'on ne s’entend pas soi-même');
    const c = await ouvrir('c'.repeat(16));
    await souffler(60);
    assert.deepEqual(c.recus, b.recus, 'qui arrive plus tard voit ceux qui sont là');
    a.partir();
    await souffler(80);
    assert.deepEqual(b.recus.at(-1), { qui: 'a'.repeat(16), presence: null });
    assert.equal((await b.dire({ x: 'y'.repeat(9000) })).status, 413);
    c.partir(); b.partir();
  } finally { s.fermer(); }
});
