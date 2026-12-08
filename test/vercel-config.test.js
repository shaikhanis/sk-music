import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The production headers and routing live in vercel.json, which local previews do not apply,
// so they are checked here.
const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const header = (name) => config.headers.find((h) => h.source === '/(.*)').headers.find((h) => h.key === name)?.value ?? '';

describe('vercel.json', () => {
  it('lets this site (and only this site) use the microphone for voice input', () => {
    expect(header('Permissions-Policy')).toContain('microphone=(self)');
    expect(header('Permissions-Policy')).toContain('camera=()');
  });

  it('keeps a strict content security policy', () => {
    const csp = header('Content-Security-Policy');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/unsafe-eval/);
  });

  it('allows only the image and audio hosts SK uses for artwork, photos and previews', () => {
    const directive = (name) =>
      header('Content-Security-Policy')
        .split(';')
        .map((d) => d.trim())
        .find((d) => d.startsWith(`${name} `))
        ?.split(' ') ?? [];
    for (const host of ['https://*.mzstatic.com', 'https://upload.wikimedia.org', 'https://thumb.wikimedia.org']) expect(directive('img-src')).toContain(host);
    expect(directive('media-src')).toContain('https://audio-ssl.itunes.apple.com');
    // Internet Archive netlabel releases: covers and full-length audio (served from *.archive.org nodes).
    for (const name of ['img-src', 'media-src']) for (const host of ['https://archive.org', 'https://*.archive.org']) expect(directive(name)).toContain(host);
    for (const name of ['img-src', 'media-src']) {
      expect(directive(name)).not.toContain('https:');
      expect(directive(name)).not.toContain('*');
    }
  });

  it('routes the API to the function before the SPA fallback, and builds the web app', () => {
    expect(config.rewrites[0]).toEqual({ source: '/api/v1/:path*', destination: '/api/v1' });
    expect(config.rewrites.at(-1).source).toBe('/((?!api/).*)');
    expect(config.outputDirectory).toBe('apps/web/dist');
    expect(config.functions['api/v1/index.js']).toBeDefined();
    expect(config.crons[0].path).toBe('/api/v1/jobs/sync-releases');
  });

  it('installs the build tools even when NODE_ENV=production is set in the project', () => {
    // Vite is a devDependency; `npm ci` alone skips it under NODE_ENV=production and the build fails.
    expect(config.installCommand).toBe('npm ci --include=dev');
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(pkg.engines.node).toBe('22.x');
  });
});

describe('local dev server routes', () => {
  it('serves every API function that Vercel deploys', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const plugin = fs.readFileSync('apps/web/vite/apiPlugin.js', 'utf8');
    const files = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.posix.join(dir, e.name);
        if (e.isDirectory()) {
          if (e.name !== '_lib') walk(p);
        } else if (e.name.endsWith('.js')) files.push(p);
      }
    };
    walk('api');
    // api/v1 is the Express app, mounted separately by the plugin.
    const missing = files.filter((f) => f !== 'api/v1/index.js' && !plugin.includes(`'${f}'`));
    expect(missing).toEqual([]);
  });
});
