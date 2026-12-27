/*
 * Les scènes : l'accueil, la partie, la tenture de fin de nuit et l'envol des mille grues.
 * Une scène tient les images déjà cousues (tissu, broderie) et les petits effets de passage.
 */
(function (racine) {
  'use strict';

  const { Dessin, Broderie, Regles, Titre } = racine;
  const { TISSUS, ECRU, ENCRE, FIL } = Dessin;
  const TOUR = Math.PI * 2;
  const POLICE = '"Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", system-ui, sans-serif';

  const borner = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const adoucir = (t) => t * t * (3 - 2 * t);
  const DISCRET = 0.52; // la broderie reste en retrait pendant qu'on joue

  function toile(largeur, hauteur) {
    const t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(largeur));
    t.height = Math.max(1, Math.round(hauteur));
    return t;
  }

  /** Une trame de coton : fils de chaîne et de trame, à peine irréguliers. */
  function creerTrame() {
    const cote = 96;
    const t = toile(cote, cote);
    const c = t.getContext('2d');
    const image = c.createImageData(cote, cote);
    for (let y = 0; y < cote; y++) {
      for (let x = 0; x < cote; x++) {
        const dessus = (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? 1 : -1;
        const v = dessus * 9 + (Math.random() - 0.5) * 16;
        const i = (y * cote + x) * 4;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = v > 0 ? 255 : 0;
        image.data[i + 3] = Math.abs(v);
      }
    }
    c.putImageData(image, 0, 0);
    return t;
  }

  /** Un point de coton, avec sa petite ombre : `k` de 0 à 1 le fait sortir du tissu. */
  function point(c, p, k = 1) {
    const dx = Math.cos(p.angle) * 3.5 * k;
    const dy = Math.sin(p.angle) * 3.5 * k;
    c.moveTo(p.x - dx, p.y - dy);
    c.lineTo(p.x + dx, p.y + dy);
  }

  function coudreTous(c, points) {
    c.lineCap = 'round';
    c.save();
    c.translate(0.7, 1.2);
    c.strokeStyle = 'rgba(8, 13, 40, .5)';
    c.lineWidth = 2.6;
    c.beginPath(); points.forEach((p) => point(c, p)); c.stroke();
    c.restore();
    c.strokeStyle = ECRU;
    c.lineWidth = 2.4;
    c.beginPath(); points.forEach((p) => point(c, p)); c.stroke();
  }

  /** Les six pièces de la nuit, cousues entre les grues qui les portent et le texte qui commence à `bas`. */
  function placerLaTenture(largeur, hauteur, bas = Infinity) {
    const large = largeur > hauteur * 1.15;
    const parRang = large ? 6 : 3;
    const rapport = large ? 1.06 : 1.12;
    const y0 = Math.max(88, hauteur * (large ? 0.16 : 0.13));
    const cote = Math.min(large ? 118 : 112, (largeur - (large ? 90 : 40)) / parRang, (bas - 10 - y0) / (6 / parRang) / rapport);
    const haut = cote * rapport;
    const pieces = Array.from({ length: 6 }, (_, m) => ({
      x: largeur / 2 + ((m % parRang) - parRang / 2) * cote, y: y0 + Math.floor(m / parRang) * haut,
    }));
    return { pieces, cote, haut, parRang };
  }

  function creer(canvas, { calme = false } = {}) {
    const c = canvas.getContext('2d', { alpha: false });
    const trame = creerTrame();
    const scene = {
      largeur: 0, hauteur: 0, echelle: 1, ratio: 1,
      temps: 0,
      effets: [], etiquettes: [],
    };
    let tissu = null;      // le tissu et la craie du motif en cours
    let broderie = null;   // les points déjà cousus
    let ouvrage = null;
    let poussees = [];     // les points en train de sortir du tissu
    let onde = null;       // un motif fini s'allume en cercle, à partir du dernier point
    let ancien = null;     // l'image d'avant, qui s'efface quand on change de motif
    let motifCourant = 0;
    let secousse = 0;
    let decorAccueil = null;
    let tenture = null;
    let fond = null;       // le tissu nu de la fin de nuit et du vœu
    const ailes = [{ phase: 0, battement: 0.6 }, { phase: 1.5, battement: 0.6 }];
    let places = new Map(); // où chaque prise se tient sur le fil
    let modes = [0, 0];     // le mode d'emploi de chaque grue : visible (1) ou effacé (0)

    /* ---------- Taille et tissu ---------- */

    function redimensionner(largeurPx, hauteurPx, ratio) {
      const monde = Regles.dimensionsMonde(largeurPx, hauteurPx);
      Object.assign(scene, monde, { ratio });
      canvas.width = Math.round(largeurPx * ratio);
      canvas.height = Math.round(hauteurPx * ratio);
      decorAccueil = null;
      tenture = null;
      fond = null;
    }

    /** Vrai s'il faut recomposer `decor` : le texte posé en bas de l'écran a bougé depuis. */
    const perime = (decor, bas) => !decor || Math.abs(decor.bas - bas) > 2;

    /** Une image hors écran à la résolution du téléphone, où l'on dessine en unités du monde. */
    function toileDuMonde(largeur = scene.largeur, hauteur = scene.hauteur) {
      const k = scene.echelle * scene.ratio;
      const t = toile(largeur * k, hauteur * k);
      const ct = t.getContext('2d');
      ct.scale(k, k);
      return [t, ct];
    }

    function teindre(ct, couleur, x, y, l, h, taches = ['120, 160, 255', '10, 16, 52']) {
      ct.save();
      ct.beginPath(); ct.rect(x, y, l, h); ct.clip();
      ct.fillStyle = couleur;
      ct.fillRect(x, y, l, h);
      // L'indigo ne prend jamais tout à fait pareil partout.
      for (let i = 0; i < 9; i++) {
        const px = x + ((i * 0.377 + 0.13) % 1) * l;
        const py = y + ((i * 0.619 + 0.21) % 1) * h;
        const r = Math.max(l, h) * (0.16 + ((i * 0.23) % 0.2));
        const halo = ct.createRadialGradient(px, py, 0, px, py, r);
        halo.addColorStop(0, `rgba(${taches[i % 2]}, .13)`);
        halo.addColorStop(1, `rgba(${taches[i % 2]}, 0)`);
        ct.fillStyle = halo;
        ct.fillRect(x, y, l, h);
      }
      const motif = ct.createPattern(trame, 'repeat');
      const pas = Math.max(0.5, 1 / scene.echelle);
      ct.scale(pas, pas);
      ct.fillStyle = motif;
      ct.fillRect(x / pas, y / pas, l / pas, h / pas);
      ct.restore();
    }

    function assombrirLesBords(ct, force) {
      const { largeur: l, hauteur: h } = scene;
      const halo = ct.createRadialGradient(l / 2, h / 2, Math.min(l, h) * 0.45, l / 2, h / 2, Math.hypot(l, h) * 0.56);
      halo.addColorStop(0, 'rgba(8, 12, 40, 0)');
      halo.addColorStop(1, `rgba(8, 12, 40, ${force})`);
      ct.fillStyle = halo;
      ct.fillRect(0, 0, l, h);
    }

    /**
     * Prépare le tissu d'un motif : la craie dit ce qui reste à broder.
     * `fondu` : ce qui s'efface pour lui laisser la place, le « tissu » d'avant ou l'« ecran » entier.
     */
    function preparer(motif, parts, { dejaFaites = 0, fondu = null } = {}) {
      ancien = null;
      if (fondu && !calme) {
        const [image, ca] = toileDuMonde();
        const poser = (source) => ca.drawImage(source, 0, 0, scene.largeur, scene.hauteur);
        if (fondu === 'ecran') poser(canvas);
        else {
          poser(tissu);
          if (!onde) ca.globalAlpha = DISCRET;
          poser(broderie);
        }
        ancien = { image, reste: 1 };
      }
      motifCourant = motif;
      const points = Broderie.points(motif, scene.largeur, scene.hauteur);
      ouvrage = Broderie.creerOuvrage(points, parts);
      let ct;
      [tissu, ct] = toileDuMonde();
      teindre(ct, TISSUS[motif], 0, 0, scene.largeur, scene.hauteur);
      assombrirLesBords(ct, 0.34);
      ct.strokeStyle = 'rgba(196, 214, 255, .2)';
      ct.lineWidth = 1;
      ct.lineCap = 'butt';
      ct.beginPath(); points.forEach((p) => point(ct, p, 1.75)); ct.stroke();
      [broderie] = toileDuMonde();
      poussees = [];
      onde = null;
      places = new Map();
      for (let i = 0; i < dejaFaites; i++) stamper(Broderie.broder(ouvrage, scene.largeur / 2, scene.hauteur / 2));
    }

    function stamper(points) {
      if (points.length) coudreTous(broderie.getContext('2d'), points);
    }

    /** Une prise à cet endroit : la broderie avance tout autour. */
    function broder(x, y) {
      for (const p of Broderie.broder(ouvrage, x, y)) {
        poussees.push({ p, debut: scene.temps + Math.hypot(p.x - x, p.y - y) / 520 });
      }
    }

    /** Le motif est fini : il s'allume à partir de (x, y). */
    function illuminer(x, y) {
      onde = { x, y, debut: scene.temps + 0.25 };
    }

    function dessinerBroderie() {
      c.globalAlpha = DISCRET;
      c.drawImage(broderie, 0, 0, scene.largeur, scene.hauteur);
      const rayon = onde ? (scene.temps - onde.debut) * 760 : 0;
      if (rayon > 0) {
        c.save();
        if (rayon < Math.hypot(scene.largeur, scene.hauteur)) {
          c.beginPath(); c.arc(onde.x, onde.y, rayon, 0, TOUR); c.clip();
        }
        c.globalAlpha = 1;
        c.drawImage(broderie, 0, 0, scene.largeur, scene.hauteur);
        c.restore();
      }
      const mures = [];
      c.lineCap = 'round';
      c.strokeStyle = '#fffaf0';
      c.lineWidth = 2.5;
      // Regroupés par âge, pour ne changer d'opacité que quelques fois par image.
      const paliers = new Map();
      poussees = poussees.filter(({ p, debut }) => {
        const age = scene.temps - debut;
        if (age > 0.7) { mures.push(p); return false; }
        if (age > 0) {
          const palier = Math.round(borner((age - 0.25) / 0.45) * 5);
          if (!paliers.has(palier)) paliers.set(palier, []);
          paliers.get(palier).push({ p, k: borner(age / 0.16) * (1 + 0.35 * Math.max(0, 1 - Math.abs(age - 0.16) / 0.12)) });
        }
        return true;
      });
      for (const [palier, points] of paliers) {
        c.globalAlpha = onde ? 1 : 1 + (DISCRET - 1) * (palier / 5);
        c.beginPath(); points.forEach(({ p, k }) => point(c, p, k)); c.stroke();
      }
      c.globalAlpha = 1;
      stamper(mures);
    }

    function dessinerAncien(dt) {
      if (!ancien) return;
      ancien.reste -= dt / 0.7;
      if (ancien.reste <= 0) { ancien = null; return; }
      c.globalAlpha = adoucir(ancien.reste);
      c.drawImage(ancien.image, 0, 0, scene.largeur, scene.hauteur);
      c.globalAlpha = 1;
    }

    /* ---------- Petits effets ---------- */

    function effet(type, x, y, options = {}) {
      const durees = { plis: 0.6, eclaboussure: 0.45, coeur: 1.25, brins: 1.1, etincelles: 0.35 };
      const nombre = { plis: 6, eclaboussure: 7, brins: 9, etincelles: 7 }[type] || 0;
      scene.effets.push({
        type, x, y, age: 0, duree: durees[type], ...options,
        grains: Array.from({ length: nombre }, (_, i) => {
          const angle = (i / nombre) * TOUR + Math.random() * 0.7;
          const v = 40 + Math.random() * 90;
          return { vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, tour: Math.random() * TOUR, taille: 0.7 + Math.random() * 0.6 };
        }),
      });
      if (type === 'brins' && !calme) secousse = 1;
    }

    /** Les petites grues quittent le fil : on repart à zéro pour le motif suivant. */
    function libererLaGuirlande(partie) {
      for (const prise of partie.prises) {
        const p = surLeFil(partie.fil.noeuds, places.get(prise.id) ?? prise.t);
        scene.effets.push({
          type: 'envol', x: p.x, y: p.y + 7, age: -Math.random() * 0.35, duree: 1.6, grains: [],
          sens: prise.id % 2 ? 1 : -1, teinte: Dessin.teinteDe(motifCourant, prise.id), id: prise.id,
        });
      }
    }

    /** Un cœur au point avant. */
    function coeur(x, y, taille, alpha) {
      c.save();
      c.translate(x, y);
      c.scale(taille, taille);
      c.globalAlpha = alpha;
      c.lineCap = 'round';
      for (const [couleur, largeur, dy] of [['rgba(8, 13, 40, .45)', 3.4, 1.6], [ECRU, 3, 0]]) {
        c.strokeStyle = couleur;
        c.lineWidth = largeur;
        c.beginPath();
        for (let i = 0; i < 22; i++) {
          const bout = (t) => [16 * Math.sin(t) ** 3 * 1.35, dy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 1.35];
          c.moveTo(...bout(((i + 0.2) / 22) * TOUR));
          c.lineTo(...bout(((i + 0.76) / 22) * TOUR));
        }
        c.stroke();
      }
      c.restore();
    }

    function dessinerEffets(dt) {
      scene.effets = scene.effets.filter((e) => (e.age += dt) < e.duree);
      for (const e of scene.effets) {
        const t = Math.max(0, e.age / e.duree);
        if (e.type === 'envol') {
          const vole = Math.max(0, e.age);
          Dessin.petiteGrue(c, {
            x: e.x + Math.sin(vole * 5 + e.id) * 14 * vole + e.sens * vole * 60, y: e.y - vole * vole * 330 - vole * 40,
            sens: e.sens, battement: Math.sin(vole * 22 + e.id), teinte: e.teinte, echelle: 0.7 + t * 0.3,
          });
          continue;
        }
        if (e.type === 'coeur') {
          coeur(e.x, e.y - 26 * adoucir(t) - 24, 0.55 + 0.75 * adoucir(borner(t * 2.4)), 1 - borner((t - 0.6) / 0.4));
          continue;
        }
        c.globalAlpha = 1 - t * t;
        c.lineCap = 'round';
        for (const g of e.grains) {
          const chute = e.type === 'brins' ? 260 : e.type === 'eclaboussure' ? 300 : 60;
          const x = e.x + g.vx * e.age;
          const y = e.y + g.vy * e.age + (chute * e.age * e.age) / 2;
          if (e.type === 'plis') {
            c.save(); c.translate(x, y); c.rotate(g.tour + e.age * 6); c.scale(g.taille, g.taille);
            c.fillStyle = e.teinte[g.tour > 3 ? 0 : 1];
            c.beginPath(); c.moveTo(-4, 3); c.lineTo(4, 2); c.lineTo(0, -5); c.fill();
            c.restore();
          } else if (e.type === 'eclaboussure') {
            c.fillStyle = '#b9ecff';
            c.beginPath(); c.arc(x, y, 2.4 * g.taille * (1 - t * 0.6), 0, TOUR); c.fill();
          } else {
            const rouge = e.type === 'brins';
            const long = rouge ? 5 : 7 * (1 - t);
            const angle = rouge ? g.tour + e.age * 7 : Math.atan2(g.vy, g.vx);
            const loin = rouge ? 0 : 16;
            c.strokeStyle = rouge ? FIL.base : '#ffffff';
            c.lineWidth = rouge ? 3 : 2.2;
            c.beginPath();
            c.moveTo(x + Math.cos(angle) * loin, y + Math.sin(angle) * loin);
            c.lineTo(x + Math.cos(angle) * (loin + long), y + Math.sin(angle) * (loin + long));
            c.stroke();
          }
        }
        c.globalAlpha = 1;
      }
    }

    /** Coupe un texte en deux lignes à peu près égales s'il ne tient pas sur une. */
    function enLignes(texte, max) {
      if (c.measureText(texte).width <= max) return [texte];
      const mots = texte.split(' ');
      const coupes = mots.slice(1).map((_, i) => [mots.slice(0, i + 1).join(' '), mots.slice(i + 1).join(' ')]);
      const largeur = (lignes) => Math.max(...lignes.map((l) => c.measureText(l).width));
      return coupes.reduce((a, b) => (largeur(b) < largeur(a) ? b : a), [texte]);
    }

    /** Affiche un conseil au plus près de ce qu'il montre, sans cacher ni le fil, ni les grues, ni ce qui arrive. */
    function etiqueter({ texte, cible, reste, tant = null }, partie) {
      const u = 1 / scene.echelle;
      const corps = borner(9 + 5 * scene.echelle, 14, 20) * u;
      c.font = `700 ${corps}px ${POLICE}`;
      const lignes = enLignes(texte, scene.largeur - corps * 4.5);
      const l = Math.max(...lignes.map((t) => c.measureText(t).width)) + corps * 2.8;
      const h = corps * (1.35 * lignes.length + 0.8);
      const montre = cible();
      const [haut, bas] = [58 * u + h / 2, scene.hauteur - 14 * u - h / 2];
      const placer = (x, y) => ({ x: borner(x, l / 2 + 10, scene.largeur - l / 2 - 10), y: borner(y, haut, bas) });
      const places = [placer(scene.largeur / 2, haut), placer(scene.largeur / 2, bas)];
      const aEviter = [...partie.grues.flatMap(({ x, y }) => [{ x, y }, { x: x - 30, y }, { x: x + 30, y }]), ...partie.fil.noeuds, ...partie.volantes];
      modes.forEach((alpha, qui) => {
        if (alpha < 0.05) return;
        const mode = lieuDuModeDEmploi(qui);
        for (const dx of [-54, 0, 54]) for (const dy of [-46, 0, 46]) aEviter.push({ x: mode.x + dx * u, y: mode.y + dy * u });
      });
      if (montre) {
        const { x, y, vx = 0, vy = 0 } = montre;
        for (const cx of [-1, 0, 1]) for (const cy of [-1, 0, 1]) if (cx || cy) places.push(placer(x + cx * (l / 2 + 50), y + cy * (h / 2 + 44)));
        // La chose va bouger pendant qu'on lit : sa route compte autant que sa place.
        for (let t = 0; t <= 2.4; t += 0.3) aEviter.push({ x: x + vx * t, y: y + vy * t });
      }
      const cout = (place) => aEviter.filter((p) => Math.abs(p.x - place.x) < l / 2 + 24 && Math.abs(p.y - place.y) < h / 2 + 24).length
        + (montre ? Math.hypot(montre.x - place.x, montre.y - place.y) / 90 : 0);
      const { x, y } = places.reduce((a, b) => (cout(b) < cout(a) ? b : a));
      scene.etiquettes = [{ lignes, corps, l, h, x, y, cible, reste, tant, age: 0 }];
    }

    function dessinerEtiquettes(dt) {
      for (const e of scene.etiquettes) {
        e.age += dt;
        e.reste -= dt;
        if (e.tant && !e.tant()) e.reste = Math.min(e.reste, 0.25);
      }
      scene.etiquettes = scene.etiquettes.filter((e) => e.reste > 0);
      for (const { lignes, corps, l, h, x, y, cible, reste, age } of scene.etiquettes) {
        const u = 1 / scene.echelle;
        const montre = cible();
        c.globalAlpha = borner(age / 0.15) * borner(reste / 0.25);
        if (montre) {
          const depart = { x: borner(montre.x, x - l / 2, x + l / 2), y: borner(montre.y, y - h / 2, y + h / 2) };
          const d = Math.hypot(montre.x - depart.x, montre.y - depart.y);
          if (d > 34) {
            const k = 1 - 22 / d;
            c.strokeStyle = ECRU;
            c.lineCap = 'round';
            c.lineWidth = 2;
            c.setLineDash([5, 5]);
            c.beginPath(); c.moveTo(depart.x, depart.y); c.lineTo(depart.x + (montre.x - depart.x) * k, depart.y + (montre.y - depart.y) * k); c.stroke();
          }
        }
        c.lineCap = 'butt';
        c.fillStyle = 'rgba(8, 13, 40, .35)';
        c.fillRect(x - l / 2 + 2, y - h / 2 + 4, l, h);
        c.fillStyle = '#fbf6ea';
        c.fillRect(x - l / 2, y - h / 2, l, h);
        c.strokeStyle = FIL.base;
        c.lineWidth = 1.8 * u;
        c.setLineDash([3.4 * u, 3.4 * u]);
        for (const cote of [-1, 1]) {
          const bord = x + cote * (l / 2 - corps * 0.5);
          c.beginPath(); c.moveTo(bord, y - h / 2 + 2); c.lineTo(bord, y + h / 2 - 2); c.stroke();
        }
        c.setLineDash([]);
        c.fillStyle = ENCRE;
        c.font = `700 ${corps}px ${POLICE}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        lignes.forEach((t, i) => c.fillText(t, x, y + (i - (lignes.length - 1) / 2) * corps * 1.35 + corps * 0.04));
        c.globalAlpha = 1;
      }
    }

    /* ---------- Le mode d'emploi, brodé de chaque côté ---------- */

    const FLECHES = { haut: 0, droite: Math.PI / 2, bas: Math.PI, gauche: -Math.PI / 2 };

    function lieuDuModeDEmploi(qui) {
      const { largeur: l, hauteur: h } = scene;
      const debout = h > l;
      const marge = debout ? 0.25 : 0.16;
      return { x: l * (qui ? 1 - marge : marge), y: h * (debout ? 0.78 : 0.68) };
    }

    /** `doigt` : la grue se conduit au doigt, sinon au clavier. `alpha` s'efface quand la grue a volé. */
    function dessinerModeDEmploi(qui, doigt, alpha) {
      if (alpha <= 0) return;
      const u = 1 / scene.echelle;
      const { x, y } = lieuDuModeDEmploi(qui);
      c.save();
      c.translate(x, y);
      c.scale(u, u);
      c.globalAlpha = alpha;
      c.strokeStyle = ECRU;
      c.fillStyle = ECRU;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.lineWidth = 2.4;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 16px ${POLICE}`;
      if (doigt) {
        c.setLineDash([7, 6]);
        c.beginPath(); c.arc(0, -8, 40, 0, TOUR); c.stroke();
        c.setLineDash([]);
        const t = scene.temps * 1.9;
        c.globalAlpha = alpha * 0.9;
        c.beginPath(); c.arc(Math.sin(t) * 22, -8 + Math.sin(t * 2) * 11, 11, 0, TOUR); c.fill();
        c.globalAlpha = alpha;
        c.fillText('Glissez ici', 0, 52);
      } else {
        const touches = [['haut', 'Z', 0, -1], ['gauche', 'Q', -1, 0], ['bas', 'S', 0, 0], ['droite', 'D', 1, 0]];
        for (const [sens, lettre, cx, cy] of touches) {
          const px = cx * 42;
          const py = cy * 42 + 18;
          c.setLineDash([5, 4.6]);
          c.strokeRect(px - 18, py - 18, 36, 36);
          c.setLineDash([]);
          if (qui) {
            c.save();
            c.translate(px, py);
            c.rotate(FLECHES[sens]);
            c.beginPath(); c.moveTo(-6, 3); c.lineTo(0, -4); c.lineTo(6, 3); c.stroke();
            c.restore();
          } else {
            c.fillText(lettre, px, py + 1);
          }
        }
      }
      c.restore();
    }

    /* ---------- La partie ---------- */

    function commencerImage() {
      const k = scene.echelle * scene.ratio;
      let dx = 0;
      let dy = 0;
      if (secousse > 0.02) {
        dx = Math.sin(scene.temps * 71) * 6 * secousse * k;
        dy = Math.cos(scene.temps * 83) * 4 * secousse * k;
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = TISSUS[motifCourant];
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.setTransform(k, 0, 0, k, dx, dy);
    }

    /** Fait battre les ailes, plus vite quand la grue file ou monte. */
    function battre(q, grue, dt) {
      const allure = Math.hypot(grue.vx || 0, grue.vy || 0);
      ailes[q].phase += dt * (5.5 + Math.min(11, allure / 34) + Math.max(0, -(grue.vy || 0)) / 60);
      ailes[q].battement = 0.12 + 0.82 * Math.sin(ailes[q].phase);
      return ailes[q].battement;
    }

    function surLeFil(noeuds, t) {
      const place = borner(t) * (noeuds.length - 1);
      const i = Math.min(noeuds.length - 2, Math.floor(place));
      const k = place - i;
      const [a, b] = [noeuds[i], noeuds[i + 1]];
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }

    /** Les prises s'espacent d'elles-mêmes le long du fil, comme une guirlande. */
    function dessinerGuirlande(prises, noeuds, dt) {
      const rangees = [...prises].sort((a, b) => a.t - b.t);
      const taille = borner(0.86 - rangees.length * 0.008, 0.52, 0.76);
      rangees.forEach((prise, i) => {
        const voulue = (i + 1) / (rangees.length + 1);
        const actuelle = places.has(prise.id) ? places.get(prise.id) : prise.t;
        const t = actuelle + (voulue - actuelle) * (1 - Math.exp(-dt * 5));
        places.set(prise.id, t);
        const p = surLeFil(noeuds, t);
        const balance = Math.sin(scene.temps * 3 + prise.id) * 0.14;
        Dessin.petiteGrue(c, { x: p.x, y: p.y + 7, sens: prise.id % 2 ? 1 : -1, battement: 0.15 + balance, penche: balance, teinte: Dessin.teinteDe(motifCourant, prise.id), echelle: taille });
      });
    }

    function dessinerVent(vent) {
      const force = Math.abs(vent);
      if (force < 0.03) return;
      c.strokeStyle = ECRU;
      c.lineCap = 'round';
      c.lineWidth = 2;
      c.globalAlpha = force * 0.55;
      c.setLineDash([11, 8]);
      for (let i = 0; i < 12; i++) {
        const y = ((i * 0.618 + 0.07) % 1) * scene.hauteur;
        const parcours = scene.largeur + 260;
        const x = ((((i * 0.37) % 1) * parcours + Math.sign(vent) * scene.temps * (330 + (i % 4) * 70)) % parcours + parcours) % parcours - 130;
        const long = 70 + (i % 3) * 34;
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x + long * 0.35, y - 9, x + long * 0.65, y + 9, x + long, y);
        c.stroke();
      }
      c.setLineDash([]);
      c.globalAlpha = 1;
    }

    /** Redessine toute la partie. `aide` : pour chaque grue, { doigt, alpha } du mode d'emploi. */
    function dessinerJeu(partie, dt, aide = []) {
      scene.temps += dt;
      secousse *= Math.exp(-dt * 9);
      commencerImage();
      c.drawImage(tissu, 0, 0, scene.largeur, scene.hauteur);
      dessinerBroderie();
      dessinerAncien(dt);
      dessinerVent(partie.vent);

      modes = [0, 1].map((q) => aide[q]?.alpha ?? 0);
      aide.forEach(({ doigt, alpha }, q) => dessinerModeDEmploi(q, doigt, alpha));

      const battements = partie.grues.map((g, q) => battre(q, g, g.trempee ? dt * 0.2 : dt));
      const volent = partie.volantes.map((v) => ({ v, battement: Math.sin(v.age * 11 + v.id * 1.7) * 0.85 + 0.1, sens: (v.vx || Math.cos(v.id)) < 0 ? -1 : 1 }));

      // Les ombres d'abord, toutes ensemble.
      c.fillStyle = 'rgba(9, 14, 40, .32)';
      partie.grues.forEach((g, q) => Dessin.ombreDeGrue(c, { x: g.x, y: g.y, tourne: g.tourne, battement: g.trempee ? -0.75 : battements[q] }));
      for (const { v } of volent) { c.beginPath(); c.ellipse(v.x + 6, v.y + 11, 10, 4.5, 0.2, 0, TOUR); c.fill(); }
      for (const paire of partie.ciseaux) { c.beginPath(); c.ellipse(paire.x + 8, paire.y + 13, 26, 8, paire.cap, 0, TOUR); c.fill(); }

      // Tendu à bloc, le fil vibre.
      let noeuds = partie.fil.noeuds;
      const [a, b] = partie.grues.map(Regles.bec);
      const tension = borner((Math.hypot(b.x - a.x, b.y - a.y) / Regles.LONGUEUR - 0.97) / 0.03);
      if (tension > 0 && partie.fil.coupe === null) {
        noeuds = noeuds.map((n, i) => {
          const ventre = Math.sin((i / (noeuds.length - 1)) * Math.PI) * tension * 2.2;
          return { x: n.x + Math.sin(scene.temps * 90 + i) * ventre * 0.3, y: n.y + Math.sin(scene.temps * 110 + i * 0.9) * ventre };
        });
      }
      Dessin.fil(c, noeuds, { coupe: partie.fil.coupe, abri: partie.fil.abri > 0 && Math.sin(scene.temps * 16) > -0.4 });
      for (const i of partie.fil.reprises) if (i !== partie.fil.coupe) Dessin.noeudDeReprise(c, noeuds[i]);
      dessinerGuirlande(partie.prises, noeuds, dt);

      for (const { v, battement, sens } of volent) {
        Dessin.petiteGrue(c, { x: v.x, y: v.y, sens, battement, teinte: Dessin.teinteDe(motifCourant, v.id), echelle: 1.12 });
      }
      for (const g of partie.gouttes) Dessin.goutte(c, { x: g.x, y: g.y, penche: -partie.vent * 0.6 });
      for (const paire of partie.ciseaux) {
        const proche = paire.etat === 'approche' ? 0.55 + 0.35 * Math.sin(scene.temps * (paire.age > 1 ? 13 : 9)) : 0.12;
        Dessin.ciseaux(c, { x: paire.x, y: paire.y, cap: paire.cap, ouverture: proche });
      }
      partie.grues.forEach((g, q) => {
        if (g.abri > 0) {
          // À l'abri un instant : un cercle de points qui tourne, et s'efface vers la fin.
          c.strokeStyle = ECRU;
          c.lineCap = 'round';
          c.lineWidth = 2.4;
          c.globalAlpha = borner(g.abri / 0.5) * 0.9;
          c.setLineDash([8, 7.7]);
          c.lineDashOffset = -scene.temps * 40;
          c.beginPath(); c.arc(g.x, g.y - 5, 40, 0, TOUR); c.stroke();
          c.setLineDash([]);
          c.lineDashOffset = 0;
          c.globalAlpha = 1;
        }
        Dessin.grue(c, {
          x: g.x, y: g.y, tourne: g.tourne, battement: battements[q], papier: q ? 'rouge' : 'blanche',
          trempee: g.trempee, penche: borner(g.vy * 0.0008, -0.3, 0.3),
        });
        if (g.trempee) {
          c.fillStyle = '#b9ecff';
          for (let i = 0; i < 3; i++) {
            const t = (scene.temps * 1.3 + i / 3) % 1;
            c.globalAlpha = 1 - t;
            c.beginPath(); c.arc(g.x - 9 + i * 9, g.y + 14 + t * 24, 2.3, 0, TOUR); c.fill();
          }
          c.globalAlpha = 1;
        }
      });
      dessinerEffets(dt);
      dessinerEtiquettes(dt);
    }

    /* ---------- L'accueil ---------- */

    /** L'accueil, composé au-dessus de l'étiquette qui commence à `bas`. */
    function decorDAccueil(bas) {
      if (perime(decorAccueil, bas)) decorAccueil = composerAccueil(bas);
      return decorAccueil;
    }

    function composerAccueil(bas) {
      const { largeur: l, hauteur: h } = scene;
      const [image, ct] = toileDuMonde();
      const rive = h * (l > h * 1.15 ? 0.74 : 0.76);
      const titre = Titre.composer(l, h, bas);

      teindre(ct, '#1c2f70', 0, 0, l, rive + 2);
      assombrirLesBords(ct, 0.3);

      // La lune : un rond de coton écru, appliqué au point de surfil.
      const lune = l > h * 1.15 ? { x: l / 2, y: h * 0.36, r: h * 0.295 } : { x: l / 2, y: Math.min(h * 0.315, bas * 0.5), r: Math.min(l * 0.4, bas * 0.47) };
      ct.fillStyle = 'rgba(8, 12, 40, .4)';
      ct.beginPath(); ct.arc(lune.x + 4, lune.y + 7, lune.r, 0, TOUR); ct.fill();
      ct.save();
      ct.beginPath(); ct.arc(lune.x, lune.y, lune.r, 0, TOUR); ct.clip();
      teindre(ct, '#f6eedd', lune.x - lune.r, lune.y - lune.r, lune.r * 2, lune.r * 2, ['255, 255, 255', '222, 196, 140']);
      ct.strokeStyle = 'rgba(150, 160, 196, .55)';
      ct.lineCap = 'round';
      ct.lineWidth = 2;
      ct.setLineDash([5, 5]);
      for (const [dx, dy, r] of [[-0.42, -0.4, 0.2], [0.36, 0.45, 0.24], [0.5, -0.42, 0.12], [-0.3, 0.56, 0.12]]) {
        ct.beginPath(); ct.arc(lune.x + dx * lune.r, lune.y + dy * lune.r, r * lune.r, 0, TOUR); ct.stroke();
      }
      ct.setLineDash([]);
      ct.restore();
      ct.strokeStyle = '#d9cdb2';
      ct.lineWidth = 2.2;
      ct.beginPath();
      const surfil = Math.round((lune.r * TOUR) / 11);
      for (let i = 0; i < surfil; i++) {
        const angle = (i / surfil) * TOUR;
        ct.moveTo(lune.x + Math.cos(angle) * (lune.r - 6), lune.y + Math.sin(angle) * (lune.r - 6));
        ct.lineTo(lune.x + Math.cos(angle + 0.02) * (lune.r + 2.5), lune.y + Math.sin(angle + 0.02) * (lune.r + 2.5));
      }
      ct.stroke();

      // La mer : une deuxième pièce de tissu, brodée de vagues.
      ct.fillStyle = 'rgba(8, 12, 40, .4)';
      ct.fillRect(0, rive - 5, l, 8);
      teindre(ct, '#3459ad', 0, rive, l, h - rive);
      ct.save();
      ct.translate(0, rive + 9);
      const vagues = Broderie.points(0, l, h - rive - 9);
      ct.globalAlpha = 0.85;
      coudreTous(ct, vagues);
      ct.restore();
      ct.strokeStyle = ECRU;
      ct.lineWidth = 2.2;
      ct.setLineDash([8, 6]);
      ct.beginPath(); ct.moveTo(4, rive + 4); ct.lineTo(l, rive + 4); ct.stroke();
      ct.setLineDash([]);
      return { image, titre, bas };
    }

    /** Les brins de grues déjà réunies : un par nuit, dans les couleurs des six motifs, jusqu'au prochain vœu. */
    function dessinerBrins(grues) {
      const { largeur: l, hauteur: h } = scene;
      const parBrin = 200;
      const ecran = l > h * 1.15;
      const ecart = ecran ? 15 : 13;
      const seuils = [20, 45, 75, 110, 150, 200];
      for (let brin = 0; brin * parBrin < grues; brin++) {
        const ici = Math.min(parBrin, grues - brin * parBrin);
        const x = l - (ecran ? 84 : 74) / scene.echelle - brin * ecart;
        const n = Math.ceil(ici / 5);
        const pas = ecran ? 2.35 : 3;
        c.strokeStyle = FIL.base;
        c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 8 + n * pas); c.stroke();
        for (let i = n - 1; i >= 0; i--) {
          const rang = i * 5;
          const motif = seuils.findIndex((s) => rang < s);
          const [clair, fonce] = Dessin.teinteDe(motif, i);
          const y = 8 + i * pas;
          c.fillStyle = fonce;
          c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x - 5.6, y - 1.4); c.lineTo(x, y); c.fill();
          c.fillStyle = clair;
          c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x + 5.6, y - 1.4); c.lineTo(x, y); c.fill();
        }
      }
    }

    /**
     * `bas` : où commence l'étiquette. `presents` : qui a déjà dit « je suis là ». `deroulement` : { noeuds, grues }
     * quand le titre se défait, et `avance` (de 0 à 1) laisse alors venir le tissu du premier motif.
     */
    function dessinerAccueil(dt, { bas, presents, grues, deroulement = null, avance = 0 }) {
      scene.temps += dt;
      const { image, titre } = decorDAccueil(bas);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(image, 0, 0);
      const k = scene.echelle * scene.ratio;
      c.setTransform(k, 0, 0, k, 0, 0);
      dessinerBrins(grues);
      if (avance > 0) {
        c.globalAlpha = adoucir(borner(avance));
        c.drawImage(tissu, 0, 0, scene.largeur, scene.hauteur);
        c.globalAlpha = 1;
      }

      const places0 = titre.grues.map((g, q) => {
        const flotte = calme ? 0 : Math.sin(scene.temps * 1.7 + q * 2) * 1.6;
        const { x, y } = deroulement ? deroulement.grues[q] : { x: g.x, y: g.y + (presents[q] ? -Math.abs(Math.sin(scene.temps * 7)) * 7 : flotte) };
        return { x, y, tourne: g.tourne, vx: presents[q] ? 260 : 0, vy: 0 };
      });
      const battements = places0.map((g, q) => (calme && !presents[q] && !deroulement ? 0.7 : battre(q, g, dt)));
      c.fillStyle = 'rgba(9, 14, 40, .32)';
      places0.forEach((g, q) => Dessin.ombreDeGrue(c, { ...g, battement: battements[q] }));

      let noeuds = deroulement ? deroulement.noeuds : titre.fil;
      if (!deroulement) {
        // Le bout du fil suit le bec quand la grue sautille.
        const n = noeuds.length;
        const decalages = places0.map((g, q) => g.y - titre.grues[q].y);
        noeuds = noeuds.map((p, i) => ({ x: p.x, y: p.y + decalages[0] * Math.max(0, 1 - i / 14) + decalages[1] * Math.max(0, 1 - (n - 1 - i) / 14) }));
      }
      Dessin.fil(c, noeuds, { epaisseur: 1.12 });
      if (avance < 1) {
        c.globalAlpha = borner(1 - avance * 3);
        c.strokeStyle = FIL.base;
        c.fillStyle = FIL.base;
        c.lineCap = 'round';
        c.lineWidth = 4.4;
        for (const [de, a] of titre.barres) { c.beginPath(); c.moveTo(de.x, de.y); c.lineTo(a.x, a.y); c.stroke(); }
        for (const p of titre.points) { c.beginPath(); c.arc(p.x, p.y, 3.6, 0, TOUR); c.fill(); }
        c.globalAlpha = 1;
      }
      places0.forEach((g, q) => Dessin.grue(c, { ...g, battement: battements[q], papier: q ? 'rouge' : 'blanche' }));
    }

    /** Prépare le passage du titre au jeu : les deux grues quittent leur place et tirent sur le fil. */
    const titreEnCours = (bas) => decorDAccueil(bas).titre;

    /* ---------- La tenture de fin de nuit ---------- */

    function coudreLaTenture(bas) {
      const place = placerLaTenture(scene.largeur, scene.hauteur, bas);
      const { pieces, cote, haut } = place;
      const [image, ct] = toileDuMonde();
      pieces.forEach(({ x, y }, m) => {
        ct.fillStyle = 'rgba(8, 12, 40, .4)';
        ct.fillRect(x + 5, y + 8, cote, haut);
        teindre(ct, TISSUS[m], x, y, cote + 0.5, haut + 0.5);
        ct.save();
        ct.translate(x + 6, y + 6);
        ct.scale(0.62, 0.62);
        coudreTous(ct, Broderie.points(m, (cote - 12) / 0.62, (haut - 12) / 0.62));
        ct.restore();
        ct.strokeStyle = FIL.base;
        ct.lineWidth = 1.8;
        ct.setLineDash([5, 4]);
        ct.strokeRect(x + 3, y + 3, cote - 6, haut - 6);
        ct.setLineDash([]);
      });
      return { ...place, image, bas };
    }

    /** `bas` : où commence le texte, sous la tenture. */
    function dessinerNuit(dt, { bas }) {
      scene.temps += dt;
      if (perime(tenture, bas)) tenture = coudreLaTenture(bas);
      tendreLeFond();
      c.drawImage(tenture.image, 0, 0, scene.largeur, scene.hauteur);
      // Les deux grues portent la tenture par les coins, chacune tirant de son côté.
      const [gauche, droite] = [tenture.pieces[0], tenture.pieces[tenture.parRang - 1]];
      const coins = [{ x: gauche.x + 3, y: gauche.y + 3 }, { x: droite.x + tenture.cote - 3, y: droite.y + 3 }];
      const oiseaux = coins.map((coin, q) => ({
        x: coin.x + (q ? -24 : 24), y: coin.y - 42 + (calme ? 0 : Math.sin(scene.temps * 1.9 + q * 2.2) * 3), tourne: q ? 1 : -1,
      }));
      const [becG, becD] = oiseaux.map(Regles.bec);
      const bord = Array.from({ length: 24 }, (_, i) => ({ x: coins[0].x + ((coins[1].x - coins[0].x) * i) / 23, y: coins[0].y + Math.sin((i / 23) * Math.PI) * 5 }));
      Dessin.fil(c, [becG, { x: (becG.x + coins[0].x) / 2 - 3, y: (becG.y + coins[0].y) / 2 }, ...bord, { x: (becD.x + coins[1].x) / 2 + 3, y: (becD.y + coins[1].y) / 2 }, becD]);
      oiseaux.forEach((g, q) => Dessin.grue(c, { ...g, battement: calme ? 0.7 : battre(q, { vx: 120, vy: 0 }, dt), papier: q ? 'rouge' : 'blanche' }));
    }

    function tendreLeFond() {
      if (!fond) {
        const [image, ct] = toileDuMonde();
        teindre(ct, '#1c2f70', 0, 0, scene.largeur, scene.hauteur);
        assombrirLesBords(ct, 0.4);
        fond = image;
      }
      const k = scene.echelle * scene.ratio;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.drawImage(fond, 0, 0, scene.largeur, scene.hauteur);
    }

    /* ---------- Le vœu ---------- */

    let mille = null;

    /** Mille petites grues en suspens ; `envol` (en secondes) les emporte. */
    function dessinerVoeu(dt, envol) {
      scene.temps += dt;
      const { largeur: l, hauteur: h } = scene;
      tendreLeFond();
      if (!mille) {
        mille = Array.from({ length: 1000 }, (_, i) => {
          // Une spirale de tournesol, étirée à la forme de l'écran.
          const r = Math.sqrt((i + 0.5) / 1000);
          const angle = i * 2.39996;
          return { rx: r * Math.cos(angle), ry: r * Math.sin(angle), teinte: Dessin.teinteDe(5, i), phase: (i * 0.7) % TOUR, delai: (1 - r) * 0.9 + (i % 13) * 0.05, id: i };
        });
      }
      for (const g of mille) {
        const vole = Math.max(0, envol - g.delai);
        const angle = calme ? 0 : scene.temps * 0.05;
        const x0 = l / 2 + (g.rx * Math.cos(angle) - g.ry * Math.sin(angle)) * l * 0.52;
        const y0 = h / 2 + (g.rx * Math.sin(angle) + g.ry * Math.cos(angle)) * h * 0.52;
        const x = x0 + Math.sin(g.phase + vole * 2.2) * vole * 34;
        const y = y0 - vole * vole * 190 - vole * 30;
        if (y < -20) continue;
        const aile = Math.sin(scene.temps * (vole ? 15 : 3) + g.phase);
        const [clair, fonce] = g.teinte;
        c.fillStyle = fonce;
        c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x - 8, y - 2 - aile * 5); c.lineTo(x, y - 1); c.fill();
        c.fillStyle = clair;
        c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x + 8, y - 2 - aile * 5); c.lineTo(x, y - 1); c.fill();
      }
      return envol > 0 && envol > 0.9 + 0.65 + Math.sqrt((h + 60) / 190);
    }

    return Object.assign(scene, {
      redimensionner, preparer, broder, illuminer, effet, etiqueter, libererLaGuirlande,
      dessinerJeu, dessinerAccueil, titreEnCours, dessinerNuit, dessinerVoeu,
    });
  }

  racine.Scene = { creer, placerLaTenture, POLICE };
})(globalThis);
