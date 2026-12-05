// Trip Settle-Up (potentials #111): mathcore's m_trip_split and m_settle held to references written here — every share against an
// exact reckoning in BigInt fractions (each person's total within a paisa of the exact one, every cell within two, each expense adding
// up to its amount, exact amounts kept as given), and the payments against a search of every way of cutting the people into groups
// that settle among themselves (the fewest payments, for up to 8 people with a balance), on known answers and thousands of random
// trips; then the tab's own reckoning (src/lib/trip.ts): the splits as people type them, the payments, the summary, the details file.
const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const lcm = (a, b) => (a / gcd(a, b)) * b;

/** a deterministic random source (mulberry32) */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

/** the exact shares: each person's exact share of each expense as N / D (one D for the trip) */
function exactShares(amounts, weights, exact, np) {
  let D = 1n;
  amounts.forEach((_, e) => { if (!exact[e]) D = lcm(D, weights[e].reduce((s, x) => s + BigInt(x), 0n)); });
  return amounts.map((a, e) => {
    if (exact[e]) return weights[e].map((x) => BigInt(x) * D);
    const s = weights[e].reduce((x, y) => x + BigInt(y), 0n);
    return weights[e].map((x) => (BigInt(a) * BigInt(x) * D) / s);
  }).concat([[D]]);
}

/** every way of cutting the balances into groups that each add up to zero: the most groups (brute force over set partitions) */
function mostGroups(b) {
  const xs = b.filter((x) => x !== 0);
  let best = 0;
  const blocks = [];
  (function put(i) {
    if (i === xs.length) { if (blocks.every((s) => s === 0)) best = Math.max(best, blocks.length); return; }
    for (let k = 0; k < blocks.length; k++) { blocks[k] += xs[i]; put(i + 1); blocks[k] -= xs[i]; }
    blocks.push(xs[i]); put(i + 1); blocks.pop();
  })(0);
  return { k: xs.length, groups: best };
}

