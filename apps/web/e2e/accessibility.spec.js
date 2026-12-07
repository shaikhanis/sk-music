import { expect, test } from '@playwright/test';

test('skip link is the first focusable element and jumps to content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: /skip to/i });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('dialogs trap focus and return it on close', async ({ page }) => {
  await page.goto('/library');
  const trigger = page.getByRole('button', { name: /new playlist/i });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: /create a playlist/i });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 8; i += 1) await page.keyboard.press('Tab');
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('reduced motion preference is honoured', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const duration = await page.evaluate(() => {
    const orb = document.querySelector('.sk-orb, .sk-orb *');
    return orb ? getComputedStyle(orb).animationDuration : '0s';
  });
  expect(['0s', '0.001s', '1e-05s', '0.00001s']).toContain(duration);
});

test('light theme can be chosen in settings', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
