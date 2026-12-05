/* Общий скрипт сайта «Киото Хобби». Всё публичное доступно через window.KH. */
(function () {
  'use strict';

  var D = globalThis.KH_DATA || { P: [], CATS: {}, SHORT: {} };
  var KH = (globalThis.KH = { D: D });
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  KH.$ = $;
  KH.$$ = $$;

  var reduceMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;
  KH.reduceMotion = reduceMotion;

  /* ---------- утилиты ---------- */
  KH.esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  KH.byId = function (id) { return D.P.find(function (p) { return p.id === String(id); }); };
  KH.has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  /* ---------- картинки: три источника, затем заглушка ---------- */
  var SRC = [
    function (i, d) { return 'https://d7z22c0gz59ng.cloudfront.net/cms/img/usr/item/' + d + '/' + i + '/' + i + '_1.jpg'; },
    function (i, d) { return 'https://d7z22c0gz59ng.cloudfront.net/japan_contents/img/usr/item/' + d + '/' + i + '/' + i + '_1.jpg'; },
    function (i, d) { return 'https://www.tamiya.com/japan_contents/img/usr/item/' + d + '/' + i + '/' + i + '_s.jpg'; }
  ];
  KH.img = function (id) { return SRC[0](id, id[0]); };
  KH.tamiya = function (id) { return 'https://www.tamiya.com/english/products/' + id + '/index.html'; };

  function imgFailed(i) {
    var n = (+i.dataset.f || 0) + 1, id = i.dataset.id;
    if (n < SRC.length) { i.dataset.f = n; i.src = SRC[n](id, id[0]); return; }
    var d = document.createElement('div');
    d.className = 'noimg';
    d.textContent = '京';
    if (i.alt) { d.setAttribute('role', 'img'); d.setAttribute('aria-label', i.alt); } else d.setAttribute('aria-hidden', 'true');
    i.replaceWith(d);
  }
  document.addEventListener('error', function (e) {
    var i = e.target;
    if (i && i.tagName === 'IMG' && i.dataset.id) imgFailed(i);
  }, true);
  // картинки из HTML могли не загрузиться ещё до запуска скрипта — событие error они уже пропустили
  $$('img[data-id]').forEach(function (i) { if (i.complete && i.naturalWidth === 0 && i.getAttribute('src')) imgFailed(i); });

  /* ---------- корзина (localStorage, только валидные артикулы) ---------- */
  var KEY = 'kh', listeners = [];
  function loadCart() {
    var out = {};
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || '{}');
      Object.keys(o).forEach(function (id) {
        var q = Math.floor(Number(o[id]));
        if (KH.byId(id) && q > 0) out[id] = Math.min(q, 999);
      });
    } catch (e) { /* пустая корзина */ }
    return out;
  }
  function saveCart(c) {
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* приватный режим */ }
    KH.badge();
    listeners.forEach(function (f) { f(c); });
  }
  KH.cart = {
    load: loadCart,
    save: saveCart,
    count: function () { return Object.values(loadCart()).reduce(function (a, b) { return a + b; }, 0); },
    add: function (id, n) { var c = loadCart(); if (!KH.byId(id)) return c; c[id] = Math.min((c[id] || 0) + (n || 1), 999); saveCart(c); return c; },
    dec: function (id) { var c = loadCart(); if (c[id]) { c[id]--; if (c[id] < 1) delete c[id]; } saveCart(c); return c; },
    clear: function () { saveCart({}); },
    onChange: function (f) { listeners.push(f); }
  };
  KH.badge = function () {
    var n = KH.cart.count();
    $$('.cc').forEach(function (b) {
      b.textContent = n;
      var a = b.closest('a');
      if (a) a.setAttribute('aria-label', 'Заявка, позиций: ' + n);
    });
  };
  // корзина изменена в другой вкладке
  addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) { KH.badge(); listeners.forEach(function (f) { f(loadCart()); }); } });

  /* ---------- уведомления ---------- */
  var toastEl, toastTimer;
  function ensureToast() {
    if (toastEl) return;
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastEl);
  }
  KH.toast = function (msg, action) {
    ensureToast();
    toastEl.textContent = '';
    var s = document.createElement('span');
    s.textContent = msg;
    toastEl.appendChild(s);
    if (action) {
      var a = document.createElement(action.href ? 'a' : 'button');
      a.className = 'toast-a';
      a.textContent = action.text;
      if (action.href) a.href = action.href; else { a.type = 'button'; a.addEventListener('click', function () { toastEl.classList.remove('on'); action.run(); }); }
      toastEl.appendChild(a);
    }
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 5000);
  };

  /* ---------- слои (модалка, корзина): inert для фона, Esc, возврат фокуса ---------- */
  var active = null;
  function backdrop() { return $$('body > header, body > main, body > footer, body > .skip, body > .top'); }
  KH.openLayer = function (layer, opts) {
    opts = opts || {};
    if (active) KH.closeLayer(true);
    active = { layer: layer, opener: opts.opener || document.activeElement, onClose: opts.onClose };
    backdrop().forEach(function (el) { el.inert = true; });
    layer.classList.add('on');
    document.documentElement.classList.add('lock');
    var target = (opts.focus && $(opts.focus, layer)) || $('button,a[href],input,select,textarea', layer);
    if (target) target.focus({ preventScroll: true });
  };
  KH.closeLayer = function (silent) {
    if (!active) return;
    var a = active;
    active = null;
    a.layer.classList.remove('on');
    backdrop().forEach(function (el) { el.inert = false; });
    document.documentElement.classList.remove('lock');
    if (a.onClose) a.onClose();
    if (!silent) {
      var o = a.opener;
      if (o && document.contains(o) && !o.closest('[inert]')) o.focus({ preventScroll: true });
      else { var m = $('main'); if (m) m.focus({ preventScroll: true }); }
    }
  };
  KH.layerOpen = function () { return !!active; };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && active) { e.preventDefault(); KH.closeLayer(); } });

  /* ---------- «В заявку» на любой странице ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-add]');
    if (!b) return;
    var p = KH.byId(b.dataset.add);
    if (!p) return;
    KH.cart.add(p.id);
    var onCatalog = !!$('#cart');
    KH.toast('Добавлено: ' + p.n, onCatalog ? { text: 'Открыть заявку', run: function () { KH.openCart && KH.openCart(); } } : { text: 'Открыть заявку', href: ($('.cartlnk') || {}).href || 'catalog.html?cart=1' });
    b.classList.add('added');
    setTimeout(function () { b.classList.remove('added'); }, 900);
  });

  /* ---------- отправка на сервер ---------- */
  // адрес API берётся из <meta name="kh-api">; пустой — сайт без сервера (например, GitHub Pages)
  KH.api = function (name) {
    var m = $('meta[name="kh-api"]');
    var base = m ? m.getAttribute('content') : '/api';
    return base ? base.replace(/\/$/, '') + '/' + name : '';
  };
  KH.post = function (url, payload) {
    if (!url) return Promise.resolve({ ok: false, status: 0, data: {}, offline: true });
    var ctl = new AbortController();
    var t = setTimeout(function () { ctl.abort(); }, 15000);
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctl.signal })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok && data.ok === true, status: r.status, data: data }; });
      })
      .catch(function () { return { ok: false, status: 0, data: {} }; })
      .then(function (res) { clearTimeout(t); return res; });
  };
  KH.mailto = function (subject, body) {
    return 'mailto:' + (KH.email || 'info@kyoto-hobby.ru') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  };
  var phoneDigits = function (s) { return String(s).replace(/\D/g, ''); };
  KH.validate = {
    name: function (v) { return v.trim().length >= 2 && v.length <= 100; },
    email: function (v) { return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()); },
    phone: function (v) { var n = phoneDigits(v).length; return n >= 10 && n <= 15 && /^[\d\s()+\-]+$/.test(v); }
  };

  /* ---------- меню ---------- */
  var nv = $('nav'), bg = $('.burger');
  function setNav(o) { if (!nv || !bg) return; nv.classList.toggle('open', o); bg.setAttribute('aria-expanded', String(o)); }
  if (bg && nv) {
    bg.addEventListener('click', function () { setNav(!nv.classList.contains('open')); });
    nv.addEventListener('click', function (e) { if (e.target.closest('a')) setNav(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nv.classList.contains('open')) { setNav(false); bg.focus(); }
    });
  }

  /* ---------- появление блоков ---------- */
  var rv = $$('.rv');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
    }, { threshold: 0.12 });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });

  /* ---------- кнопка «Поделиться» ---------- */
  var sh = $('#share');
  if (sh) sh.addEventListener('click', function () {
    var d = { title: document.title, url: location.href };
    var done = function () { sh.textContent = 'Ссылка скопирована ✓'; };
    var fail = function () { sh.textContent = 'Не удалось скопировать'; };
    if (navigator.share) { navigator.share(d).catch(function (e) { if (e && e.name !== 'AbortError') fail(); }); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(d.url).then(done, fail); else fail();
  });

  /* ---------- «Наверх» и шапка ---------- */
  var tb = document.createElement('button');
  tb.className = 'top';
  tb.type = 'button';
  tb.textContent = '↑';
  tb.setAttribute('aria-label', 'Наверх');
  tb.addEventListener('click', function () { scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); });
  document.body.appendChild(tb);
  var hd = $('header');
  addEventListener('scroll', function () {
    tb.classList.toggle('on', scrollY > 600);
    if (hd) hd.classList.toggle('sc', scrollY > 20);
  }, { passive: true });

  /* ---------- счётчики на главной ---------- */
  $$('.stats b').forEach(function (b) {
    if (b.dataset.count === 'products' && D.P.length) b.textContent = D.P.length;
    var t = b.textContent.trim();
    if (!/^\d+\+?$/.test(t) || reduceMotion || !('IntersectionObserver' in window)) return;
    var n = parseInt(t, 10), suf = t.slice(-1) === '+' ? '+' : '';
    b.textContent = '0';
    var o = new IntersectionObserver(function (e) {
      if (!e[0].isIntersecting) return;
      o.disconnect();
      var t0 = performance.now();
      (function f(t1) {
        var k = Math.min(1, (t1 - t0) / 1200);
        b.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))) + (k === 1 ? suf : '');
        if (k < 1) requestAnimationFrame(f);
      })(t0);
    }, { threshold: 0.6 });
    o.observe(b);
  });

  var ml = $('footer a[href^="mailto:"]');
  if (ml) KH.email = ml.getAttribute('href').slice(7);

  KH.badge();
})();
