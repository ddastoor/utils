// Statement PDF Unlocker (#190) — build the open password of a protected PDF from details the user types about
// their OWN document, by the format the issuer publishes on its own help pages, then try it locally (src/lib/pdf.ts
// tryPasswords, MuPDF on the device). No brute force and no dictionary: a few deterministic candidates from the user's
// own details. Nothing is sent anywhere; a wrong candidate simply does not authenticate. The rules below are the
// public, documented formats (each issuer tells its customers the same); where an issuer sets the password itself
// (CAMS/KFintech, some credit cards), the tab says so and takes the password the user already knows.
//
// DOM-free: the tab (src/tools/pdfpass.ts) and the unit suite both call candidates().

export interface Details {
  name?: string;          // name as printed on the document
  dob?: string;           // the user's date of birth / the firm's date of incorporation, ISO 'YYYY-MM-DD'
  pan?: string;           // PAN, e.g. ABCDE1234F
  mobile?: string;        // registered mobile number
  customerId?: string;    // customer ID / CRN / net-banking user ID / client ID
  account?: string;       // bank account number
  cardLast4?: string;     // last four digits of a card
  custom?: string;        // a password the user already knows (CAMS/KFintech etc.)
}

const digits = (s: string | undefined) => (s || '').replace(/\D+/g, '');
const letters = (s: string | undefined) => (s || '').replace(/[^A-Za-z]+/g, '');
/** The first `n` letters of the name (spaces and punctuation dropped), as printed → capitals or small letters. */
const name4 = (d: Details, upper: boolean, n = 4) => { const L = letters(d.name).slice(0, n); return L.length >= Math.min(3, n) ? (upper ? L.toUpperCase() : L.toLowerCase()) : null; };

interface YMD { y: number; mo: number; d: number }
/** Read an ISO date 'YYYY-MM-DD' (what a date input gives). */
export function parseDob(dob: string | undefined): YMD | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dob || '').trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return null;
  return { y, mo, d };
}
const pad = (n: number) => String(n).padStart(2, '0');
const yyyy = (v: YMD) => String(v.y);
const ddmmyyyy = (v: YMD) => pad(v.d) + pad(v.mo) + String(v.y);
const ddmmyy = (v: YMD) => pad(v.d) + pad(v.mo) + String(v.y).slice(2);
const ddmm = (v: YMD) => pad(v.d) + pad(v.mo);

export interface Rule { id: string; label: string; make(d: Details): string | null }

// Each rule returns one candidate password, or null when the details it needs are missing. The label names the rule
// so the tab can say which one opened the file ("Opened with: PAN + date of birth").
export const RULES: Rule[] = [
  { id: 'aadhaar', label: 'first 4 letters of the name in capitals + year of birth', make: (d) => { const n = name4(d, true), v = parseDob(d.dob); return n && v ? n + yyyy(v) : null; } },
  { id: 'pan_dob_lower', label: 'PAN in small letters + date of birth (DDMMYYYY)', make: (d) => { const p = letters(d.pan).length || digits(d.pan).length ? (d.pan || '').trim() : ''; const v = parseDob(d.dob); return p && v ? p.toLowerCase() + ddmmyyyy(v) : null; } },
  { id: 'pan_dob_upper', label: 'PAN in capitals + date of birth (DDMMYYYY)', make: (d) => { const p = (d.pan || '').trim(); const v = parseDob(d.dob); return p && v ? p.toUpperCase() + ddmmyyyy(v) : null; } },
  { id: 'pan_upper', label: 'PAN in capitals', make: (d) => { const p = (d.pan || '').trim(); return p ? p.toUpperCase() : null; } },
  { id: 'dob8', label: 'date of birth (DDMMYYYY)', make: (d) => { const v = parseDob(d.dob); return v ? ddmmyyyy(v) : null; } },
  { id: 'name4u_ddmm', label: 'first 4 letters of the name in capitals + day and month of birth (DDMM)', make: (d) => { const n = name4(d, true), v = parseDob(d.dob); return n && v ? n + ddmm(v) : null; } },
  { id: 'name4l_ddmm', label: 'first 4 letters of the name in small letters + day and month of birth (DDMM)', make: (d) => { const n = name4(d, false), v = parseDob(d.dob); return n && v ? n + ddmm(v) : null; } },
  { id: 'mobile5_dob6', label: 'last 5 digits of the mobile number + date of birth (DDMMYY)', make: (d) => { const m = digits(d.mobile), v = parseDob(d.dob); return m.length >= 5 && v ? m.slice(-5) + ddmmyy(v) : null; } },
  { id: 'account', label: 'account number', make: (d) => { const a = digits(d.account); return a.length >= 6 ? a : null; } },
  { id: 'customerId', label: 'customer ID / CRN / client ID', make: (d) => { const c = (d.customerId || '').trim(); return c ? c : null; } },
  { id: 'card4_ddmmyyyy', label: 'last 4 digits of the card + date of birth (DDMMYYYY)', make: (d) => { const c = digits(d.cardLast4).slice(-4), v = parseDob(d.dob); return c.length === 4 && v ? c + ddmmyyyy(v) : null; } },
  { id: 'ddmm_card4', label: 'day and month of birth (DDMM) + last 4 digits of the card', make: (d) => { const c = digits(d.cardLast4).slice(-4), v = parseDob(d.dob); return c.length === 4 && v ? ddmm(v) + c : null; } },
  { id: 'name4u_card4', label: 'first 4 letters of the name in capitals + last 4 digits of the card', make: (d) => { const n = name4(d, true), c = digits(d.cardLast4).slice(-4); return n && c.length === 4 ? n + c : null; } },
  { id: 'name4l_ddmm_card', label: 'first 4 letters of the name in small letters + day and month of birth (DDMM)', make: (d) => { const n = name4(d, false), v = parseDob(d.dob); return n && v ? n + ddmm(v) : null; } },
];
const RULE = Object.fromEntries(RULES.map((r) => [r.id, r]));

