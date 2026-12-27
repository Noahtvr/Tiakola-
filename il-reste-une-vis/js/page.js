/*
 * De quoi fabriquer la page : un morceau de HTML, un dessin, un bouton, un doigt qu'on suit.
 */
(function (racine) {
  'use strict';

  const { Gestes, Textes: { propre } } = racine;

  /** Un élément à partir de son HTML ; la ponctuation française y est soignée au passage. */
  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = propre(html.trim());
    return t.content.firstElementChild;
  }

  /** Le HTML d'un dessin, avec le trait du jeu. */
  const svg = (l, h, contenu, plus = '') => `<svg viewBox="0 0 ${l} ${h}" fill="none" stroke="#000" stroke-linejoin="round" stroke-linecap="round" ${plus}>${contenu}</svg>`;
  const texte = (x, y, mots, { taille = 17, ancre = 'middle', plus = '' } = {}) => `<text x="${x}" y="${y}" font-size="${taille}" text-anchor="${ancre}" ${plus}>${propre(mots)}</text>`;

  /** Rend un élément (même un morceau de dessin) actionnable au doigt et au clavier. */
  function boutonner(element, action, nom = '') {
    if (!(element instanceof HTMLButtonElement)) {
      element.setAttribute('role', 'button');
      element.setAttribute('tabindex', '0');
      element.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        action(e);
      });
    }
    if (nom) element.setAttribute('aria-label', nom);
    element.addEventListener('click', action);
  }

  /** Où est le doigt, dans les unités du dessin. */
  function dansLeDessin(dessin, e) {
    const m = dessin.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }

  /** Suit un doigt posé sur `cible`, dans les unités de `dessin`. Un seul doigt à la fois. */
  function suivre(cible, dessin, { prendre, bouger, lacher }) {
    let doigt = null;
    cible.addEventListener('pointerdown', (e) => {
      if (doigt !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (prendre?.(dansLeDessin(dessin, e), e) === false) return;
      doigt = e.pointerId;
      try { cible.setPointerCapture(doigt); } catch { /* le doigt est déjà parti */ }
      e.preventDefault();
    });
    cible.addEventListener('pointermove', (e) => { if (e.pointerId === doigt) bouger?.(dansLeDessin(dessin, e), e); });
    const fin = (e) => {
      if (e.pointerId !== doigt) return;
      doigt = null;
      lacher?.(dansLeDessin(dessin, e), e);
    };
    cible.addEventListener('pointerup', fin);
    cible.addEventListener('pointercancel', fin);
  }

  const GRACE = 90; // le temps laissé au navigateur pour envoyer son clic, en millisecondes

  /** Rend aux boutons les clics que le navigateur avale (voir Gestes.touchers). */
  function rendreLesClics() {
    const touchers = Gestes.touchers();
    const bouton = (e) => e.target.closest?.('button, [role="button"]') ?? null;
    const ecouter = (type, faire) => document.addEventListener(type, faire, true);
    let deNous = false;
    ecouter('pointerdown', (e) => { if (e.pointerType !== 'mouse') touchers.poser(e.pointerId, bouton(e), e.clientX, e.clientY); });
    ecouter('pointermove', (e) => touchers.bouger(e.pointerId, e.clientX, e.clientY));
    ecouter('pointercancel', (e) => touchers.annuler(e.pointerId));
    ecouter('pointerup', (e) => {
      touchers.bouger(e.pointerId, e.clientX, e.clientY);
      const attendu = touchers.lever(e.pointerId);
      if (!attendu) return;
      setTimeout(() => {
        const cible = touchers.rendre(attendu, performance.now());
        if (!cible?.isConnected || cible.disabled) return;
        deNous = true;
        cible.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        deNous = false;
      }, GRACE);
    });
    ecouter('click', (e) => {
      if (deNous || touchers.cliquer(bouton(e), performance.now())) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    });
  }

  /** Un tremblement du téléphone, là où ça existe. */
  function vibrer(motif) {
    try { navigator.vibrate?.(motif); } catch { /* tant pis */ }
  }

  racine.Page = { el, svg, texte, boutonner, suivre, dansLeDessin, rendreLesClics, vibrer };
})(globalThis);
