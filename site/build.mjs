// Builds the static site into dist/. No dependencies: `node build.mjs`.
// SITE_URL (or Netlify's URL) sets the public address used in canonical links and the sitemap.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkConfig, esc, fill, frenchSpaces, savings } from './src/lib.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, 'dist');
const read = (p) => readFileSync(join(root, p));
const json = (p) => JSON.parse(read(p));

const config = checkConfig(json('content/config.json'));
const langs = ['fr', 'ar', 'en'];
const text = Object.fromEntries(langs.map((l) => [l, json(`content/${l}.json`)]));
text.fr = frenchSpaces(text.fr);
const langNames = { fr: 'Français', ar: 'العربية', en: 'English' };
const siteUrl = new URL(process.env.SITE_URL || process.env.URL || 'http://localhost:4300').origin;

// Real image sizes, so that nothing moves while the page loads.
const sizes = {
  'dash-full': [1300, 944], req: [1300, 576], rem: [1300, 781], bill: [1300, 854], plan: [1300, 1426], perm: [1300, 483],
  mbook: [560, 1149], arbook: [560, 1149], arhome: [560, 1149],
  'home-teal': [1100, 710], 'home-blue': [1100, 710], 'home-violet': [1100, 710], 'home-rose': [1100, 710], 'home-green': [1100, 710],
};

// ---------- files with a fingerprint in their name, so they can be cached for a year ----------
rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'assets'), { recursive: true });
const assets = new Map();
function addAsset(name, body) {
  const hash = createHash('sha256').update(body).digest('hex').slice(0, 10);
  const out = name.replace(/(\.\w+)$/, `-${hash}$1`);
  writeFileSync(join(dist, 'assets', out), body);
  assets.set(name, `assets/${out}`);
}
for (const dir of ['img', 'video', 'fonts'])
  for (const f of readdirSync(join(root, 'assets', dir))) if (!f.endsWith('.txt')) addAsset(f, read(`assets/${dir}/${f}`));
cpSync(join(root, 'assets/fonts'), join(dist, 'assets/licenses'), { recursive: true, filter: (s) => !s.endsWith('.woff2') });
addAsset('site.css', read('src/site.css').toString().replace(/url\(([\w.-]+)\)/g, (_, f) => `url(${asset(f).replace('assets/', '')})`));
addAsset('site.js', read('src/site.js'));
function asset(name) {
  const path = assets.get(name);
  if (!path) throw new Error(`Missing asset: ${name}`);
  return path;
}

// ---------- pages ----------
const paths = {
  home: { fr: '', ar: 'ar/', en: 'en/' },
  privacy: { fr: 'confidentialite/', ar: 'ar/privacy/', en: 'en/privacy/' },
};
const external = 'target="_blank" rel="noopener noreferrer"';
const play = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
const figure = '<path d="M44 84Q96 92 150 72M112 86Q104 112 94 128M94 128 66 164M94 128Q124 132 136 162"/>';

function context(lang, kind) {
  const t = text[lang];
  const up = '../'.repeat(paths[kind][lang].split('/').length - 1);
  const url = (p) => esc(up + asset(p));
  const link = (k, l, hash = '') => esc((up + paths[k][l] || './') + hash);
  const img = (name, alt, { eager, cls = '' } = {}) => {
    const [w, h] = sizes[name];
    return `<img src="${url(`${name}.webp`)}" alt="${esc(alt)}" width="${w}" height="${h}"${cls ? ` class="${cls}"` : ''}${eager ? '' : ' loading="lazy"'} decoding="async">`;
  };
  const video = (name, w, h, label) => `<div class="video">
<video controls playsinline preload="none" width="${w}" height="${h}" poster="${url(`poster-${name}.webp`)}" aria-label="${esc(label)}"><source src="${url(`${name}.mp4`)}" type="video/mp4"></video>
<button type="button" class="play" aria-label="${esc(`${t.film.play} : ${label}`)}" hidden>${play}</button></div>`;
  return { lang, kind, t, up, url, link, img, video };
}

