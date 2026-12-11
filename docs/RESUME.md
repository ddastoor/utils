# RESUME HERE — sync point

Owner rule: this file is the hand-off point if a session stops (usage limit, container reset). It is updated and
pushed with **every** commit. A new session reads `CLAUDE.md` (spec + standing rules), then this file, then
continues from "Next steps" without asking the owner anything already decided.

## How to resume in a NEW session (owner instructions)
Start a new Claude Code session on the same repository (claude.ai/code or the Claude app → New session → repo
`ddastoor/utils`, same environment) and send:
> Continue building SuperUtils. Check out `main` (keep committing and pushing to main — I allow it), read CLAUDE.md
> and docs/RESUME.md, and carry on from "Next steps".

**Since 26 Nov 2026 all work goes to `main`** (owner: "merge the branch to main, push main, and start making subsequent
changes to main, and also … make the site live off of main"). The old working branch `claude/exciting-bohr-b9yfwc` was
merged into main (fast-forward, 1d5e8dc) and is no longer pushed to. **The site is published from main since 27 Nov 2026**
(the owner allowed main in the `github-pages` environment; first deploy 754d1b5 — CLAUDE.md §7, Deploy).

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 11 Dec 2026 (latest) — to-do #43: the mobile "Hide apps" toggle made lighter
- **Owner picked to-do #43** (10 Dec 2026: "On mobile, this hide apps drop down is spoiling the aesthetic a bit.. can you
  improve?"). On a phone the folding-list toggle (#27) is now a compact, quieter **chevron** (up when open, down when
  folded) — no bordered pill — set off from the category tabs by a full-height **left divider** on a clean surface strip,
  so it no longer crowds the active category tab. The **PC look is unchanged**; the visible "Hide apps" / "All n apps"
  label is now `sr-only` so it stays the button's accessible name, with `aria-expanded` and the 44 px touch target. Mobile
  only: `src/styles.css` `.tab-fold` in the `@media (max-width: 760px)` block; the label span in `src/main.ts`. Docs:
  CLAUDE.md §2 (the folding list), todo.md Done #43.
- **Verified:** build clean; mobile screenshot at 390 px (the chevron set apart from the active category tab, no sideways
  scroll); e2e green — `applist` 20, `a11y` 8, `touch-targets` 4, `scroll-focus` 10, `shell` 72 (114/114). **Committed and
  pushed to main.**
- **Next steps:** todo.md's remaining open items are **#42** (PDF → EPUB corpus long tail, in progress) and **#44** (Long
  Screenshot Stitcher cross-link) — both wait for the owner's pick (the standing rule: never start a todo.md item unasked).
  The autonomous `docs/potentials.md` queue continues with **group 1 — #195 Rent Agreement Maker**, then #196 RTI
  Application Maker, #197 Affidavits & Annexures, #198 Cheque Writer (≈ 0 MB each), then the later groups.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — Credit Report Reader (#194) BUILT — third suggestion, group 1 continues
- **Built:** `creditreport` — **Credit Report Reader** (Documents, **PC + mobile**; CLAUDE.md §3 "Credit Report Reader"; §2 Documents table;
  docs/WASM-AUDIT.md 237f). A **CIBIL / Experian / Equifax / CRIF** consumer report **PDF** (free once a year from each bureau) read on the device
  → the **score** and band, **every loan and card** (lender, type, status, limit, balance, overdue, card utilisation), the **payment history month by
  month** (days past due), the **enquiries**, and — the owner's focus — **what to dispute flagged**: an account reported overdue, a status that hurts
  the score (written off / settled / suit filed / doubtful), a **closed-but-open** account (a closed date printed yet the status still active), with a
  reminder to dispute any account or enquiry you do not recognise and the **bureau's own dispute page linked**. No score is worked out; nothing is sent.
- **Engine (WASM-first):** all the compute is reused on-site WebAssembly — **MuPDF + textcore** (the report's free-text header lines by `linesOf` of the
  Form 16 lib + the two ruled grids by the PDF Tables path: `pageWords` / `rulesOf` / `pageTables` / `joinPages`). The reading and the flags are
  TypeScript glue (`src/lib/creditreport.ts`, no DOM — the §7 compute rule; it re-uses `cellDate` / `paise` from `statement.ts`). **≈ 0 MB added** (the
  tab 14 KB, its styles 4 KB). docs/WASM-AUDIT.md 237f.
- **Tests:** unit `creditreport` 125 (bureau detection for all four + none; score bands; `parseDpd` days / STD / XXX; rupee amounts; closed-but-open and
  written-off detection; the made-up CIBIL fixture extracted with the real engine — every account's figures, status, worst DPD, utilisation and dispute
  flag, the totals (5 accounts, 4 active, overdue ₹20,000, balance ₹27,85,000), the enquiries (3, 2 recent), every flag, the summary). e2e `creditreport`
  29 (the report read in the browser — the score tile 712 Good, the dispute card with its three candidates and the CIBIL dispute link, the accounts
  table with HDFC's 75 % used and three flagged rows, the DPD history, the enquiries, Copy / Save summary read back, nothing fetched at open, no request
  off the device, WCAG 2.2 A / AA both themes, the phone). Fixture `tests/fixtures/creditreport/` by `python3 scripts/make-creditreport-fixtures.py`.
- **Found and fixed** (docs/BUGHUNT.md "Credit Report Reader"): the "active" count excluded the closed-but-open ICICI loan (3 vs truth 4) → count by the
  printed status, flag the closed-but-open separately (caught by the unit test); the icon `CreditCard` (present in this Lucide version). The
  dispute-note icons, status colours and DPD cells followed the theming contract from the start, so the a11y sweep was clean.
- **Status:** unit 125/125, typecheck clean, build clean (creditreport chunk 14 KB JS + 4.2 KB CSS), e2e `creditreport` 29/29, **all eight whole-app
  sweeps green** (lazy / no-external / camera / junk-files 1275/1275 — creditreport correctly not in the camera list (a PDF picker) nor the lazy
  heavy-at-open list; touch-targets / a11y / scroll-focus / engine-download 30/30). **Committed and pushed to main (077f6c2).**
- **Next steps:** **group 1 continues — #195 Rent Agreement Maker** (a standard rent / leave-and-licence agreement from the details typed → a formatted
  PDF; MuPDF's HTML layout + Noto Sans, the GST Invoice path, ≈ 0 MB), then #196 RTI Application Maker, #197 Affidavits & Annexures, #198 Cheque Writer.
  Then the later groups of `docs/potentials.md`. Deferred at the owner's word: todo #43 (mobile "Hide apps" aesthetic), #44 (Long Screenshot Stitcher
  cross-link), the PDF → EPUB #42 long tail.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — Form 16 / AIS / 26AS Reader (#191) BUILT — third suggestion, group 1 continues
- **Built:** `itforms` — **Form 16 / AIS / 26AS Reader** (Documents, **PC + mobile**; CLAUDE.md §3 "Form 16 / AIS / 26AS Reader"; §2 Documents table;
  docs/WASM-AUDIT.md 237e). A salaried taxpayer's **Form 16, Form 26AS and AIS** (one, two or all three; **PDF**, or the **AIS JSON**) read together on
  the device → the salary and deductions, the TDS by quarter and by deductor across all three, and **what to put right before filing**. Each PDF is read
  by the PDF Tables path (`src/lib/itforms.ts`: `linesOf` for the free-text lines + `pageWords` / `rulesOf` / `pageTables` / `joinPages` on MuPDF +
  textcore), classified (Form 16 / 26AS / AIS), and parsed: Form 16 → AY, employer + TAN, gross salary, section 10 / 16, Chapter VI-A deductions,
  taxable income, net tax, and the quarterly TDS table; Form 26AS → each deductor (name/TAN paired in order with its TDS table), section, TDS, total;
  AIS → the TDS rows and the income (salary, interest, dividend). The **AIS JSON folds a §194A row's interest income and its TDS into one record**, so
  the gross `amount` is classified as income while `taxDeducted` is a TDS entry; the JSON path **declines to null** on an unrecognised shape (never a
  silent mis-read). **Reconcile** (the headline, with ≥2 documents): salary TDS Form 16 ↔ 26AS (agrees / differs / no such deductor), extra deductors
  (bank interest, …), income to declare beyond salary. The tab: Documents read (✓ / +), the reconciliation card, a Form 16 card (salary rows, Chapter
  VI-A, the quarterly-TDS table), a "TDS from every source" card (the employer marked, the total), an "AIS — income reported" card, and **Copy summary** /
  **Save summary (.txt)**. Everything on the device; nothing uploaded or stored; **no camera** (it takes documents, not photos).
- **Engine (WASM-first):** all the compute is reused on-site WebAssembly — **MuPDF + textcore** (each PDF's lines and tables, the PDF Tables path); the
  AIS JSON is the browser's JSON. The reading and reconciliation are TypeScript glue (`src/lib/itforms.ts`, no DOM — the §7 compute rule, as statement.ts,
  from which it re-uses `paise` / `rupees` / `cellDate`). **≈ 0 MB added** (the tab 18 KB, its styles 3 KB). docs/WASM-AUDIT.md 237e.
- **Tests:** unit `itforms` 55 (the three fixtures extracted with the real engine and parsed — Form 16 gross ₹18,00,000.00 / taxable ₹14,52,500.00 /
  net tax ₹2,36,340.00 / TDS ₹1,80,000.00, 26AS two deductors / total ₹1,98,000.00, AIS PDF and JSON interest ₹1,80,000.00 + dividend ₹12,000.00, the
  JSON agreeing with the PDF and declining to null on an unrecognised object, reconcile agrees / flags; classify; linesOf; a mismatch flagged when
  Form 16 ≠ 26AS). e2e `itforms` 32 (the three PDFs read together in the browser — every card's figures, the reconciliation, the TDS total across
  sources —, Copy / Save summary read back, the AIS JSON alone with no reconciliation card, nothing fetched at open, no request off the device, WCAG 2.2
  A / AA in both themes, the phone). Fixtures `tests/fixtures/itforms/` by `python3 scripts/make-itforms-fixtures.py`.
- **Found and fixed** (docs/BUGHUNT.md "Form 16 / AIS / 26AS Reader"): the AIS JSON classified a §194A "TDS" row as tax only and dropped the interest
  income → record both (caught by the unit test); a single multi-file pick tripped the shared "newest wins" `seq` guard → `onFiles` awaits each file in
  turn; the phone `ready` waited on the hidden file input → switched to the visible `.drop`; `ReceiptText` not in this Lucide → `ReceiptIndianRupee`.
- **Status:** unit 55/55, typecheck clean, build clean (itforms chunk 18.2 KB JS + 2.75 KB CSS), e2e `itforms` 32/32, **all eight whole-app sweeps
  green** (lazy / no-external / camera / junk-files 1269/1269; touch-targets / a11y / scroll-focus / engine-download 30/30). **Committed and pushed to
  main (10288e0).**
- **Next steps:** **group 1 continues — #194 Credit Report Reader** (a CIBIL / Experian / Equifax / CRIF consumer credit report PDF → the score, the
  accounts/loans and their status, enquiries, and what to watch; MuPDF + the PDF Tables engine, ≈ 0 MB), then #195 Rent Agreement Maker, #196 RTI
  Application Maker, #197 Affidavits & Annexures, #198 Cheque Writer. Then the later groups of `docs/potentials.md`. Deferred at the owner's word:
  todo #43 (mobile "Hide apps" aesthetic), #44 (Long Screenshot Stitcher cross-link), the PDF → EPUB #42 long tail.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — EPF Passbook Reader (#192) BUILT — third suggestion, group 1 continues
- **Built:** `epf-passbook` — **EPF Passbook Reader** (Documents, **PC + mobile**; CLAUDE.md §3 "EPF Passbook Reader"; §2 Documents table;
  docs/WASM-AUDIT.md 237d). An EPFO member passbook as a **PDF** (MuPDF + textcore — the PDF Tables → Excel path, the one table with the most EPF
  rows taken), an **Excel / CSV / ODS** file or a **pasted range** (sheet.wasm; the header row found below the member-info rows), or the **built-in
  sample** → each wage month's **employee, employer and pension (EPS) shares** (`src/lib/epf.ts`: the columns mapped by the header or their
  contents — single columns or deposit / withdrawal pairs —, each row classified from its particulars: contribution / interest / opening / transfer
  / withdrawal / VPF), the **interest credited each financial year** ("Int. Updated upto 31/03/YYYY"), the **months with no contribution or one
  credited late** (EPF due by the 15th of the next month; >45 days late is flagged), the **balance over the years** (ECharts), and the **totals** —
  all in integer paise. The tab: Summary (stat cards — PF balance big —, the honest note that EPS is the sum of the monthly pension contributions,
  not an interest-bearing balance), Balance over the years, Gaps & late credits, By financial year, Contributions by month, All transactions
  (filter, type chips), and **Save as Excel** (four sheets) / **Save CSV** / **Copy summary**. Everything on the device; nothing uploaded or
  stored; **no camera** (it takes passbooks, not photos). The id is `epf-passbook` (the EPF retirement calculator owns `epf`).
- **Engine (WASM-first):** all the compute is reused on-site WebAssembly — **MuPDF + textcore** (a PDF's tables), **sheet.wasm** (Excel / CSV /
  paste and the Excel / CSV written), **ECharts** (the balance graph); the reading and the analysis are TypeScript glue (`src/lib/epf.ts`, no DOM —
  the §7 compute rule, as statement.ts, from which it re-uses `paise` / `rupees` / `cellDate`). **≈ 0 MB added** (the tab 31 KB, its styles 3 KB).
  docs/WASM-AUDIT.md 237d.
- **Tests:** unit `epf` 74 (`wageMonthOf` / `wageInParticulars` / `classify` / `fyOf`; a single-column passbook — opening + 11 contributions, one
  month missing, one late, interest, a totals row — with exact paise, PF balance ₹45,950.00, FY2020-21 closing; a six-column deposit / withdrawal
  table; a headerless three-column table). e2e `epf` 37 (the sample's known totals — PF balance ₹1,62,250.00, Employee ₹41,400.00, Interest
  ₹20,200.00, Pension (EPS) ₹28,750.00, 23 contribution months —, the balance graph, Nov 2023 missing, Jan 2024 credited 85 days late, FY 2023–24
  (₹8,800.00, ₹1,22,650.00) and FY 2024–25 (₹11,400.00, ₹1,62,250.00); the filter; the saved CSV and Excel read back by openpyxl; Copy summary; the
  **real passbook PDF** `tests/fixtures/epf/passbook.pdf` (`python3 scripts/make-epf-fixtures.py`) via MuPDF + the PDF Tables engine — PF balance
  ₹1,26,250.00, Employee ₹69,000.00, 23 months, Aug 2022 missing, Jan 2023 credited late, the FY closings; WCAG 2.2 A / AA in both themes; the phone).
- **Found and fixed** (docs/BUGHUNT.md "EPF Passbook Reader"): the FY closing keyed on a balance-point date would shift a late credit's closing to
  the wrong year → a cumulative FY delta (caught by the unit test); the first id `epf` collided with the EPF calculator (TS1117) → renamed
  `epf-passbook`; a too-broad `sed` clobbered the calculator's search cases → reverted, `pf interest` dropped from the reader's keywords.
