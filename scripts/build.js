#!/usr/bin/env node
/**
 * Сборка сайта «Киото Хобби».
 *   src/pages/*.html      — содержимое страниц (в первой строке: <!--META {...}-->)
 *   src/partials/*.html   — шапка, подвал, слои каталога
 *   src/templates/        — шаблон страницы модели
 *   src/site.json         — контакты и адрес сайта (меняются в одном месте)
 *   public/products.js    — каталог (единственный источник данных)
 * Результат: public/*.html, public/p/<артикул>.html, sitemap.xml, robots.txt, site.webmanifest.
 * Запуск: npm run build   (SITE_URL=https://example.ru npm run build — для другого домена)
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'public');

const site = JSON.parse(fs.readFileSync(path.join(SRC, 'site.json'), 'utf8'));
if (process.env.SITE_URL) site.url = process.env.SITE_URL;
site.url = site.url.replace(/\/+$/, '');
// BASE_PATH — подпапка, если сайт лежит не в корне домена (GitHub Pages: /имя-репозитория). API_URL="" — режим без сервера.
const basePath = (process.env.BASE_PATH !== undefined ? process.env.BASE_PATH : site.basePath || '').replace(/\/+$/, '');
site.api = process.env.API_URL !== undefined ? process.env.API_URL : site.api;
site.year = new Date().getFullYear();

// ---------- каталог ----------
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(OUT, 'products.js'), 'utf8'), sandbox);
const { CATS, SHORT, P, PILL } = sandbox.KH_DATA;
const ids = new Set();
for (const p of P) {
  if (!/^\d{5}$/.test(p.id)) throw new Error('Некорректный артикул: ' + p.id);
  if (ids.has(p.id)) throw new Error('Повторяющийся артикул: ' + p.id);
  if (!CATS[p.c]) throw new Error('Неизвестная категория у ' + p.id);
  ids.add(p.id);
}

// ---------- утилиты ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const read = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');
const imgUrl = (id) => `https://d7z22c0gz59ng.cloudfront.net/cms/img/usr/item/${id[0]}/${id}/${id}_1.jpg`;
const tamiyaUrl = (id) => `https://www.tamiya.com/english/products/${id}/index.html`;

function fill(tpl, vars) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => {
    if (!(k in vars)) throw new Error('Неизвестная переменная ' + m);
    return vars[k];
  });
}

// версии статических файлов: style.css?v=abc123 — после деплоя кэш обновляется сам
const hash = {};
for (const f of ['style.css', 'noscript.css', 'products.js', 'app.js', 'home.js', 'catalog.js', 'contacts.js']) {
  hash[f] = crypto.createHash('md5').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 8);
}
const asset = (root, f) => `${root}${f}?v=${hash[f]}`;

const NAV = [
  ['index', 'Главная'],
  ['catalog', 'Ассортимент'],
  ['about', 'О компании'],
  ['clients', 'Клиенты'],
  ['contacts', 'Контакты'],
];
const navHtml = (root, active) =>
  NAV.map(([k, t]) => `<a href="${root}${k}.html"${k === active ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('');

// ---------- общий каркас страницы ----------
function layout({ root, file, title, description, active, scripts = [], layers = '', robots = '', jsonld = [], content, canonical }) {
  const url = canonical || `${site.url}/${file === 'index.html' ? '' : file}`;
  const vars = { ...site, root, nav: navHtml(root, active) };
  const header = fill(read('partials', 'header.html'), vars);
  const footer = fill(read('partials', 'footer.html'), vars);
  const ld = jsonld.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('');
  const allScripts = ['products.js', 'app.js', ...scripts].map((s) => `<script defer src="${asset(root, s)}"></script>`).join('');
  return `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#14181d"><meta name="kh-api" content="${esc(site.api)}">
${robots}<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(site.brand)}"><meta property="og:locale" content="ru_RU">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${site.url}/img/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}img/mark.png" type="image/png"><link rel="apple-touch-icon" href="${root}img/apple-touch-icon.png"><link rel="manifest" href="${root}site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="preconnect" href="https://d7z22c0gz59ng.cloudfront.net" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;700;800;900&amp;display=swap" rel="stylesheet">
<link rel="stylesheet" href="${asset(root, 'style.css')}">
<noscript><link rel="stylesheet" href="${asset(root, 'noscript.css')}"></noscript>
${allScripts}${ld}
</head><body>
${header}
<main id="main" tabindex="-1">
${content}
</main>
${footer}
${layers}
</body></html>
`;
}

// ---------- обычные страницы ----------
const counts = { count: String(P.length) };
const outPages = [];

for (const f of fs.readdirSync(path.join(SRC, 'pages')).filter((x) => x.endsWith('.html')).sort()) {
  const raw = read('pages', f);
  const m = raw.match(/^<!--META (\{[\s\S]*?\})-->\n?/);
  if (!m) throw new Error(f + ': нет блока META в первой строке');
  const meta = JSON.parse(m[1]);
  const root = meta.root === '/' ? basePath + '/' : meta.root || '';
  const vars = { ...site, ...counts, root };
  const content = fill(raw.slice(m[0].length), vars);
  const layers = meta.layers ? fill(read('partials', `layers-${meta.layers}.html`), vars) : '';
  const jsonld = [];
  if (f === 'index.html') {
    jsonld.push({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: site.brand,
      legalName: site.company,
      url: site.url + '/',
      logo: site.url + '/img/icon-512.png',
      email: site.email,
      telephone: site.phone,
      address: { '@type': 'PostalAddress', streetAddress: site.address },
    });
  }
  const html = layout({
    root,
    file: f,
    title: fill(meta.title, vars),
    description: fill(meta.description, vars),
    active: meta.nav || '',
    scripts: meta.scripts || [],
    layers,
    robots: meta.noindex ? '<meta name="robots" content="noindex,follow">\n' : '',
    jsonld,
    content,
  });
  fs.writeFileSync(path.join(OUT, f), html);
  if (!meta.noindex) outPages.push({ loc: f === 'index.html' ? '/' : '/' + f, prio: f === 'index.html' ? '1.0' : '0.7' });
}

// ---------- страницы моделей ----------
const pdir = path.join(OUT, 'p');
fs.rmSync(pdir, { recursive: true, force: true });
fs.mkdirSync(pdir, { recursive: true });
const tplProduct = read('templates', 'product.html');

P.forEach((p) => {
  const same = P.filter((x) => x.c === p.c);
  const i = same.findIndex((x) => x.id === p.id);
  const related = [];
  for (let k = 1; related.length < Math.min(4, same.length - 1); k++) related.push(same[(i + k) % same.length]);
  const relHtml = related
    .map(
      (r) =>
        `<a class="card prod" href="${r.id}.html"><div class="im"><span class="pill">${esc(PILL(r))}</span><img loading="lazy" data-id="${r.id}" src="${imgUrl(r.id)}" alt="${esc(r.n)}"></div><div class="bd"><h3>${esc(r.n)}</h3><div class="meta">${esc(SHORT[r.c])} · № ${r.id}</div></div></a>`
    )
    .join('');
  const specs =
    `<div><dt>Артикул Tamiya</dt><dd>${p.id}</dd></div>` +
    (p.s !== '—' ? `<div><dt>Масштаб</dt><dd>${esc(p.s)}</dd></div>` : '') +
    `<div><dt>Раздел</dt><dd>${esc(CATS[p.c])}</dd></div><div><dt>Производитель</dt><dd>Tamiya (Япония)</dd></div>`;
  const root = '../';
  const content = fill(tplProduct, {
    ...site, root, cat: p.c, catName: esc(CATS[p.c]), name: esc(p.n), id: p.id,
    imgSrc: imgUrl(p.id), tamiya: tamiyaUrl(p.id), specs, related: relHtml,
  });
  const url = `${site.url}/p/${p.id}.html`;
  const desc = `${p.n}${p.s !== '—' ? ' (' + p.s + ')' : ''}, артикул Tamiya ${p.id}. ${CATS[p.c]} в каталоге «${site.brand}»: добавьте в заявку онлайн.`;
  const html = layout({
    root,
    file: `p/${p.id}.html`,
    canonical: url,
    title: `${p.n} — ${CATS[p.c]} — ${site.brand}`,
    description: desc,
    active: 'catalog',
    jsonld: [
      {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: p.n,
        sku: p.id,
        category: CATS[p.c],
        brand: { '@type': 'Brand', name: 'Tamiya' },
        image: imgUrl(p.id),
        url,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          [site.brand, site.url + '/'],
          ['Ассортимент', site.url + '/catalog.html'],
          [CATS[p.c], `${site.url}/catalog.html?c=${p.c}`],
          [p.n, url],
        ].map(([name, item], n) => ({ '@type': 'ListItem', position: n + 1, name, item })),
      },
    ],
    content,
  });
  fs.writeFileSync(path.join(pdir, p.id + '.html'), html);
  outPages.push({ loc: `/p/${p.id}.html`, prio: '0.5' });
});

// ---------- sitemap, robots, manifest ----------
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(
  path.join(OUT, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    outPages.map((u) => `<url><loc>${site.url}${u.loc}</loc><lastmod>${today}</lastmod><priority>${u.prio}</priority></url>`).join('\n') +
    `\n</urlset>\n`
);
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site.url}/sitemap.xml\n`);
fs.writeFileSync(
  path.join(OUT, 'site.webmanifest'),
  JSON.stringify(
    {
      name: site.brand, short_name: site.brand, lang: 'ru', start_url: basePath + '/index.html', display: 'browser',
      theme_color: '#14181d', background_color: '#f7f5f1',
      icons: [
        { src: basePath + '/img/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: basePath + '/img/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    },
    null,
    2
  ) + '\n'
);

console.log(`Готово: ${outPages.length - P.length} страниц + ${P.length} страниц моделей, адрес ${site.url}, API: ${site.api || 'нет (режим без сервера)'}`);
