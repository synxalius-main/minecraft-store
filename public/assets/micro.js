// Small transitions shared by every page. It watches the page instead of being called, so the
// pages keep rendering as they do now and pick these up for free:
//   tabs      - the highlight of a tab group (.seg, .store-tabs) slides to the tab just picked
//   labels    - a button whose text changes ("บันทึก" -> "กำลังบันทึก...") swaps it through a blur
//   toasts    - rise in with blur + scale; success toasts draw a check, error toasts shake
//   errors    - a field the browser rejects, or a form message that appears, shakes once
//   numbers   - badges pop when their count goes up; stat numbers settle in when they change
//   skeletons - content that replaces a loading skeleton fades up instead of popping in
//   theme     - the sun / moon icon spins and blurs into the other one
// Everything is skipped when the device asks for reduced motion. No dependencies (Web Animations API).
(function () {
  if (!window.matchMedia || !Element.prototype.animate) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  var SPRING = 'cubic-bezier(.34,1.56,.64,1)', OUT = 'cubic-bezier(.2,.8,.2,1)';
  var now = function () { return performance.now(); };
  var css = document.createElement('style');
  css.textContent = '.mx-hide-after::after{opacity:0!important}.mx-check{flex:none;width:18px;height:18px;margin-right:8px;vertical-align:-4px;color:var(--ok,#3ee58f)}' +
    '.mx-check circle,.mx-check path{fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}';
  document.head.appendChild(css);

  function run(el, frames, opts) { try { return el.animate(frames, opts); } catch (e) { return null; } }
  function shake(el) {
    if (!el || still.matches) return;
    run(el, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' }],
      { duration: 420, easing: 'cubic-bezier(.36,.07,.19,.97)' });
  }

  // ---------- tabs: one highlight that travels ----------
  var TABS = '.seg,.store-tabs,[role=tablist]';
  var ACTIVE = '.on,.active,[aria-selected=true],[aria-current=page]';
  var last = null; // { rect, t } of the tab that was active when the person picked another one
  function activeIn(group) { return group.querySelector(':scope > ' + ACTIVE.split(',').join(',:scope > ')); }
  document.addEventListener('pointerdown', function (e) {
    var tab = e.target.closest && e.target.closest(TABS.split(',').map(function (s) { return s + ' > *'; }).join(','));
    if (!tab) return;
    var cur = activeIn(tab.parentElement);
    last = cur && cur !== tab ? { rect: cur.getBoundingClientRect(), group: tab.parentElement.getBoundingClientRect(), t: now() } : null;
  }, true);
  function slide(tab) {
    if (!last || now() - last.t > 900 || still.matches) return;
    var from = last.rect, groupWas = last.group; last = null;
    var group = tab.parentElement, g = group.getBoundingClientRect();
    if (Math.abs(g.top - groupWas.top) > 40) return; // a different group (or the page moved): nothing to slide
    var to = tab.getBoundingClientRect(), cs = getComputedStyle(tab), after = getComputedStyle(tab, '::after');
    var bar = cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.backgroundImage === 'none';
    if (bar && (after.content === 'none' || after.content === 'normal')) return;
    var ghost = document.createElement('span');
    var s = ghost.style;
    s.position = 'absolute'; s.pointerEvents = 'none'; s.zIndex = '-1'; s.margin = '0';
    group.style.isolation = 'isolate';
    if (getComputedStyle(group).position === 'static') group.style.position = 'relative';
    var ox = g.left - group.scrollLeft + group.clientLeft, oy = g.top + group.clientTop;
    if (bar) {
      var h = parseFloat(after.height) || 2, bottom = parseFloat(after.bottom) || 0;
      s.height = h + 'px'; s.background = after.backgroundImage !== 'none' ? after.backgroundImage : after.backgroundColor; s.borderRadius = after.borderRadius;
      s.top = (to.bottom - oy - bottom - h) + 'px'; s.left = '0'; s.width = to.width + 'px';
      tab.classList.add('mx-hide-after');
    } else {
      s.top = (to.top - oy) + 'px'; s.left = '0'; s.width = to.width + 'px'; s.height = to.height + 'px';
      s.background = cs.backgroundImage !== 'none' ? cs.backgroundImage : cs.backgroundColor;
      s.borderRadius = cs.borderRadius; s.boxShadow = cs.boxShadow;
      tab.style.setProperty('background', 'transparent', 'important'); tab.style.setProperty('box-shadow', 'none', 'important');
      tab.style.position = tab.style.position || 'relative'; tab.style.zIndex = '1';
    }
    group.insertBefore(ghost, group.firstChild);
    var a = run(ghost, [
      { transform: 'translateX(' + (from.left - ox) + 'px) scaleX(' + (from.width / to.width) + ')', transformOrigin: 'left' },
      { transform: 'translateX(' + (to.left - ox) + 'px) scaleX(1)', transformOrigin: 'left' }
    ], { duration: 380, easing: SPRING });
    var done = function () { ghost.remove(); tab.classList.remove('mx-hide-after'); tab.style.removeProperty('background'); tab.style.removeProperty('box-shadow'); tab.style.zIndex = ''; };
    if (a) { a.onfinish = done; a.oncancel = done; } else done();
  }

  // ---------- labels, numbers, toasts, skeletons: one observer ----------
  var seen = new WeakMap(); // element -> { text, t }
  var NUM = '.badge,.tab-badge,.count,.isl-cnt,.nav-duty,.cart-count,[data-badge]';
  var STAT = '.big-num,.hub-stat b,.stat b,.stat-num,.wallet-pill,[data-num]';
  var OKRE = /สำเร็จ|เรียบร้อย|แล้ว|✓|ok\b/i, ERRRE = /ไม่สำเร็จ|ผิดพลาด|ไม่ถูกต้อง|ไม่ได้|ล้มเหลว|error|failed/i;
  function digits(t) { var m = /-?\d[\d,]*(\.\d+)?/.exec(t || ''); return m ? parseFloat(m[0].replace(/,/g, '')) : null; }
  function changed(el) {
    var text = (el.textContent || '').trim(), was = seen.get(el), t = now();
    seen.set(el, { text: text, t: t });
    if (!was || was.text === text) return null;
    return { before: was.text, after: text, quiet: t - was.t > 1800 }; // quiet=false: a live ticker, leave it be
  }
  function prime(root) {
    if (!root.querySelectorAll) return;
    root.querySelectorAll('button,.btn,' + NUM + ',' + STAT).forEach(function (el) { if (!seen.has(el)) seen.set(el, { text: (el.textContent || '').trim(), t: 0 }); });
  }
  function onText(el) {
    var btn = el.closest('button,.btn');
    if (btn && !btn.closest(TABS) && !btn.matches('.theme-toggle')) {
      var c = changed(btn);
      if (c && c.quiet && c.after) run(btn, [{ filter: 'blur(3px)', opacity: .35 }, { filter: 'blur(0)', opacity: 1 }], { duration: 260, easing: OUT });
    }
    var num = el.closest(NUM);
    if (num) {
      var n = changed(num);
      if (n && n.quiet && (digits(n.after) || 0) > (digits(n.before) || 0))
        run(num, [{ transform: 'scale(.4) translate(-6px,6px)', opacity: 0 }, { transform: 'scale(1.18)', opacity: 1, offset: .6 }, { transform: 'scale(1)' }], { duration: 480, easing: SPRING });
    }
    var stat = el.closest(STAT);
    if (stat && !stat.matches('.count-up')) {
      var st = changed(stat);
      if (st && st.quiet && st.before && /\d/.test(st.after))
        run(stat, [{ transform: 'translateY(.25em)', filter: 'blur(4px)', opacity: 0 }, { transform: 'none', filter: 'blur(0)', opacity: 1 }], { duration: 380, easing: OUT });
    }
    var msg = el.closest('.form-msg,.form-error,.err-msg,[role=alert]');
    if (msg && !msg.closest('.toast,.toasts,#toasts') && (msg.textContent || '').trim() && (msg.matches('.err,.error') || ERRRE.test(msg.textContent))) shake(msg);
  }
  function check() {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'mx-check'); svg.setAttribute('aria-hidden', 'true');
    var c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', '9');
    var p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'm8 12.5 2.6 2.6L16.2 9.5');
    svg.appendChild(c); svg.appendChild(p);
    [[c, 57, 0], [p, 12, 220]].forEach(function (x) {
      x[0].style.strokeDasharray = x[1]; x[0].style.strokeDashoffset = x[1];
      run(x[0], [{ strokeDashoffset: x[1] }, { strokeDashoffset: 0 }], { duration: 360, delay: x[2], easing: OUT, fill: 'forwards' });
    });
    run(svg, [{ transform: 'rotate(-30deg) scale(.6)', filter: 'blur(3px)' }, { transform: 'none', filter: 'blur(0)' }], { duration: 420, easing: SPRING });
    return svg;
  }
  function onToast(t) {
    if (t.dataset.mx) return; t.dataset.mx = '1';
    var text = t.textContent || '', bad = t.matches('.err,.error,.danger') || ERRRE.test(text);
    run(t, [{ transform: 'translateY(14px) scale(.92)', filter: 'blur(8px)', opacity: 0 }, { transform: 'none', filter: 'blur(0)', opacity: 1 }], { duration: 420, easing: SPRING });
    if (bad) setTimeout(function () { shake(t); }, 300);
    else if (!t.querySelector('svg') && (t.matches('.ok,.success') || OKRE.test(text))) t.insertBefore(check(), t.firstChild);
  }
  var reveal = [];
  function revealLater(el) { reveal.push(el); if (reveal.length === 1) requestAnimationFrame(flush); }
  function flush() {
    reveal.splice(0, 12).forEach(function (el, i) {
      run(el, [{ opacity: 0, transform: 'translateY(6px)', filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
        { duration: 340, delay: i * 35, easing: OUT, fill: 'backwards' });
    });
    reveal.length = 0;
  }
  function hadSkeleton(nodes) {
    for (var i = 0; i < nodes.length; i++) { var n = nodes[i]; if (n.nodeType === 1 && (n.matches('.skel,.skeleton') || n.querySelector('.skel,.skeleton'))) return true; }
    return false;
  }

  var mo = new MutationObserver(function (list) {
    if (still.matches) { list.forEach(function (m) { m.addedNodes.forEach(prime); }); return; }
    var texts = new Set();
    list.forEach(function (m) {
      if (m.type === 'attributes') {
        var el = m.target;
        if (el.parentElement && el.parentElement.matches(TABS) && el.matches(ACTIVE)) slide(el);
        else if (m.attributeName === 'hidden' && !el.hidden && el.matches(NUM) && seen.set(el, { text: (el.textContent || '').trim(), t: now() }))
          run(el, [{ transform: 'scale(.4) translate(-6px,6px)', opacity: 0 }, { transform: 'scale(1.18)', opacity: 1, offset: .6 }, { transform: 'scale(1)' }], { duration: 480, easing: SPRING });
        return;
      }
      var target = m.type === 'characterData' ? m.target.parentElement : m.target;
      if (!target || target.nodeType !== 1) return;
      if (m.type === 'childList') {
        var skel = hadSkeleton(m.removedNodes);
        m.addedNodes.forEach(function (n) {
          if (n.nodeType !== 1) return;
          if (n.matches('.toast')) return onToast(n);
          if (skel && !n.matches('.skel,.skeleton')) revealLater(n);
          // a re-rendered tab group: slide from the tab the person left
          var tab = n.matches(TABS) ? activeIn(n) : n.parentElement && n.parentElement.matches(TABS) && n.matches(ACTIVE) ? n : null;
          if (!tab && n.querySelector) { var g = n.querySelector(TABS); tab = g && activeIn(g); }
          if (tab) slide(tab);
          prime(n);
        });
      }
      texts.add(target);
    });
    texts.forEach(onText);
  });

  // Fields the browser rejects (required, pattern, type=email ...) shake once.
  document.addEventListener('invalid', function (e) { shake(e.target.closest('label,.field') || e.target); }, true);

  // Theme toggle: the icon spins out of the old one.
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.theme-toggle');
    if (!b || still.matches) return;
    setTimeout(function () {
      var svg = b.querySelector('svg');
      if (svg) run(svg, [{ transform: 'rotate(-120deg) scale(.4)', filter: 'blur(4px)', opacity: 0 }, { transform: 'none', filter: 'blur(0)', opacity: 1 }], { duration: 480, easing: SPRING });
    }, 0);
  }, true); // capture: the toggle swaps its icon on click, which would detach e.target before a bubbling listener

  function start() {
    prime(document.body);
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'aria-selected', 'aria-current', 'hidden'] });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  window.MX = { shake: shake, check: check };
})();
