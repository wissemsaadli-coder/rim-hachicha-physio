import { expect, test } from '@playwright/test';
import { ADMIN } from '../env';
import { api, expectAccessible } from './helpers';

/** Runs after clinic-flow, which sets the admin's password and opens the 9:00 slots. */
test('a visitor finds the clinic, creates an account and requests an appointment', async ({ page, playwright, baseURL }) => {
  const admin = await playwright.request.newContext({ baseURL });
  await api(admin, 'POST', '/auth/login', { identifier: ADMIN.email, password: ADMIN.password });
  await api(admin, 'PUT', '/settings/identity', { clinicName: 'Kiné du Lac', clinicPhone: '+216 71 000 000', brandColor: 'violet' });

  await page.goto('/');
  await expect(page).toHaveTitle('Kiné du Lac · Kinésithérapie');
  await expect(page.locator('html')).toHaveAttribute('data-brand', 'violet');
  await expectAccessible(page);

  await page.getByRole('link', { name: 'Réserver une séance' }).first().click();
  await expect(page).toHaveURL(/\/register$/);
  await expectAccessible(page);
  await page.getByLabel('Prénom').fill('Nadia');
  await page.getByLabel('Nom', { exact: true }).fill('Sassi');
  await page.getByLabel('Téléphone').fill('+216 20 111 222');
  await page.getByLabel('Mot de passe', { exact: true }).fill('Nadia-Pass-2026');
  await page.getByRole('button', { name: 'Créer un compte' }).click();

  await expect(page).toHaveURL(/\/app\/book$/);
  await page.getByRole('button', { name: 'Semaine suivante' }).click();
  await page.getByRole('button', { name: /09:00\W+\d places?/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Envoyer la demande' }).click();
  await expect(page.getByText(/a été envoyée/)).toBeVisible();

  const patients = await api<{ items: { firstName: string; selfRegistered?: boolean }[] }>(admin, 'GET', '/users?role=client&search=Nadia');
  expect(patients.items).toMatchObject([{ firstName: 'Nadia', selfRegistered: true }]);

  // Closing sign-up sends visitors to the login page instead.
  await api(admin, 'PUT', '/settings/identity', { allowSignup: false });
  await page.context().clearCookies();
  await page.goto('/register');
  await expect(page).toHaveURL(/\/login$/);
  await admin.dispose();
});
