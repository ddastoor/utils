// UPI & Bank Statement Analyser (potentials #193): a statement's rows → typed transactions, each UPI / IMPS / NEFT / ATM
// narration decoded (to whom, which bank, the reference, the kind), spending by month and by kind, recurring payments
// (AutoPay, subscriptions, EMIs), cash withdrawals, the largest payments. No DOM here: the PDF (PDF Tables' engine,
// MuPDF + textcore), Excel / CSV (sheet.wasm) and the clipboard are read in the tab; this takes the extracted
// { head, rows } (cells as printed) and the analysis is pure. The decoder, the column mapping and the categoriser are
// string parsing over lookup tables — TS glue (the compute rule, §3a; like visitcard.ts, deadlines.ts, billsplit.ts) —
// while every engine the tab feeds it is already WebAssembly. Amounts are integer paise so the sums are exact.

export type Dir = 'debit' | 'credit';
export type Channel =
  | 'upi' | 'imps' | 'neft' | 'rtgs' | 'atm' | 'pos' | 'card' | 'auto' | 'cheque' | 'interest' | 'charge' | 'other';
export type Kind =
  | 'food' | 'grocery' | 'travel' | 'shopping' | 'bills' | 'subscription' | 'emi' | 'investment' | 'rent'
  | 'people' | 'cash' | 'fees' | 'income' | 'transfer' | 'medical' | 'education' | 'entertainment' | 'other';

export interface Narration {
  /** how the money moved */
  channel: Channel;
  /** the direction the narration itself states (DR/CR, SBI's TO/BY TRANSFER); null when it does not */
  dir: Dir | null;
  /** the counterparty, cleaned (a merchant or a person) */
  party: string | null;
  /** the VPA, name@handle, where the narration carries one */
  vpa: string | null;
  /** the counterparty's bank, resolved from the IFSC prefix, the bank code or the VPA handle */
  bank: string | null;
  /** the app behind the VPA handle (PhonePe, Google Pay, Paytm, Amazon Pay, BHIM…) */
  app: string | null;
  /** the 12-digit UPI RRN, the IMPS reference or the NEFT UTR */
  ref: string | null;
  /** a note the payer or payee wrote */
  note: string | null;
  /** a merchant (P2M) rather than a person or an account */
  merchant: boolean;
  /** the best guess at what it was for */
  kind: Kind;
}

export interface Txn {
  /** 0-based row in the source table */
  row: number;
  /** ISO date YYYY-MM-DD */
  date: string;
  /** the narration exactly as printed */
  text: string;
  /** signed paise: a debit is negative, a credit positive */
  amount: number;
  /** running balance in paise, where the statement gives one */
  balance: number | null;
  /** the reference / cheque column, where there is one */
  ref: string | null;
  narration: Narration;
}

export interface ColMap {
  date: number;
  text: number;
  debit: number;      // -1 when there is no separate debit column
  credit: number;     // -1 when there is no separate credit column
  amount: number;     // a single signed/Dr-Cr amount column; -1 when debit/credit are separate
  balance: number;    // -1 when none
  ref: number;        // -1 when none
  /** how confident the mapping is (0–1) and a word on how it was read */
  how: string;
}

export interface Recurring {
  party: string;
  kind: Kind;
  channel: Channel;
  /** how many times it was paid */
  count: number;
  /** the distinct months it fell in (YYYY-MM), sorted */
  months: string[];
  /** the typical amount in paise (the median of the debits) */
  typical: number;
  /** monthly / weekly / quarterly / yearly / repeated */
  cadence: string;
  /** flagged because the narration says AutoPay / MANDATE / ACH / EMI / SI */
  auto: boolean;
  /** the row indices of its transactions */
  rows: number[];
}

export interface Analysis {
  txns: Txn[];
  /** YYYY-MM → { debit, credit, net } in paise, debit as a positive total spent */
  byMonth: Array<{ month: string; debit: number; credit: number; net: number }>;
  /** kind → total spent (paise), largest first */
  byKind: Array<{ kind: Kind; total: number; count: number }>;
  recurring: Recurring[];
  /** ATM / cash withdrawals */
  cash: { total: number; count: number; txns: Txn[] };
  /** the biggest debits, largest first */
  largest: Txn[];
  income: { total: number; count: number };
  totalDebit: number;
  totalCredit: number;
  net: number;
  count: number;
  from: string | null;
  to: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
  /** rows that could not be read as a transaction, with why */
  problems: string[];
}

// ---- amounts (integer paise) --------------------------------------------------------------------------------------

/** Parse an amount as an Indian bank statement prints it → integer paise, or null. Handles ₹ / Rs. / INR, Indian and
 *  international grouping, a trailing or leading Dr / Cr, brackets or a trailing minus for a negative, and a bare "-". */
