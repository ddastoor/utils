// Trip Settle-Up (potentials #111): every expense of a trip or a shared flat's month — who paid, how much, for whom (everyone, some of
// them, by shares, by percentages or by exact amounts) — → each one's share in whole paise and the fewest payments that settle everyone,
// each with a UPI QR code for the exact amount to the payee's UPI ID; a summary to share on WhatsApp; Save details / Load details as a
// file of one's own (nothing is kept between visits). The reckoning by mathcore (m_trip_split, m_settle) through src/lib/trip.ts; the
// codes by zxing-cpp (the QR tab's upi()). Nothing leaves the device. PC + phones.
import './trip.css';
import { h, card, field, stack, note, button, select, clear, toast, errMsg, downloadBlob, shareOrDownload, input, actions, copy, pickFiles, type Mount } from '../ui';
import { upi } from '../lib/qrdata';
import * as T from '../lib/trip';

const blankTrip = (): T.Trip => ({ name: '', people: [{ name: '', upi: '' }, { name: '', upi: '' }, { name: '', upi: '' }], expenses: [T.emptyExpense(3)] });
/** kept while the page is open */
const kept: { trip: T.Trip; before: T.Trip | null; removedWhat: string; notes: string[] } = { trip: blankTrip(), before: null, removedWhat: '', notes: [] };
const copyTrip = (t: T.Trip): T.Trip => JSON.parse(JSON.stringify(t));

