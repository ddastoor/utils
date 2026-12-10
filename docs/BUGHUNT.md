# Bug hunt — second pass over every tab (started 17 Nov 2026)

Owner request: "Go through all the apps, search for bugs, write more test cases for every single app, squash all bugs — **don't leave out any app**."

Method: (1) an independent reviewer per area reads the source + the existing suite and tries to break each tab in the
running site (reports in the session scratchpad, findings verified before fixing); (2) a sweep of all tabs (desktop +
phone): page errors, horizontal scroll, touch targets, unnamed controls, every button pressed in the default state;
(3) every confirmed bug fixed in the app and pinned by a new check in that tab's suite; (4) full unit + e2e run.

Status per tab — **R** reviewed, **B** bugs fixed (count), **T** checks added to its suite (count). A tab is done only when R is ticked.
Areas with a shared review: the app shell (router, search, favorites, platform hiding, lifecycle) is its own area.

## images
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `image` | Image Editor | PC + mobile | images1 | ✓ | 4 | 17 | resize → @jsquash/resize (linear light), imgproc kept (magick-wasm 15.5 MB, slower; wasm-vips needs SAB); JPEG of transparency on white; straighten crops its corners; size boxes checked |
| `batch` | Batch Images | PC only | images1 | ✓ | 4 | 8 | jSquash resize; unique result names (shared list); sizes/scale checked; failed files listed; Stop |
| `heic` | HEIC → JPG | PC + mobile | images1 | ✓ | 3 | 17 | libheif-js kept (latest) + lcms-wasm: Display P3 → sRGB (iPhone colours were off, every HEIC tab); primary image; failed files listed |
| `passport` | Passport Photo | PC + mobile | images2 | ✓ | 5 | 6 | MediaPipe 1.2.3 (latest) + imgproc kept; no stale result after a face-less photo; Cancel ends the countdown; camera errors worded (shared src/lib/camera.ts); custom size 10–150 mm; jSquash resize for upload; a11y sweep (white chips in the dark theme) |
| `formphoto` | Photo & Signature Resizer | PC + mobile | images2 | ✓ | 8 | 56 | engines kept + jSquash resize; KB read strictly (max ×1000, min ×1024); dpi before padding (was +18 bytes over max); metacore padding exact; no download of an over-max file; per-field reasons; re-frame without new face search; newest photo wins; object URLs revoked |
| `bgremove` | Background Remover | PC + mobile | images2 | ✓ | 8 | 21 | MediaPipe + imgproc kept (imgly ISNet noted for objects); newest photo/background wins; no-person said + Save refuses; failure reason on Save; status restored; .swatch CSS clash with Color tab fixed (.bg-swatch); 44 px swatches with pressed state; model note only first time |
| `cartoon` | Cartoonizer | PC + mobile | images2 | ✓ | 7 | 8 | imgproc + TF.js (wasm/WebGL) kept; see-through photo/painting on white (onWhite in imgio); one AI painting at a time, newest settings follow; Save refuses a stale AI result; keyboard compare; model note only until loaded |
| `redact` | Blur & Redact | PC + mobile | images2 | ✓ | 6 | 13 | Save refused during the face search (it saved every face visible); newest photo wins; boxes drawn during the search kept; failure in the status line; pointercancel; setPointerCapture guarded |
| `watermark` | Watermark | PC + mobile | images1 | ✓ | 6 | 7 | unreadable first photo no longer blocks the preview; Clear photos; empty text refused; logo errors said; failures listed; HEIC logos; jSquash resize |
| `caption` | Text on Image | PC + mobile | images1 | ✓ | 3 | 21 | over-long words and CJK broken between graphemes (src/lib/textwrap.ts); long text shrunk to fit |
| `collage` | Collage Maker | PC + mobile | images1 | ✓ | 2 | 4 | A4 JPEG says 300 dpi; first photo's Move earlier off; jSquash resize on save |
| `socialsizer` | Social Media Sizer | PC + mobile | images | ✓ | 3 | 115 | built 4 Dec 2026 (potentials #92): every size at once on the faces (BlazeFace) or the busiest part; a carousel's slides and a grid's tiles in their posting order; the faces' framing no longer cuts a top face's hair (here and in Wallpapers); no hidden file names |
| `exif` | EXIF / Photo Info | PC + mobile | images1 | ✓ | 8 | 106 | engine replaced by ExifTool 13.42 (zeroperl wasm, worker): iPhone HEIC position was hidden; HEIC/WebP stay their format on strip; orientation + ICC kept; XMP/IPTC/maker notes/previews shown; non-photo files named; newest photo wins; HEIC preview; DMS carry |
| `scanner` | Doc Scanner | PC + mobile | images2 | ✓ | 12 | 63 | page finder: DocCornerNet LEAN on ONNX Runtime Web (WASM-AUDIT 121); OpenCV's area resize in imgproc; memory, phone picker, B&W lossless, Fit to scan |
| `ocr` | OCR | PC + mobile | images2 | ✓ | 6 | 11 | language data that cannot be fetched no longer hangs the tab; sideways/upside-down pictures turned; dark mode; phone picker (also passport, signature) |
| `signature` | Signature Maker | PC + mobile | images1 | ✓ | 5 | 9 | strokes scaled with the pad; ink colour for the whole signature; fonts only for Type; blank paper said |

## documents
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `pdf-merge` | Merge PDF | PC + mobile | pdf | ✓ | 4 | 37 | annotations, links, forms, outlines kept (graftPage dropped them); one graft map per file |
| `pdf-split` | Split PDF | PC + mobile | pdf | ✓ | 4 | 14 | parts keep annotations/links/forms/outline (rearrangePages); one at a time; N pages box; page lists read |
| `pdf-organize` | Organize PDF | PC + mobile | pdf | ✓ | 4 | 5 | rearrangePages keeps annotations/links/forms/outline; tiles at once; newest PDF wins; Rotate all |
| `img2pdf` | Images → PDF | PC + mobile | pdf | ✓ | 3 | 3 | Fit keeps a scan's paper size (its own dpi); Sort by file name; URLs released |
| `pdf2img` | PDF → Images | PC + mobile | pdf | ✓ | 5 | 7 | a run keeps its own file; size cap 16384 px / 100 MP; padded names; stops on leave |
| `pdf-compress` | Compress PDF | PC + mobile | pdf | ✓ | 5 | 5 | a run keeps its own file; ends with the tab; colour-key masks kept; target in 1000-byte KB; scan mode within memory |
| `pdf-sign` | Sign PDF | PC + mobile | pdf | ✓ | 6 | 8 | signature tied to its page; kept on the page; strokes scaled with the pad; Clear wins; typed bounds measured; blank paper |
| `pdf-fill` | Fill PDF Form | PC + mobile | pdf | ✓ | 3 | 3 | unchosen radio shown unchosen; ticks via ZapfDingbats + ToUnicode; ₹ limit said |
| `pdf-unlock` | Unlock PDF | PC + mobile | pdf | ✓ | 1 | 2 | a signed PDF: the unlocked copy no longer proves the signature — said |
| `pdf-protect` | Protect PDF | PC + mobile | pdf | ✓ | 2 | 4 | signed PDF said; non-ASCII password warned (SASLprep) |
| `pdf2text` | PDF → Text | PC + mobile | pdf | ✓ | 4 | 3 | page by page with progress; form values listed; option relabelled; empty copy said |
| `pdf-pagenum` | PDF Page Numbers | PC + mobile | pdf | ✓ | 2 | 4 | a run keeps its own file; ends with the tab; progress |
| `pdf-watermark` | PDF Watermark | PC + mobile | pdf | ✓ | 2 | 4 | a run keeps its own file (sizes were read from the new one); ends with the tab; progress |
| `epub` | PDF → EPUB | PC only | docs2 | ✓ | 17 | 94 | columns with 7.5 pt gutters; margin stamps; bold/size of a line from its spans; U+FFFF; formulas as pictures; bookmarks; /Lang; no freeze; newer PDF ends a run; epubcheck |
| `sheet` | CSV / Excel | PC only | docs2 | ✓ | 18 | 141 | errors #DIV/0!; durations; 15 digits; exact numbers; JSON keys/IDs; Windows-1252/UTF-16; web-page .xls + Excel 2003 XML; newest file wins; Excel limits; LibreOffice reference |
| `markdown` | Markdown Editor | PC + mobile | docs2 | ✓ | 14 | 30 | #fn links left the tab; Ctrl+K focus; Ctrl+P preview only; remote pictures not fetched; undoable toggles; GitHub heading ids; GFM spec 744 examples; a11y sweep (pre lang, task boxes) |
| `invoice` | GST Invoice | PC + mobile | docs2 | ✓ | 8 | 21 | UPI QR @ as NPCI writes it (was %40), zbar read-back; links survive into PDFs; pictures in details; downloads wait for pictures; a11y sweep |
| `rent` | Rent Receipt | PC + mobile | docs2 | ✓ | 8 | 25 | cash receipts no longer spill onto empty pages (3/2/1 a page); 120 months; reasons in words; PAN format; a11y sweep; cash receipts no longer spill onto empty pages (3/2/1 a page); 120 months; reasons in words; PAN format; a11y sweep; a pasted 500 KB address froze the tab — box lengths (all three forms) |
| `resume` | Resume Builder | PC + mobile | docs2 | ✓ | 8 | 10 | mailto/tel/https links; JPEG photo; safe file name; download waits for the photo (the flaky 'photo included'); a11y sweep |

## security
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `pgp` | OpenPGP | PC + mobile | security-codes | ✓ | 8 | 169 | a 2nd recipient was dropped (library reads 1 armored block); stored file name; armor inside e-mail; errors in words; key IDs; fingerprint+date; RFC 9580 vectors; gpg both ways. Engine kept (rPGP semantics layer experimental); a 2nd recipient was dropped (library reads 1 armored block); stored file name; armor inside e-mail; errors in words; key IDs; fingerprint+date; RFC 9580 vectors; gpg both ways. Engine kept (rPGP semantics layer experimental). 21 Nov 2026: 'Latest standard (RFC 9580)' mode, tested both ways against rPGP and Sequoia |
| `sodium` | Sodium Encrypt | PC + mobile | security-codes | ✓ | 5 | 53 | engine → libsodium.js (sumo, libsodium 1.0.22) + crypto.wasm header; pasted text in every form (atob errors), .txt files, progress during Argon2; PyNaCl + cross-engine tests |
| `sharelink` | Encrypted Share Link | PC + mobile | security-codes | ✓ | 10 | 32 | engine as sodium (libsodium.js + crypto.wasm header); links read as they arrive (cut, changed, trailing full stop, %-escapes, other site's d=), password twice, long-link warning, autocomplete, Enter |
| `hash` | Hash / Checksum | PC + mobile | security-codes | ✓ | 11 | 140 | engine → hash-wasm (existing wasm, 23 algorithms, own worker, Stop); expected checksums in every common form, checksum lists, auto-added algorithms, secure file comparison; crypto-client ordering fix; 20 Nov: a name with a backslash written as it is — Ubuntu 26.04's sha256sum (uutils 0.10) and BusyBox (the Terminal tab) read no escaped line; found by GitHub's build machine |
| `password` | Password Generator | PC + mobile | security-codes | ✓ | 3 | 37 | randombytes_uniform → libsodium.js; exact entropy (inclusion–exclusion), length box 4–128, symbols box, named copy buttons |
| `passphrase` | Passphrase Generator | PC + mobile | security-codes | ✓ | 3 | 17 | libsodium.js; word list checked (7,776 words; error pages were used as lists); digit entropy log2(10×n); named copy buttons; flaky split fixed; lazy suite root-folder gap fixed |

## media
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `video` | Video Compressor | PC + mobile | video | ✓ | 8 | 15 | video area 20 Nov 2026 (docs/BUGHUNT.md) |
| `audio` | Audio Recorder | PC + mobile | audio | ✓ | 7 | 4 | decoded at the file's own rate (was the device's: 44.1 kHz saved as 48 kHz); newest file wins; mic errors in words; touch + a11y sweeps |
| `tts` | Text-to-Speech | PC + mobile | audio | ✓ | 6 | 3 | Speak stayed busy after Stop; runs queued in the worker; sentence shown when heard; system-voice errors; text encodings; download size |
| `stt` | Speech to Text | PC + mobile | audio | ✓ | 12 | 9 | names box faded after ~224 tokens (carry_initial_prompt, rebuilt whisper.wasm); decode at 16 kHz; new file clears transcript; download overflow; touch sweep; REMOVED by the owner on 20 Nov 2026 (room for apps used more often; last in commit f1e9f21) |
| `noise` | Noise Remover | PC + mobile | audio | ✓ | 12 | 33 | Jitsi's RNNoise 0.2 build (= the release's standard 8-bit computation; ours ran the debug float weights, 4× larger); Save after a new file; strength re-cleaned everything; stereo voice; 16-bit WAV round trip; touch sweep |
| `pitch` | Pitch & Speed | PC + mobile | audio | ✓ | 8 | 7 | Signalsmith Stretch (official wasm/AudioWorklet, MIT) replaces our WSOLA: chord 7-15 dB cleaner; Save after a new file; coalesced renders; selection follows the passage |
| `slideshow` | Slideshow Maker | PC + mobile | video | ✓ | 5 | 5 | video area 20 Nov 2026 (docs/BUGHUNT.md) |
| `ffmpeg` | FFmpeg | PC only | video | ✓ | 9 | 6 | video area 20 Nov 2026 (docs/BUGHUNT.md); +1 solo run: the new-file stop note was wiped by the probe; +2 stop during the load (the job ran after Stop / a new file); junk sweep (no media) |
| `screencast` | Screencast | PC only | video | ✓ | 4 | 5 | video area 20 Nov 2026 (docs/BUGHUNT.md) |
| `screenshot` | Screenshot | PC only | video | ✓ | 4 | 4 | video area 20 Nov 2026 (docs/BUGHUNT.md) |
| `youtube` | YouTube Clip | PC only | video | ✓ | 7 | 54 | video area 20 Nov 2026 (docs/BUGHUNT.md); 20 Nov (owner): nothing said that yt-dlp needs Deno for YouTube or that apt's copy is too old — the owner got HTTP 403 |

## calculators
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `calc` | Scientific Calculator | PC + mobile | calc-core | ✓ | 23 | 308 | engine kept (WASM-AUDIT 56: no tried-and-tested wasm calculator); reference mpmath at 50 digits for 3,005 expressions; exact round angles, whole numbers digit for digit, exact chaining through Ans, refusals with reasons; a11y sweep (bc log, DEG/RAD 22 px) |
| `units` | Unit Converter | PC + mobile | calc-core | ✓ | 6 | 118 | no engine to replace (WASM-AUDIT 57); exact definitions held to GNU Units 2.23 (3,222 conversions); small results keep their digits; metric and US kitchen measures; Indian area units |
| `dates` | Date Calculator | PC + mobile | calc-core | ✓ | 7 | 40 | nothing to replace (WASM-AUDIT 58); held to Python's datetime (6,985 cases, years 1–9999); today() is the local date; years 0–99; end date counted in y-m-d; refusals |
| `emi` | EMI Calculator | PC + mobile | calc-core | ✓ | 15 | 127 | nothing to replace (WASM-AUDIT 59); held to a month-by-month reference in mpmath at 420 digits (936 loans) + numpy-financial; closed forms over the whole range; unit label follows years / months; refusals with reasons; schedule stays open; paise with two digits |
| `gst` | GST Calculator | PC + mobile | calc-core | ✓ | 6 | 62 | nothing to replace (WASM-AUDIT 60); whole paise in mathcore m_gst, held to Python's decimal (1,126 pairs × 4 modes); CGST + SGST add up to the GST shown; base + GST = the amount typed when it includes the tax; Other rate; paise() reads amounts as written (also for the invoice engine) |
| `sip` | SIP Calculator | PC + mobile | calc-core | ✓ | 10 | 75 | nothing to replace (WASM-AUDIT 61); held to a month-by-month reference in mpmath (1,430 plans, 180 lump sums) + numpy-financial fv; refusals with reasons; no more freeze on absurd periods; figures add up as shown; instalments row |
| `fd` | FD / RD Calculator | PC + mobile | calc-core | ✓ | 11 | 144 | nothing to replace (WASM-AUDIT 62); held to mpmath (1,100 deposits, 1,000 recurring deposits) + the banks' RD formula + exact decimal yields; refusals with reasons; no freeze; engine growth() keeps 15 digits over 1,200 periods; shared roundDec (7.1225 → 7.123) with its own unit suite |
| `percent` | Percentage Calculator | PC + mobile | calc-core | ✓ | 9 | 94 | nothing to replace (WASM-AUDIT 63); exact decimals: one division of whole numbers, held to Python's fractions (841 pairs × 6); tiny answers never 0; % change by |A| with the right sign; reasons where there is no answer; copy plain digits |
| `words` | Number to Words | PC + mobile | calc-core | ✓ | 10 | 188 | nothing to replace (WASM-AUDIT 64); held to num2words (1,598 numbers, both systems); 'and' before a last part below a hundred; singular paisa / dollar / cent; plain numbers with any decimals and a sign; all 19 digits in Digits; lenient reading of ₹ Rs INR /-; shared with invoice and rent receipt |
| `timezone` | Time Zone Converter | PC + mobile | calc-core | ✓ | 6 | 106 | nothing to replace (WASM-AUDIT 65: the browser's zone database); held to Python's zoneinfo (2,288 offsets, 3,095 readings around clock changes); offsets with seconds; years 1–99; a To zone among all zones; the year shown; renamed zones; difference in words |
| `bmi` | BMI Calculator | PC + mobile | calc-core | ✓ | 6 | 45 | nothing to replace (WASM-AUDIT 66–68); exact fractions for 1,141 people; healthy range = exactly the weights classed Normal; feet + inches + pounds in their own boxes; inputs checked |
| `calories` | Calorie Calculator | PC + mobile | calc-core | ✓ | 2 | 24 | Mifflin–St Jeor in exact decimals for 588 people; inputs checked; loss targets under 1,200 / 1,500 kcal marked too low with a note |
| `duedate` | Pregnancy Due Date | PC + mobile | calc-core | ✓ | 5 | 41 | Python's datetime for 1,255 pregnancies; today is the local date; past-due and future periods said in words; whole cycles only; days to go |
| `tip` | Tip & Bill Splitter | PC + mobile | calc-core | ✓ | 4 | 27 | nothing to replace (WASM-AUDIT 69–71); whole paise, shares rounded up so the bill is covered, left-over shown; people a whole number; 2,112 bills by decimal arithmetic |
| `fuel` | Fuel Cost Calculator | PC + mobile | calc-core | ✓ | 5 | 39 | exact fractions for 245 trips; inputs checked; 1 litre; small amounts keep three decimals; distance keeps its decimal |
| `gpa` | GPA Calculator | PC + mobile | calc-core | ✓ | 4 | 24 | exact fractions for 400 grade sheets; rows outside the scale, with negative credits or half empty are named and left out; credits on both scales |
| `base` | Number Base Converter | PC + mobile | calc-core | ✓ | 6 | 79 | nothing to replace (WASM-AUDIT 72–73); Python int() + numpy base_repr for 464 numbers up to 6,000 bits; prefixes only in their own base; reasons for wrong digits, no stale boxes; custom base checked; chunked arithmetic (29× faster) |
| `roman` | Roman Numerals | PC + mobile | calc-core | ✓ | 4 | 72 | the roman library for all 3,999 numerals and 3,000 strings; additive forms (IIII) read with the standard form named; Unicode numerals; reasons; parts |
| `prepay` | Loan Prepayment | PC + mobile | calc2-math | ✓ | 9 | 36 | nothing to replace (WASM-AUDIT 74–78); mpmath simulation of 520 prepayments; prepay now (0 months), months checked, prepayment capped at what is owed and said, prepaid in all, figures add up |
| `ppf` | PPF Calculator | PC + mobile | calc2-math | ✓ | 5 | 25 | closed form in mpmath for 192 accounts; whole years 1–50, ₹500 – ₹1.5 lakh; note when not a maturity year |
| `epf` | EPF Calculator | PC + mobile | calc2-math | ✓ | 6 | 26 | EPFO method (interest on monthly opening balances, credited yearly — monthly compounding overstated the corpus); 144 accounts in mpmath; own / employer / EPS rows that add up; ages checked |
| `nps` | NPS Calculator | PC + mobile | calc2-math | ✓ | 7 | 27 | PFRDA December 2025: 20 % least annuity for non-government subscribers, 40 % government (it was silently raised to 40); 90 accounts in mpmath + numpy-financial; lump + annuity = corpus |
| `inflation` | Inflation Calculator | PC + mobile | calc2-math | ✓ | 6 | 26 | mpmath for 240 cases; deflation (gained / halve), 0 % never doubles, limits and reasons; power by mathcore growth() |
| `sleep` | Sleep Cycle | PC + mobile | calc2-math | ✓ | 4 | 41 | nothing to replace (WASM-AUDIT 79–81); Python datetime for 400 nights; minutes 0–180 whole, empty time refused, the day each time falls on, new 'Go to bed now' that follows the clock |
| `bodyfat` | Body Fat | PC + mobile | calc2-math | ✓ | 7 | 61 | mpmath for 700 bodies (US Navy equations); measurements checked one by one, impossible results refused with the figure, class by the number shown, hip only for women, fat + lean = weight |
| `idealweight` | Ideal Weight | PC + mobile | calc2-math | ✓ | 3 | 28 | exact fractions for 384 heights; no formula below 5 feet (was the weight of 152.4 cm), same healthy range as the BMI tab (one routine), WHO range, feet + inches / lb |
| `coords` | Coordinates Converter | PC + mobile | calc2-math | ✓ | 13 | 99 | NEW ENGINE geo.wasm = Karney's geodesic.c 2.2 on WGS-84 (WASM-AUDIT 82; the sphere was up to 0.5 % off); reference Karney's Python + Vincenty in mpmath, 437 pairs; reader rewritten (minus signs, words, comma, pairs, marks; reasons); DMS carry; half B said |

## math
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `graph` | Graphing Calculator | PC + mobile | calc2-math | ✓ | 11 | 96 | nothing to replace (WASM-AUDIT 83); FROZEN TAB on deep zoom fixed (zoom limits, counted grid lines); engine m_expr_plot tells jumps and poles from steep curves (1000x was not drawn, floor had connectors); reasons under the boxes, x = 2 vertical line, zoom about cursor / fingers, keys, 'undefined' readout |
| `equation` | Equation Solver | PC + mobile | calc2-math | ✓ | 14 | 93 | engine kept + exact fractions on BigInt (WASM-AUDIT 84): kind of every answer exact — (x−1.1)² showed two roots, (x−1)²(x−10⁶) a complex pair; Kahan's quadratic/cubic in mathcore; linear systems: none vs infinitely many, small-unit systems no longer 'unsolvable'; identities, other letters, 50-root cap said; live + Enter; reference fractions + mpmath |
| `stats` | Statistics | PC + mobile | calc2-math | ✓ | 12 | 46 | nothing to replace (WASM-AUDIT 85); exact sums (fsum) — 1e16+1−1e16 was 0; skewness corrected for the rounded mean; extremes scaled; left-out pieces named, real minus read; reasons for every —; regression without 'Error'; reference fractions + Python statistics |
| `matrix` | Matrix Calculator | PC + mobile | calc2-math | ✓ | 8 | 74 | engine kept for large matrices + exact fractions on BigInt up to 400 cells (WASM-AUDIT 86): det 0 is 0, inverse in fractions, fractions typed; tiny values no longer shown as 0 or called singular (relative tests in mathcore); refusals name matrix, row and shapes; reference Python fractions + NumPy |
| `fraction` | Fraction Calculator | PC + mobile | calc2-math | ✓ | 6 | 51 | nothing to replace (WASM-AUDIT 87–88); engine now 128-bit — (1/2)^100 said 'Division by zero', 64-bit limit; ½ ¼, 1e3, hints and quoted errors; exact decimals with repeating digits in brackets; reference Python fractions (700 expressions) |
| `primes` | Prime / LCM / GCD | PC + mobile | calc2-math | ✓ | 5 | 18 | engine agrees with SymPy on 420 hard 64-bit numbers; left-out pieces named (negatives, 0, decimals, words vanished; 0x10 was 16); one too-large number no longer blanks the answer; next prime after primes; copyable GCD/LCM |
| `periodic` | Periodic Table | PC + mobile | calc2-math | ✓ | 6 | 70 | no engine (WASM-AUDIT 89); data held to the mendeleev package (11 knowing differences listed); search: symbol first ('s' showed sodium), other spellings, categories; legend filter, selection mark, arrow keys, gap markers, 'predicted' from 104, 44 px cells on phones; a11y sweep (label in name) |

## text
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `wordcount` | Word Counter | PC + mobile | text | ✓ | 17 | 145 | new engine textkit.wasm (unicode-segmentation + own rules); words as Word counts them; abbreviations, initials; lazyEngine for all wrappers |
| `case` | Case Converter | PC + mobile | text | ✓ | 14 | 108 | conversions in textkit.wasm (case.rs); Title Case = port of python titlecase; code cases held to change-case; lines kept |
| `lines` | Line Tools | PC + mobile | text | ✓ | 10 | 102 | linetools.ts; held to GNU sort/awk/sed on 400 lists; 0 → 9 sort; shuffle stays put; engines lazy |
| `replace` | Find & Replace | PC + mobile | text | ✓ | 9 | 77 | worker + 5 s limit; Unicode whole words; ^ $ per line; \n in replacement; held to Python re on 226 searches |
| `diff` | Text Diff | PC + mobile | text | ✓ | 9 | 65 | engine → similar crate (textkit-diff.wasm); line numbers, marked changes, folds, unified diff; held to GNU diff -d and GNU patch |
| `fancy` | Fancy Text | PC + mobile | text | ✓ | 10 | 118 | characters by textkit.wasm (emoji, Hindi stay whole); digits/brackets turn; tap a row to copy; long texts; alphabets held to Unicode's names |
| `emoji` | Emoji & Symbols | PC + mobile | text | ✓ | 7 | 137 | search by keywords, ranked by textcore.wasm (was: letters inside the name); symbols by name; skin tones; emoji the font lacks left out; data held to unicode-emoji-json and Perl's names |
| `morse` | Morse Code | PC + mobile | text | ✓ | 13 | 90 | characters and groups no longer vanish silently; lines and word gaps read; sound: Stop, typographic signs, line gaps; held to unixcw's libcw (table and timing) |
| `lorem` | Lorem Ipsum | PC + mobile | text | ✓ | 9 | 121 | engine → lipsum crate (textkit-lorem.wasm) + our glue for 2 crate defects; up to 20,000 words (was 50); exact counts held to the Word Counter; text held to the crate's own texts |
| `photodict` | Photo Dictionary | PC + mobile | text | ✓ | 6 | 21 | rare.c: case table (Gdańsk was gdaŅsk), titles/initials end no sentence (names found), bounded writes; a 2nd photo while reading was dropped; Snap before the first frame. 21 Nov 2026: PC + mobile (owner), the shared live camera — a PC webcam's photo of the page gives the same 20 words |
| `handwriting` | Handwriting Analysis | PC + mobile | text | ✓ | 10 | 225 | built 4 Dec 2026 (potentials #103): imgproc's hand.c, the page found and straightened on its paper, which way it reads, no writing said; graphology's readings for fun under a plain disclaimer |

## software
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `json` | JSON Formatter | PC only | dev-data2 | ✓ | 8 | 69 | own lossless Rust formatter: member order, duplicate keys and number spelling kept (JSON.stringify moved "10" first, dropped duplicates, rewrote 1.0 / 1e5); duplicate-key warning; a worded message + line / column + Show it for every mistake; no stale output; Minify stays; BOM; deep nesting |
| `regex` | Regex Tester | PC only | dev-data2 | ✓ | 4 | 18 | matching in a worker: a runaway pattern is stopped after 2 s (it froze the tab); flag mistakes named; named groups in the table; a million matches counted |
| `base64` | Base64 | PC only | dev-data2 | ✓ | 9 | 34 | on devcore-enc: data: URLs, %3D, extra padding, zero-width characters accepted; binary results recognised, shown as hex, saved under the right name; Download no longer decodes the plain text in Encode; 30 MB file 21 s → 4 s; vs Python base64 |
| `urlenc` | URL Encoder | PC only | dev-data2 | ✓ | 7 | 65 | + is a space only in queries (mailto:user+tag, tel:+91 broke); lenient decoding (Windows-1252, stray %) instead of '⚠ URI malformed'; full URL without double encoding, IPv6, Punycode (= Node's URL); parts from the URL itself; vs Python quote |
| `epoch` | Epoch Converter | PC only | dev-data2 | ✓ | 6 | 45 | µs / ns recognised, separators, 1.7e9, ISO and dd/mm/yyyy dates, unit shown and selectable, picker in step, no NaN; 120 instants vs Python in 3 time zones |
| `uuid` | UUID Generator | PC only | dev-data2 | ✓ | 5 | 36 | v7 strictly increasing (crypto.wasm, RFC 9562 method 2); switches rewrite the same IDs; inspector: braces / urn, nil / max, v1 / v6 time, clock sequence, node; vs Python uuid |
| `color` | Color Converter | PC only | dev-data2 | ✓ | 7 | 34 | alpha kept (8-digit hex); rgb % / exponents, hsl turn / rad / grad, oklch L 0–1, oklab, hwb, names; colours outside sRGB mapped as CSS Color 4 (was rgb(-1065, …)); wrong input marked; exact round trips over all 16.7 M colours; vs colorsys + Chrome's CSS engine |
| `jwt` | JWT Decoder | PC only | dev-data2 | ✓ | 8 | 34 | Bearer / quotes / wrapped; JWE; null, list, text, non-UTF-8 payloads; 20-digit claims not rounded; exp as string / ms; alg none; damaged signature; UTC + local + relative times; vs PyJWT |
| `sqlite` | SQLite Playground | PC only | data-engines | ✓ | 22 | 155 | official SQLite wasm; engine drives its C API: SQLite's own parser cuts scripts, error line / column, values keep their type (exact big integers, reals as SQLite writes them, blobs), own-changes count, time limit, files checked before replacing + undo, WAL, imports with types from sheet.wasm (leading zeros, long ids, every sheet), exports of all kept rows; reference = native SQLite (160 statements unit; 12 queries, 3,000-row CSV / JSON and the downloaded file e2e) |
| `jq` | jq Playground | PC only | data-engines | ✓ | 19 | 5861 | runs in a worker (10 s limit, Stop, 16 MB output stop, restart after out of memory); glue follows jq's main.c with jq's own input reader: messages with input.json:N, exit status of the last input, halt, debug / stderr, input_filename, -r -a; memory 2 GB and given back; reference = native jq 1.8.2 for 4,903 cases (unit) and 192 typed into the page; runs in a worker (10 s limit, Stop, 16 MB output stop, restart after out of memory); glue follows jq's main.c with jq's own input reader: messages with input.json:N, exit status of the last input, halt, debug / stderr, input_filename, -r -a; memory 2 GB and given back; local time (localtime, strflocaltime, %Z %z) is the browser's zone, was UTC (host answers supertools.tz_info, wasm/jq/hosttz.c); reference = native jq 1.8.2 for 4,903 cases + 891 local-time cases in 27 zones (unit) and 192 + 4 zones (e2e); junk sweep |
| `yaml` | YAML ⇄ JSON ⇄ TOML | PC only | data-engines | ✓ | 23 | 1934 | own value model + own JSON / YAML / TOML writers: numbers keep every digit, YAML output quotes what YAML 1.1 parsers misread (no, y, 1_000, 1:30, dates), .inf / .nan and TOML dates travel, TOML refuses what 64 bits cannot hold; notes for keys written twice; outputs read back by PyYAML, ruamel.yaml and tomllib (1,750 texts), 393 texts written by other programs read correctly; junk sweep |
| `xml` | XML Formatter / XPath | PC only | dev-data2 | ✓ | 10 | 46 | own Rust formatter moves white space only: declaration, DOCTYPE, entities, &#10;, nbsp and padded text were lost or rewritten; <parsererror> element; xml: and default-namespace prefixes in XPath; ISO-8859-1 / UTF-16 files; 74 documents compared by Chrome's parser |
| `json2types` | JSON → Types | PC only | dev-data2 | ✓ | 13 | 112 | own Rust generator; every output compiled by tsc, go, rustc, javac, python for 36 samples: root lists / values as aliases, colliding and reserved names, shadowed type names, one-file Java, Python kw_only and kept keys, keys Go cannot tag, uint64 / BigInteger, plurals; junk sweep |
| `jsondiff` | JSON Diff | PC only | dev-data2 | ✓ | 8 | 72 | own Rust diff on the lossless reader: lists aligned by equal elements and by id (one removal was N changes); numbers by value and never rounded; duplicate keys; empty sides; Swap; rows carry both values; 400 random pairs with two appliers; junk sweep |
| `sqlfmt` | SQL Formatter | PC only | data-engines | ✓ | 27 | 148 | our own formatter (Rust, devcore-sqlfmt.wasm) replaces the sqlformat crate, which changed the meaning of SQL (WASM-AUDIT 53): dialect-aware tokenizer (standard, PostgreSQL, MySQL, SQLite, SQL Server, Oracle; auto-detect), keywords change case only where they are keywords, layout of CTEs / MERGE / windows / DDL / blocks, scripts without semicolons, a guard that re-reads its own result; unit 113 (independent reader, SQLite engine, 10,752 names, layout record), e2e 49 (native SQLite, sqlglot, sqlparse read what the tab shows); junk sweep |
| `prettier` | Code Formatter | PC only | data-engines | ✓ | 15 | 283 | engines changed (WASM-AUDIT 54): Biome's official wasm (JS/TS/CSS/SCSS/YAML/GraphQL), @dprint/json, dprint-plugin-markup + Biome (HTML, Vue); Prettier for Markdown and as fallback. Independent readers per language (TypeScript parser, PostCSS, yaml, marked + cmark-gfm, parse5, graphql-js, Vue compiler); 140 hazard sections x 8 option sets; typed text survives a language switch; stale results; Markdown fences; Vue ts scripts and handlers; JSON numbers as typed; worker; junk sweep |
| `mockdata` | Mock Data Generator | PC only | dev-data2 | ✓ | 13 | 50 | ranges beyond 32 bits, swapped / unreadable ranges explained, dd/mm/yyyy dates (threw 'Invalid time value'), id start, fine-grained decimals, duplicate / empty / __proto__ names, quoted SQL names (run in SQLite), word-count limit, no fields; a11y sweep |
| `mdtable` | Markdown Table | PC only | dev-data2 | ✓ | 9 | 31 | separator found by the sheet engine (a tab in a quoted cell forced TSV); <br> for line breaks, also in the editor; table inside other text; CJK / emoji widths; 3,000 rows; output read by cmark-gfm; a11y sweep |
| `cidr` | Subnet / CIDR Calculator | PC only | net | ✓ | 3 | 74 | e2e 15→43 + 46 unit; 300 cases vs Python ipaddress |
| `chmod` | chmod Calculator | PC only | net | ✓ | 3 | 26 | e2e 13→39; 800 modes + 1,152 expressions vs real chmod |
| `x509` | Certificate Decoder | PC only | net | ✓ | 10 | 66 | e2e 16→45 + 37 unit; fixtures vs OpenSSL |
| `sshkey` | SSH Key Generator | PC only | net | ✓ | 2 | 58 | e2e 16→34 + 40 unit; keys from another tool |
| `hmac` | HMAC Generator | PC only | net | ✓ | 4 | 68 | e2e 10→30 + 35 unit; streaming, RFC 4231; e2e 10→30; unit 48 (RFC 2104 / 2202 / 4231, 6,272 combinations vs OpenSSL); engine = hash-wasm since the audit |
| `pwhash` | Password Hash Tool | PC only | net | ✓ | 3 | 107 | e2e 15→31 + 36 unit; e2e 15→31; unit 92 (Argon2 reference vectors incl. version 1.0, Openwall bcrypt, RFC 6070, RFC 7914, 48 OpenSSL-made hashes); engine = hash-wasm + our supplement (PHC strings, checks, Argon2 1.0) |
| `apikey` | API Key Generator | PC only | net | ✓ | 2 | 15 | e2e 11→26 |
| `curl` | cURL Converter | PC only | net | ✓ | 12 | 89 | e2e 10→22 (35 commands vs real curl) + 77 unit (new) |
| `cron` | Cron Explainer | PC only | misc | ✓ | 3 | 27 | e2e 17→40 + unit; never-running + DST-gap freeze |
| `escape` | String Escape | PC only | misc | ✓ | 8 | 45 | e2e 18→35 + 28 unit |
| `unicode` | Unicode Inspector | PC only | misc | ✓ | 9 | 50 | e2e 16→30 + 34 unit |
| `hexview` | Hex Viewer | PC only | misc | ✓ | 5 | 33 | e2e 14→29 + 18 unit |
| `logview` | Log Viewer | PC only | misc | ✓ | 9 | 25 | e2e 13→32 + 5 unit (60 log lines); junk sweep |
| `mermaid` | Mermaid Diagrams | PC only | misc | ✓ | 2 | 12 | e2e 9→21 |
| `sla` | SLA / Uptime Calculator | PC only | misc | ✓ | 3 | 19 | e2e 10→25 + 4 unit |
| `transfer` | Data Transfer Calculator | PC only | misc | ✓ | 4 | 18 | e2e 10→28 |
| `semver` | Semver Checker | PC only | misc | ✓ | 7 | 24 | e2e 8→18 + 14 unit; engine = our port of npm semver, 16,380 pairs vs the package |
| `glob` | Glob Tester | PC only | misc | ✓ | 2 | 44 | e2e 16→39 + 21 unit; own Unicode-aware matcher vs Python glob.translate (420 patterns) |
| `terminal` | Linux Terminal | PC only | terminal | ✓ | 4 | 3 | terminal 20 Nov 2026 (docs/BUGHUNT.md); v86: owner said leave it out (20 Nov 2026) |
| `graphviz` | Graphviz (DOT) | PC only | data-engines | ✓ | 22 | 713 | engine: own build kept (WASM-AUDIT 55 — Viz.js and hpcc trap on valid graphs), now Graphviz 16.1.0 + storeline fix, prism on our Delaunator port, glibc qsort/rand (dot = native byte for byte), browser text measuring, assertions kept; reference = native dot (3,464 drawings) |
| `python` | Python Scratchpad | PC only | data-engines | ✓ | 21 | 314 | native CPython 3.14.8 is the reference for 69 programs (stdout + stderr byte for byte); recursion through C code ends in RecursionError instead of killing the run, lru_cache in Python (cached recursion as deep as on a desktop), local time with tzdata's names and flags, socket stand-in + asyncio, pbkdf2_hmac; output pane survives 300,000 lines (92 s → 1.4 s), shows output during long computations, \r / colours / the answers to input(); hints for errors particular to the tab; a11y sweep; junk sweep (binary, Windows-1252) |
| `totp` | TOTP / 2FA Codes | PC only | net | ✓ | 6 | 74 | e2e 11→49 + 25 unit; RFC 4226/6238; e2e 11→49; unit 36 (RFC 4226 / 6238, 600 random cases vs an independent implementation); HMAC = hash-wasm, Base32 + truncation = our supplement |
| `pwstrength` | Password Strength | PC only | net | ✓ | 6 | 95 | e2e 13→32 + 76 unit (new); 304 passwords vs Python zxcvbn |
| `jsonschema` | JSON Schema | PC only | data-engines | ✓ | 17 | 5433 | exact numbers and IDN formats switched on; inference no longer crashes on non-ASCII text and adds a format only when the validator accepts every example; plain messages (unknown $schema, $ref elsewhere, schema not valid at …), first 200 of N problems, formats not checked are named; reference = python-jsonschema verdicts for 5,338 pairs over five drafts, formats and patterns by hand against the RFCs / ECMA 262; junk sweep |
| `bitwise` | Bitwise Calculator | PC only | bitswebref | ✓ | 7 | 42 | rotate ≥ width wrapped, shift ≥ width, B overflow note, + / spaces, outputs paste back, unused boxes off; vs BigInt, random operands; a11y sweep |
| `ieee754` | IEEE-754 Inspector | PC only | bitswebref | ✓ | 5 | 45 | float32 ties (no double rounding) vs exact rationals; 1e-1000000 froze the page; stale result on bad input; too large / too small notes |
| `contrast` | Contrast Checker | PC only | bitswebref | ✓ | 3 | 31 | see-through colours blended; a fix for every failing pair (white/black fallback); rgb() / hsl() / names; 40 random pairs vs formula |
| `baseenc` | Base32 / Base58 / Ascii85 | PC only | bitswebref | ✓ | 10 | 99 | ≥ 8 MiB trapped the engine; Base58 froze on files; unpadded / spaced / 0x / data: input; file in Decode; vs Python base64 (147 values × 10) |
| `bindecode` | Protobuf / MsgPack / CBOR | PC only | bitswebref | ✓ | 16 | 88 | own CBOR + MessagePack readers; deep nesting broke the tab; undefined, simple, bignums, floats, 0xc1; vs cbor2 / msgpack / protobuf (480 messages) |
| `httpstatus` | HTTP Status Codes | PC only | bitswebref | ✓ | 2 | 19 | everyday words and old names find the code; nginx / Cloudflare / Laravel codes marked unofficial |
| `mime` | MIME Types | PC only | bitswebref | ✓ | 2 | 25 | exact extension first; image/jpg & co find the row; 17 more types |
| `ports` | Port Numbers | PC only | bitswebref | ✓ | 2 | 25 | exact port first; database / email / vpn / k8s find their ports; 27 more ports |
| `ascii` | ASCII Table | PC only | bitswebref | ✓ | 3 | 23 | newline / enter / ^C found; caret names; filter kept and focus not stolen by the Latin-1 switch |
| `keycode` | Key Codes | PC only | bitswebref | ✓ | 4 | 10 | keyboard trap removed (Tab, Enter / Space on buttons), browser keys left alone, AltGr |
| `gradient` | CSS Gradient | PC only | bitswebref | ✓ | 4 | 20 | transparency kept, stop goes into the widest gap, positions brought into range, only live controls enabled |
| `shadow` | CSS Box Shadow | PC only | bitswebref | ✓ | 1 | 18 | see-through colour refused with reason; presets, layer tabs, extremes |
| `svgo` | SVG Optimizer | PC only | bitswebref | ✓ | 7 | 59 | DOCTYPE files refused; Safe mode did nothing; deep nesting broke the engine; every result rendered and compared, safe fallback; .svgz / UTF-16 / Latin-1; 130 hazard drawings |
| `patch` | Patch Applier | PC only | misc | ✓ | 12 | 57 | e2e 10→24 + 42 unit; own reader/applier vs GNU patch (150 random patches); junk sweep |

## codes
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `qr` | QR Generator | PC + mobile | security-codes | ✓ | 8 | 42 | zxing-wasm 3.1.7 kept (latest); qrdata.ts: UPI amounts as typed (commas were dropped), NPCI form, RFC 5545 escaping, SMS digits, Wi-Fi/colour checks, newest text wins; zbar read-back |
| `barcode` | Barcode Generator | PC + mobile | security-codes | ✓ | 5 | 44 | zxing-wasm kept; barcodes.ts: zero padding / capitals / ITF said, check digit worded + shown, zint errors in words, typed value kept across formats; zbar + libdmtx read-back |
| `scan` | QR & Barcode Scanner | PC + mobile | security-codes | ✓ | 4 | 32 | zxing-wasm kept; second Start leaked the camera; camera errors worded; describeCode: Wi-Fi/UPI/contact/event/e-mail/SMS/tel/geo fields, .vcf/.ics, paste, Clear; junk sweep (no picture) |
| `zip` | Create Zip | PC + mobile | security-codes | ✓ | 6 | 29 | engine → 7-Zip (7z-wasm) + zip.js above 1.5 GB; non-ASCII zip passwords refused (7-Zip/WinRAR could not open them), wrong macOS note, password twice, duplicate names, Stop; 7z format |
| `unzip` | Extract Archive | PC + mobile | security-codes | ✓ | 4 | 26 | engine → 7-Zip reads everything (libarchive.js removed); password asked without re-choosing; '..' names made safe for folder saves; size guard; RAR/7z-encrypted-names/iso…; unar as RAR reference |

## everyday
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `stopwatch` | Stopwatch | PC + mobile | everyday-device | ✓ | 2 | 2 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `countdown` | Countdown Timer | PC + mobile | everyday-device | ✓ | 8 | 14 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `pomodoro` | Pomodoro | PC + mobile | everyday-device | ✓ | 6 | 11 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `interval` | Interval Timer | PC + mobile | everyday-device | ✓ | 3 | 5 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `dice` | Dice Roller | PC + mobile | everyday-device | ✓ | 2 | 2 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); engine → libsodium.js; second look (screen reader) |
| `coin` | Coin Flip | PC + mobile | everyday-device | ✓ | 1 | 3 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); engine → libsodium.js |
| `rng` | Random Number | PC + mobile | everyday-device | ✓ | 5 | 11 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); announced |
| `picker` | List Picker | PC + mobile | everyday-device | ✓ | 2 | 3 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); announced |
| `teams` | Team Splitter | PC + mobile | everyday-device | ✓ | 3 | 4 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); announced |

## device
| id | Tab | Platform | Area | R | B | T | Notes |
|---|---|---|---|---|---|---|---|
| `webcam` | Webcam Test | PC + mobile | everyday-device | ✓ | 4 | 4 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `mic` | Microphone Test | PC + mobile | everyday-device | ✓ | 7 | 5 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `speaker` | Speaker Test | PC + mobile | everyday-device | ✓ | 3 | 2 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `keyboard` | Keyboard Test | PC only | everyday-device | ✓ | 3 | 3 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `pixels` | Dead Pixel Test | PC + mobile | everyday-device | ✓ | 2 | 5 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); second look |
| `touch` | Touch Test | Mobile only | everyday-device | ✓ | 1 | 1 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `screen` | Screen Info | PC + mobile | everyday-device | ✓ | 4 | 13 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); unit sensors.test.mjs |
| `level` | Bubble Level | Mobile only | everyday-device | ✓ | 3 | 8 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); unit sensors.test.mjs |
| `compass` | Compass | Mobile only | everyday-device | ✓ | 5 | 14 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); unit sensors.test.mjs |
| `soundmeter` | Sound Meter | PC + mobile | everyday-device | ✓ | 4 | 3 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md) |
| `ruler` | Ruler | PC + mobile | everyday-device | ✓ | 1 | 3 | everyday-device area 20 Nov 2026 (docs/BUGHUNT.md); second look (zoom) |

## App shell
| Part | R | B | T | Notes |
|---|---|---|---|---|
| router, tabs, home, category pages (src/main.ts) |  |  |  |  |
| search box + ranking (src/search.ts, textcore) |  |  |  |  |
| favorites |  |  |  |  |
| PC-only / Mobile-only hiding (src/platform.ts) |  |  |  |  |
| lifecycle / lazy loading |  |  |  |  |
| shared widgets (src/ui.ts), styles, dark mode |  |  |  |  |

## Bug hunt log (what was found and fixed, newest area last)

### App shell + whole-app sweep (17 Nov 2026) — `tests/e2e/shell.e2e.mjs` 17 → 63 checks, new `tests/e2e/every-tab.e2e.mjs` (7 checks over 284 tab views, 1,487 button presses)
1. A malformed %-sequence in the address (`#/%`, a cut-off link) threw "URI malformed": blank page when loaded directly.
2. Enter in an empty search box reopened the previous top match; Enter that confirms an IME composition is now ignored.
3. Slow tab → another tab → back before the first finished loading mounted the tool twice and leaked its worker.
4. A cancelled file dialog left its button busy for ever (Terminal "Upload", GST Invoice / Rent / Resume "Load details").
5. A file dropped beside a drop zone made the browser open the file in place of the app (work in the tab lost).
6. A tab whose code failed to download stayed dead until a manual reload — now a clear message + "Try again".
7. Duplicates in stored favorites were shown twice; tools hidden on this device offered a star that did nothing visible.
8. Sliders (29 tabs) had no accessible name; bare text boxes in ~30 tabs had none either (now named from their card /
   field); colour picker, matrix power, UUID / Lorem / Prettier boxes named.
9. Phone: 67 tabs had touch targets under 44 px (segmented buttons 38 px, small buttons 36 px, sliders 28 px, periodic
   table cells 40 px, preset chips 34 px, DEG 22 px) — now ≥ 44 px on touch screens.
10. An engine that finished loading after its tab was left stayed in memory until the next tab (Resume's fonts) — now
    released at once; a worker replaced under the same key stayed counted as alive.
11. **Regression made by fix 10, found and fixed the same day:** the "released at once when no tab is open" rule also
    applied inside Web Workers (a separate copy of `src/lifecycle.ts` that the router never talks to), so an engine
    loaded in a worker was dropped the moment it was created — Hash, Sodium Encrypt and Share Link stopped working on
    the deployed site between commit 277b640 and the next push. Only the page is ever "idle" now
    (`typeof document !== 'undefined'`); pinned by `tests/unit/lifecycle.test.mjs` (12 checks). Lesson: run the
    complete `node tests/e2e.mjs` before every push, not only the suites of the area being worked on.

### Software › network & security tabs (17 Nov 2026) — cidr, chmod, x509, sshkey, hmac, pwhash, apikey, curl, totp, pwstrength
Method: an independent reviewer's report (22 written findings) + its probe scripts re-run on the fixed build + own review.
Every fix is pinned by a test against an independent reference (real `curl`, GNU `chmod`, OpenSSL, Python `ipaddress` /
`cryptography` / `hashlib` / `argon2-cffi` / `zxcvbn`, Node `crypto`, RFC vectors). 51 bugs, 592 new checks.
- **cURL Converter (12):** `$'…'` escapes (`\uXXXX`, `\xHH`, octal) from Chrome/Firefox "Copy as cURL" were not decoded;
  Chrome's "Copy as cURL (cmd)" (carets) gave garbage; short options with an attached value (`-XPOST`, `-uuser:pw`,
  `-sSLk`) were dropped; an unknown option, a pipe or a redirect replaced the URL; `-d @file` sent the text "@file";
  JSON bodies were re-serialised (bytes changed, big numbers lost); `-I`, `-T`, `--oauth2-bearer` ignored; URLs without a
  scheme; `-F` forms missing from Go / raw HTTP; repeated headers collapsed; Python output a syntax error for some
  bodies; `-u` with non-ASCII. Parser rewritten in `src/lib/curl.ts` (TypeScript for now — no tested WebAssembly curl
  parser exists; on the to-do sweep). 35 commands are run through real curl against a local server and compared with
  the generated Node / Python (and 10 Go) programs.
- **Password Strength (6):** the estimator stopped at 2^64 ("10^19.3 guesses", "57 years" for every long password);
  four bugs in the zxcvbn crate, fixed by `wasm/zxcvbn/zxcvbn-fixes.patch`: ALL-CAPS words with a digit = "2 guesses"
  (TRUSTNO1), a repeat + one character counted as a "sequence" (aaaaaaab), a single character counted as a l33t
  dictionary word ("1" = a film title), keyboard walks 13 % too low per turn (average degree divided in integers);
  the breakdown printed the password's pieces in clear while the box was hidden (now dots until "Show").
- **Certificate Decoder (10):** P-521 shown as 528-bit, DSA 2048 as 2088-bit, RSA-PSS as "rsassa-pss 2160-bit"; DSA /
  PSS / SHA-3 signature names missing; "expires in 0 days" five hours before expiry, "EXPIRED 1 day ago" after two hours
  (now minutes / hours / days / years, "no expiry date" for 31 Dec 9999); PEM files with a BOM, in UTF-16 (PowerShell),
  indented (YAML), quoted, with a Latin-1 preamble or stored with literal `\n` (JSON / .env) were refused; `.p7b`
  bundles said "not a certificate" (the certificates inside are now shown); an empty file said nothing; lone public
  keys are decoded (type, size, pin).
- **TOTP (6):** `otpauth://hotp` links shown as time-based codes; 10-digit codes wrong one time in three (32-bit
  overflow); `period=0` / `digits=abc` gave "NaN digits" and kept the previous link's code on screen; upper-case links
  refused; secrets of a length authenticator apps accept (or with a zero-width space from copy-paste) refused; "Copy
  code" copied "———".
- **HMAC (4):** a 40 MB file froze the page for 11 s (now streamed in 4 MB pieces through a new chunked engine call —
  48 MB in under 1 s, longest stall < 0.2 s); signatures written as Stripe's `t=…,v1=…`, `v1=`, with colons, `0x`,
  quotes or padded Base64url did not match; a one-character Base64 key showed the browser's raw `atob` error; hex keys
  with `0x` / colons refused.
- **chmod (3):** the "Symbolic command" left out setuid / setgid / sticky; valid chmod syntax was refused (`g=u`, `X`,
  `u+r-w`); `+w` without u/g/o silently differs from the real chmod (umask) — now explained. New "folder" switch
  (X, "=" keeping setuid/setgid, ls -l letter).
- **Password Hash (3):** a `$pbkdf2-sha1$` hash said "No match" for the right password and every verification error was
  "No match"; scrypt `log2(N)` 16384 wrapped to 0 (a hash with no work factor), 0 iterations / decimals accepted;
  hashes needing 4 GiB or bcrypt cost 31 crashed or froze the engine.
- **Subnet / CIDR (3):** the range printed in the result title (en dash) could not be pasted back; an IPv6 range
  without spaces was refused; the split choice stayed active for ranges. Also new: wildcard masks, `%zone`, `[…]`,
  "a to b", more special-purpose blocks named.
- **SSH Key (2):** "Inspect a key" refused private keys not wrapped at exactly 70 columns, and ECDSA keys; a pasted
  list of keys showed only the first. Now Ed25519 / RSA / ECDSA / DSA, encrypted keys, authorized_keys and
  known_hosts lines, MD5 fingerprints.
- **API Key (2):** every keystroke in the prefix box threw the keys away and made new ones; the "Random bytes" slider
  looked active but did nothing for the GitHub style.
- Test runner: `node tests/e2e.mjs a b c` and `node tests/unit.mjs a b` now take several filters.

### Software › misc tabs (17 Nov 2026) — cron, semver, glob, patch, hexview, escape, unicode, logview, sla, transfer, mermaid
Method: the earlier reviewer's probe scripts (left on disk; no report had been written) re-run by hand + own code review,
then bulk comparison with references: npm's `semver` package, Python `glob.translate`, GNU `diff` + `patch`, a
minute-by-minute cron search. 59 bugs, 350 new checks. Three engines were replaced by our own Rust (STANDING RULE #1,
tier 2 — the crates in use were wrong for the job; nothing moved to JavaScript):
- **Semver (7):** the nodejs-semver crate is not npm's semver: `>1.2.3 <1.2.3` matched everything, `1.2.3 1.2.4`
  matched both, "include pre-releases" behaved differently, `^01.2.3` / `x.2.3` / `1.2.3 - ` were accepted, bumps kept
  build metadata, 9007199254740991.0.0 was refused. Now `wasm/devcore/src/semver_npm.rs`: a port of the package's
  range, comparator, version and inc logic using its own regular expressions (`semver_re.rs`, generated by
  `scripts/make-semver-re.mjs`) on the `regex-lite` crate; 16,380 version × range pairs, validRange, minVersion,
  max/minSatisfying, sort and 1,617 bumps equal the package (which stays a dev dependency for the tests only).
- **Patch Applier (10):** the diffy crate refused patches as people have them — `git show` / `format-patch` output,
  a diffstat, SVN headers, a ```diff fence, blank lines before the hunk, renames, CRLF files, removed lines starting
  with `-- `, text pasted without its final newline, trailing spaces; "0 hunks applied" for text that only mentions
  @@; only the first file of a multi-file diff; a bare "does not apply" for an already-applied patch. Own reader /
  applier (`patchm` in misc.rs): body read by the @@ counts, offsets, white-space tolerance, fuzz ≤ 2, notes.
- **Glob Tester (2):** globset matches bytes: `?.txt` did not match `न.txt` / `é.txt` / `😀.txt`, `[éa]` and `[!x]`
  failed on non-ASCII, case-insensitive only folded ASCII. Own matcher (`globm`), table-driven (no exponential
  patterns), equal to Python 3.13 `glob.translate` on 420 patterns × 46 paths.
- **Cron (3):** schedules that never occur (30 February, 31 April) searched to the year 5000: 1–5 s freeze and an
  empty table; a schedule inside the DST gap took 11 s for 25 runs (an `Intl.DateTimeFormat` was built per offset
  lookup — 180,000 of them; now one per zone + a quarter-hour cache); the "every 30 s" example was every 30 minutes.
- **Unicode Inspector (8):** emoji with joiners (👨‍👩‍👧), Persian ZWNJ and Devanagari ZWJ were "suspicious" and "Remove
  invisible" broke them; hidden "tag" characters (ASCII smuggling) passed as clean; ordinary Russian / Greek text got
  10 "look-alike" warnings and "Replace look-alikes" turned it into Latin letters; fullwidth / mathematical letters
  not flagged; curly quotes and dashes counted as suspicious; Sinhala, Khmer, Tibetan… showed no script; the table
  stopped at 2,000 rows without saying so.
- **String Escape (8):** JSON unescape failed on `""`, `\\"` and real tabs; shell unescape on `\"` inside double
  quotes; HTML unescape knew 24 entity names (and an invented `&rupee;`); C output used `\u0007` (invalid C) and
  `\0` before a digit; `\U0001F44D`, `$'…'`, backslash-newline and SQL with a trailing newline were not handled.
- **Log Viewer (7):** level words inside the message counted ("user info updated" → INFO, "/api/errors" → ERROR);
  coloured (ANSI) lines, logcat, klog, syslog `<priority>` and nested JSON levels were not recognised; stack-trace
  lines were OTHER (lost with "errors only"); the filter ignored the readable form of JSON lines; "Hide matches" with
  an empty filter hid everything.
- **Hex Viewer (5):** the match line of the previous file stayed after opening another; "12abc" / "1e3" were accepted
  as offsets; text starting with "BM" / "MZ" was a BMP image / Windows program; Enter did nothing. New: marked rows,
  "Next match", ignore case, more file types.
- **SLA (3) / Data Transfer (4):** "2 h 23 min 60 s", "1 min 60 s", "60 s"; one second a year = "100 %"; tiny results
  "0 s" / "0 MB/s" / "0 GB"; "Infinity d"; an empty size counted as 0. **Mermaid (2):** a wide diagram exported as a
  1020 × 3 px PNG; an empty box showed Mermaid's internal message.
- Test runner: a suite that fails in the parallel e2e run is re-run once alone (media / timing suites are sensitive
  to 8 browsers on 4 cores); it counts as failed only if it fails both times.

### Software › bits, reference and web-design tabs (17 Nov 2026) — bitwise, ieee754, baseenc, bindecode, httpstatus, mime, ports, ascii, keycode, contrast, gradient, shadow, svgo
Method: the earlier reviewer's probe scripts re-run one by one + own code review, then bulk comparison with
references: BigInt, exact rational rounding (Python `fractions`), Python `base64`, `cbor2`, `msgpack`,
`google.protobuf`, the WCAG formula, a browser raster of every optimised SVG. 63 bugs, 500 new checks (e2e for the 13
tabs 170 → 504; unit +165: devcore 266 → 348, new `svgo.test.mjs` 32 and `bitsweb.test.mjs` 51).
- **SVG Optimizer (7)** — the most serious group. (1) Any file with a `<!DOCTYPE …>` line (most Inkscape, Illustrator,
  Graphviz and matplotlib exports) was refused: "XML with DTD detected". Now read, including entities declared in the
  DOCTYPE. (2) "Safe mode" changed nothing: OXVG's own `Jobs::safe()` still inlines styles, collapses groups and
  rewrites paths. Safe mode is now our own short list (drop DOCTYPE / XML declaration / comments / metadata / editor
  data, tidy attributes, shorten colours, sort attributes). (3) The full optimisation changes how some drawings look
  (group opacity collapsed onto children, CSS selectors that depend on the structure, SMIL-revealed elements, tiny
  viewBoxes, zero-length round caps — 13 of 130 hazard drawings). **Every result is now rendered next to its original
  and compared** (`sv_diff` in svgo.wasm: 3 × 3 neighbourhood match, so anti-aliasing counts as nothing; thresholds
  calibrated on 630 real icons); if it differs, the safe result is used and the card says so. (4) 500 nested groups
  overflowed the wasm stack and left the engine broken until the tab was reopened → refused above 256 levels, and a
  trapped instance is replaced. (5) UTF-16, Latin-1 and .svgz files were read as UTF-8. (6) XML that is not SVG gave
  an empty "result". (7) A result could be larger than the original (re-printed CSS) → the original is kept.
  No unit suite existed for svgo.wasm; `tests/fixtures/svg/hazards.json` (130 drawings) now drives unit + e2e.
- **Protobuf / MsgPack / CBOR (15):** the CBOR and MessagePack readers are now our own Rust (`wasm/devcore/src/bin.rs`;
  ciborium and rmpv dropped): `undefined` was shown as `null`, simple values and bignums over 16 bytes were refused,
  MessagePack's unused byte 0xc1 read as nil, 1.0 printed as `1`, 1e300 as 301 digits, `inf`, errors as Rust debug
  text (`Semantic(None, "invalid type: …")`). Protobuf: 5,000 nested messages or 100 KB of `#` (open groups) overflowed
  the stack — "memory access out of bounds", then every later decode failed → nesting limit 100, bytes shown beyond
  it. A nested message whose bytes are also text was shown as the text; every odd varint carried a "sint" comment
  (now a switch); field numbers above 2^29 − 1 accepted; DEL / C1 characters printed raw. UI: the values before a bad
  byte are shown with the reason; hex as C arrays / `\x` escapes / single digits; a chosen file survived no input
  switch. Checked against cbor2, msgpack and google.protobuf on 480 random messages, RFC 8949 Appendix A (all 81).
- **Base32 / Base58 / Ascii85 (9):** files of 8 MiB and more trapped the engine ("unreachable": data-encoding asserts
  `len <= usize::MAX / 512` on 32-bit targets) → encoded and decoded in pieces. Base58 of a 60 KB file froze the page
  for 10 s (quadratic) → limited to 10,000 bytes with the reason. Decoding refused what people paste: Base32 without
  padding (every TOTP secret), spaced groups, `0x66, 0x6f`, `66:6f`, data: URLs. A file chosen in Decode mode was
  decoded as the text "(file: …)". Long results are shown cut, Copy / Download give all. 147 values × 10 encodings
  equal Python's base64 module and spec implementations of Base58 / Crockford.
- **IEEE-754 (5):** float32 was rounded through a double first, which lands on the wrong float for decimals on or
  next to a tie (`1.0000000596046447753906251` → 3F800000 instead of 3F800001; 20 such cases in the fixture) → exact
  BigInt comparison of the neighbours. `1e-1000000` froze the page (million-digit BigInt). A non-number left the
  previous result on screen. Overflow to Infinity / underflow to 0 were not explained.
- **Bitwise (6):** rotating by the width or more did nothing (ROL 9 in 8 bits), a fractional count threw, B outside
  the width gave no note, `+5` and `0b1100 1010` were refused while the Binary row printed exactly that form, NOT and
  shifts needed a valid B, an empty count meant 0.
- **Contrast (3):** `#00000080` on white read 21 : 1 (alpha dropped) → blended as it appears; saturated colours got no
  fix suggestion although white or black passes; rgb() / hsl() / names were refused.
- **Gradient (4) / Shadow (1):** transparency in a typed colour was dropped silently; 150 % stayed in the box; every
  added stop was the same colour at 100 %; the angle slider was live for radial gradients.
- **Key Codes (4):** the tab was a keyboard trap — Tab never left it, Enter / Space on a focused button were
  recorded instead of pressing it, F5 / Ctrl+R / Ctrl+L were blocked. AltGr showed as Ctrl + Alt.
- **Reference tables (9):** searches by everyday words found nothing ("email", "database", "k8s", "newline", "enter",
  "unauthorised", "payload", `image/jpg`); the exact port / extension / character was not first ("80" listed 1080
  before… ); the ASCII filter was lost and the focus stolen by the Latin-1 switch; nginx / Cloudflare codes,
  27 ports and 17 file types added.

### Software › JSON, text-format and small developer tabs (17 Nov 2026) — json, regex, base64, urlenc, epoch, uuid, color, jwt, xml, json2types, jsondiff, mockdata, mdtable
Method: the earlier reviewer's probe scripts re-run + own code review, then comparison with independent
implementations: `JSON.parse` / `JSON.stringify`, Python (`base64`, `urllib.parse`, `datetime` + `zoneinfo`, `uuid`,
`colorsys`, PyJWT, lxml), Node's WHATWG `URL`, Chrome's own CSS and XML parsers, cmark-gfm, SQLite, and the real
compilers (tsc, go, rustc, javac, python) for generated code. 91 bugs, 632 new checks (e2e for the 13 tabs 166 → 481;
new unit suite `devdata.test.mjs` 309; reference data `tests/fixtures/devdata/reference.json`,
`scripts/make-devdata-reference.py`).
Four engines were written in Rust for this (STANDING RULE #1) — `wasm/devcore/src/jsonfmt.rs`, `jsondiff.rs`,
`xmlfmt.rs`, `j2t.rs` — because the JavaScript they replace could not be made correct:
- **JSON Formatter (7):** `JSON.parse` → `JSON.stringify` is not a formatter: it moved keys such as "10" and "2" to the
  front of their object, dropped duplicate keys, and rewrote numbers (1.0 → 1, 1e5 → 100000, 12345678901234567890 →
  12345678901234567000). The new formatter changes white space only, points out duplicate keys, says what is wrong in
  words with line and column ("Trailing comma before }", "Keys must be in double quotes", "JSON has no undefined")
  and selects the spot; the old result no longer stays under an error; Minify stays on while typing; a BOM is skipped;
  600 nested brackets give a message. It accepts exactly what `JSON.parse` accepts (1,200 mutated documents).
- **JSON Diff (5):** lists were compared index by index — removing the first of 1,000 elements showed 1,000 changes.
  Lists are now aligned by equal elements (longest common subsequence) and, between those, records by their `id`.
  Numbers are compared by value (1 = 1.0 = 1e0) and never rounded (two 20-digit ids that differ in the last digit
  were "equal"); duplicate keys are reported; an empty side is named; the table carries both values as written.
  400 random pairs: the patch applied by two independent appliers gives the right document.
- **XML Formatter (9):** re-serialising the browser's DOM lost the XML declaration and DOCTYPE, expanded entities
  (`&w;`, `&#169;`), turned `&#10;` in an attribute into a real line break, and — worst — trimmed text: a lone space,
  a no-break space or "  padded  " disappeared, and sentences with inline elements were broken over lines. The new
  formatter re-indents only elements whose children are all elements; everything else is byte-for-byte as typed.
  74 documents: Chrome's parser sees the same document before and after. Also: a document containing an element
  named `<parsererror>` was reported as broken; `xml:lang` in XPath was "unresolvable"; a default namespace made
  every XPath return nothing without a word (now explained, prefix `d:` bound); ISO-8859-1 and UTF-16 files were
  read as UTF-8 (é → �) — now decoded as declared, and the download's declaration is corrected to UTF-8.
- **JSON → Types (10):** the output is now compiled by the real tools for 36 awkward samples. Before: a top-level list
  became an invented `{ value: … }` wrapper the sample did not fit; `user_id` and `userId` gave two fields with one
  name (Go, Rust, Java, Python: does not compile); reserved words (`class`, `type`, `self`, `yield`) were used as
  names; a key `list` / `string` / `option` produced types that shadow `List`, `String`, `Option`; Java had several
  `public record`s in one file; Python put fields with defaults before fields without and renamed keys so
  `Order(**data)` failed; Go tags were written for keys encoding/json cannot tag (comma, quote, combining marks —
  the field silently never matched); 18446744073709551615 was typed `int64`; "statuses" → `Statuse`. All fixed;
  Go and Rust round-trip every sample; what cannot be expressed is said in a note.
- **Regex Tester (4):** a pattern that backtracks without end (`(a+)+$`) froze the tab for good — matching now runs in
  a worker that is ended after 2 s with an explanation. Wrong flags are named ("Flag g is given twice"), named groups
  label their columns, counting stops at a million.
- **Base64 (8):** refused what people paste (data: URLs, `%3D`, extra padding, zero-width characters); a binary
  result gave "not valid Base64"; the status of a previous file stayed; "Base64 → download" decoded the plain text
  when the tab was in Encode; a 30 MB file took 21 s and put 42 MB into a text box (now 4 s, the box shows the first
  200,000 characters, Copy / Download give all). Now on devcore-enc; decoded files are recognised (PNG, PDF, ZIP …).
- **URL Encoder (7):** Decode turned every `+` into a space (`mailto:user+tag@…`, `tel:+91…`, `/c++/`); malformed
  input put "⚠ URI malformed" into the result; "Encode full URL" encoded `%20` again (`%2520`), the brackets of an
  IPv6 host and non-Latin host names (now Punycode — equal to Node's URL parser); the parts table was built from the
  decoded text, so `a=%26%3D` became three broken parameters; half a surrogate pair threw.
- **Epoch (6):** microseconds and nanoseconds were read as milliseconds (year 55,000), `1,700,000,000` and ISO dates
  were refused, the picker never followed the box and clearing it wrote "NaN". Now the unit is found from the number
  of digits (and can be chosen), 19-digit nanoseconds lose nothing, dd/mm/yyyy is read day first. 120 instants and
  40 local dates equal Python's in Asia/Kolkata, America/St_Johns and Pacific/Chatham.
- **UUID (5):** version-7 UUIDs made in the same millisecond came out in random order — the point of v7 is that they
  sort. `u_uuid` in crypto.wasm now follows RFC 9562 §6.2 method 2 (20,000 in one millisecond strictly increasing,
  clock steps back tolerated). Uppercase / Hyphens made new UUIDs instead of rewriting the shown ones; the inspector
  refused `{…}` and `urn:uuid:`, called the nil UUID "v0", and showed no time for v1 / v6.
- **Color Converter (7):** an 8-digit hex lost its alpha; `rgb(100% 0% 0%)`, `rgb(1e2, …)`, `hsl(0.5turn …)` and
  `oklch(0.628 …)` were misread by a "take the first three numbers" reader; a colour outside sRGB showed
  `rgb(-1065, 214, -288)`; nothing marked a wrong entry; whole-number HSL / OKLCH did not give the same colour back.
  Now a real CSS colour reader (`src/lib/color.ts`), CSS Color 4 gamut mapping in mathcore, and texts precise enough
  that **all 16,777,216 colours** round-trip; Chrome's CSS engine paints every printed text as the same colour.
- **JWT (7):** "Bearer …" and wrapped tokens were refused; a `null` payload crashed; 20-digit claims were rounded;
  encrypted tokens (JWE) gave "not a valid JWT"; `exp` as a string or in milliseconds was ignored; `alg: none` was not
  flagged; times had no UTC or relative form.
- **Mock Data (10):** whole-number ranges wider than 32 bits gave one value; `from` > `to`, text in a number box and
  dates such as 16/11/2026 produced NaN / null or threw "Invalid time value"; a non-integer id start counted 1.5,
  2.5 …; decimals over a wide range were multiples of 1,000; two fields with one name or a field called `__proto__`
  lost a column; SQL names with spaces or reserved words were not quoted; a word count of 3,000,000 froze the tab.
- **Markdown Table (6):** any tab character forced tab-separated reading (a tab inside a quoted CSV cell broke the
  rows); a line break in a cell vanished from the editor; a table pasted with text around it took the following
  lines as rows; CJK and emoji cells were padded as one column wide; 3,000 rows made every keystroke slow.

### Software › data-engine tabs (17–19 Nov 2026) — jq, yaml, jsonschema, python, sqlite, sqlfmt, prettier, graphviz done
Method for these: the engine's native counterpart or an independent implementation is the reference, in bulk.
- **jq** (16 bugs; unit 35 → 4,957, e2e 23 → 52). Reference: the native jq 1.8.2 command line, built from the same
  tarball — stdout, stderr and exit status for 4,903 filter × option × input cases (`tests/fixtures/jq/reference.json`).
  A filter that never ends froze the tab and left a broken engine (now a worker: 10-second limit, Stop, output stop at
  16 MB, a fresh engine after running out of memory); `-r -a` printed raw UTF-8; the exit status stuck at 5; halt did
  not stop later inputs; `input_filename` / `input_line_number` / `debug` / `stderr` / `$JQ_BUILD_CONFIGURATION` did
  not work; messages lacked the input position; the command line shown did not give the same output with -c + Tab
  indent; long output froze the box; memory ceiling 1 GB → 2 GB and given back after a huge run.
- **yaml** (21 bugs; unit 20 → 1,922, e2e 19 → 50). References: PyYAML (YAML 1.1), ruamel.yaml (YAML 1.2) and tomllib
  read all 1,750 outputs as the data that went in; 393 texts written by those libraries, tomli_w, toml and real files
  are read correctly. Numbers were pushed through 64-bit floats (JSON → JSON lossy, JSON → TOML rounded silently, YAML
  integers beyond 64 bits an error); JSON → YAML left `no`, `y`, `1_000`, `1:30`, `2026-01-01` unquoted; .inf / .nan
  were refused or silently became null; TOML → TOML turned dates into strings; TOML output was badly laid out; keys
  written twice vanished silently; Swap could wipe the input.
- **jsonschema** (14 bugs; unit 12 → 5,413, e2e 9 → 39). Reference: python-jsonschema's verdicts for 5,338 schema /
  data pairs over Draft 4, 6, 7, 2019-09 and 2020-12; formats and patterns checked by hand against the RFCs and
  ECMA 262. "Make a schema" crashed on some non-ASCII text and wrote formats its own example failed; numbers were
  compared as floats; idn-email / idn-hostname were never checked; "200 problems" when there were more; jargon
  messages (unknown `$schema`, `$ref` elsewhere); the shared JSON reader said "nothing is open here" for `"b": }`.
- **python** (18 bugs; unit 17 → 201 + 61 for the new output model, e2e 20 → 88). Reference: **native CPython 3.14.8**
  (the build's own build-Python) — 69 programs must print the same stdout and stderr, byte for byte
  (`tests/fixtures/python/reference.json`); local time against the zone files inside the build (51 zones × 575
  moments); a second, cell-by-cell terminal for the output model (3,000 random streams).
  Engine: recursion through C code (`__repr__`, `__eq__`, json, pickle, sorted(key=…), lru_cache — 11 ways) killed
  the run with the browser's "Maximum call stack size exceeded" → a guard that ends in RecursionError; a cached
  recursive function stopped at 241 levels → lru_cache is the Python wrapper, recursion limit 2000; local time was
  UTC → the browser's zone, with tzdata's names and daylight flags; `import socket` failed and with it asyncio and
  twenty other modules → stand-in + an event loop without sockets; help("if") and shelve were missing;
  hashlib.pbkdf2_hmac did not exist; open("file.csv/x") said "No such file" instead of "Not a directory".
  Page: 300,000 printed lines froze the tab for 92 s (now 1.4 s; only the end stays on screen, Copy / Save give all);
  text printed before a long computation appeared only afterwards; \r progress lines, \b spinners and colour codes
  were shown raw; the answer to input() was not shown, so prompt and output ran together; the 32 MB note never
  appeared; after one failed download Python could not be loaded until the page was reloaded; a data file called
  main.py was silently replaced by the program; Ctrl+Z did not undo an inserted Tab. New: hints under the status
  (missing package, module that cannot work here, input ran out, memory, threads, nesting depth), Save output,
  "All as .zip", Enter keeps the indentation.
  Left as it is: sqlite3, bz2, lzma, ssl, ctypes, tkinter / turtle are not in the build (each has a hint).

### WebAssembly audit of the first 51 tabs (owner, 18 Nov 2026) — `docs/WASM-AUDIT.md`
Could an existing, tried-and-tested WebAssembly module replace one we wrote, while meeting every requirement of the
tab? Candidates were searched on the npm registry (with download counts) and the serious ones run against our own
reference cases.
- **Replaced: `hmac`** — our Rust glue in keys.wasm → **hash-wasm 4.13.0** (MIT, 10.8 M downloads a month). Suites
  re-run: new `tests/unit/hmac.test.mjs` (48: RFC 2104 / 2202 / 4231 vectors, 6,272 combinations against OpenSSL,
  1 MB in pieces of 1 MB … 1 byte), keys 174, e2e hmac / totp / pwhash / sshkey / apikey, lazy, shell, no-external.
- **Kept, with the failed requirement written down:** jq (jq-wasm: local time fails, endless filters cannot be
  stopped), python (Pyodide: 9 of 50 reference programs differ, fatal stack overflow), xml (libxml2 rewrites what
  the tab must leave as typed), json (dprint accepts what is not JSON; no minify / sort / duplicate keys), svgo,
  pwstrength, pwhash (hash-wasm has no PHC strings for scrypt / PBKDF2), yaml, and the modules for which no
  WebAssembly package exists at all (semver, cron, CIDR, X.509, glob, patch, encodings, binary decoders, JSON diff,
  JSON → types, JSON Schema, UUIDs, colour maths).
- **Open choice for the owner:** Mermaid → Merman (Rust port, five months old, ~19 MB) — recommendation: not yet.
- **Found on the way:** our jq build shows local time as UTC → to fix.
- From the 52nd tab on, each tab's entry in `docs/WASM-AUDIT.md` is written before its bug hunt (owner's order of work).
- **jq, local time (found by the audit; 1 bug, +909 checks):** `localtime` and `strflocaltime` answered in UTC for
  everybody (wasi-libc has no time zones; the reference had been made with TZ=UTC, which hid it). Now the browser's
  zone, through the host (`wasm/jq/hosttz.c`, `tzInfoImport`), with tzdata's abbreviations and `%z`; `%Z` of UTC
  conversions is "GMT" as the command line prints. Reference: native jq 1.8.2 with TZ=<zone>, 891 cases in 27 zones
  (unit) and four browser time zones (e2e). The shared host code now resolves wall-clock readings as glibc's mktime
  does (a reading that does not exist lands after the gap; an explicit daylight flag picks the other side) — this
  also corrected Python's `time.mktime` on such nights (13 new zone runs against native CPython 3.14.8).
- **sqlite** (22 bugs; unit 0 → 106, e2e 14 → 63). Reference: the **native SQLite** (Python's sqlite3) — 160
  statements with the type of every value, the reported changes and every error text; in the browser, 12 queries
  (900+ cells) and the 3,000-row CSV / JSON against it, and the downloaded database read back by it.
  Values: integers beyond 2^53 were rounded, 1.0 was shown as 1, an empty blob as NULL, blobs as "[object …]".
  Scripts: statements were cut by our own splitter (a trigger body broke it) → SQLite's own parser; errors said only
  "Statement 2" → line and column; "rows changed" included trigger changes and showed the previous statement's count
  for a change that matched nothing; a statement that never ended froze the tab for good → time limit.
  Files: a write-ahead-log database could not be opened; a file that was not a database closed the one that was open
  and left a raw toast → checked first, reason in the status line; replacing a database could not be undone (and
  the first version of the undo button vanished with the next Run); the download was always "database.sqlite" and
  said nothing about an open transaction; an open transaction went unnoticed.
  Imports: leading zeros lost (PIN codes, phone numbers), 19-digit ids rounded, 1e20 in a REAL column wrapped round
  to an unrelated integer (the binding sends whole-valued numbers as 64-bit integers), "0x1F" read as 31, repeated
  or empty column names failed, non-ASCII table names became "_", only the first sheet of a workbook was read.
  Exports: CSV / JSON held only the 2,000 rows on screen, numbers went through JavaScript's.
  Tables panel: storage tables of full-text tables listed as tables, one unreadable object (fts4, a broken view)
  emptied the whole list, names with quotes could not be shown; a console warning for every failed statement.
- **sqlfmt** (24 bugs; unit 2 → 113, e2e 14 → 49). The engine was the `sqlformat` crate; it is now **our own
  formatter** (`wasm/devcore/src/sqlfmt.rs`; why: `docs/WASM-AUDIT.md` tab 53). References: an independent reader of
  SQL in the unit suite, the SQLite engine (rows, column names, errors, database), and in the e2e suite the
  **native SQLite**, **sqlglot** and **sqlparse** reading what the tab shows for a 141-statement, five-dialect corpus.
  Meaning changed by the old engine: (1) in one-line mode the rest of a statement landed inside a `--` / `#` comment;
  (2) `[bracket names]` were broken up and upper-cased; (3) `0x1F`, (4) `1_000` and (5) `1E+2` were split; (6) `'\'`
  was read as unfinished, corrupting the strings after it; (7) dollar-quoted text was reformatted; (8) `@@variables`
  and (9) `#temp` names / PostgreSQL `#>` were split or taken for comments; (10) nested comments ended early;
  (11) 45 of 155 everyday column names were upper-cased (status, type, key, level, date, end …), which changes the
  column names a query returns; (12) a third of the results changed again when formatted again.
  Layout: (13) `CREATE` / `OR REPLACE` on two lines; (14) GRANT laid out as a query (`GRANT` / `SELECT` / `,` /
  `INSERT`); (15) `NATURAL` / `JOIN` split; (16) `array [ 1,` / `2 ]`; (17) a comma after a comment alone on a line;
  (18) the last line of a CTE glued to its bracket; (19) window frames broken at their AND, their words not
  upper-cased; (20) every block comment forced onto a line of its own (`a` / `/* x */` / `= 1`); (21) the statements
  of a trigger or procedure not indented and separated like top-level ones; (22) a stray blank before each statement
  in one-line mode.
  The tab: (23) "UPPER-CASE keywords" switched off forced lower case — there was no way to keep keywords as typed →
  UPPER / lower / as typed; (24) one reading for every dialect (MySQL's backslashes, SQL Server's brackets,
  PostgreSQL's `$$`) → a dialect choice with detection, and warnings for text or brackets that never close.
  Found by the new suites in the new engine before it shipped: a comment from a later line ran into a `--` comment
  in one-line mode (caught by the guard, which returned the input); a comment at the very start lost its line;
  `go delete`, a BEGIN after a complete statement, FETCH FIRST / START WITH / FOR UPDATE at the start of a line and
  MySQL's `USE INDEX` were not stable or taken for statements; 20,000 open brackets asked for 400 MB (indentation is
  capped at 50 levels); the copy icon of the output box gave only what the box shows (`outputBox({ text })`).
- **prettier** — Code Formatter (13 bugs; unit 0 → 205, e2e 8 → 85). **Engines changed** (STANDING RULE #1,
  `docs/WASM-AUDIT.md` tab 54): Prettier (JavaScript) for everything → Biome's official WebAssembly build (JS / JSX,
  TS / TSX, CSS, SCSS, YAML, GraphQL), `@dprint/json` (JSON), `dprint-plugin-markup` with Biome behind it (HTML, Vue);
  Prettier stays for Markdown and as the fallback. References: parsers that belong to none of the formatters
  (`tests/lib/codefmt-check.mjs` — TypeScript 5.9's parser, PostCSS, eemeli's yaml, marked and cmark-gfm, parse5,
  graphql-js, the Vue compiler; JSON by its tokens), on 140 hazard sections × 8 option sets and on real files
  (2,700 during the choice; 230 of this repository in the unit suite); the e2e suite reads what the tab shows the
  same way and compares it with the engines run in Node.
  What the tab did wrong: (1) choosing another language **threw away the text that had been typed** (it was
  replaced by a sample); (2) with "Format as you type" a slow answer for an older text could overwrite the answer
  for the newer one; (3) Markdown: the code inside a ```` ```markdown ```` fence was rewritten (somebody's example);
  (4) Vue: a `<script lang="ts">` was silently left unformatted (its parser was never loaded); (5) Vue with
  "Semicolons" off: `@click="a = 1; b()"` became `a = 1⏎ b()`, which Vue cannot compile; (6) JSON: numbers were
  respelled (`1.50` → `1.5`, `1E+10` → `1e10`, `1e-07` → `1e-7`); (7) formatting ran on the page itself — a large
  file froze the tab (now a worker); (8) after another language was chosen the download kept the opened file's name
  (`style.css` for SCSS); (9) Copy and Download with nothing formatted copied / saved an empty text; (10) a file
  without an extension was refused as ".Makefile files are not supported"; (11) `.jsonc`, `.json5`, `.mts`, `.cts`,
  `.d.ts` texts, `.graphqls` were not accepted; (12) an empty box was "Already formatted"; (13) a parser's message
  lost its line breaks (the code frame ran together in one line).
  Found in the candidates while choosing (none of it ships): dprint's TypeScript plugin prints
  `for (var i = (0 in []); ;)` without its brackets and adds braces; its YAML plugin drops blank lines of a `|+`
  scalar and regroups tagged values; its Markdown plugin empties code blocks of blank lines and indentation;
  Biome's Markdown formatter makes tight lists loose, its HTML and Vue formatters add white space that shows.
  Found by the new suites in our own glue before it shipped: the markup plugin could not take its wrapper off a
  long slot pattern (`let { … } =⏎ 0` ended up in the attribute); a handler of several statements was laid out over
  lines; `s == &quot;a&quot;` tripped the letters guard; a declaration file (`const x: T;`) was refused; the place
  in a refusal was counted in the prepared text, not the typed one; a fragment pasted on one line came back on one
  line (`rootBreaks`).
  Known and recorded, not fixed (they sit in Prettier, the fallback): `--x: {a:b}` gets a `;`; two Markdown
  constructions (a list followed by a line holding one space; tabs in a list's code block).
- **graphviz** — Graphviz (DOT) (22 bugs; unit 32 → 686, e2e 23 → 81). **Engine:** the existing-module check came
  first (`docs/WASM-AUDIT.md` tab 55): Viz.js and @hpcc-js/wasm-graphviz both trap on valid graphs, so the tab keeps
  a build of our own — now **Graphviz 16.1.0** (was 14.1.2) from the official release with two patches and four
  additions. Reference of the suites: the **native `dot`** built from the same source
  (`scripts/make-graphviz-reference.mjs`: 240 graph files of the Graphviz sources + 200 hazard graphs × 8 engines =
  3,464 drawings); the triangulation against the Delaunator package and exact arithmetic; `rand()` against glibc;
  prism against geometry; in the browser, boxes against the browser's own measurement of their labels.
  What was wrong: (1) **a label whose first line is empty could crash the engine** (`label="\nx"`, a record field
  `{\n a|…}`; Graphviz's own `record_dot.gv`) — an upstream fault (an uninitialised text span), repaired by a one-line
  patch; (2) **the same text was not drawn the same way twice**: one instance of the engine was reused and Graphviz
  counts on across graphs (ids of gradients and link anchors) — now a fresh instance per drawing; (3) **sfdp said
  "Error: remove_overlap: Graphviz not built with triangulation library" on every drawing** and left nodes
  overlapping, `overlap=prism` was refused, `overlap=false` fell back to the Voronoi method, `smoothing=triangle|rng`
  did not exist — the triangulation Graphviz takes from GTS is now our C port of Delaunator; (4) **labels outside
  Graphviz's font tables were measured by guess** (Devanagari, CJK, Arabic, emoji, any font it does not know): text
  ran out of its node or the node was far too wide, and the warnings about it were hidden — the browser measures now;
  (5) drawings differed from the dot program's (dot on 9 of 457 graph files, neato on 4, sfdp on 358) because the C
  library's `qsort` and `rand` are not glibc's — they are now; (6) `charset=latin1` in a graph made Graphviz convert
  the text a second time ("Ã©"); (7) Latin-1 and UTF-16 files were read as UTF-8 (� for every accent); (8) of
  several graphs in one text only the first was drawn and nothing said so; (9) Graphviz's assertions were compiled
  out (zig cc defines NDEBUG by itself): where the tool aborts, the module ran on with a null pointer — it stops at
  the check now and the tab names it; (10) after an error the old drawing stayed and looked current — Download SVG /
  PNG and Copy handed out the drawing of an earlier text; (11) the text output came from a second layout without a
  guard: twice the time, a late answer for an older text could replace the newer, errors were swallowed; (12) PNG:
  above 16,384 pixels (possible from 8,200 px of drawing) nothing was saved and nothing said; (13) JSON went through
  JSON.parse / JSON.stringify (numbers respelled; a text JSON.parse refuses left the old output standing); (14) Copy
  SVG with nothing drawn copied an empty text; (15) a newer text had to wait for the long layout of an older one;
  (16) an empty editor was "could not draw this graph"; (17) Graphviz's doubled "Warning: Warning:" and hundreds of
  repeated lines were shown as they came; (18) a control character in a label made the SVG unreadable for the
  browser — a broken picture, no message; (19) downloads were always "graph.*", whatever file was open; (20) a binary
  or huge file went into the editor as it was; (21) a graph with `layout=…` was drawn by another engine than the
  chooser showed, without a word; (22) megabytes of text output were put into the box whole.
  Found beside the tab: a failed output format left its job in Graphviz's list and the next format ended in exit(1)
  (glue; cleared now); native Graphviz 16.1.0 itself aborts on two of the hazard graphs (`splines=ortho` with a loop
  in circo / twopi; an HTML name beside a plain name with the same text in fdp) — recorded, the tool's to repair.

### Calculators › calc-core (19 Nov 2026)
- **calc** — Scientific Calculator (21 bugs; unit 0 → 243 of its own, e2e 76 → 140). Engine kept
  (`docs/WASM-AUDIT.md` tab 56: no tried-and-tested WebAssembly calculator exists). Reference: **mpmath at 50 digits**
  and Python's exact integers for 3,005 expressions — every function over a grid in degrees and radians, 1,500
  random expressions written with as few brackets as the grammar needs, 135 written cases — each checked for its
  value (12 digits) *and* for being displayed as the exact answer is displayed.
  What was wrong: (1) **sin 180° = 1.224646799e-16**, cos 90° = 6.1e-17, sec 90° = 1.6e16, and the same in radians at
  π; (2) **whole numbers beyond 12 digits came out wrong**: 2^40 = 1099511627780 (…776), 1234567² = …490 (…489);
  999999999999.9 was shown as 1000000000000; (3) **1 ÷ 3 = , × 3 = gave 0.999999999999** — going on from a result
  used its rounded text; (4) nCr(200, 2) and nPr(200, 2) were "Error" (∞ / ∞), nCr(5, 7) too; (5) **"1.2.3" was
  1.2**, "1e5.5" was 50000 and "2 3" was 6; (6) **"2x3" was 0** and "2y" was 0 — letters were unknowns worth 0;
  (7) Sin(30), PI and Ans typed with capitals were unknown names; (8) a result without a real value wiped the
  typed expression, went into the history as "Error" and made Ans useless; (9) ± after the keypad's − piled up
  brackets; (10) (−8)^(1/3) and root(−8, −3) were "Error", root(8, 0) was ∞; (11) deep nesting answered "Maximum
  call stack size exceeded"; (12) **1 ÷ 0 was ∞ and 5 ÷ (1 ÷ 0) was 0**, ln 0 was −∞, an overflow was the
  result "inf"; (13) 200 + (10%) was 220 and 200 + −10% was 199.9; (14) a digit typed on the keyboard after "="
  was appended to the result (the digit keys started anew); (15) Copy result copied the expression; (16) MR put
  back a rounded number; (17) (−0.5)! was "Error", Γ(170 … 171.6) was ∞, Γ(0) was ∞; (18) round(1.005, 2) was 1,
  log(125, 5) was 3.0000000000000004 inside floor / ceil; (19) "Unknown name in expression" did not say which,
  "1,000" was "Unexpected symbol after expression"; (20) "=" pressed twice replaced the exact result by its
  rounded text; (21) a history row with Ans was worked out again with the latest Ans.
  Beside it: the JSON Formatter's e2e suite still expected an older wording of one message (found by the complete
  run after the data-engines area: 4,976 of 4,977; corrected).
- **units** — Unit Converter (6 bugs; unit 0 → 93, e2e 31 → 56). No engine to replace (`docs/WASM-AUDIT.md` tab 57).
  Reference: **GNU Units 2.23** (`scripts/make-units-reference.py`): every ordered pair of units of every quantity
  for several values, 3,222 conversions, all equal to 13 digits. What was wrong: (1) **small results were rounded
  away**: 1 mm in miles showed "0.00000062", 1 byte in TiB and 1 mg in tonnes showed "0", and so did rows of the
  table; (2) **factors rounded to six digits**: 1 knot was 1.8519984 km/h (it is 1.852 by definition), the US
  gallon 3.78541 l (3.785411784) with its teaspoon, tablespoon, cup, fluid ounce and pint, the cubic foot, mmHg,
  the BTU (1055.06 for 1055.05585262), tola, bigha and both mpg — wrong from the sixth or seventh digit, and the
  old suite expected exactly those rounded results; (3) tsp, tbsp and cup were the US customary sizes without
  saying so (4.93 / 14.79 / 236.6 ml) — the kitchen sizes 5 / 15 / 250 ml are there now, both labelled; (4) a click
  on the result copied "1,609.344" with its thousands separator (text to a spreadsheet); (5) a temperature below
  absolute zero was converted without a word; (6) a fuel economy of 0 gave "—" without a reason. Added: quintal,
  cent, guntha, ground, UK pint and fluid ounce, cubic inch, torr, kgf/cm², and the quantity Angle.
- **dates** — Date Calculator (7 bugs; unit 0 → 22, e2e 40 → 58). Nothing to replace (`docs/WASM-AUDIT.md` tab 58).
  Reference: **Python's datetime and calendar** (`scripts/make-dates-reference.py`): 1,700 spans (days; weekdays
  counted one by one; years-months-days found by trying month after month), 4,191 additions of months, 594 mixed
  additions, 500 birthdays, over the years 1 to 9999. What was wrong: (1) **"today" was the date in UTC** — in India
  every date box started on yesterday's date until 05:30 in the morning (also in the Time Zone and Due Date tabs,
  which share the helper); (2) **the years 0 to 99 were read as 1900 to 1999** (Date.UTC does that): 31 Dec 99 →
  1 Jan 100 was not one day; (3) with "Count end date" the days grew by one but the years-months-days did not
  (1 – 31 January: 31 days, yet "0y 0m 30d"); (4) one and a half months, or any fraction, was added as nonsense
  without a word; (5) a result beyond the calendar was shown as "Invalid Date"; (6) "1 years 1 months 1 days" and
  "51 weeks 1 days"; (7) with the dates the other way round nothing said that "From" was the later one.
  Added: the two dates in words, "N days later / earlier", total months, the age the next birthday brings, and for
  29 February birthdays the day that is counted.
- **emi** — EMI Calculator (15 bugs; unit 0 → 76, e2e 10 → 61). Nothing to replace (`docs/WASM-AUDIT.md` tab 59).
  Reference: the definition of a reducing-balance loan — interest on what is owed, the rest repays — worked month by
  month in **mpmath at 420 digits** for 936 loans (₹50,000 to ₹10 lakh crore, 0 % to 1,000 %, 1 to 1,200 months) and
  cross-checked with **numpy-financial** (`scripts/make-finance-reference.py`); the tab's schedule is compared cell by
  cell. What was wrong: (1) with "Tenure in: Months" the box still said **years**; (2) a loan of 0 gave "Principal
  NaN% Interest NaN%"; (3) a negative loan had a negative EMI; (4) a negative rate gave "Principal 172.4% Interest
  -72.4%"; (5) a tenure of 0, or of less than half a month, gave three dashes and "NaN%" without a reason;
  (6) a negative tenure showed **"Invalid typed array length: -6"**; (7) 20.04 years was silently worked out as 240
  months — the number of instalments was nowhere; (8) beyond 100 years the schedule stopped at year 100 without a
  word; (9) **357,913,942 years was worked out as 8 months** (months × 12 wrapped round in the engine's 32-bit
  integer): an EMI of ₹3,22,543 beside a total of ₹1.38 × 10¹⁷; (10) a long tenure at a high rate gave dashes
  ((1 + r)^n overflows; the instalment there is simply loan × rate); (11) a rate of 10⁻¹³ % gave dashes
  ((1 + r)^n − 1 had no digits left — numpy-financial has the same fault); (12) **the opened schedule folded shut on
  every keystroke** (shared form helper: fixed for every calculator); (13) at 100 % over 100 years the schedule
  said the loan is never repaid (the month-by-month recurrence multiplies its rounding by 1 + r each month; now
  closed forms); (14) amounts with paise were written with one digit, "₹12.1" (shared `fmtINR`: every tab that shows
  rupees); (15) a loan of 10³⁰⁰ filled the screen with digits. Refusals now say why (loan above 0 and at most
  ₹10 lakh crore, rate 0 – 1,000 %, tenure 1 month – 100 years). Added: an "Instalments" row, a note when the
  tenure was not whole months, the months of a last part-year in the schedule.
- **gst** — GST Calculator (6 bugs; unit 0 → 38, e2e 10 → 34 — two of them are loops over 250 splits). Nothing to
  replace (`docs/WASM-AUDIT.md` tab 60). Reference: **Python's decimal** with ROUND_HALF_UP on the typed text of the
  amount, 1,126 amount × rate pairs × four modes; 8,000 random splits for what must always hold. The tab worked in
  binary fractions and printed each figure rounded on its own. What was wrong: (1) **CGST + SGST did not add up to
  the GST shown** whenever the tax was an odd number of paise: ₹100.50 at 5 % showed GST ₹5.03 beside CGST ₹2.51 and
  SGST ₹2.51 — on an invoice the two taxes are each rounded and the GST is their sum, ₹5.02; (2) the same when the
  amount includes the tax: ₹100 including 18 % showed GST ₹15.25 beside 7.63 + 7.63 — now the tax is found first
  (7.63 + 7.63 = 15.26) and the base is what is left (₹84.74), so base + GST is the amount typed, to the paisa;
  (3) **base + GST was a paisa off the total** for amounts with a third decimal (₹1,234.565 at 12 %: 1,234.57 +
  148.15 beside a total of 1,382.71); (4) an amount ending in half a paisa was rounded down when its double lies
  below it (₹1.005 → ₹1.00) — the engine's `paise()` now reads the amount as it is written; **the invoice engine
  shares it**: of the amounts x.xx5 up to ₹200, 1,147 of 20,000 had been rounded down; (5) only seven rates — 0.1 %,
  1.5 %, 6 % or 7.5 % (which the invoice tab has) could not be entered: "Other" with a box, up to three decimals;
  (6) 10¹⁸ rupees was worked out with digits a double does not have (limit ₹10 lakh crore, with the reason).
  A credit (negative amount) is the mirror image. Notes say when the amount or the rate was rounded.
- **sip** — SIP Calculator (10 bugs; unit 0 → 52, e2e 16 → 39 — two of them loops over 87 plans and 40 lump sums).
  Nothing to replace (`docs/WASM-AUDIT.md` tab 61). Reference: the instalments carried forward month by month in
  **mpmath** (1,430 plans: −50 % to 1,000 %, 1 to 1,200 months, step-ups to 100 %; 180 lump sums), cross-checked with
  **numpy-financial's fv**. What was wrong: (1) a period of 0, a negative one, or less than half a month gave ₹0 three
  times and "—×" without a reason; (2) 15.04 years was silently worked out as 180 months — the number of instalments
  was nowhere; (3) 300 years gave a maturity value of 23 digits, 5,000 years a screen full of them; (4) **3 × 10⁷
  years froze the page for 1.6 seconds** (the engine looped once per month; it now stops at 12,000 and the tab
  refuses beyond 100 years); (5) a negative amount had a negative maturity value; (6) a return of −1,300 % gave a
  maturity value of −₹769, a lump sum at −150 % three dashes; (7) a step-up of −150 % made the instalments change
  sign; (8) a lump sum for −5 years was worth ₹5,674; (9) "-0×" as the wealth multiple; (10) **Maturity − Invested
  was not the Gains shown** whenever the invested amount had paise (a step-up of 5 % or 12.5 %): 209 of the 1,430
  reference plans were a rupee off — the three figures are now the ones that add up. Refusals say why (amount above
  0, return above −100 % and at most 1,000 %, period 1 month – 100 years, step-up 0 – 1,000 %, result up to ₹10,000
  lakh crore). Added: "Instalments" row, a note for a period that is not whole months, "₹ a month" beside the
  amount; the step-up box is hidden for a lump sum.
- **fd** — FD / RD Calculator (11 bugs; unit 0 → 38 and the shared formatting `moneyfmt.test.mjs` 0 → 79; e2e
  11 → 38). Nothing to replace (`docs/WASM-AUDIT.md` tab 62). Reference: compound interest in **mpmath** for 1,100
  deposits and 1,000 recurring deposits (0 – 100 %, a quarter of a year to a century, five ways of compounding), the
  banks' own RD formula, and 76 effective yields in exact decimals. What was wrong: (1) an FD for −2 years was worth
  ₹87,041, one for no time showed its deposit without a word; (2) **an RD for −2 years showed "Interest earned
  ₹1,20,000 · Invested −₹1,20,000"**; (3) an RD of 0, or of under half a month, gave three zeros; (4) an RD of 1.04 or
  2.3 years was silently 12 or 28 instalments; (5) 5,000 years filled the screen with digits; (6) **an RD of 3 × 10⁷
  years froze the page for 1.8 seconds**; (7) a rate of −500 % gave ₹0 for an FD and dashes for an RD; (8) a negative
  deposit had a negative maturity value; (9) **the effective yield of 7 % half-yearly was shown as 7.122 %** — it is
  7.1225 % exactly, and the double nearest to it lies below: every yield and every amount is now rounded as it is
  written (`roundDec` in `fmtN` / `fmtINR`: 1.005 → 1.01), for all calculators; (10) (1 + r/n) raised to 1,200
  monthly periods kept 13 of 16 digits, and a lump sum at −99 % for a century as few: the engine now puts back what
  the division and the addition lost (`growth()`): 15 – 16 digits everywhere; (11) with paise in the deposit,
  Maturity − Invested was not the interest shown. Added: "Instalments" row and a note for the RD, "₹ a month".
  Found on the way and fixed before it shipped: reading 16-digit amounts with 15 digits (₹1,00,12,49,99,99,999.99
  became …50,00,00,000) — pinned in `moneyfmt.test.mjs`.
- **percent** — Percentage Calculator (9 bugs; unit 0 → 59, e2e 6 → 41 — one of them a loop over 150 answers).
  Nothing to replace (`docs/WASM-AUDIT.md` tab 63). Reference: **exact fractions** of the typed numbers (Python's
  `fractions`) for 841 pairs × the six questions; 4,878 of the 5,046 answers are the nearest double to the exact
  fraction, the rest within two units of the last digit. What was wrong: (1) **small answers were shown as 0** —
  "0.0001 % of 0.001", "1 is what % of 3,000,000,000" (0%), "10⁻⁹ is 50 % of what" — the answer was cut to six
  decimals; (2) **"% change from −50 to −25" was "+-50%"** (divided by A instead of |A|, and the sign was taken from
  B ≥ A): it is +50 %; (3) "-0" and "-0%"; (4) "+0%" for no change; (5) "33.3333333 % of 3" was 1; (6) a small
  difference of two decimals was wrong from the eighth digit ("% change from 99.9999999 to 100": 1.000000083 × 10⁻⁷
  instead of 1.000000001 × 10⁻⁷) — the numbers are now taken as decimals and the answer is one division of whole
  numbers; (7) a dash without a reason when B or A is 0; (8) a click copied "1,399.3" with its comma, and copied the
  dash when there was no answer; (9) 10²³ was written as 24 digits. Answers have ten digits like the Unit Converter
  (`fmtUnit`), a real minus sign, "+" only before an increase; the copy is plain digits.
- **words** — Number to Words (10 bugs; unit 0 → 144, e2e 18 → 62 — two of them loops over 123 and 94 numbers).
  Nothing to replace (`docs/WASM-AUDIT.md` tab 64). Reference: **num2words** (`en_IN` for lakh and crore, `en` for
  millions; `scripts/make-words-reference.py`) for 1,598 whole numbers up to 10¹⁹. What was wrong: (1) **"One Lakh
  One"** — British and Indian English join a last part below a hundred with "and" ("One Lakh and One", "One Thousand
  and Fifty", "One Crore and One"): the engine differed from num2words on 323 of the 1,598 numbers in lakh and crore
  and on 269 in millions; the invoice and the rent receipt, which use the same engine, said it the same way;
  (2) **"One Dollars"**, "One Cents" and "One Paise" (one paisa); (3) ₹0.05 was "Rupees Zero and Five Paise Only" —
  now "Five Paise Only"; (4) a plain number with more than two decimals was refused (3.14159); (5) a negative plain
  number was refused (now "Minus Twelve"); (6) **the "Digits" row lost the digits beyond 2⁵³** — 9,999,999,999,999,999,999
  was shown as 10,000,000,000,000,000,000; (7) ".5", "12.", "Rs. 500", "INR 500", "500/-" and "+500" were refused;
  (8) every refusal said "Enter a positive number with up to 2 decimals" whatever was wrong; (9) "Digits" showed
  12,34,567.5 beside "Fifty Paise"; (10) in the invoice and the rent receipt an amount ending in half a paisa could
  lose it (the shared `rupeesInWords` reads the amount as it is written). Refusals now say what is wrong (not a
  number, written with an exponent, three decimals, a minus sign on money, more than 19 digits).
- **timezone** — Time Zone Converter (6 bugs; unit 0 → 74, e2e 11 → 43 — one of them a loop over 130 readings).
  Nothing to replace (`docs/WASM-AUDIT.md` tab 65: the zone database is the browser's). Reference: **Python's
  zoneinfo** on tzdata 2026e (`scripts/make-tz-reference.py`): 2,288 offsets of 52 zones from 1850 to 2037 and 3,095
  wall-clock readings around every clock change of seven years — which exist once, twice, or not at all. The reading
  of wall-clock times was right (all 3,095 agree); what was wrong: (1) **an offset with seconds was written
  "UTC+05:53.46666666666664"** (Kolkata before 1906, every zone before standard time); (2) **the years 1 to 99 were
  worked out as 1901 to 1999** — wrong weekday, wrong offsets (Date.UTC again); (3) **a time could only be converted
  to thirty fixed cities** — there was no "To zone" among the 419 zones of the list; (4) the year was never shown,
  not even across New Year; (5) Samoa's skipped day (30 Dec 2011) was "read as 12:00 pm" without saying of which
  day; (6) fourteen zones were listed under names tzdata has replaced (America/Buenos_Aires, America/Godthab,
  Atlantic/Faeroe, Pacific/Truk, Africa/Asmera …). Added: the answer in large type (a click copies it), the
  difference between the two zones in words ("New York is 10 hours 30 minutes behind Kolkata"). Dates are taken from
  2 January 0001 to 30 December 9999 (a day inside the calendar in every zone). Known and reported by the suite: the
  browser's database can be older than the reference (Morocco's 2026 dates in this Chromium).
- **bmi** — BMI Calculator (6 bugs; unit `health.test.mjs` 0 → 47 for the three health tabs, e2e 10 → 33).
  Nothing to replace (`docs/WASM-AUDIT.md` tabs 66 – 68). Reference: exact fractions of the typed numbers, the one
  decimal that is shown by decimal rounding, the classes by both sets of cut-offs — 1,141 people — and the healthy
  range of 43 heights found by trying every tenth of a kilogram or pound. What was wrong: (1) a height of 0 gave
  **"BMI — · Obese"**; (2) nothing was checked: a negative weight was "Underweight", 1.7 typed as centimetres an
  obese BMI of 235,294; (3) **the "healthy weight range" ended on a weight the tab itself called overweight** — at
  170 cm it said 53.5 – 66.5 kg, and 66.5 kg is BMI 23.0, overweight by the Indian cut-off (and 53.4 kg, which is
  Normal, was left out): the range is now exactly the weights classed Normal; (4) **Imperial asked for the height
  in inches alone and kept the metric numbers in the boxes** (170 in, 68 lb → BMI 1.7): now feet and inches and
  pounds, in boxes of their own; (5) in Imperial the healthy range was still in kilograms; (6) 30.0 was written
  "30". Added: "Your weight is 1.7 kg above it / within that range".
- **calories** — Calorie Calculator (2 bugs; e2e 9 → 24). Reference: the Mifflin–St Jeor equation in exact decimals
  for 588 people. What was wrong: (1) nothing was checked — a weight of 0, a negative weight or an age of 0 gave a
  daily need all the same; (2) **loss targets far below what is safe were offered as plans** (a small woman of 60:
  "Weight loss: 716 kcal"): targets under 1,200 kcal (women) / 1,500 kcal (men) are marked "too low" and a note says
  why. Added: a +0.5 kg a week row. The formula is for adults: ages 15 – 110.
- **duedate** — Pregnancy Due Date (5 bugs; e2e 14 → 29). Reference: Python's datetime for 1,255 pregnancies (due
  date, conception, trimester ends, days completed, days to go). What was wrong: (1) **the example started from the
  date in UTC** — a day early in India until 05:30; (2) six weeks past the due date, or with a period still to come,
  "Today" was a dash without a word; (3) a cycle of 28.5 days gave "9 weeks 6.5 days"; (4) in the first days of a
  long cycle the count was negative and shown as a dash; (5) a period in the year 9999 gave "Invalid Date". Added:
  "To go: 210 days (30 weeks 0 days)", "Due today", "7 days past the due date".
- **tip** — Tip & Bill Splitter (4 bugs; unit `smallcalc.test.mjs` 0 → 53 for the three tabs, e2e 9 → 19).
  Nothing to replace (`docs/WASM-AUDIT.md` tabs 69 – 71). Reference: decimal arithmetic in whole paise for 2,112
  bills. What was wrong: (1) **the share shown did not cover the bill**: ₹1,150 among three was "₹383.33 each" beside
  "Collected ₹1,150" — three times ₹383.33 is a paisa short; every share is now rounded up (to the paisa, the rupee
  or ₹10), "Collected" is share × people, and "Left over" says what that leaves; (2) 0 people was quietly one
  person; (3) two and a half people were accepted; (4) a negative bill or tip gave negative shares.
- **fuel** — Fuel Cost (5 bugs; e2e 7 → 22). Reference: exact fractions for 245 trips. What was wrong: (1) a mileage
  of 0 gave "Fuel cost —" and "— litres", a negative one a negative cost; (2) 0 people was quietly one, 2.5 people
  accepted; (3) **"1 litres"**; (4) small amounts were "0 litres" (half a kilometre on a scooter: 0.008 litres);
  (5) the total distance was rounded to whole kilometres (12.7 km → "13 km").
- **gpa** — GPA Calculator (4 bugs; e2e 8 → 20). Reference: exact fractions for 400 grade sheets, with the two
  decimals shown rounded half up. What was wrong: (1) **a grade point above the scale was counted** — an 11 on the
  10-point scale, and every 9 or 8 after switching to the 4-point scale ("GPA 8.89" on a 4-point scale);
  (2) negative credits were subtracted; (3) a row with one box empty was skipped without a word; (4) with credits
  adding up to 0 the result was a dash without a reason. Rows that cannot be counted are named and left out; the
  total credits are shown on both scales.
- **base** — Number Base Converter (6 bugs; unit `numerals.test.mjs` 0 → 109 for this tab and the next, e2e
  13 → 37). Nothing to replace (`docs/WASM-AUDIT.md` tabs 72 – 73). Reference: **Python's int()** and **numpy's
  base_repr** for 464 numbers from one bit to 6,000 bits typed in bases 2 – 36. What was wrong: (1) **a prefix was
  taken off in every base**: in hexadecimal "0b1" — the number B1, 177 — was read as binary 1; in base 36 "0x1f"
  (42,819) was 51; (2) a wrong digit only turned the box red: no reason, and **the other boxes went on showing the
  number of before**; (3) an emptied box was marked wrong, the others kept their number; (4) **the custom base was
  bent without a word** (40 was taken as 36, 1 as 2, while the box said 40); (5) "+5", a typographic minus and
  "0O17" were refused; (6) long numbers froze the page — 60,000 digits took 4.4 s per conversion, six conversions a
  keystroke: digits now go in and out in chunks (10⁹, 16⁷ …: 150 ms for the same number) and a box takes at most
  10,000 digits. Every refusal names the digit and the digits of the base.
- **roman** — Roman Numerals (4 bugs; e2e 8 → 26). Reference: the **roman** library for every number from 1 to 3,999
  both ways and for 3,000 strings of Roman letters (what is a numeral in standard form). What was wrong:
  (1) **IIII — every clock face — was "Not a valid Roman numeral"**, as were MDCCCCX and the other additive forms
  carved on buildings: they are read now, with the standard form named; (2) "1,994", 0, −5 and 3.5 all got "Not a
  valid Roman numeral"; (3) Ⅻ and ⅳ (the Unicode numerals) and "MM XXVI" with a space were refused; (4) one message
  for every mistake. Added: the numeral taken apart ("M (1000) + CM (900) + XC (90) + IV (4)").

**Complete suites after calc-core (19 Nov 2026):** `npm test` 19,492 / 19,492 in 60 suites; `node tests/e2e.mjs`
5,401 / 5,401 in 188 suites (749 s; six suites — graphviz, lazy, one copy-button test, a 60 s wait, a photo test,
video AV1 — timed out under the load of the parallel run and passed when run alone).

### Calculators › calc2-math (19 Nov 2026)
Reference for the five finance tabs: **mpmath at 60 digits** (`scripts/make-finance2-reference.py` →
`tests/fixtures/finance2/reference.json`); what each refuses is `src/lib/finance.ts`; unit
`tests/unit/finance2.test.mjs` (66).
- **prepay** — Loan Prepayment (9 bugs; e2e 11 → 21). "Prepay after 0 months" was quietly taken as 1, so prepaying
  now could not be worked out; a month at or past the loan's end, a month with a fraction or a negative one gave
  "Interest saved ₹0" without a word (the prepayment simply never happened); a tenure of 0 showed dashes and
  negative amounts were worked with; a tenure beyond 100 years stopped at 1,200 months with money still owed; a
  prepayment larger than what was owed was not capped in what the tab reported and "Same tenure" then showed
  "New EMI ₹0"; the loop called a loan closed at 50 paise owed; a loan without interest showed rounding noise as
  its interest; "Interest saved" could differ by a rupee from the two interests shown beside it. Now: the engine
  (`m_prepay`) prepays before the instalment that follows, caps a prepayment at the balance and says so, reports
  what was prepaid in all (seven prepayments of ₹2 lakh = ₹14 lakh) and whether a prepayment closed the loan; the
  tab shows "3 years 4 months earlier", figures that add up, and a reason for everything it refuses.
- **ppf** — PPF Calculator (5 bugs; e2e 7 → 17). 15.6 years gave the balance of 16 years against the deposits of
  15.6; −5 years showed "Interest earned ₹7,50,000"; a thousand million years ran the engine's loop that long;
  deposits under ₹500 (and negative ones) were accepted although the label names the limits; a negative rate was
  worked with. Now whole years 1 – 50, ₹500 – ₹1,50,000, and a note when the years are not a maturity (15, then
  blocks of 5).
- **epf** — EPF Calculator (6 bugs; e2e 9 → 17). **The interest was compounded monthly**, which the EPFO does not
  do: it works out interest on each month's opening balance and credits it once a year — the default example showed
  about ₹2.7 crore, it is ₹2,56,34,372. Retiring at or before the present age showed a corpus of ₹0; an age of 30.5
  showed "27.5 years" over a corpus for 27; a huge retirement age ran the loop that long; negative pay, balance,
  raise and rate were worked with; "Interest earned" did not always add up with the figures beside it. Now the
  rows name the member's 12 %, the employer's share into EPF and the share that goes to the pension scheme (EPS,
  not in the corpus), and they add up as shown.
- **nps** — NPS Calculator (7 bugs; e2e 9 → 19). An annuity share below 40 % was quietly worked as 40 % while the
  box still said 20; and the rule itself is out of date — since PFRDA's exit rules of December 2025 a
  non-government subscriber must put only 20 % into an annuity (government subscribers 40 %): new choice
  "Subscriber", the least share is checked and named. An age of 60 or more showed a corpus of ₹0, an age with a
  fraction was cut off without a word, a share above 100 % gave a negative lump sum, negative numbers were worked
  with, lump sum + annuity could miss the corpus by a rupee, and an absurd age made the month count overflow. A
  corpus of up to ₹8 lakh gets the note that it may be taken out in full.
- **inflation** — Inflation Calculator (6 bugs; e2e 7 → 17). At 0 % "Years for prices to double" showed a dash;
  deflation showed "Purchasing power lost −49.8%" and doubling in "−34.3" years (now "gained" and "years for prices
  to halve"); −100 % and below showed ₹0, "—" or NaN; 0, negative and absurd numbers of years were worked with
  (5,000 years: a screen of digits); a negative amount was accepted; results beyond what can be shown were shown.
  The power is the engine's `growth()` now (the tab is mathcore's like the others).
- **sleep** — Sleep Cycle (4 bugs; e2e 7 → 22). A negative "time to fall asleep" moved the bedtime the other way,
  15.5 minutes showed 9:14 for 9:14½, 1,00,000 minutes went round the clock 69 times, and an emptied time box
  worked with the time at which the tab had been opened. Now whole minutes 0 – 180, "Choose a time.", every row
  says the day it falls on ("9:15 PM (the day before)"), and a third choice **"Go to bed now"** follows the clock
  minute by minute (stopped when the tab is left). Reference: Python's datetime for 400 nights.
- **bodyfat** — Body Fat (7 bugs; e2e 7 → 22). A slim tall man (waist 62, neck 42) was told "waist must be larger
  than neck" — the formula had gone below zero; a waist of 9 m showed "Body fat 154.3%" and a lean mass of
  −40.8 kg; a negative weight gave negative masses; a woman without a hip measurement and a height of 0 were both
  blamed on the waist; the class went by the unrounded figure ("18.0 %" beside "Fit"); the hip box was shown to men
  as "Hip (women)" and ignored. Now measurements are checked one by one, a result that no body has (≤ 0 %, ≥ 75 %)
  is refused with the figure, the class goes by the number shown, "Below essential fat" has a note, fat + lean =
  the weight, the hip box appears for women only, the chart used is shown. Reference: the Hodgdon–Beckett equations
  in mpmath for 700 bodies.
- **idealweight** — Ideal Weight (3 bugs; e2e 9 → 18). Below 5 feet the four formulas silently gave the weights of
  152.4 cm (a man of 140 cm: "Devine 50 kg", a BMI of 25.5); a height of 0 showed "0 – 0 kg", −170 cm the range of
  170 cm, ten metres "Devine 817.5 kg"; and the healthy range disagreed with the BMI tab (53.5 – 66.5 kg here,
  53.4 – 66.3 kg there — at 66.5 kg the BMI tab says "23.0, Overweight"). Now 100 – 250 cm, no formula below 5 feet
  (said in a note; the engine returns NaN there), one routine (`healthyRange`) for both tabs, the WHO range beside
  the Asian one, and feet + inches with pounds. Reference: exact fractions for 384 heights.
- **coords** — Coordinates Converter (13 bugs; e2e 17 → 34). **Reading:** a real minus sign (−12.5, as the tab's
  own hint wrote it) was ignored: 12.5 N; the S in "28.6 degrees" or "50 sec" made a southern latitude; a pair pasted
  into one box ("28.6139, 77.2090", as map apps copy it) was read as degrees and minutes: 29.900717; a decimal
  comma was "out of range"; 75 minutes and 80 seconds were accepted; ".5" was 5 and "1e1" was 1° 1′; E was accepted
  on a latitude and a minus sign together with S; "28.5 30" (decimal degrees, then minutes) was accepted.
  **Writing:** 28.9999999° came out as "28° 59′ 60.00″". **The answer:** a second point with one box empty was
  passed over in silence; the same place twice had the bearing "0°"; and the distance was the sphere's — up to
  0.5 % off (Delhi → Mumbai 3.6 km, opposite points 11 km) while shown to ten metres. Now: `src/lib/coords.ts`
  reads every usual writing and refuses the rest with the reason; a pair in a latitude box fills both boxes; the
  distance, both bearings (with compass points) and the half-way point are the **geodesic on WGS-84** by Karney's
  method (`geo.wasm`, `docs/WASM-AUDIT.md` entry 82), the sphere's figure beside it; notes for the same place and
  for (nearly) opposite points. Reference: Karney's Python library for 437 pairs, 352 of them confirmed with
  Vincenty's formula in mpmath; 628 written and 400 typed coordinates by exact fractions.
- **graph** — Graphing Calculator (11 bugs; unit 0 → 60, e2e 22 → 52). **The page froze for good** after panning
  away from the origin and zooming in about 88 times (hold Enter on the button): the grid was drawn by adding a
  step that had become smaller than the gap between two doubles, so the loop never arrived — zoom is now limited
  to what doubles can carry (10⁻¹² … 10¹² px per unit, less far from the origin) and grid lines are counted, not
  added up. **y = 1000x was not drawn at all** and **floor(x) had vertical connectors**: the page judged a break by
  the size of the step between two samples; the engine's new `m_expr_plot` halves the stretch between two distant
  samples until it knows — a jump or a pole keeps its distance, a steep unbroken curve loses it. A function that
  could not be read got a red border and no reason (now the engine's message under the box); "x = 2" drew the
  line y = x − 2 (now the vertical line), "x + y" drew with y = 0, "f(x) = …" was refused; the wheel and a pinch
  zoomed about the middle of the picture instead of the cursor or the fingers; the readout said "f1(x) = Error"
  where a function has no value; "Add function" stayed live at six and did nothing; the PNG's object URL was never
  released. Also: grid labels with the digits their step needs, arrow keys / + / − / 0 on the focused graph, two
  samples a pixel, the functions beside the graph on wide screens (typing one scrolled the picture under the
  sticky tab rows), a redraw when the system theme changes.
- **equation** — Equation Solver (14 bugs; unit 0 → 62, e2e 30 → 54). **Repeated roots came out as different
  numbers:** (x − 1.1)², typed 1, −2.2, 1.21, showed 1.1000000149 and 1.0999999851; (x − 0.1)³ showed 0.100001201554,
  0.0999993992228, 0.0999993992228; (x − 1)²(x − 10⁶) showed 1 ± 0.00278966872477i; x³ + 10⁸x² + x + 1 showed three
  real roots where there is a complex pair. Coefficients of 10²⁰⁰ gave "−0.5 + Errori", x² + 10¹⁶⁰x + 1 gave 0 and
  "Error". **Simultaneous equations:** an ordinary system in units of 10⁻²⁰ and two nearly equal equations were
  called unsolvable (an absolute test on the pivot); contradicting equations and dependent ones got the same "No
  unique solution"; changing the number of unknowns threw away what had been typed. **Any equation:** x = x and
  2 = 2 listed "50 solutions" (−100, −99.99, −99.98 …); x + y = 2 was solved with y = 0; more than twenty roots
  were cut off without a word, and a range of millions was searched in steps of hundreds without saying so.
  Complex numbers were written "− 2i" and "1i". Nothing was solved until Solve was pressed, and Enter did nothing.
  Now: quadratics, cubics and linear systems are read as the decimals they are and classified with exact
  fractions (`src/lib/exact.ts` on BigInt, `src/lib/equations.ts`): the kind of the answer is stated ("One real
  root, twice"), every root is the nearest double of the true value (the cubic's by Newton's step on the exact
  polynomial from the engine's estimate), fractions stand beside their decimals (x = 0.333333333333 = 1/3), "no
  solution" is told from "infinitely many" with the rank; the engine's quadratic and cubic are Kahan's (scaled, no
  cube roots of differences); identities, missing x, other letters, two = signs, fifty roots and coarse steps each
  get their sentence; radians / degrees; live answers, Enter, the grid keeps what was typed.
- **stats** — Statistics (12 bugs; unit 0 → 27, e2e 14 → 27). The sum of 10¹⁶, 1, −10¹⁶ was 0 (and the mean 0):
  sums are exact now (`fsum` in mathcore); the skewness of numbers with a large offset (10⁹ + a few) was right to
  seven digits only — the rounding of the mean is taken out of the squares and the cubes; data of 10³⁰⁰ gave no
  skewness and data of 10⁻³⁰⁰ a deviation of 0 (deviations are scaled by a power of two). "−3" with a real minus
  sign, and anything else that is not a number, was left out without a word (now read, or named: "Left out — not
  numbers: abc, 12x"); with a 0 among the numbers the geometric and harmonic mean showed "—" (they are 0), and no
  "—" had a reason; evenly spread decimals showed a skewness of 5 × 10⁻¹⁶. Regression: points above each other
  gave "y = Errorx + Error", a level line a correlation of "Error"; a line with three numbers was taken as a pair
  and a line with one passed over, both silently. An empty box left an empty page; the sorted list grew without
  limit. The tab now says how its quartiles are worked out.
- **matrix** — Matrix Calculator (8 bugs; unit 0 → 54, e2e 20 → 35). The result wrote every number under 10⁻¹² as
  0 (a matrix of 10⁻¹³s came back as zeros); a matrix with 10⁻¹⁵ on its diagonal was "singular" with rank 0 (fixed
  limits of 10⁻¹⁴ and 10⁻¹⁰ in the engine); a letter in a cell, an empty box and a number with a real minus sign
  all got "Each row needs the same number of values"; a power of 2.5 was quietly cut to 2; "1 2; 3 4" was one row
  of four, and brackets were refused; "Same size needed." did not say which sizes. Now the cells are read as the
  decimals or **fractions** (3/4) they are and the arithmetic is exact (`src/lib/matrix.ts`): a determinant of 0 is
  0, the rank is certain, the inverse can be shown in fractions (Decimals / Fractions switch), the 90th power of
  [[1, 1], [1, 0]] has every digit; matrices beyond 400 cells go to the engine in double precision, and the tab says
  so; every refusal names the matrix, the row and the shapes.
- **fraction** — Fraction Calculator (6 bugs; unit 0 → 34, e2e 14 → 26). (1/2)¹⁰⁰ was reported as "Division by
  zero" (an overflowed product had come out as 0); numbers stopped at 64 bits ("9223372036854775807 + 1: Numbers too
  large") — the engine now counts in 128 bits (38 digits), and what goes wrong first is what is reported; ½ ¼ ¾, a
  power of ten (1e3) and a number starting with a point were "Could not read the expression", which was also all
  an empty box and an open bracket got — now a hint, "A bracket is not closed", and the part that could not be
  read is quoted; the decimal was a rounded 2.8333333333333 — now exact, with the repeating digits in brackets
  (2.8(3), 1/7 = 0.(142857)). Also the ratio colon and the fraction slash, a real minus sign in the answers, and a
  note on what binds to what.
- **primes** — Prime / LCM / GCD (5 bugs; unit 0 → 8, e2e 23 → 28). Negative numbers, 0, decimals and words were
  left out without a word (and with nothing else typed the page stayed empty); "0x10" was read as 16; one number
  beyond 64 bits blanked the whole answer; of more than twenty numbers the rest was dropped silently. Now what is
  left out is named, the next prime is shown after a prime too, and GCD / LCM can be copied. The engine itself
  agrees with SymPy on 420 hard numbers — products of two primes near 2³², Carmichael numbers, strong
  pseudoprimes, the last primes below 2⁶⁴.
- **periodic** — Periodic Table (5 bugs; unit 0 → 41, e2e 22 → 46). Typing a symbol showed another element: "s"
  gave sodium, "b" beryllium, "i" iron (the first name that began with the letter won over the symbol); "aluminum",
  "cesium" and "sulphur" found nothing; a search without a match just dimmed the table; nothing marked which cell
  the card below belonged to; the electron configurations of elements 104 – 108 — never measured — were not marked
  "(predicted)" like those of 109 – 118. Now: symbol first, other spellings and Latin names (wolfram, aurum), a
  category can be typed or picked in the legend ("noble gas"), the shown element is outlined, arrow keys walk the
  table, the two gaps of group 3 say 57–71 and 89–103, a mass in brackets is explained, the block is shown, and on
  phones cells and legend entries are 44 px. The data itself agrees with the `mendeleev` package but for IUPAC's
  spelling of aluminium and caesium, five longest-lived isotopes found since, and two predicted configurations.

**Complete suites after calc2-math (19 Nov 2026):** `npm test` 20,085 / 20,085 in 70 suites; `node tests/e2e.mjs`
5,611 / 5,613 in 188 suites (797 s). The two failures, both fixed, and a third find:
- **The start page had grown to 181 KB** (budget of `lazy.e2e.mjs`: 180 KB) — the search keywords written for the
  tabs of this hunt travel in the entry script, which every visit downloads whether it searches or not. Not answered
  by raising the budget: the keywords of all 176 tabs moved to `src/keywords.ts`, a chunk of its own (22 KB) that
  `loadKeywords()` fetches together with the search engine when the search box is first used. Start page: 8 files,
  161 KB. `tests/unit/registry.test.mjs` holds the two lists to each other (every tab has keywords, no line without a
  tab); search results are unchanged (1,900 checks of the registry and search suites).
- `tests/e2e/math.e2e.mjs` (the older smoke test of the Math tabs) still expected the roots of x² − 3x + 2 as "2, 1";
  the Equation Solver lists real roots ascending since tab 84 → "1, 2". The test was stale, not the tab.
- **A bug of the app shell, found through a test that timed out now and then** (`shell.e2e.mjs`, three of nine runs
  right after the change above, at the step that types "qqzzxxqq" into the search box): when the search box loses
  the focus, a timer hides the result list 120 ms later — **also when the reader is back in the box by then and has
  typed a new word**. The box then held text, the results were worked out, and nothing was shown until the next
  keystroke (Enter on a result, then "/" and a word; or a click elsewhere and straight back). The timer is now
  cancelled when the box gets the focus and does nothing while the box has it. Three checks in the shell suite
  (both ways of leaving the box; the list still closes when the box is really left) — they fail on the build before
  the fix. In the same suite the three stars at its start were clicked right after `goto`; a change of the hash is
  taken up a moment later, so the suite now waits for the new tab's title first (a slip of the test).

### Text (19 Nov 2026 –)
- **`wordcount` (tab 90, 17 bugs; new engine `textkit.wasm`; unit `tests/unit/wordcount.test.mjs` 125, e2e 36 —
  before: 12 e2e checks and 4 unit lines).** The counting stood on the browser's own segmenter, and the browsers do
  not agree (`docs/WASM-AUDIT.md`, tab 90). Found by probing the built page in Chromium:
  1. **Words in Chrome:** "U.S.A." was 3 words, "e.g." 2, "p.m." 2, "example.com" 2 — Chromium's word rules never
     join letters over a full stop (Safari and Firefox do: other counts for the same text).
  2. A web address was 6 words, an e-mail address 5.
  3. A date (10/11/2026) was 3 words, a time (9:30) 2, a fraction 2.
  4. A compound written with the non-breaking hyphen (well‑known) was 2 words.
  5. **Sentences:** "Dr. Smith went to Washington." was two, "Mr. Rao met Mrs. Iyer." three, "It costs Rs. 500."
     two, "A. P. J. Abdul Kalam" four.
  6. A row of asterisks or dashes was a sentence; `"Why now?" he asked.` was two.
  7. **Paragraphs:** three paragraphs separated by single line breaks (text copied from a word processor) were
     "1 paragraph"; a separator row (***) was a paragraph.
  8. **Lines:** a text that ends with a line break had one line too many.
  9. Average word length counted code points: Hindi words came out about twice as long as they are.
  10. **Every keystroke** segmented the whole text four times on the main thread: 0.8 s a key at 1.2 MB, 4 s at 6 MB
      — the tab stood still while one typed in a long text. Now 0.1 s for 1.2 MB, and a text above 200,000
      characters is counted when the typing pauses (a keystroke costs under a millisecond).
  11. **Keywords:** "very", "it's", "don't" and other function words were listed; India’s (curly) and India's
      (straight) were two words, and neither was "india"; "3.5" was a keyword; a text in which no word repeats
      listed its first ten words as "top".
  12. Reading time of a long text in minutes only ("420 min"): now "7 hr 0 min".
  13. The four tiles had a pointer cursor and did nothing: a click copies the number now (plain digits).
  14. The tab fetched an engine (textcore.wasm) when it opened with an empty box; nothing is fetched now before
      there is a text.
  15. **In all twelve engine wrappers** (`src/wasm/*.ts`): a download that failed was remembered — the tab stayed
      without its engine until it was left and opened again. One helper now (`lazyEngine` in `src/lifecycle.ts`): a
      failed load is tried again by the next call. Found by the new e2e check that cuts the download.
  16. On phones the heading of a folded section (`<summary>`, here "How these are counted", also the EMI
      schedule and others) was 36 px tall: 44 px now.
  17. Chinese and Japanese: the count depended on the browser's dictionary (6 "words" for 12 characters in one
      browser, other figures elsewhere); every character counts now, as in Microsoft Word, and the tab says so.
  **The rule now, said in the tab:** a word is what stands between two spaces and holds a letter or a digit — the
  count of Word and `wc -w`, which a word limit is checked against — except that a dash or an ellipsis between two
  words separates them. References: `tests/fixtures/wordcount/` (wc / Word, Python's `regex`, pySBD, Snowball's stop
  words — `python3 scripts/make-wordcount-reference.py`), ICU in the unit suite.
- **`case` (tab 91, 14 bugs; the conversions moved into textkit.wasm; unit `tests/unit/caseconv.test.mjs` 79, e2e 43
  — before: 9 e2e checks and 5 unit lines).**
  1. Title Case wrote "Don’T" for "don’t" (a typographic apostrophe split the word).
  2. Title Case took the writer's capitals away: "the NASA iPhone app" → "The Nasa Iphone App".
  3. Title Case knew one first and one last word for the whole text: of a list of titles only the first began with
     its capital ("of Mice and Men"), and a small word after ? or ! stayed small.
  4. Title Case wrote "Example.Com" for an address.
  5. Title Case searched its list of words once for every word: 7 s a keystroke at 80,000 words (measured), four
     times that at twice the length. One pass now (100,000 words in under 0.1 s).
  6. Sentence case gave only the first line its capital; a new paragraph began small.
  7. Sentence case: no capital after an opening quotation mark or bracket (`he said. "then we left."`).
  8. Sentence case wrote "obéI" for the French "obéi": its test for the lone word "i" knew ASCII letters only.
  9. Code cases took an apostrophe for a divider: "don't stop" → `don_t_stop`.
  10. Code cases cut words at every combining mark and dropped it: Hindi "नमस्ते दुनिया" → `नमस_त_द_निया`, an accent
      written as a mark was lost.
  11. Code cases joined all lines into one name: a list of column names came out as one long word.
  12. Upper and lower case followed the browser's language: on a Turkish browser "TITLE" became "tıtle" and "fish"
      "FİSH" (and camelCase did, while snake_case did not).
  13. A result of several lines was shown as one line (it was copied right).
  14. All twelve copy buttons had the same name ("Copy"): a screen reader could not tell them apart.
  Added: **Capitalized Case** (Word's "Capitalize Each Word" — the tab's keywords promised "capitalize"); a tooltip
  per row; long results shown up to 20,000 characters and copied whole; texts above 200,000 characters converted
  when the typing pauses; Mc / O' / d' names in Title Case.
- **`lines` (tab 92, 10 bugs; `src/lib/linetools.ts`; unit `tests/unit/linetools.test.mjs` 80, e2e 36 — before:
  14 e2e checks).**
  1. A list that ends with a line break had a line too many: sorted, an empty line stood on top; numbered, an empty
     line got the last number.
  2. An empty box was "1 lines in → 0 lines out".
  3. "1 lines".
  4. Duplicates: é typed as one character and as e + accent were two lines.
  5. Duplicates "ignoring case": STRASSE stayed beside Straße (only `toLowerCase` was compared).
  6. "By length" counted UTF-16 units: two emoji with a skin tone were 8 long, नमस्ते 6. Characters now, as the Word
     Counter counts them (textkit.wasm).
  7. Numbers could only be sorted as a dictionary sorts them: −3 before −20, 1.5 before 1.25. New choice **0 → 9**:
     by the number a line begins with (signs, decimals, exponents, 1,20,000, ₹ 500); lines without one last.
  8. Shuffle shuffled anew at every change of any option: a prefix typed letter by letter made the list jump at each
     key. The order now stays until the lines change or "Shuffle again" is pressed.
  9. The tab fetched crypto.wasm when it opened, for a shuffle that had not been asked for. No engine at open now.
  10. A → Z left lines that differ only in capitals or accents (a / A, resume / résumé) in the order they came in, so
      the same lines could sort two ways; the order is fixed now (small before capital, plain before accented).
  Also: the line under the result says what was removed ("1 empty line and 1 duplicate removed"); a list above
  200,000 characters is worked on when the typing pauses. Reference: the GNU tools on 400 lists
  (`scripts/make-lines-reference.py`): all agree.
- **`replace` (tab 93, 9 bugs; `src/lib/findreplace.ts`; unit `tests/unit/findreplace.test.mjs` 61, e2e 28 —
  before: 12 e2e checks).**
  1. The search ran on the page at every key: a pattern such as `(a+)+$` on forty letters **froze the tab**. It runs
     in the regex worker now and is ended after 5 seconds with the reason; the page stays alive meanwhile.
  2. "Whole words" knew ASCII letters only: with it switched on **no Hindi word was ever found** (nor a Russian or
     Greek one).
  3. … and "café" was replaced inside "cafés": after an accented letter the engine's `\b` sees a word end.
     Words are now bounded by Unicode letters, digits, marks and the underscore.
  4. `^` and `$` matched only at the start and the end of the whole text; at every line now, as in an editor
     ("> " in front of each line).
  5. There was no way to replace with a line break or a tab: `\n` in "Replace with" was a backslash and an n. With a
     regular expression `\n`, `\t`, `\r`, `\\` are read now (plain mode stays literal).
  6. `$0` for the whole match was written out as "$0" (only `$&` worked).
  7. A pattern with escapes that JavaScript's Unicode mode refuses (`\-`, `\#`, a lone `{`) — common in patterns
     pasted from elsewhere — was turned away ("Invalid escape"); it is run in the older mode now, with a note.
  8. After a pattern that is not valid the result box kept the replacement of the pattern before it.
  9. The refusal was the engine's raw line ("Invalid regular expression: /(/giu: Unterminated group"); a sentence
     now.
  Also: "No match — nothing was replaced."; a fold-out that says what `$1`, `$&`, `\n`, `^` mean here. Reference:
  Python's `re.subn` on 226 searches (`scripts/make-replace-reference.py`): all agree.
- **`diff` (tab 94, 9 bugs; engine replaced: the `similar` crate in textkit-diff.wasm; unit
  `tests/unit/textdiff.test.mjs` 51, e2e 30 — before: 16 e2e checks and the 40 unit checks of the old routine).**
  1. **"Texts are too different to diff"** for two texts of 8,000 lines that differed in two lines (one near each
     end): the old routine reserved memory by the size of the texts, not by how much they differ.
  2. … and 3,000 such lines took 528 MB of memory. Now: 100,000 lines in 0.2 s and 18 MB.
  3. A last line counted as changed when only one of the texts had a line break after it (the sample itself would
     show "date" removed and added with any engine that compares lines with their ends).
  4. No line numbers: in a long text there was no telling where a change was.
  5. A changed line was shown as a removed and an added line with nothing to say what had changed in it; the
     changed words are marked now.
  6. Every unchanged line was drawn: two long texts with one change were thousands of rows to scroll through.
     Unchanged runs are folded ("⋯ 7,982 unchanged lines — show") with three lines kept beside each change.
  7. Words: "mat." and "mat" were two different words (punctuation was part of the word).
  8. Characters: an emoji with a skin tone or a letter with its vowel sign was cut into halves, and half an emoji
     was drawn as "changed".
  9. Comparing and redrawing ran at every key also for long texts (70 ms a key at 8,000 lines); from 20,000
     characters on it waits for a pause in the typing.
  Added: **Copy as patch / Download .diff** — a unified diff that GNU `patch` applies (the Patch tab reads it too);
  "The texts differ only in the line break at the end"; a note when the time limit (2 s) ended the search for the
  shortest diff.

- **`fancy` (tab 95, 10 bugs; the three styles that work character by character now take their characters from
  textkit.wasm; unit `tests/unit/fancy.test.mjs` 81, e2e 51 — before: 12 e2e checks and 2 unit checks).**
  1. **Upside down scrambled emoji and Hindi:** the text was reversed code point by code point, so 🇮🇳 came out as
     🇳🇮 (another country's flag), a thumbs-up lost its skin tone, and Hindi vowel signs landed on other letters.
  2. Upside down left digits as they were: "69" came out as "96" (6 and 9 must change into each other), 2, 3, 4,
     5 and 7 stayed upright.
  3. … and brackets: "(hi)" came out as ")ᴉɥ(" — every pair opened where it should close.
  4. **Strikethrough and Underline broke emoji:** a mark was put after every code point — between a hand and its
     skin tone, between the members of a family, after every Hindi vowel sign (six marks on नमस्ते's three
     characters).
  5. **"Styles — tap to copy" and a tap did nothing:** only the small button at the end of a row copied.
  6. All eighteen copy buttons had the same name, "Copy" (a screen reader read "Copy" eighteen times).
  7. Circled left digits plain ("Ⓡⓞⓞⓜ 12"); Unicode has ⓪ ① … ⑨.
  8. An accented letter stayed plain in the middle of styled ones ("𝐜𝐚𝐟é"); it takes the style now and keeps its
     accent.
  9. The text box had one line: a pasted text of several lines lost its line breaks.
  10. **A long text froze the tab:** eighteen rows of 20,000 styled characters took 1.5 s to draw at every key,
      200,000 characters two minutes. A row shows the first 2,000 characters now (the tab says so) and Copy styles
      the whole text; a keystroke at the end of 200,000 characters takes a few milliseconds.
  Also: "Bubble squares" is called **Squared** (the characters are squares, not bubbles); line breaks are kept in
  every style; nothing is fetched until a text has an emoji or another script than Latin (then textkit.wasm, which
  tells its characters apart); a failed download is said, the fifteen table styles stay, and the next change tries
  again.

- **`emoji` (tab 96, 7 bugs; the search is ranked by textcore.wasm now, the data comes from emojibase-data; unit
  `tests/unit/emoji.test.mjs` 84, e2e 66 — before: 13 e2e checks).**
  1. **The search looked for the typed letters inside an emoji's name and nowhere else.** An emoji is rarely called
     what people type: "happy", "thanks", "namaste", "thumbsup", "+1" found nothing; "lol" found a lollipop;
     "laugh" did not find 😂 ("face with tears of joy"). Every emoji now carries Unicode's own keywords (CLDR), the
     shortcodes of GitHub and Slack, and a few Indian words (namaste, chai, diwali, bharat …).
  2. … and it matched anywhere inside a name: "ok" listed 31 emoji — books, broken hearts, smoking signs.
     The ranking is that of the tool search (whole words and phrases first, then beginnings, then slips of the
     keyboard: "hapy brithday" → 🎂).
  3. **Symbols could be found by the name of their group only**: "euro", "pi", "tick", "half", "degree",
     "copyright", "infinity" found nothing ("rupee" was a single hard-coded exception).
  4. The search box offered "rupee" as an example, and with the emoji list open "rupee" found nothing: only the
     open list was searched. A search now covers both lists, each in a card of its own.
  5. A symbol said nothing but its code point ("U+221A"). Every symbol has its Unicode name now ("Square root ·
     U+221A"), checked against a second source (Perl's character names).
  6. **Emoji newer than the device's font were empty boxes** (in this Chromium: all of Emoji 17). One emoji of each
     recent version is drawn on a canvas as the tab opens; versions the font lacks are left out, the tab says how
     many, and "Show them anyway" brings them back.
  7. People and hands came in yellow only: there was no way to pick a skin tone (332 emoji have five each).
  Also: the line under the box says what was copied, with its name ("Copied 🙏 — folded hands" — on a phone there
  was no way to learn a name); Enter copies the best match; an emoji or symbol pasted into the box is found (to
  learn its name); two more groups of symbols (Greek letters, superscripts and subscripts) and a few more
  fractions; Emoji 18. The data was held to another package's reading of Unicode's emoji list (unicode-emoji-json:
  the same 1,914 emoji, groups, versions and skin-tone flags; ours has the 9 of Emoji 18 besides).

- **`morse` (tab 97, 11 bugs; `src/lib/morse.ts`; unit `tests/unit/morse.test.mjs` 52, e2e 42 — before: 13 e2e
  checks and 3 unit checks). The reference is unixcw (libcw), the Morse program of Linux radio amateurs.**
  1. A word made of characters without a code left an empty word behind: "A € B" → ".- /  / -...", and a text that
     began with one started with " / ".
  2. **Characters without a code vanished without a word**: é ("café" was sent as CAF), %, €, a whole Hindi word.
     Now: é è à ä ö ü ñ ç have their codes, other accents are left off the letter (ê as E), % is sent as the ITU says
     (0/0), typographic quotes and dashes as the plain ones — and what is left out is named under the result.
  3. Text of several lines came out as one line of Morse.
  4. **Two lines of Morse were read as one word**: "... --- ..." and ".... . .-.. .--." on two lines gave "SOSHELP".
  5. Two spaces, a tab or a bar between words were not word gaps (".-  -..." gave "AB").
  6. A group that is no Morse code was dropped ("AB" for ".- ...... -..."); it is shown as � and named.
  7. "...---..." — SOS as it is sent, without gaps — showed nothing; it is read as <SOS> (and <SK>, <BK>, <KA>, <SN>,
     <HH>, CH; letters in angle brackets are sent as one sign).
  8. **Sound: the dots and dashes of a typographer (· −), which the tab read, were played as silence.**
  9. Sound: a line break in Morse input was no gap at all (two lines sounded as one letter), and a slash without
     spaces was played as a letter gap.
  10. Sound: there was no way to stop a message, and pressing Play again played a second copy on top of the first.
  11. Phone: a letter's dots and dashes were broken over two lines of the result (".--." as "." and "--.").
  Also: a switch Auto / Text → Morse / Morse → text ("..." is no longer always Morse); tones rise and fall over 5 ms
  (a hard switch clicks); the length of the message is said before it plays; a pitch slider; a chart of the alphabet.
  Dot, dash and gap lengths equal libcw's at ten speeds to its whole microseconds.

- **`lorem` (tab 98, 9 bugs; engine replaced: the `lipsum` crate's Markov chain in textkit-lorem.wasm; unit
  `tests/unit/lorem.test.mjs` 95, e2e 39 — before: 13 e2e checks).**
  1. **At most 50 of anything**: 300 words of filler — an everyday request — could not be made. Now up to 200
     paragraphs, 2,000 sentences or 20,000 words.
  2. "Words" gave one sentence of up to 50 words without a full stop inside.
  3. Doubled words — "ut ut", "dolor dolor" — 15 in every 1,000 words.
  4. 63 different words, and no comma after the opening: it did not read like the text it imitates. Now Cicero's
     words in Cicero's order (a Markov chain over *De finibus*, book I): 2,700 words, commas, questions.
  5. The count was a slider: an exact number (say 37) was hard to hit, on a phone harder still. Now a box with the
     number keys (pasted "1,000" is read; ↑ / ↓ step by one), and what it cannot make is refused in a sentence.
  6. A new count threw the text away; changing 3 to 5 paragraphs now keeps the three and adds two (the text stays
     until Regenerate).
  7. No HTML: paragraphs can be copied in `<p>` elements now.
  8. Nothing said what was made; the line under the text counts paragraphs, sentences, words and characters (the
     same numbers as the Word Counter tab — the suites check it).
  9. The engine at open (crypto.wasm) failing to download left only the shell's "Could not load this tool"; now
     the form stays, the tab says what failed, and the next change or Regenerate tries again.
  **Two defects of the `lipsum` crate, put right by our glue beside it (and recorded in docs/WASM-AUDIT.md, 98):**
  its chain, at the end of a text, dropped the last word and jumped into the middle of another sentence ("… id
  est distinguique …"; "laborum." never came out — 0 times in 400 texts), and its source text left 1,079 quotation
  marks, dashes and footnote stars in 400 texts of 400 words. Each text is learned as a circle now, and cleaned
  first (also of Roman initials: "L. Torquato" ended a sentence in the middle of a name); Cicero's sentences of up
  to 103 words are cut at a comma after 24 words.

- **`photodict` (tab 99, 6 bugs; ranking engine textcore.wasm `rare.c` fixed; unit `tests/unit/rare.test.mjs` 65 —
  was 56; e2e 49 — was 43).**
  1. **Letters beyond ASCII were lowered wrongly** (a hand-written rule for Latin Extended-A that flips half-way, and
     none for Latin Extended-B — 131 letters): "Gdańsk" came out as "gdaŅsk", "Wrocław" as "wrocŃaw", "Łódź" as
     "ŁódŻ" — wrong words looked up, wrong names listed. Now a table generated from Python's `str.lower()` and held
     to the JavaScript engine's `toLowerCase` for all 398 letters.
  2. … and a name beginning with Ł was not taken for a capitalised word, so it was never recognised as a name.
  3. **"Mr. Darcy", "J. R. R. Tolkien": the full stop of a title or an initial ended the sentence**, so the name
     after it never stood in mid-sentence and was looked up as a word (online, too) instead of being listed under
     "Names skipped".
  4. "Prof.", "Capt." and other titles with their full stop were offered as hard words.
  5. **A second photo chosen while the first was being read was dropped without a word**; the first page's words
     stayed on screen. Now the newer photo is shown at once ("it is read as soon as the one before is done"), the
     older result is not shown, and the newer one is read.
  6. "Snap" pressed before the camera's first frame did nothing; it waits for the frame now.
  Also (no visible symptom found): apostrophes and hyphens inside a word were appended without a length check, so
  a token like a'a'a'… of 800 characters wrote past the tokeniser's 256-byte buffer; bounded now, with a test.
  Checked and kept: the Wiktionary REST definition endpoint the online fallback uses is still served (experimental,
  English only — what the tab asks for).

- **Complete suites after area text (20 Nov 2026):** `npm test` 20,757 / 20,757 assertions in 78 suites;
  `node tests/e2e.mjs` 5,853 / 5,853 checks in 188 suites (994 s). Nothing to fix.

### Security and codes (20 Nov 2026 –)

- **`pgp` (tab 100, 8 bugs; engine kept: OpenPGP.js — docs/WASM-AUDIT.md, 100; unit `tests/unit/pgp.test.mjs` 35 — new,
  with the RFC 9580 Appendix A vectors; e2e 34 — was 8).**
  1. **A second recipient was dropped without a word.** Two public keys (two files, or pasted one after the other)
     went to OpenPGP.js as one text, and the library reads only the first armored block: the message was encrypted
     to the first person alone (gpg shows one recipient). Each block is read on its own now.
  2. A decrypted file was saved under the encrypted file's name without ".gpg" ("odd-name"), not under the name
     stored inside the message ("photo.bin").
  3. An armored message with an e-mail's words before it failed with "Error during parsing. This message / key
     probably does not conform to a valid OpenPGP format." (the armor was looked for in the first 64 bytes only).
  4. The library's errors were shown as they were: "Armored text not of type private key", "Error generating
     keypair: Invalid user ID format", "Error during parsing …". Each is said in words now (a public key where the
     private one belongs; "not an e-mail address" — checked before the key is made; not an OpenPGP message, or cut
     short; a revoked or expired recipient key).
  5. A message for another key said only "wrong key or password"; it names the key IDs the message is for and the
     ones given now — and a message for a key, opened with a password, says a key is needed.
  6. "Good signature from Bob" without the signing key's fingerprint or the date it was made (a user ID is only a
     claim; gpg shows both). Both are shown now.
  7. Decrypted text was shown only when the message had been pasted; a .asc file that held text gave only a
     download. Text (valid UTF-8, under 2 MB) is shown either way.
  8. A message chosen as the signature file, a clear-signed text pasted under Decrypt, a detached signature under
     "Clear-signed text": each gave a parser error; now each is named.
  Checked against gpg 2.4 in both directions: keys, two recipients, clear-signed and detached signatures (also of
  typed text against the same text in a file), passwords, the revocation certificate; RFC 9580 (v6 key of Annex A.4,
  SEIPD v2, AEAD OCB / EAX, Argon2) in Node and in the tab.
  **21 Nov 2026 — the "Latest standard (RFC 9580)" mode (owner's request; unit `pgp9580.test.mjs` 68, e2e
  `pgp9580.e2e.mjs` 40 against rPGP and Sequoia).** One bug found while it was built, by the interop probe before the
  tab used it: a message encrypted with `format: 'object'` (needed to read its format) gave a stream from `armor()` /
  `write()`, and the tab would have shown "[object Object]" — `readOut` in `src/lib/pgpstd.ts` joins it (unit checks
  for armored and binary). Checked both ways with each tool: v6 keys (Ed25519 and Ed448), messages and signatures
  inside them, the Argon2 / OCB-locked secret key, passwords, clear-signed and detached signatures; a GnuPG key gets
  SEIPDv1 (named), which gpg 2.4 decrypts; gpg refuses the v6 key (as the tab says).

- **`sodium` (tab 101, 4 bugs; engine: the cryptography moved to libsodium.js — the libsodium project's own
  WebAssembly build, libsodium 1.0.22 — with crypto.wasm kept for the USODIUM1 header; unit
  `tests/unit/usodium.test.mjs` 43 — new; e2e 25 — was 16).**
  1. Text that is not Base64 gave the browser's own words: "Failed to execute 'atob' on 'Window': The string to be
     decoded is not correctly encoded."
  2. … and so did good encrypted text in quotation marks, and a whole share link pasted into the box (its d= part is
     the very same text). Both are read now; URL-safe Base64 and text broken over lines too.
  3. A .txt file holding the encrypted text (saved from an e-mail) was refused as "Not a Sodium Encrypt file"; it
     is read as the encrypted bytes now.
  4. While the key was derived the progress bar sat at 0 % (four seconds and more with "Maximum"); it shows that it
     is working now, with the memory the file asks for ("Deriving key with Argon2id (1 GiB)…").
  Also: a key derivation that fails (a phone without the 1 GiB a "Maximum" file asks for) says so in words; the tab
  no longer loads crypto.wasm on the page as it opens just to print libsodium's version (the worker reports the
  version of the engine that did the work). Files of the old engine open with the new one and the other way round;
  the PyNaCl reference decryptor opens what the new one writes.
  5. (Found with tab 102.) The password box of "Decrypt" was marked as a new password, so Chrome offered to make up
     a strong one where the password of the file has to be typed; it is a plain password box there now.

- **`sharelink` (tab 102, 10 bugs; engine: libsodium.js + crypto.wasm's header, as tab 101 — docs/WASM-AUDIT.md, 102;
  unit: share links in `tests/unit/usodium.test.mjs` +13; e2e 26 — was 11).**
  1. A link with a character a link never has (changed on the way by an app) gave the browser's "Failed to execute
     'atob' on 'Window': The string to be decoded is not correctly encoded." — on pressing Decrypt, after the
     password had been typed. The link is read as the page opens now; what is wrong is said in words and there is
     no Decrypt button.
  2. A link copied together with the full stop of its sentence ("…d=VVNP….") could not be opened (the same atob
     error); the full stop is left aside now, as are a space that came in with a copy and percent-escapes.
  3. A link cut inside its first 78 bytes said "Not a Sodium Encrypt file (missing USODIUM1 header)" — "the link is
     cut short (some apps cut long links)" now.
  4. A link cut inside the message said "Wrong password, or the file is not a valid encrypted file", though the
     password was right. The cipher cannot tell the two apart; the tab says both now ("the password is wrong, or
     the link was cut or changed on the way — compare its end with the one that was sent").
  5. No password: the key was derived from an empty one (a second or more) and "Wrong password" followed; the tab
     asks for the password now.
  6. A link with an empty `d=` showed the composer without a word; a `d=` of another site gave "Not a Sodium Encrypt
     file". Both are said for a link now.
  7. The password was typed once: a slip made a link that nobody, the sender included, could ever open. It is typed
     twice now, as in Sodium Encrypt.
  8. A long message gave a long link without a word (5,000 characters → a link of 6,808); some apps cut links beyond
     about 2,000 characters. Above that the tab says how long the link is and suggests Sodium Encrypt and a file.
  9. The recipient's password box was marked as a new password: Chrome offered to make up a strong password where
     the one that was sent has to be typed.
  10. Enter in the recipient's password box did nothing; it decrypts now.

- **`hash` (tab 103, 10 bugs; engine: hash-wasm 4.13 — an existing WebAssembly module, replacing crypto.wasm's hashes —
  docs/WASM-AUDIT.md, 103; unit `tests/unit/hash.test.mjs` 99 — new; e2e 40 — was 12).**
  1. A checksum copied as a line of sha256sum / md5sum output ("e3b0…  ubuntu.iso") never matched: the spaces were
     removed and the file name was glued onto the digits. Every common form is read now — sha*sum, b2sum, b3sum and
     xxhsum lines (also `--tag`), openssl dgst, .sfv, certutil, PowerShell's Get-FileHash, "SHA-256: …" on a download
     page, Base64 (`--base64`, `sha384-…` integrity values).
  2. A checksum of an algorithm that was not chosen (a SHA-256 checksum with SHA-256 switched off) gave "No algorithm
     matches the expected checksum ✗" — which reads as a damaged download. The usual algorithm of that length, or the
     one the text names, is worked out as well now, and the tab says so.
  3. A SHA3-256 checksum, checked with SHA-256, gave the same ✗ without a word that 64 digits can be five other
     hashes; they are named now, with "Try those too".
  4. Words in the box ("the checksum is on the website") gave ✗ too; "No checksum found in what was pasted" now, and
     lines that cannot be read are named.
  5. Changing the expected checksum after Compute left the old verdict on screen; it is checked again at once (and
     the tab says when Compute has to work out another algorithm).
  6. Two files with only CRC-32 chosen were called "identical" when their CRC-32 was the same — anyone can make two
     different files with the same CRC-32 (the suite does). Files are compared by a secure hash now (BLAKE3 on the
     side when only weak ones are chosen), and the tab says by which.
  7. With three or more files nothing was compared; the identical ones are named now.
  8. A checksum list (SHA256SUMS) could not be used to check the files it lists: it is read when chosen with the files
     or pasted, each file is checked against its own line (by name, also through a path or another case), with a
     summary and the listed files that were not chosen.
  9. A large file (an ISO of several GB) could not be stopped; Stop ends the run.
  10. (The crypto client, found here.) A call made after its worker had crashed was never answered: making the new
      worker ended the old one, and that cleared the call just registered. The worker is made first now (the new hash
      client had the same fault after Stop, and the suite caught it).
  Also new: 14 more algorithms (SHA-224 / 384, SHA3-224 / 384, Keccak-256, BLAKE2s, BLAKE3, RIPEMD-160, CRC-32C, CRC-64,
  Adler-32, xxHash64, XXH3, XXH128) under "More algorithms"; text hashed as it is typed; hex / HEX / Base64; progress
  with speed; a checksum list of the files written as the tools write it (Download as SHA256SUMS, B2SUMS …).

- **`password` (tab 104, 3 bugs; engine: randombytes_uniform moved to libsodium.js — docs/WASM-AUDIT.md, 104; unit
  `tests/unit/passwords.test.mjs` 25 — new; e2e 25 — was 13).**
  1. The entropy counted passwords the tab never makes: with "at least one of each set" a password without a digit is
     drawn again, so there are fewer passwords than 89^20. "~130 bits" is 129 (and at 6 characters "~39" is 38); the
     tab counts the passwords it can make now (inclusion–exclusion, exact) and says the alphabet and the rule under
     the label.
  2. A length could only be set with the slider — on a phone 16 or 32 was a matter of luck. A box beside it takes the
     number (4 – 128; beyond is brought back when the box is left).
  3. The five copy buttons were all called "Copy" (a screen reader could not tell them apart): "Copy password 1" … 5.
  Also new: a symbols box (sites that allow only some symbols; what is not a symbol is named and left out), lengths
  from 4 (a PIN), and a note on where the randomness comes from.

- **`passphrase` (tab 105, 3 bugs; engine: randombytes_uniform moved to libsodium.js — docs/WASM-AUDIT.md, 105; unit
  `tests/unit/passphrases.test.mjs` 13 — new; e2e 16 — was 12).**
  1. **The word list was not checked.** Whatever the server sent was split at white space and used: a 404 page or
     an error page from a proxy became a "list" of a dozen words, and the tab made passphrases from them with the
     strength label of 7,776 words. The list must now be exactly 7,776 different words (else the tab says the list
     did not arrive whole and makes nothing); its SHA-256 is held in the unit suite.
  2. "Add a digit" was counted as log2(10) bits; the digit also goes after a random word, so it adds log2(10 × words)
     — 5.9 bits for six words, not 3.3.
  3. The five copy buttons were all called "Copy": "Copy passphrase 1" … 5.
  Also: the e2e suite split passphrases at "-", so "t-shirt", "yo-yo", "drop-down" or "felt-tip" (four words of the
  list) made it fail about one run in seventy; it reads the words back from the list now. And the lazy-loading suite
  never saw files in the site's own `data/`, `vendor/` and `models/` folders (it compared URLs without their leading
  slash with patterns that had one); with that fixed the passphrase tab was the only one loading such a file at open —
  the word list, which its first view needs (now on the list with the reason).

- **`qr` (tab 106, 7 bugs; engine kept: zxing-wasm 3.1.7, the latest — docs/WASM-AUDIT.md, 106; unit
  `tests/unit/codes.test.mjs` 39 — was 6; e2e 27 — was 19; codes are read back by zbar too).**
  1. **A UPI amount with a comma or ₹ was dropped without a word.** The amount box was a number box: "1,000",
     "₹ 250" or "49,50" gave an empty value, and the code asked for no amount. Amounts are read as people write them
     (₹ / Rs / INR, Indian or international digit commas, up to two decimals); "49,50" is refused (it is not ₹4,950)
     and no code is made until the amount is right; above ₹1 lakh a note.
  2. A calendar event's title and place were not escaped: "Diwali party, rooftop" and "Bandra; Mumbai" are split
     into fields by calendar readers (RFC 5545 asks for \, and \;).
  3. An event that ends before it starts was made.
  4. An SMS number kept its spaces ("SMSTO:+91 98200 12345:…"); the number is digits and + now, as for calls.
  5. A WPA password of fewer than 8 or more than 63 characters (no phone can join with it) was made without a word;
     WEP key lengths, a missing WPA password and network names over 32 bytes are pointed out too.
  6. A light code on a dark background, or colours with little contrast, which many phone cameras cannot read, gave
     no warning.
  7. Too much text showed zint's own words; the tab says how much fits and what to do.
  Also: the UPI link is written as NPCI's linking specification writes it (the @ of the UPI ID as it is, not %40);
  "What the code holds" shows the exact text; the newest text wins when zxing answers out of order; the PNG is saved
  as qr-code.png; a UPI ID that does not look like one, a long UPI note and an incomplete e-mail address are pointed
  out.

- **`barcode` (tab 107, 5 bugs; engine kept: zxing-wasm 3.1.7 — docs/WASM-AUDIT.md, 106; unit
  `tests/unit/barcodes.test.mjs` 26 — new, check digits held to python-stdnum; e2e 50 — was 32; read back by zbar and
  libdmtx too).**
  1. **A short EAN / UPC number became another number without a word**: zint pads it with zeros in front ("12345" is
     drawn as EAN-13 0000000123457). The tab says so and shows the number with its check digit.
  2. Code 39 in small letters was upper-cased without a word (a scanner reads ABC-123, not abc-123).
  3. An odd number of digits in ITF got a zero in front without a word; ITF codes under 6 digits, which many scanners
     skip, are pointed out too.
  4. zint's errors were shown as they come ("Error 275: Invalid check digit '1', expecting '0' (retval: 7)", "Error 358:
     Does not begin with …", "Error 204: Invalid character in input (ISO/IEC 8859-1 only)"); each is said for its
     format now, with what to do (the right check digit, Codabar's A – D, the 2-D codes for Hindi).
  5. Changing the format replaced a typed value with the new format's sample; a typed value stays now (only an
     untouched sample is replaced).

- **`scan` (tab 108, 3 bugs; engine kept: zxing-wasm 3.1.7 — docs/WASM-AUDIT.md, 106; unit: `describeCode` in
  `tests/unit/codes.test.mjs` +20; e2e 21 — was 10).**
  1. A second "Start camera" opened a second stream and left the first one running (the camera light stayed on until
     the tab was left); Start ends the old stream first, and a stream that ends by itself stops the scanning.
  2. A refused, missing or busy camera showed the browser's words ("NotAllowedError: Permission denied"); each is said
     with what to do.
  3. A Wi-Fi code was shown only as its raw text, so its password could only be copied with the code's escapes
     ("masala\:chai\;123"). Wi-Fi, UPI, contact, calendar, e-mail, SMS, phone and place codes are shown field by field
     now — Copy password, "Save contact (.vcf)", "Add to calendar (.ics)", Call / Send / Pay / map links (never a
     link for javascript: or data:).
  Also: format names as people say them ("QR code", "EAN-13"); a screenshot pasted with Ctrl+V is scanned; Clear; a
  frame that cannot be read is skipped instead of raising an error.

- **`zip` (tab 109, 5 bugs; engine: 7-Zip 24.09 compiled to WebAssembly (7z-wasm) replaces zip.js, which stays only
  for zips larger than the browser can hold in memory — docs/WASM-AUDIT.md, 107; unit `tests/unit/archive-names.test.mjs`
  13 — new; e2e 28 — was 13).**
  1. **A zip with a non-English password could not be opened by 7-Zip or WinRAR**: they take only ASCII for a zip
     password (native 7-Zip: E_INVALIDARG). The tab made it anyway (zip.js); it refuses such a password for a zip now,
     with the reason, and offers the 7z format, which takes any letters.
  2. The note said macOS Archive Utility opens AES zips — it does not (nor do Windows' zip folders); the note names the
     tools that do.
  3. The password was typed once; a slip made an archive nobody could open. It is typed twice now.
  4. Two files of the same name (from two folders, or added twice) became two entries of one name — extractors
     overwrite one or stop to ask. The second is "notes (2).txt" now.
  5. A long archive could not be stopped; Stop ends 7-Zip at once.
  Also new: the 7z format (LZMA2, AES-256, encrypted file names); the files' own dates kept; the archive name gets the
  format's extension.

- **`unzip` (tab 110, 3 bugs; engine: 7-Zip (7z-wasm) reads every archive — zip.js and libarchive.js no longer read
  any — docs/WASM-AUDIT.md, 108; unit: the listing parser held to the native 7z, `tests/unit/archive-names.test.mjs` +8;
  e2e 38 — was 23).**
  1. An encrypted archive had to be chosen again after the password was typed ("enter the password and choose the file
     again"); the tab asks for it and opens the same file with Open or Enter now.
  2. "Save all to a folder" passed every part of a path to the browser — an entry named "../evil.txt" made
     `getDirectoryHandle('..')` throw and the saving stopped half-way. Names are made safe (no "..", ".", empty parts;
     characters Windows refuses replaced); 7-Zip itself strips "../" when it unpacks.
  3. "Download all as .zip" unpacked and re-zipped everything in memory without a limit (a large archive could take the
     tab down); above 1.5 GB (256 MB on phones) the tab says to download the files one by one.
  Also new: RAR (1.5 – 5, encrypted), 7z with encrypted names, ISO, CAB and the other formats 7-Zip reads; locked files
  marked; a .gz of one file; the archive's type in the title; Stop.

- **Complete suites after area security-codes:** 21,097 unit assertions, all green; e2e 6,005 of 6,010 checks in 188
  suites. One failure was a fault of this area — the QR tab's new "What the code holds" box had no accessible name
  (every-tab) — fixed. Four checks failed only under the full parallel load and pass alone, three times in a row:
  formphoto "IBPS photo spec shown by default", keycode "Space on the focused Copy button copies", mermaid "Class
  renders", resume "photo included" — their timing is to be looked at with those tabs (formphoto and resume come with
  their areas; keycode and mermaid are on the list in RESUME.md).

### Images (20 Nov 2026 –)

- **`image` (tab 111, 4 bugs; engine: resizing moved to @jsquash/resize — Lanczos-3 in linear light; imgproc stays
  for the live adjustments: docs/WASM-AUDIT.md, 109; unit `tests/unit/editor-geom.test.mjs` 6 — new; e2e 37 — was 26).**
  1. **A transparent PNG saved as JPEG came out on black** — MozJPEG keeps the colour under a transparent pixel, which
     the browser stores as black. The JPEG encoder (shared by every image tab) now puts such a picture on white;
     WebP and PNG keep the transparency.
  2. Straightening rotated the picture inside its own frame and left the corners empty — black in a JPEG,
     transparent otherwise. The largest centred rectangle of the same shape without an empty corner is kept now
     (the preview and the size boxes show it).
  3. The size boxes took anything: 0 gave the original size without a word, −5 a picture of one pixel, 99999 a
     picture no browser can hold. They are whole numbers of 1 – 16,384 pixels now, refused in words otherwise.
  4. Making a picture smaller averaged the gamma-encoded values, so fine detail came out darker (a 1-pixel black /
     white checkerboard halved to 128 grey instead of 187). Resizing is done in linear light now.

- **`batch` (tab 112, 4 bugs; engine as tab 111 — docs/WASM-AUDIT.md, 110; e2e 21 — was 14).**
  1. **Two results of one name overwrote each other**: two IMG_0001.jpg from two folders, or a name pattern without
     {n}, put the same name twice into the zip (an unzip keeps one). The shared result list (also HEIC, Doc Scanner,
     Watermark, PDF → Images) adds " (2)", " (3)" now.
  2. The sizes took anything: −5 or 0 made pictures of one pixel; a scale of 0 % too. Refused in words now.
  3. A file that could not be read was reported in a toast per file that vanished; such files are listed under the
     results now, and the others are made.
  4. A long batch could not be stopped; Stop ends it after the picture in hand.

- **`heic` (tab 113, 3 bugs; engine: libheif-js 1.23.5 kept (the latest) + lcms-wasm (Little CMS) for colour —
  docs/WASM-AUDIT.md, 111; unit `tests/unit/heic.test.mjs` 13 — new; e2e 14 — was 11).**
  1. **iPhone photos changed colour**: they are in Display P3 and carry its profile; libheif's pixels were used as if
     they were sRGB, so saturated colours came out duller (a red of 240 became 220). The pixels are turned into sRGB
     with the photo's own profile now — in this tab and in every tab that opens a HEIC (Image Editor, Batch Images,
     Passport Photo …), as the browser does for a JPEG or PNG with a profile.
  2. A HEIC with several images (a burst, a depth map) gave the first one, not the primary one.
  3. A file that could not be read was reported in a toast that vanished; such files are listed now, the others
     converted.

- **`passport` (tab 114, 4 bugs; engines kept: MediaPipe 1.2.3 (latest) + imgproc; the upload copy resized with
  jSquash — docs/WASM-AUDIT.md, 112; e2e 25 — was 19).**
  1. A photo without a face, chosen after a good one, left the earlier person's passport photo and its download
     buttons on screen (which then said "Add a photo first"). The result is hidden and the reason shown now; a photo
     chosen while another is still being read wins.
  2. Cancel during the camera's 3-second countdown did not cancel: the photo was still taken from the stopped camera.
     Cancel, a camera switch or leaving the tab ends the countdown now.
  3. A refused, missing or busy camera showed "Camera unavailable: NotAllowedError: Permission denied"; said with
     what to do now (one helper, `src/lib/camera.ts`, also for the QR scanner and the Photo Dictionary).
  4. The custom size fell back to 35 × 45 mm without a word for 0 or a negative number, and took any size; it is
     10 – 150 mm now, said under the boxes.

- **`formphoto` (tab 115, 8 bugs; engines: MediaPipe + imgproc + jSquash + metacore kept, resizing moved to
  @jsquash/resize — docs/WASM-AUDIT.md, 113; unit `tests/unit/form-specs.test.mjs` 80 — was 58; e2e 47 — was 14).**
  1. "50 KB" was read as 51,200 bytes: a portal that counts a KB as 1,000 bytes refused files of 50,001 – 51,200
     bytes. The maximum is maxKB × 1,000 and the minimum minKB × 1,024 now (a file between them passes either way of
     counting; when the two leave no room, 50 – 50 KB, the minimum is read with 1,000); the result names the bytes.
  2. The dpi was written after the padding: the JFIF header then went in front of the padding as a second one, and
     the file ended 18 bytes above its target — above the maximum for 50 – 50 KB (50,018 bytes). The dpi is written
     first and the size judged with it (also for the Passport tab's upload copy, which shares the routine).
  3. metacore's padding ended 1 – 3 bytes above its target when that was 1 – 3 bytes past a full 64 KB comment
     segment (the last segment cannot be smaller than 4 bytes); the segments are split so that it never happens.
  4. A picture that could not get under the maximum even at the lowest quality was still downloaded — a file the
     portal refuses. It is not downloaded now; the result says why and how to make it fit, with "Download anyway".
  5. "Check the size and KB fields." for every mistake, and an empty minimum, a width of 10.5 or one of 90,000 were
     taken; each box is checked with its own reason now (width and height 10 – 5,000 px).
  6. Each key in the width / height boxes searched the face again, and a half-typed value ("3" of "300") set the
     frame to 3 : 230; the frame follows the boxes only while they hold a valid size, around the face found once.
  7. A second photo (or another kind) chosen while the first was still being cleaned or searched could get the
     frame of the first; the newest wins.
  8. The picture of every result stayed in memory (object URLs never revoked).
  Test: the first check read the page before the spec was drawn (a flake under load) — it waits now.

- **`bgremove` (tab 116, 8 bugs; engines kept: MediaPipe 1.2.3 + imgproc; the background photo of the saved picture
  resized with @jsquash/resize — docs/WASM-AUDIT.md, 114; e2e 31 — was 11; color e2e +1).**
  1. A photo chosen while another was still being searched could end with the earlier photo's mask (a cut-out of the
     wrong shape); the newest photo wins now, and so does the newest background photo.
  2. A photo without a person (a scanned page) gave an empty transparent PNG without a word; the tab says "No person
     was found in this photo — there is nothing to keep" (and that it finds people, not objects), and Save refuses.
  3. When the search failed, Save said "Choose a photo first." — it gives the reason now.
  4. "Choose a background photo." stayed in the status line after switching to another background, and the preview
     kept the last picture; the status line comes back and the preview shows the photo while there is nothing to put
     behind it.
  5. The tab's `.swatch` rule in styles.css (later in the file) turned the Color Converter's 96 px colour sample into a
     40 px-high rounded shape; the tab's buttons are `.bg-swatch` now (a check in color.e2e.mjs).
  6. The colour buttons were 40 px (touch targets are 44) and did not show which colour was chosen; 44 px, pressed
     state (a custom colour un-marks them).
  7. "first run loads a 16 MB model" was said for every photo; only for the first of a visit now.
  8. The status line now says how much of the photo the person fills (a first hint when the search took a cat or a
     pattern for a person — MediaPipe's model is trained on people).

- **`cartoon` (tab 117, 7 bugs; engines kept: imgproc + Magenta on TF.js (WebAssembly / WebGL) — docs/WASM-AUDIT.md,
  115; e2e 45 — was 37).**
  1. A see-through photo (a cut-out from the Background Remover) was painted black where it was transparent by the AI
     styles, and the filters drew ink lines and dark halos along the cut; it is put on white first (`onWhite`, now in
     `src/lib/imgio.ts`, shared with the Signature Maker). The same for a see-through painting used as the style.
  2. Every step of the Strength slider (each arrow key) and every style click queued a whole painting in the worker:
     five changes took five runs (≈ 5 s each on WebAssembly) before the newest showed. One painting at a time now; a
     change meanwhile waits and only the newest settings follow ("your new choice follows").
  3. Save in AI mode gave whatever was on screen — the previous style or strength while the new one was being
     painted, or the Filters picture under an AI style's name when the style engine failed. It refuses with the
     reason now ("still being made", or the engine's error).
  4. "Hold to compare" worked only with a pointer; Space or Enter held on the focused button compares too, and
     losing focus shows the result again.
  5. "Loading the style model (≈ 17 MB the first time)" flashed before every AI change; only until it has loaded.
  6. Save in Filters mode before the first preview was ready said "Choose a photo first." with a photo chosen.
  7. A painting that could not be opened was reported without its file name.

- **`redact` (tab 118, 6 bugs; engines kept: MediaPipe BlazeFace + imgproc — docs/WASM-AUDIT.md, 116; e2e 27 — was 14).**
  1. **Save during the face search saved the photo with every face visible** (the boxes were not there yet). Save
     says "Still looking for faces — Save again in a moment." until the search ends.
  2. A photo chosen while faces were being looked for in another got the other photo's boxes; the newest wins.
  3. Boxes drawn while the search ran were thrown away when it ended; they are kept beside the faces.
  4. A failed search was said in a toast that vanished — and after leaving the tab during a search, an error toast
     appeared on the next page; said in the status line now ("draw boxes by hand"), nothing after leaving.
  5. A gesture the browser took over (a scroll, a second finger) left a half-drawn box on screen and the drawing went
     on with the next move; pointercancel ends it.
  6. `setPointerCapture` threw for a pointer the browser no longer tracked (a page error); caught.
  Test: the face model is held back 4 s so Save and the drawing surely happen during the search.

- **`watermark` (tab 119, 6 bugs; canvas + jSquash, the saved logo resized with @jsquash/resize — 117; e2e 18 — was 12).**
  1. A first photo that could not be opened left the tab without a preview for good (later photos were never shown).
     It is said and left out; the next photo is the preview.
  2. Photos could not be taken off the list; "Clear photos".
  3. Empty text made "watermarked" copies with nothing on them; refused ("Type the text of the watermark.").
  4. A logo that could not be opened was an unhandled error (page error); said with its name.
  5. Photos that failed in a run were toasts that vanished; listed under the results now.
  6. The logo picker did not offer HEIC files.

- **`caption` (tab 120, 3 bugs; canvas text, our wrapping — 118; unit `tests/unit/textwrap.test.mjs` 18 — new; e2e 14 —
  was 11).**
  1. A word wider than the picture (a web address) was drawn past both edges.
  2. Chinese and Japanese (no spaces) were one line running off the picture; an over-long word is broken between two
     characters (never inside an emoji or a letter with its accent).
  3. Long top and bottom text grew into each other and off the picture; the text is made smaller until each block
     takes at most 45 % of the height.

- **`collage` (tab 121, 2 bugs; the saved photos resized with @jsquash/resize — 119; e2e 19 — was 15).**
  1. "A4 print (300 dpi)" saved a file without a dpi: it printed at whatever the program assumed (at 72 dpi a
     34 × 49 inch page). The JPEG says 300 dpi now; for PNG / WebP the line under the preview says to choose JPEG.
  2. "Move photo 1 earlier" was a button that did nothing; it is off.
  Also: an error while drawing the preview is shown under it instead of an unhandled rejection.

- **FFmpeg tab — 21 new jobs (todo.md item 2, the owner's choice of 20 Nov 2026; not yet the tab's own bug hunt, which
  comes with area "video").** The job list: the owner's six (join clips; subtitles burn / add / extract; logo or text
  on a video; volume; reverse; a thumbnail at a chosen time) and the popular FFmpeg uses found on the web that no tab
  had (fades, fit to a shape with a blurred background, remove silence, picture-in-picture, loop / boomerang,
  stabilise, denoise, contact sheet, timelapse, split into parts, sound settings, colours / black and white, cut a part
  out, background music, deinterlace). **Sources** (20 Nov 2026): cheat sheets and guides —
  https://cloudinary.com/blog/questions/what-are-the-most-useful-ffmpeg-command-line-options/ ,
  https://videoproc.com/resource/ffmpeg-commands.htm , https://www.shotstack.io/learn/how-to-use-ffmpeg/ ,
  https://img.ly/blog/ultimate-guide-to-ffmpeg/ , https://ostechnix.com/20-ffmpeg-commands-beginners ,
  https://techearl.com/ffmpeg-commands-cheat-sheet , https://github.com/rendi-api/ffmpeg-cheatsheet ,
  https://dev.to/alexshev/8-ffmpeg-recipes-i-use-every-week-that-most-developers-dont-know-exist-5458 ; FFmpeg GUIs —
  https://corz.org/windows/software/ffe/ , https://github.com/OPS-Solutions/SimpleVideoEditor/ ,
  https://www.linuxlinks.com/edconv-user-friendly-ffmpeg-gui/ ; creators' and filter guides —
  https://shotstack.io/learn/blur-sides-vertical-video/ , https://www.junian.dev/blog/ffmpeg-vertical-video-blur/ ,
  https://sumguy.pages.dev/ffmpeg-advanced-video-audio-manipulations , https://dt.iki.fi/ffmpeg-tips-tricks ,
  https://www.mintlify.com/FFmpeg/FFmpeg/reference/video-filters , https://www.mintlify.com/FFmpeg/FFmpeg/reference/audio-filters .
  **Bug found on the way (1):** the tab's "Extract frames → JPEG" used `-q:v 2`, and this core's JPEG encoder overflows
  a buffer at high quality — the page crashed on ordinary videos (the old suite tested PNG frames only). Every JPEG is
  MozJPEG's now; own arguments refuse JPEG from FFmpeg. Also fixed before it shipped: burned-in subtitles of the video's own track drew nothing (libass found no font: Noto Sans is forced), a refused job no longer reloads the core. Unit `tests/unit/ffjobs.test.mjs` 110 (new; every command run by a native FFmpeg 6.1), e2e `tests/e2e/ffmpeg.e2e.mjs` 68 (was 22; every new job on ffmpeg.wasm in the browser, 26 minutes) — all green.

- **`exif` (tab 122, 8 bugs; engine replaced: ExifTool 13.42 on zeroperl, in a worker — docs/WASM-AUDIT.md, 120; unit
  `tests/unit/exiftool.test.mjs` 87 — new, held to the native exiftool and Pillow; e2e 33 — was 14).**
  1. **An iPhone HEIC photo with its position said "This photo has no EXIF metadata (no camera details or
     location)"** — our reader did not read HEIC. ExifTool reads every format; the position, the phone and the rest
     are shown, and "This photo gives away: …" says in words what is in it.
  2. "Save without metadata" re-encoded HEIC and WebP to JPEG (quality lost, another format); they keep their format
     and their picture's bytes now.
  3. Stripping dropped the orientation: a portrait phone photo came out on its side. The orientation stays (and the
     colour profile and the JFIF density); nothing private does — the result is read again to make sure.
  4. XMP, IPTC, maker notes (serial numbers, owner names), PNG text and time chunks and embedded preview pictures were
     not shown; they are, grouped, and named among what the photo gives away.
  5. A file that is no picture (a text file named .jpg) said "no EXIF metadata"; it says what it is ("ExifTool reads
     it as a TXT file"); an empty file is said.
  6. A second photo chosen while the first was being read could be replaced by the first's details; the newest wins.
  7. The preview of a HEIC photo was a broken image (browsers do not show HEIC in an `<img>`), and the preview's
     object URL was never released; the photo is decoded and drawn.
  8. Degrees, minutes and seconds could read 60.00″ (rounding without a carry); the Coordinates tab's writer is used.

- **`scanner` (tab 123, 12 bugs; page finding → DocCornerNet LEAN on ONNX Runtime Web, docs/WASM-AUDIT.md 121; imgproc
  gets OpenCV's area resize; unit `tests/unit/pagefind.test.mjs` 38 — new, held to OpenCV and to photos with known
  corners (`scripts/make-scan-photos.py`, `scripts/make-scanner-reference.py`, needs `pip install scikit-image
  opencv-python-headless`); e2e 37 — was 13).**
  1. The page was not found where the paper is not much lighter than what it lies on — white paper on a light desk, a
     grey desk, a page held in a hand: on 17 real photos the outline finder got 10 right, on 53 generated ones 20; the
     page finder gets 15 and 43 (photos it never saw). The line under the photo says how the corners were found.
  2. Every page kept its full-size photo in memory (a 12 MP photo is 48 MB of pixels): ten pages on a phone could end
     the tab. Only the preview is kept; the photo is read again, one page at a time, when saving.
  3. On phones the picker always opened the camera — photos already taken could not be added. "Take a photo of a page"
     and "Choose photos" (several at once).
  4. Of several photos added at once, only the last got a thumbnail; every page gets one now.
  5. "Move page earlier" on page 1 did nothing and there was no "Move page later"; both, each off where it cannot move.
  6. Corners dragged across each other made a twisted page without a word; the tab says "The corners cross or fold
     back …", the preview dims, and saving is refused with the page's number.
  7. "Fit to scan" made each PDF page at 150 dpi of the scan's pixels — a 3,000 px page became 20 inches tall; the page
     now has the scan's shape with A4's long side (297 mm).
  8. Black-and-white pages went into the PDF as JPEG at quality 70 (grey smudges round every letter) while the note
     promised "the crispest text and smallest files"; they are PNG now (lossless; 23 KB for two pages against 92 KB in
     colour), and JPGs of them quality 85.
  9. The corner handles were 26 px touch targets (the rule is 44); 46 px now, a cancelled touch no longer leaves a
     handle stuck to the finger, and each handle tells a screen reader where it is.
  10. An error while saving did not say which page; it does ("Page 3 (IMG_2041.jpg): …").
  11. No way to clear the pages for the next document but deleting them one by one: "Start over".
  12. Leaving the tab while photos were being read could still draw into it; the work stops.

- **`ocr` (tab 124, 6 bugs; engine kept — tesseract.js 7.0.0, the latest — docs/WASM-AUDIT.md 122; e2e 24 — was 13).**
  1. If the language data could not be fetched, the tab hung at "Loading the text engine…" for ever with the button
     disabled, and Tesseract.js threw an uncaught "TypeError: Failed to fetch" (it rejects only when its first step
     fails). The failure is caught through its error handler, said in words, and the next try starts afresh (the Photo
     Dictionary, which shares `src/lib/ocr.ts`, had the same hang).
  2. A sideways or upside-down picture came out as garbage. A reading below 60 % confidence is tried the other three
     ways round on a smaller copy and read the way that is clearly better ("the picture was turned a quarter to the
     left to read it"); buttons turn the picture by hand.
  3. Light text on a dark ground (a screenshot in dark mode) gained stray characters ("i.", "»") from the clean-up,
     which expects dark text on paper; dark pictures are inverted before it.
  4. On phones the picker always opened the camera, so screenshots and photos already taken could not be read. The
     shared picker (`imageInput`) never forces the camera now and adds "Take a photo" — this also fixes the Passport
     Photo tab (its upload opened only the front camera; its own "Use camera" stays) and the Signature Maker.
  5. A reading started for one picture (or language) could be shown after another picture was chosen; the newest wins,
     and nothing is written into the tab after it is left.
  6. Copy and "Download .txt" with nothing read copied nothing and saved an empty file; both say there is no text yet.

- **`signature` (tab 125, 5 bugs; engines kept — docs/WASM-AUDIT.md 123; e2e 24 — was 15).**
  1. A window made narrower after signing (or a phone turned) cut the right part of the signature off the saved file:
     the strokes are scaled with the pad now.
  2. A new ink colour applied only to strokes drawn after it — a blue signature turned "Maroon" was saved blue; the
     colour is the whole signature's (and the custom colour box now does what the swatches do, also for a photo).
  3. The three handwriting fonts (113 KB) were fetched as the tab opened although the drawing pad needs none; they are
     fetched when "Type" is chosen (the lazy suite's allowance for the tab is gone).
  4. A photo of blank paper said "Nothing to save yet — sign first"; it says no ink was found and what to try.
  5. On phones the photo picker only opened the camera (the shared picker fix of the OCR tab): "Photograph your
     signature" beside a picker for a photo already taken. Also: the newest photo wins.

### Documents — PDF (20 Nov 2026 –)

- **`pdf-merge` (tab 126, 4 bugs; engine kept — MuPDF 1.28.6, docs/WASM-AUDIT.md 124; unit `tests/unit/pdfpages.test.mjs`
  30 — new, read back by MuPDF and by **pypdf** (`tests/lib/pdfpages_check.py`, `pip install pypdf`); e2e 17 — was 10;
  test PDFs `tests/lib/pdfannot.mjs`).**
  1. **Everything on the pages that is not page content was lost** — comments, highlights, stamps, web links, links
     between pages and form fields with what was typed into them (a filled form came out empty): MuPDF's `graftPage`
     copies no annotations. Now copied (the /P back-reference cut first), links made again with the pages renumbered,
     the form's fields added. The same routine had the same fault in Split and Organize (their entries).
  2. The outlines (bookmarks) of the files were lost; they are appended, pages renumbered.
  3. Fonts and images that pages share were copied again for every page (a graft per page): two files of 677 KB
     merged to 780 KB; with one graft map per file 675 KB.
  4. The same form merged twice would have had two fields of one name (they show the same value); the later one is
     renamed "foo (2)" and the tab says so.

- **`pdf-split` (tab 127, 4 bugs; engine kept — MuPDF, docs/WASM-AUDIT.md 124; unit `pdfpages.test.mjs` +7 for page lists;
  e2e 15 — was 8).**
  1. The parts lost every annotation, link, form field and outline entry (the page routine of Merge); a part is now
     made by MuPDF's `rearrangePages` on the file opened afresh — links between its pages renumbered, its outline
     entries kept, a filled form still a form.
  2. All parts were made at once: "Every page" of a long PDF held a copy of the document per page in memory; one at a
     time now.
  3. "Every N pages" was a slider of 1 – 50 (a 300-page PDF in parts of 100 could not be asked for); a box now, 0 or a
     fraction refused in words.
  4. Page lists typed with spaces only ("1 3 5"), other dashes (— −) or "1..3" were refused; they are read
     (`parseRanges`, also used by PDF → Images).

- **`pdf-organize` (tab 128, 4 bugs; engine kept — MuPDF, docs/WASM-AUDIT.md 124; e2e 15 — was 10).**
  1. The saved PDF lost every annotation, link, form field and outline entry (the page routine of Merge); it is made
     by MuPDF's `rearrangePages` now — a link follows the page it points to, the entry of a deleted page leaves the
     outline.
  2. A long PDF showed nothing until the picture of every page was drawn (80 pages: seconds of an empty card); the
     tiles appear at once and the pictures are drawn into them one by one.
  3. A PDF opened while the last one's pictures were still being drawn got the old document's pages mixed into its
     grid; the newest PDF wins.
  4. A scanned PDF lying on its side needed a click on every page: "Rotate all left / right".

- **`img2pdf` (tab 129, 3 bugs; engine kept — MuPDF; e2e 11 — was 9).**
  1. "Fit to image" laid every image out at 150 dpi, so a 300 dpi scan of an A4 page became a page twice the size
     of the paper; a file that states 150 dpi or more (MuPDF reads JFIF, PNG pHYs and EXIF) keeps its paper size, a
     photo (72 dpi stated, or nothing) stays at 150 dpi.
  2. Files come from a file dialog in its own order (Windows: the last one clicked first) and could only be moved one
     place at a time: "Sort by file name" (page-1, page-2 … page-10).
  3. The previews' object URLs were not released when the tab was left.

- **`pdf2img` (tab 130, 4 bugs; engine kept — MuPDF; unit `pdfpages` +3, e2e 10 — was 7).**
  1. A PDF opened during a conversion had its pages drawn under the old file's names (the loop read "the current file"
     at every page); a run keeps its own file, and a newer file ends it.
  2. A large page at 300 dpi (a 3000 pt poster: 12,500 px a side, 470 MB of pixels) could take the tab's memory; pages
     are drawn at most 16,384 px a side and 100 megapixels, and the tab names the pages drawn smaller.
  3. Names p1 … p12 sort as p1, p10, p11, p12, p2 by name; they are padded (p01 … p12) as the Doc Scanner's are.
  4. Leaving the tab during a conversion left it drawing pages; it stops.

- **`pdf-compress` (tab 131, 5 bugs; resizing → @jsquash/resize, docs/WASM-AUDIT.md 128; e2e 20 — was 15).**
  1. A PDF chosen while another was being compressed received the first one's result: its bytes were downloaded under
     the new file's name, with the new file's size in the "before → after" line. A run keeps its own file; a file
     chosen meanwhile ends it without a result.
  2. Leaving the tab during compression still downloaded the result afterwards; the run ends with the tab.
  3. An image with a colour-key mask (/Mask [min max …]: exact colours cut out) became a JPEG, whose colours are no
     longer exact — speckled holes; such images stay as they are.
  4. "Target size" turned anything under 20 KB into 20 without a word and read a KB as 1,024 bytes (a file just over
     an upload limit of 300,000 bytes could pass); a KB is 1,000 bytes now and under 20 is refused in words.
  5. "Scanned pages" drew a poster page at full size (the memory cap of PDF → Images applies now), and its warning did
     not say that links, bookmarks and form fields are lost too.

- **`pdf-sign` (tab 132, 6 bugs; engines kept — MuPDF, the canvas, imgproc; e2e 19 — was 12).**
  1. **The signature went on the page being looked at when saving**, not on the page it was put on: placed on page 1,
     saved while reading page 2 → page 2 signed. It belongs to its page now; elsewhere the tab says "Your signature is
     on page 1 — tap this page to move it here."
  2. A tap near the bottom edge put part of the signature, and the date under it, below the page; both are kept on
     the page (in the preview and, for pages of another shape with "every page", when saving).
  3. Strokes drawn before the pad got narrower (a smaller window, a phone turned) were cut off when more was drawn;
     they are scaled with the pad (about its middle).
  4. "Clear" did not stop a signature being made in the background (switching back to Draw remakes it): the cleared
     signature came back a moment later. Every newer stroke, text, photo or Clear wins.
  5. A typed name in a script font was drawn on a canvas with fixed margins (a swash could be cut); it is sized to the
     font's measured bounds — `typedSignature` in `signature.ts`, now also the Signature Maker's.
  6. A photo of blank paper said "Nothing to save yet — sign first"; "No ink was found in the photo …". The newest
     photo wins, and phones get a camera button beside a picker for a photo already taken.

- **`pdf-fill` (tab 133, 3 bugs; engine kept — MuPDF; unit `pdfpages` +1, e2e 17 — was 15).**
  1. A radio group with nothing chosen in the PDF showed its first option as chosen — and saved nothing; nothing is
     shown chosen until one is picked.
  2. "Type anywhere" invited "ticks ✓" but refused ✓ as "not Latin" (the old test typed a "v" instead); ✓ ✔ ✗ ✘ are
     drawn with ZapfDingbats (a standard PDF font) with a ToUnicode map, so that MuPDF, pypdf and poppler read them
     back as ✓ (without it MuPDF reads U+0013).
  3. A ₹ typed into a field is stored, but MuPDF draws fields with a built-in font of Latin, Greek and Cyrillic: the ₹
     comes out as a gap (also when flattened). Known limit, said in the tab after saving ("Rs." shows everywhere);
     giving the field an embedded Noto Sans did not change MuPDF's drawing (tried; 350 KB more). A ₹ in "type
     anywhere" text is refused with the same hint.

- **`pdf-unlock` (tab 134, 1 bug; MuPDF; unit `pdfpages` +1 — `signatureCount`; e2e 13 — was 12).**
  1. A digitally signed PDF (an e-Aadhaar is one — the tab's own example) was unlocked without a word, but the
     rewritten copy no longer proves the signature; the tab says so and to give the original where the signature
     matters (`signatureCount` in `src/lib/pdf.ts`: signature fields with a signature dictionary).
- **`pdf-protect` (tab 135, 2 bugs; MuPDF; e2e 17 — was 13).**
  1. The same for protecting a signed PDF.
  2. A password with ₹, an emoji or letters added to Unicode since 2003 is outside the tables the PDF standard's
     password preparation (SASLprep) uses: MuPDF and pypdf open the file (checked: accents, ₹, a space, "="), strict
     readers may not. The tab warns while such a password is typed.

- **`pdf2text` (tab 136, 4 bugs; MuPDF; e2e 11 — was 8).**
  1. A long PDF froze the tab while its text was made (every page at once, no word); page by page now, with progress,
     and a PDF chosen meanwhile wins.
  2. What was typed into a filled form was missing from the text (MuPDF's text leaves form widgets out); the values
     are listed under their page ("Form fields: Full name: Asha Rao …").
  3. "Keep the page layout (spacing, columns)" promised columns side by side; MuPDF's option keeps the spacing and the
     hyphens at line ends, nothing more — it is labelled so now.
  4. Copy and "Download .txt" of a PDF without text (a scan) copied nothing / saved an empty file; both say why.
  Also: two checks of the suite passed on an empty box (the text is made in the background now) — they wait for it.

- **`pdf-pagenum` (tab 137, 2 bugs; MuPDF; e2e 15 — was 11; `raceRun` / `makeLong` in `tests/lib/pdfannot.mjs`).**
  1. A PDF chosen while another was being numbered received the first one's pages under its own name (the run read
     "the current file" when saving); a run keeps its own file and a newer file ends it — `pageRun` in `src/tools/pdf.ts`,
     shared with the Watermark.
  2. Leaving the tab during a run still downloaded the result afterwards, and a long PDF froze the tab without a word;
     the run ends with the tab, shows "Page n of N…" and gives the page a breath every ten pages.
- **`pdf-watermark` (tab 138, 2 bugs; MuPDF; e2e 14 — was 10).**
  1. The same two, and worse: the page sizes were read from the PDF chosen meanwhile while the pages were stamped
     on the old one (a watermark placed for the wrong page size).
  2. As Page Numbers: the run ends with the tab; progress on long PDFs.

### Documents 2 — EPUB, sheets, Markdown, generators (20 Nov 2026 –)
- **`epub` (tab 139, 17 bugs; MuPDF + textcore's XY-cut + imgproc's ink regions; WASM-AUDIT 136; unit
  `tests/unit/pdf2epub.test.mjs` 64 (new: the engine in Node on its own engines, reading order held to poppler's
  `pdftotext` — `python3 scripts/make-epub-reference.py` — and to the generator's known order, epubcheck on the results);
  `xycut.test.mjs` 19 — was 11; e2e 48 — was 27; epubcheck 5.2.1 in both suites where installed; fixture
  `federal-register-3p.pdf`, public domain).** Found by a comparison on five real PDFs (WASM-AUDIT 136) and by reading:
  1. **Narrow gutters were not seen:** the XY-cut wanted 8 pt between columns; the Federal Register's are 7.5 pt, so
     its three columns were cut into rows and read across, line by line (55 % of the words in order → 94 %). The gutter
     is now 0.45 × the body text.
  2. **A stamp up the margin became "Column 1"** (arXiv's, the Federal Register's) and the real columns were numbered as
     one: text that runs up or down the page is kept apart (left out with the running headers, else a note at the end
     of the page), and the XY-cut numbers only real columns (three lines, a tenth of the page high; `minh`).
  3. **A line was as bold and as large as its first character** (MuPDF gives a line the font of its first span): a
     paragraph starting with "**Theorem 1.**" could become a heading, a drop cap made a line large. Spans are read
     (`preserve-spans`) and joined; a line takes the size and weight most of its characters have.
  4. **The running header and the page number came back as a picture:** once left out of the text, their ink counted
     as a figure (the Federal Register's header was a picture on every page).
  5. **A broken Unicode map made the page unreadable:** MuPDF passes U+FFFF through, which XML does not allow (Kindle,
     the preview and epubcheck refuse the page). Characters XML forbids and C1 controls are left out (`xmlText`).
  6. **One unreadable formula turned a whole column into a picture** (a line with U+FFFD — a maths font without a
     Unicode map): such lines are now pictures in their place; a column is a picture only when most of it is
     unreadable (GeoTopo: 3,561 → 3,773 words as text).
  7. **Body text was taken for headings** on a page that is mostly footnotes (the body size was the median, the
     footnotes' size; every body line was 1.18 × larger): the size of most characters, and more than three
     "heading" lines in a row are text.
  8. **The PDF's bookmarks were lost:** they are the contents now (nested; a bookmark of a page left out goes to the
     next page that is in), with a page list; the NCX gives bookmarks of one page one play order (epubcheck's rule).
  9. **Every EPUB said it was English:** the PDF's /Lang is used when it is a language tag (hyphenation and the
     dictionary on the Kindle follow it).
  10. **The tab froze during a conversion:** the text of all pages was read in one loop and pages without figures never
      paused (300 pages: 3.6 s without a frame); now a pause every 30 ms (longest gap 0.25 s) and progress for both
      passes ("Reading the text: page n of N…").
  11. **A conversion went on after another PDF was chosen** and its result came out under the new PDF's name (the name
      was read after the await); leaving the tab did not end it either. A conversion keeps its PDF and ends (`Stopped`)
      when a newer one is chosen or the tab is left.
  12. **The preview's pictures were never let go** (blob URLs): released with the next PDF, the next run and the tab.
  13. **Words made of i, v, x, l, c were page numbers** ("ill", "civil", "vivid" alone at the top or bottom of a page
      were removed): a page number must be a Roman numeral (xiv), digits, "Page n", "n of m" or "– n –".
  14. **Every page with a figure was drawn whole at up to 3 × the screen width** (Scribe: 5,580 × 7,221 px, 160 MB, to
      cut one figure out): MuPDF now draws just the figure at the size it is shown, within 32 megapixels; a figure
      across both columns is drawn as wide as the screen (it was drawn larger and shrunk).
  15. **A PDF without pages gave an EPUB with an empty spine** (not valid); refused in words. The summary said "1
      pages · 1 figures"; the file line "0 page".
  16. **A page whose text runs sideways** (/Rotate 90 over upright text, a table turned on the page) was read as columns
      of single words: the page is a picture.
  17. **The preview showed the lowest page numbers** instead of the first pages of the EPUB (a range like "5, 1-3").
  Also: the e2e suite's checks of responsiveness and of a newer PDF were run against the old code first (they fail
  there: 3.6 s, the old progress went on).
- **`sheet` (tab 140, 18 bugs; sheet.wasm rebuilt — calamine + rust_xlsxwriter + csv; WASM-AUDIT 137; unit
  `sheet.test.mjs` 120 — was 36 (every cell of five workbooks against **LibreOffice Calc**: `python3
  scripts/make-sheet-fixtures.py`, needs openpyxl and LibreOffice), new `sheetdata.test.mjs` 42; e2e 32 — was 17).**
  1. Excel's error values were written #DIV0, #NA, #NAME … (Debug text); now #DIV/0!, #N/A, #NAME? as Excel writes them.
  2. A duration past 24 hours was a time of day or a date: 30 hours showed 06:00:00, the 255:10:10 of base.xlsx
     "1900-01-10 15:10:10" — the hours now go on.
  3. Numbers showed their binary noise (0.1 + 0.2 = 0.30000000000000004) in the table, CSV and TSV; now 15 digits as
     Excel shows them (1E+21, 1.25E-7); booleans TRUE / FALSE in CSV too (they were "true").
  4. "Numbers stored as text → numbers" in .xlsx turned +91 phone numbers into 919876543210 and rounded 16 – 20 digit
     IDs; only what a double holds exactly becomes a number now (no +, no leading zero).
  5. JSON export: a repeated heading overwrote the column before it (Value, Value → one Value); cells beyond the
     header were dropped. Value, Value_2; the extra cells under their letters.
  6. JSON import rounded IDs of more than 15 digits (12345678901234567890 → …67000): kept as text (JSON.parse's source).
  7. CSV → JSON gave every number as a string: the option now also makes numeric columns numbers in JSON.
  8. A Windows-1252 CSV (what Excel on Windows saves) showed caf�; Excel's "Unicode Text" (UTF-16) was unreadable:
     decoded by its byte-order mark, as UTF-8 when valid, else Windows-1252 — said in the line under the table.
  9. The separator chosen for one file stuck to the next one; now each file is detected afresh (and the line says
     what was detected).
  10. The separator was guessed from character counts — a quoted comma in the header or a title line misled it; it
      is now guessed by reading the first 50 records as CSV with each candidate.
  11. "Excel" files that are web pages (bank statements) were shown as CSV garbage: their tables are read (colspan /
      rowspan on the grid, a layout table around them left out); Excel 2003 XML too (ss:Index, MergeAcross, types).
  12. A file that is not text (a PDF named .csv) was shown as garbage: refused in words.
  13. A filter over a big sheet looked up every shown row's number with indexOf (300,000 rows: seconds per key);
      numbers are kept while filtering, and a big sheet is filtered when the typing pauses.
  14. The newest file did not win: a big file chosen just before a small one replaced it when it finished.
  15. Excel's limits came out as Rust's error with 0-based coordinates ("cell 5,2: …"): now "Cell C6 of “x” holds 40000
      characters; an Excel cell holds at most 32,767", and the row / column limits likewise.
  16. Sheet names Excel refuses (the same name in another case, "History", an apostrophe at an end) failed the save or
      came out as SheetN silently: made unique and valid.
  17. Dates written as text (a CSV's 2026-11-20, an .xls → .xlsx copy) stayed text in the .xlsx: with the option they
      are Excel dates and times again.
  18. The sheet of a CSV was named "CSV" in the .xlsx: it is named after the file.
- **`markdown` (tab 141, 12 bugs; cmark-gfm; WASM-AUDIT 138; unit `markdown.test.mjs` 29 — was 26, one check runs the
  744 examples of the GFM spec files (`tests/fixtures/markdown/`, CC-BY-SA 4.0) and one 430 headings against
  github-slugger; e2e 46 — was 19).**
  1. **A footnote or a link to a heading took the app to its start page and the text was lost:** "#fn-1" in the
     address is no tab (hash routing). Links inside the document now scroll the preview pane; the address stays.
  2. **Ctrl+K in the editor** inserted a link and then the app's own Ctrl+K moved the focus to the search box: the
     app's shortcut leaves a key a tab has taken (`defaultPrevented`, src/main.ts).
  3. **Ctrl+P printed the whole app** (only the button switched to the preview); and the button dropped the print
     mode after one second, before a slow print preview (iOS) had read it. The browser's beforeprint / afterprint
     events switch it now, for every way of printing, and the tab removes them when it is left.
  4. **Pictures from other sites** were asked for, refused by the page's CSP (a security-policy violation each) and
     shown broken: the HTML is tidied in an inert document first; such a picture is a note with its description, and
     a line says why (the downloaded .html shows them).
  5. **The toolbar and the shortcuts could not be undone with Ctrl+Z** (setRangeText leaves no undo step): edits go
     through the browser's insertText.
  6. **A second press did not take formatting off:** Bold on bold text gave ****bold****, Heading on a heading
     "## ## Title", a numbered list numbered empty lines. Inline marks toggle (asterisk runs read as italic / bold),
     line formats come off when every line has them, another heading level is replaced, empty lines are skipped.
  7. **The word count counted the Markdown** (a link's address added words); it counts the rendered text, and an
     empty text has no "1 min read".
  8. **The .html's title** came from a regular expression on the source (a "# comment" in a code block won; a setext
     heading and closing #s were missed): the first rendered h1.
  9. **Links to headings went nowhere:** headings get GitHub's ids (in the preview with a prefix, in the .html as on
     GitHub).
  10. **A Windows-1252 .md showed U+FFFD**, CR LF stayed, and opening a file replaced the text with no way back: decoded
      as the CSV tab does, line ends LF, Ctrl+Z brings the text before back.
  11. **A file dropped on the editor was ignored** (the app keeps the browser from opening it in place of the page):
      it is opened.
  12. **A long document was rendered and counted on every key:** above 200,000 characters when the typing pauses.
- **`invoice` (tab 142, 7 bugs; MuPDF HTML + mathcore + zxing-wasm; WASM-AUDIT 139; e2e 29 — was 18; new unit
  `docgen.test.mjs` 19 for the three generators, rules in `src/lib/docrules.ts`).**
  1. **The UPI QR code wrote the UPI ID's @ as %40** — NPCI's linking specification keeps it as it is (the QR tab's
     rule since its hunt); the invoice now uses the QR tab's `upi()` (read back by zbar: `pa=shop@okaxis&…&am=1179.99`),
     and a code that cannot be made is said (it was left out without a word).
  2. A UPI ID that does not look like one was taken without a word: the QR tab's note under the box.
  3. A due date before the invoice date was printed without a word: said.
  4. **No link survived into any generated PDF** (the pages were drawn without them; MuPDF also read mailto: as a
     path): the business's e-mail is a mailto: link now — a fix in `htmlToPdf` for all three tabs.
  5. **The logo and the signature were lost through Save / Load details:** they go into the file (data: URLs).
  6. A download right after choosing a picture could be made without it (still being read): it waits.
  7. Leaving the tab while the preview waited still built a PDF afterwards: the tab's updates end with it.
- **`rent` (tab 143, 6 bugs; e2e 16 — was 9).**
  1. **Cash receipts ran onto empty pages:** with the revenue-stamp box three receipts did not fit an A4 page and each
     group of three spilled onto a second, empty page (60 receipts → 40 pages, every other one blank). Three a page
     when they fit, else two, else one — the same for a long address.
  2. **More than 36 months were cut off without a word:** up to 120 (ten years), beyond that refused in words.
  3. A last month before the first said "Choose the from and to months": it says what is wrong.
  4. No rent printed "₹ 0.00 (Rupees Zero Only)": refused ("Enter the monthly rent.").
  5. A PAN that is no PAN (five letters, four digits, a letter) was taken without a word: said.
  6. The signature image was lost through Save / Load details (as the invoice's pictures).
- **`resume` (tab 144, 6 bugs; e2e 12 — was 7).**
  1. **The e-mail address, the phone number and LinkedIn / GitHub were not links in the PDF:** mailto:, tel: and https:
     links (only those schemes; anything else stays text, quotes escaped — unit suite).
  2. **The photo was a PNG** (a photo as PNG is many times larger): JPEG, quality 85.
  3. A name with / or : gave a broken file name ("A/B-resume.pdf"): file names are made safe (`safeName`).
  4. **A download right after choosing the photo was saved without it** — the full run's flaky "photo included" was
     this race in the tab (the suite waited 600 ms): the download waits for the picture.
  5. The photo was lost through Save / Load details.
  6. Leaving the tab mid-update (as the invoice).

### Media › audio (20 Nov 2026 –)
- **`audio` (tab 145, 5 bugs; audio.wasm + mediabunny; WASM-AUDIT 142; e2e 23 — was 21; unit `audio.test.mjs` +2).**
  1. **Every file was decoded at the device's rate:** a plain AudioContext resamples while it decodes, so a 44.1 kHz
     file was shown as "48000 Hz" and its WAV / MP3 saved at 48 kHz. `decodeAudio` reads the file's rate (mediabunny,
     from the headers) and decodes at it (OfflineAudioContext): the trimmed WAV is now the file's own samples (the
     suite compares them sample for sample). Shared by the Noise Remover, Pitch & Speed, Speech to Text, Slideshow.
  2. The newest file (or recording) did not win: an older, slower decode replaced it.
  3. Microphone errors other than "denied" / "not found" came out as browser codes; a microphone in use by another
     program, one unplugged since it was chosen (the next try takes the default) and a blocked page are said in words.
  4. Nothing was left behind for a load that finished after the tab was left (guarded).
  5. Found by the full run: the recorder's pause check is timing-sensitive under a saturated machine (passes alone,
     twice) — recorded here, not changed.
- **`tts` (tab 146, 6 bugs; eSpeak + ONNX Runtime Web; WASM-AUDIT 143; e2e 16 — was 13).**
  1. **After Stop the Speak button stayed busy for good:** speak() waited for the worker's last word, which carried
     the stopped run's number and was ignored — Stop now ends the wait at once (found by the new "speak again after
     Stop" check; the old suite never pressed Speak after Stop).
  2. **A Speak during a run started a second run on the same ONNX session at once:** the worker queues runs; a
     cancelled one ends at its next sentence.
  3. **The sentence shown as being read was the one just made** — ahead of the sound when the voice is made faster
     than real time: each sentence is shown when it starts to play; Stop clears it.
  4. A system voice that failed (removed, busy) left Stop up and said nothing: said, buttons restored.
  5. A .txt from Notepad (Windows-1252) was read aloud with U+FFFD in it; UTF-16 too: decoded as the CSV tab does; a
     file that is not text is refused.
  6. The model download assumed Content-Length: a server that compresses the file (more bytes than announced)
     overflowed the buffer — it grows now.
- **`noise` (tab 147, 11 bugs; RNNoise 0.2 — now Jitsi's build — + audio.wasm; WASM-AUDIT 144; e2e 25 — was 12; unit
  `rnnoise.test.mjs` 26 — was 10, `audio.test.mjs` +4).** First found while checking the shared decoding: at strength
  0 % the result was no longer the input for files not at 48 kHz (resampled twice) — mixed at the file's rate now.
  1. **Our RNNoise was not the release's standard computation:** compiled without configure, it ran the network on the
     model's float weights — the release's debugging option — 0.12 dB off at the first frame, 2.4 dB at the worst,
     and four times the download. Replaced by Jitsi's build, which equals the native release frame for frame
     (`scripts/make-rnnoise-reference.sh`; the unit suite holds every frame to 0.02 dB and every voice probability to
     0.001).
  2. **Save right after choosing another file saved the previous file's sound under the new name** (the "ready" flag
     was not reset); Save now waits for the file just chosen.
  3. **Every move of the Strength slider cleaned the whole recording again** (minutes for a long one): the worker keeps
     the input and the cleaned sound, a new strength is only mixed (`a_mix2`); 50 % is the exact middle, 0 % the file.
  4. A new file kept the previous file's selection (2 – 5 s of the last file was applied to the next).
  5. The newest file did not win: an older, slower decode replaced it.
  6. A file chosen while a long one was being cleaned waited for the long one (the worker finished the stale job):
     the stale job is ended.
  7. The share of speech was read from the first channel only: a voice on the right channel of a stereo file was
     "speech in 0 %". Each 10 ms frame takes the larger voice probability of the channels.
  8. A failed download of the engine stayed failed until the tab was reopened (a rejected promise was kept).
  9. Save after a failed cleaning saved what the waveform held from before, or failed with a TypeError: refused with
     the reason.
  10. **16-bit WAV (every audio tab): a file opened and saved unchanged lost a step on every loud sample** (written ×32767,
      read back ÷32768; −32768 became −32767). Chromium reads 16-bit PCM as s ÷ 32767 above zero and s ÷ 32768 below,
      Firefox and Safari ÷ 32768 for both: the page finds the rule once (one sample decoded) and the writer inverts it —
      checked for all 65,536 values under both rules; the Recorder's and the Noise Remover's suites compare exactly.
  11. The waveform editor could draw an older sound's peaks over a newer sound when two were set at once (shared).
  - Under load: with three audio suites in one headless browser, Chromium's MediaRecorder sometimes ignored `pause()`
    (the WebM held 66 unbroken 60 ms packets, 3.9 s, for 2.6 s of recording; ffprobe). Never alone, never under four
    busy CPU loops; the harness's re-run alone covers it (`E2E_NO_RETRY=1` shows it).
- **`pitch` (tab 148, 8 bugs; Signalsmith Stretch replaces our WSOLA — WASM-AUDIT 145; e2e 18 — was 11; unit
  `audio.test.mjs` without the WSOLA cases).**
  1. **Music came out smeared:** WSOLA left −30 to −36 dB of stray energy around a chord (Signalsmith −37 to −47 dB).
  2. **Save right after choosing another file saved the previous file's result under the new name** ("ready" not reset).
  3. Every slider step during a processing queued a whole processing of its own (a long file took one per step): one
     rendering at a time now, the newest settings rendered after it.
  4. A selection was lost at every change; at another speed it now follows the same passage (× old ÷ new tempo).
  5. The newest file did not win.
  6. Save after a failed processing saved what was left on the waveform, or failed with a TypeError: refused with the
     reason.
  7. A file that is no sound emptied the status line while the open file stayed.
  8. A processing that ended after the tab was left still touched the page.
  - Found while writing it (not shipped): the coalescing promise (`busy ||= (async () => …)()`) cleared itself before
    the assignment when there was nothing to render and stayed settled for good — `await null` first; the suite's
    first slider check caught it.
- **`stt` (tab 149, 11 bugs; whisper.cpp 1.8.3, our build, stays — WASM-AUDIT 146; whisper.wasm rebuilt; e2e 19 — was 11).**
  1. **The names and terms stopped guiding the spelling after a minute or two:** whisper.cpp keeps the prompt at the head
     of its rolling context and pushes it out after ~224 tokens — at 83 s into a meeting "Zentrixa … Anvika
     Raghunathan" came out "Zentrixor … Amvika Raganathan". `carry_initial_prompt` keeps it in every window.
  2. **A new file left the previous transcript on screen:** its .txt / .srt / .vtt took the new file's name and its
     segments played the new file. A new file clears it.
  3. A new file chosen during a transcription let it run on, and its result appeared under the new file: it is ended.
  4. The newest file did not win; Transcribe could be pressed while a new file was being read (it transcribed the old).
  5. **Memory:** the page decoded at the file's rate and the worker resampled — an hour of 48 kHz stereo was 1.4 GB on
     the page. Decoded straight to 16 kHz now (`decodeAudio(blob, 16000)`), a third; the player keeps the file.
  6. A recording without speech showed an empty transcript and "0 segments": "no speech was found in this recording".
  7. **The model download wrote past its buffer** when a server sent more bytes than its HEAD announced (compression):
     the buffer grows (checked with a route that announces 1,000 bytes).
  8. A dropped connection said "Failed to fetch" / "network error": "Could not download … — check the connection";
     a stream cut halfway is "interrupted".
  9. A long hint was cut by Whisper (223 tokens, the end kept) without a word: a note from 60 words.
  10. Leaving while a file was being read made a blob URL after the tab was gone.
  11. The Settings note claimed nothing about long recordings; it now says the names guide the whole recording (true
      with 1; whisper.cpp drops prompts for the last 5 s — recorded in WASM-AUDIT 146).

Media › video (20 Nov 2026 –)
- **`video` (tab 150, 8 bugs; WebCodecs + mediabunny + @mediabunny/aac-encoder — WASM-AUDIT 147; e2e 30 — was 16).**
  1. **The sound of the MP4 was Opus where the browser has no AAC encoder (Linux Chromium, Firefox)** — "H.264, plays
     everywhere" with a sound many players drop. AAC by mediabunny's WebAssembly encoder (ffprobe reads it back).
  2. **A WebM's Vorbis was kept inside the MP4** (mediabunny allows it; few players play it) — the old check only looked
     at the box's name. Only AAC and MP3 are copied; the rest becomes AAC at its own bitrate (128 – 256 kbps).
  3. **"To a size" with a target above the file's size made the video bigger** (the bitrate followed the target): it
     never goes above the original's own bitrate, and the result says the video was already under.
  4. A target of 0 MB, a blank or a minus was taken as 1 MB without a word: refused.
  5. A new file chosen during a compression changed the file and the settings under it (its retry encoded the new
     file at the old bitrate): the running one is ended, a run keeps its own file.
  6. Cancel between the size mode's retries did nothing (the next try started).
  7. The newest file did not win; a file that is no video emptied the line of the one still open.
  8. The notes said "50.0 MB" for a target of 50 MB: the target as chosen.
- **`slideshow` (tab 151, 5 bugs; same engines — WASM-AUDIT 148; e2e 19 — was 15).**
  1. **The music was Opus inside the MP4** where the browser has no AAC encoder: AAC (ffprobe), and the result says it.
  2. **A photo removed while the video was being made failed it** (its closed bitmap was drawn): photos are let go
     after the video.
  3. **Settings and photos changed during the making were read live** — a shape changed halfway drew the rest of the
     frames for another shape, a photo added or moved jumped in: a video is made from a copy taken when it starts.
  4. The newest music did not win (a slower file chosen first replaced it); a file without sound was accepted.
  5. A video that finished after the tab was left still touched the page.
- **`ffmpeg` (tab 152, 5 bugs; ffmpeg.wasm stays — WASM-AUDIT 149 with the libav.js check; e2e +3 checks).**
  1. **A new file chosen during a job left the job running:** the new file's probe reset the job's log (a failure then
     showed the probe's lines) and the outputs took the new file's name. The job is ended ("Stopped: a new file was
     chosen"); outputs are named after the file the job ran on.
  2. A second file or added clips probed during a job did the same: probes wait for the job.
  3. Stop showed "called FFmpeg.terminate()" in red besides "Stopped": "Stopped." and no error.
  4. A job ended by leaving the tab raised an error toast on the next page.
  5. A zip of several outputs was named after the file chosen last.
- **`screencast` (tab 153, 4 bugs; e2e +4 checks).**
  1. **The sound of an MP4 recording was Opus on Linux Chromium** (its recorder has no AAC): re-encoded to AAC as the
     recording is finished, the picture copied (ffprobe reads AAC).
  2. **A second press of Start during the countdown started a second recorder** (both wrote into one file): disabled.
  3. Sharing ended during the countdown: the recording then started on nothing (TypeError) — said, and the next Start
     asks again.
  4. Leaving the tab during the countdown started a recording on a tab that was gone.
- **`screenshot` (tab 154, 4 bugs; e2e +4 checks).**
  1. **Every shot left a copy of the shared screen running** (a cloned track never stopped): after "Stop sharing" the
     screen stayed shared. Each copy is stopped (the suite counts them).
  2. **Every shot of a visit was kept as raw pixels** (33 MB a 4K shot, no limit): shots not shown are kept as lossless
     PNG and decoded again when opened (pixel for pixel the same file saved).
  3. Sharing stopped during the countdown: "Could not capture: Cannot read properties of null" — said in words.
  4. Another share could be started during the countdown (the shot then had no picture): disabled.
- **`youtube` (tab 155, 6 bugs; unit `ytclip.test.mjs` 41 — new; e2e +2 checks).**
  1. **A link to another video after the player was loaded kept the old player:** "Record clip" recorded the old
     video for the new times. The player goes and is loaded again; other times of the same video keep it.
  2. Editing the link during a recording changed where it stopped and its file name: a recording keeps its clip.
  3. "Record clip" could be pressed again during a recording (a second share and recorder).
  4. The sound of the MP4 was Opus on Linux Chromium: AAC (as Screencast).
  5. Times were written "0:60" (59.996 s): rounded first.
  6. "1:60" was read as two minutes: seconds and minutes above 59 are refused.
- **`ffmpeg`, once more (the solo run of its suite, 70 / 71).** The note "Stopped: a new file was chosen (…)" showed for a
  moment only: the new file's probe started FFmpeg again, and the loader cleared the status line when it was ready. It
  now clears only its own words. (The "reverse" check that failed in the loaded run of six suites passes alone.)
- **Test fix, `slideshow`:** "the music chosen last stays" read the first card whose text holds "music" — the photos card,
  whose summary line says "music 0:02" — so it never saw the Music card: the locator is the card titled "Music", polled.

### Software › terminal (20 Nov 2026)
- **`terminal` (tab 156, 3 bugs; BusyBox 1.38.0 stays — WASM-AUDIT 153; v86 left out by the owner; e2e +2 checks).**
  1. **A crashed shell left the terminal dead:** its worker ran out of memory (a huge `yes | head`) and every later
     command waited for ever. The worker is started again with a line that says so (the files of the old one are gone).
  2. The file panel said "File error (44)": its errors in words ("no such file or folder (removed or renamed meanwhile?)",
     "not a folder", "already there" …).
  3. Ctrl+C while a command runs did nothing, without a word: the status line says a running command cannot be
     interrupted in a browser tab (the page has no way into a synchronous WebAssembly call without shared memory,
     which GitHub Pages cannot enable) and stops by itself after 60 s.

### Everyday (20 Nov 2026) — stopwatch, countdown, pomodoro, interval, dice, coin, rng, picker, teams
- **The timers (tabs 157 – 160; no engine — the browser's clocks and Web Audio, WASM-AUDIT 154).** Shared engine in
  `src/tools/everyday.ts`: `timerNow()`, `runner()`, `wakeLock()`, `unlockAudio()`.
  1. **The alarm rang only when the tab was looked at:** Countdown, Pomodoro and Interval moved on in animation frames,
     which a background tab never draws. Now one timeout per planned end, all set at Start (a timeout set by a timeout
     is "chained" — Chrome runs those once a minute after five minutes in the background), a 1 s interval, and the
     moment the tab is shown. The suite switches frames and our interval off and the alarm still comes on time.
  2. **Pomodoro / Interval drifted:** a step began when the end of the step before was *noticed*. Back in the tab after a
     while away, the break started only then. Steps now end at their planned times; after a sleep, one beep for the last.
  3. **A laptop's sleep was left out** (performance.now() — and the browser's timeouts — stand still during sleep on macOS
     and Linux): a 25-minute timer rang 25 awake minutes later, a stopwatch left the night out. `timerNow()` counts the
     wall clock running ahead by more than a second as sleep (a clock set back changes nothing).
  4. **The screen wake lock was never asked for again** after the tab had been hidden (the browser lets it go then) —
     the screen went dark for the rest of the run; a lock arriving after a quick Start → Pause was kept.
  5. The alarm's audio was opened by the alarm itself — from a timer, where Safari plays no sound: it is opened in the
     Start tap. It was never closed: closed when the tab is left.
  6. **A setting changed during a run stopped the timer and went back to step 1** (a break made longer during a focus lost
     the focus, silently). The step being timed now stays with the time spent in it; one made shorter than that ends
     now; a step that no longer exists gives way to the one at its place; a timer not started shows the new plan.
  7. Countdown: more than 24.8 days overflowed the browser's timeout (it fires at once): at most 99:59:59, said.
  8. The end-of-run alarm sounded over the last step's beeps (990 Hz and 880 Hz at once): it follows them.
  9. Stopwatch: Lap pressed twice while stopped added a lap of 00:00.00.
  10. The tab's title stood still in the background (Countdown); Pomodoro and Interval show time and step there too.
  11. Interval: "Get ready" could not be changed (10 s always): a slider, 0 – 60 s (0 leaves the step out).
- **`dice`, `coin` (161, 162; engine → libsodium.js, WASM-AUDIT 155).** Coin: a side that came up again showed nothing
  happening (the CSS class was put back unchanged, so the spin did not run) — the spin is restarted every flip. Coin
  fetches its engine with the first flip; Dice rolls at open.
- **`rng` (163, 4 bugs).** Ranges above 2³² said "Range too large" (ten-digit numbers): up to 2⁵³ now, 53 random bits
  drawn again when they fall in the incomplete block; numbers beyond 2⁵³ − 1 (which a double cannot hold exactly) are
  refused; an empty Min or Max was read as 0; "1.2 to 1.8" said "Max must be ≥ min" — "There is no whole number…".
- **`picker` (164, 1 bug).** "How many" 1.5 picked one item but numbered it "1.".
- **`teams` (165, 2 bugs).** "Sharma, Rahul" on its own line became two people (every comma split): once there is more
  than one line, a line is one name. A team count of 0 or an empty box made 2 teams silently: asked for.

### Device (20 Nov 2026) — webcam, mic, speaker, keyboard, pixels, touch, screen, level, compass, soundmeter, ruler
- **`webcam`, `mic`, `soundmeter` (166, 167, 175; one gate per tab, `mediaGate` in `src/tools/device.ts`).**
  1. **Two requests while the browser was still asking left the first stream running** (Start and a resolution, Start
     and Record, a device chosen) — and a stream that arrived after the tab was left was never stopped: the camera light
     stayed on. The newest request wins; a late stream is stopped at once (`_media.mjs` got `__gumDelay` to show it).
  2. Microphone: Record pressed twice ran two recordings; a recording that ended after the tab was left played anyway;
     its object URLs were never freed.
  3. A camera / microphone busy in another app, or gone, said the browser's bare error: in words; one that stops by
     itself (unplugged) is said.
  4. The audio engine was opened after the permission question — Safari keeps it suspended then (no meter): opened in
     the tap.
  5. Sound Meter: the "avg" was the mean of the dB values (71 dB for a quiet and a loud second): the energy average
     (Leq, 78 dB), as sound level meters give it; a new calibration offset left min / avg / max at the old one.
- **`speaker` (168, 3 bugs).** Stop cut the tone off (a click) — 20 ms fade; the sweep started and ended with a click;
  Stop left the voice speaking.
- **`keyboard` (169, 3 bugs).** Delete, Home, End, Page Up / Down, Insert, Print Screen, Scroll Lock, Pause and the number
  pad were not drawn (a laptop's Delete key could not be checked); keys on no drawing (the ISO key, F13 …) are named; a key
  held while the window lost the focus (Alt+Tab) showed as stuck.
- **`touch` (171, 1 bug).** The line kept "1 touch" after the finger lifted.
- **`screen` (172, 4 bugs; unit `sensors.test.mjs`).** "Windows 15.0.0" on Windows 11 (client hints number Windows
  their own way: 13 and above is 11); WebGPU "Available" wherever `navigator.gpu` existed, also without an adapter; the
  refresh rate counted from before the first frame ("~59 Hz" on 60 Hz screens) — the median gap of the frames' own time
  stamps; every resize started another 60-frame measurement and the sizes shown were those of its start.
- **`level` (173, 3 bugs).** In landscape the bubble ran along the wrong axis (the tilt is now turned by the screen's
  rotation, `screenTilt`); the two numbers were not named; Start twice showed the no-sensor warning twice.
- **`compass` (174, 5 bugs).** 360 − alpha is right only for a phone lying flat in portrait: held upright it ignored gamma
  (330° shown for 310°), in landscape it was 90° off. `headingOf` works it out from the whole orientation — the screen's
  top, or the back camera's direction when upright — held in the unit suite to geometry and to the W3C spec's own
  example function. iPhone: + window.orientation in landscape; Safari's heading is magnetic north (caniuse's notes on
  `webkitCompassHeading`) — the tab said "true north". The no-data warning twice (as Level).
- **`pixels`, `ruler` (170, 176):** reviewed, nothing found.

### App shell (20 Nov 2026)
- **2 bugs; e2e `shell` +2 checks (68).**
  1. **Touch targets under 44 px on phones** (the owner's rule): the search box was 40 px tall, the category tabs 36,
     the tool tabs 34, the tool page's star 42, a card's star 32. The search box is 44 px on phones; the tabs and the
     cards' stars take taps over 44 px through an invisible hit area that reaches into the row's padding (the pills and
     the rows keep their size: a pseudo-element placed from inside the 1 px border, so 6 px of inset is 5 beyond the
     pill); the tool page's star is 44 px. The suite measures each hit area with `elementFromPoint`.
  2. **The phone's search box said "Search 170+ tools…"** — a phone offers 112 (PC-only tools are not shown there):
     the placeholder counts the tools this device can open (also on PCs, with the "/" hint).

### Cross-cutting sweeps (20 Nov 2026) — every tab at once, after the per-tab pass
The owner asked for more thoroughness: checks that look at every tab the same way, catching what one suite per tab
cannot. Three new suites; each fails on the build before its fixes.
- **`tests/e2e/touch-targets.e2e.mjs`** (new; the CSS named it but it did not exist) — every tab a phone offers, as it
  opens: the hit area of every visible control (buttons, links, selects, text boxes, switches, chips, fold-outs, tabs,
  radios) measured with `elementFromPoint` from its centre, each scrolled to the middle first; ≥ 44 × 44 px; sliders
  ≥ 44 px tall; no sideways scroll. Found: the "Microphone options" / "Or record with the microphone" fold-outs of
  Audio Recorder, Speech to Text and Noise Remover at 34 px (their own rule beat the phone rule).
- **`tests/e2e/a11y.e2e.mjs`** (new) — axe-core 4.14 (Deque's checker, test-only devDependency) with the WCAG 2.0 / 2.1
  / 2.2 A and AA rules on every page: desktop light and dark (173 pages each), phone dark (113). Found and fixed:
  1. **Field hints at 3.1 : 1** (WCAG asks 4.5 : 1 of small text) on 20 tabs, also in the dark theme (4.2 : 1): a `--hint`
     colour per theme (5.0 / 5.3 : 1); `--faint` stays for icons and graphics.
  2. **Passport's background chips white in the dark theme** with the theme's light text (1.2 : 1): they used `--card`,
     never defined. New unit `tests/unit/css-vars.test.mjs`: every custom property used is defined; every light colour
     token has a dark value. Two more undefined variables found by it (a hover colour, the code panes' background).
  3. **Markdown:** cmark-gfm writes a fenced block's language as `<pre lang="js">` (GitHub's way) — `lang` names the
     human language, so a screen reader switched its voice to "js": it becomes `class="language-js"` (preview and
     .html). Task-list checkboxes had no names.
  4. Selects without names (Mock Data's types, Markdown Table's alignments); `select()` takes a label now.
  5. Periodic Table: the names did not contain the visible "2 He" (WCAG 2.5.3, voice control); Bitwise: "A bit 0" →
     "A bit 0: 1".
  6. GST Invoice / Rent / Resume: `aria-label` on a plain div (a region now) and a preview that scrolls beside the form
     but could not take the keyboard's focus.
  7. Python and bc output: `aria-label` on a `<pre>` without a role (a log now); the recorder's level meter without a
     value; the calculator's DEG / RAD toggle 22 px tall (WCAG 2.2: 24).
- **FFmpeg, found by its solo runs (tab 152, 2 more bugs).** Stop — or a new file — while FFmpeg was still loading
  ended nothing: the job went on after the load and ran to the end. Each job now has a token that Stop and a new file
  take away, checked after every step; the worker is ended only inside a command. And a new file during a command: its
  probe loads a new FFmpeg, whose loader wrote over the "Stopped: a new file was chosen" note and cleared it. A script
  checked all four orders; the suite has checks for both.
- **Second look at the tabs where the first pass found nothing:**
  1. **Dead Pixel Test on an iPhone** (Safari makes only videos full screen): the hint said "Esc to exit" and taps went
     round for ever — the panel could be left only with Back. Without full screen a tap on the last colour ends the
     test. The resting mouse pointer hid pixels: it hides after 1.5 s.
  2. **Ruler:** a calibrated ruler grew and shrank with the browser's zoom (a CSS pixel changes size): it keeps its size
     in device pixels (a 2× zoom emulated through DevTools in the suite) and says so.
  3. **Dice:** a screen reader heard nothing after Roll: the roll in words, announced. Random Number, List Picker and
     Team Splitter announce their results too.
- **`tests/e2e/junk-files.e2e.mjs`** (new) — every tab with a file picker (71) is given an empty file and 2 KB of random
  bytes named like the file it asks for (photo.jpg, doc.pdf, data.csv …): no tab may throw. Found and fixed:
  1. **Ten text tabs read files with `File.text()`** (Python, Patch, Log Viewer, YAML, jq, SQL Formatter, Code Formatter,
     JSON → Types, JSON Diff, JSON Schema): a binary file went into the editor as garbage, and a file saved by Notepad or
     Excel in Windows-1252 turned "café" into "caf�". New `src/lib/textfile.ts` (`textOf` / `readTextFile`: UTF-16 by
     its mark, UTF-8 when valid, else Windows-1252; NUL bytes → "photo.jpg is not a text file — …"), shared with the
     CSV tab; unit `textfile.test.mjs` (11).
  2. **QR & Barcode Scanner:** a file that is no picture came back from zxing as one failed result and was listed as an
     empty code with a Copy button — said now ("… is not a picture this browser can read").
  3. **FFmpeg:** a file with no video, sound or subtitles was found out only when a job failed — said as it is read,
     with FFmpeg's reason.
- **Probes over every tab (scripts, not suites — they found nothing to fix):** a 360 px phone (no sideways scroll on
  any tab); every tab left 40 ms after it opens, 173 times in a row (no error, no worker left behind); the keyboard's
  focus on every control of every desktop tab (each Tab stop looks different from the same control unfocused — the
  boxes with a unit beside them draw their ring on the wrapper; the calendar button inside a date box gets Chromium's
  own ring, which a page cannot restyle).
- **Half a megabyte pasted into the text box of every tab** (probe: the longest task the page runs afterwards):
  1. **Rent Receipt froze for over 40 s**: every receipt repeats the address, and MuPDF laid the pasted text out on the
     main thread again and again. Every box of the GST Invoice, Rent Receipt and Resume Builder has a length now (200
     characters a line, 2,000 a text area, 500 an address, 400 the resume's links), said under the box when it is
     reached; a details file is cut the same way (never inside an emoji: `cutText` in `src/lib/docrules.ts`), and the
     rows (items, jobs …) stop at 100 — a file with more keeps the first 100 and says so. Rent e2e +3, invoice +4,
     docgen unit +6.
  2. **Morse Code crashed** ("Maximum call stack size exceeded", nothing shown): the result's letter groups went into
     the box with one spread call. It shows the first 20,000 characters, cut between two groups and said; Copy gives
     all. Play set up every tone before the first sounded (days of sound for a book): it plays the first hour, and
     lengths read in hours ("1234 min 5 s" before). e2e +7, unit +5.
  3. **Unicode Inspector held the page 2.6 s on every keystroke** (dozens of regular expressions a character): each
     different character is looked up once; a text over 200,000 characters waits for a pause in the typing. e2e +2.
  Not ours: a real paste of that size is slow in Chromium itself — `insertText` of 100 KB into a bare text box in an
  empty page takes 5 s (quadratic), so the probe sets the value and measures what the tab does with it.
- **100 KB pasted into every one-line box of every tab** (the same probe):
  1. **Mock Data froze** (over 40 s): a 100 KB field name made 8 MB of JSON with 100 KB lines, which the output box
     could not lay out. Names take 64 characters (PostgreSQL 63, MySQL 64), the table name 128, a list to pick from
     2,000; the box shows the first 10 lakh characters (cut at a line, said) and Copy and Download give all of it —
     even a legitimate 2 MB result (1,000 rows of long text) took 50 s to show before. e2e +3.
  2. **Markdown Table:** every keystroke in a cell measured every cell's width again — 450 ms a key in a 5,000-row
     sheet with Hindi text and emoji, then a 2.1 s task. Widths are remembered; a big table's Markdown follows when
     the typing pauses (Download lays it out first). e2e +2.
- **Every phone tab with the phone turned sideways** (844 × 390): no sideways scroll, no bottom bar taller than a third
  of the screen — nothing to fix.
- **What a tab keeps after it is left:** a result shown from a blob URL keeps its file in memory until that URL is let
  go — for good, if the tab never does it. Every tab that makes them was read: **PDF → Images kept every page's
  picture** after the tab was left (its cleanup ended the run but not the result list). The harness now records
  every blob URL each page makes and lets go, with the tab it was made on (`released(page, id)` in `tests/e2e.mjs`;
  downloads' own URLs, let go 30 s after the click, and zip.js's worker code are not counted), and the suites of the
  sixteen tabs that make them check it on leaving: pdf2img, video, slideshow, screencast, youtube, heic, batch,
  img2pdf, scanner, mic, formphoto, watermark, epub, graphviz, stt, pdf-sign.
- **Every tab with its engine's download refused** (a dropped connection: .wasm, vendor/, models/, data/ and fonts) —
  new suite `tests/e2e/engine-download.e2e.mjs`. Twelve tabs that start their engine as they open (JSON, Base64, JWT,
  XML, JSON → Types, JSON Diff, SQL Formatter, Terminal, JSON Schema, Base Encoder, Binary Decoder, QR Generator) left
  the failure uncaught: a page error, and a tab that did nothing without a word. Resume Builder printed Emscripten's
  "Aborted(both async and sync fetching of the wasm failed). Build with -sASSERTIONS for more info." The shell now
  catches a download failure nothing else caught and says it on the tab once, with "Try again" (a reload — a failed
  module stays failed for the page); `errMsg` words Emscripten's abort as the failed download it is. The other tabs
  already said it (the shell's "Could not load this tool", or their own line: Word Counter, Case, Diff, jq, Graphviz…).
- **Spreading a big list into one call** (the Morse crash, searched for in all the code): `push(...x)` and
  `Math.max(...x)` overflow V8's call stack past about 150,000 items. Three places could get there: **Create Zip** (a
  folder of 150,000 files — a project with node_modules — was never added; the first 500 are listed now, the rest
  counted), **Extract Archive** ("Save all to a folder" on an archive with 150,000 files in one folder; the walk keeps one
  list — `src/lib/fswalk.ts`, unit-tested with a folder of 1,000,000 files) and **Markdown Table** (a 160,000-row CSV).
  The other spreads are over bounded lists (1,000 regex matches, a dozen diff rows, dice, devices, chosen PDFs).
- **Reduced motion** (the reader's system setting): the dice still spun in, toasts slid up, transitions slid and the
  Markdown preview and the Photo Dictionary scrolled smoothly. All stop under `prefers-reduced-motion`; the busy
  spinners and the indeterminate bar keep turning (they say "working"), more slowly. Dice e2e +1.
- **Other time zones** (the suites are written in UTC; the owner lives in IST): the harness takes `E2E_TZ=<zone>`; the
  36 suites of tabs with dates and times (Date Calculator, Due Date, Epoch, Countdown, Pomodoro, Interval, Stopwatch,
  Time Zone, Sleep, EMI, SIP, FD, PPF, EPF, NPS, Prepayment, GST Invoice, Rent, Resume, cron, jq, JWT, X.509, EXIF,
  Python, SQLite, CSV / Excel, Log Viewer, Mock Data, TOTP, UUID, Create Zip, the calculator …) passed in
  Asia/Kolkata and in America/Los_Angeles: 1,426 / 1,426 checks each — nothing to fix.
- **A 120-character file name without spaces** in every phone tab's file picker (a real photo, PDF, MP3, MP4, CSV, JSON
  or text file under that name): nothing wider than the screen, no errors — nothing to fix.
- **Timers left running after a tab is left** (probe: every tab opened, its main button pressed, then left; intervals,
  timeouts of 2 s and more, animation-frame loops still going): nothing but Screen Info's 3 s race against a WebGPU
  adapter that never answers (a one-shot that does nothing once the tab is gone) — nothing to fix.
- **Static checks over all the code (nothing to fix):** every listener a tab adds to `window` / `document` (keys,
  paste, resize, orientation, print, messages, visibility) is removed by its cleanup, and every tab using the shared
  image picker disposes it; every worker is tracked (`trackWorker`) or ended by its tab (the terminal); browser
  storage is read and written inside try/catch; the only HTML written from data is zint's SVG (it escapes the text:
  a Code 128 of `a<b>&c <img …>` shows as text) and Mermaid's (its strict mode sanitises), and the CSP forbids inline
  scripts anyway.
- **Unit suites after all this:** 21,756 / 21,756 assertions in 101 suites.
- **Favorites:** site data cleared in another browser tab left the stars here (the storage listener looked only at the
  favorites key); shell e2e +1.
- **The complete e2e run** (on the build before these sweeps): 6,537 / 6,540 checks in 190 suites. Three checks failed
  twice: PDF Protect's and PDF Unlock's notes about a signed PDF and the Everyday smoke suite's coin were read once,
  at once, after the action — races of the tests under load, which wait now. FFmpeg: the Stop check pressed Stop 1.5 s
  after Run, but "Clean up a grainy video" takes 1.6 s on a warm engine — Stop was gone; the check now waits until
  FFmpeg is working (on the longer Stabilise job).
- **The complete e2e run on the new build:** 6,596 / 6,597 checks in 192 suites. Two checks failed under load and passed
  when run again alone (a timing check of the Python tab's output, a tone still playing after 2 s). One failed twice:
- **FFmpeg after a long session — a fault of the test browser, not of the tab.** At "Stop while FFmpeg loads", after
  about 60 jobs on one FFmpeg, Stop ending a command and Run starting a new FFmpeg, the page crashed: Chromium's
  renderer received signal 11 (SEGV_ACCERR) inside its own compiled code, at the same offset every time — 4 runs of 4
  with Playwright's headless shell (Chrome for Testing 153.0.8010.12; read with `DEBUG=pw:browser
  E2E_CHROME_ARGS="--enable-logging=stderr --v=0"`). A page's JavaScript and WebAssembly cannot make the browser
  segfault. Not in short sessions (10 Stop / reload cycles; 10 warm-up jobs and 4 rounds); a 2 s pause before the new
  FFmpeg did not help (reverted). **The full Chromium build** (`E2E_CHANNEL=chromium`, new headless mode, close to
  Chrome) runs the same long session without a crash: 72 / 72 with `E2E_FF_SAME_PAGE=1` (the Stop checks on the long
  session's page). Its one failure before was the check's fixed 12 s: after the long session the new FFmpeg took
  longer to load — the check now waits up to 60 s for "Stopped." and watches 5 s more for any output or "Working"
  (stronger: a job going on after the load would now be seen). The suite runs its Stop checks on a fresh page in the
  headless shell (72 / 72); the checks are the same.
- **So the complete e2e run is green**: 192 suites, every check passing (the two load flakes pass alone).
- **Complete unit suites** after all this: 21,731 assertions in 99 suites, all green.
- **YouTube Clip — found by the owner (20 Nov 2026).** The yt-dlp command the tab writes failed on the owner's Kubuntu
  with "HTTP error 403 Forbidden": Ubuntu's apt yt-dlp (2026.03.17, eight months old) and no JavaScript runtime
  ("No supported JavaScript runtime could be found … YouTube extraction without a JS runtime has been deprecated"). Since
  November 2025 yt-dlp needs Deno (or Node 22+ / QuickJS with `--js-runtimes`) for YouTube, and YouTube refuses old
  versions — the tab said neither. Now: what each system needs under the download button (`needsHint` in
  `src/lib/ytdlp.ts`) and what the two messages mean beside the command (`TROUBLE_403`). ytdlp unit +8, youtube e2e +2;
  the command itself was right and is unchanged.
- **Ubuntu 26.04's sha256sum — found by GitHub's build machine (20 Nov 2026).** The Pages build stopped at one unit check
  ("a backslash in a name is escaped as sha256sum expects"): GitHub's `ubuntu-latest` is now Ubuntu 26.04, whose
  `sha256sum` is uutils coreutils 0.10.0 (the Rust rewrite). It writes GNU's escaped line for a name with a backslash
  (`\<hash>  back\\slash.txt`) but cannot read one, not even its own ("no properly formatted checksum lines found" —
  checked with the package from the Ubuntu archive). BusyBox's `sha256sum`, the Terminal tab's, cannot either: a list
  from the Hash tab with such a name could not be checked in our own Terminal (it found neither the checksum nor the
  file). GNU reads a line without the leading backslash literally, so the Hash tab now writes such a name as it is and
  escapes only a line break, which cannot go on a line any other way. hash unit +7: the list checked by the installed
  `sha256sum`, whichever it is (the check names it); the Terminal's BusyBox checks it; a line break escaped exactly as
  `sha256sum` writes it (GNU's `-c` checks it — uutils reads no escaped line at all). Run with uutils 0.10.0 in front on
  the PATH: green. Unit suites: 21,763 / 21,763.
- **OCR camera — owner request (20 Nov 2026).** "Take a photo with the camera if it's on the phone, or with the webcam if
  it's on the PC": the PC had no camera at all, phones only the native camera input. Now one live view for both
  (`liveCamera` in `src/lib/livecam.ts`, shared): the back camera / the webcam, Switch (front camera; another webcam),
  Snap, Cancel. Found while building it, in the patterns other camera tabs use: a camera that answers after the person
  moved on (a file chosen, the tab left, the permission question still open) must be stopped at once; the live view's
  top slid under the sticky tab rows and its buttons below a phone's fixed bar (`scrollIntoView` knows neither —
  `reveal()` in `src/ui.ts`); on a 390 px phone Snap / Switch camera / Cancel wrapped (Switch is the camera symbol
  there, Snap the wide button). OCR e2e 24 → 56: a stand-in camera shows a sentence and what Snap takes is read
  (two webcams, each its own sentence; the phone's back and front camera), constraints, tracks stopped after Snap /
  Cancel / a file / leaving / a late answer / a camera that stops by itself, refusals in words, layout on the phone.
- **Camera in every tab that takes a picture — owner request (20 Nov 2026).** "In all apps that offer to upload an image,
  also add the option of taking a photo …": the camera is built into the shared pickers (`imageInput`, and `imagePicker`
  for tabs that read files) — 25 pickers in 20 tabs (CLAUDE.md §3 "Camera in every tab that takes a picture"). Found
  on the way: a camera left open in a box that another mode hides would run on unseen (now a ResizeObserver closes it);
  two cameras of one tab could both be open (one at a time now — an iPhone cannot hold two); a phone tab's fixed
  action bar covered Snap (it steps aside while a camera is open); the phones' native camera inputs (Doc Scanner,
  Signature Maker, Sign PDF) only worked on phones and left the page — replaced. New sweep `camera.e2e.mjs` (36): the
  camera beside every picture picker on PC and phone (a new picker without one fails), the snapped photo reaching
  every tab, several photos, modes, leaving; the OCR suite's test of a file chosen during the camera had a race of its
  own (fixed: it waits for the file's picture). The affected suites' run: 30 suites, 1,124 / 1,130 — six suites
  (Background Remover, Cartoonizer, Blur & Redact, Invoice, Rent, Resume) read "the first polite live region" as the
  tab's status line and found the camera's, which now comes first on the page: the camera's line is `role="status"`
  (the same announcement), and the six pass (267 / 267 with camera, OCR and a11y). FFmpeg 72 / 72, lazy, a11y, touch
  targets, junk files, no-external, engine-download, shell: green. Unit suites: 21,757 / 21,757.
  **Then (owner, 21 Nov 2026): "i can't see the take a photo thingie for ffmpeg … and yes, also add it for exif too".**
  FFmpeg's webcam was only in the picture box of three tasks, which shows after a video is chosen — now also beside the
  main picker (the snapped photo is the file to work on); EXIF / Photo Info has the camera and says what a photo taken
  in the browser carries (nothing). The sweep's EXEMPT list is down to the SVG Optimizer; camera 38 / 38, EXIF 33 / 33.
- **PDF → EPUB, the owner's test PDFs (21 Nov 2026).** The owner's rule: what stands side by side is read one after
  another, each piece under "Page N, part K"; then the strict rule for pictures (none dropped, each kept exactly, no OCR
  of any sort). Five pairs the owner made with the old tab (AJUR_January_2016p5, 2611.25554v1, another_one, test_1,
  test_2 — kept in the session's scratchpad `epub-owner/`) were converted and read page by page against the original.
  Found and fixed (each with a unit check, `pdf2epub.test.mjs` 64 → 94, `xycut.test.mjs` 19 → 33, e2e 48 → 52):
  columns labelled instead of laid out as parts; tables in an arXiv paper read cell by cell as columns; a table cut by
  the page; a plot's frame taken for a table; a "table" across both columns from a line of the other column beside a
  formula's pieces (test_2 pp. 5, 7 — the columns then read row by row); a contents page whose page numbers became
  columns of their own and whose short rows became a table (test_2 p. 1, another_one p. 7); display equations in pieces
  (numerator / denominator, a big Σ whose MuPDF box is too short, limits in small type, pieces of one row 2 em apart, a
  fraction set in the text font beside it), drawn twice (two groups that grew into each other), labels doubled or taken
  from the other column, a list item's next line made a picture; formulas in a line as text soup; "mc 2" (a rise MuPDF's
  origin hides); "Gr¨obner", "a̸ = 0", "˙q", "ˇSmejkal" (TeX's accents and slashes); a chess font read as "KQRNBp"; an
  epigraph read inside the right-hand column, cutting a sentence; a diagram's label left outside it; AJUR's footnote
  separator drawn twice; a footer logo, full-page pictures and a scanned page's picture left out (the strict rule); the
  OCR layer of a scan used as the text (now the scan is kept as its picture). Heap corruption found on the way: a
  JavaScript MuPDF device run over a display list (mupdf.js keeps and drops its packed paths) — the device runs over the
  page. Checked independently (`scratchpad/epubfix/piccheck.mjs`): every page of the five PDFs that draws a picture has
  one in the EPUB; a JPEG drawn on its own is in the EPUB byte for byte (the arXiv paper's JPEGs are halves of composed
  figures, drawn together as the page shows them).
- **TTS offline (21 Nov 2026) — found while building the Offline mode, each run here on the CPU.** sherpa-onnx's Kokoro
  front end left out every word its lexicon lacks ("Chakraborty", "SuperTools", numbers; sherpa-onnx 2.x removed eSpeak
  altogether — its issue #4139) → hexgrad's own pipeline (misaki + eSpeak NG), which speaks every word. Kokoro's
  pipeline: spaCy's model pins spaCy 3.7, whose thinc 8.2 is built against numpy 1 (numpy 2 → "dtype size changed") →
  numpy 1.26.4 pinned; misaki would pip-install the spaCy model from GitHub → the same model from Hugging Face, handed to
  spacy.load by its folder. Parler-TTS: sentencepiece 0.2.3's protobuf code needs protobuf 5, the audio codec's package
  forbids it (ImportError `runtime_version`) → sentencepiece 0.2.0. XTTS-v2: coqui-tts refuses to start without
  torchaudio and torchcodec, and torchcodec decodes through FFmpeg installed on the system → coqui-tts[codec] and the
  clip read with librosa. Hugging Face answers with 429 (rate limit) when nobody is signed in and many requests come
  at once — and fetching two files of a large repository (Piper's voices, Kyutai's clips: thousands of files) listed
  the whole repository, page after page, first → files named exactly are now fetched one by one (`fetch()` in
  driver.py); huggingface_hub waits and retries the rest. A gated model refused (no token, conditions not
  accepted) now ends the engine with a sentence instead of a traceback. Tests: unit `offline-tts.test.mjs` (scripts:
  bash -n, Base64 parts back byte for byte, shell text inert; with OFFLINE_TTS_E2E=1 the Linux script runs for real),
  `offline-tts-plan.test.mjs` 70 (catalogue against VCTK's list and sherpa-onnx's copies of the speaker maps, every voice
  in one script, driver.py's text pieces), e2e `tts-offline.e2e.mjs` 31 (the scripts downloaded and read back).
  Labels checked against the voices themselves (median pitch by pYIN of a sample of every voice that was run): XTTS-v2's
  studio names suggested the wrong sex for 13 of 58 voices → they are described by pitch; goonj's "Kabir" has a woman's
  pitch → its sex left unsaid. The Indian samples were sent to the owner to choose by ear.
  Candidates checked and left for later: MeloTTS (its PyPI package 0.1.1 needs torch < 2.0, no Python 3.12), Chatterbox
  (pins torch 2.6.0 and gradio), Indic-Speak (gated, 7 GB, its inference code unreadable without access), Veena, Maya 2,
  Orpheus (GPU-sized), ZONOS3-Mini (an Indian accent with a dose — on the processor only through its C++ tool).
- **Screencast — area recordings were black (21 Nov 2026; found answering the owner's "only the rectangular area becomes
  the full screen of the video?").** The suite checked only the size of an area recording. A pixel check (a canvas
  "screen": red around four colours) showed every pixel 0/0/0: `new VideoFrame(frame, { visibleRect })` is encoded as
  black for BGRA frames — Chrome's usual kind for screens — while Chromium's test screen sends I420, where it works.
  Fixed: drawn onto an OffscreenCanvas of the rectangle's size. Four pipelines compared (pass-through, visibleRect,
  drawImage, copyTo) on BGRA and I420 sources: only visibleRect failed, on BGRA. Checks: e2e +2 (the rectangle's
  pixels at 1:1, eight points; Chromium's own screen not black).
- **Screencast / Screenshot — the mouse pointer (owner, 21 Nov 2026: "add an option to exclude the mouse", "include the
  mouse exclude option in the screenshot app also").** Screencast had none; Screenshot had one that did nothing when
  changed during a share (Chrome keeps a live track's `cursor`: applyConstraints leaves it). Both: the setting is asked
  for when sharing starts, a change on an open share ends it (also while the picker is open — the share that comes back
  would have the old setting), the status says what the browser reports, locked while recording / during the countdown.
  Screencast's sound switch had the same fault (fixed the same way), its frame rate is applied to the open share. Also:
  a share ended while its picture was loading left the tab waiting (both tabs). Checks: Screencast e2e +9, Screenshot +5
  (the constraint asked for, each wording of the report, the ended share, the locks).
- **TTS offline — Indic Parler-TTS refused the owner's token (21 Nov 2026).** "Hugging Face did not let this computer
  download ai4bharat/indic-parler-tts …" came after the engine's programs were installed, and could not say why. The
  three causes look alike from the download (401 / 403 "GatedRepo"): a token Hugging Face does not know (whoami: "Invalid
  username or password"), an account that has not accepted the model's conditions, a fine-grained token not allowed to
  read gated models. Fixed: the script checks the token right after it is given (driver.py `--check-access`, with
  huggingface-hub only — seconds, before any engine) and `access_help` names the case by `whoami` (the account's name,
  the token's kind) with what to do; a later refusal in `fetch` says the same; the libraries' SyntaxWarnings (audiotools'
  docstrings) and FutureWarnings no longer show. Checks: unit plan +6 (the three cases and an open model with a stand-in
  huggingface_hub; fetch; the warnings filter against a control), offline-tts +6 (the check's place in both scripts, a
  refusal stops before any engine, an accepted token goes on). Run here against Hugging Face itself: no token, a wrong
  token and an open model gave the right answers (an account with a token is not available in the sandbox).
- **TTS offline — a first run looked stuck (owner, 21 Nov 2026).** The owner ran a script with one Parler-TTS voice; it
  printed "== Parler-TTS: 1 voice" and then nothing for minutes — "Is this stuck or is this taking time because the model
  is big?" It was neither: uv ran with `--quiet`, so the download of PyTorch and Parler-TTS's packages (about 0.8 GB, 3 GB
  with an NVIDIA card) showed nothing, and the model's 3.8 GB came after. Fixed: no `--quiet` (uv's bars show, in Linux's
  and Windows' scripts), a line under each heading with what its first run downloads (`firstRunNote`, from `runsOf`: the
  sums equal the tab's totals), driver.py's "The programs are ready; starting." and "Downloading <repo>: <files>". Checks:
  unit offline-tts +5 (no --quiet; the line in both scripts, ASCII on Windows; printed before uv starts), plan +5 (PyTorch
  counted with the first engine that needs it and with Chatterbox's own, sums). A real run here in a pseudo-terminal showed
  uv's progress, the driver's lines and Hugging Face's bars. Also: Qwen3-TTS has no speed control (the 1.7B's pace
  instruction moved it 5 %; the 1.7B CustomVoice now run here — Whisper read Ryan and Serena back, WER 0.15 on the time
  "9:30" only).
- **TTS offline, round 2 (21 Nov 2026; owner: "include them all") — found while adding twelve engines, each run here on
  the CPU where the disk allowed; every voice run was read back by Whisper small.en (word error rate against the text),
  its median pitch measured (pYIN) and its accent heard by SpeechBrain's CommonAccent model (13 of 13 of its own reference
  recordings named right).** sherpa-onnx's MeloTTS spelled out every word its dictionary lacks and dropped every digit →
  `spoken()` writes numbers, money, times, ordinals, dates and titles in words ("Dr" alone was "drive"), and the missing
  words are pronounced by g2p_en's network; importing g2p_en downloads NLTK data, which NLTK 3.10 refuses through a proxy
  (SSRF guard) → its predict() ported (`G2pNet`), giving g2p_en's own phonemes on every test word. Qwen3-TTS VoiceDesign:
  descriptions of a light, mild or strong Indian accent, a South Indian one and RP all came out North American (US or
  Canada first for ten of ten) → its voices are described by sex, age and manner only and promise no accent. OmniVoice's
  accents do come through (Indian first for three of four Indian voices, third for the fourth; Australian, British,
  American first for theirs). Qwen's named speakers sound North American in English whatever their native language →
  filed under "accent not documented", the native language in the label. Bark's presets: sex from each preset's own
  reference audio (its EnCodec codes decoded with facebook/encodec_24khz, then pitch) — no generation needed; three
  English and three Hindi presets sit in the overlap and are "a middle voice". Bark small generating 20 presets beside
  another run did not finish one in 8 minutes (to run alone). Pocket TTS falls back silently to the model without voice
  cloning when the gated one is refused → driver.py makes the catalogue voices first and then says why the recorded ones
  cannot be made. Chatterbox pins PyTorch 2.6 → the planner counts a second PyTorch for it. A model not run here is
  tagged in the tab with the reason. The Vinith check of the e2e suite matched five voices once the other cloning
  engines had the same recordings → it ticks XTTS's by its id.
- **Photo Dictionary on a phone (owner, 21 Nov 2026: "it has to work extremely well on my phone, especially when I take
  pictures of my Kindle"; to-do #6 item 5) — measured, then fixed.** A test set made for it (`scripts/make-kindle-photos.py`:
  a Kindle Paperwhite page in four fonts, Comfortaa among them, or a newspaper; the camera's still or a video frame; tilt,
  focus, noise, glare, moiré) read by the app's own engine in Node (`scripts/measure-ocr.mjs`). Found: (1) **the Kindle's
  black body, the table and the hand were read with the page** — the clean-up divided the dark body by itself and
  Tesseract's layout broke on it: 28 % of the words read right over 24 photos, 0 % on several; the page is now found and
  straightened first (`src/lib/pagecrop.ts`, imgproc `p_page_quad`): most photos read in the high 90s (a Comfortaa still
  0 → 93 %, a video frame 0 → 97 %, a newspaper still 31 → 86 %). (2) **The Doc Scanner's outline takes the largest bright
  region** — on a light desk that is the desk around the Kindle: the reading tabs have their own finder (the cleanest
  quadrilateral not running off the photo; the light area inside a dark body, which also holds when a lamp's glare joins
  the screen to the desk). (3) **A phone's Snap was one frame of the live video** (about 1920 × 1080: the text of a Kindle
  page held at arm's length is a few pixels high) — Snap now takes the camera's still where the browser can
  (ImageCapture, Android Chrome), turned to the live picture's way round, with continuous autofocus. Checks: unit
  pagecrop 19; e2e photodict +9 (the still read and not the frame, its size asked for, autofocus, the camera off, "Save
  this photo" gives the still, a still turned, refused → the frame, no ImageCapture → the frame); camera 39 and OCR 57
  unchanged. Left: small text with glare, small text in a video frame, newspaper columns, the OCR tab (to-do #9).
- **TTS offline — the Indian accents ranked (owner, 21 Nov 2026: "ranked all the Indian accents in order of increasing
  Indian accent thickness … name the model … a kind of text pop-up").** Every Indian voice that runs here read the same
  two British sentences (`scripts/accent-survey/run.py`) and SpeechBrain's CommonAccent classifier scored each recording
  (raw scores: its softmax over cosines is nearly flat). Found on the way: **XTTS-v2 failed at import — coqui-tts 0.28.0
  imports `six` without declaring it** (a user's run would have stopped the same way) → `six==1.17.0` in its packages
  (committed before); Bark small makes a preset in about 100 s after its first, slow one (the earlier note "did not
  finish in 8 minutes" was the download and a shared processor). The pop-up: a button beside the accent groups, a dialog
  (Esc, the backdrop and Close end it; the focus goes back), 63 voices with a tick that chooses the voice; the 71 voices
  not measured folded under one line (the first layout left room for three rows of the ranking — seen on a screenshot).
  Checks: unit offline-tts-plan 134 (every Indian voice once, lightest first, each catalogue number worked out again from
  the raw scores, the thresholds), e2e tts-offline 47 (the order, the model names, the folded list, a tick chooses the
  voice and unticks it, Esc and the focus, axe on the dialog in light and dark).
- **OCR tab on a phone (owner, 21 Nov 2026: "just like the photo dictionary, the OCR app should also work really well from
  my phone"; to-do #9).** The OCR tab's clean-up had the Photo Dictionary's fault: on a photo of a Kindle the black body
  was divided by itself — the still in Noto Sans read 1 % of its words with the clean-up and 81 % without it. Now the
  page is straightened first (shown in place of the photo, so the unsure words sit on what was read) and the same still
  reads 99 %, a video frame 97 %. Found while adding it: **a screenshot's white panel would be taken for the page** (the
  finder sees a light quadrilateral in a dark app) → a picture with more than a fifth of it exactly one colour (imgproc
  `p_flat_share`; a camera has noise everywhere) is read as it is; and `p_flat_share` itself overflowed (long is 32 bits
  in WebAssembly — the share came out negative; caught by the new unit check). Checks: unit pagecrop 22 (camera noise in
  the synthetic photos; a screenshot left alone), e2e ocr 63 (+6: the two Kindle fixtures held to their own words, the
  unsure words inside the page, the clean-up off reads less, a screenshot not cut), photodict 92 (+3: a Kindle still and
  a video frame find 90 % / 80 % of the uncommon words of a clean copy of the same page).
- **A photo too soft to read: said, not passed off (21 Nov 2026; to-do #6 item 5, #9).** What is left after the
  straightening was measured on three sets of generated photos: the photos that still read badly are out of focus, shaken
  (the generator's hand shake streaks 12 – 36 px of a 4032 px still) or hold text a few pixels high (a Kindle at arm's
  length in a 1080p video frame). Neither Tesseract with any clean-up (sharpening, upscaling, Sauvola) nor PaddleOCR's
  newest models read them (docs/WASM-AUDIT.md, tab 122). Tesseract's confidence tells them apart: sharp photos read at
  94 – 95 %, every reading below 60 % had most of its words wrong. So **the Photo Dictionary says "The text reads poorly …
  snap again"** (or "Only n words were read …" when a page gave fewer than 25) above its list, and the OCR tab adds it to
  its line. Found on the way: **the suite's Kindle checks could read the result of the photo before** (the status line
  still showed it until the new photo was decoded, so the check compared a clean copy with itself — it passed, but proved
  nothing) → the line is emptied before each photo and the checks still pass on their own result; **Tesseract's own
  diagnostics reached the console as errors** ("Line cannot be recognized!!" on a blurred photo) → its `debug_file` is
  /dev/null (no result changes — measured). Checks: e2e photodict 96 (+4: no hint on the two good photos, the hint on a
  blurred frame — `tests/fixtures/images/kindle-soft.jpg` — and gone with the next photo), ocr 64 (+1, and no hint on the
  good photos).
- **TTS offline: PyTorch's build did not fit the PC (21 Nov 2026; to-do #7).** The scripts set `UV_TORCH_BACKEND=auto` to
  get the CUDA build of PyTorch with an NVIDIA card and the processor's without one, and ran each engine with
  `uv run --with …` — but `uv run` takes no torch backend (uv 0.13.9: only `uv pip` and `uv tool run` do; the variable
  was ignored). So every Linux PC got PyPI's default build — CUDA, with about 4 GB of NVIDIA libraries and Triton —
  whether or not it has a graphics card, and a Windows PC with one got the processor's build (PyPI's default there).
  Found when this sandbox (no graphics card) held 4 GB of CUDA wheels after the OmniVoice test. Now each engine has its
  own environment, `envs/<engine>`, made once with `uv venv` + `uv pip install` (which takes the backend; Python itself
  is installed first with its download shown, `uv venv` is quiet); a `.pins` file holds the pins it was made with, new
  pins make it again, and a later run starts at once. PowerShell: `EnvFor` returns the environment's python.exe, uv's
  lines go to the screen (`| Out-Host`), and "not found" from `uv python find` is no error (`$ErrorActionPreference`
  Continue around it). Checked here: the MMS voice through the generated script → `torch 2.15.0+cpu`, no NVIDIA
  package, a WAV and an MP3; the second run installs nothing; Piper through the real script (OFFLINE_TTS_E2E=1).
  Tests: unit offline-tts 49 (+5: the engines installed with `uv pip`, not `uv run`; the Windows function; each
  environment made once and kept; new pins make it again; an engine name that is no folder name refused; a stand-in uv
  that makes a stand-in python), offline-tts-plan 134 (each engine runs from its own environment); e2e tts-offline 47.
- **TTS offline: Kyutai TTS 1.6B (21 Nov 2026; to-do #7).** The engine (moshi 0.2.13, its own PyTorch 2.9) with 601
  voices, one for every recording of kyutai/tts-voices with an embedding for the model. Found while adding it:
  - **Kyutai's VCTK embeddings exist only for `pNNN_023.wav`**, not for the `_enhanced` clips XTTS-v2 uses: the
    generator takes the voices from the repository's file list and stops on a recording without its embedding.
  - **Recordings in another language were filed by an English accent.** CommonAccent knows only accents of English, so
    de Gaulle's appeal (French) came out "heard as English (England)" and a French donation "nearest: Indian". Whisper
    base (pinned) now names each undescribed recording's language (`scripts/accent-survey/languages.py`): 25 of the 237
    are surely another language (16 Spanish, 7 French, 1 Malay, 1 Hindi) and are filed as its speakers — the Hindi one
    under Indian, the rest under other accents. Below 0.8 the language decides nothing (Whisper says "Latin" or
    "Yoruba" for many accented English recordings).
  - **Labels read "heard as English (England) English"**: now "accent heard in our test: English (England)".
  - **VCTK's remarks were in the labels** ("(Text and mic2 files unavailable)", "(new speaker, more data would be
    released …)") — of Kyutai's p315 and s5 and of Piper's p280 and s5: the region drops what is in brackets.
  - On a processor it needs about 16 GB of memory (measured 15 GB in float32): said in the engine's note.
  Tests: unit offline-tts-plan 147 (+13: a voice for each recording with an embedding, the Freesound clips left out;
  VCTK's accent, sex and age as VCTK's list gives them; the filing of every undescribed recording worked out again from
  the raw survey; the French recordings and the Hindi one; EARS and Expresso personal use; the pace mapping), e2e
  tts-offline 48 (the counts follow the catalogue; a voice ticked by its id — the label of Piper's p376 is Kyutai's too).
- **Photo Dictionary and OCR: a photo taken with the phone held sideways could not be read (21 Nov 2026; owner, to-do
  #11).** Neither tab asked which way up the text stood: a phone turned to landscape (either hand) — its screen locked
  upright, or a still that came the sensor's way round — handed Tesseract lines running up the picture, and it read
  nothing ("it can't understand a thing"). The OCR tab's old rescue (a reading below 60 % tried turned the three other
  ways) cost three readings and did not fire when the sideways reading was confidently wrong; the Photo Dictionary had
  none. Now imgproc's `p_text_turns` (own C: the lines' axis from each letter's nearest neighbour, the top from the
  letters that rise above the x-height against those below the baseline) and `src/lib/upright.ts` set the page upright
  before it is read in both tabs; where only the axis is clear, a small copy is read both ways round. Also found: a
  first version took the median of an even count as its upper middle value, so the band of a line differed by a pixel
  between a page and the same page upside down — on soft photos that tipped the count (exact medians now; the four
  ways round give mirrored counts). Tests: unit `textturns.test.mjs` 36 (four real photos × four turns, the whole photo
  and the page found in it; a blank sheet, a disc, a tiny picture: nothing to say); e2e Photo Dictionary 103 (the Kindle
  photo turned 90° / 270° / 180°: 90 %+ of the upright photo's uncommon words and the line says how it was turned; a
  phone still lying across the picture, either way; a still turned upside down by the tab's own turn to the live
  picture's shape), OCR 67 (the Kindle photo turned three ways: 95 %+ of its words read right).
- **Photo Dictionary and OCR: the sideways fix turned upright photos over (21 Nov 2026; found while adding photos at any
  angle — owner: "especially on the phone, when I click it at different angles").** Measuring the new levelling on the 24
  Kindle and newspaper photos of `scripts/make-kindle-photos.py` (`scripts/measure-ocr.mjs`, now with `--tilt DEG` and a
  `level` step) showed the turn of to-do #11, live for a few hours, spoiling upright photos: on a soft photo the letters
  run together into words, and the letter-based check took a sepia still for upside down (6 letters rising against 37
  dropping: 98.4 % of its words read → 2.0 %) and a Comfortaa video frame for sideways (80.2 % → 0 %); three more were given
  the wrong axis (word blobs stand closer to the line below than to the next word). The small slants it measured did not
  follow the picture (a page turned −1.5 … +3° still measured 1.3 – 1.8°). Now every turn and levelling is a suggestion
  tried by reading (`uprightByReading` in `src/lib/upright.ts`): the picture as it is and each suggestion are read on their
  middle (at most 1,000 px a side, at the picture's own scale), scored by the words read right as the OCR's confidence puts
  them, and a change kept only above 1.15 × as it is + 3 words; only "upright and level" skips the reading. Also found on
  the way: the quick reading of a copy made smaller could not read a whole photo's small text either way round (a 40°
  photo kept as it was); the average confidence missed a sideways page the OCR read in a few places at 85 % (34 words of
  451 — now the count of words decides: 92 against 190); levelling below 5° is left to Tesseract; and the e2e and measuring
  photos turned on a canvas of another colour outlined the old frame, which the page finder took for the page (they are
  turned on their own ground with a camera's noise now). Result: level photos read exactly as before the levelling (67.0 %),
  turned 25° 53.9 → 61.9 %, −35° 46.1 → 57.8 %, a quarter 55.8 → 63.5 %. Tests: unit `textturns.test.mjs` 73 (a reader with set
  answers: a wrong suggestion refused, a right one kept, a sideways page read confidently in places still turned); e2e OCR
  76 and Photo Dictionary 114 — the two spoiled photos are fixtures now (`kindle-blur.jpg`, `kindle-comfortaa.jpg`: read as
  they stand), the Kindle photo turned 30° / −40°, a close-up of its screen turned 20° / −25° (`tests/e2e/_tilt.mjs`).
  Then (the same day): **the lines' direction and slant from projection profiles** (`p_text_lines`, own C: the direction
  with the sharpest profile of the ink projected across it) — it gave the axis of all 112 straightened pages (28 photos
  × 4 orientations), where the letters missed several soft ones, and measures a turn exactly (8.0°, 15.0°, 35.0°); a
  first version always found 45° (whole-pixel bins alias at that angle: each pixel is shared between two bins now). Its
  own up / down (the ink just outside the x-height band of the average line) was right less often than the letters', so
  a turn is taken without reading only when the two agree on "upright" (never wrong on the set); when they see the lines
  run different ways (a desk's stripes in a whole photo) each one's direction and slant is tried. 700 px quick readings
  instead of 1,000 saved 13 % of the time and decided worse (a soft upright photo 89 → 60 %): kept at 1,000. Result:
  level 67.0 %, 25° 63.0 %, −35° 59.3 %, a quarter 66.0 %, upside down 65.8 % (the page alone: 67.0 / 53.9 / 46.1 / 55.8 /
  1.8 %). Tests: unit imgproc (a made-up page at known angles and in four orientations), textturns 74 (a reader that
  knows the page); e2e OCR 76, Photo Dictionary 114.
- **TTS offline: XTTS-v2 broke on every fresh install — a library released the same day (21 Nov 2026; to-do #7).** The
  survey of XTTS's new Indian voices stopped at its first voice: `'NoneType' object has no attribute 'get_seq_length'`
  in coqui-tts's GPT step. coqui-tts 0.28.0 asks only for transformers ≥ 4.57; transformers 5.24.0, out that day, changed
  what the model's first step gets. Every PC making XTTS's (or SYSPIN's — the same package) environment from then on got
  it. Pinned transformers 5.23.0 for both (a studio voice and a recorded one speak again), and more: **every engine now
  installs with a lock** — the exact version of every package (`scripts/make-offline-tts-locks.py`, `uv pip compile
  --universal`) given to uv as constraints, PyTorch's build still uv's choice — so a release can no longer break an
  engine on the owner's PC. Tests: unit offline-tts 55 (the lock written and passed with `-c` in both scripts; the same
  lock keeps the environment, a new one remakes it; a line that is no requirement refused) and, with OFFLINE_TTS_E2E=1,
  the real Linux script installing exactly the lock's versions of Piper and speaking; offline-tts-plan 168 (every
  engine's lock holds its own pins, PyTorch without a build, no NVIDIA libraries).
- **TTS offline: every engine run here with its lock — Chatterbox could not start anywhere (21 Nov 2026; to-do #7).**
  `scripts/accent-survey/smoke.py` makes each engine's environment as the tab's scripts do (its packages, its lock as
  constraints, PyTorch's processor build) and has it speak one sentence. All passed — Bark (full), VoxCPM2, VibeVoice
  1.5B, Veena and F5-TTS run here for the first time — except Chatterbox and Chatterbox Turbo, which failed twice:
  **its lock asked for two versions of PyTorch at once** (torch 2.6.0 and 2.15.0, torchaudio 2.6.0 and 2.11.1, each line
  without a marker: `uv pip compile --universal` writes a line per platform it splits on, some of them for platforms no
  script runs on — uv refused the constraints on every PC) → the lock maker keeps only the lines whose marker fits a
  platform the scripts serve (Python 3.12 on Linux and Windows, x86-64 and ARM64) and stops on two versions left without a
  marker; and then **every run stopped at start: `'NoneType' object is not callable`** — its watermark, resemble-perth
  1.0.1 (chatterbox-tts pins it), imports `pkg_resources`, which setuptools 82 removed, and swallows the ImportError
  (the watermarker class is None) → setuptools 81.0.0, the last with pkg_resources, is one of the engine's packages.
  Both would have stopped the owner's run; with them fixed, Chatterbox and Turbo speak (5 s of speech each). Tests: unit
  offline-tts-plan 169 (+1: no lock asks for two versions of a package without a marker).
- **Regex Tester flavours: six faults found while building them (21 Nov 2026; to-do #8).** (1) **A request waited
  behind a stuck worker for ever**: the time limit of a request was reset by the next one, so a runaway pattern held the
  worker and the tab showed an old answer — the limit belongs to the request being matched (`running` / `sent` in
  `src/tools/text.ts`), and when it fires for an older one the newest runs in a fresh worker. (2) **Python's regex module
  trapped in WebAssembly** on `Pattern.groupindex`, pickling, `capturesdict()`, `allcaptures()`, `allspans()`: five
  functions declared with fewer parameters than CPython calls them with (native code does not notice, WebAssembly checks
  every indirect call) → `wasm/python/regex-wasm.patch`. (3) **TeaVM: an empty `Map.copyOf` traps in `get()`**
  ("remainder by zero") — Java's `${x}` for a group the pattern does not have → `Pattern.namedGroups()` patched in
  `wasm/javaregex/prepare.py`. (4) **TeaVM: integer division by zero traps** where Java throws ArithmeticException →
  `src/lib/regex/java.ts` gives a new instance after any trap, and says so. (5) **.NET waited for ever in the worker**:
  `dotnet.js` runs as a worker's "sidecar" only when the worker has no `onmessage` handler → `globalThis.dotnetSidecar =
  true` first. (6) **Matches found from the end were highlighted in the wrong places** (the regex module's r, .NET's r:
  the highlighter took the list in the order the engine gave it) → laid out by position; the table keeps the engine's
  order. Each has a test: unit regex-flavours / python, e2e regex-flavours / regex.
- **Windows / Linux (21 Nov 2026; to-do #13).** The first runs of the Windows check (`.github/workflows/windows.yml`,
  Google Chrome on GitHub's Windows runner) and the review: (1) **the repository could not be checked out on Windows** —
  `public/data/dict/con.json` and `prn.json` (CON and PRN are device names there, whatever the extension) → `con_.json`,
  `prn_.json` (`shardFile()` in `src/lib/dictionary.ts`, the same rule in `scripts/build-dict.mjs`); `tests/unit/repo-paths`
  refuses device names, < > : " \ | ? *, trailing dots and spaces, case-only clashes. (2) **`npm run build` stopped on
  Windows**: `scripts/gen-icons.mjs` took a folder as `new URL(…).pathname` (`/D:/a/…` → `D:\D:\a\…`); 59 such places
  (the script and 49 test files) → `fileURLToPath`. (3) **Text files as Windows programs save them**: the Hash tab read a
  checksum list with `File.text()` (UTF-8 only) — Windows PowerShell 5.1 writes `> SHA256SUMS` in UTF-16, which became
  garbage and was hashed as a file; Sodium Encrypt did not recognise its encrypted text in a UTF-16 .txt (Notepad's
  "Unicode") → both through `textOf`. (4) **X11 / Wayland**: Screenshot's countdown window "stays on top" — not on
  Wayland, which leaves that to the desktop (said there now); Screen Info says what a page is not told on Wayland.
  `tests/e2e/os.e2e.mjs` opens all 172 PC tabs as Windows (user agent and client hints), X11 and Wayland.
  Then: (5) **Extract Archive's "Save all to a folder"** wrote every name as it is in the archive — on Windows a device
  name (the Linux kernel's `aux.c`, a folder `con`) cannot be created, a name ending with a dot or a space loses it,
  and README / readme are one file (the second overwrote the first) → `safeParts(path, windows)` (aux_.c, notes_),
  `freeName()` (" (2)" where the folder cannot tell names apart: Windows and macOS); elsewhere a name the browser
  refuses ("Name is not allowed": its File System Access may hold names to what every system can create — its
  sandboxed file system accepts all of them, so this could not be settled here) takes the safe form (e2e unzip 43).
  (6) **The Patch tab** saved a Windows file (CR LF) with LF — a text box gives its text back with LF only, so every
  line of the file had changed; GNU patch keeps them → the line ends of the opened original are kept on Download
  (`crlfText`), and a patch saved by PowerShell 5.1 (UTF-16, CR LF) applies (e2e patch 27). (7) **The Keyboard Test**
  lit a key on its key-down only; Windows keeps PrintScreen's key-down for itself, so PrtSc could never be tested there
  → a key also registers on its release; and the release of a lone Alt moved the focus to Chrome's menu on Windows
  (every key after it went to the browser) → the key-up is taken too (e2e keyboard 29). (8) **The offline speech
  script for Windows** had only been read: it ended with exit code 0 whatever happened, and opening the output folder
  (Invoke-Item) could fail the run where Explorer cannot open it → exit 1 on a failure (after the pause), the folder a
  convenience as xdg-open is on Linux; **run for real on GitHub's Windows runner** (`.github/workflows/windows-tts.yml`,
  `tests/unit/offline-tts-run.test.mjs`): Piper — the lock's versions, a WAV and an MP3, exit 1 for a voice that cannot
  be made; then one job per engine. The Windows steps also say that Chrome may ask to keep the .cmd.
  (9) **Every engine of the offline speech run on Windows** (26 Nov 2026; "Windows offline speech", one job per engine,
  the .cmd as a double-click runs it): 16 of 18 made speech at once. **Kyutai** stopped with "Compiler: cl is not found" —
  moshi compiles some functions with torch.compile, which needs a C++ compiler (an ordinary Windows PC has none, a fresh
  Linux desktop no g++ either) → driver.py sets moshi's own `NO_TORCH_COMPILE` when no compiler is on the PATH, and
  says so. **F5-TTS** spoke, but its environment held tzdata, which no lock had chosen: pandas 3 needs it on Windows, and
  `scripts/make-offline-tts-locks.py` dropped every line naming emscripten — also "emscripten or win32" → that rule is
  gone, the line is in F5's lock. Both jobs run again: **18 of 18 engines make speech on Windows**.
  (10) **The browser suites in Google Chrome on Windows** ("Windows check" run 5, 26 Nov 2026: 30 suites, 1,159 of 1,217
  checks). 19 suites passed as they are — camera, epub, every-tab, exif, ffmpeg (72 / 72), graphviz, junk-files, keyboard,
  markdown, ocr, patch, pdf-merge, pwhash, regex-flavours, screenshot, sodium, sqlfmt, terminal, tts-offline. Of the 12
  that failed, **one fault was the app's**: the Photo Dictionary turned an online definition into text with DOMParser, and
  Google Chrome on Windows tried to run the `onerror` of an `<img>` in it (the CSP refused it: "Executing inline event
  handler violates …"; Chromium here never did) → `stripTags` takes every tag out before any parser sees the HTML (unit
  `dictionary-html` 30). **The other eleven were the suites' own faults on Windows:** the "Linux" checks did nothing to be
  Linux ("this sandbox is Linux") — `tests/e2e/_os.mjs` `asOS()` sets the user agent, client hints and platform (os,
  youtube, unzip; Screencast checks the system it runs on); `import()` of a plain path (`D:\a\…` reads as the URL scheme
  "d:") — by file URL (codefmt-node: the Code Formatter); Git Bash's `sha256sum` writes `hash *name` and escapes a Windows
  path with a leading `\` (hash: `--text`, and the binary form a check of its own; zip: hashes in Node); a list's note
  read before it was drawn (hash); Windows paths inside Python source, where `\U` is an escape (image-editor: arguments);
  a file name by `split('/')` (sheet: 30 s waiting for "Opened D:\a\…\bank.xls" — `basename`; and a CR LF statement as
  Windows saves it is now a check); native CPython's text-mode `\r\n` and a C runtime that cannot read `TZ=Asia/Kolkata`
  (python: turned back; the six comparisons with TZ run on Linux); Git Bash's gpg, a POSIX build that takes a Windows
  GNUPGHOME for a relative path (pgp: `$GPG`, GnuPG for Windows installed by the workflow); Python reading stdin in the
  ANSI code page (sqlfmt's checker skipped: `PYTHONUTF8=1`). And Git for Windows had turned LF into CR LF in every
  fixture: `.gitattributes` (`* -text`) checks every file out as stored. All passed here after the fixes; the 15 suites
  run on Windows again (run 6).
  (11) **A run that hangs shows nothing** (26 Nov 2026): run 6 never got past Chocolatey's GnuPG 2.5.21 installer (an
  hour; the workflow installs no GnuPG now — the suite uses Git for Windows' gpg); run 7 printed its first line and then
  nothing for 150 minutes, when GitHub stopped it — `tests/e2e.mjs` printed every result only at the very end, so one
  suite that hung took all the others' results with it. Now each suite's start and result are printed as they happen,
  and a suite still running after `E2E_SUITE_TIMEOUT` minutes (30) is reported as timed out, its pages closed, and not
  run again; run 8 says which suite hangs.
  (12) **One reference tool stopped the whole run** (run 8, 26 Nov 2026): 15 suites finished (pgp9580 and screencast with
  failures), then nothing for 2 h 24 min. The sodium suite runs the reference decryptor `tools/sodium_decrypt.py` with the
  password on its standard input, and Python's `getpass` on Windows reads the console, never a pipe — it waited for a key
  (run 5 passed: PyNaCl was not installed then, and the step was skipped with a note). The suites share one Node process
  and call their tools synchronously, so the wait froze every suite with it, and the harness's own timeout could not fire.
  → The decryptor takes a password from a pipe or a script as the first line of its standard input (a Windows pipe's
  CR LF taken off — the old version kept the CR in the password even on Linux); `tests/lib/child.mjs` gives every
  synchronous child process of the suites a time limit (3 minutes unless a call sets its own); a failing suite's reasons
  are printed as it ends, not only in the summary, which a stopped run never reaches.
  (13) **Run 9** (26 Nov 2026: pgp9580, screencast, sodium, slideshow, unzip, youtube, sqlfmt): 227 of 228 checks in 68 s —
  sodium passed (the hang is gone), screencast passed (run 8's failure did not come back: the load of four suites at
  once); pgp9580 ran plain `gpg` with a Windows home folder, the pgp suite's fault of run 5 again → both suites take gpg
  and its home folder from `tests/e2e/_gpg.mjs`.
  (14) **Runs 10 and 11** (26 Nov 2026: pgp9580, ocr, photodict, zip, unzip; then ocr alone): 299 of 300 — the OCR
  suite's light-on-dark sentence came back "The quick brown fox iumps over the lazv doa near the river bank.", its
  descenders lost, on Windows only (the suite draws it in the browser in "DejaVu Sans", which Windows does not have:
  Arial). Taken at first for PaddleOCR's reading, wrongly — the commit before run 11 says it was new since PaddleOCR, but
  run 9 never ran the OCR suite. Run 11's check named the reader and the page step: Tesseract, at 93 %, and "the page was
  found and straightened" — in a screenshot of one flat colour, the outline of its single line of text was taken for a
  page (not square on, so not a screenshot's panel) and straightened, the descenders outside it. → No outline more
  elongated than 6 : 1 is a page (`MAX_ASPECT`, src/lib/pagecrop.ts: the most elongated page found in the measured photos
  is 1.49 : 1, so no measured reading changes); unit pagecrop 50 (+3: a tilted strip round a line is outlined and left
  alone). Arial cannot be drawn here, and the picture's bytes, printed into the run's log, could not be fetched from the
  log's host: the next Windows run checks the fix. (15) **Runs 12 – 13 (the build with to-do #31):** the dark sentence
  reads on Windows now (the 6 : 1 rule); the one failure was #31's new check — the copied text compared with the box byte
  for byte, and Windows' clipboard keeps a line break as \r\n (Chrome writes and reads it so there) → compared as the
  platform writes line breaks. OCR 95 / 95, Photo Dictionary 127 / 127: **every suite has passed on Windows — to-do #13
  closed.** The run's log is readable after all: the GitHub tool's `get_job_logs` with `return_content` (HANDOFF).
- **OCR and Photo Dictionary: documents with formatting read poorly, above all from a phone (26 Nov 2026; owner, to-do
  #18: "works very poorly for a document that has formatting, rich text formatting like bullet points, indentation, etc.,
  especially using the phone camera. Also improve the quality when the document has a watermark").** Measured on 150
  photos — the 24 Kindle and newspaper photos and 126 photos of documents made for it (`node scripts/make-format-docs.mjs`:
  a Google Docs checklist with check boxes and a table, a Word memo with nested bullets and numbered and lettered lists, a
  form, a report, a two-column newsletter with a text box, a handout; each also with a watermark — CONFIDENTIAL, a red
  DRAFT, a tiled name, a stamp — light and as strong as printers make them; photographed by `python3
  scripts/make-doc-photos.py` as a phone's still, a video frame and a flat scan). Found:
  - **The tabs never told Tesseract how to lay a page out** — Tesseract.js reads one block unless told (mode 6): straight
    across a newsletter's two columns ("meaning helmsman or pilot. K8s as an Note. The TTS Handbook documents the") — and
    the measuring script read every page in mode 3, which the tabs never did, so the earlier measurements were of another
    layout. Now per reading: one block, or a page where the page has columns.
  - **A white sheet on a light desk:** the Kindle finder took a part of the page for it (a column, the white space under a
    table), and a tilted sheet on a smooth desk, which JPEG makes exactly flat in places (0.22 – 0.34), passed for a
    screenshot and was read as it was. Every outline is checked across its edges now (`p_quad_steps`); where it is not a
    page's on all four, the Doc Scanner's network is asked, its corners fitted to the photo's edges (`p_refine_quad`, a
    corner may lie outside the photo: straightened with its corner inside, a page that runs off the photo came out
    sheared); a screenshot's panel must stand square on.
  - **The quick readings that set a page upright read its middle** — blank paper on many forms — and decided nothing: they
    read the window with the most ink (`p_ink_window`).
  - **Bullets read as letters and signs** ("e", "©", "«", "*", "o" at the start of 148 lines of one set) and **table
    rules as | and _**: `p_clear_marks` paints the marks and the rules the paper's colour. Its first version took serifs
    along a long word's baseline for rules (paper on both sides required), a form's label column for a column of text
    (columns at least eighteen x-heights wide, the lines on their left reaching the gutter), the middle of a soft word and
    a bold word's top and bottom for rules ("Department", "configuration", "comments" erased on a video frame of a form —
    paper beside a rule from 2 px out, another run along it counts as ink), the word "a" at the start of a soft Kindle
    line for a bullet (its hole closed by the blur; "a pod of dolphins" — a mark's gap must be wider than every word space
    of its line), a comma hanging below the baseline for a mark at a line's start, and six justified lines for two columns.
  - **A strong watermark's letters fenced in a white area that passed for the page**: a scanned memo was read from half way
    down (97.7 % of its words → 46.7 %). An outline that leaves a fifth of the photo's letters outside is no page now
    (`p_quad_text`; pages leave 0 – 8 %, such regions 25 – 73 %).
  - **The network's corners a little outside the page** left a strip of the desk down its side, and Tesseract (one block)
    dropped the form's title: strips along the edges are painted the paper's colour (`p_clear_border`).
  - **One block can lose a whole line on a soft photo** (a table's row, a title) that its layout analysis reads: a page with
    rules, marks or columns read below 85 % is read again the other way and the better reading kept (never a page of plain
    text: it gained nothing there, and a phone pays seconds).
  - **A strong watermark under a newsletter's text**: laid out as a page, Tesseract took the text under CONFIDENTIAL's big
    letters for a picture and left a 50-word paragraph out. A second, lighter level of ink in broad strokes is taken out
    now (`p_clear_wash`). Its first version found the "second level" on a Kindle photo whose e-ink text is grey with
    nothing darker, and painted the whole page white — caught by the survey of every photo before measuring: the band
    must be narrow, the text darker than it must be there, the strokes wider than any letter's (21 px at 3,000 px), the
    page mostly light paper.
  - **Painting the desk's strips on a Kindle's straightened screen** moved a soft photo's reading (93.3 → 90.8 %) for
    nothing: strips are looked for only on pages the network found.
  - The OCR suite's helper pressed Extract before a large photo had opened, so the previous picture was read and that
    reading dropped when the new one came — the run waited for ever; it waits for the last result to clear now.
  Result (each photo measured before and after; worse only beyond its own noise — the old code on the photo shifted by
  2 px): Kindle and newspaper photos 65.4 → 68.0 % of the words read right, documents 71.6 → 87.1 %, harder layouts 63.3 →
  75.3 %, watermarked 72.5 → 85.5 % (plain pages 73.7 → 85.8, light watermark 69.6 → 88.4, strong 74.4 → 82.3); stray
  signs where bullets stood 148 → 73 lines; no photo worse. Tests: unit pageclean 50, readpage 22, pagecrop 47 (the real
  watermark scan as a fixture, with the network), textturns 74; e2e OCR 83 (three photographed documents, the watermark
  scan read whole), Photo Dictionary 121.
- **OCR and Photo Dictionary: PaddleOCR as the second reader for soft photos (26 Nov 2026; owner: "Ok use PaddleOCR
  fallback for soft photos").** RapidOCR 3.10's pipeline ported (`src/lib/paddle.ts`, imgproc.wasm) around PP-OCRv6's
  networks on ONNX Runtime; a reading Tesseract is unsure of (below 88) is read again and the reading with more words right
  as each reader's confidences say is kept (CLAUDE.md §3 OCR, "The second reader"). Found on the way:
  - **RapidOCR's direction classifier turned upright lines over** — 134 of the 3,611 lines of the straightened pages, every
    one then read as garbage → left out: the page is set upright before it is read.
  - **OpenCV's arithmetic, not the textbook's:** INTER_LINEAR in floating point differed from cv2.resize in 12 % of the
    values (OpenCV works in 11-bit fixed point, a vector part and a scalar tail that round apart) → ported as it is;
    DBPostProcess scores a box by the mean probability inside it as cv2.fillPoly fills it (edges at x + ½, the right end at
    ⌈x + ½⌉ − 1, LINE_8 edges drawn from their left ends) — a polygon filled another way moved scores by up to 0.034 and
    dropped boxes at the 0.5 threshold → ported: 0 of 266,196 pixels differ.
  - **The suite's own expectations were worked out by hand and wrong** (the size RapidOCR gives a 3024 × 4032 still, its
    padding, the order of boxes on a tilted table) → each held to RapidOCR's Python; RapidOCR's own sorted_boxes orders a
    tilted table's boxes 2 px apart unstably, so the photos are matched by box and sorted_boxes is checked exactly on
    RapidOCR's boxes.
  - **A page of columns was read across** — the only photo of the second set the rule made worse (a newsletter's video
    frame: Tesseract 72.5 %, PaddleOCR's reading kept, 56 %): PaddleOCR's boxes reach past their text, neighbouring lines
    touch, and the gap under the title was narrower than the XY-cut's half-line, so it found no way into the columns and
    kept them line by line. The XY-cut is given the middles of the boxes now (`cutInput`): on every multi-column photo
    19,986 → 26,547 of the 27,859 words PaddleOCR read stand in order; that frame 94 % (a fixture now,
    `doc-newsletter-soft-frame.jpg`).
  - **The clean-up is Tesseract's:** PaddleOCR read 6 of 7 soft Kindle photos better before it (up to 10 points) and
    formatted documents better after it (the marks and rules it clears) → `secondPicture`; one calibration table for the
    readings the rule gives it.
  - **A newspaper whose gutter is narrower than PaddleOCR's boxes reach** is read across: one box holds lines of two columns
    ("The laboratory smelled of solder and | to find another way…"), which no ordering mends. On the photos measured such
    pages were read surely by Tesseract (newspaper-101: 97.9 % — PaddleOCR 75.5 %) and never reached the second reader.
  - **Two folders of the second set held the same photos** (made with the same salt) — counted once.
  Result: training 80.6 → 86.6 % of the words read right, the second set 83.8 → 93.4 %, 20 newspapers 52.6 → 65.6 %, no
  photo worse; unit paddle 51, readpage 38; e2e OCR 91, Photo Dictionary 124 (soft frames read by PaddleOCR, its models
  fetched only then, refused models).
- **OCR tab: the page's lists kept in its text (26 Nov 2026; owner, to-do #31: "In the OCR app, the rich formatting should be
  preserved, the bullet points, etc.").** The clean-up lists the marks it clears and `src/lib/listtext.ts` puts them back,
  with the levels and the lines an item runs on to (CLAUDE.md §3 OCR, "The page's lists"). Measured on the photo sets of
  #18 against the pages' own lists (`scripts/make-format-docs.mjs` now writes them). Found on the way:
  - **A Google Docs checklist's boxes were never cleared** — the rule "a mark is set off by more than every word space of
    its line" (it keeps the word "a" of a soft Kindle line) refused them: a checklist sets its boxes off by one word space.
    Tesseract read them "[J", "[0" or "C". → A frame with ink in its four corners (no letter has one) is exempt.
  - **A phone's photo breaks thin grey marks up:** a checklist's ☐ came out with its top and bottom fainter than its sides
    (two bars in the ink), its ○ in pieces — never found. → Faint marks are looked for on the light ink (the grid's mask):
    paler than the letters after them, the first thing on their line, and only in a list (another mark at the same place
    on another line).
  - **#18's clean-up erased a lettered list's "a." and a roman "ii."** on soft frames (a hole closed by the blur, letters
    run together: a solid blob set off by a tab) — and #31 would have written • for them. → On a soft page a blob as dark
    as the letters is a letter: kept.
  - **That rule kept a soft frame's ➢ too** — as pale as the letters there (darkest grey 119 – 138 against the letters'
    138 – 161), and kept they made Tesseract read 33.1 % of the report frame's words where it had read 46.0 %. → A letter
    is as tall as the x-height (the "a." 0.91 – 1.0, "ii." 1.0 – 1.12), the ➢ are shorter (0.67 – 0.78): the rule asks
    for 0.85 and more.
  - **A label kept took a sign of a list away from the reading's decisions:** the number of marks cleared decides which
    picture PaddleOCR reads (cleaned from two marks on) and whether a page is read again; a soft report frame with one ➢
    cleared and its "ii." kept counted one, went to PaddleOCR as it stood and read 70.2 % where it had read 74.2 %. →
    p_clear_marks counts the labels it keeps where a mark would have been cleared (out[7]); `listSigns` counts them with
    the marks — the decisions are again those of the build before.
  - **A word run together hid the start of a line:** on a soft form frame "Scuba Configuration" was one blob, longer than the
    search for a mark's neighbours reaches (it looks at what has its middle within about five x-heights, and passes over
    blobs longer than eight as pictures), so "UI" after it looked like the first thing on its line — and its letters, run
    together, passed for a ticked box: cleared since #18; with #31 listed, and the OCR tab dropped the word PaddleOCR had
    read there and wrote ☑. → What would be cleared is asked once more for a flat run of ink just before it on its line
    (`cm_run_before`; pinned by soft-form.png).
  - **A table after a checklist was set out as the last item's run-on lines** (two spaces in): on the checklist's video
    frames the table began 1.0 – 1.3 x-heights left of the items' text, inside the 1.5 x-heights a run-on line was allowed.
    → A run-on line starts within 0.75 x-heights of its item's text: 59 → 33 lines set out where the page has none on 180
    photos, every run-on line kept.
  - **A ring whose hole the blur closed was listed as a dot** → told by its paleness against the letter after it (a solid
    dot stays darker than the letters on a soft page). At 5 px and less a blurred dot is as pale: some dots of a soft frame
    are written ◦.
  - **listtext:** a line's height and top were its first word's — a dash read as a word is 3 px high and stands half way
    up, so a normal line gap looked like a jump and every dash list was cut after its first item (the lines' medians
    now); a list at the top of a new column lost the blank line before it; ">" (➢ as Tesseract reads it) and roman numerals
    of five letters were no labels.
  - **A unit fixture that never reached its rule:** the soft memo frame saved as JPEG for pageclean — the JPEG's blocks
    changed the "a." blob so much that it was no candidate any more, and the check "the a. stays" passed without the rule
    it was written for. → The pictures of what p_clear_marks gets are kept lossless (`OCR_SAVE` writes them:
    `PHOTO.read.marks.png`; `tests/lib/png.mjs` reads and writes PNG in the suites); with the build before #31 the four
    checks on them fail.
  - **The OCR suite's stray check** counted every line that starts with • ◦ ☐ as a mark read as a letter — the marks put
    back would fail it → only marks read as letters (e, o, ©, 71 …).
  - **Measuring trap:** `OCR_IMGPROC=old.wasm` runs an old module with the tree's binding, and the binding now reads
    out[7], which old modules never write: the old build read 81 "labels" from stale memory and a Kindle photo went from
    55.5 to 48.9 % — as if the change had cost it (HANDOFF, traps). Measured again with each build's own binding.
  - **The paddle suite's CTC check failed now and then, beside other suites** (a mean probability of 9.6e35): it decoded
    its Base64 data three times and sliced the first copy's memory at the second copy's offset — the same bytes while
    both stood in Node's shared Buffer pool, garbage when the pool ran out between them → decoded once.
  Result: the reading as before (the same photos in the same order by both builds — documents 92.2 → 92.2 % and 94.5 →
  94.5 %, harder layouts 81.7 → 81.6, Kindle 71.9 → 71.9 and 89.7 → 89.7 with every photo as before, newspapers 66.4 →
  66.3; no photo worse beyond its own noise); the lists on 108 photos of 18 pages: 565 of 756 items set out as on the page
  (scans 90.5 %, phone stills 79.8 %, soft video frames 54.0 %), 85.3 % of the lines an item runs on to under its text, 20
  lines set out where the page has none, every photo's words the reading's. Unit listtext 73, pageclean 71, readpage 39;
  e2e OCR 95, Photo Dictionary 127 (both on Windows too).
- **FFmpeg: the sound of the results quieter than the original — confirmed (26 Nov 2026; owner, to-do #23: "the audio
  volume of the output resultant videos and audio files seems to be lower than when I hear it from the original").**
  Every job measured against its original — EBU R128 integrated loudness, a mono file as heard on two speakers
  (`ebur128=dualmono=true`) — on mono, stereo, 5.1 and an AC-3's 5.1(side) (6 s of shaped noise; speech; music), by the
  native FFmpeg 6.1 and by the tab's FFmpeg 5.1 in the browser. Found:
  - **A mono sound made stereo: 3 dB lower** (−3.1 in both FFmpegs) — "Sound settings → Stereo" (`-ac 2`), Join clips
    (every clip was made stereo: two mono phone videos joined came out 3 dB quieter), the music under a mono voice (amix
    takes FFmpeg's upmix). FFmpeg's rematrix puts a mono channel on each side at 0.71 (−3 dB); players play mono on both
    speakers at full level (Web Audio's up-mix rule) → `pan=stereo|c0=c0|c1=c0`, and joins of mono clips stay mono.
  - **5.1 at the stereo bitrate:** Opus at 128 kb/s for six channels lost 2.0 dB natively (its upper bands — K-weighting
    counts them); AAC at 160 kb/s for six added up to +1.1 dB (reverse). → as much a channel as stereo gets.
  - **5.1(side) (AC-3, DTS):** libopus refused it ("Invalid channel layout 5.1(side) for specified mapping family -1":
    Convert → WebM failed); the AAC encoder wrote it with a PCE, read back as "6 channels, unknown" (and the native
    meter could not even measure the browser's output) → `-ch_layout 5.1` (FFmpeg 5.1 and 6.1 take it; the sides go to
    the back at gain 1).
  - **The browser's Opus encoder crashed on every stereo sound** — "RuntimeError: memory access out of bounds" 0.1 s in,
    on noise, on a sine, on speech, from MP4 or WAV, at 64 and 128 kb/s, applications audio and voip; `-application
    lowdelay` failed otherwise ("Error submitting audio frame"). It runs with `-frame_duration 10` or 5, and with
    `-compression_level` 0 – 4; 5 – 10 crash with 20, 40 and 60 ms frames. In libopus 1.3.1 complexity 5 turns on two
    things only: the pitch pre-filter (`run_prefilter`'s search) and the late transient check (`patch_transient_decision`,
    which recomputes the MDCTs) — one of them, at 20 ms frames and with a coupled (stereo) stream, overruns in this build
    (mono runs at any complexity). Unseen since the tab was built: **every media fixture was mono** (clip.mp4, clip.webm, tone.*). →
    two channels and more are made at `-compression_level:a 4` (`OPUS_SAFE`); "Your own arguments" that make Opus and set
    no complexity get it too. Chosen over 10 ms frames because it switches off exactly the two features the crash needs at
    any frame size; by a crude noise-to-mask ratio (half-Bark bands, spread masking, the coding noise against the
    original's threshold; native libopus 1.4) the two are level with the default at 128 and 96 kb/s — speech −2.3 (default)
    / −2.9 (complexity 4) / −1.7 dB (10 ms), a harmonic "piano" 18.3 / 19.3 / 18.7, noise 2.9 / 2.3 / 3.0 (lower is better).
  - **Exact trim of a WebM** put H.264 into the WebM, which the muxer refuses — now an MP4; an exact trim's sound took the
    container's default encoder (AAC at 128 kb/s for any number of channels; libopus for .opus) → named.
  - **"Mono"** (`-ac 1`) added the two sides at 0.71: the same sound on both sides came out 3 dB louder, and clipped at
    full scale → their average (as Audacity's "Mix Stereo Down to Mono"): identical sides keep their level, a voice as two
    microphones 15 cm apart hear it comes out 1.4 dB quieter (the sides partly cancel above 1.7 kHz), sides that differ
    completely 3 dB — said in the tab.
  - **Not faults, said:** 5.1 mixed into two (MP3, "Stereo") measures −0.6 to −0.8 dB — R128 weights the surround
    channels +1.5 dB in 5.1, a stereo mix cannot; a speed change loses 0.7 – 1.4 dB on noise (atempo's WSOLA crossfades
    unrelated pieces, which add in power: a Hann crossfade of uncorrelated sound is −1.25 dB) and keeps speech and music
    within 0.4 dB; "Normalise loudness" makes −16 LUFS on purpose (said in the tab).
  After the fix, natively: 14 jobs (convert to MP4 / WebM / M4A / OGG / FLAC, extract, exact trim, cut out, join, reverse,
  compress, speed, 44.1 kHz) × mono, stereo and 5.1 files within 0.5 dB (mostly 0.0 – 0.2); in the browser the same on
  the cases that failed. Fixtures `stereo.mp4` and `surround.mkv` (`node scripts/make-sound-fixtures.mjs`).
- **Screencast: the sound of the recordings lower than normal? — checked, not lower (26 Nov 2026; owner, to-do #21).** A
  known tone as the shared sound (440 Hz, 0.3) and as the microphone (1 kHz, 0.2) — stand-ins for getDisplayMedia and
  getUserMedia — recorded as MP4 (Linux Chromium writes Opus, re-encoded as AAC by `finishRecording`) and WebM, with and
  without the microphone: every tone's amplitude in the file (ffmpeg decoding, Goertzel at the tone over the middle
  second) within 0.02 dB of what was played — MediaRecorder, the Web Audio mix (sources added; mono on both sides at
  full level) and the AAC re-encode keep the level. Not visible from a page: Chrome's processing of a real microphone
  (echo cancellation, noise suppression, automatic gain) and Windows' "reduce other sounds when communicating". The
  e2e suite holds the level within 0.5 dB; countdowns Off / 3 / 5 / 8 / custom built with it (and a Cancel — the
  in-page countdown had none).
- **Batch 3's browser runs (26 Nov 2026):** (1) **a speed change "lost 1 dB" on the stereo speech fixture** — natively too
  (FFmpeg 6.1: −1.0 at 2×, −0.4 at 1.5×, +0.7 at 0.5×), while the loudest half of its 50 ms frames moved by −0.21, −0.22,
  −0.16 dB: on a 3 s clip the R128 integrated loudness is no measure of a speed change (its 400 ms blocks and gating fall
  otherwise when the time scale changes) → speed is held to the voice's level (the loudest half of the frames), in both
  suites. (2) **The FFmpeg suite's page crashed** ("Target crashed") at 5.1 → MP4 after the Stop checks' new FFmpegs and a
  few jobs — the same job on a fresh page ran three times in 31 s each → the new checks run on a page of their own (the
  long-session crash of the headless shell). (3) **The disk filled** (13 GB of offline-TTS work in the scratchpad) and
  Chrome's renderer crashed mid-run → deleted; a run that fails as "Target crashed" is worth a `df` first. (4) **FFmpeg's
  loudnorm keeps its one-gain ("linear") mode only for a sound with a loudness range above 0** — a steady test tone is
  normalised in its dynamic mode (the Screencast's line now says which); the suite tests both.
- **Windows check run 14 (26 Nov 2026; screencast, screenshot, ffmpeg on a395eac):** screenshot 22 / 22; screencast 50 / 50
  when run alone — under load (four suites at once) its "MP4 with the microphone" saw the shared tone 2.4 dB low over the
  middle second, the microphone's exact: the test's own tone source (a Web Audio oscillator in the page) left gaps on a
  busy runner → each tone is now the median of the 100 ms pieces of 0.5 – 2.5 s (a level change moves every piece, a
  gap only some). ffmpeg: the 2× speed check (fixed since: the voice's level) and, after the Stop checks' new FFmpegs on
  the same page, "memory access out of bounds" in 5.1 → MP4 — the step at which the Linux page crashed too; on fresh pages
  it ran every time (also right after two stereo Opus encodes at complexity 4, and with 10 ms frames) → the new checks
  run on a page of their own (the long-session weakness of one FFmpeg core on one page: its memory only grows).
- **The FFmpeg suite after those fixes (Linux, 26 Nov 2026): 85 / 89** — the four failures were the suite's: its check
  that the MP3 choice is kept "for another file" counted on the choice made at the start of the suite, but that part now
  runs on a page of its own, where the choice was never made (the tab keeps it while its page is open — as it should). The
  part chooses MP3 at 320 kb/s itself now; run alone: 5 / 5 (kept for another file and through leaving the tab, the MP3's
  320 kb/s frames and the loudness of the original).
- **The site was not updated after the morning of 26 Nov 2026** — every publishing run from the Key Codes change (#26,
  de86095, 06:12 UTC) on failed in `npm test`: `bitsweb` loads `src/tools/software/ref.ts`, which now imports
  `src/platform.ts`, and that read `window` as it loaded (`'documentPictureInPicture' in window` …) — no `window` in Node,
  where the unit suites run ("ReferenceError: window is not defined"). Unseen because only the suites a change touched
  were run here, and the workflow's failures were not looked at. Fixed with `globalThis` (the same object in a browser).
  Lesson (HANDOFF): after a push, look at the "Deploy to GitHub Pages" run.
- **Scrolling screenshots (to-do #28, 26 Nov 2026):** while building — every row looked "detailed" (band sums over bands of
  unequal width; now band means), blank rows beside a header shrank the shifts searched (the header capped at the fewest
  rows seen), a capture's rounding hid a static header (tolerance a level a band) and a faint gradient under noise was
  refused although it fit far better than any other shift (accepted when 2× better); the first instruction to the user
  was overwritten by the first view's progress at once (now a line of its own); the start button said "Waiting…" during a
  capture ("Capturing…"). The unit suite's own slips: steps that crossed the made-up page's blank band with nothing in
  common (no method can place those — the test asks for steps that keep detail in common).
- **Screenshot, an area drawn with the mouse (to-do #24, 26 Nov 2026):** built with its checks; found on the way only slips
  of the new suite (an equidistant pointer that takes the top edge, as specified; a full-screen request still on its way when
  checked).
- **Watermark: the diagonal, PDFs and Word documents (to-do #17, 26 Nov 2026):** found while building — MuPDF's
  `getNumberOfComponents()` counts the alpha channel already (4 for RGB with alpha): the glyph box of vector text was read
  as five samples a pixel and came out a quarter too big (marks 78 % of the size they should have been, off the middle),
  and the page could crash; tiles whose centre lay within reach of the page but whose turned box did not touch it were
  kept (the unit suite counts them now). **LibreOffice and Word's VML watermarks** (found by drawing the results with
  LibreOffice 24.2): it keeps only the last shape of a `w:pict` (tiles vanished but one — each shape is a run of its own
  now); it sizes a text watermark by its width with its own line height and stretches the capitals to it (letters taller
  than in Word, which fits the text path to the box we give: the glyphs' own box); and from a top given in points it grows
  the taller box down — the diagonal sat 30 pt low → a mark in the page's middle is centred by alignment, as Word writes its
  own. A header shared by sections of other page shapes (Word's "Link to previous") put every section's mark at the first
  section's angle (seen in LibreOffice: a landscape page's mark at the portrait's 54.7°) → every section gets its own header
  parts. The suite's own slips: the fixture's 10 headers counted as 9; a download kept under a time-stamped name.
- **Cartoonizer: finer, more detailed results (to-do #16, 26 Nov 2026):** found on the way — **the full-size save of the
  Cartoon filter did not look like its preview once the detail was finer**: the line finder's blur (three boxes) cannot go
  below σ ≈ 1.4, so the preview's lines were as thick in pixels as the save's (an exact Gaussian below σ 3 now), and the
  colour quantiser started from pixels picked by their index — another start at each size, sometimes other colours
  (the luminance quantiles now): measured on the astronaut, 9.5 → 2.0 of 255 between the save and its preview. Tiles of
  the AI painting, each normalised by its own statistics, showed bands at their seams (a book page: a bright vertical
  band) → the whole picture's statistics are fed to every tile. The new suite's own slip: a guess at the level of
  "detail kept" for a painting (0.45) — the style's own strokes carry most of a painting's edges; it measures 0.147
  against Bold's 0.045.
- **Text Diff: two files and a file on GitHub (to-do #14, 26 Nov 2026):** found while building — files must not go through
  the text boxes: a text box gives its text back with LF line ends only, so a Windows file (CR LF) compared through one
  would lose what makes it differ (the texts are kept as read now); a file error shown with the comparison's notes was
  cleared at once by the next comparison (it has a line of its own under the pickers); GitHub's rate-limit headers reach
  a page only because GitHub lists them in Access-Control-Expose-Headers — the suite's stand-in left that out and the tab
  said "GitHub answered 403" (the stand-in now sends what GitHub sends, and a 403 whose message says "rate limit" is read
  as the limit too). The old suite's `getByLabel('Original')` met "Original commit" (the commits are "From" / "To" now).
- **Noise Remover: Studio voice (to-do #20, 26 Nov 2026):** found while building — the binding read a wasm pointer after
  taking the memory's buffer: the call grew the memory and the view's buffer was detached ("Cannot perform Construct on a
  detached ArrayBuffer"; pointers first now, `src/wasm/audio.ts`); the true peak read white noise 0.8 dB lower than FFmpeg's
  ebur128 — 16 taps a phase fell off too early below 24 kHz (32 now; speech agreed either way); the de-esser reported a
  reduction on silence (it ran where there is no voice; skipped then, as the expander and the compressor are); the strength
  mixed at 48 kHz without the finish made 50 % not the exact middle of the file and the cleaned sound (the resampler's round
  trip; mixed at the file's rate now, as Remove noise mixes); the info note lost its icon when its text was changed; a
  failed download said "Failed to fetch" (said in words now). **Measured and changed:** −16 LUFS on a mono file's one
  channel made the limiter take 3 dB and more off 38 % of the voice (DNSMOS marked it down) — the loudness is that as heard
  on two speakers now; a peak compressor before the limiter did nothing measurable (taken out). The new suite's own slips:
  the status watcher read the recorder's live region (the first of the page), an A/B check read the line before it changed,
  sample indexes of 48000 × 2.3 that are not whole numbers, a peak bound of −1.5 dBFS at 16 kHz for a true peak held at
  48 kHz (−1.45 now: the resampling and the 16-bit steps move it by hundredths).
  **On Windows** (the Windows check, run 16, Chrome on Windows 10.0.26100, on de92742): noise-studio 28 / 28 (10.4 s cleaned
  in 3.6 s; SI-SDR 5.0 → 15.5 dB, as here), noise 25 / 25 — nothing found. Its log did not say whether FFmpeg's ebur128 check
  ran there (a passing check is not printed): the suite now says which reference measured the loudness, in its summary —
  run 17 (on 2990d85, noise-studio 28 / 28): "FFmpeg's ebur128 (9.1-essentials_build-www.gyan.dev, dual mono): -16 LUFS,
  true peak -1.5 dBTP" — the native check ran on Windows too and agrees.
- **FFmpeg: 22 new jobs (to-do #32, 27 Nov 2026):** every filter of the 22 was run in the tab's FFmpeg 5.1 (ffmpeg.wasm 0.12,
  a Node runner of the core) and in the native FFmpeg 6.1 before a job was written; found on the way —
  **FFmpeg 5.1's spectrum transform is fast only at a power-of-two height**: a spectrogram 800 rows high took 100 s for 2 s
  of sound, 512 rows 0.2 s (the visualiser's spectrum is 256 / 512 rows, the picture of the sound 512 — see below); **speechnorm
  evens out nothing in 5.1** (a far and a near speaker 20 dB apart stayed so; 6.1's does) — the lecture job is dynaudnorm;
  **ebur128 prints a summary of −70 LUFS first** (the graph is configured twice) — the measuring passes read each
  instance's last summary (`loudnessOf`); **delogo refuses a box that touches the frame's edge** — the box is kept a pixel
  inside; **the hum's frequency:** the first finder (a notch at each candidate over the whole sound) called a 5.1 file's
  chords a hum at 49.8 Hz and found a hum in files without one in 5.1 — now the band around the mains alone, a valley
  between rising sides, or "no clear hum" (both FFmpegs agree on every fixture); the notches 3 + k Hz wide took 0.65 dB off
  the speech — 3 + 0.3·k Hz: −0.4 dB, the hum still −35 dB and more; **HDR:** the first HDR fixtures were made with zscale,
  the filter under test — they are made by BT.2100's formulas now (HLG and PQ); zimg applies HLG's system gamma to each
  colour (BT.2100: to the luminance), so a saturated skin tone comes out a little richer (224, 163, 127 against the SDR
  original's 224, 172, 140 — the check allows 15); **a 5.1 MKV's AC-3 made AAC moves the sound 1.8 ms by itself** (AC-3
  starts at −5 ms, AAC at −21 ms, MKV keeps times to the millisecond) — the sync checks measure against a plain re-encode
  (unit) or as the difference of two shifts (e2e); the visualiser's default x264 preset made its drawing a tenth of the
  time — ultrafast is 2.6 times quicker; the scrolling spectrum moved 23 columns a second at its default overlap (0.875
  now). **The tab:** a refusal that follows a measuring pass ("No black bars were found", "Both sides hold the sound")
  started a new FFmpeg — meant for a command that failed; now only that does. The fixtures' own slips: drawbox's `t` is
  its thickness, not the time (the moving fixtures did not move — overlay with x(t) now). The e2e suites' own slips: the
  logo's picture is taken at 1 s by default (the logo is there from 1 s), the box was dragged where it had scrolled out of
  view, FFmpeg's own handler names ("SoundHandler") were counted as metadata about the person. **What the e2e suites found
  in the tab:** **the spectrogram came out black** — FFmpeg 5.1's showspectrumpic never sets its hop (6.1: `hop_size = spf`;
  read in both releases' source), so each analysis window held one column's samples (20 on a 2 s file) followed by zeros,
  which the Hann window flattened: dim at 512 rows with the 440 Hz tone 56 rows off, black at 1024; of nine windows only the
  rectangle came out right. The scrolling showspectrum is right in 5.1 (the tone in its row to one row): the job lays the
  whole sound across one full frame of 1600 columns, the overlap from the length, a longer sound by 1600 evenly spread
  blocks of 1024 samples (`aselect`); the time it writes under the picture (where the frame filled up — 54 s for a 40 s
  file once) is covered and the note gives the span. Both FFmpegs now draw the same picture. **The 360° task showed no
  options:** its sliders were handed the directions as text ('0') and the slider's label called toFixed on them — the
  options threw and never rendered (`range` gives a number now). **After about twenty jobs one failed with "memory access
  out of bounds"** (slowed + reverb, after the sticker, transitions … 8D; the headless shell's renderer died of it) —
  each half of the sequence alone ran clean and the core's heap did not grow (67 – 80 MB over twelve heavy jobs in Node):
  state left by earlier commands in the one module instance, the same kind as the JPEG encoder's damage of Nov 2026. The
  tab starts a new FFmpeg after 12 commands now (between jobs); the sequence runs clean. **And a slip as old as the
  FFmpeg suite:** after every run it read the tab's error as `locator('.err-text').textContent().catch(() => null)` — with
  no error on the page, Playwright's `textContent()` waits its 30 s for one before the `catch` answers: **every successful
  job cost 30 s of waiting** (ffmpeg-fixes: 651 s, the browser idle at 3 % of a core). The four FFmpeg suites ask whether
  an error is there first now. The joined FFmpeg suite's 30-minute time-out on the Windows runner (check run 15, which led
  to the split into ffmpeg + ffmpeg-sound) was most likely this.
- **App shell: a control the browser scrolled into view could land under the sticky tab rows (27 Nov 2026)** — found while
  writing the FFmpeg suites (a box scrolled into view sat under the rows, where the mouse could not reach it): the page had no
  scroll padding, so anything `scrollIntoView()` brings in was put at the window's top edge — under the rows, which are
  100 px tall folded and up to 490 px with Software's list open (WCAG 2.2, 2.4.11 Focus Not Obscured). A control reached
  with the keyboard: Chromium centres it, so there the rows hid it only when they took more than half the window
  (Software's list open on an 800 px laptop: Shift+Tab left the control at 378 px under rows that end at 430); Firefox and
  Safari align it to the edge, under the rows. `html` has `scroll-padding-top` from the rows' height now (`--navh`, a
  ResizeObserver in `src/main.ts`) and, on phones, `scroll-padding-bottom` for the tab's fixed action bar;
  `tests/e2e/scroll-focus.e2e.mjs` (10 checks: Shift+Tab and scrollIntoView on a PC with the rows open and folded, Tab,
  Shift+Tab and scrollIntoView on a phone) fails five of them on a build without the padding.
- **Windows check run 18 (27 Nov 2026; `ffmpeg scroll-focus` on 9a8545a):** 206 / 206 in Google Chrome on Windows
  10.0.26100 — ffmpeg 75, ffmpeg-sound 15, ffmpeg-fixes 51, ffmpeg-effects 55 (the results read back by the native FFmpeg 9.1
  there, gyan.dev's build), scroll-focus 10; 206 s at concurrency 4, ffmpeg.e2e.mjs 202 s. Run 15's 30-minute time-out of the
  joined FFmpeg suite does not come back: it was the 30 s wait after every successful job (above).
- **The start page's note of the other device's apps (to-do #36, 27 Nov 2026):** the shell suite measured the first card's
  star on a phone without scrolling it into view; the note put the first card below the fold, where `elementFromPoint`
  finds nothing, and the star measured 32 × 32 (its drawing alone). The check scrolls the star into view first, as the
  touch-target sweep does: 44 × 44 again. A slip of the test.
- **Watermark: the cover with or without the mark (to-do #34, 27 Nov 2026).** Found on the way: the Word writer asked
  whether a section has "Different first page" with `getElementsByTagNameNS('titlePg')[0]`, which also finds the old
  properties of a tracked change (`w:sectPrChange`) — a section whose different first page was switched off with Track
  Changes on was taken to show a first page (a header part made and marked for a page kind no page showed). It reads the
  section's own child now. Turning "Different first page" on for the cover needed care that Word's inheritance does not
  move: a later section that takes its first-page footer from section 1 would have taken the cover's new footer — it is
  pinned to the one it had. The suite's own slips: it expected the switch on after leaving it off for the one-page PDF
  (the switch keeps its setting — the check says so now), and clicked the switch while it was hidden (no document).
- **Text Diff side by side (to-do #35, 27 Nov 2026).** Found while building the pairing: (1) **the line view's "approximate"
  warning counted the wrong time** — `approx` was set when the whole call ran past the time limit, the marking of changed
  lines included (it gets at least 200 ms more), so a diff found in time could be called "not searched to the end"; it is
  set by the comparing alone now (modes 0 – 2 otherwise give the old module's answers byte for byte, 501 calls). (2)
  **Likeness by letters on long lines** took the whole 2 s on a change of 50 × 50 lines of 2,000 characters (Myers' search
  is quadratic in the length for lines that are not alike, and English paragraphs share their letters' counts, so no cheap
  bound rejects them) — and two unrelated paragraphs of the same words in another order came out 64 % alike by letters:
  two lines longer than 400 characters together are weighed by their words and signs now (28 ms; 44 % alike), and the
  weighing of one diff stops after 300 ms (the rest paired in order). The suites' own slips: the empty lines of
  `a\n\nb → a\nnew\n\n\nb` expected in another place than GNU diff puts them (`1a2,3` — the engine agrees with GNU); a
  test that meant to show the rule for lines of spaces had a pair whose changed line rightly took the row; the patch check
  turned an empty original into one empty line; `getByLabel('Original')` found three elements once the list and its
  changes carried "original" in their names (`exact: true`); the five lines before the first change and after the last
  are too few to fold (32 rows, not 28); the tab writes "3,001".
- **The site's build of 84501ed and 759daf9 refused (27 Nov 2026, Pages runs 536 and 537):** the unit suite `css-vars` failed
  — the side-by-side view's line-number width `--nw` was used in src/styles.css but set only on the element (an inline
  style), and the suite demands that every custom property used is defined in the stylesheet (an undefined one falls back
  silently). Defined there now (`.ds-wrap { --nw: 4ch }`, the tab sets it from the longest line number). A slip of mine:
  styles.css is a shared file, and the rule is to run the suites of what a change touches — `css-vars` among them.
- **Book Page Flattener (potentials #96, 27 Nov 2026), found while building it — each with a check that would catch it:**
  (1) **lines chained across the gutter** — in a photo the gutter between two pages is often narrower than the 100 px a
  line may jump, so page-dewarp's chaining joined the left page's lines to the right page's, no empty stretch was left and
  a spread was taken for one page: the gutter is found from the word blobs before any line is chained, and no line is
  chained across it (unit: both spreads give two pages, the gutter within 3 % of the true spine); (2) **a keystone left
  along the lines** — every sample's place along its line was free, so nothing tied the lines' lengths together and the
  camera's tilt was barely held: the bottom of a single page came out 4 % narrower than its top (seen only against the
  ground truth — the lines were straight); the lines' ends are now held to the page's two margins in a second pass (1.03
  → 0.67 % of the page's width off); (3) **a photo held sideways "found" lines** — the smearing that joins a word's letters
  joined the letters of neighbouring lines across, so the fit as it stood found pages and the quarter turns were never
  tried: a fit counts as lines of print only with 8 samples a line and a fit within 3 px (`found()`; unit: the sideways
  spread as it is → none; analysed → turned, two pages); (4) **a photo of a cup of coffee gave "one page · 3 lines"**
  (e2e): the same rule now gives no page; (5) **the slope cap of page-dewarp's cubic** (±0.5) looked like a limit on the
  steep curl near the spine — loosened to ±1 and ±2 the fits went 1 – 5 % off (the model over-bends), so it stays;
  (6) the page number below the text was cut off (a word too short to make a line) — first mended by mapping the blobs in
  no line back through the model; that took in a halo of the table round the page, so the page's extent is now found from
  the paper itself (out from the text along the model until the paper ends; the running head and the page number lie on it);
  (7) **the flat page drawn by the model's X, not along the paper** — X runs straight across under the curved sheet, so
  the words nearest the spine, where the paper rises steeply, came out squeezed and every page about 2 % too narrow for its
  height (seen against the ground truth: the shape −2.1 % on average): the page is drawn by the length along the paper,
  S(X) = ∫ √(1 + z′²) dX (0.58 → 0.39 % of the page's width off, the shape −2.1 → −0.8 %; unit: every fixture's page within
  2 % of the printed page's shape); (8) **the camera's lens** — page-dewarp's focal length 1.2 is a wide lens's, a phone's
  main camera is 1.50; and a photo taken with a phone's 2× lens (52 mm) flattened as if the main camera had taken it came
  out skewed, its outer margins leaning up to 5.7°, up to 7 % of the page's width off — worse than the photo itself: the
  lens is read from the photo's EXIF (FocalLengthIn35mmFilm; 52 mm → 0.26 %), the main camera's otherwise (1.45), and the
  tab offers the lens for a photo that lost its EXIF in a chat app (unit: tele.jpg with its lens against the main camera's;
  e2e: the same photo without its EXIF, then "Zoom 2×" — the page of the photo's own lens again, margins upright); (9)
  **the paper's top and bottom edges taken for lines of text** — along the step from the table to the paper the adaptive
  threshold marks a thin strip that passes every test of a word; the page was drawn with a strip of the table above it (5 %
  of its height): a blob with the table on one side (the light end of the grey 3 px above and below it apart by more than
  30 and a sixth) is left out; (10) **a speck of the table's grain chained to a line**, and the page reaching into the table
  by up to 15 % of its width (a thick book's outer margin, turned away from the camera, where the walk out began on the
  table; a light grey table only 15 % darker than the paper): a blob without the contrast of print (its darkest tenth above
  70 % of the paper round it) is left out, and the paper's edge is its drop from the paper just inside the text, not a fixed
  threshold under the page's paper (unit: each fixture's page ends at the paper — top, bottom and outer side within 2 % of
  the paper's edges — with its running head and page number; of 82 pages of the measuring sets 80 do: a running head cut
  off an ultra-wide (13 mm) close-up whose paper edge curves, and one top edge 2.4 % into the table); (11) **found by
  reading the 16 photos again with the OCR after (9) and (10): five pages read worse** (a soft video frame 97.6 → 88.6 %
  of its words) — the first darkness test (a fixed 70 %) took out real words of soft frames (their darkest tenth at 60 –
  75 % of the paper), now judged against the photo's own words (their median + 0.2, kept within 0.75 – 0.9; measured over
  5,000 word blobs and 239 blobs off the text); and the walk for the paper stopped in the gutter's shadow and cut the words
  nearest the spine, which stand on the steepest curl and seldom join a line of the fit: a page of a spread now reaches the
  gutter on its inner side. After both: 90.7 → 92.4 % (the first version 92.0 %), every page as well as the photo or
  better (unit: each page of a spread reaches the gutter). Also found in the
  candidates measured (docs/WASM-AUDIT.md 179): page-dewarp 0.3.4 takes the photo's rectangle less fixed margins for the
  page — it cut the words nearest the spine of a page cut out at the gutter (95 → 76 % of a frame's words read) and kept
  the table round the page; Leptonica 1.86's `dewarpSinglePage` gave up on 1080p video frames (too few lines found).
- **The book step of the OCR tab and the Photo Dictionary (potentials #96, 27 Nov 2026), found while measuring it:**
  - **Flattening is no clean-up for every page:** forced onto flat pages (every page whose lines the fit finds) it cost points —
    newspapers 87.2 → 83.3 %, watermarked documents 92.2 → 88.4 %, Kindle pages up to 3.9 points — and ruined strongly
    watermarked ones: a handout under a big DRAFT 100 → 5.3 %, a newsletter under CONFIDENTIAL 97.7 → 3.8 % (the page drawn
    from a fit that the watermark's diagonal letters had bent). So the step has a rule (`isBook`) and measured where it
    stands: a flat page bends by at most 1.1 % of its width — but under a strong watermark by up to 4.6 %, and two such
    newsletters passed the rule for one page. **A single flattened page is read both ways** and kept only when it reads
    clearly better (BOOK_BY): both newsletters kept their usual reading (96.2 %, 90.1 % — unchanged), a thick book's single
    pages took the flat one (62.6 → 92.7 %). A spread is flattened without that check: no flat photo gave the fit two pages
    (unit: a single page read both ways — kept when clearly better, else the usual reading; a spread read once).
  - **A spread can read worse flattened too — when it reads unsurely:** close-ups taken with a 2× lens, soft (some read under a
    third of their words either way): one went 31.6 → 13.1 % flattened. Every spread whose flat pages read surely (88 and
    more) read better or as well; so an unsure one is read the usual way too, each reading with its second reader, and the
    one with more words read right kept (a first version compared Tesseract's two readings by `score`, before the second
    reader: it kept the usual reading of a close-up that PaddleOCR read at 56 % flattened — no loss, a gain missed — and
    the measure is order-blind; unit: a soft spread, PaddleOCR on both pictures).
  - **A test for "a picture made by a program" (more than a fifth of it exactly one colour) was tried and dropped:** the
    repository's synthetic book photos have paper clipped to white (21 % one colour) — and so would an overexposed photo of a
    real page; a flat screenshot never bends, and a two-page screenshot stacked page by page reads in order anyway.
  - **The lens matters for a zoomed photo** (the flattener's own finding, docs/WASM-AUDIT.md 179): both tabs read the photo's
    EXIF (FocalLengthIn35mmFilm) and pass it to the step; scripts/measure-ocr.mjs reads it as they do.
  - **The measuring script lost its photos' lens** (Pillow's RGBA copy has no EXIF): it reads FocalLengthIn35mmFilm before the
    copy now.
- **PDF / EPUB → Audiobook (potentials #14, 27 Nov 2026), found while building it — each with a check that would catch it:**
  - **LAME wrote an ID3 tag with nothing in it** (74 bytes: its own TSSE frame) when a sample had no tags, and **marked the cover
    "other"** (picture type 0 — iTunes shows no cover): no tag unless there is one, and the APIC frame's type set to 3, front
    cover (unit `audio`: mutagen reads type 3; a stream without tags begins with its first frame).
  - **A MOBI's chapter was one paragraph** (MuPDF set its paragraphs without space, and its structured text gave one block for the
    whole chapter; a heading ran into the paragraph after it too): paragraph margins forced by the reading CSS, MuPDF's blocks cut
    where a paragraph begins inside one (unit: book.mobi word for word, its headings as headings).
  - **"[image]" was read aloud:** MuPDF writes it for a picture it cannot find, and the pictures are taken out of the book before
    it is laid out — so are the picture elements now (unit: no "[image]" in any test book).
  - **A drop cap was a word of its own** ("T he harbour"): MuPDF does no CSS floats — the drop cap stands inline; a block of
    one or two letters in a large size is joined to the word after it.
  - **A PDF read its running heads aloud:** a book alternates the book's title and the chapter's at the top of its pages, each on
    fewer than 40 % of them — under the PDF → EPUB engine's rule. `dropRunningHeads` (unit: book.pdf's eight heads and page
    numbers counted, each chapter title heard once).
  - **A paragraph split over two pages was two** ("…the break-" | "water held"), and a PDF's contents page was read as a chapter:
    `joinPages`, `dropContents` (unit: "breakwater" one word; no track holds three chapter titles).
  - **A figure's label was read** ("Metres", the axis of a chart beside its caption): a few words without a sentence's end next
    to a figure are left out.
  - **A footnote mark glued two words together** ("ledger¹that" → "ledgerthat"): the engine keeps no space at a raised mark; it is
    replaced by one.
  - **Every short chapter went into the next one:** a chapter of fewer than 30 words is joined to the next (a part's title page);
    the first test book's chapters were three sentences each — the test book was too small, not the rule (its chapters are
    longer now; the rule stays, unit "Part One: The Rock — Chapter 1. The Keeper").
  - **A new book kept the last run's line** ("Done: 3 tracks" of the book before) and, while it was read, the old book's rows: Make
    pressed meanwhile worked on the old book, and the MP3s made of it stayed in memory until the tab was left. The book shown,
    its MP3s and the line now go as soon as a file is chosen (e2e: the line empty after a new book; found by the e2e suite
    under the load of a sweep, where the new book took longer to read).
  - **Found, left as it is:** Whisper base.en hears Piper's Indian English voice through its accent ("Tomorrow, what it go" for
    "Mara watched it go") — the suite checks that each file says its own chapter far more than any other, Kokoro's voice at 90 %
    of the words.
  - **The tests' own slips:** "x2" is a word (the expectation said otherwise); the offset of the Info frame in an MPEG-2 mono frame
    is 13, not 21; ffprobe's duration counts the encoder's delay and padding (the exact length is the LAME frame's); PyAV 19 refuses
    faster-whisper's decoder call (FFmpeg decodes for it); the Hugging Face download of Whisper needs `HF_HUB_DISABLE_XET=1` here;
    the refusals were checked against the note of the file before (by the file's name now); the count of workers includes the
    page's other workers (before and after Stop compared).
- **Articles → Kindle (potentials #106, 27 Nov 2026), found while building it — each with a check that would catch it:**
  - **Chrome's MHTML leaves a page's scripts out — its JSON-LD with them:** the article's date was lost and the author was the
    byline line as it stands ("Priya Sharma · 20 November 2026"). The date now comes from the article's `<time>` where the
    metadata has none (article.wasm), and a byline's date or reading time after a separator is cut off (`cleanByline`; unit:
    the same author and date from all four saves of each page).
  - **Readability leaves a lead photo out** when it stands above the article's text (Firefox's Readability.js does too — checked
    on the same page): the page's og:image is put on top when it was saved and the article does not show it (unit: the lead
    photo first in the MHTML, web archive and folder saves, absent from HTML only).
  - **A frame of a Chrome MHTML points at its saved part** (`cid:frame-…@mhtml.blink`), so an embedded video vanished; its
    address is put back from the part's Content-Location and it becomes a link (unit: the YouTube embed a link in every save).
  - **The text glued blocks together** ("Total timeThe time spent…", a table row one word): it was the page's raw text. It is
    made from the written XHTML now, a line a block (the words counted and read aloud from it).
  - **A tracking pixel was a picture of the article** (Readability.js keeps it): an image sized 1 × 1 by its page is none now.
  - **A page saved as HTML only had no address:** taken from its canonical link or og:url (`canonicalOf`).
  - **A pasted selection without a page title was titled "Pasted 1":** its first heading now (taken out of the text, the chapter
    shows the title on top), else its first words.
  - **Found, left as it is:** in a page saved "complete" with spaces in its folder's name (Chrome writes them as they are), a
    `srcset` breaks at the spaces — browsers fail on it too; the `<img src>` is the fallback, and it is found (unit: news,
    complete). Python's email package turns the CR LF of quoted-printable text into LF; the engine keeps RFC 2045's canonical
    CR LF (an HTML parser reads both alike) — the unit suite compares text parts with LF line ends and says why.
  - **The tests' own slips:** the code block's sentence was listed last (it stands third); the footnote link's attributes come
    in another order; "a block inside a paragraph" was closed by the HTML parser before our writer saw it (a heading and a span
    test it now); the tab's own CSP refused Readability.js as an inline script (it runs in a blank page of its own);
    Readability.js's textContent glues a table row's cells into one word — its article is read as a page shows it (innerText).
- **EPUB Reader (potentials #71, 27 Nov 2026), found while building it — each with a check that would catch it:**
  - **The first book never opened** ("Opening…" for ever): MuPDF's module waits for its WebAssembly (a top-level await); in a
    module worker that imports it statically, a message that arrives during the wait finds no `onmessage` yet and is lost.
    MuPDF is imported dynamically now, after the handler is set (CLAUDE.md §4; the e2e suite opens a book first thing).
  - **The book was laid out again and again:** the "Back to page" button and then the selection bar appeared in the column of the
    reader and took room from the page; a smaller page is a new layout, which clears Back and the selection, which gives the
    room back — a loop (and a selection that vanished at once). The bar under the page has a fixed height, the selection bar
    floats over the page (e2e: Back, then a drag-selection and Copy).
  - **A FictionBook's title became its file name:** MuPDF keeps a FictionBook's title with the parsed document, and styling the
    book parses it anew without it — only in the browser's worker (Node kept it). The title and author are read right after
    opening (`metaOf`; e2e: the title shown).
  - **MuPDF ignores `page-break-before` in a user style sheet** (`page-break-after` works): a MOBI's chapters ran on after
    `<mbp:pagebreak/>`; the page now breaks after that element (unit: each chapter at the top of its page).
  - **MuPDF reads past a MOBI's DRM** (its reader skips the encryption field) and would draw the ciphertext; the tab refuses it in
    words (unit and e2e: drm.mobi). An EPUB with Adobe's DRM gets only MuPDF's warning: refused in words too.
  - **Code ran off the page** at large sizes (`<pre>` does not wrap): words of the book were lost; code wraps now (unit: every word
    of the novel at 30 px).
  - **`mupdf.js`:** `search()` is case-sensitive unless told `ignore-case`; `isReflowable()` returns nothing (no `return`);
    `getPixels()` is a view into MuPDF's memory (copied before the next drawing); the font hook cannot load WOFF.
  - **The tests' own slips:** "epub" leads to PDF → EPUB (its id is "epub"), not the reader — the search case kept as it was; the
    phone's window is 664 px high in Playwright's iPhone 13 (not 844); the label of a spread was read before the key had turned
    it.
  - **Two older suites raced under load** (the site-wide sweep with the reader in it, eight suites at once): `lazy` gave the search
    box half a second to fetch textcore.wasm and the keywords and rank them, and `scroll-focus` counted the invoice's controls on a
    phone while its tab still said "Loading…". Both passed alone. They wait now — for the results to show (and the page Enter
    opens), for the tab's view to be built — with the same checks (1,095 / 1,095 in 11 suites; both again under load).
- **PDF for Kindle (potentials #109, 27 Nov 2026), found while building it — each with a check that would catch it:**
  - **The first or the last line of every piece was missing.** MuPDF's redaction removes a character whose box touches a
    redaction area — and that box is the advance by the font's ascent and descent, taller than the ink: the boxes of two
    lines overlap the gap between their letters, so a rectangle edge in the gap took the next line too. Now four big
    rectangles stand a character's height off the piece and thin bands through the centres catch the outside characters
    nearer than that (`redactionAreas`; unit: three lines of overlapping boxes, the middle one kept whole; on every fixture and
    real PDF each line once on the screens).
  - **No figure or formula was ever found:** imgproc's `inkRegions` takes the boxes to skip as x, y, width, height, and the
    engine passed two corners — every line's box grew to the page's far corner and hid all drawings (unit: the plot, the
    formula and the table each whole in one piece; the binding documents the convention now).
  - **Columns joined by a rule:** the thin rules round the Federal Register's note and under its masthead stood across two
    columns' tops and the XY-cut kept the columns together (two side by side, small, on one screen). Thin rules are drawn but
    find no regions.
  - **Screens ended half full:** the gap chosen was the widest in the window, and between two lines without descenders and
    ascenders a gap is a row wider — a screen of the Federal Register ended at 62 %. Now a gap of half a line or more (a
    paragraph's end) wins, else the lowest (unit: `nextCut` on rows; the Register's screens filled).
  - **No gap at all in text set 10 on 10 pt:** at 2 px/pt the point between two lines is two rows, both grey at the letters'
    edges; and the protected band of a line reached up to 0.75 of its size. A row is blank below luma 160 now (figures are
    still found at 200), and a line's letters are protected from 0.6 of its size above the baseline.
  - **Side-by-side figures made the text small:** the screens were as wide as the regions side by side — here two photos —
    and the full-width text under them was drawn at half size. The screens are as wide as the text columns (regions side by
    side holding a fifth of the page's text); "(b) Brown bear" under its photo stays with it (a line right under a figure,
    within its width, is its caption).
  - **The tests' own slips, fixed in the tests:** the pixel comparison drew the screen at k · s instead of k / s, then shifted
    the piece by a fraction of a pixel, then read MuPDF's pixels after the next drawing had moved its memory
    (`getPixels()` is a view — copied now); at 2 px/pt MuPDF snaps small glyphs drawn through a form to its sub-pixel grid
    otherwise, and at 4 it samples photos otherwise — compared at 3 px/pt, every vector piece is the page's pixels exactly.
- **Newspaper Clipper (potentials #110, 27 Nov 2026), found while building it — each with a check that would catch it:**
  - **Tesseract's page layout lost whole columns next to a picture.** The picture's grey, binarized by Tesseract, looks
    like a halftone, and its picture finder grew from it into the columns beside it (`pixSeedfillBinary` from the halftone
    mask into the page's ink: on a soft photo letters touch); with the picture painted white the page read 618 words
    instead of 466. A light unsharp mask before reading read both such pages whole (536 → 673, 597 → 675 words); the unit
    suite holds the recorded reading of one of them (`tests/fixtures/news/news-19-still.reading.json`) to its stories.
  - **Soft text taken for vertical text.** On a blurred page Tesseract marked most columns PT_VERTICAL_TEXT (13 blocks of
    23) and read them turned: 136 words of about 690. No parameter switches it off (`textord_tabfind_vertical_text` steers
    the page's direction, not a block's: `TabFind::MarkVerticalText` marks blobs by their neighbours). A strong unsharp mask
    read it (626 words, no vertical block); it is used only when a reading shows the sign (`readingOf` counts the words of
    vertical blocks) or lines of the page no word covers. Both faults came and went with a 0.8 % change of the photo's
    size — a page measured once proves little: `scripts/measure-clipper.mjs` on 16 photos.
  - **Headlines by their words' height failed both ways.** Tesseract's boxes of whole lines of justified text were
    sometimes twice as tall as their letters (taken for headlines), and a one-column story's headline of capitals and
    small letters without descenders is hardly taller than a line of text with them (missed). A headline's letters are
    wider: the rule is now the width of its letters (1.3 × the text's) with a little height (1.15 ×); a headline run inside
    a block must stand apart from the lines round it (a line of text whose words came out blurred and wide is no headline).
  - **One word's box decided the layout.** A headline's descender ran into the picture under it ("Monday": 114 px tall where
    its words are 67) and the picture became the neighbouring story's; another into its columns, which then lay "above"
    the headline's bottom and were left out. Stories and the reading order are laid out on core boxes (`coreBox`: the
    first and last lines' typical words, a word taller than its block's words by a quarter cut to that height).
  - **The XY-cut kept a headline and its columns together** when the headline stood 10 px over them (a quarter of a line
    was the smallest gap it cut at): the columns were read in the order they came. Block boxes are cut at 2 px.
  - **Columns under another story's picture joined a story beside them** (they start at the same height); a row of columns
    that start together is now one unit, and a column that goes up — block by block — to another headline stays out.
  - **Tesseract joined blocks:** two columns and a headline into one block (each line running across the gutter), a price
    line with a column far under it. A block is cut at the gutters no word crosses and at gaps of a line and a half.
  - **The tab:** its engine set lacked the unsharp mask (`r.sharpen is not a function` — the e2e suite's first run); the
    parts list's grid column grew to the longest label and pushed the move buttons off a phone's screen (the e2e suite
    checks them on the screen now); the labels "Part 1" were too small to read back (made the text's size) and the
    clipping had no margin (Tesseract missed the label at its top edge).
  - **The start page went over its budget** with the two new tabs (181 KB of 180: their registry lines, icons and
    styles; the lazy suite). Every one of the 282 icons came with the start page, 99 of them only ever drawn inside a tab:
    the icons are now two files (`scripts/gen-icons.mjs`) — the start page's 183 and the tabs' own, fetched with the first
    tab — 167 KB at the start. An icon missing from the map is drawn as a circle with `data-missing`, and the lazy suite
    fails on one on the start page or in any tab's first view (desktop and phone).

## Number Detective (27 Nov 2026; built — potentials #84)
Found while building it, each with a check in `tests/unit/numcheck.test.mjs`:
- **India Post's directory lists 82 PIN codes without a district or a state** (and 100 without a district): the engine trapped on
  them (a district looked up that is not there) — they are read as "listed without its district and state", with the place of
  their first three digits.
- **The directory files some post offices under another state** (110025, New Delhi's, has one under Budaun, Uttar Pradesh): such a
  district is named apart ("Also filed under"), not in the PIN code's own place.
- **A label's word "no" against an IBAN:** "IBAN NO39 …" (Norway's) was read as "IBAN no." and 39 …; the word is now taken only when
  a separator follows it.
- **Small tables looked up by binary search were not sorted** (the short numbers: 1098 was not found); they are searched in
  order now.
- **libphonenumber's region names refer to each other** ('*aa' = the name for 'aa'): resolved in the generator; "Isle Of Man" →
  "Isle of Man".
- **stdnum's ISBN split is of the twelve digits before the check digit**, every matching range of a level taking part (numdb's
  walk): ours split the thirteen and took the first range — 82 ISBNs of the 979 ranges were hyphenated otherwise.
- **libphonenumber places only landlines in India** (`isNumberGeographical`): 1860 numbers had been given Pathankot's place.
- **Braintree's credit-card-type has no RuPay**, and its Maestro range 506779 – 508999 holds RuPay's 508500 – 508999: RuPay's
  ranges are tried first.

## PDF Redact (27 Nov 2026; built — potentials #61)
Found while building it, each with a check in its suites:
- **A redaction took letters of the lines next to it** (`tests/unit/redact.test.mjs`): MuPDF removes every character whose box (the
  font's ascent to its descent) touches a redaction, and on lines set solid those boxes reach into the neighbouring lines. The
  text is redacted by a band through the middle of each line; a box drawn by hand over one line had taken letters of the line
  above, which then stood missing beside the black box — it is redacted by bands through the characters whose middle it covers
  (the test fails without the fix).
- **Leaving the tab while Tesseract started up gave an uncaught error** ("Cannot read properties of null (reading
  'postMessage')", `tests/e2e/pdf-redact.e2e.mjs`): Tesseract.js made the picture's PNG itself (canvas.toBlob, a task of its own)
  after it was called, the tab's leave ended the worker meanwhile, and the job was then sent to no worker — a rejection no
  `catch` of ours received. `src/lib/ocr.ts` hands over the PNG bytes itself (the same bytes) and refuses a worker it ended; the
  OCR, Photo Dictionary, Newspaper Clipper, paste and book suites run again on it.
- **The boxes over the places failed WCAG 2.2's target size** (24 px; axe-core): they are as small as the text they cover. They
  are a pointer's shortcut now, hidden from screen readers, and the list's ticks — rows of 44 px on phones — are the control
  (2.5.8's "equivalent" exception).
- **The result's Download stood in a second fixed bar on phones** (`actions()` is the phone's bottom bar): a row in the card now.

## Safe ID Copy (27 Nov 2026; built — potentials #93)
Found while building it, each with a check in `tests/e2e/idcopy.e2e.mjs`:
- **The card's dark band along its top was cut off** (the copy began under "SPECIMEN IDENTITY CARD"): the OCR's page finder keeps
  the light part of a page, and the Doc Scanner's network and imgproc's outline also stop short of a dark band on a dark desk
  (4 – 6 % of the card's height). The card is found by the Doc Scanner's finder and straightened with a margin of 14 % round it;
  the copy shows the whole card with a thin border of the desk.
- **"Save PDF" made the file and waited for a second click** (a "Download" button in the result): a PC downloads at once now; a
  phone shares from a tap of its own (sharing needs a fresh tap).
- **A 4 4 4 4 number is not always a VID** (a card number has the same shape): one that fails the check is hidden only after
  "VID" (unit `idcopy`).

## Make PDF Searchable (27 Nov 2026; built — potentials #3)
- **The start page had reached its budget** (`tests/e2e/lazy.e2e.mjs`: 180 KB; at 184,053 of 184,320 bytes after Safe ID Copy):
  the stylesheet carried every tab's styles (86 KB built). The rules only one tool module uses moved beside it
  (`scripts/split-tab-css.py`: 54 tab stylesheets, loaded with their tabs; 376 of the 1,105 rules moved, each rule in exactly
  one place); the start page is 154 KB. Every tab's first view, on a PC and a phone, was drawn before and after and compared
  (both builds of the same tree, the split undone in a copy); `tests/unit/css-vars.test.mjs` reads every stylesheet now.
- **The first tries broke tabs, each found by the screenshots:** (1) `src/ui.ts` builds a button's class as `btn-${variant}`,
  so `.btn-ghost` looked named only by the tools that name it once and its rules moved into one of them — ghost buttons with
  borders in eight tabs; (2) a note's class is built as `note note-${kind}` — `.note-ok` went to Compress PDF and every other
  tab's green note turned blue; (3) the keyboard's `.kb-key { flex: 1 1 0 }` moved and now loaded after
  `.kb-Space { flex-grow: 6 }` (its class built as `kb-key kb-${code}`), so it won: the wide keys narrowed. The script now
  takes a beginning before `${…}` or `+` anywhere in a string as a class the file builds, finds class names only inside
  strings (a variable `el` made `.el` look used everywhere), and keeps a rule when a later rule of the same specificity
  setting one of its properties could style the same element (a tab's sheet loads after the shared one).
- **The OCR's reading path straightens a page** (finds it and draws it square): a scanned page's words would no longer stand where
  the scan shows them. `readPage` takes `straighten: false` (the rest of the clean-up stays).
- **A closed `<details>` has no innerText** (the e2e suite's own slip, fixed in the test: textContent).

## PDF Compare (27 Nov 2026; built — potentials #15)
- **Myers' algorithm split edits at common words** (measured before the choice: 10 changes that were not made in 615 edits —
  a "the" in an inserted phrase matched one far away); the patience algorithm found none, and histogram told a moved clause the
  wrong way round. Patience it is (docs/WASM-AUDIT.md 190; the unit suite holds it to the measurement).
- **diff-match-patch's clean-up merged a moved clause with the clauses round it** (on histogram's answer: a 210-character
  paragraph between two larger changes is "noise" by its rule) — capped at 3 tokens and 20 characters.
- **The pages were squeezed in their column:** a grid of limited height gives an item with aspect-ratio and overflow hidden no
  minimum size, so the pages shrank to fit and overlapped (the screenshots showed it) — the column is a plain block now.
- **The two columns pushed each other back:** scrolling one moved the other, whose scroll event then moved the first again
  (after a slow frame the 120 ms pause was over) — each column now ignores the scroll it was given.
- **The switches stood in one row**, each label running into the next switch — in a grid of their own now.
- (Test slips, fixed in the suites: a "moved paragraph" made shorter than the text it moved past — the engine rightly moved the
  shorter run; a turned page's comma measured by its box instead of by the text's direction; the top line of the second column
  measured instead of where the first column's top words stand in it; the OCR's "itis" against a moved paragraph's exact text.)

## PDF Tables → Excel (27 Nov 2026; built — potentials #16)
- **MuPDF's own table finder lost the amounts** (`table-hunt`, tried first under STANDING RULE #1): 4 of the statement's 7 columns,
  its second page split into two tables, the bill's tables at 2 of 4 and 2 of 3 columns — our finder in textcore.wasm instead
  (docs/WASM-AUDIT.md 191).
- **The last row's narration lost its second line:** a one-chunk line at a table's end was taken for a note under it — kept now
  when it follows the line above as closely as a cell's wrapped lines do.
- **A scanned statement's rows ran together:** the OCR's word boxes hold only the ink (half as tall for a word of small letters),
  and the finder measures its gaps in word heights — each OCR word is as tall as its line now (`ocrWords`).
- **A scanned statement lost its header:** the rule under it leaves a wider gap than a line's — a header is looked for up to two
  lines and 3.5 word heights above the first row.
- **An account's details read as a table of their own** in the browser (not in Node: the tab reads a scan in one block, which
  spaced the words wider): "Account holder: … | 14 Gangapur Road …", "Account number: … | IFSC: …", "Opening balance: …" — three
  lines of two chunks, the third with both in the first column. A table's lines must now reach two columns or more, three of them
  (a unit check with the browser's layout of those lines).
- **The tab showed the last PDF's tables while reading the next** (the summary was not emptied as a file started — the suite
  caught "2 tables found" for the scan, the bill's) — emptied now.
- **The preview showed dates as 2026-11-01** (the cells as the files hold them) — it shows them as printed; **the .xlsx showed
  them as 2026-11-01 too:** a date is written in the form it was printed in (`dd\/mm\/yyyy`, separators escaped so that Excel keeps
  them on any Windows); LibreOffice shows them so (the unit suite asks it for the cells as shown — its CSV filter's 9th option: by
  default it writes the dates in its own form).
- **The table's outline cut its first and last letters** — drawn a few points outside the words.
- (Test slips, fixed in the suites: two precedence slips in `a && b || c` checks; a locator that took the result card holding all
  the tables for one table's card.)

## World Clock (28 Nov 2026; built — potentials #73)
Found while building it (unit `worldclock` 39, e2e `worldclock` 55):
- **Sunrise "6:57" where astral says 06:57:52** — the time was cut to the minute; sun tables round to the nearest one (`sunClock`: 6:58).
- **"Eastern Time" found Detroit, Grand Turk and Marengo before New York** (equal scores go to the record that comes first, and the zones
  came in alphabetical order) — the zones of the largest cities come first now.
- **"+9" found nothing and "UTC+5:30" found Kabul** (the colon split the offset into two words; "utc+4 30" was one letter away from
  "utc+5 30") — an offset is one word ("5:30" folded to "530"), with its bare forms ("+9", "+0530") among the zone's keywords.
- **On a phone the first clock was a screen and a half down** (seven sets in four rows, the hours and the look-ahead slider in three) —
  the sets scroll sideways in one row, the hours and "Look ahead" share a row, the description is shorter.
- **"world clock", "london time" and "what time is it in" opened the Time Zone Converter** (its keywords) — they are the World Clock's
  now; the converter keeps "time difference", "ist to pst" and its other conversions.
- **The accessibility check hung under Playwright's paused clock** (axe waits on timers) — the suite resumes the clock first.
- **The X11 / Wayland sweep missed two notes when eleven suites ran at once** (it reads each tab 400 ms after opening it) — alone it
  passes; the harness runs a failed suite again by itself.

## Spell Checker (28 Nov 2026; built — potentials #10)
- **Hunspell's own order put the right word far down for a capitalised word:** "Teh" (a sentence's start) had "The" ninth — Hunspell
  lists the candidates of the word as typed (Te, Th, Eh, Tet, Ted, Meh …) before those of its lower-case form. The suggestions are
  ordered by our rules now (`rank.hxx`, measured — CLAUDE.md §3).
- **Ordering by word frequency alone was worse than Hunspell's order** (84 against 86.5 % right first on codespell's list): two-word
  splits ("co trolling" for "cotrolling") cost one space and won; they count now as their words together by chance, less 1.
- **"alot" → "lot" first** after the frequencies came in (Hunspell had "a lot" from the dictionary's REP table): candidates the table
  makes get +2.
- **Enter in "Change to" before the suggestions had come threw** (`includes` called on the pending promise) and changed nothing;
  **Change before them ignored the word** (an empty box meant "keep it"): Change now takes the first suggestion once it is there.
- **No Undo once the last mistake was fixed, or after Clear** (the buttons were drawn only beside a misspelt word).
- **"Dr. Rao": the full stop of a title ended the sentence**, so the name after it was checked; titles and initials end no sentence now.
- **A PC showed "null" under the tab** (the phone's bar, absent on a PC, appended as text).
- (Test slips: Playwright's iPhone 13 has a viewport of 390 × 664, not 844; a count of marks matched the text before the new one —
  the suite waits for the words themselves.)

## Camera Reader (28 Nov 2026; built — potentials #81)
- **"1-0-1 x 5 days" said "by 5 days"** (the "x" of a strip, 1 x 10): a course of days is "for 5 days"; **"½-0-½"** was no dose (a word
  boundary before ½); **31/02/2026** became "31 February" (only the day's range was checked: the month's last day now); **"+91"** came
  out "p l u s" (the + spelt with the digits).
- **Headings by height went wrong both ways:** a word with an ascender and a descender ("paracetamol." alone on an item's second line,
  "Yours faithfully,") has a tall box and was made a heading; a line's whole box could not tell a large title without descenders from
  text with them. Each word's type size is now worked out from its box and its letters (`emOf`), a slash's and a comma's reach counted
  (a date "27/11/2026" was large type).
- **A label of the text's size in bold** ("Dosage", after a sentence) ran into the sentence before: a short line after a sentence's end
  stands alone.
- **"Read aloud" took the Text-to-Speech tab's searches** ("read aloud", "read book aloud"): the keywords are the camera's and paper's.
- (Test slips: Whisper writes a spoken "milligrams" as "mg" and hears Piper's accent less well, and Piper's voice varies from run to run
  — the medicine leaflet is measured by its words heard in order, units written alike on both sides.)

## Bill Splitter by Photo (28 Nov 2026; built — potentials #78)
- **The first person paid every leftover paisa:** the split rounded each item and each charge on its own (largest remainder, ties to
  the earlier person), so the leftover paise piled up on the first name — three people who had the same paid 635.69, 635.67 and
  635.64, five paise apart; a share of exactly ₹630.00 of items came out 630.01. Now the exact shares are fractions and the cumulative
  columns are rounded (`m_bill_split`): every share within a paisa of the exact one — 635.67, 635.67, 635.66 —, shares that are whole
  paise stay whole; held to an exact reckoning in BigInt fractions over 3,000 random bills.
- **"2 x Cappuccino 360.00" lost its item:** the "2" was taken for an amount — a line's amounts are the numbers after its last letter.
- **A false alarm on IGST:** GST charged on the items with packing and a discount was said not to add up — the tax is checked against
  each base bills use.
- **A gratuity printed on the bill** was left out of the split and of the total's check (a false "does not add up"); and **a line with
  an amount was taken for the restaurant's name** on a bill without a heading.
- **The selected chips in the dark theme** — white on the light accent — failed WCAG contrast (axe-core): the theme's ink colour.
- **On phones the items' names were cut** ("Veg Biryai") beside the amount: the name has a row of its own there.

## Image to SVG and Clipart Maker (28 Nov 2026; built — potentials #1, #117)
- **The palette held garbage:** `p_clip_flat` wrote only the k colours asked for into its 64-entry palette, and the binding read all 64 from
  memory nobody had cleared — "12 colours" for 8 asked for (found by the unit suite). The C clears the whole palette now.
- **A small colour of its own was lost by chance:** plain k-means++ draws one seed a step; on the suite's picture (three blocks and a 6 × 6
  yellow speck) it put two seeds in the blue block and none in the yellow one, one time in eight. Greedy k-means++ (scikit-learn's: the best
  of 2 + ln k draws a step) keeps it — eyes, buttons, a logo's small dot.
- **A speck taken in tinted its neighbour:** a colour was the mean of all its pixels after the specks were merged into it (a red block took
  a yellowish cast from the speck it swallowed). Each colour is the mean of its own pixels now.
- **The clip art lost faces:** the smoothing and the specks' merging erased eyes and mouths (a contact sheet of the photos showed blank faces at
  every setting). The ink lines (DoG on a lightly smoothed copy, inside the subject only) bring them back — measured on the astronaut's face.
- **The subject came from the 1,024 px copy:** a person small in a large photo was traced from a few hundred pixels, made larger. The subject
  is taken from the photo's own pixels now, the mask resized to it.
- **Image to SVG traced a picture at the wrong kind's size:** chosen in black and white (up to 3,000 px) and then traced in colour at 3,000 px —
  slow — or the other way round, too small. Each kind takes the picture at its own size from the original now.
- **Switching a style traced the photo again** (each style had its own number of colours): a style is the same tracing composed again now,
  at once; the colours stay as chosen.
- **The Clipart Maker's switches ran on as one line** of text and switches on a PC: they stand one under another.

## Settings page (28 Nov 2026; built — to-do #39)
- **Chromium closes itself — the whole browser, SIGTRAP — when a page reads a folder's handle back from IndexedDB in a private
  (Incognito) window** (Chromium 153.0.8010.12, the headless shell and the full build alike; Playwright's contexts are such profiles):
  storing the handle works, reading it back kills the browser; a real local folder (got by a folder dropped through CDP's
  `Input.dispatchDragEvent` and `getAsFileSystemHandle()`) and the private file system's root alike; in a normal profile
  (`launchPersistentContext`) both are read back and written to. Found by the suite: choosing a folder closed the page at once (the page
  read the handle back to show it). No report found ([Opera](https://forums.opera.com/post/382777) has a similar one; Chrome moved
  in-memory IndexedDB to SQLite lately — [blink-dev](https://groups.google.com/a/chromium.org/g/blink-dev/c/jEDGJfRibfM)). The page keeps the folder
  of a visit in memory, reads IndexedDB once a visit, and in a window that looks private — a storage quota below twice the script heap's
  limit (the quota is a share of the memory there, of the disk otherwise: here 4 GB against 10 GB, the heap 3.5 GB) — never stores or
  reads the handle (the folder for the visit only, said). The suite runs the folder in both kinds of profile.
- **A change of Favorites drew the Settings page again** (the shell re-routed for every page but an app's): the import's message vanished
  at once, and removing a favorite there jumped the page to the top. The Settings page now only refreshes the tab row's count. **The same
  re-route on the start page and the category pages scrolled to the top** whenever a card's star was clicked (a card far down the page —
  on a phone especially — lost its place, and a keyboard its focus): the card clicked now stays where it was on the screen and its star
  keeps the focus (a card gone from Favorites: the next one's).
- **Two tabs, one file each — but whose content?** A tab's file is written 1.5 s after its change, and holds the settings as they are
  then: a change in another tab within that moment is in it too (the consolidated settings, as the owner asked). The suite's first try
  expected each file to hold only its own change; it now waits for each file.
- **The Camera Reader's voice and text controls show only once a page is read** — the suite reads a leaflet first (with "read aloud at
  once" off on the Settings page, which it then checks: no voice fetched).
- **The EPUB Reader suite assumed the old page size** (found while running it for the Settings, 28 Nov 2026; it failed the same way on the
  build before): the Documents category's row of apps has grown with the PDF apps, the reader's page is smaller, and the test book lays
  out as 81 pages. Three checks took their page for granted — End must show "Pages 80–81" (an odd count ends on a page alone); the words
  kept in view after a larger text were looked for on the left page and the page after the spread, not the spread's right page, where
  they now begin; the web link was clicked on a page no longer on the screen. The reader was right each time; the checks now read the
  spread whole, accept a last page alone, and bring the link's page into view (and go back).
- **The unit suites share their thread's globals:** the Settings' suite gives Node a stand-in `window` and `localStorage` and leaves them
  as they were; no settings file is written there (the switch off from the start) — `src/lib/color.ts` looks for `document`, so the
  suite stubs no `document`.

## Windows check, run 21 (28 Nov 2026): the suites changed for run 20, the anime looks, Python, lazy loading
1,346 of 1,346 checks in 9 suites (the four Cartoonizer suites — the anime looks among them —, Settings, Python, the regex flavours,
lazy loading, the OCR copy). What its notes showed:
- **Chrome 158 does not show a private window** (quota 10 GiB, the same as a normal profile's; script heap 4 GiB): the Settings page
  treats it as a normal window — the folder is stored in IndexedDB and read back after a reload, and Chrome 158 on Windows did not close
  itself (Chromium 153 on Linux does). Whether Chrome 158 on Linux does: the Windows check with `linux: true` (a job of its own, new — the
  newest stable Chrome of GitHub's Ubuntu runner; a workflow of its own could not be run by hand from main: GitHub takes the list of
  such workflows from the default branch).
- **The dark-theme contrast failure was a transition half-way:** the "All" tab fades out of its "on" colours over 150 ms when the
  page leaves the start page in the same document; axe measured `#8a92a0 on #262a41` (4.49 : 1). The suite waits for the page's
  transitions to end before axe now (a fresh document has none; the sweep waits 500 ms).
- Python's Stop in the middle of a flood passed when run alone (under load it took 5.3 s).
- **Run 22, Google Chrome 158.0.8127.36 on Ubuntu** (the Windows check with `linux: true`): Settings 97 / 97, the anime looks 25 / 25. Chrome
  158 on Linux does not show its private window either (quota 10 GiB, script heap 4 GiB), and reading the folder's handle back there does
  not close it: the fault was Chromium 153's (Playwright's build in this sandbox), not Linux's. The owner's Chrome is safe either way; the
  guard stays for a browser that shows its private window and may have the fault.

## Windows check, run 20 (28 Nov 2026): the 14 suites fixed after run 19
580 of 586 checks; the six that failed:
- **The Cartoonizer's forced-WebGL comparison (two checks).** Run 19's note was wrong: the runner's Chrome does give a page a WebGL
  context — a plain one. TensorFlow.js asks for its context with `failIfMajorPerformanceCaveat` (tfjs-backend-webgl's canvas_util),
  which a browser refuses where it draws in software only; the probe asked for a plain context, found one, and expected WebGL to work.
  It now asks as TF.js does. (The tab was right: in its usual mode it skips software WebGL and paints on WebAssembly.)
- **The Settings page's private window (three checks).** Chrome on the runner did not show the suite's window as private (the page's
  test, `privateWindow()`: a storage quota below twice the script heap's limit) — so the folder was remembered, and read back after a
  reload without closing the browser: the crash Chromium 153 has on Linux did not happen there. The suite now says what the browser
  shows (its quota, its heap, its version) and expects the private window's behaviour only where the browser shows it; elsewhere the
  normal one — and then the handle read back from IndexedDB must not close the browser.
- **A contrast failure in the dark theme on the Settings page** (the label of the "All" tab) that Linux does not have: the check now
  names the colours axe measured, for the next run to show.
- **Under load, passed alone:** a settings file that had not come within 9 s (the suite waits 20 s now: it was a wait, not a limit);
  the OCR copy check of a tab left during a reading.

## Cartoonizer: the anime looks (28 Nov 2026; built — the owner's "finish off the small choices")
- **Not the tab's: a full disk.** The first local run crashed pages in four suites at once — "Page crashed", "The source image could
  not be decoded", a file chooser that timed out —, the lazy-loading suite alone too: the session's disk allowance was spent (old builds
  in the scratchpad, 6 GB of uv's cache from the offline voices). With room again every suite passed (docs/HANDOFF.md, traps).
- **The pixel loops were TypeScript in the first version** (the network's input and output, a value at a time): moved into
  imgproc.wasm (`p_anime_in`, `p_anime_out`) — the compute rule —, in single precision, which is numpy's float32 arithmetic of the
  looks' own code exactly (the double-precision TypeScript could differ from it in the last bit).
- **ONNX Runtime Web against native ONNX Runtime on the face portrait:** up to 8 of 255 apart — its InstanceNormalization over a
  layer's 8.4 million values at once is less exact (docs/WASM-AUDIT.md, 115); the scene looks agree to a step of rounding.
- **The suite:** its Save check read imageInfo's `format` (it is `type`); the Save refused on purpose later was counted as a page
  error (it is logged by the button, as the AI styles' refusal is).

## Python Scratchpad: sqlite3, bz2 and lzma built in (28 Nov 2026; the owner's "finish off the small choices")
- **CPython's configure left `_sqlite3` "missing" without saying why on the page:** its link checks add `-lsqlite3`, and the WebAssembly
  link found no such library — the archive named on its own was not enough (bz2 and lzma passed). Each library is named by its folder.
- **The reference runs the same libraries:** the native Python that writes the suite's answers is built against the same SQLite 3.54.1 and
  liblzma 5.8.4, with the same SQLite options (no WAL, single-threaded, the unix-none VFS), so the cases can hold a database file's size and
  a compressor's bytes — 23 programs more, every one byte for byte.
- **The tab said "about 13.5 MB"** for the first run: 15.4 MB now (the unit suite holds the sentence to the files' sizes).

## Windows check, run 19 (28 Nov 2026): the suites of everything built since run 18
The 56 suites of what was built after run 18 (27 Nov: the four groups of potentials, the Settings page, to-do #38 and #40) and the
sweeps over every tab, in Google Chrome on GitHub's Windows runner: 2,758 of 2,772 checks passed; the 14 that failed, in 14 suites:
- **Image to SVG and the Clipart Maker: an older result could land after a change (a real bug, both tabs).** A change starts its new
  tracing 250 – 300 ms later; a tracing already under way was still allowed to show its result in that moment — under load the suite saw
  a "threshold" from before "A photo of paper" was switched on, and Save in that moment would have saved it. A change now makes the
  tracing in progress stale at once (`seq++` when it is scheduled).
- **Tests that took Linux for granted:** a module imported by a Windows path (`import("D:\…")` — Book Page Flattener, Newspaper
  Clipper: `pathToFileURL`); a fixture's path from a URL's `.pathname` (`D:\D:\a\…` — Diagram Editor, Settings: `fileURLToPath`);
  Windows keeps a line break on the clipboard as `\r\n` (Bill Splitter, Camera Reader, Spell Checker, Image to SVG); Python prints
  `\r\n` there (Watermark's zip listing); Git for Windows writes a patched file with `\r\n` (`core.autocrlf` — the Text Diff's patch
  applied with it off); Chrome on Windows lets a page without the leave write to the clipboard while it has the focus (the OCR suite's
  "refused" browser is a stand-in now, as its Safari one is); a check of the shared clipboard redone whole when another suite's copy came
  in between; the runner's Chrome has no WebGL at all (no graphics card, no software WebGL) — the Cartoonizer's forced-WebGL comparison
  is said and skipped there, the tab itself falls back to WebAssembly.
- **A test that would have failed on any day but 27 Nov 2026:** Articles → Kindle's file name follows today's date ("Articles — 28
  November 2026"); the suite now asks the page for the date.
- **A race in a test:** the Bill Splitter's hand-typed bill was read before mathcore (fetched with the first amount) had worked the
  shares out — waited for now.
- windows.yml installs vobject, xxhash and python-docx: the .vcf / .ics files, a book's fingerprint and the watermarked .docx files are
  read back on Windows too.
Here after the fixes: the 14 suites 596 / 596.

## EPUB Reader: "Remember book" and ▷ in the reader (28 Nov 2026; to-do #40)
- **The arrow keys stopped turning pages after "Remember book" was clicked:** the switch's checkbox kept the focus, and the reader
  ignores keys meant for a form control. The focus goes back to the page when the switch has done its work (the panels did so already).
- **A page turn of a remembered book would have written a settings file** (a download, on every page while reading): the place is kept
  with `setQuietly` — stored at once, told to every view, but no file of its own; it goes into the next file and into Export.
- **Another tab turning the pages of a remembered book laid this tab's book out again on every page:** the reader followed every change of
  its Settings section from another tab with a new layout; now only a new look lays the book out again (the switch follows a book
  forgotten there).
- **Phones:** the switch pushed the title out of the top bar and the tools past the screen's edge — the title and the switch take a line,
  the tools the next; the voices' sheet put "Read aloud" below the screen's foot — the reader's panels are columns now: their heads stay,
  their bodies scroll inside them, and the voices scroll above the buttons.
- **Testing the fingerprint against Playwright:** a file chosen with `setInputFiles` and a page just opened both count as a tap in
  Chromium (`navigator.userActivation`), and a Settings page opened with the harness's `page()` is a profile of its own — the suite opens
  it as another tab of the same profile (`context().newPage()`), the way a person opens a second tab.

## OCR and Photo Dictionary: the text on the clipboard (28 Nov 2026; to-do #38)
- **The design, checked in Chromium first** (a probe of its real clipboard): a ClipboardItem whose text is a promise is kept by
  `clipboard.write()` until the promise settles, then written; a rejected promise leaves the clipboard exactly as it was; the
  clipboard is the browser's, shared by every context — the suites share it.
- **The suites' clipboard leave:** in Chromium the leave to *read* (`clipboard-read`) is a leave to write too, and a page without any
  leave is refused both. Every OCR and Photo Dictionary reading now writes its text, so the suites that only read pictures (`ocr`,
  `paste-image`'s Photo Dictionary pages) run without the leave to write — their readings say "Not copied by itself" and write
  nothing; the OCR suite grants it around its Copy check only, and `paste-image`'s OCR page waits for its reading's copy before it
  puts the next picture on the clipboard.
- **Testing "in the tap":** Chromium counts a page as tapped for five seconds after `goto`, and Playwright's `setInputFiles` sets
  the user activation too — `navigator.userActivation.isActive` cannot tell a gallery photo from a tap. The suite records the event
  being handled when each write is made (`window.event`: `click`, `paste`, or none after an await), and its stand-in for Safari's
  rule refuses a write made outside a trusted tap, key or paste.
- **A copy is dropped wherever a reading ends without text** — nothing read, a newer picture, the language or a turn changed, the tab
  left (`onLeave` drops it too: the tab's worker calls are dropped silently on leave, and their promises would never settle) — so no
  write is left waiting in the browser.

## Diagram Editor (28 Nov 2026; built — potentials #54)
- **The site's own policy refused the editor's frame:** `frame-src` named only YouTube's player, so draw.io's page (same site) was
  blocked and the frame showed Chrome's error page — the tab said "could not be fetched" (its check worked). `frame-src 'self'` added.
- **draw.io under a strict policy:** every outside address in its code was looked at before it ran (error reports — only on draw.io's
  own hosts; AI generation — off outside draw.io's hosts; Google Fonts — a picked web font only; the export server — `EXPORT_URL = null`:
  PDF through the print dialog; the PlantUML server — its converter runs in the page); in the frame it starts with no request to another
  site, no CSP violation and no `eval`.
- **Nothing kept:** draw.io keeps its settings, drafts and recent files in localStorage, and checks IndexedDB, cookies and a service
  worker — the frame's own first script gives it storage for the visit only and none of the others (checked: nothing in the origin's
  storage after opening, editing and saving; `local=1` too).
- **A missing editor was seen only after a minute:** draw.io's page loads even when its 12 MB script does not come (a resource error is
  no page error); the tab now looks for `EditorUi` when the frame's page has loaded — draw.io chains its scripts so that the page's load
  waits for them — and says so at once, with Try again.
- **The suite hung for ten minutes** on the page-close prompt it had raised (a `beforeunload` dialog left open blocks closing the
  context): accepted once recorded.
- **Open read the harness's download names** ("1795850560127-Flow plan 1.drawio" → the name "1795850560127-Flow plan 1") — the tab was
  right; the suite opens copies under the files' own names.

## SliceDiceGrapher (28 Nov 2026; built — potentials #75 with Chart Maker #25)
- **Perspective's median is not the middle value** of a larger group: the units of the South's 62 sales gave 27.5 for pandas' 28.5, the
  total 28 for 29.5 (Perspective 5.10 in Node, the WebAssembly the tab runs; an integer column gives the upper of the two middle values).
  The pivot offers no median (it was not among the owner's values); the box plot's five numbers are mathcore's `m_stats` (exact, NumPy's
  linear interpolation), held to NumPy in the unit suite.
- **The engine was forgotten as soon as it was made:** its worker was tracked under the engine's own key, and `trackWorker` releases what a
  key held — the lazy engine itself. The next paste made a new engine, and Perspective refuses to be set up twice ("server32 wasm is already
  initialized"): the board stayed empty. The worker has a key of its own; Perspective is set up once a page, after our own download of its
  two files (a download that failed never reaches it, and the next try fetches again). The suite pastes ranges one after another.
- **The pivot's own column names could meet a sheet's:** an expression named "Rows", "lo", "hi" or "bin" beside a column of that name is an
  error in Perspective — every name of ours starts with "·" now.
- **Dates handed to the engine as JavaScript dates** — read in UTC by this Perspective (checked in four time zones), but a later client
  could read them in local time; they go as ISO text now (the same day everywhere).
- **The histogram's smallest and largest value** came from a view without grouping — which gives the rows, not their minimum and maximum
  (bins from the first row's value). A group of everything gives them in its total row.
- **An American Excel's dates** (4/7/2026 is 7 April): read from the day numbers the clipboard's HTML carries behind the text (x:num, sdval,
  data-sheets-value), so no guess of the order is needed; numbers shown rounded (12 % for 0.125, $9,870 for 9,869.70) keep their exact
  values, and Excel's accounting zero ("$ -") is 0.
- **The board started 1,700 px down** on a PC (the columns' table open): the columns are folded and the board is brought into view when new
  data arrives.
- **A pasted single cell** was refused by throwing from the Paste button — the shared button helper logs that as an error: the tab says it
  (a toast and the line under the cards) and throws nothing.
- **The suite's "Value 1"** matched "How value 1 is worked out" too — exact names.

## Paper Deadlines → Calendar (28 Nov 2026; built — potentials #77)
- **Tesseract's blank lines inside a sentence:** "Your motor insurance policy expires on" / blank / "31 January 2027." — read as two
  paragraphs, the date lost what it was for; a line that ends with a word a sentence cannot end with runs on over a blank line.
- **"Rs." ended a sentence:** "Renewal premium: Rs." | "14,250.00" — the amount and the fees' sentence lost; no sentence ends after
  Rs., Mr., No., Ltd. or an initial.
- **"10:00" taken for a label's colon** ("Saturday, 6th December 2026 at 10:" + "00 am."): a label's colon follows a letter.
- **The circular's date** stood after its number on one line ("Circular No. 42/2026-27 Date: 1 December 2026") and was no "paper's date"
  — so "within 15 days of the date of this circular" had nothing to count from: a label that ends with "Date" is the paper's date
  (not a due, expiry or last date).
- **₹ read as ¥** by Tesseract: a rupee on these papers.
- **"Co. Ltd..ics"**: a file name from a heading that ends with a full stop.
- **The "Deadline" chip's colour** on its grey ground failed WCAG contrast (axe-core): each chip on the soft ground of its own colour.

## Visiting Card → Contact (28 Nov 2026; built — potentials #89)
- **PaddleOCR doubled a digit at the seam of two boxes:** a card's line read again by the second reader came back "+91 98450 0 12345"
  — its detector had cut the short line into "+91 98450" and "0 12345 (M)", boxes that overlap, and their texts were joined. A crop
  of one line is now read by the recogniser alone (`paddleRead`'s `line`; RapidOCR's use_det=False) — every line of the test cards
  read exactly; the Wi-Fi tab's second look goes the same way. And a number that keeps libphonenumber's rules is never given up for a
  surer-looking one that breaks them.
- **"020 7946 0959" on a London card read as a landline in Pune** (020 is Pune's STD code too): a number printed without a calling
  code is first taken as the card's country's (its other numbers' code, else its address).
- **"Dr." and "St" were street words** ("Dr" for Drive, "St" for Street): a doctor's name lost, "St Mary's Heart Clinic" pulled into
  the address — the two count only after a word (Harley St, Ocean Dr); a company's name with a street word is no line of an address.
- **A dark card:** PaddleOCR read the navy card as it stood ("Parther", "nairmehom.in", the address lost) — the camera helpers turn a
  dark picture over first (`invertDark`), and Tesseract read it all; but it gave two groups of the phone number a confidence of 0 and
  the speck filter dropped them — a group of digits is never a speck by its confidence.
- **"Bengaluru, 560001":** the address put back with a comma before the PIN — the town's line is "city PIN", "city, state PIN".
- **The e2e suite's "Remove"** matched "Remove this number" too — an exact name.

## Router Sticker → Wi-Fi QR (27 Nov 2026; built — potentials #88) — and the camera helpers' reading
- **Tesseract dropped a visiting card's name** (set larger than the rest) read as one uniform block (its mode 6, the reading path's
  usual layout for a page without columns) — the picture read was clean; laid out as a page (mode 3) it read the name, but nothing of a
  label with a QR code beside its lines, and it misread a receipt's total ("1907.00" as "1967.60"). The camera helpers read both ways and
  keep the better score (`layout: 'both'`).
- **A label read as the desk's grain:** a label has fewer than 25 words, so the reading path also read the whole photo, and the desk's
  grain read as letters gave more words — the count rule kept the junk. For small things the whole photo is kept only with clearly more
  words read surely (`small`, `sure`); a first try by the score let the grain win again.
- **A password read "kT7mq2Vrow" for "kT7mq2Vr9w"** in the browser at confidence 74 (in Node the soft reading went to PaddleOCR and was
  right): a name's or a password's line Tesseract is unsure of is read again by PaddleOCR, the surer value kept.
- **The label's frame read as "|" at each line's start, a QR code's modules as "wk", "[=] iy ="** — specks left out, values ended at
  wide gaps (`linesOf`).
- **Keys:** "Network Name (SSID)" cut to "Network Name" (the word boundary after ")" fails — a look-ahead now); "Password: password"
  (the value a key word) lost; a Wi-Fi "Password" right above an "Admin Username" line taken for the admin's (a login is written user
  name first: only the line above or the same line); "Default SSID:" not seen (a key after a word now counts with its colon).
- **The suite's wait matched the last photo's results** while the next one loaded — the tab counts its readings (`data-reads`) and is
  `aria-busy` while it reads.
- **"wifi qr" found the new tab before the QR Generator** — the QR Generator's keywords now hold "wifi qr" (its search case kept).


## World Radio (28 Nov 2026; built — potentials #116)
Found while building it (each fixed, with a check in the suites):
- **A stream that ends looked paused.** A media element fires 'pause' before 'ended' at the end of its stream; the player took the 'pause' for one
  from outside (headphones out, the system) and stood "Paused" instead of connecting again. Now a 'pause' at the stream's end is left to 'ended'
  (e2e: a 2-second stream — connected once more, then "the stream stopped and did not come back").
- **A stream that ends each time it starts would have been connected again for ever:** the count of tries was reset whenever sound came. Now it
  is reset only after 30 s of playing (a station that drops its listeners now and then is still connected again each time).
- **"AIR " finds "Fair FM" and "Hindi On Air":** the directory's name search finds the words anywhere; the All India Radio pick checks the names
  again (unit: the recorded stations; e2e: every name in the list).
- **Pause kept the stream open** (a live station resumed minutes late, from the buffer): Pause now lets the stream go; Play connects afresh (e2e:
  the stream asked for again).
- **The rows' buttons named "Play <station>"** did not contain the text they show (WCAG 2.5.3, axe's label-content-name-mismatch): named by what
  they show now. **The green "Playing" on the lit row** was 4.42 : 1 (#15803d on #eef0ff): the accent there.
- **The note's link to Radio Browser** was an 18 px target on a phone (the touch-target sweep): a button-sized link of its own.
- **The lock screen's card went away after Next on a phone** (to-do #41, the owner, 28 Nov 2026: "when I press next, it starts playing another
  song but that locked screen world radio card stops being shown"): a phone shows a page's media card while one of the page's media players
  lives, and Next gave the one `<audio>` a new source, which tears its player down — the session had no player, Android took the card away,
  and the next station's player did not bring it back while the phone was locked. Two `<audio>` decks now: the next station connects on the
  other deck while the one before waits paused with its source, let go once the new one sounds. Pause, which let the stream go at once (the
  entry above), took the card too: it only pauses now, the connection let go after 2 minutes, and Play still connects afresh (live). On iPhones
  the other deck gets the first tap as well (a page may start sound only from a tap, element by element). e2e: a deck holds a source through
  Next past three stations that do not play, the one before let go only after the new one sounds; the card names the new station at once;
  Pause keeps the source a minute and lets it go after two. A real lock screen cannot be driven from the sandbox: the owner to confirm.
- **Volume changes rebuilt the whole list** (the store's listener redrew every row on each move of the slider — and the focus went): only the
  stars and the chip's count are painted now.
- **The favourites shown on coming back** were the list as it was before they changed on the Settings page: read again from the store.

## Wallpapers (28 Nov 2026; built — potentials #115)
Found while building it (each fixed, with a check in the suites):
- **The Met's search the plan named is gone:** `/public/collection/v1/search` was retired on 1 October 2026 (it answers with a notice); the tab
  uses v1.1 (paginated: `limit`, `offset`). **Its `isPublicDomain=true` is not applied** — four of the twelve "landscapes" it gave were not in the
  public domain: each object is read and only the public-domain ones are kept (twice a page is asked).
- **Cleveland's pictures cannot be read by a page** (no CORS header on its picture server): left out, and the tab says why.
- **Wikimedia refused this machine** (HTTP 429, its rate limit) while the fixtures were recorded; the tab says a 429 in words ("busy — it limits
  how often it is asked. Try again in a minute.") and shows the other sources' pictures (e2e: Commons and the feed refused).
- **"More pictures" for ever:** a source whose next page came back empty kept its button (the Met's total said there were more); and Commons,
  having said it had no more, was asked for its first page again on the next "More". Now a source with an empty page or no next page has no more,
  and is not asked again until a new search (e2e: two "More" presses, the third source never asked again, the button gone).
- **A tall painting's crop was drawn off the picture:** the stage was as wide as the dialog and no taller than 70 % of the window, the picture
  inside it letterboxed — the frame's place in % of the stage was no longer its place in the picture. The stage now takes the picture's shape and
  is no wider than 70 % of the window's height allows (e2e: a 1 : 2 painting — the stage and the picture the same box, the crop inside it; a
  phone too).
- **The test's own comparison:** a fine checkerboard drawn 6.7 times smaller with the canvas's default smoothing aliased differently in the source
  and in the saved file (mean difference 8.7 for a correct crop); drawn with `imageSmoothingQuality = 'high'` it is 4.4.

## Terminal: the empty output's name (28 Nov 2026; found by the a11y sweep under load)
- The output `<pre>` carried `aria-label` without a role; ARIA allows no name on an element without one, and axe reports it as a fault while
  the element is empty — before the shell has printed its welcome (the sweep met it when the machine was busy). The output is a `role="log"`
  now (the role of a terminal's output; `aria-live` as before). e2e `terminal`: axe on the emptied output — the old build fails it.

## NASA Image Explorer (28 Nov 2026; built — potentials #114)
Found while building it (each fixed, with a check in the suites):
- **NASA's file server lets no page read a picture:** images-assets.nasa.gov (CloudFront) sends no CORS header — not even for its JSON. Its S3
  bucket does, at S3's own address: the tab reads the files there (e2e: every thumbnail and picture asked at the bucket, none at the file server;
  the stand-in answers CORS only where the real ones do).
- **The Astronomy Picture of the Day:** its API needs a key; the demo key allows 10 requests an hour, and the API answered HTTP 500 ("Internal
  Service Error") twice — left out, said in the tab.
- **The year boxes searched as each was left** (a search with only "From" filled, then another): now Enter or Search; a year that is none, or two
  the wrong way round, said and nothing asked (e2e).
- **Pictures / Videos and the centre searched with the old words** — those of the last search, not the ones typed in the box: a filter now searches
  with the box's words (e2e: "mars rover" typed, Videos pressed → its videos).
- **The words box without its row:** its style lived in the Wallpapers' sheet; NASA's Search button fell under the box — shared now. On phones the
  topics wrapped into five rows above the pictures: one row that scrolls sideways now (both tabs; e2e).
- **A long description** pushed the links and keywords far down on a phone: folded to six lines with "Read all".
- **The suite's own selector:** `getByRole('button', { name: 'Close' })` also matched a picture's tile ("Close-up of M27 …") behind the modal
  dialog — exact names now (Wallpapers' suite too).
- **World Radio's `--hue` and the maker's `--ar`** were custom properties set only by scripts; the CSS-variable check (`css-vars`, not run for
  World Radio) wants every one used to be defined: their defaults are declared in the sheets now.
- **World Radio's favourites chip had no name until the directory answered** (the every-tab sweep, under load: an unnamed button): its text was
  set when the stations' list was drawn. Named as it is made now (e2e `worldradio`: every quick pick named while the directory is held back).

## Screenshot Annotator & How-To Guide (28 Nov 2026; built — potentials #113)
Found while building it (each fixed, with a check in the suites):
- **The mosaic's corner slivers kept the picture:** the grid starts at a random place (so candidate texts cannot be pixelated on the same grid), and
  where it met the area's edge it left blocks of a pixel or two a side — a 2 × 3 block of a password's black stroke stayed black. A sliver under
  half a block now joins its neighbour (`mosaic_cuts` in imgproc.c; unit: every block at least half a block a side; e2e: no black or white pixel of
  the checkerboard left in the area).
- **The guide's PDF had no pictures:** they were made and never handed to the layout (`files` left out of `htmlToPdf`'s options): MuPDF said "cannot
  load image" and drew the captions alone. Caught by the suite's check that each page shows its picture.
- **A step's picture went to the next page without its heading:** a phone screenshot fitted to the page's height left no room for the title, the
  heading, the margins and the 4 % kept in reserve; MuPDF moved the picture on and the guide of two steps had four pages. The room is worked out
  with all of them now (e2e: two steps, two pages, each heading with its picture).
- **The test PNG reader could not read OxiPNG's palettes** (a picture of few colours is written as a palette of 1 – 8 bits): `tests/lib/png.mjs`
  reads palettes, transparency and 16-bit samples now, held to Pillow's reading.

## Long Screenshot Stitcher (28 Nov 2026; built — potentials #87)
Found while building it (each fixed, with a check in the suites):
- **A shift of a row or two matched the bars:** the typing box and the status bar are the same row after row, so shifts of ±1 "matched" them.
  Shifts under 8 rows are no scroll now; two screenshots that close are the same one (unit: no pair that shares nothing is joined).
- **Two bubbles of one width looked alike** (the dark chat: 44 rows inside two bubbles matched 300 rows apart): their insides have strong edges at
  the sides and are the same row after row. A row's detail now counts only when it also differs from a neighbour (unit: the dark chat's pairs).
- **A floating date chip and a "scroll down" button** spoiled the rows they cover, and a short overlap kept nothing clean: bands that stay put on
  either side (the same at that place in the other screenshot) are left out of the comparison (unit: a sliver of 64 rows in common, chip and button
  inside it, placed by its true shift).
- **A coincidence is not a join:** a news site's header that moved when the browser's address bar hid made a short stretch of exact rows between
  screenshots that share nothing. A join now needs a fifth of all the rows its shift lays over each other to match (real overlaps 32 % and more,
  coincidences 7 % at most; unit: every pair).
- **The seam landed in a button:** chosen in the middle of the stretch, which a narrow stretch kept inside the button's rows. Now the row whose
  pixels differ least, in the stretch and as far again on either side (unit: nothing floating kept where another screenshot shows the page clean).
- **A forwarded copy among full-size screenshots** did not join: enlarged, it is soft. Now matched at the size it was sent in, each band over
  three rows (unit `mix`).
- **"JPEG (smaller)" was not true:** a chat's flat colours make the PNG the smaller file (361 KB against 592). The formats are plain PNG / JPEG
  now, with a hint that says when each is smaller (e2e).
- **Under load** (the sweeps with the new tab): three checks made robust — `os` and `camera` wait for the tab to draw (a fixed
  pause was too short), the stitcher's Copy reads the shared clipboard again when another suite wrote to it between its copy and its read.

## Screenshot Finder (28 Nov 2026; built — potentials #76)
Found while building it (each fixed, with a check in the suites):
- **A dark chat's sent messages were never read:** Tesseract's one global threshold (Otsu's) took the green bubbles of a dark-mode chat, turned light,
  for ink — every word in them was lost ("wifi" of "What is the wifi at your place?"; the search for "wifi password" found only "password"). Each
  picture is now made ready by imgproc.wasm — turned light, then the document clean-up, which evens out bubbles and lighting —, and a screenshot is
  read with Sauvola's local thresholds (measured: the test screenshots 96.0 → 99.6 % of their words, photos 69.2 → 76.3 %; docs/WASM-AUDIT.md 210).
- **A password read with one slip was not found:** "kT7mq2Vr9w" read "KT7mq2Vrow" (o for 9) — a slip of the keyboard is allowed for words of up to
  seven letters, and the OCR's own table (O for 0) has no o for 9. A long code of letters and digits (eight characters and more) now matches with one
  slip (`find.c`); a number one digit apart still matches nothing (unit).
- **The grain of a photo without text came up as words** ("pt", "PN"): words read less than 15 % sure are left out of the index, and a picture is
  "without text" when no word of three letters or digits is read 30 % sure (in the browser the coffee photo gave "pr" and "PN" more surely than in
  Node — the canvas resamples otherwise than MuPDF; both suites check it).
- **A long scrolling screenshot would have been read at half its width** (a cap of 6 megapixels alone: 1080 × 20000 → 569 px wide, its text too small):
  a tall picture is read at least 1,000 px wide, at most 12,000 long (unit).
- **The Screenshot Annotator's swatches used a colour variable nothing defined** (`--c`, set on each swatch by the page): the CSS variables check,
  run with this tab, caught it; it has a default now (the swatches look as before).

## Is This Screenshot Real? (28 Nov 2026; built — potentials #82)
Found while building it (each fixed, with a check in the suites):
- **A JPEG's saturated colours looked edited:** JPEG ghosts worked out on decoded pixels (the first version) marked every chat bubble of a strong
  colour as "not saved like the rest" — the decoder clips a colour at 0 or 255, and what the earlier save left there is lost, so those blocks
  never dip. A JPEG's ghosts are now worked out on its stored coefficients (jpegcoef.wasm: libjpeg-turbo's coefficient reader — exact, nothing
  rounded or clipped), and blocks whose pixels are a clipped colour (5 % of them and more, channels 12 apart and more — `p_block_clip`) are left out
  of the areas. Measured: an area on none of the 323 JPEGs nobody edited (docs/WASM-AUDIT.md 211).
- **The rule for a clipped block, too strict and too loose:** clipped meant any channel at 0 or 255 at first — the black text of every screenshot
  went with it, and the edits with the text; channels 32 apart left green bubbles in, and their areas came back. Channels 12 apart and more (white,
  black and the tint a JPEG leaves on them stay), and an area that holds a fifth of the blocks looked at and more is the picture's own (a photo
  saved three times), not an edit.
- **Faint lines and a JPEG's last row looked edited:** a thin rule or a light line of text hardly changes with the quality (its error stays small
  at every one), and the partial last row and column of blocks are padded by the encoder; both made areas. Blocks whose error changes by less
  than 40 over the qualities (`G_RANGE`) and the partial edge blocks are not looked at.
- **One changed digit of an amount was not seen in the preview:** a fixed threshold on the preview's cells (a camera's preview differs from the
  picture by 20 levels in places, a screenshot's by 3.5) missed a digit painted over (11.7 against a typical 0.6). The rule is relative now — the
  worst cell 8 levels and more and 6 × the typical cell + 4 (`previewDiffers`).
- **An edited amount came out as two areas side by side** (the ₹ and the digits apart by a gap of quiet blocks): areas within 24 px are one.
- **The evaluation's own faults** (`scripts/make-realcheck-eval.py`): Pillow 12 gives a JPEG's tables in natural order, and the generator read them
  in zigzag order — no photo's own quality was found, so a photo that was a JPEG before it came here counted as saved once; and an amount drawn in
  near-black on a dark screen was invisible — its "edit" changed nothing (0 of 7 and 0 of 4 found on the two dark screenshots, as it should
  have been). The tables are compared as they come, and the amount is drawn light on a dark ground.
- **The tab:** the outlines on the picture drifted from it at some widths (the SVG was sized apart from the picture: both now in one box,
  `.rc-pin`); a card showed its title twice; waiting for the verdict alone found the verdict of the picture before (the newest picture wins): the
  suite waits until the caption under the picture names the new file.

## Scam & QR Check and Clean Link (28 Nov 2026; built — potentials #83, #101)
Found while building them (each fixed, with a check in the suites):
- **The long message's scan stopped a deploy again (4 Dec 2026, e96fe8e):** 2,050 ms on GitHub's runner against the suite's 1,500 (the
  best of three runs; about 640 ms here alone). The scan was linear — the time was in each link's analysis, 1.4 ms a link: for an
  address that is no brand's own, the two look-alike checks rebuilt and sorted the list of every brand's address and worked out each
  one's site (public-suffix lookups) and UTS #39 key again, twice a link; then ClearURLs' 206 site patterns, each tried as a regular
  expression (0.5 ms). Now the brands' sites, labels and keys are made once (`with_brand_sites`); the other two loops over the brands'
  addresses compare in place instead of building a string a domain (`is_or_under`, `holds_in_front`); and a ClearURLs provider whose
  pattern has the usual form — `^https?://(?:[a-z0-9-]+\.)*?` and the site's name — is passed over when an ASCII address does not hold
  that name (`required`; a pattern with a `|` outside brackets keeps its regex). 0.25 ms a link: the 250-link message 434 → 122 ms
  here. Every answer as before: the suite's 815 links cleaned exactly as ClearURLs 1.28.0's own code cleans them (a provider passed over
  by mistake would leave its parameters), its verdicts, look-alikes and spans; e2e scamcheck 42, cleanlink 35.
- **A refund that asks you to pay first was no scam:** "Pay the token amount to verify.officer@ybl now to get your refund" and "Send Rs 10 to
  refund.desk@ybl to receive your refund" passed with no sign. Two faults: the wording rules skipped any phrase that ran over a link or a UPI ID
  (meant to keep "kyc-update" inside an address from counting), and no rule named paying first to receive. The rules now read the message with
  every link, e-mail address and UPI ID masked (each byte an X — offsets stay the text's own), so a sentence that runs over one is read and the
  words inside one are not; a new danger sign, **pay first to receive** (a refund, a prize, a loan, earnings, a parcel; "pay … to claim / withdraw
  / release"), and "token amount" among the fees. "Pay Rs 99 to unlock premium features" stays no sign (unit links: 6 messages).
- **A phone number inside scam wording lost its mark:** "contact our officer 9876543210" was one mark of the wording, the number unmarked — the
  page marked one span a place. The message is now cut at every span's ends and each piece carries every mark over it (the number's outline and
  the wording's underline together); the legend names only what the message has.
- **A redirect said it went to Google:** Clean Link's "It goes to google.com — Google's own address" under a link that leads to example.org: the
  line now names where a redirect leads (the engine's `leadsTo`).
- **YouTube was Google:** youtu.be showed "Google's own address"; YouTube is a brand of its own now (its addresses and its name in look-alikes).
- **Wording:** a UPI amount as typed (₹4999 — now ₹4,999, ₹1,25,000, another currency by its code); "4 signs" in the banner with three named
  ("…; and 1 more" now); signs joined in one line kept their capitals ("…; Asks YOU to pay …"); ClearURLs' rule names in small letters ("for
  amazon" → Amazon); "it puts in front of itself indiapost.gov.in" → "it puts “indiapost.gov.in” in front of its own name"; "The QR code holds a
  upi payment" → "a UPI payment request".
- **Search:** "upi qr" and "scan qr" opened Scam & QR Check (its keywords "upi qr check", "scan qr scam") instead of the QR Generator and the
  Scanner; the keywords now say "fake upi qr", "qr scam", and the QR Generator has "upi qr" of its own.
- **The suites' own faults:** a folded list read as empty (innerText of a closed `<details>` — textContent now); Flipkart's clean link held to
  ClearURLs alone, which drops the variant (`pid`) and keeps the words searched (`q`) — ours keeps the variant as Flipkart's Share gives it, so
  the check is that both keep the product's code.

## Magnifier (29 Nov 2026; built — potentials #100)
Found while building it (unit `imgproc` 104, e2e `magnifier` 69; screenshots on a PC and an iPhone 13):
- **What was saved was not what was shown:** the view was 16 : 9 under a height limit, the camera's picture fitted inside it with bars, and the
  zoom's shift counted in the view's widths — moved round, the saved part and the shown part drifted apart. The view now takes the camera's shape
  exactly (as wide as the height limit allows), so the stage is the frame; the e2e suite saves at 2× in the middle and moved and finds the blocks
  where the view shows them.
- **An empty bar at the foot of a phone:** Start's bar (a phone's `.actions` is fixed at the foot) stayed while the camera ran, a strip with no
  button in it under Freeze's. Hidden with Start; the suite counts one fixed bar.
- **No way out of full screen on an iPhone:** where a page gets no full screen (the overlay), there is no Esc; a bar over the picture now has Freeze
  and "Leave full screen". Its buttons first wrapped word by word (`left: 50%` leaves an absolute box half the width): left and right 0 now.
- **Share after the tap was used up:** making the picture (and, the first time, fetching imgproc.wasm) can outlast Safari's leave to share; the
  picture is kept and "Share the picture" is a tap of its own (the suite refuses the first share as Safari would).
- **A pinch's end was never said:** the count of fingers was read after the lifted one was taken out (never 2).
- **An ultra-wide lens (zoom 0.5×) put the slider below its range:** the camera's own zoom is used from 1× up.
- **On a PC the controls were under the picture,** below the window's edge: on a wide screen they stand beside it; on a phone "Full screen"
  broke over two lines in the bar (words only there now), and the words on how to use it pushed the picture down (they give way while it runs).
- **The suite's own slips** (fixed in the suite, the tab right): the browser writes a transform with six digits; "imgproc" matched the JavaScript
  chunk's name, not only the WebAssembly; an arrow key went to the Save button the click had left the focus on; the screen was sampled with the
  picture scrolled out of view; a hidden control has no role to be found by.
- **css-vars:** the view's shape and the contrast are custom properties set by the page; their defaults are declared in the stylesheet now.

## Measure from a Photo (29 Nov 2026; built — potentials #80)
Found while building it (unit `measure` 62, e2e `measure` 51; screenshots on a PC and an iPhone 13):
- **A small sheet on a wall was out of the page finder's reach:** it takes a page of 2 % of the photo and more; an A4 sheet on a wall photographed to
  measure the wall is under 1 %. One tap inside the reference finds it now (`p_seed_quad`); the page finder's corners are taken only in the
  reference's shape (a window is no A4 sheet).
- **The snap took the print for the sheet's edge:** searching ±0.8 % of the photo round corners found from a tap reached the lines of print inside a
  small sheet (14 px in), whose steps beat the paper's against a cream wall — 21 px off. A found reference is searched a little way round (four
  pixels of the copy it was found on), and every snap now takes the reference's own edge: the side its edges step to by a vote of the first strong
  step from inside, then the strongest step that way — on a floor of tiles the far side of a joint had been taken half the time (3 px off).
- **Its first "first edge outwards" was biased on soft photos** (it measured from a point still inside the blur: 0.6 – 0.9 px off); the strongest
  step of the right side is unbiased under a symmetric blur. And single-pixel profiles let noise move the step: each profile is averaged over five
  lines along the edge now (the worst render 1.3 → 0.5 px).
- **How sure the corners are was a guess** (0.7 px for any snapped corner): on rendered photos the real error ran from 0.02 px (sharp) to 0.9 px (soft
  and noisy). The snap returns its fit's scatter; `cornerSigma` = 5 × rms ÷ √(points an edge), at least ¼ px, held by the unit suite to the error
  over nine rendered photos (RMS 0.72 of it, none above 1.23 — an honest sigma's eight coordinates exceed 1.58 σ one time in a hundred).
- **A tap near a handle grabbed the handle** (a phone's small photo puts a TV's corner beside the sheet's): a tap that does not drag places a new
  point there; on a tie the newest shape's point is taken (it is drawn on top).
- **"Width × height" pressed read white on lilac:** the button's primary class against the shared pressed style; `aria-pressed` alone now. The line
  under the photo kept "Corner 4 of 4" after a shape was done; Cancel stayed hidden while a shape was being drawn.
- **A rug was "a 111″ screen", a window "71″":** a screen only by a screen's shape (4 : 3 … 21 : 9, within 3 %) and size (≤ 122″).
- **"Tap its corners" took the first tap as a tap inside** (the reference found there, the other three taps then lengths): it asks for four corners.
- **The ± of a rectangle was its width's only:** each side's range is said ("width ± 6.4 cm, height ± 3.8 cm"); "a A4 sheet" → "an A4 sheet".
- **The suite's own slips** (fixed in the suite, the tab right): a click through the sticky tab rows opened another tab (the points are scrolled into
  the part of the window that shows them now); an inline axe script under the page's CSP (a page with `bypassCSP` for axe, as the other suites);
  a drag of a point shared by three shapes moved the newest one.


## Old Photo Album Scanner (29 Nov 2026; built — potentials #98)
Found while building it (unit `album` 42, e2e `album` 35; screenshots on a PC and an iPhone 13):
- **The binding of `p_album_map` passed no output:** the map was written at address 0 of the module's memory and the one read back was whatever
  stood in its buffer (nothing failed — the straightened print came out empty). The binding gives it its buffer now; the unit suite straightens
  every print and compares it with its picture.
- **A shot held sideways was turned the wrong way** (`turnQuad` turned the corners counter-clockwise while its callers counted clockwise); the
  unit suite draws a print with its corners' order moved on (the picture turned clockwise) and joins a shot whose corners were turned (turned
  back).
- **The largest print in view became the frame** — a shot taken with the phone sideways set the result on its side. The first shot gives the frame
  and the way up, unless another shows the print 1.3 times as large.
- **The first print finder lost prints:** a threshold of RGB distance by Otsu's method missed a dark print on a dark table and the print under
  black photo corners. ΔE in CIE Lab from the border's colour, a hysteresis threshold (the pixels joined to clearly different ones that differ at
  all) and holes filled find all ten prints of the three scenes.
- **The largest quadrilateral on a part's hull missed corners** cut off by a photo corner (it took a corner of the cut). Each print's sides are
  fitted from the directions of its outline, the corners where they meet (within 0.05 – 2.4 px of the truth).
- **In the browser every glare shot's print was found wrong** ("1 of 4 shots joined", a frame of 855 × 2400): where the cat's dark fur meets the
  print's edge on the dark table, the mask had notches, and their walls pulled the sides off. Only the outline's points on the part's hull are
  fitted now; the unit suite finds each shot's print within 0.12 px. Its line fit had divided the centroid by the wrong sum (rewritten).
- **"Restore faded colours" was set by the white border:** the stretch's bright end was read over the whole print. It is read inside 8 % of
  each side now (the faded print 25.4 → 18.6 levels from its picture in the browser).
- **"crop photo" in the search box opened the album scanner** (its keywords "crop photos from scan", "auto crop"): taken out; the Image Editor
  comes first again.
- **A small photo's preview went blank:** when the photo needed no shrinking, the page's preview was the picture itself, whose pixels were then
  handed to the worker (transferred — the page's copy emptied). The page keeps a copy of its own now.
- **The suite's own slips** (fixed in the suite, the tab right): "Trim the edges a little" is hidden until the first result; a switch's input
  is hidden (its label is clicked); a shot's glare was measured over its weak halo too (more than 15 levels from the print there, not 25).
## Social Media Sizer (4 Dec 2026; built — potentials #92)
Found while building it (unit `socialsizes` 47, e2e `socialsizer` 68; screenshots on a PC and an iPhone 13):
- **The faces' framing cut the top face's hair in a wide header:** the Wallpapers' `frameOnFaces` puts the faces' middle 8 % of the crop above the
  crop's middle (a portrait's framing) always — in X's 3 : 1 header of a group photo with two faces one above the other, just tall enough to hold
  them, it pushed the top face's hair out. The tab's own `onFaces` limits the push to the room left above the faces, and where even the faces with
  their hair do not fit, keeps the faces and chins whole (test: every size of the group photo holds both faces, and a 3 : 1 header just tall
  enough). **The same fault in the Wallpapers** (an ultrawide monitor's crop of a group): `frameOnFaces` mended the same way, with a test in
  `wallpapers` (it fails on the old code). The Wallpapers and NASA suites run again.
- **A photo named ".holiday.jpg" gave hidden files** (".holiday-instagram-square-1080x1080.jpg" — a dot at the start hides a file on Linux and a Mac;
  one at the end Windows drops): the file names lose dots and dashes at their ends.
- **"photo grid" found the Social Media Sizer before the Collage Maker** (its keywords say "profile grid", "3x3 grid", "split photo into 9"): the
  Collage Maker's keywords got "photo grid" and "picture grid" — a photo grid is a collage.
- **The first test of a crop's busiest part compared X's post with a centred crop** — a 16 : 9 crop of a 3 : 2 photo is the whole width, and the
  centred one nearly the same: the test compares Instagram's story (a narrow crop) instead.
- **A profile photo of one face held the head only** (2.6 face boxes): 3 face boxes — the head about half the square, some shoulder.

## Handwriting Analysis (4 Dec 2026; built — potentials #103)
Found while building it (unit `handwriting` 172, e2e `handwriting` 53; screenshots on a PC and an iPhone 13):
- **The letter height read 2 – 20 % low** (the median of the small letters' tops; the round tops of a, e, o sit lower than the flat ones' and a
  hand's x-height is their highest points) — reported as the third quartile of the tops' cluster: within ±7 % of the truth on every page.
- **A line found in two pieces, and a "line" of stray strokes** (a long descender, a dash) — the lines worked out again once their baselines are
  known: merged where two baselines lie within a third of the line pitch, too-small lines taken as marks. Every test page has its true number of
  lines.
- **A close-up taken for a page:** the page finder outlines something in any photo — in a close-up a stretch of the page itself, cutting through the
  words — and the close-up was measured in millimetres of a "US Letter" page. An outline is the page now only when the paper steps lighter than the
  desk on two edges and more and nearly all the writing lies inside (the OCR's `quadSteps` and `quadText`), and is of a paper's shape (a cat photo's
  outline 2.8 : 1 was taken for A4).
- **A flatbed scan's page looked for inside the scan:** an outline found in the writing, the page measured sideways at 23 lines. A picture without a
  page whose own shape is a paper's (within 1.5 %) is a scan of the page: the whole picture.
- **One A4 photo read as US Letter:** the paper's shape was worked out with the lens found from the corners — for a page seen nearly square on the
  lens is barely determined (one photo gave none, and the corners' own sides said 0.79). The photo's EXIF focal length, else a phone's main camera
  (26 mm): every test photo's shape within 0.5 % of its paper's.
- **The page's corners a few pixels in** (the finder's corners are a 224-px look's): snapped onto the paper's edges at the photo's resolution —
  within 0.5 px of the truth (margins exact to the display's millimetre).
- **A page written across its long side, or photographed sideways, could only be read upright as a portrait page** (the outline's longer side
  decided the turn). Read both ways now, on a canvas of each turn's shape, and the reading whose slant and lines change least kept (`crossness`:
  the right way 0.8 – 2.1, turned 3.1 – 8.1).
- **A cup of coffee read as "3 lines, 5 words"** and a flower turned a quarter as one level "line" of five "words" — the measures were shown. A
  reading is handwriting now when it has 4 words and more, reads as writing does, and its strokes keep a pen's steady width (their width varies
  6 – 27 % on the test pages, 46 – 114 % in photos without writing).
- **"Turn a quarter" fought by the upside-down check:** a turn by hand was turned back by the ascenders' count. The reader's turn stands now.
- **The first e2e test's assumption was wrong:** turned upside down, writing keeps the sign of its slant (a half-turn maps a stroke leaning right
  onto one leaning right); the test checks that the top and bottom margins swap.
- **Known limit, said in CLAUDE.md:** the words of a joined hand whose entry and exit strokes overlap have no gap between them to find (dancing
  83 %, homemade 71 – 73 % of their words).

## Photo Organizer (10 Dec 2026; built — potentials #63)
Found while building it (unit `photoorg` 67 — every tag as the native exiftool reads it, the dates and their sources against truth.json, renames,
shifts of a JPEG, a DNG, a sidecar, an MP4 and a MOV read back by the native exiftool and FFmpeg, dates written and taken out, a large video; e2e
`photoorg` 73 — a folder of File System Access stand-ins in Asia/Kolkata, every change read back by the native exiftool; the site-wide sweeps):
- **Writing a large video took 15.6 s and 3 GB of memory, and failed above 2 GB** ("RangeError: offset is out of bounds"): zeroperl's memory file system
  makes a new buffer for the whole file every time a write makes it longer, and past 2 GB of WebAssembly memory its pointers come back negative.
  Streaming the new file out through standard output was no way round it (zeroperl hands standard output over as UTF-8 text: 92 MB came back as 151 MB).
  The page now sizes the new file beforehand and ExifTool writes into it in place through a handle (`WriteInfo($src, $fh)`, its length from `tell`); the
  photo is read in windows that grow while ExifTool reads on, and Perl's I/O is unbuffered (`PERLIO=:unix`): 0.8 s and 48 MB.
- **Values did not read as `exiftool -j` writes them** (SubSecTime "345" a string, not 345) — the read script uses exiftool's own rule for a number
  (EscapeJSON), held to the native tool for every tag of every test file.
- **A text file named .jpg was a photo without a date** — ExifTool reads it as TXT and says nothing wrong; a file whose type is no picture or video is now
  "not a photo or a video (ExifTool reads it as TXT)", listed as not read and left out of every change.
- **"Subroutine jv redefined"** on the second run of the read script in one interpreter — said quietly now (`no warnings 'redefine'`).
- **Rename, Shift, Write and Undo were pressable with nothing to do** after their first use: the shared button enables a button again when the promise of
  its click settles, after the tab had set it. Their clicks return no promise now; the tab decides.
- **The clock's shift began on "All the photos"** (the list's first value) rather than the camera with the most photos, and the photos offered as a
  reference were those of all cameras whatever camera was chosen — found by the e2e suite. The camera with the most photos is chosen until the reader
  chooses, and the reference photos follow it; a reference photo chosen anew starts from the time its camera wrote (the time typed for the one before
  stayed).
- **Stopped while reading, "42 files read · 26 not read" for 40 and 28** — the sidecars not read were counted as read.
- **"No camera named" counted as a camera** in the summary ("4 cameras" for three) — only cameras with a name are counted.
- **The table's scroll box could not be reached by the keyboard** (axe: scrollable-region-focusable) — a named region in the tab order.
- **Two controls named "Pattern"** (the list of patterns and the pattern box) — the list is "New names", as its label.
- **Its search words took "daylight saving change" from the World Clock** — the keyword "daylight saving camera" gave way to "camera an hour behind".
- **Test-side:** a rewritten XMP orders its properties otherwise (dates compared as sorted lists); a video's QuickTime dates cannot be stripped, so a
  shifted video is held to the original by its media data and FFmpeg's stream hashes, not by stripped bytes; a camera's "0000:00:00" is no date to shift;
  Chromium gives a datetime-local field "12:00:00" back as "12:00" (a time typed without seconds); a dropped item is a file item (`kind: 'file'`).

## Duplicate Photo Finder (10 Dec 2026; built — potentials #20)
Found while building it (unit `dupphotos` 64 — PDQ bit for bit as Meta's C++, the nearest, the check on copies made in the test, the finer look, the grey
levels; e2e `dupphotos` 68 — the gallery's groups against truth.json, the CSV, Compare, moving and putting back, failures injected into every step, Stop,
folders three ways, WCAG 2.2 in both themes, the phone; 45 pictures × 30 kinds of copies measured; the site-wide sweeps):
- **A copy with a sticker or a stamp was "the same picture" — marked to remove.** Within 31 bits of PDQ and 80 % of its blocks alike at 320 × 320, the
  sticker was a few blocks among many. `dup_added` (dup.c) looks for blocks of 10 px whose tones the table from one picture to the other cannot explain
  — by their mean, or by detail one side lacks —: such a copy is an edited copy, never marked at first.
- **Then small copies of a photo passed for stamped ones** — a thumbnail is softer than its photo, and its blocks have less detail: at 160, 120, 96 and 64
  px, 2 of 43, 4 of 38, 6 of 22 and 2 of 6 copies were called edited. A copy softer than the other is made as soft first, direction by direction (a
  thumbnail squeezed to another shape is softer one way only — smoothing it the same both ways took the text of screenshots for added marks): 0, 0, 1
  and 0; the stickers and stamps found as before, and none of 31 kinds of plain copies flagged.
- **Two payment screenshots of one app were "the same picture"** — at 320 × 320 a receipt and the same receipt with another amount are alike block for
  block. Two found the same at the same place are looked at again at their own resolution (`p_dup_fine`): the amount changed is 2 of 1,008 blocks, an
  edited copy. In it, blocks white or black on one side only are left out (a re-save clips them otherwise), and both are smoothed 3 × 3 first (JPEG's
  noise round small letters was read as a change).
- **The side-by-side view outlined noise on a copy two thirds the size** — "8 parts of 256 differ" on the receipt and its WhatsApp copy (small text
  at 320 px). The map marks what was put on one (3) apart from parts that differ (0), and for two at the same place the view outlines the finer look's
  parts: "Every part compared is alike".
- **The outlines stood off the parts on a turned or rescaled copy** — the map was in the copy's grid; it is the photo kept's 16 × 16 now.
- **A check took about 100 ms**, most of it sampling the copy at each scale and shift tried; 4 ms now — a gallery of thousands is compared in minutes.
- **A busy device lost copies.** With eight suites at once, a photo the browser could not decode while its memory ran short, or a worker that ended,
  left a pair unchecked and a group short. Every step is tried again once after a pause; what still fails is counted and said ("n pairs of photos that look
  alike could not be compared — the device may have run short of memory"), and a pair whose finer look could not be had is shown as an edited copy.
- **Portrait photos were cropped in the tiles** (the grid sized the picture by its row) — drawn whole in a 4 : 3 box; on phones one column of tall
  tiles made a group screens long — two columns.
- **The drop zone's name was not its words** (axe: label in name, WCAG 2.5.3) — named by the words it shows, as the shared drop zone is.
- **"Kept" twice on the photo kept** (its badge and its relation) — the badge alone.
- **The grey levels were made in a TypeScript loop** in the worker (the compute rule puts pixel loops in WebAssembly) — `p_dup_grey` in dup.c, the same
  integer formula (every red × green with 16 blues checked).
- **The Windows check (run 25) failed two checks of the suite, not of the tab:** "every photo of a group has its small picture" read each tile's
  `<img>` as it stood — the tiles are `loading="lazy"`, and Chrome on Windows lays them out taller than the sandbox's Chromium, so the last six were
  past the distance at which Chrome fetches a lazy picture and had none yet. The suite makes each eager and decodes it before measuring it.

## Backup Checker (10 Dec 2026; built — potentials #112)
Found while building it (unit `backup` 112 — a hand-made pair with every case, the drive's clock, 40 random pairs against a truth the test works out
itself, 300,000 files a side; e2e `backup` 69 — the answer, the table and every list against what the test works out, the contents compared, the
report and the list read back, Stop, relations, drops, the input, Windows' separators, 50,000 files a side, WCAG 2.2 in both themes, the phone; the
site-wide sweeps):
- **The two "compare the contents" buttons had no words** — made with an empty label, `button()` builds an icon-only button whose `setLabel` does
  nothing: two icons, no text, no name for a screen reader. They say what each reads ("Files whose dates differ (4 files, 82.0 KB)", "Every file (13
  files, 216 KB)"), and when there is nothing left: "— none to compare", "— all compared".
- **"Every file" could be pressed again right after a run** — the button helper turns a button off while the promise its click returns is pending and
  back on when it settles, over the tab's own "nothing left to compare": the click returns nothing now (the tab turns its buttons on and off itself).
- **A section's count mixed files and folders** — 9 over a list of five rows (a folder the copy lacks is one row with all its files): each count is its
  list's rows now.
- **The problems' titles were lower-cased in the lists** ("names windows keeps for devices") and the report's heading said "Names the other system
  cannot hold": the titles keep their capitals, and the heading names the systems — "Names Windows or Linux cannot hold".
- **A row's empty details were drawn as empty boxes** (a file with no note: an empty grey span after its path) — left out.
- **"Moved in the copy" in the table led nowhere** while no move was proven by its contents (only files that may have moved — the same name and size
  elsewhere): it opens the "may have moved" list then.
- **What was left out of the comparison was said only under the folder boxes** — a copy inside the original (Home and Home/Backup), the original inside
  the copy, the copy compared from a folder of it after "Compare with E/Projects": the answer says it too, as the report does.
- **The suite's own slips:** its checks after a click read the answer the click replaced (it blanks the answer before each click now); dates the
  suite wrote with Node's Intl did not always match the page's (another ICU) — the suite asks the page to write them.

## Windows check, run 23 (10 Dec 2026): the suites of everything built since run 22
Run 23 (Google Chrome on GitHub's Windows runner, 29 suites, head 4a32a2c): 1,773 of 1,781 checks passed. What failed, and why:
- **Two tabs shared a file where a PC should download it** (Handwriting Analysis' "Save the page", PDF Library Search's "Open" of a Word, Excel or
  PowerPoint file): `shareOrDownload` shares wherever the browser has a share sheet with files, and Chrome on Windows has one (Windows' own) — the
  picture went to the share sheet, not the Downloads folder. On a PC they download now; phones share.
- **The phones of three suites shared too** (NASA, Wallpapers): a phone emulated in Chrome on Windows still has Windows' share sheet. The suites' phone
  pages say there is none (`navigator.canShare` false), as Android Chrome would for a file it cannot share — the download is what they check.
- **Copied text has Windows' line ends** (Calendar Converter, Clean Link): the clipboard gives back CRLF there; the suites read it as lines.
- **zbarimg is not on the Windows runner** (DIGIPIN): the QR code's PNG is checked by its signature there, and said.
- **Stop in the Folder Space Map's duplicate search said "Stopped" after every file had been compared** — the last file's hash came in before Stop on
  Windows' fast runner, and the tab said it had stopped though nothing was left. It says "Stopped" now only when a file was left uncompared; the suite's
  files are read more slowly, so that its Stop does come first.
- **Found in the sandbox while checking the fixes: the PDF Library Search suite failed whenever it ran beside the Folder Space Map's** (a folder drop
  that never gave its six files): both suites wrote a real folder named "Shelf" into the run's one temporary folder, and the library read the space map's
  files too. Ten other names were shared between suites (big.bin, data.bin, notes.txt, notes.md, locked.pdf, mixed.pdf, LibreOffice's profile …). The
  harness now gives every suite a temporary folder of its own (made afresh when a suite is run again), its downloads in it.
- **Run 24** (head 520a82b — the suites fixed above and the Backup Checker's, Google Chrome 158 on Windows): 549 of 549 checks passed in 9 suites.

## Folder Space Map (10 Dec 2026; built — potentials #102)
Found while building it (unit `spacemap` 51 — d3-hierarchy itself the reference of every box, the lists and groups against JavaScript in the test, a
million files; e2e `spacemap` 59 — the map sampled against d3's treemap at the canvas's size, duplicates of real contents, Stop, drops, the input,
WCAG 2.2 in both themes, the phone; the site-wide sweeps):
- **The squarify port's first draft put a row's far edge by subtraction** — the same box in exact arithmetic, another in the last bits of a double. d3
  passes the row's old edge and its advanced one to dice or slice in JavaScript's order of evaluation; the port does the same, and every box is d3's to
  the last bit (8,723 boxes of 307 random folders).
- **".ts" was in two kinds** (Videos: MPEG transport streams; Code & data: TypeScript) — the unit check "every extension in one kind" found it. A ".ts" of
  1 MB and more is a video now, a smaller one (and ".d.ts") code; the extensions table says "Videos or code".
- **Stop during the duplicate search said "No duplicates in Home: the files of the same size differ"** — not what was found: the files not compared yet
  could be the same. Now "Stopped before every file was compared: 28 groups of identical files found so far", with only what was compared whole — a
  file of up to 4 MB by its first 4 MB (its whole), a larger one only once read whole.
- **A new folder read kept the last folder's duplicate list**, and a search under way its Stop and its bar: cleared with each read.
- **The duplicates' heading followed the folder shown** — open a duplicate's folder from the list and the heading read "Duplicate files in One" over
  Home's groups. The heading stays with its list; the button names the folder shown ("Find duplicate files in One").
- **"Read it again" after the folder input listed the same files again** — the input's files are as they were when chosen (a file deleted since is still
  listed); it asks for the folder again now.
- **Backspace went up only while something in the tab had the focus** — a click on the map (a canvas, not focusable) leaves the focus on the page, and
  the tab never heard the key. It listens on the page now (the page itself or the tab; never a text box).
- **The drop zone's name left out its hint** ("Choose a folder, or drop one here" over "Documents, Downloads, Videos …": WCAG 2.5.3, Label in Name —
  axe-core): it is named by its own text.
- **The suite's own slips:** siblings of one size in the test folder (their order is not certain — folders are read eight at a time) were made
  different; opening the extensions table scrolled the map under the sticky tab rows, and the mouse missed it — the suite puts the map under the rows
  before each pointer step and screenshots it by its box; the newest file's date was written by hand (1 Dec, not 30 Nov) — worked out from the data now.

## Calendar Converter (10 Dec 2026; built — potentials #34)
Found while building it (unit `calendars` 76 — the Python references, .NET's calendars, Node's full ICU; e2e `calendars` 55 — 272 dates in Chromium
held to the references, the scripts, the keys, WCAG 2.2 in both themes, the phone; the site-wide sweeps):
- **ICU's Chinese calendar is a day off in 15 years of 1901 – 2100** (1917, 1922, 1953 – 1955, 1987, 1998, 2012, 2018, 2026, 2027, 2029, 2030, 2057,
  2070), the leap month wrong in 1917, 1922 and 1987 — Chinese New Year 2027 on 7 February where the Hong Kong Observatory, lunardate, sxtwl and .NET
  say the 6th; **its Korean calendar a day late in 2017** (KASI's 2nd month begins on 26 February); **its Umm al-Qura in 211 of the 600 months of
  1451 – 1500 AH** (hijridate and .NET agree in all 600). The official tables are carried beside it (`src/lib/calendardata.ts`, 4.9 KB).
- **Where ICU and the tables meet, a day lost:** ICU's Umm al-Qura begins 1343 AH on 2 August 1924, the tables on the 1st — ICU's last month of 1342
  is cut to 28 days and an orphan day joins its neighbour's month (`[true, 12, 28, true]`).
- **hijridate's months of 1343 – 1364 AH have 28 and 31 days** (as published then): the reference keeps each month's length, not a 29 / 30 flag.
- **Chromium writes a Hebrew date in Hebrew as "57870330 12:00 PM"** (its reduced ICU data has no Hebrew date style in Hebrew; Node's full data writes
  "ל׳ בכסלו תשפ״ז") and its fields in digits: the tab writes Hebrew dates itself, as ICU's full data does — and ICU has habits: a final letter only for
  pe (תש״ף, but תש״כ), 298, 304 and 344 reordered (רח״צ, ד״ש, שד״מ — they would spell murder, demon, destruction), the thousands outside the sixth
  millennium (ד׳תתקצ״ט, ה׳ אלפים, י״ג׳תש״ס). Held to Node on 100,927 days and every number 1 – 999.
- **The other own-script dates came by Intl's date style**, which Chromium's data may lack the same way: they come by its fields now, and a result
  with a time or a run of six digits is no date. The Coptic era came out "AM" in Latin letters inside Arabic text — left out; the tabular Hijri in
  Latin digits beside Umm al-Qura's Arabic ones — both in Saudi Arabia's.
- **The year box was read twice** — Enter, then the change event that follows it: the second read cleared what the first said ("5788 is a common year:
  Adar.", "Cheshvan 5786 has 29 days: the 29th."). Found by the e2e suite; a year already read is not read again.
- **A link without a calendar opened in the last calendar used** (kept while the page is open) — "Copy a link" leaves out `cal` for the Gregorian:
  such a link opens in the Gregorian now.
- **On a phone every row of buttons became the bar at the foot** (the site's `.actions` is that bar there), one over the other: only Day before /
  Today / Day after are the bar; the others are rows (`actions inline`).
- **Accessibility (axe-core):** the "the date you chose" chip's hint text on its fill fell below 4.5 : 1; the days of the month were named "1 Rajab —
  …" while they show "1" and "10 Dec" (WCAG 2.5.3, Label in Name) — each day's name begins with what it shows now ("1 10 Dec — 1 Rajab 1448 AH — …").
  A colour token that does not exist (`--on-accent`) was caught by the CSS-variables suite.
- **The suites' own slips:** dates typed by hand into the unit suite's expectations (11 Adar 5788 is 9 March 2028; the first Chinese month of 2026
  has 30 days; the tabular Hijri's epoch is 16 July 622 in the Julian calendar) were put right from the references; the e2e suite numbered a Chinese
  leap month one too high (the leap month follows the month of its number), read a closed section's rows with Chromium's `innerText` (which gives
  nothing there) and expected the wrong month after the arrow keys crossed a month's end.

## DIGIPIN & Plus Codes (10 Dec 2026; built — potentials #31)
Found while building it (unit `digipin` 55 — Google's test data, Google's Python, India Post's own code; e2e `digipin` 52 — every example held to India
Post's code and to a Plus Code decoder written in the test, the QR code read back by zbar, your location, the CSV, WCAG 2.2 in both themes, the phone;
the site-wide sweeps):
- **Google's C Open Location Code put typed decimals one cell south** — `floorl(40.6 × 2.5e7)` is 1014999999 (40.6 is stored as 40.5999999…):
  13 of Google's own 302 test encodings fail. The build puts an exact floor in place of its two `floorl` calls (`wasm/geo/olc_exact.h`); all 302
  pass, and 1,414 points' integers are the typed decimals' (Python's `decimal`).
- **A longitude of exactly −540° (or −900° …) wrapped to 360°** in Google's C — one column past the last, a first longitude digit "W" no code has
  ("8WQ22222+22"; Google's Python: "82Q22222+22"). `codes.c` takes 360° off.
- **A 15-digit code shortened lost its last digit** in Google's C ("264VJ7QM+VFF2XR5" → "+VFF2XR"): `analyse()` caps a code at 15 characters,
  forgetting the "+". `codes.c` takes the shortened code's tail from the code itself (Google's Python keeps it: "+79G4MXG").
- **The reference script's own slip:** Python's `Decimal` takes the dividend's sign in `%` — a longitude of −190° came out −81920000 where the
  integer is 2867200000 (an `int`'s `%`); the suite caught the disagreement and the script was put right.
- **"hello there" was told it is no DIGIPIN** ("“H”, “E”, “O”, “R” are not DIGIPIN characters") — ten letters with the space taken out: a near
  DIGIPIN now needs two digits, mostly DIGIPIN's own characters and at most three groups.
- **India Post's own example was named after a village** — "4663+P3 Kattrivedu": the nearest of GeoNames' places of 1,000 people lies inside Chennai.
  A short code is now named after the town the point lies deepest in (its people at 10,000 a km²): "4663+P3 Chennai"; Gurugram and Noida after
  themselves; the town a short code was typed beside is kept ("J675+HJ New Delhi", not "… Delhi").
- **"latitude longitude" found this tab before the Coordinates tab** (its keywords had the plain words): left to the Coordinates tab.
- **The light theme's hint text on the code boxes' tint fell below 4.5 : 1** (axe-core): the boxes have no fill now.

## Aadhaar & e-Invoice QR Verifier (5 Dec 2026; built — potentials #30)
Found while building it (unit `idqr` 124 — UIDAI's own test QR verified by UIDAI's key of 2017, made-up cards of every layout against what made them,
the keys against node:crypto, the e-invoice's token; e2e `idqr` 51 — every kind of code pasted, pictures, a phone's photo, the webcam, an e-Aadhaar-like
PDF behind a password, a signed PDF, keys added and removed, WCAG 2.2 in both themes, the phone; the site-wide sweeps):
- **MuPDF warned "unknown JPX colorspace; assuming RGB" for every Aadhaar photo** — UIDAI stores a bare JPEG 2000 codestream, which says nothing of
  its colours, and the harness counts the warning as a page error: the codestream is put into JP2's boxes with its size and sRGB first (`jp2Of`;
  unit: the same pixels, no warning).
- **A version 2 QR's hashes:** the open-source readers disagree whether version 2 still carries the mobile and e-mail hashes after the photo
  (pyaadhaar and Anon Aadhaar: yes; itxshakil/aadhaar-offline: no) — read by the field count alone, one shape or the other loses the photo's last
  64 bytes or reads photo bytes as hashes. Where the photo's codestream ends (its EOC mark, FF D9) now says how many hashes follow; a QR without
  them says the mobile number and e-mail cannot be checked (both shapes in the fixtures).
- **A PDF whose QR was already shown said "No QR code found"**, and the line naming the PDF's signers was overwritten by the next message: the codes
  seen and the codes new are counted apart ("The code in signed.pdf is shown already.") and the signers are said in the same line.
- **The certificate reader gave no key's bytes:** devcore-x509 showed a key's type and size but not its SubjectPublicKeyInfo, which WebCrypto needs —
  it now gives `spki` (Base64) for certificates and public keys (the Certificate Decoder unchanged: e2e `x509` 45).
- **The older XML QR's address was shown twice** — its parts one by one and again as one line: the parts make the one line only.
- **On a phone the labels squeezed the values** (the IRN, the thumbprint, a sliver of the screen wide): each label stands over its value there.
- **Site-wide: three tabs' previews were nameless for a moment** — the Label & Sticker Sheets', the Family Emergency Card's and Printable Paper's
  canvas has role "img" and got its words only with its first drawing (after the fonts load): the accessibility sweep, run beside the other suites,
  met one before that ("role-img-alt"). Each is named as it is made.

## Trip Settle-Up (5 Dec 2026; built — potentials #111)
Found while building it (unit `trip` 38 — 3,000 random trips against an exact reckoning in BigInt fractions, 2,500 sets of balances against a search
over every partition; e2e `trip` 65 — every kind of split, the payments' codes read back by zbar, a details file in another page, 25 people, the phone,
WCAG 2.2 in both themes):
- **The green and red toasts of the whole site were unreadable in the dark theme** — white text on the dark theme's light green, 1.74 : 1, and on its
  light red, 2.77 : 1 (WCAG asks 4.5): `--on-ok` and `--on-err` (white in the light theme, near-black in the dark: 10.9 : 1 and 6.9 : 1). The
  accessibility sweep never met a toast — they show for a moment after an action —; it now puts each kind on the page in both themes and checks them
  (it fails on the old colours). Found by this tab's axe check right after "Details loaded".
- **On a phone the balances' table squeezed the names to a letter a line** ("A / s / h / a") and cut the balance off at the screen's edge: the names
  break only between words (`overflow-wrap: break-word`, at least 5 em), the cells' padding is smaller and "gets back" / "owes" stand above the amount
  (e2e: the table within the screen, the names at least 40 px).
- **The people's rows ran together on a phone** (a name, a UPI ID, the next name …): a line and room between people.
- **"Splitwise" and "settle up" found the Bill Splitter** (they were among its keywords): they are this tab's now (search cases).
- **The details file was named "goa,-december-settle-up.json"**: the trip's name made letters, digits and hyphens only.

## PDF Library Search (5 Dec 2026; built — potentials #91)
Found while building it (unit `library` 102 — every test word on exactly its pages, every word poppler reads on a page found on that page, every word of
four e-books, the marks where MuPDF's own search finds the words; e2e `library` 82 — the tab's searches, the page large, a PDF opened at its page, a book
handed to the EPUB Reader in a new browser tab, folders, WCAG 2.2, the phone):
- **MuPDF's own joining of words broken at a line's end joined names and compounds** ("Ortiz-" / "León" → "OrtizLeón", "well-" / "known" →
  "wellknown"): our own (`pageIndexText`) keeps the hyphen before a capital and in a compound the document writes inside a line, and keeps the parts of
  every word it joins in a second column ("self-evident" is found by "evident"; unit: the fixture's words broken by hand at known places).
- **A word broken at the end of a block was not made whole:** MuPDF puts a blank line between two blocks of a page ("Si-" / blank / "multaneous") — a
  blank line between the halves is allowed.
- **Our folding of the search differed from FTS5's** (Greek with tonos, ligatures): the terms go to FTS5 quoted as typed; its tokenizer cuts the page and
  the search alike.
- **A Word file's author was missing:** MuPDF gives no Office metadata — the title and author are read from docProps/core.xml.
- **The small picture marked a word twice** — "process" from the page's text ("processing") and again from the parts' column: the parts are marked only
  where the page's own text has no mark, and boxes standing on one another are kept once (unit: the boxes against MuPDF's search, four of them).
- **Old Office files (.doc, .xls, .ppt) were dropped without a word** (the picker did not offer them, a drop let them fall): they are taken and refused
  in words — MuPDF reads only the new formats, and a .docx locked with a password is an old-style (OLE) file too, said so; comics are counted with the
  other files left out.
- **WCAG:** the hits' grey text stood at 4.45 : 1 on their tinted ground in the dark theme (the ground is the surface now); the drop zone's name
  differed from its words (label-content-name-mismatch — its words are its name now).
- **The line under the files said "All 10 files read." beside "12 files"** (a file waiting for its password and one refused were not counted): "10 of the
  12 files read — 1 waits for its password, 1 could not be read." (e2e: the line's exact words).
- **On a phone the page large could not be read** — the page drawn the screen's width, its text 6 px tall: Smaller / Larger (100 – 400 %, the keys + − 0),
  the picture within 16 megapixels (an iPhone's canvas holds 16.7); the phone's buttons in two rows ("Previous", "Next", "Copy" — their names whole).
- **After a click on a page arrow the keys stopped working:** a button busy while the page was drawn was disabled, and Chrome takes the focus off a
  disabled button — the arrow keys went nowhere. The buttons do not wait for the page; a button switched off (the last page) hands the focus to the page
  first (e2e: the button, then →).
- **Enter left the results below the window** (the box near its foot): they are brought into view, a phone's keyboard put away (e2e: the first result in
  view after Enter).
- **The site stopped deploying (two pushes):** the unit suite ran poppler's `pdftotext`, which GitHub's runner does not have. Poppler's text of each
  page is recorded (`tests/fixtures/library/poppler.json`, `node scripts/make-library-reference.mjs`) and the suite reads it (it passes with pdftotext
  missing or broken).

## Family Emergency Card (5 Dec 2026; built — potentials #90)
Found while building it (unit `emergency` 68 — the QR text's known answers, every card's, sticker's and lock screen's words inside their place, every code
read back by zbar; e2e `emergency` 71 — the preview held to MuPDF's drawing of the saved file, the codes read back from the PDFs and the PNG):
- **QR codes with text beyond ASCII were read wrong — here and in the Label & Sticker Sheets tab:** zint, given no ECI, encodes such text in Windows-1252 or
  ISO-8859-1 and says nothing; zbar read "Type 1 diabetes — give sugar" with U+0097 for the em dash, and a Devanagari note as mojibake. Every QR code of
  text beyond ASCII is written in UTF-8 with ECI 26 now (`utf8Opts` in `src/lib/labels.ts`, used by both tabs); the label suite's codes include "Café
  Müller — Straße 5" and "नमस्ते ₹500" and fail without it. zbar's XML gives such text as Base64 of garbled bytes: `tests/lib/labelcodes.mjs` reads it
  again with `--raw`.
- **A phone number was broken across two lines on the card's back:** "+91 98450" / "12345". The spaces inside a number are kept (`wrapKeep`), a masked
  one too ("+91 98XXX XXXXX" of the example).
- **A sticker "without the name" still had the name in its QR code** — anyone can scan a code on a school bag: switching the name off leaves it out of the
  code too (unit: the code read back by zbar has no name).
- **The cards were tiny in the preview:** two cards on a whole Letter page. The preview shows the cards' part of the page ("The cards"), and close up at
  6 px a millimetre; the e2e suite compares that part with MuPDF's drawing of the same part of the saved page.
- **"For" (whose cards are made) did not follow the names as they were typed:** a second person's name typed, no "For" chips appeared until something else
  was changed (the e2e suite timed out looking for them). They follow each keystroke now; the chips' group had its name twice (a group inside a group).
- **"Bring back" never replaced the empty person left in place of the last one removed, and Save details refused a person with only a name:** both asked
  whether the QR text had more than one line, and it always has (its heading and the name). One test now: nothing typed for the person.
- **The example card would have needed zint at open, and a code of made-up details would scan:** the example's code is a dashed square "QR code" (`SAMPLE`);
  zint comes with the first details.

## Label & Sticker Sheets (5 Dec 2026; built — potentials #18)
Found while building it (unit `labels` 131 — every sheet, the text fitted, zint's rectangles against its module matrix, the PDFs read back by MuPDF and
pdfplumber, the codes by zbar and zxing-cpp; e2e `labels` 54 — the preview held to MuPDF's drawing of the saved file):
- **A line beside a QR code was wrapped at the largest size** though it fitted whole a little smaller: an asset tag's "Laptop, 3rd floor" came out over two
  lines. Lines are kept whole down to 70 % of the largest size before any is wrapped (an address keeps its shape; unit: the tag's two lines as typed).
- **The preview drew the outlines for a test print as solid lines** — the PDF dashes them: the canvas drew rectangles without the layer's dash (`paintPage`,
  shared with Printable Paper; e2e: the close-up preview against MuPDF's drawing of the saved page, mean 0.12 of 255).
- **The notes for codes that could not be made ran into one another** ("…check digit.; …"): one note a reason, with the labels it is missing from
  ("No code could be made for labels 1, 2 and 3: …"); more than three reasons are counted.
- **Two fields had the same name** — a screen reader heard "Each label" for the spreadsheet's template and for the copies: "On each label" and "Copies of each
  label" (the suite found it: two controls matched one name).
- **An A4 sheet of one's own asked for inches in an American browser:** the units followed the browser's language; they follow the paper now (A4 mm,
  US Letter inches) and can be switched.
- **A sheet with nothing to print never said it was drawn** (the suite waited for a redraw): the preview's signal is given with or without a page; no page
  means Save is off and the note says what to do.
- **The sheets' hint named makers whose codes the list did not give:** it says now that other makers' sheets of a listed size are made to the same layout,
  and that their packets often name the Avery code they match.

## The site stopped deploying after the PDF / EPUB Creator (5 Dec 2026)
- **GitHub's runner has no poppler:** the Creator's unit suite called `pdffonts` and `pdftotext` without asking whether they were there, crashed on the
  runner ("spawnSync pdffonts ENOENT"), and with it every deploy from af545a8 to 688b55a (the live site stayed at 887b44d). Its poppler readings are
  skipped with a note where poppler-utils is missing, as the other suites do (checked here with stand-ins that refuse); every other check still runs.

## Printable Paper (5 Dec 2026; built — potentials #97)
Found while building it (unit `paper` 60 — the PDFs read by pdfplumber, the planners by Python's calendar, the letters by hersheytext's SVG and Tesseract;
e2e `paper` 83 — the preview held to MuPDF's drawing of the saved file):
- **The page was wider than a phone's screen:** the layout's one grid column grew to the preview's width (a grid column's `auto` minimum is its content's);
  `minmax(0, 1fr)`, the preview fitted to its box less the box's padding (it was 4 px too wide, and its box scrolled sideways).
- **"Words or names of your own" with the box still empty threw while drawing:** the sheet had no page and the preview read page 1 of none; no page now
  means no preview and Save off, with the note to type the words (e2e).
- **The Indian copybook's sets of four lines nearly touched:** they are 2.5 letter heights apart now, as the notebooks have them.
- **A word that fits once on a row had no copy to trace:** a row is the model and then copies — at least two rows when only one copy fits.
- **The tracing sheets' footer ran into the last row:** the footer's room is kept on every page; its words are written once the pages are counted.
- **On a phone the preview was below all the options:** it stands under the kinds now; on a wide screen beside the options (grid areas), the page fitted
  to the window's height there.

## PDF / EPUB Creator (5 Dec 2026; built — potentials #72)
Found while building it (unit `creator` 55, e2e `creator` 80; every PDF read back by MuPDF, poppler and pypdf, every EPUB by epubcheck):
- **"the office" read "the o□ce" in the PDF** (to a search and a copy): MuPDF's PDF writer gives Literata's ligature glyphs (Th, ff, ffi, ffl, ft) no
  Unicode. Literata's GSUB feature `liga` is renamed before MuPDF sees the font (`src/lib/fontfix.ts`; unit: no U+FFFD in the text, "fluffy affix" read
  back whole).
- **Pictures a tenth too small:** MuPDF's EPUB layout puts 2 em round every page; `@page { margin: 0 }` (unit: a picture at the text's full width, 451 pt).
- **Nested bullets missing:** MuPDF draws a second and third level with ○ and ■, which Literata and Noto Sans lack; every level is a disc now.
- **Bold italic set in bold:** no bold italic face was declared (and Noto Sans' was not on the site); both declared, Noto Sans bold italic vendored
  (0.64 MB) — pdffonts names Literata Bold Italic.
- **"0 PDF pages" in the EPUB's line:** a page counter was incremented inside an optional callback's arguments (`progress?.(…, ++n)`), which are not
  worked out when there is no callback; counted outside.
- **A list made in Chrome came back with blank lines round it from a draft:** Chrome nests a list made of a paragraph inside the `<p>` (`<p><ul>`), which
  no HTML parser keeps. The editor's paragraphs are `<div>`s (`<div><ul>` is HTML), pasted `<p>`s made divs; the walker reads a div as a paragraph
  (unit: the editor's divs, a list inside one, text outside any).
- **A page break, a table or an embedded PDF put after a list went into its last item:** Chrome moves a caret put between two blocks into the end of the
  first. A blank line is made after the block the caret is in (a paragraph split at the caret first) and the block put into it (e2e: the page break
  outside the list; Ctrl+Z takes it back and Redo puts it in again).
- **Tab after Enter indented the item before:** a toolbar action restored the caret saved at the last selectionchange, which comes after keys typed
  fast; while the document has the focus its live selection is used (e2e: Red · Dark red one level in · White).
- **Tab in a table cell left the document** — the next keys went into the Title box: Tab and Shift+Tab move from cell to cell, Tab in the last adds a row.
- **The PDF panel's picker had no file input** (a chooser made on each click): it is the app's file picker now (drop highlight, keyboard, the suite).
- **WCAG — the PDF panel scrolled in under the toolbar** (axe's target-size on its buttons): the page's scroll padding knows the tab rows, not a tab's own
  sticky bar; everything in the tab keeps a scroll margin of the toolbar's height (2.4.11). **A hint at 4.3 : 1** on the panel's grey ground: the panels
  are on the page's own ground.
- **No-break spaces in the PDF's text:** Chrome keeps a space typed after a bold word as U+00A0 (a line could not break there); the walker makes a lone
  no-break space of the editor a space again (two typed spaces keep theirs; a paste keeps its own — "Mr. Smith").
- **The word count counted an embedded PDF's face** (its name, pages and buttons): left out.

## GIF Maker (5 Dec 2026; built — potentials #6)
Found while building it (unit `gifplan` 22, e2e `gif` 75; on the fixtures of `scripts/make-gif-fixtures.py` and Best Shot's videos; every GIF read back by
the native FFmpeg):
- **A primary button's hover failed WCAG's contrast, on every tab:** the light theme's `--accent-2` (#6366f1) gave a primary button's white text 4.47 : 1
  under the pointer — axe-core found it with the pointer resting on the GIF Maker's Download button. It is #5f60ef now (4.77 : 1), and the token test
  holds a primary button's text against its colour and its hover colour in both themes (unit `css-vars`).
- **A frame one too early:** a moment worked out as 0.19999999 s gave the video's frame before the one that begins at 0.2 s; each moment is read a tenth
  of a millisecond after it (unit; e2e: 60 frames' numbers read back — 0, 2, 4 … 118).
- **Frames gifski merges:** two identical pictures in a row become one frame of the GIF (a GIF faster than its video repeats the video's frames), so the
  GIF has fewer frames than the plan said; the tab merges them before gifski sees them and counts the frames the GIF has (e2e: a 10-fps video at 20 a
  second — its 40 frames once each, 10 cs, the line saying 40).
- **A loop count gifski-wasm cannot write:** its `repeat` writes no loop block for 0 and a loop count of 0 (forever) for anything else — "play 3 times"
  would have looped for ever; the tab offers Loop forever and Play once (unit: the loop block read back for both).
- **A photo removed, or another video chosen, while a GIF was made** (found reading the code): the run drew from the live list and the open
  video — a removed photo's picture was closed under it, the old video's reader disposed. A GIF is made of what was there when Make was pressed;
  what it still uses is let go when it ends, and another video stops it (e2e: a photo removed in the same moment as Make — the GIF of the three; a video
  chosen while one is read — "Stopped", the new one open, no error).
- **The accessibility check's own trap** (not the tab's): axe-core measured the video's controls as obscured — the page had scrolled them under the
  sticky tab rows; the suite checks at the top of the page.

## Subtitle Sync (5 Dec 2026; built — potentials #64)
Found while building it (unit `subsync` 164, e2e `subsync` 75; on the fixtures of `scripts/make-subsync-fixtures.py`; screenshots on a PC and a phone):
- **RNNoise heard the advert's music as speech:** with the voice detector the owner's row named (RNNoise, on the site) the cut episode's split put lines 16 –
  17 on the wrong side of the advert, and it took 10 – 12 s for 196 s of sound (a film: 6 – 7 minutes). Earshot 2.0 hears 88.5 % of the speech against
  79.2 %, the advert's music 61 % of its time against 78 %, 11 – 14 × faster; the split is right with it (docs/WASM-AUDIT.md 222; unit: the split
  against the truth from the pipeline's own signal).
- **× 1.001 for nothing:** on three minutes of a cut episode ffsubsync's FFT took the 24 / 23.976 ratio (a 0.2-s stretch over the whole) over no
  stretch; a ratio is taken only where it moves the dialogue by 0.5 s and more (unit: × 1 and the offset, against ffsubsync's × 1.001).
- **One sample off ffsubsync:** our 100-Hz signal of the subtitles rounded the times as doubles; ffsubsync's are timedeltas, to the microsecond with
  half-even rounding — the port does the same (`us_times`), and the signals and scores are ffsubsync's exactly (unit).
- **Ties:** where several offsets in a row score alike (against subtitles: whole numbers), ffsubsync takes the first; the middle of the run is taken
  (unit: the same score, the offset within the run).
- **The moved times invisible:** the table's "Now" column was written in `--accent-ink` (white on the light theme's white). It is the accent colour
  now (screenshot).
- **A phone's table cut off:** its text column had a minimum width of 12 em, wider than a phone leaves it; gone (screenshot: the phone's table inside the
  screen).
- **"By hand" lined them up anyway:** the mode change ran an alignment, against reference subtitles that were not there — a raw TypeError could show in
  the status line. No alignment by hand (test: nothing said in that line by hand).
- **"Moved not moved":** a shift under half a millisecond is "not moved" in words, and the summaries put "moved" before it ("Lined up …: moved not
  moved", "Lines 1–16: moved not moved", by hand "Moved not moved."). "Not moved" is said on its own now ("they were in time already"), and by hand
  before a shift "Not moved yet: type how far, or use the buttons." (tests).
- **A stale shift:** new subtitles reset the shift to 0 but the box kept the old number; the box is reset with it (test: a format moved after another).
- **Stop did nothing on a WAV:** PCM sound comes through mediabunny's promises alone, which never let a message into the worker — Stop arrived after
  the whole file was heard. The worker pauses a moment with each progress report now (test: 25 minutes of a WAV, stopped at 3:35). Stop did not end the
  page's own decoding either (the whole-file path for Safari and Firefox); it does now.
- **The table's scroll box out of keyboard reach** (axe-core: scrollable-region-focusable): it is a named region in the tab order now.
- **The suite's own:** a timeline click below the window's fold clicked nothing (the locator clicks now); a file from the test's temporary folder was
  looked for among the fixtures.


## Lecture Video → Slides (5 Dec 2026; built — potentials #85)
Found while building it (unit `slides` 92, e2e `lecture` 112; on the four test videos of `scripts/make-lecture-videos.py`):
- **A cell changed with its neighbour:** a cell's detail counted the steps across its edges too, so a cell beside a changing one changed with it — the
  side camera's band reached a cell into the slides and the slides' area lost a column. The detail is the steps inside the cell only (test: a cell beside
  a changed one keeps its detail).
- **The camera cutting away was taken for a speaker:** while the lecture showed the speaker for 10 s every cell changed, so the slides' own cells counted
  as "changing on their own", the pieces either side of the cut were joined as one, and the stretch was not said. A camera's stretch (three pairs of
  frames running and more, each with over 30 % of the picture changed) is left out of the counts and of the bars' measure now; look-alike pieces are
  joined only across a moment (two frames), else the second is the slide shown again (test: the cutaway video — the bars cut off, the stretch said).
- **A talking head was "dark all through":** with no calm frames at all, no area was found, and the reason given was the dark video's. No calm frames is
  "a camera or a film, not slides" now (test: the talking head).
- **A one-word title left out of the text:** laid out as a page, Tesseract dropped "Summary" on a dark band; read as one block it reads two columns
  across. Both readings are made and the better kept (`layout: 'both'`, the camera helpers'). Tried and dropped: turning a dark band light first —
  Otsu's one threshold on the turned picture read worse.
- **The .txt's lines:** a slide's text kept Tesseract's LF between lines inside a file of CRLF lines; every line ends CRLF now (the suite checks no lone
  LF).
- **The times' names:** each time is a button that plays the video from there; its name ("Play the video from 0:22") did not hold what it shows ("0:22 –
  0:32") — WCAG 2.5.3, label in name (axe-core). Its name begins with the times now.
- **The suite's own:** its dark-theme check switched the theme on the open page and measured colours mid-change (17 "contrast" faults in the shell's
  category row); it opens a page dark now, as the Video Face Blur suite does. Its reading of "Stopped at 0:28:" took the colon with the time.

## Video Face Blur (4 Dec 2026; built — potentials #17)
Found while building it (unit `facetrack` 46 + the covers in `imgproc`, e2e `faceblur` 63; screenshots on a PC and an iPhone 13):
- **Things that look like faces:** BlazeFace found nine "faces" in the walking test video — the frame-number blocks, the dark visor and the patch on a
  suit, one face twice (its box and a larger one round the head) — at 0.55 – 0.81 against 0.85 – 0.99 for the faces. A face found twice is kept once
  (boxes that share 40 % of the smaller); a face is covered when it was found surely (0.75 on average, or 0.88 once); the others are listed as "maybe",
  folded away and not covered unless switched on.
- **A face leaving the frame went uncovered:** the model loses a face with about 65 % of it still in the frame; the cover was carried on 0.3 s after
  its last sighting and the face was still partly there 0.2 s later. A face that comes or goes at the frame's edge is carried on 0.6 s now (test: the
  walking video's paths through a simulated face finder — every point of every face's oval under its cover in every frame).
- **One box a little off threw a carried cover:** the move was measured between the last two sightings (1/15 s apart) and carried on 0.3 s —
  four times their jitter. The move is measured over a quarter of a second now, and a carried box grows by half its size a second (tests: a jitter of
  the last box, the paths with a tenth of the sightings missed).
- **The truth's face boxes were wrong** (the suite's, not the tab's): drawn from the portrait's forehead, they cut the fringe and took in the collar; they
  are measured on a grid over the photo now (fringe to chin, cheek to cheek), and the suite checks the oval inscribed in them.
- **"Nothing else changed" measured the wrong thing:** the mean colour of 16-px blocks away from the faces does not see a blur (a blur keeps means);
  the suite measures the fine detail kept in every block of the still scene away from the people (83 % and more; a blurred block keeps under 10 %).
- **1.5 levels of green:** the test videos were not tagged, so FFmpeg read them as BT.601 and the browser as BT.709 — the made video carried the
  browser's reading. The test videos are made BT.709 and tagged so (the shift is a few tenths of a level now); real phone videos are tagged.
- **An empty card** (the progress card stayed when the work was done), **"3 of 8 faces"** (the "maybe" ones counted as faces), **"0:01 – 0:06"** for a
  face first seen at 2 s (the cover's lead before it), **"Maybe 2 · shown"** cut off at the picture's edge — mended.
- **A new video chosen while the one before was being made:** its making went on, and its progress ("Making the video: 0:01.7 of 0:06.0")
  stood over the new video's reading. Choosing a video ends it now (one still being set up is not started); the suite chooses a video during a
  making on a slowed processor and watches the progress (it fails on the code before).
- **The suite's own tap went astray:** its tap on a face was placed from the video's box while the video stood under the sticky tab rows — it opened
  Text-to-Speech, and the next video was given to that tab (a 240-s wait). The video is brought to the middle first and the suite checks that the
  tap reaches the picture's overlay.

## Best Shot from a Video (4 Dec 2026; built — potentials #99)
Found while building it (unit `bestshot` 81 + the sharpness in `imgproc`, e2e `bestshot` 54; screenshots on a PC and an iPhone 13):
- **Fewer photos than asked, with room for more:** two moments exactly 0.6 s apart (2.7 and 3.3 s) were taken for closer than the gap — 3.3 − 2.7
  is 0.5999… in a double — so twelve asked gave nine. `pick` counts moments the gap apart within a microsecond as apart (test: 2.7, 3.3, 3.9 with a
  gap of 0.6; the e2e suite checks that no moment left out stands 0.6 s from every pick).
- **"0:60.0":** a time was written as its minutes and its seconds rounded to the tenth — 59.97 s became "0:60.0", and a photo "…-0m60.0s.jpg". The
  clock and the file names round the time first (`clock`, `photoName`; tests: 59.97 → "1:00.0", "1m00.0s").
- **A shut-eyed moment above open-eyed ones with "Smiles too":** the score multiplied every fault — eyes shut × 0.3, no smile × 0.4 – 1 — so a sharp
  frame where one pair of eyes was shut but every face smiled outranked an open-eyed, neutral one. The owner's words put eyes first ("the sharpest
  frames where every face has its eyes open (and smiles, if asked)"): moments with every face there, every pair of eyes open and not soft come
  first, then — smiles asked for — those of them where every face smiles before the others, then the rest (`score`'s tiers; tests in `bestshot`).
- **"Soft" by rank:** how sharp a moment read was its place among the video's moments — in a video sharp throughout, the last quarter read "Soft".
  It is the moment's sharpness against the video's 90th percentile now (a shaken frame keeps 1 – 10 % of a sharp one's Laplacian, a sharp one
  60 – 100 %), and a face's sharpness is measured at one scale (the face made 160 px), so a face near the camera and one far from it compare.
- **The test videos' faces were blurred where they were painted:** the generator softened the whole face after painting its eyes shut or its mouth
  neutral, so those faces read soft (45 % of an open face's sharpness) and the suite measured the paint, not the faces. Only the painted parts are
  softened now.
- **The no-external sweep failed one shard under load** (and passed when re-run alone): it changes its route label before the page navigates, so
  a request the NASA tab made while it was still open (its first search) was counted against the next route. The previous route's own hosts are
  allowed for 3 s after a switch; a request after that is still caught.
- **A saved photo could not be shown to be its moment's frame:** neighbouring frames of the test videos differed only by a 2-px pan, which a JPEG's
  noise hides. Every frame now carries its number in seven blocks at its bottom right; the suite reads the number back from each photo saved — the
  first pick, every photo in the zip, a moment from the slider, the phone's video turned upright — and compares its pixels with the native FFmpeg's
  decoding of that frame (2.3 – 2.9 of 255).

## OCR: a column set ragged-right (3 Dec 2026)
- **Found** measuring the OCR's photo sets again (the owner's rule: "the high quality of the ocr is paramount"): `newsletter-still`
  (page "newsletter", a phone's still) read 57.9 % of its words in order — Tesseract read it straight across its two columns. The
  clean-up counts columns (`p_clear_marks`): a gutter needs the lines on its left to run up to it in half the text bands, "within
  1.5 x-heights"; a column set ragged-right reaches that close in 10 of its 21 bands (18 within three x-heights), so the page was
  one column and read as one block.
- **Fixed:** within three x-heights (`wasm/imgproc/imgproc.c`). The forms and tables of the measured sets were refused as columns by
  the other tests already (text on both sides of the gutter, columns eighteen x-heights wide). Test: `pageclean`, the picture the
  clean-up gets for that photo (`tests/fixtures/ocr/ragged-columns.png`, its greys in 32 steps) — two columns; one before the fix.
- **Measured** (`node scripts/measure-ocr.mjs SET --prep read --paddle`, the code before and after, the same photos): 216 photos of
  seven sets (documents, documents laid out harder, the same photographed anew, Kindle pages and newspapers twice) — none reads
  worse, newsletter-still 57.9 → 99.1 %. Suites: pageclean, readpage, pagecrop, textturns, listtext, paddle, imgproc and the camera
  helpers' (wifiqr, visitcard, deadlines, billsplit, camreader), idcopy, searchable, pdfcompare, pdftables, redact, clipper, bookflat,
  finder, realcheck — 2,905 checks, green.
- **Still open:** `report-tiled-still` (page "report", a phone's still with motion blur) is turned upside down when both quick
  readings of its turn are garbage (confidence 23 against 24): Tesseract cannot read its blur either way round. The plan: when both
  glances read below a floor, PaddleOCR reads the same windows and decides — to be measured on every set before it goes in.
## OCR: a soft photo's way up, decided by the second reader (4 Dec 2026; task #164)
- **The plan above, built:** where the way the quick readings chose reads below 50 % (`UNSURE`), PaddleOCR reads the same windows (the
  ones with the most ink, made once a picture) and a way it reads clearly better than every other (1.15 × + 3, its own measure of the
  words read right) is taken; otherwise the first choice stands. Only PaddleOCR's lines read across a window count: it turns a line it
  finds running up or down and reads it, so a window lying sideways read as well as the one set upright (the checklist of the set: 145
  against 157 — no decision). Its models come once a visit, as for a soft photo's reading; the tab says "PaddleOCR is finding which way up
  the text stands".
- **Measured** (`measure-ocr.mjs --prep read --paddle`, before and after, the same photos): 282 photos of nine sets — the Kindle and
  newspaper photos as they are and turned a quarter and a half, the document sets, the check sets — none reads worse; report-tiled-still
  2.8 → 37.5 % of its words (the rest is its blur). Tests: `textturns` (a stand-in second reader that knows the page: the upright window
  taken; a sure first choice not asked again; a reader that cannot tell them apart, or is not there, leaves the first choice),
  `readpage` (PaddleOCR's lines across and down; second: false asks nothing).

## PDF → EPUB: the four — drawings, web links, small drawings, raised citations (4 Dec 2026, later; to-do #42j)
The owner asked whether PDF → EPUB was done; four things were left of "don't leave out any material from the pdf" (3 Dec 2026), and
the owner said "Finish the four". Each fix has a test in `pdf2epub.test.mjs` that fails on the code before it (checked with the code of
2d9633d, and for the mends with the new code without the rule).
- **Drawings in no picture** (the check's `inkLost`; 739 in 44 arXiv papers, 46 on the owner's papers in r188). What they were: a
  legend's patches 12 pt under its plot (arvix1, p. 7), a legend's markers over two panels in 6-pt type (the thesis, p. 170) or in
  handles two ems long ("seven", p. 26), a flowchart in pale grey ("seven", p. 6 — its boxes lighter than the finder's ink), list bullets
  drawn as squares (2612.04070), an icon between two words (2612.04093), a Feynman diagram as the left side of an equation (2612.02695),
  a plot read as a table with its first point over the grid's top rule ("seven", p. 18), the rows of spins of a magnetic structure
  (2612.01564, pp. 21 – 28: 64 — they were 15 pt apart, too far for pieces an em apart: drawings of a like size in a row, nothing
  written between them, are one now; stars side by side in a sentence are kept out of that, in their line — `inLine`, which also keeps a
  wide drawing beside an equation a figure). The second look at the ink (`loose`, `marks`, legend blocks, rows of like drawings — CLAUDE.md §3,
  "The four") keeps them: as part of their figure, as a figure of their own, or as a small picture at their place in a line. Pieces
  that are a formula's own ink are left to the formula (a radical's tail under MuPDF's box of "√" — it had become a picture in the
  sentence and cut the radicand's description, the maths paper; `mathInk`) — and a drawing beside an equation is no formula's ink
  unless it stands over or under it (`over`: the Feynman diagram touched the "=").
- **Web links:** they were dropped. Now the PDF's http, https, ftp and mailto links are links round the words they stand on; arvix1: all
  84 of its addresses; arXiv's stamp links to the paper's page. The maths paper's address broken over three lines is one link. A
  citation under a web link (a publisher's "[1]" to its DOI) was no longer linked to its entry, and a whole entry linked to its DOI would
  have held the entry's link back inside the web link (invalid XHTML — epubcheck's error): `linkText` sees through a web link,
  `unnestLinks` cuts the web link round any link inside it (its brackets no link). No paper of the corpus links a citation outside
  (`$S/scr/extcites.mjs`: the 14 hits are page numbers and DOIs inside entries); the test page does.
- **Raised citations the PDF does not link:** 2612.02191 (ACS style, no hyperref) had none of its 32 linked; now 31 (the 32nd is a range
  "¹⁻³" a word processor wrapped to the next line, raised at its start: it was read as a lowered mark of the line above, and in picture
  mode as a formula — `fits`, `exprMarks`; in the test it is linked). Not a power: m², R² (`UNITS`, a single letter); not a footnote's
  mark; not before the first heading. **The test's first version was wrong twice** (mine): its dash written as UTF-8 in a WinAnsi string
  ("â€“"), and its paragraph's lines not justified — a line stopping short after a full stop ends a paragraph, as it should.
- **r192** (drawings, web links; all papers) against r188 and r189: the owner's papers — nothing worse (latest-lattice's one link fewer
  is the author's mark mended after r188), drawings lost 46 → 0 in both settings, 456 web links. arXiv: lost 60 → 56, out of order 3518
  → 3338, drawings lost 739 → 96, 2,989 web links; **two papers worse:**
  - **2612.03368, p. 5 (out of order +3):** a chart's column of values ("1.65", "1.74 +5.1%" …) 6.5 pt right of its bars, "mean vs.
    Ancoda" over them. In 2d9633d they were the chart's by luck: three bold values, level with the chart, passed for an axis's ticks
    (`axisTicks`), which brought the chart within a label's reach (6 pt) of the rest. Found taller by its pale drawings, the chart had a
    fourth value level with it, the "ticks" were no longer even, and the column was read as text after the chart. Mended:
    `labelColumn` (three short lines and more beside a figure, level with it, within an em and a half, their near edges together).
  - **2612.02128, p. 21 (out of order +1):** Figure 1's panels — four heatmaps, a scatter plot, two colour bars. In 2d9633d the axis's
    numbers "1,000", "10,000" between the heatmap and the scatter were taken by both, and the two grew into one figure — by luck. The
    scatter, found larger by its pale axes, took them first; the heatmap 6.3 pt off stayed apart, and the panels found that had been lost
    (a heatmap, a colour bar) made five pictures with "F15 Smith F17 McClelland" and "10 m" as text between them. Mended: panels side by
    side (level over half the smaller's height, within an em, nothing of the text between them, no gutter of the text columns) are one
    figure. **Its first version was too wide** (the suite's two-column page, 2 checks): it looked for a gutter wholly inside the gap
    between the two figures, and the page's two plots — one in each column, their frames reaching into the gutter — were joined across
    it. Now the gutters are the page's (`columnGutters`, and the reading order's `orderGutters`), and two figures whose middles stand on
    either side of a gutter's middle are never joined.
  Found on the way and left (as in 2d9633d): two figures in two text columns at the same height, 11 pt apart across the gutter, are made
  one picture (the test page; the ink finder's merging, not this round's).
- **r196** (the final code; all papers) against r188, r189 and r192: **nothing worse** (r188's one citation link more on 2612.01491 and
  on the owner's lattice paper was the author's mark linked to reference 1, mended after r188). arXiv: drawings in no picture 739 →
  38, web links 3,128 written, citations linked 9,332 → 9,391, notes 378 → 395, out of order 3,518 → 3,328, lost 60 → 56, sentence
  words in pictures 202 → 197; the owner's papers in both settings: drawings 46 → 0, 463 web links, lost 0, sentence words in
  pictures 0. Suites: pdf2epub 630/630, pdftables, kindlepdf, audiobook, pdfcompare and xycut 295/295, tsc, the build.
- **Formula pictures far too large in the owner's PC reader — mended with a setting** (4 Dec 2026: "Why is the 1.22 and the 90 degrees and the 45
  degrees and the last math expression so huge? … Can't you make them smaller?"; arvix1, p. 3): the reader showed each formula's
  picture inline at its own pixel size, about ten times the text — drawn at 3 × 56 px to the text's em (sharp on a Kindle at large
  text sizes), sized by its style in em, which that reader takes no notice of (nor of `display: block`). Kindle, Kobo, phones, Calibre
  and MuPDF (our EPUB Reader) take the style: there the pictures are the text's size. Tried and taken out again: HTML `width` and
  `height` beside the style (CSS px at 16 to the em) — MuPDF lets the attributes win over the style (a picture of 1.65 em came out
  26 pt wide at every text size: formulas would no longer follow the reader's text size), and SumatraPDF's own EPUB engine
  (`HtmlFormatter::EmitImage`, read in its source) reads neither: it takes the picture's pixel size, scaled down only to fit the page.
  For such a reader only a smaller picture helps — fewer pixels, softer on a Kindle; the choice is the owner's.
  **The owner's answers: Okular; a setting for PC readers.** Ubuntu's Okular 23.08 installed here and run under Xvfb on the page of
  arvix1: without the attributes exactly the owner's screenshot (the pictures at their pixels, in the line); with them every formula
  at the text's size — Okular (Qt's rich text) takes HTML's `width` and `height`. (My first look at Okular showed the formulas right:
  that EPUB already carried the trial attributes — the comparison is of the two EPUBs, one with and one without.) Qt 6.12 (PySide6;
  Okular on Windows is built on Qt 6) the same. Built as the tab's setting "For PC readers too (Okular)" (`pcReaders`, off at first):
  the attributes at 14 px to the em, at most 560 × 760 px (Okular's EPUB page is 600 × 800 px with a padding of 20 — `EpubDocument`
  in Okular's source, read through KDE's GitHub mirror; a picture with a size of its own is not shrunk to fit, and one 900 px wide
  went off the page); off, the EPUB is byte for byte as before. Tests: pdf2epub — `sizeAttrs` and `imageSize` known
  answers; the maths paper with and without (86 pictures; sizes from the em; each in its picture's shape; nothing else changed;
  epubcheck); Qt's layout of both (`QT_PYTHON`); e2e epub — the switch, every em-sized picture of the tab's EPUB with its pixel size in
  its picture's shape (MozJPEG's files), figures without.

## PDF → EPUB: what the short-box round made worse, mended (4 Dec 2026, later; to-do #42g)
The code of c79bc96 (r176) measured on all papers against r170a and r174: nine web papers worse in a number. Each read page by page
against the old code (`ordcmp`, `pgcmp`); every fix below has a test in `pdf2epub.test.mjs` that fails on the code before it.
- **A legend over a figure, a word broken at a page's foot (2611.23582, pp. 12 – 13; faabef4):** a legend's text over a plot was a
  paragraph of its own and its markers drawings in no picture; a word broken at the last line of a page went on with the next page's
  running head, not its text. The legend is now the figure's; the word goes on with the next page's first line of running text (the check
  takes the same candidates).
- **An axis's tick numbers, each a line of its own (2612.03777, p. 8; 7152c1d):** two bar charts, their y-axes' "100 80 60 40 20 0" set 6.1
  pt off their frames — each number a line of its own, not a row — were paragraphs between the charts, and the top "80" was read as the
  page's printed number. Three bare numbers and more, one under another (or on one baseline), at even steps, their values in order,
  within an em and a half of a figure, are its (`axisTicks`). Page 8 out of order 7 → 0.
- **A text font's maths asterisk (2611.37616; 3219824):** TeX Gyre Termes' and Latin Modern Roman's "asteriskmath" (U+2217) marks the
  authors and their notes: written "∗", a character a Kindle's font may lack (unsafe 3). Written "*" where the font is a text font (the
  check reads it the same way). Unsafe 3 → 0.
- **A raised and a lowered mark stacked at one place (2611.38328; 3219824):** "s⁺_Φ, s⁻_Φ": the raised + was the formula's, the lowered Φ
  went with the letter — the pair cut between Φ and +. The one in a formula takes the other, all of it, and the letter they stand on.
  Misplaced 10 → 6 (r174 9); the txfonts paper's RR^{pre-hearing}_{S,i} is one picture now.
- **The check: an operator's name with an index (2611.38519; 3219824):** "Clust^{avg}(v)" — a word with a raised index set against it and a
  bracket after it is an operator's name, its letters the formula's: the check counted "Clust" a sentence word in a picture. 2 → 0.
- **What the taller boxes brought within a display's reach (2612.02128; 0b8ae0b):** sentence words in formula pictures 11 (r174) → 17.
  (p. 31) "and then E_η{∇_ηℓ_D(η) | G} = 0 gives", the last line of a paragraph 10.7 pt over its display, was merged with it as a row:
  a paragraph's line at its paragraph's pitch is never merged with a display under it (`inPara` known before the groups are merged).
  (p. 51) The □ ending a proof, flush right on the row of "using P,T ≥ 1. This proves (E.27).", 9.5 pt under a display, was taken in as a
  small piece, and the display's box then held the sentence: a display of its own takes no small piece on a sentence's row — a formula of
  a sentence still takes its pieces there (the footnote's "=" of the test paper's p. 8, which the first version split). (p. 57) A table's
  bottom rule right over its caption's first line, as wide as it, made the caption a formula with an overline: a rule with words of the
  text under it and nothing over it is no overline or fraction bar. 17 → 0.
- **The middle pieces of a sentence's line cut by fractions (2612.02170, p. 6; 73b5595):** "Consequently, ρ ≤ (n−1)/(n−2f+1) if n is odd.
  If n is even, ρ ≤ n/(n−2f) when MV = +1, and ρ ≤ (n−2)/(n−2f+2) when", a lemma in italics: three fractions at script size cut the line
  into pieces, and the middle ones reach no edge of the column, so they were no sentence pieces — the third fraction took "when MV = +1,
  and ρ ≤" into its picture (an upright tail is caught by `sentenceTail`; an italic one was not). A piece of words between formulas on
  the row of a sentence piece that reaches the column's edge, each thing on the row within an em and a half of the next, is the
  sentence's. 3 → 1 (r174's 1).
- **Looked at and kept:** 2611.07287 (+21 out of order against r174) — words r174 drew into a false figure (an affiliation, the ACM
  notice) are text now; the author blocks side by side above the columns are read column by column (as before). 2611.41665 (0 → 3) — a
  journal template's footer, "Focus on Fluids articles must not exceed this page length", in a frame, was a picture that split a
  paragraph; now its text at the page's foot (the PDF draws it first). 2612.02199 (+1) — 20 now, r174 24.
- **"and" under a display read before it (the NLS paper, p. 20, text setting; +1 out of order since r176):** an "and" between two displays
  (TeX's \intertext) at the left margin, the display's rows starting 31 pt further in. Since the integrals' lower limits ℝ (a font that
  declares half-em boxes) got a text line's depth, the room between the display and the "and" was 2.1 pt; the reading-order cut found
  the strip left of the display empty from its top to the "and"'s foot, a "gutter", and read the "and" first, as a column. textcore's
  XY-cut, in PDF → EPUB's mode (`span`), now cuts a region across where a part of a vertical split lies wholly above or below all the
  others (`stacked_part`); the OCR's, the Clipper's and PDF for Kindle's cut are as they were. The NLS paper 15 → 13 (r174 14); test:
  `xycut.test.mjs` (fails on the old textcore.wasm). **The check (mended after db886de):** sentence words drawn into a display whose picture starts with maths on that row are not
  counted when they are six or fewer (the rule for TeX's \text in a display — "π ≥ 1 for every i ∈ N"); the test page of 73b5595 showed
  it (four words). Now a row whose sentence goes on outside the picture, right beside it on its baseline (within 0.6 em), has its words
  in the picture counted whatever the row's maths (`outRow`); the test page's old picture made up over the new output: four words, none
  with the old check. Measured on its own (r179 against r178, the same converter).
- **A display's own "," or "." written as text (r177: maths as text 59 → 73, from 0b8ae0b's rule for the □):** the rule "a display of its own
  takes no small piece on a sentence's row" also held back a display's own punctuation where a sentence piece stood on its baseline —
  (2612.01876, p. 9) the "," after "D(z) = (1−3t)/(1−2t)²", set with quads between two halves of a sentence; (2612.01841, p. 2) the "."
  closing the second row of (3), a display of the left column, 1.6 pt off the baseline of a line of the right column — and on pages of
  2612.01973, 2612.02618, 2611.32130, 2612.01918, 2612.01967, 2612.03499, 2612.03804; also (2612.01876, p. 4) the "." after a display
  whose first part is a line of words. Now the rule takes only a piece under or over the display (not one on its rows) and a sentence of
  its own column (`across`). Maths as text back to r176's on all of them; 2612.02128 still 0. Test: "a display's own punctuation on its
  row" — the two pages rebuilt with Latin Modern's boxes (the denominator's line would take a comma of 0.75-em boxes in), each
  failing on 73b5595 in both settings.
- **r179 (3d2c732, all papers) against r177:** maths as text 73 → 59 (the punctuation mended), out of order 3798 → 3788, misplaced 103 →
  102; sentence words in formula pictures 321 → 331 — six papers +2 each, all from the stricter check of f8248e6 (with the old check the
  converter gives r177's numbers): real cases newly seen ("for r > 1. Moreover, …" inside a display, 2612.03529 p. 14), to mend.
  The owner's papers: none worse in either setting. **Then:**
  - **A booktabs table at the head of a page (2611.38183, p. 4; out of order 79 → 0):** its top rule (y 47) and the rule under its header
    (y 77) stood in the top tenth of the page and, wider than half the page, were dropped as a running head's rules; the rule under the
    header was then ink inside the table, which was dropped as a figure, its cells read as loose text ("DDDD", "MMMMMMMMgpt-4o –…").
    A rule of that band that lines up with a rule of the same width further in the page is a table's — not one right over or under the
    page's running head. Tests: the table at a page's head, and under a running head and its rule (the head's rule out of the table).
  - **The check: a word broken at a page's foot (2612.00187, pp. 14 – 15; lost 2 → 0):** "den-" + "sity" was joined by the conversion,
    but the check tried only the first 60 lines of the next page — p. 15 opens with a figure of tick labels, each a line. Every line's first
    word of the broken word's size is tried, top to bottom (the joined word must be in the page's text). Test: the figure with 80 ticks.
  - **Lone zero-width spaces (2612.00113; unsafe characters 88 → 0):** 93 U+200B, each on a line of its own, written as text once its
    sentence words were text — a box on a Kindle that lacks the glyph. A zero-width space, word joiner or no-break space that stands
    alone is left out (`xmlText`); inside a word it stays.
  - **Kept:** 2612.03554, p. 10 (out of order 51 → 54, from db886de's cut) — a plot read as a "table" (its grid's rules), its legend outside
    it as text in both versions; only the order of the three legend lines changed. To mend with the plot: its legend into its picture.
- **r180 (5fc72bd, all papers) against r179:** nothing worse; out of order 3788 → 3693 (the web papers), 1670 → 1654 and 1677 → 1661 (the
  owner's, pictures and text); characters a reader's font may lack 1542 → 1452; words lost 73 → 71. **The owner's papers lose no word but
  the thesis** — 19 in picture mode and 22 in the text setting, not none as said in chat on 4 Dec (corrected). **Then:**
  - **"TRENTo" (the thesis; words lost 19 → 1 in picture mode, 22 → 4 in the text setting):** the name of a model, set like a logo — "TRENT"
    in small capitals at 9.56 pt (just under 0.8 of the text's 11.96), its R 2.2 pt lower, the "o" at the text's size (in a heading at
    17.2 pt, in the bold face, NimbusRomNo9L-Medi after -Regu). (1) The R was a lowered mark: T<sub>R</sub>ENTo. A letter of the size of
    the letters either side of it, set against them and less than 0.35 em off their baseline, is no raised or lowered mark (`logo`).
    (2) In the contents, "TRENT" — and "ICCING", "AMPT", "CCAKE" — stood 1.07 em after its entry's number: a smaller span joins a line as a
    raised or lowered mark only within 0.8 em, so each entry was cut from its number, and the numbers 4.3 and 4.4, one above the other,
    were read before their entries ("4.34.4TRENTo"). A smaller span on a line's own baseline (within 0.05 em) joins it. (3) The check
    read "ent" and "o": a word is not cut where a small capital meets a lower-case letter of the text's size in the same family (`famOf`),
    nor at a letter of its neighbours' size standing lower within 0.35 em. Tests: the check's words of "TRENTo" in a line and in a
    heading's bold face (fails with 5fc72bd's check), the contents page's lines (fails without the baseline rule), the EPUB — "4.3 TRENTo
    thickness functions … 93", no subscript, nothing lost (fails without the logo rule). Left: "GeV" (p. 181), a plot's legend line,
    "√sNN = 27 GeV", reaching past the plot's picture; in the text setting only, "operator" (p. 39), "ht" (p. 51), "replacing" (p. 52) —
    lost before this change too.
  - **"GeV" (the thesis, p. 181; words lost 1 → 0 in picture mode, 4 → 3 in the text setting):** a plot read as a ruled table (its
    histograms' steps are rules), its legend's two rows under it in its columns. A table grows over the rows under its last rule — but
    only rows within its width; the legend's last entry, "√sNN = 27 GeV", reached 18 pt past the plot's right frame, so it did not make
    the table grow, yet its centre lay inside the grown table, which took it — and the picture stopped at the table's end: "GeV" in
    neither the text nor the picture. A table now grows to hold every line it takes (its centre inside; no line wider than the table).
    Test: a legend's rows under a ruled table, one entry 18 pt past its end (lost "gev" on bbecd49).
  - **The space before an accent (the thesis, text setting; words lost 3 → 0):** "the Hamiltonian operator ˆH" (p. 39), "replacing ˆH"
    (p. 52) — mathptmx sets the hat of \hat{H} in the text font, after a space, both a size smaller than the words (11.96 against
    12.07 pt), and the calligraphic H of CMSY drawn back under the hat. The space and the hat were one span; the hat cut off it for the
    accent rule, the space was a part of its own and was dropped — "operatorĤ" one word ("operator" lost). The space is the word's
    room before the accent (`spaced`); in a raised or lowered mark it stays between the mark's pieces — "e^{−i Ĥt}" (p. 51; the
    check's "ht", mathptmx's maths letters being the text's italic). Tests: "operator ˆH" in both settings, and the exponent (each
    fails on the code before).

## PDF → EPUB: a formula's stacked parts, a small fraction's denominator, an author's marks (4 Dec 2026, later; to-do #42g)

- **The six papers' sentence words in pictures** (351a264: 18 left of 39). Each case is now on the Latin Modern test paper
  (`scripts/maths-lm.tex`) and fails there on 351a264:
  - arXiv 2612.02165, p. 17: "(iii) For every real X ≥ 3, ∑_{q∈P2, q≥X} 1/q ≤ log(√p+1)/(X log X)." — MuPDF gives the sum's second row
    of limits before the rest of the line; it did not fit the line, the line was cut in seven, its pieces scattered, one read before the
    sentence. **Mended:** a line of running text takes the small pieces that come before the rest of it when the line goes on on its
    own baseline right after them (`stacked`), the first piece under or over the line's own glyphs or right against its end.
  - 2610.22823, p. 33: "Let ℓ = 1/√2(‖ψ‖² + ‖φ‖²), …, Choose θ ∈ R" in a line TeX stretched — the numerator "1" (0.93 em after its "=")
    a line of its own, the radical's tall box in the denominator took the rest of the sentence into the denominator's line, and the "1"
    was read after "R". **Mended:** a line begun by the denominator of a script-size fraction whose numerator stands on a line of its own
    takes nothing of the sentence's size (`Acc.den`): the fraction is a display between the sentence's halves, as every such fraction is.
    And the matrix of "let W be the unitary matrix (1/√2)(…), and let" touched the line above; the display took both lines with their
    words. **Mended:** a line of running text is never joined to a piece that stands off its text band.
  - 2612.01876, pp. 13, 37, 48, 81, 82: "(y_N/√N → y in the interior)." (the check: brackets nested, carried through MuPDF's line breaks);
    "Law(∆)" (the check: a function's name before a Greek letter); "P[some grid interior contains two marks]" ("P[some" was drawn —
    an opening bracket with the sentence's words after it goes back to the sentence); ", including vague" after "(3/L_f)∑δ_u ⟶ µ_Y."
    (a line given back to its sentence by one group was a display of its own as well — freed).
  - 2611.37896, p. 14: dist and diam are operator names. 2611.41624: "Zucchelli^{a,∗}" (STIX: the name drawn with its marks) and a
    running head's "and" taking a line's word (the check matches running heads last). 2612.02660, p. 1: "Yunes^{1,¶}" — the note
    linked to nothing (the linker takes a label out of a run apart by commas).
- **What a first try broke, found by the full suite (15 of 584 checks failed), dropped before it was pushed:** measuring a fraction's
  numerator from where the fraction begins (its denominator, further left), so that the "1" of "ℓ = 1/√2" joined the line, and then
  taking the denominator in too ("G(r) = C_{N,s}ω²_N / (N(N−2s)²)", arXiv 2612.03529, p. 17). It took every small fraction of a sentence's
  line into the line — κ(MV) = (n−1)/(n−2f+1) of the maths paper (one formula, two pictures), the next line under a 40-pt glyph ("goes
  onafter it"), the lines beside a large initial letter ("criticalrole") —, and the check's own test lost its displays. And `stacked`
  without its first-piece rule took the gamma function's integral of the sans paper ("… means the gamma function ∫₀^∞ …dx. For a > 0"),
  a display between the sentence's halves, into the line. Lesson: run the full suite of the tab before measuring the corpus.
- **The check** (tests/lib/epubwords.mjs): a sum's \substack set as its subscript, "k = ∑_{q∈P2, y≤q<q*} q" (2612.02165, p. 18) — the
  second row's words an em and more right of the sum: its limits by the row's extent; a fraction set right after a glyph, "3 dµ_t/dy"
  ("3" written, the fraction drawn — on 351a264 too), is no mark of that glyph (its bar on the line's maths axis, beginning after it).
- **The maths paper's p. 7:** "O = Z[(1+√5)/2]" (its radical and denominator now stacked parts of the sentence's line) is a picture in
  its sentence instead of a display of its own between its halves — with its "]" (the partner of its "[") and the comma TeX set against
  it, as every formula takes them (since the reach rule below); the text setting writes "O = Z[", draws the fraction and writes "],";
  its test takes each form.
- **The two-column paper's authors' line** in italics, "A. Researcher and B. Scientist", was an italic subsection title (IEEE's "A. Proof
  of …" rule): a line of names with their initials is no title (a new test).
- **r186 (these changes, all papers) against r182 (351a264): three papers worse, mended the same day** — each case is a sentence of the
  Latin Modern test paper now, its test failing on 351a264:
  - arXiv 2612.03851, p. 5: "X_p := argmin_{X∈K_B(Θ)} ½‖X − X⁰‖²_Θ", argmin's limits set under it in a sentence (\operatorname* with
    \limits) — the converter cut the formula at its colon (X_p drawn, ":" written on its own, "= argmin …" drawn), and the check took the
    limits, 0.9 em under the line, for another line's words. **Mended:** a colon set against the relation after it is the formula's
    (":=": TeX sets no room between two relations; the sentence's colon has a word's room after it); the check takes argmin, max, lim,
    sup, inf, det, Pr, gcd and ess sup as big operators whose limits are the formula's. In the text setting the limits were written as a
    mark after argmin and their picture drew argmin's letters again: **limits that start well inside the word before them are drawn with
    that word** (cut from the words before it in its span — TeX centres the limits on it).
  - 2612.02005, p. 9: "∑_{k=1}^2 ‖F_k‖_{L^∞_t(C^{θ^k_weak}_d)} ≪ c₀ < 1" — MuPDF gives the lowered d of C after "weak", 15 pt left of the
    ")" that closes the subscript's bracket; measured from the d, the ")" stood too far away and the formula was cut there (the bracket
    written as a lowered mark of its own). **Mended:** a piece reaches as far right as the furthest of its glyphs so far (an accent's
    overhang not counted: the comma after f̃ of the Times paper stayed the sentence's). The check took the marks of the subscript's marks,
    an em under the line, for another line's words — **a mark of a mark** (set right after a larger glyph of the formula, under or over it)
    is the formula's. In the text setting the marks were written flat, "C^{θk} weak d" (and the check missed "weak"): **a run of marks
    holding a third level, or a mark given back under or over one before it, is drawn** (its level taken from its first glyph that is no
    accent — the hat of "e^{−i Ĥt}" of the owner's thesis stands higher than its letter, and the first version drew that formula).
  - 2612.02246, p. 12: "Z[(1+√5)/2]" in a sentence under a full line — the check paired the small √, whose box reaches up into the line
    above, with that line's "n". **Mended (the check):** a radical's sign and a glyph above its own origin are no pair.
  - Found by the new sentences, in the text setting: **TeX's big radical** (lmex's, a glyph without a meaning) was drawn alone and what
    stands under its bar written after it — "‖X‖_Θ := √ g_Θ(X, X)", the radical's extent lost. **Mended:** its bar found (it stands at the
    glyph's origin, before the glyph is moved onto its line's baseline: `hung`; the page is read again with its rules when it has such a
    radical: `needRules`), it is drawn with its radicand and described "√(g_Θ(X, X))".
- **r187 (with those mends, all papers) against r182: five arXiv papers and four of the owner's (the text setting) worse, mended the same
  day** — the first two cases are sentences of the Latin Modern paper now, the others tests of the unit suite; each fails on the code before:
  - "after θ̂ has been obtained" (arXiv 2612.02805, p. 28 — sentence words in pictures 1 → 3), "the step size α^{exhaust}_{opt} that the
    search returns" (2611.37616, p. 19 — 2 → 3): the reach (a piece reaches as far right as the furthest of its glyphs so far) measured
    the word after a formula from the end of the wide hat's box, or of the stacked marks, and the word joined the formula. **Mended:** a
    word after a formula is measured from its last glyph, as it always was; the reach counts for signs and brackets.
  - arXiv 2612.02128, pp. 46, 48 (0 → 2): "z̄_i(D) ∈ [0, 1]^d for", "k ∈ {−1, 0, …, r}^d set"; 2612.02035, p. 39 (0 → 1): "J_0 − J over" —
    the same: the word after the formula joined it.
  - The owner's lattice paper (0 → 48 sentence words in pictures, the text setting), WGC (0 → 5), "seven" (0 → 32), Thirring (0 → 18): the
    rule that draws limits with the word over them took a mark set under a word's end for limits — an author's affiliation mark after
    the name (the lattice paper, p. 1) — and drew the word. **Mended:** only a word that takes limits — lim, max, min, sup, inf, det, Pr,
    gcd, argmin, argmax, ess sup … (`LIMIT_OP`).
  - arXiv 2612.03851, p. 3 (glyphs not described 12 → 22): reading the page with its rules (for TeX's big radical) brought the bar of a V̄
    two lines down, 12 pt under "B^{dx}_ρ := {x ∈ R^{dx}", into that formula's picture — its glyphs' boxes reach that deep. **Mended:** ink
    that begins half an em and more under all of a formula's glyphs is not the formula's.
- **Citations (to-do #42i):** **alphabetic labels set in a column of their own** — biblatex's alphabetic style, as ACM's numbers: MuPDF
  gives "[Bah25]" apart from its entry, and the list was read as all its entries, then all its labels — are taken onto their entry's line,
  and a label holds any capital letter and "+" ("[Hör67]", "[Cha+23]": biblatex's "+" for et al.); arXiv 2612.02005 had none of its 118 citations linked, now all 118 (out of order 23 → 2: the labels no longer read after the
  list); 2612.03523 0 → 37 of 40, 2612.00857 0 → 30 of 31. **Raised numbers** —
  Nature's, Science's and the cite package's citations, "antiferromagnets¹⁻⁵", "halides show⁶,⁷" — are linked where the PDF links each
  number to its entry (never a raised number it does not link: "10⁴", a footnote's mark). New tests: a list in biblatex's alphabetic
  style with its labels in a column; raised citations with their links. **Found by reading r188's new links by hand:** arXiv
  2612.01491, p. 1 — "N. Gajurel,¹" linked to reference 1 (and the owner's lattice paper, p. 1, "Zhi-Chao Gong,¹" — the version pushed as
  715ae30 had it): REVTeX sets the author's footnote ("∗ corresponding author") at the head of
  the bibliography, and the PDF's link on the "∗" of "Cavill¹,∗", on the same paragraph as the affiliations' "¹", leads right above
  entry 1 — the raised "¹" took that link. **Mended:** each link carries the characters under it (`PageLink.text`), and a raised
  number takes only a link that stands on that number (the brackets as before). The raised-citations test has the author line now
  (it fails on 715ae30). 2612.01564 keeps its 50 links, 2612.01918 its 13, 2612.01491 has the PDF's 73.
- **r188** (all of the above, all papers) against r182 (351a264): **no paper worse in any measure** (drawings lost compared as well —
  the comparison script had left them out, and they are now in it: 740 → 739). The 152 arXiv papers: sentence words in pictures 287 →
  202, glyphs not described 57 → 42, maths pairs out of place 96 → 90, out of order 3618 → 3518, citations linked 9073 → 9332 (9331 with
  the mend below), notes linked 375 → 378; the owner's seven: lost 0, sentence words in pictures 0 in both settings, not described 3 → 1,
  maths pairs out of place (text) 354 → 339.

## PDF → EPUB: r181 measured; sentences full of symbols (4 Dec 2026; to-do #42g)

- **r181** (d4bef98: bbecd49's "TRENTo" + the table drawn with its lines + the accent's space; all papers, `$S/reg/r181-*`) against r180:
  web lost 71 → 60, misplaced 102 → 96, maths as text 59 → 48, out of order 3693 → 3686; the owner's papers lost 19 → 0 (pictures) and
  22 → 0 (text). One paper "worse": 2612.01848, out of order 21 → 22 — the check, not the converter: since bbecd49 the check reads the
  TeX logo "T E X" (the E 0.2 em lower) as one word, "tex", and counts it; r180's converter gives the same EPUB. The word stands in the
  paper's closing note, "This paper was built using the Open Journal of Astrophysics LaTeX template …", which is made an h3 and read out of
  order — before, as after (to look at).
- **Sentences full of symbols — arXiv 2612.01941, set in Computer Modern Sans** (every digit and bracket of a formula a maths font's, so a
  sentence of symbols holds more of a maths font than of its own text):
  - p. 7: "For all n₁ = 0, 1, …, and n₂ = 0, 1, …:" at the column's left edge, "For any n₁ = 0, 1, …, the r.v. … + n₁," at the paragraph's
    indent, each over a display — mostly maths, they were display candidates, joined the displays above and below, and were drawn into
    one picture from 310 to 480 pt with their words. p. 4: the item "i) for all t ∈ (0, b), N₁(t) ∼ G₀(Q/(1+Q)), where …" over its
    display, the same. **Mended:** a line that begins — after a list's label — with two words of the text (runs of a text font, not
    raised or lowered, not an operator's name), where its column's lines start or a paragraph's indent in, is a sentence's line
    (`leads`: no display candidate, a piece of a sentence).
  - p. 3: "… means the gamma function ∫₀^∞ x^{α−1}e^{−x}dx. For a > 0 and" — the display-size integral's limits stood apart from the line,
    the line was cut in three, and its tail "x^{α−1}e^{−x}dx. For a > 0 and" (a short line, mostly maths) became a display with the
    limits: "For", "and" in its picture. **Mended:** a line of a formula's group that goes on with the sentence's words after the formula,
    the sentence's line before the formula ending within an em and a half of it on that row, is cut at the formula's end (`goesOn`, the
    words left must begin with a word of the text); judged again after the formula's small pieces join the group (on the test paper the
    tail was a group of one line, the limits joined it only then).
  - arXiv 2612.03529, p. 14: "and Q_j(r) = C_{N,s}ω_N 1/(4(1−s)²r²) for r > 1. Moreover, j*(r) = … ." between two displays — the line
    after the script-size fraction is running text (five words of two letters, two of the text) yet mostly maths: it joined the fraction's
    group, and the picture took "for r > 1. Moreover, …" whole. **Mended:** a running line the group took in leaves it (cut where the
    formula ends, or whole when its words begin at that end). Then "and" was read after the second half: the second half's box rose with
    its raised marks (198.2 against 204.1 pt), the formula took that box as its row, and put_rows' tolerance (0.3 × 9.7 pt) left "and"
    on a row of its own. **Mended:** the halves of a sentence on the formula's row — on its baseline, within an em and a half of it, no
    gutter between — are laid out on that row (`rowOf`). And the integral of the test paper, its limits over and under it, measured
    26.8 pt against 3 × 8.9: "three rows tall", laid out where its glyphs are, before the sentence's first half — **mended:** tall by its
    lines of the text's size.
  - Six papers: 39 → 18 (2611.37896 3 → 1, 2611.41624 5 → 2, 2612.01876 9 → 7, 2612.01941 14 → 2, 2612.03529 2 → 0; 2610.22823 6), nothing
    else changed. Test paper `scripts/maths-sans.tex` → `tests/fixtures/pdf/maths-sans.pdf`: 13 → 0 in both settings, the order of each
    sentence checked; the tests fail on d4bef98 (10 checks). Also mended: a type error of d4bef98 (`r.t` of a picture's run in the accent's
    space rule — `npm run typecheck`).

## PDF → EPUB: what the right-to-left round made worse, mended; drawings in no picture counted (4 Dec 2026; to-do #42g)
The code of cb69fd3 (r174) measured on all papers against de75035's (r170a): eight web papers worse. Each read page by page against
the old code (`ordcmp`: out of order, lost and citations per page); every fix below has a test in `pdf2epub.test.mjs` that fails on
r174's code.
- **Fonts that declare short boxes (2612.02170):** TeXGyreTermesX and LinLibertineT give MuPDF boxes from the baseline up 0.45 em and
  nothing under it. Every ascender and descender stood out of its line, the ink finder took them for drawings: five "figures" cut the
  bibliography, its citations went unlinked. readPage now gives such a box (on the baseline, under 0.6 em, more than 0.2 em up) a text
  line's height. Out of order 18 → 8 (the old code 18), 57 citations linked. Test: the citations paper with its fonts so declared
  (r174: 5 pictures, 33 of 37 citations).
- **A tick label taken for a page number (2611.37616):** a plot's "60" at the top of a page was a page number, so the label left its
  figure and the number the page does print counted lost. A bare number at a page's head or foot is now its number only where it keeps in
  step with the pages as three pages' numbers and more do. Out of order 72 → 33, lost back to 0, 71 citations (70).
- **Citations in a table drawn as a picture (2612.02782):** a table of methods and their sources: 8 citations in the picture alone, their
  entries cited by nothing. Now listed under the picture, linked ("Cited in the table above: …"); the Audiobook leaves the line out.
  Citations 53 → 61.
- **A plot's tick row and title (2612.01491 p. 23, 2611.29888):** a row of tick numbers as wide as its plot (one line: its numbers 1.47 em
  apart, under the 1.5 em at which a line is cut) and a title centred over a panel, wider than three fifths of it, were no labels: written as
  text, one tick row run into the caption, the titles apart from their panels. Now the figure's, and a line touching two figures side by
  side joins them. 2611.29888 36 → 24, 2612.01491 back to the old code's, 2611.41551 15 → 6.
- **Widening across a figure beside (2612.02695 p. 13, 2612.03851 p. 6, 2612.02260):** r174's rule that keeps a table or an equation from
  being widened across a figure beside it broke a page of one column: the sentence after a Feynman diagram and its equation (66) was read
  between the two. The rule now holds across a column gutter only, each box on its side of the gutter's middle (a panel may jut 5 pt into
  the gutter). 2612.02695 back to the old code's; 2612.03851's two words; 2612.02260 15 (the old code 22).
- **E_A cut in two (2612.03851 p. 6):** 9ee35c0's rule for "BCH(63, 36)" (a word of the text's face set against a bracket of another face
  is the sentence's) took "E_A(Θ̂, Θ)" — E and its lowered A in the text's own Times italic, the bracket Computer Modern's — for a word:
  "E_A" written, "(Θ, Θ)" drawn on a line of its own. The rule now takes upright words on the baseline only. And the old code kept it whole
  by a hair: the A stood 0.498 pt from its bracket — TeX's \scriptspace — 0.04998 em against a limit of 0.05; a mark may now stand half a
  point more from what follows it. The txfonts paper's "_{S,i}" is one picture with it (its S was written apart).
- **The check counts drawings in no picture** (`inkLost`): the page drawn at 1.5 px/pt with every character, every region the conversion
  reports and every thin straight rule masked; what ink is left is grouped, frames and specks apart, and a drawing of 3 pt² and more is
  lost. Found while building it: pieces of a thick running-head rule cut by the glyph masks (rules are now masked from the page's own
  drawing operators), the short-box fonts above (their characters masked as a text line). Every repository PDF: none.

## PDF → EPUB: right to left; what the sideways round made worse, mended (4 Dec 2026, later; to-do #42g)
The round of 9ee35c0 (sideways text) measured on all 152 papers against the code before it with today's check (r170a → r172): ten web
papers and the owner's thesis worse. Each read on its page; with the fixes below the eleven papers measure equal or better (the last
full run of this code: docs/RESUME.md).
- **Right to left (arXiv 2612.03484, an Arabic paper):** MuPDF gives a line of Arabic or Hebrew in pieces left to right, each piece in
  reading order — the lines came out scrambled, a word split between pieces (pp. 5, 18). The pieces are now read from the right, the
  paragraph marked `dir="rtl"`; a combining mark given before its letter goes after it; a font whose joined forms the PDF gives no width
  (Amiri) has only the PDF's own spaces (MuPDF wrote one between every two letters of "مُنْصَبًّا" in a figure). The check: the PDF's own
  spaces of such a font, a cursive word not cut at its letters' heights, small capitals across sizes, and — for the order measure — a
  right-to-left line read the same way, piece by piece, a left-to-right phrase in it whole (`rtlOrder`). Lost 28 → 0; out of order
  58 → 47 (p. 5's remaining ten are a figure's Arabic and English labels in another order than MuPDF's).
- **Labels at 45° a glyph a line (2612.02349, p. 15):** MuPDF gives each glyph of a label set at 45° a line of its own; each became a note
  of one letter at the page's end. The next turned glyph in the same direction and size, within 1.5 em along and 0.2 em across, now
  goes on the same line; and a label may be up to 1.2 × the document's text, not only the page's (a page of plots whose only text is its
  smaller caption). Lost 107 → 1.
- **A title just right of the gutter (2612.03491, p. 8):** the right column's turned title "Amplitude G (mag)" went to the first figure in
  reach — the left column's plot, 15 pt off —, which then reached across the gutter: the columns were read as one. A title now goes to the
  figure it stands beside, the nearest. Out of order back to 8.
- **A table took a title a figure held (2612.01107, p. 8):** Table VIII took the turned title of the plot right of the gutter and reached
  across it. A table now takes no title a figure holds or is nearer to. Out of order back to 72.
- **Two panels became one (2612.02260, p. 5; out of order 22 → 67):** the lower panel's title "FP / appliance-day" stood 4 pt from the upper
  panel's corner and 7 pt beside its own panel — "nearest" sent it to the upper one, which then reached down over the lower; and the
  subtitle "(b) Transferred alarm workload" between them, held by the upper panel, also joined the lower once the lower had grown up to
  it by its title. The two panels, one figure, stood level with the left column's text; and the two confusion matrices of the left
  column — tables, made as wide as the caption across the page above them for the reading order — reached past the right column's panels:
  the page could not be cut into its columns. Now a title goes to a figure it stands beside (its middle level with it, or over or under
  it) before one whose corner it only comes near, judged by the figures as they stood before that round's titles; a line one figure holds
  joins no other; and a table or an equation is not widened across a figure beside it. Out of order 67 → 15 (the old code 22). A test page
  holds the case: each of the four fixes, taken out alone, fails it, and 9ee35c0's code reads it 103 words out of order.
- **A row of plots in no picture (2612.03499, p. 9):** four panels of error bars — dots and short strokes, each far smaller than a drawing,
  the grids too light to be ink — under labels set at 45°. Before 9ee35c0 those labels were lines of the page and the table finder read
  the panels as "tables" of them: by accident, the plots were pictures. Kept apart as sideways text, they left the lower row in no picture
  at all — its marks gone from the book, its labels notes at the page's end. The check does not see drawings; it saw only the order (4 → 7).
  Now marks within 1.5 em of one another, eight and more, make one drawing, and a few more within 3 em join it: the whole figure is one
  picture with its labels, out of order 0.
- **A diagonal arrow dropped (2612.02276, p. 5; 02805 alike):** TeX's diagonal step "↘" — a "−" and a "→" turned 45° — between "↓," and
  "steps" was turned text with no letter: no figure's label, no note; it was in no picture. A symbol turned in a line of text (at most four
  signs, no letter or digit, a glyph's size, beside a flat span on its band) is now a piece of that line, drawn (`Span.rot`), its box its
  ink's — 70 % of the turned glyph's, which is half as wide again as the glyph: with the full box "steps", 0.3 pt into it, was drawn into
  the formula. Test: a "→" turned 45° in a sentence, in both settings (the old code drops it).
- **The check's own (2612.03554, pp. 13 – 14):** "Trotter-" ends p. 13 and "ized" starts p. 14; the converter writes "Trotterized" on p. 13,
  and the check counted "ized" lost — and found "trotter" only in a note of the page ("Probability (Trotter)", a plot's title, now in its
  figure). The check now joins a word broken at a page's foot with the next page's first word. Lost 3 → 1.
- **2611.41551** one word more out of order, three fewer sentence words in pictures: a table's row ("Time per item, ms 0.98 …") read as text
  where it was a formula's picture — kept.

## PDF → EPUB: a word space MuPDF does not give, a "table" across sentences, a footnote's formula (4 Dec 2026; to-do #42g)
Three papers of the corpus with 14 words "lost" each — each looked at on its page.
- **arXiv 2612.03529:** MuPDF gives no space between "Ω" and "and" of "for every x ∈ Ω and all t" though they stand a third of an em
  apart; the span's text was "Ωand", the formula took the word, and "∈ Ω" lost its Ω to the sentence. Now a gap of a quarter of an em
  between two glyphs is a space (a fifth beside a maths symbol), in the span's text and in the formula finder's words. Test: MuPDF's
  characters of the line replayed into `readPage` (`pdf2epub.test.mjs`) — "∈ Ω" one picture, "and all t" the sentence's.
- **arXiv 2612.02647, p. 40:** the fraction bars of the displays (E.15) and (E.17), 100 and 112 pt long, 6 pt apart at their ends, were
  "stacked rules of one extent" — a booktabs table to the finder —, and the "table" between them took two sentences ("Inserting this
  expansion …", "The behavior is qualitatively different …"): the chain of rules breaks only at prose whose centre lies inside the rules'
  extent, and these sentences, across the whole column, had their centres left of the bars. A line of running text across a ruled
  region — between its top and foot, reaching out of its extent — now breaks the chain and makes the region no table (`across`).
- **The same paper, p. 36:** a footnote ("¹⁸We have used the identity ∑ q (2k k−q) = (2k)!/(2(k−1)!k!) and the definition of the
  Catalan numbers.", 9 pt beside a body of 10.95) — its sentence, in small type, was no sentence for the displays, and the sum's picture
  took "We have used the identity". A sentence in smaller type (three words and more, at 0.75 of the text's size or more) is now a
  sentence's line (`sentencePiece`). Then the formula stood between the note's halves, a block: two notes, the second without its label
  (a reader's pop-up showed half). Now a formula set in a note's sentence is a picture on a line of its own inside the note, which stays
  one paragraph, linked whole; and pieces of one printed line are joined with a space (they were joined with a break when the first
  was short).
- **The test paper's page 8** (`scripts/maths-paper.tex`): (A3) – (A5) set as (E.15) – (E.17) with the two sentences between them, and the
  footnote — there its ∑ was a line of its own beside the words, which the display did not take: drawn in the display and again,
  empty, in the note; a maths piece set against such a formula in the sentence's line now puts the formula in that sentence
  (`pieceIn`). The code before fails all three checks of the page (a table that took both sentences; the note's words in the picture).
- **Caught on the way:** the first form of `pieceIn` (any maths piece of a sentence touching a display put the display "in the
  sentence") let the test paper's p. 7 curve display, set with no room under it, take the ring's fraction and the vote's fractions of
  the sentences below — the pdf2epub suite failed four checks; now the formula must reach over and under the piece.
- **A partial run of the corpus** (72 papers, the round without the footnote fixes) found six papers worse, each read on its page:
  2611.41624, p. 11 — a plot drawn with its grid is a ruled region ("table"), and its y-axis title turned 90° beside the ticks was a note at
  the page's end, its maths written as text: turned text beside a table is now the table's; 2611.41665, p. 9 — a title 7.5 pt from its
  panels' frames: turned text may stand 1.5 em off; 2612.01012, p. 7 — the old "tables" (two rows of plots with their grids) took the
  caption between them, which is text now, and "BCH(63, 36)" drew "BCH" into its formula: a word of the text's face set against a bracket
  of another face is the sentence's; 2611.37616 and 2612.01510 equal with the later fixes, 2612.00187 better.

## PDF → EPUB: text turned sideways — a plot's labels, a colour bar (4 Dec 2026; to-do #42g)
The worst page of the corpus by "sentence words in formula pictures" (334): arXiv 2612.02276, p. 17 — a heatmap of 41 datasets whose
labels (DejaVu Sans, 4.3 pt) matplotlib turned 90° under the plot. MuPDF reads each label as a line of its own, its direction (0, −1);
the converter made spans of them and joined the spans as it joins a line's — their boxes side by side, overlapping vertically, the next
"not back to the left" and "within 1.5 em" —, so the 41 labels became one line 324 pt wide, too long and too wide for a figure's label,
and its expression marks drew it as a formula in a line under the plot. The check counted each letter of it as a word of another line in
that formula's picture: it read a turned line letter by letter (the baseline jumps at every letter), and so never looked at turned text
at all — a label dropped was not seen either.
- **Fixed:** a span of a turned MuPDF line joins only the spans of its own line (`Span.turned`, the line's number); such a line is never
  the text's (`Line.turned`, in `vertical`); a turned line in a figure or touching it (no larger than 1.2 × the page's text, no longer
  than the figure) is the figure's; the rest a note at the end of the page — any turned label with a letter or a digit, not only three in
  a row (nothing left out). The page rule "most text runs sideways" counts only lines that run on (as before).
- **A colour bar** beside the plot (a picture, 6 × 119 pt, 13 pt to the right) was a figure of its own, its numbers "0.5 … 1.0" lines of
  a part of the page beside it: a narrow drawing level with a figure, at most 0.15 of its width and within twice the text's size of it,
  is that figure's (`strips`); its numbers are then the figure's labels.
- **The check** reads a turned line's words whole (`turned` on the word); a turned word inside a formula in a line is always another
  line's; turned words are left out of the order measure.
- **The test:** a generated page (`pdf2epub.test.mjs`) — 30 labels turned 90° under a heatmap of 30 narrow columns, a colour bar (a
  picture) with its numbers, the axes' titles (one turned), arXiv's stamp; the code before fails it (the labels a line of text, the bar a
  figure of its own).
- **The check, two faults of its own** (arXiv 2612.03368's 13 "lost" words — none was lost: the book has every one): (1) MuPDF gives
  TeX Gyre Termes's "ffi" of "efficient" as f with the glyph's width, then f and i of no width at the glyph's start — each a line of its
  own (the pen goes back) — and the rest of the word in another line; the check ended a word at every line and at the "room" after the
  zero-width i: "ef", "fi", "cient". Now a word goes on into a line that starts inside or right after its last glyph, on its baseline, and a
  glyph of no width ends where the glyph before it ends. (2) A combining mark ended a word — Devanagari's vowel signs and virama ("नमस्ते"
  read "नमस", "ते"); a mark of a text font now goes on with its word (a maths font's — TeX's arrow of a⃗ between "that" and its a — still
  does not). Test: MuPDF's characters of the paper's "efficient" replayed into the check, and a Thai word with its vowel signs.

## PDF → EPUB: Libertine's, Fourier's and mathabx's maths fonts, and a comma's tail (3 Dec 2026, later; to-do #42g)
The round before found the converter's maths-font pattern blind to four families; eight papers of the corpus are set in them
(`node $S/fontscan.mjs DIR PATTERN`): Linux Libertine with newtxmath (LibertineMathMI, -MI7, -MI5, -RM: 2611.07287, 2611.41829,
2611.41880, 2612.00094, 2612.00321, 2612.00709), Fourier (Fourier-Math-Letters-Italic, -Symbols, -Extension: 2612.02695) and mathabx
(TeX-matha, -mathb, -mathx: 2611.37896). Their glyphs were read as the text's: a formula's letters written as text where the default
draws every expression as a picture (2612.00094: 134 glyphs of a maths font as text; 2611.41829: 2,128), and its pairs split.
**The round before, measured** (60074dc against the pushed code before it, 14314b8, and the old code, ce9f5f7 — all three with the same
check): of the 152 papers, 2 worse than 14314b8, each by one — 2611.09286 one word more out of order and 2612.02695 one pair more split
and one word more out of order (both accepted in that round, above) —, 12 better; against ce9f5f7, 4 worse by one word out of order
each (all accepted with their reasons), 84 better: words lost 226 → 191, sentence words in pictures 1,326 → 1,077, maths pairs out of
place 226 → 156, glyphs not described 490 → 150, maths glyphs written as text 2,332 → 106, words out of order 7,345 → 4,274. The owner's
seven: nothing worse in the text setting; in pictures the thesis's glyphs not described 4 → 7 (below).
- **A fraction with raised marks cut in two** (the owner's thesis, pp. 246 – 247: "M^{µν∆ω}_j du^j/dx^0 + F^{µν∆ω}" in a sentence, the
  formula broken after its "="; a regression of the round before): its rule "a lowered digit is an index of the formula's left side"
  (∆BIC_{K0}) took the 0 raised over the denominator's dx — and with it the denominator, the numerator's j, the + and F — into the
  formula, but not the numerator's "du": "du" was written as a raised mark of the sentence and drawn in the fraction's picture too
  ("u" not described, 4 → 7). The digit is taken only on the word's own baseline, as K0's is. Test: the Times paper's new sentence,
  set as the thesis sets it.
- **The fonts** (the converter's MATH_FONT and the check's): `LibertineMath`, `Fourier-Math`, `TeX-math[abx]`, `Mathematica`; the
  extension fonts (EXT_FONT) Fourier-Math-Extension and TeX-mathx. 2612.00094 now writes no maths glyph as text (134 → 0), 2611.41829
  none of 2,128, its pairs out of place 9 → 0.
- **mathabx's Unicode map names each slot by a letter** (2611.37896, p. 5): "ϕ(ε) > 0." is read "ϕpεq ą 0." — its "(" a "p", ")" a "q",
  ">" an "ą" —, and those letters were written into the book. Its glyphs, as esint's, have no meaning (U+FFFD): drawn, never written.
  The check reads them the same way.
- **A minus in a raised mark is the formula's** (2612.02695, p. 15, set in Fourier: "A^{one−loop, φ}_ℛ"): the rule that leaves a sign set
  between two words of the text with no room out of a formula's core (the underscore of "ntsc_aviation") took the minus of
  "one−loop" for a sentence's hyphen and cut the formula. A raised or lowered mark is the formula's.
- **The tail of a comma under its box** (2612.00094, p. 10: "RR^{pre-hearing}_{S,i}" over "RR^{solitary}_{S,i}" on the next line):
  Libertine's maths italic declares almost no depth (Descent −15 of 1,000), MuPDF's box of the comma of S,i stops at its baseline,
  and the comma's tail — the part under the box — was drawn in the picture of the formula under it, whose top then reached up to it.
  A line above's lowered mark is judged where its ink can be, down to its baseline and 0.3 of its size (`low` on lowered runs and on
  a picture's glyphs). Test: the txfonts paper's page 2, in a copy whose rtxmi declares Libertine's depth — the lower formula's
  picture held the comma (its top 84.8 pt, the upper one's foot 86.9 pt) before.
- **An aligned display with a column of conditions** (2611.41829's (1), p. 5, "π_i ≥ 1   for every i ∈ N," …, set again in txfonts for
  the test page): TeX's align sets the conditions 9 em to the right of the formulas; the formulas and the conditions were two
  displays — read apart, the conditions came after all the formulas — and the third row, "w_i(g) ≤ 1", whose letters are the text's
  italic and which holds one glyph of a maths font, was taken for a line of the paragraph after the display. Two groups of two rows
  and more side by side over the same rows, nothing between them, no gutter, are one display (`columnsOfOne`); a line without a word
  with one glyph of a maths font and a letter of an italic face standing alone is maths (`lone`). Test: the txfonts paper's page 2 —
  one picture, both settings.
- **The check: the document's text size** (2612.00094): the size most words of the text font have, counted to a tenth of a point —
  MuPDF gave the words of the 9-pt body 8.9, 9 and 9.1 by their matrices, and the body lost to the 7-pt references and tables
  (3,689 + 2,897 + 1,630 words against 5,679): the 6.6-pt superscripts of RR^{vio}_{S,i}, RR^{pre-hearing}_{S,i} … were counted as a
  sentence's words in the formulas' pictures (13 on p. 10). Now the size with the most words within 3 % of it (`bodySize`).
- **The check: words a display sets after its formula** (2611.41829, p. 5 — "π_i ≥ 1   for every i ∈ N," "w_i(g) ≤ 1   for every i ∈ N and
  g ∈ U." of an aligned display, TeX's \text): counted as a sentence drawn into the display. A row whose words all stand after its
  first maths glyph on its baseline, six and fewer, is the display's own (a sentence's line starts with its words, or holds more); the
  row by its baseline, as MuPDF makes the formula and the words after a wide room two lines. Test: the txfonts paper's page 2, the
  same display.
- **The check: an operator's name before its bracket** (2611.41829, p. 34, "at most prod(F_k)"): TeX's \operatorname{prod} stood 0.05 em
  before its bracket (the d's width in the PDF a little short of TeX's box) and the rule took a name only up to 0.05 em off. Up to
  0.1 em now — a word's room is twice that and more; and the bracket's contents may be the text's italic letter where the maths
  letters are the text's italic (txfonts' "gain(Q)"). Test: a made-up line, "prod" 0.06 em and 0.25 em before "(Φ)"; the txfonts
  paper's page 2.

**This round, measured** (193ad52 against 60074dc on the 152 papers, the same check; the run cut by a restart of the machine and
finished from where it stopped): one paper worse — 2612.02128, one maths glyph more "written as text" (a letter lost, below) —, 17
better: words lost 195 → 185, sentence words in pictures 840 → 825, maths pairs out of place 176 → 136, glyphs not described 150 →
72, maths glyphs written as text 4,504 → 96 (the Libertine, Fourier and mathabx papers), words out of order 4,267 → 4,255. The
owner's seven: nothing worse in either setting; in pictures glyphs not described 8 → 3, pairs out of place 11 → 10, maths as text
10 → 9.
- **A lone letter dropped from the page** (2612.02128, p. 19: the header "J" set alone over a table's columns, in newtx's maths
  italic): the new rule that makes a line of one maths glyph and a lone italic letter maths made it a display of its own, and a display
  no larger than a speck — the rule for a stroke or a dot of a font without a Unicode map, "a lone speck is no equation" — was taken
  off the page with its lines. The check counted it as a glyph of a maths font outside the pictures. A speck that holds a letter or a
  digit is no speck: it stays a line of the page (its glyph a formula's picture in the line, as before the new rule). Test: the maths
  paper's page 7, a maths "i" alone on its line (Computer Modern's J takes ink beyond its box and was never a speck; newtx is not
  installed here).
## PDF → EPUB: an aligned display of fractions, a large initial letter, and the regression they made (3 Dec 2026, later; to-do #42g)
The regression of the round before left papers the round had made better and a few it had not mended; reading them page by page
(`$S/zzpph.sh`: the numbers of every page in the pushed tree and in the working tree) found the faults below. Each fix is held by a
test page or a generated PDF that fails without it; the regression was then run again on all 152 papers (the 145 downloaded and the
repository's 7) with the pushed code, the code of the round before it and the new code, all three measured with the same check.
- **An aligned display of fractions read as loose lines** (arXiv 2610.22896's (D15) – (D17): P(AS|AE) = …, three rows whose numerators
  hold a sum with its summand set as a fraction at script size): a row had five "words" by its subscripts ("life" of N_life, "now" of
  t_now), its maths italic ("Nmλ", "pt") and an operator's name ("exp") — it was taken for running text, its numerators were no
  fraction's pieces, the display's "=" and its small fractions "formulas set in a sentence", and the summand of (D16) was written as
  text between the display's pictures. Running text now needs, beside the five words of two letters, **two words of the text**
  (`textWords`: on the baseline, in a text font, not glued to the letters of the span before or after it — TeX's smallest size sets a
  subscript at its letter's size, "N" + "life" —, not an operator's name). And: a paragraph's line beside a display's row has words of
  its own (`ownWords` — two rows stacked 2 pt apart, the denominator of (D15) over the numerator of (D16), are no paragraph's lines),
  no two lines of a paragraph have a fraction's bar between them, and a numerator or denominator is found by its glyphs' edge right at
  the bar as well as by its baseline (a sum's lower limit sets the numerator's baseline 12.8 pt over the bar). Test: the txfonts paper's
  aligned display (4) – (6), `scripts/maths-tx.tex` — read as loose lines by the pushed code.
- **The first form of that rule was too strict** (the regression found it): needing five words of the text, a sentence's line full of
  maths — "For n ≥ k + 1, since min{k, n − 1} = k, we have" (four: 2611.10574, p. 36), "eventually εn ≤ ε, hence (1 − ε) ≤ (1 − εn) and"
  (three: 2612.01032, p. 31), "xij = pj − pi for every relationship ij." (three: 2611.36900, p. 6), "R0,0 = 0, Rt,0 = (1 + Rt−1,0)Lt, for all
  t = 1, 2, …" (two: 2612.02773, p. 5), and lines of 2612.01941, p. 4 and 2612.01032, pp. 12 and 40 — was taken for a display's row and
  drawn into the display beside it: sentence words in pictures +3 to +4 a paper. Two words of the text: the seven papers read as the
  pushed code read them, (D15) – (D17)'s rows (none) stay a display's.
- **An index of letter and digit on a formula's left side** (2612.02820, p. 6, "∆BIC_{K0} = BIC_{K0A∗H∗} − BIC₁ > 0"): the lowered "0"
  after the italic "K" was taken for a number set against a word, and "∆BIC_{K0}" was left out of the formula's picture; and one raised
  or lowered mark made of two runs (K italic, 0 upright) was written as two marks, <sub><i>K</i></sub><sub>0</sub>. A lowered digit
  is the formula's index; one mark is one element. Test: the txfonts paper.
- **IEEE's large initial letter** (2612.03513, p. 1, "T" of "TURN-TAKING is essential …", 30 pt): beside it the paragraph's text counted as
  "small", and the next two lines of the paragraph went into the first — "critical" and "role" ran together. Small is now judged
  against the largest size of a span of three characters and more, not a lone tall glyph. Test: a generated PDF.
- **A formula's description in the order TeX drew it** (the Times paper, found when the index fix moved its expression's edge): the
  glyphs of a description were sorted by their left edges, so "∆^{µν}_{αβ}" was described "∆_{αβ}^{µν}" and "M^{µν∆σ}_j" as
  "M^{µν}_j^{∆σ}" (the j's left edge stands inside the raised mark); they keep the drawing order now, with the room TeX leaves round a
  relation ("= M", not "=M"). Test: the Times paper's exact description.
- **Two displays at the foot of two columns** (2611.10333, p. 3: (10) at the foot of the left column, (14) of the right, 3 em apart on one
  row, a caption across the page above): the reading order's gutter ended at the columns' last lines of running text, the displays
  stood under it, and the 4-em rule for pieces of one row (a line of running text — the caption — spans the gap) joined them into one
  picture across the page; the columns were then read across at their tops (out of order 0 → 27). The gutter now goes on through the
  lines wholly on one side of it, one after another, to the columns' head and foot. Test: a generated page with the paper's geometry
  (justified columns at x 49 – 300 and 312 – 563, the left display and its number ending at its column's edge) — one picture at the
  pushed code and without the extension, two with it.
- **The check: words after a set's relation** (2612.01012, p. 19, "BP ⊂ NBP = E-NBP(1) ⊂ E-NBP(d) ⊂ …", a display now drawn whole): the
  words right after an operator or a relation are its operands (TeX's \text or \mathrm — "= (sextic term)."), and the set relations
  ⊂ ⊃ ⊆ ⊇ ⊊ ⊋ ∈ ∋ ∉ ≺ ≻ ≼ ≽ ≪ ≫ ≅ are relations too: "NBP" after "⊂" was counted as a sentence's word in the picture. Test: the txfonts
  paper's display "BP ⊂ NBP = ENBP(1) ⊂ ENBP(d) ⊂ ENBP(d + 1)," — the old list counts "ENBP", 1.
- **The check: a small mark far over its own line** (2612.01079, p. 5, δ = (q^m − q^{m−1} − q^{⌊(m−3)/2⌋+i} − 1)/2 in a list's item, now a
  sentence with its formula as a picture, where the pushed code drew the item into a display): a glyph more than 0.9 em off a formula's
  baseline inside its picture was counted as another line's — the numerator m − 3 of the exponent's fraction stands an em over the
  line's baseline. A word of the text's size so far off is another line's; a small one is the mark of the line it hangs from (the
  nearest line of text-size glyphs it stands over, within 1.3 em, or hangs under, within 0.6 em): its own here, the line below's for
  the ² of x² the rule was made for. Test: the same formula in the txfonts paper — the old rule counts "m" and "3".
- **Accepted, with the reason:** 2611.09286, p. 11, one word more out of order — a page rendered from HTML by a browser draws all of its
  column's text and then the maths (KaTeX): "ROD3" of "ROD3^{SPY}_t is the same window" is now written in its sentence, where the
  pushed code drew it in a picture after the sentence, and the check's order is the drawing order; 2612.02695, p. 13, one more pair
  split — a display set in Fourier read as lines of text by both versions (below); 2611.38519, p. 21, one more out of order since the
  round before — a diagram's labels in rows, read left to right where the PDF draws the right-hand label first.
- **Found, next:** the maths-font pattern misses Libertine's (LibertineMathMI, LibertineMathRM — newtxmath with Libertine, 6 papers of the
  corpus), Fourier's (Fourier-Math-Letters-Italic, -Symbols, -Extension: 2612.02695's displays are read as text), mathabx's (TeX-matha,
  -mathb, -mathx) and Mathematica's fonts.
## PDF → EPUB: the 21 papers the round made worse, mended (3 Dec 2026, later; to-do #42g)
The regression of the round before (55518a6 against ce9f5f7, both measured with the same check) found 21 of the 152 downloaded papers
worse in one number or more. Each was read page by page in the two trees (`$S/zzpp.sh`: the numbers of every page, old and new),
the page that got worse converted alone, the fault found and fixed; each fix is held by a test page or a generated PDF that fails
without it.
- **A fraction set in a sentence's line joined the display above it** (2612.02246 p. 3, "O = Z[(1+√5)/2]"; 2612.02647 p. 40, the
  numerator of "1/(Nĝ⁴)" 3 pt under (E.20); the maths paper's new page 7): the pieces in and out of a sentence's line are never joined
  across a gap — a fraction's piece across any gap, another piece across 0.4 em (the rows of a matrix set in a sentence's line stand
  2.6 pt apart and stay one) —, a piece with a radical judged by its text band (TeX's radical box stands a third of an em above its
  ink: the top of √5 reached 2 pt into the display), and a sentence's fraction piece only with what stands over or under it or on its
  baseline: with the display set tighter (no room under it — the maths paper's p. 7 is built so), its last glyphs' boxes touched the
  fraction's diagonally, the two were joined, and the next line's fractions through them. And a formula of a sentence's line and a
  display are never "one row" (the merge of two displays TeX set side by side with \qquad took them). Checked by hand with the display's
  room from +10 pt down to −4 pt: one display, the sentence's fraction its own, the next line's fractions their own (at −6 pt the ink
  itself overlaps, as no paper prints it).
- **The two parts of one fraction parted** (2612.02170 p. 1, "and n/(n−2f) for even n"): the sentence's line touched only the
  denominator; parted from it, the numerator was left as text and five citations of the page's last line were lost with the line's
  order. A fraction's two parts are never kept apart by the rule above.
- **A glyph set into a run of spaces** (2612.01848 p. 10): Word sets a letter of Cambria Math into a run of spaces of a chart's legend,
  "0 < v < 0.8 PSS25 Detectability", and draws it first: the line went back left after it and the letter was read after the legend.
  The span with the hole is cut there and the glyph taken in between its halves (two spaces and more; TeX leaves no such runs). Test: a
  generated PDF that draws the letter before the line.
- **A relation under a small mark, a denominator under its numerator** (2612.01941 p. 4): TeX's \stackrel{d}{=} ("N₁(t₂) − N₁(t₁) =ᵈ
  I_B") cut its line in two at the "=", and Q(t₂)/Q(t₁) in an italic sentence was read as a new line after its numerator's ")" — both
  stay on their line now (a small mark's or a small piece's neighbour right under it; within an em and a half — not the next line of
  text under a 40-pt glyph, which the unit suite's tall formula holds). A list's item set in by its label's room ("ii) For all …", 15.5
  pt in) and a line that reaches its column's extent (where the commonest right end is a short line's, p. 7) are paragraph lines.
- **TeX's \notin** (2612.02838): plain TeX draws the maths italic's "/" over ∈ — that slash is the relation's negation (U+0338, as
  \not's); "f₀ ∉ ran(J)" was cut in two at it. And the "−" of "p² − q²", gone with its fraction to a display, was drawn again in the
  picture of "p = q" in the line under it: the formula's piece split from a sentence's line stays one of the page's lines.
- **A sign of the sentence whose ink runs into a formula's glyph** (2612.01673, "(µ_g ∼ 29"): the tail of the µ runs under the "(" — one
  piece of ink, drawn in the picture and written as text too. The sign goes into the picture's description and out of the text.
- **The sentence's identifiers** (2612.03531, "phot_g_scanangle_sig24 > 7.28", "(average_rv_error) < 2.0"): the digits that end a word
  at a relation's room are no formula's number (but a mark set against them is theirs: "O7⁻-plane", 2612.02647 p. 8), and a closing
  bracket whose opening one is the sentence's gives what stands before it back to the sentence.
- **A booktabs table of numbers** (2612.02035 p. 26): a row "1.566 (−1.7 ± 5.5) × 10⁻⁶ +0.060 ± 0.001 …", its cells an em apart, was
  taken for prose and cut the table at its second rule; a row of numbers is no prose (five words of two letters and more needed).
- **Displays across the reading order's gutters** (2611.41441 p. 8): on a page with a caption across both columns columnGutters()
  finds none, and a display of the left column and one of the right, 4.3 em apart on a row, became one picture across the page — "oppo-"
  of the right column then joined to "tion" of the left. The reading order's gutters part them too.
- **textcore's XY-cut** (wasm/textcore/xycut.c): two blocks of balanced columns one above the other — REVTeX's body, then its
  bibliography in two columns of its own — are cut across the gap between them before the gutter (2612.01509 p. 5: the left column's
  body was followed by the left column's references); a row's tolerance is a share of the smaller of two boxes' heights (a figure
  49 pt tall beside a paragraph made two lines of text 12 pt apart one row, 2611.41829 p. 2). Tests in `xycut`.
- **The check** (tests/lib/epubwords.mjs): a sentence's word inside a display's region is counted unless the EPUB writes it as text
  (2612.01876 p. 27 — the words were there, the region's count took them); an extension font's glyphs and the baseline's punctuation
  (txfonts' ". . .," of 2612.02349 p. 11) are judged by their ink's place, not their boxes. Test: a self-test of the region rule on the
  maths paper (three words under a made-up region: 0 counted, 3 when taken out of the text), and `scripts/maths-tx.tex`'s ellipsis.
- **Found by the regression of this round — a picture taken for a radical's sign** (the owner's thesis pp. 246 – 247, glyphs not
  described 7 → 30): once a small fraction's denominator stays on its line, the fraction du_j/dx_0 in "… = M^{µν∆σ}_j du_j/dx_0 +
  F^{µν∆σ}, where" was made a picture by its bar, and the picture ending where the bar begins — "M^{µν∆σ}_j" — was taken for the
  radical's sign: the two described "√(^{duj}_{dx0})", the formula's letters undescribed. Only a radical's sign is one now (a glyph
  "√" or TeX's big radical without a meaning), and a formula's picture set right against the bar, or going on after it with an
  operator's room, is one picture with it: "∆^{µν}_{αβ}π^{αλ}σ^β_λ = M^{µν∆σ}_j (duj)/(dx0) +F^{µν∆σ}". Test: the Times paper
  (`scripts/maths-times.tex`, set as the thesis is), which gave the made-up radical before the fix.
- **Accepted, with the reason:** 2612.01848 one word more out of order (a chart's axis number outside its figure's region, read where
  it stands); 2612.03644 one more (two displays side by side read left first, as they stand). Not of this round (the same in both
  trees): 2612.02647 pp. 36, 40, the authors' names with affiliation marks drawn as formulas (2612.03531, 2612.02782, 2612.01673),
  2612.01107 p. 4, the "]" after the ring's fraction written as text.
## PDF → EPUB: newtx's extension font, and what the regression of the round found (3 Dec 2026, later; to-do #42g)
- **newtx's txexs** (arXiv 2612.02936): the font gives Ascent 1444 and Descent −2960, so MuPDF boxes every glyph of it 4.4 em tall, and
  its Unicode map names the integrals, sums and radicals (the larger ones with a variation selector, "∑︁"). An integral in a sentence,
  its origin raised 0.9 em, took the line above into its picture; a wide hat's 48-pt box joined two displays and the sentence between
  them into one picture. Now the glyphs of an extension font boxed taller than 2.5 em are measured by their ink (`measureExtGlyphs`:
  MuPDF's `Text.getBounds` for that glyph alone — its height; the advance stays MuPDF's, so a radical's bar is still found at its end),
  a big operator with its real character is set on its line by its ink (`BIG_OP`; boxed from the maths axis where it is not
  measured), a variation selector of a maths font is no character, and what stands under a radical's bar is its radical's formula
  (the text font's "N" of √(2 log N) was outside the picture). The paper: sentence words in pictures 521 → 19, not described 120 → 0,
  maths glyphs as text 15 → 0. **Test paper** `scripts/maths-tx.tex` (txfonts), described as txexs is by `scripts/txexs-like.mjs`; and
  txfonts' maths italic `rtxmi` is a maths font now (the pattern knew `txmi`).
- **mathptmx display rows held together by an integral's tall box** fell apart once the box was the glyph's ink (the thesis lost
  "0i", "i0", "p" in the text setting): a row whose runs have no word — raised and lowered marks and an operator's name are none —
  and two maths glyphs is a display's (`mathy`), at the text's size only (below).
- **LNCS sets "1." … "10." right-aligned** (2612.01861): the labels started up to an em apart and no list was found — 0 of 40
  citations linked (21 before the round); the labels may start 1.2 em apart: 40.
- **The ACM label pass took the "2." that ends "x²/2."** in a left-hand column (arvix1 p. 8, the Z2 paper pp. 3 and 15) to the right
  column's line beside it — out of order +190 and +332: a label has nothing just before it on its baseline.
- **A table without rules under its caption read as three parts** (2612.04093 p. 56 — from the previous round's cut of a line across
  the gutter): its columns of turns, actions and observations (69, 178 and 170 pt wide) were taken for text columns — a row's action
  and its observation pages apart. Text columns are of about one width (textcore.wasm's `has_columns`, the narrowest at least 0.6 of
  the widest): out of order 339 → 238.
- **Two columns under a caption across the page, read across** (2612.03851 p. 6): the converter's gutters came from its running
  lines clustered by extent, and the caption joined them all into one column — an overfull formula line of the left column, 1 pt from
  the right one, then bridged the gutter. The reading order's gutters (`orderGutters`) come from the lines no wider than 0.6 of the
  text, grouped by where they start, a column ending where most of its lines end (80th percentile) and only between the columns' tops
  and feet. And a display group three rows tall and more stood in the reading order on the one row of the sentence line beside one of
  its pieces — the rest of its column looked empty and the page was cut across there: it stands where its lines are. Out of order
  83 → 12 (59 before the round, when a larger picture swallowed those lines).
- **A fraction set in a sentence right under a display** (2612.03523 p. 8, "we obtain u_ε(x₀) ≤ 1/(cos a(1+ε)). Hence, …"): its
  numerator and denominator are at script size and neither counted as maths, so the sentence was cut in three (the numerator before
  it, the denominator after it); with the operator names counted as no words, the denominator became a display line and joined the
  display 6 pt above, whose picture took "Hence, for sufficiently small"; held to the text's size, the bar was taken for a footnote's
  rule. Now a fraction's pieces at script size count where the fraction is set in a sentence's line — one display between the
  sentence's halves —, and a piece or group set in a sentence's line is never joined across a gap to one that is not. The halves'
  tops stood 0.5 pt apart and the formula was read before "we obtain": textcore.wasm's XY-cut reads a block in rows (tops within
  0.3 of the row's height), each left to right (`put_rows`). The NLS paper's p. 18 showed the pairing guard was needed: its numerator
  π, a candidate now, joined the display above (4 sentence words in its picture).
- **"Re" is the Reynolds number** (2611.41624 p. 9): with Re in the operator names, "Re = 1 [35]." — a paragraph's last line — was a
  maths line and drawn as a display with its citation (one citation fewer). Re and Im are out of the list, and a line that cites is
  a sentence's.
- **The check:** an italic 𝑆 under \widehat is described by "Ŝ" — the description writes it composed, the check now compares the two
  decomposed (2612.01032 showed 46 "not described" once the hat stood on its letter, where the description had read "︀̂S"); a
  variation selector is nothing to describe.
- **Measured against the pushed state** (ce9f5f7's runs, `$S/*-j.json`; this round's `$S/*-o.json`): the web corpus (152 papers) —
  words lost 226 → 189, sentence words in pictures 2,203 → 1,415, maths pairs out of place 225 → 163, glyphs not described
  498 → 294, characters a reader may lack 1,770 → 1,603, maths glyphs as text 180 → 132, out of order 7,345 → 5,160, citations
  linked 8,764 → 8,846, notes 366 → 367. The owner's papers: nothing worse in pictures (out of order 2,562 → 2,000, maths as text
  81 → 10, misplaced 23 → 11) or in text (the maths paper's +10 maths glyphs as text are its new page's). **Worse in one number
  or more on 21 web papers** — to fix next, each held by a test (the regression rule): 2611.38328 (maths as text 16 → 21),
  2611.41441 (lost 0 → 1), 2611.41829 (out of order 2 → 13), 2612.01107 (in pictures 14 → 15), 2612.01509 (out of order 87 →
  155), 2612.01673 (misplaced 0 → 3, not described 0 → 5), 2612.01848 (not described 0 → 1, out of order 28 → 29), 2612.01876
  (in pictures 42 → 48, maths as text 14 → 15), 2612.01941 (in pictures 23 → 30), 2612.02035 (out of order 49 → 55), 2612.02170
  (citations 57 → 52), 2612.02246 (in pictures 0 → 3), 2612.02349 (maths as text 0 → 5), 2612.02647 (in pictures 15 → 30),
  2612.02774 (in pictures 5 → 6, maths as text 0 → 1), 2612.02782 (in pictures 4 → 5), 2612.02820 (in pictures 1 → 9),
  2612.02838 (in pictures 2 → 3, not described 5 → 6), 2612.03529 (in pictures 35 → 40), 2612.03531 (misplaced 2 → 3, not
  described 0 → 1), 2612.03644 (out of order 5 → 6).

## PDF → EPUB: citations of every kind linked; what the corpus showed next (3 Dec 2026, later; to-do #42i, #42g)
The corpus run of the code of 686b884 (152 PDFs, 3,563 pages, 1.56 million words): 208 words lost, 2,198 sentence words in formula
pictures, 6,625 words out of the PDF's order, and 7,445 of the PDF's 11,556 cite links matched by a linked citation. Found and fixed:
- **Author–year citations were never linked** (#42i): only "[n]" was. Bibliographies are found from their heading; "n." labels,
  alphabetic labels and author–year entries read; citations by name and year linked (`src/lib/authoryear.ts`). The citations paper
  of our own: 37 of 37 linked with and without hyperref's links (the converter's markers, C0 controls before a paragraph's first
  word, hid the first citation of a paragraph with links: they read as part of the name — treated as spaces now).
- **ACL's entries give the first names first** ("Orevaoghene Ahia, Sachin Kumar, … 2023."): "Ahia et al." found no entry — 4 of
  136 links in 2612.03368. The first author's last words are keys too (`firsts`): 25 of 136.
- **abbrvnat's entries start with initials** ("A. Abaskohi, A. Dabiriaghdam, … 2026.") and the title's line that runs on —
  "Linguistics (ACL Findings), 2024." — read like an entry's start: the indented lines were taken for the entries' first lines,
  every entry cut in two (2612.03359, 0 of 163 links). An entry may start with initials; the flush lines are the starts unless the
  indented ones read clearly more like one: 55 of 163.
- **Alphabetic labels** ("[AS23]", amsalpha — 10 of the 145 papers): no list found, entries run together ("… (2025). [AM26] R.
  Arora …"), nothing linked (2612.03529, 0 of 48). Read and linked label by label: 27 entries, 50 citations.
- **ACM's labels in a column of their own** (2612.04070, p. 20): "[", "1", "]" — three spans, given by MuPDF after the entries'
  text; each label closed a line of its own, the XY-cut found a gutter between labels and entries, the list was read as all its
  entries, then all its labels, and no citation was linked. The label is taken onto its entry's line: 27 citations linked.
- **A keywords line across the gutter** (2612.04070, p. 1 and 22): set right above the right-hand column's first line, 0.4 pt from
  it — no gutter, no gap; the columns were read across. The XY-cut cuts such a line off where the rest splits into real columns:
  out of order 1,686 → 631 on the paper.
- **"point-" + "of-interest" joined into "pointof-interest"**: a compound that goes on with another hyphen keeps its hyphen.
- **A thesis's display row with its number read as a paragraph** (p. 145, text setting): since its lines are judged by their text
  bands, the rows of (6.64), set in the text's own italic (mathptmx), stood close enough to be a paragraph; a line with an equation's
  number on its row is a display's. And its running head "6.2. CODE STRUCTURE" in italic capitals became a heading: italic capitals
  are no title.
- **Seen, not a fault of the conversion:** 894 words "out of order" on the Federal Register and 537 on 2612.04070's p. 20 — the PDFs
  draw their columns (and the labels) in another order than they are read; the measure assumes TeX's order and is a signal only.
  Arabic (2612.03484) and Devanagari (2612.03368) text is kept as text — outside WGL4, counted "unsafe"; Kindles carry fonts for both.

## PDF → EPUB: a broad arXiv corpus — two-column pages, IEEE's titles (3 Dec 2026, later; to-do #42g)
The owner asked for multi-column papers from arXiv and then "all sorts of papers"; 145 recent papers of 33 categories went into the
regression set (`$S/web`, not committed), and the check got a measure of reading order (`outOfOrder`). Found and fixed:
- **IEEE two-column pages read across** (arXiv 2612.03851, p. 3): the display grouping joins pieces on one row up to 1.5 em apart;
  IEEE's gutter is 12 pt (1.2 em), and a matrix in a sentence of the left column joined maths of the right column — the display
  filled the page's width, the XY-cut found no gutter, the lines of the two columns came in turn. Pieces are never joined across a
  gutter found from the running lines (`columnGutters`). Out of order on the page 94 → 0.
- **Paragraph lines dense with maths drawn as displays** (the same page): two such lines with an inline matrix between them were one
  display and the sentence's line under them whitened in its picture. A justified line of its column with two sentence words is no
  display's piece (`textColumns`, `paraLine`).
- **A caption across both columns with lines 30 pt tall** (p. 5): its maths glyphs' boxes reach far below the line; the gap between
  the caption and the columns was hidden and the columns read across. Lines are laid out by their text band (`bandOf`). Out of order
  on the paper 275 → 59.
- **A sentence with a big ∑ and its limits drawn as a display** (p. 13): its box reached into the lines above and below, which then
  stood neither above nor below it for the paragraph test; judged by bands now.
- **IEEE's section titles in small capitals** ("II. P RELIMINARIES" — a P and the rest a size smaller): no size or weight said
  heading, the title ran into its first paragraph, and the last reference took in "VIII. PROOFS" with the appendix after it. Small
  capitals of the text's size, centred or after a number, are a heading; an italic numbered title over an upright paragraph ("A. Proof
  of Proposition 1") too; a numbered title under another is a heading of its own. 2612.00510: lost 27 → 0.
- **IEEE's bold abstract cut into headings**: its lines that began with a capital were short bold lines without a full stop. A line of
  a bold paragraph (justified, with a bold line of the same size under it, or under a justified one) is no heading.
- **The check** split IEEE's small capitals into "p" and "reliminaries" (a size jump): a size jump on one baseline in one font between
  capitals is no word's end now.

## PDF → EPUB: footnotes linked both ways (3 Dec 2026, later; to-do #42h)
The owner: "I want, citations , footnotes, everything!!!" The papers' footnotes were in the book as plain paragraphs — when their rule
was found at all — and nothing tied a mark to its note. Now each note is a `p.fnote` with its id, the mark a noteref and the note's
label a link back (CLAUDE.md §3, "Footnotes linked both ways"). On the way:
- **Most footnote rules were missed.** REVTeX sets its notes 18.7 pt under the rule (the limit was 18); a thesis indents the mark
  14 pt (the limit was 12). A rule is now also a footnote's when the line under it begins with a note's label, a little further down
  or indented — and, by the old geometry, only when the line under it is smaller than the text: a rule over the Federal Register's
  "SUMMARY:" had made its paragraphs footnotes.
- **The thesis's rules were taken for underlines** twice over: the raised note number's box reaches up to the rule (0.8 pt), and
  with its tall CMSY boxes the line over the rule reached down to it. A rule is "in a line" only from 0.6 em above its baseline to
  0.3 em under it. And a rule that only touches a display above it (p. 96) is no fraction's bar (one inside it is).
- **"(MCAS)⁸" was drawn as a formula on a line of its own** (the Federal Register): a raised mark after ")" was taken for an
  exponent of a bracket. After a bracket of words or a citation ("(GPI)¹", "[23]¹") it is a note's mark and text; TeX's "(a + b)²"
  sets its ")" alone after maths glyphs and stays a formula.
- **Choosing the mark:** WGC's title block uses the same numbers for affiliations ("Herderschee¹"), so the mark is the last one before
  its note; an exponent may come between ("10⁴" after the mark of note 4 — the notes paper's first run linked the picture of 10⁴): never
  after a digit, in the text or in a picture's description; a mark after a lone italic letter ("resonances i⁹") or inside a formula's
  picture ("σ_gg²", "η_{s,j}⁹" — TeX gives no sign of which it is) only when nothing better is there — the picture is then the link.
  Formula pictures carry `src` before `class`: the first pattern never matched a pictured mark (arvix1's "Feri∗").
- **A note broken into the next column** (the Federal Register's note 12; LaTeX with \interfootnotelinepenalty=0) was a note of its
  own without a label: joined to the page's last note. A number at a note line's start is a label only in a block of notes where none
  is raised ("10 seconds." became a note).
- **"com-" at a column's foot and "pletes" at the next column's top stayed apart** (an old bug the notes paper showed): the join looked
  at the part's last item, its notes. It looks at the last line before the rule — and the integrity check, which paired a line-end
  fragment only with MuPDF's next line (the first note), now also tries the next column's first word.
- **The Audiobook left out a whole column** after a page's first footnote rule with "Read the footnotes" off (arvix1 p. 1, WGC p. 2):
  it took everything after the rule for notes. It now leaves out exactly the `p.fnote` paragraphs (or reads them after the page).
**Measured:** arvix1 8 notes, WGC 17, the Federal Register 15, the thesis 63 on 53 pages — every one linked, each mark looked at; no
note on NLS, the lattice, Thirring and Z2 papers, nor on the maths papers but the Times paper's one; the regression set in both
settings: nothing worse (new baselines `$S/pic17.json`, `$S/text17.json`). The notes paper (`scripts/notes-paper.tex`) holds the
cases; the tall-box Times paper's note was seen missed with the old underline test and found with the new one. Suites: unit pdf2epub
348 (with ARVIX), epub-corpus, audiobook 61, kindlepdf; e2e epub 70, audiobook 55, kindlepdf 36 — and epubcheck on every EPUB.

## PDF → EPUB: accents over the thesis's italic letters, its cedilla, and the check's pairs across two lines (3 Dec 2026, later; to-do #42n)
What the last round left open in the text setting (the thesis, set with mathptmx: the maths letters in the text's own italic),
each case set on the Times test paper (`scripts/maths-times.tex`, a new paragraph before its appendix) and checked to fail first:
- **An accent over a narrow italic letter** ($\tilde f$, $\bar f_{0,i}$): TeX moves an accent over an italic letter to the right
  by the letter's slant, and over mathptmx's f its middle stood past the letter — the letter under the accent was not found, and
  the text setting wrote "f" and a combining tilde, U+0303, which a reader's font may not place (10 such characters on the
  thesis). The letter under an accent is now the one under its middle, else the one it overlaps most (by a third of the narrower
  of the two at least). And a letter alone of an italic or a maths font under an accent that makes no letter of WGL4 is a symbol
  (`acc`): in picture mode the f̃ is a formula — a picture on its own line, as every formula — where nothing of a maths font had
  said so; in the text setting it is drawn with its letter.
- **Stacked accents** (a hat over a bar, ˆ¯π): described hat over bar in the picture's alt — "π̄̂", not "ˆπ̄".
- **A cedilla TeX's \accent sets before its letter** (the thesis's references: "Victor E. Ambruş"): MuPDF gives "u", "¸", "s" —
  the cedilla was written after the u: "Ambru̧s", and the word was lost to the check. A cedilla or an ogonek now goes onto the
  letter its middle is nearer, as a combining mark already did (LaTeX's \c of OT1 sets the letter first, and was right).
- **The check's maths pairs across two lines** (found by the Times paper with the thesis's tall font boxes, then on the set): two
  glyphs "touched" when their MuPDF boxes met, and with fonts whose boxes reach an em above their letters (the thesis's FontBBox
  as Ascent and Descent; STIX's 18-pt boxes for 12-pt letters on the lattice paper's plots) the "(" of a line touched a
  subscript's comma in the line above, a plot's tick label "1.0" its axis label "b⊥ [fm]". A pair now stands within 0.8 em of
  each other's baselines — a raised mark is set less than 0.7 em above its glyph. **Except a glyph hung from its origin:** TeX's
  radical sign has its origin at the top of the sign, 0.84 em above the line it stands on — the first try of the rule dropped
  the pair "/√" of "rad/√Hz" and the unit suite caught it (the "1" of a citation "[1]" in the line above was then left with no
  excuse); radicals and the extension fonts' glyphs are exempt. Every pair the rule removes was looked at on the thesis in
  picture mode (8: ∥ / {/ − / ⟨ of a line with a letter of the next, a plot legend's "=" with the line under it) and on the
  lattice paper (6: tick labels with the axis label): all across two lines.
- **The link checker's timing** (found by the deploy of the last round, which it stopped): a message of 20,500 characters
  scanned in 1,662 ms against a limit of 1,500 on GitHub's runner, where every unit suite runs at once on a few cores (about
  640 ms alone) — the scan is now timed as the best of three runs.
**Measured** (the regression set against the last round's numbers, `$S/pic15.json` / `$S/text15.json`): picture mode — nothing
worse; the thesis: words lost 43 → 40 (Ambruş), maths pairs out of place 31 → 23 (the 8 across lines), characters a reader's
font may lack 8 → 1 (the one left: the polytonic Greek of "ἄτομος", text of the sentence); the lattice paper's pairs 6 → 0 (the
plot's labels); NLS's one unsafe character 1 → 0. Formulas as text — the thesis: lost 64 → 60, pairs 396 → 350, unsafe 10 → 1;
WGC pairs 26 → 19 and "r̂(u, ϑ̂" no longer one picture with an unbalanced bracket in its description (r̂ and ϑ̂ pictures, "(u,"
text); Thirring 10 → 8; the maths and Times papers' "maths as text" up by their new test pages (the baselines were saved before
the fixtures grew from 3 to 5 pages and 182 to 201 words). Suites: unit pdf2epub 311 (with ARVIX), epub-corpus, audiobook,
kindlepdf, links; e2e epub 70, audiobook 55, kindlepdf 36.

## PDF → EPUB: no line of a sentence in a display's picture; "≠" kept in the text (3 Dec 2026, later; to-do #42m)
The owner asked: "I hope you're only changing inline expressions to images and not regular reflow words?" — yes; but the check
had found 46 lines of sentences drawn into *display* pictures (the NLS paper 38 words, the Thirring paper 4, the thesis 2 + 2 the
check counted wrongly). Each case was set on two new pages of the maths test paper (`scripts/maths-paper.tex`, pp. 4 – 5) and
checked to fail before its fix:
- **A fraction or a matrix TeX set taller than a line inside a sentence** ("it blows up at t = ±π/(4|α²−β²|) if α ≠ β", NLS p. 18;
  "where H_D = (m ∂ₓ; −∂ₓ −m) and I is …", Thirring p. 4): the lines beside it were joined to it, sentence and all. Now a line of a
  sentence beside a display (`besideOf`: a line touching its column's edge with words of three letters, the two side by side) is
  never absorbed; a short tail after the fraction ("if α ≠ β" — a word, not an operator's name, on its baseline) stays the
  sentence's; loose stacking is judged only after the tight links, per group (a matrix's bracket piece let the display above take
  the matrix). **The formula's part in the sentence's line goes with it** (`Line.split`: the line cut where its last formula
  begins, or its first one ends — read in both settings, text mode on a copy of its spans): "t = ±" and "H_D =" are in their
  pictures, the line keeps its words. The display is read between the sentence's halves (`row`: the sentence's line's height).
- **Words TeX set inside a display** ("+ (sextic term).", NLS p. 36) are the display's — and the check now knows it (the operand
  rule: up to three words right after an operator or a relation are a formula's).
- **A list's rows** ("(iv) (p_{2,1,1,1}, …) = (−1, −1, 1, 1, …)" over "and all the other parameters are zero.", NLS p. 29): an item
  (its label first: "(iii)", "(b)", "2.") whose next line starts under its text is a paragraph's line, not a display.
- **"One has" right over a display that rises towards it** (NLS p. 33): a sentence's line is never a display's.
- **A paragraph's line that is mostly maths under a display** (a thesis, p. 151): its words are the sentence's.
- **"≠" written "=" in the text setting** (found on the way: every "≠" of every paper in that setting — "min(η₁, η₂) = 0" on the
  maths paper, 53 on the NLS paper): TeX's \neq is CMSY's slash, U+0338, a glyph of **no width** set where the pen stands before the
  relation's room, its ink over the "=". It is outside WGL4, so it was made a picture — of nothing (its box has no width) — and the
  text said "=". Now a mark is judged with the glyph it stands on: the slash with the relation after it (`NEGATED`) — together "≠",
  which every reader's font has; a slash that makes no such sign (≢, ∉) is drawn with its relation. In picture mode the formula's
  left side is set against the slash: it is "wide" and a relation's edge for the expression marks — "Suppose that Λ ≠ 0." drew
  "≠ 0." and wrote Λ. And a Greek letter alone is taken at a relation's room as a number is (TeX sets capital Greek in the text
  font: "Let Λ ∈ ℝ¹² with" wrote Λ). Stacked accents (a hat over a bar, ˆ¯π of the thesis set with mathptmx) are each their
  combining mark: drawn with the letter, not "ˆπ̄".
- **The check sees a negation lost** (`symbolCheck`): a slash is a combining mark, which the maths pairs leave out and a word's
  skeleton takes off — "α ≠ β" written "α = β" was seen by nothing. Every slash and negated sign outside the pictures must be
  one in the text; the slash's place is its ink, over the relation, not its box of no width (`slashInk`). A unit check writes
  "≠" as "=" in a converted book and the check names it.
**Measured** (the regression set, against the code before under the new check — `$S/pic10n.json`, `$S/text10n.json`): picture
mode (the default) — sentence words in display pictures NLS 38 → 0, the thesis 2 → 0, Thirring 4 → 0; maths pairs out of place NLS
5 → 0, the thesis 34 → 31 (lost negations); nothing worse. Formulas as text — the same 0s; maths pairs out of place NLS 54 → 1,
Thirring 13 → 10, the thesis 399 → 396, the maths paper 1 → 0; glyphs not described NLS 0 → 0 (a⃗ ≠ 0 drew a sliver of the slash
on the way: the slash is placed by its ink now); the maths glyphs written as text are up (NLS +276, the thesis and Thirring +9
each) — the lines that were wrongly drawn as display pictures are text, and that setting writes formulas as text. The 18 new unit
checks of pp. 4 – 5 fail on the code before and pass now. Still open in the text setting (the thesis, mathptmx): an accent over a
letter of the text's italic — f̃, f̄ — written with its combining mark (10 characters a reader's font may lack).

## PDF → EPUB: picture mode three times faster (3 Dec 2026, later; to-do #42l)
Every formula a picture made the owner's papers slow to convert: the Thirring paper 54 s against 9 s with formulas as text (Node,
one process). Profiled:
- **Why:** MuPDF's draw device draws every glyph of a page's text for each drawing, however small — a corner of 10 × 10 pt costs
  what a third of the page does (26 ms on the Thirring paper) — and at 170 px to the em a page's glyphs do not fit MuPDF's glyph
  cache, so each formula drawn on its own drew the whole page again: 30 of the 54 s. mupdf.js runs a display list without a
  scissor, and pdfTeX writes a page's text as one text object — nothing for MuPDF to leave out.
- **Bands:** a formula and the next ones in reading order (the page's lines ahead), at most 12 megapixels, are drawn once at the
  formulas' scale, and each formula is read where it stands in its band. The band's pixel grid is the page's at that scale, so the
  pixels are the ones the formula's own drawing had: every picture of the regression set hashed in both settings came out the same
  byte for byte (10,872 pictures; measured before the scale below was shared). A first try that took in the lines ahead whatever
  they held drew bands for single formulas and was slower; a band is now drawn only where it holds two formulas and more.
- **One scale per text size:** lines of one size are measured a little differently line by line (9.96 and 10.06 pt on the Thirring
  paper, 8.88 – 9.06 pt on another), and each had its own scale — no band was shared by two lines. A page's formulas at the page's
  text size within 6 % share its scale (another size to a quarter of a point); the pictures' resolution moves by under 1 %.
- **The picture's pixel work in WebAssembly** (the compute rule): the ink's 8-connected components and the picture of those kept
  with their 2-px soft edge are `p_fpic_label` and `p_fpic_out` of imgproc.wasm (`wasm/imgproc/fpic.c`) — held in the unit suite to
  the JavaScript they replaced (random drawings, every box in scan order and every pixel the same). Read straight from the band in
  MuPDF's memory: no copy of a band, no buffers a formula (8 s of garbage collection in the profile before).
- **Measured:** the Thirring paper in one Node process 53.7 → 16.2 s with every formula a picture (8.6 → 7.9 s with text where
  exact). In the regression run (four PDFs at a time, the check included): Thirring 67.7 → 25.7 s, NLS 52.1 → 28.1, Z2 32.6 →
  19.9, lattice 32.9 → 25.5, the thesis 75.4 → 58.7, arvix1 18.7 → 13.9, WGC 17.4 → 15.9; text where exact as before, within the
  run's noise.
- **The set** (both settings, against `pic9.json` / `text9.json` → `pic10.json` / `text10.json`): every number of every PDF the
  same in both settings — nothing worse, nothing better (the pictures' resolution moved by under 1 %, the check's boundaries
  did not). Unit suites pdf2epub 293, epub-corpus, imgproc 108, kindlepdf, audiobook, pdfcompare, pdftables, bookflat; e2e epub
  70, audiobook 55, kindlepdf 36.

## PDF → EPUB: the edges of the owner's papers, and two test papers that hold them (3 Dec 2026, later; to-do #42k)
Each fix measured on the whole regression set in both settings against the committed converter under one check (the owner's
rule); each of them now held by a committed test paper too — `scripts/maths-paper.tex` (Computer Modern) has new cases on its last
page, and **`scripts/maths-times.tex`** is new: set as the thesis is (mathptmx — the maths letters in the text's italic, Greek from
Symbol, relations from CMSY), and tested also with the thesis's fonts (NimbusRomNo9L, CMR10, CMSY10, CMMI10 giving their FontBBox as
Ascent and Descent — CMSY10's descent −960: every relation's box nearly an em under its line). Every case was checked to fail with
its fix taken out, where the papers allow it (below).
- **The Thirring paper's (A11), two fractions side by side**: MuPDF gives "] = (" one span on three baselines (the first denominator's
  bracket, the relation on the axis, the second numerator's bracket); the first denominator's line took in the second numerator and
  the display split. A span is cut where its visible characters' baseline jumps (lines that run across only). Test: the maths paper
  p. 3 with the full formula — 11 sentence words and 2 glyphs not described with the cut taken out. **And its number**, which TeX set
  under the display because the formula is wider than its column, was no equation number: a number flush at the column's edge under
  an over-wide display is its display's (the Thirring paper and the test paper's (A2)).
- **A page of plots set as a table of numbers in a smaller face** (the maths paper's figure): the page's text size was the numbers'
  (8 pt), and every 10-pt line of the page a heading — "Posing (ϕ1, ϕ2) = (eˣ, 0) we find … decays." came out as `<h3>`. The size is
  measured again on the text left once the tables without rules are known.
- **"d+1dimensional"** (the Z2 paper's title): the word set against the formula is the sentence's (a unit set against a formula has
  at most six letters). The check cut "1dimensional" only where a face changes — TeX sets these digits in the text's own face: it
  cuts where a number meets a word too.
- **A table note's label "ᵃNext point"** (the Thirring paper): one raised glyph of a maths face at a line's start, set against the
  note's first word, is the note's label — text, not a formula with "Next" in it. The check counted the word after it as the
  formula's (glued) and could not see "Next" drawn into a picture: a raised glyph at a line's start no longer glues the word after it.
- **The comma of p_{T,J} over the formula of the line under it** (the lattice paper): a lowered mark of the line above is that line's
  ink. Test: the maths paper's last lines in small type at the lattice paper's spacing — with both this rule and the thesis's "reach"
  rule taken out the comma is drawn into "0.01 < y < 0.20" (the check sees T and J of the line above in that picture).
- **"∆⁻ = ddd"** (the thesis): mathptmx writes maths letters in the text's own italic — "uuu" and "ddd" were left out of their
  formulas' pictures. Letters in an italic face right after a relation (within 0.45 em) are its right-hand side; the check takes them
  as the formula's too.
- **"p^µ = (m_T cosh y, …, m_T sinh y)"** (the Times paper): after a raised or lowered mark TeX adds its script space, so "sinh"
  stood 0.25 em after m_T — beyond the 0.21 em a function's name may stand from a formula; "sinh y)" was left as text. 0.27 em after
  a mark (a span smaller than the line). The formula's description was "m_Tcoshy": a space round a function's name and after a comma.
- **The check's tall boxes**: with the thesis's fonts a glyph of CMSY10 has a box nearly an em under its line — its ≈ "lay" outside
  the picture it was drawn in (maths written as text, 3 on the Times paper's copy, a share of the thesis's). Glyphs are judged where
  their ink can be: from an em above the baseline to a third of one below.
- **Not reproducible here, so held by the regression set only:** the hanging ∮ of esint (the WGC paper — esint is not in this
  machine's TeX; Computer Modern's ∮ does not hang); the thesis's fraction pairing and size choice (pp. 71, 86, 145, 167 — the test
  paper's fractions read right without the fixes, the thesis's do not: measured on the whole thesis with each fix taken out, 1 – 3
  findings each); the CMSY band of a line (p. 253 — 3 sentence words and 1 glyph without it on the thesis, none on the test paper).

## PDF → EPUB: every inline expression a picture on its own line (3 Dec 2026; to-do #42k)
The owner made it the default ("Just make each inline expression an image and put it on the next line in it's exact form"); what
stays to get right is each expression's edges (CLAUDE.md §3 PDF → EPUB, "As built for the pictures"). Measured on the whole set in
both settings against the committed converter under the same check. Found on the way:
- **Paragraph lines became displays** when their formulas turned into pictures (a line of pictures reads as maths): the page is laid
  out from the lines as text, and the pictures are put in afterwards.
- **"m = g =" lost "= 1", "0 < ω" lost "0", "(cos θ" split** — TeX takes digits, = ( ) and function names from the text font, and a
  justified line stretches the room round a relation (0.6 em): the edges are grown from the maths glyphs a piece at a time, as TeX
  writes a formula, with a formula TeX broke at a line's end carried to the next line. **"D_T ≃" was two pictures** (the room
  stretched to 0.68 em; pieces of one expression joined only within 0.6 em) — within an em now.
- **The big radical's √ fell out of the description**: "3.03λL/π" for 3.03√(λL/π) — the extension font's radical has no Unicode
  meaning and its bar was read as a fraction's. A sign right before the bar with nothing over it is a radical.
- **Words of the sentence pulled into a formula** (the NLS paper, 90 of them): TeX's vector arrow (a⃗) is a glyph of no width that
  MuPDF places where the pen was, before the room after the word in front — "some", "choice", "vector", "that" looked set against
  the formula. A span is measured by its glyphs that have a width, and a glyph of no width glues no word. Also **"P₊ (resp."**: the
  + of a lowered mark is a label, not an operator the formula goes on after; and **a function's name is the formula's only at TeX's
  thin space** (0.167 em; a line's room between words is 0.222 em and more) — "rank A" is \operatorname{rank} A, "the log x" is not.
- **TeX's \text inside a formula split it in two**: "ε⁴(quartic terms)(u₀) + ε⁶(sextic" | "terms)(u₀)" — a bracket group set between
  pieces of the formula goes with it now.
- **A formula's picture cut its own subscript** (in both settings): the copy of the maths paper with Latin Modern's FontBBox as its
  letters' height — the caption's letters below, with boxes 10 pt tall, reached over the Q of J_Q̃ and whitened it. A line below is
  judged by where its letters' ink can be. **That band then let the ² of x² of the line below into the picture above** (the NLS paper
  p. 24, found by the text-mode run): raised and lowered marks keep the height MuPDF gives them. The maths paper's last page has the
  case now; the check found the ² split from its x.
- **A display of the left column took the right column's equation numbers** ((A9), (A12) of the Z2 paper p. 14) and its picture ran
  across the page over a line of text: a display's number is the one in its own column. **A line without a word with two maths
  glyphs and more is a display's** (the Thirring paper's (10): "(κ + 1)β² … (κ + 1)(m + |ω|)(1 − y²)" ran into its paragraph).
- **The check's own mistakes**: its list of maths fonts was narrower than the converter's (STIX, newtx's: "2γδt" a sentence word);
  a formula's subscript in the text font (newtx's \mathrm{elem}) and a unit (GeV, µrad) were counted as a sentence's words; the
  underscore of a web address in the Symbol font ("ntsc_aviation") as maths written as text; Gamma(N, 1)'s name as a sentence word;
  TeX's √ by its box, which stands a third of an em above its ink (it "lay" in the formula of the line above); a glyph of another line
  was looked for only in the first picture it lay in. Under the broader list the committed converter's lattice numbers rose too
  (pairs 1 → 7: STIX labels of a plot) — comparisons are made under one check (`$S/head8.json`).

## PDF → EPUB: the owner's six new papers, one regression set (3 Dec 2026; to-do #42)
The owner sent six more PDFs with the EPUBs the live site made of them (lattice QCD 33 pages, magnetic WGC 16, Thirring model 21,
NLS systems 57, a Portuguese PhD thesis 262, Z2 gauge theory 29) and set a rule: every fix is measured on all of them, and nothing
may get worse (CLAUDE.md §3 PDF → EPUB, "The owner's regression rule"; `scripts/epub-corpus.mjs`). Found so far:
- **The thesis stopped the conversion** — "table index is out of bounds", and page by page "Unexpected mesh type 9808383" at every
  page from 70 on, inside MuPDF's own text extraction. **A use-after-free in mupdf.js 1.28.6:** a JavaScript device's `fillShade`
  is handed a `Shade` wrapper made without a reference of its own (its `Path`, `Text`, `Image` and `ColorSpace` wrappers take one),
  and the wrapper is registered with a finalizer that drops one when the collector takes it — the shading was freed while the
  document's store still held it, and the next page that drew it read freed memory. Our device's `fillShade` only counted; it is
  gone, so mupdf.js never makes the wrapper. The thesis converts in 33 s now. A unit check spies on mupdf.js's finalizer
  registrations while a page with a shading is read (5 wrappers before the fix, 0 after); a collection loop alone did not fail
  reliably. (Worth reporting to Artifex: `fill_shade` in mupdf.js should `_wasm_keep_shade`.)
- **Words broken at a line's end lost their hyphen or kept a wrong one** — "TMD-" / "PDFs" was joined to "TMDPDFs" (the lattice
  paper writes TMD-PDFs inside lines), "re-" / "gion" at a part's end and "ap-" / "proach" over a page stayed apart. The document's own
  vocabulary decides now (CLAUDE.md, "Words broken at a line's end").
- **The Z2 paper's maths was Hangul** — 1,138 characters of its text outside WGL4: 퐾/Γ for 𝐾/Γ, 휎푥ℓ for 𝜎ˣℓ. MuPDF 1.28.6 cuts
  every ToUnicode target beyond U+FFFF to its low 16 bits (U+1D43E → U+D43E), in simple and CID fonts, from a range, an array or a
  single code — newtxmath maps its letters to the mathematical italic alphabet. poppler reads them right. The fonts' maps are read
  and what MuPDF cut is put back (src/lib/pdfunicode.ts; the check has a reader of its own), and mathematical italic and bold
  letters become plain letters in <i> / <b>. The Z2 paper: 1,138 → 0 characters outside WGL4; every paper with MSBM10 (𝔼 drawn
  as a picture described "피") now says 𝔼. (Worth reporting to Artifex as well.)
- **The check's own mistakes**, found on the new papers: a word with a zero-width mark at its end read on into the next word
  ("anda", "thata": the words are now cut at a visible gap), a joined pair took a word of the line ("spacetime") before its own pair
  was tried (pairs of hyphen halves are matched last), and a capital after a hyphen was lowered before its test ("TMD-PDFs").
- **Captions drawn as display pictures on pages of plots** (the lattice paper: 288 caption words; Thirring, NLS, WGC some) — a page
  whose plot labels, set in another face (sans serif), outnumber its words took that face for its text, and the captions, in the
  paper's text face, for maths. The document's text face is text on every page now (CLAUDE.md, "The document's text face on every
  page"). **The check did not see it**: it counted a word as a sentence's only in the page's own text font. It counts any text face
  at the document's text size or a little smaller now — and with that the maths test paper's page of plots failed on the old
  reading (38 words), as it should.
- **TeX's wide tildes made a caption's line 10 pt and drew the next line's "subscripts" into a formula** (the WGC paper p. 8: a 9-pt
  caption, |J_{Q̃}⟩ with LMMathExtension10's tilde at 10 pt over a 6-pt subscript). Such a glyph has no meaning (U+FFFD) and MuPDF
  boxes it below its baseline, where its ink is not; three on one baseline won the line's vote for its size and baseline, and the
  formula's picture was framed down to their boxes — into the next line, whose letters (Latin Modern with its FontBBox as Ascent:
  boxes 10 pt tall) reached up over them. They vote no more, join the line of the letter they stand over, and a formula's picture
  keeps no lower line's ink (CLAUDE.md, "Glyphs without a meaning"). Making them so: a mark that takes its letter took "det" of
  "(det D_f)^*" across a hairline (the thesis p. 57) — only across a real overlap now.
- **A test for each:** the maths test paper got a page of plots with a caption in small type and 10-pt tildes (CM), and a paragraph
  in small type set in Latin Modern with the WGC paper's tildes; the unit suite also reads a copy whose Latin Modern fonts give their
  FontBBox as Ascent (`lmodern` installed for pdflatex). Six checks fail on the old reading, all pass now. The whole set against the
  old reading under the new check: nothing worse; lattice 288 → 0 sentence words in pictures, the thesis 69 → 33 and 102 → 7 glyphs
  not described, WGC 6 → 0 and 14 → 0, NLS 55 → 43, Z2 17 → 16 and 6 → 0.
- **Nothing left out** (the owner's rule of 3 Dec 2026): what the converter dropped was measured by making the check count a
  running head's words as lost unless the book has them — the two-column paper lost 12 words, the Federal Register 63, arvix1 1.
  Kept now (CLAUDE.md, "Nothing left out"). Found on the way: **tall brackets of TeX's extension font are "sideways text"** by
  their boxes — written out as margin notes they were placeholders (NLS 40 characters outside WGL4); only sideways lines of text
  are notes now. **Drawings smaller than 36 × 36 pt are found by nothing** (the ink finder's least area): a small logo of a running
  foot was never kept, on any page — noted under "To build".
- **A long PDF held the page for a second** (the browser suite's 300 pages: 754 ms, the limit 1 s; earlier rounds 0.25 s): the
  document's vocabulary (words broken at a line's end, 71d49a5) read the whole text in one go before the pages were made. It
  breathes between pages now, and so do the pages read again with the document's text face: 268 ms.

## PDF → EPUB: glyphs a reader's font may lack, glyphs written twice (3 Dec 2026; to-do #42)
MuPDF's own fonts drew the owner's arvix1 EPUB with blanks where the PDF has ⟶ and the arrow of x⃗ — a Kindle's fonts may do the
same. Maths glyphs outside WGL4 are now pictures in the line (CLAUDE.md §3 PDF → EPUB, "What every e-reader's fonts carry").
Making them so, and a new check (every glyph inside a formula's picture is one its description names), found:
- **A glyph drawn in a picture and written as text — shown twice.** A formula's picture kept every dark component that reached into
  its box padded by 0.6 pt; the "(" before x⃗ ⟶ −x⃗ reached 0.14 pt in. In arvix1 also "i" of "Feri∗" (the name "Feri" written, its
  "i∗" drawn), a "[" before ϵ and a "," inside √(a²_c + a²_s). Ink inside the box of a glyph the line writes as text is now that
  glyph's. The old checks counted words, and none of these is a word.
- **An accent TeX set at the end of the words before its letter** ("and ˜" in the text font, then F in the maths font) was moved onto
  its letter as F + U+0303, which a reader's font may not place: the accent gets a span of its own and the accent rule draws it with
  its letter.
- **The number of a display that fills the line** ((A1) of arvix1, set by TeX on the row under the formula) was a paragraph of its
  own, and the tops of its brackets — above the box MuPDF gives them — stood at the foot of the formula's picture. It is the
  display's number now, and a display's picture whitens any glyph of a line written as text (whole, with its soft edge).
- **"gauge,∇⃗·A⃗" lost its space**: TeX gives the arrow of ∇⃗ first, a glyph of no width right after the comma, so the formula seemed
  to touch the comma. And its description read "⃗∇·A⃗" (the arrow, in a font of its own, before ∇), later "∇⃗ ·A⃗" (the room TeX left
  round "·" kept inside a span only). Where a span's glyphs begin to show is measured past such marks now.
- **The checks' own blind spot, closed:** a raised mark of a word of the text ("Feri∗") is allowed beside it as a picture; a maths
  letter and its mark still never split.

## PDF → EPUB: the owner's integrity rule (29 Nov – 3 Dec 2026; to-do #42)
The owner's arXiv paper (arvix1, REVTeX, 18 pages) and its EPUB: inline maths broken, sentence words drawn into formula pictures.
Measured with the check written first (`tests/lib/epubwords.mjs`): before, 220 words lost of 11,041 and 15 sentence words inside formula
pictures; after, 0 lost of 10,966, none inside, 0 of 804 maths pairs out of place. What was found on the way (the details are in
`docs/RESUME.md`'s hand-off of 29 Nov):
- **One printed line read as three** where a glyph of TeX's extension font stands below the baseline (F̃'s tilde); the pic-only middle
  piece was taken for a display equation, which then swallowed "ion field. Since F_µν" beside it. Spans are built from MuPDF's
  characters now; a piece on the line's baseline joins it whatever its box.
- **Two columns glued** where a display equation juts into the gutter (TeX's overfull line): the reading order clips it to its column.
- **A plot's tick mark joined to a √ bar 340 pt away** made a "table" over both columns (rules are joined only where they meet,
  clipped to their clip path).
- **A radical in a line said nothing of how far it reaches** ("√Nη"): the page is read again with its rules, the bar decides —
  √(N)η; a radical sign takes its radicand's baseline (it hangs from its bar: "cir- √ cular").
- **Raised and lowered marks:** TeX's script size set without a space (aγγ), a lowered mark stacked under a raised one (P^{−1/2}_{rx}
  broke its line in two), a mark of a mark (e^{−βL_{path}}), italic correction, accents set apart (ê, x⃗), TeX's pieced arrows.
- **Displays:** a display fraction's parts by their baselines (the closing comma moved the denominator's box), two pieces of one
  display a \qquad apart, an equation's number making its line a display, a tall radical's ink outside MuPDF's box.
- **3 Dec — a bibliography entry broke into two paragraphs after "J."** (LaTeX hangs the labels: the next line is indented, and an
  indent after a full stop starts a paragraph), and REVTeX's entries ran two to a paragraph: a list of references is an entry a
  paragraph now. **The citations linked by number as a set linked the 2 of an interval [1, 2]** in a paragraph that cites [2]: each
  of the PDF's links is used once, and every number of a bracket needs its own. **A web address LaTeX broke over three lines**
  read "https: //example.org/…/ 2026/…": joined.
- **3 Dec — the ½ after "η =" was drawn 2.34 em tall with the word "to" of the line above in it.** The radical sign earlier in the
  line hangs from its bar, its box in the line above, and stretched the line's text band; the formula's picture was drawn to that
  band. The band comes from glyphs standing on the baseline now. **The check had let it through** (it counted words of three
  letters and more inside a formula, to allow units like "Hz"): the report gives each line formula's baseline, and a word of another
  line inside it fails whatever its length — shown failing on the old band before the fix.
- **PDF for Kindle's "drawn exactly" check** compared sub-pixel glyph positions (a 1/50 px nudge: 0.4 → 8.8 of 255): it allows a
  pixel of give now — the measure was unsound, the pieces were right.

## Statement PDF Unlocker (10 Dec 2026; potentials #190)
- **The e2e suite's strict-mode failure — `.pp-ok resolved to 2 elements`:** the suite's `go()` went from the home page straight to the
  tab's URL, and the hash router did not remount the tab, so one row's files and results carried into the next row's assertions. Fixed
  `go()` to `page.goto('about:blank')` first, then the tab URL — a clean mount for every case. (A test bug, not a tab bug; the tab works
  — the fix is a test that would have caught it.)
- **The unit suite's truth loop ran `unknown.pdf`** (a PDF whose password no rule builds, on purpose): skipped now with the other
  non-password rows (`if (!row.protected || !row.password || !row.rule) continue;`), and `fieldsFor('ais')` returns the canonical order
  `['dob','pan']`, not `['pan','dob']` — the expectation was wrong, the code right.

## DIGIPIN & Plus Codes: a textarea 28 px wide on phones — a class-name collision (10 Dec 2026)
Found by the every-tab sweep while the Statement PDF Unlocker's sweeps were run: on a phone the DIGIPIN tab's input textarea
measured 28 × 96 px (the touch-target minimum is 44), and only inside the sweep (which visits ~20 tabs on one page), never on a
fresh load. **Cause: a class-name collision.** Tab CSS is global and never unloads across the sweep's tab visits, so a class one
tab defines can clobber another's. The Duplicate Photo Finder (`dupphotos.css`) defines `.dp-box { position: absolute; width:
6.25%; height: 6.25% }` (a face-box overlay), and the DIGIPIN tab's textarea also had class `dp-box` (both tabs used a `dp-`
prefix). Once dupphotos had been visited in the shard, its rule hit DIGIPIN's textarea: `position: absolute; width: 6.25%` of the
containing block ≈ 24 px content + 2 × 12 px padding = 28 px, with `min-height: 96px` giving the 96 — exactly `28 × 96`. The two
tabs also collided on `.dp-none` (silent, cosmetic). **Fix:** DIGIPIN's colliding classes renamed `dp-box` → `dgp-box` and
`dp-none` → `dgp-none` (DIGIPIN & Plus; `dgp-` was unused). dupphotos keeps its `.dp-box` (its e2e counts it as the face boxes).
Lesson: a tab's own CSS classes must be unique across tabs — tab CSS is global; prefix per tab. The every-tab sweep is the guard
(it caught this and passes after the fix). Chased down by instrumenting the sweep to dump the box's computed `position`/`width`
and ancestor chain — `pos=absolute width=6.25%` named the leak at once.

## Aadhaar Offline e-KYC Reader (10 Dec 2026; potentials #189)
- **`filePicker` used as `{ el, dispose }`:** `filePicker(opts)` returns the element itself, extended only with `.open()` — not
  `{ el, dispose }` like some other widgets. The tab appended `pic.el` (undefined) and its cleanup called `pic.dispose()`. Fixed to
  append `pic` and drop the dispose call (the picker needs none). `npx tsc --noEmit` caught the `dispose` call; reading `src/ui.ts`
  caught the `.el`. Lesson: check a helper's return shape in ui.ts — the widgets there are not uniform.
- **The search unit suite — `"uidai signature"` resolved to `idekyc`, not `idqr`:** the new tab's keyword line carried the bare phrase
  `uidai signature`, which outranked the established Aadhaar & e-Invoice QR Verifier for that query. Removed the bare phrase from
  idekyc's keywords (it keeps `uidai offline, aadhaar digital signature, aadhaar xml verification`); `idqr` owns "uidai signature"
  again. Lesson: a new tab's keywords must not poach an existing tab's established query — the search suite is the guard.
- **The css-vars unit suite — `var(--gap)` and `var(--line)` undefined:** idekyc.css reached for two tokens the site does not define.
  Fixed: `var(--gap)` → `10px` (the literal the other tabs use; there is no `--gap` token), `1px solid var(--line)` →
  `1px solid var(--border)`. Lesson: the colour and spacing tokens are a fixed set (`tests/unit/css-vars.test.mjs` lists them); a tab
  may not invent one.
- **The e2e suite, first run (4 of 7):** three test bugs, no tab bug. (a) The lazy check's regex matched the 7-Zip worker's own
  preload — narrowed to `/\.wasm(\?|$)/` so it fails only on a real engine fetched at open (the tab fetches none). (b) The address
  assertion looked for `/India/`, but `addressLine` (shared with the QR tab) omits the country by design — dropped it. (c) The photo
  check (`waitForFunction` on `naturalWidth > 0`) timed out because the fixture's "JPEG" was a hand-written constant that no decoder
  reads; `scripts/make-idekyc-fixtures.py` now emits a real Pillow JPEG (48×60 gradient), the fixtures were regenerated, and the unit
  suite re-ran 74/74. After the three fixes the e2e suite is 29/29. Lesson: a fixture a browser must *decode* has to be a real file —
  a plausible byte string passes Node but not the page.

## UPI & Bank Statement Analyser (10 Dec 2026; potentials #193)
Built reusing the on-site engines (MuPDF + textcore for a PDF's tables — the PDF Tables → Excel path —, sheet.wasm for Excel / CSV /
a pasted range, ECharts for the graphs); the decoder, the column mapping and the analysis are TypeScript glue (`src/lib/statement.ts`,
no DOM — the §7 compute rule, as visitcard / deadlines / billsplit). Found and fixed while building:
- **The engine's first run (9 of 123 unit assertions failed):** the VPA regular expression had `-` in its local part, so
  "limited-swiggy.payu@…" matched "limited-swiggy" — removed `-` (a VPA field ends at the `/` separator); "Swiggy Instamart" came out
  food, not groceries — the grocery CATEGORY line was below food, moved it above; the opening balance was null — computed the opening and
  closing balance from the balance column over **all** the rows, not only the transactions; and a headerless table's balance column was
  mis-detected (col 2 vs col 3) — added the **running-total test** (each row's balance = the row before ± the other amount columns, within
  a paisa), which also stops a "Value Date" column being taken for the balance on a real HDFC statement. All 123 then passed, and the
  running-total test was proven on the real `tests/fixtures/tables/statement.pdf` (46 narrations decoded, columns mapped right).
- **The tab (tsc):** `toast(…, 'warn')` is not a valid kind (`toast` takes 'info' | 'ok' | 'err') — changed five calls to 'info';
  `passwordAsker()` returns `{ el, ask }`, not a function — created `const asker = passwordAsker()`, mounted `asker.el`, passed
  `asker.ask`; `shareOrDownload` takes two arguments, not three; `fromPdf` re-opened the PDF — it now takes the already-opened
  `LoadedPdf` and uses `x.doc`.
- **The search / css-vars suites:** `--card` is not a token (used `--surface`); the keyword "bank statement to excel" stole the search
  from the PDF Tables tab — removed those keywords from `statement` and changed the search case to "categorise transactions".
- **A theming bug the a11y check caught (the real find).** The money in / out colours used a bare
  `:root:not([data-theme="light"]) .st-in { color: #4ade80 }` (and the red) **without an `@media (prefers-color-scheme: dark)` guard**.
  That selector matches whenever `data-theme` is unset — which is the default in a **light**-OS browser — so the dark-mode bright green
  and red showed on the light `--bg` and failed WCAG contrast (axe: 1.61 : 1 green, 2.56 : 1 red; the table amount cells too, 2.76 : 1 on
  white). This is exactly the trap the theming contract (define on `:root`; redefine dark under `@media (prefers-color-scheme: dark)`
  guarded by `:root:not([data-theme="light"])` **and** under `:root[data-theme="dark"]`) is written to prevent. Fixed: light colours on
  `:root` (green-800 #166534, red-800 #991b1b — 6.7 / 7.7 : 1 on the page, 7.3 / 8.3 : 1 on white), the dark colours only under
  `:root[data-theme="dark"]` and the OS-dark media query. The dark theme was never wrong (its axe run flagged only the scrollable region).
- **The table scroll region (a11y, both themes):** `.st-tablewrap` scrolls (overflow auto) but had no focusable child, so a keyboard user
  could not scroll it (axe `scrollable-region-focusable`, WCAG 2.1.1). Added `tabindex="0"`, `role="group"`, `aria-label="Transactions"`
  and a `:focus-visible` outline.
After the fixes: unit 123/123, e2e 40/40 (the sample's known totals, a pasted range, a CSV file and the real statement PDF, the saved CSV
and Excel read back by openpyxl, Copy summary from the clipboard, the filter, WCAG 2.2 A / AA in both themes, the phone).

## EPF Passbook Reader (10 Dec 2026; potentials #192)
Built the same way (MuPDF + textcore for a PDF's tables, sheet.wasm for Excel / CSV / a pasted range, ECharts for the balance graph; the
reading and the analysis TypeScript glue in `src/lib/epf.ts`, no DOM — it re-uses `paise` / `rupees` / `cellDate` from `statement.ts`). The
`.ep-out` colour followed the theming contract from the start (the trap 237c had taught), so the a11y sweep was clean with no fix. Found and
fixed while building:
- **The FY closing (caught by the unit test as I wrote it):** the first design keyed the PF closing balance on the last balance-point date in
  each financial year, so a contribution **credited late** (posted in the next FY) would shift its wage month's FY closing to the wrong year.
  Fixed to a **cumulative FY delta**: every row's EE + ER is added into its own financial year (a contribution by its wage month, interest by
  its "upto 31 March" year), then run cumulatively (`fyDelta` → `closeMap`) — so the closing is by what was earned in the year, not when it was
  posted. Added the assertion `fy2021.closing === 4595000` (₹45,950.00). 74/74.
- **The id collision (tsc, TS1117):** the new tab was first given the id `epf`, which the EPF **retirement calculator** already owns — a
  duplicate key in `keywords.ts`. Renamed the tab to **`epf-passbook`** in `registry.ts`, `keywords.ts`, `tests/search-cases.mjs` and the
  tab's `onLeave` key.
- **A too-broad `sed` on the search cases:** renaming `['…','epf']` → `['…','epf-passbook']` with `sed` also clobbered the **calculator's** seven
  existing cases (`['epfo','epf']`, `['pf calculator','epf']` …). Reverted those to `'epf'` by hand, and dropped the overlapping `pf interest`
  term from the passbook keywords so it does not steal the calculator's query. Re-ran: search 1399/1399 (both the calculator and the reader
  resolve correctly).
After the fixes: unit `epf` 74/74, e2e `epf` 37/37 (the sample's known totals, the balance graph, the missing and late months, the
by-financial-year closings, the filter, the saved CSV and Excel read back by openpyxl, Copy summary, the real passbook PDF through MuPDF + the
PDF Tables engine, WCAG 2.2 A / AA in both themes, the phone).

## Form 16 / AIS / 26AS Reader (10 Dec 2026; potentials #191)
Built the same way (MuPDF + textcore for each document's lines and tables, the AIS JSON parsed directly; the reading and reconciliation in
`src/lib/itforms.ts`, no DOM — it re-uses `paise` / `rupees` / `cellDate` from `statement.ts`). First I **probed the real extraction** of the three
made-up fixtures (a throwaway `itforms_probe.test.mjs` that dumped MuPDF + the PDF Tables engine's output to the scratchpad — the unit harness swallows
`console.log`, so it wrote to a file) and designed the parsers against exactly what came out: Form 16 Part A → a clean 5-column quarterly table (Q1 – Q4
+ Total), Part B → a 2-column label→amount table; Form 26AS → one TDS table per deductor with a "Name of Deductor … TAN of Deductor …" line above each;
the AIS PDF → a 4-column Category | Source | TAN/PAN | Amount table. Then deleted the probe. The `.it-warn` / `.it-ok` note icons and the `.it-doc-on`
border followed the theming contract from the start (237c), so the a11y sweep was clean with no fix. Found and fixed while building:
- **The AIS JSON folds income and tax into one record (caught by the unit test):** in the portal JSON a §194A row carries both the **interest income**
  (`amount` 1,80,000) and its **TDS** (`taxDeducted` 18,000) under `category: "TDS"`. The first `parseAISJson` classified the whole row as TDS and
  dropped the interest income (interest came out ₹0.00). Fixed to record **both**: the tax as a TDS entry, and the gross `amount` classified as income
  by its description / section (§194A / §193 → interest, §194 → dividend, §192 → salary) — never by the "TDS" wrapper. The PDF path was already right
  (interest is its own row there). 55/55.
- **Uploading three files at once tripped the "newest wins" guard:** the three reads share one `seq` counter (so a newer file cancels a stale in-flight
  read), but a single multi-file pick fired all three `onFile`s, and each bumped `seq` and made the earlier two bail — only the last document was kept.
  Fixed the picker's `onFiles` to **await each file in turn** (`for (const f of files) await onFile(f)`), so within one batch they do not overlap and
  the guard still cancels a genuinely newer pick.
- **The e2e's phone `ready` selector (15 s timeout):** `phoneLayout`'s `ready` waits for a **visible** element, and `input[type=file]` is `hidden` in
  the picker — it timed out. Switched the phone `ready` to the picker's visible drop zone, `.drop`. Also tightened the reconcile-interest regex (the
  line reads "interest from deposit of …", not "interest of …").
- **The icon:** `ReceiptText` is not in this Lucide version; used `ReceiptIndianRupee` (fitting for an Indian tax tool), which is present.
After the fixes: unit `itforms` 55/55, e2e `itforms` 32/32 (the three PDFs read together, every card's figures and the reconciliation, Copy / Save
summary read back, the AIS JSON alone with no reconciliation card, nothing fetched at open, no request off the device, WCAG 2.2 A / AA in both themes,
the phone).

## Credit Report Reader (10 Dec 2026; potentials #194)
Built the same way (MuPDF + textcore for the report's header lines and its two ruled grids — the Accounts table and the Enquiries table; the reading and
the flags in `src/lib/creditreport.ts`, no DOM — it re-uses `cellDate` / `paise` from `statement.ts` and `linesOf` from `itforms.ts`). As with the Form 16
tab I **probed the real extraction** of the made-up CIBIL-style fixture first (a throwaway `creditreport_probe.test.mjs` dumping MuPDF + the PDF Tables
engine's output to the scratchpad) and designed the parsers against exactly what came out — two clean ruled tables (Accounts: Lender | Type | Owner |
Opened | Closed | Limit | Balance | Overdue | Status | DPD; Enquiries: Date | Lender | Purpose | Amount) and the free-text header carrying the bureau,
the CIBIL score, the name and PAN. Then deleted the probe. The dispute-note icons, status colours, flagged-row tints and DPD cells followed the theming
contract from the start (237c), so the a11y sweep was clean with no fix. Found and fixed while building:
- **The "active accounts" count (caught by the unit test):** the first `analyse` counted an account active only when it had no closed date, so the ICICI
  auto loan — the closed-but-open dispute case (a closed date printed, yet the status still "Active") — was dropped from the active count (3, truth 4).
  But the report itself claims it active, and that is exactly the thing the dispute flag catches; silently excluding it would hide what the reader should
  see. Fixed the count to follow the **printed status** (active ⇔ the status reads active and is not a closed or bad one), so the closed-but-open account
  still counts in what the report claims is active and is flagged separately. 125/125.
- **The payment-history DPD string:** the report draws each account's history as a dash-joined string (recent → old; digits are days past due, "XXX" the
  not-reported / written-off marker). `parseDpd` splits it into the list + the worst (the max number, or "XXX" if any XXX — the worst state), so a
  written-off account reads as worst-XXX even though its later months show no number.
- **The icon:** used `CreditCard` (present in this Lucide version; `gen-icons` then put it in `src/icons.gen.ts`, so the lazy missing-icon check passes).
After the fixes: unit `creditreport` 125/125, e2e `creditreport` 29/29 (the report read in the browser — the score tile, the dispute card with its three
candidates and the CIBIL dispute link, the accounts table with HDFC's 75 % utilisation and the three flagged rows, the DPD history, the enquiries, Copy /
Save summary read back, nothing fetched at open, no request off the device, WCAG 2.2 A / AA in both themes, the phone).