export default async (t, ctx) => {
  const { bindMathcore } = await ctx.load('/src/wasm/mathcore.ts');
  const m = bindMathcore(await ctx.wasm('mathcore'));

  // ------------------------------------------------------------------ the split: known answers
  let r = m.tripSplit([10000, 10000, 10000], [[1, 1, 1], [1, 1, 1], [1, 1, 1]], [false, false, false], 3);
  t.eq(r.cells, [[3334, 3333, 3333], [3333, 3334, 3333], [3333, 3333, 3334]], '₹100 among three, three times: the odd paisa goes round');
  t.eq(r.totals, [10000, 10000, 10000], '… and everyone pays exactly ₹100 in all');
  r = m.tripSplit([1001], [[200, 100, 100]], [false], 3);
  t.eq(r.cells[0], [501, 250, 250], 'shares 2 : 1 : 1 of ₹10.01 — the odd paisa to the largest remainder');
  r = m.tripSplit([999], [[5000, 3000, 2000]], [false], 3);
  t.eq(r.cells[0], [499, 300, 200], '50 / 30 / 20 % of ₹9.99');
  r = m.tripSplit([2500, 900], [[1000, 1500, 0], [1, 1, 1]], [true, false], 3);
  t.eq(r.cells, [[1000, 1500, 0], [300, 300, 300]], 'exact amounts kept as given, an equal split beside them');
  r = m.tripSplit([10000, 900], [[1, 1, 1], [700, 100, 100]], [false, true], 3);
  t.eq(r.cells[1], [700, 100, 100], 'exact amounts after an expense with odd paise: still as given');
  r = m.tripSplit([-3000], [[1, 1, 1]], [false], 3);
  t.eq(r.cells[0], [-1000, -1000, -1000], 'a refund shared like an expense');
  r = m.tripSplit([1000], [[0, 1, 0, 1]], [false], 4);
  t.eq(r.cells[0], [0, 500, 0, 500], 'some of them: only those who shared it');
  t.throws(() => m.tripSplit([1000], [[0, 0, 0]], [false], 3), /shared by no one/, 'an expense shared by no one: refused');
  t.throws(() => m.tripSplit([1000], [[300, 300, 300]], [true], 3), /do not add up/, 'exact amounts that do not add up: refused');
  t.throws(() => m.tripSplit([1000], [[2, -1, 1]], [false], 3), /below zero/, 'a share below zero: refused');
  t.eq(m.tripSplit([], [], [], 2).totals, [0, 0], 'no expenses: nothing to pay');

  // ------------------------------------------------------------------ the split against exact fractions: random trips
  const R = rng(111);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  let bad = [], trips = 0, cellsChecked = 0;
  for (let n = 0; n < 3000; n++) {
    const np = ri(1, 12), ne = ri(1, 30);
    const amounts = [], weights = [], exact = [];
    for (let e = 0; e < ne; e++) {
      const amt = R() < 0.05 ? -ri(1, 500000) : ri(1, R() < 0.5 ? 100000 : 5000000);
      const kind = ri(0, 4);
      let w;
      if (kind === 0) w = Array(np).fill(1);
      else if (kind === 1) { w = Array.from({ length: np }, () => (R() < 0.5 ? 1 : 0)); if (!w.some(Boolean)) w[ri(0, np - 1)] = 1; }
      else if (kind === 2) { w = Array.from({ length: np }, () => ri(0, 4) * 100 + (R() < 0.3 ? 50 : 0)); if (!w.some(Boolean)) w[0] = 100; }
      else if (kind === 3) {   // percentages in basis points adding up to 10,000
        const cut = Array.from({ length: np - 1 }, () => ri(0, 10000)).sort((a, b) => a - b);
        w = [...cut, 10000].map((c, i) => c - (i ? cut[i - 1] : 0));
      } else {                 // exact amounts adding up to the expense
        w = Array(np).fill(0);
        let left = amt;
        for (let p = 0; p < np - 1; p++) { const x = Math.round(left * R() * (amt < 0 ? 1 : 0.6)); w[p] = x; left -= x; }
        w[np - 1] = left;
      }
      amounts.push(amt); weights.push(w); exact.push(kind === 4);
    }
    const got = m.tripSplit(amounts, weights, exact, np);
    const ex = exactShares(amounts, weights, exact, np), D = ex.pop()[0];
    trips++;
    // each expense adds up to its amount; exact amounts as given; every cell within two paise of the exact one
    for (let e = 0; e < ne; e++) {
      const sum = got.cells[e].reduce((s, x) => s + x, 0);
      if (sum !== amounts[e]) bad.push(`trip ${n} expense ${e}: ${sum} ≠ ${amounts[e]}`);
      if (exact[e] && got.cells[e].some((x, p) => x !== weights[e][p])) bad.push(`trip ${n} expense ${e}: exact amounts changed`);
      for (let p = 0; p < np; p++) {
        cellsChecked++;
        const d = BigInt(got.cells[e][p]) * D - ex[e][p];
        if ((d < 0n ? -d : d) >= 2n * D) bad.push(`trip ${n} cell ${e},${p}: ${got.cells[e][p]} vs ${Number(ex[e][p]) / Number(D)}`);
      }
    }
    // each person's total within a paisa of the exact share of everything
    for (let p = 0; p < np; p++) {
      const exactTotal = ex.reduce((s, row) => s + row[p], 0n);
      const d = BigInt(got.totals[p]) * D - exactTotal;
      if ((d < 0n ? -d : d) >= D) bad.push(`trip ${n} person ${p}: ${got.totals[p]} vs ${Number(exactTotal) / Number(D)}`);
      const sumCells = got.cells.reduce((s, row) => s + row[p], 0);
      if (sumCells !== got.totals[p]) bad.push(`trip ${n} person ${p}: cells ${sumCells} ≠ total ${got.totals[p]}`);
    }
    if (got.approx) bad.push(`trip ${n}: worked out in double precision`);
    if (bad.length > 5) break;
  }
  t.ok(!bad.length, `${trips} random trips (${cellsChecked} cells; equal, some, shares, percentages, exact amounts, refunds): each expense adds up, exact amounts kept, every cell within two paise and every total within one of the exact shares${bad.length ? ` — ${bad.slice(0, 5).join('; ')}` : ''}`);
  // numbers beyond 128 bits: the same in double precision
  {
    const primes = [1000003, 1000033, 1000037, 1000039, 1000081, 1000099, 1000117, 1000121];
    const amounts = primes.map((_, i) => 1234567 + i * 1001), weights = primes.map((pr) => [Math.floor(pr / 3), Math.floor(pr / 3), pr - 2 * Math.floor(pr / 3)]);
    const got = m.tripSplit(amounts, weights, primes.map(() => false), 3);
    const ex = exactShares(amounts, weights, primes.map(() => false), 3), D = ex.pop()[0];
    const near = got.totals.every((x, p) => { const d = BigInt(x) * D - ex.reduce((s, row) => s + row[p], 0n); return (d < 0n ? -d : d) <= D; });
    const adds = got.cells.every((row, e) => row.reduce((s, x) => s + x, 0) === amounts[e]);
    t.ok(got.approx && near && adds, `weights whose sums share no factor (eight primes near a million): worked out in double precision, still adding up, every total within a paisa (${got.totals.join(', ')})`);
  }

  // ------------------------------------------------------------------ who pays whom: known answers
  const apply = (bal, pays) => { const b = [...bal]; for (const p of pays) { b[p.from] += p.paise; b[p.to] -= p.paise; } return b; };
  let s = m.settle([-500, 500]);
  t.eq(s.payments, [{ from: 0, to: 1, paise: 500 }], 'one owes, one is owed: one payment');
  s = m.settle([-100, 100, -200, 200]);
  t.ok(s.payments.length === 2 && s.proven && s.groups === 2, `two pairs that cancel: two payments, not three (${JSON.stringify(s.payments)})`);
  s = m.settle([-100, -200, 150, 150]);
  t.ok(s.payments.length === 3 && s.groups === 1, 'no part adds up to zero: one payment fewer than the people');
  s = m.settle([-1, -2, 1, 2, -5, 5]);
  t.ok(s.payments.length === 3 && s.groups === 3 && apply([-1, -2, 1, 2, -5, 5], s.payments).every((x) => x === 0), 'three groups hidden among six: three payments');
  s = m.settle([0, 0, 0]);
  t.ok(s.payments.length === 0 && s.proven, 'everyone settled: no payment');
  s = m.settle([-700, 300, 0, 400]);
  t.ok(s.payments.every((p) => p.from === 0 && p.to !== 2) && s.payments.length === 2, 'a person who is settled takes no part');
  t.throws(() => m.settle([-100, 50]), /do not add up to zero/, 'balances that do not add up to zero: refused');

  // ------------------------------------------------------------------ who pays whom against every partition: random balances
  const S = rng(4242);
  const si = (a, b) => a + Math.floor(S() * (b - a + 1));
  bad = [];
  let sets = 0, paysChecked = 0;
  for (let n = 0; n < 2500; n++) {
    // groups that add up to zero, shuffled together (so that some sets hide several), now and then a settled person
    const bal = [];
    const g = si(1, 4);
    for (let k = 0; k < g && bal.length < 8; k++) {
      const size = si(2, 4), xs = [];
      for (let j = 0; j < size - 1; j++) xs.push((S() < 0.5 ? -1 : 1) * si(1, S() < 0.5 ? 20 : 500000));
      xs.push(-xs.reduce((a, b) => a + b, 0));
      bal.push(...xs.slice(0, 8 - bal.length));
    }
    const tot = bal.reduce((a, b) => a + b, 0);
    if (tot) bal[bal.length - 1] -= tot;
    if (S() < 0.2) bal.splice(si(0, bal.length), 0, 0);
    for (let i = bal.length - 1; i > 0; i--) { const j = si(0, i); [bal[i], bal[j]] = [bal[j], bal[i]]; }
    const got = m.settle(bal), want = mostGroups(bal);
    sets++;
    const after = apply(bal, got.payments);
    if (after.some((x) => x !== 0)) bad.push(`set ${n} ${JSON.stringify(bal)}: not settled`);
    if (got.payments.length !== want.k - want.groups) bad.push(`set ${n} ${JSON.stringify(bal)}: ${got.payments.length} payments, the fewest ${want.k - want.groups}`);
    if (!got.proven) bad.push(`set ${n}: not proven`);
    for (const p of got.payments) {
      paysChecked++;
      if (!(p.paise > 0 && bal[p.from] < 0 && bal[p.to] > 0)) bad.push(`set ${n}: a payment ${JSON.stringify(p)} not from one who owes to one who is owed`);
    }
    if (bad.length > 5) break;
  }
  t.ok(!bad.length, `${sets} random sets of balances (up to 8 people, groups hidden among them): settled exactly, as few payments as the best of every partition, each from one who owes to one who is owed (${paysChecked} payments)${bad.length ? ` — ${bad.slice(0, 5).join('; ')}` : ''}`);
  // twenty people: the search over every subset, quickly
  {
    const bal = Array.from({ length: 19 }, (_, i) => (i % 2 ? 1 : -1) * (1000 + i * 37));
    bal.push(-bal.reduce((a, b) => a + b, 0));
    const t0 = performance.now(), got = m.settle(bal), ms = performance.now() - t0;
    t.ok(got.proven && apply(bal, got.payments).every((x) => x === 0) && got.payments.length <= 19 && ms < 3000, `20 people with a balance: proven the fewest (${got.payments.length} payments, ${got.groups} groups) in ${Math.round(ms)} ms`);
  }
  // more than twenty: pairs that cancel first, then the largest debtor pays the largest creditor
  {
    const bal = [];
    for (let i = 0; i < 6; i++) bal.push(-(5000 + i), 5000 + i);
    for (let i = 0; i < 19; i++) bal.push((i % 2 ? 1 : -1) * (300 + i * 11));
    bal.push(-bal.reduce((a, b) => a + b, 0));
    const got = m.settle(bal), k = bal.filter(Boolean).length;
    t.ok(!got.proven && apply(bal, got.payments).every((x) => x === 0) && got.payments.length <= 6 + 19 && got.payments.length < k, `${k} people: the six pairs that cancel paid between themselves, the rest one payment fewer than its people (${got.payments.length} payments)`);
  }

  // ------------------------------------------------------------------ the tab's reckoning (src/lib/trip.ts)
  const T = await ctx.load('/src/lib/trip.ts');
  const people = [{ name: 'Asha', upi: 'asha@okaxis' }, { name: 'Ravi', upi: '' }, { name: 'Meera', upi: 'meera@ybl' }];
  const ex = (o) => ({ what: '', paise: 0, payer: 0, date: '', kind: 'equal', among: [true, true, true], values: ['', '', ''], ...o });
  const trip = { name: 'Goa', people, expenses: [
    ex({ what: 'Hotel', paise: 1200000, payer: 0 }),
    ex({ what: 'Dinner', paise: 450000, payer: 1, kind: 'shares', values: ['2', '1', '1'] }),
    ex({ what: 'Scooter', paise: 100000, payer: 2, kind: 'some', among: [true, false, true] }),
    ex({ what: 'Spa', paise: 300000, payer: 0, kind: 'percent', values: ['50', '25', '25'] }),
    ex({ what: 'Gifts', paise: 90000, payer: 2, kind: 'exact', values: ['400', '', '500'] }),
  ] };
  const res = T.reckon(trip, m);
  t.eq(res.errors, [], 'a trip of five expenses: no split refused');
  t.eq(res.paid, [1500000, 450000, 190000], 'what each paid');
  t.eq(res.share, [400000 + 225000 + 50000 + 150000 + 40000, 400000 + 112500 + 0 + 75000 + 0, 400000 + 112500 + 50000 + 75000 + 50000], 'each one\'s share: equal, shares, some of them, percentages, exact amounts');
  t.ok(res.balance.reduce((a, b) => a + b, 0) === 0 && apply(res.balance, res.payments).every((x) => x === 0), `the payments settle everyone (${res.payments.map((p) => `${people[p.from].name} → ${people[p.to].name} ${p.paise}`).join(', ')})`);
  // the splits as people type them
  const bad1 = T.reckon({ ...trip, expenses: [ex({ what: 'Fuel', paise: 300000, kind: 'percent', values: ['50', '30', '10'] })] }, m);
  t.ok(/add up to 90 %/.test(bad1.errors[0]?.message || ''), `percentages that do not add up to 100: said (${bad1.errors[0]?.message})`);
  const bad2 = T.reckon({ ...trip, expenses: [ex({ what: 'Fuel', paise: 300000, kind: 'exact', values: ['1,000', '1000.50', ''] })] }, m);
  t.ok(/₹2,000\.50.*₹3,000\.00/.test(bad2.errors[0]?.message || ''), `exact amounts that do not add up: said with both sums (${bad2.errors[0]?.message})`);
  const bad3 = T.reckon({ ...trip, expenses: [ex({ what: 'Fuel', paise: 300000, kind: 'some', among: [false, false, false] })] }, m);
  t.ok(/who shared/i.test(bad3.errors[0]?.message || ''), `some of them, but no one chosen: said (${bad3.errors[0]?.message})`);
  t.eq(T.paiseOf('₹1,23,456.7'), 12345670, 'amounts as people write them: ₹, Indian grouping, one decimal');
  t.eq(T.paiseOf('12.345'), null, 'three decimals: not an amount');
  // the summary
  const text = T.summary(trip, res);
  t.ok(/^Goa — settle up/m.test(text) && /₹21,400\.00 spent in 5 expenses/.test(text) && /Asha/.test(text) && /asha@okaxis|meera@ybl/.test(text), `the summary to share: ${JSON.stringify(text.slice(0, 160))}`);
  // the details file
  const file = T.detailsFile(trip, new Date('2026-12-05T10:00:00Z'));
  const back = T.readDetails(file);
  t.ok(!back.error && JSON.stringify(back.trip) === JSON.stringify(trip), 'Save details / Load details: the trip back as it was');
  t.ok(/not a details file/i.test(T.readDetails('{"app":"SuperUtils","kind":"emergency-card","format":1}').error || ''), 'another tab\'s details: refused in words');
  t.ok(/not JSON|could not be read/i.test(T.readDetails('hello').error || ''), 'not JSON: refused in words');
  const odd = JSON.parse(file); odd.trip.expenses[0].payer = 7; odd.trip.expenses.push({ what: 'x', paise: 'lots' });
  const back2 = T.readDetails(JSON.stringify(odd));
  t.ok(!back2.error && back2.trip.expenses.length === 5 && back2.trip.expenses[0].payer === 0 && back2.left.length >= 1, `values that cannot be: left out and said (${back2.left?.join('; ')})`);
};
