// Backup Checker (#/backup, PC only; potentials #112): the tab end to end on made-up folder pairs whose every difference is
// known — File System Access handles (the folder picker, a drop), the FileSystemEntry API (a drop without handles) and the
// webkitdirectory input (real folders): the answer and its lists (missing, changed, another date, extra, maybe moved, names
// written otherwise, names Windows or Linux cannot hold, a drive's clock an hour off — and with that allowance off); the
// contents compared by BLAKE3 (a damaged copy of the same size and date, a file moved, a file changed since it was read);
// Stop; the report (.txt) and the list (.csv) read back; the same folder twice, a copy inside the original, the original
// inside the copy, a comparison one level down; a folder that cannot be read; Read it again; Windows' separators; nothing
// fetched before both folders are read; leaving lets go of the engine and the hash worker; WCAG 2.2 A / AA in both themes;
// phones are told it is for computers. The engine is held to the truth of 40 random pairs and 300,000 files in the unit
// suite (tests/unit/backup.test.mjs).
import { readFileSync, writeFileSync, mkdirSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { pcOnlyOnPhone } from './_pconly.mjs';
import { asOS } from './_os.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

// ---- the pair: sizes in bytes, dates in ms, `c` = the seed of the contents (none: a large file of a size only)
const DAY = 86400000, HOUR = 3600000, NOW = Date.UTC(2026, 10, 30, 10, 0, 0);
const at = (days, plus = 0) => NOW - days * DAY + plus;
const F = (f, s, t, c, more = {}) => ({ f, s, t, c, ...more });
const D = (d, k, more = {}) => ({ d, k, ...more });
const ORIG = D('Projects', [
  F('README.md', 1200, at(10), 1), F('report.pdf', 52000, at(20), 2), F('notes.txt', 3000, at(5), 3),
  F('plan.docx', 18000, at(30), 4), F('budget.xlsx', 9000, at(40), 5), F('damaged.bin', 7000, at(50), 6),
  F('grows.log', 4000, at(3), 7, { g: 'grow' }), F('aux.txt', 300, at(60), 8), F('what?.txt', 310, at(61), 9),
  F('Report.doc', 500, at(62), 10), F('report.doc', 520, at(63), 11), F('film.mkv', 5e9, at(70)),
  D('Clock', [F('a.jpg', 1000, at(80), 12), F('b.jpg', 1100, at(81), 13), F('c.jpg', 1200, at(82), 14)]),
  D('Old', [F('letter.docx', 15000, at(90), 15)]),
  D('Travel', [F('tickets.pdf', 2000, at(91), 16), F('hotel.pdf', 2100, at(92), 17), D('Maps', [F('map.png', 2200, at(93), 18)])]),
  D('Empty', []),
]);
// the copy: README's name in small letters; notes.txt shorter; plan.docx later (the same contents); budget.xlsx later with other
// contents; damaged.bin of the same size and date with other contents; the Clock folder an hour ahead (a FAT drive across
// daylight saving); Old/letter.docx moved to Archive/; extra.tmp and Camera/ besides; aux.txt, what?.txt, film.mkv, Travel/
// and Empty/ missing (a Windows drive cannot hold the first three)
const COPY = D('Projects', [
  F('readme.md', 1200, at(10), 1), F('report.pdf', 52000, at(20), 2), F('notes.txt', 2900, at(5), 3),
  F('plan.docx', 18000, at(1), 4), F('budget.xlsx', 9000, at(2), 55), F('damaged.bin', 7000, at(50), 66),
  F('grows.log', 4000, at(3), 7), F('Report.doc', 500, at(62), 10), F('report.doc', 520, at(63), 11), F('extra.tmp', 400, at(4), 19),
  D('Clock', [F('a.jpg', 1000, at(80, HOUR), 12), F('b.jpg', 1100, at(81, HOUR), 13), F('c.jpg', 1200, at(82, HOUR), 14)]),
  D('Archive', [F('letter.docx', 15000, at(90), 15)]),
  D('Camera', [F('IMG_1.jpg', 3000, at(6), 20), F('IMG_2.jpg', 3100, at(7), 21)]),
]);
/** the tab's sizes (fmtBytes of src/ui.ts) */
const fmt = (n) => { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return `${i ? n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0) : n} ${u[i]}`; };
const files = (spec, path = '') => spec.k.flatMap((k) => (k.d !== undefined ? files(k, `${path}${k.d}/`) : [{ ...k, path: path + k.f }]));
const sum = (xs) => xs.reduce((s, x) => s + x.s, 0);
const of = (spec, paths) => files(spec).filter((f) => paths.includes(f.path));

// in the page: handles made of a specification (File System Access) — with isSameEntry and resolve — or entries
const BUILD = `
window.__bkBytes = (seed, size) => { const out = new Uint8Array(size); let x = (Math.imul(seed, 2654435761) >>> 0) || 1;
  for (let i = 0; i < size; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; out[i] = x & 255; } return out; };
window.__bkMake = (spec, o = {}) => {
  const mk = (n, up) => {
    if (n.d !== undefined) {
      const d = { kind: 'directory', name: n.d, up, kids: [] };
      d.kids = n.k.map((k) => mk(k, d));
      d.entries = async function* () {
        if (n.x === 'deny') throw new DOMException('The system keeps it closed.', 'NotAllowedError');
        for (const k of [...d.kids]) yield [k.name, k];
      };
      d.getFileHandle = async (name) => { const k = d.kids.find((x) => x.kind === 'file' && x.name === name); if (!k) throw new DOMException('gone', 'NotFoundError'); return k; };
      d.isSameEntry = async (h) => h === d;
      d.resolve = async (h) => { const path = []; for (let x = h; x; x = x.up) { if (x === d) return path; path.unshift(x.name); } return null; };
      return d;
    }
    let calls = 0;
    return { kind: 'file', name: n.f, up, async getFile() {
      calls++;
      if (o.fileDelay) await new Promise((r) => setTimeout(r, o.fileDelay));
      if (n.x === 'fail') throw new DOMException('It cannot be read.', 'NotReadableError');
      const size = n.g === 'grow' && calls > 1 ? n.s + 10 : n.s;
      if (n.c !== undefined && n.c !== null) return new File([window.__bkBytes(n.c, size)], n.f, { lastModified: n.t });
      return { size, lastModified: n.t, name: n.f };
    } };
  };
  return mk(spec, null);
};
window.__bkFind = (root, path) => path.reduce((d, nm) => d.kids.find((k) => k.name === nm), root);
window.__bkEntries = (spec) => {
  const mk = (n) => {
    if (n.d !== undefined) {
      const kids = n.k.map(mk);
      return { isFile: false, isDirectory: true, name: n.d,
        createReader() { let i = 0; return { readEntries(ok) { const part = kids.slice(i, i + 3); i += 3; setTimeout(() => ok(part), 0); } }; },
        getFile(name, _o, ok, bad) { const k = kids.find((x) => x.isFile && x.name === name); k ? ok(k) : bad(new DOMException('gone', 'NotFoundError')); } };
    }
    return { isFile: true, isDirectory: false, name: n.f, file(ok) { ok(new File([n.c !== undefined ? window.__bkBytes(n.c, n.s) : new Uint8Array(n.s)], n.f, { lastModified: n.t })); } };
  };
  return mk(spec);
};
window.__bkPick = (a, b) => { window.__bkA = a; window.__bkB = b; window.showDirectoryPicker = async (o) => (String(o?.id || '').endsWith('-b') ? window.__bkB : window.__bkA); };
`;
/** RFC 4180 */
const csvRows = (t) => {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\r') { /* CRLF */ }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
};

export default async ({ base, page: newPage, ok, download, tmp, released, devices }) => {
  /** both folders chosen with the picker, and the answer waited for (the old answer blanked first, so it is not taken for the new one) */
  const choose = async (p, wait = true) => {
    await p.evaluate(() => { for (const el of document.querySelectorAll('.bk-status, .bk-verdict')) el.textContent = ''; }); // the old answer is not taken for the new one
    await p.getByRole('button', { name: /^Choose (the|another) original$/ }).click();
    await p.waitForFunction(() => /^Read in/.test(document.querySelectorAll('.bk-status')[0].textContent));
    await p.getByRole('button', { name: /^Choose (the|another) copy$/ }).click();
    if (wait) await p.waitForFunction(() => document.querySelector('.bk-verdict').textContent !== '' || /same folder/.test(document.querySelectorAll('.bk-status')[1].textContent), null, { timeout: 60000 });
  };
  const page = await newPage({ viewport: { width: 1400, height: 1000 } });
  await asOS(page, 'linux'); // paths with "/" (the Windows separator is checked below)
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.addInitScript(BUILD);
  await page.goto(base + '#/backup');
  await page.getByRole('button', { name: 'Choose the original', exact: true }).waitFor();
  await page.waitForTimeout(300);
  const engines = () => asked.filter((u) => /\.wasm(\?|$)|hash\.worker/.test(u));
  ok(!engines().length, `nothing but the tab's code before the folders are chosen (${engines().join(', ') || 'no engine'})`);

  // ------------------------------------------------------------------ the two folders
  await page.evaluate(([a, b]) => window.__bkPick(window.__bkMake(a), window.__bkMake(b)), [ORIG, COPY]);
  await page.getByRole('button', { name: 'Choose the original', exact: true }).click();
  const st = page.locator('.bk-status');
  await page.waitForFunction(() => /^Read in/.test(document.querySelectorAll('.bk-status')[0].textContent));
  const of1 = files(ORIG), oc1 = files(COPY);
  const infoA = await page.locator('.bk-info').first().textContent();
  ok(infoA === `Projects — ${of1.length} files · ${fmt(sum(of1))} · 5 folders`, `the original read: ${infoA}`);
  ok(await page.locator('.bk-verdict').textContent() === '' && !asked.some((u) => /devcore-backup/.test(u)), 'one folder: nothing compared, the engine not fetched yet');
  await page.locator('.bk-drop').nth(1).press('Enter'); // the drop zone by the keyboard: the copy's picker
  await page.waitForFunction(() => document.querySelector('.bk-verdict').textContent !== '', null, { timeout: 60000 });
  const infoB = await page.locator('.bk-info').nth(1).textContent();
  ok(infoB === `Projects — ${oc1.length} files · ${fmt(sum(oc1))} · 3 folders`, `the copy read (its drop zone opened by Enter): ${infoB}`);
  ok(asked.some((u) => /devcore-backup.*\.wasm/.test(u)) && !asked.some((u) => /hash\.worker/.test(u)), 'both read: the engine fetched, the hash worker not');

  // the answer, worked out here
  const missingFiles = ['aux.txt', 'what?.txt', 'film.mkv', 'Old/letter.docx', 'Travel/tickets.pdf', 'Travel/hotel.pdf', 'Travel/Maps/map.png'];
  const sameFiles = ['report.pdf', 'damaged.bin', 'grows.log', 'Report.doc', 'report.doc', 'README.md', 'Clock/a.jpg', 'Clock/b.jpg', 'Clock/c.jpg'];
  const extraFiles = ['extra.tmp', 'Archive/letter.docx', 'Camera/IMG_1.jpg', 'Camera/IMG_2.jpg'];
  const verdict = () => page.locator('.bk-verdict').textContent();
  ok(await verdict() === `The copy does not hold all of the original: 7 files (${fmt(sum(of(ORIG, missingFiles)))}) missing, 1 file changed and 2 files with another date.`, `the verdict: ${await verdict()}`);
  const table = async () => Object.fromEntries(await page.locator('.bk-table tr').evaluateAll((trs) => trs.map((tr) => [tr.dataset.key, tr.querySelector('td').textContent])));
  let t = await table();
  const want = {
    same: `9 files · ${fmt(sum(of(ORIG, sameFiles)))}`,
    missing: `7 files · ${fmt(sum(of(ORIG, missingFiles)))} · 3 whole folders`,
    changed: '1 file (another size: 1, other contents: 0)',
    date: '2 files of the same size (newer in the original: 0, in the copy: 2)',
    extra: `4 files · ${fmt(sum(of(COPY, extraFiles)))} · 2 whole folders`,
    moved: '1 file may have moved — compare the contents to know',
    renamed: '1 name (another case or Unicode form)',
    problems: '5 names',
    clock: '3 files — the copy’s dates 1 h ahead: counted as the same',
  };
  const bad = Object.entries(want).filter(([k, v]) => t[k] !== v).map(([k, v]) => `${k}: “${t[k]}” ≠ “${v}”`);
  ok(!bad.length && Object.keys(t).length === Object.keys(want).length, `the table, row by row ${bad.join(' | ') || JSON.stringify(t)}`);
  const notesText = (p = page) => p.locator('.note').allTextContents().then((x) => x.join(' | '));
  ok(/3 missing files have names the copy’s system may not hold/.test(await notesText()), 'the names that may be why three files are missing: said');

  // the lists: each opened from its row of the table
  const rows = (key) => page.locator(`#bk-${key} .bk-list > li`).evaluateAll((lis) => lis.map((li) => [...li.children].map((c) => c.textContent)));
  const open = async (key) => { await page.locator(`.bk-table tr[data-key="${key}"] a`).click(); await page.locator(`#bk-${key} .bk-list > li`).first().waitFor(); return rows(key); };
  const badge = (key) => page.locator(`#bk-${key} .bk-count`).textContent();
  let r = await rows('missing');
  ok(JSON.stringify(r.map((x) => x[0])) === JSON.stringify(['aux.txt', 'film.mkv', 'what?.txt', 'Empty/', 'Old/', 'Travel/']) && await badge('missing') === '6',
    `missing: the files, then the whole folders, in the order of the folder (${r.map((x) => x[0]).join(', ')})`);
  const rowOf = (rs, p) => rs.find((x) => x[0] === p) || [];
  ok(rowOf(r, 'Travel/')[1] === `The whole folder: 3 files · ${fmt(2000 + 2100 + 2200)}` && rowOf(r, 'Empty/')[1] === 'The whole folder: 0 files · 0 B' && rowOf(r, 'Old/')[1] === `The whole folder: 1 file · ${fmt(15000)}`,
    `a missing folder is one row with its files (${rowOf(r, 'Travel/')[1]}; ${rowOf(r, 'Empty/')[1]}; ${rowOf(r, 'Old/')[1]})`);
  ok(rowOf(r, 'aux.txt')[2] === 'Names Windows keeps for devices' && rowOf(r, 'what?.txt')[2] === 'Characters Windows does not allow' && rowOf(r, 'film.mkv')[2] === 'Files of 4 GB and more',
    'a missing file with a name the other system cannot hold says so');
  // dates as the page writes them (its own locale data and time zone)
  const W = Object.fromEntries(await page.evaluate((ms) => ms.map((m) => [m, new Date(m).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })]), [at(1), at(5), at(30), at(50), at(60), at(80), at(80, HOUR)]));
  const when = (ms) => W[ms];
  ok(rowOf(r, 'aux.txt')[1] === `300 B · ${when(at(60))}`, `a missing file's size and date (${rowOf(r, 'aux.txt')[1]})`);
  r = await open('changed');
  ok(r.length === 1 && r[0][0] === 'notes.txt' && r[0][1] === 'Another size' && r[0][2] === `Original: ${fmt(3000)} · ${when(at(5))}` && r[0][3] === `Copy: ${fmt(2900)} · ${when(at(5))}`, `changed: notes.txt, another size (${JSON.stringify(r)})`);
  r = await open('date');
  ok(JSON.stringify(r.map((x) => [x[0], x[1]])) === JSON.stringify([['budget.xlsx', 'Newer in the copy'], ['plan.docx', 'Newer in the copy']]) && r[1][2] === `Original: ${when(at(30))}` && r[1][3] === `Copy: ${when(at(1))}`,
    `another date only: budget.xlsx and plan.docx, newer in the copy (${JSON.stringify(r.map((x) => x.slice(0, 2)))})`);
  r = await open('extra');
  ok(JSON.stringify(r.map((x) => x[0])) === JSON.stringify(['extra.tmp', 'Archive/', 'Camera/']) && rowOf(r, 'Camera/')[1] === `The whole folder: 2 files · ${fmt(6100)}` && await badge('extra') === '3', `extra: ${r.map((x) => x[0]).join(', ')}`);
  await page.locator('.bk-table tr[data-key="moved"] a').click(); // no move proven yet: the row leads to the files that may have moved
  await page.locator('#bk-maybe .bk-list > li').first().waitFor();
  r = await rows('maybe');
  ok(r.length === 1 && r[0][0] === 'Old/letter.docx' && r[0][1] === 'In the copy at Archive/letter.docx' && await page.locator('#bk-maybe .bk-sec-title').textContent() === 'Maybe moved (the same name and size elsewhere)' && !await page.locator('#bk-moved').count(),
    `maybe moved before the contents are compared: Old/letter.docx → Archive/letter.docx (${JSON.stringify(r)})`);
  r = await open('renamed');
  ok(r.length === 1 && r[0][0] === 'README.md' && r[0][1] === 'In the copy: readme.md', `names written otherwise: README.md → readme.md (${JSON.stringify(r)})`);
  r = await open('problems');
  const probs = Object.fromEntries(r.map((x) => [x[0], x[1]]));
  ok(r.length === 5 && probs['aux.txt'] === 'Names Windows keeps for devices (AUX)' && probs['what?.txt'] === 'Characters Windows does not allow (?)' && probs['film.mkv'] === `Files of 4 GB and more (${fmt(5e9)})`
    && probs['Report.doc'] === 'Names that differ only in case (and “report.doc”)' && probs['report.doc'] === 'Names that differ only in case (and “Report.doc”)',
    `names Windows or Linux cannot hold, each with what is wrong and why (${JSON.stringify(probs)})`);
  r = await open('clock');
  ok(JSON.stringify(r.map((x) => x[0])) === JSON.stringify(['Clock/a.jpg', 'Clock/b.jpg', 'Clock/c.jpg']) && r[0][1] === `Original: ${when(at(80))}` && r[0][2] === `Copy: ${when(at(80, HOUR))}`, `off by the drive's clock: the three photos an hour apart (${r.map((x) => x[0]).join(', ')})`);
  const scrolled = await page.locator('#bk-clock').evaluate((d) => { const r2 = d.getBoundingClientRect(); return r2.top >= 0 && r2.top < innerHeight; });
  ok(scrolled, 'a row of the table brings its list into view');

  // the drive's clock not allowed for: the three photos are another date
  await page.getByText('Allow for a drive that keeps local time').click();
  await page.waitForFunction(() => /5 files with another date/.test(document.querySelector('.bk-verdict').textContent));
  t = await table();
  ok(t.date === '5 files of the same size (newer in the original: 0, in the copy: 5)' && !t.clock && t.same === `6 files · ${fmt(sum(of(ORIG, sameFiles)) - 3300)}`, `the clock not allowed for: 5 files of another date, no clock row (${t.date}; ${t.same})`);
  await page.getByText('Allow for a drive that keeps local time').click();
  await page.waitForFunction(() => /2 files with another date/.test(document.querySelector('.bk-verdict').textContent));
  ok((await table()).clock === want.clock, 'allowed for again: the clock row is back');

  // ------------------------------------------------------------------ the contents compared
  const dateB = page.locator('.bk-cbtns .btn').nth(0), allB = page.locator('.bk-cbtns .btn').nth(1);
  const datePairs = of(ORIG, ['plan.docx', 'budget.xlsx']), moveCands = [15000, 15000];
  const allPairs = of(ORIG, [...sameFiles, 'plan.docx', 'budget.xlsx']);
  ok(await dateB.textContent() === `Files whose dates differ (4 files, ${fmt(2 * sum(datePairs) + moveCands[0] + moveCands[1])})` && await allB.textContent() === `Every file (13 files, ${fmt(2 * sum(allPairs) + 30000)})`,
    `what each comparison reads, worked out here (${await dateB.textContent()}; ${await allB.textContent()})`);
  await allB.click();
  await page.waitForFunction(() => /^(Compared|Stopped)/.test(document.querySelectorAll('.bk-status')[2].textContent), null, { timeout: 60000 });
  const cst = await st.nth(2).textContent();
  ok(/^Compared 11 files \(.+ read in [\d.]+ s\): 8 the same, 2 with other contents, 1 could not be read; 1 file found moved\. 1 file changed since the folders were read — read them again\.$/.test(cst), `the contents compared: ${cst}`);
  ok(asked.some((u) => /hash\.worker/.test(u)), 'the hash worker fetched with the first comparison of the contents');
  ok(await verdict() === `The copy does not hold all of the original: 6 files (${fmt(sum(of(ORIG, missingFiles)) - 15000)}) missing, 3 files changed and 1 file that could not be read.`, `the verdict now: ${await verdict()}`);
  t = await table();
  ok(t.changed === '3 files (another size: 1, other contents: 2)' && t.moved === `1 file · ${fmt(15000)}` && t.datesame === '1 file' && t.unread === '1 file whose contents could not be compared' && t.date === 'none'
    && t.extra === `3 files · ${fmt(400 + 3000 + 3100)} · 2 whole folders`, `the table after the contents (${JSON.stringify(t)})`);
  r = await rows('changed');
  ok(JSON.stringify(r.map((x) => [x[0], x[1]])) === JSON.stringify([['budget.xlsx', 'Other contents, newer in the copy'], ['damaged.bin', 'Other contents'], ['notes.txt', 'Another size']]),
    `changed: the damaged copy found by its contents (${JSON.stringify(r.map((x) => x.slice(0, 2)))})`);
  ok(/1 file of the same size and date has other contents: the copy may be damaged/.test(await notesText()), 'a file of the same size and date with other contents: the copy may be damaged, said');
  r = await open('moved');
  ok(r.length === 1 && r[0][0] === 'Old/letter.docx' && r[0][1] === 'In the copy at Archive/letter.docx' && await page.locator('#bk-moved .bk-sec-title').textContent() === 'Moved in the copy (the same contents elsewhere)' && !await page.locator('#bk-maybe').count(),
    'moved: found by its contents (no longer “maybe”)');
  r = await rows('missing');
  ok(rowOf(r, 'Old/')[1] === `The whole folder: 1 file · ${fmt(15000)} (1 of them found elsewhere in the copy)`, `a missing folder whose file was found moved says so (${rowOf(r, 'Old/')[1]})`);
  r = await open('datesame');
  ok(r.length === 1 && r[0][0] === 'plan.docx', `the same contents, another date: plan.docx (${JSON.stringify(r)})`);
  r = await open('unread');
  ok(r.length === 1 && r[0][0] === 'grows.log', `not read: the file that changed since it was read (${JSON.stringify(r)})`);
  ok(await dateB.isDisabled() && await allB.isDisabled() && await allB.textContent() === 'Every file — all compared', `nothing left to compare: both buttons off (${await allB.textContent()})`);

  // ------------------------------------------------------------------ the report and the list
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const txtPath = await download(page, () => page.getByRole('button', { name: 'Save the report (.txt)' }).click());
  const txt = readFileSync(txtPath, 'utf8');
  ok(txtPath.endsWith(`backup-check-Projects-${today}.txt`) && txt.includes('\r\n') && !/[^\r]\n/.test(txt), `the report: named after the folder and the day, CRLF lines (${txtPath.split(/[\\/]/).pop()})`);
  const lines = txt.split('\r\n');
  ok(lines[0] === 'Backup check — SuperUtils' && lines[1] === `Original: Projects (${of1.length} files, ${fmt(sum(of1))} in 5 folders)` && lines[2] === `Copy:     Projects (${oc1.length} files, ${fmt(sum(oc1))} in 3 folders)`
    && lines[4] === 'Compared: names, sizes and dates; the contents (BLAKE3) of 11 files', `the report's head (${lines.slice(0, 6).join(' / ')})`);
  const want2 = [
    'Missing from the copy (6)', `  Travel/ — the whole folder: 3 files, ${fmt(6300)}`, '  Empty/ — the whole folder: 0 files, 0 B',
    `  aux.txt — 300 B, ${when(at(60))} — Names Windows keeps for devices`,
    'Changed (3)', `  damaged.bin — other contents: original ${fmt(7000)}, ${when(at(50))}; copy ${fmt(7000)}, ${when(at(50))}`,
    'The same contents, another date (1)', 'Extra in the copy (3)', 'Moved in the copy (the same contents elsewhere) (1)', '  Old/letter.docx → Archive/letter.docx',
    'Names written otherwise in the copy (1)', '  README.md → readme.md', 'Names Windows or Linux cannot hold (5)', '  Names that differ only in case: Report.doc (and “report.doc”)',
    'Not read (the contents could not be compared) (1)', '  grows.log', 'Off by the drive’s clock (the same size; counted as the same) (3)',
  ];
  const lack = want2.filter((x) => !lines.includes(x));
  ok(!lack.length, `the report's lists ${lack.length ? 'lack: ' + lack.join(' | ') : 'hold every difference'}`);
  const csvPath = await download(page, () => page.getByRole('button', { name: 'Save the list (.csv)' }).click());
  const csvText = readFileSync(csvPath, 'utf8');
  const csv = csvRows(csvText.replace(/^﻿/, ''));
  ok(csvText.startsWith('﻿') && csvPath.endsWith(`backup-check-Projects-${today}.csv`) && csv[0].join('|') === 'Status|Path in the original|Path in the copy|Size in the original|Size in the copy|Date in the original|Date in the copy|Note',
    'the list: a byte-order mark for Excel, its header');
  const by = (s) => csv.filter((x) => x[0] === s);
  const missCsv = by('Missing from the copy').map((x) => x[1]).sort();
  ok(JSON.stringify(missCsv) === JSON.stringify(missingFiles.filter((p) => p !== 'Old/letter.docx').sort()) && by('Missing from the copy (empty folder)').map((x) => x[1]).join() === 'Empty/',
    `the list: every missing file, also inside a missing folder, and the empty folder (${missCsv.join(', ')})`);
  const film = by('Missing from the copy').find((x) => x[1] === 'film.mkv');
  const stamp70 = await page.evaluate((m) => { const d = new Date(m), p2 = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; }, at(70));
  ok(film && film[3] === '5000000000' && film[5] === stamp70 && film[7] === 'Files of 4 GB and more', `a row's size in bytes and its date as a spreadsheet reads it (${film?.join('|')})`);
  ok(by('Changed: other contents').length === 2 && by('Changed: another size').length === 1 && by('Moved in the copy').map((x) => x[1] + '>' + x[2]).join() === 'Old/letter.docx>Archive/letter.docx'
    && by('Extra in the copy').length === 3 && csv.filter((x) => x[0].startsWith('Name: ')).length === 5 && by('Off by the drive’s clock').length === 3 && by('Not read').length === 1 && by('The same contents, another date').length === 1,
    `the list's other rows (${[...new Set(csv.slice(1).map((x) => x[0]))].join(', ')})`);

  // ------------------------------------------------------------------ Read it again: the missing folder copied since
  await page.evaluate((t91) => {
    const b = window.__bkB, t = window.__bkMake({ d: 'Travel', k: [{ f: 'tickets.pdf', s: 2000, t: t91, c: 16 }] });
    t.up = b; b.kids.push(t);
  }, at(91));
  await page.evaluate(() => { for (const el of document.querySelectorAll('.bk-status, .bk-verdict')) el.textContent = ''; }); // the old answer is not taken for the new one
  await page.getByRole('button', { name: 'Read it again' }).nth(1).click();
  await page.waitForFunction(() => /^Read in/.test(document.querySelectorAll('.bk-status')[1].textContent) && document.querySelector('.bk-verdict').textContent !== '');
  t = await table();
  // Travel/ is in the copy now with its tickets: its hotel and its Maps folder are missing; the letter's move is to be proven again
  ok(t.missing === `6 files · ${fmt(sum(of(ORIG, missingFiles)) - 2000)} · 3 whole folders` && t.moved === '1 file may have moved — compare the contents to know' && await page.locator('.bk-status').nth(2).textContent() === '',
    `read again: the copy as it is now, the contents to be compared again (${t.missing}; ${t.moved})`);
  ok(!page.errors.length, `no page errors ${page.errors.join(' | ')}`);

  // leaving lets go of the engine and the hash worker
  await page.goto(base + '#/zip');
  await page.waitForTimeout(300);
  const live = await page.evaluate(() => globalThis.__superutilsLive?.());
  ok(live && !live.workers && !(live.resources || []).some((x) => /devcore-backup|hash/.test(String(x))), `left: no worker, no engine kept (${JSON.stringify(live)})`);
  const held = await released(page, 'backup');
  ok(!held.length, `left: nothing kept (${held.length})`);

  // ------------------------------------------------------------------ Stop while the contents are compared
  const sp = await newPage({ viewport: { width: 1280, height: 900 } });
  await asOS(sp, 'linux');
  await sp.addInitScript(BUILD);
  await sp.goto(base + '#/backup');
  await sp.getByRole('button', { name: 'Choose the original', exact: true }).waitFor();
  const many = (seed) => D('Photos', Array.from({ length: 60 }, (_, i) => F(`p${String(i).padStart(2, '0')}.jpg`, 3000 + i, at(5), seed + i)));
  await sp.evaluate(([a, b]) => window.__bkPick(window.__bkMake(a, { fileDelay: 60 }), window.__bkMake(b, { fileDelay: 60 })), [many(100), many(100)]);
  await sp.getByRole('button', { name: 'Choose the original', exact: true }).click();
  await sp.waitForFunction(() => /^Read in/.test(document.querySelectorAll('.bk-status')[0].textContent), null, { timeout: 60000 });
  await sp.getByRole('button', { name: 'Choose the copy', exact: true }).click();
  await sp.waitForFunction(() => document.querySelector('.bk-verdict').textContent !== '', null, { timeout: 60000 });
  ok(/^The copy holds every file of the original \(60 files, .+\) — by names, sizes and dates — compare the contents to be sure to the byte\.$/.test(await sp.locator('.bk-verdict').textContent()), `60 photos, the same: ${await sp.locator('.bk-verdict').textContent()}`);
  await sp.locator('.bk-cbtns .btn').nth(1).click();
  await sp.waitForFunction(() => /^Reading both copies: [1-9]/.test(document.querySelectorAll('.bk-status')[2].textContent), null, { timeout: 60000 });
  await sp.getByRole('button', { name: 'Stop', exact: true }).last().click();
  await sp.waitForFunction(() => /^(Compared|Stopped)/.test(document.querySelectorAll('.bk-status')[2].textContent), null, { timeout: 60000 });
  const stopped = await sp.locator('.bk-status').nth(2).textContent();
  const k = Number((/compared (\d+) files?/.exec(stopped) || [])[1]);
  ok(/^Stopped: compared \d+ files? \(/.test(stopped) && k > 0 && k < 60 && /\d+ the same, 0 with other contents/.test(stopped), `Stop: what was compared so far (${stopped})`);
  const left = await sp.locator('.bk-cbtns .btn').nth(1).textContent();
  ok(new RegExp(`^Every file \\(${60 - k} files?, `).test(left), `then the rest is left to compare (${left})`);
  await sp.locator('.bk-cbtns .btn').nth(1).click();
  await sp.waitForFunction(() => /^Compared/.test(document.querySelectorAll('.bk-status')[2].textContent), null, { timeout: 120000 });
  ok(/^Compared 60 files .*: 60 the same, 0 with other contents\.$/.test(await sp.locator('.bk-status').nth(2).textContent()) && /every file the same to the byte/.test(await sp.locator('.bk-verdict').textContent()),
    `then all of them: ${await sp.locator('.bk-verdict').textContent()}`);
  // 50,000 files a side in 1,000 folders: the copy lacks 10 of them and has one other size
  await sp.evaluate(() => {
    const tree = (drop) => {
      const dirs = [{ kind: 'directory', name: 'Big', kids: [] }];
      for (let i = 1; i < 1000; i++) { const d = { kind: 'directory', name: 'd' + i, kids: [] }; dirs[(i * 7919) % i].kids.push(d); dirs.push(d); }
      for (let i = 0; i < 50000; i++) {
        if (drop && i % 5000 === 7) continue;
        const size = 1000 + i + (drop && i === 12345 ? 1 : 0), name = 'f' + i + '.jpg', lm = 1.7e12 + i * 1000;
        dirs[i % 1000].kids.push({ kind: 'file', name, async getFile() { return { size, lastModified: lm, name }; } });
      }
      for (const d of dirs) { const kids = d.kids; d.entries = async function* () { for (const k of kids) yield [k.name, k]; }; d.isSameEntry = async (h) => h === d; d.resolve = async () => null; }
      return dirs[0];
    };
    window.__bkPick(tree(false), tree(true));
  });
  const t0 = Date.now();
  await choose(sp);
  ok(await sp.locator('.bk-verdict').textContent() === `The copy does not hold all of the original: 10 files (${fmt([7, 5007, 15007, 25007, 35007, 45007, 10007, 20007, 30007, 40007].reduce((x, i) => x + 1000 + i, 0))}) missing and 1 file changed.`,
    `50,000 files a side read and compared in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${await sp.locator('.bk-verdict').textContent()}`);
  ok(!sp.errors.length, `Stop, 50,000 files: no page errors ${sp.errors.join(' | ')}`);
  await sp.close();

  // ------------------------------------------------------------------ the same folder twice; one inside the other; a level down
  const rel = await newPage({ viewport: { width: 1280, height: 900 } });
  await asOS(rel, 'linux');
  await rel.addInitScript(BUILD);
  await rel.goto(base + '#/backup');
  await rel.getByRole('button', { name: 'Choose the original', exact: true }).waitFor();
  await rel.evaluate((a) => { const h = window.__bkMake(a); window.__bkPick(h, h); }, ORIG);
  await choose(rel);
  ok(await rel.locator('.bk-status').nth(1).textContent() === 'This is the same folder as the original — choose its copy.' && await rel.locator('.bk-verdict').textContent() === '', 'the same folder twice: refused, nothing compared');
  // the copy inside the original: Home/Backup holds a copy of Home's other files
  const home = D('Home', [F('a.txt', 100, at(1), 31), D('Docs', [F('b.txt', 200, at(2), 32)]), D('Backup', [F('a.txt', 100, at(1), 31), D('Docs', [F('b.txt', 200, at(2), 32)])])]);
  await rel.evaluate((h) => { const root = window.__bkMake(h); window.__bkPick(root, window.__bkFind(root, ['Backup'])); }, home);
  await choose(rel);
  const notes = () => notesText(rel);
  ok(/^The copy holds every file of the original \(2 files,/.test(await rel.locator('.bk-verdict').textContent()) && (await notes()).includes('The copy is inside the original (Backup): it was left out of the original for the comparison.'),
    `the copy inside the original: left out of it, and said (${await rel.locator('.bk-verdict').textContent()})`);
  // the original inside the copy: Drive/Projects is the original, Drive holds its copy beside it
  const drive = D('Drive', [D('Projects', [F('x.txt', 300, at(3), 33)]), F('x.txt', 300, at(3), 33)]);
  await rel.evaluate((h) => { const root = window.__bkMake(h); window.__bkPick(window.__bkFind(root, ['Projects']), root); }, drive);
  await choose(rel);
  ok(/^The copy holds every file of the original \(1 file,/.test(await rel.locator('.bk-verdict').textContent()) && (await notes()).includes('The original is inside the copy (Projects): it was left out of the copy for the comparison.'),
    `the original inside the copy: left out of it, and said (${await rel.locator('.bk-verdict').textContent()})`);
  // the copy chosen a level too high (the drive): nothing matches, and the tab offers the folder of the same name
  const e = D('E', [D('Projects', ORIG.k), D('Music', [F('song.mp3', 4000, at(9), 34)])]);
  await rel.evaluate(([a, b]) => window.__bkPick(window.__bkMake(a), window.__bkMake(b)), [ORIG, e]);
  await choose(rel);
  ok(/Nothing matched — the copy holds a folder “Projects”: is that the copy\?/.test(await notes()), `a copy chosen a level too high: the folder of the original's name offered (${(await notes()).slice(0, 160)})`);
  await rel.getByRole('button', { name: 'Compare with E/Projects' }).click();
  await rel.waitForFunction(() => /holds every file/.test(document.querySelector('.bk-verdict').textContent));
  ok((await notes()).includes('The copy is compared from its folder E/Projects.'), `compared one level down: ${await rel.locator('.bk-verdict').textContent()}`);
  const rtxt = readFileSync(await download(rel, () => rel.getByRole('button', { name: 'Save the report (.txt)' }).click()), 'utf8');
  ok(rtxt.includes('Note:     The copy: compared from its folder Projects') && rtxt.includes(`Copy:     Projects (${files(ORIG).length} files,`), 'the report says the copy was compared from a folder of it');
  // a folder that cannot be read
  const closed = D('Docs', [F('a.txt', 10, at(1), 41), D('Private', [F('s.txt', 20, at(1), 42)], { x: 'deny' })]);
  await rel.evaluate(([a, b]) => window.__bkPick(window.__bkMake(a), window.__bkMake(b)), [closed, D('Docs', [F('a.txt', 10, at(1), 41)])]);
  await choose(rel);
  ok(/1 folder could not be read \(the system or the browser keeps them closed\), for example Docs\/Private\./.test(await rel.locator('.bk-status').first().textContent()) && await rel.locator('.bk-status').first().getAttribute('data-kind') === 'warn',
    `a folder the system keeps closed: named (${await rel.locator('.bk-status').first().textContent()})`);
  ok(!rel.errors.length, `relations: no page errors ${rel.errors.join(' | ')}`);
  await rel.close();

  // ------------------------------------------------------------------ dropped (handles, entries) and the webkitdirectory input
  const dp = await newPage({ viewport: { width: 1280, height: 900 } });
  await asOS(dp, 'linux');
  await dp.addInitScript(BUILD);
  await dp.goto(base + '#/backup');
  await dp.getByRole('button', { name: 'Choose the original', exact: true }).waitFor();
  const dropOn = (sel, spec, how) => dp.evaluate(([s, spec2, how2]) => {
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    const item = how2 === 'handle' ? { kind: 'file', getAsFileSystemHandle: () => Promise.resolve(window.__bkMake(spec2)), webkitGetAsEntry: () => null } : { kind: 'file', webkitGetAsEntry: () => window.__bkEntries(spec2) };
    Object.defineProperty(ev, 'dataTransfer', { value: { items: [item], types: ['Files'], files: [] } });
    document.querySelector(s).dispatchEvent(ev);
  }, [sel, spec, how]);
  await dropOn('.bk-slot:nth-child(1) .bk-drop', ORIG, 'handle');
  await dp.waitForFunction(() => /^Read in/.test(document.querySelectorAll('.bk-status')[0].textContent));
  await dropOn('.bk-slot:nth-child(2) .bk-drop', COPY, 'entry');
  await dp.waitForFunction(() => document.querySelector('.bk-verdict').textContent !== '', null, { timeout: 60000 });
  ok(/^The copy does not hold all of the original: 7 files/.test(await dp.locator('.bk-verdict').textContent()), `dropped: the original's handle, the copy's entries (${await dp.locator('.bk-verdict').textContent()})`);
  await dp.locator('.bk-cbtns .btn').nth(0).click();
  await dp.waitForFunction(() => /^Compared/.test(document.querySelectorAll('.bk-status')[2].textContent), null, { timeout: 60000 });
  ok(/^Compared 2 files .*: 1 the same, 1 with other contents; 1 file found moved\.$/.test(await dp.locator('.bk-status').nth(2).textContent()), `the files whose dates differ compared, read through a drop's entries (${await dp.locator('.bk-status').nth(2).textContent()})`);
  await dropOn('.card', ORIG, 'handle'); // on the tab, both folders chosen
  ok(await dp.locator('.bk-status').nth(1).textContent() === 'Drop a folder on “The original” or on “The copy”.', 'a folder dropped on the tab with both chosen: where to drop it, said');
  // the folder input (no File System Access): real folders, then the copy completed and read again
  await dp.evaluate(() => { window.showDirectoryPicker = undefined; });
  const mtime = new Date(Date.UTC(2026, 10, 2, 9, 0, 0));
  const put = (p, text) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, text); utimesSync(p, mtime, mtime); };
  const oDir = join(tmp, 'orig', 'Docs'), cDir = join(tmp, 'copy', 'Docs');
  put(join(oDir, 'a.txt'), 'alpha'); put(join(oDir, 'b.txt'), 'bravo'); put(join(oDir, 'Sub', 'c.txt'), 'charlie');
  put(join(cDir, 'a.txt'), 'alpha'); put(join(cDir, 'Sub', 'c.txt'), 'charlie');
  const pick = async (name, dir) => { const fc = dp.waitForEvent('filechooser'); await dp.getByRole('button', { name }).click(); await (await fc).setFiles(dir); };
  await pick('Choose another original', oDir);
  await dp.waitForFunction(() => /^Read in/.test(document.querySelectorAll('.bk-status')[0].textContent) && /^Docs/.test(document.querySelector('.bk-info').textContent));
  await pick('Choose another copy', cDir);
  await dp.waitForFunction(() => /^Docs/.test(document.querySelectorAll('.bk-info')[1].textContent) && document.querySelector('.bk-verdict').textContent !== '', null, { timeout: 60000 });
  ok(await dp.locator('.bk-verdict').textContent() === 'The copy does not hold all of the original: 1 file (5 B) missing.' && JSON.stringify((await dp.locator('#bk-missing .bk-path').allTextContents())) === '["b.txt"]',
    `the folder input: real folders compared (${await dp.locator('.bk-verdict').textContent()})`);
  put(join(cDir, 'b.txt'), 'bravo');
  const fc2 = dp.waitForEvent('filechooser');
  await dp.getByRole('button', { name: 'Read it again' }).nth(1).click();
  await (await fc2).setFiles(cDir);
  await dp.waitForFunction(() => /holds every file/.test(document.querySelector('.bk-verdict').textContent), null, { timeout: 60000 });
  await dp.locator('.bk-cbtns .btn').nth(1).click();
  await dp.waitForFunction(() => /^Compared/.test(document.querySelectorAll('.bk-status')[2].textContent), null, { timeout: 60000 });
  ok(await dp.locator('.bk-verdict').textContent() === 'The copy holds every file of the original (3 files, 17 B) — every file the same to the byte.', `read again through the input, then every file compared (${await dp.locator('.bk-verdict').textContent()})`);
  ok(!dp.errors.length, `drops and the input: no page errors ${dp.errors.join(' | ')}`);
  await dp.close();

  // ------------------------------------------------------------------ Windows: its separator in the lists and the report
  const win = await newPage({ viewport: { width: 1280, height: 900 } });
  await asOS(win, 'windows');
  await win.addInitScript(BUILD);
  await win.goto(base + '#/backup');
  await win.getByRole('button', { name: 'Choose the original', exact: true }).waitFor();
  await win.evaluate(([a, b]) => window.__bkPick(window.__bkMake(a), window.__bkMake(b)), [ORIG, COPY]);
  await choose(win);
  const wrows = await win.locator('#bk-missing .bk-path').allTextContents();
  const wtxt = readFileSync(await download(win, () => win.getByRole('button', { name: 'Save the report (.txt)' }).click()), 'utf8');
  ok(wrows.includes('Travel\\') && wtxt.includes('  Travel\\ — the whole folder: 3 files') && wtxt.includes('  Old\\ — the whole folder: 1 file'), `Windows: paths with “\\” in the lists and the report (${wrows.join(', ')})`);
  await win.close();

  // ------------------------------------------------------------------ WCAG 2.2 A / AA, both themes
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await asOS(ax, 'linux');
    await ax.addInitScript(BUILD);
    await ax.goto(base + '#/backup');
    await ax.getByRole('button', { name: 'Choose the original', exact: true }).waitFor();
    await ax.evaluate(([a, b]) => window.__bkPick(window.__bkMake(a), window.__bkMake(b)), [ORIG, COPY]);
    await choose(ax);
    await ax.locator('#bk-problems > summary').click();
    await ax.addScriptTag({ content: AXE });
    const v = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!v.length, `WCAG 2.2 A / AA, ${scheme}: ${v.join(' | ') || 'no violations'}`);
    await ax.close();
  }
  await pcOnlyOnPhone({ base, page: newPage, devices, ok }, 'backup');
};
