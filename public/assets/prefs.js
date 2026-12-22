/* Worlex personal settings: light or dark, the background's colour family, whether it moves, and the
   background music. Saved on this device. WXPrefs.mount(element) draws the panel into any page. */
(function () {
  if (window.WXPrefs) return;
  function need(src, ok) {
    if (ok()) return Promise.resolve();
    return new Promise(function (res) {
      var s = document.querySelector('script[src^="' + src + '"]');
      if (!s) { s = document.createElement('script'); s.src = src; document.head.appendChild(s); }
      var t = setInterval(function () { if (ok()) { clearInterval(t); res(); } }, 40);
      setTimeout(function () { clearInterval(t); res(); }, 4000);
    });
  }
  function rgb(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  function sw(on) { return '<span class="wxp-sw" aria-hidden="true"><i></i></span>'; }

  function mount(el) {
    if (!el) return;
    el.classList.add('wxp');
    el.innerHTML = '<div class="wxp-wait">กำลังโหลดการตั้งค่า…</div>';
    Promise.all([need('/assets/dither.js', function () { return window.WXDither && WXDither.palettes; }),
      need('/assets/music.js', function () { return window.WXMusic; }),
      need('/assets/player.js', function () { return window.WXPlayer; })]).then(function () { draw(el); });
  }
  function draw(el) {
    var D = window.WXDither, M = window.WXMusic, root = document.documentElement;
    var light = root.dataset.theme === 'light', full = M && M.supported && M.tracks && window.WXPlayer;
    el.innerHTML =
      '<section class="wxp-sec">' +
        '<div class="wxp-row"><div><b>โหมด</b><small>สีของหน้าเว็บทั้งหมด</small></div>' +
          '<div class="wxp-seg" role="radiogroup" aria-label="โหมด">' +
            '<button type="button" role="radio" data-mode="dark" aria-checked="' + !light + '">มืด</button>' +
            '<button type="button" role="radio" data-mode="light" aria-checked="' + light + '">สว่าง</button></div></div>' +
        (D ? '<div class="wxp-row wxp-col"><div><b>ชุดสี</b><small>เปลี่ยนสีแสงด้านหลัง ปุ่ม และแถบเมนูทุกหน้า</small></div>' +
          '<div class="wxp-pals" role="radiogroup" aria-label="ชุดสี">' + D.palettes.map(function (p) {
            var c = p.dark, u = window.WXAura && WXAura.all[p.id].dark; // the deep colours tell the families apart in both modes
            var bgd = u ? 'radial-gradient(90% 120% at 20% 110%,' + u.a + ',transparent 70%),radial-gradient(90% 120% at 85% 105%,' + u.b + ',transparent 70%),' + u.k
              : 'linear-gradient(115deg,' + rgb(c[1]) + ' 0%,' + rgb(c[3]) + ' 45%,' + rgb(c[4]) + ' 62%,' + rgb(c[2]) + ' 100%)';
            return '<button type="button" role="radio" class="wxp-pal" data-pal="' + p.id + '" aria-checked="' + (D.palette() === p.id) + '">' +
              '<span class="wxp-chip" style="background:' + bgd + '"><i></i></span>' +
              '<span>' + p.th + '</span></button>';
          }).join('') + '</div></div>' +
        '<label class="wxp-row wxp-tog"><div><b>ภาพเคลื่อนไหว</b><small>ปิดไว้ถ้าเครื่องช้าหรืออยากให้นิ่ง</small></div>' +
          '<input type="checkbox" id="wxpMotion"' + (D.motion() ? ' checked' : '') + '>' + sw() + '</label>' : '') +
      '</section>' +
      (full ? '<section class="wxp-sec wxp-sound"><h3>เพลงพื้นหลัง</h3><div class="wxpl"></div></section>' : M && M.supported ? '<section class="wxp-sec wxp-sound"><h3>เสียง</h3>' +
        '<label class="wxp-row wxp-tog"><div><b>เพลงพื้นหลัง</b><small>เพลงบรรเลงสบายๆ ที่แต่งขึ้นสำหรับ Worlex เริ่มเล่นเมื่อแตะหน้าเว็บ</small></div>' +
          '<input type="checkbox" id="wxpMusic"' + (M.isOn() ? ' checked' : '') + '>' + sw() + '</label>' +
        '<label class="wxp-row wxp-vol"' + (M.isOn() ? '' : ' hidden') + '><div><b>ความดัง</b></div>' +
          '<input type="range" id="wxpVol" min="0" max="100" step="1" value="' + Math.round(M.volume() * 100) + '" aria-label="ความดังเพลงพื้นหลัง"></label>' +
      '</section>' : '') +
      '<p class="wxp-note">การตั้งค่านี้บันทึกไว้ในเครื่องนี้</p>';

    el.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.dataset.mode;
        if (root.dataset.theme === t || !window.WXTheme) return;
        var r = b.getBoundingClientRect(), go = function () { WXTheme.set(t); };
        if (D && D.wipe) D.wipe(t, r.left + r.width / 2, r.top + r.height / 2, go); else go();
      });
    });
    el.querySelectorAll('[data-pal]').forEach(function (b) {
      b.addEventListener('click', function () {
        D.setPalette(b.dataset.pal);
        el.querySelectorAll('[data-pal]').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
      });
    });
    if (full) WXPlayer.mount(el.querySelector('.wxpl'), M);
    var mo = el.querySelector('#wxpMotion'); if (mo) mo.addEventListener('change', function () { D.setMotion(mo.checked); });
    var mu = el.querySelector('#wxpMusic'), vo = el.querySelector('#wxpVol');
    if (mu) mu.addEventListener('change', function () { M.setOn(mu.checked); vo.closest('.wxp-vol').hidden = !mu.checked; });
    if (vo) vo.addEventListener('input', function () { M.setVolume(vo.value / 100); });
    // keep the mode switch and the swatches right when the theme changes elsewhere
    if (!el._wxp) { el._wxp = true; addEventListener('wx-theme', function () { if (el.isConnected) draw(el); }); }
  }
  window.WXPrefs = { mount: mount };
})();
