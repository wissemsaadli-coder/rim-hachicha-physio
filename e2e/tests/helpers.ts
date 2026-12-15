import AxeBuilder from '@axe-core/playwright';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** Signs in through the login form. */
export async function login(page: Page, identifier: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail ou numéro de téléphone').fill(identifier);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

/** Completes the forced password change shown after a first sign-in. */
export async function changePassword(page: Page, current: string, next: string) {
  await expect(page).toHaveURL(/\/change-password/);
  await expect(page.getByText('Pour votre sécurité, veuillez choisir un nouveau mot de passe')).toBeVisible();
  await page.getByLabel('Mot de passe actuel', { exact: true }).fill(current);
  await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(next);
  await page.getByLabel('Confirmer le nouveau mot de passe', { exact: true }).fill(next);
  await page.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(page).toHaveURL(/\/app$/);
}

/**
 * JSON call to the API with the browser's cookies. Writes carry the header the
 * CSRF guard expects, like the real client does.
 */
export async function api<T>(request: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'PATCH', path: string, data?: unknown): Promise<T> {
  const res = await request.fetch(`/api${path}`, {
    method,
    data,
    headers: method === 'GET' ? {} : { 'X-Requested-With': 'XMLHttpRequest' },
  });
  expect(res.ok(), `${method} ${path} → ${res.status()} ${await res.text()}`).toBeTruthy();
  return (res.status() === 204 ? undefined : await res.json()) as T;
}

/** Fails on serious or critical WCAG 2.1 A/AA issues found by axe. */
export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    blocking.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`),
  ).toEqual([]);
}
