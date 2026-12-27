/*
 * Ce qu'on voit et ce qu'on touche à chaque étape. Une vue par type d'étape ; chacune reçoit un contexte :
 *   zone        l'élément où se dessiner
 *   ep, cote    l'épreuve et notre côté (voir js/regles.js)
 *   direct      vrai si les deux téléphones sont reliés
 *   vif         ce qu'on publie en continu, et autreVif() ce que publie l'autre pour cette étape
 *   pas         notre avancement, et autrePas() celui de l'autre
 *   finir(note) l'étape est finie de notre côté ; suite() quand on peut passer à la suivante sans liaison
 * et rend { avancer(dt), sonner() } : une image de plus, et la colle a séché.
 */
(function (racine) {
  'use strict';

  const { Regles, Gestes, Traits, Chien, Meubles, Piece, Page, Textes } = racine;
  const { chemin, rond, boite, placer, pied, quincaille, outil, symbole, fil, charge, obstacle, enNotice, enSilhouette, COULEURS: K } = Traits;
  const { el, svg, texte, boutonner, suivre, vibrer } = Page;

  const borner = (v, a, b) => Math.min(b, Math.max(a, v));
  const pixels = (v) => Math.round(v * 10) / 10;
  const vers = (g, x, y, k = 1, angle = 0) => { g.style.transform = `translate(${pixels(x)}px, ${pixels(y)}px) rotate(${pixels(angle)}deg) scale(${k})`; };

  /* ---------- Une étape avec notice : à gauche ce que je dicte, à droite ce que je monte ---------- */

  function volets(ctx, { notice, etabli, bouton, valider }) {
    const dom = el(`<div class="volets">
      <section class="notice"><h2>La notice de ta moitié</h2>${notice}</section>
      <section class="etabli" aria-label="Ton établi">${etabli}
        <div class="action"><button class="gros" type="button" disabled>${bouton}</button></div>
      </section>
    </div>`);
    ctx.zone.append(dom);
    const gros = dom.querySelector('.gros');
    let clos = false;
    gros.addEventListener('click', () => valider());
    return {
      dom, gros,
      get clos() { return clos; },
      /** Plus rien à toucher ici : il reste la notice, dont l'autre a peut-être encore besoin. */
      clore() {
        clos = true;
        dom.classList.add('clos');
        const action = dom.querySelector('.action');
        action.replaceChildren(el('<p class="fini">C’est fait ! Ta moitié a peut-être encore besoin de sa notice.</p>'));
        if (!ctx.direct) {
          const suite = el('<button class="gros" type="button">Elle a fini aussi</button>');
          suite.addEventListener('click', () => ctx.suite());
          action.append(suite);
        }
      },
    };
  }

  /* ---------- Les pieds ---------- */

  function pieces(ctx) {
    const { ep, cote, son } = ctx;
    const [miens, siens] = [ep.cotes[cote], ep.cotes[1 - cote]];
    const f = Meubles.teinte(ctx.pas.coloris);
    const PRISES = [118, 242];
    const notice = svg(360, 204, enNotice(siens.bons.map((b, i) => placer(pied(siens.profils[b], '#fff', 2.1), 104 + i * 152, 8, { taille: 1.24 })).join(''))
      + texte(104, 196, 'devant') + texte(256, 196, 'derrière'), 'class="dessin"');
    const etabli = svg(360, 316, PRISES.map((x, i) => `<rect class="prise" x="${x - 24}" y="34" width="48" height="122" rx="8" stroke-width="2.5" stroke-dasharray="7 8"/>${texte(i ? x + 34 : x - 34, 100, i ? 'derrière' : 'devant', { ancre: i ? 'start' : 'end' })}`).join('')
      + boite(40, 14, 280, 18, f, 8)
      + miens.profils.map((p, i) => `<g class="glisse" data-i="${i}">${boite(-29, -6, 58, 144, 'transparent', 0, 0)}${pied(p)}</g>`).join(''), 'class="dessin"');

    const v = volets(ctx, { notice, etabli, bouton: 'Visser les pieds', valider });
    const montes = [null, null];
    const pieds = [...v.dom.querySelectorAll('.glisse')];
    const ranger = () => {
      pieds.forEach((g, i) => { const p = montes.indexOf(i); vers(g, p < 0 ? 30 + i * 60 : PRISES[p], p < 0 ? 180 : 32, p < 0 ? 1 : 0.92); });
      v.dom.querySelectorAll('.prise').forEach((prise, i) => prise.classList.toggle('attend', montes[i] === null && !montes.slice(0, i).includes(null)));
      v.gros.disabled = montes.includes(null);
    };
    pieds.forEach((g, i) => boutonner(g, () => {
      if (v.clos) return;
      const p = montes.indexOf(i);
      const libre = montes.indexOf(null);
      if (p >= 0) { montes[p] = null; son('retire'); } else if (libre >= 0) { montes[libre] = i; son('pose', { rang: libre * 2 }); } else son('toc');
      ranger();
    }, `Pied ${i + 1}`));
    ranger();

    function valider() {
      if (v.clos) return;
      // La colle a séché avant la fin : ce sont les premiers pieds venus qui restent.
      montes.forEach((m, p) => { if (m === null) montes[p] = pieds.findIndex((_, i) => !montes.includes(i)); });
      ranger();
      v.clore();
      son('clac');
      ctx.finir({ fautes: Regles.juger(ep, cote, montes), pieces: montes.map((i) => miens.profils[i]) });
    }
    return { avancer() {}, sonner: valider };
  }

  /* ---------- La quincaille ---------- */

  function sachet(ctx) {
    const { ep, cote, son } = ctx;
    const { tas } = ep.cotes[cote];
    const { liste } = ep.cotes[1 - cote];
    const pas = 360 / liste.length;
    const notice = svg(360, 128, enNotice(liste.map(([sorte], i) => placer(quincaille(sorte), pas * (i + 0.5), 46, { taille: 1.35 })).join(''))
      + liste.map(([, n], i) => texte(pas * (i + 0.5), 118, `×${n}`, { taille: 28 })).join(''), 'class="dessin"');
    const etabli = svg(360, 316, chemin('M14 212H346V302Q346 310 338 310H22Q14 310 14 302Z', 'rgba(255,255,255,.6)') + boite(7, 203, 346, 13, '#fff', 5) + boite(300, 199, 16, 21, K.tomate, 4)
      + tas.map((sorte, i) => `<g class="glisse" data-i="${i}">${rond(0, 0, 33, 'transparent', 0)}${quincaille(sorte)}</g>`).join(''), 'class="dessin"');
    const v = volets(ctx, { notice, etabli, bouton: 'Fermer le sachet', valider });

    // Le tas : une grille qu'on a bousculée.
    const h = Regles.hasard(ctx.graine + 7 + cote);
    const cases = h.melanger(Array.from({ length: 15 }, (_, i) => i)).slice(0, tas.length)
      .map((c) => [38 + (c % 5) * 71 + h.entre(-8, 8), 36 + Math.floor(c / 5) * 61 + h.entre(-6, 6), h.entre(-55, 55)]);
    const dedans = [];
    const objets = [...v.dom.querySelectorAll('.glisse')];
    const ranger = () => {
      objets.forEach((g, i) => {
        const k = dedans.indexOf(i);
        if (k < 0) vers(g, cases[i][0], cases[i][1], 0.96, cases[i][2]);
        else vers(g, 40 + (k % 7) * 46.6, 241 + Math.floor(k / 7) * 44, 0.62);
      });
      v.gros.disabled = !dedans.length;
    };
    objets.forEach((g, i) => boutonner(g, () => {
      if (v.clos) return;
      const k = dedans.indexOf(i);
      if (k >= 0) { dedans.splice(k, 1); son('retire'); } else { dedans.push(i); son('pose', { rang: dedans.length - 1 }); }
      ranger();
    }, tas[i].replace('-', ' ')));
    ranger();

    function valider() {
      if (v.clos) return;
      v.clore();
      son('clac');
      ctx.finir({ fautes: Regles.juger(ep, cote, dedans.map((i) => tas[i])) });
    }
    return { avancer() {}, sonner: valider };
  }

  /* ---------- Les fils ---------- */

  function fils(ctx) {
    const { ep, cote, son } = ctx;
    const [mien, sien] = [ep.cotes[cote], ep.cotes[1 - cote]];
    const n = mien.fils.length;
    const lignes = Regles.hasard(ctx.graine + 3 + cote).melanger(sien.fils.map((_, i) => i));
    const notice = svg(360, n * 46 + 4, lignes.map((i, r) => {
      const y = 25 + r * 46;
      return fil(`M26 ${y}H168`, { motif: sien.fils[i].motif, teinte: null }) + chemin(`M192 ${y}H232M222 ${y - 9}L232 ${y}L222 ${y + 9}`, 'none', 3) + placer(symbole(sien.bornes[sien.plan[i]]), 288, y, { taille: 0.94 });
    }).join(''), 'class="dessin"');

    const f = Meubles.teinte(ctx.pas.coloris);
    const haut = (i) => 40 + (i * 280) / (n - 1);
    const borne = (b) => 30 + b * 60;
    const etabli = svg(360, 316, boite(8, -8, 344, 30, f, 8)
      + mien.bornes.map((s, b) => `<g class="borne" data-b="${b}">${boite(borne(b) - 27, 232, 54, 78, '#fff', 8)}${rond(borne(b), 246, 7.5, '#000', 0)}${placer(symbole(s), borne(b), 284, { taille: 0.92 })}</g>`).join('')
      + mien.fils.map((_, i) => `<g class="brin" data-i="${i}"></g>`).join('')
      + mien.fils.map((_, i) => `<g class="lampe" data-i="${i}">${rond(haut(i), 27, 10, '#8b949b')}</g>`).join('')
      + mien.fils.map((_, i) => `<circle class="prise-fil" data-i="${i}" r="29" fill="transparent" stroke="none"/>`).join(''), 'class="dessin"');
    const v = volets(ctx, { notice, etabli, bouton: 'Allumer', valider });
    const dessin = v.dom.querySelector('.etabli svg');
    const branches = Array(n).fill(null);
    const bouts = Array.from({ length: n }, (_, i) => ({ x: haut(i) + (i % 2 ? 12 : -12), y: 118 + (i % 3) * 16 }));
    const repos = bouts.map((b) => ({ ...b }));
    let choisi = null;

    const brins = [...v.dom.querySelectorAll('.brin')];
    const prises = [...v.dom.querySelectorAll('.prise-fil')];
    const tracer = (i) => {
      const { x, y } = bouts[i];
      const mou = Math.max(34, (y - 30) * 0.55);
      brins[i].innerHTML = fil(`M${pixels(haut(i))} 30C${pixels(haut(i))} ${pixels(30 + mou)} ${pixels(x)} ${pixels(y - mou)} ${pixels(x)} ${pixels(y)}`, mien.fils[i]) + boite(pixels(x - 5), pixels(y - 4), 10, 16, K.caramel, 2, 2) + (choisi === i ? rond(pixels(x), pixels(y), 24, 'none', 3) : '');
      prises[i].setAttribute('cx', pixels(x));
      prises[i].setAttribute('cy', pixels(y));
    };
    const poser = (i, b) => {
      const chasse = b === null ? -1 : branches.indexOf(b);
      if (chasse >= 0 && chasse !== i) { branches[chasse] = null; Object.assign(bouts[chasse], repos[chasse]); tracer(chasse); }
      branches[i] = b;
      Object.assign(bouts[i], b === null ? repos[i] : { x: borne(b), y: 236 });
      choisi = null;
      tracer(i);
      son(b === null ? 'retire' : 'pose', { rang: b ?? 0 });
      v.gros.disabled = branches.includes(null);
    };
    const brancherChoisi = (b) => { if (!v.clos && choisi !== null) poser(choisi, b); };
    v.dom.querySelectorAll('.borne').forEach((g, b) => boutonner(g, () => brancherChoisi(b), `Borne ${b + 1}`));
    prises.forEach((prise, i) => {
      let parti = false;
      suivre(prise, dessin, {
        prendre: () => { if (v.clos) return false; parti = false; brins[i].parentNode.insertBefore(brins[i], v.dom.querySelector('.lampe')); return true; },
        bouger(p) {
          if (v.clos || (!parti && Math.hypot(p.x - bouts[i].x, p.y - bouts[i].y) < 7)) return;
          if (!parti) { parti = true; branches[i] = null; choisi = null; v.gros.disabled = true; }
          bouts[i].x = borner(p.x, 6, 354);
          bouts[i].y = borner(p.y, 50, 300);
          tracer(i);
        },
        lacher() {
          if (v.clos) return;
          if (!parti) { // un simple toucher : on choisit le fil, puis on touche une borne
            const avant = choisi;
            choisi = avant === i ? null : i;
            if (avant !== null) tracer(avant);
            tracer(i);
            son('toc');
            return;
          }
          const b = Math.round((bouts[i].x - 30) / 60);
          poser(i, bouts[i].y > 178 && b >= 0 && b < 6 ? b : null);
        },
      });
      boutonner(prise, (e) => { if (e.type === 'keydown' && !v.clos) { choisi = i; bouts.forEach((_, j) => tracer(j)); } }, `Fil ${i + 1}`);
    });
    bouts.forEach((_, i) => tracer(i));

    let allumage = null;
    const bons = () => mien.plan.map((b, i) => (branches[i] === b ? 1 : 0));
    function valider() {
      if (v.clos || allumage) return;
      choisi = null;
      bouts.forEach((_, i) => tracer(i));
      allumage = { t: 0, vus: 0 };
      v.gros.disabled = true;
      v.dom.classList.add('clos');
    }
    return {
      avancer(dt) {
        if (!allumage || v.clos) return;
        allumage.t += dt;
        const lampes = bons();
        while (allumage.vus < n && allumage.t > 0.15 + allumage.vus * 0.22) {
          const i = allumage.vus++;
          const g = v.dom.querySelectorAll('.lampe')[i];
          if (lampes[i]) { g.innerHTML = rond(haut(i), 27, 22, 'rgba(255,240,170,.75)', 0) + rond(haut(i), 27, 10, '#ffe27a'); son('lumiere', { rang: i }); } else son('gresille');
        }
        if (allumage.t < 0.7 + n * 0.22) return;
        v.clore();
        ctx.finir({ fautes: Regles.juger(ep, cote, branches), lampes });
      },
      sonner: valider,
    };
  }

  /* ---------- Une étape à cheval sur les deux écrans ---------- */

  /** Un dessin au pixel près, avec une consigne par-dessus. */
  /** `aCheval` : le dessin continue sur l'autre téléphone, on tient aussi compte de la place qu'il y a là-bas. */
  function toile(ctx, nom, aCheval = false) {
    const cadre = el(`<div class="cadre">${svg(10, 10, '', `class="toile" role="img" aria-label="${nom}"`)}</div>`);
    const consigne = el('<p class="consigne" aria-live="polite"></p>');
    ctx.zone.append(cadre, consigne);
    let place = '';
    const t = {
      cadre, dom: cadre.querySelector('svg'), l: 0, h: 0, commun: null,
      /** Rend vrai si la place a changé depuis la dernière fois. */
      mesurer() {
        const { clientWidth: l, clientHeight: h } = cadre;
        const commun = aCheval ? ctx.aDeux(l, h) : { l, h };
        const cle = [l, h, commun.l, commun.h].join();
        if (cle === place) return false;
        place = cle;
        Object.assign(t, { l, h, commun });
        t.dom.setAttribute('viewBox', `0 0 ${l} ${h}`);
        return true;
      },
      dire(mots, ton = '') {
        const propre = Textes.propre(mots);
        if (consigne.textContent !== propre) consigne.textContent = propre;
        consigne.dataset.ton = ton;
      },
    };
    t.mesurer();
    return t;
  }

  /** Une main gantée qui serre quelque chose, et son bras vers le bas. */
  const main = (x, y, s, h) => chemin(`M${x + s * 26} ${h + 40}C${x + s * 30} ${(y + h) / 2 + 30} ${x + s * 14} ${y + 60} ${x} ${y + 10}`, 'none', 37)
    + `<path d="M${x + s * 26} ${h + 40}C${x + s * 30} ${(y + h) / 2 + 30} ${x + s * 14} ${y + 60} ${x} ${y + 10}" stroke="${K.zinc}" stroke-width="31"/>`
    + placer(boite(-19, -26, 38, 50, '#fff', 13, 3) + chemin('M-19 -13H7M-19 -1H8M-19 11H7', 'none', 2.5) + chemin('M4 -25C20 -24 26 -12 20 -3C14 4 6 0 4 -8', '#fff', 3), x, y).replace('scale(1)', `scale(${s},1)`);

  /* ---------- Les outils ---------- */

  function passer(ctx) {
    const { ep, cote, son, pas } = ctx;
    const tous = Gestes.tousLesOutils(ep.depart);
    const miens = ep.places[cote];
    const t = toile(ctx, 'Un panneau où raccrocher les outils, et un établi où ils traînent');
    t.dom.innerHTML = '<g class="panneau"></g><g class="passage"></g><g class="outils"></g>';
    const objets = new Map();
    let mur; let etabli; let taille; let crochets; let fini = false; let depart = true;

    const bords = () => ({ largeur: etabli.l, hauteur: etabli.h, marge: 34, cote });
    function disposer() {
      const couche = t.l > t.h * 1.15;
      const part = couche ? 0.46 : 0.45;
      // Debout, la consigne prend le haut du dessin ; couché, elle tient dans la barre de titre.
      mur = couche ? { x: cote ? t.l * (1 - part) : 0, y: 0, l: t.l * part, h: t.h } : { x: 0, y: 44, l: t.l, h: t.h * part - 44 };
      etabli = couche ? { x: cote ? 0 : t.l * part, y: 0, l: t.l * (1 - part), h: t.h } : { x: 0, y: t.h * part, l: t.l, h: t.h * (1 - part) };
      const cadre = { x: mur.x + 10, y: mur.y + 4, l: mur.l - 20, h: mur.h - 12 };
      const [colonnes, cellule] = [2, 3, 4, 5].map((c) => [c, Math.min(cadre.l / c, cadre.h / Math.ceil(miens.length / c))]).sort((a, b) => b[1] - a[1])[0];
      taille = Math.min(1.05, cellule / 108);
      const rangs = Math.ceil(miens.length / colonnes);
      crochets = miens.map((_, i) => {
        const r = Math.floor(i / colonnes);
        const dansLeRang = r === rangs - 1 ? miens.length - r * colonnes : colonnes;
        return { x: cadre.x + (cadre.l / dansLeRang) * ((i % colonnes) + 0.5), y: cadre.y + (cadre.h / rangs) * (r + 0.5) };
      });
      let trous = '';
      for (let y = cadre.y + 14; y < cadre.y + cadre.h - 6; y += 24) for (let x = cadre.x + 14; x < cadre.x + cadre.l - 6; x += 24) trous += `M${x} ${y}h.1`;
      t.dom.querySelector('.panneau').innerHTML = boite(cadre.x, cadre.y, cadre.l, cadre.h, K.bouleau, 10, 3) + chemin(trous, 'none', 4, ' opacity=".28"')
        + crochets.map((c, i) => placer(`<g opacity=".3">${enSilhouette(outil(miens[i]))}</g>`, c.x, c.y, { taille: taille.toFixed(3) })).join('');
      const s = cote ? 1 : -1;
      const bord = Piece.seuil(cote, t.l);
      const fleches = [0, 1, 2].map((i) => chemin(`M${bord + s * (24 + i * 13)} ${-11}l${-s * 9} 11l${s * 9} 11`, 'none', 4, ` opacity="${0.75 - i * 0.24}"`)).join('');
      t.dom.querySelector('.passage').innerHTML = [0.2, 0.5, 0.8].map((y) => `<g transform="translate(0 ${pixels(etabli.y + etabli.h * y)})">${fleches}</g>`).join('');
      for (const o of objets.values()) { o.x = borner(o.x, 34, etabli.l - 34); o.y = borner(o.y, 34, etabli.h - 34); }
    }
    disposer();

    const absolu = (o) => (o.accroche >= 0 ? crochets[o.accroche] : { x: etabli.x + o.x, y: etabli.y + o.y });
    const dessiner = (o) => { const p = absolu(o); vers(o.g, p.x, p.y, (taille * (o.tenu ? 1.14 : 1)).toFixed(3), o.accroche >= 0 ? 0 : o.angle); };

    function ajouter(o) {
      Object.assign(o, { accroche: -1, tenu: false, angle: ((tous.indexOf(o.id) * 47) % 50) - 25, traces: [] });
      o.g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      o.g.innerHTML = rond(0, 0, 50, 'transparent', 0) + outil(o.id);
      o.g.setAttribute('role', 'img');
      o.g.setAttribute('aria-label', o.id.replace('-', ' '));
      o.g.classList.add('outil');
      t.dom.querySelector('.outils').append(o.g);
      objets.set(o.id, o);
      let ecart;
      suivre(o.g, t.dom, {
        prendre(p) {
          if (fini) return false;
          const a = absolu(o);
          ecart = { x: a.x - p.x, y: a.y - p.y };
          Object.assign(o, { accroche: -1, tenu: true, vx: 0, vy: 0, x: a.x - etabli.x, y: a.y - etabli.y, traces: [] });
          o.g.parentNode.append(o.g);
          son('toc');
          return true;
        },
        bouger(p, e) {
          o.x = p.x + ecart.x - etabli.x;
          o.y = p.y + ecart.y - etabli.y;
          o.traces.push({ t: e.timeStamp, x: o.x, y: o.y });
          while (o.traces.length > 2 && e.timeStamp - o.traces[0].t > 90) o.traces.shift();
        },
        lacher(_, e) {
          o.tenu = false;
          const [de, a] = [o.traces[0], o.traces.at(-1)];
          const duree = de && a.t > de.t && e.timeStamp - a.t < 80 ? (a.t - de.t) / 1000 : 0;
          if (duree) { o.vx = borner((a.x - de.x) / duree, -2600, 2600); o.vy = borner((a.y - de.y) / duree, -1500, 1500); }
          const lance = (cote ? -o.vx : o.vx) > 420;
          const place = miens.indexOf(o.id);
          const crochet = crochets[place];
          if (!lance && crochet && Math.hypot(etabli.x + o.x - crochet.x, etabli.y + o.y - crochet.y) < Math.max(46, 70 * taille)) {
            o.accroche = place;
            son('pose', { rang: place + 2 });
            vibrer(10);
            return;
          }
          // Lâché sur le panneau, ailleurs qu'à sa place : il retombe sur l'établi.
          if (o.y < 34 || (etabli.y === 0 && (cote ? o.x > etabli.l : o.x < 0))) {
            if (!lance) son('toc');
            o.x = borner(o.x, 34, etabli.l - 34);
            o.y = borner(o.y, 40, etabli.h - 34);
          }
          o.y = borner(o.y, 0, etabli.h);
        },
      });
    }

    const envois = () => { const lui = ctx.autrePas().envois; return cote ? [lui, pas.envois] : [pas.envois, lui]; };
    function accorder() {
      const chez = Gestes.outilsChez(cote, ep.depart, envois());
      for (const [id, o] of objets) if (!chez.includes(id)) { o.g.remove(); objets.delete(id); }
      const nouveaux = chez.filter((id) => !objets.has(id));
      nouveaux.forEach((id, i) => {
        if (depart) {
          // Le long du bord partagé, on laisse libre le passage vers l'autre téléphone.
          const l = etabli.l - 58;
          const colonnes = Math.max(2, Math.ceil(Math.sqrt((nouveaux.length * l) / etabli.h)));
          const rangs = Math.ceil(nouveaux.length / colonnes);
          ajouter({ id, x: (cote ? 58 : 0) + ((i % colonnes) + 0.5) * (l / colonnes), y: (Math.floor(i / colonnes) + 0.5) * (etabli.h / rangs), vx: 0, vy: 0 });
        } else {
          ajouter(Gestes.arriver(id, ctx.autrePas().envois[tous.indexOf(id)]?.[1] ?? 500, bords()));
          son('arrive', { cote: cote ? -1 : 1 });
        }
      });
      depart = false;
    }

    const complet = () => miens.every((id) => objets.get(id)?.accroche >= 0);
    function valider() {
      if (fini) return;
      fini = true;
      son('clac');
      ctx.finir({ fautes: Regles.juger(ep, cote, miens.filter((id) => objets.get(id)?.accroche >= 0)) });
    }

    return {
      avancer(dt) {
        if (t.mesurer()) disposer();
        accorder();
        const libres = [...objets.values()].filter((o) => o.accroche < 0);
        for (const { id, y } of Gestes.glisser(libres, bords(), dt)) {
          const i = tous.indexOf(id);
          while (pas.envois.length <= i) pas.envois.push(null);
          pas.envois[i] = [(pas.envois[i]?.[0] || 0) + 1, y];
          objets.get(id).g.remove();
          objets.delete(id);
          son('lance', { cote: cote ? -1 : 1 });
          vibrer(12);
        }
        objets.forEach(dessiner);
        const manque = miens.filter((id) => !(objets.get(id)?.accroche >= 0));
        ctx.vif.p = complet() ? 1 : 0;
        if (fini) t.dire('Bien rangé.');
        else if (!manque.length) t.dire('Ton mur est complet. Il manque quelque chose à ta moitié ?', 'bien');
        else t.dire(manque.every((id) => objets.has(id)) ? 'Raccroche-les chacun à sa place.' : 'Il te manque des outils : demande-les.');
        if (complet() && (ctx.autreVif().p === 1 || ctx.autreAFini())) valider();
      },
      sonner: valider,
    };
  }

  /* ---------- Les vis ---------- */

  function visser(ctx) {
    const { ep, cote, son } = ctx;
    const t = toile(ctx, 'Une planche à tenir, ou une vis à tourner');
    const s = cote ? 1 : -1;
    let manche = -1; let visseur = false; let planche; let vis; let prise = null; let cumul = 0; let tete = 0; let fautes = 0; let secousse = 0; let fini = false; let bandeau = 0;
    let angleDoigt = null;

    function changer(n) {
      manche = n;
      const m = ep.manches[n];
      visseur = m.visseur === cote;
      planche = Gestes.planche(m.germe);
      vis = Gestes.vis(m.tours);
      prise = null; cumul = 0; tete = 0; angleDoigt = null; bandeau = 1.6;
      delete ctx.vif.d; delete ctx.vif.v; delete ctx.vif.f;
      ctx.vif.n = n;
      t.dom.innerHTML = visseur ? '<g class="planche"></g><g class="jauge"></g><g class="vis"></g>' : '<g class="planche"></g><g class="main"></g>';
      disposer();
    }

    const centre = () => ({ x: t.l / 2, y: t.h * 0.54, r: Math.min(t.l * 0.27, t.h * 0.27) });
    const veines = (l, h) => chemin(`M20 ${h * 0.3}Q${l * 0.3} ${h * 0.18} ${l * 0.55} ${h * 0.32}T${l} ${h * 0.26}M0 ${h * 0.68}Q${l * 0.25} ${h * 0.8} ${l * 0.5} ${h * 0.7}T${l - 20} ${h * 0.76}`, 'none', 2, ' opacity=".35"');
    function disposer() {
      const { y, r } = centre();
      if (visseur) {
        const haut = Math.min(t.h * 0.86, r * 3.1);
        t.dom.querySelector('.planche').innerHTML = `<g transform="translate(0 ${pixels(y - haut / 2)})">${boite(-12, 0, t.l + 24, haut, K.bouleau, 0, 3)}${veines(t.l, haut)}</g>`;
        t.dom.querySelector('.vis').innerHTML = rond(0, 0, r, K.zinc, 4) + rond(0, 0, r * 0.82, 'none', 2) + placer(boite(-r * 0.6, -r * 0.13, r * 1.2, r * 0.26, '#000', 3, 1) + boite(-r * 0.13, -r * 0.6, r * 0.26, r * 1.2, '#000', 3, 1), 0, 0) + rond(0, -r * 0.7, r * 0.05, '#000', 0);
      } else {
        const long = t.l * 0.86;
        const e = Math.min(74, t.h * 0.2);
        const n = Math.min(116, t.l * 0.3);
        t.dom.querySelector('.planche').innerHTML = boite(s > 0 ? -20 : -long, -e / 2, long + 20, e, K.bouleau, 6, 3)
          + placer(boite(-n, -34, 2 * n, 68, K.soleil, 12, 3) + boite(-n * 0.74, -20, 1.48 * n, 40, '#d6f0a0', 20, 3) + chemin(`M${-n * 0.23 - 15} -20V20M${n * 0.23 + 15} -20V20`, 'none', 3) + `<circle class="bulle" r="14" fill="#fff" stroke-width="2.5"/>`, s * long * 0.46, 0);
      }
    }

    suivre(t.cadre, t.dom, {
      prendre(p) {
        if (fini) return false;
        if (visseur) { const c = centre(); angleDoigt = Math.atan2(p.y - c.y, p.x - c.x); } else prise = { y: p.y, de: planche.doigt, vers: planche.doigt };
        return true;
      },
      bouger(p) {
        if (visseur && angleDoigt !== null) {
          const c = centre();
          const a = Math.atan2(p.y - c.y, p.x - c.x);
          let d = a - angleDoigt;
          if (d > Math.PI) d -= 2 * Math.PI;
          if (d < -Math.PI) d += 2 * Math.PI;
          angleDoigt = a;
          cumul += d;
        } else if (prise) prise.vers = borner(prise.de + (prise.y - p.y) / 95, -1, 1);
      },
      lacher() { angleDoigt = null; prise = null; },
    });
    changer(0);

    return {
      avancer(dt) {
        if (t.mesurer()) disposer();
        const lui = ctx.autreVif();
        const n = Math.max(ctx.vif.n ?? 0, lui.n ?? 0);
        if (n !== manche && n < ep.manches.length) { son('clac'); vibrer([20, 40, 20]); changer(n); }
        if (n >= ep.manches.length) {
          if (!fini) { fini = true; ctx.vif.n = n; son('clac'); t.dire('C’est vissé !', 'bien'); ctx.finir({ fautes: Math.min(2, fautes) }); }
          return;
        }
        bandeau = Math.max(0, bandeau - dt);
        const pareil = lui.n === manche;

        if (visseur) {
          const tourne = Math.max(0, cumul);
          const evenements = Gestes.tourner(vis, tourne, pareil ? lui.d ?? 1 : 1, dt);
          cumul = 0;
          tete += tourne;
          ctx.vif.v = Math.round(vis.vitesse * 100) / 100;
          ctx.vif.f = Math.round(vis.faite * 100) / 100;
          if (evenements.includes('ripe')) { secousse = 0.18; son('ripe'); } else if (vis.vitesse > 0.15) son('cran', { faite: vis.faite });
          if (evenements.includes('faute')) { fautes++; son('faute'); vibrer(120); bandeau = 0; }
          if (evenements.includes('finie')) { ctx.vif.n = manche + 1; return; }
          secousse = Math.max(0, secousse - dt);
          const { x, y, r } = centre();
          const tremble = secousse ? Math.sin(tete * 60) * 4 : 0;
          t.dom.querySelector('.vis').setAttribute('transform', `translate(${pixels(x + tremble)} ${pixels(y)}) rotate(${pixels((tete * 180) / Math.PI)})`);
          const R = r + 20;
          const a = Math.min(0.9999, vis.faite) * 2 * Math.PI;
          t.dom.querySelector('.jauge').innerHTML = rond(x, y, R, 'none', 20) + `<circle cx="${x}" cy="${y}" r="${R}" stroke="#fff" stroke-width="13"/>`
            + (a > 0.02 ? `<path d="M${x} ${y - R}A${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${pixels(x + R * Math.sin(a))} ${pixels(y - R * Math.cos(a))}" stroke="${secousse ? K.tomate : K.feuille}" stroke-width="13" stroke-linecap="butt"/>` : '');
          if (secousse) t.dire('Ça ripe ! La planche penche.', 'mal');
          else if (bandeau || vis.vitesse < 0.05) t.dire('À toi de visser : tourne la vis avec le doigt.');
          else t.dire('Ça rentre. Écoute ta moitié.', 'bien');
        } else {
          const v = pareil ? lui.v ?? 0 : 0;
          Gestes.tenir(planche, { doigt: prise ? prise.vers : null, vitesse: v }, dt);
          ctx.vif.d = Math.round(planche.devers * 100) / 100;
          const droite = Gestes.estDroite(planche.devers);
          const y = t.h * 0.5;
          // Sur un écran bas, la planche penche moins : la main doit rester visible.
          const angle = -s * planche.devers * Math.min(11, (Math.atan((t.h * 0.27) / (t.l * 0.8)) * 180) / Math.PI);
          const g = t.dom.querySelector('.planche');
          g.setAttribute('transform', `translate(${Piece.seuil(cote, t.l)} ${pixels(y)}) rotate(${pixels(angle)})`);
          const bulle = g.querySelector('.bulle');
          bulle.setAttribute('cx', pixels(s * planche.devers * Math.min(116, t.l * 0.3) * 0.62));
          bulle.setAttribute('fill', droite ? '#fff' : K.tomate);
          const bras = t.l * 0.8;
          const a = (angle * Math.PI) / 180;
          t.dom.querySelector('.main').innerHTML = main(pixels(Piece.seuil(cote, t.l) + s * bras * Math.cos(a)), pixels(y + s * bras * Math.sin(a)), s, t.h);
          if (!prise) t.dire('À toi de tenir : pose le doigt, monte ou descends pour centrer la bulle.');
          else if (bandeau) t.dire('Garde la bulle au milieu, et dis à ta moitié quand visser.');
          else t.dire(droite ? 'Bien droite : qu’elle visse !' : 'Ça penche : dis-lui d’arrêter !', droite ? 'bien' : 'mal');
        }
      },
      sonner() {},
    };
  }

  /* ---------- Qui de nous deux ? ---------- */

  function questions(ctx) {
    const { ep, colis, son, pas, cote } = ctx;
    const dom = el(`<div class="question">${svg(10, 10, '', 'class="decor"')}
      <p class="rappel">Qui de nous deux</p>
      <p class="enonce"></p>
      <div class="votes"><button class="gros" type="button" data-v="m">Moi</button><button class="gros" type="button" data-v="t">Toi</button></div>
      <p class="retour" aria-live="polite"></p>
    </div>`);
    ctx.zone.append(dom);
    const retour = dom.querySelector('.retour');
    const boutons = [...dom.querySelectorAll('.votes button')];
    const total = ep.questions.length;
    let k = -1; let revele = 0; let fini = false;
    const mots = { m: 'moi', t: 'toi' };

    // Rallonge écoute, couché en travers des deux écrans. Il n'aime pas les disputes.
    const decor = dom.querySelector('.decor');
    let place = ''; let temps = 0;
    function coucherLeChien() {
      const [l, h] = [decor.clientWidth, decor.clientHeight];
      const humeur = { accord: 'content', desaccord: 'surpris' }[dom.dataset.etat] || 'normal';
      const commun = ctx.aDeux(l, h, h - retour.offsetTop - retour.offsetHeight);
      const cle = [l, h, commun.h, commun.libre, humeur].join();
      if (cle !== place && l) {
        place = cle;
        const sol = Piece.hauteurSol(commun.h);
        const taille = Math.min(1, (commun.libre - sol * 0.45 - 6) / 108);
        decor.setAttribute('viewBox', `0 0 ${l} ${h}`);
        decor.innerHTML = taille > 0.5 ? Piece.sol(l, h, sol) + Piece.chien(cote, { l, y: h - sol * 0.45, k: taille, pose: 'couche', humeur }) : '';
      }
      const chien = decor.querySelector('.chien');
      if (chien) Chien.animer(chien, temps, { joie: humeur === 'content' ? 0.6 : 0 });
    }

    function poser(n) {
      k = n;
      revele = 0;
      ctx.titrer(`Question ${k + 1} sur ${total}`);
      dom.querySelector('.enonce').textContent = Textes.QUESTIONS[colis][ep.questions[k]];
      retour.replaceChildren();
      dom.dataset.etat = 'vote';
      boutons.forEach((b) => { b.disabled = false; b.classList.remove('choisi'); });
    }
    const sansPiege = () => Regles.sansErreur(colis, ep.questions[k]);
    function reveler(sien) {
      const mien = pas.votes[k];
      const bon = Regles.accord(mien, sien);
      dom.dataset.etat = bon || sansPiege() ? 'accord' : 'desaccord';
      son(bon || sansPiege() ? 'accord' : 'desaccord');
      retour.innerHTML = Textes.propre(sansPiege()
        ? `<strong>${bon ? 'Vous êtes d’accord.' : `Deux fois « ${mots[mien]} » !`}</strong> Ici, toutes les réponses sont bonnes : une vis de retrouvée.`
        : bon ? `<strong>D’accord : c’est ${mots[mien]} !</strong> Une vis de retrouvée.`
          : `<strong>Deux fois « ${mots[mien]} » !</strong> Expliquez-vous, on n’est pas pressés.`);
      revele = sansPiege() ? 5 : 4;
    }
    boutons.forEach((b) => b.addEventListener('click', () => {
      if (dom.dataset.etat !== 'vote' || pas.votes.length > k) return;
      pas.votes += b.dataset.v;
      son('toc');
      boutons.forEach((x) => { x.disabled = true; x.classList.toggle('choisi', x === b); });
      if (ctx.direct) { retour.textContent = 'Ta moitié réfléchit…'; return; }
      // Sans liaison : on se montre les écrans, et on dit soi-même si c'est pareil.
      dom.dataset.etat = 'montre';
      const oui = el('<button class="gros" type="button">La même personne</button>');
      const non = el('<button class="gros sobre" type="button">Pas du tout</button>');
      retour.replaceChildren(el('<span>Montrez-vous vos écrans. Vous avez désigné…</span>'), oui, non);
      const dire = (bon) => { const inverse = { m: 't', t: 'm' }[b.dataset.v]; const sien = bon ? inverse : b.dataset.v; ctx.votesDeLAutre(sien); reveler(sien); };
      oui.addEventListener('click', () => dire(true));
      non.addEventListener('click', () => dire(false));
    }));

    return {
      avancer(dt) {
        temps += dt;
        coucherLeChien();
        if (fini) return;
        if (k < 0) poser(Math.min(total - 1, Math.min(pas.votes.length, ctx.direct ? ctx.autrePas().votes.length : 99)));
        if (revele) {
          revele -= dt;
          if (revele > 0) return;
          revele = 0;
          if (k + 1 < total) poser(k + 1);
          else { fini = true; ctx.finir({}); ctx.suite(); }
          return;
        }
        if (dom.dataset.etat === 'vote' && pas.votes.length > k && ctx.direct && ctx.autrePas().votes.length > k) reveler(ctx.autrePas().votes[k]);
        else if (dom.dataset.etat === 'vote' && pas.votes.length <= k && ctx.direct) retour.textContent = ctx.autrePas().votes.length > k ? 'Ta moitié a répondu.' : '';
      },
      sonner() {},
    };
  }

  /* ---------- La couleur ---------- */

  function coloris(ctx) {
    const { cote, colis } = ctx;
    const dom = el(`<div class="coloris">${svg(10, 10, '', 'class="decor"')}
      <h2>${Textes.ETAPES.coloris.titre}</h2><p>${Textes.ETAPES.coloris.explication}</p>
      <div class="nuancier">${ctx.ep.choix.map((c) => `<button type="button" data-c="${c}" style="--f:${Meubles.COLORIS[c].f}"><span>${Meubles.COLORIS[c].nom}</span></button>`).join('')}</div>
      <p class="attente" aria-live="polite"></p>
    </div>`);
    ctx.zone.append(dom);
    let fini = false;
    dom.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      if (fini) return;
      fini = true;
      b.classList.add('choisi');
      dom.classList.add('clos');
      ctx.son('pose', { rang: 3 });
      if (ctx.direct) dom.querySelector('.attente').textContent = 'Choisi ! Ta moitié hésite encore.';
      ctx.finir({ coloris: Number(b.dataset.c) });
      ctx.suite();
    }));
    // Dessous, la moitié du meuble attend sa peinture. On ne la montre pas peinte : c'est un secret.
    const decor = dom.querySelector('.decor');
    let place = '';
    return {
      avancer() {
        const [l, h] = [decor.clientWidth, decor.clientHeight];
        const nuancier = dom.querySelector('.nuancier');
        const commun = ctx.aDeux(l, h, h - nuancier.offsetTop - nuancier.offsetHeight - 44);
        const cle = [l, h, ...Object.values(commun)].join();
        if (cle === place || !l) return;
        place = cle;
        const sol = Piece.hauteurSol(commun.h);
        const y = h - sol * 0.62;
        const { k } = Piece.cadrer(colis, commun.l, commun.libre / 0.6);
        decor.setAttribute('viewBox', `0 0 ${l} ${h}`);
        decor.innerHTML = commun.libre < 90 ? '' : Piece.sol(l, h, sol) + enNotice(Piece.meuble(colis, cote, { vis: 1 }, { l, y, k, plafond: colis === 1 ? y - k * 250 : 0 }));
      },
      sonner() {},
    };
  }

  /* ---------- La traversée ---------- */

  function porter(ctx) {
    const { ep, cote, son } = ctx;
    const t = toile(ctx, 'Une planche portée à deux, avec quelque chose de fragile dessus', true);
    const s = cote ? 1 : -1;
    const guetteur = ep.guetteur === cote;
    const etat = cote === 0 ? Gestes.traversee(ep) : null; // le téléphone de gauche fait le calcul
    const vu = { t: 0, o: 0, k: 0, c: 0, a: 0, recu: 0, age: 0 };
    let doigt = null; let mien = 0.5; let sien = 0.5; let parti = false; let fini = false; let alerte = 0; let dernierOrdre = -1;
    t.dom.innerHTML = '<g class="cadres"></g><g class="fond"></g><g class="obstacles"></g><g class="guide"></g><g class="charge"></g><g class="poutre"></g><g class="main"></g>';
    const g = (nom) => t.dom.querySelector(`.${nom}`);

    let sol; let bas; let course;
    const haut = (h) => bas - h * course;
    function disposer() {
      const { h } = t.commun;
      sol = Piece.hauteurSol(h);
      bas = t.h - sol - 34;
      course = h - sol - 34 - Math.min(90, h * 0.2);
      g('fond').innerHTML = Piece.sol(t.l, t.h, sol);
      const cadres = Array.from({ length: Math.ceil(t.l / 230) + 2 }, (_, i) => placer(boite(-34, -44, 68, 88, '#fff', 0, 3) + (i % 3 === 0 ? chemin('M0 14C-26 -6 -14 -26 0 -12C14 -26 26 -6 0 14Z', K.tomate) : i % 3 === 1 ? chemin('M-24 26L-6 -4L6 14L14 4L24 26Z', K.feuille) : rond(0, 0, 18, K.soleil)), i * 230 - 230 + (cote ? 95 : 0), t.h - h * 0.7)).join('');
      g('cadres').innerHTML = h > 330 ? cadres : '';
    }
    disposer();

    suivre(t.cadre, t.dom, {
      prendre(p) { if (fini) return false; doigt = borner((bas - p.y) / course, 0, 1); son('toc'); return true; },
      bouger(p) { doigt = borner((bas - p.y) / course, 0, 1); },
      lacher() { doigt = null; },
    });

    const x = (u) => (cote ? u * t.l : (u + 1) * t.l);
    function dessiner(distance, objet, absent) {
      const mains = cote ? [sien, mien] : [mien, sien];
      const hauteur = (u) => haut(Gestes.hauteurEn(mains, u));
      const sens = ep.guetteur ? 1 : -1;
      const fait = distance * t.l * sens;
      const modulo = (v, m) => ((v % m) + m) % m;
      t.dom.querySelector('.joints')?.setAttribute('transform', `translate(${pixels(Piece.PAS_PARQUET - modulo(fait, Piece.PAS_PARQUET) - Piece.PAS_PARQUET)} 0)`);
      g('cadres').setAttribute('transform', `translate(${pixels(-modulo(fait * 0.45, 690))} 0)`);

      const visibles = ep.obstacles.map((o, i) => ({ ...o, i, u: Gestes.position(o, distance, ep.guetteur) }))
        .filter((o) => { const px = x(o.u); return px > -o.larg * t.l - 40 && px < t.l + o.larg * t.l + 40; });
      g('obstacles').innerHTML = visibles.map((o) => {
        const l = o.larg * t.l;
        const y = o.type === 'sol' ? t.h - sol * 0.72 : 0;
        return placer(obstacle(o.quoi, l, o.type === 'sol' ? y - haut(o.haut) : haut(o.haut)), x(o.u), y);
      }).join('');

      // La planche : de ma main jusqu'au bord partagé, où elle continue chez l'autre.
      const [bout, bord] = [s * 0.98, 0];
      const [ya, yb] = [hauteur(bout), hauteur(bord)];
      g('poutre').innerHTML = chemin(`M${pixels(x(bout))} ${pixels(ya)}L${pixels(x(bord) - s * 6)} ${pixels(yb)}V${pixels(yb + 17)}L${pixels(x(bout))} ${pixels(ya + 17)}Z`, K.bouleau, 3);
      g('main').innerHTML = main(pixels(x(s * 0.86)), pixels(hauteur(s * 0.86) + 14), s, t.h);
      const pente = (Math.atan2(hauteur(1) - hauteur(-1), 2 * t.l) * 180) / Math.PI;
      g('charge').innerHTML = absent ? '' : placer(charge(ep.charge), x(objet), hauteur(objet) + 1, { angle: pente, taille: Math.min(1.25, t.commun.h / 420) });

      const ordre = guetteur && !fini ? Gestes.consigne(ep, distance) : null;
      if (ordre) {
        const y = pixels(haut(ordre.haut));
        const sens2 = ordre.type === 'sol' ? -1 : 1;
        const px = pixels(x(s * 0.42));
        g('guide').innerHTML = chemin(`M0 ${y}H${t.l}`, 'none', 3, ' stroke-dasharray="4 11"') + chemin(`M${px} ${y + sens2 * 10}V${y + sens2 * 54}M${px - 14} ${y + sens2 * 40}L${px} ${y + sens2 * 56}L${px + 14} ${y + sens2 * 40}`, 'none', 5);
        if (ordre.a !== dernierOrdre) { dernierOrdre = ordre.a; son('tic'); vibrer(30); }
      } else g('guide').innerHTML = '';

      if (fini) t.dire(vu.k ? 'Arrivé, avec un peu de casse.' : 'Arrivé, et entier !', 'bien');
      else if (!parti) t.dire(doigt === null ? 'Pose le doigt pour porter ton bout, et monte ou descends-le.' : 'On attend que ta moitié attrape l’autre bout.');
      else if (alerte > 0) t.dire('Aïe !', 'mal');
      else if (ordre) t.dire(ordre.type === 'sol' ? 'Dis-lui : on passe au-dessus !' : 'Dis-lui : on passe en dessous !', 'mal');
      else if (guetteur) t.dire('Tu vois les obstacles arriver : préviens ta moitié.');
      else t.dire('Ta moitié voit les obstacles arriver : écoute-la.');
    }

    /** Ce qui vient de se passer, vu des deux côtés. */
    function reagir(casses, chocs, coteChute) {
      if (casses > vu.k) { son(ep.charge === 4 ? 'aboie' : 'casse', { cote: coteChute ? 1 : -1 }); vibrer([60, 40, 90]); alerte = 1; }
      if (chocs > vu.c) { son('choc'); vibrer(80); alerte = 0.7; }
      vu.k = casses;
      vu.c = chocs;
    }

    return {
      avancer(dt) {
        if (t.mesurer()) disposer();
        const lui = ctx.autreVif();
        const saMain = lui.m ?? -1;
        alerte = Math.max(0, alerte - dt);
        if (doigt !== null || parti) mien = Gestes.main(mien, doigt, dt);
        if (saMain >= 0) sien += (saMain - sien) * Math.min(1, 14 * dt);
        ctx.vif.m = doigt !== null || parti ? Math.round(mien * 500) / 500 : -1;

        if (etat) {
          if (!parti && doigt !== null && saMain >= 0) { parti = true; son('compte'); }
          if (parti && !fini) {
            const evenements = Gestes.porter(etat, [mien, sien], dt);
            reagir(etat.casses, etat.chocs, evenements.find((e) => e.type === 'tombe')?.cote);
            Object.assign(ctx.vif, { t: Math.round(etat.distance * 1000) / 1000, o: Math.round(etat.objet * 200) / 200, k: etat.casses, c: etat.chocs, a: etat.absent > 0 ? 1 : 0 });
          }
          dessiner(etat.distance, etat.objet, etat.absent > 0);
          if (etat.fini && !fini) { fini = true; ctx.vif.f = 1; son('clac'); ctx.finir({ fautes: etat.fautes }); }
          return;
        }

        if (lui.t !== undefined) {
          if (!parti) { parti = true; vu.t = lui.t; son('compte'); }
          vu.age = lui.t === vu.recu ? vu.age + dt : 0;
          vu.recu = lui.t;
          // On prolonge ce qu'on a reçu : l'image doit avancer entre deux nouvelles, et compenser le retard.
          const cible = lui.t + ep.vitesse * Math.min(0.5, vu.age + 0.12);
          vu.t += ep.vitesse * dt * (vu.age < 0.5 ? 1 : 0);
          vu.t += (cible - vu.t) * Math.min(1, 5 * dt);
          vu.o += ((lui.o ?? 0) - vu.o) * Math.min(1, 14 * dt);
          vu.a = lui.a;
          reagir(lui.k ?? 0, lui.c ?? 0, vu.o > 0);
          if (vu.a) vu.o = 0;
        }
        dessiner(vu.t, vu.o, vu.a === 1);
        if ((lui.f === 1 || ctx.autreAFini()) && !fini) { fini = true; son('clac'); ctx.finir({ fautes: 0 }); }
      },
      sonner() {},
    };
  }

  /* ---------- Le drap ---------- */

  function drap(ctx) {
    const { cote, colis, son } = ctx;
    const t = toile(ctx, 'Un meuble caché sous un drap blanc', true);
    t.cadre.classList.add('deborde'); // le drap s'envole par-dessus le titre
    const s = cote ? 1 : -1;
    let tire = null; let monte = 0; let levee = 0; let fini = false; let froisse = 0;
    let envol = 0.5; // le temps que le drap sorte de l'écran, avant d'annoncer le résultat
    let cadre;
    function disposer() {
      cadre = Piece.cadrer(colis, t.l, t.h, t.commun);
      const { large, haut, plafond } = cadre;
      const bord = Piece.seuil(cote, t.l);
      const [y0, y1] = colis === 1 ? [plafond - 8, plafond + haut + 8] : [cadre.y - haut - 10, cadre.y + 14];
      const l = Math.min(t.l + 20, large + 26);
      const p = (u, y) => `${pixels(bord + s * u)} ${pixels(y)}`;
      const ourlet = Array.from({ length: 6 }, (_, i) => `Q${p(l + 14 - ((i + 0.5) * (l + 14)) / 6, y1 + (i % 2 ? -9 : 11))} ${p(l + 14 - ((i + 1) * (l + 14)) / 6, y1)}`).join('');
      // Le drap monte d'autant des deux côtés. Sur le plus grand des deux écrans, il lui faut un peu plus pour sortir.
      cadre.trajet = y1 + 20 + ctx.zone.offsetTop - (t.h - t.commun.h);
      cadre.sortie = (y1 + 20 + ctx.zone.offsetTop) / cadre.trajet;
      t.dom.innerHTML = Piece.sol(t.l, t.h, cadre.s) + Piece.meuble(colis, cote, ctx.montage(), { ...cadre, dessus: ctx.zone.offsetTop })
        + `<g class="drap">${chemin(`M${p(-12, y0)}H${pixels(bord + s * (l - 34))}Q${p(l, y0)} ${p(l + 2, y0 + 36)}L${p(l + 14, y1)}${ourlet}H${pixels(bord - s * 12)}Z`, '#fff', 3)}${[0.24, 0.5, 0.78].map((u, i) => chemin(`M${p(l * u, y0 + 40 + i * 14)}Q${p(l * u + 14, (y0 + y1) / 2)} ${p(l * u + 4, y1 - 34)}`, 'none', 2.2)).join('')}</g>`
        + '<g class="main"></g>';
    }
    disposer();
    suivre(t.cadre, t.dom, {
      prendre(p) { if (fini) return false; tire = { y: p.y, de: monte }; son('drap'); return true; },
      bouger(p) { monte = borner(tire.de + (tire.y - p.y) / (t.h * 0.5), 0, 1); },
      lacher() { tire = null; },
    });
    return {
      avancer(dt) {
        if (t.mesurer()) disposer();
        if (!tire && !fini && monte < 0.92) monte = Math.max(0, monte - 0.9 * dt);
        ctx.vif.d = Math.round(monte * 100) / 100;
        const autre = ctx.direct ? (ctx.autreAFini() ? 1 : ctx.autreVif().d ?? 0) : monte;
        // Tant qu'on est seul à tirer, le drap se tend sans se lever.
        const ensemble = Math.min(monte, autre);
        const cible = fini ? 1.1 * cadre.sortie : ensemble + (monte - ensemble) * 0.1;
        levee += (cible - levee) * Math.min(1, 12 * dt);
        froisse = Math.max(0, froisse - dt);
        if (Math.abs(cible - levee) > 0.08 && !froisse) { froisse = 0.5; son('drap'); }
        t.dom.querySelector('.drap').setAttribute('transform', `translate(0 ${pixels(-levee * cadre.trajet)})`);
        if (ensemble >= 0.9 && !fini) { fini = true; t.dire(''); son('devoile'); vibrer([15, 60, 15, 60, 40]); }
        if (fini && envol > 0 && (envol -= dt) <= 0) { ctx.finir({}); ctx.suite(); }
        if (!fini) t.dire(monte > 0.3 && autre < 0.15 ? 'Pas sans ta moitié ! Tirez en même temps.' : Textes.ETAPES.drap.explication, monte > 0.3 && autre < 0.15 ? 'mal' : '');
      },
      sonner() {},
    };
  }

  racine.Epreuves = { pieces, sachet, fils, passer, visser, questions, coloris, porter, drap };
})(globalThis);
