// Motion effects (Motion library, trimmed build in /assets/vendor/motion.js).
// Everything here is optional polish: if Motion did not load, or the visitor asked for reduced motion,
// each helper simply leaves the page as it is.
(function () {
  const M = window.Motion;
  const still = () => !M || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const springy = { type: 'spring', stiffness: 260, damping: 24 };

  // Thai has no spaces between words, so split with the browser's word segmenter when it has one.
  function words(text) {
    if (window.Intl && Intl.Segmenter) return [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].map(s => s.segment);
    return text.split(/(\s+)/);
  }

  // <h1 data-words>…</h1>: the heading arrives word by word. Child elements (<br>, <em>) are kept;
  // only their text is split.
  function revealWords(el) {
    if (still() || el.dataset.wordsDone) return;
    el.dataset.wordsDone = '1';
    const parts = [];
    const walk = (node) => {
      for (const n of [...node.childNodes]) {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          for (const w of words(n.textContent)) {
            if (!w.trim()) { frag.append(w); continue; }
            const s = document.createElement('span');
            s.className = 'fx-w'; s.textContent = w; frag.append(s); parts.push(s);
          }
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && getComputedStyle(n).backgroundClip === 'text') {
          n.classList.add('fx-w'); parts.push(n); // gradient text: split it and the gradient breaks, so move it as one piece
        } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
      }
    };
    walk(el);
    document.documentElement.classList.remove('fx-wait');
    if (!parts.length) return;
    parts.forEach(w => { w.style.opacity = '0'; }); // hidden until its turn, so a delayed word never shows early
    M.animate(parts, { opacity: [0, 1], y: [14, 0], filter: ['blur(6px)', 'blur(0px)'] }, { ...springy, delay: M.stagger(0.045) });
  }

  // A view's sections rise in one after another, only when the view itself changes (not on refreshes).
  let lastKey = '';
  function enter(root, key) {
    if (!root || key === lastKey) return false;
    lastKey = key;
    if (still()) return false;
    const kids = [...root.children].filter(k => k.offsetParent !== null).slice(0, 12);
    kids.forEach(k => { k.style.opacity = '0'; });
    if (kids.length) M.animate(kids, { opacity: [0, 1], y: [16, 0] }, { ...springy, delay: M.stagger(0.05) });
    return true;
  }

  // Short "it worked" bounce for the parts of a card that changed state.
  function pop(els) {
    if (still()) return;
    els = [].concat(els).filter(Boolean);
    if (els.length) M.animate(els, { scale: [0.94, 1], opacity: [0.4, 1] }, { type: 'spring', stiffness: 420, damping: 18, delay: M.stagger(0.04) });
  }

  // The newest bar on a day timeline grows out from where it starts.
  function grow(el) {
    if (still() || !el) return;
    el.style.transformOrigin = 'left center';
    M.animate(el, { scaleX: [0, 1] }, { type: 'spring', stiffness: 200, damping: 22 });
  }

  // Whole numbers count up with a spring ("12", "3 คน"); anything else is left as it is.
  function tick(el) {
    if (still() || !el || el.dataset.tickDone) return;
    const m = /^(\D*)(\d[\d,]*)(\D*)$/.exec(el.textContent.trim());
    if (!m) return;
    const to = Number(m[2].replace(/,/g, ''));
    if (!to) return;
    el.dataset.tickDone = '1';
    const fmt = v => Math.round(v).toLocaleString('en-US');
    M.animate(0, to, { duration: 0.9, ease: [0.16, 1, 0.3, 1], onUpdate: v => { el.textContent = m[1] + fmt(v) + m[3]; } });
  }

  const reset = () => { lastKey = ''; };
  window.FX = { revealWords, enter, reset, pop, grow, tick };
  const start = () => { document.querySelectorAll('[data-words]').forEach(revealWords); document.documentElement.classList.remove('fx-wait'); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
