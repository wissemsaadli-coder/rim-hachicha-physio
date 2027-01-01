import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../content/config.json', import.meta.url)));
const homes = { fr: '/', ar: '/ar/', en: '/en/' };
const pages = [...Object.values(homes), '/confidentialite/', '/ar/privacy/', '/en/privacy/'];

/** Anything the browser refuses or fails to load ends up here. */
function watch(page) {
  const problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  return problems;
}
/** Captures the address the contact form opens, without leaving the page. */
const captureLink = (page) => page.addInitScript(() => {
  HTMLAnchorElement.prototype.click = function () { window.opened = { href: this.href, target: this.target, rel: this.rel }; };
});

for (const path of pages)
  for (const width of [360, 1280])
    test(`${path} at ${width}px: no errors, no sideways scroll, accessible`, async ({ page }) => {
      const problems = watch(page);
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.locator('h1')).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // Opens the answers so that their text is checked too.
      await page.evaluate(() => document.querySelectorAll('.faq details').forEach((d) => { d.open = true; }));
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
      expect(problems).toEqual([]);
    });

test('every internal link, image and video exists', async ({ page, request }) => {
  const found = new Set();
  for (const path of [...pages, '/nowhere/at/all']) {
    await page.goto(path);
    for (const u of await page.evaluate(() => [...document.querySelectorAll('[href],[src],[poster]')].flatMap((e) => [e.href, e.src, e.poster]).filter(Boolean).concat([...document.querySelectorAll('meta[property="og:image"]')].map((m) => location.origin + new URL(m.content).pathname)))) found.add(u);
    const dead = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].map((a) => a.hash).filter((h) => !document.querySelector(h)));
    expect(dead).toEqual([]);
  }
  const local = [...new Set([...found].filter((u) => u.startsWith('http://localhost') && !u.includes('/nowhere/')).map((u) => u.split('#')[0]))];
  expect(local.length).toBeGreaterThan(30);
  for (const u of local) expect((await request.head(u)).status(), u).toBe(200);
  const outside = [...found].filter((u) => /^https?:/.test(u) && !u.startsWith('http://localhost') && !u.startsWith('https://site.test'));
  expect(new Set(outside)).toEqual(new Set([config.demoUrl, `https://wa.me/${config.whatsapp}`]));
});

test('unknown addresses answer 404 with a way home', async ({ page }) => {
  expect((await page.goto('/a/b/c')).status()).toBe(404);
  await page.getByRole('link', { name: 'Retour à l’accueil' }).click();
  await expect(page).toHaveURL('/');
});

test('prices come from the settings file', async ({ page }) => {
  await page.goto('/');
  const p = config.pricing;
  await expect(page.locator('.price b')).toHaveText([String(p.monthly), String(p.yearly)]);
  await expect(page.locator('.saving')).toContainText(String(p.monthly * 12 - p.yearly));
  await expect(page.locator('.setup')).toContainText(`${p.setup} DT`);
});

test('a video starts on click and only one plays at a time', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  const [a, b] = [page.locator('.video').nth(0), page.locator('.video').nth(1)];
  const playing = (v) => v.locator('video').evaluate((e) => !e.paused);
  await a.locator('.play').click();
  await expect.poll(() => playing(a)).toBe(true);
  await b.locator('.play').click();
  await expect.poll(() => playing(b)).toBe(true);
  expect(await playing(a)).toBe(false);
  expect(problems).toEqual([]);
});

test('videos are not downloaded before someone plays them', async ({ page }) => {
  const videos = [];
  page.on('request', (r) => r.url().endsWith('.mp4') && videos.push(r.url()));
  await page.goto('/');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForLoadState('networkidle');
  expect(videos).toEqual([]);
});

test('the colour choice changes the website shown', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Violet', { exact: true }).click();
  await expect(page.locator('.sites img.violet')).toBeVisible();
  await expect(page.locator('.sites img:visible')).toHaveCount(1);
});

test('phone menu opens, closes on choice and on Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/ar/');
  const menu = page.locator('.menu');
  await menu.locator('summary').click();
  await expect(menu.locator('nav')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(menu.locator('nav')).toBeHidden();
  await menu.locator('summary').click();
  await menu.locator('a[href="#pricing"]').click();
  await expect(menu.locator('nav')).toBeHidden();
  await expect(page.locator('#pricing h2')).toBeInViewport();
});

test('contact form: a name is needed, then the message is ready in WhatsApp or email', async ({ page }) => {
  await captureLink(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Écrire sur WhatsApp' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Votre nom')).toBeFocused();
  expect(await page.evaluate(() => window.opened)).toBeUndefined();

  await page.getByLabel('Votre nom').fill('Hela');
  await page.getByLabel('Cabinet et ville').fill('Cabinet Karoui, La Marsa');
  await page.getByRole('button', { name: 'Écrire sur WhatsApp' }).click();
  const wa = await page.evaluate(() => window.opened);
  const url = new URL(wa.href);
  expect(url.origin + url.pathname).toBe(`https://wa.me/${config.whatsapp}`);
  expect(url.searchParams.get('text')).toContain('Cabinet Karoui, La Marsa');
  expect(wa.rel).toContain('noopener');

  await page.getByRole('button', { name: 'Écrire par e-mail' }).click();
  expect((await page.evaluate(() => window.opened)).href).toMatch(new RegExp(`^mailto:${config.email}\\?subject=`));
});
