#!/usr/bin/env node
// PDF → EPUB measured on a corpus, several PDFs at once (tests/unit/epub-corpus.test.mjs does one; this runs one process a PDF,
// four at a time, and prints one table). The owner's rule (3 Dec 2026): every fix is measured on every PDF he has sent, and no
// number may get worse.
//   node scripts/epub-corpus.mjs <folder of PDFs> [--save now.json] [--baseline before.json] [--jobs 4] [--only a.pdf,b.pdf]
// Exit code 1 when a number is worse than in the baseline (words lost, sentence words in formula pictures, maths pairs out of
// place, glyphs not described, characters a reader's font may lack, words out of the PDF's order, drawings in no picture) or fewer citations or
// footnote marks are linked.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dir = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!dir) { console.error('usage: node scripts/epub-corpus.mjs <folder of PDFs> [--save now.json] [--baseline before.json] [--jobs 4] [--only a.pdf,b.pdf]'); process.exit(2); }
const jobs = +opt('--jobs', 4), only = (opt('--only', '') || '').split(',').filter(Boolean);
const names = ['maths-paper.pdf', 'maths-times.pdf', 'notes-paper.pdf', 'two-column-paper.pdf', 'federal-register-3p.pdf', 'side-by-side-subfig.pdf', 'jpeg.pdf', ...readdirSync(dir).filter((f) => /\.pdf$/i.test(f)).sort()]
  .filter((n) => !only.length || only.includes(n));
const tmp = mkdtempSync(join(tmpdir(), 'epub-corpus-'));
const run = (name) => new Promise((done) => {
  const out = join(tmp, `${name}.json`);
  const p = spawn(process.execPath, ['tests/unit.mjs', 'epub-corpus'], { cwd: root, env: { ...process.env, EPUB_CORPUS: dir, EPUB_ONLY: name, EPUB_SAVE: out, EPUB_BASELINE: '', UNIT_VERBOSE: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
  p.on('close', () => done({ name, log, res: existsSync(out) ? JSON.parse(readFileSync(out, 'utf8'))[name] : null }));
});
const results = [], queue = [...names];
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => { while (queue.length) results.push(await run(queue.shift())); }));
results.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
const base = opt('--baseline') && existsSync(opt('--baseline')) ? JSON.parse(readFileSync(opt('--baseline'), 'utf8')) : null;
const KEYS = ['lost', 'sentenceInPicture', 'misplaced', 'notDescribed', 'unsafe', 'mathsAsText', 'outOfOrder', 'inkLost'];
// (numbers that must not fall: citations and footnote marks linked)
const GAINS = ['citesLinked', 'notesLinked'];
const cell = (r, k, b) => { const v = r[k] ?? '–'; if (!b || b[k] === undefined || b[k] === v) return String(v); return `${v} (${v > b[k] ? '+' : ''}${v - b[k]})`; };
let worse = 0;
console.log(['PDF', 'pages', 'words', 'lost', 'in pictures', 'misplaced', 'not described', 'unsafe', 'maths as text', 'out of order', 'drawings lost', 'citations linked', 'PDF cite links', 'notes linked', 's'].join(' | '));
const merged = {};
for (const { name, log, res } of results) {
  if (!res) { console.log(`${name} | failed`); console.log(log.split('\n').filter((l) => /✗|Error/.test(l)).slice(0, 6).join('\n')); worse++; continue; }
  merged[name] = res;
  const b = base?.[name];
  for (const k of KEYS) if (b && b[k] !== undefined && res[k] > b[k]) worse++;
  for (const k of GAINS) if (b && b[k] !== undefined && res[k] < b[k]) worse++;
  console.log([name, res.pages, res.words, ...KEYS.map((k) => cell(res, k, b)), cell(res, 'citesLinked', b), res.pdfCites ?? '–', cell(res, 'notesLinked', b), res.seconds].join(' | '));
}
if (opt('--save')) writeFileSync(opt('--save'), JSON.stringify(merged, null, 1));
if (base) console.log(worse ? `${worse} number(s) worse than the baseline` : 'nothing worse than the baseline');
process.exit(worse && base ? 1 : 0);
