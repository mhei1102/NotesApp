// Emits dist/sw.js: the hand-written worker in sw-template.js plus a precache list of the app
// shell, every hashed bundle file (incl. the pdf.js worker) and the public files. All URLs are
// relative, so the app also works under a sub-path (e.g. https://user.github.io/notes/).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const template = fileURLToPath(new URL('./sw-template.js', import.meta.url));

/** Files served lazily or never cached up front. */
const skip = (f) => f === 'sw.js' || f.startsWith('pdfjs/') || f.endsWith('.map') || f.startsWith('.');

/** Relative precache URLs: './' (the shell) first, then sorted file names without leading slashes. */
export function precacheList(fileNames) {
  const files = [...new Set(fileNames.map((f) => f.replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '')))]
    .filter((f) => f && !skip(f)).sort();
  return ['./', ...files.filter((f) => f !== 'index.html'), 'index.html'];
}

/** Fills the template (VERSION + PRECACHE). */
export function swSource(version, urls, src = readFileSync(template, 'utf8')) {
  return src.replace('__VERSION__', JSON.stringify(version)).replace('__PRECACHE__', JSON.stringify(urls));
}

function walk(dir, root = dir) {
  if (!dir || !existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p, root) : [relative(root, p).split(sep).join('/')];
  });
}

export function serviceWorker() {
  let publicDir = '';
  return {
    name: 'notes-sw',
    enforce: 'post',
    // App version and build date for the settings sheet.
    config(c) {
      const root = c.root ?? process.cwd();
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      return { define: { __APP_VERSION__: JSON.stringify(pkg.version), __BUILD_DATE__: JSON.stringify(new Date().toLocaleDateString('sv-SE')) } };
    },
    configResolved(c) { publicDir = c.publicDir; },
    generateBundle(_opts, bundle) {
      const pub = walk(publicDir);
      const urls = precacheList([...Object.keys(bundle), ...pub, 'index.html']);
      const h = createHash('sha256');
      for (const name of Object.keys(bundle).sort()) {
        const it = bundle[name];
        h.update(name);
        h.update(it.type === 'chunk' ? it.code : typeof it.source === 'string' ? it.source : Buffer.from(it.source));
      }
      for (const f of pub) h.update(f).update(readFileSync(join(publicDir, f)));
      h.update(readFileSync(template));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource(h.digest('hex').slice(0, 12), urls) });
    },
  };
}
