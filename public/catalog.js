/* Каталог: поиск, фильтры (состояние в адресной строке), быстрый просмотр, заявка. */
(function () {
  'use strict';
  var KH = globalThis.KH, D = KH.D, P = D.P, esc = KH.esc, $ = KH.$, $$ = KH.$$;
  var PAGE = 24;
  var params = new URLSearchParams(location.search);

  /* ---------- состояние из адреса ---------- */
  var st = { c: 'all', q: '', s: '', o: 'c', n: PAGE };
  var c0 = params.get('c');
  if (c0 === 'ltd' || (c0 && KH.has(D.CATS, c0))) st.c = c0;
  st.q = (params.get('q') || '').slice(0, 100);
  if (['c', 'n', 'i'].indexOf(params.get('o')) !== -1) st.o = params.get('o');
  var scales = P.map(function (p) { return p.s; }).filter(function (s, i, a) { return s !== '—' && a.indexOf(s) === i; });
  if (scales.indexOf(params.get('s')) !== -1) st.s = params.get('s');

  var grid = $('#grid'), qEl = $('#q'), scEl = $('#sc'), soEl = $('#so'), chipsEl = $('#chips'), cntEl = $('#cnt'), moreEl = $('#more');

  chipsEl.innerHTML = [['all', 'Все']].concat(Object.keys(D.SHORT).map(function (k) { return [k, D.SHORT[k]]; }), [['ltd', 'Лимитированные']])
    .map(function (x) { return '<button type="button" class="chip" data-c="' + x[0] + '" aria-pressed="false">' + x[1] + '</button>'; }).join('');
  scEl.innerHTML = '<option value="">Все масштабы</option>' + scales.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('');
  qEl.value = st.q; scEl.value = st.s; soEl.value = st.o;

  /* ---------- выборка ---------- */
  function filtered() {
    var words = D.norm(st.q).split(/\s+/).filter(Boolean);
    var L = P.filter(function (p) {
      if (st.c === 'ltd') { if (!/Limited/.test(p.n)) return false; } else if (st.c !== 'all' && p.c !== st.c) return false;
      if (st.s && p.s !== st.s) return false;
      return words.every(function (w) { return p.k.indexOf(w) !== -1; });
    });
    var keys = Object.keys(D.CATS);
    L.sort(function (a, b) {
      if (st.o === 'i') return a.id.localeCompare(b.id);
      if (st.o === 'n') return a.n.localeCompare(b.n, 'en');
      return keys.indexOf(a.c) - keys.indexOf(b.c) || a.n.localeCompare(b.n, 'en');
    });
    return L;
  }

  function syncUrl() {
    var u = new URLSearchParams();
    if (st.c !== 'all') u.set('c', st.c);
    if (st.q) u.set('q', st.q);
    if (st.s) u.set('s', st.s);
    if (st.o !== 'c') u.set('o', st.o);
    var s = u.toString();
    try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); } catch (e) { /* file:// */ }
  }

  function card(p) {
    return '<article class="card prod"><button type="button" class="im" data-o="' + p.id + '" aria-label="Быстрый просмотр: ' + esc(p.n) + '">' +
      '<span class="pill">' + esc(D.PILL(p)) + '</span><img loading="lazy" data-id="' + p.id + '" src="' + KH.img(p.id) + '" alt=""></button>' +
      '<div class="bd"><h3><a href="p/' + p.id + '.html">' + esc(p.n) + '</a></h3><div class="meta">' + esc(D.SHORT[p.c]) + ' · № ' + p.id + '</div>' +
      '<div class="row"><button type="button" class="btn s" data-add="' + p.id + '">В заявку</button></div></div></article>';
  }

  function render(focusAt) {
    var L = filtered(), more = L.length > st.n;
    L = L.slice(0, st.n);
    $$('.chip', chipsEl).forEach(function (b) {
      var on = b.dataset.c === st.c;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    cntEl.textContent = 'Найдено позиций: ' + filtered().length;
    var filters = st.q || st.s || st.c !== 'all';
    moreEl.innerHTML = (more ? '<button type="button" class="btn s" data-more>Показать ещё</button> ' : '') +
      (filters ? '<button type="button" class="btn s ghost" data-rs>Сбросить фильтры</button>' : '');
    grid.innerHTML = L.map(card).join('') || '<p class="empty">Ничего не найдено — измените запрос или сбросьте фильтры.</p>';
    syncUrl();
    if (typeof focusAt === 'number' && grid.children[focusAt]) {
      var a = $('h3 a', grid.children[focusAt]);
      if (a) a.focus();
    }
  }

  qEl.addEventListener('input', function () { st.q = qEl.value.slice(0, 100); st.n = PAGE; render(); });
  scEl.addEventListener('change', function () { st.s = scEl.value; st.n = PAGE; render(); });
  soEl.addEventListener('change', function () { st.o = soEl.value; st.n = PAGE; render(); });

  /* ---------- быстрый просмотр ---------- */
  var modalEl = $('#modal');
  function openModal(id, opener) {
    var p = KH.byId(id);
    if (!p) return;
    modalEl.innerHTML =
      '<div class="mb" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="im"><img data-id="' + p.id + '" src="' + KH.img(p.id) + '" alt="' + esc(p.n) + '"></div>' +
      '<div class="bd"><span class="tag">' + esc(D.CATS[p.c]) + '</span><h2 class="nb" id="modal-title">' + esc(p.n) + '</h2>' +
      '<p class="meta">' + (p.s !== '—' ? 'Масштаб: <b>' + esc(p.s) + '</b><br>' : '') + 'Артикул Tamiya: <b>' + p.id + '</b></p>' +
      '<div class="row"><button type="button" class="btn s" data-add="' + p.id + '">В заявку</button>' +
      '<a class="btn s ghost" href="p/' + p.id + '.html">Страница модели</a>' +
      '<a class="btn s ghost" target="_blank" rel="noopener noreferrer" href="' + KH.tamiya(p.id) + '">На сайте Tamiya</a>' +
      '<button type="button" class="btn s ghost" data-x>Закрыть</button></div></div></div>';
    KH.openLayer(modalEl, { opener: opener, focus: '.btn' });
  }

  /* ---------- корзина-панель ---------- */
  var cartEl = $('#cart');
  cartEl.innerHTML =
    '<div class="cart-h"><h2 class="nb" id="cart-title">Заявка</h2><button type="button" class="btn s ghost" data-cl aria-label="Закрыть заявку">✕</button></div>' +
    '<div id="cart-list"></div>' +
    '<div id="cart-tools" class="row mt-row" hidden><button type="button" class="btn s ghost" data-cp>Копировать список</button><button type="button" class="btn s ghost" data-ec>Очистить</button></div>' +
    '<div id="of-status" class="note fnote" role="status" aria-live="polite"></div>' +
    '<div id="of-fallback" class="fallback" hidden></div>' +
    '<form id="of" class="form of" novalidate hidden aria-label="Контакты для заявки"><h3>Куда отправить ответ</h3>' +
    '<div class="fld"><label for="of-name">Имя *</label><input id="of-name" name="name" autocomplete="name" maxlength="100" required></div>' +
    '<div class="fld"><label for="of-phone">Телефон *</label><input id="of-phone" name="phone" type="tel" autocomplete="tel" maxlength="30" required></div>' +
    '<div class="fld"><label for="of-email">E-mail *</label><input id="of-email" name="email" type="email" autocomplete="email" maxlength="254" required></div>' +
    '<div class="fld"><label for="of-org">Организация</label><input id="of-org" name="org" autocomplete="organization" maxlength="150"></div>' +
    '<div class="fld"><label for="of-comment">Комментарий</label><textarea id="of-comment" name="comment" rows="3" maxlength="2000"></textarea></div>' +
    '<div class="hp" aria-hidden="true"><label>Не заполняйте это поле <input name="website" tabindex="-1" autocomplete="off"></label></div>' +
    '<label class="chk"><input type="checkbox" name="consent" required> <span>Согласен на обработку персональных данных в соответствии с <a href="privacy.html" target="_blank" rel="noopener">политикой конфиденциальности</a></span></label>' +
    '<button type="submit" class="btn" id="of-send">Отправить заявку</button></form>';

  var listEl = $('#cart-list'), toolsEl = $('#cart-tools'), formEl = $('#of'), statusEl = $('#of-status'), fbEl = $('#of-fallback');
  var pendingFocus = null;

  function cartText(c) {
    return Object.keys(c).map(function (id) { return KH.byId(id).n + ' (№ ' + id + ') — ' + c[id] + ' шт.'; }).join('\n');
  }

  function renderList(focusSel) {
    var c = KH.cart.load(), ids = Object.keys(c);
    listEl.innerHTML = ids.length ? ids.map(function (id) {
      var p = KH.byId(id);
      return '<div class="ci"><span>' + esc(p.n) + '<br><small>№ ' + id + (p.s !== '—' ? ' · ' + esc(p.s) : '') + '</small></span>' +
        '<span class="row ci-q"><button type="button" data-m="' + id + '" aria-label="Уменьшить количество: ' + esc(p.n) + '">−</button>' +
        '<span class="qty" aria-label="Количество">' + c[id] + '</span>' +
        '<button type="button" data-plus="' + id + '" aria-label="Увеличить количество: ' + esc(p.n) + '">+</button></span></div>';
    }).join('') : '<p class="empty-cart">Список пуст. Добавьте модели из каталога.</p>';
    formEl.hidden = toolsEl.hidden = !ids.length;
    if (focusSel) {
      var t = $(focusSel, cartEl) || $('[data-cl]', cartEl);
      if (t) t.focus({ preventScroll: true });
    }
  }

  KH.openCart = function (opener) {
    renderList();
    KH.openLayer(cartEl, { opener: opener, focus: '[data-cl]' });
  };
  KH.cart.onChange(function () {
    if (cartEl.classList.contains('on')) renderList(pendingFocus);
    pendingFocus = null;
  });

  /* ---------- отправка заявки ---------- */
  function setStatus(msg, kind) { statusEl.className = 'note fnote ' + (kind || ''); statusEl.textContent = msg; }
  function mark(el, bad) { if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); }

  formEl.addEventListener('submit', function (e) {
    e.preventDefault();
    fbEl.hidden = true;
    var f = new FormData(formEl);
    var v = {
      name: String(f.get('name') || '').trim(), phone: String(f.get('phone') || '').trim(), email: String(f.get('email') || '').trim(),
      org: String(f.get('org') || '').trim(), comment: String(f.get('comment') || '').trim(), website: String(f.get('website') || ''),
      consent: !!f.get('consent')
    };
    var bad = [];
    [['name', 'имя'], ['phone', 'телефон'], ['email', 'e-mail']].forEach(function (x) {
      var ok = KH.validate[x[0]](v[x[0]]);
      mark(formEl.elements[x[0]], !ok);
      if (!ok) bad.push(x);
    });
    mark(formEl.elements.consent, !v.consent);
    if (bad.length || !v.consent) {
      setStatus(bad.length ? 'Проверьте поля: ' + bad.map(function (x) { return x[1]; }).join(', ') + (v.consent ? '.' : ' и поставьте отметку согласия.') : 'Поставьте отметку согласия на обработку данных.', 'er');
      var first = bad.length ? formEl.elements[bad[0][0]] : formEl.elements.consent;
      first.focus();
      return;
    }
    var cart = KH.cart.load();
    var items = Object.keys(cart).map(function (id) { return { id: id, qty: cart[id] }; });
    var btn = $('#of-send');
    btn.disabled = true;
    btn.textContent = 'Отправляем…';
    formEl.setAttribute('aria-busy', 'true');
    setStatus('', '');

    KH.post(KH.api('order'), Object.assign({ items: items }, v)).then(function (r) {
      btn.disabled = false;
      btn.textContent = 'Отправить заявку';
      formEl.removeAttribute('aria-busy');
      if (r.ok) {
        formEl.reset();
        KH.cart.clear();
        setStatus('Заявка № ' + r.data.id + ' принята. Мы свяжемся с вами по указанным контактам.', 'ok');
        return;
      }
      if (r.status === 400 && r.data && r.data.errors) {
        var fields = Object.keys(r.data.errors);
        fields.forEach(function (k) { if (formEl.elements[k]) mark(formEl.elements[k], true); });
        setStatus('Проверьте данные: ' + fields.map(function (k) { return r.data.errors[k]; }).join('; '), 'er');
        if (formEl.elements[fields[0]]) formEl.elements[fields[0]].focus();
        return;
      }
      if (r.status === 429) { setStatus('Слишком много попыток. Подождите несколько минут или позвоните нам.', 'er'); return; }
      // сервер недоступен (статический хостинг, нет сети): даём запасной вариант — письмо
      var body = 'Здравствуйте! Интересуют модели:\n' + cartText(cart) + '\n\nИмя: ' + v.name + '\nТелефон: ' + v.phone + '\nE-mail: ' + v.email +
        (v.org ? '\nОрганизация: ' + v.org : '') + (v.comment ? '\n\n' + v.comment : '');
      var href = KH.mailto('Заявка на модели', body);
      setStatus(r.offline ? 'Отправьте заявку письмом — список и ваши контакты уже подготовлены.' : 'Не удалось отправить заявку автоматически. Отправьте её письмом — список и контакты уже подготовлены.', r.offline ? '' : 'er');
      fbEl.hidden = false;
      fbEl.innerHTML = (href.length < 1800 ? '<a class="btn s" href="' + esc(href) + '">Открыть почтовую программу</a> ' : '') +
        '<button type="button" class="btn s ghost" data-cp-full>Скопировать текст письма</button>';
      fbEl.dataset.text = body;
    });
  });

  /* ---------- клики ---------- */
  function copy(btn, text) {
    var old = btn.textContent;
    var done = function (m) { btn.textContent = m; setTimeout(function () { btn.textContent = old; }, 1600); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { done('Скопировано ✓'); }, function () { done('Не удалось скопировать'); });
    else done('Не удалось скопировать');
  }

  document.addEventListener('click', function (e) {
    if (e.target === modalEl) { KH.closeLayer(); return; }
    var d = e.target.closest('[data-more],[data-rs],[data-c],[data-o],[data-x],[data-cl],[data-cp],[data-cp-full],[data-ec],[data-m],[data-plus],.cartlnk');
    if (!d) {
      // клик мимо панели закрывает её
      if (cartEl.classList.contains('on') && !e.target.closest('#cart,.toast')) KH.closeLayer();
      return;
    }
    var D2 = d.dataset;
    if (d.classList.contains('cartlnk')) { e.preventDefault(); KH.openCart(d); return; }
    if (D2.c) { st.c = D2.c; st.n = PAGE; render(); return; }
    if (D2.more !== undefined) { var prev = st.n; st.n += PAGE; render(prev); return; }
    if (D2.rs !== undefined) { st = { c: 'all', q: '', s: '', o: 'c', n: PAGE }; qEl.value = ''; scEl.value = ''; soEl.value = 'c'; render(); qEl.focus(); return; }
    if (D2.o) { openModal(D2.o, d); return; }
    if (D2.x !== undefined || D2.cl !== undefined) { KH.closeLayer(); return; }
    if (D2.plus) { pendingFocus = '[data-plus="' + D2.plus + '"]'; KH.cart.add(D2.plus); return; }
    if (D2.m) { pendingFocus = '[data-m="' + D2.m + '"]'; KH.cart.dec(D2.m); return; }
    if (D2.ec !== undefined) { pendingFocus = '[data-cl]'; KH.cart.clear(); setStatus('', ''); fbEl.hidden = true; return; }
    if (D2.cp !== undefined) { copy(d, cartText(KH.cart.load())); return; }
    if (D2.cpFull !== undefined) { copy(d, fbEl.dataset.text || ''); return; }
  });

  render();
  if (params.get('cart')) {
    params.delete('cart');
    KH.openCart($('.cartlnk'));
    syncUrl();
  }
})();
