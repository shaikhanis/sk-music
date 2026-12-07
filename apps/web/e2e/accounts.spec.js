import { expect, test } from '@playwright/test';
import { TEST_PASSWORD, gotoSignedIn, registerViaUi, signInViaUi, trackErrors, uniqueEmail } from './helpers.js';

// These run against the real SK API and an in-memory MongoDB (see e2e/serve.mjs).
// Each journey hashes several passwords with Argon2id, which is deliberately slow; under
// parallel workers that needs more than the default 30 s.
test.describe.configure({ timeout: 90_000 });

test('register, keep a like across a reload and devices, sign out and back in', async ({ page, browser }) => {
  const errors = trackErrors(page);
  const account = await registerViaUi(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // A new account starts empty (the guest library was not imported: that is opt-in).
  await page.goto('/library/liked');
  await expect(page.getByText(/songs you like will appear here/i)).toBeVisible();

  // Like a song from its film page.
  await page.goto('/movie/ddlj');
  const liked = page.waitForResponse((r) => r.url().includes('/api/v1/library/track/') && r.request().method() === 'PUT');
  await page.getByRole('button', { name: /^save .* to liked songs$/i }).first().click();
  expect((await liked).status()).toBe(200);

  // Survives a reload (session restored from the httpOnly cookie, library loaded from the server).
  await gotoSignedIn(page, '/library/liked');
  await expect(page.locator('.sk-track')).toHaveCount(1);

  // A second device sees the same library.
  const other = await browser.newContext();
  const page2 = await other.newPage();
  await signInViaUi(page2, { email: account.email, next: '/library/liked' });
  await expect(page2.locator('.sk-track')).toHaveCount(1);
  await other.close();

  // Signing out removes the account's library from this device.
  await page.getByRole('button', { name: /account menu/i }).click();
  await page.getByRole('menuitem', { name: /sign out/i }).click();
  await expect(page.getByRole('button', { name: /account menu for .*\(guest\)/i })).toBeVisible();
  const stored = await page.evaluate(() => window.localStorage.getItem('sk-music-universe/v1') ?? '');
  expect(stored).not.toContain(account.email);
  expect(stored).not.toContain(TEST_PASSWORD);
  expect(errors).toEqual([]);
});

test('playlists are saved to the account', async ({ page }) => {
  await registerViaUi(page);
  await page.goto('/library');
  await page.getByRole('button', { name: /new playlist|create playlist/i }).first().click();
  await page.getByLabel(/^name$/i).fill('E2E Road Trip');
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/v1/playlists') && r.request().method() === 'POST');
  await page.getByRole('dialog').getByRole('button', { name: /^create/i }).click();
  expect((await saved).status()).toBe(201);
  await gotoSignedIn(page, '/library');
  await expect(page.getByText('E2E Road Trip').first()).toBeVisible();
});

test('account settings: rename, devices, password rules', async ({ page }) => {
  await registerViaUi(page, { name: 'Before Rename', next: '/settings/account' });
  await page.getByLabel(/^display name$/i).fill('After Rename');
  await page.getByRole('button', { name: /^save$/i }).click();
  await expect(page.getByText(/profile saved/i)).toBeVisible();
  await expect(page.getByText(/this device/i).first()).toBeVisible();
  // The email is shown masked.
  await expect(page.getByText(/signed in as/i)).toContainText('•');

  await page.getByLabel(/^current password$/i).fill(TEST_PASSWORD);
  await page.getByLabel(/^new password$/i).fill('short');
  await page.getByLabel(/^confirm new password$/i).fill('short');
  await page.getByRole('button', { name: /change password/i }).click();
  await expect(page.getByText(/use at least 10 characters/i)).toBeVisible();

  await gotoSignedIn(page, '/settings/account');
  await expect(page.getByLabel(/^display name$/i)).toHaveValue('After Rename');
});

test('forgot password gives the same answer for any address', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.getByLabel(/^email$/i).fill(uniqueEmail('nobody'));
  await page.getByRole('button', { name: /send reset link/i }).click();
  // Argon2 work makes unknown addresses take as long as real ones; allow for parallel test load.
  await expect(page.getByText(/if an account exists for that email/i)).toBeVisible({ timeout: 20_000 });
});

test('family invitation by email: notification, accept, shared room', async ({ browser }) => {
  const ownerCtx = await browser.newContext();
  const memberCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  const member = await memberCtx.newPage();
  const invitee = await registerViaUi(member, { name: 'Invited Member', next: '/' });

  await registerViaUi(owner, { name: 'Family Owner', next: '/family' });
  await owner.getByLabel(/family group name/i).fill('E2E Ghar');
  await owner.getByRole('button', { name: /^create$/i }).click();
  await expect(owner.getByRole('heading', { level: 1, name: 'E2E Ghar' })).toBeVisible();
  await owner.getByLabel(/their email/i).fill(invitee.email);
  await owner.getByRole('button', { name: /create invite code/i }).click();
  await expect(owner.locator('.sk-invites__code')).toHaveText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);

  await member.goto('/notifications');
  await expect(member.getByText(/invited you to “E2E Ghar”/)).toBeVisible();
  await member.getByRole('button', { name: /^accept$/i }).click();
  await member.waitForURL('**/family');
  await expect(member.getByRole('heading', { level: 1, name: 'E2E Ghar' })).toBeVisible();
  await expect(member.getByRole('complementary', { name: /family members/i })).toContainText('Family Owner');
  await expect(member.getByRole('button', { name: /leave group/i })).toBeVisible();

  await owner.reload();
  await expect(owner.getByRole('complementary', { name: /family members/i })).toContainText('Invited Member');
  await ownerCtx.close();
  await memberCtx.close();
});

test('admin console: live data for admins, refused for everyone else', async ({ page, browser }) => {
  // Listeners are refused.
  await registerViaUi(page, { next: '/admin' });
  await expect(page.getByText(/does not have the admin role/i)).toBeVisible();

  // ADMIN_EMAILS (admin@example.test) becomes an admin on registration.
  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  await admin.goto('/register');
  try {
    await registerViaUi(admin, { email: 'admin@example.test', name: 'E2E Admin', next: '/admin' });
  } catch {
    await signInViaUi(admin, { email: 'admin@example.test', next: '/admin' }); // a reused server already has it
  }
  await expect(admin.getByText(/signed in as an administrator/i)).toBeVisible();
  await expect(admin.locator('.sk-kpi').first()).toBeVisible();
  await admin.getByRole('link', { name: /^users$/i }).click();
  await expect(admin.getByRole('table')).toContainText('@example.com');
  await expect(admin.getByRole('table')).toContainText('*'); // masked
  await admin.getByRole('link', { name: /audit log/i }).click();
  await expect(admin.getByRole('table')).toContainText('auth.register');
  await ctx.close();
});
