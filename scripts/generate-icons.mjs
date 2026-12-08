/**
 * Renders SK's app icons (PWA manifest and Apple touch icon) from apps/web/public/favicon.svg.
 * Uses the Playwright browser already installed for the end-to-end tests: no extra dependency.
 *
 *   node scripts/generate-icons.mjs
 *
 * Output (apps/web/public/icons): icon-192.png, icon-512.png (rounded tile, any purpose),
 * maskable-512.png (full-bleed background, logo inside the 80% safe zone) and
 * apple-touch-icon.png (180 px, opaque, as iOS expects).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../apps/web/package.json', import.meta.url));
const { chromium } = require('@playwright/test');

const root = new URL('../apps/web/public/', import.meta.url);
const svg = await readFile(new URL('favicon.svg', root), 'utf8');
const outDir = new URL('icons/', root);
await mkdir(outDir, { recursive: true });

const BG = '#0b0d1c';
const variants = [
  { file: 'icon-192.png', size: 192, html: (s) => `<div style="width:${s}px;height:${s}px">${svg}</div>` },
  { file: 'icon-512.png', size: 512, html: (s) => `<div style="width:${s}px;height:${s}px">${svg}</div>` },
  // Maskable: the platform crops to a circle or squircle, so the logo sits in the central 80%.
  { file: 'maskable-512.png', size: 512, html: (s) => `<div style="width:${s}px;height:${s}px;background:${BG};display:grid;place-items:center"><div style="width:${s * 0.72}px;height:${s * 0.72}px">${svg}</div></div>`, opaque: true },
  { file: 'apple-touch-icon.png', size: 180, html: (s) => `<div style="width:${s}px;height:${s}px;background:${BG};display:grid;place-items:center"><div style="width:${s * 0.86}px;height:${s * 0.86}px">${svg}</div></div>`, opaque: true },
];

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' });
try {
  for (const v of variants) {
    const page = await browser.newPage({ viewport: { width: v.size, height: v.size }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{width:100%;height:100%;display:block}</style></head><body>${v.html(v.size)}</body></html>`);
    const png = await page.screenshot({ omitBackground: !v.opaque, clip: { x: 0, y: 0, width: v.size, height: v.size } });
    await writeFile(new URL(v.file, outDir), png);
    await page.close();
    console.log('wrote', fileURLToPath(new URL(v.file, outDir)));
  }
} finally {
  await browser.close();
}
