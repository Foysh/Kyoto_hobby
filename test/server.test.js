'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kh-'));
process.env.RATE_MAX = '4';
const { server } = require('../server/server.js');

let base;
test.before(() => new Promise((r) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());

const post = (url, body, headers = {}) =>
  fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const good = { name: 'Иван Петров', phone: '+7 (999) 123-45-67', email: 'ivan@example.ru', org: 'Клуб «Танкист»', comment: 'Нужны к пятнице', consent: true, items: [{ id: '35146', qty: 2 }, { id: '35146', qty: 1 }, { id: '74001', qty: 1 }] };

test('статика: главная, заголовки безопасности, сжатие', async () => {
  const r = await fetch(base + '/', { headers: { 'Accept-Encoding': 'gzip' } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('content-encoding'), 'gzip');
});

test('статика: версионный файл кэшируется на год, ETag даёт 304', async () => {
  const html = await (await fetch(base + '/index.html')).text();
  const href = html.match(/href="(style\.css\?v=[0-9a-f]+)"/)[1];
  const r = await fetch(base + '/' + href);
  assert.match(r.headers.get('cache-control'), /immutable/);
  const r2 = await fetch(base + '/style.css', { headers: { 'If-None-Match': r.headers.get('etag') } });
  assert.equal(r2.status, 304);
});

test('статика: 404 отдаёт страницу ошибки со статусом 404, траверсал и скрытые файлы закрыты', async () => {
  const r = await fetch(base + '/нет-такой');
  assert.equal(r.status, 404);
  assert.match(await r.text(), /Страница/);
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fserver/server.js', '/.env', '/server/server.js', '/data/orders.jsonl']) {
    const x = await fetch(base + p);
    assert.equal(x.status, 404, p);
  }
});

test('страницы моделей и sitemap сгенерированы', async () => {
  assert.equal((await fetch(base + '/p/24351.html')).status, 200);
  const sm = await (await fetch(base + '/sitemap.xml')).text();
  assert.match(sm, /\/p\/24351\.html/);
});

test('заявка: успех, дубли позиций складываются, запись в файл', async () => {
  const r = await post('/api/order', good);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.ok, true);
  assert.match(j.id, /^KH-\d{8}-[0-9A-F]{6}$/);
  await new Promise((s) => setTimeout(s, 50));
  const rec = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'orders.jsonl'), 'utf8').trim().split('\n').pop());
  assert.equal(rec.items.find((i) => i.id === '35146').qty, 3);
  assert.equal(rec.items[0].name, 'German Tiger I Late Version'); // название берётся из каталога сервера, а не от клиента
});

test('обращение из формы «Контакты»', async () => {
  const r = await post('/api/contact', { name: 'Анна', email: 'anna@example.ru', message: 'Есть ли Tiger I?', consent: true });
  assert.equal(r.status, 200);
  assert.match((await r.json()).id, /^MSG-/);
});

test('ошибки валидации: 400 с перечнем полей', async () => {
  const r = await post('/api/order', { ...good, phone: '123', consent: false });
  assert.equal(r.status, 400);
  const j = await r.json();
  assert.ok(j.errors.phone && j.errors.consent);
});

test('неизвестный артикул и неверное количество отклоняются', async () => {
  const r = await post('/api/order', { ...good, items: [{ id: '99999', qty: 1 }] });
  assert.equal(r.status, 400);
  assert.ok((await r.json()).errors.items);
});

test('защита: чужой Origin, не JSON, большой payload, ловушка для ботов', async () => {
  assert.equal((await post('/api/order', good, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(base + '/api/order', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'x' })).status, 415);
  assert.equal((await post('/api/order', '{bad json', { Origin: base })).status, 400);
  assert.equal((await post('/api/order', 'x'.repeat(70 * 1024))).status, 413);
  const bot = await post('/api/order', { ...good, website: 'http://spam' });
  assert.equal(bot.status, 200);
  assert.equal((await bot.json()).id, '0'); // «принято», но ничего не записано
  const lines = fs.readFileSync(path.join(process.env.DATA_DIR, 'orders.jsonl'), 'utf8').trim().split('\n');
  assert.equal(lines.length, 1);
});

test('метод GET на API запрещён; health работает', async () => {
  assert.equal((await fetch(base + '/api/order')).status, 405);
  const h = await (await fetch(base + '/api/health')).json();
  assert.equal(h.ok, true);
  assert.equal(h.products, 74);
});

test('лимит частоты: после RATE_MAX отправок — 429 с Retry-After', async () => {
  let last;
  for (let i = 0; i < 6; i++) last = await post('/api/contact', { name: 'Тест', email: 't@example.ru', message: 'x', consent: true });
  assert.equal(last.status, 429);
  assert.ok(last.headers.get('retry-after'));
});
