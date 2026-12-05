// What poppler's pdftotext reads on each page of four PDFs, recorded for the PDF Library Search's unit suite
// (tests/unit/library.test.mjs: every word of a page found on that page) — so that the check runs where poppler is not
// installed (GitHub's runner). Needs poppler-utils (pdftotext). Run: node scripts/make-library-reference.mjs
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FX = (p) => fileURLToPath(new URL(`../tests/fixtures/${p}`, import.meta.url));
const PDFS = ['pdf/federal-register-3p.pdf', 'pdf/two-column-paper.pdf', 'pdf/cites-paper.pdf', 'library/hyphens.pdf'];
const version = (spawnSync('pdftotext', ['-v'], { encoding: 'utf8' }).stderr || '').split('\n')[0].trim();
if (!version) { console.error('pdftotext was not found: apt install poppler-utils'); process.exit(1); }
const out = { poppler: version, pages: {} };
for (const p of PDFS) {
  const info = spawnSync('pdfinfo', [FX(p)], { encoding: 'utf8' }).stdout;
  const n = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1]);
  out.pages[p] = [];
  for (let i = 1; i <= n; i++) {
    // -raw: in the order of the page, no word broken at a line's end joined
    const r = spawnSync('pdftotext', ['-raw', '-f', String(i), '-l', String(i), '-enc', 'UTF-8', FX(p), '-'], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`pdftotext could not read ${p}, page ${i}`);
    out.pages[p].push(r.stdout.replace(/\f/g, ''));
  }
}
writeFileSync(FX('library/poppler.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`tests/fixtures/library/poppler.json: ${version}, ${PDFS.map((p) => `${p} ${out.pages[p].length} pages`).join(', ')}`);
