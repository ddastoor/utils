// Family Emergency Card (#/emergency; potentials #90) end to end. At open an example card (its QR code a dashed square: no code is made
// of made-up details), Save off, only Noto Sans fetched; US Letter for an American browser, A4 for a British one. A person's details typed →
// the wallet card: the preview held to MuPDF's drawing of the saved PDF cell by cell (a drawing moved by 1 mm is seen), the card's words
// inside the side they belong to, the QR code read back by zbar — every detail as typed, the address too. Two people, copies, two pages,
// "For". Stickers on Avery 5163: each label's code read back (no address), the start label typed and clicked, the name switched off (out of
// the code too). The lock screen's picture: the phone's exact pixels, its code read back. Save details / Load details (a file of one's own)
// and the refusals; a person removed and brought back; kept while the page is open, nothing stored, nothing kept on leaving; WCAG 2.2 A /
// AA in both themes; the phone (one column, Save PDF in the bar at the foot, 44-px targets, "This phone" in its own pixels).
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { readPng } from '../lib/png.mjs';
import { readLabelCodes, hasZbar } from '../lib/labelcodes.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const K = 72 / 25.4;

export default async (ctx) => {
  const { base, page: newPage, ok, download, released, devices, info, tmp } = ctx;
  const mupdf = await import('mupdf');
  const sheets = JSON.parse(readFileSync(new URL('../../src/lib/labelsheets.json', import.meta.url), 'utf8')).sheets;
  const sheet = (id) => sheets.find((s) => s.id === id);
  const boxes = (s) => { const out = []; for (let r = 0; r < s.down; r++) for (let c = 0; c < s.across; c++) out.push([s.left + c * s.hp, s.top + r * s.vp, s.w, s.h]); return out; };
  const openPdf = (p) => mupdf.Document.openDocument(readFileSync(p), 'application/pdf');
  /** a page's lines of text with their boxes in mm */
  const linesOf = (pdf, pageNo = 0) => {
    const j = JSON.parse(openPdf(pdf).loadPage(pageNo).toStructuredText('preserve-whitespace').asJSON());
    return j.blocks.flatMap((b) => b.lines || []).map((l) => ({ text: l.text, x: l.bbox.x / K, y: l.bbox.y / K, w: l.bbox.w / K, h: l.bbox.h / K }));
  };
  const inBox = (l, [x, y, w, h]) => l.x >= x - 0.2 && l.y >= y - 0.2 && l.x + l.w <= x + w + 0.2 && l.y + l.h <= y + h + 0.2;
  const zbar = hasZbar();
  // the cards on US Letter: front and back side by side, centred, from 21 mm down, 63 mm a pair
  const LX = (215.9 - 171.2) / 2, front = (i, x0 = LX) => [x0, 21 + i * 63, 85.6, 54], back = (i, x0 = LX) => [x0 + 85.6, 21 + i * 63, 85.6, 54];

  const page = await newPage({ viewport: { width: 1366, height: 900 } });
  const fetched = [];
  page.on('request', (r) => fetched.push(r.url()));
  await page.goto(`${base}#/emergency`);
  const n = (pg, k) => pg.evaluate((k) => +(document.querySelector('.tool-body')?.dataset[k] || 0), k);
  await page.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
  /** act, then wait until the preview is drawn again */
  const redraw = async (act, pg = page) => {
    const k = await n(pg, 'drawn');
    await act();
    await pg.waitForFunction((k) => +(document.querySelector('.tool-body')?.dataset.drawn || 0) > k, k, { timeout: 60000 });
    await pg.waitForTimeout(350); // a typed change waits 200 ms before it is made; let a second drawing land
  };
  const type = (label, value, pg = page) => redraw(() => pg.getByLabel(label, { exact: true }).first().fill(String(value)), pg);
  const typeIn = (label, value, pg = page) => redraw(() => pg.getByLabel(label).first().fill(String(value)), pg); // a field with a hint under it
  const choose = (label, value, pg = page) => redraw(() => pg.getByRole('combobox', { name: label, exact: true }).selectOption(value), pg);
  const pick = (name, pg = page) => redraw(() => pg.getByRole('radio', { name, exact: true }).click(), pg);
  const flip = (label, on, pg = page) => redraw(async () => { const c = pg.getByRole('checkbox', { name: label }); if ((await c.isChecked()) !== on) await pg.locator('label.switch', { hasText: label }).click(); }, pg);
  const infoLine = (pg = page) => pg.locator('.ic-info').textContent();
  const said = (pg = page) => pg.locator('.ic-said').textContent();
  const saveBtn = (name, pg = page) => pg.getByRole('button', { name, exact: true });
  const save = async (name = 'Save PDF', pg = page) => {
    const p = await download(pg, () => saveBtn(name, pg).click());
    await pg.locator('.ic-done .note').waitFor();
    return p;
  };
  const codesIn = (pdf, bx, pageNo = 0) => readLabelCodes(mupdf, readFileSync(pdf), pageNo, bx, tmp);
  /** a person's chip at the top (the "For" chips of what is made carry the same names) */
  const chip = (name, pg = page) => pg.getByRole('group', { name: 'People', exact: true }).getByRole('button', { name, exact: true });

  // ---------------------------------------------------------------- opening: the example
  ok(await page.locator('.ic-ex').isVisible() && /An example/.test(await said()) && await saveBtn('Save PDF').isDisabled(), 'at open: an example card, said so, Save off');
  ok(await page.getByRole('radio', { name: 'US Letter', exact: true }).getAttribute('aria-checked') === 'true', 'an American browser: US Letter');
  ok(fetched.some((u) => /NotoSans_400Regular/.test(u)) && !fetched.some((u) => /zxing_full|mupdf/.test(u)),
    `at open: Noto Sans for the example's words, no code engine and no PDF engine (${fetched.filter((u) => /\.(ttf|wasm)(\?|$)/.test(u)).map((u) => basename(u)).join(', ')})`);
  ok(await page.evaluate(() => !!document.querySelector('.ic-canvas')?.dataset.area), 'the example card shown at its cards\' part of the page');
  {
    const gb = await newPage({ viewport: { width: 1366, height: 900 }, locale: 'en-GB' });
    await gb.goto(`${base}#/emergency`);
    await gb.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    ok(await gb.getByRole('radio', { name: 'A4', exact: true }).getAttribute('aria-checked') === 'true', 'a British browser: A4');
    await pick('Stickers', gb);
    ok(await gb.getByRole('combobox', { name: 'Sheet of labels' }).inputValue() === 'l7173', `… and Avery L7173 for stickers (${await infoLine(gb)})`);
    await gb.close();
  }

  // ---------------------------------------------------------------- a person's details → the wallet card
  await type('Name', 'Ananya Iyer');
  await redraw(() => page.getByLabel('Date of birth').fill('1988-03-12'));
  await choose('Blood group', 'B+');
  await typeIn('Weight', '58 kg');
  await typeIn('Allergies and reactions', 'Penicillin (rash)\npeanuts');
  await typeIn('Medical conditions', 'Asthma');
  await typeIn('Medicines', 'Salbutamol inhaler, as needed');
  await type('Contact 1: Name', 'Rahul Iyer');
  await type('Contact 1: Relationship', 'husband');
  await type('Contact 1: Phone', '+91 98450 12345');
  await typeIn('Address', '12, 4th Cross, Indiranagar\nBengaluru 560038');
  ok(!(await page.locator('.ic-ex').isVisible()) && !(await saveBtn('Save PDF').isDisabled()) && (await infoLine()) === '1 card on 1 page · US Letter',
    `the details typed: their card, Save on (${await infoLine()})`);
  ok(fetched.some((u) => /zxing_full/.test(u)) && !fetched.some((u) => /mupdf/.test(u)), 'zint fetched with the first details (the QR code); MuPDF not yet');
  ok(await chip('Ananya Iyer').getAttribute('aria-pressed') === 'true', 'the person\'s chip takes the name as it is typed');

  const compare = async (pdf, { cell = 2, shift = 0 } = {}) => {
    const c = await page.evaluate(() => { const c = document.querySelector('.ic-canvas'); return { url: c.toDataURL('image/png'), scale: +c.dataset.scale, page: +c.dataset.page, area: c.dataset.area.split(',').map(Number) }; });
    const png = readPng(Buffer.from(c.url.slice(c.url.indexOf(',') + 1), 'base64'));
    const f = c.scale / K, pix = openPdf(pdf).loadPage(c.page).toPixmap(mupdf.Matrix.scale(f, f), mupdf.ColorSpace.DeviceRGB, false, true);
    const W = pix.getWidth(), H = pix.getHeight(), st = pix.getStride(), d = pix.getPixels().slice();
    const ox = Math.round(c.area[0] * c.scale), oy = Math.round(c.area[1] * c.scale);
    const cs = cell * c.scale, sh = Math.round(shift * c.scale);
    const nx = Math.floor(png.width / cs), ny = Math.floor(png.height / cs);
    let sum = 0, max = 0, over = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x0 = Math.round(i * cs), x1 = Math.round((i + 1) * cs), y0 = Math.round(j * cs), y1 = Math.round((j + 1) * cs);
      let a = 0, b = 0, k = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const p = (y * png.width + x) * 4, xs = Math.min(W - 1, Math.max(0, x + ox - sh)), ys = Math.min(H - 1, Math.max(0, y + oy - sh)), q = ys * st + xs * 3;
        a += 0.3 * png.data[p] + 0.59 * png.data[p + 1] + 0.11 * png.data[p + 2];
        b += 0.3 * d[q] + 0.59 * d[q + 1] + 0.11 * d[q + 2];
        k++;
      }
      const e = Math.abs(a - b) / k;
      sum += e; if (e > max) max = e; if (e > 16) over++;
    }
    return { mean: +(sum / (nx * ny)).toFixed(2), max: Math.round(max), over, cells: nx * ny };
  };
  const same = (r) => r.mean < 1.5 && r.over <= Math.max(2, r.cells * 0.003);
  const sayCmp = (r) => `mean ${r.mean}, largest ${r.max}, ${r.over} of ${r.cells} cells over 16`;

  await redraw(() => page.getByRole('radio', { name: 'Close up', exact: true }).click());
  {
    const pdf = await save();
    ok(basename(pdf).endsWith('emergency-card-ananya-iyer.pdf') && fetched.some((u) => /mupdf/.test(u)), `saved as emergency-card-ananya-iyer.pdf (${basename(pdf)}); MuPDF fetched for it`);
    const doc = openPdf(pdf), b = doc.loadPage(0).getBounds();
    ok(Math.abs(b[2] - 612) < 0.01 && Math.abs(b[3] - 792) < 0.01 && doc.countPages() === 1, `the file: 1 page of ${b[2]} × ${b[3]} pt (US Letter)`);
    const r = await compare(pdf), moved = await compare(pdf, { shift: 1 });
    ok(same(r), `the preview is MuPDF's drawing of the saved page, square for square (${sayCmp(r)})`);
    ok(!same(moved), `… and the check sees the drawing moved by 1 mm (${sayCmp(moved)})`);
    const lines = linesOf(pdf), find = (t) => lines.find((l) => l.text === t);
    ok(find('Ananya Iyer') && inBox(find('Ananya Iyer'), front(0)) && find('+91 98450 12345') && inBox(find('+91 98450 12345'), front(0)) && find('B+') && inBox(find('B+'), front(0)),
      'the name, the blood group and the first contact\'s number on the front');
    ok(lines.filter((l) => l.text === 'IN CASE OF EMERGENCY').length === 2, 'IN CASE OF EMERGENCY on the front and the back');
    ok(lines.some((l) => /Indiranagar/.test(l.text) && inBox(l, back(0))), 'the address on the back');
    const read = codesIn(pdf, [back(0)]);
    if (read) {
      const q = read[0][0] || '';
      ok(read[0].length === 1 && q.startsWith('IN CASE OF EMERGENCY\nName: Ananya Iyer\nBorn: 12 March 1988\nBlood group: B+ (B positive)\nAllergies: Penicillin (rash); peanuts\nMedical conditions: Asthma\nMedicines: Salbutamol inhaler, as needed\nWeight: 58 kg\nEmergency contact:\n- Rahul Iyer (husband): +91 98450 12345\nAddress: 12, 4th Cross, Indiranagar, Bengaluru 560038\nUpdated: ')
        && /\nUpdated: \d{1,2} \w+ 20\d\d$/.test(q), `the back's QR code read back by zbar: every detail as typed, the address too (${JSON.stringify(q.slice(0, 90))}…)`);
    } else ok(true, 'zbarimg is not installed — the QR code not read back');
  }
  await redraw(() => page.getByRole('radio', { name: 'The cards', exact: true }).click());
  // another script: said, the code holds it
  await typeIn('Medical notes', 'हिंदी बोलती हैं');
  ok(/print as "\?"; the QR code holds them as typed/.test(await said()), `another script: said that it prints as "?" and that the code holds it (${await said()})`);
  await typeIn('Medical notes', 'Wears contact lenses');
  ok(!/print as/.test(await said()), 'Latin text again: nothing said');

  // ---------------------------------------------------------------- two people, copies, pages, "For"
  await redraw(() => page.getByRole('button', { name: 'Add a person', exact: true }).click());
  ok(await chip('Person 2').getAttribute('aria-pressed') === 'true' && await page.getByLabel('Contact 1: Name').inputValue() === 'Rahul Iyer'
    && await page.getByLabel('Address').first().inputValue() === '12, 4th Cross, Indiranagar\nBengaluru 560038' && await page.getByLabel('Name', { exact: true }).first().inputValue() === '',
    'Add a person: a new person, the contacts and the address copied, the name empty');
  await type('Name', 'Kavya Iyer');
  await redraw(() => page.getByLabel('Date of birth').fill('2018-07-02'));
  await choose('Blood group', 'O-');
  await typeIn('Weight', '24 kg');
  await type('Contact 1: Relationship', 'father');
  ok((await infoLine()) === '2 cards on 1 page · US Letter', `two people: two cards (${await infoLine()})`);
  await type('Copies of each card', 3);
  ok((await infoLine()) === '6 cards on 2 pages · US Letter' && (await page.locator('.ic-pageno').textContent()) === 'Page 1 of 2', `three copies each: six cards on two pages (${await infoLine()})`);
  await redraw(() => page.getByRole('button', { name: 'Next page' }).click());
  ok((await page.locator('.ic-pageno').textContent()) === 'Page 2 of 2' && await page.evaluate(() => document.querySelector('.ic-canvas').dataset.page) === '1', 'the second page shown');
  {
    const pdf = await save();
    ok(basename(pdf).endsWith('emergency-cards.pdf') && openPdf(pdf).countPages() === 2, `saved as emergency-cards.pdf, 2 pages (${basename(pdf)})`);
    const read = codesIn(pdf, [0, 1, 2, 3].map((i) => back(i)));
    if (read) {
      const who = read.map((r) => (r[0] || '').match(/^Name: (.*)$/m)?.[1] || '?');
      ok(who.join(',') === 'Ananya Iyer,Ananya Iyer,Ananya Iyer,Kavya Iyer', `page 1's codes, card by card: ${who.join(', ')}`);
      ok(/Blood group: O- \(O negative\)/.test(read[3][0]) && /- Rahul Iyer \(father\): \+91 98450 12345/.test(read[3][0]), 'Kavya\'s code: her blood group and her contact');
    }
    const p2 = linesOf(pdf, 1);
    ok(p2.filter((l) => l.text === 'Kavya Iyer').length === 2 && !p2.some((l) => l.text === 'Ananya Iyer'), 'page 2: Kavya\'s other two cards');
  }
  await redraw(() => page.getByRole('group', { name: 'For' }).getByRole('button', { name: 'Ananya Iyer' }).click());
  ok((await infoLine()) === '3 cards on 1 page · US Letter', `"For": Ananya left out (${await infoLine()})`);
  await redraw(() => page.getByRole('group', { name: 'For' }).getByRole('button', { name: 'Ananya Iyer' }).click());
  await type('Copies of each card', 1);
  ok((await infoLine()) === '2 cards on 1 page · US Letter', 'back to one card each');

  // ---------------------------------------------------------------- stickers
  await pick('Stickers');
  ok((await infoLine()) === '4 stickers on 1 page · Avery 5163' && await page.getByRole('combobox', { name: 'Sheet of labels' }).inputValue() === '5163', `stickers: two each on Avery 5163 (${await infoLine()})`);
  const s5163 = sheet('5163'), bx = boxes(s5163);
  {
    const pdf = await save();
    ok(basename(pdf).endsWith('emergency-stickers-avery-5163.pdf'), `saved as emergency-stickers-avery-5163.pdf (${basename(pdf)})`);
    const lines = linesOf(pdf);
    const heads = lines.filter((l) => l.text === 'IN CASE OF EMERGENCY');
    ok(heads.length === 4 && heads.every((l, i) => inBox(l, bx[i])), 'each sticker in its label, from the first');
    ok(!lines.some((l) => /Indiranagar|Bengaluru/.test(l.text)), 'no address on a sticker');
    const read = codesIn(pdf, bx.slice(0, 4));
    if (read) ok(read.every((r) => r.length === 1 && /\nName: (Ananya|Kavya) Iyer\n/.test(r[0]) && !/Address/.test(r[0])), `each label's code read back by zbar: the person, no address (${read.map((r) => r.length).join(', ')})`);
  }
  await type('Start at label', 3);
  {
    const pdf = await save(), heads = linesOf(pdf).filter((l) => l.text === 'IN CASE OF EMERGENCY');
    ok(heads.length === 4 && inBox(heads[0], bx[2]) && !heads.some((l) => inBox(l, bx[0]) || inBox(l, bx[1])), 'start at label 3: the first two left empty');
  }
  // a click on a label of the preview starts there
  await redraw(async () => {
    const c = await page.evaluate(() => { const c = document.querySelector('.ic-canvas'); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, k: +c.dataset.css }; });
    const [x, y, w, h] = bx[4];
    await page.mouse.click(c.x + (x + w / 2) * c.k, c.y + (y + h / 2) * c.k);
  });
  ok(await page.getByLabel('Start at label').inputValue() === '5', 'a click on label 5 of the preview: start at label 5');
  await type('Start at label', 1);
  await flip('The name on the stickers', false);
  {
    const pdf = await save(), lines = linesOf(pdf);
    ok(!lines.some((l) => /Ananya|Kavya/.test(l.text)), 'the name switched off: on no sticker');
    const read = codesIn(pdf, bx.slice(0, 4));
    if (read) ok(read.every((r) => r.length === 1 && !/Name:|Ananya|Kavya/.test(r[0]) && /^IN CASE OF EMERGENCY\nBorn: /.test(r[0])), 'and left out of every code (anyone can scan one)');
  }
  await flip('The name on the stickers', true);

  // ---------------------------------------------------------------- the lock screen
  await pick('Lock screen picture');
  await choose('Whose', '1');
  ok((await infoLine()) === '1080 × 2400 px · Android phone' && !(await page.locator('.ic-nav').first().isVisible()), `the lock screen: Kavya's, 1080 × 2400 (${await infoLine()})`);
  {
    const f = await save('Save picture');
    ok(basename(f).endsWith('emergency-lock-screen-kavya-iyer-1080x2400.png'), `saved as emergency-lock-screen-kavya-iyer-1080x2400.png (${basename(f)})`);
    const img = readPng(readFileSync(f));
    const at = (x, y) => [...img.data.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)];
    ok(img.width === 1080 && img.height === 2400 && at(5, 5).join() === '17,24,39' && at(540, 1500).every((v) => v > 240),
      `the phone's exact pixels, a dark ground, the white panel (${img.width} × ${img.height}; ${at(5, 5)}; ${at(540, 1500)})`);
    if (zbar) {
      const r = spawnSync('zbarimg', ['-q', '--raw', f], { encoding: 'utf8' });
      ok(/^IN CASE OF EMERGENCY\nName: Kavya Iyer\nBorn: 2 July 2018\nBlood group: O- \(O negative\)/.test(r.stdout) && !/Address/.test(r.stdout), `its QR code read back by zbar: Kavya's details, no address (${JSON.stringify(r.stdout.slice(0, 80))})`);
    }
  }
  await choose('The phone\'s screen', 'p750');
  await flip('A QR code with all the details (not the address)', false);
  {
    const f = await save('Save picture'), img = readPng(readFileSync(f));
    ok(img.width === 750 && img.height === 1334, `iPhone SE: 750 × 1334 (${img.width} × ${img.height})`);
    if (zbar) ok(!spawnSync('zbarimg', ['-q', '--raw', f], { encoding: 'utf8' }).stdout.trim(), 'the QR code switched off: none in the picture');
  }
  await flip('A QR code with all the details (not the address)', true);

  // ---------------------------------------------------------------- the details file
  const details = await download(page, () => page.getByRole('button', { name: 'Save details', exact: true }).click());
  {
    const j = JSON.parse(readFileSync(details, 'utf8'));
    ok(basename(details).endsWith('emergency-card-details.json') && j.app === 'SuperUtils' && j.kind === 'family-emergency-card' && j.format === 1
      && j.people.map((p) => p.name).join() === 'Ananya Iyer,Kavya Iyer' && j.people[0].contacts[0].phone === '+91 98450 12345' && j.people[1].blood === 'O-',
      `Save details: a file of one's own with both people (${basename(details)})`);
  }
  {
    const fresh = await newPage({ viewport: { width: 1366, height: 900 } });
    await fresh.goto(`${base}#/emergency`);
    await fresh.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    const load = async (file) => { const ch = fresh.waitForEvent('filechooser'); await fresh.getByRole('button', { name: 'Load details', exact: true }).click(); await (await ch).setFiles(file); };
    await redraw(() => load(details), fresh);
    ok(await chip('Ananya Iyer', fresh).isVisible() && await chip('Kavya Iyer', fresh).isVisible()
      && await fresh.getByLabel('Name', { exact: true }).first().inputValue() === 'Ananya Iyer' && (await infoLine(fresh)) === '2 cards on 1 page · US Letter',
      `Load details: both people back, the first shown, their cards made (${await infoLine(fresh)})`);
    const junk = join(tmp, 'junk.json'), odd = join(tmp, 'odd.json');
    writeFileSync(junk, 'not json at all');
    await load(junk);
    await fresh.locator('.toast', { hasText: 'not a details file' }).waitFor({ timeout: 5000 });
    ok(true, 'a file that is not JSON: refused in words');
    writeFileSync(odd, JSON.stringify({ app: 'SuperUtils', kind: 'family-emergency-card', format: 1, people: [{ name: 'Meera Rao', blood: 'Q+', dob: 'yesterday' }] }));
    await redraw(() => load(odd), fresh);
    ok(await chip('Meera Rao', fresh).isVisible() && /blood group/.test(await fresh.locator('.ic-a-people').textContent()) && /date of birth/.test(await fresh.locator('.ic-a-people').textContent()),
      'odd values: the person loaded, what was left out said');
    // a person removed and brought back
    await redraw(() => load(details), fresh);
    await chip('Kavya Iyer', fresh).click();
    await redraw(() => fresh.getByRole('button', { name: 'Remove Kavya Iyer', exact: true }).click(), fresh);
    ok(!(await chip('Kavya Iyer', fresh).count()) && (await infoLine(fresh)) === '1 card on 1 page · US Letter', 'a person removed: their card gone');
    await redraw(() => fresh.getByRole('button', { name: 'Bring back Kavya Iyer', exact: true }).click(), fresh);
    ok(await chip('Kavya Iyer', fresh).isVisible() && (await infoLine(fresh)) === '2 cards on 1 page · US Letter', 'brought back: in its place again');
    ok(!fresh.errors.length, `no page errors (${fresh.errors.join(' | ')})`);
    await fresh.close();
  }

  // ---------------------------------------------------------------- back in the tab: kept; nothing stored; leaving keeps nothing
  await page.goto(`${base}#/labels`);
  await page.locator('.lb-canvas').waitFor();
  await page.goto(`${base}#/emergency`);
  await page.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
  ok(await chip('Kavya Iyer').isVisible() && await page.getByRole('radio', { name: 'Lock screen picture', exact: true }).getAttribute('aria-checked') === 'true',
    'back in the tab: the people and the choice as they were');
  const stored = await page.evaluate(() => [Object.keys(localStorage).join(','), Object.keys(sessionStorage).join(',')]);
  ok(!/emergency|ice|Iyer/i.test(stored.join(' ')) && !/Iyer/.test(await page.evaluate(() => JSON.stringify({ ...localStorage }))), `nothing of the details stored in the browser (${stored.join(' | ') || 'nothing'})`);
  const left = await released(page, 'emergency');
  ok(!left.length, `leaving the tab keeps nothing (${left.length} blob URLs)`);
  ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);

  // ---------------------------------------------------------------- WCAG 2.2 A / AA, both themes
  const ax = async (pg, what) => {
    await pg.evaluate(() => window.scrollTo(0, 0));
    await pg.waitForTimeout(150);
    await pg.addScriptTag({ content: AXE });
    const r = await pg.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    const v = r.violations.map((x) => `${x.id} (${x.nodes.length}: ${x.nodes.slice(0, 3).map((n) => `${n.target} — ${String(n.failureSummary).replace(/\s+/g, ' ').slice(0, 220)}`).join(' | ')})`);
    ok(!v.length, `${what}: no WCAG 2.2 A / AA violations (${v.join('; ')})`);
  };
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(`${base}#/emergency`);
    await pg.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    await ax(pg, `the example card, ${scheme}`);
    await type('Name', 'Ananya Iyer', pg);
    await redraw(() => pg.getByRole('button', { name: 'Add a person', exact: true }).click(), pg);
    await type('Name', 'Kavya Iyer', pg);
    await pick('Stickers', pg);
    await ax(pg, `two people's stickers, ${scheme}`);
    ok(!pg.errors.length, `${scheme}: no page errors (${pg.errors.join(' | ')})`);
    await pg.close();
  }

  // ---------------------------------------------------------------- the phone
  {
    const ph = await newPage({ ...devices['iPhone 13'], bypassCSP: true });
    await ph.goto(`${base}#/emergency`);
    await ph.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.drawn || 0) >= 1, null, { timeout: 30000 });
    await type('Name', 'Ananya Iyer', ph);
    const lay = await ph.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const bar = document.querySelector('.actions'), b = bar.getBoundingClientRect(), cv = r('.ic-canvas'), sc = r('.ic-scroll');
      return {
        wide: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        order: r('.ic-a-people').top < r('.ic-a-make').top && r('.ic-a-make').top < r('.ic-right').top,
        fixed: getComputedStyle(bar).position === 'fixed', bottom: Math.round(innerHeight - b.bottom), text: bar.textContent,
        fits: cv.width <= sc.width && cv.width > 250,
      };
    });
    ok(lay.wide, 'phone: nothing wider than the screen');
    ok(lay.order, 'phone: one column — the family, what to make, the preview');
    ok(lay.fixed && lay.bottom <= 1 && /Save PDF/.test(lay.text), `phone: Save PDF in the bar at the foot (${JSON.stringify({ fixed: lay.fixed, bottom: lay.bottom })})`);
    ok(lay.fits, 'phone: the cards as wide as their box');
    const small = await ph.evaluate(() => [...document.querySelectorAll('.ic-person, .ic-nav, .tool-body .seg-btn, .tool-body select, .ic-tools .btn, .ic-form .btn-sm, .ic-people .btn-sm')]
      .filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent?.trim() || e.getAttribute('aria-label') || e.tagName, Math.round(r.width), Math.round(r.height)]; })
      .filter(([, w, h]) => w < 44 || h < 44));
    ok(!small.length, `phone: every control at least 44 × 44 px (${small.map((s) => s.join(' ')).join(', ')})`);
    const pdf = await save('Save PDF', ph);
    ok(openPdf(pdf).countPages() === 1, 'phone: Save PDF gives the file');
    await pick('Lock screen picture', ph);
    const screens = await ph.getByRole('combobox', { name: 'The phone\'s screen' }).evaluate((s) => [s.value, s.options[0].text]);
    ok(screens[0] === 'this' && screens[1] === 'This phone, 1170 × 2532', `phone: the lock screen made for this phone's own pixels (${screens.join(': ')})`);
    ok((await infoLine(ph)) === '1170 × 2532 px · This phone', `phone: ${await infoLine(ph)}`);
    await ax(ph, 'phone');
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
    await ph.close();
  }
  info(`stickers on ${sheets.filter((s) => s.shape !== 'circle' && s.w >= 60 && s.h >= 33 && s.w <= 110 && s.h <= 100).length} of the label tab's sheets`);
};
