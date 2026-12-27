import test from 'node:test';
import assert from 'node:assert/strict';
import { Regles, partieVide, jouer, poser, types, longueurDuFil, RIEN } from './aide.mjs';

const COUCHE = { largeur: 844, hauteur: 390 };
const DEBOUT = { largeur: 390, hauteur: 844 };

/** Les dangers réellement rencontrés pendant quarante secondes d'un motif. */
function dangersDuMotif(motif, ecran = COUCHE) {
  const partie = Regles.creerPartie({ ...ecran, motif, nuit: 1, graine: 5 });
  partie.bobines = 99;
  const vus = new Set();
  for (let i = 0; i < 60 * 40; i++) {
    Regles.avancer(partie, [{ direction: { x: -1, y: 0 } }, {}], 1 / 60);
    if (partie.gouttes.length) vus.add('pluie');
    if (partie.ciseaux.length) vus.add('ciseaux');
    if (partie.vent) vus.add('vent');
  }
  return vus;
}

test('le premier motif est sans danger et les suivants n’en ajoutent qu’un à la fois', () => {
  const connus = new Set();
  for (let motif = 0; motif < 6; motif++) {
    const dangers = dangersDuMotif(motif);
    if (motif === 0) assert.equal(dangers.size, 0);
    const nouveaux = [...dangers].filter((d) => !connus.has(d));
    assert.ok(nouveaux.length <= 1, `motif ${motif + 1} : ${nouveaux}`);
    nouveaux.forEach((d) => connus.add(d));
  }
  assert.deepEqual([...connus].sort(), ['ciseaux', 'pluie', 'vent']);
});

test('le dernier motif réunit tous les dangers, téléphone couché ou debout', () => {
  assert.equal(dangersDuMotif(5, COUCHE).size, 3);
  assert.equal(dangersDuMotif(5, DEBOUT).size, 3);
});

test('un motif commence toujours par deux secondes de calme', () => {
  for (const nuit of [1, 5]) {
    for (let motif = 0; motif < 6; motif++) {
      const partie = Regles.creerPartie({ ...COUCHE, motif, nuit, graine: 2 });
      jouer(partie, 1.9);
      assert.equal(partie.gouttes.length + partie.ciseaux.length, 0, `nuit ${nuit}, motif ${motif + 1}`);
    }
  }
});

test('les ciseaux laissent toujours le temps de réagir', () => {
  let coupures = 0;
  for (const ecran of [COUCHE, DEBOUT]) {
    for (let graine = 1; graine <= 12; graine++) {
      const partie = Regles.creerPartie({ ...ecran, motif: 4, nuit: 5, graine });
      partie.volantes.length = 0;
      let ages = [];
      for (let i = 0; i < 60 * 60 && partie.fil.coupe === null; i++) {
        ages = partie.ciseaux.map((c) => c.age);
        Regles.avancer(partie, RIEN, 1 / 60);
        if (partie.etat !== 'jeu') break;
      }
      if (partie.fil.coupe === null) continue;
      coupures++;
      assert.ok(Math.max(...ages) > 1.6, `graine ${graine} : coupé ${Math.max(...ages).toFixed(2)} s après l’arrivée`);
    }
  }
  assert.ok(coupures > 12, `${coupures} coupures observées seulement`);
});

test('il pleut aussi dru sur un écran étroit que sur un large', () => {
  const compter = (ecran) => {
    const partie = Regles.creerPartie({ ...ecran, motif: 1, nuit: 1, graine: 9 });
    partie.bobines = 99;
    const gouttes = new Set();
    for (let i = 0; i < 60 * 120; i++) {
      partie.etat = 'jeu';
      Regles.avancer(partie, [{ direction: { x: -1, y: -1 } }, { direction: { x: -1, y: -1 } }], 1 / 60);
      partie.gouttes.forEach((g) => gouttes.add(g.id));
    }
    return gouttes.size / ecran.largeur;
  };
  const rapport = compter(DEBOUT) / compter(COUCHE);
  assert.ok(rapport > 0.8 && rapport < 1.2, `rapport : ${rapport.toFixed(2)}`);
});