export const mount: Mount = (root, ctx) => {
  let alive = true;
  const trip = () => kept.trip;
  const name = (p: number) => T.nameOf(trip(), p);

  // ---------------------------------------------------------------- the engine (mathcore: a small engine, at open)
  let engine: Awaited<ReturnType<typeof import('../wasm/mathcore').mathcore>> | null = null;
  let reckoning: T.Reckoning | null = null, seq = 0, timer = 0;
  const changed = (now = false) => {
    if (kept.before && !now) { kept.before = null; drawRemoved(); }
    clearTimeout(timer);
    timer = window.setTimeout(() => { void reckon(); }, now ? 0 : 120);
  };
  async function reckon() {
    const my = ++seq;
    try {
      if (!engine) { const { mathcore } = await import('../wasm/mathcore'); engine = await mathcore(); }
      if (!alive || my !== seq) return;
      reckoning = T.reckon(trip(), engine);
    } catch (e) { reckoning = null; if (alive) resultBox.replaceChildren(note(`The trip could not be worked out: ${errMsg(e)}`, 'err')); return; }
    drawShares(); drawResult();
    root.dataset.reckoned = String((+(root.dataset.reckoned || 0)) + 1);
  }

  // ---------------------------------------------------------------- the trip: its name and its people
  const tripName = input({ value: trip().name, placeholder: 'e.g. Goa, December 2026 · Flat 4B, November', attrs: { maxlength: 100, autocomplete: 'off' }, onInput: (v) => { trip().name = v; changed(); } });
  const peopleBox = h('div', { class: 'tr-people', role: 'list', 'aria-label': 'The people' });
  const removedBox = h('div', { class: 'tr-removed', 'aria-live': 'polite' });
  const loaded = h('div', { class: 'stack' });
  let namesTimer = 0;
  function drawPeople() {
    clear(peopleBox);
    trip().people.forEach((p, i) => {
      const nm = input({ value: p.name, placeholder: `Person ${i + 1}`, attrs: { maxlength: 100, autocomplete: 'off', 'aria-label': `Name of person ${i + 1}` },
        onInput: (v) => { p.name = v; changed(); clearTimeout(namesTimer); namesTimer = window.setTimeout(() => { if (alive) drawExpenses(); }, 300); } });
      const id = input({ value: p.upi, placeholder: 'UPI ID — e.g. name@okaxis', attrs: { maxlength: 256, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', inputmode: 'email', class: 'input tr-upi', 'aria-label': `UPI ID of person ${i + 1}` },
        onInput: (v) => { p.upi = v.trim(); changed(); } });
      const rm = button('', () => removePerson(i), { small: true, variant: 'ghost', icon: 'X', title: `Remove person ${i + 1}` });
      rm.disabled = trip().people.length <= 1;
      peopleBox.append(h('div', { class: 'tr-person', role: 'listitem' }, nm, id, rm));
    });
    addPerson.disabled = trip().people.length >= T.MAX_PEOPLE;
  }
  const addPerson = button('Add a person', () => {
    const t = trip();
    if (t.people.length >= T.MAX_PEOPLE) return;
    t.people.push({ name: '', upi: '' });
    // everyone equally takes the new person in; "some of them" leaves them out until they are chosen
    for (const e of t.expenses) { e.among.push(e.kind !== 'some'); e.values.push(''); }
    drawPeople(); drawExpenses(); changed();
    (peopleBox.lastElementChild?.querySelector('input') as HTMLInputElement | null)?.focus();
  }, { small: true, icon: 'UserPlus' });
  function removePerson(i: number) {
    const t = trip();
    const paid = t.expenses.filter((e) => e.payer === i && e.paise).length;
    if (paid) { toast(`${name(i)} paid ${paid === 1 ? 'an expense' : `${paid} expenses`}: change who paid ${paid === 1 ? 'it' : 'them'} first.`, 'err', 5000); return; }
    const before = copyTrip(t), who = name(i);
    t.people.splice(i, 1);
    for (const e of t.expenses) {
      e.among.splice(i, 1); e.values.splice(i, 1);
      if (e.payer > i) e.payer--; else if (e.payer === i) e.payer = 0;
    }
    drawPeople(); drawExpenses(); changed();
    kept.before = before; kept.removedWhat = `${who} removed.`; drawRemoved();
  }
  function drawRemoved() {
    clear(removedBox);
    if (!kept.before) return;
    removedBox.append(h('div', { class: 'row tr-removed-row' }, h('span', { class: 'small' }, kept.removedWhat),
      button('Bring back', () => { if (!kept.before) return; kept.trip = kept.before; kept.before = null; drawAll(); changed(true); }, { small: true, variant: 'ghost', icon: 'Undo2' })));
  }

  // ---------------------------------------------------------------- the expenses
  const expBox = h('ol', { class: 'tr-exps', 'aria-label': 'The expenses' });
  const expHead = h('p', { class: 'small muted tr-exphead' });
  const shareLines = new Map<T.Expense, HTMLElement>();
  const peopleOptions = (): Array<[string, string]> => trip().people.map((_, p) => [String(p), name(p)]);
  function drawExpenses() {
    clear(expBox); shareLines.clear();
    trip().expenses.forEach((e, i) => expBox.append(expenseEl(e, i)));
    addExpense.disabled = trip().expenses.length >= T.MAX_EXPENSES;
    drawShares();
  }
  function expenseEl(e: T.Expense, i: number): HTMLElement {
    const t = trip(), np = t.people.length;
    const what = input({ value: e.what, placeholder: 'e.g. Hotel, 2 nights', attrs: { maxlength: 200, autocomplete: 'off' }, onInput: (v) => { e.what = v; changed(); } });
    const amt = input({ value: e.paise ? T.rupees(e.paise).replace(/,/g, '').replace('−', '-') : '', placeholder: '0.00', attrs: { inputmode: 'decimal', autocomplete: 'off', class: 'input tr-amt' },
      onInput: (v, el) => {
        const p = v.trim() ? T.paiseOf(v) : 0;
        el.setAttribute('aria-invalid', String(p === null));
        if (p !== null) { e.paise = p; changed(); }
      } });
    const payer = select(peopleOptions(), String(Math.min(e.payer, np - 1)), (v) => { e.payer = +v; changed(); });
    const date = input({ type: 'date', value: e.date, onInput: (v) => { e.date = v; changed(); } });
    const kind = select(T.KINDS, e.kind, (v) => { e.kind = v; fill(e); drawSplit(); changed(); });
    const splitBox = h('div', { class: 'tr-split' });
    const line = h('p', { class: 'small tr-shares', 'aria-live': 'polite' });
    shareLines.set(e, line);
    const rm = button('', () => removeExpense(i), { small: true, variant: 'ghost', icon: 'Trash2', title: `Remove expense ${i + 1}` });
    function drawSplit() {
      clear(splitBox);
      if (e.kind === 'some') {
        splitBox.append(h('div', { class: 'tr-chips', role: 'group', 'aria-label': 'Who shared it' }, ...t.people.map((_, p) => {
          const b = h('button', { type: 'button', class: ['btn', 'btn-secondary', 'btn-sm', 'tr-chip'], 'aria-pressed': String(!!e.among[p]) }, name(p));
          b.addEventListener('click', () => { e.among[p] = !e.among[p]; b.setAttribute('aria-pressed', String(e.among[p])); changed(); });
          return b;
        })));
      } else if (e.kind !== 'equal') {
        const unit = e.kind === 'shares' ? 'shares' : e.kind === 'percent' ? '%' : '₹';
        splitBox.append(h('div', { class: 'tr-vals' }, ...t.people.map((_, p) => field(`${name(p)} (${unit})`, input({
          value: e.values[p] ?? '', placeholder: e.kind === 'exact' ? '0.00' : '0',
          attrs: { inputmode: 'decimal', autocomplete: 'off', maxlength: 30 },
          onInput: (v) => { e.values[p] = v; changed(); },
        })))));
      }
    }
    drawSplit();
    return h('li', { class: 'tr-exp', 'aria-label': `Expense ${i + 1}` },
      h('div', { class: 'tr-exp-row' },
        field('What', what), field('Amount (₹)', amt), field('Paid by', payer), field('Date', date), rm),
      h('div', { class: 'tr-split-row' }, field('Shared', kind), splitBox),
      line);
  }
  /** a split chosen anew starts from equal shares, percentages that add up to 100 or amounts that add up to the expense */
  function fill(e: T.Expense) {
    const np = trip().people.length;
    if (e.values.some((v) => v.trim())) return;
    if (e.kind === 'shares') e.values = Array(np).fill('1');
    else if (e.kind === 'percent' || e.kind === 'exact') {
      const whole = e.kind === 'percent' ? 10000 : Math.max(0, e.paise), base = Math.floor(whole / np), left = whole - base * np;
      e.values = Array.from({ length: np }, (_, p) => {
        const v = base + (p < left ? 1 : 0);
        return e.kind === 'percent' ? (v / 100).toFixed(2).replace(/\.?0+$/, '') : T.rupees(v).replace(/,/g, '');
      });
    }
  }
  const addExpense = button('Add an expense', () => {
    const t = trip();
    if (t.expenses.length >= T.MAX_EXPENSES) return;
    const last = t.expenses[t.expenses.length - 1];
    t.expenses.push(T.emptyExpense(t.people.length, last ? last.payer : 0));
    drawExpenses(); changed();
    const li = expBox.lastElementChild as HTMLElement | null;
    li?.scrollIntoView({ block: 'nearest' });
    (li?.querySelector('input') as HTMLInputElement | null)?.focus({ preventScroll: true });
  }, { icon: 'Plus' });
  function removeExpense(i: number) {
    const t = trip(), before = copyTrip(t), e = t.expenses[i];
    t.expenses.splice(i, 1);
    drawExpenses(); changed();
    kept.before = before; kept.removedWhat = `${e.what.trim() ? `“${e.what.trim()}”` : `Expense ${i + 1}`} removed.`; drawRemoved();
  }
  /** each expense's line: each one's share, or why it cannot be shared */
  function drawShares() {
    const r = reckoning, t = trip();
    t.expenses.forEach((e, i) => {
      const line = shareLines.get(e);
      if (!line) return;
      const err = r?.errors.find((x) => x.expense === i);
      line.dataset.kind = err ? 'err' : '';
      if (err) { line.textContent = err.message; return; }
      const cells = r?.cells.get(i);
      line.textContent = !e.paise ? 'Type the amount.' : cells ? cells.map((c, p) => (c ? `${name(p)} ${T.inr(c)}` : '')).filter(Boolean).join(' · ') : '';
    });
    const n = r?.used.length || 0;
    expHead.textContent = n ? `${n} expense${n === 1 ? '' : 's'} · ${T.inr(r!.spent)} in all` : '';
  }

  // ---------------------------------------------------------------- the settle-up
  const resultBox = h('div', { class: 'stack', 'aria-live': 'polite' });
  let codesSeq = 0;
  function drawResult() {
    const r = reckoning, t = trip();
    clear(resultBox);
    if (!r) return;
    const my = ++codesSeq;
    if (r.errors.length) resultBox.append(note(h('span', null, `${r.errors.length === 1 ? 'An expense is' : `${r.errors.length} expenses are`} left out until ${r.errors.length === 1 ? 'it is' : 'they are'} put right: `,
      ...r.errors.slice(0, 5).flatMap((x, k) => [k ? '; ' : '', x.message]), r.errors.length > 5 ? ' …' : ''), 'warn'));
    if (!r.used.length) { resultBox.append(h('p', { class: 'muted' }, 'Type an expense — what it was, how much and who paid — and each one’s share and the payments that settle everyone appear here.')); return; }
    resultBox.append(h('p', { class: 'tr-total' }, h('strong', null, T.inr(r.spent)), ` spent in ${r.used.length} expense${r.used.length === 1 ? '' : 's'} · ${t.people.length} ${t.people.length === 1 ? 'person' : 'people'}`));
    if (r.approx) resultBox.append(note('Worked out in double precision (the numbers are beyond what 128 bits hold): a share may be a paisa off.', 'info'));
    // each one: paid, share, balance
    resultBox.append(h('div', { class: 'tr-tablewrap' }, h('table', { class: 'tr-table' },
      h('caption', { class: 'sr-only' }, 'What each one paid, their share and what they get back or owe'),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Person'), h('th', { scope: 'col' }, 'Paid'), h('th', { scope: 'col' }, 'Share'), h('th', { scope: 'col' }, 'Balance'))),
      h('tbody', null, ...t.people.map((_, p) => {
        const b = r.balance[p];
        return h('tr', { 'data-person': p },
          h('th', { scope: 'row' }, name(p)), h('td', null, T.inr(r.paid[p])), h('td', null, T.inr(r.share[p])),
          h('td', { class: b > 0 ? 'tr-gets' : b < 0 ? 'tr-owes' : 'muted' }, ...(b ? [h('span', { class: 'tr-bword' }, b > 0 ? 'gets back' : 'owes'), ' ', h('span', { class: 'tr-bamt' }, T.inr(Math.abs(b)))] : ['settled'])));
      })))));
    // the payments
    const n = r.payments.length;
    resultBox.append(h('h4', { class: 'tr-payhead' }, n ? `${n === 1 ? 'One payment settles' : `${n} payments settle`} everyone` : 'Everyone is settled: no payment is needed'));
    if (n) resultBox.append(h('p', { class: 'small muted' }, r.proven ? `The fewest possible${n > 1 ? ' — no other way settles everyone in fewer payments' : ''}. Each goes from one who owes to one who is owed.`
      : `More than 20 people have a balance: the fewest is not searched for — pairs that cancel pay each other, then the largest debt is paid to the largest credit (never more than one payment fewer than the people).`));
    const pays = h('ol', { class: 'tr-pays' });
    for (const pay of r.payments) pays.append(paymentEl(pay, my));
    resultBox.append(pays);
    const text = T.summary(t, r);
    resultBox.append(h('div', { class: 'row' },
      button('Copy the settle-up', () => copy(text), { icon: 'Copy', variant: 'primary', title: 'Each payment and each one’s balance, as text — to paste into WhatsApp or a message' }),
      'share' in navigator ? button('Share', () => navigator.share({ text }).catch(() => {}), { icon: 'Share2' }) : null));
  }
  function paymentEl(pay: T.Payment, my: number): HTMLElement {
    const t = trip(), to = t.people[pay.to], payee = name(pay.to);
    const li = h('li', { class: 'tr-pay', 'data-from': pay.from, 'data-to': pay.to, 'data-paise': pay.paise },
      h('p', { class: 'tr-payline' }, h('strong', null, name(pay.from)), ' pays ', h('strong', null, payee), ' ', h('strong', { class: 'tr-payamt' }, T.inr(pay.paise))));
    if (!to?.upi) { li.append(h('p', { class: 'small muted' }, `Type ${payee}’s UPI ID above for a code to scan.`)); return li; }
    const u = upi({ vpa: to.upi, name: payee, amount: (pay.paise / 100).toFixed(2), note: T.upiNote(t, pay) });
    if (!u.text) { u.errors.forEach((w) => li.append(note(w, 'warn'))); return li; }
    const qr = h('div', { class: 'tr-code', role: 'img', 'aria-label': `QR code: pay ${payee} ${T.inr(pay.paise)} by UPI` });
    li.append(h('div', { class: 'tr-paybody' }, qr, h('div', { class: 'stack' },
      h('p', { class: 'small' }, `${name(pay.from)}: scan the code with any UPI app${ctx.isMobile ? ', or tap' : ''} — it pays ${payee} (${to.upi}) exactly ${T.inr(pay.paise)}.`),
      ctx.isMobile ? h('a', { class: 'btn btn-secondary btn-sm', href: u.text }, `Pay ${T.inr(pay.paise)} with a UPI app`) : null,
      button('Save QR (PNG)', async () => {
        const { svgToPng } = await import('../lib/qrdraw');
        const svg = qr.innerHTML;
        if (!svg) throw new Error('No code yet.');
        const blob = await svgToPng(svg, 1024), file = `${name(pay.from)}-pays-${payee}.png`.replace(/[\\/:*?"<>|]+/g, '');
        await (ctx.isMobile ? shareOrDownload(blob, file) : downloadBlob(blob, file));
      }, { icon: 'Download', small: true }))));
    u.warnings.forEach((w) => li.append(note(w, 'warn')));
    void import('../lib/qrdraw').then(({ qrSvg }) => qrSvg(u.text)).then((s) => { if (alive && my === codesSeq) { qr.innerHTML = s; qr.dataset.text = u.text; } }).catch(() => {}); // zint's own SVG (our generated markup)
    return li;
  }

  // ---------------------------------------------------------------- the details file
  const saveDetails = () => {
    const t = trip();
    if (!t.expenses.some((e) => e.paise) && !t.people.some((p) => p.name.trim())) { toast('Type the people and an expense first.', 'err'); return; }
    const base = (t.name.trim() || 'trip').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-').toLowerCase().slice(0, 60) || 'trip';
    downloadBlob(new Blob([T.detailsFile(t)], { type: 'application/json' }), `${base}-settle-up.json`);
    toast('Details saved as a file on this device', 'ok');
  };
  const loadDetails = async () => {
    const [f] = await pickFiles('application/json,.json');
    if (!f || !alive) return;
    try {
      if (f.size > 5_000_000) throw new Error('This file is too large to be a details file.');
      const r = T.readDetails(await f.text());
      if ('error' in r) throw new Error(r.error);
      kept.trip = r.trip; kept.before = null; kept.notes = r.left;
      if (!kept.trip.expenses.length) kept.trip.expenses.push(T.emptyExpense(kept.trip.people.length));
      drawAll(); changed(true);
      toast(`Details loaded: ${r.trip.people.length} people, ${r.trip.expenses.length} expense${r.trip.expenses.length === 1 ? '' : 's'}`, 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  };
  const newTrip = () => {
    const before = copyTrip(trip());
    kept.trip = blankTrip(); kept.notes = [];
    drawAll(); changed(true);
    kept.before = before; kept.removedWhat = 'A new trip started.'; drawRemoved();
  };
  function drawNotes() { loaded.replaceChildren(...kept.notes.map((n) => note(n, 'warn'))); }
  function drawAll() { tripName.value = trip().name; drawPeople(); drawExpenses(); drawNotes(); drawRemoved(); }

  // ---------------------------------------------------------------- the tab
  const tools = h('div', { class: 'row tr-tools' },
    button('Load details', loadDetails, { icon: 'FolderOpen', small: true, variant: 'ghost', title: 'Open a details file you saved earlier' }),
    button('Save details', saveDetails, { icon: 'Save', small: true, variant: 'ghost', title: 'Keep the trip in a file on your device (nothing is stored in the browser)' }),
    button('New trip', newTrip, { icon: 'RotateCcw', small: true, variant: 'ghost', title: 'Start again with no people and no expenses (Bring back undoes it)' }));
  root.append(stack(
    card('The trip', tools, loaded, field('Name of the trip', tripName),
      h('h4', { class: 'tr-sub' }, 'Who is in it'), peopleBox, h('div', { class: 'row' }, addPerson), removedBox,
      h('p', { class: 'small muted' }, 'A UPI ID is needed only for those who get money back: their payments then come with a QR code for the exact amount.')),
    card('Expenses', expHead, expBox, ctx.isMobile ? null : h('div', { class: 'row' }, addExpense),
      h('p', { class: 'small muted' }, 'Shared: everyone equally, some of them equally, by shares (2 : 1 : 1 — a couple counts twice), by percentages, or by exact amounts. A refund is an amount below zero (−2,000). Money one gave another is an expense paid by the one who gave, shared by the one who got it.')),
    card('Settle up', resultBox),
    note('Everything is worked out on this device: names, UPI IDs and amounts never leave it, and nothing is kept when you leave or reload — Save details keeps a file of your own, to open here again.', 'info')));
  if (ctx.isMobile) root.append(actions(addExpense));
  drawAll();
  changed(true);
  return () => { alive = false; seq++; codesSeq++; clearTimeout(timer); clearTimeout(namesTimer); };
};
