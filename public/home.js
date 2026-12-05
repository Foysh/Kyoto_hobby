/* Главная страница: «Выбор моделистов», стартовый набор, слайдер. */
(function () {
  'use strict';
  var KH = globalThis.KH, D = KH.D, esc = KH.esc, $ = KH.$, $$ = KH.$$;
  var P = D.P;

  /* ---------- «Выбор моделистов» ---------- */
  var feat = $('#feat');
  if (feat) feat.innerHTML = ['24351', '61118', '35146', '14130'].map(KH.byId).filter(Boolean).map(function (p) {
    return '<a class="card prod rv in" href="p/' + p.id + '.html"><div class="im"><span class="pill">' + esc(D.PILL(p)) + '</span>' +
      '<img loading="lazy" data-id="' + p.id + '" src="' + KH.img(p.id) + '" alt="' + esc(p.n) + '"></div>' +
      '<div class="bd"><h3>' + esc(p.n) + '</h3><div class="meta">' + esc(D.SHORT[p.c]) + ' · № ' + p.id + '</div></div></a>';
  }).join('');

  /* ---------- стартовый набор ---------- */
  var KIT = ['74001', '74004', '87038', '87030'];
  var kimg = $('#kimg');
  if (kimg) kimg.innerHTML = KIT.map(KH.byId).filter(Boolean).map(function (p) {
    return '<div class="im"><img loading="lazy" data-id="' + p.id + '" src="' + KH.img(p.id) + '" alt="' + esc(p.n) + '"></div>';
  }).join('');
  var kit = $('#kit');
  if (kit) kit.addEventListener('click', function () {
    KIT.forEach(function (id) { KH.cart.add(id); });
    location.href = 'catalog.html?cart=1';
  });

  /* ---------- слайдер ---------- */
  var SL = [
    ['24300', 'Nissan GT-R', 'Автомобили · 1:24', 'Легенда JDM в масштабе 1:24: точные детали и богатая комплектация.', 'catalog.html?c=cars'],
    ['61040', 'P-51D Mustang', 'Авиация · 1:48', 'Классический истребитель и другие самолёты 1:48 и 1:32.', 'catalog.html?c=air'],
    ['35203', 'Jagdpanther', 'Военная техника · 1:35', 'Танки и бронетехника 1:35 для опытных мастеров и коллекционеров.', 'catalog.html?c=mil'],
    ['74001', 'Всё для первой сборки', 'Инструменты и материалы', 'Кусачки, пинцет, клей и лента — стартовый набор моделиста.', 'catalog.html?c=tools']
  ].filter(function (s) { return KH.byId(s[0]); });
  var sl = $('#sl');
  if (!sl || !SL.length) return;

  sl.innerHTML =
    '<div class="tr" id="sl-track">' + SL.map(function (s, i) {
      return '<div class="s" role="group" aria-roledescription="slide" aria-label="' + (i + 1) + ' из ' + SL.length + '">' +
        '<div><span class="tag">' + esc(s[2]) + '</span><p class="sh">' + esc(s[1]) + '</p><p class="lead">' + esc(s[3]) + '</p>' +
        '<a class="btn" href="' + s[4] + '">Смотреть в каталоге</a></div>' +
        '<div class="im"><img ' + (i ? 'loading="lazy" ' : '') + 'data-id="' + s[0] + '" src="' + KH.img(s[0]) + '" alt="' + esc(KH.byId(s[0]).n) + '"></div></div>';
    }).join('') + '</div>' +
    '<button class="sb p" type="button" aria-label="Предыдущий слайд">‹</button>' +
    '<button class="sb n" type="button" aria-label="Следующий слайд">›</button>' +
    '<div class="sl-ctl"><button class="sl-pause" type="button" aria-pressed="false">Пауза</button>' +
    '<div class="dots">' + SL.map(function (_, i) { return '<button type="button" aria-label="Слайд ' + (i + 1) + '"></button>'; }).join('') + '</div></div>';

  var tr = $('#sl-track'), slides = $$('.s', sl), dots = $$('.dots button', sl), pauseBtn = $('.sl-pause', sl);
  var cur = 0, timer = null, userPaused = KH.reduceMotion, hoverPause = false;

  function setLive() { tr.setAttribute('aria-live', timer ? 'off' : 'polite'); }
  function go(i) {
    cur = (i + SL.length) % SL.length;
    tr.style.transform = 'translateX(-' + cur * 100 + '%)';
    slides.forEach(function (s, k) { s.inert = k !== cur; });
    dots.forEach(function (d, k) {
      d.classList.toggle('on', k === cur);
      if (k === cur) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
    });
  }
  function stop() { clearInterval(timer); timer = null; setLive(); }
  function play() {
    stop();
    if (userPaused || hoverPause || KH.reduceMotion) return;
    timer = setInterval(function () { go(cur + 1); }, 5500);
    setLive();
  }
  function syncPauseBtn() {
    pauseBtn.textContent = userPaused ? 'Продолжить' : 'Пауза';
    pauseBtn.setAttribute('aria-pressed', String(userPaused));
    pauseBtn.setAttribute('aria-label', userPaused ? 'Включить автопрокрутку' : 'Остановить автопрокрутку');
  }

  $('.p', sl).addEventListener('click', function () { go(cur - 1); play(); });
  $('.n', sl).addEventListener('click', function () { go(cur + 1); play(); });
  dots.forEach(function (d, i) { d.addEventListener('click', function () { go(i); play(); }); });
  pauseBtn.addEventListener('click', function () { userPaused = !userPaused; syncPauseBtn(); play(); });

  sl.addEventListener('mouseenter', function () { hoverPause = true; play(); });
  sl.addEventListener('mouseleave', function () { hoverPause = false; play(); });
  sl.addEventListener('focusin', function () { hoverPause = true; play(); });
  sl.addEventListener('focusout', function (e) { if (!sl.contains(e.relatedTarget)) { hoverPause = false; play(); } });
  sl.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { go(cur + 1); play(); } else if (e.key === 'ArrowLeft') { go(cur - 1); play(); }
  });

  var x0 = null;
  sl.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  sl.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var d = e.changedTouches[0].clientX - x0;
    if (Math.abs(d) > 50) { go(cur + (d < 0 ? 1 : -1)); play(); }
    x0 = null;
  });

  syncPauseBtn();
  go(0);
  play();
})();
