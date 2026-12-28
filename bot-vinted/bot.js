/*
 * Le bot : il surveille des recherches Vinted et signale les annonces bien moins chères que d'habitude.
 *
 *     node bot.js
 *
 * Ce qu'il surveille se règle dans reglages.js, où il prévient dans alertes.env. Ctrl+C l'arrête.
 */

import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as dormir } from 'node:timers/promises';
import { parseEnv } from 'node:util';
import { ouvrirCanaux } from './js/alertes.js';
import { ouvrirMemoire } from './js/memoire.js';
import { creerRonde, lireReglages } from './js/ronde.js';
import { creerVinted } from './js/vinted.js';
import bruts from './reglages.js';

const ici = (nom) => join(import.meta.dirname, nom);

let reglages;
try {
  reglages = lireReglages(bruts);
} catch (erreur) {
  console.error(`reglages.js : ${erreur.message}`);
  process.exit(1);
}

// alertes.env contient des clés : il reste sur cette machine, seul son modèle est partagé.
if (!existsSync(ici('alertes.env'))) copyFileSync(ici('alertes.exemple.env'), ici('alertes.env'));
const messageries = parseEnv(readFileSync(ici('alertes.env'), 'utf8'));

const memoire = ouvrirMemoire(ici('memoire.json'));
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.once(signal, () => {
    memoire.enregistrer();
    process.exit();
  });
}

const canaux = await ouvrirCanaux(messageries, `Je surveille Vinted : ${reglages.cibles.map((c) => c.nom).join(', ')}. Je préviens dès qu'une bonne affaire passe.`);
if (canaux.length === 1) console.log('Les alertes s\'affichent ici. Pour les recevoir sur ton téléphone, remplis alertes.env.');

const ronde = creerRonde({ reglages, vinted: creerVinted(), memoire, canaux, afficher: console.log });
for (;;) await dormir(await ronde());
