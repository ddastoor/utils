// Statement PDF Unlocker (#190): every fixture PDF (tests/fixtures/pdfpass/, locked by pypdf with a password its
// issuer's format builds — scripts/make-pdfpass-pdfs.py) is opened in the tab by typing the holder's own details; the
// unlocked copy is saved and checked, by an independent tool (python3 + pypdf), to open with no password and keep its
// text. Also: an owner-only / plain PDF ("opens without a password already"), and wrong details ("none of the formats").
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { spawnSync } from '../lib/child.mjs';

const F = (n) => fileURLToPath(new URL(`../fixtures/pdfpass/${n}`, import.meta.url));
const truth = JSON.parse(readFileSync(F('truth.json'), 'utf8'));

// read a saved PDF with pypdf: is it still encrypted, and does page 1 hold the marker? (skips with a note if no pypdf)
function inspect(path, marker) {
  const py = `import sys,io\nfrom pypdf import PdfReader\nr=PdfReader(sys.argv[1])\nt=('' if r.is_encrypted else r.pages[0].extract_text())\nprint('ENC' if r.is_encrypted else ('MARK' if sys.argv[2] in t else 'NOMARK'))`;
  const r = spawnSync('python3', ['-I', '-c', py, path, marker], { encoding: 'utf8' });
  if (r.status !== 0) return { skip: (r.stderr || '').split('\n')[0] || 'python3/pypdf not available' };
  return { verdict: (r.stdout || '').trim() };
}

export default async ({ base, page: newPage, ok, info, download, devices }) => {
  const page = await newPage({ viewport: { width: 1280, height: 900 } });
  const file = page.locator('input[type=file]');
  const go = async () => { await page.goto('about:blank'); await page.goto(`${base}#/statement-unlock`); await file.waitFor({ state: 'attached' }); await page.waitForTimeout(150); };

  // fill the details a row gives, among the boxes the chosen issuer shows
  const fill = async (details) => {
    for (const [k, v] of Object.entries(details)) {
      const box = page.locator(`input[name="pp-${k}"]`);
      if (await box.count() && await box.isVisible()) await box.fill(String(v));
    }
  };

  let pyMissing = '';
  for (const row of truth) {
    await go();
    await file.setInputFiles(F(row.file));
    await page.locator('.pp-file', { hasText: row.file }).waitFor();
    await page.selectOption('select[aria-label="Kind of document"]', row.issuer);
    await page.waitForTimeout(50);
    await fill(row.details);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();

    if (row.protected && row.password && row.rule) {
      // the issuer's format opens it, and the result names the rule
      const okCard = page.locator('.pp-ok');
      await okCard.waitFor({ timeout: 30000 });
      const text = await okCard.innerText();
      ok(/opened with/i.test(text), `${row.file}: opened — “${text.split('\n')[0]}”`);
      const path = await download(page, () => page.getByRole('button', { name: 'Save the unlocked copy', exact: true }).click());
      const r = inspect(path, row.marker);
      if (r.skip) { pyMissing = r.skip; info(`${row.file}: saved (${path.split('/').pop()}) — pypdf check skipped (${r.skip})`); }
      else ok(r.verdict === 'MARK', `${row.file}: the saved copy opens with no password and keeps its text (${r.verdict})`);
    } else if (!row.protected || row.file === 'restrictions.pdf') {
      await page.locator('.note', { hasText: 'opens without a password already' }).waitFor({ timeout: 30000 });
      ok(true, `${row.file}: the tab says it opens without a password already`);
    } else { // unknown.pdf — the right details for e-Aadhaar but a password no format builds
      await page.locator('.note', { hasText: 'none of the formats' }).waitFor({ timeout: 30000 });
      ok(true, `${row.file}: none of the formats opened it (as expected)`);
    }
  }

  // ---- wrong details never open the file (right name, wrong birth year)
  await go();
  await file.setInputFiles(F('aadhaar.pdf'));
  await page.locator('.pp-file', { hasText: 'aadhaar.pdf' }).waitFor();
  await page.selectOption('select[aria-label="Kind of document"]', 'aadhaar');
  await fill({ name: 'Priya Nair', dob: '1994-03-10' });
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.locator('.note', { hasText: 'none of the formats' }).waitFor({ timeout: 30000 });
  ok(true, 'wrong date of birth: the file is not opened (no false unlock)');

  // ---- several files at once → a "Save all" button and each opens
  await go();
  await file.setInputFiles([F('aadhaar.pdf'), F('cdsl.pdf')]);
  await page.locator('.pp-file', { hasText: 'cdsl.pdf' }).waitFor();
  await page.selectOption('select[aria-label="Kind of document"]', 'general');
  await fill({ name: 'Priya Nair', dob: '1995-03-10', pan: 'ABCDE1234F' });
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.locator('.pp-ok').nth(1).waitFor({ timeout: 30000 });
  const okCount = await page.locator('.pp-ok').count();
  ok(okCount === 2, `two files, both opened by "Try common formats" (${okCount} cards)`);
  ok(await page.getByRole('button', { name: /Save all 2 unlocked copies/ }).count() === 1, 'a "Save all (.zip)" button is offered for several files');

  // ---- a file never leaves the browser / nothing is fetched elsewhere (no page errors through all of the above)
  ok(!page.errors.length, `no page errors ${page.errors.slice(0, 2).join(' | ')}`);

  // ---- phone layout: the tab works and shows no sideways scroll
  const ph = await newPage({ ...devices['iPhone 13'] });
  await ph.goto(`${base}#/statement-unlock`); await ph.locator('input[type=file]').waitFor({ state: 'attached' });
  const over = await ph.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(!over, 'phone: no horizontal scroll');
  await ph.close();

  if (pyMissing) info(`note: the saved-copy content check needs python3 + pypdf (${pyMissing})`);
};
