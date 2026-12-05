// PDF Library Search (potentials #91) in the browser: the repository's files read by the tab's worker (MuPDF + SQLite's
// FTS5) — PDFs (tests/fixtures/library: words broken by hand at known places, page labels i, ii, 1, 2, a password, a scan,
// a damaged file; the Federal Register's pages), e-books (EPUB, MOBI, FictionBook), a Word, an Excel and a PowerPoint
// file, refused files (DRM, a comic, an old-format Office file) — then searched: every test word of truth.json on exactly
// its pages, as typed (the last word a beginning), phrases, words left out, any of the words; files found by name, title
// and author; the snippets and the small pictures with the words marked; the page large (marked, previous / next result,
// the pages, the keys), a PDF opened in the browser at its page, a book opened in the EPUB Reader in a new browser tab at
// the page found (the index stays); the password asked for; Stop and Go on; a file removed; folders (File System Access,
// the webkitdirectory input, a folder dropped); the list copied; everything ended and let go when the tab is left; the phone;
// WCAG 2.2 in both themes. Nothing is fetched before a file is chosen.
import { readFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { phoneLayout } from './_phone.mjs';

const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (p) => fileURLToPath(new URL(`../fixtures/${p}`, import.meta.url));
const TRUTH = JSON.parse(readFileSync(FX('library/truth.json'), 'utf8'));
const LIB = ['library/hyphens.pdf', 'library/talk.pptx', 'library/memo.docx', 'library/scan.pdf', 'library/locked.pdf', 'library/damaged.pdf',
  'pdf/federal-register-3p.pdf', 'ebooks/novel.epub', 'ebooks/book.mobi', 'ebooks/tale.fb2', 'ebooks/drm.epub', 'sheets/base.xlsx', 'sheets/base.xls'];
const name = (p) => p.replace(/^.*\//, '');

export default async (ctx) => {
  const { base, page: newPage, ok, released, tmp } = ctx;
  const page = await newPage({ viewport: { width: 1366, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = [];
  page.on('request', (r) => { const u = r.url(); if (/mupdf|sqlite|\.wasm|library\.worker/.test(u)) asked.push(u.replace(/^.*\//, '')); });
  await page.goto(`${base}#/library`);
  await page.waitForSelector('.tool-body > :not(.loading)');
  await page.waitForTimeout(400);
  ok(!asked.length, `nothing of the engines is fetched before a file is chosen (${asked.join(', ')})`);
  ok(!(await page.locator('input.lb-q').isVisible()), 'the search waits for files (hidden at first)');

  /** every file read (none waiting or being read) */
  const allRead = async (p = page, ms = 120000) => p.waitForFunction(() => {
    const rows = [...document.querySelectorAll('.lb-file-row')];
    return rows.length && rows.every((r) => !/^(queued|reading)$/.test(r.dataset.state || ''));
  }, null, { timeout: ms });
  /** a file's row in the list (by its name exactly: base.xls is not base.xlsx) */
  const fileRow = (file, p = page) => p.locator('.lb-file-row').filter({ has: p.locator('.lb-fname', { hasText: new RegExp(`^${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s·|$)`) }) });
  const stateOf = async (file, p = page) => fileRow(file, p).first().getAttribute('data-state');
  /** what a search finds: each file with the pages shown (their "where" lines) — all pages shown (Show all) */
  const search = async (q, p = page) => {
    await p.locator('input.lb-q').fill(q);
    await p.locator('input.lb-q').press('Enter');
    await p.waitForFunction((qq) => { const f = document.querySelector('.lb-found'); return f && f.textContent && document.querySelector('input.lb-q').value === qq; }, q);
    await p.waitForTimeout(250);
    for (let k = 0; k < 20; k++) {
      const more = p.locator('.lb-result button', { hasText: /^Show (all|\d+ more)/ });
      if (!(await more.count())) break;
      await more.first().click();
      await p.waitForTimeout(80);
    }
    return p.$$eval('.lb-result', (els) => els.map((el) => ({
      file: el.querySelector('.lb-rname').textContent,
      where: [...el.querySelectorAll('.lb-where')].map((w) => w.textContent),
      snips: [...el.querySelectorAll('.lb-snip')].map((s) => ({ text: s.textContent, marks: [...s.querySelectorAll('mark')].map((m) => m.textContent) })),
    })));
  };
  /** the page numbers (0-based) a result's "where" lines name, for a PDF: "Page i (1 of 4)" → 0 */
  const pdfPages = (r) => (r?.where || []).map((w) => Number(/\((\d+) of \d+\)|^Page (\d+) of/.exec(w)?.slice(1).find(Boolean)) - 1).sort((a, b) => a - b);

  // ------------------------------------------------------------------ the library read
  const t0 = Date.now();
  await page.locator('.lb-drop input[type=file]').setInputFiles([...LIB, 'ebooks/comic.cbz'].map(FX));
  ok(await page.locator('input.lb-q').isVisible(), 'the search is there as soon as files are chosen');
  ok(/1 other file left out/.test(await page.locator('.toast').last().textContent()), 'a file of another kind (a comic) left out, and said');
  await allRead();
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const counts = await page.locator('.lb-counts').textContent();
  ok(/13 files · \d+ pages read/.test(counts), `all read in ${secs} s: ${counts}`);
  ok(await stateOf('locked.pdf') === 'password' && await page.getByLabel('Password of locked.pdf').isVisible(), 'a PDF locked with a password asks for it');
  for (const f of ['damaged.pdf', 'drm.epub', 'base.xls']) {
    const row = fileRow(f).first();
    ok(await row.getAttribute('data-state') === 'refused' && (await row.locator('.lb-msg').textContent()).includes(f), `${f}: refused, the reason said: ${await row.locator('.lb-msg').textContent()}`);
  }
  ok(await stateOf('scan.pdf') === 'done' && /no text — a scan/.test(await fileRow('scan.pdf').textContent())
    && await page.locator('.lb-needs', { hasText: 'Make PDF Searchable' }).count() === 1, 'a scan: read, said to have no text, Make PDF Searchable named');
  ok(/PDF · 4 pages/.test(await fileRow('hyphens.pdf').textContent()) && /EPUB · \d+ pages/.test(await fileRow('novel.epub').textContent())
    && /PowerPoint · 1 page/.test(await fileRow('talk.pptx').textContent()), 'each file with its kind and pages');
  const st = await page.locator('.lb-status').textContent();
  ok(st === '9 of the 13 files read — 1 waits for its password, 3 could not be read.', `the line says what is read and what is not (${st})`);
  ok(await page.locator('.lb-drop.drop-compact', { hasText: 'Add more PDFs, e-books or documents' }).count() === 1, 'the picker made small once there are files: “Add more …”');
  // Enter: the results brought into view
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('input.lb-q').fill('ledgers');
  await page.locator('input.lb-q').press('Enter');
  await page.waitForFunction(() => document.querySelector('.lb-result'));
  await page.waitForTimeout(150);
  const inView = await page.evaluate(() => { const b = document.querySelector('.lb-result').getBoundingClientRect(); return [Math.round(b.top), innerHeight]; });
  ok(inView[0] > 0 && inView[0] < inView[1] - 60, `Enter: the results in view (the first at ${inView[0]} of ${inView[1]} px)`);

  // ------------------------------------------------------------------ searches with known answers
  const hy = TRUTH['hyphens.pdf'];
  for (const [w, want] of Object.entries(hy.find)) {
    const r = await search(w);
    const got = pdfPages(r.find((x) => x.file === 'hyphens.pdf'));
    ok(JSON.stringify(got) === JSON.stringify(want), `“${w}”: hyphens.pdf pages ${JSON.stringify(got)} (want ${JSON.stringify(want)})`);
  }
  let r = await search('processing');
  const hit = r.find((x) => x.file === 'hyphens.pdf');
  ok(hit?.where[0] === 'Page i (1 of 4)' && hit.snips[0].marks.includes('processing'), `a PDF's page by its label, the word marked in the snippet (${hit?.where[0]}, ${JSON.stringify(hit?.snips[0])})`);
  await page.waitForFunction(() => [...document.querySelectorAll('.lb-thumb')].some((c) => c.dataset.marks));
  const thumb = await page.locator('.lb-result', { hasText: 'hyphens.pdf' }).locator('.lb-thumb').first().evaluate((c) => ({ w: c.width, h: c.height, marks: Number(c.dataset.marks || 0) }));
  ok(thumb.w >= 80 && thumb.h > thumb.w && thumb.marks === 2, `a small picture of the page, the word marked on its two lines (${JSON.stringify(thumb)})`);
  // the last word typed is a beginning
  await page.locator('input.lb-q').fill('');
  await page.locator('input.lb-q').pressSequentially('zephyr', { delay: 30 });
  await page.waitForFunction(() => document.querySelector('input.lb-q').value === 'zephyr' && document.querySelector('.lb-result'));
  await page.waitForTimeout(400);
  const zr = await page.locator('.lb-result', { hasText: 'hyphens.pdf' }).locator('.lb-where').allTextContents();
  ok(zr.join() === 'Page 1 (3 of 4)', `as it is typed: “zephyr” finds “zephyrine” (page 1, the third) — ${zr.join()}`);
  r = await search('"spring tides" -moorings');
  ok(r.length === 1 && pdfPages(r[0]).join() === '2', `a phrase, a word left out (${JSON.stringify(r.map((x) => [x.file, x.where]))})`);
  r = await search('kelpie quillwort');
  ok(r.length === 0 && /No page has these words/.test(await page.locator('.lb-found').textContent()), 'all the words: none has both');
  await page.getByRole('radio', { name: 'Any of them' }).click();
  await page.waitForFunction(() => /2 files|3 pages/.test(document.querySelector('.lb-found')?.textContent || ''));
  r = await search('kelpie quillwort');
  ok(pdfPages(r.find((x) => x.file === 'hyphens.pdf')).join() === '0,1,3', `any of them: kelpie or quillwort (${JSON.stringify(r.map((x) => [x.file, x.where.length]))})`);
  await page.getByRole('radio', { name: 'All the words' }).click();
  // the e-books, the Office files, the Federal Register
  for (const [q, file] of [['lighthouse keeper', 'novel.epub'], ['harbour log', 'book.mobi'], ['Skellig', 'talk.pptx'], ['periodicals joinery', 'memo.docx'], ['Federal Aviation Administration', 'federal-register-3p.pdf'], ['line1', 'base.xlsx']]) {
    r = await search(q);
    ok(r.some((x) => x.file === file), `“${q}” finds ${file} (${r.map((x) => x.file).join(', ')})`);
  }
  r = await search('Zephyrine');
  const nv = r.find((x) => x.file === 'novel.epub');
  ok(nv && /^Chapter 4\. Zephyrine · \d+ % · page \d+ of \d+ as laid out here$/.test(nv.where[0]), `a book's page by its chapter and how far into the book (${nv?.where[0]})`);
  // names, titles and authors
  await search('Venkataraman');
  ok(/1 file has the words in its name, title or author/.test(await page.locator('.lb-names').textContent()) && (await page.locator('.lb-names mark').first().textContent()) === 'Venkataraman', 'a file found by its author, the name marked');
  await search('gannet survey');
  ok(await page.locator('.lb-names', { hasText: 'talk.pptx' }).count() === 1, 'a file found by its title');

  // ------------------------------------------------------------------ the password
  const pw = page.getByLabel('Password of locked.pdf');
  await pw.fill('wrong'); await pw.press('Enter');
  await page.waitForFunction(() => document.querySelector('.lb-file-row[data-state="wrong"]'));
  ok(/that password did not open it/.test(await page.locator('.lb-needs').textContent()), 'a wrong password: said, asked again');
  await page.getByLabel('Password of locked.pdf').fill(TRUTH['locked.pdf'].password);
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await allRead();
  r = await search('barnacle');
  ok(r.length === 1 && r[0].file === 'locked.pdf', 'the right one: its text searched');

  // ------------------------------------------------------------------ the page, large
  r = await search('ledgers');
  const order = r.flatMap((x) => x.where.map((w) => `${x.file}|${w}`));
  await page.locator('.lb-hit').first().click();
  const dlg = page.locator('dialog.lb-view');
  await dlg.waitFor();
  const viewNow = async () => { await page.waitForFunction(() => { const d = document.querySelector('dialog.lb-view'); return d && d.dataset.page && /Result \d+ of \d+/.test(d.querySelector('.lb-vinfo').textContent); }); return dlg.evaluate((d) => ({ page: d.dataset.page, info: d.querySelector('.lb-vinfo').textContent, head: d.querySelector('.lb-vhead').textContent, marks: Number(d.querySelector('canvas').dataset.marks || 0), w: d.querySelector('canvas').width })); };
  let v = await viewNow();
  ok(/^Result 1 of \d+ · \d+ places? marked$/.test(v.info) && v.marks >= 1 && v.w >= 600, `the page drawn large with the words marked (${v.info}, ${v.w} px)`);
  const first = v.page;
  await dlg.getByRole('button', { name: 'Next result' }).click();
  await page.waitForFunction((p0) => document.querySelector('dialog.lb-view').dataset.page !== p0, first);
  v = await viewNow();
  ok(/^Result 2 of/.test(v.info) && v.head.includes(order[1].split('|')[1]), `Next result: the second page found (${v.head})`);
  await page.keyboard.press('p');
  await page.waitForFunction((p0) => document.querySelector('dialog.lb-view').dataset.page === p0, first);
  ok(true, 'P: back to the first');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction((p0) => document.querySelector('dialog.lb-view').dataset.page !== p0, first);
  v = await dlg.evaluate((d) => ({ page: d.dataset.page, info: d.querySelector('.lb-vinfo').textContent }));
  ok(v.page.split(':')[1] === String(Number(first.split(':')[1]) + 1), `→: the next page of the file (${first} → ${v.page}, ${v.info})`);
  // larger and smaller: the page drawn wider about the middle of the view, kept for the next page; the keys after a button
  const zoomNow = () => dlg.evaluate((d) => { const c = d.querySelector('canvas'), s = d.querySelector('.lb-vscroll'); return { z: d.dataset.zoom, page: d.dataset.page, cw: c.offsetWidth, px: c.width, sw: s.scrollWidth, cl: s.clientWidth, info: d.querySelector('.lb-vinfo').textContent }; });
  const z1 = await zoomNow();
  await dlg.getByRole('button', { name: 'Larger' }).click();
  await page.waitForFunction(() => document.querySelector('dialog.lb-view').dataset.zoom === '1.5');
  await page.keyboard.press('+');
  await page.waitForFunction(() => document.querySelector('dialog.lb-view').dataset.zoom === '2');
  let z2 = await zoomNow();
  ok(z1.z === '1' && Math.abs(z2.cw / z1.cw - 2) < 0.02 && z2.sw > z2.cl && / · 200 %$/.test(z2.info),
    `Larger, then +: the page twice as wide, scrolled sideways (${z1.cw} → ${z2.cw} px, ${z2.px} pixels; ${z2.info})`);
  await dlg.getByRole('button', { name: 'The page before (←)' }).click();
  await page.waitForFunction((p0) => document.querySelector('dialog.lb-view').dataset.page !== p0, z2.page);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction((p0) => document.querySelector('dialog.lb-view').dataset.page === p0, z2.page);
  z2 = await zoomNow();
  ok(z2.z === '2' && Math.abs(z2.cw / z1.cw - 2) < 0.02, `the page before and back (the button, then →): still 200 % (${z2.info})`);
  await page.keyboard.press('0');
  await page.waitForFunction(() => document.querySelector('dialog.lb-view').dataset.zoom === '1');
  const z0 = await zoomNow();
  ok(z0.cw === z1.cw && z0.sw <= z0.cl + 1 && !/%/.test(z0.info), `0: the page as wide as the window again (${z0.cw} px)`);
  // a PDF opened in the browser at that page
  await page.locator('input.lb-q').fill('zephyrine'); // the dialog stays; the hit list behind it changes later
  await page.evaluate(() => { const o = window.open; window.__opened = []; window.open = (...a) => { window.__opened.push(String(a[0])); return o.apply(window, a); }; });
  const popup = page.waitForEvent('popup');
  await dlg.getByRole('button', { name: 'Open the PDF at this page' }).click();
  const pop = await popup;
  const opened = await page.evaluate(() => window.__opened);
  const blobBytes = await page.evaluate(async (u) => (await (await fetch(u.replace(/#.*/, ''))).arrayBuffer()).byteLength, opened[0]);
  ok(opened.length === 1 && /^blob:.*#page=\d+$/.test(opened[0]) && Number(opened[0].split('#page=')[1]) === Number(v.page.split(':')[1]) + 1 && blobBytes === readFileSync(FX('library/hyphens.pdf')).length,
    `the PDF opened in a new tab at its page (${opened.map((u) => u.replace(/^blob:[^#]*/, 'blob:…')).join()}, ${blobBytes} bytes: the file itself)`);
  await pop.close();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.lb-view'));
  ok(true, 'Escape closes it');

  // ------------------------------------------------------------------ a book opened in the EPUB Reader, in a new tab
  r = await search('Zephyrine');
  await page.locator('.lb-result', { hasText: 'novel.epub' }).locator('.lb-hit').first().click();
  await viewNow();
  const reader = page.waitForEvent('popup');
  await dlg.getByRole('button', { name: 'Open in the EPUB Reader' }).click();
  const rd = await reader;
  await rd.waitForSelector('.ebr:not([hidden])', { timeout: 30000 });
  await rd.waitForFunction(() => /The Lighthouse Almanac/.test(document.querySelector('.ebr')?.textContent || '') && document.querySelector('.ebr-page, canvas'));
  const pageText = await rd.evaluate(async () => { for (let i = 0; i < 40 && !/Zephyrine/i.test(document.querySelector('.ebr-text, .ebr')?.textContent || ''); i++) await new Promise((r) => setTimeout(r, 250)); return document.querySelector('.ebr')?.textContent || ''; });
  ok(/Zephyrine/i.test(pageText), 'the book opened in the EPUB Reader in a new tab, at the page with the word');
  ok(!rd.url().includes('take='), 'the hand-over\'s token is taken off the address');
  await rd.close();
  await page.keyboard.press('Escape');
  ok(await page.locator('input.lb-q').isVisible() && (await search('zephyrine')).length >= 2, 'the library is still there (its index kept)');

  // ------------------------------------------------------------------ a file removed; the list copied
  await page.locator('details.lb-filebox > summary').click();
  await page.getByRole('button', { name: 'Remove talk.pptx from the library' }).click();
  r = await search('Skellig');
  ok(!r.length && !(await page.locator('.lb-file-row', { hasText: 'talk.pptx' }).count()), 'a file removed: gone from the list and from the search');
  await search('ledgers');
  await page.getByRole('button', { name: 'Copy the list' }).click();
  const list = await page.evaluate(() => navigator.clipboard.readText());
  ok(/^library\/hyphens\.pdf|^hyphens\.pdf/m.test(list) && /Page i \(1 of 4\): .*ledgers/.test(list), `the list copied as text (${JSON.stringify(list.slice(0, 120))})`);

  // ------------------------------------------------------------------ leaving the tab
  const live = await page.evaluate(() => globalThis.__superutilsLive());
  ok(live.workers >= 1, 'the worker runs while the tab is open');
  const held = await released(page, 'home');
  const after = await page.evaluate(() => globalThis.__superutilsLive());
  ok(after.workers === 0 && !held.length, `leaving the tab ends the worker and lets every blob go (${after.workers}, ${held.join(', ')})`);
  await page.goto(`${base}#/library`);
  await page.waitForSelector('.tool-body > :not(.loading)');
  ok(!(await page.locator('input.lb-q').isVisible()) && !(await page.locator('.lb-file-row').count()), 'back in the tab: nothing remembered');
  ok(!page.errors.length, `no page errors ${page.errors.join(' | ')}`);
  await page.close();

  // ------------------------------------------------------------------ Stop and Go on (a long book)
  const sp = await newPage({ viewport: { width: 1366, height: 900 } });
  await sp.goto(`${base}#/library`);
  await sp.waitForSelector('.tool-body > :not(.loading)');
  await sp.locator('.lb-drop input[type=file]').setInputFiles([FX('ebooks/long.epub'), FX('library/hyphens.pdf')]);
  await sp.waitForFunction(() => /Reading long\.epub \(\d+ of \d+ pages\)/.test(document.querySelector('.lb-status')?.textContent || ''), null, { timeout: 60000 });
  await sp.getByRole('button', { name: 'Stop reading' }).click();
  await sp.waitForFunction(() => /Stopped: 2 files not read yet/.test(document.querySelector('.lb-status')?.textContent || ''));
  const stopped = await sp.locator('.lb-file-row', { hasText: 'long.epub' }).textContent();
  r = await search('Quillwort', sp);
  ok(/reading… \d+ of \d+ pages/.test(stopped) && await sp.getByRole('button', { name: 'Go on reading' }).isVisible(), `Stop: the reading stops part way (${stopped.replace(/\s+/g, ' ')})`);
  await sp.getByRole('button', { name: 'Go on reading' }).click();
  await allRead(sp);
  r = await search('Quillwort', sp);
  const lg = r.find((x) => x.file === 'long.epub');
  ok(lg && lg.where.length >= 3 && /All 2 files read/.test(await sp.locator('.lb-status').textContent()), `Go on: the rest read, the word found in the long book (${lg?.where.length} pages)`);
  ok(!sp.errors.length, `Stop / Go on: no page errors ${sp.errors.join(' | ')}`);
  await sp.close();

  // ------------------------------------------------------------------ folders
  const folder = await newPage({ viewport: { width: 1366, height: 900 } });
  await folder.goto(`${base}#/library`);
  await folder.waitForSelector('.tool-body > :not(.loading)');
  const pick = (p) => ({ name: name(p), b64: readFileSync(FX(p)).toString('base64') });
  await folder.evaluate((files) => {
    const file = (f) => new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name);
    const dir = (n, entries) => ({ kind: 'directory', name: n, async *entries() { for (const e of entries) yield [e.name, e]; } });
    const fh = (f) => ({ kind: 'file', name: f.name, getFile: async () => file(f) });
    const pic = { kind: 'file', name: 'photo.jpg', getFile: async () => new File(['x'], 'photo.jpg') };
    const hidden = { kind: 'file', name: '.~lock.memo.docx#', getFile: async () => new File(['x'], '.~lock.memo.docx#') };
    window.showDirectoryPicker = async () => dir('Papers', [fh(files[0]), pic, hidden, dir('Notes', [fh(files[1])])]);
  }, [pick('library/hyphens.pdf'), pick('library/memo.docx')]);
  await folder.getByRole('button', { name: 'Choose a folder' }).click();
  await allRead(folder);
  r = await search('kelpie', folder);
  const rows = await folder.$$eval('.lb-file-row .lb-fname', (els) => els.map((e) => e.textContent));
  ok(r[0]?.file === 'hyphens.pdf' && rows.some((x) => /memo\.docx · Papers\/Notes/.test(x)) && rows.length === 2, `a folder (File System Access): its files with their folders, the picture and the hidden file left out (${rows.join(' | ')})`);
  await folder.evaluate(() => { window.showDirectoryPicker = undefined; });
  const dirPath = join(tmp, 'Shelf');
  mkdirSync(join(dirPath, 'Novels'), { recursive: true });
  copyFileSync(FX('ebooks/tale.fb2'), join(dirPath, 'tale.fb2'));
  copyFileSync(FX('ebooks/novel.epub'), join(dirPath, 'Novels', 'novel.epub'));
  const chooser = folder.waitForEvent('filechooser');
  await folder.getByRole('button', { name: 'Choose a folder' }).click();
  await (await chooser).setFiles(dirPath);
  await allRead(folder);
  ok(await folder.locator('.lb-file-row', { hasText: 'Shelf/Novels' }).count() === 1, 'a folder without File System Access (webkitdirectory), its folders kept');
  await folder.evaluate((files) => {
    const file = (f) => new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name);
    const fileEntry = (f) => ({ isFile: true, isDirectory: false, name: f.name, file: (yes) => yes(file(f)) });
    const dirEntry = (n, kids) => ({ isFile: false, isDirectory: true, name: n, createReader: () => { let done = false; return { readEntries: (yes) => { yes(done ? [] : kids); done = true; } }; } });
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: { items: [{ webkitGetAsEntry: () => dirEntry('Dropped', [fileEntry(files[0]), dirEntry('Old', [fileEntry(files[1])])]) }], types: ['Files'], files: [] } });
    document.querySelector('.lb-drop').dispatchEvent(ev);
  }, [pick('library/talk.pptx'), pick('ebooks/book.mobi')]);
  await folder.waitForFunction(() => document.querySelectorAll('.lb-file-row').length === 6);
  await allRead(folder);
  r = await search('Skellig', folder);
  ok(r[0]?.file === 'talk.pptx' && await folder.locator('.lb-file-row', { hasText: 'Dropped/Old' }).count() === 1, 'a folder dropped on the tab, with the folder inside it');
  ok(!folder.errors.length, `folders: no page errors ${folder.errors.join(' | ')}`);
  await folder.close();

  // ------------------------------------------------------------------ WCAG 2.2 A / AA, both themes: results, the page large
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await ax.goto(`${base}#/library`);
    await ax.waitForSelector('.tool-body > :not(.loading)');
    await ax.locator('.lb-drop input[type=file]').setInputFiles(['library/hyphens.pdf', 'library/locked.pdf', 'library/damaged.pdf', 'library/scan.pdf'].map(FX));
    await allRead(ax);
    await search('ledgers', ax);
    await ax.locator('details.lb-filebox > summary').click();
    await ax.addScriptTag({ content: AXE });
    const a1 = await ax.evaluate(async (tags) => (await axe.run(document, { runOnly: { type: 'tag', values: tags } })).violations.map((x) => `${x.id}: ${x.nodes.length} (${x.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message || '')).join(' | ')})`), TAGS);
    await ax.locator('.lb-hit').first().click();
    await ax.waitForFunction(() => document.querySelector('dialog.lb-view')?.dataset.page);
    const a2 = await ax.evaluate(async (tags) => (await axe.run(document.querySelector('dialog.lb-view'), { runOnly: { type: 'tag', values: tags } })).violations.map((x) => `${x.id}: ${x.nodes.length}`), TAGS);
    ok(!a1.length && !a2.length, `${scheme}: WCAG 2.2 A / AA — the results ${a1.join(', ') || 'clean'}; the page large ${a2.join(', ') || 'clean'}`);
    await ax.close();
  }

  // ------------------------------------------------------------------ the phone
  const ph = await phoneLayout(ctx, 'library', { ready: '.lb-drop', before: async (p) => {
    await p.locator('.lb-drop input[type=file]').setInputFiles(['library/hyphens.pdf', 'ebooks/novel.epub'].map(FX));
    await allRead(p);
    await search('ledgers', p);
  } });
  ok(!(await ph.getByRole('button', { name: 'Choose a folder' }).count()), 'phone: no folder button (many files are picked at once)');
  const small = await ph.$$eval('.lb-result button, .lb-hit, .lb-file-row button', (els) => els.filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()).filter((b) => b.height < 44).length);
  ok(small === 0, `phone: every button of the results 44 px and more (${small} smaller)`);
  await ph.locator('.lb-hit').first().click();
  await ph.waitForFunction(() => document.querySelector('dialog.lb-view')?.dataset.page);
  const box = await ph.locator('dialog.lb-view').boundingBox();
  ok(box && box.width >= 389 && await ph.getByRole('button', { name: 'Share the PDF' }).isVisible(), `phone: the page large fills the screen, the PDF shared (${box && Math.round(box.width)})`);
  const bar = await ph.$$eval('dialog.lb-view .lb-vbar .btn', (els) => ({ rows: new Set(els.filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().top))).size,
    small: els.filter((e) => e.offsetParent && (e.offsetHeight < 44 || e.offsetWidth < 44)).length, texts: els.filter((e) => e.offsetParent).map((e) => e.innerText.trim()).filter(Boolean) }));
  ok(bar.rows <= 2 && !bar.small && bar.texts.includes('Previous') && bar.texts.includes('Next') && bar.texts.includes('Copy'), `phone: the page's buttons in two rows, short words, 44 px (${JSON.stringify(bar)})`);
  const pw0 = await ph.$eval('dialog.lb-view canvas', (c) => c.offsetWidth);
  await ph.locator('dialog.lb-view').getByRole('button', { name: 'Larger' }).click();
  await ph.locator('dialog.lb-view').getByRole('button', { name: 'Larger' }).click();
  await ph.waitForFunction(() => document.querySelector('dialog.lb-view').dataset.zoom === '2');
  const pz = await ph.$eval('dialog.lb-view canvas', (c) => ({ w: c.offsetWidth, px: c.width * c.height }));
  ok(Math.abs(pz.w / pw0 - 2) < 0.02 && pz.px <= 16e6, `phone: Larger twice — the page twice as wide to read (${pw0} → ${pz.w} px, ${(pz.px / 1e6).toFixed(1)} megapixels)`);
  ok(!ph.errors.length, `phone: no page errors ${ph.errors.join(' | ')}`);
  await ph.close();
};
