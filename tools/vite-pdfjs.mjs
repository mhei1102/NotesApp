// Serves (dev) and copies (build) pdf.js data files under `pdfjs/`: CMaps for CJK text,
// standard fonts, wasm image decoders, ICC profiles. Same origin, no CDN.
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('..', import.meta.url)), 'node_modules', 'pdfjs-dist');
const dirs = ['cmaps', 'standard_fonts', 'wasm', 'iccs'];

export function pdfjsData() {
  return {
    name: 'pdfjs-data',
    configureServer(server) {
      server.middlewares.use('/pdfjs/', (req, res, next) => {
        const rel = normalize(decodeURIComponent((req.url ?? '').split('?')[0])).replace(/^[/\\]+/, '');
        const file = join(root, rel);
        const ok = dirs.includes(rel.split(/[/\\]/)[0]) && file.startsWith(root + sep) && existsSync(file) && statSync(file).isFile();
        if (!ok) return next();
        if (file.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
        createReadStream(file).pipe(res);
      });
    },
    generateBundle() {
      for (const d of dirs) {
        for (const f of readdirSync(join(root, d))) {
          if (f.startsWith('LICENSE')) continue;
          this.emitFile({ type: 'asset', fileName: `pdfjs/${d}/${f}`, source: readFileSync(join(root, d, f)) });
        }
      }
    },
  };
}
