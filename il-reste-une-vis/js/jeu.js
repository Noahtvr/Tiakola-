/*
 * Le déroulé : quel écran montrer, quand passer à la suite, et que faire quand l'autre téléphone décroche.
 * L'écran se déduit toujours de l'état partagé (js/liaison.js) : il n'y a pas d'ordre à s'envoyer.
 */
(function (racine) {
  'use strict';

  const { Regles, Liaison, Salon, Carnet, Son, Textes, Traits, Chien, Meubles, Piece, Page, Epreuves } = racine;
  const { el, svg, boutonner, suivre, vibrer } = Page;

  /* ---------- Ce qu'on garde, et avec qui on parle ---------- */

  const CLE_PARTIE = 'il-reste-une-vis-partie';
  const stockage = (nom) => { try { return racine[nom]; } catch { return null; } };
  const lireSouvenir = () => { try { return JSON.parse(stockage('sessionStorage').getItem(CLE_PARTIE)); } catch { return null; } };

  const carnet = Carnet.creer(stockage('localStorage'));
  const son = Son.creer();
  son.couper(!carnet.son);
  const jouer = (nom, options) => son.jouer(nom, options);

  const siege = Array.from({ length: 8 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  const liaison = Liaison.creer({ siege, souvenir: lireSouvenir() });
  const { moi } = liaison;
  if (moi.mur < 0) moi.mur = carnet.mur;
  moi.nid = carnet.nid;
  const salon = Salon.brancher(racine.claude, liaison);
  carnet.brancher(racine.claude, () => { moi.nid = carnet.nid; });

  const zone = document.getElementById('ecran');
  const voile = document.getElementById('voile');
  const bord = document.getElementById('bord');

  const jeu = { liaison, salon, carnet, son, cle: '', vue: null, reste: null };
  let enPause = false;
  let numero = false;          // l'écran du numéro est ouvert
  let chrono = 0;              // temps passé à monter ce meuble
  let votesAutre = '';         // sans liaison : ce que l'autre a répondu, d'après nous
  let etapes = [];
  let cleRecette = '';

  const enPartie = () => moi.partie.colis >= 0;
  const monMur = () => (moi.mur >= 0 ? moi.mur : liaison.cote);
  const sonMur = () => { const v = liaison.murVoisin; return v === null || v < 0 ? 1 - liaison.cote : v; };

  function recette() {
    const cle = `${moi.partie.cle}${liaison.seul}`;
    if (cle !== cleRecette) { cleRecette = cle; etapes = Regles.recette(moi.partie.colis, !liaison.seul); chrono = moi.pas.temps; votesAutre = ''; }
    return etapes;
  }

  /** L'épreuve d'une étape, la même sur les deux téléphones. */
  function epreuve(etape) {
    const { type, niveau } = recette()[etape];
    const graine = Regles.graineDe(moi.partie, etape);
    return { graine, ...Regles.epreuve(type, niveau, graine) };
  }

  /** Ce que l'autre a fait. Sans liaison, on ne connaît que ses réponses aux questions. */
  const autrePas = () => (liaison.seul ? { ...liaison.autrePas, coloris: moi.pas.coloris, votes: votesAutre } : liaison.autrePas);

  function montage() {
    const deux = liaison.cote ? [autrePas(), moi.pas] : [moi.pas, autrePas()];
    const q = recette().findIndex((e) => e.type === 'questions');
    return { ...Regles.resultat(moi.partie, deux, { quand: Date.now(), questions: epreuve(q).questions }), deux };
  }

  /* ---------- Quel écran ---------- */

  function quelEcran() {
    if (numero) return 'numero';
    if (!liaison.seul && (!moi.pret || !liaison.autre || (!liaison.relie && !enPartie()))) return 'accueil';
    if (!enPartie()) return liaison.seul ? 'numero' : `catalogue ${liaison.cote}`;
    const { etape, phase } = Regles.ouEnEstOn(moi.pas.rang, liaison.seul ? moi.pas.rang : liaison.autrePas.rang);
    const nom = etape >= recette().length ? 'rapport' : phase;
    return `${nom} ${etape} ${moi.partie.cle} ${liaison.cote}`;
  }

  const ECRANS = { accueil, numero: ecranNumero, catalogue, avant, pendant, rapport };

  function changer(cle) {
    const [nom, etape] = cle.split(' ');
    jeu.cle = cle;
    jeu.reste = null;
    zone.replaceChildren();
    document.body.dataset.cote = liaison.cote;
    jeu.vue = ECRANS[nom](Number(etape));
    enregistrer();
  }

  function enregistrer() {
    try { stockage('sessionStorage')?.setItem(CLE_PARTIE, JSON.stringify(liaison.souvenir())); } catch { /* tant pis : une page rechargée repartira de l'accueil */ }
  }

  /* ---------- Morceaux communs ---------- */

  function titre(lignes, { bancales = [] } = {}) {
    const dessins = lignes.map((l, i) => Traits.mot(l, 60, { tons: [Traits.COULEURS.bouleau, Traits.COULEURS.bouleauFonce], trait: 2.6, bancales: bancales[i] || [] }));
    const large = Math.max(...dessins.map((d) => d.largeur));
    return svg(Math.ceil(large + 8), lignes.length * 72 - 4, dessins.map((d, i) => Traits.placer(d.svg, 4, 4 + i * 72)).join(''), 'aria-hidden="true"');
  }

  /** Le I de VIS ne tient que par une vis. */
  function decrocher(dom) {
    const i = dom.querySelector('.ligne-vis [data-i="5"] .pend, [data-i="5"] .pend');
    i?.classList.add('branle');
    if (i) i.style.transformOrigin = '0 6px';
  }

  /** Un chien qu'on peut caresser. Rend de quoi l'animer. */
  function dresser(decor, quand) {
    const chien = decor.querySelector('.chien');
    if (!chien) return { avancer() {} };
    let joie = 0;
    let vuesCaresses = null;
    const caresser = () => {
      joie = 1;
      son.reveiller();
      jouer('caresse');
      vibrer(18);
      moi.vif.c = (moi.vif.c ?? 0) + 1;
      quand?.();
    };
    boutonner(chien, (e) => { if (e.type === 'keydown') caresser(); }, 'Caresser le chien');
    let dernier = null;
    suivre(chien, decor, {
      prendre(p) { dernier = p; caresser(); return true; },
      bouger(p) { if (dernier && Math.hypot(p.x - dernier.x, p.y - dernier.y) > 46) { dernier = p; caresser(); } },
      lacher() { dernier = null; },
    });
    return {
      avancer(dt, t) {
        // Les caresses faites sur l'autre téléphone se voient aussi ici : on gratte la tête, la queue remue.
        const c = liaison.autre?.vif.c;
        if (c !== undefined) { if (vuesCaresses !== null && c > vuesCaresses) joie = 1; vuesCaresses = c; }
        joie = Math.max(0, joie - dt * 0.55);
        Chien.animer(chien, t, { joie });
      },
    };
  }

  function garderAllume() {
    try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { /* l'écran s'éteindra tout seul */ }
  }

  /* ---------- L'accueil ---------- */

  function motDAccueil() {
    const reprise = enPartie() ? ` pour reprendre ${Meubles.COLIS[moi.partie.colis].nom}` : '';
    if (salon.etat === 'absent') return ['absent', 'Il manque la moitié du chien', 'Ici, les téléphones ne peuvent pas se relier. Mais vous pouvez jouer quand même, avec un numéro.'];
    if (liaison.enFace && moi.pret) return ['attend', 'Une caresse de l’autre côté', 'Rallonge attend la main de ta moitié, sur l’autre téléphone.'];
    if (liaison.enFace) return ['face', 'Voilà ta moitié !', `Posez les téléphones côte à côte et caressez le chien des deux côtés${reprise}.`];
    if (salon.etat === 'ouvert') return ['seul', 'Il manque la moitié du chien', 'Ouvre cette même page sur l’autre téléphone, puis posez-les côte à côte.'];
    return ['cherche', 'Il manque la moitié du chien', 'Connexion en cours. Ouvre déjà cette même page sur l’autre téléphone.'];
  }

  function accueil() {
    const dom = el(`<div class="accueil">
      ${svg(10, 10, '', 'class="decor"')}
      <div class="textes">
        <h1 class="titre" aria-label="Il reste une vis">${titre(['IL RESTE', 'UNE VIS'], { bancales: [[], [5]] })}</h1>
        <div class="papier"><h2></h2><p></p><div class="boutons"><claude-share hidden><button class="lien inviter" type="button">Inviter ta moitié</button></claude-share><button class="lien numeroter" type="button">Jouer avec un numéro</button></div></div>
      </div>
      <p class="peinture" aria-live="polite" hidden></p>
    </div>`);
    zone.append(dom);
    decrocher(dom.querySelectorAll('.titre svg > g')[1]);
    // Le bouton d'invitation est celui de claude.ai : il reste caché partout où partager n'est pas possible.
    const numeroter = dom.querySelector('.numeroter');
    numeroter.addEventListener('click', () => { son.reveiller(); jouer('toc'); numero = true; });

    const decor = dom.querySelector('.decor');
    const peinture = dom.querySelector('.peinture');
    let chien; let fait = ''; let dit = ''; let oubli = 0;
    function dessiner() {
      const [l, h] = [decor.clientWidth, decor.clientHeight];
      const texte = l > h * 1.15 ? 0 : dom.querySelector('.papier').getBoundingClientRect().bottom - decor.getBoundingClientRect().top;
      const commun = liaison.aDeux('accueil', l, h, h - texte);
      const pose = [l, h, ...Object.values(commun), liaison.cote, moi.nid.map((m) => m?.quand ?? 0)].join();
      if (pose === fait || !l) return;
      fait = pose;
      const sol = Piece.hauteurSol(commun.h);
      const k = Math.min(1.12, (commun.h * 0.34) / 190, commun.l / 300, Math.max(0.5, (commun.libre - sol * 0.3 + 8) / 190));
      decor.setAttribute('viewBox', `0 0 ${l} ${h}`);
      decor.innerHTML = `<rect class="mur" width="${l}" height="${h}" fill="transparent" stroke="none"/>${Piece.sol(l, h, sol)}${Piece.nid(liaison.cote, moi.nid, { l, y: h - sol + 6, haut: h * 0.55 })}${Piece.chien(liaison.cote, { l, y: h - sol * 0.3, k, humeur: moi.pret ? 'content' : 'normal' })}`;
      document.body.dataset.cote = liaison.cote;
      chien = dresser(decor, () => {
        if (moi.pret) return;
        garderAllume();
        liaison.appeler();
        fait = '';
      });
      // On repeint son mur en le touchant.
      decor.querySelector('.mur').addEventListener('click', () => {
        son.reveiller();
        moi.mur = (monMur() + 1) % Piece.MURS.length;
        carnet.regler({ mur: moi.mur });
        jouer('pose', { rang: moi.mur });
        peinture.textContent = Piece.MURS[moi.mur].nom;
        peinture.hidden = false;
        oubli = 1.6;
      });
    }
    return {
      avancer(dt, t) {
        dessiner();
        chien?.avancer(dt, t);
        if (oubli > 0 && (oubli -= dt) <= 0) peinture.hidden = true;
        const [cas, grand, petit] = motDAccueil();
        if (cas + petit !== dit) {
          dit = cas + petit;
          dom.querySelector('.papier h2').textContent = Textes.propre(grand);
          dom.querySelector('.papier p').textContent = Textes.propre(petit);
          numeroter.className = `numeroter ${cas === 'absent' ? 'gros' : 'lien'}`;
          dom.dataset.cas = cas;
        }
      },
    };
  }

  /* ---------- Jouer sans liaison ---------- */

  function ecranNumero() {
    const colis = Math.max(0, moi.nid.findIndex((m) => !m));
    const dom = el(`<div class="centre"><article class="papier">
      <h2>Jouer avec un numéro</h2>
      <p>Tapez le même numéro sur les deux téléphones. Ils ne se verront pas, mais chacun aura la notice de l’autre.</p>
      <div class="numero"><input inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Numéro du carton" value="${Regles.numero(colis, Math.floor(Math.random() * 1000))}"><p class="quoi" aria-live="polite"></p></div>
      <p>Ce téléphone est posé…</p>
      <div class="deux-cotes"><button class="gros" type="button" data-c="0">à gauche</button><button class="gros" type="button" data-c="1">à droite</button></div>
      <button class="lien" type="button">Retour</button>
    </article></div>`);
    zone.append(dom);
    const champ = dom.querySelector('input');
    const montrer = () => {
      const lu = Regles.lireNumero(champ.value.trim());
      dom.querySelector('.quoi').textContent = lu ? `${Meubles.COLIS[lu.colis].nom} : ${Meubles.COLIS[lu.colis].quoi.toLowerCase()}`.replace(' :', '\u00a0:') : 'Quatre chiffres, le premier de 1 à 5.';
      dom.querySelectorAll('.deux-cotes button').forEach((b) => { b.disabled = !lu; });
      return lu;
    };
    champ.addEventListener('input', montrer);
    champ.addEventListener('focus', () => champ.select());
    dom.querySelectorAll('.deux-cotes button').forEach((b) => b.addEventListener('click', () => {
      const lu = montrer();
      if (!lu) return;
      son.reveiller();
      jouer('clac');
      garderAllume();
      numero = false;
      liaison.jouerSeul({ ...lu, cote: Number(b.dataset.c) });
    }));
    dom.querySelector('.lien').addEventListener('click', () => { numero = false; if (liaison.seul) liaison.quitter(); });
    montrer();
    return { avancer() {} };
  }

  /* ---------- Le catalogue : une pile de cartons, à cheval sur les deux écrans ---------- */

  // Où regarder chaque meuble pour que son dessin remplisse l'étiquette : milieu et hauteur, dans ses unités.
  const VUES_CARTON = [[-52, 124], [106, 216], [-184, 384], [-140, 296], [-112, 236]];

  function catalogue() {
    const { cote } = liaison;
    const s = cote ? 1 : -1;
    const dom = el(`<div class="catalogue">
      ${svg(10, 10, '', 'class="decor"')}
      <div class="entete">
        <h1 class="titre" aria-label="Il reste une vis">${titre([cote ? 'UNE VIS' : 'IL RESTE'], { bancales: [cote ? [5] : []] })}</h1>
        <p>Choisissez un carton.</p>
      </div>
      <div class="reglages"><button class="puce echanger" type="button">Échanger les côtés</button><button class="puce detacher" type="button">Ce n’est pas ta moitié ?</button></div>
    </div>`);
    zone.append(dom);
    jouer('aboie', { cote: cote ? 0 : 1 });
    if (cote) decrocher(dom.querySelector('.titre'));
    dom.querySelector('.echanger').addEventListener('click', () => { jouer('toc'); liaison.echanger(); });
    dom.querySelector('.detacher').addEventListener('click', () => { jouer('retire'); liaison.detacher(); });

    /** La moitié d'un carton qui revient à ce téléphone : son nom à gauche, son contenu à droite. */
    function carton(i, l, e) {
      const { nom, quoi, temps } = Meubles.COLIS[i];
      const m = moi.nid[i];
      const bord0 = Piece.seuil(cote, l);
      const L = l * [0.94, 0.9, 0.96, 0.88, 0.92][i] - 6;
      const face = `M${bord0 - s * 9} 0H${bord0 + s * L}V${e}H${bord0 - s * 9}Z`;
      const ruban = `M${bord0 - s * 9} 0H${bord0 + s * 30}V${(e * 0.26).toFixed(1)}l${-s * 6} 5l${-s * 6} -5l${-s * 6} 5l${-s * 6} -5l${-s * 6} 5l${-s * 9} -5Z`;
      let dedans;
      if (cote) {
        const [milieu, haut] = VUES_CARTON[i];
        const k = Math.min((e - 12) / haut, 0.35);
        const dessin = m ? Meubles.entier(i, m) : Traits.enNotice(Meubles.entier(i, { vis: 1 }));
        dedans = `<g transform="translate(${bord0 + 92} ${e / 2 - milieu * k}) scale(${k.toFixed(3)})" stroke-width="2">${dessin}</g>${Page.texte(bord0 + 178, e / 2 + 6, m ? `Il reste ${m.vis} vis` : temps, { ancre: 'start', taille: 16 })}`;
      } else {
        // Quand la pile est basse, tout tient sur une ligne.
        const serre = e < 62;
        const h = serre ? Math.min(27, e * 0.55) : 30;
        const lettres = Traits.mot(nom, h);
        const y = serre ? (e - h) / 2 + 2 : e * 0.17;
        dedans = Traits.placer(lettres.svg, bord0 - 40 - lettres.largeur, y) + Page.texte(serre ? bord0 - 54 - lettres.largeur : bord0 - 41, serre ? y + h - 3 : y + h + 18, quoi, { ancre: 'end', taille: 15.5 });
      }
      return `<g class="carton" data-i="${i}">${Traits.chemin(face, Traits.COULEURS.carton, 3)}${Traits.chemin(ruban, Traits.COULEURS.cartonClair, 2)}${dedans}</g>`;
    }

    const decor = dom.querySelector('.decor');
    let chien; let fait = '';
    return {
      avancer(dt, t) {
        if (liaison.autre && carnet.accueillir(liaison.autre.nid)) { moi.nid = carnet.nid; fait = ''; }
        const [l, h] = [decor.clientWidth, decor.clientHeight];
        const couche = l > h * 1.15;
        const commun = liaison.aDeux('catalogue', l, h, h - (couche ? 8 : dom.querySelector('.entete').offsetHeight));
        const place = [l, h, commun.h, commun.libre].join();
        if (place !== fait && l) {
          fait = place;
          // Tout se compte depuis le bas : sous la pile (les réglages), les cinq cartons, le chien dessus.
          const sol = Piece.hauteurSol(commun.h);
          const dessous = Math.max(couche ? 0 : 58, sol * 0.72);
          const e = Math.min(68, Math.max(Math.min(38, (commun.h - dessous - 52) / 5), (commun.libre - dessous - 104) / 5));
          const pile = dessous + 5 * e;
          const sommet = h - pile;
          const k = Math.min(1, (commun.libre - pile + 14) / 196);
          decor.setAttribute('viewBox', `0 0 ${l} ${h}`);
          // La suspension, une fois montée, éclaire la pile : elle pend entre les deux moitiés du titre.
          const vide = commun.libre - pile - 122 * k - 6;
          const lampe = moi.nid[1] && vide > 58 ? Piece.meuble(1, cote, moi.nid[1], { l, y: 0, k: Math.min(0.62, vide / 216), plafond: h - commun.libre }) : '';
          decor.innerHTML = Piece.sol(l, h, sol) + lampe + (k > 0.34 ? Piece.chien(cote, { l, y: sommet + 2, k, humeur: 'content' }) : '')
            + Meubles.COLIS.map((_, i) => `<g transform="translate(0 ${(sommet + i * e).toFixed(1)})">${carton(i, l, e)}</g>`).join('');
          decor.querySelectorAll('.carton').forEach((g) => {
            const i = Number(g.dataset.i);
            boutonner(g, () => { son.reveiller(); jouer('clac'); liaison.commencer(i); }, `${Meubles.COLIS[i].nom}, ${Meubles.COLIS[i].quoi}`);
          });
          chien = dresser(decor);
        }
        chien?.avancer(dt, t);
      },
    };
  }

  /* ---------- Avant une étape ---------- */

  const minutes = (s) => (s < 60 ? `${s} secondes` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ''}`);

  function avant(etape) {
    const { type, niveau } = recette()[etape];
    const partir = () => liaison.valider(etape * 2 + 1);
    moi.vif = { e: etape };
    if (type === 'coloris' || type === 'drap') return { avancer: partir };

    const { titre: grand, explication } = Textes.ETAPES[type];
    const connu = carnet.dejaVu(type);
    const colle = Regles.colle(type, niveau);
    const dom = el(`<div class="centre"><article class="papier">
      <p class="etape">${Meubles.COLIS[moi.partie.colis].nom}, étape ${etape + 1} sur ${recette().length}</p>
      <h2>${grand}</h2>
      ${connu ? '' : `<p>${explication}</p>`}
      ${colle ? `<p><strong>La colle sèche en ${minutes(colle)}.</strong></p>` : ''}
      ${liaison.seul ? '<p>Comptez jusqu’à trois et partez ensemble.</p>' : ''}
      <button class="gros" type="button">C’est parti</button>
    </article></div>`);
    zone.append(dom);
    const bouton = dom.querySelector('button');
    let attente = connu && !liaison.seul ? 1.5 : null;
    let parti = false;
    const y = () => {
      if (parti) return;
      parti = true;
      carnet.marquerVu(type);
      jouer('toc');
      bouton.disabled = true;
      bouton.textContent = 'On attend ta moitié…';
      partir();
    };
    bouton.hidden = attente !== null;
    bouton.addEventListener('click', y);
    return {
      avancer(dt) {
        if (attente === null || parti) return;
        attente -= dt;
        if (attente > 0) return;
        bouton.hidden = false;
        y();
      },
    };
  }

  /* ---------- Pendant une étape ---------- */

  const PAUSE = '<button class="rond" type="button" aria-label="Pause"><svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-linecap="round"><path d="M8 5v14M16 5v14"/></svg></button>';

  function pendant(etape) {
    const { type, niveau } = recette()[etape];
    const colle = Regles.colle(type, niveau);
    const dom = el(`<div class="partie">
      <header class="barre">${PAUSE}<h1>${type === 'coloris' ? Meubles.COLIS[moi.partie.colis].nom : Textes.ETAPES[type].titre}</h1>${colle ? `<p class="colle" role="timer"><i></i><span></span></p>` : ''}</header>
      <div class="zone"></div>
    </div>`);
    zone.append(dom);
    dom.querySelector('.rond').addEventListener('click', () => { son.reveiller(); jouer('toc'); enPause = true; });

    moi.vif = { e: etape, ...(moi.vif.z ? { z: 1 } : {}) };
    const { vif } = moi;
    const ep = epreuve(etape);
    let fini = moi.pas.rang > etape * 2 + 1;
    const suite = () => { if (liaison.seul) liaison.valider(etape * 2 + 2); };
    const vue = Epreuves[type]({
      zone: dom.querySelector('.zone'),
      ep, etape, graine: ep.graine, cote: liaison.cote, colis: moi.partie.colis, direct: !liaison.seul,
      pas: moi.pas, autrePas, montage,
      aDeux: (l, h, libre) => liaison.aDeux(type, l, h, libre),
      vif, autreVif: () => (liaison.autre?.vif.e === etape && !liaison.seul ? liaison.autre.vif : {}),
      autreAFini: () => liaison.autrePas.rang > etape * 2 + 1,
      son: jouer,
      votesDeLAutre: (v) => { votesAutre += v; },
      titrer: (mots) => { dom.querySelector('.barre h1').textContent = mots; },
      finir(note) {
        if (fini) return;
        fini = true;
        liaison.noter(etape, { temps: Math.round(chrono), ...note });
        if (!liaison.seul) liaison.valider(etape * 2 + 2);
        enregistrer();
      },
      suite,
    });
    jeu.epreuve = vue;

    const cadran = dom.querySelector('.colle');
    let reste = colle;
    let affiche = null;
    return {
      avancer(dt) {
        if (!fini) chrono += dt;
        vue.avancer(dt);
        if (!colle) return;
        if (fini) { cadran.hidden = true; return; }
        reste = Math.max(0, reste - dt);
        jeu.reste = reste;
        cadran.style.setProperty('--reste', (reste / colle).toFixed(3));
        const s = Math.ceil(reste);
        if (s !== affiche) {
          affiche = s;
          cadran.querySelector('span').textContent = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}\u00a0s`;
          cadran.classList.toggle('presse', s <= 10);
          if (s <= 10 && s > 0) jouer('tic');
        }
        if (reste === 0) vue.sonner();
      },
    };
  }

  /* ---------- Le rapport ---------- */

  function rapport() {
    const { cote, seul } = liaison;
    const { colis } = moi.partie;
    const fait = montage();
    const { deux, ...resultat } = fait;
    carnet.ranger(colis, resultat);
    moi.nid = carnet.nid;
    const etat = Regles.solidite(fait.vis);
    const fautes = deux.flatMap((p) => p.fautes).reduce((n, f) => n + (f || 0), 0);
    const q = recette().findIndex((e) => e.type === 'questions');
    const accords = Regles.accords(deux[0], deux[1], { colis, questions: epreuve(q).questions });
    const chiffre = Traits.mot(String(fait.vis), 60, { tons: [Traits.COULEURS.bouleau, Traits.COULEURS.bouleauFonce], trait: 2.6 });
    const pluriel = (n, mot) => `${n}\u00a0${mot}${n > 1 ? 's' : ''}`;
    // Le calcul en toutes lettres : on voit d'où viennent les vis, et ce que les accords ont rattrapé.
    const calcul = 1 + fautes - accords < 1
      ? `${pluriel(fautes, 'faute')}, ${pluriel(accords, 'accord')}. Mais il en reste toujours une.`
      : `1\u00a0en trop dans le carton +\u00a0${pluriel(fautes, 'faute')} −\u00a0${pluriel(accords, 'accord')}.`;
    const compte = seul ? `${calcul} Ajoutez les fautes de l’autre téléphone.` : `${calcul} Monté en ${minutes(resultat.temps)}.`;
    const dom = el(`<div class="rapport">
      ${svg(10, 10, '', 'class="decor"')}
      <article class="carte">
        <h1 class="compte" aria-label="Il reste ${fait.vis} vis">Il reste ${svg(Math.ceil(chiffre.largeur) + 6, 66, Traits.placer(chiffre.svg, 3, 3), 'aria-hidden="true"')} vis</h1>
        <p class="verdict">${Textes.VERDICTS[colis][etat]}</p>
        <p class="detail">${compte}</p>
        <div class="boutons">${seul ? '<button class="gros autre" type="button">Un autre numéro</button>' : '<button class="gros autre" type="button">Autre carton</button><button class="gros sobre refaire" type="button">Le remonter</button>'}</div>
      </article>
    </div>`);
    zone.append(dom);
    dom.querySelector('.autre').addEventListener('click', () => { jouer('clac'); liaison.quitter(); numero = seul; });
    dom.querySelector('.refaire')?.addEventListener('click', () => { jouer('clac'); liaison.commencer(colis); });

    const decor = dom.querySelector('.decor');
    const essai = Piece.ESSAIS[colis];
    let place = ''; let cadre; let elan; let t0 = 0; let atterri = false; let chien;
    function dessiner() {
      const [l, h] = [decor.clientWidth, decor.clientHeight];
      const commun = liaison.aDeux('rapport', l, h);
      const cle = [l, h, commun.l, commun.h].join();
      if (cle === place || !l) return;
      place = cle;
      cadre = Piece.cadrer(colis, l, h, commun);
      elan = commun.l * 1.6;
      const s = cote ? 1 : -1;
      const seuil = Piece.seuil(cote, l);
      // Les vis qui restent, par terre, partagées entre les deux écrans ; s'il n'y en a qu'une, elle est à cheval.
      const h0 = Regles.hasard(Regles.graineDe(moi.partie, 77));
      const vis = Array.from({ length: Math.min(14, fait.vis) }, (_, i) => ({ de: i === 0 ? 0 : (i % 2 ? 1 : -1) * h0.entre(0.12, 0.92), bas: h0.entre(0.14, 0.4), a: h0.entre(0, 360) }));
      decor.setAttribute('viewBox', `0 0 ${l} ${h}`);
      // Couché sur le meuble, le chien penche avec lui.
      const pente = essai.y < 0 ? Meubles.pente(colis, fait) : 0;
      decor.innerHTML = Piece.sol(l, h, cadre.s) + `<g class="tout">${Piece.meuble(colis, cote, fait, cadre)}<g transform="rotate(${pente} ${seuil} ${cadre.y})"><g class="saut"></g></g></g>`
        + vis.filter((v) => v.de === 0 || Math.sign(v.de) === s).map((v) => Traits.placer(Traits.quincaille('ronde-longue'), seuil + v.de * l, h - cadre.s * v.bas, { angle: v.de === 0 ? 90 : v.a, taille: 0.6 })).join('');
      if (atterri) poserLeChien();
    }
    function poserLeChien() {
      const y = (colis === 1 ? cadre.y : cadre.y + essai.y * cadre.k);
      decor.querySelector('.saut').innerHTML = Piece.chien(cote, { l: cadre.l, y, k: essai.k * cadre.k, pose: essai.pose, humeur: { solide: 'content', bancal: 'surpris', ecroule: 'surpris' }[etat] });
      chien = dresser(decor);
    }
    return {
      avancer(dt, t) {
        dessiner();
        if (!cadre) return;
        t0 += dt;
        if (!atterri && t0 > 1) { atterri = true; poserLeChien(); }
        if (!atterri) return;
        // Il saute sur le meuble pour voir : une chute, un rebond, et le meuble accuse le coup.
        const u = t0 - 1;
        const chute = 0.34;
        const y = u < chute ? -(1 - (u / chute) ** 2) * elan : -Math.abs(Math.sin(Math.min(Math.PI, (u - chute) * 9))) * 16 * Math.exp(-(u - chute) * 4);
        decor.querySelector('.saut').setAttribute('transform', `translate(0 ${y.toFixed(1)})`);
        if (u >= chute && !jeu.saute) {
          jeu.saute = moi.partie.cle;
          jouer(etat === 'ecroule' ? 'effondre' : 'choc');
          for (let i = 0; i < Math.min(6, fait.vis); i++) jouer('vis', { quand: 0.25 + i * 0.13 });
          vibrer(etat === 'ecroule' ? [60, 40, 60, 40, 120] : 40);
        }
        if (u > 1 && jeu.saute !== 'aboie' && jeu.saute) { jeu.saute = 'aboie'; jouer('aboie', { cote: cote ? 0 : 1 }); }
        if (u >= chute && etat !== 'solide') {
          const secoue = Math.sin((u - chute) * 26) * Math.exp(-(u - chute) * 3.4) * (etat === 'ecroule' ? 5 : 2);
          decor.querySelector('.tout').setAttribute('transform', `rotate(${secoue.toFixed(2)} ${Piece.seuil(cote, cadre.l)} ${colis === 1 ? 0 : cadre.y})`);
        }
        chien?.avancer(dt, t);
      },
    };
  }

  /* ---------- Pause et coupure ---------- */

  let voileCle = '';
  function couvrir(cle) {
    if (cle === voileCle) return;
    voileCle = cle;
    voile.hidden = !cle;
    voile.replaceChildren();
    if (!cle) return;
    const type = enPartie() ? recette()[Regles.ouEnEstOn(moi.pas.rang, moi.pas.rang).etape]?.type : null;
    const contenu = {
      pause: `<h2>Pause</h2>${type ? `<p>${Textes.ETAPES[type].explication}</p>` : ''}
        <button class="gros reprendre" type="button">Reprendre</button>
        <button class="gros sobre bruit" type="button"></button>
        <button class="lien arreter" type="button">Abandonner ce meuble</button>`,
      sienne: '<h2>Ta moitié a mis en pause</h2><p>On reprend dès qu’elle revient.</p><button class="lien arreter" type="button">Abandonner ce meuble</button>',
      coupure: '<h2>L’autre téléphone a décroché</h2><p>Vérifie qu’il est toujours sur cette page, écran allumé. Le meuble vous attend.</p><button class="lien arreter" type="button">Revenir à l’accueil</button>',
    }[cle];
    const dom = el(`<div class="centre" style="height:100%"><article class="papier" role="dialog" aria-modal="true">${contenu}</article></div>`);
    voile.append(dom);
    dom.querySelector('.reprendre')?.addEventListener('click', () => { jouer('toc'); enPause = false; });
    dom.querySelector('.arreter').addEventListener('click', () => {
      jouer('retire');
      enPause = false;
      if (cle === 'coupure') liaison.detacher();
      liaison.quitter();
    });
    const bruit = dom.querySelector('.bruit');
    if (bruit) {
      const dire = () => { bruit.textContent = carnet.son ? 'Couper le son' : 'Remettre le son'; };
      bruit.addEventListener('click', () => { carnet.regler({ son: !carnet.son }); son.couper(!carnet.son); jouer('toc'); dire(); });
      dire();
    }
    dom.querySelector('.gros')?.focus({ preventScroll: true });
  }

  /* ---------- Le temps qui passe ---------- */

  let murs = '';
  function repeindre() {
    const cle = `${monMur()} ${sonMur()} ${liaison.cote}`;
    if (cle === murs) return;
    murs = cle;
    const style = document.documentElement.style;
    style.setProperty('--mur', Piece.MURS[monMur()].f);
    style.setProperty('--mur-autre', Piece.MURS[sonMur()].f);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', Piece.MURS[monMur()].f);
  }

  function avancer(dt, t) {
    const cle = quelEcran();
    if (cle !== jeu.cle) { if (!cle.startsWith('rapport')) jeu.saute = ''; changer(cle); }
    const nom = cle.split(' ')[0];
    const enEtape = nom === 'avant' || nom === 'pendant';
    const coupe = enEtape && !liaison.seul && !liaison.relie;
    if (!enEtape) enPause = false;
    if (enPause) moi.vif.z = 1; else delete moi.vif.z;
    const sienne = enEtape && !liaison.seul && liaison.autre?.vif.z === 1;
    couvrir(enPause ? 'pause' : coupe ? 'coupure' : sienne ? 'sienne' : '');
    repeindre();
    bord.hidden = !(liaison.enFace || liaison.relie || liaison.seul);
    document.body.toggleAttribute('data-bord', !bord.hidden);
    document.body.toggleAttribute('data-coupe', coupe);
    if (!voileCle) jeu.vue.avancer(dt, t);
  }

  let precedent = 0;
  function image(ms) {
    const t = ms / 1000;
    const dt = Math.min(0.05, Math.max(0, t - precedent));
    precedent = t;
    const ecran = zone.firstElementChild;
    if (ecran?.clientWidth) moi.taille = [ecran.clientWidth, ecran.clientHeight];
    salon.battre(t);
    avancer(dt, t);
    requestAnimationFrame(image);
  }

  Page.rendreLesClics();
  for (const geste of ['pointerup', 'click', 'keydown']) document.addEventListener(geste, () => son.reveiller(), { capture: true, passive: true });
  document.addEventListener('contextmenu', (e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // Une page oubliée sur l'accueil ne doit pas répondre à la place de quelqu'un.
      if (jeu.cle === 'accueil') { moi.pret = 0; jeu.cle = ''; }
      // Un téléphone qui se verrouille en pleine étape met les deux en pause : sinon l'autre attendrait sans comprendre.
      if (jeu.cle.startsWith('pendant') && !liaison.seul) { enPause = true; moi.vif.z = 1; }
      salon.pousser(performance.now() / 1000);
      enregistrer();
    } else if (moi.pret || liaison.seul) garderAllume();
  });

  racine.Jeu = jeu;
  requestAnimationFrame(image);
})(globalThis);