export function paise(raw: string): number | null {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s || s === '-' || s === '—' || s === '.') return null;
  let sign = 1;
  // brackets or a trailing / leading minus → negative
  if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1); }
  if (/(^-)|(-\s*$)/.test(s)) { sign = -1; s = s.replace(/-/g, ''); }
  // Dr / Cr markers (Dr = money out; the caller decides what a column's sign means, but Cr flips an otherwise-debit value)
  const dr = /\b(dr|debit)\b/i.test(s), cr = /\b(cr|credit)\b/i.test(s);
  s = s.replace(/\b(dr|cr|debit|credit)\b/gi, '');
  s = s.replace(/(?:₹|rs\.?|inr|₹)/gi, '').replace(/\s+/g, '');
  // keep digits, commas and one dot
  if (!/[0-9]/.test(s)) return null;
  s = s.replace(/,/g, '');
  if (!/^\d*\.?\d*$/.test(s)) return null;
  const dot = s.indexOf('.');
  let rupees: string, p: string;
  if (dot < 0) { rupees = s || '0'; p = '00'; }
  else { rupees = s.slice(0, dot) || '0'; p = (s.slice(dot + 1) + '00').slice(0, 2); }
  let v = Number(rupees) * 100 + Number(p);
  if (!Number.isFinite(v)) return null;
  if (cr) sign = 1; else if (dr) sign = -1;
  return sign * v;
}

/** Rupees from paise, Indian grouping, two decimals — e.g. 123456 → "1,234.56". */
export function rupees(p: number): string {
  const neg = p < 0; let v = Math.abs(p);
  const r = Math.floor(v / 100), pa = String(v % 100).padStart(2, '0');
  const s = String(r);
  let grouped: string;
  if (s.length <= 3) grouped = s;
  else {
    const last3 = s.slice(-3); let rest = s.slice(0, -3);
    const parts: string[] = [];
    while (rest.length > 2) { parts.unshift(rest.slice(-2)); rest = rest.slice(0, -2); }
    if (rest) parts.unshift(rest);
    grouped = parts.join(',') + ',' + last3;
  }
  return (neg ? '-' : '') + '₹' + grouped + '.' + pa;
}

// ---- dates --------------------------------------------------------------------------------------------------------

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

/** Read a statement cell as a date → ISO YYYY-MM-DD, or null. Day-first as in India, unless a number above 12 shows the
 *  order. Takes 01/11/2026, 01-11-26, 1.11.2026, 2026-11-01, 01-Nov-2026, 01 Nov 2026, Nov 01 2026. A time after it is
 *  dropped. */
