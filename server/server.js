#!/usr/bin/env node
/**
 * Сервер «Киото Хобби»: статика из public/ + приём заявок и обращений.
 * Без внешних зависимостей (Node 20+). Запуск: npm start  или  node --env-file=.env server/server.js
 *
 * API:
 *   POST /api/order    — заявка на модели (контакты + список артикулов)
 *   POST /api/contact  — сообщение из формы «Контакты»
 *   GET  /api/health   — проверка работоспособности
 * Заявки пишутся в data/orders.jsonl, обращения — в data/messages.jsonl.
 * Уведомления (необязательно): SMTP (нужен пакет nodemailer), Telegram, webhook — см. .env.example.
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const vm = require('node:vm');

const env = process.env;
const PUBLIC = path.resolve(env.PUBLIC_DIR || path.join(__dirname, '..', 'public'));
const DATA = path.resolve(env.DATA_DIR || path.join(__dirname, '..', 'data'));
const PORT = Number(env.PORT) || 3000;
const HOST = env.HOST || '127.0.0.1';
const TRUST_PROXY = env.TRUST_PROXY === '1';
const RATE_MAX = Number(env.RATE_MAX) || 5; // запросов на отправку
const RATE_WINDOW = (Number(env.RATE_WINDOW_MIN) || 10) * 60 * 1000;
const MAX_BODY = 64 * 1024;

// ---------- каталог: тот же файл, что и на сайте ----------
function loadCatalog() {
  const sb = {};
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(PUBLIC, 'products.js'), 'utf8'), sb);
  const byId = new Map(sb.KH_DATA.P.map((p) => [p.id, { id: p.id, n: p.n, s: p.s }]));
  return byId;
}
let CATALOG = loadCatalog();

// ---------- заголовки безопасности ----------
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: https://d7z22c0gz59ng.cloudfront.net https://www.tamiya.com",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function secHeaders(req) {
  const h = {
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
  if (TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https') h['Strict-Transport-Security'] = 'max-age=31536000';
  return h;
}

// ---------- статика ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.dotx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.json', '.webmanifest', '.xml', '.txt', '.svg']);
const zcache = new Map(); // path|mtime|enc -> Buffer

function safePath(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath); } catch { return null; }
  if (p.includes('\0')) return null;
  const segs = p.split('/').filter(Boolean);
  if (segs.some((s) => s === '..' || s.startsWith('.'))) return null; // нет выхода из public и скрытых файлов
  let file = path.join(PUBLIC, ...segs);
  if (!file.startsWith(PUBLIC + path.sep) && file !== PUBLIC) return null;
  return file;
}

async function sendFile(req, res, file, status = 200) {
  let st;
  try {
    st = await fsp.stat(file);
    if (st.isDirectory()) { file = path.join(file, 'index.html'); st = await fsp.stat(file); }
  } catch { return false; }
  const ext = path.extname(file).toLowerCase();
  const headers = { ...secHeaders(req), 'Content-Type': MIME[ext] || 'application/octet-stream', Vary: 'Accept-Encoding' };
  const versioned = /(?:^|&)v=[0-9a-f]{6,}/.test(new URL(req.url, 'http://x').search.slice(1));
  headers['Cache-Control'] = status !== 200 ? 'no-cache' : versioned ? 'public, max-age=31536000, immutable'
    : ext === '.html' ? 'no-cache' : 'public, max-age=86400';
  if (file.includes(path.sep + 'files' + path.sep)) headers['Content-Disposition'] = 'attachment';
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  if (status === 200) {
    headers.ETag = etag;
    headers['Last-Modified'] = st.mtime.toUTCString();
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return true; }
  }
  let enc = null;
  if (COMPRESSIBLE.has(ext) && st.size > 1024) {
    const ae = String(req.headers['accept-encoding'] || '');
    enc = /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : null;
  }
  if (req.method === 'HEAD') { res.writeHead(status, headers); res.end(); return true; }
  let body = await fsp.readFile(file);
  if (enc) {
    const key = `${file}|${st.mtimeMs}|${enc}`;
    let z = zcache.get(key);
    if (!z) {
      z = enc === 'br' ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : zlib.gzipSync(body, { level: 6 });
      if (zcache.size > 400) zcache.clear();
      zcache.set(key, z);
    }
    body = z;
    headers['Content-Encoding'] = enc;
  }
  headers['Content-Length'] = body.length;
  res.writeHead(status, headers);
  res.end(body);
  return true;
}

async function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...secHeaders(req), Allow: 'GET, HEAD, POST' });
    return res.end();
  }
  const file = safePath(url.pathname);
  if (file && (await sendFile(req, res, file))) return;
  if (!(await sendFile(req, res, path.join(PUBLIC, '404.html'), 404))) {
    res.writeHead(404, { ...secHeaders(req), 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Не найдено');
  }
}

// ---------- API ----------
const hits = new Map(); // ip -> [timestamps]
setInterval(() => {
  const now = Date.now();
  for (const [ip, a] of hits) { const f = a.filter((t) => now - t < RATE_WINDOW); if (f.length) hits.set(ip, f); else hits.delete(ip); }
}, 60 * 1000).unref();

function clientIp(req) {
  if (TRUST_PROXY) { const x = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (x) return x; }
  return req.socket.remoteAddress || 'unknown';
}
function rateLimited(ip) {
  const now = Date.now();
  const a = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW);
  if (a.length >= RATE_MAX) { hits.set(ip, a); return true; }
  a.push(now); hits.set(ip, a);
  return false;
}

function json(req, res, status, obj, extra = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { ...secHeaders(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body), ...extra });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    let tooBig = false;
    req.on('data', (c) => {
      if (tooBig) return; // остаток тела просто отбрасываем, ответ 413 уйдёт сразу
      size += c.length;
      if (size > MAX_BODY) { tooBig = true; chunks.length = 0; reject(Object.assign(new Error('too large'), { status: 413 })); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const oneLine = (v, max) => clean(v, max).replace(/\s+/g, ' ');

function validateContact(b, { needPhone, needMessage }) {
  const errors = {};
  const name = oneLine(b.name, 100), email = oneLine(b.email, 254), phone = oneLine(b.phone, 30);
  const org = oneLine(b.org, 150), comment = clean(needMessage ? b.message : b.comment, 2000);
  if (name.length < 2) errors.name = 'укажите имя';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'укажите корректный e-mail';
  const digits = phone.replace(/\D/g, '');
  if (needPhone && (digits.length < 10 || digits.length > 15 || !/^[\d\s()+\-]+$/.test(phone))) errors.phone = 'укажите телефон';
  if (b.consent !== true) errors.consent = 'нужно согласие на обработку данных';
  return { errors, v: { name, email, phone, org, comment } };
}

function validateItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) return { error: 'список позиций пуст или слишком длинный' };
  const merged = new Map();
  for (const it of items) {
    const id = it && typeof it.id === 'string' ? it.id : '';
    const qty = it && Number.isInteger(it.qty) ? it.qty : 0;
    if (!CATALOG.has(id) || qty < 1 || qty > 999) return { error: 'в списке есть неизвестная позиция или неверное количество' };
    merged.set(id, Math.min((merged.get(id) || 0) + qty, 999));
  }
  return { lines: [...merged].map(([id, qty]) => ({ id, qty, name: CATALOG.get(id).n })) };
}

function newId(prefix) {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefix}-${d}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function store(file, rec) {
  await fsp.mkdir(DATA, { recursive: true, mode: 0o700 });
  await fsp.appendFile(path.join(DATA, file), JSON.stringify(rec) + '\n', { mode: 0o600 });
}

// уведомления менеджеру: SMTP (nodemailer, если установлен), Telegram, webhook. Сбой уведомления не отменяет заявку.
async function notify(subject, text, replyTo) {
  const jobs = [];
  if (env.SMTP_URL && env.MAIL_TO) {
    jobs.push((async () => {
      let nodemailer;
      try { nodemailer = require('nodemailer'); } catch { throw new Error('SMTP_URL задан, но пакет nodemailer не установлен (npm i nodemailer)'); }
      await nodemailer.createTransport(env.SMTP_URL).sendMail({ from: env.MAIL_FROM || env.MAIL_TO, to: env.MAIL_TO, replyTo, subject, text });
    })());
  }
  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
    jobs.push(fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: `${subject}\n\n${text}`.slice(0, 4000) }),
      signal: AbortSignal.timeout(8000),
    }).then((r) => { if (!r.ok) throw new Error('Telegram: ' + r.status); }));
  }
  if (env.WEBHOOK_URL) {
    jobs.push(fetch(env.WEBHOOK_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: `${subject}\n\n${text}` }), signal: AbortSignal.timeout(8000),
    }).then((r) => { if (!r.ok) throw new Error('Webhook: ' + r.status); }));
  }
  const res = await Promise.allSettled(jobs);
  res.forEach((r) => { if (r.status === 'rejected') log('notify_failed', { error: String(r.reason && r.reason.message || r.reason) }); });
  return res.length;
}

function log(event, extra = {}) { console.log(JSON.stringify({ t: new Date().toISOString(), event, ...extra })); }

async function handleApi(req, res, url) {
  const route = url.pathname;
  if (route === '/api/health') { if (req.method !== 'GET') return json(req, res, 405, { ok: false }, { Allow: 'GET' }); return json(req, res, 200, { ok: true, products: CATALOG.size }); }
  if (route !== '/api/order' && route !== '/api/contact') return json(req, res, 404, { ok: false, error: 'not found' });
  if (req.method !== 'POST') return json(req, res, 405, { ok: false, error: 'method not allowed' }, { Allow: 'POST' });

  // запросы только с нашего сайта
  const origin = req.headers.origin;
  if (origin) {
    let host = ''; try { host = new URL(origin).host; } catch { /* неверный Origin */ }
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (host !== req.headers.host && !allowed.includes(origin)) return json(req, res, 403, { ok: false, error: 'forbidden origin' });
  }
  if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return json(req, res, 415, { ok: false, error: 'expected application/json' });

  let b;
  try { b = JSON.parse(await readBody(req)); } catch (e) {
    if (e.status === 413) { res.on('finish', () => req.destroy()); return json(req, res, 413, { ok: false, error: 'payload too large' }, { Connection: 'close' }); }
    return json(req, res, 400, { ok: false, error: 'invalid json' });
  }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return json(req, res, 400, { ok: false, error: 'invalid json' });

  if (b.website) return json(req, res, 200, { ok: true, id: '0' }); // ловушка для ботов: молча «принимаем»
  if (rateLimited(clientIp(req))) return json(req, res, 429, { ok: false, error: 'too many requests' }, { 'Retry-After': String(Math.ceil(RATE_WINDOW / 1000)) });

  const isOrder = route === '/api/order';
  const { errors, v } = validateContact(b, { needPhone: isOrder, needMessage: !isOrder });
  let lines = [];
  if (isOrder) {
    const r = validateItems(b.items);
    if (r.error) errors.items = r.error; else lines = r.lines;
  }
  if (Object.keys(errors).length) return json(req, res, 400, { ok: false, errors });

  const id = newId(isOrder ? 'KH' : 'MSG');
  const rec = { id, ts: new Date().toISOString(), ...v, ...(isOrder ? { items: lines } : {}) };
  try { await store(isOrder ? 'orders.jsonl' : 'messages.jsonl', rec); } catch (e) {
    log('store_failed', { id, error: e.message });
    return json(req, res, 500, { ok: false, error: 'storage error' });
  }
  const text = [
    `Имя: ${v.name}`, v.phone && `Телефон: ${v.phone}`, `E-mail: ${v.email}`, v.org && `Организация: ${v.org}`,
    isOrder && `\nПозиции:\n${lines.map((l) => `• ${l.name} (№ ${l.id}) — ${l.qty} шт.`).join('\n')}`,
    v.comment && `\n${isOrder ? 'Комментарий' : 'Сообщение'}:\n${v.comment}`,
  ].filter(Boolean).join('\n');
  notify(isOrder ? `Новая заявка ${id}` : `Сообщение с сайта ${id}`, text, v.email).then((n) => log('accepted', { id, notified: n }));
  json(req, res, 200, { ok: true, id });
}

// ---------- сервер ----------
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return await serveStatic(req, res, url);
  } catch (e) {
    log('error', { error: e.message });
    if (!res.headersSent) json(req, res, 500, { ok: false, error: 'internal error' }); else res.end();
  }
});
server.requestTimeout = 20000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;

if (require.main === module) {
  server.listen(PORT, HOST, () => log('listening', { host: HOST, port: PORT, public: PUBLIC, products: CATALOG.size }));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
}
module.exports = { server, validateItems };
