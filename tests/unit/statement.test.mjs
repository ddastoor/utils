// UPI & Bank Statement Analyser (src/lib/statement.ts): amounts in paise, dates, the narration decoder (the big banks'
// UPI shapes, IMPS / NEFT / ATM / POS / auto-debit / interest / charges), column mapping and the analysis — known
// answers on hand-made statement tables (the lib's input is already-extracted { head, rows }; the e2e suite drives the
// whole PDF / Excel / CSV pipeline on real files). No external reference tool exists for narration decoding.

export default async (t, { load }) => {
  const S = await load('src/lib/statement.ts');

  // ---- amounts (integer paise) ------------------------------------------------------------------------------------
  const pz = [
    ['1,234.56', 123456], ['1,23,456', 12345600], ['1234', 123400], ['500.5', 50050], ['₹ 2,000.00', 200000],
    ['Rs. 99', 9900], ['INR 10.00', 1000], ['(1,234.00)', -123400], ['100 Dr', -10000], ['100.00 Cr', 10000],
    ['-250.00', -25000], ['0.00', 0], ['-', null], ['', null], ['  ', null], ['abc', null], ['N/A', null],
  ];
  for (const [s, want] of pz) t.eq(S.paise(s), want, `paise(${JSON.stringify(s)})`);
  t.eq(S.rupees(123456), '₹1,234.56', 'rupees 123456');
  t.eq(S.rupees(12345600), '₹1,23,456.00', 'rupees 1,23,456');
  t.eq(S.rupees(-5000), '-₹50.00', 'rupees negative');
  t.eq(S.rupees(100000000), '₹10,00,000.00', 'rupees 10 lakh');

  // ---- dates ------------------------------------------------------------------------------------------------------
  const dd = [
    ['01/11/2026', '2026-11-01'], ['13/11/2026', '2026-11-13'], ['11/13/2026', '2026-11-13'],
    ['2026-11-01', '2026-11-01'], ['01-Nov-2026', '2026-11-01'], ['1 November 2026', '2026-11-01'],
    ['Nov 1, 2026', '2026-11-01'], ['01-11-26', '2026-11-01'], ['1.4.2026', '2026-04-01'],
    ['31/02/2026', null], ['garbage', null], ['', null], ['01/11/2026 10:30:00', '2026-11-01'],
  ];
  for (const [s, want] of dd) t.eq(S.cellDate(s), want, `cellDate(${JSON.stringify(s)})`);

  // ---- the narration decoder --------------------------------------------------------------------------------------
  const dec = (s) => S.decodeNarration(s);
  let n;

  n = dec('UPI-SWIGGY LIMITED-SWIGGY.PAYU@HDFCBANK-HDFC0MERUPI-412345678901-PAYMENT');
  t.eq(n.channel, 'upi', 'HDFC UPI channel');
  t.eq(n.party, 'Swiggy Limited', 'HDFC UPI party');
  t.eq(n.vpa, 'swiggy.payu@hdfcbank', 'HDFC UPI vpa');
  t.eq(n.bank, 'HDFC Bank', 'HDFC UPI bank (IFSC prefix)');
  t.eq(n.ref, '412345678901', 'HDFC UPI ref');
  t.eq(n.kind, 'food', 'HDFC UPI kind food');

  n = dec('UPI/DR/412345678902/ZOMATO/YESB/zomato@ybl/Order');
  t.eq(n.channel, 'upi', 'slash UPI channel');
  t.eq(n.dir, 'debit', 'slash UPI dir');
  t.eq(n.party, 'Zomato', 'slash UPI party');
  t.eq(n.bank, 'Yes Bank', 'slash UPI bank (code token)');
  t.eq(n.app, 'PhonePe', 'slash UPI app (ybl handle)');
  t.eq(n.kind, 'food', 'slash UPI kind');

  n = dec('TO TRANSFER-UPI/DR/412345678903/RAHUL KUMAR/SBIN/rahul@oksbi');
  t.eq(n.channel, 'upi', 'SBI UPI channel');
  t.eq(n.dir, 'debit', 'SBI UPI dir (TO TRANSFER)');
  t.eq(n.party, 'Rahul Kumar', 'SBI UPI party (prefix stripped)');
  t.eq(n.bank, 'State Bank of India', 'SBI UPI bank');
  t.eq(n.app, 'Google Pay', 'SBI UPI app (oksbi handle)');
  t.eq(n.merchant, false, 'SBI UPI not a merchant');
  t.eq(n.kind, 'people', 'SBI UPI kind people');

  n = dec('UPI/P2M/412345678904/BigBasket/UTIB/bigbasket@axl');
  t.eq(n.merchant, true, 'Axis P2M merchant');
  t.eq(n.party, 'BigBasket', 'Axis P2M party');
  t.eq(n.bank, 'Axis Bank', 'Axis P2M bank');
  t.eq(n.kind, 'grocery', 'Axis P2M kind grocery');

  n = dec('ATW/412345678905/SELF/HDFC ATM MUMBAI');
  t.eq(n.channel, 'atm', 'ATM channel');
  t.eq(n.kind, 'cash', 'ATM kind cash');
  t.eq(n.dir, 'debit', 'ATM dir debit');

  n = dec('POS 412345 SWIGGY INSTAMART BANGALORE');
  t.eq(n.channel, 'pos', 'POS channel');
  t.eq(n.merchant, true, 'POS merchant');
  t.eq(n.kind, 'grocery', 'POS kind (instamart)');

  n = dec('NEFT-SBIN0001234-ACME CORP-N123456789012345');
  t.eq(n.channel, 'neft', 'NEFT channel');
  t.eq(n.party, 'Acme Corp', 'NEFT party');
  t.eq(n.kind, 'transfer', 'NEFT kind transfer');

  n = dec('IMPS/412345678906/PRIYA/HDFC');
  t.eq(n.channel, 'imps', 'IMPS channel');
  t.eq(n.party, 'Priya', 'IMPS party');
  t.eq(n.kind, 'people', 'IMPS kind people');

  n = dec('ACH D- BAJAJ FINANCE LTD EMI');
  t.eq(n.channel, 'auto', 'ACH channel auto');
  t.eq(n.kind, 'emi', 'ACH kind emi');

  n = dec('ACH D- NETFLIX ENTERTAINMENT SERVICES');
  t.eq(n.channel, 'auto', 'Netflix ACH channel');
  t.eq(n.kind, 'subscription', 'Netflix kind subscription');

  n = dec('INT.PD:01-04-2026 TO 30-06-2026');
  t.eq(n.channel, 'interest', 'interest channel');
  t.eq(n.dir, 'credit', 'interest dir credit');
  t.eq(n.kind, 'income', 'interest kind income');

  n = dec('SMS CHG 01-07-2026 TO 31-07-2026 INCL GST');
  t.eq(n.channel, 'charge', 'charge channel');
  t.eq(n.kind, 'fees', 'charge kind fees');

  // ---- an HDFC-style table: columns, transactions, the analysis ---------------------------------------------------
  const head = ['Date', 'Narration', 'Chq/Ref No', 'Value Dt', 'Withdrawal Amt.', 'Deposit Amt.', 'Closing Balance'];
  const months = ['04', '05', '06'];
  const rows = [['01/04/2026', 'OPENING BALANCE', '', '01/04/2026', '', '', '1,00,000.00']];
  const swiggy = { '04': '300.00', '05': '500.00', '06': '900.00' };   // varies > ±60 % → not recurring
  let bal = 100000;
  for (const mo of months) {
    // salary credit (NEFT)
    rows.push([`02/${mo}/2026`, 'NEFT-ACME0001234-ACME PAYROLL-SALARY', `N${mo}0001`, `02/${mo}/2026`, '', '80,000.00', '']);
    // Netflix (ACH auto, subscription, fixed)
    rows.push([`05/${mo}/2026`, 'ACH D- NETFLIX ENTERTAINMENT SERVICES', `ACH${mo}1`, `05/${mo}/2026`, '199.00', '', '']);
    // Bajaj EMI (ACH auto, fixed)
    rows.push([`07/${mo}/2026`, 'ACH D- BAJAJ FINANCE LTD EMI', `ACH${mo}2`, `07/${mo}/2026`, '5,000.00', '', '']);
    // Swiggy (UPI, food, varies)
    rows.push([`10/${mo}/2026`, `UPI-SWIGGY-swiggy@ybl-YESB0YBLUPI-41234567${mo}01-FOOD`, `UPI${mo}1`, `10/${mo}/2026`, swiggy[mo], '', '']);
    // ATM cash (fixed)
    rows.push([`15/${mo}/2026`, `ATW/41234567${mo}02/SELF/HDFC ATM`, `ATM${mo}`, `15/${mo}/2026`, '10,000.00', '', '']);
    // Priya, a person (UPI, fixed monthly → recurring people)
    rows.push([`20/${mo}/2026`, `UPI/DR/41234567${mo}03/PRIYA SHARMA/HDFC/priya@okhdfcbank`, `UPI${mo}2`, `20/${mo}/2026`, '1,000.00', '', '']);
  }

  const col = S.mapColumns(head, rows);
  t.eq(col.date, 0, 'HDFC map: date col');
  t.eq(col.text, 1, 'HDFC map: narration col');
  t.eq(col.ref, 2, 'HDFC map: ref col');
  t.eq(col.debit, 4, 'HDFC map: withdrawal col');
  t.eq(col.credit, 5, 'HDFC map: deposit col');
  t.eq(col.balance, 6, 'HDFC map: balance col');

  const a = S.analyse(head, rows);
  t.eq(a.count, 18, 'HDFC: 18 transactions (opening balance excluded)');
  t.eq(a.totalCredit, 3 * 8000000, 'HDFC: total credit = 3 × ₹80,000');
  t.eq(a.totalDebit, 3 * (19900 + 500000 + 1000000 + 100000) + (30000 + 50000 + 90000), 'HDFC: total debit paise');
  t.eq(a.from, '2026-04-02', 'HDFC: from date');
  t.eq(a.to, '2026-06-20', 'HDFC: to date');
  t.eq(a.openingBalance, 10000000, 'HDFC: opening balance ₹1,00,000');

  // by kind
  const kind = Object.fromEntries(a.byKind.map((k) => [k.kind, k.total]));
  t.eq(kind.subscription, 3 * 19900, 'by kind: Netflix subscription total');
  t.eq(kind.emi, 3 * 500000, 'by kind: EMI total');
  t.eq(kind.cash, 3 * 1000000, 'by kind: cash total');
  t.eq(kind.food, 30000 + 50000 + 90000, 'by kind: food total');
  t.eq(kind.people, 3 * 100000, 'by kind: people total');
  t.ok(!('income' in kind), 'by kind: income is not a spend');

  // by month
  t.eq(a.byMonth.length, 3, 'three months');
  t.eq(a.byMonth[0].month, '2026-04', 'first month');
  t.eq(a.byMonth[0].credit, 8000000, 'April credit');
  t.eq(a.byMonth[0].debit, 19900 + 500000 + 30000 + 1000000 + 100000, 'April debit');

  // recurring: Netflix + Bajaj (auto) and Priya (fixed monthly); NOT Swiggy (varies) and NOT the ATM (cash kind, but
  // fixed — it is still "recurring" by cadence; we only assert the three we care about are present and Swiggy is not)
  const recParties = a.recurring.map((r) => r.party.toLowerCase());
  t.ok(a.recurring.some((r) => /netflix/i.test(r.party) && r.auto && r.kind === 'subscription'), 'recurring: Netflix (auto, subscription)');
  t.ok(a.recurring.some((r) => /bajaj/i.test(r.party) && r.auto && r.kind === 'emi'), 'recurring: Bajaj EMI (auto)');
  t.ok(a.recurring.some((r) => /priya/i.test(r.party) && r.kind === 'people'), 'recurring: Priya (fixed monthly)');
  t.ok(!recParties.some((p) => /swiggy/.test(p)), 'recurring: Swiggy excluded (amounts vary)');
  const netflix = a.recurring.find((r) => /netflix/i.test(r.party));
  t.eq(netflix.count, 3, 'Netflix count 3');
  t.eq(netflix.typical, 19900, 'Netflix typical ₹199');
  t.eq(netflix.cadence, 'monthly', 'Netflix cadence monthly');

  // cash
  t.eq(a.cash.count, 3, 'cash: 3 ATM withdrawals');
  t.eq(a.cash.total, 3000000, 'cash: ₹30,000 total');

  // largest debit = an ATM ₹10,000
  t.eq(a.largest[0].amount, -1000000, 'largest debit = -₹10,000 (ATM)');

  // income (salary via NEFT, kind income)
  t.eq(a.income.count, 3, 'income: 3 salary credits');
  t.eq(a.income.total, 24000000, 'income: ₹2,40,000');

  t.eq(a.problems.length, 0, 'HDFC: no problem rows');

  // ---- a headerless, single-amount-column table (content-based mapping, Dr/Cr marker) -----------------------------
  const head2 = [];
  const rows2 = [
    ['05/06/2026', 'UPI/P2M/512345678901/AMAZON/UTIB/amazon@apl', '2,499.00 Dr', '45,000.00'],
    ['06/06/2026', 'NEFT-HDFC0000001-EMPLOYER-SALARY', '90,000.00 Cr', '1,35,000.00'],
    ['07/06/2026', 'UPI-OLA CABS-ola@ybl-412345678999-TRIP', '350.00 Dr', '1,34,650.00'],
  ];
  const col2 = S.mapColumns(head2, rows2);
  t.eq(col2.date, 0, 'headerless: date by content');
  t.eq(col2.text, 1, 'headerless: narration by content');
  t.ok(col2.amount === 2 || (col2.debit === 2), 'headerless: amount column found');
  t.eq(col2.balance, 3, 'headerless: balance by content (fills every row)');
  const a2 = S.analyse(head2, rows2);
  t.eq(a2.count, 3, 'headerless: 3 transactions');
  const amazon = a2.txns.find((x) => /amazon/i.test(x.text));
  t.eq(amazon.amount, -249900, 'headerless: Amazon is a debit (Dr marker)');
  t.eq(amazon.narration.kind, 'shopping', 'headerless: Amazon kind shopping');
  const sal = a2.txns.find((x) => /salary/i.test(x.text));
  t.eq(sal.amount, 9000000, 'headerless: salary is a credit (Cr marker)');
  t.eq(a2.totalCredit, 9000000, 'headerless: total credit');
  t.eq(a2.totalDebit, 249900 + 35000, 'headerless: total debit');
};