export function cellDate(raw: string): string | null {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(/\bat\b.*$/i, '').replace(/\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?/i, '').trim();
  // 2026-11-01 (ISO; year first)
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  // 01-Nov-2026 / 01 Nov 2026 / 1 November 26
  m = /^(\d{1,2})[-/. ]+([A-Za-z]{3,9})[-/. ]+(\d{2,4})$/.exec(s);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) return iso(yr(+m[3]), MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1]);
  // Nov 01, 2026 / November 1 2026
  m = /^([A-Za-z]{3,9})[-/. ]+(\d{1,2}),?[-/. ]+(\d{2,4})$/.exec(s);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) return iso(yr(+m[3]), MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2]);
  // 01/11/2026 or 01-11-26 (day first unless the first number is > 12 and the second is not)
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(s);
  if (m) {
    let a = +m[1], b = +m[2];
    let d: number, mo: number;
    if (a > 12 && b <= 12) { d = a; mo = b; }
    else if (b > 12 && a <= 12) { d = b; mo = a; }
    else { d = a; mo = b; }               // ambiguous → day first (India)
    return iso(yr(+m[3]), mo, d);
  }
  return null;
}
function yr(n: number): number { return n >= 100 ? n : n >= 70 ? 1900 + n : 2000 + n; }
function iso(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// ---- banks, VPA handles, categories -------------------------------------------------------------------------------

/** The common Indian banks by their IFSC / UPI four-letter code. Not exhaustive; an unknown code is shown as it is. */
const BANKS: Record<string, string> = {
  HDFC: 'HDFC Bank', ICIC: 'ICICI Bank', SBIN: 'State Bank of India', UTIB: 'Axis Bank', KKBK: 'Kotak Mahindra Bank',
  YESB: 'Yes Bank', PUNB: 'Punjab National Bank', BARB: 'Bank of Baroda', CNRB: 'Canara Bank', UBIN: 'Union Bank of India',
  IOBA: 'Indian Overseas Bank', IDIB: 'Indian Bank', CBIN: 'Central Bank of India', MAHB: 'Bank of Maharashtra',
  IDFB: 'IDFC First Bank', INDB: 'IndusInd Bank', RATN: 'RBL Bank', FDRL: 'Federal Bank', SIBL: 'South Indian Bank',
  KVBL: 'Karur Vysya Bank', CIUB: 'City Union Bank', DLXB: 'Dhanlaxmi Bank', TMBL: 'Tamilnad Mercantile Bank',
  KARB: 'Karnataka Bank', JAKA: 'J&K Bank', PSIB: 'Punjab & Sind Bank', UCBA: 'UCO Bank', IBKL: 'IDBI Bank',
  BKID: 'Bank of India', DBSS: 'DBS Bank India', SCBL: 'Standard Chartered Bank', CITI: 'Citibank', HSBC: 'HSBC',
  PYTM: 'Paytm Payments Bank', AIRP: 'Airtel Payments Bank', FINO: 'Fino Payments Bank', NSPB: 'NSDL Payments Bank',
  ESFB: 'Equitas Small Finance Bank', AUBL: 'AU Small Finance Bank', UJVN: 'Ujjivan Small Finance Bank',
  JSFB: 'Jana Small Finance Bank', SURY: 'Suryoday Small Finance Bank', UTKS: 'Utkarsh Small Finance Bank',
};

/** VPA handle → the app or bank behind it. */
const HANDLES: Array<[RegExp, string]> = [
  [/^(ybl|ibl|axl)$/, 'PhonePe'],
  [/^(ok(axis|hdfcbank|icici|sbi))$/, 'Google Pay'],
  [/^(paytm|pt(yes|axis|sbi|hdfc|)|ptsbi)$/, 'Paytm'],
  [/^(apl|yapl|rapl)$/, 'Amazon Pay'],
  [/^(upi|abfspay)$/, 'BHIM'],
  [/^(jupiteraxis|jupiter)$/, 'Jupiter'],
  [/^(fam|freecharge|fkrt)$/, 'others'],
  [/^(slc|slice)$/, 'slice'],
  [/^(naviaxis|navi)$/, 'Navi'],
  [/^(axisbank|axis)$/, 'Axis Bank'],
  [/^(hdfcbank|payzapp)$/, 'HDFC Bank'],
  [/^(icici|pockets)$/, 'ICICI Bank'],
  [/^(sbi|oksbi)$/, 'SBI'],
  [/^(kotak|kaypay)$/, 'Kotak'],
  [/^(fbl|federal)$/, 'Federal Bank'],
  [/^(idfcbank|idfcfirst)$/, 'IDFC First Bank'],
  [/^(yesbank|yespay)$/, 'Yes Bank'],
];

/** keyword → kind: matched against the lower-cased counterparty (and, for a few, the whole narration). India first. */
const CATEGORY: Array<[RegExp, Kind]> = [
  // grocery before food: "Swiggy Instamart" / "Zomato Blinkit" is a grocery arm of a food brand — the grocery word wins
  [/zepto|blinkit|bigbasket|grofers|dmart|d-?mart|instamart|jiomart|reliance fresh|more retail|spencer|grocery|kirana|vegetable|supermarket|licious|country delight/, 'grocery'],
  [/swiggy|zomato|dominos|mcdonald|kfc|pizza|restaurant|cafe|coffee|starbucks|chaayos|biryani|dunkin|burger|eatfit|faasos|box8|dineout|barbeque|haldiram|bakery/, 'food'],
  [/uber|ola|rapido|irctc|redbus|makemytrip|goibibo|cleartrip|ixigo|yatra|indigo|spicejet|vistara|air india|akasa|fuel|petrol|diesel|iocl|hpcl|bpcl|indian oil|bharat petroleum|hp ?petrol|fastag|netc|metro|dmrc|bmtc|parking|toll/, 'travel'],
  [/amazon|flipkart|myntra|ajio|meesho|nykaa|tatacliq|snapdeal|shoppers stop|lifestyle|pantaloon|decathlon|croma|reliance digital|vijay sales|ikea|urban ?company|pepperfry|firstcry|lenskart/, 'shopping'],
  [/netflix|spotify|hotstar|disney|prime video|sonyliv|zee5|youtube premium|jiocinema|jiohotstar|gaana|wynk|audible|apple\.com\/bill|itunes|google\s*\*?(one|play|youtube)|adobe|canva|notion|chatgpt|openai|midjourney|dropbox|microsoft 365|office 365/, 'subscription'],
  [/jio|airtel|vodafone|\bvi\b|bsnl|act fibernet|hathway|tata play|dish ?tv|d2h|broadband|recharge|electricity|bescom|mseb|tangedco|adani electricity|tata power|torrent power|bses|gas|indane|hp gas|water board|municipal|bill ?desk|billdesk|bbps|postpaid|dth/, 'bills'],
  [/\bemi\b|loan|bajaj fin|finance ltd|hdb financial|home credit|moneyview|kreditbee|cred(?!it card bill)|zestmoney|lazypay|slice emi|navi loan|tata capital|l&t finance|muthoot|manappuram/, 'emi'],
  [/\bsip\b|mutual fund|zerodha|groww|upstox|kuvera|coin\b|smallcase|et money|paytm money|angel one|angelbroking|icici direct|hdfc securities|kotak securities|nps|ppf|elss|nippon|sbi mutual|axis mutual|mirae|parag parikh|quant mutual|lic\b/, 'investment'],
  [/rent|landlord|lease|nobroker|nestaway|rentpay|housing\.com|magicbricks/, 'rent'],
  [/apollo|pharmeasy|1mg|netmeds|medplus|practo|hospital|clinic|diagnostic|pathology|lab\b|dr\.?\s|chemist|pharmacy|medical|fortis|max healthcare|manipal|aster|cult\.?fit|cure\.?fit|healthifyme/, 'medical'],
  [/byju|unacademy|vedantu|physicswallah|coursera|udemy|upgrad|great learning|school|college|university|tuition|fees?\b.*(school|college|exam)|scaler|coding ninja/, 'education'],
  [/bookmyshow|pvr|inox|cinema|movie|gaming|steam|playstation|xbox|dream11|mpl|rummy|game/, 'entertainment'],
  [/salary|sal\b|payroll|stipend|wages|remuneration/, 'income'],
];

/** charge / fee words in the narration itself */
const FEE = /\b(charge|chrg|gst|igst|cgst|sgst|service tax|sms (chg|charge)|amb chg|amb charge|min bal|minimum balance|penalty|annual fee|joining fee|late fee|processing fee|atm decline|int\.? coll|markup|conv(enience)? fee|surcharge)\b/i;
const AUTO = /\b(mandate|e-?mandate|auto ?pay|autopay|nach|ach\b|ecs\b|\bsi\b|standing instruction|upi ?autopay|recur)\b/i;

// ---- the narration decoder ----------------------------------------------------------------------------------------

const RRN = /\b\d{12}\b/;                 // a UPI RRN / IMPS reference: 12 digits
const DROP = new Set(['payment', 'from', 'phone', 'upi', 'paytm', 'to', 'by', 'transfer', 'ref', 'no', 'txn', 'collect', 'pay', 'na', 'null', 'none']);

/** Decode a bank-statement narration into its parts. Understands the UPI shapes of the big banks (HDFC's dash form,
 *  ICICI / Axis / PhonePe's slash form, SBI's TO/BY TRANSFER), IMPS / NEFT / RTGS, ATM withdrawals, POS / card,
 *  auto-debits (ACH / NACH / EMI / mandate), interest and charges. */
export function decodeNarration(raw: string): Narration {
  const text = String(raw || '').trim();
  const U = text.toUpperCase();
  const n: Narration = { channel: 'other', dir: null, party: null, vpa: null, bank: null, app: null, ref: null, note: null, merchant: false, kind: 'other' };

  // direction the narration states
  if (/\bTO TRANSFER\b|\bDR\b|\/DR\//.test(U) || /\bWITHDRAWAL\b/.test(U)) n.dir = 'debit';
  if (/\bBY TRANSFER\b|\bCR\b|\/CR\//.test(U) || /\bDEPOSIT\b/.test(U)) n.dir = 'credit';

  // a VPA anywhere (the local part stops at a field separator "-", which bank narrations use between fields; a true
  // VPA with a hyphen is rare and a worthwhile trade against splitting "NAME-vpa@handle" wrongly)
  const vm = /([a-z0-9._]+)@([a-z0-9.]+)/i.exec(text);
  if (vm) { n.vpa = vm[0].toLowerCase(); n.app = handleApp(vm[2].toLowerCase()); }

  // the reference
  const rm = RRN.exec(text); if (rm) n.ref = rm[0];

  // ATM / cash
  if (/\b(ATM|NWD|ATW|EAW|WDL|CASH ?WDL|CWDR|CASH WITHDRAWAL|SELF)\b/.test(U) && !/\bUPI\b/.test(U)) {
    n.channel = 'atm'; n.kind = 'cash'; n.dir = n.dir || 'debit';
    n.party = cleanParty(text.replace(/\b(ATM|NWD|ATW|EAW|WDL|SELF|CASH ?WDL|CWDR|CASH WITHDRAWAL)\b/gi, '').replace(RRN, '')) || 'ATM cash';
    return finish(n, U);
  }

  // UPI
  if (/\bUPI\b|@/.test(U) && !/\bNEFT\b|\bRTGS\b/.test(U)) {
    n.channel = 'upi';
    if (/\bP2M\b/.test(U)) n.merchant = true;
    // SBI (and some others) prefix a UPI line with TO TRANSFER / BY TRANSFER — drop it before reading the parts
    const body = text.replace(/^\s*(to|by)\s+transfer[\s\-\/]*/i, '');
    // tokens between / and - , excluding noise
    const toks = body.split(/[\/\-|]/).map((t) => t.trim()).filter(Boolean);
    const parts: string[] = [];
    for (const t of toks) {
      const lc = t.toLowerCase();
      if (/^\d+$/.test(t)) continue;                       // the RRN and other numbers
      if (t.includes('@')) continue;                        // the VPA
      if (/^(upi|dr|cr|p2m|p2a|p2p|mandate|neft|imps)$/i.test(t)) continue;
      if (/^[A-Z]{4}0[A-Z0-9]{6}$/.test(t)) continue;       // an IFSC
      if (DROP.has(lc)) continue;
      if (/^(okaxis|okhdfcbank|okicici|oksbi|ybl|paytm|apl)$/i.test(t)) continue;
      parts.push(t);
    }
    // the party: prefer a part with letters that is not a bank code; else from the VPA's name
    n.party = cleanParty(parts.find((p) => /[a-z]/i.test(p) && !BANKS[p.toUpperCase()]) || parts[0] || (n.vpa ? n.vpa.split('@')[0] : '')) || null;
    // the counterparty bank: an IFSC prefix, a bank code token, or the VPA handle
    const ifsc = (text.match(/\b([A-Z]{4})0[A-Z0-9]{6}\b/) || [])[1];
    const codeTok = toks.find((t) => BANKS[t.toUpperCase()]);
    n.bank = (ifsc && BANKS[ifsc]) || (codeTok && BANKS[codeTok.toUpperCase()]) || handleBank(n.vpa) || null;
    // a note: the last wordy part that is not the party
    const note = parts.filter((p) => p !== (n.party || '')).pop();
    n.note = note && /[a-z]/i.test(note) ? cleanParty(note) : null;
    return finish(n, U);
  }

  // IMPS / NEFT / RTGS
  if (/\bIMPS\b/.test(U)) { n.channel = 'imps'; n.party = afterChannel(text, /IMPS/i); return finish(n, U); }
  if (/\bNEFT\b/.test(U)) { n.channel = 'neft'; n.ref = (text.match(/\b[A-Z]{4}[A-Z0-9]{6,}\b/) || [])[0] || n.ref; n.party = afterChannel(text, /NEFT/i); return finish(n, U); }
  if (/\bRTGS\b/.test(U)) { n.channel = 'rtgs'; n.party = afterChannel(text, /RTGS/i); return finish(n, U); }

  // POS / card
  if (/\bPOS\b|\bVPS\b|\bECOM\b|\bPCD\b|\bMERCHANT\b/.test(U)) { n.channel = 'pos'; n.merchant = true; n.party = cleanParty(text.replace(/\b(POS|VPS|ECOM|PCD|MERCHANT)\b/gi, '').replace(RRN, '')); return finish(n, U); }

  // cheque / clearing
  if (/\b(CHQ|CHEQUE|CLG|CTS|MICR)\b/.test(U)) { n.channel = 'cheque'; n.party = cleanParty(text.replace(/\b(CHQ|CHEQUE|CLG|CTS|MICR|PAID|DEP)\b/gi, '')); return finish(n, U); }

  // interest credited
  if (/\b(INT\.?|INTEREST)\b/.test(U) && !FEE.test(text)) { n.channel = 'interest'; n.kind = 'income'; n.dir = 'credit'; n.party = 'Interest'; return n; }

  // charges / fees
  if (FEE.test(text)) { n.channel = 'charge'; n.kind = 'fees'; n.dir = n.dir || 'debit'; n.party = cleanParty(text) || 'Bank charges'; return n; }

  // auto-debit by itself (ACH / NACH / mandate without UPI)
  if (AUTO.test(text)) { n.channel = 'auto'; n.party = cleanParty(text.replace(AUTO, '').replace(RRN, '')); return finish(n, U); }

  n.party = cleanParty(text);
  return finish(n, U);
}

function finish(n: Narration, U: string): Narration {
  n.kind = kindOf(n, U);
  return n;
}

function handleApp(handle: string): string | null {
  for (const [re, app] of HANDLES) if (re.test(handle)) return app;
  return null;
}
function handleBank(vpa: string | null): string | null {
  if (!vpa) return null;
  const h = vpa.split('@')[1] || '';
  // @okaxis → Axis, @oksbi → SBI, @ybl → Yes Bank (PhonePe routes through Yes/ICICI/Axis), @paytm → Paytm Payments Bank
  if (/okaxis|axisbank|axis|ptaxis/.test(h)) return 'Axis Bank';
  if (/okhdfcbank|hdfcbank|payzapp|pthdfc/.test(h)) return 'HDFC Bank';
  if (/okicici|icici|pockets|ibl/.test(h)) return 'ICICI Bank';
  if (/oksbi|^sbi|ptsbi/.test(h)) return 'State Bank of India';
  if (/ybl|yesbank|yespay|ptyes/.test(h)) return 'Yes Bank';
  if (/paytm/.test(h)) return 'Paytm Payments Bank';
  if (/apl|amazonpay/.test(h)) return 'Amazon Pay';
  return null;
}

/** tidy a party fragment: drop leading noise words, collapse spaces, Title Case a SHOUTING merchant */
function cleanParty(s: string | null | undefined): string | null {
  if (!s) return null;
  let t = String(s).replace(/[._/\\]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[^\p{L}\p{N}]+/u, '');
  t = t.replace(/^(payment to|paid to|payment from|received from|to|from|upi|neft|imps|rtgs)\s+/i, '').trim();
  t = t.replace(/\s+(payment from phone|payment|ref|txn)$/i, '').trim();
  if (!t || /^\d+$/.test(t)) return null;
  if (t === t.toUpperCase() && /[A-Z]/.test(t)) t = t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return t || null;
}
function afterChannel(text: string, re: RegExp): string | null {
  const parts = text.split(/[\/\-|]/).map((t) => t.trim()).filter((t) => t && !re.test(t) && !/^\d+$/.test(t) && !/^[A-Z]{4}[A-Z0-9]{6,}$/.test(t));
  return cleanParty(parts.find((p) => /[a-z]/i.test(p)) || null);
}

/** the spending kind, from the party and the whole narration */
function kindOf(n: Narration, U: string): Kind {
  if (n.channel === 'atm') return 'cash';
  if (n.channel === 'charge') return 'fees';
  if (n.channel === 'interest') return 'income';
  const hay = ((n.party || '') + ' ' + (n.note || '') + ' ' + (n.vpa || '')).toLowerCase() + ' ' + U.toLowerCase();
  for (const [re, kind] of CATEGORY) if (re.test(hay)) return kind;
  if (AUTO.test(U)) return 'subscription';
  // a plain person-to-person UPI / IMPS → people; a merchant with no match → shopping-ish "other"
  if ((n.channel === 'upi' || n.channel === 'imps') && !n.merchant) return 'people';
  if (n.channel === 'neft' || n.channel === 'rtgs') return 'transfer';
  return 'other';
}

// ---- column mapping -----------------------------------------------------------------------------------------------

const H = {
  date: /^(txn|transaction|tran|value|posting|book|entry)?\.?\s*date$|^date$|^dt$/i,
  text: /narrat|descri|particular|detail|remark|transaction remarks|transaction details|chq details|nature/i,
  debit: /^(debit|withdrawal|withdrawn|withdrawal amt|paid out|dr|dr amount|debit amount|amount debited|out)\.?$|withdrawal/i,
  credit: /^(credit|deposit|deposit amt|paid in|cr|cr amount|credit amount|amount credited|in)\.?$|deposit/i,
  amount: /^(amount|amt|transaction amount|txn amount)\.?$/i,
  balance: /balance|closing bal|running bal|avail bal/i,
  ref: /^(chq|cheque|ref|reference|ref no|chq\/ref|utr|instrument)\.?/i,
};

/** Decide which column is which from the header, with a content-based fallback (dates, amounts, the widest text, the
 *  balance column whose value changes by the transaction). */
export function mapColumns(head: string[], rows: string[][]): ColMap {
  const w = Math.max(head.length, ...rows.map((r) => r.length), 1);
  const col: ColMap = { date: -1, text: -1, debit: -1, credit: -1, amount: -1, balance: -1, ref: -1, how: '' };
  const byHeader = head.length > 0 && head.some((h) => h && /date|narrat|descri|particular|debit|credit|withdraw|deposit|balance|amount/i.test(h));
  if (byHeader) {
    head.forEach((h, i) => {
      const t = (h || '').trim();
      if (col.date < 0 && H.date.test(t)) col.date = i;
      else if (col.text < 0 && H.text.test(t)) col.text = i;
      else if (col.debit < 0 && H.debit.test(t)) col.debit = i;
      else if (col.credit < 0 && H.credit.test(t)) col.credit = i;
      else if (col.balance < 0 && H.balance.test(t)) col.balance = i;
      else if (col.amount < 0 && H.amount.test(t)) col.amount = i;
      else if (col.ref < 0 && H.ref.test(t)) col.ref = i;
    });
    col.how = 'the columns named in the header';
  }
  // content-based fill for whatever the header did not give
  const sample = rows.slice(0, Math.min(rows.length, 60));
  const score = { date: new Array(w).fill(0), amt: new Array(w).fill(0), text: new Array(w).fill(0) };
  for (const r of sample) for (let i = 0; i < w; i++) {
    const c = (r[i] || '').trim();
    if (!c) continue;
    if (cellDate(c)) score.date[i]++;
    if (paise(c) != null && /\d/.test(c)) score.amt[i]++;
    if (/[a-z]{3,}/i.test(c)) score.text[i] += c.length;
  }
  const best = (s: number[], taken: Set<number>) => {
    let bi = -1, bv = 0; for (let i = 0; i < w; i++) if (!taken.has(i) && s[i] > bv) { bv = s[i]; bi = i; } return bi;
  };
  const taken = new Set<number>([col.date, col.text, col.debit, col.credit, col.amount, col.balance, col.ref].filter((x) => x >= 0));
  if (col.date < 0) { col.date = best(score.date, taken); if (col.date >= 0) taken.add(col.date); }
  if (col.text < 0) { col.text = best(score.text, taken); if (col.text >= 0) taken.add(col.text); }
  // amount columns: the number columns not yet taken
  const amtCols: number[] = [];
  for (let i = 0; i < w; i++) if (!taken.has(i) && score.amt[i] >= Math.max(2, sample.length * 0.3)) amtCols.push(i);
  // the balance column is the one whose value follows the running total — each row = the one before ± the transaction
  // (the other amount columns on that row). This tells balance from an amount column even when both fill every row.
  if (col.balance < 0 && amtCols.length >= 2) {
    const near = (a: number, b: number) => Math.abs(a - b) <= 100;
    let bb = -1, bestScore = -1;
    for (const b of amtCols) {
      const others = amtCols.filter((c) => c !== b);
      let score2 = 0, checked = 0, prev: number | null = null;
      for (const r of sample) {
        const bv = paise(r[b] || '');
        if (bv == null) continue;
        if (prev != null) {
          checked++;
          const vals = others.map((c) => paise(r[c] || '')).filter((v): v is number => v != null && v !== 0);
          const diff = bv - prev, absSum = vals.reduce((s, v) => s + Math.abs(v), 0), signed = vals.reduce((s, v) => s + v, 0);
          if (vals.length && (near(diff, absSum) || near(diff, -absSum) || near(diff, signed))) score2++;
        }
        prev = bv;
      }
      if (checked >= 1 && score2 > bestScore) { bestScore = score2; bb = b; }
    }
    if (bb >= 0 && bestScore >= Math.max(1, Math.floor((sample.length - 1) * 0.5))) { col.balance = bb; taken.add(bb); }
  }
  const rest = amtCols.filter((i) => i !== col.balance);
  if (col.debit < 0 && col.credit < 0 && col.amount < 0) {
    if (rest.length >= 2) { col.debit = rest[0]; col.credit = rest[1]; }
    else if (rest.length === 1) { col.amount = rest[0]; }
  }
  if (!col.how) col.how = 'the columns read from their contents';
  return col;
}

// ---- building the transactions ------------------------------------------------------------------------------------

const SUMMARY = /opening balance|closing balance|^balance b\/?f|^b\/?f|carried forward|^c\/?f|brought forward|total|grand total|statement summary|^summary$/i;

export function buildTransactions(head: string[], rows: string[][], col = mapColumns(head, rows)): { txns: Txn[]; problems: string[] } {
  const txns: Txn[] = [];
  const problems: string[] = [];
  rows.forEach((r, i) => {
    const text = (col.text >= 0 ? r[col.text] : '') || '';
    const date = cellDate((col.date >= 0 ? r[col.date] : '') || '');
    if (SUMMARY.test(text) && !date) return;          // a summary line, not a transaction
    if (!date) { if ((text || r.join('')).trim()) problems.push(`Row ${i + 1}: no date — left out`); return; }
    let amount: number | null = null;
    if (col.debit >= 0 || col.credit >= 0) {
      const d = col.debit >= 0 ? paise(r[col.debit] || '') : null;
      const c = col.credit >= 0 ? paise(r[col.credit] || '') : null;
      if (d != null && d !== 0) amount = -Math.abs(d);
      else if (c != null && c !== 0) amount = Math.abs(c);
      else amount = 0;
    } else if (col.amount >= 0) {
      const raw = (r[col.amount] || '');
      const v = paise(raw);
      if (v == null) { problems.push(`Row ${i + 1}: no amount — left out`); return; }
      // a single column: a trailing or inner Dr = out, Cr = in; else a leading minus is out
      amount = /\b(cr|credit|deposit)\b/i.test(raw) ? Math.abs(v) : /\b(dr|debit|withdraw)\b/i.test(raw) ? -Math.abs(v) : v;
    } else { problems.push(`Row ${i + 1}: no amount column`); return; }
    if (amount === 0) return;                           // a zero / blank money row
    const balance = col.balance >= 0 ? paise(r[col.balance] || '') : null;
    const ref = col.ref >= 0 ? (r[col.ref] || '').trim() || null : null;
    const narration = decodeNarration(text);
    if (narration.dir === 'credit' && amount < 0) amount = -amount;   // trust the narration when the column was ambiguous
    if (narration.dir === 'debit' && amount > 0 && col.amount >= 0) amount = -amount;
    txns.push({ row: i, date, text, amount, balance, ref, narration });
  });
  return { txns, problems };
}

// ---- the analysis -------------------------------------------------------------------------------------------------

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/** a key that groups a counterparty across transactions: its cleaned party, else its VPA, else the raw text's letters */
function partyKey(t: Txn): string {
  const n = t.narration;
  return (n.party || (n.vpa ? n.vpa.split('@')[0] : '') || t.text.replace(/[^a-z]/gi, ' ').trim()).toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
}

export function analyse(head: string[], rows: string[][], col?: ColMap): Analysis {
  const map = col || mapColumns(head, rows);
  const { txns, problems } = buildTransactions(head, rows, map);
  const debits = txns.filter((t) => t.amount < 0), credits = txns.filter((t) => t.amount > 0);

  // by month
  const mm = new Map<string, { debit: number; credit: number }>();
  for (const t of txns) {
    const k = t.date.slice(0, 7);
    const e = mm.get(k) || { debit: 0, credit: 0 };
    if (t.amount < 0) e.debit += -t.amount; else e.credit += t.amount;
    mm.set(k, e);
  }
  const byMonth = [...mm.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1)
    .map(([month, e]) => ({ month, debit: e.debit, credit: e.credit, net: e.credit - e.debit }));

  // by kind (spending only)
  const km = new Map<Kind, { total: number; count: number }>();
  for (const t of debits) {
    const k = t.narration.kind === 'income' ? 'other' : t.narration.kind;   // income is never a spend
    const e = km.get(k) || { total: 0, count: 0 };
    e.total += -t.amount; e.count++; km.set(k, e);
  }
  const byKind = [...km.entries()].map(([kind, e]) => ({ kind, total: e.total, count: e.count })).sort((a, b) => b.total - a.total);

  // recurring
  const groups = new Map<string, Txn[]>();
  for (const t of debits) { const k = partyKey(t); if (!k) continue; const g = groups.get(k) || []; g.push(t); groups.set(k, g); }
  const recurring: Recurring[] = [];
  for (const [, g] of groups) {
    const auto = g.some((t) => t.narration.channel === 'auto' || AUTO.test(t.text));
    const months = [...new Set(g.map((t) => t.date.slice(0, 7)))].sort();
    if (!(auto || (g.length >= 3 && months.length >= 3))) continue;
    const dates = g.map((t) => Date.parse(t.date)).sort((a, b) => a - b);
    const gaps: number[] = []; for (let i = 1; i < dates.length; i++) gaps.push(Math.round((dates[i] - dates[i - 1]) / 86400000));
    const gap = median(gaps);
    const cadence = gap >= 26 && gap <= 35 ? 'monthly' : gap >= 6 && gap <= 8 ? 'weekly' : gap >= 13 && gap <= 16 ? 'fortnightly' : gap >= 85 && gap <= 95 ? 'quarterly' : gap >= 350 && gap <= 380 ? 'yearly' : auto ? 'auto-debit' : 'repeated';
    const amounts = g.map((t) => -t.amount);
    const typical = median(amounts);
    // a non-auto group counts as recurring only when the amounts are steady (a subscription, rent, a SIP, a fixed
    // transfer) — within ±60 % of the median; a merchant paid a different amount each month is a spend, not a plan
    if (!auto) { const lo = typical * 0.6, hi = typical * 1.6; if (amounts.some((a) => a < lo || a > hi)) continue; }
    recurring.push({ party: g[0].narration.party || partyKey(g[0]), kind: g[0].narration.kind, channel: g[0].narration.channel, count: g.length, months, typical, cadence, auto, rows: g.map((t) => t.row) });
  }
  recurring.sort((a, b) => (b.typical * b.count) - (a.typical * a.count));

  // cash
  const cashTx = debits.filter((t) => t.narration.channel === 'atm');
  const cash = { total: cashTx.reduce((s, t) => s + -t.amount, 0), count: cashTx.length, txns: cashTx };

  // largest debits
  const largest = debits.slice().sort((a, b) => a.amount - b.amount).slice(0, 20);

  // income (salary / interest / refunds and other clearly-income credits)
  const incomeTx = credits.filter((t) => t.narration.kind === 'income');
  const income = { total: incomeTx.reduce((s, t) => s + t.amount, 0), count: incomeTx.length };

  const totalDebit = debits.reduce((s, t) => s + -t.amount, 0);
  const totalCredit = credits.reduce((s, t) => s + t.amount, 0);
  const dates = txns.map((t) => t.date).sort();
  // opening / closing balance from the balance column over every row (an "Opening balance" summary row, or the running
  // balance on the transactions), in the order the statement prints them
  const bals: number[] = [];
  if (map.balance >= 0) for (const r of rows) { const c = (r[map.balance] || '').trim(); if (!c) continue; const b = paise(c); if (b != null) bals.push(b); }
  return {
    txns, byMonth, byKind, recurring, cash, largest, income,
    totalDebit, totalCredit, net: totalCredit - totalDebit, count: txns.length,
    from: dates[0] || null, to: dates[dates.length - 1] || null,
    openingBalance: bals.length ? bals[0] : null,
    closingBalance: bals.length ? bals[bals.length - 1] : null,
    problems,
  };
}

export const KIND_LABEL: Record<Kind, string> = {
  food: 'Food & dining', grocery: 'Groceries', travel: 'Travel & transport', shopping: 'Shopping',
  bills: 'Bills & utilities', subscription: 'Subscriptions', emi: 'EMIs & loans', investment: 'Investments',
  rent: 'Rent', people: 'People', cash: 'Cash (ATM)', fees: 'Fees & charges', income: 'Income',
  transfer: 'Transfers', medical: 'Medical', education: 'Education', entertainment: 'Entertainment', other: 'Other',
};
export const CHANNEL_LABEL: Record<Channel, string> = {
  upi: 'UPI', imps: 'IMPS', neft: 'NEFT', rtgs: 'RTGS', atm: 'ATM', pos: 'Card (POS)', card: 'Card', auto: 'Auto-debit',
  cheque: 'Cheque', interest: 'Interest', charge: 'Charge', other: 'Other',
};
