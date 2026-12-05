// Trip Settle-Up (#/trip, PC + phones; potentials #111) end to end: a trip of three with their UPI IDs; expenses shared every way the
// tab offers — everyone equally, some of them, by shares, by percentages, by exact amounts — and a refund below zero; each expense's
// line of shares; the table of what each one paid, their share and their balance — the shares adding up to what was spent to the paisa,
// each within a paisa of the exact share worked out here in fractions, the balances to zero —; the payments: each from one who owes to
// one who is owed, settling every balance, as few as a search over every way of grouping the people allows; each payment's UPI code
// read back by zbar (zbarimg) — the payee, the exact amount, INR, the note —, a payee without a UPI ID asked for one; percentages and
// exact amounts that do not add up said, the expense left out until put right; the settle-up copied as text; a person added (everyone
// equally takes them in), removed and brought back; one who paid refused; Save details / Load details in another page (a file of
// one's own; junk refused); a trip of 25 (no search: the largest debt to the largest credit); New trip and Bring back; the trip kept
// while the page is open and nothing stored in the browser; WCAG 2.2 A / AA in both themes; the phone (no sideways scroll, the
// table within the screen, 44-px controls, Add an expense in the bar, "Pay … with a UPI app").
import { readFileSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { spawnSync } from '../lib/child.mjs';
const AXE = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const paise = (s) => Math.round(+s.replace(/[₹,\s]/g, '').replace('−', '-') * 100);

/** the fewest payments that settle these balances: those with a balance less the most groups of them that add up to zero
 *  (every subset searched — written here apart from the engine) */
function fewest(bal) {
  const r = bal.filter((b) => b), k = r.length, N = 1 << k;
  const S = new Float64Array(N), D = new Int32Array(N);
  for (let m = 1; m < N; m++) {
    const i = 31 - Math.clz32(m & -m);
    S[m] = S[m & (m - 1)] + r[i];
    let best = 0;
    for (let j = 0; j < k; j++) if (m & (1 << j)) best = Math.max(best, D[m ^ (1 << j)]);
    D[m] = best + (S[m] === 0 ? 1 : 0);
  }
  return k - D[N - 1];
}

export default async ({ base, page: newPage, ok, tmp, devices, released }) => {
  const hasZbar = spawnSync('zbarimg', ['--version'], { encoding: 'utf8' }).status === 0;
  const zbar = (p) => spawnSync('zbarimg', ['-q', '--raw', p], { encoding: 'utf8' }).stdout.trim();
  const saved = async (pg, click) => { const d = pg.waitForEvent('download', { timeout: 60000 }); await click(); const dl = await d; const p = join(tmp, `${Date.now()}-${dl.suggestedFilename()}`); await dl.saveAs(p); return [p, dl.suggestedFilename()]; };
  const rk = (pg) => pg.evaluate(() => +(document.querySelector('.tool-body')?.dataset.reckoned || 0));
  /** do something and wait for the reckoning that follows it */
  const act = async (pg, fn, pause = 0) => {
    const n = await rk(pg);
    await fn();
    await pg.waitForFunction((k) => +(document.querySelector('.tool-body')?.dataset.reckoned || 0) > k, n, { timeout: 15000 });
    if (pause) await pg.waitForTimeout(pause);
  };
  const exp = (pg, k) => pg.locator('.tr-exp').nth(k);
  const line = (pg, k) => exp(pg, k).locator('.tr-shares').textContent();
  const table = (pg) => pg.locator('.tr-table tbody tr').evaluateAll((rows) => rows.map((r) => [r.querySelector('th').textContent, ...[...r.querySelectorAll('td')].map((d) => d.textContent)]));
  const pays = (pg) => pg.locator('.tr-pay').evaluateAll((els) => els.map((e) => ({
    from: +e.dataset.from, to: +e.dataset.to, paise: +e.dataset.paise, line: e.querySelector('.tr-payline').textContent,
    code: e.querySelector('.tr-code')?.dataset.text || null, hasCode: !!e.querySelector('.tr-code'), text: e.textContent,
  })));
  const codesDrawn = (pg) => pg.waitForFunction(() => [...document.querySelectorAll('.tr-code')].every((c) => c.dataset.text && c.querySelector('svg')), null, { timeout: 30000 });
  const toastSays = (pg, re) => pg.locator('.toast').filter({ hasText: re }).first().waitFor({ timeout: 8000 });

  /** each one's exact share (in paise, a fraction) of the expenses as typed: the independent reckoning */
  const exactShares = (np, list) => {
    const s = Array(np).fill(0);
    for (const e of list) {
      const w = e.w ?? Array(np).fill(1), W = w.reduce((a, b) => a + b, 0);
      w.forEach((x, p) => { s[p] += e.exact ? x : e.paise * x / W; });
    }
    return s;
  };
  /** the table against the expenses: paid, shares within a paisa of the exact ones and adding up, balances to zero */
  const checkTable = (rows, np, list, what) => {
    const ex = exactShares(np, list);
    const paid = Array(np).fill(0);
    for (const e of list) paid[e.payer] += e.paise;
    const share = rows.map((r) => paise(r[2])), shown = rows.map((r) => paise(r[1]));
    const bal = rows.map((r) => (/settled/.test(r[3]) ? 0 : (/owes/.test(r[3]) ? -1 : 1) * paise(r[3].replace(/gets back|owes/, ''))));
    const spent = list.reduce((a, e) => a + e.paise, 0);
    ok(rows.length === np && shown.every((x, p) => x === paid[p]) && share.reduce((a, b) => a + b, 0) === spent
      && share.every((x, p) => Math.abs(x - ex[p]) < 1 + 1e-6) && bal.every((b, p) => b === shown[p] - share[p]) && bal.reduce((a, b) => a + b, 0) === 0,
      `${what}: each one paid what they paid; the shares add up to ₹${(spent / 100).toFixed(2)}, each within a paisa of the exact share (${ex.map((x) => (x / 100).toFixed(4)).join(', ')}); the balances add up to zero ${JSON.stringify(rows)}`);
    return bal;
  };
  /** the payments against the balances: from one who owes to one who is owed, settling everyone, as few as can be */
  const checkPays = (ps, bal, what, proven = true) => {
    const left = [...bal];
    let wrongWay = 0;
    for (const p of ps) { if (!(bal[p.from] < 0 && bal[p.to] > 0 && p.paise > 0)) wrongWay++; left[p.from] += p.paise; left[p.to] -= p.paise; }
    const n = bal.filter(Boolean).length;
    ok(!wrongWay && left.every((x) => x === 0) && (proven ? ps.length === fewest(bal) : ps.length <= Math.max(0, n - 1)),
      `${what}: ${ps.length} payments, each from one who owes to one who is owed, settling every balance — ${proven ? `the fewest (${fewest(bal)}, every grouping searched)` : `at most one fewer than the ${n} with a balance`} ${JSON.stringify(ps.map((p) => [p.from, p.to, p.paise]))}`);
  };
  const upiOf = (code) => { const u = new URL(code.replace('upi://', 'http://x/')); return Object.fromEntries(u.searchParams); };

  // ---------------------------------------------------------------- the tab opens
  const page = await newPage({ viewport: { width: 1280, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const asked = []; page.on('request', (r) => asked.push(r.url()));
  await page.goto(`${base}#/trip`);
  await page.locator('.tr-person').first().waitFor();
  await page.waitForFunction(() => +(document.querySelector('.tool-body')?.dataset.reckoned || 0) >= 1, null, { timeout: 15000 });
  const early = asked.filter((u) => /\.wasm(\?|$)|\/vendor\/|\/models\/|\/data\//.test(u) && !/\/assets\/mathcore-[\w-]+\.wasm$/.test(u));
  ok(!early.length && asked.some((u) => /\/assets\/mathcore-[\w-]+\.wasm$/.test(u)), `at open only mathcore (a small engine) — the QR code engine waits for a code ${early.join(' ')}`);
  ok(await page.locator('.tr-person').count() === 3 && await page.locator('.tr-exp').count() === 1 && /Type an expense/.test(await page.locator('.tool-body').innerText()),
    'a blank trip: three people, one expense, the settle-up waiting for an expense');

  // ---------------------------------------------------------------- three people, three expenses
  await page.getByLabel('Name of the trip').fill('Goa, December');
  for (const [i, n, u] of [[1, 'Asha', 'asha@okaxis'], [2, 'Ravi', ''], [3, 'Meera', 'meera@ybl']]) {
    await page.getByLabel(`Name of person ${i}`).fill(n);
    if (u) await page.getByLabel(`UPI ID of person ${i}`).fill(u);
  }
  await page.waitForTimeout(500); // the names reach the expenses' lists
  await act(page, async () => { await exp(page, 0).getByLabel('What').fill('Hotel, 2 nights'); await exp(page, 0).getByLabel('Amount (₹)').fill('12,000'); });
  ok(await line(page, 0) === 'Asha ₹4,000.00 · Ravi ₹4,000.00 · Meera ₹4,000.00', `everyone equally: ${await line(page, 0)}`);
  const add = page.getByRole('button', { name: 'Add an expense' });
  await act(page, () => add.click());
  ok(await exp(page, 1).getByLabel('Paid by').inputValue() === '0', 'a new expense is paid by the payer of the one before');
  await act(page, async () => {
    await exp(page, 1).getByLabel('What').fill('Dinner at the shack'); await exp(page, 1).getByLabel('Amount (₹)').fill('4500');
    await exp(page, 1).getByLabel('Paid by').selectOption({ label: 'Ravi' }); await exp(page, 1).getByLabel('Shared').selectOption('shares');
  });
  ok(await exp(page, 1).getByLabel('Meera (shares)').inputValue() === '1', 'by shares: one share each to begin with');
  await act(page, () => exp(page, 1).getByLabel('Asha (shares)').fill('2'));
  ok(await line(page, 1) === 'Asha ₹2,250.00 · Ravi ₹1,125.00 · Meera ₹1,125.00', `by shares 2 : 1 : 1: ${await line(page, 1)}`);
  await act(page, () => add.click());
  await act(page, async () => {
    await exp(page, 2).getByLabel('What').fill('Scooters'); await exp(page, 2).getByLabel('Amount (₹)').fill('1000');
    await exp(page, 2).getByLabel('Paid by').selectOption({ label: 'Meera' }); await exp(page, 2).getByLabel('Shared').selectOption('some');
  });
  await act(page, () => exp(page, 2).getByRole('button', { name: 'Ravi', exact: true }).click());
  ok(await line(page, 2) === 'Asha ₹500.00 · Meera ₹500.00' && await exp(page, 2).getByRole('button', { name: 'Ravi', exact: true }).getAttribute('aria-pressed') === 'false',
    `some of them: Ravi left out — ${await line(page, 2)}`);
  const list = [
    { paise: 1200000, payer: 0 },
    { paise: 450000, payer: 1, w: [200, 100, 100] },
    { paise: 100000, payer: 2, w: [1, 0, 1] },
  ];
  let rows = await table(page);
  ok(JSON.stringify(rows) === JSON.stringify([['Asha', '₹12,000.00', '₹6,750.00', 'gets back ₹5,250.00'], ['Ravi', '₹4,500.00', '₹5,125.00', 'owes ₹625.00'], ['Meera', '₹1,000.00', '₹5,625.00', 'owes ₹4,625.00']]),
    `the table: paid, share, balance ${JSON.stringify(rows)}`);
  let bal = checkTable(rows, 3, list, 'three expenses');
  let ps = await pays(page);
  checkPays(ps, bal, 'three expenses');
  ok(ps.map((p) => p.line).join(' | ') === 'Ravi pays Asha ₹625.00 | Meera pays Asha ₹4,625.00' && /₹17,500\.00 spent in 3 expenses · 3 people/.test(await page.locator('.tr-total').textContent())
    && /2 payments settle everyone/.test(await page.locator('.tr-payhead').textContent()), `the payments: ${ps.map((p) => p.line).join(' | ')}`);

  // ---------------------------------------------------------------- the codes: read back by zbar
  await codesDrawn(page);
  ps = await pays(page);
  const meera = page.locator('.tr-pay[data-from="2"]');
  const u = upiOf(ps[1].code);
  ok(u.pa === 'asha@okaxis' && u.pn === 'Asha' && u.am === '4625.00' && u.cu === 'INR' && u.tn === 'Goa, December — settle-up from Meera',
    `Meera's code: pay asha@okaxis (Asha) exactly ₹4,625.00 — ${ps[1].code}`);
  const [png, pngName] = await saved(page, () => meera.getByRole('button', { name: 'Save QR (PNG)' }).click());
  if (!hasZbar) ok(true, 'zbarimg is not installed — the code not read back');
  else ok(zbar(png) === ps[1].code, `zbar reads the saved code (${pngName}): ${zbar(png)}`);
  ok(pngName === 'Meera-pays-Asha.png', `the code's file named after the payment (${pngName})`);

  // ---------------------------------------------------------------- percentages, exact amounts, a refund
  await act(page, () => add.click());
  await act(page, async () => {
    await exp(page, 3).getByLabel('What').fill('Fuel'); await exp(page, 3).getByLabel('Amount (₹)').fill('1000');
    await exp(page, 3).getByLabel('Paid by').selectOption({ label: 'Meera' }); await exp(page, 3).getByLabel('Shared').selectOption('percent');
  });
  const pct = await Promise.all(['Asha', 'Ravi', 'Meera'].map((n) => exp(page, 3).getByLabel(`${n} (%)`).inputValue()));
  ok(pct.join() === '33.34,33.33,33.33' && await line(page, 3) === 'Asha ₹333.40 · Ravi ₹333.30 · Meera ₹333.30', `by percentages: 100 % to begin with (${pct.join(', ')}) — ${await line(page, 3)}`);
  await act(page, () => exp(page, 3).getByLabel('Asha (%)').fill('50'));
  ok(await line(page, 3) === 'The percentages of “Fuel” add up to 116.66 %, not 100 %.' && await exp(page, 3).locator('.tr-shares').getAttribute('data-kind') === 'err'
    && /An expense is left out until it is put right: The percentages of “Fuel” add up to 116\.66 %/.test(await page.locator('.tool-body').innerText()),
    `percentages that do not add up: said, the expense left out (${await line(page, 3)})`);
  rows = await table(page);
  checkTable(rows, 3, list, 'with “Fuel” left out');
  await act(page, async () => { await exp(page, 3).getByLabel('Ravi (%)').fill('25'); await exp(page, 3).getByLabel('Meera (%)').fill('25'); });
  ok(await line(page, 3) === 'Asha ₹500.00 · Ravi ₹250.00 · Meera ₹250.00', `put right, 50 : 25 : 25 — ${await line(page, 3)}`);
  list.push({ paise: 100000, payer: 2, w: [5000, 2500, 2500] });
  await act(page, () => add.click());
  await act(page, async () => {
    await exp(page, 4).getByLabel('What').fill('Groceries'); await exp(page, 4).getByLabel('Amount (₹)').fill('999.99');
    await exp(page, 4).getByLabel('Paid by').selectOption({ label: 'Asha' }); await exp(page, 4).getByLabel('Shared').selectOption('exact');
  });
  ok(await exp(page, 4).getByLabel('Meera (₹)').inputValue() === '333.33' && await line(page, 4) === 'Asha ₹333.33 · Ravi ₹333.33 · Meera ₹333.33', `by exact amounts: the expense split to begin with — ${await line(page, 4)}`);
  await act(page, () => exp(page, 4).getByLabel('Meera (₹)').fill('300'));
  ok(await line(page, 4) === 'The amounts of “Groceries” add up to ₹966.66; the expense is ₹999.99.', `exact amounts that do not add up: said (${await line(page, 4)})`);
  await act(page, () => exp(page, 4).getByLabel('Ravi (₹)').fill('366.66'));
  ok(await line(page, 4) === 'Asha ₹333.33 · Ravi ₹366.66 · Meera ₹300.00', `put right — kept to the paisa: ${await line(page, 4)}`);
  list.push({ paise: 99999, payer: 0, w: [33333, 36666, 30000], exact: true });
  await act(page, () => add.click());
  await act(page, async () => {
    await exp(page, 5).getByLabel('What').fill('Refund: boat ride cancelled'); await exp(page, 5).getByLabel('Amount (₹)').fill('-1,500');
    await exp(page, 5).getByLabel('Paid by').selectOption({ label: 'Ravi' });
  });
  ok(await line(page, 5) === 'Asha ₹−500.00 · Ravi ₹−500.00 · Meera ₹−500.00', `a refund below zero shared like an expense: ${await line(page, 5)}`);
  list.push({ paise: -150000, payer: 1 });
  // a total that does not divide: ₹100 among three — 33.34 + 33.33 + 33.33
  await act(page, () => add.click());
  await act(page, async () => {
    await exp(page, 6).getByLabel('What').fill('Train tickets'); await exp(page, 6).getByLabel('Amount (₹)').fill('9000.01');
    await exp(page, 6).getByLabel('Paid by').selectOption({ label: 'Ravi' });
  });
  list.push({ paise: 900001, payer: 1 });
  const l6 = await line(page, 6);
  ok(/^Asha ₹3,000\.0[01] · Ravi ₹3,000\.0[01] · Meera ₹3,000\.0[01]$/.test(l6) && (l6.match(/3,000\.01/g) || []).length === 1, `₹9,000.01 among three: one of them pays the odd paisa (${l6})`);
  rows = await table(page);
  bal = checkTable(rows, 3, list, 'seven expenses');
  ps = await pays(page);
  checkPays(ps, bal, 'seven expenses');
  ok(/₹27,000\.00 spent in 7 expenses · 3 people/.test(await page.locator('.tr-total').textContent()), `₹27,000.00 in all (${await page.locator('.tr-total').textContent()})`);
  // Ravi is owed now; he has no UPI ID
  const toRavi = ps.find((p) => p.to === 1);
  ok(toRavi && !toRavi.hasCode && /Type Ravi’s UPI ID above for a code to scan\./.test(toRavi.text), `a payee without a UPI ID: asked for one (${toRavi?.text})`);
  await act(page, () => page.getByLabel('UPI ID of person 2').fill('ravi@okhdfcbank'));
  await codesDrawn(page);
  ps = await pays(page);
  const r2 = ps.find((p) => p.to === 1), ur = upiOf(r2.code);
  ok(ur.pa === 'ravi@okhdfcbank' && ur.pn === 'Ravi' && Math.round(+ur.am * 100) === r2.paise && ur.cu === 'INR', `Ravi's UPI ID typed: his code for exactly ${r2.line} — ${r2.code}`);
  if (hasZbar) {
    const [p2] = await saved(page, () => page.locator(`.tr-pay[data-to="1"]`).getByRole('button', { name: 'Save QR (PNG)' }).click());
    ok(zbar(p2) === r2.code, `zbar reads it: ${zbar(p2)}`);
  }

  // ---------------------------------------------------------------- the settle-up as text
  await page.getByRole('button', { name: 'Copy the settle-up' }).click();
  const text = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
  const expectPays = ps.map((p) => `• ${['Asha', 'Ravi', 'Meera'][p.from]} pays ${['Asha', 'Ravi', 'Meera'][p.to]} ₹${(p.paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })} — UPI ${['asha@okaxis', 'ravi@okhdfcbank', 'meera@ybl'][p.to]}`);
  ok(text.startsWith('Goa, December — settle up\n₹27,000.00 spent in 7 expenses\n\n2 payments settle everyone:\n') && expectPays.every((l) => text.includes(l))
    && /\nEach one:\nAsha: paid ₹\S+, share ₹\S+ — gets back ₹\S+\nRavi: /.test(text), `copied: the payments with the payees' UPI IDs and each one's balance\n${text}`);

  // ---------------------------------------------------------------- people: one who paid cannot go; one added, removed, brought back
  await page.getByRole('button', { name: 'Remove person 2' }).click();
  await toastSays(page, 'Ravi paid 3 expenses: change who paid them first.');
  ok(await page.locator('.tr-person').count() === 3, 'one who paid: refused, said why');
  await act(page, () => page.getByRole('button', { name: 'Add a person' }).click());
  ok(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Name of person 4', 'a person added: their name box has the focus');
  await page.getByLabel('Name of person 4').fill('Kabir');
  await page.waitForTimeout(600);
  ok(await line(page, 0) === 'Asha ₹3,000.00 · Ravi ₹3,000.00 · Meera ₹3,000.00 · Kabir ₹3,000.00' && await line(page, 2) === 'Asha ₹500.00 · Meera ₹500.00'
    && await exp(page, 2).getByRole('button', { name: 'Kabir', exact: true }).getAttribute('aria-pressed') === 'false',
    `Kabir added: everyone equally takes him in, "some of them" leaves him out until chosen (${await line(page, 0)})`);
  checkPays(await pays(page), checkTable(await table(page), 4, list.map((e) => ({ ...e, w: e.w ? [...e.w, 0] : [1, 1, 1, 1] })), 'with Kabir'), 'with Kabir');
  await act(page, () => page.getByRole('button', { name: 'Remove person 4' }).click());
  ok(await page.locator('.tr-person').count() === 3 && await page.locator('.tr-removed').textContent() === 'Kabir removed.Bring back' && await line(page, 0) === 'Asha ₹4,000.00 · Ravi ₹4,000.00 · Meera ₹4,000.00',
    `Kabir removed: said, with Bring back (${await page.locator('.tr-removed').textContent()})`);
  await act(page, () => page.getByRole('button', { name: 'Bring back' }).click());
  ok(await page.getByLabel('Name of person 4').inputValue() === 'Kabir' && await line(page, 0) === 'Asha ₹3,000.00 · Ravi ₹3,000.00 · Meera ₹3,000.00 · Kabir ₹3,000.00',
    'brought back: Kabir and his shares as they were');
  await act(page, () => page.getByRole('button', { name: 'Remove person 4' }).click());
  await act(page, () => page.getByLabel('Name of the trip').fill('Goa, December 2026'));
  ok(!(await page.getByRole('button', { name: 'Bring back' }).count()), 'the next change lets the removed person go');
  // an expense removed and brought back
  await act(page, () => page.getByRole('button', { name: 'Remove expense 3' }).click());
  ok(await page.locator('.tr-exp').count() === 6 && /“Scooters” removed\./.test(await page.locator('.tr-removed').textContent()), 'an expense removed: said');
  await act(page, () => page.getByRole('button', { name: 'Bring back' }).click());
  ok(await page.locator('.tr-exp').count() === 7 && await exp(page, 2).getByLabel('What').inputValue() === 'Scooters', 'brought back in its place');
  rows = await table(page);
  const finalRows = rows;

  // ---------------------------------------------------------------- Save details / Load details
  const [details, dname] = await saved(page, () => page.getByRole('button', { name: 'Save details' }).click());
  const j = JSON.parse(readFileSync(details, 'utf8'));
  ok(dname === 'goa-december-2026-settle-up.json' && j.app === 'SuperUtils' && j.kind === 'trip-settle-up' && j.format === 1 && j.trip.people.map((p) => p.name).join() === 'Asha,Ravi,Meera'
    && j.trip.expenses.length === 7 && j.trip.expenses[4].kind === 'exact' && j.trip.expenses[5].paise === -150000,
    `Save details: a file of one's own (${dname}) with the people and the seven expenses`);
  {
    const fresh = await newPage({ viewport: { width: 1280, height: 1000 } });
    await fresh.goto(`${base}#/trip`);
    await fresh.locator('.tr-person').first().waitFor();
    const load = async (file) => { const ch = fresh.waitForEvent('filechooser'); await fresh.getByRole('button', { name: 'Load details' }).click(); await (await ch).setFiles(file); };
    await act(fresh, () => load(details));
    await toastSays(fresh, 'Details loaded: 3 people, 7 expenses');
    ok(JSON.stringify(await table(fresh)) === JSON.stringify(finalRows) && await fresh.getByLabel('Name of the trip').inputValue() === 'Goa, December 2026'
      && await exp(fresh, 1).getByLabel('Asha (shares)').inputValue() === '2', 'Load details in another page: the same trip, the same table');
    const junk = join(tmp, 'trip-junk.json'), other = join(tmp, 'trip-other.json'), odd = join(tmp, 'trip-odd.json');
    writeFileSync(junk, 'not json at all');
    await load(junk);
    await toastSays(fresh, 'This file is not a details file of Trip Settle-Up (it is not JSON).');
    writeFileSync(other, JSON.stringify({ app: 'SuperUtils', kind: 'family-emergency-card', format: 1, people: [] }));
    await load(other);
    await toastSays(fresh, /it holds other details \(family-emergency-card\)/);
    ok(await fresh.getByLabel('Name of the trip').inputValue() === 'Goa, December 2026', 'files that are not details of a trip: refused in words, the trip as it was');
    writeFileSync(odd, JSON.stringify({ app: 'SuperUtils', kind: 'trip-settle-up', format: 1, trip: { name: 'Odd', people: [{ name: 'A' }, { name: 'B' }],
      expenses: [{ what: 'x', paise: 1000, payer: 7, kind: 'equal' }, { what: 'y', paise: 'lots' }, { what: 'z', paise: 600, payer: 1, kind: 'thirds' }] } }));
    await act(fresh, () => load(odd));
    const notes = await fresh.locator('.card').first().innerText();
    ok(await fresh.locator('.tr-exp').count() === 2 && /An expense in the file could not be read: left out\./.test(notes) && /named no one of the trip as the payer: A put in/.test(notes)
      && /a split this tab does not know: shared by everyone equally/.test(notes), 'odd values: what could be read loaded, what was left out or changed said');
    ok(!fresh.errors.length, `no page errors (${fresh.errors.join(' | ')})`);
    await fresh.close();
  }

  // ---------------------------------------------------------------- a trip of 25: no search, the largest debt to the largest credit
  {
    const big = join(tmp, 'trip-25.json');
    let seed = 7;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const people = Array.from({ length: 25 }, (_, i) => ({ name: `P${i + 1}`, upi: i % 3 ? `p${i + 1}@ybl` : '' }));
    const expenses = Array.from({ length: 40 }, (_, k) => ({ what: `Item ${k + 1}`, paise: 10000 + rnd(900000), payer: rnd(25), date: '', kind: k % 2 ? 'equal' : 'some',
      among: Array.from({ length: 25 }, () => rnd(3) > 0), values: [] }));
    writeFileSync(big, JSON.stringify({ app: 'SuperUtils', kind: 'trip-settle-up', format: 1, trip: { name: 'Wedding', people, expenses } }));
    const pg = await newPage({ viewport: { width: 1280, height: 1000 } });
    await pg.goto(`${base}#/trip`);
    await pg.locator('.tr-person').first().waitFor();
    const ch = pg.waitForEvent('filechooser');
    await act(pg, async () => { await pg.getByRole('button', { name: 'Load details' }).click(); await (await ch).setFiles(big); });
    const b = (await table(pg)).map((r) => (/settled/.test(r[3]) ? 0 : (/owes/.test(r[3]) ? -1 : 1) * paise(r[3].replace(/gets back|owes/, ''))));
    const ex = exactShares(25, expenses.map((e) => ({ ...e, w: e.kind === 'some' ? e.among.map((x) => (x ? 1 : 0)) : undefined })));
    const sh = (await table(pg)).map((r) => paise(r[2]));
    ok(b.reduce((a, c) => a + c, 0) === 0 && sh.every((x, p) => Math.abs(x - ex[p]) < 1 + 1e-6), `25 people, 40 expenses: every share within a paisa of the exact one, the balances to zero`);
    checkPays(await pays(pg), b, '25 people', false);
    ok(b.filter(Boolean).length <= 20 || /More than 20 people have a balance: the fewest is not searched for/.test(await pg.locator('.tool-body').innerText()), 'more than 20 with a balance: said that the fewest is not searched for');
    ok(!pg.errors.length, `no page errors (${pg.errors.join(' | ')})`);
    await pg.close();
  }

  // ---------------------------------------------------------------- New trip, Bring back
  await act(page, () => page.getByRole('button', { name: 'New trip' }).click());
  ok(await page.getByLabel('Name of the trip').inputValue() === '' && await page.locator('.tr-person').count() === 3 && await page.locator('.tr-exp').count() === 1
    && await page.getByLabel('Name of person 1').inputValue() === '' && /A new trip started\./.test(await page.locator('.tr-removed').textContent()), 'New trip: a blank trip, with Bring back');
  await act(page, () => page.getByRole('button', { name: 'Bring back' }).click());
  ok(await page.getByLabel('Name of the trip').inputValue() === 'Goa, December 2026' && JSON.stringify(await table(page)) === JSON.stringify(finalRows), 'brought back: the trip as it was');

  // ---------------------------------------------------------------- kept while the page is open; nothing stored
  await page.goto(`${base}#/billsplit`);
  await page.locator('.tool-body input').first().waitFor({ state: 'attached' });
  await page.goto(`${base}#/trip`);
  await page.locator('.tr-person').first().waitFor();
  await page.waitForTimeout(400);
  ok(await page.getByLabel('Name of the trip').inputValue() === 'Goa, December 2026' && JSON.stringify(await table(page)) === JSON.stringify(finalRows), 'back in the tab: the trip as it was');
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  ok(!/Asha|Goa|okaxis/.test(stored), `nothing of the trip stored in the browser (${stored.slice(0, 120)})`);
  const left = await released(page, 'trip');
  ok(!left.length, `leaving the tab keeps nothing (${left.length} blob URLs)`);
  ok(!page.errors.length, `no page errors (${page.errors.join(' | ')})`);

  // ---------------------------------------------------------------- WCAG 2.2 A / AA, both themes
  for (const scheme of ['light', 'dark']) {
    const pg = await newPage({ viewport: { width: 1366, height: 900 }, colorScheme: scheme, bypassCSP: true });
    await pg.goto(`${base}#/trip`);
    await pg.locator('.tr-person').first().waitFor();
    const ch = pg.waitForEvent('filechooser');
    await act(pg, async () => { await pg.getByRole('button', { name: 'Load details' }).click(); await (await ch).setFiles(details); });
    await codesDrawn(pg);
    await act(pg, () => exp(pg, 3).getByLabel('Asha (%)').fill('40')); // an error on show too
    await pg.addScriptTag({ content: AXE });
    const r = await pg.evaluate((tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }), TAGS);
    const v = r.violations.map((x) => `${x.id} (${x.nodes.length}: ${x.nodes.slice(0, 3).map((n) => `${n.target} — ${String(n.failureSummary).replace(/\s+/g, ' ').slice(0, 200)}`).join(' | ')})`);
    ok(!v.length, `a trip with its codes and an error, ${scheme}: no WCAG 2.2 A / AA violations (${v.join('; ')})`);
    ok(!pg.errors.length, `${scheme}: no page errors (${pg.errors.join(' | ')})`);
    await pg.close();
  }

  // ---------------------------------------------------------------- the phone
  {
    const ph = await newPage(devices['iPhone 13']);
    await ph.goto(`${base}#/trip`);
    await ph.locator('.tr-person').first().waitFor();
    const ch = ph.waitForEvent('filechooser');
    await act(ph, async () => { await ph.getByRole('button', { name: 'Load details' }).click(); await (await ch).setFiles(details); });
    await codesDrawn(ph);
    const W = await ph.evaluate(() => innerWidth);
    const tb = await ph.locator('.tr-table').boundingBox();
    ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && tb.x >= 0 && tb.x + tb.width <= W, `phone: no sideways scroll; the table within the screen (${Math.round(tb.x + tb.width)} of ${W} px)`);
    const firstCell = await ph.locator('.tr-table tbody th').first().boundingBox();
    ok(firstCell.width >= 40, `phone: the names keep their width (${Math.round(firstCell.width)} px)`);
    const small = await ph.evaluate(() => [...document.querySelectorAll('.tool-body .btn, .actions .btn, .tool-body select, .tool-body input')].filter((e) => e.offsetParent)
      .map((e) => [e.getAttribute('aria-label') || e.title || e.textContent.trim().slice(0, 30), Math.round(e.getBoundingClientRect().height), Math.round(e.getBoundingClientRect().width)])
      .filter(([, hgt, w]) => hgt < 44 || w < 44));
    ok(!small.length, `phone: every control at least 44 × 44 px (${JSON.stringify(small.slice(0, 8))})`);
    const bar = ph.locator('.actions').getByRole('button', { name: 'Add an expense' });
    const n = await ph.locator('.tr-exp').count();
    await act(ph, () => bar.click());
    ok(await ph.locator('.tr-exp').count() === n + 1, 'phone: Add an expense in the bar at the foot');
    const links = await ph.locator('.tr-pay a').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')]));
    ok(links.length === 2 && links.every(([t, href]) => /^Pay ₹[\d,]+\.\d\d with a UPI app$/.test(t) && href.startsWith('upi://pay?pa=')), `phone: "Pay … with a UPI app" for each payment ${JSON.stringify(links)}`);
    ok(!ph.errors.length, `phone: no page errors (${ph.errors.join(' | ')})`);
    await ph.close();
  }
};
