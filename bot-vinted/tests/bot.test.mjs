import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { annonceBrute, ouvrirFauxVinted } from './faux-vinted.mjs';

const BOT = join(import.meta.dirname, '..');

/** Chargé avant le bot : envoie ses requêtes au faux Vinted, et raccourcit ses pauses. Le code du bot, lui, ne change pas. */
const DETOUR = `data:text/javascript,${encodeURIComponent(`
  import { createRequire, syncBuiltinESMExports } from 'node:module';
  const minuteries = createRequire('file:///')('node:timers/promises');
  const { setTimeout: dormir } = minuteries;
  minuteries.setTimeout = (ms, ...reste) => dormir(Math.min(ms, 20), ...reste);
  syncBuiltinESMExports();
  const { fetch } = globalThis;
  globalThis.fetch = (url, options) => fetch(String(url).replace(/^https:\\/\\/\\w+\\.vinted\\.fr/, process.env.FAUX_VINTED), options);
`)}`;

/** Une copie neuve du bot, comme après un téléchargement, avec ces réglages. */
function installer(t, reglages) {
  const dossier = mkdtempSync(join(tmpdir(), 'bot-vinted-'));
  t.after(() => rmSync(dossier, { recursive: true, force: true }));
  for (const nom of ['bot.js', 'js', 'package.json', 'alertes.exemple.env']) cpSync(join(BOT, nom), join(dossier, nom), { recursive: true });
  writeFileSync(join(dossier, 'reglages.js'), reglages);
  return dossier;
}

/** Lance `npm start` (sans npm). `attendre` rend la main quand le terminal affiche ce qu'on attend. */
function lancer(t, dossier, faux) {
  const bot = spawn(process.execPath, ['--import', DETOUR, 'bot.js'], { cwd: dossier, env: { ...process.env, FAUX_VINTED: faux?.adresse ?? '' } });
  t.after(() => bot.kill('SIGKILL'));
  let sortie = '';
  const fin = new Promise((resolve) => { bot.on('close', (code) => resolve(code)); });
  for (const flux of [bot.stdout, bot.stderr]) flux.on('data', (morceau) => { sortie += morceau; });
  return {
    fin,
    lire: () => sortie,
    arreter: () => { bot.kill('SIGTERM'); return fin; },
    async attendre(motif) {
      const limite = Date.now() + 8000;
      while (!motif.test(sortie)) {
        if (Date.now() > limite || bot.exitCode !== null) assert.fail(`le bot n’a pas affiché ${motif}. Il a affiché :\n${sortie}`);
        await new Promise((r) => { setTimeout(r, 10); });
      }
    },
  };
}

const REGLAGES = 'export default { recherches: [{ nom: "Barbour", lien: "https://www.vinted.fr/catalog?search_text=barbour" }] };';

test('lancé pour la première fois, le bot apprend les prix, signale une affaire, et ne la répète pas après un redémarrage', async (t) => {
  const faux = await ouvrirFauxVinted(t);
  faux.rayons.barbour = Array.from({ length: 60 }, (_, i) => annonceBrute({ id: i + 1, titre: 'Veste Barbour', prix: 40 + i % 20 }));
  const dossier = installer(t, REGLAGES);

  const premier = lancer(t, dossier, faux);
  await premier.attendre(/Barbour : 60 annonces.*Prochain passage/s);
  assert.match(premier.lire(), /Je surveille.*Barbour/);
  assert.match(premier.lire(), /alertes\.env/);
  assert.equal(readFileSync(join(dossier, 'alertes.env'), 'utf8'), readFileSync(join(BOT, 'alertes.exemple.env'), 'utf8'));

  faux.fiches[1000] = { description: 'Comme neuve.' };
  faux.rayons.barbour.unshift(annonceBrute({ id: 1000, titre: 'Veste Barbour bleue', prix: 10 }));
  await premier.attendre(/−\d+ % · Veste Barbour bleue.*Comme neuve.*https:\/\/www\.vinted\.fr\/items\/1000.*Prochain passage/s);
  assert.equal(await premier.arreter(), 0);
  assert.ok(existsSync(join(dossier, 'memoire.json')));
  assert.doesNotMatch(premier.lire(), /Warning|Error/);

  const second = lancer(t, dossier, faux);
  await second.attendre(/Prochain passage.*Prochain passage/s);
  await second.arreter();
  assert.doesNotMatch(second.lire(), /Veste Barbour bleue|60 annonces/);
});

test('un réglage faux arrête le bot avec une phrase claire', async (t) => {
  const bot = lancer(t, installer(t, 'export default { recherches: [{ lien: "https://www.vinted.com/catalog?search_text=nike" }] };'));
  assert.equal(await bot.fin, 1);
  assert.match(bot.lire(), /^reglages\.js : « https:\/\/www\.vinted\.com.*européen\.\n$/);
});
