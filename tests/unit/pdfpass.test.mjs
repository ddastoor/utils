// The Statement PDF Unlocker's candidate generator (src/lib/pdfpass.ts): it builds the open password from the user's
// own details by each issuer's documented format. Checked against (1) an independent re-derivation of every rule written
// here, and (2) the fixtures' truth.json — the passwords pypdf actually locked each test PDF with
// (scripts/make-pdfpass-pdfs.py). No engine; the real open is the e2e suite's (MuPDF).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export default async (t, { load, root }) => {
  const P = await load('/src/lib/pdfpass.ts');
  const { candidates, parseDob, fieldsFor, ISSUERS, RULES } = P;
  const truth = JSON.parse(readFileSync(join(root, 'tests/fixtures/pdfpass/truth.json'), 'utf8'));

  // ---- parseDob
  t.eq(parseDob('1995-03-10'), { y: 1995, mo: 3, d: 10 }, 'parseDob reads an ISO date');
  for (const bad of ['', '1995-3-10', '10/03/1995', '1995-13-01', '1995-00-10', '1800-01-01', undefined])
    t.eq(parseDob(bad), null, `parseDob rejects ${JSON.stringify(bad)}`);

  // ---- an independent re-derivation of every rule, from the same details
  const dig = (s) => (s || '').replace(/\D+/g, '');
  const let4 = (s, up) => { const L = (s || '').replace(/[^A-Za-z]+/g, '').slice(0, 4); return L.length >= 3 ? (up ? L.toUpperCase() : L.toLowerCase()) : null; };
  const d2 = (n) => String(n).padStart(2, '0');
  const ref = {
    aadhaar: (d, v) => let4(d.name, true) && v ? let4(d.name, true) + v.y : null,
    pan_dob_lower: (d, v) => d.pan && v ? d.pan.trim().toLowerCase() + d2(v.d) + d2(v.mo) + v.y : null,
    pan_dob_upper: (d, v) => d.pan && v ? d.pan.trim().toUpperCase() + d2(v.d) + d2(v.mo) + v.y : null,
    pan_upper: (d) => d.pan ? d.pan.trim().toUpperCase() : null,
    dob8: (d, v) => v ? d2(v.d) + d2(v.mo) + v.y : null,
    name4u_ddmm: (d, v) => let4(d.name, true) && v ? let4(d.name, true) + d2(v.d) + d2(v.mo) : null,
    name4l_ddmm: (d, v) => let4(d.name, false) && v ? let4(d.name, false) + d2(v.d) + d2(v.mo) : null,
    mobile5_dob6: (d, v) => dig(d.mobile).length >= 5 && v ? dig(d.mobile).slice(-5) + d2(v.d) + d2(v.mo) + String(v.y).slice(2) : null,
    account: (d) => dig(d.account).length >= 6 ? dig(d.account) : null,
    customerId: (d) => d.customerId ? d.customerId.trim() : null,
    card4_ddmmyyyy: (d, v) => dig(d.cardLast4).slice(-4).length === 4 && v ? dig(d.cardLast4).slice(-4) + d2(v.d) + d2(v.mo) + v.y : null,
    ddmm_card4: (d, v) => dig(d.cardLast4).slice(-4).length === 4 && v ? d2(v.d) + d2(v.mo) + dig(d.cardLast4).slice(-4) : null,
    name4u_card4: (d) => let4(d.name, true) && dig(d.cardLast4).slice(-4).length === 4 ? let4(d.name, true) + dig(d.cardLast4).slice(-4) : null,
    name4l_ddmm_card: (d, v) => let4(d.name, false) && v ? let4(d.name, false) + d2(v.d) + d2(v.mo) : null,
  };
  const sample = [
    { name: 'Priya Nair', dob: '1995-03-10', pan: 'ABCDE1234F', mobile: '+91 98765 43210', customerId: '51234567', account: '123456789012', cardLast4: '4321' },
    { name: 'Jia', dob: '1999-07-02' },
    { name: "R. D'Souza", dob: '2000-02-29', pan: 'pqrsx9876k' },
    { dob: '1985-08-12', account: '00987654321' },
    {},
  ];
  let bad = [];
  for (const d of sample) {
    const v = parseDob(d.dob);
    const made = Object.fromEntries(candidates('general', d).map((c) => [c.ruleId, c.pw]));
    for (const r of RULES) {
      const want = ref[r.id](d, v);
      // every rule the details allow must appear (unless its pw collided with an earlier rule's — dedup)
      if (want && made[r.id] === undefined) {
        const dup = Object.values(made).includes(want);
        if (!dup) bad.push(`${r.id} on ${JSON.stringify(d)} → missing ${want}`);
      }
      if (made[r.id] !== undefined && made[r.id] !== want) bad.push(`${r.id} on ${JSON.stringify(d)} → ${made[r.id]} (want ${want})`);
    }
  }
  t.ok(!bad.length, `every rule matches an independent derivation${bad.length ? ': ' + bad.slice(0, 4).join(' | ') : ''}`);

  // ---- no candidate list repeats a password, and the custom password (CAMS) comes first
  for (const d of sample) { const pws = candidates('general', d).map((c) => c.pw); t.ok(pws.length === new Set(pws).size, `candidates deduped for ${JSON.stringify(d)}`); }
  {
    const cs = candidates('cams', { custom: 'My Secret', dob: '1995-03-10' });
    t.ok(cs[0] && cs[0].ruleId === 'custom' && cs[0].pw === 'My Secret', 'a typed password is tried first');
  }

  // ---- against the fixtures' truth: the issuer's candidates include exactly the password pypdf locked the file with
  let miss = [];
  for (const row of truth) {
    if (!row.protected || !row.password || !row.rule) continue;   // plain / owner-only / no documented rule (unknown.pdf)
    const cs = candidates(row.issuer, row.details);
    const hit = cs.find((c) => c.pw === row.password);
    if (!hit) { miss.push(`${row.file}: ${row.password} not built for issuer ${row.issuer}`); continue; }
    if (row.rule && row.rule !== 'custom' && hit.ruleId !== row.rule) miss.push(`${row.file}: built by ${hit.ruleId}, truth says ${row.rule}`);
    // the issuer's own rules come before the general extras, so the expected password is found early
    const own = ISSUERS.find((i) => i.id === row.issuer)?.rules || [];
    if (own.length && own.includes(row.rule)) t.ok(cs.slice(0, own.length + 1).some((c) => c.pw === row.password), `${row.file}: ${row.issuer}'s own format is tried early`);
  }
  t.ok(!miss.length, `every fixture's password is built by its issuer${miss.length ? ': ' + miss.slice(0, 4).join(' | ') : ''}`);

  // the 'unknown' fixture: no documented format builds its password, so the tab will report "none opened it"
  const unknownRow = truth.find((r) => r.file === 'unknown.pdf');
  t.ok(!candidates('general', unknownRow.details).some((c) => c.pw === 'Zx9!kLmQ'), 'a password no format builds is never among the candidates');

  // ---- fieldsFor shows only the boxes the chosen issuer needs
  t.eq(fieldsFor('aadhaar'), ['name', 'dob'], 'e-Aadhaar asks for the name and date of birth');
  t.eq(fieldsFor('ais'), ['dob', 'pan'], 'AIS asks for PAN and date of birth');
  t.eq(fieldsFor('hdfc'), ['customerId'], 'HDFC asks for the customer ID');
  t.ok(fieldsFor('cams').includes('custom'), 'CAMS asks for the password you set');
  t.ok(fieldsFor('general').length >= 6, 'the general option asks for every detail');

  // every issuer is well-formed (its named rules exist)
  const ids = new Set(RULES.map((r) => r.id));
  const bogus = ISSUERS.flatMap((i) => i.rules.filter((r) => !ids.has(r)).map((r) => `${i.id}:${r}`));
  t.ok(!bogus.length, `every issuer names real rules${bogus.length ? ': ' + bogus.join(', ') : ''}`);
};