function page(c, { title, description, body, noindex = false }) {
  const { lang, kind, t, url, link } = c;
  const canonical = `${siteUrl}/${paths[kind][lang]}`;
  const nav = Object.entries(t.nav).filter(([k]) => k !== 'faq').map(([k, v]) => `<a href="${kind === 'home' ? `#${k}` : link('home', lang, `#${k}`)}">${esc(v)}</a>`).join('');
  const languages = langs.map((l) => `<a href="${link(kind, l)}" lang="${l}" hreflang="${l}"${l === lang ? ' aria-current="true"' : ''}>${langNames[l]}</a>`).join('');
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0f766e">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical)}">
${langs.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(`${siteUrl}/${paths[kind][l]}`)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${esc(`${siteUrl}/${paths[kind].fr}`)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(config.brand)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(`${siteUrl}/${asset('share.jpg')}`)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`}
<link rel="icon" href="${url('logo.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${url('touch-icon.png')}">
<link rel="preload" href="${url(lang === 'ar' ? 'readex-ar.woff2' : 'jakarta.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${url('site.css')}">
<script src="${url('site.js')}" defer></script>
</head>
<body>
<a class="skip" href="#main">${esc(t.skip)}</a>
<header>
<a class="brand" href="${link('home', lang)}" aria-label="${esc(config.brand)}"><img src="${url('logo.svg')}" alt="" width="36" height="36"><span>${esc(config.brand)}</span></a>
<nav class="wide" aria-label="${esc(t.menu)}">${nav}</nav>
<div class="langs" role="group" aria-label="${esc(t.language)}">${languages}</div>
<details class="menu"><summary>${esc(t.menu)}</summary><nav aria-label="${esc(t.menu)}">${nav}</nav></details>
</header>
<main id="main">
${body}
</main>
<footer>
<p><strong>${esc(config.brand)}</strong><br>${esc(t.footer.line)}</p>
<p>${contactLinks()}</p>
<p>${esc(t.footer.fiction)}<br><a href="${link('privacy', lang)}">${esc(t.footer.privacy)}</a></p>
</footer>
</body>
</html>
`;
}

const contactLinks = () =>
  `<a href="tel:${esc(config.phone)}" dir="ltr">${esc(config.phoneDisplay)}</a><br><a href="mailto:${esc(config.email)}" dir="ltr">${esc(config.email)}</a>`;
const points = (list) => `<dl class="points">${list.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;

function pricing(t) {
  const p = config.pricing;
  const s = t.pricing;
  if (!p.show) return `<section id="pricing" class="band pricing"><div class="in"><h2>${esc(s.hiddenTitle)}</h2><p class="lead">${esc(s.hidden)}</p><p><a class="btn" href="#contact">${esc(s.button)}</a></p></div></section>`;
  const plan = (name, price, per, extra = '') => `<div class="plan"><h3>${esc(name)}</h3><p class="price"><b>${price}</b> ${esc(s.currency)} <span>${esc(per)}</span></p>${extra}</div>`;
  return `<section id="pricing" class="band pricing"><div class="in">
<h2>${esc(s.title)}</h2><p class="lead">${esc(s.text)}</p>
<div class="plans">
${plan(s.month, p.monthly, s.perMonth)}
${plan(s.year, p.yearly, s.perYear, savings(p) > 0 ? `<p class="saving">${esc(fill(s.saving, { amount: savings(p) }))}</p>` : '')}
<div class="included"><h3>${esc(s.includedTitle)}</h3><ul>${s.included.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>
</div>
<div class="setup"><div><h3>${esc(s.setupTitle)}</h3><p>${esc(fill(s.setup, { amount: p.setup }))}</p><p class="small">${esc(s.extra)}</p></div>
<div class="offer">${p.launchOffer ? `<p>${esc(fill(s.offer, { n: p.launchClinics }))}</p>` : ''}<a class="btn" href="#contact">${esc(s.button)}</a></div></div>
</div></section>`;
}

function home(lang) {
  const c = context(lang, 'home');
  const { t, img, video } = c;
  const ar = lang === 'ar';
  const colors = Object.entries(t.site.colors);
  const body = `<section class="hero"><div class="in">
<div class="say"><h1>${esc(t.hero.title)}</h1><p class="lead">${esc(t.hero.text)}</p>
<p class="actions"><a class="btn" href="${esc(config.demoUrl)}" ${external}>${esc(t.hero.demo)}</a><a class="btn ghost" href="#contact">${esc(t.hero.contact)}</a></p></div>
<div class="stage">
<svg class="mover" viewBox="30 22 130 150" aria-hidden="true"><circle cx="122" cy="46" r="17"/>${figure}</svg>
<div class="window">${img('dash-full', t.hero.altDesktop, { eager: true })}</div>
<div class="phone">${img(ar ? 'arbook' : 'mbook', t.hero.altPhone, { eager: true })}</div>
</div></div></section>

<section class="film"><div class="in"><div><h2>${esc(t.film.title)}</h2><p class="lead">${esc(t.film.text)}</p>${t.videoNote ? `<p class="small">${esc(t.videoNote)}</p>` : ''}</div>
${video('pub', 1280, 720, t.film.label)}</div></section>

<div id="features">
${t.features.map((f) => `<section class="feature ${esc(f.id)}"><div class="in">
${video(f.id, 720, 1280, f.video)}
<div class="say"><h2>${esc(f.title)}</h2><p class="lead">${esc(f.text)}</p><ul>${f.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
<div class="shot ${esc(f.img)}">${img(f.img, f.alt)}</div></div>
</div></section>`).join('\n')}
</div>

<section id="site" class="band"><div class="in">
<h2>${esc(t.site.title)}</h2><p class="lead">${esc(t.site.text)}</p>
<div class="showcase">
<fieldset class="swatches"><legend>${esc(t.site.pick)}</legend>
${colors.map(([k, v], i) => `<input type="radio" name="color" id="c-${k}" value="${k}"${i ? '' : ' checked'}><label for="c-${k}" class="${k}">${esc(v)}</label>`).join('\n')}
<div class="window sites">${colors.map(([k, v]) => img(`home-${k}`, `${t.site.alt} : ${v}`, { cls: k })).join('')}</div>
</fieldset>
<div class="phone">${img('arhome', t.site.altArabic)}</div>
</div>
${points(t.site.points)}
</div></section>

<section class="band trust"><div class="in">
<div><h2>${esc(t.trust.title)}</h2><p class="lead">${esc(t.trust.text)}</p><div class="shot perm">${img('perm', t.trust.alt)}</div></div>
${points(t.trust.points)}
</div></section>

<section id="demo" class="band demo"><div class="in">
<div><h2>${esc(t.demo.title)}</h2><p class="lead">${esc(t.demo.text)}</p>
<ul class="roles">${t.demo.roles.map(([a, b]) => `<li><strong>${esc(a)}</strong> ${esc(b)}</li>`).join('')}</ul></div>
<div class="go"><a class="btn big" href="${esc(config.demoUrl)}" ${external}>${esc(t.demo.button)}</a><p class="small">${esc(t.demo.note)}</p></div>
</div></section>

${pricing(t)}

<section id="faq" class="band faq"><div class="in"><h2>${esc(t.faq.title)}</h2>
<div>${t.faq.items.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}</div>
</div></section>

<section id="contact" class="band contact"><div class="in">
<div><h2>${esc(t.contact.title)}</h2><p class="lead">${esc(t.contact.text)}</p>
<dl class="ways"><div><dt>${esc(t.contact.call)}</dt><dd><a href="tel:${esc(config.phone)}" dir="ltr">${esc(config.phoneDisplay)}</a></dd></div>
<div><dt>${esc(t.contact.email)}</dt><dd><a href="mailto:${esc(config.email)}" dir="ltr">${esc(config.email)}</a></dd></div>
${config.whatsapp ? `<div><dt>${esc(t.contact.whatsapp)}</dt><dd><a href="https://wa.me/${esc(config.whatsapp)}" ${external} dir="ltr">${esc(config.phoneDisplay)}</a></dd></div>` : ''}</dl></div>
<form id="contact-form" novalidate hidden data-whatsapp="${esc(config.whatsapp)}" data-email="${esc(config.email)}" data-greeting="${esc(t.contact.greeting)}" data-clinic="${esc(t.contact.clinicLine)}" data-default="${esc(t.contact.default)}" data-subject="${esc(t.contact.subject)}">
<label for="f-name">${esc(t.contact.name)}</label><input id="f-name" name="name" autocomplete="name" maxlength="80" required aria-describedby="f-error">
<p id="f-error" class="error" role="alert" hidden>${esc(t.contact.nameError)}</p>
<label for="f-clinic">${esc(t.contact.clinic)} <span>(${esc(t.contact.optional)})</span></label><input id="f-clinic" name="clinic" autocomplete="organization" maxlength="120">
<label for="f-message">${esc(t.contact.message)} <span>(${esc(t.contact.optional)})</span></label><textarea id="f-message" name="message" rows="4" maxlength="1000" placeholder="${esc(t.contact.default)}"></textarea>
<p class="actions">${config.whatsapp ? `<button class="btn" value="whatsapp">${esc(t.contact.sendWhatsapp)}</button>` : ''}<button class="btn ghost" value="email">${esc(t.contact.sendEmail)}</button></p>
<p class="small">${esc(t.contact.formNote)}</p>
</form></div></section>`;
  return page(c, { title: t.title, description: t.description, body });
}

function privacy(lang) {
  const c = context(lang, 'privacy');
  const p = c.t.privacy;
  const mail = `<a href="mailto:${esc(config.email)}" dir="ltr">${esc(config.email)}</a>`;
  const body = `<article class="band plain"><div class="in"><h1>${esc(p.title)}</h1>
${p.items.map(([h, b], i) => `<h2>${esc(h)}</h2><p>${esc(b)}${i === p.items.length - 1 ? ` ${mail}.` : ''}</p>`).join('\n')}
<p><a class="btn" href="${c.link('home', lang)}">${esc(c.t.footer.home)}</a></p></div></article>`;
  return page(c, { title: `${p.title} | ${config.brand}`, description: p.description, body });
}

function notFound() {
  // Served for any address, at any depth: its links have to start from the root.
  const c = context('fr', 'home');
  const body = `<article class="band plain"><div class="in">${langs.map((l) => `<div lang="${l}" dir="${l === 'ar' ? 'rtl' : 'ltr'}"><h${l === 'fr' ? 1 : 2}>${esc(text[l].notFound.title)}</h${l === 'fr' ? 1 : 2}><p>${esc(text[l].notFound.text)} <a href="/${paths.home[l]}">${esc(text[l].footer.home)}</a></p></div>`).join('')}</div></article>`;
  return page(c, { title: `404 | ${config.brand}`, description: text.fr.notFound.title, body, noindex: true })
    .replace(/(href|src|poster)="(assets\/|ar\/|en\/|confidentialite\/)/g, '$1="/$2').replace(/href="\.\/"/g, 'href="/"').replace(/href="#(?!main)/g, 'href="/#');
}

const write = (path, body) => {
  mkdirSync(dirname(join(dist, path)), { recursive: true });
  writeFileSync(join(dist, path), body);
};
for (const l of langs) {
  write(`${paths.home[l]}index.html`, home(l));
  write(`${paths.privacy[l]}index.html`, privacy(l));
}
write('404.html', notFound());
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.values(paths).flatMap((p) => langs.map((l) => `<url><loc>${esc(`${siteUrl}/${p[l]}`)}</loc>${langs.map((a) => `<xhtml:link rel="alternate" hreflang="${a}" href="${esc(`${siteUrl}/${p[a]}`)}"/>`).join('')}</url>`)).join('\n')}
</urlset>
`);
console.log(`Built ${langs.length * 2 + 1} pages for ${siteUrl}`);
