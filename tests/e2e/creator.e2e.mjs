// PDF / EPUB Creator (#/creator, PC only; potentials #72) end to end: typing with the keys and the toolbar (styles, bold, italic, a link,
// centring, lists with a level inside, a numbered list, a table with rows and columns added and taken away, a page break at the top level,
// undo and redo); pictures chosen (a JPEG kept byte for byte, one turned by its EXIF made upright, a HEIC made a JPEG), sized, described and
// removed; pastes from Word, Google Docs, a picture on the clipboard, plain text; another PDF's pages chosen and put in (as pages of their
// own, in the order typed; a password-protected one as pictures); Save as PDF read back by MuPDF (the pages in order, the grafted pages' text
// exactly the source's, links, bookmarks, metadata, page numbers on the text's pages only); Save as EPUB (its chapters, pictures, cover,
// epubcheck) and "Read it here"; a draft saved, a new document, the draft opened again (the same EPUB comes of it); Markdown and text opened;
// the document kept while the page is open; leaving the tab lets every blob URL go; the page asks before it is closed with changes not
// saved; WCAG 2.2 A / AA in both themes; the phone.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync, strFromU8 } from 'fflate';
import { execFileSync } from '../lib/child.mjs';
import { pcOnlyOnPhone } from './_pconly.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FX = (p) => fileURLToPath(new URL(`../fixtures/${p}`, import.meta.url));
const jar = process.env.EPUBCHECK || ['/opt/epubcheck', '/opt/epubcheck-dl'].flatMap((d) => (existsSync(d) ? readdirSync(d).map((x) => `${d}/${x}/epubcheck.jar`).concat(`${d}/epubcheck.jar`) : [])).find((x) => existsSync(x));
const java = (() => { try { execFileSync('java', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const norm = (s) => s.replace(/\s+/g, ' ').trim();

export default async (ctx) => {
  const { base, page: newPage, ok, download, tmp, released, info } = ctx;
  const mupdf = await import('mupdf');
  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const dialogs = [];
  page.on('dialog', async (d) => { dialogs.push(`${d.type()}: ${d.message()}`); await (page.acceptNext || d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {}); });
  await page.goto(`${base}#/creator`);
  const ed = page.locator('.dc-page');
  await ed.waitFor();
  const html = () => ed.evaluate((e) => e.innerHTML);
  const text = () => ed.evaluate((e) => e.innerText);
  const status = () => page.locator('.dc-status').textContent();
  const tool = (name) => page.locator('.dc-toolbar').getByRole('button', { name, exact: true });
  const bumped = (k, n) => page.waitForFunction(([k, n]) => +(document.querySelector('.dc-page')?.dataset[k] || 0) >= n, [k, n], { timeout: 90000 });
  const count = (k) => ed.evaluate((e, k) => +(e.dataset[k] || 0), k);
  const settle = () => page.waitForTimeout(250); // the document is taken in 150 ms after a change
  /** select `str` in the document (its `occ`-th occurrence) */
  const select = async (str, occ = 0) => {
    const r = await page.evaluate(([str, occ]) => {
      const e = document.querySelector('.dc-page'); e.focus();
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n, k = 0;
      while ((n = w.nextNode())) { const i = n.data.indexOf(str); if (i >= 0 && k++ === occ) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + str.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; } }
      return false;
    }, [str, occ]);
    await page.waitForTimeout(60);
    return r;
  };
  /** the caret at the end of the document (Ctrl+End, as a person would) */
  const caretEnd = async () => { await ed.focus(); await page.keyboard.press('Control+End'); await page.waitForTimeout(60); };
  const paste = async (items) => {
    const n = await count('pasted');
    await ed.evaluate((e, items) => {
      const dt = new DataTransfer();
      for (const [type, data] of Object.entries(items.data || {})) dt.setData(type, data);
      for (const f of items.files || []) { const b = Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)); dt.items.add(new File([b], f.name, { type: f.type })); }
      e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, items);
    await bumped('pasted', n + 1); await settle();
  };
  const b64 = (p) => readFileSync(p).toString('base64');
  /** a setting's box or list in the Save card, by its label */
  const setting = (label) => page.locator('.dc-settings .field').filter({ has: page.locator('.field-label', { hasText: new RegExp(`^${label}$`) }) }).locator('select, input');

  // ---------------------------------------------------------------- opening
  ok(await ed.getAttribute('role') === 'textbox' && await ed.getAttribute('aria-multiline') === 'true' && await ed.getAttribute('aria-label') === 'Your document' && await ed.getAttribute('contenteditable') === 'true',
    'the document is an editable text box named "Your document"');
  ok(await ed.evaluate((e) => e.hasAttribute('data-empty') && getComputedStyle(e, '::before').content.includes('paste from Word')), 'an empty document shows what to do in it');
  ok(/^0 words/.test(await status()), `the line under it: ${await status()}`);
  const stops = await page.locator('.dc-toolbar button').evaluateAll((bs) => bs.filter((b) => b.tabIndex === 0).length);
  ok(await page.locator('.dc-toolbar').getAttribute('role') === 'toolbar' && stops === 1, `the toolbar: one stop for Tab among its buttons (${stops})`);
  await tool('Bold').focus(); await page.keyboard.press('ArrowRight');
  ok(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Italic', 'the arrow keys move through the toolbar');
  await page.keyboard.press('End');
  ok(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Redo', 'End: its last button');

  // ---------------------------------------------------------------- typing, styles and marks
  await ed.click();
  await page.keyboard.type('The garden report');
  await page.locator('.dc-toolbar select').selectOption('h1');
  await page.keyboard.press('End'); await page.keyboard.press('Enter');
  await page.keyboard.type('Roses grew ');
  await page.keyboard.press('Control+b'); await page.keyboard.type('very well'); await page.keyboard.press('Control+b');
  await page.keyboard.type(' this year, and so did ');
  await page.keyboard.press('Control+i'); await page.keyboard.type('the tulips'); await page.keyboard.press('Control+i');
  await page.keyboard.type('.');
  await settle();
  let h = await html();
  ok(/<h1>The garden report<\/h1>/.test(h) && /<b>very well<\/b>/.test(h) && /<i>the tulips<\/i>/.test(h), `a heading chosen in the list; bold and italic with Ctrl+B and Ctrl+I (${h.slice(0, 200)})`);
  ok(!(await ed.evaluate((e) => e.hasAttribute('data-empty'))) && /^14 words/.test(await status()), `the words counted as typed: ${await status()}`);
  await select('well'); await page.waitForTimeout(100);
  ok(await tool('Bold').getAttribute('aria-pressed') === 'true' && await tool('Italic').getAttribute('aria-pressed') === 'false', 'the toolbar shows the marks where the caret is (Bold pressed in bold text)');
  ok(await page.locator('.dc-toolbar select').inputValue() === 'div', 'the style list: Paragraph in a paragraph');
  await select('Roses'); await tool('Centre').click(); await settle();
  ok(await ed.evaluate((e) => [...e.querySelectorAll('div, p')].find((x) => x.textContent.startsWith('Roses'))?.style.textAlign) === 'center', 'Centre centres the paragraph');
  await select('so did'); await tool('Underline').click(); await settle();
  ok(/<u>so did<\/u>/.test(await html()), 'Underline on a selection');

  // a link: on selected words (Ctrl+K), and typed where the caret is
  await caretEnd(); await page.keyboard.press('Enter'); await page.keyboard.type('See the garden site or write to ');
  await select('the garden site'); await page.keyboard.press('Control+k');
  ok(await page.locator('.dc-bar[aria-label="Link"]').isVisible(), 'Ctrl+K opens the link bar');
  await page.keyboard.type('example.org/garden'); await page.keyboard.press('Enter'); await settle();
  await caretEnd(); await page.keyboard.press('Control+k'); await page.keyboard.type('nowhere'); await page.keyboard.press('Enter');
  ok(/web address/.test(await page.locator('.dc-bar[aria-label="Link"] .err-text').textContent()), 'what is no address is said, and no link is made');
  await page.locator('.dc-bar[aria-label="Link"] input').fill('head@example.org'); await page.keyboard.press('Enter'); await settle();
  h = await html();
  ok(/<a href="https:\/\/example\.org\/garden">the garden site<\/a>/.test(h) && /<a href="mailto:head@example\.org">head@example\.org<\/a>/.test(h), `a site made https://, an e-mail address mailto: (${h.match(/<a [^>]*>[^<]*<\/a>/g)})`);

  // lists: bulleted with a level inside (Tab, Shift+Tab), numbered; Enter on an empty item leaves the list
  await caretEnd(); await page.keyboard.press('Enter');
  await tool('Bulleted list').click();
  await page.keyboard.type('Red'); await page.keyboard.press('Enter'); await page.keyboard.press('Tab'); await page.keyboard.type('Dark red');
  await page.keyboard.press('Enter'); await page.keyboard.press('Shift+Tab'); await page.keyboard.type('White');
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  await tool('Numbered list').click();
  await page.keyboard.type('Water'); await page.keyboard.press('Enter'); await page.keyboard.type('Prune'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  await page.keyboard.type('Counts:');
  await settle();
  const lists = await ed.evaluate((e) => {
    const ul = e.querySelector('ul'), ol = e.querySelector('ol');
    const inner = ul?.querySelector(':scope ul li');
    return { top: ul ? [...ul.children].filter((c) => c.localName === 'li').map((li) => li.firstChild?.textContent) : [], inner: inner?.textContent, ol: ol ? [...ol.children].map((li) => li.textContent) : [],
      after: [...e.querySelectorAll('div')].find((d) => d.textContent === 'Counts:')?.closest('li') ? 'inside' : 'outside' };
  });
  ok(JSON.stringify(lists.top) === '["Red","White"]' && lists.inner === 'Dark red' && JSON.stringify(lists.ol) === '["Water","Prune"]' && lists.after === 'outside',
    `a bulleted list with a level inside it (Tab / Shift+Tab), a numbered list, and Enter twice leaves it (${JSON.stringify(lists)})`);

  // a table: put after the paragraph, rows and columns added and taken away from its bar
  await tool('Table').click(); await settle();
  ok(await ed.evaluate((e) => { const t = e.querySelector('table'); return !!t && !t.closest('li') && t.rows.length === 3 && t.rows[0].cells.length === 3 && t.rows[0].cells[0].localName === 'th'; }), 'Table puts a table of three columns with a header row at the top level');
  await ed.locator('table td').first().click(); await page.keyboard.type('Rose'); await page.keyboard.press('Tab'); await page.keyboard.type('12');
  ok(await page.locator('.dc-bar[aria-label="The table"]').isVisible(), 'the table\'s bar is shown while the caret is in a cell');
  await ed.locator('table td').first().click();
  await page.locator('.dc-bar[aria-label="The table"]').getByRole('button', { name: 'Row below' }).click();
  await page.locator('.dc-bar[aria-label="The table"]').getByRole('button', { name: 'Column right' }).click();
  await ed.locator('table th').nth(2).click();
  await page.locator('.dc-bar[aria-label="The table"]').getByRole('button', { name: 'Delete column' }).click();
  await settle();
  const shape = await ed.evaluate((e) => { const t = e.querySelector('table'); return [t.rows.length, ...[...t.rows].map((r) => r.cells.length)]; });
  ok(JSON.stringify(shape) === '[4,3,3,3,3]', `a row and a column added, a column deleted (rows and their cells: ${shape})`);
  ok(await ed.evaluate((e) => e.querySelector('table').rows[1].cells[0].textContent === 'Rose'), 'what was typed in the cells is kept');

  // a page break at the top level, after a list; undo and redo
  await select('Prune');
  await tool('Page break').click(); await page.keyboard.type('Second part follows.'); await settle();
  const pb = await ed.evaluate((e) => { const b = e.querySelector('.cr-break'); return { inList: !!b?.closest('li, ol, ul'), next: b?.nextElementSibling?.textContent }; });
  ok(pb.next === 'Second part follows.' && !pb.inList, `a page break with the caret in a list goes after the list, and typing goes on after it (${JSON.stringify(pb)})`);
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await settle();
  ok(await ed.locator('.cr-break').count() === 0 && !(await text()).includes('Second part'), 'Ctrl+Z undoes the text and the page break');
  await tool('Redo').click(); await settle();
  ok(await ed.locator('.cr-break').count() === 1, 'Redo puts the page break back');
  await tool('Redo').click(); await settle();
  ok((await text()).includes('Second part follows.'), '… and the text after it');

  // ---------------------------------------------------------------- pictures: chosen (the camera beside the picker), made fit, sized, described
  await caretEnd(); await page.keyboard.press('Enter');
  await tool('Insert picture').click();
  const panel = page.locator('.dc-panel:not([hidden])');
  ok(await panel.getByRole('button', { name: 'Use webcam' }).isVisible(), 'Insert picture: a picker with the webcam beside it');
  await panel.locator('input[type=file]').setInputFiles([FX('gif/blue.jpg'), FX('images/coffee-orientation6.jpg'), FX('images/pug.heic')]);
  await bumped('pictures', 1); await settle();
  const pics = await ed.evaluate(async (e) => Promise.all([...e.querySelectorAll('img[data-pic]')].map(async (im) => { await im.decode().catch(() => {}); const b = await (await fetch(im.src)).blob(); return { w: im.naturalWidth, h: im.naturalHeight, type: b.type, size: b.size }; })));
  ok(pics.length === 3 && await panel.count() === 0, `three pictures put in, the panel closed (${pics.length})`);
  ok(pics[0]?.w === 1000 && pics[0]?.h === 500 && pics[0]?.type === 'image/jpeg' && pics[0]?.size === readFileSync(FX('gif/blue.jpg')).length, `a JPEG kept byte for byte (${JSON.stringify(pics[0])})`);
  ok(pics[1]?.w === 600 && pics[1]?.h === 400 && pics[1]?.type === 'image/jpeg', `a photo turned by its EXIF made upright (${JSON.stringify(pics[1])})`);
  ok(pics[2]?.type === 'image/jpeg' && pics[2]?.w > 0, `a HEIC photo made a JPEG (${JSON.stringify(pics[2])})`);
  await ed.locator('img[data-pic]').first().click();
  const pbar = page.locator('.dc-bar[aria-label="The picture chosen"]');
  ok(await pbar.isVisible(), 'a click on a picture shows its bar');
  await pbar.getByRole('radio', { name: 'Half' }).click();
  await pbar.getByRole('textbox').fill('A blue band');
  await ed.locator('img[data-pic]').nth(2).click();
  await page.locator('.dc-bar[aria-label="The picture chosen"]').getByRole('button', { name: 'Remove picture' }).click(); await settle();
  const after = await ed.evaluate((e) => [...e.querySelectorAll('img[data-pic]')].map((im) => [im.className.replace(/\s*sel\s*/, ''), im.alt]));
  ok(JSON.stringify(after) === '[["w50","A blue band"],["",""]]', `sized "Half", described, and the third removed (${JSON.stringify(after)})`);

  // ---------------------------------------------------------------- pastes
  await caretEnd(); await page.keyboard.press('Enter');
  await paste({ data: { 'text/html': readFileSync(FX('creator/word.html'), 'utf8'), 'text/plain': 'Quarterly report' } });
  h = await html();
  ok(/<h1>Quarterly report<\/h1>/.test(h) && /<ol start="3"><li>Feed<\/li><\/ol>/.test(h) && /<blockquote>/.test(h) && /<td colspan="2">All of them: 42<\/td>/.test(h) && /H<sub>2<\/sub>O/.test(h),
    'a paste from Word: its title a heading, its numbered list going on at 3, the quote, the table, H₂O');
  ok(/pictures on your computer/.test(await page.locator('.dc-said').textContent()), `the picture Word copies as a file is said (${await page.locator('.dc-said').textContent()})`);
  await caretEnd(); await page.keyboard.press('Enter');
  await paste({ data: { 'text/html': readFileSync(FX('creator/gdocs.html'), 'utf8'), 'text/plain': 'Garden notes' } });
  h = await html();
  ok(/<h1>Garden notes<\/h1>/.test(h) && /<strong><em>both<\/em><\/strong>/.test(h) && /<s>struck<\/s>/.test(h), 'a paste from Google Docs: its heading and marks from its styles');
  ok(/website/.test(await page.locator('.dc-said').textContent()), 'its picture on Google\'s server is said, not fetched');
  // a picture on the clipboard (a screenshot), and a web page's text with a picture inside it as data
  const before = await ed.locator('img[data-pic]').count();
  await caretEnd(); await page.keyboard.press('Enter');
  await paste({ files: [{ name: 'image.png', type: 'image/png', b64: b64(FX('images/coffee.png')) }] });
  const png = readFileSync(FX('images/coffee.png')).toString('base64');
  await caretEnd(); await page.keyboard.press('Enter');
  await paste({ data: { 'text/html': `<p>A cup:</p><p><img src="data:image/png;base64,${png}" alt="Coffee"></p>`, 'text/plain': 'A cup:' } });
  ok(await ed.locator('img[data-pic]').count() === before + 2 && await ed.locator('img[alt="Coffee"][data-pic]').count() === 1, 'a picture pasted on its own, and one inside pasted HTML, become the document\'s pictures');
  await caretEnd(); await page.keyboard.press('Enter');
  await paste({ data: { 'text/plain': 'First pasted line.\n\nSecond pasted line.' } });
  ok(await ed.evaluate((e) => [...e.querySelectorAll('div')].filter((d) => /^(First|Second) pasted line\.$/.test(d.textContent)).length === 2), 'plain text: a paragraph a block of lines');

  // ---------------------------------------------------------------- another PDF's pages: chosen and put in
  await caretEnd(); await page.keyboard.press('Enter'); await page.keyboard.type('The register follows.');
  await tool('Insert a PDF').click();
  await page.locator('.dc-panel:not([hidden]) input[type=file]').setInputFiles(FX('pdf/federal-register-3p.pdf'));
  const tiles = page.locator('.dc-panel:not([hidden]) .dc-tile');
  await tiles.first().waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.querySelectorAll('.dc-panel:not([hidden]) .dc-tile canvas').length === 3, null, { timeout: 60000 });
  ok(await tiles.count() === 3, 'its three pages shown small, all chosen');
  await page.locator('.dc-panel:not([hidden])').getByRole('textbox', { name: 'Pages, as numbers and ranges' }).fill('3, 1');
  const line = await page.locator('.dc-panel:not([hidden]) [role=status].muted').textContent();
  const pressed = await tiles.evaluateAll((ts) => ts.map((t) => t.getAttribute('aria-pressed')));
  ok(/^pages 3, 1 of 3 — put in as pages of their own/.test(line) && JSON.stringify(pressed) === '["true","false","true"]', `pages typed "3, 1": in that order (${line}; ${pressed})`);
  const embedded = await count('embedded');
  await page.locator('.dc-panel:not([hidden])').getByRole('button', { name: 'Insert into the document' }).click();
  await bumped('embedded', embedded + 1); await settle();
  const block = ed.locator('.cr-pdf').first();
  await page.waitForFunction(() => document.querySelectorAll('.dc-page .cr-pdf .dc-pdf-thumbs canvas').length === 2, null, { timeout: 60000 });
  ok(/federal-register-3p\.pdf — pages 3, 1 of 3 · as pages of their own/.test(norm(await block.textContent())) && await block.getAttribute('contenteditable') === 'false', `the PDF's block in the document: its name, pages and kind, its pages small (${norm(await block.textContent())})`);
  await block.getByRole('button', { name: 'Change pages' }).click();
  await page.locator('.dc-panel:not([hidden]) .dc-tile').first().waitFor();
  ok(JSON.stringify(await page.locator('.dc-panel:not([hidden]) .dc-tile').evaluateAll((ts) => ts.map((t) => t.getAttribute('aria-pressed')))) === '["true","false","true"]', 'Change pages opens with its pages chosen');
  await page.locator('.dc-panel:not([hidden])').getByRole('button', { name: 'Close' }).click();
  // a protected PDF: its password asked for; put in as pictures
  await caretEnd(); await page.keyboard.press('Enter'); await page.keyboard.type('A protected page:');
  await tool('Insert a PDF').click();
  await page.locator('.dc-panel:not([hidden]) input[type=file]').setInputFiles(FX('pdf/aes256-asdfzxcv.pdf'));
  const pw = page.locator('.dc-panel:not([hidden]) .pdf-pw input');
  await pw.waitFor({ timeout: 30000 });
  await pw.fill('asdfzxcv'); await pw.press('Enter');
  await page.locator('.dc-panel:not([hidden]) .dc-tile').first().waitFor({ timeout: 60000 });
  await page.locator('.dc-panel:not([hidden])').getByRole('radio', { name: 'As pictures in the text' }).click();
  await page.locator('.dc-panel:not([hidden])').getByRole('button', { name: 'Insert into the document' }).click();
  await bumped('embedded', embedded + 2); await settle();
  ok(/aes256-asdfzxcv\.pdf — its page · as pictures in the text/.test(norm(await ed.locator('.cr-pdf').nth(1).textContent())), `a password-protected PDF opened with its password and put in as a picture (${norm(await ed.locator('.cr-pdf').nth(1).textContent())})`);
  await caretEnd(); await page.keyboard.press('Enter'); await page.keyboard.type('The end.'); await settle();
  info(`the document: ${await status()}`);
  ok(/4 pictures · 2 PDFs \(3 pages\)/.test(await status()), `the line under it counts the pictures and the PDFs' pages (${await status()})`);

  // ---------------------------------------------------------------- Save as PDF, read back
  await setting('Title').fill('The garden report');
  await setting('Author').fill('A. Gardener');
  await setting('Page numbers').selectOption('of');
  const pdfPath = await download(page, () => page.getByRole('button', { name: 'Save as PDF' }).click());
  const res = await page.locator('.dc-result .note-ok').textContent();
  ok(/^The garden report\.pdf — \d+ pages \(2 from other PDFs\)/.test(res), `Save as PDF: ${res}`);
  const doc = mupdf.Document.openDocument(readFileSync(pdfPath), 'application/pdf');
  const n = doc.countPages(), texts = [];
  for (let i = 0; i < n; i++) texts.push(doc.loadPage(i).toStructuredText().asText());
  const src = mupdf.Document.openDocument(readFileSync(FX('pdf/federal-register-3p.pdf')), 'application/pdf');
  const s3 = norm(src.loadPage(2).toStructuredText().asText()), s1 = norm(src.loadPage(0).toStructuredText().asText());
  const at3 = texts.findIndex((t) => norm(t) === s3), at1 = texts.findIndex((t) => norm(t) === s1);
  ok(at3 > 0 && at1 === at3 + 1, `the register's pages 3 and 1 in that order, their text exactly the source's (pages ${at3 + 1} and ${at1 + 1} of ${n})`);
  ok(/The garden report/.test(texts[0]) && /Roses grew very well this year, and so did the tulips\./.test(norm(texts[0])), 'the text\'s first page: the heading and the paragraph, the words as typed (no-break spaces made spaces)');
  const own = texts.map((t, i) => i).filter((i) => i !== at3 && i !== at1);
  ok(own.every((i) => norm(texts[i]).includes(`Page ${i + 1} of ${n}`)) && !norm(texts[at3]).includes(`Page ${at3 + 1} of`), 'page numbers "Page i of n" on the text\'s pages only — the register\'s pages counted, not numbered');
  const before3 = norm(texts.slice(0, at3).join(' ')), after1 = norm(texts.slice(at1 + 1).join(' '));
  ok(/The register follows\./.test(before3) && /A protected page:/.test(after1) && /The end\./.test(after1), 'the text before and after the register where it was put in');
  ok(norm(texts.slice(at1 + 1).join(' ')).includes('A protected page') && !norm(texts.join(' ')).includes('pdf encryption test'), 'the protected PDF\'s page is a picture in the text (none of its words in the text)');
  const links = doc.loadPage(0).getLinks().map((l) => l.getURI());
  ok(links.includes('https://example.org/garden') && links.includes('mailto:head@example.org'), `the links work in the PDF (${links.join(' ')})`);
  const outline = (doc.loadOutline() || []).map((o) => o.title);
  ok(outline.includes('The garden report') && outline.includes('Quarterly report') && outline.includes('Garden notes'), `the headings are its bookmarks (${outline.join(' | ')})`);
  ok(doc.getMetaData('info:Title') === 'The garden report' && doc.getMetaData('info:Author') === 'A. Gardener', `its title and author (${doc.getMetaData('info:Title')} · ${doc.getMetaData('info:Author')})`);
  const imgs = texts.map((_, i) => JSON.parse(doc.loadPage(i).toStructuredText('preserve-images').asJSON()).blocks.filter((b) => b.type === 'image').length);
  ok(imgs.reduce((a, b) => a + b, 0) >= 5, `the pictures are in it: ${imgs.reduce((a, b) => a + b, 0)} (blue band, coffee upright, two pasted, the protected page)`);
  ok(/saved$/.test(await status()), `the line under the document says it is saved (${await status()})`);

  // ---------------------------------------------------------------- Save as EPUB
  const epubPath = await download(page, () => page.getByRole('button', { name: 'Save as EPUB' }).click());
  const eres = await page.locator('.dc-result .note-ok').textContent();
  const z = unzipSync(new Uint8Array(readFileSync(epubPath)));
  const files = Object.keys(z), opf = strFromU8(z['OEBPS/content.opf'] || new Uint8Array());
  const chapters = files.filter((f) => /OEBPS\/c\d+\.xhtml$/.test(f)).sort();
  const book = chapters.map((f) => strFromU8(z[f])).join('\n');
  ok(files[0] === 'mimetype' && /<dc:title>The garden report<\/dc:title>/.test(opf) && /<dc:creator>A\. Gardener<\/dc:creator>/.test(opf), `Save as EPUB: ${eres}`);
  ok(chapters.length === 5 && eres.includes(' — 5 chapters'), `a chapter at each first-level heading and at the page break (${chapters.length})`);
  ok(/<a href="https:\/\/example\.org\/garden">the garden site<\/a>/.test(book) && /<strong>very well<\/strong>/.test(book) && /<ol start="3">/.test(book), 'the chapters hold the text with its marks, links and lists');
  ok(files.filter((f) => /^OEBPS\/images\/pdf-/.test(f)).length === 3 && files.some((f) => /cover/.test(f)), `the PDFs' pages are pictures in it (3), and a cover (${files.filter((f) => /images\//.test(f)).length} pictures)`);
  if (jar && java) {
    const rep = `${epubPath}.json`;
    try { execFileSync('java', ['-jar', jar, epubPath, '--json', rep], { stdio: 'ignore', timeout: 180000 }); } catch { /* exit 1 when it found something */ }
    const msgs = (JSON.parse(readFileSync(rep, 'utf8')).messages || []).filter((x) => x.severity !== 'USAGE' && x.severity !== 'INFO');
    ok(!msgs.length, `epubcheck: no error and no warning ${msgs.slice(0, 3).map((x) => `${x.ID} ${x.message}`).join(' | ')}`);
  } else info('epubcheck not installed: skipped');

  // ---------------------------------------------------------------- "Read it here"; the document kept while the page is open
  const kept = norm(await text());
  await page.getByRole('button', { name: 'Read it here' }).click();
  await page.waitForFunction(() => location.hash === '#/ebook');
  await page.locator('.ebr-title').filter({ hasText: 'The garden report' }).waitFor({ timeout: 60000 });
  ok(true, '"Read it here" opens the EPUB in the EPUB Reader');
  await page.evaluate(() => { location.hash = '#/creator'; });
  await ed.waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.dc-page .cr-pdf .dc-pdf-thumbs canvas').length === 3, null, { timeout: 60000 });
  const back = await ed.evaluate(async (e) => Promise.all([...e.querySelectorAll('img[data-pic]')].map((im) => im.decode().then(() => im.naturalWidth, () => 0))));
  ok(norm(await text()) === kept && back.length === 4 && back.every((w) => w > 0), `back in the tab: the document as it was, its pictures shown (${back})`);
  ok(await setting('Author').inputValue() === 'A. Gardener' && /saved$/.test(await status()), 'its title, author and settings too, and that it is saved');

  // ---------------------------------------------------------------- a draft: saved, a new document, opened again
  await setting('Font').selectOption('sans');
  await setting('Text size').selectOption('12');
  const draftPath = await download(page, () => page.getByRole('button', { name: 'Save draft' }).click());
  const draft = readFileSync(draftPath, 'utf8');
  ok(/<meta name="generator" content="SuperUtils PDF \/ EPUB Creator">/.test(draft) && (draft.match(/<img [^>]*src="data:image\//g) || []).length === 4 && (draft.match(/<script type="application\/pdf"/g) || []).length === 2,
    `Save draft: one .html with the pictures and the PDFs inside (${draftPath.split(/[\\/]/).pop()})`);
  const kept2 = [...draft.matchAll(/<script type="application\/pdf"[^>]*>([^<]*)<\/script>/g)].map((m) => mupdf.Document.openDocument(Buffer.from(m[1].trim(), 'base64'), 'application/pdf'));
  ok(kept2.length === 2 && kept2.every((d) => !d.needsPassword()) && /"font":"sans"/.test(draft.replace(/&quot;/g, '"')), 'the draft keeps the settings — and the protected PDF without its password');
  dialogs.length = 0;
  await page.getByRole('button', { name: 'New', exact: true }).click(); await settle();
  ok(!dialogs.length && (await html()) === '<div><br></div>' && await setting('Title').inputValue() === '', `New after a save: an empty document, without asking (${dialogs.join(' | ')})`);
  await ed.click(); await page.keyboard.type('Unsaved words'); await settle();
  await page.getByRole('button', { name: 'New', exact: true }).click(); await settle();
  ok(dialogs.some((d) => /^confirm: Your document has changes that are not saved/.test(d)) && (await text()).includes('Unsaved words'), 'New with changes not saved asks first — Cancel keeps them');
  page.acceptNext = true;
  await page.getByRole('button', { name: 'New', exact: true }).click(); await settle();
  page.acceptNext = false;
  ok(!(await text()).includes('Unsaved words'), '… OK starts anew');
  const opened = await count('opened');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open…' }).click();
  await (await chooser).setFiles(draftPath);
  await bumped('opened', opened + 1); await settle();
  await page.waitForFunction(() => document.querySelectorAll('.dc-page .cr-pdf .dc-pdf-thumbs canvas').length === 3, null, { timeout: 60000 }); // 2 + 1
  ok(norm(await text()) === kept, 'the draft opened again: the same document');
  ok(await setting('Font').inputValue() === 'sans' && await setting('Text size').inputValue() === '12' && await setting('Title').inputValue() === 'The garden report',
    'its settings and title too');
  const epub2 = await download(page, () => page.getByRole('button', { name: 'Save as EPUB' }).click());
  const z2 = unzipSync(new Uint8Array(readFileSync(epub2)));
  const book2 = Object.keys(z2).filter((f) => /OEBPS\/c\d+\.xhtml$/.test(f)).sort().map((f) => strFromU8(z2[f])).join('\n');
  const strip = (b) => b.replace(/<head>[\s\S]*?<\/head>/g, '').replace(/images\/p\d+/g, 'images/p').replace(/images\/pdf-e\d+/g, 'images/pdf-e');
  ok(strip(book2) === strip(book), 'the same EPUB comes of the draft opened again (chapter for chapter)');

  // Markdown and text opened
  const md = join(tmp, 'notes.md'); writeFileSync(md, '# Notes\n\n- one\n- two\n\nSome **bold** words.\n');
  const ch2 = page.waitForEvent('filechooser');
  page.acceptNext = true; // the draft opened has no changes: no question; this is for safety
  await page.getByRole('button', { name: 'Open…' }).click();
  await (await ch2).setFiles(md);
  await bumped('opened', opened + 2); await settle();
  page.acceptNext = false;
  h = await html();
  ok(/<h1>Notes<\/h1>/.test(h) && /<ul><li>one<\/li><li>two<\/li><\/ul>/.test(h) && /<strong>bold<\/strong>/.test(h) && !/cr-pdf/.test(h), `a Markdown file opened: in place of the document, its heading, list and bold (${h.slice(0, 160)})`);

  // a picture dropped on the document
  const pics0 = await ed.locator('img[data-pic]').count(), dropped = await count('dropped');
  await ed.evaluate((e, b) => {
    const dt = new DataTransfer(); const bytes = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    dt.items.add(new File([bytes], 'coffee.jpg', { type: 'image/jpeg' }));
    const r = e.getBoundingClientRect();
    e.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + 40 }));
  }, b64(FX('images/coffee.jpg')));
  await bumped('dropped', dropped + 1); await settle();
  ok(await ed.locator('img[data-pic]').count() === pics0 + 1, 'a picture dropped on the document is put in');

  // ---------------------------------------------------------------- leaving: blob URLs let go; the page asks before it is closed
  await ed.click(); await page.keyboard.type(' More.'); await settle();
  const left = await released(page, 'creator');
  ok(!left.length, `leaving the tab lets every blob URL go (${JSON.stringify(left).slice(0, 200)})`);
  ok(!page.errors.length, `no page errors ${page.errors.slice(0, 3).join(' | ')}`);
  dialogs.length = 0;
  await page.close({ runBeforeUnload: true });
  await new Promise((r) => setTimeout(r, 800));
  ok(dialogs.some((d) => /^beforeunload/.test(d)), `with changes not saved the page asks before it is closed — the tab left too (${dialogs.join(' | ')})`);

  // ---------------------------------------------------------------- WCAG 2.2 A / AA in both themes (a document, the picture bar, the PDF panel)
  for (const scheme of ['light', 'dark']) {
    const ax = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    ax.on('dialog', (d) => d.accept().catch(() => {}));
    await ax.goto(`${base}#/creator`);
    const e2 = ax.locator('.dc-page'); await e2.waitFor();
    await e2.click(); await ax.keyboard.type('A heading'); await ax.locator('.dc-toolbar select').selectOption('h2');
    await ax.keyboard.press('End'); await ax.keyboard.press('Enter'); await ax.keyboard.type('Some text with a ');
    await ax.keyboard.press('Control+b'); await ax.keyboard.type('bold'); await ax.keyboard.press('Control+b'); await ax.keyboard.press('Enter');
    await ax.locator('.dc-toolbar').getByRole('button', { name: 'Insert picture', exact: true }).click();
    await ax.locator('.dc-panel:not([hidden]) input[type=file]').setInputFiles(FX('gif/blue.jpg'));
    await ax.locator('.dc-page img[data-pic]').waitFor({ timeout: 60000 });
    await ax.locator('.dc-page img[data-pic]').click();
    await ax.locator('.dc-toolbar').getByRole('button', { name: 'Insert a PDF', exact: true }).click();
    await ax.locator('.dc-panel:not([hidden]) input[type=file]').setInputFiles(FX('pdf/two-different-pages.pdf'));
    await ax.locator('.dc-panel:not([hidden]) .dc-tile').first().waitFor({ timeout: 60000 });
    await ax.addScriptTag({ content: AXE });
    const vv = await ax.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), TAGS);
    ok(!vv.length, `${scheme}: no WCAG 2.2 A / AA violations (a document, the picture's bar, the PDF's pages) ${vv.join(' | ')}`);
    ok(!ax.errors.length, `${scheme}: no page errors ${ax.errors.slice(0, 3).join(' | ')}`);
    await ax.close();
  }

  await pcOnlyOnPhone(ctx, 'creator');
};
