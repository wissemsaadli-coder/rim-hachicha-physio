import { expect, test } from '@playwright/test';
import { ADMIN } from '../env';
import { api, changePassword, expectAccessible, login } from './helpers';

const PATIENT = { firstName: 'Amine', lastName: 'Ben Salah', email: 'amine.e2e@example.com', password: 'Amine-Pass-2026' };
const SUMMARY = 'Renforcement du quadriceps, marche sans béquilles.';

/**
 * The whole path a patient takes through the clinic: account created by the
 * clinic, booking request, approval, session notes, bill and payment. Each
 * side uses its own browser context, as two different people would.
 */
test('from a booking request to a paid bill', async ({ browser }) => {
  // One story across two browsers and a dozen screens: it needs more than the default minute on CI runners.
  test.setTimeout(180_000);
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  const patientContext = await browser.newContext();
  const patient = await patientContext.newPage();
  let patientId = '';
  let tempPassword = '';

  await test.step('the physio signs in for the first time and must choose a new password', async () => {
    await login(admin, ADMIN.email, ADMIN.initialPassword);
    await changePassword(admin, ADMIN.initialPassword, ADMIN.password);
    await expectAccessible(admin);
  });

  await test.step('the clinic opens daily 9:00 slots, sets its price and creates the patient', async () => {
    await api(admin.request, 'POST', '/schedule/rules', { weekdays: [1, 2, 3, 4, 5, 6, 7], startTime: '09:00', label: 'E2E' });
    await api(admin.request, 'PUT', '/settings/clinic', { defaultSessionPrice: 35_000 });
    const created = await api<{ user: { id: string }; temporaryPassword: string }>(admin.request, 'POST', '/users', {
      role: 'client',
      firstName: PATIENT.firstName,
      lastName: PATIENT.lastName,
      email: PATIENT.email,
    });
    patientId = created.user.id;
    tempPassword = created.temporaryPassword;
    expect(tempPassword).toBeTruthy();
  });

  await test.step('the patient signs in, changes the temporary password and requests a slot', async () => {
    await login(patient, PATIENT.email, tempPassword);
    await changePassword(patient, tempPassword, PATIENT.password);
    // The physio keeps the agenda open: the request must appear there without reloading.
    await admin.goto('/app/agenda');
    await expect(admin.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible();
    await patient.goto('/app/book');
    await expect(patient.getByRole('heading', { level: 1 })).toBeVisible();
    // Next week, so every slot is in the future whatever time the test runs.
    await patient.getByRole('button', { name: 'Semaine suivante' }).click();
    const slot = patient.getByRole('button', { name: /09:00\W+3 places/ }).first();
    await slot.click();
    await patient.getByRole('dialog').getByRole('button', { name: 'Envoyer la demande' }).click();
    await expect(patient.getByText(/a été envoyée/)).toBeVisible();
    // The slot now shows as the patient's own pending request.
    await expect(patient.getByRole('button', { name: /09:00\W+En attente/ })).toBeVisible();
    await expectAccessible(patient);
  });

  await test.step('the request reaches the physio live, with a pop-up', async () => {
    await expect(admin.getByRole('status').getByText(`${PATIENT.firstName} ${PATIENT.lastName} a demandé un rendez-vous`, { exact: false })).toBeVisible();
    await expect(admin.getByRole('button', { name: 'Notifications (1 non lue)' }).first()).toBeAttached();
  });

  await test.step('the physio accepts the request and the patient sees it confirmed live', async () => {
    await patient.goto('/app/appointments');
    await expect(patient.getByText('En attente').first()).toBeVisible();
    const request = admin.getByRole('listitem').filter({ hasText: `${PATIENT.firstName} ${PATIENT.lastName}` });
    await expect(request).toBeVisible();
    await request.getByRole('button', { name: 'Accepter' }).click();
    await expect(request).toHaveCount(0);
    await expect(patient.getByText('Confirmé').first()).toBeVisible();
    await expect(patient.getByRole('status').getByText(/est confirmé/)).toBeVisible();
  });

  await test.step('the physio records today’s session in the patient file', async () => {
    await admin.goto(`/app/clients/${patientId}`);
    await expect(admin.getByRole('heading', { name: `${PATIENT.firstName} ${PATIENT.lastName}` })).toBeVisible();
    await admin.getByRole('tab', { name: 'Séances' }).click();
    await admin.getByRole('button', { name: 'Enregistrer une séance' }).click();
    const dialog = admin.getByRole('dialog');
    await dialog.getByLabel('Déroulement de la séance').fill(SUMMARY);
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(dialog).toBeHidden();
    await expect(admin.getByText(SUMMARY)).toBeVisible();
  });

  await test.step('the physio bills the session and records the payment', async () => {
    await admin.getByRole('tab', { name: 'Facturation' }).click();
    await admin.getByRole('button', { name: 'Nouvelle facture' }).click();
    const dialog = admin.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Ajouter la séance' }).click();
    await dialog.getByRole('button', { name: 'Émettre la facture' }).click();
    await expect(admin).toHaveURL(/\/app\/billing\/[a-f0-9]{24}$/);
    await expect(admin.getByText('Non payée').first()).toBeVisible();
    await expect(admin.getByText(/35,000/).first()).toBeVisible();
    await expectAccessible(admin);

    await admin.getByRole('button', { name: 'Enregistrer un paiement' }).click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
    await expect(admin.getByText('Payée', { exact: true }).first()).toBeVisible();
  });

  await test.step('the patient follows the treatment and the paid bill', async () => {
    await patient.goto('/app/treatment');
    await expect(patient.getByText(SUMMARY)).toBeVisible();
    await expectAccessible(patient);

    await patient.goto('/app/bills');
    const bill = patient.getByRole('link', { name: new RegExp(`^${new Date().getFullYear()}-\\d{4}`) }).first();
    await expect(patient.getByText('Payée', { exact: true }).first()).toBeVisible();
    await bill.click();
    await expect(patient.getByText(/35,000/).first()).toBeVisible();
  });

  await test.step('the dashboard and the activity log reflect the day', async () => {
    await admin.goto('/app');
    // The booked appointment shows in this or next week's fill rate.
    await expect(admin.getByText(/^1 place prise sur \d+$/)).toBeVisible();
    await expect(admin.getByRole('heading', { name: "Chiffre d'affaires" })).toBeVisible();
    await expect(admin.getByText(/encaissé 35,000\sDT sur la période/)).toBeVisible();

    await admin.goto(`/app/clients/${patientId}`);
    await admin.getByRole('link', { name: 'Historique' }).click();
    await expect(admin).toHaveURL(/\/app\/activity\?patient=/);
    for (const label of [/Paiement de 35,000\sDT enregistré/, /^Facture \d{4}-\d{4} créée$/, 'Séance enregistrée', 'Demande acceptée', 'Demande de rendez-vous', 'Compte créé (Patient)']) {
      await expect(admin.getByText(label).first()).toBeVisible();
    }
  });

  await test.step('the physio connects the clinic Gmail and the patient can choose email messages', async () => {
    await admin.goto('/app');
    await admin.getByRole('link', { name: 'Messages et rappels' }).first().click();
    const gmail = admin.locator('div.rounded-2xl').filter({ has: admin.getByRole('heading', { name: 'E-mail (Gmail)' }) }).last();
    await gmail.getByLabel('Adresse Gmail').fill('cabinet.e2e@gmail.com');
    await gmail.getByLabel(/Mot de passe d'application/).fill('abcd efgh ijkl mnop');
    await gmail.getByLabel(/^Envoyer les e-mails/).check();
    await gmail.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(gmail.getByText('Réglages enregistrés.', { exact: true })).toBeVisible();
    await expect(gmail.getByText('Activé', { exact: true })).toBeVisible();
    // The password is kept on the server and never comes back.
    await admin.reload();
    await expect(gmail.getByLabel(/Mot de passe d'application/)).toHaveValue('');
    const saved = await api<{ settings: { email: Record<string, unknown> } }>(admin.request, 'GET', '/messaging/settings');
    expect(saved.settings.email).toEqual({ enabled: true, gmailAddress: 'cabinet.e2e@gmail.com', senderName: '', appPasswordSet: true });

    await patient.goto('/app/account');
    const byEmail = patient.getByLabel(/^Par e-mail/);
    await expect(byEmail).toBeChecked();
    // The box follows the saved value, so it changes once the server has answered.
    await byEmail.click();
    await expect(byEmail).not.toBeChecked();
    await patient.reload();
    await expect(patient.getByLabel(/^Par e-mail/)).not.toBeChecked();
    // Only the admin manages the clinic's accounts.
    expect((await patient.request.get('/api/messaging/settings')).status()).toBe(403);
  });

  await test.step('the patient cannot reach team pages or other patients’ data', async () => {
    await patient.goto('/app/clients');
    await expect(patient).not.toHaveURL(/\/app\/clients/);
    const res = await patient.request.get('/api/users');
    expect(res.status()).toBe(403);
    const write = await patient.request.post('/api/schedule/rules', {
      data: { weekdays: [1], startTime: '10:00' },
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    expect(write.status()).toBe(403);
  });

  await test.step('team screens pass the accessibility checks', async () => {
    for (const path of ['/app', '/app/agenda', '/app/schedule', '/app/clients', `/app/clients/${patientId}`, '/app/billing', '/app/content', '/app/content/new', '/app/media', '/app/clinic', '/app/team', '/app/messages', '/app/activity', '/app/account']) {
      await admin.goto(path);
      await expect(admin.getByRole('heading', { level: 1 })).toBeVisible();
      await admin.waitForLoadState('networkidle');
      await expectAccessible(admin);
    }
  });

  await test.step('patient screens pass the accessibility checks in Arabic', async () => {
    await patient.goto('/app/account');
    await patient.getByRole('combobox', { name: 'Langue' }).first().selectOption('ar');
    await expect(patient.locator('html')).toHaveAttribute('dir', 'rtl');
    for (const path of ['/app', '/app/book', '/app/appointments', '/app/treatment', '/app/bills']) {
      await patient.goto(path);
      await expect(patient.getByRole('heading', { level: 1 })).toBeVisible();
      await patient.waitForLoadState('networkidle');
      await expectAccessible(patient);
    }
  });

  await test.step('signing out leads to the login page and closes the session', async () => {
    await admin.goto('/app');
    await admin.getByRole('button', { name: 'Se déconnecter' }).first().click();
    await expect(admin).toHaveURL(/\/login$/);
    await expect(admin.getByRole('heading', { name: 'Connexion' })).toBeVisible();
    await admin.goto('/app/billing');
    await expect(admin).toHaveURL(/\/login$/);
    expect((await admin.request.get('/api/auth/me')).status()).toBe(401);

    // On a phone the button sits in the menu.
    await patient.setViewportSize({ width: 390, height: 844 });
    await patient.goto('/app');
    await patient.getByRole('button', { name: 'فتح القائمة' }).click();
    await patient.getByRole('dialog').getByRole('button', { name: 'تسجيل الخروج' }).click();
    await expect(patient).toHaveURL(/\/login$/);
  });

  await adminContext.close();
  await patientContext.close();
});