export interface Issuer { id: string; label: string; group: string; rules: string[]; needs: (keyof Details)[]; note?: string }

// The issuers whose format is publicly documented. A bank or document not listed is covered by "Try common formats",
// which runs every rule the given details allow. Order inside each issuer = the order to try.
export const ISSUERS: Issuer[] = [
  { id: 'general', label: 'Try common formats (any document)', group: 'General', rules: [], needs: [], note: 'Tries every format below that your details allow, in order, and tells you which one opened the file.' },
  // Government / tax
  { id: 'aadhaar', label: 'e-Aadhaar (UIDAI)', group: 'Government & tax', rules: ['aadhaar'], needs: ['name', 'dob'], note: 'The first four letters of the name (as printed, in capitals) and the year of birth, e.g. PRIY1995. A shorter name gives a shorter password.' },
  { id: 'epan', label: 'e-PAN (Protean / UTIITSL)', group: 'Government & tax', rules: ['dob8'], needs: ['dob'], note: 'The date of birth in DDMMYYYY.' },
  { id: 'ais', label: 'Annual Information Statement (AIS / TIS)', group: 'Government & tax', rules: ['pan_dob_lower'], needs: ['pan', 'dob'], note: 'The Income Tax Department’s rule: PAN in small letters, then the date of birth in DDMMYYYY (date of incorporation for a company or firm).' },
  { id: 'itrv', label: 'ITR-V / ITR acknowledgement', group: 'Government & tax', rules: ['pan_dob_lower'], needs: ['pan', 'dob'], note: 'PAN in small letters, then the date of birth in DDMMYYYY.' },
  { id: 'form26as', label: 'Form 26AS', group: 'Government & tax', rules: ['dob8', 'pan_dob_lower'], needs: ['dob'], note: 'Usually the date of birth in DDMMYYYY; the AIS format (PAN + date of birth) is tried too.' },
  { id: 'form16', label: 'Form 16 / Form 16A (TRACES)', group: 'Government & tax', rules: ['pan_dob_lower', 'pan_upper'], needs: ['pan'], note: 'Set by the deductor; most often PAN (small letters) + date of birth in DDMMYYYY. If it fails, ask the deductor.' },
  // Credit bureaus
  { id: 'cibil', label: 'CIBIL report (TransUnion)', group: 'Credit reports', rules: ['dob8'], needs: ['dob'], note: 'Usually the date of birth in DDMMYYYY. If it was emailed, the password may be in that email.' },
  { id: 'bureau', label: 'Experian / Equifax / CRIF report', group: 'Credit reports', rules: ['dob8'], needs: ['dob'], note: 'The password is often sent in the email with the report; the date of birth (DDMMYYYY) is tried as well.' },
  // Demat / mutual funds
  { id: 'cdsl', label: 'CDSL CAS (eCAS)', group: 'Investments', rules: ['pan_upper'], needs: ['pan'], note: 'CDSL’s rule: the PAN of the first holder in capitals.' },
  { id: 'nsdl', label: 'NSDL CAS', group: 'Investments', rules: ['customerId', 'pan_upper', 'pan_dob_upper'], needs: [], note: 'Often the 8-digit Client ID; the PAN in capitals and PAN + date of birth are tried too.' },
  { id: 'cams', label: 'CAMS / KFintech mutual-fund CAS', group: 'Investments', rules: [], needs: ['custom'], note: 'This statement opens with the password you chose when you requested it — type it below. There is no fixed format to build.' },
  // Banks — account statements
  { id: 'sbi', label: 'SBI account statement', group: 'Bank statements', rules: ['mobile5_dob6', 'account'], needs: [], note: 'An emailed statement: the last 5 digits of the registered mobile number + date of birth in DDMMYY. A statement from net banking / YONO is often not protected.' },
  { id: 'hdfc', label: 'HDFC Bank account statement', group: 'Bank statements', rules: ['customerId'], needs: ['customerId'], note: 'HDFC’s rule: the Customer ID (the numeric net-banking user ID).' },
  { id: 'icici', label: 'ICICI Bank account statement', group: 'Bank statements', rules: ['dob8', 'name4l_ddmm'], needs: [], note: 'Commonly the date of birth in DDMMYYYY; the name-and-DDMM format is tried too.' },
  { id: 'axis', label: 'Axis Bank account statement', group: 'Bank statements', rules: ['name4u_ddmm', 'customerId'], needs: [], note: 'Commonly the first 4 letters of the name in capitals + date of birth in DDMM; the customer ID is tried too.' },
  { id: 'kotak', label: 'Kotak Mahindra account statement', group: 'Bank statements', rules: ['dob8', 'customerId'], needs: [], note: 'Commonly the date of birth in DDMMYYYY; the CRN is tried too.' },
  { id: 'pnb', label: 'Punjab National Bank statement', group: 'Bank statements', rules: ['account'], needs: ['account'], note: 'Commonly the full account number.' },
  { id: 'bankname', label: 'Union Bank / Bank of India / Bank of Baroda', group: 'Bank statements', rules: ['name4u_ddmm'], needs: ['name', 'dob'], note: 'Commonly the first 4 letters of the name in capitals + date and month of birth (DDMM).' },
  { id: 'bankacct', label: 'Indian Bank / Central Bank (account number)', group: 'Bank statements', rules: ['account', 'customerId'], needs: [], note: 'Commonly the full account number; the customer ID is tried too.' },
  // Credit cards
  { id: 'card', label: 'Credit-card statement', group: 'Credit cards', rules: ['card4_ddmmyyyy', 'ddmm_card4', 'name4u_card4', 'name4l_ddmm_card'], needs: [], note: 'Card statements differ by bank. Common formats are tried; if none opens it, the exact format is in the statement’s own email.' },
];
export const ISSUER = Object.fromEntries(ISSUERS.map((i) => [i.id, i]));

