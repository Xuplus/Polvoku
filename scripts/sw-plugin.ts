import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/**
 * Generates dist/sw.js after the build with a precache list of every emitted file.
 * The cache name includes a content hash, so each deploy gets a fresh cache.
 */
export function serviceWorker(): Plugin {
  let outDir = 'dist';
  let root = process.cwd();
  return {
    name: 'polvoku-sw',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = walk(outDir)
        .map((f) => relative(outDir, f).split(sep).join('/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map') && f !== '.nojekyll')
        .sort();
      const h = createHash('sha256');
      for (const f of files) h.update(f).update(readFileSync(join(outDir, f)));
      const version = h.digest('hex').slice(0, 12);
      // '' = the scope root (navigations to "./"), 'editor/' = the /editor/ redirect page
      const precache = ['', 'editor/', ...files];
      const template = readFileSync(resolve(root, 'scripts/sw-template.js'), 'utf8');
      const sw = template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(precache));
      writeFileSync(join(outDir, 'sw.js'), sw);
      console.log(`polvoku-sw: ${precache.length} ficheros precacheados (versión ${version})`);
    },
  };
}
