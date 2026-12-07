import { expect, test } from '@playwright/test';
import { ROUTES, trackErrors } from './helpers.js';

for (const path of ROUTES) {
  test(`${path} loads with a heading and no console errors`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(path);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('deep links work on a hard reload (SPA fallback)', async ({ page }) => {
  await page.goto('/movie/ddlj');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: /dilwale dulhania le jayenge/i })).toBeVisible();
});
