import { expect, test } from '@playwright/test';
import { expectAccessible } from './helpers';

test.describe('public website', () => {
  test('a visitor finds a condition page and reads it in Arabic', async ({ page, isMobile }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    // Starter services come from the API.
    await expect(page.getByRole('heading', { name: 'Kinésithérapie du sport' })).toBeVisible();
    await expectAccessible(page);

    if (isMobile) await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
    await page.getByRole('navigation', { name: 'Navigation principale' }).filter({ visible: true }).getByRole('link', { name: 'Pathologies' }).click();
    await expect(page).toHaveURL(/\/conditions$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Pathologies prises en charge' })).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('link', { name: /Ligament croisé antérieur/ }).first().click();
    await expect(page).toHaveURL(/\/conditions\/ligament-croise-anterieur$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Ligament croisé antérieur (LCA)' })).toBeVisible();
    await expect(page.getByText('ne remplacent pas l’avis de votre médecin')).toBeVisible();
    await expect(page).toHaveTitle(/Ligament croisé antérieur/);
    await expectAccessible(page);

    if (isMobile) await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
    await page.getByRole('combobox', { name: 'Langue' }).filter({ visible: true }).selectOption('ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.getByRole('heading', { level: 1, name: 'الرباط الصليبي الأمامي' })).toBeVisible();
    await expectAccessible(page);
  });

  test('unknown pages show the not found screen', async ({ page }) => {
    await page.goto('/conditions/does-not-exist');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Ligament croisé antérieur (LCA)' })).toHaveCount(0);
  });

  test('the login page is accessible', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
    await expectAccessible(page);
  });
});
