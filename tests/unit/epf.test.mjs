// EPF Passbook Reader (src/lib/epf.ts): wage-month and date parsing, row classification, column mapping (EE/ER/EPS as
// single columns or deposit/withdrawal pairs) and the analysis — known answers on hand-made passbook tables. The lib's
// input is already-extracted { head, rows } (the e2e suite drives the whole PDF / Excel / CSV pipeline on a real file).
// EPFO publishes no machine reference for a passbook, so the answers are computed by hand here.

export default async (t, { load }) => {
  const E = await load('src/lib/epf.ts');

  // ---- wage months ------------------------------------------------------------------------------------------------
  const wm = [
    ['Mar-2021', '2021-03'], ['Mar 2021', '2021-03'], ['March2021', '2021-03'], ['03/2021', '2021-03'],
    ['03-2021', '2021-03'], ['2021-03', '2021-03'], ['032021', '2021-03'], ['202103', '2021-03'],
    ['122020', '2020-12'], ['202012', '2020-12'], ['13/2021', null], ['garbage', null], ['', null],
  ];
  for (const [s, want] of wm) t.eq(E.wageMonthOf(s), want, `wageMonthOf(${JSON.stringify(s)})`);
  t.eq(E.wageInParticulars('Cont. For Due-Month 042020'), '2020-04', 'wage in particulars MMYYYY');
  t.eq(E.wageInParticulars('Cont. for due month 03/2021'), '2021-03', 'wage in particulars slash');
  t.eq(E.wageInParticulars('By Int. Updated'), null, 'no wage in an interest particulars');

  // ---- classify ---------------------------------------------------------------------------------------------------
  t.eq(E.classify('Cont. For Due-Month 042020'), 'contribution', 'classify contribution');
  t.eq(E.classify('Int. Updated upto 31/03/2021'), 'interest', 'classify interest');
  t.eq(E.classify('By Int. CR'), 'interest', 'classify interest wins over CR');
  t.eq(E.classify('OB'), 'opening', 'classify opening');
  t.eq(E.classify('VPF Contribution'), 'vpf', 'classify vpf');
  t.eq(E.classify('Final Settlement Form 19'), 'withdrawal', 'classify withdrawal');
  t.eq(E.classify('Transfer In'), 'transfer', 'classify transfer');

  // ---- financial years --------------------------------------------------------------------------------------------
  t.eq(E.fyOf('2020-04'), '2020-21', 'fyOf April');
  t.eq(E.fyOf('2021-03'), '2020-21', 'fyOf March');
  t.eq(E.fyOf('2021-04'), '2021-22', 'fyOf next April');
  t.eq(E.rupees(360000), '₹3,600.00', 'rupees re-exported');

  // ---- a realistic passbook (modern UMANG / portal layout: one amount per share) ----------------------------------
  const EE = '1,800.00', ER = '550.00', EPS = '1,250.00';   // ₹15,000 wage: EE 12 %, EPS 8.33 % capped ₹1,250, ER = rest
  const head = ['Wage Month', 'Transaction Date', 'Transaction Type', 'Employee Share', 'Employer Share', 'Pension Share'];
  const rows = [
    ['', '01-04-2020', 'OB', '10,000.00', '8,000.00', '0.00'],
    ['Apr-2020', '15-05-2020', 'Cont. For Due-Month 042020', EE, ER, EPS],
    ['May-2020', '15-06-2020', 'Cont. For Due-Month 052020', EE, ER, EPS],
    ['Jun-2020', '15-07-2020', 'Cont. For Due-Month 062020', EE, ER, EPS],
    ['Jul-2020', '15-08-2020', 'Cont. For Due-Month 072020', EE, ER, EPS],
    ['Aug-2020', '15-09-2020', 'Cont. For Due-Month 082020', EE, ER, EPS],
    // Sep-2020 missing
    ['Oct-2020', '15-11-2020', 'Cont. For Due-Month 102020', EE, ER, EPS],
    ['Nov-2020', '15-12-2020', 'Cont. For Due-Month 112020', EE, ER, EPS],
    ['Dec-2020', '15-01-2021', 'Cont. For Due-Month 122020', EE, ER, EPS],
    ['Jan-2021', '15-02-2021', 'Cont. For Due-Month 012021', EE, ER, EPS],
    ['Feb-2021', '15-03-2021', 'Cont. For Due-Month 022021', EE, ER, EPS],
    ['Mar-2021', '20-07-2021', 'Cont. For Due-Month 032021', EE, ER, EPS],   // credited late
    ['', '31-03-2021', 'Int. Updated upto 31/03/2021', '1,200.00', '900.00', '0.00'],
    ['', '', 'Total Contributions', '19,800.00', '6,050.00', '13,750.00'],    // a summary row — skipped
  ];
  const col = E.mapColumns(head, rows);
  t.eq(col.wageMonth, 0, 'col wage month');
  t.eq(col.date, 1, 'col date');
  t.eq(col.text, 2, 'col particulars');
  t.eq([col.eeDep, col.erDep, col.epsDep].join(','), '3,4,5', 'col shares (single)');
  t.eq([col.eeWd, col.erWd, col.epsWd].join(','), '-1,-1,-1', 'no withdrawal columns');

  const a = E.analyse(head, rows, col);
  t.eq(a.problems.length, 0, 'no problem rows');
  t.eq(a.months, 11, '11 contribution months (Sep 2020 missing)');
  t.eq(a.from, '2020-04', 'from April 2020');
  t.eq(a.to, '2021-03', 'to March 2021');
  t.eq(a.byMonth[0].month, '2020-04', 'first month');
  t.eq([a.byMonth[0].ee, a.byMonth[0].er, a.byMonth[0].eps].join(','), '180000,55000,125000', 'first month shares (paise)');
  t.eq(a.byMonth[0].total, 360000, 'first month total');
  t.eq(a.missing.join(','), '2020-09', 'the one missing month');
  t.eq(a.late.length, 1, 'one late contribution');
  t.eq(a.late[0].month, '2021-03', 'the late month');
  t.ok(a.late[0].days >= 90 && a.late[0].days <= 100, `late by ~96 days (got ${a.late[0].days})`);
  t.eq(a.yearlyInterest.length, 1, 'one interest credit');
  t.eq(a.yearlyInterest[0].fy, '2020-21', 'interest FY 2020-21');
  t.eq(a.yearlyInterest[0].amount, 210000, 'interest amount (₹2,100)');
  t.eq(a.totalEE, 1980000, 'total employee (₹19,800)');
  t.eq(a.totalER, 605000, 'total employer (₹6,050)');
  t.eq(a.totalEPS, 1375000, 'total pension (₹13,750)');
  t.eq(a.totalContribution, 3960000, 'total contribution (₹39,600)');
  t.eq(a.totalInterest, 210000, 'total interest');
  t.eq(a.withdrawals, 0, 'no withdrawals');
  // PF balance = OB(10,000+8,000) + 11×(1,800+550) + interest(1,200+900) = 45,950
  t.eq(a.pfBalance, 4595000, 'PF balance (₹45,950)');
  t.eq(a.pensionBalance, 1375000, 'pension balance (₹13,750)');
  t.ok(a.balance.length >= 12, 'a balance point per dated row');
  t.eq(a.balance[a.balance.length - 1].pf, 4595000, 'last balance point = PF balance');
  // byYear FY 2020-21: the 11 contributions + the interest
  const fy2021 = a.byYear.find((y) => y.fy === '2020-21');
  t.ok(!!fy2021, 'byYear has FY 2020-21');
  t.eq([fy2021.ee, fy2021.er, fy2021.eps, fy2021.interest].join(','), '1980000,605000,1375000,210000', 'FY 2020-21 totals');
  t.eq(fy2021.closing, 4595000, 'FY 2020-21 PF closing = PF balance (one FY)');

  // ---- a passbook with deposit / withdrawal pairs, and a withdrawal row --------------------------------------------
  const head2 = ['Wage Month', 'Date', 'Particulars', 'EE Deposit', 'EE Withdrawal', 'ER Deposit', 'ER Withdrawal', 'Pension Deposit', 'Pension Withdrawal'];
  const rows2 = [
    ['Apr-2021', '15-05-2021', 'Cont. For Due-Month 042021', '1,800.00', '', '550.00', '', '1,250.00', ''],
    ['May-2021', '15-06-2021', 'Cont. For Due-Month 052021', '1,800.00', '', '550.00', '', '1,250.00', ''],
    ['', '20-08-2021', 'Final Settlement Form 19', '', '50,000.00', '', '40,000.00', '', '30,000.00'],
  ];
  const col2 = E.mapColumns(head2, rows2);
  t.eq([col2.eeDep, col2.eeWd].join(','), '3,4', 'EE deposit/withdrawal pair');
  t.eq([col2.erDep, col2.erWd].join(','), '5,6', 'ER deposit/withdrawal pair');
  t.eq([col2.epsDep, col2.epsWd].join(','), '7,8', 'pension deposit/withdrawal pair');
  const p2 = E.parseRows(head2, rows2, col2);
  t.eq(p2.rows[0].ee, 180000, 'deposit row EE positive');
  t.eq(p2.rows[2].type, 'withdrawal', 'withdrawal row classified');
  t.eq(p2.rows[2].ee, -5000000, 'withdrawal EE negative (₹50,000 out)');
  t.eq(p2.rows[2].er, -4000000, 'withdrawal ER negative');
  t.eq(p2.rows[2].eps, -3000000, 'withdrawal pension negative');
  const a2 = E.analyse(head2, rows2, col2);
  t.eq(a2.months, 2, 'two contribution months');
  t.eq(a2.withdrawals, 12000000, 'withdrawals total ₹1,20,000');
  t.eq(a2.pfBalance, 2 * (180000 + 55000) - (5000000 + 4000000), 'PF balance after the withdrawal');

  // ---- a headerless passbook: the shares read by position (3 trailing numeric columns) -----------------------------
  const rows3 = [
    ['Apr-2021', '15-05-2021', 'Cont. For Due-Month 042021', '1800.00', '550.00', '1250.00'],
    ['May-2021', '15-06-2021', 'Cont. For Due-Month 052021', '1800.00', '550.00', '1250.00'],
  ];
  const col3 = E.mapColumns([], rows3);
  t.eq([col3.wageMonth, col3.date, col3.text].join(','), '0,1,2', 'headerless: month/date/text by content');
  t.eq([col3.eeDep, col3.erDep, col3.epsDep].join(','), '3,4,5', 'headerless: three shares by position');
  const a3 = E.analyse([], rows3, col3);
  t.eq(a3.byMonth[0].ee, 180000, 'headerless EE read');
  t.eq(a3.totalContribution, 2 * 360000, 'headerless total');
};