export interface Candidate { pw: string; ruleId: string; label: string }

/** The passwords to try, in order: a password the user typed (CAMS etc.) first, then the chosen issuer's own rules,
 *  then every other rule the given details allow — deduplicated. Each carries the rule that built it, so the tab can
 *  say which one opened the file. An empty list means the details given are not enough to build any password. */
export function candidates(issuerId: string, d: Details): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const add = (ruleId: string, label: string, pw: string | null) => {
    if (pw === null || pw === '' || seen.has(pw)) return;
    seen.add(pw); out.push({ pw, ruleId, label });
  };
  const custom = (d.custom || '').length ? d.custom! : null;
  if (custom) add('custom', 'the password you typed', custom);
  const issuer = ISSUER[issuerId] || ISSUER.general;
  const order = [...issuer.rules, ...RULES.map((r) => r.id).filter((id) => !issuer.rules.includes(id))];
  for (const id of order) { const r = RULE[id]; if (r) add(id, r.label, r.make(d)); }
  return out;
}

/** Which detail fields the chosen issuer's own rules can use (to show only the boxes that matter, plus a note). */
export function fieldsFor(issuerId: string): (keyof Details)[] {
  const issuer = ISSUER[issuerId] || ISSUER.general;
  const ids = issuer.id === 'general' ? RULES.map((r) => r.id) : issuer.rules;
  const need = new Set<keyof Details>();
  const map: Record<string, (keyof Details)[]> = {
    aadhaar: ['name', 'dob'], pan_dob_lower: ['pan', 'dob'], pan_dob_upper: ['pan', 'dob'], pan_upper: ['pan'], dob8: ['dob'],
    name4u_ddmm: ['name', 'dob'], name4l_ddmm: ['name', 'dob'], mobile5_dob6: ['mobile', 'dob'], account: ['account'],
    customerId: ['customerId'], card4_ddmmyyyy: ['cardLast4', 'dob'], ddmm_card4: ['cardLast4', 'dob'], name4u_card4: ['name', 'cardLast4'], name4l_ddmm_card: ['name', 'dob'],
  };
  for (const id of ids) for (const f of map[id] || []) need.add(f);
  if (issuer.needs.includes('custom')) need.add('custom' as keyof Details);
  return (['name', 'dob', 'pan', 'mobile', 'customerId', 'account', 'cardLast4', 'custom'] as (keyof Details)[]).filter((f) => need.has(f));
}
