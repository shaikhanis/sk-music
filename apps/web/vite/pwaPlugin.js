import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/**
 * Build step for the service worker (public/sw.js):
 *   - writes dist/precache.json: SK's own built JS and CSS, and the Latin font files, so every
 *     page of the app can open offline after one visit (images, audio and API answers are never
 *     listed);
 *   - stamps dist/sw.js with a build id, so each deployment installs a fresh worker that
 *     replaces the previous cache.
 */
export function skPwaPlugin() {
  let outDir = 'dist';
  let files = [];
  return {
    name: 'sk-pwa-precache',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    generateBundle(_options, bundle) {
      files = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/') && (/\.(js|css)$/.test(f) || /latin-wght-normal.*\.woff2$/.test(f)))
        .map((f) => `/${f}`)
        .sort();
    },
    async closeBundle() {
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      await writeFile(join(outDir, 'precache.json'), JSON.stringify({ version, files }));
      const swPath = join(outDir, 'sw.js');
      const sw = await readFile(swPath, 'utf8');
      if (!sw.includes("'sk-shell-dev'")) throw new Error('sw.js: build id placeholder not found');
      await writeFile(swPath, sw.replace("'sk-shell-dev'", `'sk-shell-${version}'`));
    },
  };
}