test('le vent gonfle le fil, d’un côté puis de l’autre', () => {
  const partie = partieVide({ motif: 3 });
  let droite = 0;
  let gauche = 0;
  for (let i = 0; i < 60 * 20; i++) {
    Regles.avancer(partie, RIEN, 1 / 60);
    const [a, b] = partie.grues.map(Regles.bec);
    const ecart = partie.fil.noeuds[15].x - (a.x + b.x) / 2;
    if (partie.vent > 0) droite = Math.max(droite, ecart);
    if (partie.vent < 0) gauche = Math.min(gauche, ecart);
  }
  assert.ok(droite > 15, `vers la droite : ${droite.toFixed(1)}`);
  assert.ok(gauche < -15, `vers la gauche : ${gauche.toFixed(1)}`);
});

test('le vent bouscule les grues mais ne les emporte pas', () => {
  const partie = partieVide({ motif: 3 });
  const depart = partie.grues.map((g) => g.x);
  let pire = 0;
  for (let i = 0; i < 60 * 40; i++) {
    Regles.avancer(partie, RIEN, 1 / 60);
    partie.grues.forEach((g, qui) => { pire = Math.max(pire, Math.abs(g.x - depart[qui])); });
  }
  assert.ok(pire > 20 && pire < 90, `écart maximal : ${pire.toFixed(1)}`);
  assert.ok(Math.abs(partie.grues[0].x - depart[0]) < 90);
});

test('chaque rafale s’annonce une fois', () => {
  const partie = partieVide({ motif: 3 });
  const rafales = jouer(partie, 26).filter((e) => e.type === 'vent');
  assert.ok(rafales.length >= 3 && rafales.length <= 5, `${rafales.length} annonces`);
  assert.equal(rafales[0].sens, -rafales[1].sens);
});

test('la cinquième nuit va nettement plus vite que la première', () => {
  const vitesseMoyenne = (nuit) => {
    const partie = Regles.creerPartie({ ...COUCHE, motif: 0, nuit, graine: 4 });
    jouer(partie, 0.1);
    return partie.volantes.reduce((s, v) => s + Math.hypot(v.vx, v.vy), 0) / partie.volantes.length;
  };
  const rapport = vitesseMoyenne(5) / vitesseMoyenne(1);
  assert.ok(rapport > 1.3 && rapport < 1.7, `rapport : ${rapport.toFixed(2)}`);
});

test('même graine et mêmes gestes donnent la même partie', () => {
  const rejouer = (graine) => {
    const partie = Regles.creerPartie({ ...COUCHE, motif: 5, nuit: 2, graine });
    jouer(partie, 20, (t) => [{ direction: { x: Math.sin(t), y: Math.cos(t) } }, { direction: { x: Math.cos(t), y: 0 } }]);
    return JSON.stringify([partie.volantes, partie.gouttes, partie.ciseaux, partie.prises.length, partie.bobines]);
  };
  assert.equal(rejouer(21), rejouer(21));
  assert.notEqual(rejouer(21), rejouer(22));
});

test('cinq nuits de six motifs font exactement mille grues', () => {
  let total = 0;
  for (let nuit = 1; nuit <= 5; nuit++) {
    for (let motif = 0; motif < 6; motif++) total += Regles.creerPartie({ ...COUCHE, motif, nuit }).reglage.cible;
  }
  assert.equal(total, 1000);
});

test('tourner le téléphone en pleine partie garde tout le monde à l’écran et les prises acquises', () => {
  const partie = partieVide();
  poser(partie, 0, 640, 60);
  poser(partie, 1, 800, 340);
  jouer(partie, 1);
  const m = partie.fil.noeuds[15];
  Regles.ajouterVolante(partie, { x: m.x, y: m.y, vx: 0, vy: 0 });
  jouer(partie, 0.2);
  Regles.ajouterVolante(partie, { x: 700, y: 30, vx: 0, vy: 10 });
  Regles.redimensionner(partie, DEBOUT.largeur, DEBOUT.hauteur);
  for (const o of [...partie.grues, ...partie.volantes]) {
    assert.ok(o.x > 0 && o.x < 390 && o.y > 0 && o.y < 844, `objet en ${o.x.toFixed(0)}, ${o.y.toFixed(0)}`);
  }
  jouer(partie, 1);
  assert.equal(partie.prises.length, 1);
  assert.ok(longueurDuFil(partie) < Regles.LONGUEUR * 1.06);
  assert.deepEqual(types(jouer(partie, 0.5)), []);
});

test('passé la septième nuit, le jeu n’accélère plus', () => {
  const vitesse = (nuit) => Regles.creerPartie({ ...COUCHE, motif: 0, nuit }).reglage.vitesse;
  assert.ok(vitesse(7) > vitesse(6));
  assert.equal(vitesse(8), vitesse(7));
  assert.equal(vitesse(40), vitesse(7));
});
