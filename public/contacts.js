/* Форма обратной связи: отправка на сервер, при недоступности сервера — запасное письмо. */
(function () {
  'use strict';
  var KH = globalThis.KH, $ = KH.$;
  var form = $('#cf'), out = $('#ok');
  if (!form) return;

  function say(msg, kind) { out.className = 'note fnote ' + (kind || ''); out.textContent = msg; }
  function mark(el, bad) { if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = new FormData(form);
    var v = {
      name: String(f.get('name') || '').trim(), email: String(f.get('email') || '').trim(),
      message: String(f.get('message') || '').trim(), website: String(f.get('website') || ''), consent: !!f.get('consent')
    };
    var nameOk = KH.validate.name(v.name), mailOk = KH.validate.email(v.email);
    mark(form.elements.name, !nameOk); mark(form.elements.email, !mailOk); mark(form.elements.consent, !v.consent);
    if (!nameOk || !mailOk || !v.consent) {
      say(!nameOk ? 'Укажите имя.' : !mailOk ? 'Укажите корректный e-mail.' : 'Поставьте отметку согласия на обработку данных.', 'er');
      (!nameOk ? form.elements.name : !mailOk ? form.elements.email : form.elements.consent).focus();
      return;
    }
    var btn = form.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Отправляем…'; form.setAttribute('aria-busy', 'true');
    say('', '');
    KH.post(KH.api('contact'), v).then(function (r) {
      btn.disabled = false; btn.textContent = 'Отправить'; form.removeAttribute('aria-busy');
      if (r.ok) { form.reset(); say('Сообщение отправлено. Спасибо! Мы ответим на указанный e-mail.', 'ok'); return; }
      if (r.status === 400 && r.data && r.data.errors) {
        var k = Object.keys(r.data.errors);
        k.forEach(function (n) { if (form.elements[n]) mark(form.elements[n], true); });
        say(k.map(function (n) { return r.data.errors[n]; }).join('; '), 'er');
        if (form.elements[k[0]]) form.elements[k[0]].focus();
        return;
      }
      if (r.status === 429) { say('Слишком много попыток. Подождите несколько минут или позвоните нам.', 'er'); return; }
      // запасной вариант без сервера
      var body = 'Имя: ' + v.name + '\nE-mail: ' + v.email + '\n\n' + (v.message || '(без текста)');
      out.className = 'note fnote' + (r.offline ? '' : ' er');
      out.textContent = r.offline ? 'Отправьте сообщение письмом. ' : 'Не удалось отправить сообщение автоматически. ';
      var a = document.createElement('a');
      a.href = KH.mailto('Сообщение с сайта', body);
      a.textContent = 'Открыть письмо в почтовой программе';
      out.appendChild(a);
      out.appendChild(document.createTextNode(' или '));
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'linkbtn'; b.textContent = 'скопировать текст';
      b.addEventListener('click', function () {
        if (navigator.clipboard) navigator.clipboard.writeText(body).then(function () { b.textContent = 'скопировано ✓'; }, function () { b.textContent = 'не удалось'; });
      });
      out.appendChild(b);
      out.appendChild(document.createTextNode('.'));
    });
  });
})();
