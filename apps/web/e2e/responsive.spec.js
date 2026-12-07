import { expect, test } from '@playwright/test';
import { trackErrors } from './helpers.js';

const WIDTHS = [360, 375, 390, 430, 768, 1024, 1280, 1366, 1440, 1920];
const PAGES = ['/', '/search?q=kishore%20kumar', '/artist/arijit-singh', '/movie/ddlj', '/playlist/pl-evening-chai', '/library', '/family', '/mood', '/assistant', '/settings', '/settings/account', '/settings/privacy', '/notifications', '/login', '/register', '/admin/users'];

for (const width of WIDTHS) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000); // visits every page at this width
    const errors = trackErrors(page);
    await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
    const offenders = [];
    for (const path of PAGES) {
      await page.goto(path);
      await page.locator('h1').first().waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) offenders.push(`${path} (+${overflow}px)`);
    }
    expect(offenders, `pages wider than ${width}px`).toEqual([]);
    expect(errors).toEqual([]);
  });
}
