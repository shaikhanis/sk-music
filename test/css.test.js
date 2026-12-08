import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const cssFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []));

describe('CSS that survives the production build', () => {
  // The CSS minifier keeps only the later of the two when "-webkit-backdrop-filter" follows
  // "backdrop-filter", and Chrome on Android ignores the prefixed one: every blur was lost.
  it('puts -webkit-backdrop-filter before backdrop-filter, never after', () => {
    const offenders = [];
    for (const file of cssFiles('apps/web/src')) {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        if (/^\s*backdrop-filter:/.test(line) && /^\s*-webkit-backdrop-filter:/.test(lines[i + 1] ?? '')) offenders.push(`${file}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