- **Status:** unit 74/74, build clean, e2e `epf` 37/37, sweeps green. **Committed and pushed to main (611bac3).** (Superseded by #191 above.)

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — UPI & Bank Statement Analyser (#193) BUILT — third suggestion, group 1 continues
- **Built:** `statement` — **UPI & Bank Statement Analyser** (Documents, **PC + mobile**; CLAUDE.md §3 "UPI & Bank Statement Analyser";
  docs/WASM-AUDIT.md 237c; §2 Documents table). A statement as a **PDF** (MuPDF + textcore — the PDF Tables → Excel path: the tables found and
  joined, the one with the most transactions taken), an **Excel / CSV / ODS** file or a **pasted range** (sheet.wasm), or the **built-in sample**
  → **each narration decoded** (`src/lib/statement.ts`: the channel — UPI / IMPS / NEFT / ATM / POS / ACH … —, the payee / payer, the bank or
  app from the VPA handle or IFSC code, the reference; India's banks' formats — `UPI/DR/<ref>/<party>/<bank>/<vpa>`, SBI `TO TRANSFER-UPI/…`,
  `ATW/…/SELF/…`, `ACH D- <biller>`, `NEFT-…`), **categorised** (food, groceries — before food —, travel, shopping, bills, EMIs, subscriptions,
  rent, people, cash, income …), and **analysed in integer paise**: totals, by month, by kind, **recurring** (auto-debit, or the same payee ≥3×
  across ≥3 months with amounts within ±60 % of the median), **cash** (ATM), the **biggest** payments, income, and the **opening / closing**
  balance (the balance column confirmed by a running-total test, so a "Value Date" column is never taken for it). The tab: Summary (stat cards,
  money in green / out red), **Graphs** (ECharts: spending and income by month; where it went — a donut), Recurring, Biggest & cash, the
  Transactions table (filter, category chips), and **Save as Excel** (four sheets) / **Save CSV** / **Copy summary**. Everything on the device;
  nothing uploaded or stored; no camera (it takes statements, not photos).
- **Engine (WASM-first):** all the compute is reused on-site WebAssembly — **MuPDF + textcore** (a PDF's tables), **sheet.wasm** (Excel / CSV /
  paste and the Excel / CSV written), **ECharts** (graphs); the decoding and analysis are TypeScript glue (`src/lib/statement.ts`, no DOM — the
  §7 compute rule, as visitcard / deadlines / billsplit: string parsing + lookup tables + a few sums, no engine's work). **≈ 0 MB added** (the
  tab 31 KB, its styles 3 KB). docs/WASM-AUDIT.md 237c.
- **Tests:** unit `statement` 123 (`paise` / `rupees` / `cellDate`; the decoder on every channel and format; `mapColumns` + `buildTransactions`
  + `analyse` on an HDFC-style table with the running-total balance test, and a headerless single-amount-column table). e2e `statement` 40 (the
  sample's known totals — Spent ₹54,595.40, Received ₹2,40,000.00, Net ₹1,85,404.60, Opening ₹1,00,000.00, Closing ₹2,85,404.60, 21 txns —, the
  two graphs, the recurring list, the cash, a decoded Swiggy row, the filter; the saved CSV and Excel read back by openpyxl; Copy summary from
  the clipboard; a pasted range, a CSV file, and the **real statement PDF** `tests/fixtures/tables/statement.pdf` via MuPDF + the PDF Tables
  engine — 46 txns, Zomato and Ravi Kumar decoded, the CSV read back; WCAG 2.2 A / AA in both themes; the phone).
- **Two bugs the suite caught (BUGHUNT, "UPI & Bank Statement Analyser"):** (1) the running-total test was added when a headerless table's
  balance column was mis-detected; (2) **a theming bug** — the dark-mode money green / red used a bare `:root:not([data-theme="light"])`
  selector (no `@media` guard), so the bright dark colours showed in a **light**-OS browser and failed WCAG contrast (axe: 1.6 / 2.6 : 1). Fixed
  to the theming contract (light colours on `:root`, dark only under `[data-theme="dark"]` and the OS-dark media query); the table scroll region
  got `tabindex=0` for keyboard scrolling.
- **Sweeps (all green):** per-tab suite 40/40; the whole-app sweeps **1366/1366 in 10 suites** — shell 72, every-tab 7 (393 tab views, 230
  desktop + 163 phone — the new `statement` tab among them; it hit the known under-load "Page crashed" flake and passed on the harness's
  automatic re-run-alone), lazy 1146 (`statement` is not in the "heavy files at open" list → lazy-clean), no-external 45, camera 60 (statement
  has no picture picker — it takes statements), touch-targets 4, a11y, junk-files 6, engine-download 8, scroll-focus 10. css-vars 6; registry /
  search updated (the keyword "bank statement to excel" left to the PDF Tables tab so it keeps resolving to `pdf-tables`).
- **Size `du -sb dist` ≈ 675.7 MB** (+ the ~34 KB tab; MuPDF, textcore, sheet.wasm and ECharts already on the site). **233 tabs** (160 PC +
  mobile, 70 PC only, 3 mobile only) — `npm run docs` regenerated `docs/TOOLS.md`.
- **#193 is fully done and confirmed** (pushed, sweeps green). **Next steps:** **group 1 continues: #192 EPF Passbook Reader**, then #191 Form
  16 / AIS / 26AS Reader, #194 Credit Report Reader, #195 Rent Agreement Maker, #196 RTI Application Maker, #197 Affidavits & Annexures, #198
  Cheque Writer (all ≈ 0 MB — reuse MuPDF, the PDF Tables engine, SliceDiceGrapher's charts, the Resume Builder's layout and mathcore, all on
  the site, so no size gate); then groups 2 – 12 of the third suggested order (owner: "Build in whichever order you feel fit"; a new-model /
  engine app gets its size check first, then waits for the owner). PDF → EPUB long tail (#42) stays deferred.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — Aadhaar Offline e-KYC Reader (#189) BUILT — third suggestion, group 1 continues
- **Built:** `idekyc` — **Aadhaar Offline e-KYC Reader** (Documents, **PC + mobile**; CLAUDE.md §3 "Aadhaar Offline e-KYC Reader";
  docs/WASM-AUDIT.md 237b; §2 Documents table). Open the Paperless Offline e-KYC ZIP from myAadhaar (share-code protected): **7-Zip** opens
  it (WinZip-AES and classic ZipCrypto), the signed XML's fields and photo are shown, **UIDAI's enveloped XMLDSig is checked offline** — the
  SignedInfo verified with the browser's **WebCrypto** (RSA, SHA-256) against UIDAI's **bundled keys** (the Aadhaar QR tab's 2017/2021/2024,
  2026 pinned), the enveloped document's SHA-256 digest compared — and a mobile number or e-mail is matched against the file's hashes (UIDAI's
  value+shareCode scheme, iterated by the Aadhaar's last digit). Verdicts: "Signed by UIDAI — genuine and unchanged", "Signed by the key you
  added", "changed after it was signed", "Not checked: …" (add UIDAI's current certificate — the QR tab's add-a-certificate section). **The
  user's own file, the user's own Share Code; nothing leaves the device.**
- **Engine (WASM-first, rule 2):** **devcore-ekyc.wasm** (feature `ekyc`, roxmltree 0.20, 155 KB) — **XML canonicalisation (C14N)** in Rust,
  inclusive and exclusive, held **byte for byte to libxml2** in the Node harness (no tried-and-tested WebAssembly XML-C14N module exists; a JS
  library needs a DOM and cannot run in Node for byte-exact testing). `wasm/devcore/src/ekyc.rs`, `wasm/devcore/build.sh` (added `ekyc`),
  `src/wasm/devcore.ts` (added the url). Lib `src/lib/idekyc.ts`; tab `src/tools/idekyc.ts` + `idekyc.css`.
- **Tests:** unit `idekyc` 74 (the C14N of three shapes as libxml2; full WebCrypto verify against a self-generated **test** signer — UIDAI's
  bundled keys do not verify a test file; tampered → digest fails, SignedInfo still verifies → err; other-signer; mobile/e-mail match). e2e
  `idekyc` 29 (the AES ZIP opened → fields, photo, "not checked"; the test cert added → "signed by the key you added", mobile and e-mail
  matched, the cert removed; ZipCrypto; a wrong Share Code; no-XML; the exclusive-c14n file verified; tampered; a different signer; kept
  across a tab switch; nothing sent anywhere; axe both themes; the phone). Fixtures `tests/fixtures/idekyc/` by
  `scripts/make-idekyc-fixtures.py` (lxml, cryptography, pyzipper, Pillow, Info-ZIP) — **signed with a self-generated test key, never UIDAI's**;
  the photo a real small JPEG (Pillow); all data made up.
- **Sweeps (all green):** shell 72, lazy 1140, no-external 45, camera 60 (idekyc has no picture picker — it takes a ZIP), + touch-targets /
  a11y / junk-files / engine-download / scroll-focus (running / to confirm before push). css-vars 6, registry 1406, search 1385 (the keyword
  "uidai signature" left to the QR tab so it keeps resolving to `idqr`).
- **Size `du -sb dist` = 675.6 MB** (+0.17 MB — devcore-ekyc.wasm 155 KB; 7-Zip, MuPDF, devcore-x509 and UIDAI's bundled keys already on the
  site). **232 tabs** (159 PC + mobile, 70 PC only, 3 mobile only) — `npm run docs` regenerated `docs/TOOLS.md`.
- **Owner interjection (10 Dec 2026), noted for later (todo.md #43):** "On mobile, this hide apps drop down is spoiling the aesthetic a
  bit.. can you improve?" → then "Don't fix this hide apps bug now.. note it in todo.md and do it later." Not started.
- **Next steps:** finish the remaining sweeps (if any surprise, fix + re-run), then **commit and push `idekyc` to main**. Then **group 1
  continues: #193 UPI & Bank Statement Analyser**, then #192 EPF Passbook Reader, #191 Form 16 / AIS / 26AS Reader, #194 – #198; then groups
  2 – 12 of the third suggested order (owner: "Build in whichever order you feel fit"; each new-model/engine app gets its size check first,
  then waits for the owner). PDF → EPUB long tail (#42) stays deferred.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — Statement PDF Unlocker (#190) BUILT — third suggestion, group 1 begun
- **Owner, 10 Dec 2026:** shown the full remaining list (CLAUDE.md "The process"), said **"Build in whichever order you feel fit"** — so
  the apps of `docs/potentials.md` are built in Claude's third suggested order (its twelve groups; each new-model/engine app gets its
  size check first). **Group 1 (India's files and papers) begun with #190.**
- **Built:** `statement-unlock` (Documents, **PC + mobile**; CLAUDE.md §3 "Statement PDF Unlocker"; docs/WASM-AUDIT.md 237; docs/BUGHUNT.md
  "Statement PDF Unlocker"): a locked bank or card statement, e-Aadhaar, Form 16 / AIS / 26AS, CAMS / KFintech / depository statement →
  **the password built from the user's own typed details** (name, date of birth, PAN, mobile, Customer ID, account number, the card's
  last 4, or a password of one's own) **by the issuer's documented rule**, tried **locally with MuPDF** (`tryPasswords` in
  `src/lib/pdf.ts`: `authenticatePassword` per candidate) — **no brute force, no dictionary, nothing sent**; the unlocked copy saved
  (several files → a .zip). The signed-PDF warning where a signature would be lost; "opens without a password already" and "none of the
  formats" said. `src/lib/pdfpass.ts` (14 rules grouped by issuer, `candidates()` custom-first then the issuer's then every rule,
  deduped). Size **675.4 MB** (+13 KB — MuPDF and fflate already on the site). 231 tabs (158 PC + mobile, 70 PC only, 3 mobile only).
  Unit `pdfpass` 34 (every rule re-derived and held to each fixture's password); e2e `pdfpass` 32 (every unlocked copy read back by
  pypdf in Node — no encryption, its marker kept). Fixtures `tests/fixtures/pdfpass/` — 15 locked PDFs + truth.json by
  `scripts/make-pdfpass-pdfs.py` (reportlab + pypdf).
- **Sweeps (all green):** lazy 1134, no-external 45, shell 72, junk-files 6, engine-download 8, every-tab 7, touch-targets 4, a11y 8,
  camera 68 (40 PC pickers, 38 phone pickers with a camera; the unlocker has no picture picker). **Windows check run 28** (`pdfpass`):
  32 / 32 in Google Chrome on Windows (commit e2ddced). Pushed to main (e2ddced); the deploy follows.
- **A bug the sweep caught, fixed (d7759d8; docs/BUGHUNT.md "DIGIPIN & Plus Codes: a textarea 28 px wide"):** the every-tab sweep flagged
  the DIGIPIN tab's input textarea at 28 × 96 px on a phone — a **class-name collision**. Tab CSS is global and accumulates across the
  sweep's tab visits; the Duplicate Photo Finder's `.dp-box` (position:absolute; width:6.25% — a face box) clobbered DIGIPIN's textarea,
  which also had class `dp-box`. Renamed DIGIPIN's colliding classes `dp-box` → `dgp-box` and `dp-none` → `dgp-none`. Lesson: a tab's own
  classes must be unique across tabs. Re-ran green: digipin 52/52, every-tab 7/7, touch-targets 4/4, a11y 8/8, camera 68/68.
- **Next:** group 1 carries on — **189 Aadhaar Offline e-KYC Reader** (read the UIDAI offline e-KYC XML / ZIP the resident downloads,
  verify its signature and the share-code, show the fields and photo; ≈ 0 MB — reuses the Aadhaar QR tab's readers and keys), then 193
  UPI & Bank Statement Analyser, 192 EPF Passbook Reader, 191 Form 16 / AIS / 26AS Reader, 194 Credit Report Reader, 195 Rent Agreement
  Maker, 196 RTI Application Maker, 197 Affidavits & Annexures, 198 Cheque Writer. The PDF → EPUB long tail (to-do #42) stays for later at
  the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — Photo Organizer (#63) BUILT — group 7 done
- **Built:** `photoorg` (Images, **PC only**; CLAUDE.md §3 "Photo Organizer"; docs/WASM-AUDIT.md 236; docs/BUGHUNT.md "Photo Organizer"): a folder of
  photos and videos (File System Access; read only through the folder input or a dropped folder) → every file's date taken read by **ExifTool's library
  driven by our Perl scripts in one interpreter a worker** (`src/lib/photoorg-perl.ts`; zeroperl, the EXIF tab's — nothing new on the site): the camera's
  date with its sub-seconds and zone, a video's (UTC shown in the computer's zone unless the name holds that time), else the name's, the last edit, the
  file's date; the camera; the table, the summary, the cameras. **Rename by the date taken** (five patterns or one's own; year / month / day folders; the
  dates in names for photos without one; a RAW and its JPEG, a Live Photo and a sidecar together; clashes numbered " (2)"; swaps through hidden
  temporary names; the browser's move, else copied, checked and removed). **Put a camera's clock right** (an amount, a photo whose real time is known,
  one zone to another; every date the camera wrote, the sidecars with their photos; not the GPS's). **Photos without a date taken**: the date in its
  name, its file's date or one typed written in (EXIF, its zone). Every change undone; Stop; the list (.csv). A large file's dates are written in place in
  a buffer sized beforehand (a 92 MB video 0.8 s and 48 MB — it was 15.6 s and 3 GB). Size **675.4 MB** (+47 KB). 230 tabs (157 PC + mobile, 70 PC
  only, 3 mobile only). Unit `photoorg` 67; e2e `photoorg` 73 (every change read back by the native exiftool).
- **Windows check run 27** (`photoorg`): 73 / 73 in Google Chrome on Windows. **Sweeps with the new tab:** 1,494 / 1,494 checks in 14 suites — a11y (WCAG 2.2 A / AA on every page), lazy 1,128, junk-files, engine-download, no-external, every-tab (387 tab views, 2,301 buttons), scroll-focus, camera (the folder tab has no picture picker), os (227 PC tabs as Windows, X11 and Wayland), other-device, shell, touch-targets, tosvg, dupphotos; a11y, os, every-tab and camera crashed under the load of eight suites at once (a page out of resources) and passed when run again alone.
- **Group 7 is done — the seven groups the owner picked on 28 Nov 2026 are all built.** The list went back to the owner (CLAUDE.md, "The process"):
  **Claude's third suggestion** is at the top of `docs/potentials.md` ("Suggested order (10 Dec 2026)") — every app still waiting, in twelve groups
  (India's files and papers · India's look-ups, money and dates · the camera reads it · the faiths' calendars and times · location · sound, light and
  motion · more from the phone's camera · Android-only hardware · small PC tools · media and file formats · between devices · science and makers), then
  the bigger ones (each after its size check), those held back for room and those that need a data host approved. **Next: the owner's pick — build
  nothing until then**; the pick gets its size check (CLAUDE.md, top). Told the owner: the stray `/build.log` at this container's root was written by one
  of our commands (an unset scratchpad variable; the safety check leaves a removal at `/` to a person — harmless, the container is thrown away); UIDAI's
  2026 certificate and the e-invoice portals' keys cannot be fetched from here (the Aadhaar & e-Invoice QR Verifier takes them added by hand). The
  PDF → EPUB long tail (to-do #42) stays for later at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — Duplicate Photo Finder (#20) BUILT
- **Built:** `dupphotos` (Images, PC + mobile; CLAUDE.md §3 "Duplicate Photo Finder"; docs/WASM-AUDIT.md 235; docs/BUGHUNT.md "Duplicate Photo Finder"):
  photos chosen, dropped or a whole folder → the same file (XXH128, hash-wasm), then each photo squeezed to 320 × 320 and hashed by **PDQ — Meta's
  perceptual hash ported from its C++ to C in imgproc.wasm** (`wasm/imgproc/pdq.c`, bit for bit as Meta's; its eight turns and mirrors at once) in up to
  four workers → each photo's 8 nearest (`p_pdq_near`) → **each near pair compared pixel by pixel** (`wasm/imgproc/dup.c`: tones matched, over scales and
  shifts, block by block; something put on one — a sticker, a stamp — is an edited copy; two found the same looked at again at their own resolution — a
  receipt with its amount changed is an edited copy) → groups with the photo kept (the most pixels, then the earliest), exact copies and the same picture
  marked to remove, edited copies never; Compare side by side with the parts that differ outlined; on a PC with a folder, **Move the marked photos into
  “Duplicates”** and **Put them back**; the list (.csv). Nothing deleted, stored or sent; no camera (EXEMPT: one taken here is a copy of nothing).
  Measured: 45 pictures × 30 kinds of copies — every re-save, resize, WhatsApp copy, HEIC, change of tone, turn and mirror found; 1,071 of 1,350 in all;
  none of 6,441 near pairs of different pictures joined. Size **675.3 MB** (+86 KB). 229 tabs (157 PC + mobile, 69 PC only, 3 mobile only). Unit
  `dupphotos` 64, `imgproc` 126; e2e `dupphotos` 68; sweeps: camera, a11y, lazy, junk-files, engine-download, touch-targets.
- **Next:** the Windows check with the `dupphotos` suite, then **63 Photo Organizer** — the last of group 7 (ExifTool + File System Access, PC only; the
  size the owner agreed on 28 Nov 2026: ≈ 0 MB). Then the list of `docs/potentials.md` goes back to the owner (CLAUDE.md, "The process"). The PDF → EPUB
  long tail (to-do #42) stays for later at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — Backup Checker (#112) BUILT
- **Built:** `backup` (Codes & Files, **PC only**; CLAUDE.md §3 "Backup Checker"; docs/WASM-AUDIT.md 234; docs/BUGHUNT.md "Backup Checker"): the original
  and its copy chosen (File System Access, read only — an id a side), dropped or through the folder input → only names, sizes and dates read (the
  scanner shared with the Folder Space Map, `src/lib/folderscan.ts`) → **compared folder by folder** in **devcore-backup.wasm** (Rust, 0.35 MB,
  `wasm/devcore/src/backup.rs`): the same, another size, another date only, off by a drive's clock (FAT's local time: the offset most pairs share, in
  quarter hours; a switch), missing (a folder the copy lacks one row), extra, may have moved, names written otherwise (case, Unicode form), **names
  Windows or Linux cannot hold** (forbidden characters, device names, a space or dot at the end, names differing only in case, 255 / 260 limits, 4 GB
  for FAT32); the same folder refused, one inside the other left out and said, a copy chosen a level too high offered one level down. **The contents
  on request** (the files whose dates differ, or every file): BLAKE3 by hash-wasm in the hash worker, a damaged copy found, moves proven by their
  contents, Stop. **The report** (.txt, CRLF) and **the list** (.csv with a BOM), Windows' "\" on Windows. Size **675.2 MB** (+0.38 MB). 228 tabs (156 PC
  + mobile, 69 PC only, 3 mobile only). Unit `backup` 112; e2e `backup` 69; sweeps: shell, every-tab, lazy, no-external, touch-targets, a11y,
  scroll-focus, engine-download, os, other-device, applist, junk-files.
- **Also pushed:** the fixes of the Windows check's run 23 and one temporary folder per e2e suite (two suites read each other's files).
- **Windows check, run 24** (the suites fixed after run 23 and the new one; Chrome 158): 549 of 549 checks passed.
- **Next:** group 7 goes on — **20 Duplicate Photo Finder** (being built: Meta's PDQ hash measured against pHash on copies and look-alike
  documents — `docs/WASM-AUDIT.md` will have the numbers), then 63 Photo Organizer (the order and sizes the owner agreed on 28 Nov 2026). The PDF
  → EPUB long tail (to-do #42) stays for later at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — Folder Space Map (#102) BUILT: group 7 begun
- **Built:** `spacemap` (Codes & Files, **PC only**; CLAUDE.md §3 "Folder Space Map"; docs/WASM-AUDIT.md 233; docs/BUGHUNT.md "Folder Space Map"): a
  folder chosen (File System Access, read only), dropped (its handle, or its entries) or through the folder input → only names, sizes and dates read
  (eight folders and 64 files at a time, progress, Stop, 2.5 million files at most; folders the system keeps closed named) → **a map of nested boxes**
  (every folder with room opens, files coloured by kind; hover, click to open, right-click / Backspace / Up to go back), the kinds (one shown alone),
  the extensions, "What fills it" (largest first), the **biggest, oldest and newest files** (CSV), a file chosen (its path copied), and **duplicates**
  (same size → the first 4 MB → the whole, XXH128 by hash-wasm; Stop keeps only what was compared whole; CSV). The engine: **devcore-folders.wasm**
  (Rust, 0.19 MB, `wasm/devcore/src/folders.rs`) — **d3-hierarchy's squarified treemap ported operation for operation**, every box d3's to the last
  bit, and the folder's totals, lists and groups. Size **674.8 MB** (+0.23 MB). 227 tabs (156 PC + mobile, 68 PC only, 3 mobile only). Unit `spacemap`
  51 (d3-hierarchy 3.1.3 itself the reference — a devDependency, test only); e2e `spacemap` 59 (the map sampled against d3's own treemap in the
  browser); sweeps: shell, every-tab, lazy, no-external, touch-targets, a11y, scroll-focus, engine-download, os, other-device, applist, junk-files, camera.
- **Next:** group 7 goes on — **112 Backup Checker** (the devcore `folders` feature can be extended for two folders compared), then 20 Duplicate Photo
  Finder, 63 Photo Organizer (the order and sizes the owner agreed on 28 Nov 2026). The PDF → EPUB long tail (to-do #42) stays for later at the owner's
  word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — Calendar Converter (#34) BUILT: group 6 done
- **Built:** `calendars` (Calculators; CLAUDE.md §3 "Calendar Converter"; docs/WASM-AUDIT.md 232; docs/BUGHUNT.md "Calendar Converter"): a date in any
  of 14 calendars (Gregorian, Indian National, Umm al-Qura and tabular Hijri, Hebrew, Persian, Chinese, Buddhist, Julian; Japanese, Minguo, Korean,
  Coptic, Ethiopian) → the same day in all of them, in English and in each one's own script, with notes (sunset, Saudi Arabia's Umm al-Qura, the
  year's facts); day counts (JDN, MJD, ISO week); the month as a wall calendar with a second calendar under each day (keys: arrows, Page Up / Down,
  Home / End), days of note; the year and the other calendars' new years; the same date every year; Copy, Copy all, Share, a link to the date. The
  browser's own calendars (Intl, ICU) turned around by a binary search — and the official tables where ICU was measured wrong: the Hong Kong
  Observatory's Chinese months 1901 – 2100 (ICU a day off in 15 years: Chinese New Year 2027 on the 7th, the HKO's 6th), KASI's Korean 1901 – 2049
  (ICU wrong in 2017), Saudi Arabia's Umm al-Qura 1343 – 1500 AH (ICU wrong in 211 months of 1451 – 1500). Hebrew in Hebrew letters written by the tab
  (Chromium's reduced ICU data writes "57870330 12:00 PM"). Size **674.6 MB** (+46 KB). 226 tabs (156 PC + mobile, 67 PC only, 3 mobile only). Unit
  `calendars` 76 (references from Python's convertdate, hijridate, pyluach, lunardate, sxtwl, korean_lunar_calendar, jdatetime and .NET's calendars:
  `scripts/make-calendar-reference.py`, `scripts/calendar-net`); e2e `calendars` 55; sweeps: shell, every-tab, lazy, no-external, touch-targets, a11y,
  scroll-focus, engine-download, os, other-device, applist, junk-files, dates.
- **Group 6 is done** (111 Trip Settle-Up, 30 Aadhaar & e-Invoice QR, 31 DIGIPIN & Plus Codes, 34 Calendar Converter).
- **Next:** group 7 — **102 Folder Space Map**, 112 Backup Checker, 20 Duplicate Photo Finder, 63 Photo Organizer (the order and sizes the owner agreed on
  28 Nov 2026). The PDF → EPUB long tail (to-do #42) stays for later at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 10 Dec 2026 — DIGIPIN & Plus Codes (#31) BUILT
- **Built:** `digipin` (Codes & Files; CLAUDE.md §3 "DIGIPIN & Plus Codes"; docs/WASM-AUDIT.md 231; docs/BUGHUNT.md "DIGIPIN & Plus Codes"): a
  DIGIPIN, a Plus Code (whole, or short beside a town), coordinates (decimals, degrees-minutes-seconds) or a map link (Google Maps, OpenStreetMap, Apple
  Maps, geo:, plus.codes, Bing, Waze) in → the DIGIPIN, the Plus Code and its short form beside a town, the coordinates, links that open it in the map
  apps, a QR code (a map link, a geo: link, the Plus Code or the DIGIPIN), Copy / Copy all / Share / a link to the place, how the DIGIPIN narrows it
  down; **Use my location** (a short code made whole from it, how far each place is from you); several lines at once → a table, CSV, Copy as a table.
  The engine in geo.wasm (53 KB, was 36): India Post's DIGIPIN ported to C (`wasm/geo/codes.c`) and Google's Open Location Code in C (`wasm/geo/olc/`,
  our exact floor in place of its `floorl`; two of its faults worked around). The towns for short codes: GeoNames via geonamescache 3.0.2 (CC BY 4.0,
  said in the tab), India's places of 1,000 people and the world's of 50,000 — 18,244 in `src/lib/plusplaces.json` (0.61 MB, fetched with the first
  short code). Size **674.6 MB** (+0.65 MB). 225 tabs (155 PC + mobile, 67 PC only, 3 mobile only). Unit `digipin` 55 (Google's test files, Google's
  Python, India Post's JavaScript on 38,009 points), `geo` 69; e2e `digipin` 52, `coords` 34; sweeps: shell, every-tab, lazy, no-external,
  touch-targets, a11y, scroll-focus, engine-download, os, other-device, applist, junk-files, tosvg.
- **Next:** group 6 goes on — **34 Calendar Converter** (Gregorian ⇄ Indian National (Saka), Hijri, Hebrew, Persian, Chinese, Buddhist; the browser's
  Intl + our glue); then group 7 (102 Folder Space Map, 112 Backup Checker, 20 Duplicate Photo Finder, 63 Photo Organizer). The PDF → EPUB long tail
  (to-do #42) stays for later at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — Aadhaar & e-Invoice QR Verifier (#30) BUILT
- **Built:** `idqr` (CLAUDE.md §3 "Aadhaar & e-Invoice QR Verifier"; docs/WASM-AUDIT.md 230; docs/BUGHUNT.md "Aadhaar & e-Invoice QR Verifier"): the
  Aadhaar Secure QR of every layout (the first, version 2 with or without the mobile / e-mail hashes, versions 3 – 5) — its fields, the photo (JPEG 2000
  drawn by MuPDF), UIDAI's RSA signature checked by WebCrypto with UIDAI's keys of 2017, 2021 and 2024 (bundled, `src/lib/idqr-keys.json` from
  `scripts/data/idqr/`), a typed mobile number or e-mail against its hashes —, the older XML QR ("not signed"), a GST e-invoice's signed QR (its fields,
  GSTINs checked; its signature against a certificate the reader adds); codes from a picture, the camera, Paste image, an e-Aadhaar PDF (password asked)
  or pasted text; a PDF's signing certificates read (devcore-x509 now gives each key's SubjectPublicKeyInfo). **Not reachable from here:** UIDAI's
  2026 certificate (uidai.gov.in) — pinned by its fingerprint; a copy the reader adds (or one in an e-Aadhaar's signature) is used when it matches —
  and the e-invoice portals' keys (added by the reader). **To bundle the 2026 key:** `scripts/data/idqr/README.md`. Fixed for the site: three tabs'
  preview canvases (labels, emergency, paper) were nameless until first drawn. Size 33 KB → **673.9 MB**. 224 tabs (154 PC + mobile, 67 PC only,
  3 mobile only). Unit `idqr` 124, e2e `idqr` 51; sweeps: shell, every-tab, lazy, no-external, touch-targets, a11y, scroll-focus, engine-download, os,
  other-device, applist, junk-files, camera, x509; labels, emergency, paper.
- **Next:** group 6 goes on — **31 DIGIPIN & Plus Codes** · 34 Calendar Converter; then 7 (102, 112, 20, 63). The PDF → EPUB long tail (to-do #42)
  stays for later at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — Trip Settle-Up (#111) BUILT — group 6 begun
- **Built:** `trip` (CLAUDE.md §3 "Trip Settle-Up"; docs/WASM-AUDIT.md 229; docs/BUGHUNT.md "Trip Settle-Up"): people with UPI IDs, expenses shared
  by everyone, some of them, shares, percentages or exact amounts (a refund below zero) → each one's share in whole paise (mathcore's new
  `m_trip_split`: exact fractions in __int128, cumulative largest-remainder rounding) and the fewest payments (`m_settle`: a search over every subset
  for up to 20 with a balance), each payment with the payee's UPI code (zxing via the QR tab's `upi()`), Copy / Share the settle-up, Save / Load
  details as a file, New trip and Bring back. **Fixed for the whole site:** the green and red toasts were unreadable in the dark theme (white on light
  green 1.74 : 1) — `--on-ok` / `--on-err`; the accessibility sweep now checks each kind of toast in both themes. "Splitwise" / "settle up" find this
  tab. Size 27 KB → **673.9 MB**. 223 tabs (153 PC + mobile, 67 PC only, 3 mobile only). Unit `trip` 38, e2e `trip` 65; sweeps on the build: shell,
  every-tab, lazy, no-external, touch-targets, a11y (+ the toasts), scroll-focus, engine-download, os, other-device, applist, junk-files.
- **Next:** group 6 goes on — **30 Aadhaar & e-Invoice QR Verifier** · 31 DIGIPIN & Plus Codes · 34 Calendar Converter; then 7 (102, 112, 20, 63).
  The PDF → EPUB long tail (to-do #42) stays for later at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — PDF Library Search (#91) BUILT — group 5 done; next: group 6

- **Built:** `library` (CLAUDE.md §3 "PDF Library Search"; docs/WASM-AUDIT.md 228; docs/BUGHUNT.md "PDF Library Search"): files or a folder read by
  MuPDF in a worker into SQLite's FTS5 (on the site), searched as it is typed; each file's best pages with a snippet and a small picture with the
  words marked; the page large with zoom (100 – 400 %), Previous / Next result, a PDF opened at its page, a book handed to the EPUB Reader in a new
  browser tab (BroadcastChannel — `offer` / `claim` in `src/lib/handoff.ts`, `#/ebook?take=…`). After the screenshots: the line under the files says
  what is read and what is not, the picker shrinks once there are files, Enter brings the results into view, the viewer zooms and keeps the keys after
  a button. Size 0.28 MB → **673.8 MB**. 222 tabs (152 PC + mobile, 67 PC only, 3 mobile only). Unit `library` 102, e2e `library` 82; ebook 59 and
  finder 77 again (both changed). Sweeps on the build: shell, every-tab, lazy, no-external, touch-targets, a11y, scroll-focus,
  engine-download, os, other-device, applist, junk-files — 1,320 / 1,320.
- **Next:** group 6 — **111 Trip Settle-Up** · 30 Aadhaar & e-Invoice QR Verifier · 31 DIGIPIN & Plus Codes · 34 Calendar Converter; then 7 (102, 112,
  20, 63). The PDF → EPUB long tail (to-do #42) stays for later at the owner's word ("we'll come back to the PDF to EPUB thing later").

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — in progress: 91 PDF Library Search (the engine pushed)

- **Pushed with this line (in progress — no tab yet):** `src/lib/library.ts` (what a typed search means to FTS5: words all needed or any,
  "phrases", -words left out, word*, the last word a beginning while typing, every term quoted as typed so FTS5 cuts it with its own tokenizer;
  words broken at a line's end made whole with their parts kept in a second column — a name before a capital and a compound the document writes
  inside a line keep their hyphen; the page's words from MuPDF's characters and the boxes to mark where FTS5's highlight() marked them, a broken word
  whole or as its parts; files ordered by their three best pages) and `src/lib/libindex.ts` (MuPDF opens PDFs — a password asked for, page labels,
  bookmarks —, e-books laid out on pages of 520 × 720 px, and Word, Excel and PowerPoint files, which MuPDF reads; their title and author from
  docProps/core.xml; refusals in words; the index: SQLite's official build, FTS5 `porter unicode61 remove_diacritics 2`, bm25 with the parts' column
  at 0.4, a names table for file names, titles and authors). **Engine choice** (STANDING RULE #1): SQLite's official WebAssembly build with FTS5 (on
  the site for the SQLite Playground) — an existing, famous module — rather than an index of our own in textcore (the owner's row named textcore /
  textkit); measured: 2,617 pages of 119 arXiv papers indexed in 0.8 s after MuPDF's 11 s of reading (4.2 ms a page), 14.8 MB for 8.1 MB of text,
  a common word over all of them in 46 ms, 40 snippets in 16 ms. Fixtures `tests/fixtures/library/` by `python3 scripts/make-library-fixtures.py`
  (words broken by hand at known places, page labels i, ii, 1, 2, a password, a scan, a damaged file, a PowerPoint and a Word file). Unit `library`
  101 — every word poppler reads (`pdftotext -raw`) on a page of four PDFs found on that page, every word of four e-books found in it, the marks
  where MuPDF's own search finds the words. **The Screenshot Finder's folder walking moved to `src/lib/folderwalk.ts`** (shared): finder e2e 77/77.
- **The emergency card's sweeps:** junk-files passed too — 1,581 / 1,581 in all 16 suites.
- **Next:** the worker (`src/workers/library.worker.ts`: MuPDF + SQLite, files read in turn with Stop / Go on, passwords, draws pages with the words
  marked) and the tab `library` (folder / files, search as you type, results with snippets and small previews, a viewer; a book opened in the EPUB
  Reader in a new browser tab so the index stays), e2e, sweeps, docs; then 6 (111, 30, 31, 34) and 7 (102, 112, 20, 63).

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — Family Emergency Card (#90) BUILT; next: 91 PDF Library Search

- **Pushed with this line:** the tab `emergency` (Documents, PC + mobile; `src/tools/emergency.ts` + `.css` on `src/lib/ice.ts`, pushed before it) —
  CLAUDE.md §3 "Family Emergency Card": each of the family's details (blood group with the Bombay group said in words, allergies, conditions, medicines,
  notes, weight, organ donor, languages, three contacts, doctor, insurance, address); a fold-over wallet card the size of a bank card (front: the band,
  name, blood-group badge, allergies in red, the first contact to call; back: every contact, doctor, insurance, notes, address, and a QR code of every
  detail), four a page on A4 or US Letter, copies; stickers on the label tab's sheets (no address; the name off leaves it out of the code too); a
  lock-screen picture at the phone's own pixels; Save details / Load details as a JSON file (nothing kept in the browser); people removed and brought
  back. The example card's code is a dashed square (no code of made-up details; zint comes with the first details). **QR codes beyond ASCII in UTF-8
  (ECI 26)** — the Label & Sticker Sheets tab had the same fault, mended with it. Unit `emergency` 68, `labels` 131 (with the UTF-8 codes), e2e
  `emergency` 71 (the preview against MuPDF's drawing of the saved cards, every code read back by zbar, the lock screen's PNG, the details file, the
  phone, axe in both themes). **Found and fixed** (docs/BUGHUNT.md): the codes' encoding, a phone number broken over two lines, the name in a nameless
  sticker's code, the cards tiny in the preview, "For" not following typed names, an always-false "nothing typed" test. Size: **673.6 MB** (+39 KB);
  docs/TOOLS.md **221 tabs**; potentials #90 built; docs/WASM-AUDIT.md 227.
- **The sweeps on this build:** shell 72, every-tab 7, lazy 1,083, no-external 45, touch-targets 4, a11y 6, scroll-focus 10, engine-download 8, os 17,
  other-device 36, applist 20, camera 59, labels 54, paper 83, emergency 71 passed; junk-files was still running at this push (its result in the next).
- **The disk allowance filled up during the sweeps** (130 MB left: the test browser crashed at start). Freed 1.7 GB of my own old scratch builds and
  measurement outputs (dist-labels, dist-ss, gifm, ocr3out/4out, rcpng, rceval-out*.json) — the PDF regression corpus (`scratchpad/mc`, `dl4`) kept.
- **Next:** group 5's last — **91 PDF Library Search**; then 6 (111, 30, 31, 34) and 7 (102, 112, 20, 63). The PDF → EPUB long tail (to-do #42) stays
  open beside them (owner, 5 Dec 2026: "we'll come back to the PDF to EPUB thing later").

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — Label & Sticker Sheets (#18) BUILT; next: 90 Family Emergency Card

- **Pushed with this line:** the tab `labels` (Documents, PC + mobile; `src/tools/labels.ts` + `.css`, `src/lib/labels.ts`, the sheets
  `src/lib/labelsheets.json` by `scripts/make-label-sheets.py`) — CLAUDE.md §3 "Label & Sticker Sheets": 31 of Avery's layouts (18 A4 — L7160 … L7656,
  round L7780, square L7120's size; 13 US Letter — 5160 … 5195, 22806, 22807, 22805's and 5294's sizes) with the codes of the same layout, or a sheet of
  one's own (mm or inches); a list (blocks or lines), one label repeated, numbered labels (ASSET-0001 …) or a spreadsheet's rows through a template
  (`{Name}`, column buttons; sheet.wasm's reader); a QR code, Data Matrix, Code 128, EAN-13, UPC-A, EAN-8, Code 39 or ITF from zint, drawn as vectors,
  beside the text, above it or alone; Noto Sans fitted label by label; start at label n (or a click on the preview), copies, outlines for a test print,
  a nudge for a printer that prints off; the preview is the PDF (both drawn from one page list). **Printable Paper's page writer moved to
  `src/lib/vecpage.ts`** (shared; Printable Paper's suites pass unchanged) and its Noto Sans loading to `src/lib/notofont.ts`. Unit `labels` 131
  (every sheet, fitText on 600 random texts, zint's rectangles against its module matrix, PDFs read back by MuPDF and pdfplumber, a sheet of 21 QR
  codes read by zbar label by label — `tests/lib/labelcodes.mjs` — and by zxing-cpp), e2e `labels` 54 (the preview against MuPDF's drawing of the
  saved page; the codes read back by zbar; a CSV's rows; the phone; axe in both themes). **Found and fixed** (docs/BUGHUNT.md): a line beside a QR
  code wrapped at the largest size, the preview's outlines solid where the PDF dashes them, notes run together, two fields of one name, an A4 sheet of
  one's own in inches in an American browser. Size: **673.5 MB** (+42 KB); docs/TOOLS.md **220 tabs**; potentials #18 (and #97) built.
- **The sweeps on this build:** applist, no-external, labels, other-device, scroll-focus, paper, shell, lazy (1,079), touch-targets, camera (59),
  a11y and junk-files passed; every-tab and engine-download lost their page to a crash of the headless shell (a CHECK in its video compositor, both
  at one moment — the kernel's log: `trap int3` in its Compositor and VideoFrameCompositor threads), os.e2e could not fetch two tabs' modules in the
  same moment; the harness ran the three again alone and they passed (every-tab 7, engine-download 8, os 17): **1,506 of 1,506 checks in 15 suites**.
- **Next:** group 5 — **90 Family Emergency Card** · 91 PDF Library Search; then 6 (111, 30, 31, 34) and 7 (102, 112, 20, 63). The PDF → EPUB
  long tail (to-do #42) stays open beside them (owner, 5 Dec 2026: "we'll come back to the PDF to EPUB thing later").

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — Printable Paper (#97) BUILT; next: 18 Label & Sticker Sheet Maker

- **Pushed with this line:** the tab `paper` (Documents, PC + mobile; `src/tools/paper.ts` + `.css`) on the page builder pushed before it
  (`src/lib/paper.ts`, `src/lib/strokefonts.json`, `src/lib/notowidths.json`) — CLAUDE.md §3 "Printable Paper": graph, dot grid, lined (margin, Cornell),
  isometric (lines or dots, upright or across), hexagons, music staves (grand staff, tablature), handwriting guides (three, four lines, the Indian
  four-line copybook), calligraphy hands (nib ladders, slant lines), letter tracing (A – Z, a – z, 0 – 9, own words; print or cursive — the Hershey
  fonts' single strokes; dots, dashes or grey copies), planners (day, week with ISO week, month, to-do); A4 … Half Letter, upright or across, margins, a
  binding margin (one-sided or two-sided), punch marks (ISO 2 / 4, US 3), colour, weight, pages, name and date or a title, page numbers, a 100 mm check
  line; the preview on a canvas (whole page, or close up at 4 px a mm), Save PDF by MuPDF (pages drawn alike share one content stream, PrintScaling
  None, Noto Sans subset). Phones: the preview under the kinds, Save PDF in the bar at the foot; PCs: the preview beside the options. US Letter at first
  for an American browser, else A4. Unit `paper` 60 (pdfplumber, Python's calendar, hersheytext's SVG, Tesseract), e2e `paper` 83 (the preview held to
  MuPDF's drawing of each kind's saved page in 2-mm squares — a drawing moved by 1 mm is seen; the options in the files; planners' text; tracing's
  notes; keys; locales; phone; axe in both themes); the sweeps on the build: 1,358 of 1,359 — every-tab ran past its 30 minutes under the load of the others; engine-download passed run again alone (every-tab passed alone in the next entry's sweeps). **Found and fixed** (docs/BUGHUNT.md): the page wider than a phone
  (a grid column grew to the preview), a sheet of no pages (words not typed yet) threw while drawing, the copybook's sets too close, a row with no copy to
  trace, the tracing footer over the last row, the preview far below the options on a phone. Size: **673.5 MB** (+0.11 MB); docs/TOOLS.md 219 tabs;
  potentials #97 built. The owner asked how Claude Code's new Projects (beta) differs from working this way — answered in chat (one coordinator with
  parallel threads on branches and pull requests, project memory beside the repo's files; the current way kept).
- **Next:** group 5 — **18 Label & Sticker Sheet Maker** · 90 Family Emergency Card · 91 PDF Library Search; then 6 (111, 30, 31, 34) and 7 (102,
  112, 20, 63). The PDF → EPUB long tail (to-do #42) stays open beside them (owner, 5 Dec 2026: "we'll come back to the PDF to EPUB thing later").
  The directory `/earshot` at the filesystem root (from Subtitle Sync's build) was told to the owner: its removal was refused by the session's safety
  check; the owner can delete it.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — PDF / EPUB Creator (#72) BUILT; next: 97 Printable Paper

- **Pushed with this line:** the tab `creator` (Documents, **PC only**; `src/tools/creator.ts` + `.css`) on the engine pushed before it (af545a8:
  `src/lib/richtext.ts`, `src/lib/docmake.ts`, `src/lib/fontfix.ts`) — CLAUDE.md §3 "PDF / EPUB Creator": the browser's own editing (paragraphs as
  divs) with a toolbar (styles, marks, lists, links, alignment, a table with its bar, page breaks, clear, undo / redo; WAI-ARIA's roving toolbar);
  pastes from Word, Google Docs, LibreOffice and web pages cleaned (pictures in them as data kept, others said); pictures chosen, dropped, pasted or from
  the webcam (JPEG / PNG / GIF byte for byte, others remade); another PDF's pages chosen (typed order), as its own pages or as pictures (a protected one
  opened with its password, kept without it); Save as PDF (MuPDF, Literata or Noto Sans, A4 / Letter, margins, size, page numbers on the text's pages,
  links, bookmarks) and Save as EPUB (chapters at Heading 1 and page breaks, cover; Read it here); drafts as one .html (Open… also takes web pages,
  Markdown, text); asks before closing with changes not saved. Unit `creator` 54, e2e `creator` 80 (+ the camera sweep's entry: two Snaps, two
  pictures); the sweeps on the build (1,464 checks in 15 suites — lazy, camera, every-tab, a11y, junk-files, os, no-external, engine-download,
  other-device, shell, applist, scroll-focus, touch-targets). **Found and fixed** (docs/BUGHUNT.md): Literata's ligatures read □ in the PDF; MuPDF's 2-em page margin; nested
  bullets the fonts lack; bold italic; an optional callback's counter; Chrome's `<p><ul>` (paragraphs are divs); blocks landing in a list's last item;
  a stale caret for Tab; Tab out of a table; the PDF panel's picker; the panel under the sticky toolbar and a 4.3 : 1 hint; lone no-break spaces; the
  word count. Size: **673.4 MB** (+0.71 MB — Noto Sans bold italic 0.64 MB); docs/TOOLS.md 218 tabs; potentials #72 built.
- **In progress: 97 Printable Paper** (nothing of it in the site yet). Pushed: `scripts/make-stroke-fonts.mjs` → `src/lib/strokefonts.json`
  (Hershey Sans 1-stroke and Hershey Script 1-stroke from the npm package hersheytext 2.0.0 — `npm pack` into node_modules/.cache, sha512 pinned;
  187 glyphs each, cap / x-height / ascender / descender measured; the tracing sheets' letters) and `scripts/make-noto-widths.py` →
  `src/lib/notowidths.json` (Noto Sans's WinAnsi widths, equal to MuPDF's /Widths for every code the tab writes). Checked: MuPDF draws
  round-capped zero-length lines as dots and [0 g] dashes as dotted lines. **Pushed next:** `src/lib/paper.ts` (every kind below, drawn and looked at
  page by page; `tests/unit/paper.test.mjs` builds each and opens its PDF — `PAPER_DUMP=<dir>` writes pictures of them). The owner, 5 Dec 2026:
  "we'll come back to the PDF to EPUB thing later. Continue building out the other stuff". **Then:** the suite's real checks — `src/lib/paper.ts` (no DOM) — every kind as primitives
  in mm (graph 1 / 2 / 5 mm with heavier lines, dot grid, lined and Cornell, isometric lines or dots, hexagonal, music staves / grand staff /
  tablature, handwriting 3-line / 4-line / Indian four-line copybook, calligraphy hands with nib ladders and slant lines, letter tracing A–Z,
  a–z, 0–9, cursive, own words, planners day / week / month / to-do) and a content-stream writer; sizes A4, A5, Letter (+ A3, B5, Legal, Half
  Letter), binder margin, punch marks, a 100 mm check line; then the tab (canvas preview from the same primitives, Save PDF by MuPDF), unit
  suite (pdfplumber for the lines, Python's calendar for the planners, OCR of the model letters), e2e suite.
- **Next:** group 5 — **97 Printable Paper** · 18 Label & Sticker Sheet Maker · 90 Family Emergency Card · 91 PDF Library Search; then 6 (111, 30, 31,
  34) and 7 (102, 112, 20, 63). The PDF → EPUB long tail (to-do #42) stays open beside them. **Tell the owner** (still to be said): the directory
  `/earshot` at the filesystem root (from Subtitle Sync's build) — its removal was refused by the session's safety check; the owner can delete it.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — GIF Maker (#6) BUILT — group 4 done; next: group 5 (#72 PDF / EPUB Creator)

- **Pushed with this line:** the tab `gif` (Media, PC + mobile; `src/tools/gif.ts` + `.css`, the plan `src/lib/gifplan.ts`, the encoder
  `src/workers/gif.worker.ts` on gifski-wasm 2.2.0) — CLAUDE.md §3 "GIF Maker": a video's span (typed or from the player; 0.25 – 4 ×; forward, backward,
  boomerang) read by mediabunny + WebCodecs at the GIF's size, the shape cut from the middle, or photos (camera too; ordered, moved, removed; each 0.2 –
  5 s, fades, whole on white or black bars or filling) → gifski: size 240 – 1,080 px, five shapes, 5 – 50 frames a second, quality, loop forever or once;
  each frame's delay in whole centiseconds keeping time; repeated pictures merged; what a device can hold said (gifski holds 6.5 × the frames: 160 MB of
  frames on a computer, 64 MB on a phone); Stop ends gifski's worker. **gifski over FFmpeg's palette** (docs/WASM-AUDIT.md 223): on the same frames
  3.5 – 7 dB better (PSNR) than the FFmpeg tab's recipe at about the same size, and better than FFmpeg's best at 2.5 – 5 × less. Unit `gifplan` 22 (gifski
  as the worker calls it, its GIFs read back by FFmpeg), e2e `gif` 75 (every GIF read back: each frame the video's frame of its moment by its number,
  delays, crops against FFmpeg's, the phone's video upright, photos' order, bars, fades, EXIF, Stop, the phone and its share sheet), fixtures
  `python3 scripts/make-gif-fixtures.py`; the camera sweep has its photos' camera; the sweeps on the build (1,380 checks in 14 suites; engine-download's Resume Builder
  check failed once under the load of the batch and passed alone). **Found and fixed:** a primary button's hover
  colour gave white text 4.47 : 1 on every tab (WCAG asks 4.5) — `--accent-2` #5f60ef now (4.77), held by the token test in both themes; a moment
  worked out as 0.19999999 s gave the frame before (read 0.1 ms after it now); a photo removed or a video chosen while a GIF was made pulled
  its picture from under it (each GIF made of what was there when Make was pressed); gifski merges identical frames (merged before it, the frames counted as the
  GIF has them); gifski-wasm writes no loop count but forever (Loop forever / Play once only) — docs/BUGHUNT.md. Size: **672.6 MB** (+0.31 MB); docs/TOOLS.md
  217 tabs; potentials #6 built, **group 4 built**.
- **Next:** group 5 — **72 PDF / EPUB Creator** · 97 Printable Paper · 18 Label & Sticker Sheet Maker · 90 Family Emergency Card · 91 PDF Library
  Search (≈ 0 – 0.3 MB; the size check was given with the order the owner agreed); then 6 (111, 30, 31, 34) and 7 (102, 112, 20, 63). The PDF → EPUB
  long tail (to-do #42) stays open beside them. **Tell the owner:** a directory `/earshot` (a crate download and its unpacked folder) was made at the
  filesystem root by a mistaken command while building Subtitle Sync; its removal was refused by the session's safety check — the owner can delete it.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — Subtitle Sync (#64) BUILT; next: GIF Maker (#6)

- **Pushed with this line:** the tab `subsync` (Media, PC + mobile) — CLAUDE.md §3 "Subtitle Sync", §5.1x (the engine `wasm/subsync` → subsync.wasm,
  0.63 MB: the five subtitle formats read and their times written back in place, chardetng for legacy encodings, ffsubsync 0.5.1's alignment ported
  and held to ffsubsync's own aligners, Earshot 2.0 as the voice detector, a streaming resampler); its worker reads a video's sound a piece at a time
  (mediabunny + WebCodecs; the page decodes it whole where a browser cannot, `#/subsync?decode=whole`); by the video's speech / by other subtitles / by
  hand (shift, two lines, frame rate); fine-tune; a timeline; the lines before and after; a preview with the track; Download in the same format and
  encoding, named after the video. **Earshot over RNNoise** (the owner's row named RNNoise, which is on the site) — measured: 88.5 against 79.2 % of the
  speech heard, the advert's music taken for speech 61 against 78 %, 11 – 14 × faster, the cut episode split right (docs/WASM-AUDIT.md 222). Unit
  `subsync` 164, e2e `subsync` 75 (every saved file read back: lines within 20 ms of where they belong; the advert's 19 s found, lines within 70 ms;
  exact against subtitles in time; every format moved with nothing but its times changed); the sweeps (lazy, every-tab, no-external, shell, a11y,
  touch-targets, camera, other-device, scroll-focus, junk-files, engine-download, os, applist) on the build. Found and fixed while testing
  (docs/BUGHUNT.md): Stop did nothing on a WAV (the worker never let the message in), "By hand" ran an alignment against missing subtitles, "moved not
  moved", a stale shift box, the moved times invisible, the phone's table cut off, the table out of keyboard reach. Size: **672.3 MB** (+1.05 MB with
  the worker's own copy of mediabunny); docs/TOOLS.md 216 tabs; potentials #64 marked built.
- **Next:** **#6 GIF Maker** (≈ 0.7 MB — gifski; the size check is in potentials.md's row), then groups 5 – 7 (5: 72, 97, 18, 90, 91; 6: 111, 30, 31,
  34; 7: 102, 112, 20, 63). The PDF → EPUB long tail (to-do #42) stays open beside them.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 5 Dec 2026 — Lecture Video → Slides (#85) BUILT; next: Subtitle Sync (#64)

- **Pushed with this line:** the tab `lecture` (Media, **PC only**; `src/tools/lecture.ts` + `.css`, `src/lib/slides.ts`, imgproc's `p_slide_*` and
  `p_trim_dark` in `wasm/imgproc/video.c` — pushed before with the finder) — CLAUDE.md §3 "Lecture Video → Slides": a video → its frames twice a second
  at 512 px (once a second beyond an hour; 4 hours at most) by mediabunny + WebCodecs → each frame's cells (brightness, detail) → a camera's stretches,
  the speaker's picture, black bars and a speaker's band left out → the slides where the rest changes (transitions, slow writing, blank screens; a
  build-up kept at its last step, a slide shown again kept once — both switches) → each slide's best frame (no pointer over it) at full size, cut to
  the slides → its text by the OCR's reading path (one block and a page, the better kept; the speaker painted out) → **Save PDF** (a page a slide, 960 pt
  wide, an invisible text layer, a bookmark a slide), **Save text (.txt)**, **Save pictures (.zip)**; a card a slide (its times play the video, Keep,
  its text, Save picture); the choices found again without looking at the video again; Stop. **Found and fixed on the way:** a cell's detail measured
  across its edges; the camera cutting away taken for a speaker; a talking head called dark; a one-word title on a dark band not read; LF inside the
  .txt's CRLF; the times' names (WCAG 2.5.3). Unit `slides` 92, e2e `lecture` 112 (+ the sweeps: lazy, every-tab, no-external, shell, a11y,
  touch-targets, camera, other-device, scroll-focus, junk-files, engine-download, os). Docs: CLAUDE.md §2 / §3 / §3a / §6, TOOLS.md (215 tabs: 146 PC
  + mobile, 66 PC only, 3 mobile only), WASM-AUDIT 221, BUGHUNT, potentials (#85 struck), fixtures README. The size: **671.3 MB** (25 KB more).
- **Next (the agreed order):** group 4 goes on — 64 Subtitle Sync · 6 GIF Maker (≈ 0.7 MB — gifski). Then groups 5 – 7. The PDF → EPUB long tail stays
  open at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — Video Face Blur (#17) BUILT; next: Lecture Video → Slides (#85)

- **Pushed with this line:** the tab `faceblur` (Media, PC + mobile; `src/tools/faceblur.ts` + `.css`, `src/lib/facetrack.ts`, imgproc's `p_face_cover`
  in `wasm/imgproc/video.c`) — CLAUDE.md §3 "Video Face Blur": a video → its frames at 960 px, about 15 a second (mediabunny + WebCodecs, upright) →
  BlazeFace on each frame, its quarters, finer tiles once a second and a window round each small face → the faces followed into tracks (overlap, or
  where a face was going); found surely → covered, else "maybe" (folded, off) → each face's oval carried between sightings and 0.3 s either side (0.6 s
  at the frame's edge), grown while carried → **Blur / Pixelate / Black**, the faces switched on and off (a list with pictures, or a tap in the preview)
  → the video made again by mediabunny's Conversion (H.264 by WebCodecs, upright, the sound copied or made AAC) → Download, or the phone's share
  sheet. **Found and fixed on the way:** things that look like faces (blocks, a visor, a patch) taken for faces; a face leaving the frame uncovered for
  0.2 s; a carried cover thrown by one jittery box; the counts and times of the list; the test videos untagged (1.5 levels of green). Fixtures
  `tests/fixtures/faceblur/` (`python3 scripts/make-faceblur-videos.py`; frame numbers, face boxes and people's boxes in truth.json). Unit
  `facetrack` 46, `imgproc` 126 (+10: the covers), e2e `faceblur` 63 (read back frame by frame by the native FFmpeg: every face's oval covered in every
  frame, the still scene keeping its detail, every frame there in order, the sound kept). Docs: CLAUDE.md §2 / §3 / §3a, TOOLS.md (214 tabs),
  WASM-AUDIT 220, BUGHUNT, potentials (#17 struck), fixtures README. The size: **671.2 MB** (20 KB more).
- **Next (the agreed order):** group 4 goes on — 85 Lecture Video → Slides (PC) · 64 Subtitle Sync · 6 GIF Maker (≈ 0.7 MB — gifski). Then groups
  5 – 7. The PDF → EPUB long tail stays open at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — Best Shot from a Video (#99) BUILT; next: Video Face Blur (#17)

- **Pushed with this line:** the tab `bestshot` (Media, PC + mobile; `src/tools/bestshot.ts` + `.css`, `src/lib/bestshot.ts`, `src/lib/vframes.ts`,
  imgproc's `p_sharpness` in `wasm/imgproc/video.c`, MediaPipe's `faceExpressions()` in `src/lib/mediapipe.ts`) — CLAUDE.md §3 "Best Shot from a
  Video": a video → moments of a quarter of a second (each window's sharpest frame, read by mediabunny + WebCodecs at 960 px, upright) → each
  moment's faces (Face Landmarker on the frame and its four quarters: eyes shut, smiles, each face's sharpness at one scale) → **flawless moments
  first** (every face there, eyes open, not soft; "Smiles too": the smiling ones first), the rest after → 3 – 12 picks 0.6 s apart → cards, a bar
  chart and slider through every moment, Save photo / Save this moment / Save all (.zip), the phone's share sheet. Every photo is the frame of its
  moment decoded again at the video's full size, upright, MozJPEG 92, `<video>-0m02.4s.jpg`. **Found and fixed on the way:** picks exactly the gap
  apart (3.3 − 2.7 = 0.5999…) were refused; "0:60.0" in times and file names; a shut-eyed smiling moment above open-eyed ones; "Soft" by rank;
  the test videos' faces blurred where painted. Fixtures `tests/fixtures/bestshot/` (`python3 scripts/make-bestshot-videos.py`; every frame
  numbered at its bottom right — the suite reads each saved photo's number back). Unit `bestshot` 81, `imgproc` 116 (+9: the sharpness, held to
  its definition), e2e `bestshot` 54 (the saved photos within 3 of 255 of the native FFmpeg's decoding of their frames). Docs: CLAUDE.md §2 / §3 /
  §3a, TOOLS.md (213 tabs), WASM-AUDIT 219, BUGHUNT, potentials (#99 struck). The size: **671.2 MB** (17 KB more). The sweeps for it pass (1,295
  checks: lazy, camera, every-tab, no-external, a11y, touch-targets, scroll-focus, junk-files, engine-download, other-device, shell). **no-external's
  attribution mended:** a shard failed under load (passed alone) — the route's label changes before the page navigates, so a request the NASA tab made
  while still open was counted against the next route; the previous route's own hosts are allowed for 3 s after a switch now.
- **Next (the agreed order):** group 4 goes on — 17 Video Face Blur · 85 Lecture Video → Slides · 64 Subtitle Sync · 6 GIF Maker (≈ 0.7 MB —
  gifski). `src/lib/vframes.ts` (open a video, read its frames upright at a size, one frame at full size) is there for them. Then groups 5 – 7.
  The PDF → EPUB long tail stays open at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — the Social Media Sizer (#92) BUILT: group 3 is done; next: group 4

- **Pushed with this line:** the tab `socialsizer` (Images, PC + mobile; `src/tools/socialsizer.ts` + `.css`, `src/lib/socialsizes.ts`) — CLAUDE.md
  §3 "Social Media Sizer": one photo (or the camera, or pasted) → 18 sizes of six platforms (WhatsApp, Instagram — posts, story, a carousel's 2 – 10
  slides, a profile grid's 1 – 3 rows of tiles —, YouTube, LinkedIn, X, Facebook), each crop on the faces (BlazeFace via `detectFaces`), a profile
  photo head and shoulders, else on the busiest part (`p_busy_window`); a card a size with the platform's circle, safe zones, joints and the grid's
  posting order; Adjust (drag, keys, + / −, slider, Back on the faces); saved at the exact pixels (Squoosh's resize, MozJPEG; YouTube under 2 MB) — a
  PC: one file or a .zip, Save all with a folder a platform; a phone: the share sheet ten at a time, a tap of its own where the browser asks.
  **Found and fixed on the way:** the faces' framing cut a top face's hair in a wide header — here (`onFaces`) and in the Wallpapers' `frameOnFaces`
  (with a test there; wallpapers and nasa suites run again); photos named ".x.jpg" gave hidden files; "photo grid" now finds the Collage Maker. Unit
  `socialsizes` 47, `wallpapers` 49, e2e `socialsizer` 68; the camera sweep has it; the sweeps for it (lazy — the start page still under its 180 KB —,
  camera, every-tab, no-external, a11y, touch-targets, scroll-focus, junk-files, engine-download, other-device, shell, os). Docs: CLAUDE.md §2 / §3 /
  §3a / §6, TOOLS.md (212 tabs), WASM-AUDIT 218, BUGHUNT, potentials (#92 struck — **group 3 is done**), fixtures README.
- **Next (the agreed order):** group 4 — Frames of a video: 99 Best Shot from a Video · 17 Video Face Blur · 85 Lecture Video → Slides · 64 Subtitle
  Sync · 6 GIF Maker (≈ 0.7 MB — gifski; the groups' sizes were approved with the order). Then groups 5 – 7.
  The PDF → EPUB long tail stays open at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — Handwriting Analysis (#103) BUILT; next: the Social Media Sizer (#92)

- **Pushed with this line:** the tab `handwriting` (Text, PC + mobile; `src/tools/handwriting.ts` + `.css`) — CLAUDE.md §3 "Handwriting
  Analysis": a photo (or the camera) → the page found (an outline only with real paper edges, the writing inside and a paper's shape), its
  corners snapped onto the paper (0.5 px), its paper by its true shape (EXIF lens, else a phone's 26 mm), straightened at 8 px a mm; a scan
  (no page, the picture a paper's shape) is the whole picture; a close-up is "part of a page" (relative sizes); **which way it reads** chosen by
  reading it both ways round (`crossness` in `src/lib/handwriting.ts`), then upside down by the ascenders; "Turn a quarter" by hand stands;
  **no writing** said (`isWriting`: 4 words, writing-like, a pen's steady stroke width — a coffee photo was "3 lines"); the profile, the page
  with what was measured drawn on it, graphology's readings for fun under the plain disclaimer; Save the page, Copy the report. Unit
  `handwriting` 172 (+12: which way, no writing), e2e `handwriting` 53; the camera sweep has it. The sweeps for it pass (1,282 checks): lazy, camera,
  every-tab, no-external, a11y, touch-targets, scroll-focus, junk-files, engine-download, other-device, shell. **Watch:** the start page is
  178 KB of the lazy suite's 180 KB budget (11 files) — the next tabs' registry lines and icons will reach it; then move something out
  of the shell's chunk (the registry's descriptions, say, as the keywords were) rather than raise the budget. Docs: CLAUDE.md §2 / §3 / §3a, TOOLS.md
  (211 tabs), WASM-AUDIT 217, BUGHUNT, potentials (#103 struck).
- **Next (the agreed order):** the Social Media Sizer (#92) — the last of group 3 — after its size check (≈ 0 MB: MediaPipe's faces and the
  page's crop on the site), then groups 4 – 7 of the suggested order. The PDF → EPUB long tail stays open at the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — PDF → EPUB: the formula pictures at the text's size in Okular (pushed with this line)

- **The owner's report** (4 Dec 2026, a screenshot of arvix1 p. 3: "Why is the 1.22 and the 90 degrees and the 45 degrees and the last math
  expression so huge? … Can't you make them smaller?" — "maintain that initial instruction I told you to make inline expressions into images.
  Just make them proportionately smaller."), **his answers:** the reader is **Okular**; the fix **"a PC-reader setting"**.
- **Pushed with this line** (CLAUDE.md §3 PDF → EPUB, "For PC readers too"; docs/BUGHUNT.md, the same item): the tab's switch "For PC readers
  too (Okular)" (`pcReaders`, off at first) gives every picture sized in em HTML's `width` and `height` too — 14 px to the em (`PX_EM`), never
  more than Okular's page holds, 560 × 760 (`PC_PAGE`) — `sizeAttrs`, `imageSize` in `src/lib/pdf2epub.ts`. Okular (Qt's rich text) ignores a
  style's em and `display: block`; MuPDF (our EPUB Reader, SumatraPDF's MuPDF path) lets the attributes win over the style — hence a setting,
  not always on. Measured in real Okular 23.08 (Ubuntu's, under Xvfb: the owner's page as in his screenshot without, every formula at the
  text's size with) and Qt 6.12 (PySide6 — `tests/lib/qtlayout.py`; the unit suite uses it where `QT_PYTHON` names a Python with PySide6).
  Tests: pdf2epub 656/656 (sizeAttrs / imageSize known answers, the maths paper with and without, Qt's layout), e2e epub 74/74 (the switch, the
  sizes in the tab's EPUB); tsc; the build.
- **Deploys:** e96fe8e's (the four) was stopped by the link checker's timing check (2,050 ms on GitHub's runner against 1,500); 33a9db2's
  went through — **the site is live with the four and the Okular setting**. **Pushed with this line:** the link checker 3.6 × faster
  (brand sites made once, ClearURLs' patterns passed over by their site's name — docs/BUGHUNT.md, Scam & QR Check), every answer as
  before (links 40/40 with the 815 ClearURLs links, e2e scamcheck 42, cleanlink 35): the check now has 12 × room here.
- **Next:** the owner's word — the long tail of PDF → EPUB (2612.01564's last 6 drawings, 2612.02695's propagator arrowheads, the known
  small cases below), or the remaining apps: Handwriting Analysis (#103, paused), the Social Media Sizer (#92), groups 4 – 7.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — "Finish the four": drawings, web links, small drawings, raised citations (pushed with this line)

- **Pushed with this line** (CLAUDE.md §3 PDF → EPUB, "The four that were left — built"; docs/BUGHUNT.md, "the four"): drawings the finder
  passed over (`loose`, legend blocks, rows of like drawings, `inLine`, `marks`, `mathInk`, tables grown over drawings), the PDF's web links
  as links (`webLinks`, `hrefAt`, `joinLinks`, `unnestLinks`, the margin stamp linked whole), raised citations the PDF does not link
  (`supOn` in `linkReferences`, `fits`, `exprMarks`), and the mends of r192 (`labelColumn`; panels side by side are one figure — never
  across a gutter of the text columns: the suite's two-column page). Tests: pdf2epub 630/630 (31 new checks: the drawings block, the web
  links, citations under web links, raised citations), epub-corpus counts web links (`webLinked`, a measure that must not fall);
  pdftables, kindlepdf, audiobook, pdfcompare, xycut 295/295; tsc; the build (dist 671.1 MB).
- **r196 measured** (the pushed code, all 159 papers) against r188, r189 and r192: **nothing worse** (BUGHUNT, "r196"): arXiv drawings in no
  picture 739 → 38, web links 3,128, citations linked 9,332 → 9,391, notes 378 → 395, out of order 3,518 → 3,328; the owner's papers in both
  settings drawings 46 → 0, 463 web links, nothing lost.
- **Open — the owner's report (4 Dec 2026, after the four):** a screenshot of arvix1 p. 3 in a PC reader with the formula pictures ("1.22",
  "90°", "45°", "σ_p") shown inline at about ten times the text: "Why is … so huge? … Can't you make them smaller?" — and: "maintain that
  initial instruction I told you to make inline expressions into images. Just make them proportionately smaller." The pictures are drawn
  at 3 × 56 px to the text's em and sized by their style in em: Kindle, Kobo, phones, Calibre and MuPDF (our EPUB Reader) show them at the
  text's size; that reader ignores the style and shows the pixels. **Asked the owner which reader it was** (not answered yet). Found
  (BUGHUNT): HTML `width`/`height` beside the style would win over the style in MuPDF (formulas no longer follow the reader's text size;
  tried, measured, taken out — the code is in `$S/pdf2epub.with-size-attrs.ts`), and SumatraPDF's own EPUB engine reads neither (pixel
  size only, `HtmlFormatter::EmitImage`). For a reader like that the only fix is a picture with fewer pixels (softer on a Kindle) — offer it
  as a setting of the tab, or preview in a reader that takes the sizes. Scratch: `$S/zz/zzepubview.test.mjs` (converts pages, saves the EPUB,
  draws MuPDF's layout of it with real JPEGs).
- **Next:** the owner's answer on the reader → the size fix; then the owner's word: the long tail of PDF → EPUB (2612.01564's last 6
  drawings, 2612.02695's propagator arrowheads, the known small cases below), or the remaining apps — Handwriting Analysis (#103, paused),
  the Social Media Sizer (#92), groups 4 – 7.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — r186 and r187 mended; citations: biblatex's alphabetic labels in a column, raised numbers (pushed with this line)

- **Pushed with this line** (docs/BUGHUNT.md, the same section's last items; CLAUDE.md §3 PDF → EPUB, "What r186 found worse" and "What r187
  found worse"): r186's three worse papers mended (":=" one relation; a piece's reach; marks of marks drawn in the text setting; limits under
  argmin drawn with it; TeX's big radical drawn with its radicand — `needRules`); r187's (five arXiv papers, four of the owner's in the text
  setting) mended: a word after a formula measured from its last glyph (the reach counts for signs and brackets — 2612.02805 p. 28 "θ̂ has",
  2611.37616 p. 19, 2612.02128 pp. 46, 48 "[0, 1]^d for"), `LIMIT_OP` (limits drawn with a word only when it takes limits — an affiliation
  mark after a name is none: the owner's lattice paper p. 1), ink half an em under all of a formula's glyphs not its own (2612.03851 p. 3).
  **Citations:** biblatex's alphabetic labels set in a column of their own taken onto their entries, any capital letter and "+" in a label
  ("[Hör67]", "[Cha+23]"); raised numbers linked where the PDF links them (Nature's style). Tests: the Latin Modern paper two sentences more
  (`scripts/maths-lm.tex`, its PDF rebuilt), four new blocks in pdf2epub (an alphabetic list in a column, raised citations, an affiliation's
  marks under a title, ink 12 pt under deep glyph boxes) — each fails on the code before it. Suites: pdf2epub 598/598 (599 with the mend below), epub-corpus 10,
  audiobook 61, kindlepdf 68, xycut 50, pdftables 71; tsc; build; e2e epub 70, kindlepdf 36, pdf-tables 32, audiobook 55 (193/193).
- **r188 measured** (715ae30, all papers) against r182: **nothing worse** (drawings lost compared too — `$S/cmpjson.mjs` now has inkLost);
  arXiv sentence words in pictures 287 → 202, not described 57 → 42, misplaced 96 → 90, out of order 3618 → 3518, drawings lost 740 → 739,
  citations linked 9073 → 9332; the owner's papers lost 0 and sentence words in pictures 0 in both settings.
- **Pushed with this line (after r188):** reading r188's new links by hand found an author's mark linked to reference 1 (arXiv 2612.01491
  p. 1; the owner's lattice paper p. 1 "Zhi-Chao Gong,¹" — REVTeX's "∗" footnote sits at the head of the bibliography): a raised number
  takes only a link that stands on it (`PageLink.text`). pdf2epub 599/599 (the new check fails on 715ae30), audiobook 61, e2e epub 70/70.
- **The owner asked (4 Dec 2026) when PDF → EPUB is done.** Answered: after (1) drawings in no picture (#187 — the biggest gap against
  "leave nothing out": arvix1 4, seven 23, the thesis 16, ~740 in 44 arXiv papers), (2) the PDF's web links as links (#42j), (3) drawings
  under 36 pt, (4) raised citations the PDF does not link — about two or three rounds; the rare layout cases of arXiv papers after that
  have no clear end: fix them as the owner finds them in papers they read.
- **Next:** (1) – (4) above, in that order; known small cases: "China<sub>2</sub> Institut…" (the next line's affiliation mark read as a
  subscript), 2612.01564's 135 drawings in no picture, 2612.02005 p. 53 "using the fact that", 2612.02936 p. 16, 2612.01848's closing note
  made an h3, 2612.03554's legend, Thirring +2 maths as text (text setting). Then Handwriting Analysis (#103, paused), the Social Media
  Sizer (#92), groups 4 – 7.
- **CI to watch:** the deploy's `npm test` crashed with "Aborted (core dumped)" (exit 134, no message before it, about 7 minutes in) twice
  on 4 Dec 2026 — 6872b23 and 715ae30 —; the runs after each passed (2d9633d deployed both). If it comes back, find the suite: run
  `node tests/unit.mjs` suite by suite on the runner (or with `--report-on-fatalerror`); a re-run of the failed job deploys meanwhile.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — the six papers' sentence words in pictures; a first try's rules narrowed after the full suite (pushed with this line)

- **Pushed with this line** (docs/BUGHUNT.md, "a formula's stacked parts, a small fraction's denominator, an author's marks"): a line of
  running text takes its stacked parts MuPDF gives first (`stacked` — 2612.02165 p. 17 "(iii) For every real X ≥ 3, ∑ … ."), a small
  fraction's denominator line takes nothing of the sentence's size (`Acc.den` — 2610.22823 p. 33 "Let ℓ = 1/√2(…)"), a running line never
  joined to a piece off its band (the matrix, p. 33), freed lines (2612.01876 p. 82), "P[" (p. 48), dist / diam (2611.37896 p. 14), an
  author's marks in STIX (2611.41624 p. 1), a note's label in a run "1,¶" (2612.02660 p. 1); the check: brackets nested, Law(∆), a big
  operator's limits by their row (2612.02165 p. 18), a fraction after a glyph is no mark of it, running heads matched last. New test
  paper `scripts/maths-lm.tex` → `tests/fixtures/pdf/maths-lm.pdf` (the pdf2epub integrity list and the corpus suite's).
- **The first try broke 15 of the suite's 584 checks** (measuring a numerator from its fraction's start and taking the denominator in:
  every small fraction of a sentence's line went into the line; `stacked` took the sans paper's integral) — dropped and narrowed before
  this push. **Lesson: run the full pdf2epub suite before measuring the corpus.** Suites: pdf2epub 584/584 (the new tests: 15 fail on
  351a264, as they should), epub-corpus 10, audiobook 61, kindlepdf 68, xycut 50, pdftables 71; tsc; build; e2e pdf-tables 32,
  kindlepdf 36, epub and audiobook (see the commit).
- **Next:** r186 (`$S/reg/r186-*`, wt-head = 351a264 + this commit's pdf2epub.ts and epubwords.mjs; running when pushed) against r182 and
  r184 (`node $S/cmpjson.mjs $S/reg/r182-web.json $S/reg/r186-web.json`, own-pic, own-text) — mend anything worse, put the numbers into
  CLAUDE.md (§3 PDF → EPUB, the bullet "A formula's stacked parts …", MEASURED_R186) and docs/BUGHUNT.md (R186_NUMBERS); then 2612.02936
  p. 16 (+1 out of order since 351a264), 2612.01848's closing note made an h3, 2612.03554's legend, #42j (web links), drawings under
  36 pt, superscript citations, Thirring's +2 maths as text (text setting, r184).

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — r181 clean; sentences full of symbols mended (pushed with this line)

- **r181 measured** (d4bef98, all papers, `$S/reg/r181-*`) against r180: nothing worse but 2612.01848 (out of order 21 → 22: the check now
  counts the TeX logo "TEX" as a word; the converter's EPUB is r180's); web lost 71 → 60, misplaced 102 → 96, maths as text 59 → 48;
  **the owner's papers lose no word in either setting** (19 → 0, 22 → 0).
- **Pushed with this line:** sentence words in display pictures, the six papers 39 → 18 (docs/BUGHUNT.md, "sentences full of symbols"):
  `leads` (a line beginning with two words of the text at its column's edge is a sentence's — arXiv 2612.01941 pp. 4, 7, set in Computer
  Modern Sans), `goesOn` (a group's line that goes on with the sentence's words after the formula is cut there — p. 3), a running line a
  formula's group took in leaves it (2612.03529 p. 14), `rowOf` (the halves of such a sentence on the formula's row in the reading order),
  a sentence formula's height by its text-size lines. New test paper `scripts/maths-sans.tex` → `tests/fixtures/pdf/maths-sans.pdf` (in the
  pdf2epub suite's integrity list and the corpus suite's): 13 → 0. pdf2epub 553/553, audiobook 61/61.
- **Next:** r182 on this commit (`git -C $S/wt-head checkout --detach <sha>`, `bash $S/runjobs.sh $S/wt-head r182 3`) against r181 — mend
  anything worse; then the six papers' 18 left (2610.22823 p. 33 "that let and", p. 46 "povm wsep"; 2611.37896 p. 14 "dist"; 2611.41624
  p. 1 "zucchelli", p. 6 "and"; 2612.01876 pp. 13, 37, 48, 81, 82; 2612.01941 p. 5 "n 2" — inline, from another line); 2612.01848's closing
  note made an h3; 2612.03554's legend; then #42j (web links), small drawings under 36 pt, superscript citations.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — r180 clean; the thesis's "TRENTo" mended (pushed with this line)

- **r180 measured** (5fc72bd, all papers, `$S/reg/r180-*`) against r179: **nothing worse** in any number; out of order 3788 → 3693 (web),
  1670 → 1654 / 1677 → 1661 (the owner's, pictures / text); unsafe 1542 → 1452; lost 73 → 71.
- **The thesis's lost words mended (pushed with this line):** "TRENTo" (a model's name in small capitals, its R 0.23 em lower, the "o" at
  the text's size) — the R a subscript, the check reading "ent", and contents entries beginning in small capitals cut from their numbers
  ("4.34.4TRENTo"). Three rules: `logo` and the baseline join in readPage, small capitals across sizes in the check (docs/BUGHUNT.md, "r180
  … Then"). Thesis lost 19 → 1 (pictures), 22 → 4 (text): "GeV" p. 181, a plot's legend line past its picture; text only: "operator"
  p. 39, "ht" p. 51, "replacing" p. 52 (lost before too). Tests in
  `pdf2epub.test.mjs` (after the small-capitals check test), each failing on 5fc72bd. **Correction told the owner:** in chat (4 Dec) I said
  the owner's papers lose no word — the thesis lost 19 (22 in text); now 1 (4).
- **Pushed after it:** the thesis's "GeV" (p. 181) — a ruled table (a plot whose histograms' steps are rules) is drawn with every line it
  takes; its legend's last entry reached past it — and its three text-setting losses ("operator" p. 39, "ht" p. 51, "replacing" p. 52):
  the space the PDF set before mathptmx's hat accent was dropped with its part of the span (`spaced`). **The thesis now loses no word in
  either setting** (pictures 1 → 0, text 4 → 0). Tests: a legend's rows under a ruled table; "operator ˆH" and "e^{−i Ĥt}".
- **Next:** r181 on that commit (bbecd49's TRENTo + the table + the accent's space; `git -C $S/wt-head checkout --detach <sha>`,
  runjobs.sh … r181 3) against r180; then the six papers' newly counted sentence words in display pictures (2610.22823 p. 33, 46; 2611.37896 p. 14, 31; 2611.41624 p. 1, 5, 6; 2612.01876 p. 13, 20, 37, 48,
  81, 82; 2612.01941 p. 3 – 7; 2612.03529 p. 14 "for r > 1. Moreover"); 2612.03554's legend (outside its plot as text); then #42j (web
  links), small drawings under 36 pt, superscript citations.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — r176's worse papers mended (73b5595); r177 measured; its "maths as text" mended

- **r177 measured** (73b5595, all papers, `$S/reg/r177-*`; wt-head at 73b5595) against r176: words lost 78 → 73, sentence words in formula
  pictures 496 → 321, misplaced 116 → 103, not described 61 → 57, unsafe 1586 → 1543, **maths as text 59 → 73**, out of order 3891 → 3798,
  citations linked 9069, notes 374 → 375; 15 papers worse in some number. **Mended (pushed with this line):** the 14 more "maths as text"
  were displays' own "," and "." left out of their pictures by 0b8ae0b's rule for the □ ("a display of its own takes no small piece on a
  sentence's row"): now only a piece under or over the display, and a sentence of its own column (`across`) — 2612.01876 (pp. 4, 9),
  2612.01841 (p. 2, a line of the right column on the "."'s baseline), 2612.01973, 2612.02618, 2611.32130, 2612.01918, 2612.01967,
  2612.03499, 2612.03804 back to r176's; 2612.02128 still 0 sentence words in pictures. Test: "a display's own punctuation on its row"
  (the two pages rebuilt with Latin Modern's boxes; 519/519, the four new checks fail on 73b5595). **Still worse in r177, to look at:**
  2610.22896 (out of order 3 → 4), 2611.38183 (74 → 82), 2612.00113 (unsafe 87 → 88), 2612.00187 (lost 0 → 2, in pictures 13 → 15),
  2612.01918 (45 → 46), 2612.02618 (8 → 9), 2612.02820 (4 → 5), 2612.03620 (1 → 2). Then r178 (db886de + this fix, old check) and r179
  (the new check) — `bash $S/runjobs.sh TREE NAME 3`, `node $S/cmpjson.mjs OLD.json NEW.json`.
- **r179 measured** (3d2c732 = db886de's cut + the punctuation mend + f8248e6's check; `$S/reg/r179-*`) against r177: maths as text
  73 → 59, out of order 3798 → 3788, sentence words in pictures 321 → 331 (six papers +2 each — all the stricter check's: with the old
  check the converter gives r177's numbers; real cases, e.g. 2612.03529 p. 14 "for r > 1. Moreover, …" inside a display — to mend); the
  owner's papers 0 worse. The r177 list: 2610.22896, 2612.01918, 2612.02618, 2612.02820, 2612.03620 back; **mended (pushed with this
  line):** 2611.38183 (a booktabs table at a page's head — its rules in the top tenth were taken for a running head's: p. 4 out of order
  79 → 0), 2612.00187 (the check's page-break pairing went only 60 lines into the next page: lost 2 → 0), 2612.00113 (lone zero-width
  spaces: unsafe 88 → 0). **Kept:** 2612.03554 p. 10 (+3, db886de's cut; a plot read as a "table", its legend outside it either way).
  **Next:** r180 on this commit (`git -C $S/wt-head checkout --detach <sha>`, then runjobs.sh … r180 3) against r179; then the thesis's
  19 lost words (six-thesis.pdf, picture mode; 22 in the text setting — the other six owner papers lose none); then the six papers'
  newly counted sentence words; then #42j (web links), small drawings, superscript citations.
- **The owner asked again how long is left (4 Dec, 07:45 UTC):** told — about 1 – 2 days of work for what is listed (the r177 papers above
  and a re-run; the PDF's web links as links; small drawings under 36 pt; Nature-style superscript citations), then a long tail: each new
  batch of papers turns up a few edge cases.

- **4 Dec 2026, earlier:** pushed dd7416b; then **2612.03851 p. 6 mended** — its 2 words out of order went with the
  gutter fix; what was left, "E_A(Θ̂, Θ)" cut in two ("E_A" written, "(Θ, Θ)" drawn), came from 9ee35c0's BCH rule (a word of
  the text's face against a bracket of another face is the sentence's): narrowed to **upright words on the baseline**, and a
  lowered or raised mark before a formula piece may stand **TeX's \scriptspace (0.5 pt)** from it (the A stood 0.498 pt =
  0.04998 em from its bracket — whole by a hair; a 9-pt paper would cut it). The txfonts paper's "_{S,i}" is now one picture
  (its S was written apart). **Tests written** (each fails on r174's code, passes now — 491/491): E_A at 10 and 9 pt; the tick
  label "60" (headerKeys); cites-paper.pdf with its fonts declaring 0.45-em boxes (no figure, all 37 citations linked, nothing
  lost or out of order); then (c79bc96, 503/503) a ruled table whose cells cite (numbered and alphabetic labels), two plots
  side by side with their tick rows and titles, a diagram beside a numbered equation in one column — every new check fails on r174.
  Docs written (CLAUDE.md §3 PDF → EPUB "What the sideways round made worse, mended; drawings in no picture counted", BUGHUNT).
- **r176 measured** (c79bc96, all papers, `$S/reg/r176-*`) — totals against r170a: lost 286 → 78, sentence words in formula pictures
  683 → 496, misplaced 136 → 116, not described 72 → 61, maths as text 95 → 59, out of order 4252 → 3891, citations linked 8852 → 9069,
  notes linked 367 → 374; the owner's seven in picture mode 0 worse (text setting: five-nls +1 out of order). **Worse than r170a or r174,
  being mended one by one:** 2611.07287 (+21 out of order against r174), 2611.37616 (unsafe 1 → 3), 2611.38328 (misplaced +1),
  2611.38519 (in pictures 1 → 2), 2611.41665 (0 → 3 out of order: a notice now real text after its paragraph — to look at again),
  2612.02128 (in pictures 11 → 17), 2612.02170 (1 → 3), 2612.02199 (+1 out of order), 2612.03777 (7 → 10).
- **Mended so far** (pushed): faabef4 — 2611.23582 pp. 12 – 13: a legend over a figure is the figure's; a word broken at a page's
  foot goes on with the next page's running text (the check takes the same candidates); then **an axis's tick numbers each a line of
  their own** (`axisTicks`: three bare numbers and more, one under another or on one baseline, even steps, values in order, within an
  em and a half of the figure) — 2612.03777 p. 8's "100 80 60 40 20 0" were paragraphs between two bar charts 6.1 pt off their frames,
  the top "80" read as the page's printed number: page 8 out of order 7 → 0. Test: two bar charts at the top of a page (fails on faabef4).
  Then (pushed with this line): **a text font's maths asterisk** (U+2217 — TeX Gyre Termes' and Latin Modern Roman's "asteriskmath",
  authors' marks and their notes' labels) is written "*" (2611.37616: unsafe 3 → 0; the check reads it the same way); **a raised and a
  lowered mark stacked at one place go together** — the one in a formula takes the other (all of it) and the letter they stand on
  ("s⁺_Φ, s⁻_Φ" was cut between Φ and +: 2611.38328 misplaced 10 → 6; the txfonts paper's RR^{pre-hearing}_{S,i} now one picture);
  **the check: a word with a raised index set against it and a bracket after it is an operator's name** ("Clust^{avg}(v)",
  2611.38519: in pictures 2 → 0). 2611.07287's +21 out of order: words r174 had drawn into a false figure are text now (an affiliation,
  the ACM notice) — better; the author blocks side by side above the columns are read column-wise (pre-existing). Tests: an author's
  ∗ and its note in a text font mapped to U+2217; stacked marks "s⁺_Φ" (both settings) — each fails on 7152c1d.
  Then (pushed with this line) **2612.02128, in pictures 17 → 0** — three things the short-box fonts' taller boxes brought within a
  display's reach: (p. 31) **a paragraph's line at its paragraph's pitch is never merged with a display under it** ("and then
  E_η{∇_ηℓ_D(η) | G} = 0 gives" was a row of the display); (p. 51) **a display of its own takes no small piece on a sentence's row**
  (the □ ending a proof, 9.5 pt under a display — its box then held "using P,T ≥ 1. This proves (E.27)."); a formula of a sentence still
  takes its pieces there (the footnote's "=" of the test paper's p. 8); (p. 57) **a rule with words of the text under it and nothing over
  it is no overline or fraction bar** (a table's bottom rule over its caption: the caption was one formula's picture). Test: "what the
  short-box fonts' taller boxes brought within a display's reach" (both settings; all three fail on 3219824). Then (pushed with this
  line) **2612.02170, in pictures 3 → 1 (r174's 1)**: a sentence's line cut into pieces by three fractions at script size ("Consequently,
  ρ ≤ (n−1)/(n−2f+1) if n is odd. If n is even, ρ ≤ n/(n−2f) when MV = +1, and ρ ≤ (n−2)/(n−2f+2) when", a lemma in italics, p. 6) — its
  middle pieces reach no edge of the column and were no "sentence pieces": the third fraction took "when MV = +1, and ρ ≤" into its
  picture. **A piece between formulas on the row of a sentence piece that reaches the column's edge** (each thing on the row within an
  em and a half of the next) is the sentence's (`sentencePiece`, memoised). Test: case 4 of the same block (fails on 0b8ae0b). Left:
  2612.02199 (+1 out of order), 2611.41665 (a notice now text — to look at), five-nls (text setting, +1 out of order).
  **Then:** 2612.02199 is 20 now (r174 24); 2611.41665 kept (a journal template's footer in a frame — a picture that split a paragraph in
  r174 — is now its text at the page's foot; the PDF draws it first); five-nls's +1 (r176's): an "and" between two displays (TeX's
  \intertext) read one display early on p. 20 — mended (pushed with this line): textcore's XY-cut in PDF → EPUB's mode cuts a
  region across where a part of a vertical split lies wholly above or below the others (NLS text 15 → 13, r174 14). r177 measures
  73b5595, without it: run r178 to measure this too.
  **The check** (pushed with this line, after db886de): a row whose sentence goes on outside a display's picture, right beside it on its
  baseline (within 0.6 em), has its words in the picture counted whatever the row's maths (`outRow` in tests/lib/epubwords.mjs) — the
  rule for TeX's \text in a display let four through. Test in the 2612.02170 case (fails with the old check). **To measure in two
  runs:** r178 = db886de with the old check (the converter's change alone, against r177), r179 = this commit (the check's change alone). Docs of the round written (CLAUDE.md §3, BUGHUNT "what the short-box
  round made worse, mended"). **r177** (73b5595, all papers) running: `bash $S/runjobs.sh $S/wt-head r177 3`; then compare with r176 /
  r174 / r170a (`node $S/cmpjson.mjs`) and mend any paper worse.
  **The check, to change in a round of its own (with the old converter measured again):** words of a sentence drawn into a display
  whose picture starts with maths on that row are not counted when they are six or fewer (the rule for TeX's \text in a display —
  "π ≥ 1 for every i ∈ N"); the test page above showed it (4 words). Count them where the same baseline holds the sentence's words
  outside the picture, left or right.
**r174 (cb69fd3, the right-to-left round) against r170a** (`$S/reg/`): totals — words lost 286 → 83, sentence words in formula pictures
683 → 487, misplaced 136 → 115, maths as text 95 → 60, out of order 4252 → 4004; the owner's seven 0 worse in picture mode (the text
setting's maths paper +7 "maths as text" is the check's own change: the same converter gives the same numbers with the new check).
**8 web papers worse — being mended (pushed with this block as "in progress", not yet re-measured as a whole):**
- **Fonts whose boxes MuPDF gives only half an em tall** (the descriptor's ascent 450, no descent: newtx's TeX Gyre Termes X, Linux
  Libertine as some papers embed them — 7 papers of the corpus, 92 – 95 % of their characters): their letters' tops and tails were
  "ink", a bibliography's DOI lines became figures and split its entries (2612.02170: 6 citations unlinked). Such a box (standing on the
  baseline, under 0.6 em) is given 0.7 em over the baseline and 0.2 under (`short` in readPage; the check's `inkLost` the same). Not
  txfonts' rtxmi (its box hangs under the baseline). 2612.02170: citations back to 57, out of order 18 → 8. Reproduced by a crafted font
  descriptor (`/Ascent 450 /Descent 0`) — the test to write.
- **Page numbers follow the document's run** (`headerKeys(pages)` with the page index): a bare number at the head or foot is a page
  number only where its offset from the page index is one three pages and more share (a plot's tick label "60" was taken for page 36's
  number, the real "34" counted lost: 2611.37616 — lost back to 0, out of order 72 → 33).
- **"Cited in the table above: …"** — a line under a figure, table or part picture holding citations (`citedUnder`, `citesIn`; the
  references' pass keeps the ones it links, `p.cites`; the Audiobook skips it): 2611.37616 citations 70 → 71, 2612.02782 53 → 61.
- **A row of tick numbers** (however wide) and **a short title centred over a figure** join it; **a line across figures side by side**
  (their axes' labels) joins them into one: 2612.01491 back to r170a; 2611.29888 out of order 36 → 24; 2611.41551 15 → 6.
- **Not widened across a figure beside it — only across a column gutter** (each box on its side of the gutter's middle: a panel may jut
  5 pt into the gutter — the synthetic two-column test): 2612.02695 back (a Feynman diagram beside equation (66)), 2612.02260 still 15.
- **2612.03851, p. 6 — mended** (above: the gutter fix took its 2 words; E_A whole again).
**The check: "drawings lost"** (`inkLost` in tests/lib/epubwords.mjs; `inkLost` / `inkArea` in the corpus table, a number that must not
grow): each page drawn, every glyph's box and every region the conversion reports masked, thin straight paths (rules) masked, the ink
left cut into pieces — specks, rules, frames apart — and drawings of 3 pt² and more counted. Every repository test PDF: 0 (asserted in
`pdf2epub.test.mjs`). Seen on a sample: a legend's dots above a figure (2611.23582, p. 13) — to mend.
**Next, in order:** (1) r176's results — mend any paper worse than r170a / r174; (2) the drawings lost on the corpus (a legend's
markers beside a figure; drawings under 36 pt); (3) 2612.03851 p. 6's sentence words in a display's picture ("constructed from setting
the gradient", "where … computed from" — the same in every version: not a regression); then the earlier list: 2612.01012, 2612.04106,
2612.01032; #42j's rest; #42f. **The owner asked how long is left (4 Dec, earlier):** told — this round 2 – 3 h; words lost to 0 and most
sentence-in-picture cases 3 – 6 rounds (1 – 2 days); zero on every measure is no finish line; suggested a stop rule (a fresh batch of
~30 arXiv papers with no words lost and no sentence words in pictures) or the owner's word.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — right to left; what the sideways round made worse, mended (measured: r174 above)
**The sideways round (9ee35c0), measured** (r172 against r170a, `$S/reg/`): ten web papers and the thesis worse. **Pushed with this block
(PDF → EPUB; docs/BUGHUNT.md "right to left; what the sideways round made worse, mended"; CLAUDE.md §3 PDF → EPUB, the bullet "Right to
left; the figures' labels; plots of marks; a symbol turned in a sentence"):** right-to-left lines read right to left (`rtlText`,
`dir="rtl"`, marks after their letters, a zero-width font's own spaces); turned glyphs of one label one line; labels up to 1.2 × the
document's text; a turned title to the figure it stands beside (judged by the figures before that round), the nearest; a line one figure
holds joins no other; a table takes no title a figure holds or is nearer to; a table or equation not widened across a figure beside it; a
plot of marks one drawing (`drawings.push(...)` after `formulaInk`); a symbol turned in a sentence a drawn piece of its line (`Span.rot`).
The check: `rtlOrder`, a zero-width RTL font's own spaces, cursive words, small capitals across sizes, a word broken over two pages.
**Each mended paper, measured alone** against r170a: 2612.02260 out of order 22 → 15; 00612, 01107, 02349, 03491 back or better;
03499 4 → 0 (its lower row of plots was in no picture — the check does not see drawings); 02276 / 02805 the diagonal arrow drawn
(maths as text 0, sentence words in pictures 147 → 0); 03554 lost 2 → 1; 03484 lost 28 → 0, out of order 58 → 47; 41551 +1 out of
order, −3 in pictures (kept); the thesis lost 19, misplaced 10, maths as text 1 (= r170a), in pictures 3 → 0.
**Test cases** (`pdf2epub.test.mjs` 460): a two-column page with two stacked panels and a ruled table (each fix fails it alone); a "→"
turned 45° in a sentence (both settings); `rtlOrder`; a word broken over two pages; the RTL and 45° cases of the earlier block.
**Being measured as this was pushed — read it first:** all papers with this code (`$S/wt-new` = this push; `$S/runjobs.sh $S/wt-new r174 4`
→ `$S/reg/r174-*.json`, `$S/reg/r174-done`) against r170a: `node $S/cmpjson.mjs $S/reg/r170a-web.json $S/reg/r174-web.json` (and
`-own-pic`, `-own-text`). Note r170a was measured with the check before this push (its RTL order, page-crossing joins and spaces):
the check's changes only find more, so a paper "worse" against r170a is worse.
**Next, in order:** (1) the measurement — mend any paper worse, with a test; (2) **an "ink lost" measure in the check**: drawings in no
picture are invisible to it today (2612.03499's lower row of plots was found only through its labels' order) — render each page, mask the
words' boxes and every region, count what ink is left; (3) 2612.01012 (38 sentence words in pictures), 2612.03851, 2612.04106, 2612.01032;
(4) #42j's rest — the PDF's web links as links, drawings under 36 pt; superscript citations; (5) #42f.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — sideways text, a word space, a "table" across sentences, a footnote's formula; the OCR's soft photo
**n168 (the lone letter, pushed before), measured:** against n167 — web 0 worse, 1 better; the owner's seven 0 worse (the text setting's +1
"maths as text" is the lone "i" kept, as intended).
**Pushed with this block (PDF → EPUB; docs/BUGHUNT.md "text turned sideways" and "a word space MuPDF does not give, a 'table' across
sentences, a footnote's formula"; CLAUDE.md §3 PDF → EPUB, the two bullets of the same names):** text MuPDF reads turned joins only its own
line and is never the text's (`Span.turned`, `Line.turned`); in a figure or a table or beside it (an axis's title up to 1.5 em off) it is
that picture's, else a note at the page's end; a narrow drawing level with a figure is that figure's (`strips`: a colour bar); a gap of a
quarter em is a word space (MuPDF's missing space after "Ω"); stacked rules with a sentence across them make no table (`across`); a
footnote's sentence in small type is a sentence's line; a formula set in a note's sentence is a picture on its own line inside the note
(one note, linked whole), and a maths piece set against such a formula in the sentence's line (`pieceIn`, the formula reaching over and
under it) puts it in that sentence; two pieces of one printed line joined with a space; a word of the text's face set against a bracket
of another face is the sentence's ("BCH(63, 36)"). The check: turned words whole, a ligature's parts across MuPDF's lines, glyphs of no
width, combining marks of a text font. **Test cases:** `pdf2epub.test.mjs` — a generated page (30 labels turned under a heatmap, a colour
bar, the axes' titles, arXiv's stamp), MuPDF's characters of "efficient" and a Thai word replayed into the check, the Ω line replayed into
readPage; `scripts/maths-paper.tex` p. 8 (the two displays with sentences between them, the footnote's sum — each seen to fail before).
**OCR (pushed with this block; docs/BUGHUNT.md "a soft photo's way up"; CLAUDE.md §3 OCR):** where the way chosen reads below 50 %,
PaddleOCR reads the same windows and decides — 282 photos of nine sets before and after (`$S/ab/`), none worse, report-tiled-still
2.8 → 37.5 %.
**Being measured as this was pushed — read it first:** all 152 papers and the owner's seven with this code (`$S/wt-rot`, `$S/runjobs.sh
$S/wt-rot r172 2`) against the code before this round with today's check (`$S/wt-new`, r170a): `node $S/cmpjson.mjs $S/reg/r170a-web.json
$S/reg/r172-web.json` (and `-own-pic`, `-own-text`; `$S/reg/r172-done` when done). A partial run of an earlier state (72 papers,
`$S/reg/r170b-part.json`) found six papers worse; each was read and mended or explained (2611.41624 — a plot read as a table, its
turned title; 2611.41665 — a title 7.5 pt from its panels; 2612.01012 p. 7 — the old "tables" hid its caption, now text: "BCH" kept out
of the formula; the others equal or better with later fixes). `$S/cmppaper.sh NAME` lists one paper's findings, HEAD against the working
tree.
**Next, in order:** (1) the measurement above — mend any paper worse, with a test; (2) 2612.03484 (Arabic read in the wrong order — MuPDF
gives right-to-left lines in visual pieces; p. 15 "ark"), 2612.01012 (38 sentence words in pictures), 2612.03851, 2612.04106, 2612.01032;
(3) #42j's rest — the PDF's web links as links, drawings under 36 pt (a vector colour bar); superscript citations; (4) #42f.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — the fonts round measured; a lone letter kept; the OCR's upside-down soft photo (in progress)
**The fonts round (193ad52), measured** (`$S/reg/{b167,n167}-*.json` — a restart of the machine cut the run; `$S/resume.sh TREE NAME` carried
it on from the papers done): one paper worse, 2612.02128 (+1 maths glyph "as text": a lone letter lost — fixed here), 17 better; the
owner's seven nothing worse in either setting. Numbers in docs/BUGHUNT.md ("This round, measured").
**Pushed with this block:** a display group no larger than a speck that holds a letter or a digit stays a line of the page (the header
"J" over a table's columns was dropped). Test: `scripts/maths-paper.tex` p. 7, a maths "i" alone on its line. Suites: pdf2epub 434
(ARVIX), epub-corpus 8, audiobook 61, kindlepdf 68 — green.
**Being measured as this was pushed:** the whole set again with this fix (`$S/wt-new` = main as pushed here; `$S/runone.sh $S/wt-new n168`
→ `$S/reg/n168-*.json`, `$S/reg/n168-done`); compare with n167: `node $S/cmpjson.mjs $S/reg/n167-web.json $S/reg/n168-web.json`.
**OCR, in progress (not pushed):** report-tiled-still (the tiled report of the document set, a soft still) is read upside down — both of
Tesseract's quick readings are garbage (24.7 upright, 33.8 upside down). The fix being measured (`$S/wt-ocr`, with debug prints):
when the way chosen by the quick readings reads below 50 % confidence, PaddleOCR reads the same windows (only its lines read across: a
window lying sideways would read as well as one upright — 145 against 157) and a way it reads clearly better than every other is
taken, else the first choice stands (`uprightByReading`'s `second`, readpage's `upSecond`, a progress phase 'upright'). Checked on the
windows dumped from the document set and the Kindle set turned upside down (`$S/updump2/*-pexp.txt`): it fixes the report (41.7 against
0.0) and changes no right choice; the sideways set's windows are dumped (`$S/updump3/`). Next: measure every OCR set before and after
(`UP_NOSECOND=1` = before, in the same tree), then move it into main with tests (textturns, readpage).

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 4 Dec 2026 — Libertine's, Fourier's and mathabx's maths fonts; the round before measured (#42g)
**The round before (60074dc), measured** (`$S/reg/{old,fin,new}-web3.json`, `-own3-pic.json`, `-own3-text.json`): 2 of 152 papers worse
than 14314b8 by one each (accepted in that round), 12 better; 84 better than ce9f5f7 — numbers in docs/BUGHUNT.md, "Libertine's,
Fourier's and mathabx's maths fonts". The thesis's glyphs not described 4 → 7: fixed here (pp. 246 – 247, below).
**Pushed with this block (PDF → EPUB; docs/BUGHUNT.md, same section; CLAUDE.md §3 PDF → EPUB, "More maths fonts; a comma's tail"):**
the maths fonts of Linux Libertine (LibertineMathMI/RM), Fourier (Fourier-Math-*), mathabx (TeX-matha/b/x — its glyphs U+FFFD: drawn,
never written) and Mathematica, in the converter and the check (eight papers of the corpus); a minus in a raised mark the formula's;
a lowered mark of the line above judged down to its ink (`low`: a comma's tail under its box); an aligned display's column of conditions
one display with its formulas (`columnsOfOne`), a row with one maths glyph and lone italic letters maths (`lone`); a digit glued to a
word joins a formula only on its baseline (the thesis's du^j/dx^0, cut in two by the round before). The check: `bodySize` (sizes within
3 %), a display row's words after its formula on its baseline its own, an operator's name up to 0.1 em before its bracket (contents the
text's italic too). **Test cases:** `scripts/maths-tx.tex` p. 2 (the two RR_{S,i}, the aligned display with conditions, prod(Y)/gain(Q)),
`scripts/maths-times.tex` (du^j/dx^0 as the thesis sets it), the unit suite's copy whose rtxmi declares Libertine's depth, bodySize and
the function-name line. Suites: pdf2epub 432 (ARVIX), epub-corpus 8, audiobook 61, kindlepdf 68 — green; build and typecheck green.
**Being measured as this was pushed — read it first:** all 152 papers and the owner's seven (both settings) with the pushed converter of
60074dc and today's check (`$S/wt-dbg2`) against this code (`$S/wt-new`, a copy of main as pushed here): `$S/runpair.sh TREE NAME` →
`$S/reg/{b167,n167}-web.json`, `-own-pic.json`, `-own-text.json` (`$S/reg/NAME-done` when done); compare with `node $S/cmpjson.mjs
$S/reg/b167-web.json $S/reg/n167-web.json`. A paper worse: read it page by page (`$S/zzpp2.sh NAME [PDF] [FORMULAS]` — wt-dbg2 against
main), fix with a test, push.
**Next, in order:** (1) the measurement above; (2) the OCR's report-tiled-still (the plan below); (3) the corpus's worst faults (below);
(4) #42j's rest, superscript citations; (5) #42f.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — an aligned display of fractions, and the regression it made, mended (#42g, in progress)
**Pushed with this block (PDF → EPUB; docs/BUGHUNT.md "an aligned display of fractions, a large initial letter, and the regression they
made"; CLAUDE.md §3 PDF → EPUB, "An aligned display of fractions; the next regression mended"):** running text = five words of two
letters and two words of the text (`textWords`, `Run.tw`); `ownWords` for a fraction's pieces and a paragraph's neighbours; no
fraction's bar between two lines of a paragraph; a numerator or denominator by its glyphs' edge at the bar; a lowered digit after a
letter a formula's index; one raised or lowered mark one element; IEEE's large initial letter makes no text small; descriptions in
TeX's drawing order with the room round a relation; the reading order's gutters go on to the columns' head and foot. The check (tests/lib/epubwords.mjs):
set relations are relations; a small mark far over its line belongs to the line it hangs from. **Test cases:** `scripts/maths-tx.tex`
(the aligned display (4) – (6), "∆BIC_{K0}", "BP ⊂ NBP = ENBP(1) ⊂ …", δ = (q^m − …)/2 in a sentence), the unit suite's large initial
letter and two displays at the columns' foot. Suites: pdf2epub 422 (ARVIX), epub-corpus 8, audiobook 61, kindlepdf 68 — green; build
and typecheck green. Mended by it, read page by page against the pushed code: 2611.10333, 2611.10574, 2611.36900, 2612.01012,
2612.01032, 2612.01941, 2612.02773, 2610.22896, 2612.02820, 2612.03513. Accepted with the reason (BUGHUNT): 2611.09286 p. 11,
2612.02695 p. 13, 2611.38519 p. 21.
**Being measured as this was pushed — read it first:** all 152 papers (`$S/web` + the repository's 7) and the owner's seven (both
settings) with the old code (ce9f5f7, `$S/wt-686`), the pushed code before this block (14314b8, `$S/wt-head`) and this code
(`$S/wt-new`), all three with today's check: `$S/runall.sh TREE NAME` → `$S/reg/{old,fin,new}-web3.json`, `-own3-pic.json`,
`-own3-text.json` (`$S/reg/NAME-done3` when a tree is done); compare with `node $S/cmpjson.mjs A.json B.json`. A paper worse than
`fin`: read it page by page (`$S/zzpph.sh NAME`), fix with a test, push.
**Next, in order:** (1) the measurement above; (2) to-do #42g's maths fonts (task: Libertine's LibertineMathMI/RM — 6 papers —,
Fourier's Fourier-Math-*, mathabx's TeX-matha/b/x, Mathematica's: the converter's MATH_FONT and the check's, a test paper case, all
papers measured); (3) the OCR's report-tiled-still (the plan below); (4) the corpus's worst faults (below); (5) #42j's rest, superscript
citations; (6) #42f.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — the 21 papers the round made worse, mended (#42g, in progress: measured as pushed)
**Pushed with this block (PDF → EPUB; docs/BUGHUNT.md "the 21 papers the round made worse, mended"; CLAUDE.md §3 PDF → EPUB, "That
round's regressions mended"):** pieces in and out of a sentence's line joined only when they touch (a fraction's piece across no gap,
its two parts always together; another piece across 0.4 em; a piece with a radical by its text band; a sentence's fraction piece
only with what stands over or under it or on its baseline); a sentence's formula and a display never one row; a glyph set into a
line's run of spaces taken in there (`spans` hole pass); \stackrel and a small denominator stay on their line (`underMark`,
`underSmall`); \notin's slash a negation; a formula's piece split from a sentence's line stays one of the page's lines; a sign whose
ink runs into a formula's glyph drawn and described, not written; a closing bracket of the sentence's gives back what stands before
it; digits ending a word no formula's number; list items set in by their label and lines reaching their column's extent are
paragraph lines; a row of numbers no prose; displays not joined across the reading order's gutters; textcore's XY-cut: `band_cut`
(a body's balanced columns, then its bibliography's) and a row's tolerance by the smaller box. The check: a display region's
sentence words counted unless written as text; an extension font's glyphs and baseline punctuation placed by their ink. **Test page:**
`scripts/maths-paper.tex` p. 7 (and the unit suite's legend with a letter drawn into its run of spaces). Suites: pdf2epub 415
(ARVIX), xycut, audiobook, clipper, emoji, epub-corpus, finder, kindlepdf, paddle, pdftables, rare, readpage, search, text,
worldclock, pdfcompare — green; build and typecheck green.
**Then (its own commit):** the measurement found the owner's thesis worse (pp. 246 – 247: a formula's picture taken for a radical's
sign, its description "√(^{duj}_{dx0})", glyphs not described 7 → 30) — fixed, with the Times paper's new sentence as its test;
pdf2epub 416, audiobook, kindlepdf, epub-corpus green. The owner's papers otherwise: nothing worse in either setting (the maths
paper's own count grew with its two new pages).
**Being measured as this was pushed — read it first:** the old code (ce9f5f7) with today's check in `$S/wt-686` → `$S/reg/old-web.json`,
`old-own-pic.json`, `old-own-text.json`; the pushed code in `$S/wt-new` → `$S/reg/fin-web.json` (started once old-web ends),
`fin-own-pic.json`, `fin-own-text.json` (`node scripts/epub-corpus.mjs <folder> --jobs N --save …`; compare the two JSONs key by key,
worse = more lost / in pictures / misplaced / not described / unsafe / maths as text / out of order, fewer citations or notes linked).
A paper worse: read it page by page (`$S/zzpp.sh`), fix with a test, push. If the scratchpad is gone: rebuild the corpus (`$S/web`:
recent arXiv papers of many kinds; the owner's seven PDFs — ask him) and run the two commits.
**Next, in order:** (1) the measurement above; (2) the OCR's report-tiled-still (the plan below, unchanged); (3) the corpus's worst
faults: sentence words in pictures (2612.02276, 2612.03851), lost words (2612.02647 p. 40, 2612.03529 pp. 24 – 28, the "ef fi cient"
ligature of 2612.03368), papers under 70 % of their cite links; (4) #42j's rest (the PDF's web links, drawings smaller than 36 pt),
superscript citations (Nature's); (5) #42f.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — what the downloaded corpus showed next (#42g, in progress); then 21 papers to mend
**Pushed with this block (PDF → EPUB; docs/BUGHUNT.md "newtx's extension font, and what the regression of the round found"):**
newtx's extension font (txexs, every glyph boxed 4.4 em tall) measured by its ink (`measureExtGlyphs`), big operators set on their
line by their ink (`BIG_OP`), what stands under a radical's bar its formula's, txfonts' `rtxmi` a maths font; text columns of about
one width (textcore.wasm's `has_columns`); the reading order's gutters from the running lines grouped by where they start
(`orderGutters`), a tall display group standing where its lines are; a fraction at script size in a sentence's line a display
between the halves, pieces in and out of a sentence's line never joined across a gap; textcore's XY-cut reads a block in rows
(`put_rows`); operator names no words of a denominator, Re and Im no operator names, a line that cites a sentence's; LNCS's
right-aligned labels; an ACM label has nothing before it on its baseline; the check compares descriptions decomposed. Test papers:
`scripts/maths-paper.tex` page 6, `scripts/maths-tx.tex` (+ `scripts/txexs-like.mjs`). Suites: pdf2epub 399 (ARVIX), xycut 40,
epub-corpus 8, and every suite of a textcore user (audiobook, clipper, emoji, finder, kindlepdf, paddle, pdftables, rare,
readpage, search, text, worldclock …) — green. The OCR's reading with the new XY-cut: the 18 newsletter, report and handout photos
read exactly as before.
**Measured** against the pushed state (`$S/*-j.json` → `$S/*-o.json`): web corpus lost 226 → 189, sentence words in pictures
2,203 → 1,415, out of order 7,345 → 5,160, citations 8,764 → 8,846; the owner's papers nothing worse in either setting. **21 web
papers are worse in one number or more** (the list in docs/BUGHUNT.md) — **next: mend each, with a test, and run the whole set
again** (`$S/wt-new` snapshot; compare with `-o`).
**OCR — pushed (its own commit):** a column set ragged-right is a column (`p_clear_marks`: the lines reach the gutter within three
x-heights, not 1.5) — newsletter-still read across its two columns, 57.9 → 99.1 %; 216 photos of seven sets measured before and
after, none worse (`$S/ob-*.log` → `$S/oa-*.log`; `$S/mc-n3` is broken links, left out); fixture `tests/fixtures/ocr/ragged-columns.png`.
**Still open:** report-tiled-still turned upside down by two garbage quick readings (conf 23 against 24) — the plan: when both
glances read below a floor, PaddleOCR reads the same windows and decides; measure on every set first (`$S/updbg-*.log`).

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — citations of every kind linked (#42i); the corpus's next faults (in progress)
**Pushed with this block:** bibliographies found from their heading (`BIB_HEAD`, across parts and pages: `ctx.bib`) and read in their
style — "[n]", "n." labels (`dotLabel`), alphabetic labels "[AS23]" (`alphaLabel`, linked label by label), author–year entries
(hanging indent, or an entry's start after an entry's end; kept when most entries have an author and a year) — and author–year
citations linked by name and year (`src/lib/authoryear.ts`: `entryKey` with `firsts` for ACL's first-names-first entries,
`findCites`, `resolveCite`, `linkCitations`; the converter's C0 markers read as spaces). ACM's labels drawn apart from (and after)
their entries taken onto the entry's line. textcore.wasm's XY-cut cuts a line across the gutter that touches the columns (`span`,
PDF → EPUB only). A compound that goes on with another hyphen keeps its hyphen. A display row with an equation's number is never a
paragraph's line; italic capitals are no title. **Test papers:** `scripts/cites-paper.tex` (+ `-nolinks`), `scripts/cites-numbered.tex`
→ `tests/fixtures/pdf/cites-*.pdf` (`bash scripts/make-maths-pdf.sh`). **The corpus measures** `citesLinked`, `pdfCites`,
`notesLinked` (must not fall). Suites: unit pdf2epub 364, authoryear 41, epub-corpus — green.
**Measured:** the #42i snapshot against 686b884: web corpus nothing worse (2611.37174 lost 6 → 4); the owner's papers nothing worse in
pictures (thesis lost 40 → 20), in text the thesis's p. 145 (+1 misplaced, +6 maths as text) — fixed since (the numbered row). Citation
links on the corpus: 7,445 at the snapshot (64 % of the PDF's 11,556 cite links); after the ACL / alphabetic / initials fixes papers
at 0 now link: 2611.29888 162, 2612.02199 121, 2612.03529 50, 2612.03359 55 …
**A regression run of everything pushed here is under way** (`$S/wt-new`, baselines `$S/own-pic-i.json`, `$S/own-text-i.json`,
`$S/web-pic-i.json` → `-j.json` / `.log`): read it first.
**Next, in order:** (1) read `$S/*-j.log` — fix anything worse; (2) the corpus's remaining faults, worst first: sentence words in
pictures (2612.02936 521, 2612.02276 335, 2612.03851 314), lost words (2612.02647 p. 40, 2612.03529 pp. 24 – 28, the "ef fi cient"
ligature on 2612.03368), papers under 70 % of their cite links (`node -e` over the json: `citesLinked` / `pdfCites`); (3) #42j's
rest (web links, small drawings), superscript citations; (4) #42f.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — a broad arXiv corpus; two-column pages and IEEE headings fixed
**The owner (3 Dec 2026):** "Download and test multi column PDF from arxiv too", then "Download all sorts of papers to test.. single
column multi column complicated diagrams complicated large formula multiline formula, which contains citations foot notes,
internal links etc". **The corpus** (scratchpad, never committed — arXiv's licences): `$S/web` = 145 recent arXiv papers in 33
categories (`$S/mc` 40, `$S/dl2` 8, `$S/dl4` 97 — symlinked), 29 of them two-column (REVTeX, IEEE, ACM, A&A, MNRAS-like, CVPR,
Elsevier); the owner's 7 in `$S/corpus`. `node scripts/epub-corpus.mjs $S/web --jobs 3 --save X.json` (≈ 1 h a setting).
**The check measures reading order now** (`outOfOrder` in tests/lib/epubwords.mjs, the corpus suite and script): the PDF's words in
MuPDF's order (TeX draws a page column by column) against the EPUB page's text — the longest common subsequence; words of the
text not in it are out of order. And it joins small capitals (IEEE's "P" + "RELIMINARIES") into one word.
**Pushed with this block (pdf2epub.ts):** a display's pieces are never joined across the gutter between two text columns
(`columnGutters`: IEEE's columns stand 12 pt apart and the 1.5 em rule joined a matrix of the left column with maths of the right
— the page read across); a justified line of a column with sentence words is no display's piece (`textColumns`, `paraLine`);
lines are laid out by their text band (`bandOf`: a caption's maths glyph boxes 30 pt tall hid the gap above the columns), and
"is this a paragraph's line" judged by bands (a big inline ∑ with limits); headings: small capitals of the text's size, centred
or numbered ("II. PRELIMINARIES AND SYMBOLS"), italic numbered titles over a paragraph ("A. Proof of Proposition 1"), a numbered
title under another starts a heading of its own; a line of a bold paragraph (IEEE's abstract) is no heading. **Measured so far**
(not yet the whole set): 2612.00510 (IEEE) lost 27 → 0; 2612.03851 (IEEE, maths-dense) lost 24 → 6, out of order 275 → 59,
sentence words in pictures 392 → 314. Suites: unit pdf2epub 348 (ARVIX), epub-corpus, audiobook 61, kindlepdf 68, pdfcompare 45,
pdftables 71, xycut 33 — all green.
**Also pushed (not wired in yet):** `src/lib/authoryear.ts` (#42i: entry keys, citations found, which entry, links written into
HTML) with `tests/unit/authoryear.test.mjs` 39.
**Next, in order:** (1) read the corpus run (`$S/web-pic-a.json`, `.log`) — the commonest failures first; (2) baselines with the
last pushed code AND the current check (copy tests/lib/epubwords.mjs, the corpus suite and script into `$S/wt-head`, checked out at
the commit before the fixes — the check changed today); (3) **#42i**: bibliography lists without "[n]" (hanging indent; "1."
labels) as entries, author–year citations linked by `linkCitations` (the PDF's cite links as `allowed`), a test paper of our own
(natbib authoryear, two-column, with and without hyperref); (4) #42j's rest; (5) #42f. The owner was told (3 Dec 2026): roughly
20 – 40 more hours for PDF → EPUB at this pace, most of it fixing what the corpus turns up; a finish line suggested — every corpus
paper with no lost words, the right column order, the right headings, no sentence words in formula pictures, bar a short list
of documented exceptions.

## ▶▶▶▶▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — #42h pushed: footnotes linked both ways
**Pushed with this block:** the papers' own footnotes as linked notes — the rule found where it was missed (REVTeX's gap, a thesis's
indent, rules taken for underlines by tall boxes, a rule touching a display), every line under it a `p.fnote` (a note at each
label; a note broken into the next column joined), each linked with its mark (`linkNotes`: the last mark before it, in tiers — after
a word or sign, after a bracket or picture, after a lone italic letter, inside a formula's picture; never after a digit), noteref ⇄
backlink, the notes visible where they stand; "(MCAS)⁸" text, not a formula; a word broken at a column's foot over its notes
joined; the Audiobook leaves out (or reads after the page) exactly the notes — it had dropped whole second columns. The cases:
`scripts/notes-paper.tex` → `tests/fixtures/pdf/notes-paper.pdf` (new; in the regression set and the unit suite). Docs:
docs/BUGHUNT.md "footnotes linked both ways", CLAUDE.md §3 PDF → EPUB "Footnotes linked both ways", todo.md #42.
**Measured:** arvix1 8 notes, WGC 17, the Federal Register 15, the thesis 63 — all linked, each mark looked at; the set in both
settings nothing worse. **New baselines:** `$S/pic17.json`, `$S/text17.json`. Suites: unit pdf2epub 348 (ARVIX), epub-corpus,
audiobook 61, kindlepdf 68; e2e epub 70, audiobook 55, kindlepdf 36 — all green.
**Next, in order:** (a) **#42i** author–year citations linked to their references; (b) #42j's rest (the PDF's web links as links;
drawings under 36 × 36 pt); (c) **#42f** the rest of the numbers (the thesis: 40 words lost, 23 pairs); (d) **#42g** freely
downloadable technical PDFs into the set. After each fix: the whole set in both settings against the last numbers. After #42: #103
(paused below), #92, groups 4 – 7.

## ▶▶▶▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — #42n pushed: the thesis's accents and cedilla; the check's pairs across two lines
**Pushed with this block:** an accent over a narrow italic letter finds its letter by overlap (mathptmx's f̃, f̄_{0,i}: the text
setting wrote a combining tilde a reader's font may lack); a lone italic or maths letter under such an accent is a symbol (`acc`
— a formula in picture mode); stacked accents described hat over bar ("π̄̂"); a cedilla TeX's \accent sets before its letter goes
onto that letter ("Ambruş", not "Ambru̧s"); the check's maths pairs stand within 0.8 em of each other's baselines (radicals and
extension glyphs, hung from their origins, exempt — the first try dropped "/√" and the unit suite caught it); the link checker's
timing check as the best of three runs (it stopped the last deploy on GitHub's runner — fixed and deployed in 1b279eb). The cases:
`scripts/maths-times.tex` (a new paragraph; fixture rebuilt). Docs: docs/BUGHUNT.md "accents over the thesis's italic letters",
CLAUDE.md §3 PDF → EPUB "Accents over a letter of the text's italic".
**Measured** (against `$S/pic15.json` / `$S/text15.json`): pictures — nothing worse; thesis lost 43 → 40, pairs 31 → 23 (each of
the 8 looked at: across two lines), unsafe 8 → 1 (left: the polytonic Greek "ἄτομος", a word of the text); lattice pairs 6 → 0
(plot tick labels against an axis label in STIX's tall boxes); NLS unsafe 1 → 0. Text — thesis lost 64 → 60, pairs 396 → 350,
unsafe 10 → 1; WGC pairs 26 → 19; Thirring 10 → 8; the maths and Times papers' "maths as text" up by their new test pages only.
**New baselines:** `$S/pic16.json`, `$S/text16.json`. Suites: unit pdf2epub 311 (ARVIX), epub-corpus, audiobook, kindlepdf,
links; e2e epub 70, audiobook 55, kindlepdf 36 — all green.
**Next, in order:** (a) **#42h** footnotes as linked notes (the mark in the text ⇄ the note under the column's rule, kept visible
where it stands); (b) **#42i** author–year citations linked; (c) #42j's rest (the PDF's web links; drawings under 36 × 36 pt);
(d) **#42f** the rest of the numbers (the thesis: 40 words lost, 23 pairs); (e) **#42g** freely downloadable technical PDFs into
the set. After each fix: the whole set in both settings against the last numbers. After #42: #103 (paused below), #92, groups 4 – 7.

## ▶▶▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — #42m pushed: no line of a sentence in a display's picture; "≠" kept in the text
**The owner asked:** "I hope you're only changing inline expressions to images and not regular reflow words?" — answered yes, and
the 46 sentence lines the check found inside *display* pictures (NLS 38 words, Thirring 4, thesis 2 + 2 miscounted) are fixed.
**Pushed with this block:** displays never take a sentence's line (`besideOf`, `sentencePiece`, `sentenceTail`, loose links judged
after the tight ones, list items `ITEM`); a fraction or matrix set in a sentence is a display read between the sentence's halves
(`row`) with the formula's part in the sentence's line (`Line.split` — "t = ±", "H_D ="); "≠" joined from TeX's slash of no width
(`NEGATED`; the text setting wrote "=" for every "≠" until now); a formula's left side set against the slash ("Λ ≠ 0."), a Greek
letter alone at a relation's room ("Λ ∈ ℝ¹²"); stacked accents; the check counts lost negations (`symbolCheck`, `slashInk`) and
takes up to three words after an operator as a formula's. The cases: `scripts/maths-paper.tex` pp. 4 – 5 (fixture rebuilt; 18 new
unit checks fail on the code before). Docs: docs/BUGHUNT.md "no line of a sentence in a display's picture", CLAUDE.md §3 PDF → EPUB.
**Measured** (against the code before under the new check, `$S/pic10n.json` / `$S/text10n.json`): pictures — nothing worse; NLS
38 → 0 sentence words in pictures, 5 → 0 lost negations; thesis 2 → 0 and 34 → 31; Thirring 4 → 0. Text — the same 0s; NLS pairs
54 → 1, Thirring 13 → 10, thesis 399 → 396; maths glyphs as text up (lines that were wrongly pictures are text — that setting's
design). **New baselines:** `$S/pic15.json`, `$S/text15.json` ($S = the session's scratchpad; the owner's papers in `$S/corpus/`,
never committed). Suites run: unit pdf2epub (308 with ARVIX), epub-corpus, audiobook, kindlepdf, pdfcompare, pdftables; e2e epub
70, audiobook 55, kindlepdf 36 — all green.
**Next, in order:** (a) the text setting's accents over a letter of mathptmx's italic (f̃, f̄ — 10 characters of the thesis a
reader's font may lack); (b) **#42h** footnotes as linked notes; (c) **#42i** author–year citations linked; (d) #42j's rest (the
PDF's web links; drawings under 36 × 36 pt); (e) **#42f** the rest of the numbers (the thesis: 43 words lost, 31 pairs); (f)
**#42g** freely downloadable technical PDFs into the set. After each fix: the whole set in both settings against the last numbers.
After #42: #103 (paused below), #92, groups 4 – 7.

## ▶▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — #42l pushed: picture mode three times faster, every number the same
**Pushed with this block:** a page's formulas drawn in bands (a formula and the next ones in reading order, ≤ 12 megapixels, drawn
once at the formulas' scale — MuPDF draws every glyph of a page's text for each drawing, however small), one scale per text size,
and the picture's pixel work in imgproc.wasm (`wasm/imgproc/fpic.c`: `p_fpic_label`, `p_fpic_out`; binding `fpic` in
`src/wasm/imgproc.ts`) — docs/BUGHUNT.md "picture mode three times faster", CLAUDE.md §3 PDF → EPUB "Speed (to-do #42l)".
**Measured:** the Thirring paper 53.7 → 16.2 s in one process (text where exact 8.6 → 7.9 s); in the regression run Thirring
67.7 → 25.7 s, NLS 52.1 → 28.1, Z2 32.6 → 19.9, the thesis 75.4 → 58.7. **The set in both settings: every number the same**
(`$S/pic10.json`, `$S/text10.json` = the new baselines). **Next comparison:** `node scripts/epub-corpus.mjs $S/corpus --baseline
$S/pic10.json --save $S/pic11.json`, and `EPUB_FORMULAS=text … --baseline $S/text10.json --save $S/text11.json`. Never edit
pdf2epub.ts or imgproc while a run is going (each PDF's process loads the modules as it starts).
**Next, in order:** (a) NLS's 42 sentence words in display pictures; (b) **#42h** footnotes as linked notes; (c) **#42i**
author–year citations linked; (d) #42j's rest (the PDF's web links; drawings under 36 × 36 pt); (e) **#42f** the rest of the
numbers (the thesis); (f) **#42g** freely downloadable technical PDFs into the set. After each fix: the whole set in both settings
against the last numbers. After #42: #103 (paused below), #92, groups 4 – 7.

## ▶▶▶▶▶▶▶▶▶ 3 Dec 2026 — #42k pushed: every inline expression a picture on its own line, its edges fixed on the whole set
**Pushed with this block:** the owner's default — each inline expression a picture of exactly what the PDF prints, on a line of
its own (the tab's setting "Each formula in a sentence a picture on a line of its own, exactly as printed"; off = text where exact;
the Audiobook reads with text) — and the edges the owner's papers showed (docs/BUGHUNT.md, "every inline expression a picture" and
"the edges of the owner's papers"; CLAUDE.md §3 PDF → EPUB, "As built for the pictures" and "The edges on the owner's papers").
**Two committed test papers hold them:** `scripts/maths-paper.tex` (new cases on its last page) and the new `scripts/maths-times.tex`
(set as the thesis is: mathptmx; the unit suite also reads it with the thesis's tall font boxes) — `bash scripts/make-maths-pdf.sh`.
**The set — the committed converter before this push (7a58b07, "text where exact") under today's check → now, pictures**
(lost / sentence words in pictures / maths pairs out of place / glyphs not described / outside WGL4 / maths glyphs as text):
repository PDFs and arvix1 all 0 (arvix1's maths as text 857 → 0); NLS 3/43/15/1/1/4988 → 0/42/0/1/1/0; lattice 0/0/7/0/1/1730 →
0/0/6/0/1/8; WGC 0/0/26/0/0/767 → 0/0/0/0/0/1; Z2 5/0/9/0/0/2337 → 2/0/0/0/0/3; thesis 88/13/536/7/109/4056 → 43/6/31/7/8/69;
Thirring 2/16/13/0/3/4054 → 0/4/0/0/3/0. **Text where exact** (`EPUB_FORMULAS=text`): nothing worse either — thesis 64/6/395/6/10,
Thirring 2/4/10/0/3, NLS 3/42/1/0/1, Z2 2/0/4/0/0, WGC 0/0/26/0/0, lattice 0/0/7/0/1. Files in the scratchpad: `$S/head11.json` (the
committed converter under the check), `$S/pic9.json`, `$S/text9.json`. **Next comparison:** `node scripts/epub-corpus.mjs $S/corpus
--baseline $S/pic9.json --save $S/pic10.json`, and with `EPUB_FORMULAS=text` against `$S/text9.json`.
**Cost:** picture mode is slower — the Thirring paper 21 → 68 s, NLS 20 → 52 s in the corpus run (four PDFs at once): every
expression is drawn. To look at first.
**Known, not yet fixed:** e^{(−1+i)x²}'s description lacks the nested ^ ("x2"); esint's and CMEX's glyphs not named in descriptions;
"0.7296: 0.0680." one picture with its colon; the thesis's glyphs not described (pp. 96, 134, 166, 246, 247) and words in display
pictures (pp. 151, 242); NLS's 42 sentence words in pictures (the same in both settings: display pictures).
**Next, in order:** (a) picture mode's speed, NLS's 42 words; (b) **#42h** footnotes as linked notes; (c) **#42i** author–year
citations linked; (d) #42j's rest (the PDF's web links; drawings under 36 × 36 pt); (e) **#42f** the rest of the numbers; (f) **#42g**
freely downloadable technical PDFs into the set. After each fix: the whole set in both settings against the last numbers. After
#42: #103 (paused below), #92, groups 4 – 7. **The owner's papers are not committed** (arXiv's licence): a new session asks the owner
to upload them again.

## ▶▶▶▶▶▶▶▶ 3 Dec 2026 (later) — to-do #42 REOPENED: the owner's papers, one regression set, and "nothing left out"
**The owner's two rules of 3 Dec 2026 (standing — CLAUDE.md §3 PDF → EPUB):** (1) the regression rule — every PDF he sends joins
one regression set, every fix is measured on all of them, no number may get worse; (2) **"In the pdf to epub work your doing,
don't leave out any material from the pdf.. I want, citations , footnotes, everything!!!"** (todo.md #42, Open). **The set**
(uploaded in chat; never commit them — arXiv's licence; a new session asks the owner to upload them again): copies in the
scratchpad, linked from `$S/corpus/` (S = the session's scratchpad): `arvix1.pdf`, `latest-lattice.pdf` (lattice QCD, 33 pages),
`more-wgc.pdf` (magnetic WGC, 16), `too-thirring.pdf` (Thirring, 21), `five-nls.pdf` (NLS systems, 57), `six-thesis.pdf` (a
Portuguese PhD thesis, 262), `seven.pdf` (Z2 gauge theory, 29); the EPUBs the live site made of them in `$S/*-epub/given.epub`.
**Measure:** `node scripts/epub-corpus.mjs $S/corpus --baseline $S/now6.json --save $S/now7.json` (≈ 1 min; the repository's PDFs
too). **The check counts more since this round** (any text face at the text's size: a caption in small type or another face) —
so numbers before `base6.json` are not comparable. **Numbers now** (`$S/now6.json`; lost / sentence words in formula pictures /
maths pairs out of place / glyphs not described / characters outside WGL4): repository PDFs and arvix1 all 0; lattice 0/0/1/0/1;
WGC 0/0/26/0/0; Thirring 2/18/13/0/3; NLS 3/43/15/1/1; thesis 100/33/437/7/109; Z2 12/16/0/0/0. The old reading under the same
check (`$S/base6.json`): lattice 288 sentence words in pictures, NLS 55, thesis 69, WGC 6 …
**Pushed with this block:** captions on pages of plots are text (the document's text face on every page); TeX's wide tildes no
longer vote for a line's size nor draw the next line into a formula; the check counts any text face; the maths test paper's new
pages (a page of plots with a small-type caption; a Latin Modern caption — needs `apt install lmodern` to rebuild it).
**The owner, later the same day (standing):** "Just make each inline expression an image and put it on the next line in it's
exact form.." — **the default from now**: every inline expression a picture of exactly what the PDF prints, on a line of its own;
"text where exact" a setting; the boundaries (every glyph of the expression in it, nothing of the words beside it or the lines above
and below) checked on every paper. **Done (pushed with this block):** #42j part 1 — running heads kept once, printed page numbers
in the markers, the margin stamp a note, a header logo once; the check counts a running head's words as lost unless the book has
them (`$S/base7.json` the old reading under it, `$S/now7.json` now: two-column 12 → 0 lost, Federal Register 63 → 0, arvix1 1 → 0).
**Next, in order:** (a) **every inline expression a picture on its own line** (the expression's extent: math-font glyphs, their
raised and lowered marks, the text font's digits, operators, brackets and capital Greek joined to them; sentence punctuation
after it stays text; footnote marks after a word stay with the word) + checks (no maths glyph outside a picture, no sentence word
in one, nothing of another line); (b) **#42h** footnotes as linked notes; (c) **#42i** author–year citations linked; (d) #42j's
rest (the PDF's web links as links; drawings under 36 × 36 pt); (e) **#42f** the rest of the numbers (NLS 43 and Thirring 18 sentence words in pictures, WGC 26 and Thirring 13 pairs out of
place, Thirring's lost "2κ" (p3) and "μ1" (p16), Z2's 12 lost, the thesis); (e) **#42g** freely downloadable technical PDFs into the
set (arXiv across fields, other TeX classes, Word-made papers) — scratchpad only. After each fix: the whole set against the last
numbers. After #42: #103, #92, groups 4 – 7.

## ▶▶▶▶▶▶▶ 3 Dec 2026 — to-do #42 DONE (pushed); next: Handwriting Analysis (#103), then the Social Media Sizer (#92)
PDF → EPUB keeps the PDF's content whole (the owner's integrity rule): formulas in lines as text where exact, else pictures in the
line or on a line of their own, every citation in square brackets a link to its reference and back. The block below is the
history of the work; CLAUDE.md §3 "PDF → EPUB" has what was built. **Waiting on the owner:** his Kindle's view of arvix1 and the
maths paper (sent 3 Dec), and whether to build the three parts left (todo.md #42). **Next:** resume #103 (the paused block below,
"Paused for it: Handwriting Analysis (#103)"), then #92, then groups 4 – 7 of the suggested order.

## ▶▶▶▶▶▶ HAND-OFF — 29 Nov 2026 (the owner's weekly limit is near; read this first)
**In progress: to-do #42 — PDF → EPUB keeps the whole PDF's content intact** (`todo.md` #42 has the owner's words and the
approach he was told; CLAUDE.md §3 "PDF → EPUB", "The owner's integrity rule"). The test pair is the owner's upload
**arvix1.pdf / arvix1.epub** (an arXiv paper, REVTeX two columns, 18 pages, 212 internal links): it lives only in this
session (`/root/.claude/uploads/…/bfcc78e8-arvix1.pdf`, the scratchpad's `arvix-pdf/in.pdf`) — **a new session asks the owner to
upload it again** (not committed: arXiv's licence).
**What breaks, found on arvix1 page 2** (trace: the scratch harness in `docs/HANDOFF.md`, "Tracing the PDF → EPUB engine"):
1. `readPage` (src/lib/pdf2epub.ts) splits ONE printed line into three "lines" when its glyphs stand at other heights —
   "ion field. Since F_µν" | the CMEX wide tilde (U+FFFD; MuPDF's box for it 365–375, below the baseline: CMEX's metrics) | "F^µν is
   odd under parity transforma-": `fits()` closes a line when a full-size span overlaps the line's text by less than 0.6 of its
   height, and the CMEX glyph's box does not.
2. The display-equation grouping in `pdfToEpub` takes the pic-only piece for a display equation (`inPara` needs letters) and its
   `stacked` rule then swallows "ion field. Since F_µν" (≤ 30 characters, right beside it) into the equation's picture
   (i0002.jpg in the owner's EPUB) — words of the sentence lost from the text.
3. The superscript µν of F̃ is marked `sub` (the third piece's baseline comes from a span whose box is 12 pt tall).
4. A combining mark MuPDF gives before its letter ("⃗x" — U+20D7 first), TeX's pieced arrows ("−→" = − and → overlapped),
   a lone spacing accent at a piece's end ("and ˜" + "F" in the next piece: F̃), spaces inside `<i>`.
**Done so far:** the engine reports, per page, what it left out or drew as a picture (`PageReport.regions`: header, margin, page,
part, fig, table, eq, inline — PDF points); **the check** is `tests/lib/epubwords.mjs` (`integrity(doc, epub, report)`: every PDF
word of two letters or digits and more — MuPDF's characters, accents and marks set apart joined to their word, a word split where
the size or the baseline jumps, a line-end hyphen joined — found in its page's EPUB text, or inside a region, or in a picture's alt;
else lost; and words of the text font inside an eq / inline picture: `sentenceInPicture`). **Baseline (before any fix, 29 Nov):**
federal-register-3p 3,711 words, 10 lost (its running head's words? — to look at); two-column-paper 634, 2 lost ("e e"); jpeg,
side-by-side-subfig, two-different-pages 0 lost; vicksburg-ocr all in its page picture; **arvix1 11,041 words, 220 lost, 15 sentence
words inside formula pictures** (p. 2: "ion field. Since"; pp. 4, 6, 7, 8, 9, 13, 14, 16 the most). A scratch runner like the tracing
harness (`tests/unit/zzint.test.mjs`, not committed): convert each PDF with `pdfToEpub`, `integrity(...)`, print the lost words.
**Fixed (29 Nov, pushed):** two columns read line by line in turn where a display equation juts into the gutter (TeX's overfull
line, arvix1 p. 8 — its words were glued across the columns by the de-hyphenation): the reading order lays equations out by
their symbols' boxes and clips what only juts into a gutter to its own column (`toColumn`, gutters from the running lines). The
check now: arvix1 21 lost (pp. 2, 4, 6, 7, 9, 11, 12, 13, 14), 16 sentence words in formula pictures (p. 2's "ion field.
Since"; LaTeX's sin, cos, exp, min are set in the text font — not sentences, to be left out of that count); the test PDFs 2 lost
(two-column-paper's "e e"). MuPDF's own order is no reliable reference for `order` (the Federal Register's pp. 2 – 3: 0.59 / 0.72
against MuPDF, right against poppler).
**Fixed too (29 Nov, pushed):** `readPage` builds its spans from MuPDF's characters (`walk`): a span's box and baseline are its
visible characters' — the space MuPDF puts before a span carried the superscript's place (the text after it was read as raised,
the superscript as lowered); a piece on the line's baseline joins it whatever its box (TeX's extension font); a letter may step
back under an accent or a picture set just before it; a combining mark MuPDF gives before its letter goes after it (x⃗); TeX's
pieced arrows are one (⟶ ⟵ ⟹ ⟸ ⟷); a picture standing over a letter takes the letter and its marks (F̃^µν, whose tilde has no
Unicode); an inline picture is drawn with room above and below and keeps only its own ink (the tilde in the line above's
descenders, nothing of the neighbouring lines); spaces outside `<i>` / `<b>`; no space before an accent set over the next letter.
arvix1 p. 2 now: "…axion field. Since F<sub>µν</sub> [picture: F̃^µν] is odd under parity transformations (x⃗ ⟶−x⃗, where F ⟶ F and
F̃ ⟶−F̃), while the axion transforms as a →−a, …". The check: arvix1 14 words lost (pp. 7, 9, 12, 13, 14, 16, 18), the formula
pictures hold no sentence (sin, cos, exp, min are LaTeX's operator names — left out of that count now).
**Fixed too (29 Nov, later):** a plot's tick mark "joined" to a √ bar 340 pt away (the rule-joining step assumed pieces come left
to right; a thicker line sorts first) made a "table" over both columns of arvix1 p. 13 and swallowed the right column's line ends —
pieces of a rule are joined only where they meet; every rule is clipped to the clip path it is drawn under; inline formula pictures
are drawn at three times a Paperwhite's text size (about 170 px to the em), sharp in a large font. The check now: arvix1 **8 lost**
(p. 7 "aγγ circular", p. 9 "laser", p. 12 "technical", p. 14 "03 λl", p. 16 "turn", p. 18 "ho"), the formula pictures hold no
sentence; the test PDFs: two-column-paper's "e e" (2).
**Fixed too (29 Nov, later still):** a piece set at script size beside the text without a space is a raised or lowered mark (aγγ's
γγ); a radical's bar (a rule over the line's letters) is drawn into one picture with its √ and what stands under it (p. 14's
√(λL/π)); an inline picture keeps only the ink of its own expression — its dark components inside the drawn region that overlap it,
not a speck in another line's letters (an i-dot of the next line under the radical), with a soft 2-px edge. The check: arvix1
**2 lost of 11,041** (p. 7 "circular", p. 12 "technical"), no sentence word in a formula picture; two-column-paper's "e e" (2).
**Fixed too (29 Nov, evening):** a radical sign takes its radicand's baseline (TeX hangs it from its bar: its box stood in the
line above — "cir- √ cular", "(ê1 ± iê2)/2"), a page with a radical is read again with its rules and the bar says how far the
radicand goes ("√(Prx)", "√(N)η" — the bar over N only —, "rad/√Hz", "/√2"); no full-size glyph joins a line it stands over;
no space between an accent and its letter ("iê2"); a display-style fraction's numerator and denominator are one piece of a
formula, and two pieces of one display on a row (TeX's \qquad) one picture — (B8) "w0 ≤ Dmax/3.03, M = w0/wlaser" was text and
pictures in the wrong order. **The check now has a second half** (`symbolCheck` in tests/lib/epubwords.mjs): every two glyphs of a
formula that touch must stand side by side in the EPUB's text (raised marks stacked at one place: one of them is enough), and words
set wholly in maths fonts are left to it. arvix1: **0 words lost of 10,966, 0 of 861 maths pairs out of place**; 1 text word in a
formula picture (p. 14 "gamma"). PDF for Kindle's "drawn exactly" check compared sub-pixel glyph positions (a 1/50 px nudge: 0.4 →
8.8 of 255): it allows a pixel of give now (kindlepdf 68/68). **Then:** p. 4's display (16) "S^{1/2}_{θ,shot} = √(hc/2QE·Prx·λ)"
is one picture with its number — a line's size is that of glyphs on one baseline with every smaller glyph off it (two full-size
glyphs of eleven: "S1/2θ,shot" lost its raised marks), a tall radical's ink outside MuPDF's box is the formula's, not a figure,
and a fraction's parts are found by their baselines (the display's closing comma made the denominator's box start above the bar).
**Then (29 Nov, night):** a test paper of our own with the maths of arvix1 — `scripts/maths-paper.tex` → `bash scripts/make-maths-pdf.sh`
(pdflatex: `apt install texlive-latex-base texlive-latex-recommended texlive-fonts-recommended`) → `tests/fixtures/pdf/maths-paper.pdf`,
committed —, and the integrity check is in the unit suite (`pdf2epub` 123: every repository PDF lost 0 / no sentence word in a
formula picture / 0 maths pairs out of place; the paper's readings exact; epubcheck clean; `ARVIX=/path/arvix1.pdf` adds the
owner's paper). The check knows a glyph's level now (raised / lowered — `symbolCheck`) and that a letter is never split from its
mark by a picture; a single word of the text font in a display ("Gamma(N, 1)") is the formula's. The engine: a lowered mark
stacked under a raised one stays with its letter (P^{−1/2}_{rx} broke its line in two); the bracket after a lowered mark is
outside it; a maths letter alone sets its line's size (w_laser); a line with an equation's number is a display ((4) ran into its
paragraph); a space round a fraction in a line; TeX's long arrow with 3mu of overlap is one arrow; spaces round relations inside
one span. A mark of a mark is written inside it (e^{−βL_{path}}: "path" was raised with "−βL"). **arvix1: 0 words lost of 10,966, no
sentence word in a formula picture, 0 of 804 maths pairs out of place** (`ARVIX=…/arvix1.pdf node tests/unit.mjs pdf2epub`: 126/126).
**Then (3 Dec 2026): references clickable (#42c, pushed).** A list of references (lines that start [1], [2], [3] … — three in a
row whose entries read like references, or the label that goes on with the list of the part before) is an entry a paragraph
whatever its lines' indents (`toHtml`); the PDF's own links (`pageLinks`: hyperref's `#nameddest=cite.…`, resolved to the entry
whose label stands at the destination) decide which bracketed numbers are citations — each link once, a bracket only when every
number has its link (an interval [1, 2] stays text) —; a PDF without links: a bracket of numbers that are all entries' is a
citation of the next list after it (a chapter's own), not after a relation (`linkReferences`). Citations
`<a epub:type="noteref" href="p0017.xhtml#ref-2" id="cite-2-1">2</a>`, entries `<p class="ref" id="ref-2" epub:type="endnote">`
with the label `<a epub:type="backlink" href="…#cite-2-1">[2]</a>`; ids `ref-L-n` when two lists share numbers. A web address
LaTeX broke over lines reads whole (`urlGoesOn`). arvix1: 95 cited numbers linked, 69 entries, none left; the maths paper got
an interval, a 7th reference with a broken address (`scripts/maths-paper.tex`); unit `pdf2epub` 150 (with ARVIX), epubcheck clean.
**Then (3 Dec 2026): formulas in lines (#42b, pushed).** A formula in a line taller than a line and a half (2.2 em) or wider than 20 em
stands on a line of its own inside its paragraph (`img.own`, display: block), the sentence going on after it; smaller ones stay in the
line, sized in em. Each is described in characters as TeX writes it (alt="√(λL/π)", "1/2", "θ_{A→B→A}" — `texish`). **Found:** the
½ after "η =" was 2.34 em with the word "to" of the line above in it: a radical sign hangs from its bar, its box stood in the line
above and stretched the line's text band, so the picture took that line's ink — the band is now set by glyphs standing on the
baseline. **The check is stricter:** the report gives each line formula's baseline and size, and a word of another line inside it
— any length, any font — fails (the check let "to" through: it counted words of three letters and more). A fraction in display style
inside a sentence (`\dfrac`, added to the maths paper) is a picture of its own between the sentence's halves. Unit `pdf2epub` 159.
**Then (3 Dec 2026): DONE — to-do #42.** The e2e suite `epub` (61) converts the maths paper in the browser (links, back links, the
interval, entries whole, the formulas' descriptions and shapes, the display-style fraction, MuPDF reading the sentences whole,
epubcheck); docs: CLAUDE.md §3 "PDF → EPUB" ("As built for the integrity rule"), docs/BUGHUNT.md ("PDF → EPUB: the owner's integrity
rule"), todo.md #42 in Done with what is left to offer (a font carried in the book for marks a Kindle's font may lack — x⃗'s arrow —,
the paper's own footnotes as linked notes, author–year citations). The owner gets arvix1 and the maths paper converted by the tab, to
try on his Kindle.
**The owner was told** (chat, 29 Nov): small pictures stay inside the line,
em-sized (standard in a reflowable EPUB — Kindle, Kobo, Apple Books), tall ones on their own line with the sentence after; every
picture on its own line is one setting away if he wants it.
**Next steps, in order:** (a) the integrity check first — a unit-suite library that reads a PDF's words (MuPDF, the text fonts'
words, in reading order) and the EPUB's text + every picture's alt, and reports words lost, words inside pictures that are not a
figure / table / display equation, and order; run it on arvix1 and the repository's test PDFs (tests/fixtures/pdf) and record the
numbers before any change; (b) `readPage`: join the pieces of one printed line (same row by baseline, touching horizontally;
maths-extension glyphs by their x, never by their box) before anything else; (c) the display grouping never takes a piece
of a text line, nor a line with words of the text font; a picture-only piece inside a text row stays inline; (d) inline
expressions case by case as told to the owner (text where every glyph is accounted for; else a picture of exactly the expression
— letter, accent and scripts together — in the line, em-sized, alt = its text; taller than ~1.5 lines: its own line, the sentence
after it); (e) references [n] → EPUB 3 noteref links to the bibliography (the PDF's own links first — `page.getLinks()`,
`#nameddest=cite.…` —, else by number), entries with back links; (f) a generated test PDF (inline maths, accents, arrows, citations)
for unit + e2e, epubcheck clean, docs (CLAUDE.md §3, BUGHUNT, WASM-AUDIT, todo Done), push. The page splitting stays as it is.
**Paused: Handwriting Analysis (#103)** — see the block below ("29 Nov 2026 — new to-do #42"); then the Social Media Sizer (#92),
then groups 4 – 7 of the suggested order.

## ▶ NOW — 26 Nov 2026, morning (read this first)
**▶▶▶▶▶ 29 Nov 2026 — new to-do #42 (owner): PDF → EPUB keeps inline maths whole in the sentence and makes the
references clickable** — written in todo.md with the owner's words, what goes wrong in arvix1.pdf and the plan; waiting
(the to-do rule: not started). **Then the owner said go (29 Nov 2026): "do what you have to do to fix the broken inline math …
my 100% requirement is that the integrity of the inline expressions should not SUFFER, but the reflow text around it should be
normal text that can be reflowed"** — to-do #42 is IN PROGRESS now, case by case: an expression as text where it is exact
(every glyph checked off), else a picture of it in the line (about a line high) or on a line of its own (taller), never a word of
the sentence in a picture; checked against the PDF's words. **Paused for it: Handwriting Analysis (#103)** — the engine
(`wasm/imgproc/hand.c`, `handMeasure` in `src/wasm/imgproc.ts`), the test pages' script (`scripts/make-hand-pages.py`, its photos
deterministic — `python3 scripts/make-hand-pages.py` makes `tests/fixtures/hand/`, committed on 3 Dec 2026) are pushed as work
in progress; the debug harness `zzhand.test.mjs` is not (scratch suites live in the session's scratchpad, never in tests/unit). Open there: the x-height's truth for fonts whose
letters dip below the baseline (Dancing Script: the ink's 3.0 mm against the engine's 2.56 and the outline's 2.37), dancing-ruled's
words 172 / 206 since the rules keep ink darker than themselves (joined 1.00 / 1 and its loops right now), homemade and shadows
one or two lines too many, the stroke width 10 – 35 % high. Then the Social Media Sizer (#92).
**▶▶▶ 28 Nov 2026, later — DONE: the owner's "finish off the Small choices"** (the choices listed after to-do #40):
(1) the EPUB Reader remembers every book switched on until forgotten (at most 1,000) and (2) page turns keep the place without
a settings file each — both kept as built (CLAUDE.md §3 EPUB Reader); (3) **sqlite3, bz2 and lzma in the Python tab — DONE**
(SQLite 3.54.1, bzip2 1.0.8, liblzma 5.8.4 in python.wasm; CLAUDE.md §5.1m; unit python 223, e2e 90); (4) **the Cartoonizer's anime
looks — DONE** (AnimeGAN v2's Hayao, Shinkai, Paprika and the face portrait v2 on ONNX Runtime Web, the pixels in and out in
imgproc.wasm's C; CLAUDE.md §3 Cartoonizer; unit `anime` 28, e2e `cartoon-anime` 25). The site: 668.3 MB of the 1 GB.
**The Windows check:** run 19 (the 56 suites built since run 18) 2,758 / 2,772 — 14 fixed in b3f7adb; run 20 (those 14) 580 / 586 —
the Cartoonizer's WebGL probe (TF.js's context is refused where Chrome draws in software only), the Settings page's private window
(Chrome on Windows does not show it as one — the suite says what the browser shows now), a dark-theme contrast check to read
(the colours are named now), two waits under load; docs/BUGHUNT.md "Windows check, run 20"; **run 21** (the changed suites, the
anime looks, Python, lazy loading) **1,346 / 1,346** — its notes: Chrome 158 shows no private window (the Settings page then treats it
as a normal one; no crash on Windows), the contrast failure was a 150 ms fade measured half-way (axe waits now). **Run 22**
(the Windows check's new Linux job, `linux: true` — Google Chrome 158 on Ubuntu): Settings and the anime looks 122 / 122; Chrome 158 on
Linux does not close itself when a private window reads the folder back (only Chromium 153 does). **▶▶▶▶ 28 Nov 2026, evening — IN PROGRESS: the owner's "Ok go ahead with the order you suggest"** — the seven groups of the
suggestion (docs/potentials.md "Suggested order", ≈ 2 MB in all; the size given with it), in order: 1 World Radio (116), Wallpapers
(115), NASA Image Explorer (114) → 2 screenshots and scams (87, 113, 76, 82, 83, 101) → 3 the camera round 2 (100, 80, 98, 103, 92)
→ 4 frames of a video (99, 17, 85, 64, 6) → 5 making documents (72, 97, 18, 90, 91) → 6 India first (111, 30, 31, 34) → 7 folders
on a PC (102, 112, 20, 63). The bigger ones (U3, 4, 2, 55) wait for their own size check. Picking group 1 approves its data hosts;
this environment's network allows them since 28 Nov (radio-browser de1 / de2 / all, Wikimedia, Met, AIC, Cleveland, NASA). Each app
committed and pushed when done and taken off potentials.md. **World Radio (116) — DONE** (`worldradio`, Media, PC + mobile: Radio Browser's
stations, India first; the site's player (two decks since to-do #41, so the lock screen's card stays through Next) — skips a station that does not play and says why, the lock screen,
the sleep timer —; favourites in the Settings; "Keep playing in other apps" with a small player on the other pages; no hls.js — the owner's
browsers play HLS; CLAUDE.md §3 "World Radio"; unit `radio` 47, `settings` 46; e2e `worldradio` 82; the sweeps — settings, no-external,
lazy, every-tab, a11y, touch-targets, scroll-focus, other-device, junk-files, engine-download, camera, os, shell — green; 31 KB, the site
668.3 MB). **Wallpapers (115) — DONE** (`wallpapers`, Images, PC + mobile: Wikimedia Commons' Picture of the Day and featured pictures, the
Met's and the Art Institute's public-domain paintings — Cleveland left out: its picture server lets no page read a picture —; a wallpaper of
the screen's exact pixels, the crop on the faces (BlazeFace) or the busiest part (imgproc's new `p_busy_window`), the credit in the JPEG;
CLAUDE.md §3 "Wallpapers"; unit `wallpapers` 48, `imgproc` 79; e2e `wallpapers` 86; the sweeps green; 34 KB, the site 668.4 MB).
**NASA Image Explorer (114) — DONE** (`nasa`, Images, PC + mobile: NASA's library by words, topics, kind, years and centre; a picture as a
wallpaper by the Wallpapers' maker, now shared — `src/lib/wallmaker.ts` —, the original downloaded; a video played with its captions; NASA's files
read at its bucket's own address, `s3.amazonaws.com/images-assets.nasa.gov/` — its file server sends no CORS header —; APOD left out: it needs a
key; CLAUDE.md §3 "NASA Image Explorer"; unit `nasa` 36, e2e `nasa` 58, `wallpapers` 86; the sweeps green; 17 KB). **Group 1 is done.**
**Group 2 (screenshots and scams): Long Screenshot Stitcher (87) — DONE** (`stitch`, Images, PC + mobile: screenshots of a chat or a page in any
order → one tall picture; imgproc.wasm's `stitch.c` places every two — votes, then the best stretch of matching rows, bands that stay put left out, a
quarter of a row —, the order by itself, joined where their pixels agree, the bars once or left out, a forwarded copy matched at its own size;
CLAUDE.md §3 "Long Screenshot Stitcher"; unit `stitch` 106, e2e `stitch` 32; 43 KB). **Screenshot Annotator & How-To Guide (113) — DONE**
(`annotate`, Images, PC + mobile: arrows, boxes, circles, numbered steps, text, highlighter, pen, hidden areas burnt in — pixelated on a random grid
with noise (imgproc `p_mosaic_rect`), blurred or Solid —, crop, undo / redo, mouse, finger and keys; several pictures with captions → a PDF (MuPDF's
HTML layout, a step never split from its picture) or one tall picture; the Screenshot tab's "Annotate" hands a shot over; CLAUDE.md §3 "Screenshot
Annotator & How-To Guide"; unit `annotate` 80, e2e `annotate` 78 + the Screenshot suite's hand-over; 44 KB). **Screenshot Finder (76) — DONE**
(`finder`, Images, PC + mobile: hundreds of screenshots and photos, or a folder on a PC (File System Access, `webkitdirectory`, a folder dropped), read on
the device by a pool of Tesseract readers in the sparse-text mode (three on a PC, one on a phone), each picture made ready by imgproc.wasm (a dark
screen turned light, the document clean-up; screenshots with Sauvola's thresholds — measured 96.0 → 99.6 % of the test screenshots' words); the words
searched as they are typed by our C in textcore.wasm (`find.c`: together or apart, numbers read in groups, the OCR's slips, one slip of the keyboard,
a long code with one OCR slip), the words found marked on the picture, dates from the file names, a viewer, all the text saved; CLAUDE.md §3 "Screenshot
Finder"; unit `finder` 77, e2e `finder` 77 + the camera sweep; 44 KB, the site 668.5 MB). **Is This Screenshot Real? (82) — DONE**
(`realcheck`, Security, PC + mobile: a JPEG's stored DCT coefficients read by our jpegcoef.wasm (libjpeg-turbo 3.1.3's coefficient reader + our
C) — an earlier save and its quality (JPEG ghosts), the parts not saved like the rest —; a PNG that was a JPEG (imgproc's ghosts in its pixels);
copied areas in photos; the preview inside the file against the picture; ExifTool's editors; the OCR's weekday / date / clock / UPI reference /
amounts; "signs, never a proof" and "only your account proves a payment"; no camera (exempt); measured on 647 files — an earlier save on 243 / 251
JPEGs and 152 / 152 PNGs, never on a single save; the edited part on 86 / 119 and 50 / 76 (missed where the two saves are close), an area on none
of the 418 unedited; CLAUDE.md §3 "Is This Screenshot Real?"; unit `realcheck` 95, e2e `realcheck` 42 + the sweeps; 0.2 MB, the site 668.7 MB).
**28 Nov 2026 — the owner asked for mobile-only apps on the phone's hardware:** 62 suggested as round 11 of docs/potentials.md
(#120 – #181; the camera and its light, the microphone, motion, location, Bluetooth, NFC, the battery) — waiting for the owner's pick, none
built; with them the owner's rule that an app says plainly when the phone lacks what it needs (CLAUDE.md, the 📱 note at the top).
Then, at the owner's word the same day: round 12, infrared (#182 – #186 — a page cannot reach a phone's IR blaster; the camera, ToF depth,
a headphone-socket dongle and USB-C thermal cameras it can), and round 13, a song recogniser (#187 a recognition service — Shazam's has no
public API —, #188 your own songs on the device). Waiting for the owner's pick. And round 14, India — government sites, Aadhaar,
PAN and other Indian services (#189 – #212: offline readers of e-KYC, Form 16 / AIS, EPF passbooks and statements; the papers offices ask for; IFSC and
PIN finders on the data already on the site; small savings, gratuity, exam ages, vaccination; the camera; official links) — waiting for the owner's pick. Round 15, world religions
(#213 – #228: prayer times, the crescent, Panchang, anniversaries by religious calendars, the Parsi calendar and gahs, Sikh, Christian, Jewish,
Buddhist, Jain and Bahá'í calendars, a festivals calendar, a bead counter, public-domain sacred texts, places of worship, visiting customs) —
waiting for the owner's pick. Round 16 (29 Nov 2026), location — mobile only (#229 – #246: a GPX tracker, Window Seat, Route Watch, a
dashcam, Wikipedia and nature round you, planes overhead, a peak finder, talking surroundings for the blind, pointing to any place and
finding each other, a GPS treasure hunt, compass darts, a geotag camera, a waypoint logger, altitude for treks, true north, solar time, a
location test; round 11's #159 – #172 not repeated) — waiting for the owner's pick.
**Scam & QR Check (83) and Clean Link (101) — DONE 28 Nov 2026** (`scamcheck`, `cleanlink`, Security, PC + mobile) on one link checker,
devcore-links.wasm (`wasm/devcore/src/links.rs`, feature `links`, 1.9 MB): ClearURLs 1.28.0's cleaning ported (its rules pinned at 7c30a16), the
product rule (Amazon /dp/, Flipkart /p/ with its variant), the PSL (psl 2.1.266), UTS #39 look-alikes (unicode-security 0.1.3, Unicode 18), brands
(YouTube its own), the wording of scam messages read with links and UPI IDs masked, pay-first-to-receive, UPI links (₹4,999). Scam & QR Check: a
message, link, UPI ID or QR code (a picture, Paste image, the camera) → a verdict, the message marked, the signs, each link's real site and what it
imitates, what to do (1930, cybercrime.gov.in, Chakshu). Clean Link: links without their tracking parts, redirects unwrapped and where they lead,
a text with clean links, a scam's link handed to Scam & QR Check. CLAUDE.md §3 "Scam & QR Check", "Clean Link"; unit `links` 40 (815 links cleaned
as ClearURLs' own code cleans them — `tests/lib/clearurls-ref.mjs`; the PSL as publicsuffixlist reads it; skeletons as Unicode 18's confusables and
ICU make them; 42 links, 20 messages); e2e `scamcheck` 42 (QR pictures by `scripts/make-scam-qr.py`), `cleanlink` 35; the site 670.7 MB.
**Group 2 is done.** **To-do #41 (World Radio's lock-screen card after Next) — DONE 28 Nov 2026** (two `<audio>` decks; e2e worldradio 90,
settings 96). todo.md has no open item left.
**Group 3, the camera round 2 (docs/potentials.md, "Suggested order"): #100 Magnifier — DONE 29 Nov 2026** (`magnifier`, Everyday, PC + mobile:
the camera's own zoom and light where the browser gives them, digital zoom beyond, Freeze, looks for reading drawn by the browser's filters and,
in a picture saved, by imgproc's new `p_look`; CLAUDE.md §3 "Magnifier"; unit `imgproc` 104, e2e `magnifier` 69 + the sweeps; 14 KB, the site
670.7 MB). **#80 Measure from a Photo — DONE 29 Nov 2026** (`measure`, Everyday, PC + mobile: an A4 sheet, a bank card, a note or a tile in the
photo found by the page finder or from one tap (imgproc's new `measure.c`: `p_seed_quad`, `p_snap_quad_in`), lengths, width × height (a screen's
size), areas, each with its 95 % range; the surface drawn straight; CLAUDE.md §3 "Measure from a Photo"; unit `measure` 62, e2e `measure` 51 + the
sweeps; 55 KB, the site 670.8 MB). **#98 Old Photo Album Scanner — DONE 29 Nov 2026** (`album`, Images, PC + mobile: one print shot from a few angles,
the shots lined up and joined without their glare; several prints in one photo or scan, each found, drawn straight and saved; faded colours
restored — imgproc's new `album.c`; CLAUDE.md §3 "Old Photo Album Scanner"; unit `album` 42, e2e `album` 35 + the sweeps; 95 KB, the site
670.8 MB). **Next:** 103 Handwriting Analysis, then 92 Social Media Sizer.
**▶▶ 27 Nov 2026 — DONE: the owner's "Go ahead with all items in todo" (to-do #33 – #36), each committed and pushed:**
**#36** (the start page's note of the other device's apps), **#34** (Watermark: the first page of a document with or without
the mark), **#33** (Cartoonizer: how cartoony, in grades), **#35** (Text Diff: Side by side, the lines of a change paired by the
engine — our `pair_lines` in textkit-diff.wasm —, Previous / Next change round and round; CLAUDE.md §3 Text Diff).
**Then the owner's "Continue building out everything in todo.md": #37 DONE** (a "Paste image" button in the OCR and the
Photo Dictionary, on PCs and phones — `src/lib/clipimage.ts`, `imageInput(…, { paste: true })`; CLAUDE.md §3 OCR). todo.md
has no open item. The potentials list was shown to the owner, and at the owner's request (27 Nov 2026) Claude suggested an
order in four groups ("Suggested order" at the top of `docs/potentials.md`). **Next:** wait for the owner's pick; the size
check for each app picked, then build. **▶ 27 Nov 2026 — IN PROGRESS: the owner's "Go ahead with group 1"** (potentials
#96 Book Page Flattener, #110 Newspaper Clipper, #109 PDF for Kindle, #71 EPUB Reader, #106 Articles → Kindle, #14 PDF /
EPUB → Audiobook; then the flattener as a step of the OCR and the Photo Dictionary, measured). Size check, measured: #106's
dom_smoothie 0.20.0 as our own wasm build 1.07 MB (0.40 MB gzipped); #96 / #109 own C, tens of KB; the others nothing new —
563.5 → about 564.6 MB of the 1 GB. Order: #96 first. Each tab committed and pushed when done, and taken off potentials.md. **#96 Book Page Flattener — BUILT (27 Nov 2026):** the tab `bookflat` (Images, PC + mobile; CLAUDE.md §3 "Book Page
Flattener"), engine `wasm/imgproc/flatten.c` in imgproc.wasm (page-dewarp's method in C, measured against Leptonica's
dewarp and page-dewarp itself: docs/WASM-AUDIT.md 179), steps `src/lib/bookflat.ts`, unit `bookflat` 58 (ground truth of
`tests/fixtures/books/`, made by `scripts/make-book-photos.py`), e2e `bookflat` 29; taken off potentials.md. **Then, the same
day (measured against the ground truth and the OCR): the lens** (EXIF, else the main camera; a "Camera lens" choice — a
zoomed photo was skewed by up to 7 %), **the page drawn along the paper** (0.58 → 0.38 % off), **where a page ends** (the
paper's edges and specks of the table were taken for words; the page reached into the table; a spread's pages reach the
gutter) — unit `bookflat` 106, e2e 37; OCR of 16 photos 90.7 → 92.4 %. **#110 Newspaper Clipper — BUILT (27 Nov 2026):** the tab `clipper` (Images, PC + mobile; CLAUDE.md §3 "Newspaper
Clipper"): the page found, straightened, **sharpened** and read by Tesseract laid out as a page — again sharper when its
layout went wrong (columns lost next to a picture, soft text taken for vertical text: both measured, both fixed); headlines
by the width of their letters; a story from its headline (core boxes, rows of columns, the XY-cut on block gaps); the tall
picture, the A4 PDF cut between lines, the text with "Read aloud" (`src/lib/handoff.ts` → Text-to-Speech). Measured with
`node scripts/measure-clipper.mjs DIR` (photos of `scripts/make-newspaper-photos.py`): 93 of 127 stories clipped whole on 16
photos. Unit `clipper` 156, e2e `clipper` 48 (+ the camera sweep's entry); docs/WASM-AUDIT.md 180, docs/BUGHUNT.md; taken
off potentials.md. With it, **the start page's icons split in two** (it had reached 181 KB of its 180: `scripts/gen-icons.mjs`
— the start page's 183 icons, the tabs' own 99 with the first tab; 167 KB now; the lazy suite fails on an icon missing in any
tab's first view; CLAUDE.md §4). **#109 PDF for Kindle — BUILT (27 Nov 2026):** the tab `kindlepdf` (Documents, PC + mobile;
CLAUDE.md §3 "PDF for Kindle"): a page's regions by the XY-cut (title, each column, a figure across), each cut between lines
(our C in imgproc.wasm, `wasm/imgproc/kindle.c`) into pieces on pages of the Kindle screen's shape, "p. 3 · 2 of 4" on each;
the pieces vector — the page as a Form XObject clipped to the piece, the text outside it removed by MuPDF's redaction (big
rectangles a character's height off, bands through the centres of the nearer outside characters); scans as greyscale
pictures. Unit `kindlepdf` 68 (fixtures of `node scripts/make-kindle-pdfs.mjs`: every line once in order, figures, formulas,
tables whole, every vector piece the page's pixels at 3 px/pt), e2e `kindlepdf` 36; docs/WASM-AUDIT.md 181; taken off
potentials.md. **#71 EPUB Reader — BUILT (27 Nov 2026):** the tab `ebook` (Documents, PC + mobile; CLAUDE.md §3 "EPUB Reader"): EPUB, MOBI,
FictionBook, comics (CBZ, CBT; CBR / CB7 through 7-Zip), plain text and web pages, laid out and drawn by MuPDF in the tab's
worker; contents, Go to page, Back, two pages side by side on a wide window, keys / taps / swipe / wheel, search, selection with
Copy, the look (Literata — new TTFs, 1.0 MB —, Serif, Sans, the book's own; size, line spacing, margins, justified, the book's
styles; Light / Sepia / Dark / Black), the place kept, reading mode, Read aloud → Text-to-Speech, DRM refused in words. Unit
`ebook` 148, e2e `ebook` 59 (+ the site-wide sweeps); fixtures `python3 scripts/make-ebooks.py`; docs/WASM-AUDIT.md 182;
taken off potentials.md. **Question for the owner (later, not blocking):** keep the place in a book between visits, as
Favorites are? (hard rule 1.) — **Settled:** to-do #40 (28 Nov 2026, f1f92ab) — "Remember book" keeps a book's place between visits. **#106 Articles → Kindle — BUILT (27 Nov 2026):** the tab `articles` (Documents,
PC + mobile; CLAUDE.md §3 "Articles → Kindle"): web articles saved on the device — Chrome's / Edge's single file (.mhtml;
Chrome on Android saves pages so), Safari's web archive, a page saved "complete" with its folder, HTML only, a text file, a
pasted selection — made into one EPUB for Send to Kindle: the article alone (Mozilla Readability's algorithm, dom_smoothie
0.20.0 as our own wasm build `wasm/article` — the author's npm build 0.16.0 is Node-only and four releases behind, with
faults 0.17 – 0.20 fixed: docs/WASM-AUDIT.md 183), its pictures from the saved files (WebP / SVG / large ones drawn again),
title, author, site, date; a contents page for several, a cover; "Read it here" opens it in the EPUB Reader. Unit `articles`
198 (the MHTML and web-archive readers held to Python's email package and plistlib, four made-up pages saved four ways —
`scripts/make-article-pages.py`, Chrome's own MHTML by `scripts/make-article-mhtml.mjs` —, epubcheck), e2e `articles` 49
(the article held word for word to Mozilla's Readability.js in the browser's DOM; MuPDF reads every sentence of the EPUB);
taken off potentials.md. **#14 PDF / EPUB → Audiobook — BUILT (27 Nov 2026):** the tab `audiobook` (Documents, PC + mobile;
CLAUDE.md §3 "PDF / EPUB → Audiobook"): a book (EPUB, MOBI, FictionBook, text, a web page, a PDF through the PDF → EPUB engine)
read into tracks — one per chapter of its contents, else its headings, else parts of about 17 minutes; footnote marks, notes,
pictures, running heads, page numbers and a contents page left out — each said by the Text-to-Speech tab's voices (Kokoro,
Piper; their engine shared since: `src/lib/speech.ts`) straight into an MP3 stream with ID3 tags and the cover (our LAME in
audio.wasm, `a_mp3s_*`, gapless); one to four speech engines at once on a PC; the MP3s kept in the page (a zip with a playlist)
or saved into a folder as they are made — a folder that holds some is carried on from. Unit `audiobook` 61 (every word of
every test book in order — `python3 scripts/make-audiobook-books.py`), `audio` 64 (the stream byte for byte the one-shot file,
mutagen, FFmpeg); e2e `audiobook` 55 (real MP3s read back by ffprobe, FFmpeg and Whisper — `pip install faster-whisper`);
docs/WASM-AUDIT.md 184; taken off potentials.md. **#72 the flattener as a step of the OCR and the Photo Dictionary — DONE (27 Nov 2026), and with it group 1:** in the shared
reading path (`src/lib/readpage.ts`: `bookPages`, `isBook`, `bendOf`, `stackPages`; `BOOK_DEFAULT` = 'auto'; CLAUDE.md §3 OCR,
"Books"): a photo of an open book has its pages drawn flat before it is read, a spread's left page above its right one; a
spread read unsurely and a single page are read the usual way too and the better kept; the lens from the photo's EXIF.
Measured with the tabs' own code (`node scripts/measure-ocr.mjs SET --prep read --paddle`; variants `+noflat`, `+flatall`,
`+nolens`): open books 90.2 → 93.2 %, thick books 53.7 → 88.0 %, ultra-wide 84.9 → 96.0 %, 2× close-ups 63.9 → 67.3 %, the
fixtures 82.4 → 98.3 %, the 390 flat photos (Kindle, newspapers, documents, watermarks) unchanged — no photo worse. Unit
`readpage` 70, e2e `ocr-books` 25 (+ ocr, photodict, camera, paste-image, lazy). **Group 1 is complete** (potentials.md).
**▶ 27 Nov 2026, evening — IN PROGRESS: the owner's "Okay, go for it. Build out all the groups, all the remaining groups in
whichever order you feel best."** — groups 2, 3 and 4 of the suggested order (docs/potentials.md), sized there (about 62 MB
new in all, nearly all draw.io: the site ≈ 564 → 626 MB of the 1 GB); each app's size measured as it is built (an app much
bigger than said: stop and ask). **Order chosen:** group 2 — #84 Number Detective, #61 PDF Redact, #93 Safe ID Copy, #3 Make
PDF Searchable, #15 PDF Compare, #16 PDF Tables → Excel; then group 4 — #88 Router Sticker → Wi-Fi QR, #89 Visiting Card →
Contact, #77 Paper Deadlines → Calendar, #78 Bill Splitter by Photo, #81 Camera Reader; then group 3 — #73 World Clock, #10
Spell Checker, #1 Image to SVG with #117 Clipart Maker, #75 SliceDiceGrapher (covering #25 Chart Maker), #54 Diagram Editor.
Each app: its tab, unit + e2e suites, docs, taken off potentials.md, committed and pushed. **#84 Number Detective — BUILT (27 Nov
2026):** the tab `numcheck` (Codes & Files, PC + mobile; CLAUDE.md §3 "Number Detective"), engine devcore-ids.wasm (our Rust, 1.1 MB
with India Post's PIN directory, RBI's IFSC list, libphonenumber's Indian rules, the ISBN ranges …; `scripts/make-ids-data.py`), unit
`numcheck` 68 (8,503 answers of stdnum / libphonenumber / vininfo — `scripts/make-numcheck-reference.py` —, credit-card-type, second
readings of the PIN directory and the GS1 prefixes), e2e `numcheck` 33; docs/WASM-AUDIT.md 186. **#61 PDF Redact — BUILT (27 Nov
2026):** the tab `pdf-redact` (Documents, PC + mobile; CLAUDE.md §3 "PDF Redact"): the places found by devcore-ids `ids:scan` in each
page's text, by Tesseract in scanned pages and by zxing-cpp (QR codes); comments and form fields baked first; MuPDF's redaction in
two passes (a band through each line for the text — a box over solid-set lines took the neighbours' letters —, then pictures'
pixels, drawings and a black box); hidden places removed; the saved file read again. Unit `redact` 26, e2e `pdf-redact` 45 (read
back by MuPDF, poppler, pypdf, zbar); fixtures `python3 scripts/make-redact-pdfs.py`; docs/WASM-AUDIT.md 187. With it,
`src/lib/ocr.ts` hands Tesseract.js the picture's PNG bytes itself (a tab left during its start-up gave an uncaught error).
**#93 Safe ID Copy — BUILT (27 Nov 2026):** the tab `idcopy` (Documents, PC + mobile;
CLAUDE.md §3 "Safe ID Copy"): photos (the card found by the Doc Scanner's finder and straightened with a margin; read by the OCR's
reading path) or an e-Aadhaar PDF (password; its text, or the OCR for a picture page) → the first 8 digits of each Aadhaar number
and the first 12 of a VID under "XXXX XXXX", a QR that holds the number covered, "For … only · date" stamped across, a PDF of
pictures or one picture. Unit `idcopy` 36, e2e `idcopy` 34 (+ camera sweep); fixtures `python3 scripts/make-id-photos.py`;
docs/WASM-AUDIT.md 188. **#3 Make PDF Searchable — BUILT (27 Nov 2026):** the tab `pdf-ocr` (Documents,
PC + mobile; CLAUDE.md §3 "Make PDF Searchable"): pages without text found upright (turned by /Rotate, or their words written
along their lines), read by the OCR's reading path never straightened (`readPage`'s new `straighten: false`), their words written
as invisible text (`src/lib/searchable.ts` + `stampPage`), the password kept. Unit `searchable` 28, e2e `pdf-ocr` 50; fixtures
`python3 scripts/make-searchable-pdfs.py`; docs/WASM-AUDIT.md 189. **With it, the tabs' own styles moved beside them**
(`scripts/split-tab-css.py`: the start page 184 → 154 KB of its 180 KB budget; CLAUDE.md §4). **#15 PDF Compare — BUILT (27 Nov
2026):** the tab `pdf-compare` (Documents, PC + mobile; CLAUDE.md §3 "PDF Compare"): two PDFs' words compared (textkit-tokens.wasm,
the patience algorithm chosen by measurement; our sliding, clean-up and moves), the changes listed and marked on both versions'
pages side by side (scrolled together; one at a time on phones), Previous / Next, both PDFs saved with the changes as comments,
scanned pages through the OCR. Unit `pdfcompare` 45, e2e `pdf-compare` 44; fixtures `python3 scripts/make-compare-pdfs.py`;
docs/WASM-AUDIT.md 190. **#16 PDF Tables → Excel — BUILT (27 Nov 2026):** the tab `pdf-tables` (Documents, PC + mobile; CLAUDE.md §3
"PDF Tables → Excel"): our table finder in textcore.wasm (`wasm/textcore/table.c`: ruled grids and columns that line up — MuPDF's own
`table-hunt` lost columns on every test PDF, docs/WASM-AUDIT.md 191), tables over pages joined, amounts and dates typed, dates in
the .xlsx shown as printed (sheet.wasm), scanned pages through the OCR, a table drawn by hand. Unit `pdftables` 71 (pdfplumber,
openpyxl, LibreOffice), e2e `pdf-tables` 32; fixtures `python3 scripts/make-table-pdfs.py`. **Group 2 is done.** The stylesheet
split was checked tab by tab: 370 screenshots (every tab, PC and phone) before and after, the only differences random values,
timers and anti-aliased pixels. **#88 Router Sticker → Wi-Fi QR — BUILT (27 Nov 2026):** the tab `wifiqr` (Codes & Files, PC +
mobile; CLAUDE.md §3 "Router Sticker → Wi-Fi QR"): the label read by the OCR's reading path with the camera helpers' options
(`src/lib/snaptext.ts` `SNAP_READ`: both layouts, a small thing kept against the whole photo; `linesOf`: lines cut at wide gaps), its
keys read (`src/lib/wifilabel.ts`; the admin login and the WPS PIN set aside), a QR code on the label read exactly, an unsure name or
password line read again by PaddleOCR; the Wi-Fi code and a card for guests (`src/lib/qrdraw.ts`). Unit `wifiqr` 40 (the photos through
the reading path in Node: `tests/lib/snapread.mjs`), e2e `wifiqr` 24 (zbar reads every code); fixtures `python3 scripts/make-snap-photos.py`
(also the photos of the four tabs to come). **#89 Visiting Card → Contact — BUILT (28 Nov 2026):** the tab `visitcard` (Codes & Files,
PC + mobile; CLAUDE.md §3 "Visiting Card → Contact"): the card read the camera helpers' way (dark cards turned over), its wording
sorted into a contact (`src/lib/visitcard.ts`: e-mail, websites, numbers with their labels, the address by its parts, the name — an
e-mail address agreeing with it —, the company — its domain —, the title), the numbers by devcore-ids.wasm's new `ids:tel`
(libphonenumber's rules for India; a card from abroad: its own calling code first), a vCard / MECARD QR code on the card read exactly,
unsure lines read again by PaddleOCR's recogniser alone (`src/lib/snapsecond.ts`, shared with the Wi-Fi tab); vCard 3.0 files, the
contact's QR code, several cards, a card's other side. Unit `visitcard` 80 (eight card photos through the reading path in Node; vobject
reads the files), e2e `visitcard` 30 (zbar and vobject). **#77 Paper Deadlines → Calendar — BUILT (28 Nov 2026):** the tab `deadlines`
(Everyday, PC + mobile; CLAUDE.md §3 "Paper Deadlines → Calendar"): a paper read the camera helpers' way (a date's line Tesseract was
unsure of read again by PaddleOCR), its sentences (Tesseract's blank lines inside them, "Rs." no end), its dates (day first; month first on
request; no year: after the paper's date), what each is for (a deadline, an event with its time, the paper's own date), deadlines counted
from another date, amounts; reminders saved as iCalendar (`src/lib/deadlines.ts`); a message's text can be pasted. Unit `deadlines` 58
(dateutil's readings of 80 dates; vobject reads the file; the three papers through the reading path in Node), e2e `deadlines` 21.
**#78 Bill Splitter by Photo — BUILT (28 Nov 2026):** the tab `billsplit` (Calculators, PC +
mobile; CLAUDE.md §3 "Bill Splitter by Photo"): a restaurant bill read the camera helpers' way (an amount's line Tesseract was unsure of
read again by PaddleOCR), its items, charges and total (`src/lib/billsplit.ts`; what does not add up said), a chip per person for who had
each item, a tip; the split by mathcore's new `m_bill_split` (exact shares, the cumulative columns rounded by the largest remainder —
every share within a paisa of the exact one); a UPI code for each to pay the one who paid; the split copied as text. Unit `billsplit` 34
(an exact BigInt reckoning over 3,000 random bills; the photo through the reading path in Node), e2e `billsplit` 20 (zbar reads the codes;
axe in both themes). **#81 Camera Reader — BUILT (28 Nov 2026):** the tab `camreader` (Text, PC +
mobile; CLAUDE.md §3 "Camera Reader"): a page photographed (the OCR tab's reading path and options) → its paragraphs and pieces (sentences;
a line that stands alone — an address, a menu's item and price, a label; headings by their type size, `emOf`; list items) → read aloud by
the Text-to-Speech voices (Kokoro, Piper — one request a piece, three ahead, on one AudioContext) or the device's own, the piece being heard
marked by the sound's clock; printed matter made speakable (rupees, medicine units and doses, dates, times, phone numbers and PIN codes;
`src/lib/readertext.ts`); pause, Back, Next, a tap on a sentence, speed, text size; Copy; the text handed to Text-to-Speech. Unit
`camreader` 33 (the four papers and a two-column newsletter through the reading path in Node), e2e `camreader` 26 (Whisper hears the
leaflet, the medicine leaflet and the letter). **Group 4 is done. Group 3:** **#73 World Clock — BUILT (28 Nov 2026):** the tab
`worldclock` (Everyday, PC + mobile; CLAUDE.md §3 "World Clock"): live clocks for 2,149 GeoNames cities and every zone — a dial and the
digits ticking by the second, the date and day against yours, the offset, the zone line (EST, BST, IST · CLDR's names), sunrise and sunset
(mathcore's new `m_sun`, held to astral 3.2 within 0.5 ms on 15,624 events), day or night, the next clock change (found to the second;
all 389 changes of 2026 – 2027 in 357 zones as zoneinfo gives them); the owner's seven first, six more sets, the search (textcore: other
names, zones by abbreviation, name and offset), Undo, move, remove, 12 / 24 h, look ahead ±12 h; the list in the address. Unit
`worldclock` 39, e2e `worldclock` 55. **#10 Spell Checker — BUILT (28 Nov 2026):** the tab `spell` (Text, PC + mobile; CLAUDE.md §3
"Spell Checker"): our build of Hunspell 1.7.6 (hunspell.wasm, 0.66 MB — the existing builds give other suggestions or cut them short) with
SCOWL's American and British dictionaries and our 412 words of Indian English; the marks under the text, the walk (Change, Change all,
Ignore, Ignore all, Add, a word typed, Previous / Next round and round, Undo), Paste, Open, a file dropped, Copy, Download under the
file's name; **its suggestions in our order** (`wasm/hunspell/rank.hxx`: wordfreq's frequencies, a weighted edit distance, the
dictionary's table of misspellings — fitted on half of codespell's list of misspellings: the right word first 86.3 → 89.6 %, capitalised
81.9 → 89.5 %, classic misspellings 80.2 → 89.3 %). Size, measured: 1.8 MB on the site (the module and two dictionaries); the frequency
list is the Photo Dictionary's. Unit `spell` 51 (the module against the native build, list for list), e2e `spell` 65. **#1 Image to SVG + #117 Clipart Maker —
BUILT (28 Nov 2026):** the tabs `tosvg` and `clipart` (Images, PC + mobile; CLAUDE.md §3 "Image to SVG", "Clipart Maker"): VTracer 0.6.5 as our
vtracer.wasm (0.17 MB — byte for byte the native tool's, built on musl), Potrace 1.16 (esm-potrace-wasm, 0.08 MB), U²-Net small (rembg's u2netp,
4.6 MB, on ONNX Runtime Web — held to rembg's own steps), imgproc's `flat.c` (greedy k-means++ in CIE Lab, masks, black and white, DoG ink
lines); pipelines `src/lib/vectorize.ts`, styles `src/lib/clipart.ts`. Unit `vector` 65, e2e `tosvg` 25, `clipart` 31; measured 4.9 MB on the
site. **To-do #39, the Settings page — BUILT (28 Nov 2026; built next at the owner's asking, before SliceDiceGrapher):** `#/settings` from the
header (CLAUDE.md §3 "Settings page"; todo.md Done #39): the set the owner chose — Favorites, the list of apps, Text-to-Speech, Camera Reader,
Audiobook, EPUB Reader, Spell Checker, World Clock (its cities: the owner's note of 28 Nov) —, kept in localStorage, both ways in step (other
tabs too), a settings file after every change (`superutils_settings_YYYYMMDD_HHMM.json`, downloaded or written into a folder chosen once —
normal windows only: Chromium 153 closes itself reading a folder handle back in a private window, docs/BUGHUNT.md "Settings"), Export now,
Import. Unit `settings` 32, e2e `settings` 96; the six apps' suites, shell, applist and the sweeps run again. The World Radio section comes
with World Radio (potentials #116); #40 adds the EPUB Reader's remembered books to it.
**#75 SliceDiceGrapher, with #25 Chart Maker — BUILT (28 Nov 2026):** the tab `slicedice` (Documents, PC + mobile; CLAUDE.md §3
"SliceDiceGrapher"): a range pasted from Excel, LibreOffice Calc or Google Sheets (the clipboard's HTML with the values behind the cells — a
date's day number decides it), plain text, a spreadsheet or the sample → typed columns → a board of preset pivots and graphs (Perspective 5.10
for the pivots — its median not used, the box plot by mathcore —, ECharts 6.1 for the graphs), your own pivot in the editor, and every graph
and table saved (PNG 2× / 4×, white or see-through, SVG, the table as PNG, CSV, Excel with formats and bold totals — sheet.wasm's writer
extended —, Download all as a zip). The CSV / Excel tab's file reading moved into `readSpreadsheet` (shared). Unit `slicedice` 83 (pandas'
pivots, NumPy's quartiles), `sheet` 122; e2e `slicedice` 47 (three clipboards, the real clipboard, files, every download read back), `sheet`
33, `pdf-tables` 32 and the site-wide sweeps; measured 4.2 MB on the site (578.8 MB); docs/WASM-AUDIT.md 202; taken off potentials.md.
**#54 Diagram Editor — BUILT (28 Nov 2026):** the tab `diagram` (Documents, PC only; CLAUDE.md §3 "Diagram Editor"): draw.io 32.7.7
itself (Apache-2.0; the owner allowed JavaScript for this tab), fetched at build time by `scripts/fetch-drawio.mjs` — the release war
from the layer of draw.io's Docker image by its digest, pinned by its SHA-256, 52.9 MB of its editor files unpacked into `public/drawio/`
(gitignored) with our changed page (its own CSP, storage only while the page is open, no service worker), PreConfig and PostConfig
(`scripts/drawio/`) — in a frame driven by draw.io's embed protocol: Open (.drawio, editable PNG / SVG, Visio, Gliffy, Mermaid,
PlantUML), New… (draw.io's templates), Save .drawio (and draw.io's own Save / Ctrl+S), PNG / SVG with the diagram inside, PDF through
draw.io's print dialog; the diagram kept while the page is open, the page asking before it is closed while it has changes. The size
check came out at 52.9 MB against the 49.5 MB estimate (PlantUML's converter is client-side now and kept) — the site 631.7 MB. The site's
CSP: `frame-src 'self'` added. Unit `diagram` 106, e2e `diagram` 50, the site-wide sweeps; docs/WASM-AUDIT.md 203; taken off
potentials.md. **Group 3 is done — groups 1 – 4 are all built.**
**To-do #38 — DONE (28 Nov 2026):** the OCR's and the Photo Dictionary's text on the clipboard as soon as it is read, the copy
begun in the tap that starts the reading (`src/lib/clipwrite.ts`; CLAUDE.md §3 OCR, "The text on the clipboard"); unit `clipwrite`
29, e2e `ocr-copy` 25. (The Diagram Editor's first deploy failed on a unit check that needs Pillow — GitHub's runner has none: now
skipped there with a note, 2015ed6.)
**To-do #40 — DONE (28 Nov 2026):** the EPUB Reader's "Remember book" (XXH128 fingerprint, the place in the Settings, kept quietly as
the pages turn; the same file opens where it was left) and ▷ reading the page in the reader with a voice chosen once (the sentence
heard marked); the Settings page's EPUB Reader section lists the books with Forget, and the reading voice (CLAUDE.md §3 EPUB Reader).
How many books: every book switched on, until forgotten (at most 1,000) — Claude's default; the owner may want another rule (said in
the hand-off). Unit `ebookread` 27, `settings` 41; e2e `ebook-remember` 34.
**▶ NEXT: todo.md has no open item and groups 1 – 4 of docs/potentials.md are built.** By the owner's process (CLAUDE.md, the 🔔 note):
show the owner the apps left in `docs/potentials.md` and ask which to build — then the size check for each, wait for the decision.
**Then to-dos #38, #39 and #40** (owner,
27 Nov 2026, evening: "After you finish all these, finish off the items in the todo.md also."; #40, added the same evening:
the EPUB Reader's "Remember book" — a hash of the book, its place and the reading voice in the Settings — after #39). The open question (keep the EPUB Reader's place between visits?) is
answered by #40: yes, for the books the reader asks it to remember. **New, open: to-do #38** (owner, 27 Nov 2026, before the potentials: the OCR's and the
Photo Dictionary's text copied to the clipboard as soon as it is read) — not started; **the owner: later** ("will come back
to do later", 27 Nov 2026) — do not start it until the owner says so.
**Batch 1 done; batch 2 (#18 OCR + Photo Dictionary) DONE** (todo.md Done #18; CLAUDE.md §3 OCR, "Documents — one reading
path"): both tabs read through `src/lib/readpage.ts`; documents with bullets, tables, columns and watermarks read far
better, no photo of the 150 measured reads worse (Kindle 65.4 → 68.0 %, documents 71.6 → 87.1 %). Measuring: `node
scripts/measure-ocr.mjs DIR --prep read` (the tabs' own code; `--without op,…` takes a step out); the photo sets are made by
`scripts/make-kindle-photos.py`, `scripts/make-format-docs.mjs` + `scripts/make-doc-photos.py` (not in the repository).
**PaddleOCR as the second reader for soft photos — DONE** (the owner, 26 Nov 2026: "Ok use PaddleOCR fallback for soft
photos"; CLAUDE.md §3 OCR, "The second reader"; task #51): a reading Tesseract is unsure of (below 88) is read by PaddleOCR
too (PP-OCRv6 small, 31.2 MB, fetched with the first soft photo) — the page as it stands, or cleaned where marks were
cleared (`secondPicture`) — and the reading with more words right as each reader's confidences say is kept; columns
ordered by the XY-cut on the middles of the boxes (`cutInput`). Measured: training 80.6 → 86.6 %, a second set made afresh
83.8 → 93.4 %, 20 newspapers 52.6 → 65.6 %, no photo worse. The measuring scripts of the rule (analysis of the recorded
readings) were scratch work; the readings come from `OCR_JSON=DIR OCR_JSON_MAXCONF=92 node scripts/measure-ocr.mjs SET
--prep read --paddle`.
**#13 (Windows / Linux):** "Windows check" run 8 finished 15 suites and then hung for 2 h 24 min: the sodium suite's
reference decryptor waited for a password from the Windows console (Python's getpass ignores a pipe) — fixed in
`tools/sodium_decrypt.py`, and every suite's child processes now have a time limit (`tests/lib/child.mjs`; 9484594). Run 8
also failed pgp9580 and screencast without saying why (the harness prints the reasons as a suite ends now). **Run 9**
(pgp9580 screencast sodium slideshow unzip youtube sqlfmt): 227 of 228 — only pgp9580's gpg (a Windows GNUPGHOME given to
Git's POSIX gpg; fixed with `tests/e2e/_gpg.mjs`, aeece3b). **Run 10** (pgp9580 ocr photodict zip — the OCR tabs with the
second reader, 04c555e): 299 / 300 — the dark sentence in Arial (a one-line screenshot outlined as a page; the 6 : 1 rule);
runs 12 – 13 with #31: all green — #13 closed (below).
**New, 26 Nov 2026 (after the second reader): to-do #31** — the owner corrected #18 for the OCR tab: its text keeps the
page's formatting (bullets, check boxes, indentation); the Photo Dictionary's stays plain. **The owner chose: text with
bullets (• ◦ ▪ ☐ ☑ at the line starts, nested items indented — in the text box, Copy and the .txt), lists only (no
headings or tables), and next: right after #13 closes, before batch 3.**
**#31 — DONE (26 Nov 2026)** (todo.md Done #31; CLAUDE.md §3 OCR, "The page's lists"): the OCR tab's text keeps the
page's lists (marks, levels, run-on lines; box, Copy and .txt); the Photo Dictionary's stays plain. Measured with both
builds reading the same photos in the same order: the reading as before on every set (Kindle photo for photo), the lists
565 of 756 items as on the page. **#13 — DONE (26 Nov 2026)**: Windows check runs 12 – 13 — OCR 95 / 95, Photo Dictionary
127 / 127; every suite has passed on Windows. Measuring scratch (not in the repository): the clean-up's input of every
photo of the sets (`OCR_MARKS`) checks a later change of p_clear_marks quickly; HANDOFF lists the traps (an old module
with a new binding; the photo order).
**Batch 3 — #23 FFmpeg loudness: DONE (26 Nov 2026)** (todo.md Done #23; CLAUDE.md §3 FFmpeg, "Sound at its own level"):
confirmed — mono made stereo was 3 dB lower (Sound settings → Stereo, Join, music under a mono voice), 5.1 got the stereo
bitrate, an AC-3's 5.1(side) failed as WebM / was "unknown" in MP4; all fixed in `src/lib/ffjobs.ts`. Found on the way:
**the tab's FFmpeg (libopus 1.3.1 in ffmpeg.wasm 0.12) crashes on every stereo Opus at complexity ≥ 5** — made at 4
(`OPUS_SAFE`). New fixtures `stereo.mp4`, `surround.mkv` (`node scripts/make-sound-fixtures.mjs`). The owner asked (26 Nov)
for cool new FFmpeg uses (22 listed in chat — none built; add to todo.md only if he picks) and whether an own FFmpeg build
would undo these fixes (no: they are FFmpeg arguments; it would be its own to-do, after batch 3, only at his word).
**#22 FFmpeg "Extract audio" MP3: DONE (26 Nov 2026)** (todo.md Done #22): format buttons (As it is · MP3 · WAV · FLAC ·
OGG), MP3 quality (V2 / 128 / 192 / 320), "Download as MP3" on an extracted sound (`mp3Of`), the choice kept while the page
is open (`keptAudio` in `src/tools/ffmpeg.ts`).
**#21 Screencast: DONE (26 Nov 2026)** (todo.md Done #21): countdowns Off / 3 / 5 / 8 s / custom (1 – 120 s), kept while the
page is open, in an always-on-top window too (`src/lib/pipcount.ts`, shared with Screenshot); the level checked with known
tones (MP4 / WebM, ± microphone): within 0.02 dB — not lower. Offered to the owner (not built): an R128 "normal
loudness" button for the Screencast. **Batch 3 is complete.** (Disk: the scratchpad's 13 GB offline-TTS work folder `otts`
was deleted on 26 Nov to free space — the survey's results are committed; `scripts/accent-survey/` makes it again.)
**To-do #32 — DONE (27 Nov 2026; started at the owner's word, "yes go ahead with #32")** (todo.md Done #32; CLAUDE.md §3
FFmpeg, "22 new jobs"): 22 new FFmpeg jobs on the tab's FFmpeg 5.1 as it is — nine fixes (MKV → MP4, sound out of step,
one side, mains hum, a lecture evened out, HDR → SDR, black bars, a logo removed, metadata removed) and thirteen effects;
61 jobs in ten groups. A job can measure first (`then`), report (`report`), name its outputs from the log (`names`), try
again smaller (`next`). Unit `ffjobs2` 136 (native FFmpeg), e2e `ffmpeg-fixes` + `ffmpeg-effects` (the tab's FFmpeg in
the browser, read back natively by `tests/lib/ffread.mjs`); fixtures `node scripts/make-ffmpeg-fixtures.mjs`. **On Windows too** (the Windows
check, run 18, on 9a8545a): 206 / 206 in Chrome — ffmpeg 75, ffmpeg-sound 15, ffmpeg-fixes 51, ffmpeg-effects 55 (read back by
the native FFmpeg 9.1 there), scroll-focus 10; the FFmpeg suites in 3.4 minutes. **To-do #33 added (27 Nov
2026, the owner):** the Cartoonizer's Cartoon filter in grades, less to more cartoony — not started (ask when). **To-do #34 added (27 Nov 2026, the owner):** the Watermark tab's documents with or without the mark on the first (cover) page — not started (ask when). **To-do #35 added (27 Nov 2026, the owner):** the Text Diff side by side, Next / Previous through the hunks — not started (ask when). **Found while testing #32 and fixed (27 Nov 2026):** a control the browser scrolls into view landed under the sticky tab rows (WCAG 2.4.11) — `html` has scroll padding from the rows' height now (`--navh`, src/main.ts) and above the phone's action bar; e2e `scroll-focus` 10. **To-do #36 added (27 Nov 2026, the owner):** the start page tells a phone that there are PC-only apps and a PC that there are mobile-only apps — **DONE 27 Nov 2026** (the owner: "Go ahead with all items in todo" — #33 – #36; #36 first: a note on the start page, e2e `other-device` 36). The three that need our own FFmpeg build (a good stabiliser, Rubber Band pitch, VP9 / H.265) are
potentials.md U3 "Our own FFmpeg build".
**#20 Studio voice (batch 7), owner, 26 Nov 2026: "Just use your discretion and get the best quality"** — no samples to judge
and no size decision to wait for: choose by measurement (DNSMOS, noise left, speech kept), the best quality within the 1 GB.
**Screencast "Bring the sound to a normal loudness" — the owner said yes (26 Nov 2026): DONE** (`src/lib/normalize.ts`: FFmpeg's
loudnorm, two passes on the sound, mediabunny joins it to the picture's own packets; e2e screencast 53).
**The owner is asleep (26 Nov 2026, evening, for 9 hours): "if you have any questions, use your own discretion and take your
own recommended approach."** So: carry on in the batch order; decisions taken without him are written here (and in the
commit), to be shown to him when he is back.
**Batch 3 checks:** the Linux FFmpeg suite (with the fresh-page and speed fixes): 85 / 89 — the 4 failures were the suite's
own: the part that checks the MP3 choice is kept ran on a fresh page since the fixes, where the choice made at the start of
the suite (another page) does not exist; it now chooses MP3 at 320 kb/s itself (checked alone: 5 / 5).
**#24 Screenshot area drawn with the mouse: DONE (26 Nov 2026)** (todo.md Done #24; CLAUDE.md §3 Screenshot, "An area drawn
with the mouse"): `src/lib/areapick.ts` + `src/lib/areageom.ts`; unit areageom 37, e2e screenshot 55.
**#28 Scrolling screenshots: DONE (26 Nov 2026)** (todo.md Done #28; CLAUDE.md §3 Screenshot, "Scrolling screenshots"):
decision taken without the owner — Chrome has no way for a page to scroll another tab by itself (`sendWheel` shipped as
`forwardWheel`, which forwards the user's own wheel), so the user scrolls: over the shared tab's picture here, or the shared
window itself. **Batch 4 is complete.** The FFmpeg suite was split (the sound checks: `ffmpeg-sound.e2e.mjs`, 15 / 15 here)
— Windows check run 15 had timed out at 30 minutes on the joined suite.
**Work is on `main` now** (owner, 26 Nov 2026, evening). **The site was not updated after the morning** (every publishing
run failed in `npm test` since #26 — fixed); **published from main since 27 Nov 2026** (754d1b5; CLAUDE.md §7 Deploy).
**#15 Blur & Redact: DONE (26 Nov 2026)** (todo.md Done #15): the switch, a tap per face, all / none, Undo (Ctrl+Z); e2e 47.
**#17 Watermark: DONE (26 Nov 2026)** (todo.md Done #17; CLAUDE.md §3 "Blur & Redact, Watermark …"): "Diagonal" for photos and
documents; "Add PDFs or Word documents" — PDFs through MuPDF (vector text in PDF's standard fonts; Meme / Script as a picture of
the text), Word documents with Word's own watermark in every header a page shows (each section its own header parts). Decisions
taken without the owner: **the shadow goes onto documents too** ("the style chosen" — and the photo's white default shows on
paper only by its shadow): in PDFs the photo's soft shadow (a blurred picture of the glyphs under the vector text), in Word its
own VML shadow (not blurred; LibreOffice does not draw it); **fonts for documents:** Sans / Serif / Mono → Helvetica /
Times-Roman / Courier in PDFs and Arial / Georgia / Courier New in Word, Meme → a picture of Anton in PDFs and Impact in Word,
Script → a picture in PDFs and Segoe Script in Word; a protected PDF's copy has no password (as the other PDF tabs);
an existing Word watermark is replaced (as Word does). Unit wmlayout 49, e2e watermark-docs 57 + watermark 19.
**#16 Cartoonizer: DONE (26 Nov 2026)** (todo.md Done #16; CLAUDE.md §3 Cartoonizer, "Finer, more detailed results"): AI
styles painted up to the photo's size in tiles (each fed the whole picture's normalisation statistics — seamless), "Brush
strokes" Finest / Fine / Medium / Bold; the filters' "Detail" Fine / Medium / Bold (Fine by default); the Cartoon save
matches its preview. **Batch 5 is complete.** To show the owner when he is back: **AnimeGAN v2 / v3 styles** (anime looks:
Hayao, Shinkai, Paprika, a face portrait; ONNX on the site's ONNX Runtime, 4 – 8.6 MB each) and White-box Cartoonization
were looked at and not added — new styles of their own, his call; real paintings as styles need a source this sandbox can
reach (Wikimedia is blocked).
**#14 Text Diff: DONE (26 Nov 2026)** (todo.md Done #14; CLAUDE.md §3 Text Diff, "Two files, a file on GitHub …"): two files,
a file of a public GitHub repository at two commits (raw.githubusercontent.com + api.github.com — in the CSP now), proper
.patch files (GNU patch, git apply). Checked against the real GitHub. **Batch 6 is complete.**
**#20 Studio voice: DONE (26 Nov 2026, night)** (todo.md Done #20; CLAUDE.md §3 Noise Remover, "Studio voice";
docs/WASM-AUDIT.md 144b) — chosen by measurement (DEMAND street noise — traffic, a square, a station, a café — in the
LibriSpeech sentence at 0 / 5 / 10 dB; SI-SDR, DNSMOS P.835): **DeepFilterNet 3** (8.6 MB, `soniqo/DeepFilterNet3-ONNX`, MIT)
— SI-SDR 14.6 dB on average against RNNoise's 10.6, DNSMOS overall 3.18 against 3.10 (noisy 2.55); DPDFNet 48 kHz below it,
MossFormer2 48 kHz (229 MB) level on balance; WPE dereverberation measured and not added. Its DSP is our C in audio.wasm
(`wasm/audio/studio.c`, held to libDF), the network on ONNX Runtime Web in the noise worker, recordings in 10 s segments; then
**the studio finish** — DNSMOS overall 3.18 → 3.30. In the browser: 10.4 s cleaned in 3.1 s; SI-SDR 5.0 → 15.5 dB (RNNoise
11.2). **Decisions taken without the owner (to show him):** the loudness of a mono file is −16 LUFS as heard on two speakers
(−19 on its one channel: at −16 there natural speech needed its peaks limited 3 dB and more half the time); the EQ at ±3 dB
(±4 scored higher on DNSMOS — not chased); no dereverberation and no restoration network (measured / not needed). Unit dfn 33,
e2e noise-studio 28 (+ noise 25) — **both passed on Windows too** (the Windows check, run 16: 28 / 28, 25 / 25; run 17: FFmpeg 9.1's ebur128 there reads the result as −16 LUFS, true peak −1.5 dBTP); the site 563 MB. **Batch 7 is complete — the owner's batch order is finished.**
**Next:** the potentials process — it needs the owner (he picks the apps): when he is back, show him `docs/potentials.md`,
and ask (1) ~~when to do #32~~ — done on 27 Nov 2026; ~~when to do #33 – #35~~ — the owner: "Go ahead with all items in
todo" (27 Nov 2026), in progress (above); (2) ~~remind him to allow `main` in github-pages~~ — done by
the owner on 27 Nov 2026: the site is live from main (754d1b5); (3) offer the AnimeGAN / White-box styles for the Cartoonizer;
(4) tell him the decisions taken tonight (#16, #17, #20 above). (5) potentials #118 – #119 added at the owner's word (27 Nov 2026:
"Ok, add both to potentials") after the question of one WebAssembly module for everything (answered no — the reasons in
potentials.md, Round 10): #118 one module for mathcore, crypto and textcore (checked: likely no gain), #119 fetch a tab's code
and small engine ahead when the pointer rests on it (an engine fetched ahead bends the lazy-loading rule — the owner's word first). Until he answers: nothing new is started (the owner's rule:
never start a to-do item on your own).

## ▶ SYNC POINT — 21 Nov 2026, night (read this first; it supersedes the older "NOW" notes below)
The owner's weekly limit is nearly used up; work resumes on Thursday. Everything below is committed and pushed.
**Done on 21 Nov (all live):** OCR + Photo Dictionary read photos at any angle — letters + projection profiles, every turn
tried by a quick reading (CLAUDE.md §3 OCR, "At any angle"; to-do #11 and the angle request); potentials.md: #44, #65,
#66 removed by the owner, #76 – #113 added (round 7) and #114 – #116 (round 8: free online data); todo.md #13 added (every PC app on Windows and Linux, and X11 /
Wayland — also a standing rule at the top of CLAUDE.md).
**To-do #7 — done (21 Nov 2026):** every engine of the offline catalogue run here with its lock; the accent ranking at
104 Indian voices — the owner stopped the survey there ("if there are enough top Indian accents ranked, then can we
stop the remaining ranking altogether and get on with building the other apps"; todo.md Done #7). More, should it be
wanted: `scripts/accent-survey/finish-7.sh WORK --surveys` (resumes engine by engine), then `make-indian-accents.py
WORK` and the generator.
**The owner's plan (21 Nov 2026): "Continue all the to-dos. Make regular sync points. Commit, check-in. Once you're
done with all the to-dos, then we'll start iteratively looking at potentials.md to build out new apps."** That is the
go-ahead for every open to-do, #12 and #13 included: #8 (in progress), #10, #12, #13 — then the potentials process.
**Machine rules:** 16 GB of memory, no swap — two big models at once were killed; disk is a fixed allowance — when it
fills, clean what can be made again and carry on (owner, 21 Nov 2026).
**#8 Regex Tester flavours — DONE (21 Nov 2026):** ten flavours, each the engine its language runs (CLAUDE.md §3
`regex`; unit `regex-flavours` 559 against the native engines, e2e `regex-flavours` 84 + `regex` 32). **#10 bc variables — DONE (21 Nov 2026):** A … ZZ at the end of each result's row,
`$A` later, `$name = …`, set once (CLAUDE.md §2 "bc console"; unit `bcvars` 35, e2e `bc-console` 30). **#12 the Photo Dictionary's list A → Z — DONE (21 Nov 2026).** **#13 (Windows / Linux / X11 / Wayland) — IN PROGRESS:**
todo.md #13 has the progress. The Windows run: GitHub Actions → "Windows check" (`.github/workflows/windows.yml`,
workflow_dispatch; trigger it with the GitHub tools, read its log with get_job_logs; the log is also an artifact).
Done so far: Windows checkout (con.json / prn.json), the build's file:// paths, UTF-16 files in Hash and Sodium,
X11 / Wayland notes (Screen Info, Screenshot), `os.e2e.mjs`, Extract Archive's folder names, the Patch tab's CR LF, the
Keyboard Test's PrintScreen / Alt, the offline speech script's exit code. **The offline speech script runs on Windows**
("Windows offline speech", `.github/workflows/windows-tts.yml`; input `voices` = a JSON list, one job per entry of voice
ids — `tests/unit/offline-tts-run.test.mjs` with OFFLINE_TTS_E2E=1 and OFFLINE_TTS_VOICES): one job per engine (18) —
**all 18 make speech on Windows** — 16 at once; Kyutai (torch.compile needs a C++ compiler → moshi's NO_TORCH_COMPILE
where there is none) and F5-TTS (its lock had lost a Windows-only tzdata line: the lock generator dropped every
"emscripten" line) after the fixes of 26 Nov (run 3 of "Windows offline speech", both passed). The full browser run of 21 Nov ("Windows check" run 3) lost its runner mid-run (no log): a
targeted run of 30 suites (four at a time) was started on 26 Nov — it stopped in its setup (setup-python already
ships python3.exe; the copy refused "the same file"; fixed) and was started again ("Windows check" run 5): **19 of 30
suites passed** (1,159 / 1,217 checks; FFmpeg 72 / 72); of the 12 failures one was the app's (the Photo Dictionary's
online HTML — `stripTags`), eleven the suites' own on Windows (Linux faked by doing nothing, paths, Git Bash's
sha256sum / gpg, native Python; BUGHUNT "Windows / Linux" (10)) — all fixed in ef43da3 and passing here; **run 6** (the 15
suites touched) was started — read it, and when it is green close #13 — read it (get_job_logs, or the artifact
`e2e-windows`), tell failures of the app on Windows from suites that need a Linux tool, fix the first; then #13 is
done (docs: todo.md, CLAUDE.md) and the potentials process starts. **To-do #14 added on 26 Nov** (Text Diff: two local files, a file of a public GitHub repository at two commits — GitHub as a new data host —, a proper .patch download): **#15 added on 26 Nov** (Blur & Redact: a switch "Redact every face found", faces chosen one by one, Undo, all at once and back). **#16 added on 26 Nov** (Cartoonizer: finer, Prisma-like results — the owner's message was cut off after "If you need to use a better library,"; asked to finish it). **#17 added on 26 Nov** (Watermark: a diagonal position, bottom left to top right; PDFs and Word documents, every page). **#18 – #25 added on 26 Nov:** OCR + Photo Dictionary (the OCR tab as good as the Photo Dictionary; rich formatting — bullets, indentation — and watermarks, from a phone's camera; many real documents); Slideshow (whole pictures, nothing cut); Noise Remover ("Studio voice"); Screencast (countdowns 3 / 5 / 8 s and custom; the sound level checked); FFmpeg Extract audio (MP3 in plain sight — it is in the "Audio as" list already — and "Download as MP3" on the result); FFmpeg's sound quieter? (suspects: Join makes mono stereo at −3 dB, 5.1 mixed down); Screenshot (an area drawn with the mouse); bc console (`interest=20.78` then `$interest`); #26 Key Codes (Alt+W shown as one combination); #27 the category's list of apps folds away (more room for the tab in use); #28 Screenshot: scrolling screenshots; #29 Markdown Editor: "Copy with formatting" (rich text for Word); #30 OpenPGP: Encrypt's password and the signing key's passphrase typed twice. The owner was asked whether to build #14 – #30 right after #13, before the potentials list, and in which order. **Owner, 26 Nov 2026: "ok finish #13 first"** — #13 first; then ask again which of #14 – #30 to build, and in what order. **The order, approved by the owner on 26 Nov 2026 ("After #13, start in your suggested order above of next todo items"):** (1) quick wins — #19 Slideshow, #25 bc, #26 Key Codes, #27 folding app list (remembered between visits like Favorites — the owner's word), #29 Markdown copy, #30 OpenPGP; (2) #18 OCR + Photo Dictionary (his top area); (3) sound — #21 Screencast, #22 + #23 FFmpeg (one loudness check, one FFmpeg suite run); (4) Screenshot #24 + #28; (5) images — #15, #17, then #16 (models at Claude's discretion — owner, 26 Nov: "go ahead and use your discrestion.. if needed, i'll ask u to change later.."); (6) #14 Text Diff (raw.githubusercontent.com and api.github.com approved by the owner on 26 Nov); (7) #20 Studio voice (samples by ear + size check). **Batch 1, as it goes (26 Nov):** #19 Slideshow "Whole pictures (nothing cut)" — done (todo.md Done #19); #25 bc variables as $ names — done; #26 Key Codes (Alt + W as one, xterm.js-checked terminal bytes) — done; #27 folding app list — done; #29 Markdown "Copy with formatting" — done; #30 OpenPGP passwords typed twice — done: **batch 1 is complete**. Next: batch 2, #18 OCR + Photo Dictionary — and "Windows check" run 7 (#13 first if it fails). **Owner, 26 Nov 2026: after a change run only the
tests it needs; the full suite only at his word** (CLAUDE.md STANDING RULE #2).
**Then, in the owner's order:** #8 Regex Tester flavours (research done: PCRE2 — `pcre2-wasm` 10.49.3 or our own build;
Google's `re2-wasm` 1.0.2 for RE2 / Go; `vscode-oniguruma` 2.0.1 for Ruby / Oniguruma; Python's `re` through the Python
tab's CPython and the `regex` module; Perl through ExifTool's zeroperl, already on the site; JavaScript as now; Java and
.NET — to decide; native references in the sandbox: Go, Java 21, Perl 5.38, Ruby, Python 3.13 + regex, GNU grep -P / -E),
then #10 bc variables (todo.md has the owner's exact rules). #12 (the Photo Dictionary's list A → Z) and #13 (the
Windows / Linux / X11 / Wayland check) — the owner's go-ahead: "Continue all the to-dos". After the to-dos: the potentials
process (CLAUDE.md top: show the list, the owner picks, the size check, build).

## Moving to a local machine (owner is moving to Kubuntu, Nov 2026)
```bash
git clone https://github.com/ddastoor/utils.git && cd utils && git checkout claude/exciting-bohr-b9yfwc
npm ci                                   # Node 22; runs vendor + icon generation
npm i -g playwright@1.63.0 && npx playwright install chromium   # e2e browser
export NODE_PATH="$(npm root -g)"        # tests load the global playwright
npm test && npm run build && node tests/e2e.mjs
```
Zig for our wasm modules: CLAUDE.md §5 (pip ziglang 0.17.1). Start Claude Code in the folder with `claude`, or with
`claude remote-control` to steer it from the phone app. Pending owner decision: docs/potentials.md + docs/IDEAS.md (new-tab candidates) — remind the owner.

## ▶ NOW (17 Nov 2026): second-pass bug hunt over ALL 176 tabs — tracker `docs/BUGHUNT.md`
Owner: "Go through all the apps, search for bugs, write extensive more test cases for every single app, squash all bugs
— **don't leave out any app**." Every original tab is built (176/176, each with its own e2e suite); this pass looks for
what those suites missed.
- **Tracker:** `docs/BUGHUNT.md` — one row per tab (R reviewed · B bugs fixed · T checks added). Update it with
  `node scripts/bughunt.mjs set <id>[,<id>] R=✓ B=<n> T=<n> N="note"`; `node scripts/bughunt.mjs status` lists open tabs.
  A tab is done only when R is ticked. Bugs found are listed per tab in the Notes column and summarised below.
- **Method:** (1) an independent reviewer per area (fresh sub-agent, read-only) reads the source + suite and tries to
  break each tab in a served copy of the build; every finding is re-verified before fixing; (2) a sweep of all tabs on
  desktop + phone (page errors, horizontal scroll, touch targets < 44 px, controls without an accessible name, every
  button pressed in the default state, workers released on leave); (3) each confirmed bug fixed in the app and pinned by
  a new check in that tab's suite; (4) full `npm test` + `node tests/e2e.mjs` at the end of each area; commit + push per area.
- **Areas** (column "Area" in the tracker): net, misc, bitswebref, dev-data2, data-engines, calc-core, calc2-math, text,
  security-codes, images1, images2, pdf, docs2, audio, video, terminal, everyday-device, + the app shell.
- **Progress:** see the tracker; fixed-bug summary is appended here area by area.
- After the hunt: ask the owner which `docs/potentials.md` ideas to build (build none until picked).
- **Owner — three standing rules at the top of CLAUDE.md:** #1 WebAssembly first, **order settled on 18 Nov 2026**:
  (1) an existing tried-and-tested WebAssembly module (a famous, good one) — look for one first, and use it **only
  if it satisfies every condition and feature the owner asked for that utility**; (2) if there is none or none
  fits, our own WebAssembly build from open-source code (also ports of JS/TS-only functionality where possible);
  (3) only if that is not doable, a JS/TS library as it is, noted in §3a; everything hosted in the app. #2 Extensive tests for every
  utility: test, fix the bug or the test, test again. #3 Commit and push regularly and often — do not wait for the
  complete test run or for the whole utility.
- **Owner, 18 Nov 2026 — a task that comes BEFORE more new tabs:** "for all the apps that you've done a bug hunt for
  up till now, that is the 51 of them, see if you can replace the handwritten WebAssembly ones with already existing
  WebAssembly modules out there, but only if the WebAssembly modules out there fit all the requirements that I've
  asked you for. And then continue on the new apps for the bug hunt and test cases." **DONE (18 Nov 2026):**
  `docs/WASM-AUDIT.md` — one replacement (HMAC Generator → hash-wasm 4.13, suites re-run), 50 tabs keep their engine
  with the reason per tab; one open choice for the owner (Mermaid → Merman, recommendation: not yet).
- **Owner, 18 Nov 2026 (third message) — TWEAK to rule #1 + a SECOND PASS:** an existing wasm module that does not
  cover all the features of a utility is **still used**; the missing features are added beside it — (a) a
  supplementary wasm module of our own, (b) an existing JS/TS library, (c) our own JS/TS. Then: "use your best
  judgement.. but always try to do wasm-first in any case". **Second pass over the 52 hunted tabs: DONE (18 Nov
  2026)** — `docs/WASM-AUDIT.md` "Second pass": `hmac`, `totp` and `pwhash` now run on **hash-wasm** (keys.wasm is
  the supplement: Base32 / HOTP truncation, PHC strings and checks, Argon2 1.0, plus OpenSSH and API keys); jq
  (jq-wasm), python (Pyodide), curl (curlconverter), xml (libxml2-wasm), json (dprint), mdtable, mermaid (Merman)
  were re-checked and keep their engine, each with the evidence (faults inside the module, or a module that is days
  or months old). The same file lists the **candidates for the tabs still to be hunted** (121 after graphviz; graphviz →
  @viz-js/viz / @hpcc-js/wasm-graphviz, hash → hash-wasm, sodium tabs → libsodium-wrappers, MP3 →
  @mediabunny/mp3-encoder, noise → @jitsi/rnnoise-wasm, pitch → signalsmith-stretch, diff → @vscode/diff, zip →
  7z-wasm, …): each is tried when its tab is reached.
- **Owner, 18 Nov 2026 — order of work for every tab from the 52nd on:** (1) check whether a WebAssembly module we
  wrote can be replaced by an existing one under STANDING RULE #1 and write the tab's entry in `docs/WASM-AUDIT.md`
  (candidates already noted there: hash-wasm for `hash`, libsodium-wrappers for the sodium tabs, @hpcc-js/wasm-graphviz,
  @vscode/diff, …); (2) hunt bugs; (3) extensive tests; (4) fix, re-test; (5) next tab. "Keep going."
- **Found during the audit and fixed:** our jq build showed local time as UTC → `wasm/jq/hosttz.c` + the shared
  `tzInfoImport` (891 reference cases from the native jq 1.8.2 in 27 zones; Python's `time.mktime` on clock-change
  nights corrected by the same host code).
- **Complete suites after the data-engines area (19 Nov):** `npm test` 18,334 / 18,334; `node tests/e2e.mjs`
  4,976 of 4,977 in 188 suites — the one failure was a stale expectation in `json.e2e.mjs` (corrected).
- **NOW: area calc-core** (18 tabs: calc, units, dates, emi, gst, sip, fd, percent, words, timezone, bmi, calories,
  duedate, tip, fuel, gpa, base, roman — `src/tools/calc.ts`, `src/tools/calculators.ts`, engine mathcore).
  **`calc` (tab 56) is DONE** (21 bugs; unit `calc.test.mjs` 243 with mpmath as reference, e2e 140; CLAUDE.md §3
  "Scientific Calculator as built"). **`units` (tab 57) is DONE** (6 bugs; `src/lib/units.ts`, every factor held
  to GNU Units — `apt-get install units`). **`dates` (tab 58) is DONE** (7 bugs; `src/lib/dates.ts`, held to
  Python's datetime; `today()` is the local date now). **`emi` (tab 59) is DONE** (15 bugs; `src/lib/finance.ts`,
  closed forms in mathcore, reference `tests/fixtures/finance/reference.json` — `pip install mpmath numpy-financial`,
  `python3 scripts/make-finance-reference.py`; the fixture already holds the answers for SIP, FD / RD, GST and
  Percentage).
  **`gst` (tab 60) is DONE** (6 bugs; whole paise in mathcore `m_gst`, held to Python's decimal; "Other" rate).
  **`sip` (tab 61) is DONE** (10 bugs; `sipPlan`, held to mpmath + numpy-financial's fv). **`fd` (tab 62) is
  DONE** (11 bugs; `fdPlan`, mathcore `growth()`, `roundDec` in the shared formatters). **`percent` (tab 63) is
  DONE** (9 bugs; `src/lib/percent.ts`: exact decimals, held to Python's fractions). **`words` (tab 64) is DONE**
  (10 bugs; `src/lib/words.ts`, "and" rule in mathcore `m_words`, held to num2words — `pip install num2words
  --no-deps`). **`timezone` (tab 65) is DONE** (6 bugs; `src/lib/tz.ts`, a "To zone", held to Python's zoneinfo).
  **`bmi`, `calories`, `duedate` (tabs 66 – 68) are DONE** (6 + 2 + 5 bugs; `src/lib/health.ts`, held to exact
  fractions and Python's datetime). **`tip`, `fuel`, `gpa` (tabs 69 – 71) are DONE** (4 + 5 + 4 bugs;
  `src/lib/smallcalc.ts`). **`base`, `roman` (tabs 72 – 73) are DONE** (6 + 4 bugs; `src/lib/numerals.ts`).
  **calc-core is complete (18 tabs)** — complete suites after it: 19,492 unit checks, 5,401 e2e checks in 188
  suites, all green. **Area calc2-math, in progress:** **`prepay`, `ppf`, `epf`, `nps`, `inflation` (tabs 74 – 78)
  are DONE** (9 + 5 + 6 + 7 + 6 bugs; plans in `src/lib/finance.ts`, engine `m_prepay` / `m_epf` / `m_nps` / `m_ppf`,
  held to mpmath — `scripts/make-finance2-reference.py`; EPF follows the EPFO's interest method, NPS the PFRDA rules
  of December 2025). **`sleep`, `bodyfat`, `idealweight`, `coords` (tabs 79 – 82) are DONE** (4 + 7 + 3 + 13
  bugs; `src/lib/health.ts`, `src/lib/coords.ts`; **new engine `geo.wasm`** = Karney's geodesic.c on WGS-84,
  `wasm/geo`, CLAUDE.md §5.1n; references `scripts/make-body-reference.py`, `scripts/make-geo-reference.py` — the
  latter needs `pip install geographiclib mpmath`). **`graph` (tab 83) is DONE** (11 bugs, among them a frozen tab on deep zoom; engine
  `m_expr_plot`, `src/lib/graph.ts`). **`equation` (tab 84) is DONE** (14 bugs; exact fractions on BigInt in
  `src/lib/exact.ts` + `src/lib/equations.ts`, Kahan's quadratic / cubic in mathcore; reference
  `scripts/make-equations-reference.py`). **`stats` (tab 85) is DONE** (12 bugs; exact sums in mathcore, `src/lib/stats.ts`,
  reference `scripts/make-stats-reference.py`). **`matrix` (tab 86) is DONE** (8 bugs; exact fractions in `src/lib/matrix.ts`,
  reference `scripts/make-matrix-reference.py`). **`fraction`, `primes` (tabs 87 – 88) are DONE** (6 + 5 bugs; the
  fraction engine counts in 128 bits; references `scripts/make-fraction-reference.py`,
  `scripts/make-primes-reference.py` — the latter needs `pip install sympy`). **`periodic` (tab 89) is DONE** (5 bugs; data held to the `mendeleev` package —
  `scripts/make-periodic-reference.py`). **Area calc2-math is complete (16 tabs: 74 – 89)** — complete suites after it: 20,085 unit checks, 5,613 e2e checks in 188 suites (two failures found and fixed: the start page was 1 KB over its budget → search keywords now live in `src/keywords.ts` and load with the search box; one stale expectation in `math.e2e.mjs`; and a shell bug found on the way — the search box's result list was hidden by a stale timer when the reader came straight back to the box). **Area text has begun: `wordcount` (tab 90) is DONE** (17 bugs; new engine `textkit.wasm`; reference `scripts/make-wordcount-reference.py`, needs `pip install pysbd regex`; `lazyEngine` in `src/lifecycle.ts` now makes every engine wrapper retry a failed download). **`case` (tab 91) is DONE** (14 bugs; the conversions are textkit.wasm's `tk_case`; reference `scripts/make-case-reference.py`, needs `pip install titlecase regex`; npm `change-case` is a test-only devDependency). **`lines` (tab 92) is DONE** (10 bugs; `src/lib/linetools.ts`; reference `scripts/make-lines-reference.py` — GNU coreutils). **`replace` (tab 93) is DONE** (9 bugs; runs in the regex worker with a 5 s limit; reference `scripts/make-replace-reference.py` — Python's re). **`diff` (tab 94) is DONE** (9 bugs; engine replaced by the `similar` crate in textkit-diff.wasm; reference `scripts/make-diff-reference.py` — GNU diff, and GNU patch in the suites). **`fancy` (tab 95) is DONE** (10 bugs; styles in `src/lib/fancy.ts`; the characters of a text with emoji or another script come from textkit.wasm's new `tk_clusters`, fetched with the first such text; reference `scripts/make-fancy-reference.py` — Python's `unicodedata`, no install needed). **`emoji` (tab 96) is DONE** (7 bugs; data `src/lib/emoji-data.json` from `python3 scripts/make-emoji-data.py` — emojibase-data in node_modules + Python's unicodedata; the search is textcore.wasm's ranking; reference `scripts/make-emoji-reference.py` needs perl). **`morse` (tab 97) is DONE** (11 bugs; `src/lib/morse.ts`; reference `scripts/make-morse-reference.py` — unixcw's libcw through ctypes, `apt install cw`). **`lorem` (tab 98) is DONE** (9 bugs; engine replaced: the `lipsum` crate in textkit-lorem.wasm, our glue in `wasm/textkit/src/lorem.rs`; reference `scripts/make-lorem-reference.py` — needs the crate in cargo's cache, so build wasm/textkit first). **`photodict` (tab 99) is DONE** (6 bugs; textcore.wasm `rare.c` fixed — case table, titles and initials, bounded writes). **Area text is complete (10 tabs: 90 – 99)** — complete suites after it: 20,757 unit assertions, 5,853 e2e checks in 188 suites, all green. **Area security-codes has begun: `pgp` (tab 100) is DONE** (8 bugs — a second recipient was dropped; engine kept: OpenPGP.js, judgement in docs/WASM-AUDIT.md 100; the e2e suite needs gpg). **`sodium` (tab 101) is DONE** (5 bugs; the cryptography moved to libsodium.js — `libsodium-wrappers-sumo`, libsodium 1.0.22 — crypto.wasm kept for the USODIUM1 header; docs/WASM-AUDIT.md 101). **`sharelink` (tab 102) is DONE** (10 bugs; links read as they arrive — `readShareLink` in `src/lib/sodium-format.ts`; password typed twice; long-link note). **`hash` (tab 103) is DONE** (10 bugs; engine → hash-wasm in `src/workers/hash.worker.ts`, 23 algorithms; checksum lists; reference `scripts/make-hash-reference.py` needs `pip install pycryptodomex blake3 xxhash crc32c`, the suites also use `apt install xxhash rhash` where present). **`password` (tab 104) is DONE** (3 bugs; randombytes_uniform from libsodium.js; exact entropy in `src/lib/passwords.ts`). **`passphrase` (tab 105) is DONE** (3 bugs — the word list was not checked; libsodium.js; the lazy suite now sees root `data/` / `vendor/` / `models/` files). **`qr` (tab 106) is DONE** (7 bugs — UPI amounts with commas were dropped; zxing-wasm 3.1.7 is the latest; `src/lib/qrdata.ts`; the suites read codes back with zbar too: `apt install zbar-tools dmtx-utils`). **`barcode` (tab 107) is DONE** (5 bugs — zint padded short EANs with zeros without a word; `src/lib/barcodes.ts`; reference `scripts/make-barcode-reference.py`, `pip install python-stdnum`). **`scan` (tab 108) is DONE** (3 bugs — a second Start left the camera on; codes shown field by field: `describeCode` in `src/lib/qrdata.ts`). **`zip` (tab 109) is DONE** (5 bugs; engine → 7-Zip (7z-wasm 1.2.0) in `src/workers/sevenzip.worker.ts`, zip.js only above 1.5 GB / 256 MB on phones; 7z format added). **`unzip` (tab 110) is DONE** (3 bugs; 7-Zip reads every archive, libarchive.js removed; RAR fixtures from rarfile, reference `unar`). **Area security-codes is complete (11 tabs: 100 – 110)** — complete suites after it: see BUGHUNT. Complete suites after it: unit 21,097 green; e2e 6,005 / 6,010 — the QR box name fixed; four load flakes (formphoto, keycode, mermaid, resume) pass alone: **look at keycode's and mermaid's timing** (reviewed tabs), formphoto and resume with their areas. **Area images1 has begun: `image` (tab 111) and `batch` (tab 112) are DONE** (4 + 4 bugs; resizing → @jsquash/resize in linear light; JPEG of a transparent picture on white; straighten crops its corners; unique result names). **`heic` (tab 113) is DONE** (3 bugs — iPhone colours: Display P3 → sRGB with lcms-wasm in the codec worker; reference `scripts/make-heic-reference.py`, `pip install pillow-heif`). **`passport` (tab 114) is DONE** (4 bugs; `src/lib/camera.ts` words camera errors for every camera tab). **`formphoto` (tab 115) is DONE** (8 bugs — KB read strictly, dpi before padding, metacore padding exact (rebuilt metacore.wasm), no download of an over-max file; the load flake fixed). **`bgremove` (tab 116) is DONE** (8 bugs; its `.swatch` CSS had broken the Color tab's sample — `.bg-swatch` now). **`cartoon` (tab 117) is DONE** (7 bugs; see-through photos on white — `onWhite` in imgio; one AI painting at a time). **Complete suites for images1:** unit 21,138 green; e2e 6,104 / 6,111 — the 7 red checks were the new redact and watermark tests run against the old build (edited during the run); both green on the new build. **`redact` (118), `watermark` (119), `caption` (120), `collage` (121) are DONE** (17 bugs). **`exif` (122) is DONE** (8 bugs; engine replaced by ExifTool 13.42 on zeroperl — an iPhone HEIC's position was hidden). **DONE: todo.md item 2 (owner's choice) — FFmpeg tab, 21 new jobs** (39 in all; `src/lib/ffjobs.ts`, the tab rewritten on it; unit `ffjobs.test.mjs` 110 — native FFmpeg 6.1, `apt install ffmpeg`; e2e `ffmpeg.e2e.mjs` 68, 26 minutes, green; the core's JPEG encoder crash found and avoided — MozJPEG makes every JPEG). **`scanner` (tab 123) is DONE** (12 bugs; page finding → DocCornerNet LEAN (scanic-ml 0.2.0, MIT) on the app's ONNX Runtime Web, docs/WASM-AUDIT.md 121 — on 17 real photos 15 found against 10, on 53 generated 43 against 20; imgproc got OpenCV's area resize `p_resize_area`; fixtures `scripts/make-scan-photos.py`, `scripts/make-scanner-reference.py` — `pip install scikit-image opencv-python-headless`). **`ocr` (tab 124) is DONE** (6 bugs — a language file that could not be fetched hung the tab for ever; sideways pictures turned by themselves; the shared picker no longer forces the phone's camera, which also fixed Passport and Signature). **`signature` (tab 125) is DONE** (5 bugs — a narrower window cut the signature off; the ink colour; fonts only for "Type"). **Area images2 is complete (tabs 118 – 125).** The complete suites for it: unit — every assertion passed when the machine was not saturated (a parallel browser run made Vite's module loader time out at 60 s: run `npm test` alone); the complete browser run was restarted on a snapshot (`scratchpad/fullrun`, log `full-e2e2.log`). **Area pdf is under way:** `pdf-merge` (126, 4 bugs — **MuPDF's graftPage dropped every annotation, link, form field and outline**; new `mergePdfs` / `subsetPdf` in `src/lib/pdf.ts`; unit `pdfpages.test.mjs` read back by pypdf), `pdf-split` (127, 4), `pdf-organize` (128, 4), `img2pdf` (129, 3), `pdf2img` (130, 4), `pdf-compress` (131, 5 — a PDF chosen mid-run got the first one's result), `pdf-sign` (132, 6 — the signature went on the page being read), `pdf-fill` (133, 3) are DONE. `pdf-unlock` (134, 1), `pdf-protect` (135, 2), `pdf2text` (136, 4), `pdf-pagenum` (137, 2), `pdf-watermark` (138, 2) are DONE — **area pdf is complete (13 tabs: 126 – 138, 42 bugs)**; its complete browser run: 6,253 / 6,265 — 12 checks in 7 suites (graphviz, jq, keycode, redact, resume, sodium, speaker) failed on the saturated machine and all pass when run again (sodium's PyNaCl step now says why instead of crashing; look at resume's "photo included" with its tab). **Area docs2 has begun: `epub` (tab 139) is DONE** (17 bugs — the Federal Register's three columns were read across, line by line; margin stamps; bold/size of a line; U+FFFF; formulas; bookmarks; /Lang; the tab froze; a newer PDF did not end a run; WASM-AUDIT 136: our XY-cut stays, MuPDF's `segment` reads worse; textcore.wasm rebuilt — `t_xycut` has a `minh` argument; new unit `pdf2epub.test.mjs`, reference `scripts/make-epub-reference.py` (poppler-utils); **epubcheck**: Java 21 + the jar from github.com/w3c/epubcheck/releases unpacked under /opt/epubcheck* or `EPUBCHECK=`). **`sheet` (tab 140) is DONE** (18 bugs — Excel's error values, durations past 24 h, 15-digit numbers, +91 phone numbers and long IDs no longer turned into numbers, JSON keys and IDs, Windows-1252 / UTF-16 CSVs, web-page ".xls" and Excel 2003 XML read; sheet.wasm rebuilt; every cell of five workbooks held to LibreOffice Calc — `python3 scripts/make-sheet-fixtures.py` needs openpyxl + LibreOffice). **`markdown` (tab 141) is DONE** (12 bugs — a footnote link left the tab and lost the text; Ctrl+K stole the focus (shell); Ctrl+P printed the app; remote pictures; undoable toggles; GitHub heading ids; the 744 GFM spec examples in the unit suite; github-slugger is a test-only devDependency). **`invoice` (142, 7 bugs — the UPI QR wrote @ as %40), `rent` (143, 6 — cash receipts spilled onto empty pages; 36-month cut), `resume` (144, 6 — links, JPEG photo, the download did not wait for the photo: the full run's flaky "photo included") are DONE — area docs2 is complete (tabs 139 – 144).** **Area audio has begun: `audio` (145, 5 bugs — every file was decoded at the device's rate; `decodeAudio` now decodes at the file's own rate, shared by noise / pitch / stt / slideshow) and `tts` (146, 6 — after Stop the Speak button stayed busy for good; two runs on one ONNX session) are DONE.** Also: the unit harness no longer times module fetches out at 60 s (`tests/unit.mjs` — the crashed suites of busy runs). The STT suite passes on the new decoding (11/11). **`noise` (147, 11 bugs) is DONE — engine replaced: Jitsi's RNNoise 0.2 build (`@jitsi/rnnoise-wasm` 0.2.1; ours ran the release's debug float weights, 4× larger), reference `bash scripts/make-rnnoise-reference.sh` (native release); a strength is only mixed now; 16-bit WAV written by the browser's own rule (Chromium ÷32767 above zero) so saving unchanged is lossless — audio.wasm rebuilt (`a_scale`, `a_wav` flag).** **`pitch` (148, 8 bugs) is DONE — engine replaced: Signalsmith Stretch 1.3.2 (`signalsmith-stretch`, official wasm/AudioWorklet, MIT) rendered offline (`src/lib/stretch.ts`); our WSOLA removed from audio.wasm.** **`stt` (149, 11 bugs) — the names box now guides the whole recording (`carry_initial_prompt`, whisper.wasm rebuilt); decoded at 16 kHz; a new file clears the old transcript. Its e2e: 18 / 19, the one red was the test's own pattern (fixed).** **Area video (150 – 155) reviewed and fixed: AAC for MP4 sound everywhere by @mediabunny/aac-encoder (`src/lib/aac.ts`: `ensureAac`, `finishRecording`), Video Compressor (Vorbis kept in MP4, size mode made files bigger), Slideshow (snapshot), FFmpeg (new file during a job; libav.js checked — stays), Screencast (countdown), Screenshot (cloned tracks kept the share alive; PNG gallery), YouTube (player of another video; `src/lib/ytclip.ts`). Their e2e run: 165 / 168 — Slideshow's "newest music" check read the wrong card (test fixed, 19/19); FFmpeg's "reverse" failed only under load (passes alone); FFmpeg's solo run 70 / 71 found that the "new file" stop note was wiped by the probe (fixed; re-run in progress).** **`terminal` (156, 3 bugs — a crashed shell left the terminal dead; v86 recorded in WASM-AUDIT 153 for the owner) is DONE. Area everyday-device (157 – 176, 61 bugs) is DONE:** the timers ring in a background tab (one timeout per planned end set at Start, planned ends, sleep counted by `timerNow()`, wake lock asked for again, a setting changed keeps the run), Dice and Coin on libsodium.js (WASM-AUDIT 155), Random Number up to 2⁵³; camera / microphone requests gated (no stream left on), the compass from the whole orientation (`src/lib/sensors.ts`, unit `sensors.test.mjs` held to the W3C spec's example), the level in landscape, the keyboard's navigation keys and number pad, Leq in the sound meter. **ALL 176 TABS REVIEWED.** Owner, 20 Nov 2026: "Be thorough in the bug hunt and test cases coverage" → **cross-cutting sweeps added** (docs/BUGHUNT.md "Cross-cutting sweeps"): `touch-targets.e2e.mjs` (every phone tab's controls ≥ 44 px), `a11y.e2e.mjs` (axe-core, WCAG 2.2 A/AA, every page, desktop light + dark, phone dark — 11 kinds of fault fixed: hint contrast, undefined CSS colours, Markdown `pre lang`, nameless selects …), unit `css-vars.test.mjs`; FFmpeg's Stop during the load fixed; a second look at Dead Pixel Test (iPhone trap), Ruler (zoom), Dice (screen readers). Tracker: 1,197 bugs fixed, 21,893 checks added (after the sweeps below: 1,220 and 21,918). Unit suites complete: 21,731 / 21,731. Then `junk-files.e2e.mjs` (empty and random files in all 71 file pickers: ten text tabs read Windows-1252 and refuse binary files through `src/lib/textfile.ts`; the scanner and FFmpeg say what is wrong), probes with nothing to fix (360 px phone, rapid tab switching, keyboard focus on every control), and **half a megabyte pasted into every text box: Rent Receipt froze for over 40 s → every box of the three document forms has a length limit, rows stop at 100 (`cutText`, `MAX_*` in `src/lib/docrules.ts`)**. Then: Morse Code (a long text crashed) and Unicode Inspector (2.6 s a key) fixed; 100 KB in every one-line box → Mock Data froze and Markdown Table took 0.45 s a key in a big sheet (fixed); phone sideways: clean; **PDF → Images kept its pictures after the tab was left** (fixed; the harness's `released()` checks it in the sixteen suites of tabs with blob URLs); **a refused engine download left twelve tabs silent with an uncaught error** (the shell says it now; new suite `engine-download.e2e.mjs`). The complete e2e run (before these): 6,537 / 6,540 — three test races fixed; FFmpeg's Stop check raced a 1.6 s job (now waits for "Working"). Also since: reduced motion respected, big lists no longer overflow the call stack (Create Zip 150,000 files, Extract Archive, Markdown Table 160,000 rows), favorites follow a data clear in another tab; time zones (IST, Pacific), long file names, timers after leave, listeners, workers: clean. Unit 21,756 / 21,756. **The complete e2e run on the new build: green** — 6,596 / 6,597 in 192 suites, the one red being FFmpeg's page crash, which is the headless shell's own (signal 11 in Chromium; the full Chromium runs the same long session 72 / 72; the suite runs its Stop checks on a fresh page: 72 / 72) — docs/BUGHUNT.md. **Owner, 20 Nov 2026: v86 left out completely.** **Owner, 20 Nov 2026: ten everyday ideas added to docs/potentials.md (#61 – #70, "add all ten"); next work: "nothing for now"; then "merge to main and push … make it live".** **Going live (20 Nov 2026):** the Pages build had stopped at one unit check on GitHub's machine — `ubuntu-latest` is now Ubuntu 26.04, whose `sha256sum` (uutils 0.10) cannot read an escaped checksum line; the Hash tab now writes a name with a backslash as it is (GNU, uutils and BusyBox all read it), line breaks still escaped (docs/BUGHUNT.md, sweeps). Unit 21,763 / 21,763; then merged into `main` and pushed. **The owner switched Pages on; the site is published from the repository's default branch, `claude/exciting-bohr-b9yfwc` (Pages' environment refused `main`): https://ddastoor.github.io/utils/** — the workflow now builds and tests every branch and publishes only from the default branch (CLAUDE.md §7). **Owner rule, 20 Nov 2026: a size check before every new app from docs/potentials.md** — the MB it adds, the new total against GitHub Pages' 1 GB (now 512 MB, 488 MB of room), what could be removed to make room; then the owner decides (CLAUDE.md top). **Owner, 20 Nov 2026: Speech to Text removed completely** (and Auto Subtitles from the potentials) to make room for apps used more often — 175 tabs, the site 512 MB; **EPUB Reader added to the potentials (#71)**. **Owner, 20 Nov 2026: OCR takes a photo with the camera** — the phone's back camera, the PC's webcam, live in the page with Snap (`src/lib/livecam.ts`, shared; OCR e2e 57). **Then: the camera in every tab that takes a picture** (built into `imageInput` / `imagePicker`; standing rule in CLAUDE.md §2; sweep `tests/e2e/camera.e2e.mjs`), merged into `main` at the owner's word. **Queue (owner, 21 Nov 2026), in this order:** (1) OpenPGP — a second mode, "Latest standard (RFC 9580)", beside the GnuPG-compatible one, which stays exactly as it is — **done** (`src/lib/pgpstd.ts`; unit `pgp9580.test.mjs` 68, e2e `pgp9580.e2e.mjs` 40 against rsop (rPGP) and sqop (Sequoia, OpenSSL backend) built with cargo — see HANDOFF; GnuPG suite 34/34 unchanged); (2) camera in EXIF and beside FFmpeg's main picker — done (964a9a4); (2b) **Photo Dictionary on PCs too** — owner, 21 Nov 2026 ("you missed out the photo dictionary app"; asked, chose PC + phone with the webcam): done — the shared live camera, platform 'both', e2e 55, camera sweep 39; (3) **PDF → EPUB — DONE 21 Nov 2026** (the owner's reading-order rule: side-by-side pieces read one after another under "Page N, part K"; the owner's five test PDFs — AJUR, 2611.25554v1, another_one, test_1, test_2, kept in the session scratchpad `epub-owner/` (ask the owner again in a new session) — converted and read page by page; then the owner's **strict rule for pictures**: none dropped, each kept exactly (JPEG byte for byte, others their own pixels as PNG, composed / overlaid ones drawn at their own resolution in colour), no OCR of any sort (a scan keeps its picture, its OCR text is not used). CLAUDE.md §3 PDF → EPUB "as built after the owner's test PDFs"; docs/BUGHUNT.md last entry; unit pdf2epub 94 + xycut 33, e2e epub 52. Scratchpad tools: `epubfix/run.mjs` (convert + screenshot), `dbg-run.mjs` (DEBUG_PAGE=n), `piccheck.mjs` (every picture in the EPUB). Owner, 21 Nov 2026, asked what comes before potentials.md: answered — EPUB (done), TTS offline (now), Regex flavours, Photo Dictionary plan, the lighter in-browser Indian voice (waiting for the owner's pick), then the JS/TS → WebAssembly sweep (moved to docs/potentials.md #74 by the owner, 21 Nov 2026) and potentials.md (#54 draw.io measured: 49.5 MB, PC only, JavaScript allowed for it by the owner; stateless open → edit → download). (5a) **Text-to-Speech "Offline on this PC" — BUILT 21 Nov 2026** (owner: the mode PC only, the tab PC + mobile; many large voices, the Indian accent as light as possible): `src/tools/tts-offline.ts` (loaded when the mode is chosen), `src/lib/offline-tts/` — `catalogue.json` (430 voices in 45 models: Indian 63, American 73, British/Irish 108, other 37, not documented 149; `python3 scripts/make-offline-tts-catalogue.py`), `plan.ts` (choices → job, engine runs, sizes), `scripts.ts` (.cmd hybrid / .sh; uv from PyPI by SHA-256; a Hugging Face token asked for once for gated models), `driver.py` (engines: Piper, Kokoro (hexgrad's own pipeline), Parler-TTS (Indic Parler — gated —, Large v1, Mini v1.1), XTTS-v2 (studio voices + voices from Indian clips, CPML accepted in the tab), Pocket TTS) — every engine run here on the CPU with pinned packages; unit `offline-tts.test.mjs` 25 (+1 with OFFLINE_TTS_E2E=1) and `offline-tts-plan.test.mjs` 70, e2e `tts-offline.e2e.mjs` 31. **Screencast / Screenshot (owner, 21 Nov 2026): area recordings were black — fixed (canvas crop, pixel test); "Show the mouse pointer" in both (Screencast new; Screenshot's now works when changed during a share).** **Owner, 21 Nov 2026 — the order from here: (1) finish the Indian-accent ranking pop-up, (2) the Photo Dictionary upgrade (todo.md #6; CLAUDE.md §3 Photo Dictionary "To build next" 1 – 4: Wikipedia box, all uncommon words, the full text with phrase look-up, line-break hyphens), (3) the rest of the voice work (Kyutai TTS 1.6B — generator code started: its 594 voices from kyutai/tts-voices, model files config.json + dsm_tts_1e68beda@240.safetensors 3.68 GB + tokenizer-e351c8d8-checkpoint125.safetensors + tokenizer_spm_8k_en_fr_audio.model; F5-TTS, VibeVoice; the 56 Indian donors for the cloning engines), the SuperUtils rename (todo #5), the regex flavours, then docs/potentials.md (show the list, the owner picks, size check, build, remove).** **DONE 21 Nov 2026 — the Indian-accent ranking pop-up** (TTS offline; 63 voices measured; CLAUDE.md §3 Text-to-Speech, "Indian accents, lightest first"). **DONE 21 Nov 2026 — the Photo Dictionary upgrade and the OCR tab on the phone (to-do #6 and #9, both in todo.md's Done):** Wikipedia boxes, every uncommon word, the page's text with phrase look-ups, joined line-break words (31dbd3e); the camera's still on phones, the page found and straightened before reading in both tabs (a screenshot read as it is), and a "snap again" hint below 60 % confidence or under 25 words (`POOR` in `src/lib/ocr.ts`). Measured and not kept: sharpening, upscaling, Sauvola thresholding, PaddleOCR PP-OCRv6 (docs/WASM-AUDIT.md, tab 122). The measuring: `python3 scripts/make-kindle-photos.py OUT --count 24` + `node scripts/measure-ocr.mjs OUT --prep page,page+sharp,… [--param name=value]`. **IN PROGRESS: to-do #7 (TTS offline, the rest of round 2).** Done first: the scripts ran each engine with `uv run --with`, which ignores `UV_TORCH_BACKEND` — every Linux PC got the 4 GB CUDA build of PyTorch; now each engine has `envs/<engine>` made once by `uv pip install` (PyTorch's build fits the PC; checked here: MMS → `torch 2.15.0+cpu`). The environment now allows download.pytorch.org and download-r2.pytorch.org (docs/HANDOFF.md §6). **Kyutai TTS 1.6B is in (21 Nov 2026): 601 voices** — one per recording of kyutai/tts-voices with an embedding; run here (≈ 8.5× slower than real time, 15 GB of memory, every word read back by Whisper at 0.5×, 1× and 2×); recordings without a description filed by the language Whisper hears (`scripts/accent-survey/languages.py`: Spanish, French, Malay, Hindi) or the accent CommonAccent hears clearly — CLAUDE.md §3 TTS offline. **Then (21 Nov 2026, in progress):** every engine that clones has the same 163 recordings (`clone_clips()`: the 57 Indian voice donations as Kyutai files them + VCTK's 106 speakers; the old ids kept); **F5-TTS** in driver.py and the catalogue (162 English recordings with Whisper transcripts — `scripts/make-clip-transcripts.py`, 48 recordings over 11.5 s cut after a whole word); **VibeVoice 1.5B** (Microsoft's own `vibevoice` 0.0.1 wheel) in driver.py and the catalogue, tagged "not run yet". Running: the Kyutai survey (`run.py WORK kyutai`, resumes per sentence after an out-of-memory kill), F5's first run here. Still to do in #7: run VibeVoice, Chatterbox / Turbo, VoxCPM2, Bark (full) here as disk and memory allow (one at a time; the Kyutai survey holds 9 GB of memory — no heavy browser suites beside it); measure the new Indian voices (Kyutai 61, F5 59, XTTS 52 new, Chatterbox ×2, VoxCPM2, VibeVoice) with `run.py`, then `make-indian-accents.py` and the generator. **Owner, 21 Nov 2026 (done the same day, 241ab7c): to-do #11 — photos taken with the phone held sideways are set upright in the Photo Dictionary and the OCR tab.** **Owner, 21 Nov 2026 (later): "the OCR app also should be extremely good, especially on the phone, when I click it at different angles"** — both tabs level a slanted photo (5° and more) before the quarter turns, and **every turn and levelling is now tried by a quick reading** (`uprightByReading` in `src/lib/upright.ts`): measuring it on the 24-photo set found that #11's letter-based turn, live for a few hours, spoiled two soft upright photos (98 % → 2 %, 80 % → 0 %) — fixed, and both photos are fixtures now (docs/BUGHUNT.md). Measured with `node scripts/measure-ocr.mjs DIR --prep page,page+level --tilt DEG` (the set: `python3 scripts/make-kindle-photos.py DIR --count 24`): level 67.0 % as before, 25° 53.9 → 61.9 %, −35° 46.1 → 57.8 %, 90° 55.8 → 63.5 %. **Done the same day:** the lines' direction and slant from projection profiles (`p_text_lines`, own C in imgproc; CLAUDE.md §3 OCR, "At any angle"): level 67.0 %, 25° 63.0 %, −35° 59.3 %, 90° 66.0 %, 180° 65.8 % (the page alone: 67.0 / 53.9 / 46.1 / 55.8 / 1.8 %). Left for later (ask the owner before more): the page finder takes a wrong outline in some tilted whole photos (kindle-06 of the set at 25° / −35°). TTS (#7) meanwhile: Bark small and Qwen 0.6B run with their locks (smoke tests OK); the Kyutai survey was killed for memory a third time (restart `run.py WORK kyutai` alone — it resumes per sentence). **Then #8 (regex flavours) and #10 (bc variables — the owner's answer repeated on 21 Nov 2026: one Enter, one value, one name; each printed row its own name), then the potentials process (CLAUDE.md top).** **DONE 21 Nov 2026 — the app is SuperUtils** (todo.md #5; CLAUDE.md §1 "App name": what was renamed and what was kept on purpose; the owner deletes his old SuperTools-TTS folder). **Owner, 21 Nov 2026: the Regex Tester's flavours are todo.md #8 (they had been only in CLAUDE.md §3); SliceDiceGrapher — paste a range from Excel / LibreOffice or open a workbook → pivots and graphs from presets → each one downloadable as an image — is docs/potentials.md #75 (Perspective 3.8, WebAssembly; waiting for the owner's pick).** **Owner, 21 Nov 2026 — in progress: a pop-up in the TTS offline mode ranking every Indian voice from the lightest (most British) accent to the strongest, with the model — measured by the accent model (`scratchpad/otts/bin/accrun.sh`, results to `scripts/data/`).** **Owner's run, 21 Nov 2026: Indic Parler-TTS refused his token — the script now checks the token at once and names the cause (wrong token / conditions not accepted / fine-grained token).** **Owner's run, 21 Nov 2026: "== Parler-TTS: 1 voice" then silence — fixed (uv no longer quiet, first-run sizes under each heading, the driver says when it starts and downloads; docs/BUGHUNT.md). Agreed process after the work in hand: show docs/potentials.md, the owner picks, size check, build, remove from the list, repeat (CLAUDE.md top). In progress: Kyutai TTS 1.6B, F5-TTS and VibeVoice adapters are in `scripts/wip/offline-tts-engines-next.py` (not yet in driver.py — the catalogue does not have them yet); the 56 clearly-Indian voice donations (`scratchpad/otts/bin/donors.json`) for the cloning engines.** **ROUND 2 (owner, 21 Nov 2026: "include them all" — none of it is on the site) — 626 voices in 64 models, 16 engines:** added MeloTTS (sherpa-onnx; unknown words through our port of g2p_en, numbers by `spoken()`), Supertonic 1/2/3, Indic Tiny TTS, Qwen3-TTS (0.6B and 1.7B CustomVoice, 12 VoiceDesign voices), OmniVoice (40 voices of sex × age × accent), Bark and Bark small (20 presets), Chatterbox and Turbo, Veena, VoxCPM2, SYSPIN, MMS, Pocket TTS with voice cloning (gated); unit 32 + 114, e2e 33. **Run here and read back by Whisper, pitch and an accent model (SpeechBrain CommonAccent, `scratchpad/otts/bin/`):** MeloTTS, Supertonic (all 30), Indic Tiny, MMS, Qwen 0.6B (all 9), VoiceDesign (10 descriptions — **no accent comes through in English**, so its voices promise none), OmniVoice (8 — **its Indian accent comes through**). **Still to run here** (tagged "not run by SuperTools yet" in the tab, `UNTRIED` in the generator): SYSPIN (job `scratchpad/otts/sy1`), Bark small (one preset alone — 20 beside another run did not finish one in 8 minutes), Chatterbox / Turbo (needs a second PyTorch 2.6, disk), VoxCPM2 (5 GB), Veena (7.6 GB), Bark full; not looked at yet: Kyutai TTS 1.6B, VibeVoice, F5-TTS. Disk is the limit here (≈ 6 GB free with the uv cache's PyTorch): delete each model after its run. **Not run here (round 1):** the Windows script (PowerShell could not be installed in the sandbox — read by its text only), Indic Parler-TTS itself (gated: no token here; its code is Parler Mini's, which ran), Parler Large (9.3 GB, disk). Candidates left for later (docs/BUGHUNT.md "TTS offline"): MeloTTS EN_INDIA (its package needs torch < 2.0; sherpa-onnx 2.x drops unknown words), Chatterbox (pins torch 2.6), Indic-Speak and Veena (GPU, gated), ZONOS3 (accent dose; C++ CLI). Earlier note of the plan: (5a) Text-to-Speech "Offline" mode, PC only (owner, 21 Nov 2026: "I intend that this runs entirely from the user's PC, not in the browser … find out whether this operating system is Linux or Windows, and appropriately download whatever is needed for the user to run it. Also give instructions in the offline mode. Also make this offline mode for PC only. Okay, go ahead to build out this offline mode next"; the existing mode untouched; purpose: large, high-quality models — the light Indian accent one — that the site cannot host). Plan in CLAUDE.md §3 Text-to-Speech, "Offline mode". **Owner, later on 21 Nov 2026:** the tab itself stays PC + mobile — only the Offline mode is PC only; and in it "Knock yourself out and include many more large, sophisticated models" — US, UK and Indian English and more, many more voices, the Indian accent "as light as possible" (the models go to the PC, so the site's size limit does not apply). (6) **Text-to-Speech: a lighter Indian English accent** (owner, 21 Nov 2026: "the Indian accents … are too thick … latest, more polished, thinner Indian accents with good diction and clarity?" — answered: Kokoro's Hindi voices reading English (≈ 0.5 MB each), MeloTTS EN_INDIA (MIT, ≈ 100–170 MB as ONNX), Kokoro Indian-English fine-tunes; offered listening samples, then the size check — waiting for the owner). (5) **Regex Tester: a choice of flavours** (owner, 21 Nov 2026: Python, Perl / PCRE and the other standard ones — "make a note of this and build it out when you get a chance"; CLAUDE.md §3 Text & Dev, `regex`). (4) **Then: the owner's Photo Dictionary plan of 21 Nov 2026** (CLAUDE.md §3 Photo Dictionary, "To build next"): a live Wikipedia box under every word's meaning; as many words as are uncommon instead of a fixed 20; the complete OCR text before the list, where a selected phrase is searched on Wikipedia and added to the list. Next: the owner picks from docs/potentials.md (size check first). **NEXT (done unless noted): the owner's questions (todo item 1, potentials #4 Pandoc / #54 draw.io / #55 Cut Out Anything and the rest; v86: left out completely, owner 20 Nov 2026) and the final report.** **NEXT: fix what the complete e2e run finds (a suite that fails under load is re-run alone by the harness; look at those too); then ask the owner: todo.md's open items, potentials #4 Pandoc (all its uses as buttons), #54 draw.io, #55 Cut Out Anything (v86: left out completely, owner 20 Nov 2026); the final report.** The CLAUDE.md "as built" notes of the PDF tabs 126 – 138 are written (§3 "PDF Toolkit"). The app shell is DONE (touch targets of 44 px on phones, the placeholder counts the device's tools). Done meanwhile: todo item 4 (yt-dlp download button), item 3 withdrawn; owner rule: no more Hindi work (CLAUDE.md top), `ocr`, `signature` (end of area images2); then
  images1 → images2 → pdf → docs2 → audio → video → terminal → everyday-device (+ the app shell).
  (old note, done:) `periodic` (`src/tools/math.ts`, engine mathcore), then the complete suites for the area;
  per tab: the
  existing-module check with its entry in `docs/WASM-AUDIT.md` first (the survey of entry 56 covers calculators:
  no tried-and-tested WebAssembly calculator exists), then bugs, tests, fixes. Reference tools at hand: mpmath
  (`pip install mpmath`), Python's `decimal` / `fractions` / `datetime` / `zoneinfo`.
  After calc-core: calc2-math → text → … as listed below.
- **Graphviz (tab 55, `graphviz`): DONE (19 Nov 2026).** Existing modules first (`docs/WASM-AUDIT.md` entry 55):
  Viz.js 3.31 and @hpcc-js/wasm-graphviz 1.30 both **trap on valid graphs** (an upstream fault in `storeline()`: a
  label whose first line is empty), so the tab keeps a build of our own — now **Graphviz 16.1.0** from the official
  release (gitlab.com; SHA-256 in `wasm/graphviz/build.sh`) with `storeline.patch`, `triangulation.patch` +
  `st_delaunay.h` (prism overlap removal on our C port of Delaunator — no WebAssembly build had it), `qsort.c` /
  `rand.c` (glibc's: dot, neato, twopi, osage, patchwork are byte for byte the native tool's on 457 graph files),
  assertions kept (`-UNDEBUG`), text measured by the browser through a "textlayout" plugin. New worker (a fresh
  instance per drawing), client (newest text wins), page (CLAUDE.md §3 "Graphviz", §5.1l). 22 bugs; unit 32 → 686,
  e2e 23 → 81; reference = the native `dot` of the same source (`scripts/make-graphviz-reference.mjs`, 3,464
  drawings). **Build tree for quick rebuilds** (lost with the container; `ZIG=/tmp/zig/x/ziglang/zig
  WORK=/tmp/graphviz-build3 wasm/graphviz/build.sh` recreates it in ≈ 4 min): `/tmp/graphviz-build3`
  (`native/cmd/dot/dot_static` = the reference tool). To tell the owner at the end: the upstream crash is worth
  reporting to the Graphviz project (patch ready); native Graphviz 16.1.0 aborts on two hazard graphs.
- **Code Formatter (tab 54, `prettier`): DONE (19 Nov 2026).** Engines by evidence (`docs/WASM-AUDIT.md` entry 54;
  CLAUDE.md §3 "Code Formatter"): **Biome's official wasm** for JS / TS / CSS / SCSS / YAML / GraphQL, **`@dprint/json`**
  for JSON, **`dprint-plugin-markup`** (+ Biome for what stands inside) for HTML and Vue, **Prettier** for Markdown and
  as the fallback. 13 bugs; unit `tests/unit/codefmt.test.mjs` 205, e2e `tests/e2e/prettier.e2e.mjs` 85.
  To change or update an engine: `node scripts/make-codefmt-layout.mjs`, read the diff of
  `tests/fixtures/codefmt/layout.json`, run both suites. The readers the suites rest on: `tests/lib/codefmt-check.mjs`.
  **For the owner to know (said in the final report too):** Biome's module is 70 MB (18 MB over the wire, fetched
  with the first Format of one of its languages); `dist/` is now about 705 MB of GitHub Pages' 1 GB. A module of
  3–6 MB could be built by us from the same Biome crates if the size ever hurts (not done: the official build
  exists and covers everything — rule order).
- **SQL Formatter (tab 53): DONE (19 Nov 2026)** — the sqlformat crate changed the meaning of SQL and no established
  WebAssembly SQL formatter exists, so the tab has **our own formatter** now (`wasm/devcore/src/sqlfmt.rs`; CLAUDE.md
  §3 "SQL Formatter"; `docs/WASM-AUDIT.md` entry 53). 24 bugs, unit 113, e2e 49. To change its layout: edit the
  engine, `bash wasm/devcore/build.sh` (or the one-feature cargo line in it), `node scripts/make-sqlfmt-layout.mjs`,
  **read the diff of `tests/fixtures/sqlfmt/layout.json`**, run `node tests/unit.mjs sqlfmt` and
  `node tests/e2e.mjs sqlfmt` (the e2e uses python3 with `pip install sqlglot sqlparse`; without them those two
  readers are skipped with a note).
- **SQLite Playground (tab 52): DONE** — 22 bugs, unit 106 (native SQLite as reference), e2e 63; CLAUDE.md §3
  "SQLite Playground".
- **Owner's to-do list: `todo.md`** ("to do"). First item (17 Nov 2026): a JS/TS → WebAssembly sweep.
  **Owner, 17 Nov 2026: do NOT start to-do items on your own** — after this hunt, show the owner the items and ask
  which ones to do.
- **Owner, 17 Nov 2026:** "increase test coverage significantly for each app/utility" — every tab's suite must grow in
  this pass (tracker column T), not only the tabs where a bug was found.
- **Shell + whole-app results so far:** see "Bug hunt log" at the end of the tracker.
- **Done so far (17 Nov 2026):** app shell + whole-app sweep (10 fixes); **area `net` — all 10 tabs** (cidr, chmod, x509,
  sshkey, hmac, pwhash, apikey, curl, totp, pwstrength): 51 bugs fixed, 592 checks added, each pinned against an
  independent reference (real curl, GNU chmod, OpenSSL, Python ipaddress / cryptography / hashlib / zxcvbn, RFC vectors).
- **Area `misc` done too** (cron, semver, glob, patch, hexview, escape, unicode, logview, sla, transfer, mermaid): 59
  bugs, 350 checks; three engines replaced by our own Rust (npm-exact semver, Unicode glob, GNU-like patch).
- **Area `bitswebref` done too** (bitwise, ieee754, baseenc, bindecode, httpstatus, mime, ports, ascii, keycode,
  contrast, gradient, shadow, svgo): 63 bugs, 500 checks. Biggest: SVG Optimizer refused every file with a DOCTYPE,
  its Safe mode did nothing and some optimised drawings looked different (now every result is rendered and compared,
  with a safe fallback); the binary decoder's CBOR / MessagePack readers are now our own Rust; files ≥ 8 MiB trapped
  the Base32/64 engine; float32 rounding on ties; Key Codes was a keyboard trap.
- **Area `dev-data2` done too** (json, regex, base64, urlenc, epoch, uuid, color, jwt, xml, json2types, jsondiff,
  mockdata, mdtable): 91 bugs, 632 checks. Four engines written in Rust because the JS could not be made correct:
  a lossless JSON formatter (JSON.stringify reordered keys, dropped duplicates, rounded big numbers), a JSON diff
  that aligns lists, an XML formatter that moves white space only (the DOM round trip trimmed text and lost the
  DOCTYPE), and a JSON → types generator whose output is compiled by tsc / go / rustc / javac / python in the suite.
  Also: v7 UUIDs strictly increasing (crypto.wasm), CSS Color 4 gamut mapping (mathcore), regex matching in a worker
  with a time limit. The small tabs moved from `src/tools/text.ts` to `src/tools/software/dev1.ts`; colour reading
  is `src/lib/color.ts`.
  Running total: **47 of 176 tabs reviewed, 264 bugs fixed, 2,074 checks added** (+ shell).
  Verified at that commit: unit 4567/4567 (39 suites, 12 runs in a row); complete e2e 4,580 checks in 188 suites, all
  passing (mermaid, resume and one mdtable timing check only when re-run alone — CPU contention, as before).
  For the reference generator: `pip install --user pyjwt lxml tzdata` (the tests themselves only read its JSON).
- **Area `data-engines` in progress (17 Nov 2026):** done — **jq** (worker with stop / time limit / output stop; glue
  follows jq's main.c; native jq 1.8.2 as the reference for 4,903 cases), **yaml** (own value model and writers:
  digits kept, YAML 1.1-safe quoting, dates / .inf / .nan travel; PyYAML, ruamel.yaml and tomllib read every output),
  **jsonschema** (exact numbers, IDN formats, safe inference, plain messages; python-jsonschema verdicts for 5,338
  pairs), **python** (recursion guard for the browser's two stacks, lru_cache in Python, local time with tzdata's
  names, socket stand-in + asyncio, pbkdf2_hmac; new output pane that survives floods and shows \r / colours / the
  answers to input(); native CPython 3.14.8 as the reference for 69 programs — details in CLAUDE.md §5.1m).
  Still open in this area: nothing (sqlite, sqlfmt, prettier and graphviz done since).
  Running total: **51 of 176 tabs reviewed, 333 bugs fixed, 14,702 checks added** (+ shell).
  After `sqlite`, `sqlfmt` and `prettier` (19 Nov 2026): **54 of 176 tabs reviewed, 393 bugs fixed, 16,274 checks added**.
  After `graphviz` (19 Nov 2026): **55 of 176 tabs reviewed, 415 bugs fixed, 16,986 checks added** — the data-engines area is complete.
  After `calc`, `units` and `dates` (19 Nov 2026): **58 of 176 tabs reviewed, 449 bugs fixed, 17,452 checks added**.
  Python build tree for quick rebuilds (lost when the container is reclaimed; `wasm/python/build.sh` recreates it in
  ≈ 10 min): `/tmp/pyb3` (`native/python` = the reference interpreter; `rezip.sh` rebuilds only python314.zip).
  After any rebuild: `python3 scripts/make-tzabbr.py` and `<native python> scripts/make-python-reference.py`.
  References are regenerated with `scripts/make-jq-reference.mjs` (needs a native jq 1.8.2: build it from the tarball
  `wasm/jq/build.sh` downloads), `scripts/make-formats-reference.py` and `scripts/make-jsonschema-reference.py`
  (`pip install pyyaml ruamel.yaml tomli_w toml jsonschema`); the tests only read their JSON.
  **Ideas that came up and are NOT started (ask the owner):** build sqlite3, bz2 and lzma into the Python tab.
- **The five first-wave reviewers left their probe scripts** in the scratchpad (`review/<area>/*.mjs`, areas misc,
  bitswebref, dev-data2, data-engines, calc-core): copy them to `own/<area>/`, point them at the preview
  (`sed -i 's#localhost:4180#localhost:4173#'`, `../probe.mjs` → `own/probe.mjs`) and run them one by one — they print
  tool-vs-reference comparisons that show the bugs. (If the scratchpad is gone, review those areas from the source.)
- **Next steps (in this order, one area at a time, commit + push after each):**
  data-engines (sqlite, jq, yaml, sqlfmt, prettier, graphviz, python, jsonschema …) → calc-core → calc2-math → text → security-codes → images1 → images2 → pdf → docs2 → audio → video →
  terminal → everyday-device — **ALL DONE (20 Nov 2026)**; left: the app shell, the complete suites, the owner's
  questions (see the paragraph above) (areas = column "Area" in `docs/BUGHUNT.md`; `node scripts/bughunt.mjs status` lists the
  tabs still open). `E2E_DIST=<folder>` lets a second e2e run use its own build while a long one uses dist/. For each tab: read the source + suite, probe the built site (`npx vite preview --port 4173`, helper
  `scratchpad/own/probe.mjs` — recreate it from `tests/e2e.mjs` if the scratchpad is gone), compare with an independent
  reference, fix, add checks to its suite (and a unit suite for its engine), tick the tracker.
- **Do NOT fan out a dozen reviewer sub-agents at once:** twelve in parallel used up the owner's 5-hour usage limit in
  one go (17 Nov). Work through the areas one by one in the main session.
- Reviewer reports that exist only for `net` (scratchpad `review/net/REPORT.md`, now fully handled). The other areas
  have no report — review them directly.

## Status (last updated with the commit that touched this file — see `git log -1 -- docs/RESUME.md`)

**Branch:** `claude/exciting-bohr-b9yfwc` (push here only). Site: https://ddastoor.github.io/utils/

**Registry:** 176 tabs (108 PC + mobile, 64 PC only, 4 mobile only) — `docs/TOOLS.md` (generated, `npm run docs`).

**Done and tested** (own e2e suite each): security (sodium, sharelink, hash, password, passphrase), pgp, all
calculators (27), math & science (7), text (9) + json/regex/base64/urlenc/epoch/uuid/color/jwt, codes (qr, barcode,
scan), archive (zip, unzip), everyday (9), device (11), **Image Editor** (`tests/e2e/image-editor.e2e.mjs`, 28 checks).

Also done + own e2e suite: `terminal` (20 e2e + 317 unit checks), `scanner` (13; generated phone photo of a rotated page → corners within 1 %, A4/Letter/Fit
PDF via MuPDF (src/lib/pdf.ts imagesToPdf, JPEG embedded as-is), JPEGs, B&W, rotate, multi-page), `formphoto` (14; IBPS/SSC/UPSC/NTA/PAN presets in src/lib/form-specs.ts, face
auto-framing, paper clean-up, JPEG padding to the minimum via metacore m_jpeg_pad), `redact` (14; MediaPipe BlazeFace + tiles, real portrait + generated 6-face group photo),
`heic` (11 checks), `exif` (18), `batch` (12, PC only), `watermark` (12), `caption` (11),
`collage` (14) — src/tools/canvas-tools.ts; `signature` (15; imgproc p_alpha_bbox + p_ink_to_alpha; OFL fonts
Great Vibes / Dancing Script / Caveat self-hosted); Anton font (OFL) self-hosted via @fontsource/anton.
`photodict` (43 e2e + 56 unit), `ocr` (10), `bgremove` (11), `passport` (19), `cartoon` (37; Magenta models fetched + converted by
`scripts/fetch-assets.mjs` → `scripts/convert-magenta.mjs`). **Images category complete (15/15).** `bc` console (12).

**Lazy dependencies per tab (owner request, Nov 16 2026) — DONE:** shell loads no engine (home ≈ 156 KB), search
engine loads on first use, every tab loads only its own chunk and fetches engines/models/data/fonts on first use,
workers + engine instances are released on leave (`src/lifecycle.ts`). Rule + allow-list: CLAUDE.md §4 "Lazy
dependencies"; test `tests/e2e/lazy.e2e.mjs` (every tab, desktop + phone). Every new tool must follow it.
Found on the way: MediaPipe's built-in usage logger (Google telemetry) — removed at build time (CLAUDE.md §6); test
helper `renderGrey` read a detached wasm-heap view under load (now copies).

**Stubs ("This tool is being built")**: every other tool — see "Queue".

## In flight: WASM-first audit (owner: "scan everything you've coded and convert to WebAssembly")
STANDING RULE #1 is at the top of `CLAUDE.md`; audit list is in CLAUDE.md §3a.
- [x] imgproc.c: `p_orient` (EXIF 1–8 lossless transforms), `p_crop`, `p_warp_quad` (homography solved in C);
      TS loops for flip/rot90/crop/homography/orient removed; unit tests added (45 checks).
- [x] metacore.c (new module, `wasm/metacore/`, built → `src/wasm/bin/metacore.wasm`): `m_sniff`, `m_exif_json`,
      `m_strip` (JPEG/PNG/WebP), `m_jpeg_set_dpi`.
- [x] `src/wasm/metacore.ts`; exif.ts / imgio.ts (setJpegDpi, sniff) use it; `tests/unit/exif.test.mjs` (25 checks
      incl. fuzzing); CLAUDE.md §3a + §5.1c updated. OxiPNG effort now scales with image size (12 MP PNG 31 s → 3 s).
- [x] textcore `search.c`: tool search ranking in C (t_search_build/query/free); src/search.ts only normalises;
      parity with the old TS ranking verified on ~1,800 queries; main.ts awaits `initSearch()`.
- [x] textcore `wordfreq.c` (`t_wordfreq`: count + stop words + top-K) — Word Counter uses it; Photo Dictionary will.
- [x] crypto glue.c: `u_shuffle_idx`, `u_sample`, `u_uuid` (v4/v7), `u_sh_write`/`u_sh_parse` (USODIUM1 header).
      `Math.random` is gone from the app (Line Tools shuffle, Lorem); everyday picker/teams/rng use C sampling.
- [x] mathcore.c: m_matadd/m_transpose/m_trace/m_matpow, m_weekdays (closed form, verified vs brute force),
      m_color (HSL/OKLCH) + m_contrast (WCAG). **Audit complete** — summary in CLAUDE.md §3a.
- Left in TS on purpose (record in CLAUDE.md): browser-native engines (JSON, RegExp, Intl, canvas, WebCrypto) are
  compiled C++ already; per-animation-frame tiny loops (audio meter RMS over 2048 samples, graph grid drawing) —
  copying into wasm costs more than the loop.

## Done so far (details in CLAUDE.md §2/§3)
Images (15), Documents (19), Media (11), Security (6), Calculators (27), Math & Science (7), Text (10 incl. Photo
Dictionary), Codes & Files (5), Everyday (9), Device (11), Linux Terminal + bc console, Software tabs moved from the old
"Text & Dev" (8). **129 of 176 tabs built.** Every own wasm module has unit tests (3240 checks passing).

## Next steps (in order)
1. **DONE (16 Nov 2026) — Per-tab e2e suites for the early tabs (owner, Nov 16: "extensive test cases for each utility").** Audit: 47 tabs had
   their own suite; ~80 early tabs were only covered by 7 shared smoke suites (calculators, math, text, security, codes,
   everyday, device). One thorough suite per tab with independent known answers (re-implemented formulas, published
   figures, boundaries, invalid input, phone width) — helper `tests/lib/calc.mjs`.
   **Written and passing (26):** emi, gst, sip, fd, percent, tip, fuel, words, roman, ppf, inflation, prepay, epf, nps,
   bodyfat, idealweight, coords, bmi, calories, sleep, units, dates, timezone, duedate, gpa, base, calc (77 checks).
   **All 27 Calculators tabs have their own suite.** Math & Science (7/7): graph (canvas pixels, pan/zoom, readout),
   equation, stats, matrix, fraction, primes, periodic — 153 checks. Text (9/9): wordcount, case, lines, replace, diff
   (minimal edits = LCS, rebuilds both texts), fancy (no unassigned code points), emoji, morse (playback timing), lorem.
   Developer tabs (8/8, PC only; shared `tests/e2e/_pconly.mjs` checks the phone note): json, regex, base64, urlenc,
   epoch, uuid, color, jwt — 117 checks. Security (5/5): sodium (USODIUM1 header fields, 5-chunk file, tamper/truncate,
   and the independent PyNaCl reference decryptor `tools/sodium_decrypt.py` opening our output — needs `pip install
   pynacl`, otherwise that check is skipped with a note), sharelink (fragment never sent), hash (9 algorithms vs Node and
   test vectors, 3 MB file), password (χ² uniformity), passphrase (EFF list) — 64 checks.
   Bugs found and fixed so far: Percentage showed "—%" on ÷0; BMI exactly on a cut-off (76.8 kg at 1.60 m = 30.0) was
   put in the lower category (float 29.999…) — now categorised as displayed; "₹-0" for a zero amount (NPS lump sum with
   a 100 % annuity) — `fmtINR` now prints ₹0, and negatives as "−₹1,234"; Date Calculator gave negative days (31 Jan → 1 Mar
   = "1m −2d") and "31 Jan + 1 month" = 3 Mar — now month-end clamped like java.time/Excel EDATE (1m 1d, 28 Feb), 29 Feb
   birthdays fall on 28 Feb; Time Zone converter's DST correction was a no-op (03:30 just after the New York spring
   change came out an hour off) — now tries the offsets either side, notes skipped/repeated hours; Due Date showed
   "Invalid Date" for an empty LMP and accepted any cycle length (now 20–45 days); Scientific: "200 + 10%" gave 200.1 —
   mathcore now treats a trailing bare % after + / − as a percentage of the running total (220), like phone calculators;
   Equation Solver threw uncaught errors on bad input (now messages) and missed touching roots like (x − ⅓)² (C root
   finder now minimises |f|); Fractions read "1/3 ÷ 2/3" as 1/18 (now ½: "2/3" is one fraction); Primes showed LCM 0
   beyond 64 bits (now exact), "next prime 2" after 2⁶⁴ − 1, and negative GCD/LCM/next prime above 2⁶³ (wasm i64 read
   signed); Statistics showed "Error" for undefined values (now —) and accepted "0x10" as data; Morse playback had 9-unit
   word gaps (standard 7); Lorem ipsum gave n+1 sentences / n+8 words and a lower-case sentence after "elit."; emoji search
   was case-sensitive (no country flags found); "e-mail" counted as 2 words; Title Case left a final small word lower
   case; code cases kept punctuation ("hello,World!") and did not split acronyms; Sentence case lost "I" and capitalised
   after "i.e."; Regex Tester's highlight dropped the character after an empty match; Base64 "download file" threw on
   bad input; Epoch showed 1970 for an empty box; JSON Formatter rounded big numbers (12345678901234567890 → …000; now
   kept exactly with JSON.rawJSON) and gave no line/column for "Unexpected token" errors (now found by a prefix search);
   Regex Tester said "1000 matches" for 5,000; Color accepted rgb(300, −20, …) unclamped; JWT now flags "nbf" in the
   future; Epoch clock was blank for 250 ms; password boxes in Sodium/Share Link had no accessible name; Share Link's "New
   message" did nothing (the router kept a tab when only its own hash parameters changed — now re-mounted, ?from= ignored);
   Hash "two files identical" compared by DOM position.
   Codes & Files (5/5): qr (19, every payload read back by the Scanner tab — tests/e2e/_scanback.mjs), barcode (32, all
   12 symbologies round-trip), scan (10, two codes per picture, fake live camera), zip (14, checked with Python zipfile and
   pyzipper AES), unzip (24, zip/AES/tar.gz/bz2/xz/7z fixtures built with Python). Test-only Python packages: `pip install
   --user pynacl pyzipper py7zr` (those checks are skipped with a note when missing). Note: Playwright drops files whose
   *path* is not ASCII — pass such files as buffers.
   Fixed: vCard values escape ; , \ and new lines; AES zip without a password says "Wrong or missing password"; **button
   handlers that throw synchronously now show the message** (they escaped as uncaught page errors before — e.g. barcode
   "Nothing to save yet").
   Everyday (9/9): stopwatch (19), countdown (30), pomodoro (26), interval (18) — all under Playwright's fake clock
   (`page.clock` install/pauseAt/runFor/fastForward), phases walked one by one with beeps counted; dice (21), coin (15),
   rng (27), picker (16), teams (15) — χ² uniformity (`tests/e2e/_stats.mjs`, p = 1e-4 limit), ranges, no-repeat rules.
   Shared helpers: `_phone.mjs` (390×844 layout + ≥ 44 px buttons), `_mobileonly.mjs`, `_phases.mjs`.
   Fixed: Stopwatch's Stop showed the last animation frame's time (≤ 16 ms stale, 3.734 s → "03.72"; laps were right);
   Reset → Start (or Pause → Start) before the next frame left **two frame loops** running in Stopwatch/Countdown/
   Pomodoro/Interval — the orphan kept beeping after leaving the tab; Countdown with 0 s alarmed at once on Start,
   negative fields were subtracted, and the tab title stayed "00:00 · Countdown" after pausing/leaving; Interval presets
   did not move the sliders, and Rest 0 s still counted (and beeped through) empty rest phases; Coin's Reset kept the
   heads/tails style; Team Splitter left the old teams on screen for an empty list.
   Device (11/11): webcam (23; fake camera = red|blue canvas stream → mirrored/unmirrored snapshot pixels), mic (22;
   Web Audio oscillator as the microphone → meter = peak, 5 s recording decoded back to 440 Hz), speaker (28; every
   connection to the speakers mirrored into per-channel analysers → Left/Right/Both channel energy, tone frequency by
   zero crossings), keyboard (22), pixels (19), touch (17; real touches via CDP Input.dispatchTouchEvent), screen (16),
   level (23), compass (17), soundmeter (15; reading = 20·log10(A/√2) + offset for a known amplitude), ruler (17) —
   helpers `_media.mjs` (fakeMedia, allStopped, trackAudioContexts). Orientation events only reach the page when the
   context has the sensor permissions (`accelerometer`, `gyroscope`, `magnetometer`).
   Fixed: Webcam "Snapshot" before starting threw "Encoding failed"; Keyboard Test lost focus to the search box on "/"
   and Ctrl+K (the app's shortcuts ran first — those keys could never be tested); Dead Pixel panel was not closed when
   full screen was left by the browser (its once-listener was used up by *entering* full screen) and stayed over the app
   after Back/leaving the tab; Touch Test canvas was not resized after rotating the phone; Screen Info showed India as
   "Asia/Calcutta" (now current IANA names) and did not follow a dark-mode switch; Bubble Level clamped the *reading* at
   45° and showed "−0.0°"; Compass showed "360° N" for 359.6° and its dial spun ~360° the long way when crossing north;
   Sound Meter showed −150 dB for silence, Start twice left two microphone streams and two loops running, and stacked
   one error message per click; Ruler's card outline was squeezed by the phone's screen edge (wrong aspect → wrong
   calibration) — now drawn upright when the card is wider than the screen.
   **Per-tab suites are complete for every built tab.** Full run (16 Nov, 141 suites, concurrency 8): 2882/2886 —
   the 4 misses were load timing (webcam test read the info table before it was drawn → test now waits for it; noise
   and resume timed out under load, both pass alone: 11/11, 7/7). Unit tests 3270/3270.
2. **← NOW: Software (PC only, 47 tabs)** — **built + own suite (24): httpstatus, mime, ports, ascii, keycode (ref.ts,
   shared `refTable` filter); cidr, chmod, x509 (net.ts); cron, semver, glob, patch, hexview, escape, unicode, logview,
   sla, transfer, mermaid (misc.ts); bitwise, ieee754, baseenc, bindecode (bits.ts); sqlfmt (data.ts); contrast, gradient, shadow, svgo (web.ts; svgo =
   our Rust build of OXVG, wasm/svgo); hmac, totp, pwhash, sshkey, apikey, curl, pwstrength (net.ts; wasm/keys +
   wasm/zxcvbn); xml, json2types, jsondiff, mdtable, mockdata (data2.ts; since 17 Nov on our own Rust engines devcore-xml / -j2t / -jsondiff); base64, urlenc, epoch, uuid, color, jwt (dev1.ts; moved out of text.ts); yaml, jsonschema (data3.ts; wasm/formats); prettier (prettier.ts, JS); sqlite (sqlite.ts + src/workers/sqlite.worker.ts, official SQLite wasm); jq (data.ts; wasm/jq = jq 1.8.2 C + oniguruma built by us, glue `jq_run` with an input callback so `input`/`inputs` work, `$ARGS`; e2e compares every output with the native /usr/bin/jq); graphviz (graphviz.ts; wasm/graphviz = Graphviz 14.1.2 + Expat built by us, in a worker with Stop; SVG shown as an inert <img>).** (47/47) devcore = one Rust crate (wasm/devcore), one small wasm per tab via Cargo features
   (`devcore-<feature>.wasm`; cron gets zone offsets from the browser's Intl through `env.tz_offset`); unit suite
   `tests/unit/devcore.test.mjs` (92). python (python.ts; wasm/python = CPython 3.14.8 built by us with zig — real Python 3 with its standard library instead of the planned MicroPython; worker, Stop, stdin, files in/out). **All 47 Software tabs built.**
   **Full run (16 Nov 2026, after the last tab):** unit 3531/3531 (32 suites); e2e 3576/3583 in 188 suites with all
   suites in parallel — the 7 misses (mermaid 4, noise 1 timeout, resume 1, stt Indian-English WER 28 % > 20 %) all pass
   when the suite runs alone (CPU contention; Piper's random sampling for the STT round trip). **Every original tab is
   built.** Next: the owner picks which `docs/potentials.md` ideas to build (asked in chat); build none until then.
   Test-only Python packages now also: `pip install --user bcrypt argon2-cffi zxcvbn requests` (checks skip if missing).
   Bugs fixed on the way: String Escape split emoji into a broken surrogate (😀 → "\ud83d" only); Patch Applier kept the
   previous result on screen when a new patch failed, TOTP's otpauth account line vanished on the next tick, Mock Data made new random rows when only the output format changed, **errors thrown by any file picker's handler
   escaped as uncaught page errors (no message) — `filePicker` now reports them like buttons do (all tabs)**, and added a newline that broke "No newline at end of file" patches;
   the device time zone showed as "Asia/Calcutta" and India was listed twice in the Time Zone converter (src/lib/tz.ts).
   sql-formatter (JS) replaced by a Rust sqlformat build — and that, Nov 2026, by our own formatter (WASM-AUDIT tab 53).
3. Audit list replacements (own builds of mozjpeg/libwebp/oxipng, libheif, tesseract, zxing-cpp, libarchive,
   zip AES in crypto.wasm, minimp4) — CLAUDE.md §3a.
4. **Owner decision (16 Nov 2026, after step 1): "Finish all the original apps before asking me about potentials.md."**
   So: build every remaining original tab (step 2: the 47 Software stubs, each with its own suite) first; only then
   remind the owner and ask which ideas to build: `docs/potentials.md` lists 53 new-tab ideas + 7 upgrades from
   open-source projects (round 1: Image to SVG, Upscaler, Searchable PDF, Pandoc, Vocal Remover, GIF, AVIF/JXL, age, Shamir,
   Spell Checker, BPM & Key, DuckDB; round 2: Auto Subtitles, Audiobook, PDF Compare, PDF Tables → Excel, Video Face
   Blur, Label Sheets, Music Tags, Duplicate Photos, Excalidraw, LaTeX, Circuit Simulator, Sky Map, Chart Maker,
   Certificate Maker, WireGuard, Code Runner, Breach Check; upgrades: Hindi TTS, Pyodide, Video Stabilizer; round 3: Aadhaar/e-Invoice QR verifier, DIGIPIN, PDF signatures,
   phone numbers, calendars, DjVu, metadata remover, steghide, RAW, ImageMagick, panorama, favicon, SoX, MIDI, Anki,
   PARI/GP, OpenSCAD, Kiwix, ESP flasher, webR, Wiregasm, Scratch, Open Food Facts, Open Library; upgrades JBIG2,
   unpaper, GMP, PROJ). The owner
   removed Chess, Ruff/Biome and Offline Translation — never suggest them again.
   Ask the owner which to build **when step 1 (per-tab suites) is finished, before starting step 2**, and at the start
   of any new session. Build nothing from it (or from the older `docs/IDEAS.md`) until the owner picks.

## Environment notes for a fresh container
- Zig is NOT persistent: reinstall per CLAUDE.md §5 (`pip download ziglang==0.17.1`, unzip, `export ZIG=…`).
- `npm ci` then `npm test` (unit, ~1.5 s) and `npm run build && node tests/e2e.mjs` (parallel e2e).
- huggingface.co + its CDN hosts are allowed in the environment (models for Whisper/Kokoro/Piper).
- Fixtures are committed (`tests/fixtures/`, regenerate with `node scripts/make-fixtures.mjs`).
