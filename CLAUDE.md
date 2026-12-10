# SuperUtils — project spec & runbook

This file is the **single source of truth** for this repository. It records every requirement the owner
gave, every design decision made on their behalf, and the exact procedures to rebuild, extend, test and
deploy the app. Read it fully before changing anything. Keep it updated in the same commit as any change
that affects it.

> ## ▶ RESUME POINT: `docs/RESUME.md`
> Owner rule: `docs/RESUME.md` is the sync point for when a session stops (usage limit, reset). **Read it right after
> this file and continue from its "Next steps". Update it in every commit that changes status, and push often** —
> the owner may be cut off at any moment and must be able to come back and continue without losing anything.

> ## 📒 Also read `docs/HANDOFF.md` (after RESUME.md)
> The owner's latest wishes from chat, how the e2e suites are written (helpers, locators), traps already found, machine
> setup and the plan for usage/time limits. Keep it current.

> ## 🔔 Owner reminder: `docs/potentials.md`
> The owner asked (Nov 16 2026) to be **reminded** about the new-tab ideas in `docs/potentials.md` (and the older
> `docs/IDEAS.md`). **Owner, 16 Nov 2026: finish ALL the original apps (every stub tab) before asking** — then ask
> which to build. Build none of them until the owner picks.
> **The process (owner, 21 Nov 2026; agreed):** "after all the to-dos, we'll start going through potentials.md. So you
> show me potentials.md apps. Then I will select either one app or a bunch of apps, and you build them out and then
> remove them from potential.md, and then we repeat this process." So, once the work in hand is finished (the offline
> voices, to-do #5 SuperUtils, the Regex Tester's flavours, the Photo Dictionary plan — `docs/RESUME.md`): show the
> apps of `docs/potentials.md` → the owner picks one or several → **the size check below for each** (wait for the
> decision) → build and test them → remove them from `docs/potentials.md` → show the list again.

> ## 📖 The Photo Dictionary matters most (owner, 21 Nov 2026; standing)
> **Owner:** "photo dictionary, particularly as an app, is very important to me, and it has to work extremely well on my
> phone, especially when I take pictures of my Kindle, because I read a lot on my Kindle. It also obviously has to work
> very well on the PC using a webcam, but my primary use case for photo dictionary is while using it with my phone to take
> pictures of Kindle page so that I can quickly look up stuff."
> Owner, the same day: "especially when I take a picture of my Kindle paperweight [Paperwhite]. But it should work for
> newspapers and other pages also" — and it "should be absolutely fantastic".
> So: **its first case is a phone photographing a Kindle Paperwhite page** (an e-ink screen: moiré, glare, a slight tilt,
> the camera's focus), **then newspapers and printed pages** (columns, small type, newsprint), then a PC's webcam. Every
> change to it, to its OCR (`src/lib/ocr.ts`), to the shared live camera (`src/lib/livecam.ts`) or to the image clean-up
> it uses is judged first by how well a phone's photo of a Kindle page reads; its suite measures that (§3 Photo
> Dictionary). The owner's report of 21 Nov 2026: on the phone the OCR was worse than with the webcam (the Kindle's
> "Comforta" font) — the same engine on both; the phone's Snap gave one frame of the live video, not a photo — it takes
> the camera's still now, the page is found and straightened before it is read, and a photo too soft to read gets a
> "snap again" hint (§3 Photo Dictionary, "The upgrade", item 5).
> **The OCR tab too** (owner, 21 Nov 2026: "just like the photo dictionary, the OCR app should also work really well from
> my phone"): it shares the engine, the camera and the clean-up, and is held to the same phone photos (`todo.md` #9).
> **Owner, 21 Nov 2026 (later):** "just like photo dictionary on the phone, the OCR on the phone also has to be extremely
> high quality. In fact, both photo dictionary and OCR on the phone and PC should be extremely high quality." — the two
> tabs, on phones and on PCs, are judged by the same standard: the photos a person really takes read right.
> **Phone held sideways (owner, 21 Nov 2026 — `todo.md` #11):** "when I take my phone and turn it 90 degrees
> horizontally, either with my left hand or my right hand, and then take a photo of my Kindle, it gets screwed up. It
> can't understand a thing. Fix that. Do whatever you have to do internally, rotate the image … should work even if my
> camera is in landscape mode and portrait mode." — both tabs find which way up the text stands (the phone's tilt at the
> moment of the snap where the browser gives it, and the picture itself) and turn the photo before it is read.
> **The OCR tab keeps the page's formatting (owner, 26 Nov 2026, later — correcting #18):** "In the OCR app, the rich
> formatting should be preserved, the bullet points, etc. In the photo dictionary app, it need not be, only because the
> actual OCR rendition is needed for me to further select a phrase that I could then look up in Wikipedia." — the OCR
> tab's text keeps bullets, check boxes and indentation (to-do #31, built 26 Nov 2026 — §3 OCR, "The page's lists"; the
> owner's choices: plain text with the marks at the line starts and nested items indented — in the text box, Copy and the
> .txt —, lists only); the Photo Dictionary's stays plain.
> **OCR quality is paramount (owner, 26 Nov 2026):** "make sure no functionality is compramised.. the high quality of the
> ocr is paramount !!!" — said of to-do #18 (one shared reading path for the OCR tab and the Photo Dictionary): every
> feature of both tabs stays, and every change to their reading is measured before and after — none may read worse.
> **Printed books (potentials #96, built 27 Nov 2026):** both tabs flatten a photo of an open book before reading it — the
> pages' curve near the spine taken out, a spread's left page read before its right one (§3 OCR, "Books"; measured: no photo
> reads worse, thick books 53.7 → 88.0 % of their words).
> **At any angle (owner, 21 Nov 2026):** "the OCR app also should be extremely good, especially on the phone, when I click
> it at different angles … Just like what you're doing for the photo dictionary app." — both tabs also measure the slant
> of the lines and level the photo before the quarter turns (§3 OCR, "At any angle").

> ## 📏 Size check before every new app (owner, 20 Nov 2026; standing)
> **Owner:** "Whenever next new app I suggest from potentials.md, you do a rough calculation, tell me how much more
> space it will occupy, and potentially if you can get rid of an existing app to make space, and then I'll make a
> decision."
> When the owner names an app from `docs/potentials.md` (or `docs/IDEAS.md`), **before building anything**:
> 1. Estimate what it adds to the deployed site (`dist/`): engines, models, data, fonts, in MB (look up the real
>    file sizes of the release or package, not a guess from memory).
> 2. Give the new total against GitHub Pages' **1 GB cap for a published site** (20 Nov 2026, after Speech to Text was removed: **512 MB**, 488 MB of room — `du -sb
>    dist` after `npm run build`, in bytes: 1 GB is read as 10⁹ bytes; `du -sh` shows MiB), and for a large model the 100 GB / month soft bandwidth limit.
> 3. Name what could be removed to make room, when room is short — an app, or a big model of one (the biggest today:
>    Text-to-Speech's voices 167 MB — Kokoro 94 MB + Piper 73 MB; Code Formatter's Biome 67 MB; the Diagram Editor's
>    draw.io 53 MB; Photo Dictionary's data 34 MB; FFmpeg 31 MB; PaddleOCR, the OCR's second reader, 31 MB; Tesseract
>    27 MB; ExifTool 24 MB). 26 Nov 2026, with PaddleOCR: **555 MB**; with the Noise Remover's Studio voice (DeepFilterNet
>    3, 8.6 MB): **563 MB**; 28 Nov 2026, with SliceDiceGrapher: **578.8 MB**; with the Diagram Editor (draw.io): **631.7 MB**; with sqlite3, bz2 and
>    lzma in the Python tab (1.9 MB) and the Cartoonizer's anime looks (34.6 MB): **668.3 MB**; with World Radio (31 KB — the stations and
>    their sound come from the directory and the stations' servers): **668.3 MB**; with Wallpapers (34 KB — the pictures come from
>    Wikimedia and the museums): **668.4 MB**; with the NASA Image Explorer (17 KB; the wallpaper maker now shared): **668.4 MB**; with the Long Screenshot Stitcher (43 KB — its engine
>    8.6 KB of imgproc.wasm): **668.4 MB**; with the Screenshot Annotator & How-To Guide (44 KB with its styles — its fonts the site's Noto
>    Sans, its mosaic 0.8 KB of imgproc.wasm): **668.4 MB**; with the Screenshot Finder (44 KB — 18 KB with its styles, its search 25 KB of
>    textcore.wasm; the reading Tesseract, already on the site): **668.5 MB**; with Is This Screenshot Real? (0.2 MB — jpegcoef.wasm 125 KB,
>    imgproc.wasm 12 KB more, the tab and its worker 55 KB; ExifTool and Tesseract already on the site): **668.7 MB**; with Scam & QR Check and
>    Clean Link (1.9 MB — devcore-links.wasm 1.9 MB with the Public Suffix List, Unicode's confusables and ClearURLs' rules inside; the two tabs
>    25 KB with their styles; zxing-cpp already on the site): **670.7 MB**; with the Magnifier (14 KB — its looks for a picture
>    saved a few hundred bytes of imgproc.wasm): **670.7 MB**; with Measure from a Photo (55 KB — its engine 26 KB of imgproc.wasm, `measure.c`;
>    the tab 29 KB with its styles; the Doc Scanner's page finder already on the site): **670.8 MB**; with the Old Photo Album Scanner (95 KB — its
>    engine 33 KB of imgproc.wasm, `album.c`; the tab 17 KB with its styles, its worker 27 KB): **670.8 MB**; with Handwriting Analysis (75 KB — its
>    engine 51 KB of imgproc.wasm, `hand.c`; the tab 24 KB with its styles): **671.2 MB** (4 Dec 2026, the PDF → EPUB work since included); with the
>    Social Media Sizer (24 KB — the tab 20 KB, its styles 4 KB; BlazeFace, imgproc.wasm, Squoosh's resize, MozJPEG and fflate already on the site):
>    **671.2 MB**; with Best Shot from a Video (17 KB — the tab 14 KB, its styles 1 KB, its sharpness 1 KB of imgproc.wasm; mediabunny, MediaPipe's
>    Face Landmarker, MozJPEG and fflate already on the site): **671.2 MB**; with Video Face Blur (20 KB — the tab 18 KB, its styles 1 KB, its covers 1 KB of
>    imgproc.wasm; mediabunny, BlazeFace and the AAC encoder already on the site): **671.2 MB**; with Lecture Video → Slides (25 KB — the tab 18 KB, its
>    styles 1 KB, its slide signatures 6 KB of imgproc.wasm; mediabunny, Tesseract, MuPDF and fflate already on the site): **671.3 MB**; with Subtitle
>    Sync (1.05 MB — subsync.wasm 0.63 MB with Earshot's voice detector inside; a copy of mediabunny for its worker 0.38 MB, a worker being bundled
>    apart; the tab 28 KB, its styles 2 KB, its worker 8 KB): **672.3 MB**; with the GIF Maker (0.31 MB — gifski_wasm_bg.wasm 0.29 MB; the tab 14 KB,
>    its styles 2 KB, its worker 4 KB; mediabunny already on the site): **672.6 MB**; with the PDF / EPUB Creator (0.71 MB — Noto Sans
>    bold italic 0.64 MB for the PDF's bold italic text; the tab 33 KB, its styles 5 KB, its document engine 28 KB; MuPDF, Literata, Noto Sans and
>    the codec worker already on the site): **673.4 MB**; with Printable Paper (0.11 MB — the tab 43 KB with its page builder and Noto Sans's widths,
>    its styles 2 KB, the tracing letters 62 KB, fetched with the first tracing sheet; MuPDF and Noto Sans already on the site): **673.5 MB**; with
>    Label & Sticker Sheets (42 KB — the tab 38 KB with its 31 sheets, its styles 2 KB, the page drawing it shares with Printable Paper 7 KB; zint,
>    MuPDF, sheet.wasm and Noto Sans already on the site): **673.5 MB**; with the Family Emergency Card (39 KB — the tab 37 KB with its cards, stickers and
>    lock screen, its styles 2 KB; zint, MuPDF and Noto Sans already on the site): **673.6 MB**; with PDF Library Search (0.28 MB — the tab 24 KB, its styles 4 KB, its worker 249 KB with
>    SQLite's JavaScript; MuPDF and SQLite's WebAssembly already on the site): **673.8 MB**; with Trip Settle-Up (27 KB — the tab 19 KB, its styles
>    3 KB, mathcore 5.6 KB more for the split and the settling; zxing-cpp already on the site): **673.9 MB**; with the Aadhaar & e-Invoice QR
>    Verifier (33 KB — the tab 30 KB with its readers and UIDAI's three certificates, its styles 1.5 KB, devcore-x509.wasm 0.6 KB more for a key's
>    bytes; zxing-cpp, MuPDF, devcore-ids and the browser's WebCrypto already there): **673.9 MB**; with DIGIPIN & Plus Codes (0.65 MB — the towns
>    for short Plus Codes 0.61 MB, fetched with the first short code; geo.wasm 17 KB more with India Post's DIGIPIN and Google's Open Location Code;
>    the tab 23 KB, its styles 2 KB): **674.6 MB**; with the Calendar Converter (46 KB — the tab 42 KB with its engine and the official Chinese, Korean
>    and Umm al-Qura tables, its styles 4 KB; the browser's own calendars): **674.6 MB**; with the Folder Space Map (0.23 MB — devcore-folders.wasm
>    0.19 MB with its nested boxes, lists and duplicate groups; the tab 33 KB, its styles 4 KB; hash-wasm already on the site): **674.8 MB**; with the
>    Backup Checker (0.38 MB — devcore-backup.wasm 0.35 MB with Unicode's normalisation tables; the tab 32 KB, its styles 3 KB; hash-wasm already on the
>    site): **675.2 MB**; with the Duplicate Photo Finder (86 KB — imgproc.wasm 22 KB more with Meta's PDQ ported to C and the check of a
>    pair, `pdq.c` and `dup.c`; the tab 28 KB, its styles 5 KB, its worker 32 KB; hash-wasm and libheif already on the site): **675.3 MB**; with the
>    Photo Organizer (47 KB — the tab 39 KB, its styles 3 KB, its worker 5 KB; ExifTool already on the site): **675.4 MB**; with the
>    Statement PDF Unlocker (13 KB — the tab 12 KB, its styles 0.1 KB; MuPDF and fflate already on the site): **675.4 MB**.
> 4. **Wait for the owner's decision.** Build nothing until the owner has decided.

> ## ⚠️ STANDING RULE #1 — WebAssembly first (owner; permanent; applies to every line of new code)
> The owner has had to repeat this several times. **Check this rule before choosing ANY engine, library or
> algorithm for ANY tool — new or existing — without waiting to be reminded.**
> **Owner, 18 Nov 2026 (latest wording — it settles the order, which the 17 Nov wording had left open with "either
> one is fine"):** "As regards the WebAssembly first preference rule, first try and use tried and tested WebAssembly
> modules already out there. Famous ones, good ones. After that, if that's not available, then try and build out
> your own WebAssembly modules from open source code. And after that, if that's not doable, then use existing
> JavaScript or TypeScript libraries."
> **Owner, 18 Nov 2026 (added the same day):** "Just remember that in this preference, the WebAssembly modules that
> are out there should only be used if it satisfies all the conditions and feature requests that I asked for per
> utility. If it doesn't, then build out our own WebAssembly module."
> **Owner, 18 Nov 2026 (third message that day — a tweak that REPLACES the "use it only if it satisfies all" part
> of the sentence above):** "one more tweak to the webassembly first rule... if the existing wasm module out there
> already exists but does not cover all the features i ask for in a utility, then still use that, but use the
> remaining 2 points in the rule for the additional features not covered in the existing wasm, as in a) build out an
> additional supplementary wasm module for the extra missing features b) use existing JS/TS c) build your own js/ts..
> note this in claude.md and do another pass for all the existing 52 apps first and for the remaining apps.. then
> write all the tests and continue the bug hunt and extensive test cases..."
> **Owner, 18 Nov 2026 (right after the tweak):** "regarding my latest prompt about the wasm-first preference, use your
> best judgement.. but always try to do wasm-first in any case" — so: where the words above do not settle a case,
> Claude decides, writes the reason in `docs/WASM-AUDIT.md`, and leans towards WebAssembly every time.
> **Owner, 18 Nov 2026 (bug hunt, from the 52nd tab on — the order of work per tab):** "first see if any WebAssembly
> module that you wrote can be replaced by an existing one out there using the rules that you mentioned, and then find
> bugs and then write extensive test cases, solve the bugs as you've been doing, and then move on to the next app."
> → every tab gets its entry in `docs/WASM-AUDIT.md` (our module → candidates → check → decision) **before** its bug
> hunt; a replacement means running that tab's suites again.
> **The order (as it stands after the tweak):**
> 1. **An existing, tried-and-tested WebAssembly module that is already out there** — a famous, good one: the
>    upstream project's official build (SQLite's, Artifex's MuPDF, Microsoft's ONNX Runtime, Google's MediaPipe) or a
>    widely used, maintained build by someone else (jSquash codecs, libheif-js, tesseract.js-core, zxing-wasm,
>    libarchive.js, ffmpeg.wasm, hash-wasm), at its latest stable version. **Look for one first, every time.**
>    - **It covers everything asked for the utility → use it.**
>    - **It exists but does not cover all the features asked for → STILL use it for what it covers, and add the
>      missing features beside it, in this order:**
>      **(a)** an additional, supplementary WebAssembly module of our own for the missing features (from open-source
>      code or our own C / Rust); **(b)** if that is not doable, an existing JS / TS library; **(c)** if there is
>      none, our own JS / TS.
>    - What is NOT a "missing feature": the hard requirements of §1 (hosted in the app, no CDN, no runtime downloads
>      from elsewhere, user data stays on the device, lazy per tab, the platforms asked for) and an open-source
>      licence. A module that breaks one of those is not used at all.
>    - *Claude's judgement (the owner left such cases to it; listed per tab in `docs/WASM-AUDIT.md`):* a module that
>      gives **wrong results or crashes** on something the utility needs, where nothing placed beside it can put
>      that right (the fault is inside the engine), has a defect, not a missing feature. It is written down with
>      the evidence, and the utility keeps — or gets — a WebAssembly engine of our own whose tests pass.
> 2. **No such module exists at all: build our own WebAssembly module from open-source code** — the latest stable
>    open-source source (C/C++, Rust, Zig…; source verified by checksum or signature; licences respected) or our own
>    C / Rust on top of it (`wasm/`). Functionality that exists only as JavaScript / TypeScript belongs here too: make
>    a WebAssembly module out of it (port it, or compile it) when that is possible and fits the utility (owner,
>    17 Nov 2026).
> 3. **Only when that is not doable either:** use an existing open-source JavaScript / TypeScript library as it is —
>    **and write the reason down in §3a** (the owner asked for a note every time); our own JS / TS comes last. Don't
>    stall a tool over it.
> **Every replacement or addition of an engine means running that tab's suites again** (owner, 18 Nov 2026).
> Still in force from the owner's 17 Nov 2026 wording: "WebAssembly modules are always preferred. They are the first
> choice for functionality, library code. … it should be all legal. … Also remember to host all these libraries in
> the app: library code should not be pulled in at runtime, it should statically be part of the app, whether it's
> JavaScript libraries or TypeScript modules."
> Always:
> - **Everything is hosted in the app** — WebAssembly modules, JavaScript / TypeScript libraries, models, fonts, data:
>   vendored, pinned and served from this site. **Never a CDN, never library code fetched at runtime.**
> - Open-source licences only, and legal: record the licence of every component in §6.
> - Before adding a dependency, write the choice (existing wasm / own wasm from open-source code / JS as is) and the
>   reason in the commit message — for "own wasm", which existing modules were looked at and why none fits.
> - TypeScript only builds UI, formats output and does trivial glue (see the compute rule in §7). Pixel loops,
>   parsers, codecs, maths, search, diff, compression, crypto → wasm.
> - What is already in use stays, at its latest stable version: third-party builds (jSquash codecs, libheif-js,
>   tesseract.js-core, zxing-wasm, 7z-wasm (7-Zip; replaced libarchive.js in Nov 2026), ffmpeg.wasm, MuPDF, SQLite,
>   ONNX Runtime, MediaPipe) and our own
>   builds (crypto, imgproc, BusyBox, jq, Graphviz, CPython, devcore, formats, …).
> - A sweep to move as much JS/TS as possible into WebAssembly modules, where doable, is in `docs/potentials.md` (#74 —
>   moved there from `todo.md` by the owner on 21 Nov 2026) — **only when the owner picks it**.

> ## ⚠️ STANDING RULE #2 — Test extensively, fix, test again (owner, 17 Nov 2026; permanent; every utility)
> **Owner:** "For whatever utility you write, make extensive tests and test them. If those tests find bugs, then fix
> the bugs and test again. If the test cases are broken, then fix the test and test again."
> - **Every utility gets extensive tests, written with it:** unit tests for its engine (every wasm module) and its own
>   e2e suite for the tab (`tests/e2e/<id>.e2e.mjs`) — known answers, and wherever one exists an **independent
>   reference** (the native tool, another implementation, a published test vector, a real file) rather than our own
>   output copied into the test. Details and helpers: §7.
> - **Run them. A red test is a question — which side is wrong?** If the code is wrong: fix the bug, run again. If the
>   test is wrong (a slip in the expectation, a race, a stale selector): fix the test, run again. Repeat until green.
> - **Never get to green by weakening a check**, skipping a test or deleting a case that shows a real bug.
> - A bug found any other way (a probe, the owner, a review) gets a test that would have caught it, in the same commit.
> - **Run only the tests a change needs; the full suite only when the owner says so** (owner, 26 Nov 2026: "When you
>   make a change, don't run the entire test suite. Just run whichever test suites or tests that you think is
>   necessary. Run the full test suite only when I tell you to run the full test suite."): after a change, the unit
>   suites and e2e suites of what it touches (`node tests/unit.mjs <names>`, `node tests/e2e.mjs <names>` on a fresh
>   build) — and, where a shared file changed, the suites of the tabs that use it. The complete suites (`npm test`, then
>   `npm run build && node tests/e2e.mjs`) — and the whole "Windows check" (`.github/workflows/windows.yml` without
>   `suites`) — **only at the owner's word**; the Windows check otherwise takes the suites needed in its `suites`
>   input. **Pushing does not wait for tests** (STANDING RULE #3). Record what was found and fixed in `docs/BUGHUNT.md`.

> ## ⚠️ STANDING RULE #3 — Commit and push regularly and often (owner, 17 Nov 2026; permanent)
> **Owner:** "Commit and push regularly and often. Don't wait for the entire test suite to get over or the entire
> utility to get over."
> - Commit **and push** after every meaningful step — an engine fix, a rebuilt wasm module, a new test file, a page
>   change, a docs update — not once per finished utility and not only after the complete e2e run. The owner can be
>   cut off at any moment (usage limit, session reset) and must not lose work.
> - What a push needs: the project builds (`npm run build`) and the tests of the files just touched have been run.
>   Work that is not finished is pushed too — say so in the commit message ("in progress: …") and in
>   `docs/RESUME.md`.
> - The complete suites run only when the owner asks for them (26 Nov 2026, STANDING RULE #2); what they find is fixed
>   and pushed as its own commit.
> - Push to the working branch only (see the session's branch rule); never force-push.

> ## 📷 STANDING RULE — a camera wherever a picture is taken in (owner, 20 Nov 2026; repeated 21 Nov 2026)
> **Owner, 20 Nov 2026:** "In all apps that offer to upload an image, also add the option of taking a photo if it's a
> phone app, and take the photo with a webcam if it's a PC app." **Again, 21 Nov 2026:** "make note of this new rule
> that wherever you need to upload a picture, an image, also have the facility of taking a photo with the phone's
> camera if the app is a mobile app, and taking the same with the PC's webcam if the app is a PC based app."
> - Every picture picker — in every tab, existing and new — is `imageInput` or `imagePicker` (`src/lib/imgtools.ts`),
>   which carry the live camera (`src/lib/livecam.ts`): the phone's camera (back first) on phones, the webcam on PCs.
> - `tests/e2e/camera.e2e.mjs` fails on a picture picker without one, unless its EXEMPT list names the tab and the
>   reason (today the SVG Optimizer — it takes SVG drawings, which no camera makes —, the Long Screenshot Stitcher — it joins
>   screenshots, which no camera takes; a photo of a screen does not line up with another row for row — Is This Screenshot Real?
>   — it checks a picture someone sent; one taken here and now has nothing to check — and the Duplicate Photo Finder — it looks for copies among photos already taken; one taken here and now is a copy of nothing; the QR Scanner has a camera of its own; the Photo Dictionary uses the shared one since 21 Nov 2026, when it became PC + mobile). EXIF / Photo Info and FFmpeg's main picker got the camera at the owner's
>   word (21 Nov 2026: "also add it for exif too"; FFmpeg's webcam had been only in the picture box of three tasks).
>   Details: §3 "Camera in every tab that takes a picture"; checklist §8 item 5.

> ## 📱 Mobile hardware apps say when the phone lacks it (owner, 28 Nov 2026; standing)
> **Owner** (asking for mobile-only apps on the phone's hardware — `docs/potentials.md`, round 11): "if the particular phone
> model doesn't have that sensor a simple message should show up on the main page saying something like 'sorry your phone
> doesn't support necessary hardware/feature'" — and, again: the code built in and hosted on the site, data from live servers
> allowed (§1 rule 2). Every app that needs a part of the phone (the camera's light, Bluetooth, NFC, AR, a motion sensor, the
> compass, location, the battery, the contact picker …) finds out whether it is there as it opens (feature detection; for
> motion and the compass, no reading within a second or two after Start — iPhones ask for leave first) and, where it is not,
> its first page says so in one plain line — "Sorry — your phone doesn't support <the part>, which this app needs" — with
> which phones have it (Chrome on Android gives a page the most; an iPhone none of Bluetooth, NFC, AR, the battery or
> vibration), instead of buttons that do nothing. The Bubble Level and the Compass already do this.

> ## 🐧 Linux: every app knows X11 or Wayland (owner, 21 Nov 2026; standing)
> **Owner:** "make a note that all apps on Linux should be aware of or auto-detect or have some way of detecting on Linux
> if I'm using X11 or Wayland." — on a Linux PC every tab can tell which display server the session runs on: one shared
> detection (`src/linux.ts`: the passive guess at once — Wayland never tells a page its window's position —, the
> one-click popup check to confirm; kept in memory for the visit, nothing stored), and **every tab uses it wherever X11
> and Wayland behave differently**: screen and window capture (Wayland's portal asks again; Screencast, Screenshot,
> YouTube Clip), the colour picker outside the window (the EyeDropper), popups and Picture-in-Picture windows placed by
> the page, full screen and the pointer lock, global keys, drag-and-drop from the file manager, the clipboard, the camera
> (PipeWire) — the tab says what Wayland changes and how to work with it. Checked across all PC tabs in `todo.md` #13 — the tabs that
> differ carry the shared note (`linuxBanner(tips)`): Screencast, Screenshot (its countdown window may not stay on top on
> Wayland), YouTube Clip, Screen Info; `tests/e2e/os.e2e.mjs` opens every PC tab as Windows, X11 and Wayland.
> **Windows:** `.github/workflows/windows.yml` runs the browser suites in Google Chrome on GitHub's Windows runner (by hand); **Chrome
> on Linux:** the same workflow with `linux: true` — the newest stable Google Chrome of GitHub's Ubuntu runner (by hand — the sandbox
> tests Playwright's Chromium, a few versions behind: Chrome 158 shows no private window by its quota, Chromium 153 does);
> every file name must be valid on Windows (`tests/unit/repo-paths`), and scripts take paths with `fileURLToPath`.

> ## 🗣️ Languages — don't bother about Hindi (owner, 20 Nov 2026; standing)
> **Owner:** "going forward, as far as languages is concerned, don't bother about hindi … make a note of this."
> No new work, features or test cases for Hindi (Devanagari) in any tab from now on — English first (the OCR tab's
> rule of 16 Nov 2026, "don't bother about Hindi", now applies everywhere). What already handles Hindi stays as it is;
> it is not removed, and it is not extended or tested further.

> ## 📝 Owner's to-do list: `todo.md` (the owner calls it "to do")
> Created 17 Nov 2026. When the owner says "add … to to do" or "what's on to do", it means this file. Read it at the
> start of a session and keep it current. **Never start an item on your own (owner, 17 Nov 2026):** when the current
> work is finished, show the owner the open items and ask which ones to do — then do only those.

---

## 1. What this is

**SuperUtils** (owner-chosen name; called SuperTools until the owner renamed it on 21 Nov 2026; repo `ddastoor/utils`) — a personal **utilities web app**: one static
single-page app (SPA) hosted on **GitHub Pages**
(`https://ddastoor.github.io/utils/`), used from **desktop browsers** (Chrome on Windows and Linux, X11 or
Wayland) and **mobile browsers** (Android Chrome, iPhone Safari).

### Hard requirements (from the owner — do not violate)
1. **Static and stateless.** No backend, no login, no accounts, no analytics, no cookies, no service worker,
   **no PWA / offline install**. Nothing is saved between visits **except the owner-requested Favorites list**
   (tool ids in `localStorage` key `superutils.favorites.v1` — the stars of the old key `supertools.favorites.v1` are
   moved to it once —, `src/favorites.ts`; never leaves the browser) **and, since the owner's word of 26 Nov 2026, whether the category's list of apps is folded**
   (to-do #27 — owner: "remembered between visits like Favorites"; `localStorage` beside Favorites, nothing else) **and, since
   28 Nov 2026, the Settings page's settings** (to-do #39 — §3 "Settings page"; the set the owner chose that day): in
   `localStorage`, one key an app — `superutils.app.<id>.v1` for Text-to-Speech, Camera Reader and Audiobook (voice, speed; the
   Camera Reader's text size and "read aloud at once"; the Audiobook's MP3 quality), the EPUB Reader (its look; since to-do #40
   also its reading voice and speed and **the books the reader asks it to remember**: each book's fingerprint — XXH128 of the file,
   not the file —, title, author and place), the Spell Checker (its language and the words added), the World Clock (its cities,
   its 12 / 24-hour clock) and **World Radio** (owner, 28 Nov 2026 — potentials #116, built that day: its favourite stations — what
   plays and shows each without the directory: id, name, stream address, country, language, format, website —, "Keep playing in
   other apps", the volume) —, and
   `superutils.settings.v1`, this device's own "a settings file after every change"; in IndexedDB (`superutils-settings`), the
   folder chosen for the settings files (its handle — a normal window only; never in a private one). The settings file it writes
   after every change stays on the device. A new kind of setting needs the owner's word.
2. **No online *code* dependencies (owner clarification).** Every library, script, WebAssembly module, ML model,
   font and icon is embedded in / served from this site — WebAssembly first, else a locally hosted open-source JS
   library. Never a CDN or remote script. **Fetching *data* from a public online API is allowed** (e.g. network
   time, daylight-saving info, exchange rates) when a tool needs live information. Enforcement: CSP keeps
   `script-src`/`style-src`/`font-src`/`worker-src` to `'self'`; `connect-src` = `'self'` + an explicit allowlist of
   approved data-API hosts (listed in `index.html` and §3a "Approved data APIs"); the YouTube Clip tool may embed
   `youtube-nocookie.com` (`frame-src`), and the Diagram Editor a page of this site (`frame-src 'self'`: draw.io's own page,
   which has a Content-Security-Policy of its own — code only from this site, no other site contacted); `media-src` takes
   `https:` — sound from any secure server: World Radio's stations' own streams (data, never code; plain HTTP is not allowed);
   `img-src` stays `'self'` (no station logos — a letter in a circle; the Wallpapers' and the NASA Image Explorer's pictures are fetched —
   `connect-src` — and shown from `blob:` addresses; NASA's videos play from its file server through `media-src https:`). `tests/e2e/no-external.e2e.mjs` fails on any code from another
   host and on any request to a non-allowlisted host.
   **What the rule means (owner, 28 Nov 2026 — his wording; standing):** "when I say that SuperUtil's website should not
   depend on external libraries at runtime, what I mean is they should not pull in JavaScript libraries or Node libraries
   through CDN links, etc., or through any links as the page loads from other sites … whatever is needed for the site to
   function in terms of supporting code, library code, that should be at build time, at compile time, hosted on the site
   itself. However, what you can do while the app is running itself is make fetch calls to get data. For example, a
   wallpaper API, etc. This obviously is part of the functionality of the app in terms of app data, not supporting library
   code. Or another example is a world radio, where obviously what I'm streaming onto the site is a radio station. So that
   is okay." → **code** (JavaScript, WebAssembly, workers, styles, fonts, models — anything the site runs on) comes only
   from this site, built in at build time; **data** an app is about (an API's answers, pictures from a wallpaper service, a
   radio station's stream) may come from other sites while the app runs. Each data host is still named when its app is
   built (connect-src, or media-src / img-src for streams and pictures, §3a "Approved data APIs", the no-external suite),
   and what a user's own files hold never goes with it (rule 3).
3. **User files never leave the device.** All processing happens in the browser.
4. **Each utility is its own tab.** Tools are **PC + mobile** unless the owner explicitly said PC only.
   PC-only tools are hidden on mobile.
5. **Responsive UI** that works on phone and desktop.
6. **Implementation preference order — see STANDING RULE #1 at the top (WebAssembly first, always):**
   1. An existing, tried-and-tested WebAssembly module (a famous, good one: the upstream project's official build
      or a widely used one, latest stable). If it does not cover every feature asked for the tool it is still used,
      and the missing features are added beside it: (a) a supplementary WebAssembly module of our own, (b) an
      existing JS/TS library, (c) our own JS/TS (owner, 18 Nov 2026).
   2. If there is none at all: our own WebAssembly build from the latest proper open-source **C/C++/Rust** (or other
      compiled) source or our own code on top of it — also for functionality that exists only as
      JavaScript/TypeScript, when a port is possible and fits the tool.
   3. Only if that is not doable: a widely used, safe, OSI-licensed JavaScript/TypeScript library as it is, vendored
      and pinned — with the reason noted in §3a.
   Everything — wasm, JS, TS — is hosted in the app; no library code is pulled in at runtime.
   Personal use only, so copyleft (GPL/LGPL/AGPL) is acceptable.
7. Use the **most standard / modern / hardened** approach for each tool.
8. **Every tool works on Windows and Linux** (Chrome; X11 and Wayland) and every non-PC-only tool also
   works on the owner's **mobile browser** (Android Chrome and iPhone Safari). Do not rely on a
   Chrome-only API in a mobile tool without a Safari fallback.
9. **The mobile UI must look good**, not just work: mobile-first layouts, ≥44 px touch targets, single
   column, sticky bottom action bar for the main action, no horizontal scroll, safe-area insets.
   Check every mobile tool at 390×844 with a screenshot before calling it done.
10. **Search**: every tab has relevant keywords (`src/keywords.ts`, one line per tab id; a chunk of its own that
    `loadKeywords()` of the registry fetches with the search box, so the start page does not carry it). A search box
    (home screen + sidebar; `/` or Ctrl+K focuses it on PC) ranks tabs by title and keywords; pressing **Enter opens
    the top match immediately**.
11. **Lazy dependencies per tab (owner, Nov 16 2026):** a tab's engines, models, data and fonts are fetched from
    this site only when that tab is used, and released when it is left — see §4 "Lazy dependencies".

### Owner's answers to open questions
- App name: **SuperUtils** (title, header brand, `document.title` suffix) — **renamed from SuperTools on 21 Nov 2026**
  (owner: "make a note to change this app's name from SuperTools to 'SuperUtils'" and "make sure you rename it
  everywhere. For example, in the text-to-speech download utility also"; `todo.md` #5, done): the page, the terminal
  (prompt `user@superutils`, hostname, uname — busybox.wasm rebuilt), the samples, the JSON → Types header
  (devcore-j2t.wasm rebuilt), the Python tab's helper module (`_superutils_asyncio`), the offline speech scripts
  (`superutils-speech.sh` / `.cmd`, the folder `SuperUtils-TTS` — owner: no migration of the old folder, he deletes it),
  the Favorites key (old stars moved over once). **Kept, on purpose:** the internal name of the import module through
  which our WebAssembly builds talk to the page, `supertools.*` (spawn, ncpu, tz_info, text_width — compiled into
  BusyBox, CPython, jq and Graphviz; never shown), the C names inside those builds (`SUPERTOOLS_STACK_PAD`,
  `supertools_localtime_r` …), and test data that carries the old name (fixture photos' camera "SuperToolsCam",
  the test certificates, a subtitle file).
- Commit and push **each tool as soon as it works** — never batch many finished tools into one push. (17 Nov 2026:
  more often still — see STANDING RULE #3: push after every meaningful step, without waiting for the whole utility or
  the complete test run.)
- Passport photo: owner lives in **India** → Indian presets first.
- No offline/installable app — **all online** (plain website).
- OpenPGP: **GnuPG-compatible** (v4 Curve25519 keys). Decryption accepts both v4 and RFC 9580 v6 input,
  so a future GnuPG that adopts RFC 9580 keeps working with this tool.
  21 Nov 2026: a second mode beside it, **"Latest standard (RFC 9580)"** — v6 keys, SEIPDv2 (AEAD), Argon2 — "which may
  or may not be compatible with GPG"; the GnuPG-compatible mode stays exactly as it was (§3 OpenPGP).
- "Use your best discretion" for everything else; "leave out the things you suggested leaving out".

---

## 2. Tool list

**Rules from the owner:**
- **Two levels of tabs.** Level 1 = **category tabs** (Images, Documents, Security, Media, Calculators,
  Math & Science, Text, Software, Codes & Files, Everyday, Device). Level 2 = inside the selected category, **one tab per
  utility**. Never merge two utilities into one utility tab (no sub-tabs inside a utility).
- PC: two horizontal tab bars above the content (utility bar wraps). Mobile: two sticky, horizontally
  swipeable tab rows at the top (active tab scrolled into view). PC-only utilities are hidden on mobile.
- Clicking a category shows that category's tool cards; its utility tabs fill the second row.
- A search box in the header jumps straight to any utility (Enter = top match).
- **Browse + favorites (owner request):** the category row starts with **All** (`#/`, home: favorites + every
  category with tool cards) and **★ Favorites** (`#/c/fav`), then one tab per category (`#/c/<cat>` = card grid of
  that category). Every tool page and card has a ☆ star toggle; starred tools appear in Favorites (count badge on
  the tab). Tool URLs: `#/<toolId>` (`?from=fav` keeps the Favorites row active). A star clicked on a card keeps that
  card where it was on the screen and its star the focus (the page drawn again with the star scrolled to the top and lost
  a keyboard's place — fixed 28 Nov 2026).
- **Settings (to-do #39; owner, 27 – 28 Nov 2026):** a "Settings" link at the end of the header (an icon on phones) opens
  `#/settings` — what the site keeps in this browser, section by section, and the settings files that hold it (§3
  "Settings page").
- **The category's list of apps folds away (to-do #27; owner, 26 Nov 2026: "make the list of apps in this category in a
  collapsible pane … By default, keep the app pane expanded … collapse the list of all apps in that category so that
  the real estate for the currently selected app increases"; "remembered between visits like Favorites"):** a button at
  the end of the category row (outside the tool row, a tab list): "Hide apps" (aria-expanded) folds the tool row away —
  then "All n apps" opens it again; folded stays folded through other apps and categories, after a reload and in other
  tabs (`src/applist.ts`: `localStorage` key `superutils.applist.v1` = "folded"; open is the default and stored as
  nothing; private mode: for the visit). Software's tool rows on a PC: about 330 px given back to the app; a phone: one
  row. e2e `applist` 20.
- **Camera wherever a picture is taken in (owner, 20 Nov 2026; standing):** "in all apps that offer to upload an image,
  also add the option of taking a photo if it's a phone app, and take the photo with a webcam if it's a PC app". Every
  picture picker is `imageInput` or `imagePicker` (`src/lib/imgtools.ts` — the camera is built in); a new one without a
  camera fails `tests/e2e/camera.e2e.mjs` unless it is added to its EXEMPT list with the reason (§3 "Camera in every
  tab that takes a picture").
- **New utilities:** whenever the owner accepts a new utility, place it in the most fitting existing category,
  or create a new, well-named category for it (update `CATEGORIES` in `src/registry.ts` and this file).
  Give it rich search keywords (synonyms, everyday phrasing, file extensions, common misspellings) and add
  queries for it to `tests/search.test.mjs`.
Platform is PC + mobile unless marked **PC**. Tab ids are the URL hash (`#/<id>`).

**The authoritative, always-current list is `docs/TOOLS.md`, generated from `src/registry.ts` (`npm run docs`).**
Current total: **231 tabs in 11 categories — 158 PC + mobile, 70 PC only, 3 Mobile only** (regenerate with
`npm run docs` after every registry change; the owner asked for the registry to always be noted).
The per-category notes below record decisions; when they disagree with the registry, the registry wins.

**Platform model (owner rule):** every tool is exactly one of **PC + mobile** (`'both'`), **PC only** (`'pc'`,
hidden on phones) or **Mobile only** (`'mobile'`, hidden on desktops) — the `platform` field in
`src/registry.ts`. Mobile only = needs phone hardware: `level` Bubble Level, `compass` Compass, `touch` Touch
Test. (`photodict` Photo Dictionary was mobile only until the owner made it PC + mobile on 21 Nov 2026 — the webcam on a
PC.) `keyboard` Keyboard Test is PC only (physical keyboard). Opening a hidden tool by URL shows an explanation.
**The start page says what the other kind of device has** (to-do #36; owner, 27 Nov 2026: "When the app opens in the mobile
on the landing page indicate to the user that there are additional PC-only apps and when the app opens in the PC, notify to
the user that there are additional mobile-only apps"): a note under its first lines (`otherDevice()` in `src/main.ts`) —
on a PC the mobile-only apps by name ("3 more apps on a phone: Bubble Level, Compass and Touch Test — they need a phone's
sensors or touchscreen …"), on a phone the PC-only ones counted by category, the largest first ("64 more apps on a
computer: Software (56), Media (4) …"), every name under "Show the 64 apps" (by category, in the order of the tab row);
up to six apps are named in the sentence, more are counted. The site's address to open on the other device. Counted from
the registry; on the start page only. e2e `other-device` 36 (a PC, an iPhone and an Android phone; held to the registry
and to the counts of `docs/TOOLS.md`; axe in both themes).

**Images**
| id | Tab | Platform | Engine |
|---|---|---|---|
| `image` | Image Editor | both | own C wasm `imgproc` + MozJPEG/WebP/OxiPNG (jSquash) |
| `batch` | Batch Images | **PC** | `imgproc` resize + jSquash + zip.js |
| `heic` | HEIC → JPG | both | libheif (C++ → wasm, libheif-js) + Little CMS (lcms-wasm: Display P3 → sRGB with the photo's profile) + jSquash |
| `passport` | Passport Photo | both | MediaPipe Face Landmarker (eyes/chin/tilt) + selfie multiclass (person mask, crown via `p_mask_top`) → layout to head-height / eye-height rules (`src/lib/passport.ts`) → crop region only at full res → guided-filter matte + required colour → one homography warp (`p_warp_quad_fill`) → 300 dpi JPEG, digital-upload JPEG (px/KB limits), 4×6 in / A4 sheets |
| `formphoto` | Photo & Signature Resizer | both | presets (`src/lib/form-specs.ts`: IBPS/SBI/RBI, SSC, UPSC, NTA, PAN — px + KB ranges, all editable, "confirm with the notification"), face auto-framing (BlazeFace), paper clean-up (`imgproc` ink), resize @jsquash/resize, DPI (`metacore`), MozJPEG best quality ≤ max, JPEG comment padding up to the min (`metacore` `m_jpeg_pad`); KB read strictly (max × 1,000, min × 1,024 bytes) |
| `bgremove` | Background Remover | both | MediaPipe selfie-multiclass (6 categories) → person mask in C (`p_person_mask`: hair+skin+clothes, accessories only next to the person) → `imgproc` guided-filter matte at full res → transparent PNG / colour / blur / another photo (`p_composite_img`) |
| `cartoon` | Cartoonizer | both | `imgproc` filters (DoG lines, k-means, Kuwahara, dodge, halftone) + Magenta arbitrary style transfer (TF.js: WebGL → wasm XNNPACK → CPU) + AnimeGAN v2's anime looks (ONNX Runtime Web) |
| `tosvg` | Image to SVG | both | colour: VTracer 0.6.5 (our vtracer.wasm); black and white: Potrace 1.16 (esm-potrace-wasm); imgproc's black and white (`flat.c`) |
| `clipart` | Clipart Maker | both | the subject cut out by U²-Net small (rembg's u2netp on ONNX Runtime Web), refined by imgproc's guided filter → imgproc `flat.c` (two smoothings, greedy k-means++ in CIE Lab, specks taken in, DoG ink lines) → VTracer → the styles (`src/lib/clipart.ts`) |
| `redact` | Blur & Redact | both | MediaPipe BlazeFace on the whole photo + multi-scale square tiles (small faces in group photos), NMS + pixelate/blur/fill in `imgproc`; manual boxes; tap a box to keep it visible |
| `watermark` | Watermark | both | canvas text/logo watermark |
| `caption` | Text on Image | both | canvas captions / meme text |
| `collage` | Collage Maker | both | canvas photo grid |
| `socialsizer` | Social Media Sizer | both | **BUILT** (4 Dec 2026; potentials #92 — §3 "Social Media Sizer"): one photo cut to every size WhatsApp, Instagram (posts, story, a carousel's slides, a profile grid's tiles), YouTube, LinkedIn, X and Facebook ask for — each crop on the faces (BlazeFace, the Blur & Redact tab's), else on the busiest part (imgproc `p_busy_window`); moved and zoomed by hand; Squoosh's resize and MozJPEG at the exact pixels; one by one, a .zip, or the share sheet |
| `stitch` | Long Screenshot Stitcher | both | **BUILT** (28 Nov 2026; potentials #87 — §3 "Long Screenshot Stitcher"): screenshots of a chat or a page in any order → one tall picture; every two placed against each other by imgproc.wasm (`stitch.c`: votes, then Kadane's best stretch of matching rows; bands that stay put left out), joined where their pixels agree, the bars once |
| `annotate` | Screenshot Annotator & How-To Guide | both | **BUILT** (28 Nov 2026; potentials #113 — §3 "Screenshot Annotator & How-To Guide"): arrows, boxes, circles, numbered steps, text, highlighter, pen and hidden areas on a screenshot or photo (the canvas; imgproc.wasm's mosaic with a random grid), crop, undo / redo; several pictures with captions → one PDF (MuPDF's HTML layout, Noto Sans) or one tall picture; the Screenshot tab hands a shot over |
| `finder` | Screenshot Finder | both | **BUILT** (28 Nov 2026; potentials #76 — §3 "Screenshot Finder"): hundreds of screenshots and photos, or a folder of them on a PC, read on the device by a pool of Tesseract readers (sparse text; each picture made ready by imgproc.wasm) → the words inside them searched as they are typed (textcore.wasm's `find.c`: words together or apart, numbers read with spaces, the OCR's slips, one slip of the keyboard), the words found marked on the picture; nothing stored |
| `dupphotos` | Duplicate Photo Finder | both | **BUILT** (10 Dec 2026; potentials #20 — §3 "Duplicate Photo Finder"): photos chosen, dropped or a folder → the same file (XXH128), the same picture saved again, resized, turned or mirrored, and edited copies — Meta's PDQ ported to C in imgproc.wasm (`pdq.c`, its eight turns at once), each pair compared pixel by pixel (`dup.c`: the tones matched, blocks, something put on one, a finer look at the photos' own resolution); the photo kept, the copies marked, side by side with what differs outlined; moved into a folder "Duplicates" on a PC, a list (.csv); nothing deleted |
| `photoorg` | Photo Organizer | **PC** | **BUILT** (10 Dec 2026; potentials #63 — §3 "Photo Organizer"): a folder of photos and videos → every file's date taken read by ExifTool (its library on zeroperl, the EXIF tab's, in one or two workers) — the camera's, a video's in UTC, else its name's or the file's —; renamed by it (patterns, year / month / day folders; a RAW and its JPEG, a Live Photo and a sidecar together; clashes numbered; swaps through temporary names), a camera's wrong clock put right in its files (an amount, a photo whose real time is known, one zone to another), the date written into photos without one; every change undone; the folder changed in place (File System Access), a list (.csv) |
| `wallpapers` | Wallpapers | both | **BUILT** (28 Nov 2026; potentials #115 — §3 "Wallpapers"): Wikimedia Commons' Picture of the Day and featured pictures, the Met's and the Art Institute of Chicago's public-domain paintings (their APIs, CORS) → a wallpaper of the screen's exact pixels: the crop on the faces (BlazeFace, the Blur & Redact tab's) or the busiest part (imgproc `p_busy_window`), Squoosh's resize, MozJPEG, the credit in the file |
| `nasa` | NASA Image Explorer | both | **BUILT** (28 Nov 2026; potentials #114 — §3 "NASA Image Explorer"): NASA's Image and Video Library (its API, CORS; the files at its bucket's own address) → pictures and videos by words, topic, years, centre; a picture as a wallpaper (the Wallpapers' maker, `src/lib/wallmaker.ts`), a video played with its captions |
| `exif` | EXIF / Photo Info | both | ExifTool 13.42 (Perl on zeroperl, WebAssembly) in a worker: every tag of every format; strip metadata losslessly (colour profile + orientation kept) |
| `scanner` | Doc Scanner | both | page finder DocCornerNet LEAN (scanic-ml, MIT) on ONNX Runtime Web (fed by imgproc's OpenCV-exact area resize) → else `imgproc` outline (Otsu + largest region) → else the whole photo; draggable corners, homography warp, enhance (`imgproc`); PDF via MuPDF (`src/lib/pdf.ts`: photos JPEG, B & W PNG) or JPEGs |
| `clipper` | Newspaper Clipper | both | the OCR tab's page finder → the page sharpened (imgproc `p_sharpen`) and read by Tesseract laid out as a page (its blocks) → headlines, pictures (imgproc ink regions) and a story from its headline (`src/lib/clipper.ts`) → its parts in reading order (textcore's XY-cut) as one tall picture (MozJPEG / OxiPNG), an A4 PDF (MuPDF) or its text (Copy, .txt, Read aloud → Text-to-Speech) |
| `album` | Old Photo Album Scanner | both | **BUILT** (29 Nov 2026; potentials #98 — §3 "Old Photo Album Scanner"): one print shot from a few angles → the shots lined up (imgproc.wasm's `album.c`: Lucas–Kanade with a gain and an offset, glare left out) and joined where they do not shine; or several prints in one photo or scan → each found (CIE Lab against the background, hysteresis, its sides fitted), drawn straight and saved; faded colours restored |
| `bookflat` | Book Page Flattener | both | own C in imgproc (`wasm/imgproc/flatten.c`: page-dewarp's method — the text lines found, a curved sheet and the camera fitted to them by Levenberg–Marquardt, the gutter of a spread split, lines held to the margins) → each page drawn flat at the photo's resolution; PDF via MuPDF or JPEGs |
| `ocr` | OCR | both | Tesseract (C++ → wasm), English, French, Spanish, German; a file, or the camera (phone) / webcam (PC) live in the page (`src/lib/livecam.ts`) |

**Documents** (engine: **MuPDF 1.28**, Artifex's official C → wasm build, for every PDF tab — merge/split via `graftPage`,
rotation via `/Rotate`, rendering, text, stamping, AES-256 encrypt/decrypt in `saveToBuffer`; pdf-lib / PDF.js / QPDF are
not used. Shared code: `src/lib/pdf.ts` (open with password, save, `pageGeom` visual-coordinate matrix for /Rotate 0/90/
180/270, `stampPage` (own Resources copy, original content wrapped in q…Q), Helvetica text width, WinAnsi (Windows-1252)
encoding, `parseRanges`), `src/lib/pdfui.ts` (picker that asks for the password of protected files). **BUILT** (each with
its own e2e suite; outputs re-opened in Node with MuPDF by `tests/lib/pdfcheck.mjs` — page counts, order, rotation, text,
rendered pixels): `pdf-merge` (10), `pdf-split` (8), `pdf-organize` (10), `img2pdf` (9: upright JPEG/PNG embedded
byte-for-byte, other formats or EXIF-rotated JPEGs re-encoded), `pdf2img` (7), `pdf2text` (8: scanned PDF → OCR hint),
`pdf-pagenum` (11: text read back, pixel position incl. a /Rotate 90 page), `pdf-watermark` (10: vector Helvetica text,
non-Latin text as a PNG image, opacity via ExtGState, tiled), `pdf-unlock` (12: AES-256/AES-128/RC4 inputs → no password;
owner-only restrictions removed too), `pdf-protect` (13: AES-256 V5 R6, permission bits print/copy/edit, permissions
password (random if empty), re-protecting replaces the old password; passwords cannot contain commas — MuPDF's option
syntax), `pdf-compress` (14: every image XObject except masks is decoded by MuPDF, expanded to RGBA (`p_expand`) and
resized (Lanczos in linear light, @jsquash/resize) to the level's dpi of the largest page, re-encoded with MozJPEG (grey stays
grey) and kept only if ≥ 8 % smaller; images with a colour-key /Mask stay as they are; fonts subset; `garbage=deduplicate`. Levels Light 220/84 · Recommended 150/72 · Strong
110/60 · Extreme 80/48 (dpi / quality); Target size (KB of 1,000 bytes, at least 20) tries them in order; Scanned pages = one
JPEG per page at the exact page size, at most 100 megapixels (text layer, links and form fields lost, warned). Nothing is
downloaded when the file cannot get smaller; a run keeps its own file (a PDF chosen meanwhile gets nothing from it) and
ends with the tab; e2e 20), `pdf-sign` (12: draw
(pressure-aware strokes from the Signature Maker), type (OFL handwriting fonts) or photo (paper removed by imgproc
`inkToAlpha`) → trimmed transparent PNG placed as an image XObject with soft mask; tap/click to place, drag, size, date
dd/mm/yyyy, every page; "not a cryptographic digital signature" note), `pdf-fill` (15: AcroForm fields — text, multi-line,
checkbox, radio groups (on-states from the appearance dictionary), combo/list boxes, read-only shown locked — set through
MuPDF widgets with appearance regeneration; optional flatten (`bake`); "type anywhere" text boxes for PDFs without fields
(Latin script); tests build a richer form with `tests/lib/makeform.mjs`). **All 13 PDF tabs done.**

**Document generators** (`src/tools/docgen.ts`) — `invoice` GST Invoice (20), `rent` Rent Receipt (10), `resume` Resume
Builder (7) — **BUILT**. Engine `src/lib/htmlpdf.ts`: the filled HTML template + CSS + images + self-hosted **Noto Sans**
TTFs (OFL, `@expo-google-fonts/noto-sans`, vendored to `public/vendor/fonts/`; covers Latin, Greek, Cyrillic,
**Devanagari** and **₹**) are zipped into an in-memory EPUB, laid out by MuPDF's HTML engine (HarfBuzz shaping), written
page by page with `DocumentWriter('pdf')`, fonts subset (~55 KB files), optional "Page i of n". Why EPUB: mupdf.js has
no Story API and `openDocument` cannot load fonts from outside the document; MuPDF's FreeType reads TTF but not WOFF.
MuPDF ignores CSS page breaks and % column widths: each array element of the body is its own chapter (= new page),
and two-column layouts use widths in points. The preview is the real PDF rendered by MuPDF. "Save details / Load
details" keep a JSON file on the user's device (nothing stored in the browser). GST maths in mathcore
(`m_invoice`: integer paise, half-up per line; CGST+SGST same state, CGST+UTGST in Chandigarh / DNH&DD / Lakshadweep /
A&N / Ladakh, IGST otherwise; rates incl. 0.1/0.25/1.5/7.5/40 %; optional rupee round-off) and `m_gstin_valid` (GSTN
mod-36 check character); amount in words = `m_words` (lakh/crore). Invoice: Tax invoice / Proforma / Quotation / Bill of
supply, GSTIN check auto-fills the state, place of supply, reverse charge, per-rate tax summary, bank details, UPI
pay QR (zxing-wasm), logo and signature images, accent colour. Rent receipt: one per month (exact month ends), three
per A4 page with cut lines, landlord PAN warning above ₹1 lakh/year, revenue-stamp box for cash above ₹5,000. Resume:
Classic / Modern (two columns) / Compact, A4 or Letter, photo, repeatable jobs / education / projects.
**As built after the Nov 2026 bug hunt** (rules in `src/lib/docrules.ts`, unit `tests/unit/docgen.test.mjs` 19; e2e invoice
29, rent 16, resume 12; `tests/lib/docgen-check.mjs` reads the PDFs back — links, JPEGs, the QR code with zbarimg): the
pages' **links survive** into the PDF (`htmlToPdf` makes them again on the drawn pages; MuPDF gives mailto: / tel: back as
"OEBPS/…" paths, which are mended) — the invoice's e-mail, the resume's e-mail, phone, LinkedIn / GitHub / project
addresses (only mailto:, tel:, http(s); other text stays text). The invoice's **UPI QR is the QR tab's `upi()`**
(NPCI: the @ as it is, two decimals, cu=INR; its notes under the UPI box); a due date before the date is said. **Save
details keeps the pictures** (logo, signature, photo as data: URLs) and Load brings them back; a download waits for a
picture still being read; the preview's updates end with the tab. Rent: three receipts a page when they fit, else two,
else one (a cash receipt's stamp box spilled each page onto an empty one); up to 120 months; what stops the receipts
said in words (months reversed, no rent, too many) and a PAN that is not five letters, four digits and a letter
warned. Resume: the photo is a JPEG (quality 85); file names are made safe (`safeName`).
| id | Tab | Platform |
|---|---|---|
| `pdf-merge` | Merge PDF | both |
| `pdf-split` | Split PDF | both |
| `pdf-organize` | Organize PDF (reorder/rotate/delete) | both |
| `img2pdf` | Images → PDF | both |
| `pdf2img` | PDF → Images | both |
| `pdf-compress` | Compress PDF | both |
| `pdf-sign` | Sign PDF | both |
| `pdf-fill` | Fill PDF Form | both |
| `pdf-unlock` | Unlock PDF (known password) | both |
| `statement-unlock` | Statement PDF Unlocker | both — **BUILT** (10 Dec 2026; potentials #190 — §3 "Statement PDF Unlocker": the password built from the user's own details by the issuer's documented format, tried locally with MuPDF, an unlocked copy saved) |
| `pdf-protect` | Protect PDF (AES-256) | both |
| `pdf2text` | PDF → Text | both |
| `pdf-pagenum` | PDF Page Numbers | both |
| `pdf-watermark` | PDF Watermark | both |
| `pdf-redact` | PDF Redact | both — **BUILT** (27 Nov 2026; potentials #61 — §3 "PDF Redact": numbers, words and areas taken out for good) |
| `pdf-ocr` | Make PDF Searchable | both — **BUILT** (27 Nov 2026; potentials #3 — §3 "Make PDF Searchable": an invisible OCR text layer on scanned pages) |
| `pdf-compare` | PDF Compare | both — **BUILT** (27 Nov 2026; potentials #15 — §3 "PDF Compare": two versions compared word by word, the changes marked on their pages side by side) |
| `pdf-tables` | PDF Tables → Excel | both — **BUILT** (27 Nov 2026; potentials #16 — §3 "PDF Tables → Excel": the tables of a bank statement or a bill as Excel or CSV) |
| `idcopy` | Safe ID Copy | both — **BUILT** (27 Nov 2026; potentials #93 — §3 "Safe ID Copy": the Aadhaar number masked, "For … only" stamped across, flattened) |
| `epub` | PDF → EPUB (Kindle) | **PC** — **BUILT** (see §3) |
| `kindlepdf` | PDF for Kindle | both — **BUILT** (27 Nov 2026; potentials #109 — §3 "PDF for Kindle") |
| `articles` | Articles → Kindle | both — **BUILT** (27 Nov 2026; potentials #106 — §3 "Articles → Kindle": saved web articles made into one EPUB) |
| `ebook` | EPUB Reader | both — **BUILT** (27 Nov 2026; potentials #71 — §3 "EPUB Reader": EPUB, MOBI, FictionBook, comics, text) |
| `audiobook` | PDF / EPUB → Audiobook | both — **BUILT** (27 Nov 2026; potentials #14 — §3 "PDF / EPUB → Audiobook": a book read aloud into MP3s, one per chapter) |
| `creator` | PDF / EPUB Creator | **PC** — **BUILT** (5 Dec 2026; potentials #72 — §3 "PDF / EPUB Creator": type or paste from Word, Google Docs or a web page, add pictures and other PDFs' pages → a PDF or an EPUB) |
| `paper` | Printable Paper | both — **BUILT** (5 Dec 2026; potentials #97 — §3 "Printable Paper": graph, dot, lined, isometric and hexagon paper, music staves, handwriting and calligraphy guides, letter tracing, planners → a PDF at the exact size) |
| `labels` | Label & Sticker Sheets | both — **BUILT** (5 Dec 2026; potentials #18 — §3 "Label & Sticker Sheets": addresses, names, numbers, QR codes and barcodes on a standard sheet of labels — 31 of Avery's A4 and US Letter layouts — or a sheet of one's own → a PDF at the exact size) |
| `emergency` | Family Emergency Card | both — **BUILT** (5 Dec 2026; potentials #90 — §3 "Family Emergency Card": blood group, allergies, medicines and emergency numbers for each of the family — a fold-over wallet card, stickers on a sheet of labels, a lock-screen picture — as text and a QR code any phone reads without the internet) |
| `library` | PDF Library Search | both — **BUILT** (5 Dec 2026; potentials #91 — §3 "PDF Library Search": every word of a folder of PDFs, e-books and Word, Excel or PowerPoint files searched at once, each page found shown with its words marked) |
| `slicedice` | SliceDiceGrapher | both — **BUILT** (28 Nov 2026; potentials #75 with Chart Maker #25 — §3 "SliceDiceGrapher": a range pasted from Excel, LibreOffice Calc or Google Sheets, or a spreadsheet → a board of pivots and graphs from presets, your own pivot, every graph and pivot saved as a picture and as CSV / Excel) |
| `diagram` | Diagram Editor | **PC** — **BUILT** (28 Nov 2026; potentials #54 — §3 "Diagram Editor": draw.io 32.7.7 itself, served from this site in a frame of its own with a strict policy, driven by its embed protocol — standard shapes, UML, flowcharts …; open .drawio, editable PNG / SVG, Visio, Gliffy, Mermaid, PlantUML; save .drawio, PNG / SVG with the diagram inside, PDF) |
| `sheet` | CSV / Excel Viewer & Converter | **PC** — **BUILT** (sheet.wasm; open xlsx/xlsm/xlsb/xls/ods/csv/tsv/json and the "Excel" files that are web pages or Excel 2003 XML, sheet tabs incl. hidden, separator override, filter, export CSV (BOM) / TSV / JSON / XLSX; as built: §3 "CSV / Excel"; unit `sheet.test.mjs` 120 + `sheetdata.test.mjs` 42, e2e 32) |
| `markdown` | Markdown Editor | both — **BUILT** (cmark-gfm wasm; live preview, toolbar + Ctrl+B/I/K, .md open/save, standalone .html, print of the preview only; as built: §3 "Markdown Editor"; unit 29 incl. the 744 GFM spec examples, e2e 46) |

**Security**: `pgp` OpenPGP · `sodium` Sodium Encrypt · `sharelink` Encrypted Share Link (ciphertext in the
URL `#fragment`, never sent to a server) · `hash` Hash / Checksum · `password` Password Generator ·
`passphrase` Passphrase Generator · `realcheck` Is This Screenshot Real? (**BUILT** 28 Nov 2026, potentials #82 — §3 "Is This
Screenshot Real?": a payment screenshot or a photo checked for signs of editing; signs, never a proof) · `scamcheck` Scam & QR Check
(**BUILT** 28 Nov 2026, potentials #83 — §3 "Scam & QR Check": a message, link, UPI ID or QR code checked for the tricks scams use) ·
`cleanlink` Clean Link (**BUILT** 28 Nov 2026, potentials #101 — §3 "Clean Link": links without their tracking parts) — all both.

**Media**: `video` Video Compressor (both, **BUILT**) · `audio` Audio Recorder (both, **BUILT**) · `tts` Text-to-Speech (both, **BUILT**) ·
`worldradio` World Radio (both, **BUILT** 28 Nov 2026, potentials #116 — §3 "World Radio") ·
`faceblur` Video Face Blur (both, **BUILT** 4 Dec 2026, potentials #17 — §3 "Video Face Blur") ·
`bestshot` Best Shot from a Video (both, **BUILT** 4 Dec 2026, potentials #99 — §3 "Best Shot from a Video") ·
`lecture` Lecture Video → Slides (**PC**, **BUILT** 5 Dec 2026, potentials #85 — §3 "Lecture Video → Slides") ·
`subsync` Subtitle Sync (both, **BUILT** 5 Dec 2026, potentials #64 — §3 "Subtitle Sync") ·
`gif` GIF Maker (both, **BUILT** 5 Dec 2026, potentials #6 — §3 "GIF Maker") ·
`ffmpeg` FFmpeg (**PC**, **BUILT**) · `screencast` Screencast (**PC**, **BUILT**) · `screenshot` Screenshot (**PC**, **BUILT**) ·
`youtube` YouTube Clip (**PC**, **BUILT**)

**Calculators** (all both): `calc` Scientific · `units` Unit Converter · `dates` Date Calculator · `calendars` Calendar Converter (**BUILT**
10 Dec 2026, potentials #34 — §3 "Calendar Converter") ·
`emi` EMI · `gst` GST · `sip` SIP · `fd` FD / RD · `percent` Percentage · `words` Number to Words ·
`timezone` Time Zone Converter · `bmi` BMI · `calories` Calorie (BMR/TDEE) · `duedate` Pregnancy Due Date ·
`tip` Tip & Bill Splitter · `billsplit` Bill Splitter by Photo (**BUILT** 28 Nov 2026, potentials #78 — §3 "Bill Splitter by
Photo") · `trip` Trip Settle-Up (**BUILT** 5 Dec 2026, potentials #111 — §3 "Trip Settle-Up") · `fuel` Fuel Cost · `gpa` GPA · `base` Number Base Converter · `roman` Roman Numerals

**Text** (all both): `wordcount` Word Counter · `case` Case Converter · `lines` Line Tools · `replace` Find &
Replace · `diff` Text Diff · `fancy` Fancy Text · `emoji` Emoji & Symbols · `morse` Morse Code · `lorem` Lorem Ipsum ·
`photodict` **Photo Dictionary (PC + mobile — owner, 21 Nov 2026; see §3)** · `camreader` Camera Reader (**BUILT** 28 Nov 2026, potentials #81 — §3
"Camera Reader") · `spell` Spell Checker (**BUILT** 28 Nov 2026, potentials #10 — §3 "Spell Checker") · `handwriting` Handwriting Analysis (**BUILT**
4 Dec 2026, potentials #103 — §3 "Handwriting Analysis": the measurements real, what graphology reads into them for fun, said so)

**Software** — owner rule: **every Software tool is PC only.** Moved here from the old "Text & Dev": `json` JSON
Formatter · `regex` Regex Tester · `base64` Base64 · `urlenc` URL Encoder · `epoch` Epoch Converter · `uuid` UUID
Generator · `color` Color Converter · `jwt` JWT Decoder. New: `sqlite` SQLite Playground (official SQLite wasm) ·
`jq` jq Playground (jq C source → wasm) · `yaml` YAML ⇄ JSON ⇄ TOML (our Rust formats-yaml.wasm) · `xml` XML Formatter /
XPath · `json2types` JSON → Types (TS/Go/Rust/Java/Python) · `jsondiff` JSON Diff · `sqlfmt` SQL Formatter
(our own formatter, Rust → devcore-sqlfmt.wasm) · `prettier` Code Formatter (Biome's official wasm, dprint's JSON and markup plugins; Prettier for Markdown and as the fallback — §3) · `mockdata` Mock Data Generator · `mdtable`
Markdown Table · `cidr` Subnet / CIDR (IPv4+IPv6) · `chmod` chmod Calculator · `x509` Certificate Decoder (own
DER parser) · `sshkey` SSH Key Generator (Ed25519, OpenSSH format, libsodium) · `hmac` HMAC Generator · `pwhash`
Password Hash Tool (Argon2id/bcrypt/PBKDF2) · `apikey` API Key Generator · `curl` cURL Converter · `cron` Cron
Explainer · `escape` String Escape · `unicode` Unicode Inspector · `hexview` Hex Viewer · `logview` Log Viewer ·
`mermaid` Mermaid Diagrams · `sla` SLA / Uptime · `transfer` Data Transfer · `semver` Semver Checker · `glob`
Glob Tester. Left out: API client (CORS/CSP), DNS/WHOIS/ping/port scan (need network), cloud cost calculators.

**Codes & Files** (all both but the Folder Space Map and the Backup Checker, **PC**): `qr` QR Generator · `barcode` Barcode Generator · `scan` QR & Barcode Scanner ·
`numcheck` Number Detective (**BUILT** 27 Nov 2026, potentials #84 — §3 "Number Detective") · `wifiqr` Router Sticker → Wi-Fi QR (**BUILT**
27 Nov 2026, potentials #88 — §3 "Router Sticker → Wi-Fi QR") · `visitcard` Visiting Card → Contact (**BUILT** 28 Nov 2026, potentials #89 — §3
"Visiting Card → Contact") · `idqr` Aadhaar & e-Invoice QR Verifier (**BUILT** 5 Dec 2026, potentials #30 — §3 "Aadhaar & e-Invoice QR
Verifier") · `digipin` DIGIPIN & Plus Codes (**BUILT** 10 Dec 2026, potentials #31 — §3 "DIGIPIN & Plus Codes") · `spacemap` Folder Space Map
(**PC**, **BUILT** 10 Dec 2026, potentials #102 — §3 "Folder Space Map") · `backup` Backup Checker (**PC**, **BUILT** 10 Dec 2026, potentials #112 — §3
"Backup Checker") · `zip` Create Zip · `unzip` Extract Archive

**Everyday** (all both): `deadlines` Paper Deadlines → Calendar (**BUILT** 28 Nov 2026, potentials #77 — §3 "Paper Deadlines → Calendar") ·
`worldclock` World Clock (**BUILT** 28 Nov 2026, potentials #73 — §3 "World Clock") · `magnifier` Magnifier (**BUILT** 29 Nov 2026, potentials #100 —
§3 "Magnifier") · `measure` Measure from a Photo (**BUILT** 29 Nov 2026, potentials #80 — §3 "Measure from a Photo") · `stopwatch` · `countdown` ·
`pomodoro` · `interval` · `dice` · `coin` · `rng` ·
`picker` · `teams`

**Device** (all both): `webcam` · `mic` · `speaker` · `keyboard` · `pixels` · `touch` · `screen` · `level` ·
`compass` · `soundmeter` · `ruler` — `keyboard` is **PC only**; `level`, `compass`, `touch` are **Mobile only**.

Batch 3 (accepted): **Math & Science** category (new): `graph` Graphing Calculator · `equation` Equation
Solver · `stats` Statistics · `matrix` Matrix · `fraction` Fraction · `primes` Prime/LCM/GCD · `periodic` Periodic
Table. Calculators: `prepay` Loan Prepayment · `ppf` · `epf` · `nps` · `inflation` · `sleep` Sleep Cycle · `bodyfat` ·
`idealweight` · `coords` Coordinates. Media: `noise` Noise Remover (RNNoise 0.2, Jitsi's WebAssembly build, **BUILT**) · `pitch` Pitch & Speed (Signalsmith Stretch, **BUILT**)
· `slideshow` Slideshow Maker (WebCodecs, **BUILT**). Documents: `invoice` GST Invoice · `rent` Rent Receipt · `resume` Resume
Builder (HTML → browser "Save as PDF"). Images: `signature` Signature Maker. Software (PC): `graphviz` (Graphviz C →
wasm) · `python` (CPython 3.14 C → wasm32-wasi, built by us) · `totp` · `pwstrength` (zxcvbn) · `jsonschema` · `bitwise` · `ieee754` ·
`contrast` · `baseenc` · `bindecode` · `httpstatus` · `mime` · `ports` · `ascii` · `keycode` · `gradient` · `shadow` ·
`svgo` · `patch`.
**Speech to Text** (`stt`) — **removed by the owner on 20 Nov 2026** to make room for apps used more often (its two
Whisper models were 238 MB of the site's 1 GB). The tab, its whisper.cpp build and its tests are in the git history
(last in commit `f1e9f21`); Auto Subtitles (`docs/potentials.md` #13), which would have reused it, was removed with it.

**Text-to-Speech** (`tts`) — **BUILT** (`src/tools/tts.ts`, worker `src/workers/tts.worker.ts`, front ends
`src/lib/kokoro.ts` + `src/lib/piper.ts`; unit `espeak.test.mjs` 14 + `tts-text.test.mjs` 26; e2e `tts.e2e.mjs` 13).
Owner asked for the best quality: **Kokoro-82M** (Apache-2.0, `onnx-community/Kokoro-82M-v1.0-ONNX` q8, 92 MB, commit
pinned + SHA-256) for US (Heart, Bella, Nicole, Sarah, Michael, Fenrir, Puck) and British (Emma, Isabella, George,
Fable) voices at 24 kHz; **Indian English** = Piper `en_US-l2arctic-medium` (VITS, 77 MB, CC BY-NC 4.0 — personal use)
speakers SVBI (2) and TNI (9) female, ASI (10) and RRBI (19) male, 22.05 kHz. Phonemes: **our own eSpeak NG 1.52.0
wasm** (`wasm/espeak`, English data linked in) — Kokoro: kokoro-js's text normalisation (money, years, times,
decimals, ranges, titles) and phoneme fix-ups ported to TS (+ eSpeak 1.52's "kəkˈɔːɹoʊ" form), punctuation kept around
eSpeak segments, the model's 115-symbol vocabulary, chunks ≤ 510 tokens, style row = token count; Piper: piper-phonemize
logic (clause punctuation, one sentence per line, `^ _ … _ $` ids, length_scale = 1/speed, 0.2 s sentence silence).
Networks on **ONNX Runtime Web 1.31** (official Microsoft wasm build, one thread — no cross-origin isolation on
GitHub Pages), models streamed with progress, audio sent back sentence by sentence and scheduled gap-free (first
sound after the first sentence). Speed 0.5–2× (model-side, natural pitch). Text box or .txt/.md (markdown stripped).
**MP3** (our LAME, 96 kbps) or WAV; Stop. "System voices": Web Speech on-device English voices, play only (browsers
cannot capture them). Measured in the sandbox: Kokoro ≈ 0.4× real time incl. the first model load, Piper ≈ 0.8×.
Not yet: WebGPU for Kokoro (ORT's 29 MB JSEP build) — would make it several times faster on PCs with a GPU.
Claude's own app voice was considered and rejected: proprietary cloud service — violates the hard requirements.
**Offline mode, PC only (owner, 21 Nov 2026) — BUILT (as built: below):** "keep the existing functionality … add a new offline
mode … download a high quality latest model to the local computer … the sophisticated light Indian accent one", then:
"I intend that this runs entirely from the user's PC, not in the browser. So you will also have to find out whether this
operating system is Linux or Windows, and appropriately download whatever is needed for the user to run it. Also give
instructions in the offline mode. Also make this offline mode for PC only." Plan: the tab tells Windows from Linux
(user-agent client hints, as `src/lib/ytdlp.ts` does for yt-dlp) and offers, as links the person clicks (nothing fetched by
the page; the CSP unchanged), a native speech program and the model — candidates: sherpa-onnx's prebuilt offline TTS
(Apache-2.0; Windows and Linux builds; runs Kokoro, Piper / VITS voices and others) with MeloTTS EN_INDIA (MIT) or another
light Indian-English model chosen by ear (samples first, owner's pick, size of the downloads said); a ready script for
that system (.bat / .sh) holding the text typed in the tab, which writes the speech to a WAV and an MP3; step-by-step
instructions in the tab. The existing in-browser mode stays exactly as it is.
**Owner, 21 Nov 2026 (later the same day) — what is PC only, and what goes into it:** "the whole text to speech app should
not be PC only. Only this new offline mode of this app should be PC only." → the tab stays **PC + mobile**; on phones the
Offline mode is simply not offered (the in-browser voices are all there). And: "in the new offline pc-only Text-to-Speech
mode … it's just going to be offline and will finally be downloaded to the user's PC. Knock yourself out and include many
more large, sophisticated models. Not just … the Indian accent, but even for the US accent, UK accent, and include more
options also in offline mode. Especially for the Indian accent, I want the Indian accent to be as light as possible.
Include many more voices in offline mode." → no size limit of the site applies to these models (they go to the PC, not
onto GitHub Pages): a catalogue of many large, high-quality voices — US, UK and Indian English (the Indian ones chosen
for the lightest accent with clear diction), more accents and options beside them — each with its size, licence and a
note on what it sounds like; the person picks the voices, the tab gives the downloads and the script for them.
**Owner, 21 Nov 2026 (third message):** "include as many different variants of Indian, US and [UK] accents as you can, even
if they are large in size. That's the whole point of it being offline mode … it doesn't affect the size of … my GitHub
project." → every good offline voice found goes into the catalogue, whatever its size; the files are downloaded by the PC
from where their makers publish them (Hugging Face, the engines' releases) — nothing of them is in the repository or on
the site.
**Offline mode as built (21 Nov 2026)** (`src/tools/tts-offline.ts`, imported when the mode is chosen — 111 KB / 24 KB
gzip with the catalogue; `src/lib/offline-tts/`: `catalogue.json` from `python3 scripts/make-offline-tts-catalogue.py`,
`plan.ts`, `scripts.ts`, `driver.py`; unit `offline-tts.test.mjs` 55 (+2 with `OFFLINE_TTS_E2E=1`) and `offline-tts-plan.test.mjs` 168, e2e
`tts-offline.e2e.mjs` 48). On a PC a "Mode" switch above the text: **In this browser** (the tab as it was) or **Offline
on this PC**; phones never see the switch.
- **What the page does:** nothing but write a script. Windows or Linux is detected (client hints, else the user agent;
  another system is told the scripts are for those two) and can be switched; the script for that system holds the text,
  the chosen voices (the job) and `driver.py` as Base64. The CSP is unchanged; no request leaves the page.
- **What the script does on the PC:** everything in one folder (`%USERPROFILE%\SuperUtils-TTS`, `~/SuperUtils-TTS`):
  **uv 0.13.9** from its wheel on PyPI (SHA-256 checked; x86-64 and ARM64) → Python 3.12 (uv's own build) → each engine
  in its own environment with **pinned packages** (`engines` in the catalogue) → the models from **Hugging Face at
  pinned commits** (`fetch()` in driver.py; plain HTTPS, `HF_HUB_DISABLE_XET=1`) → `output/<date_time>/<voice>.wav` and
  `.mp3` (lameenc, 128 kbps). **Each engine's environment is `envs/<engine>`**, made the first time by `uv venv` +
  `uv pip install` with the engine's pins (a `.pins` file says which; new pins make it again; a later run starts at
  once), so that **PyTorch's build fits the PC: `UV_TORCH_BACKEND=auto`** — the CUDA build for the NVIDIA card there is,
  else the processor's (`+cpu`, about 1 GB against 4 – 5 GB). Until 21 Nov 2026 the scripts ran each engine with
  `uv run --with`, which has no such choice (only `uv pip` and `uv tool run` take `--torch-backend`): every Linux PC got
  PyPI's CUDA build with 4 GB of NVIDIA libraries, and a Windows PC with an NVIDIA card never got its GPU used (found
  in this sandbox's cache; checked here by running MMS through the script: `torch 2.15.0+cpu`, no NVIDIA package).
  **Each engine is installed with its lock** (`envs/<engine>.lock`, from `scripts/data/offline-tts-locks.json` —
  `python3 scripts/make-offline-tts-locks.py`: `uv pip compile --universal`, Python 3.12, for every engine's packages;
  PyTorch keeps its version but not its build (+cpu …), NVIDIA's libraries and Triton are left to PyTorch's CUDA build)
  given to `uv pip install` as constraints (`-c`): a PC gets the versions that ran here, whatever a library releases
  later (21 Nov 2026: coqui-tts asks only for transformers ≥ 4.57, and transformers 5.24, out that day, broke XTTS-v2 on
  every fresh install — now pinned 5.23.0 as well). A new lock or new pins make the environment again (`.pins` holds
  both). The accent survey (`run.py`) installs the same way.
  **What it shows while it works** (owner, 21 Nov 2026 — a first run sat silent after "== Parler-TTS: 1 voice" for
  minutes, "is this stuck?"): uv is not quiet (its download bars and "Installed n packages"); under each engine's heading a
  line says what its first run downloads — its programs (PyTorch with the first engine that needs it, again with an
  engine that pins its own), the size with PyTorch's NVIDIA build, its model files (`firstRunNote`, sizes from
  `runsOf`); driver.py says "The programs are ready; starting." and "Downloading <repo>: <files> …" before a model, with
  Hugging Face's progress bars.
  Windows: a `.cmd` that runs the PowerShell under it (ASCII, CRLF; Windows PowerShell 5.1 is part of Windows 10 / 11).
  Linux: bash with curl or wget. A gated model (Indic Parler-TTS) makes the script ask once for a Hugging Face token
  (hidden input), kept in the folder's `cache/huggingface/token`, and **checks it at once** (owner, 21 Nov 2026: his
  token was refused only after gigabytes of programs): `driver.py job.json --check-access <repo>…` with huggingface-hub
  alone (`CHECK_PINS`) — `auth_check`, and on a refusal `access_help` tells the three cases apart by `whoami`: a token
  Hugging Face does not know (make a "Read" token, delete the saved one), an account that has not accepted the model's
  conditions (its name, the page, "Agree and access repository"), a fine-grained token without "Read access to contents
  of all public gated repos" — and stops before any engine ("Nothing else was downloaded"). A later refusal (fetch) says
  the same. The libraries' SyntaxWarning / FutureWarning / DeprecationWarning lines are filtered out (they read as errors).
- **The voices (2,327 in 67 models, 19 engines; round 2 on 21 Nov 2026 — owner: "include them all"):** grouped Indian
  (574) / American (555) / British and Irish (669) / other accents (225) / accent not documented (304); filters by engine, sex and
  words; sizes counted once per model; licences shown, "personal use only" marked; XTTS-v2 (Coqui Public Model License,
  non-commercial) needs its licence ticked before the download; a model not run here carries the tag "not run by
  SuperUtils yet" with the reason (`UNTRIED` in the generator). **Accents are filed only where the makers document
  them**; where they do not, the voice is under "accent not documented" and its label says what our test heard — except
  Kyutai's recordings that come with no word about the speaker (below), which are filed as heard and say so.
  - **Piper** (piper-tts 1.8.0): every English voice of rhasspy/piper-voices except LibriTTS — VCTK's 109 speakers by
    VCTK's own accent list (Indian: p248, p251, p376), L2-ARCTIC's 24 (Hindi L1: ASI, RRBI, SVBI, TNI), CMU ARCTIC's 18
    (ksp Indian; eleven not described), ARU's 12, SEMAINE's 4, and the single voices.
  - **Kokoro** (kokoro 0.9.4 — hexgrad's own pipeline: misaki's dictionary, spaCy's tagger (en_core_web_sm 3.7.1 from
    Hugging Face, handed to spacy.load by its folder), eSpeak NG for words it does not know — every word is spoken;
    sherpa-onnx's Kokoro drops unknown words): 20 American and 8 British voices with the authors' grades, and the 4 Hindi
    voices reading English three ways (American or British reading, or eSpeak's Hindi rules); and **goonj-1-82M**
    (BH-Builds, Apache-2.0 — Kokoro-82M trained further on Indian speakers): 10 Indian English personas and 4
    Hindi-native ones, read the same way (the engine runs each Kokoro-family model with its own weights and voice packs).
    Two of goonj's and Indic Parler's two recommended voices are ticked when the mode opens.
  - **Parler-TTS** (parler-tts 0.2.3, transformers 4.46.1, sentencepiece 0.2.0 — 0.2.3's protobuf code needs protobuf 5,
    which the audio codec's package forbids): **Indic Parler-TTS** (AI4Bharat; 21 Indian English speakers, Thoma and Mary
    recommended; gated), **Large v1** (9.3 GB) and **Mini v1.1** (3.8 GB) with 34 named speakers each (accents not
    documented). A speaker is described in words ("Thoma speaks at a moderate pace …"; the pace from the speed); the
    text goes in pieces of ≤ 240 characters with one seed.
  - **XTTS-v2** (coqui-tts[codec] 0.28.0): 58 studio voices (accents not documented; their made-up names say nothing
    reliable — each is "a deeper / middle / higher voice" by the measured pitch of a sample) and the **163 recordings of the
    engines that clone** (below). A clip is read with librosa — torchaudio ≥ 2.9 hands decoding to torchcodec, which needs
    FFmpeg on the system.
  - **Pocket TTS** (pocket-tts 4.0.1; the package pins its model files): its 21 English voices, accents from VCTK's list
    where a voice was made from VCTK; no speed control (said). The sex of the others from the pitch of a sample. **With
    voice cloning** (the gated kyutai/pocket-tts at the revision the package pins): the 163 recordings (below).
  - **The recordings of the engines that clone** (XTTS-v2, Pocket cloning, Chatterbox and Turbo, VoxCPM2, VibeVoice, F5;
    `clone_clips()` in the generator; owner, 21 Nov 2026: "as many different variants of Indian, US and UK accents as you
    can"): the cleaned ("enhanced") recordings of kyutai/tts-voices — **the 57 voice donations Kyutai's voices file as
    Indian** (a donor whose name says India, a recording in Hindi, an Indian accent heard clearly; the five named ones
    keep their old ids, `xtts-clip-imran` …) and **VCTK's 106 speakers** with the accents, sexes and ages of VCTK's list
    (p248, p251, p376 Indian) — 60 Indian, 66 British and Irish, 21 American, 15 other, 1 not documented.
  - **MeloTTS** (MyShell, MIT; k2-fsa's ONNX conversion `csukuangfj/vits-melo-tts-en` on sherpa-onnx 2.0.2): American,
    British, Indian, Australian and its default voice — five women's voices. sherpa-onnx reads only the words of the
    model's dictionary (it spelled out or left out the others, and every digit): `spoken()` in driver.py writes numbers,
    money, times, dates and titles in words (num2words), and every other unknown word is added to a copy of the dictionary
    with **g2p_en's** pronunciation (`G2pNet`: g2p_en's predict() with its weights — importing g2p_en would download NLTK
    data, which NLTK 3.10 refuses through a proxy; the port gives g2p_en's own phonemes).
  - **Supertonic** (Supertone; package supertonic 1.3.1, MIT; models OpenRAIL-M, at the revisions the package pins):
    versions 1, 2 and 3, ten voices each (F1 – F5 women, M1 – M5 men — pitch agrees), 16 steps.
  - **Indic Tiny TTS** (sulabhkatiyar/indic-tiny-tts-english; weights CC BY 4.0, code MIT): IISc SYSPIN's two Indian
    English speakers, its own small package from the repository, run on ONNX Runtime (no PyTorch); reads ₹, lakh, crore.
  - **Qwen3-TTS** (Alibaba, Apache-2.0; qwen-tts 0.1.1): the nine speakers of the 0.6B and 1.7B CustomVoice models, and
    12 VoiceDesign voices described by sex, age and manner. **No speed control:** an instruction to speak slowly or
    faster moved the 1.7B model's pace by about 5 % (tested), and the 0.6B takes none. **VoiceDesign gives no accent in
    English**: light, mild and strong Indian accents, a South Indian one and RP all came out North American (tested).
  - **OmniVoice** (k2-fsa / Xiaomi; code Apache-2.0, model CC BY-NC): 40 voices made of its own words — sex, age and an
    accent (Indian, American, British, Australian, Canadian × young / middle-aged / older; Chinese, Japanese, Korean,
    Russian, Portuguese). **Its accents do come through** (tested: Indian first for 3 of 4 Indian voices).
  - **Bark** and **Bark small** (Suno, MIT; transformers 4.57.3): the 20 v2 presets (English and Hindi speakers — the
    Hindi ones read English with an Indian accent); sex from each preset's own reference audio (EnCodec codes decoded,
    pitch measured; a middle voice left unsaid). No speed. Very slow on a processor.
  - **Chatterbox** and **Chatterbox Turbo** (Resemble AI, MIT; chatterbox-tts 0.1.7, which pins PyTorch 2.6 — counted as
    a second PyTorch): their own voice and the 163 recordings; Resemble's inaudible watermark (Perth).
  - **Veena** (Maya Research, Apache-2.0; 3B Llama + SNAC 24 kHz, as its card decodes): Kavya, Agastya, Maitri, Vinaya.
  - **VoxCPM2** (OpenBMB, Apache-2.0; voxcpm 2.0.3): 8 described voices (the description in brackets before the text, as
    its card shows; the later parts of a long text take the first part's voice) and the 163 recordings.
  - **F5-TTS** (SWivid; f5-tts 1.1.22; code MIT, model CC BY-NC 4.0 — personal use; v1 Base, 336 M parameters, 1.4 GB with
    Vocos 24 kHz): the 162 English recordings of the engines that clone (the Hindi one is left out: its vocabulary has no
    Devanagari), each with **what is said in it** — F5 needs the words of its reference: `scripts/data/clip-transcripts.json`
    from `scripts/make-clip-transcripts.py` (Whisper large-v3 turbo, pinned; no recording is above F5's 12 s, so none is
    cut). torchaudio's file reading (torchcodec → FFmpeg) is replaced by soundfile (`wav_tensor` in driver.py).
  - **VibeVoice 1.5B** (Microsoft, MIT; its card: for research and development; Microsoft's own `vibevoice` 0.0.1 on PyPI,
    the 1.5B inference code, transformers 4.51.3; 5.4 GB; text tokenizer Qwen2.5's at a pinned revision): the 163
    recordings; no speed; about 12 GB of memory on a processor.
  - **SYSPIN** (IISc, MIT; Coqui TTS VITS, characters): Indian English woman and man. **MMS** (Meta, CC BY-NC; transformers
    VITS): its English voice.
  - **Kyutai TTS 1.6B** (Kyutai, CC BY 4.0; moshi 0.2.13, which needs PyTorch below 2.10 — its own PyTorch 2.9; 4.1 GB):
    **601 voices**, one for every recording of kyutai/tts-voices that has Kyutai's embedding for this model (the model
    takes the embedding, so nothing is recorded or analysed on the PC; the two Freesound clips are left out — the README
    gives no licence): VCTK's 106 speakers (VCTK's own list), EARS and Expresso (CC BY-NC: "personal use only", marked per
    voice — `personal` on the voice), Alba MacKenna, Unmute's voices and **228 voice donations** (CC0). The pace is the
    model's padding between words (`kyutai_bonus` in driver.py: 3 × (1 − speed), held within ±3; measured 0.62× – 1.3× of
    the normal pace, every word read back by Whisper at each). **How a recording without a description is filed**
    (`heard_accent` in the generator; `scripts/data/kyutai-voices-heard.json` from `scripts/accent-survey/recordings.py` and
    `languages.py`): a donor whose name says India → Indian ("the donor says so"); a recording in another language —
    Whisper base sure of it, 0.8 and more: 16 Spanish, 7 French (de Gaulle's appeal among them), 1 Malay, 1 Hindi — → "a
    Spanish speaker (the recording is in Spanish)", under other accents (an Indian language under Indian); an English one
    by SpeechBrain's CommonAccent when it hears one accent first by 0.05 and more ("accent heard in our test: Indian"),
    else under "accent not documented" ("accent not clear in our test (nearest: …)"). Sex: VCTK's list, the README (EARS
    p003, p031), Expresso by each speaker's pitch, the rest "a deeper / middle / higher voice" by the recording's pitch.
    57 of the donations are Indian.
- **Measured here (Linux, 4-core processor, no graphics card; every voice run was read back by Whisper small.en, its
  pitch measured with pYIN and its accent heard by SpeechBrain's CommonAccent model):** Supertonic 1 / 2 ≈ 8× faster than
  real time, 3 ≈ 2.6×; Indic Tiny ≈ 7×; MeloTTS ≈ 3.5×; MMS ≈ 2.7×; Kokoro ≈ 4×; Pocket ≈ 2×; XTTS-v2 ≈ 1.7× slower (studio
  voice), 2.6× with a clip; Qwen3-TTS 0.6B ≈ 3.5× slower, 1.7B CustomVoice and VoiceDesign ≈ 4.5×; OmniVoice ≈ 6×; Parler Mini ≈ 5.5×; Bark
  small ≈ 8× slower (13 s of speech in 100 s, after its 1.6 GB download); SYSPIN ≈ 4× faster; Kyutai 1.6B ≈ 8.5× slower
  (float32; 15 GB of memory — said in the tab); with their downloads included, Bark (full) 13.5 s of speech in 8 minutes,
  VoxCPM2 6 s in 5, VibeVoice 1.5B 8 s in 5, Veena 6 s in 7, F5-TTS 10 s in 34 (≈ 200× slower: a 4-core processor). Every
  engine was run here with its lock as the scripts make it (`python3 scripts/accent-survey/smoke.py WORK ENGINE:VOICE …`,
  21 Nov 2026). The accent of every Indian voice that runs here: the ranking below. Qwen's voices sound North American.
  Chatterbox and Turbo 5 s in 10 and 9. Not run here (tagged in the tab): Indic Parler and Pocket cloning (gated), Parler
  Large (9.3 GB, the program of Parler Mini). **The Windows script is run for real on GitHub's Windows runner** (to-do
  #13; PowerShell cannot be installed in the sandbox): "Windows offline speech" (`.github/workflows/windows-tts.yml`, by
  hand; input `voices` = a JSON list, one job per entry) runs `tests/unit/offline-tts-run.test.mjs` with
  OFFLINE_TTS_E2E=1 — the .cmd as a double-click runs it: a WAV and an MP3 per voice, each engine's packages held to its
  lock, and (without `voices`) exit code 1 for a voice that cannot be made. Linux: the same suite runs the .sh here.
  Left out (docs/BUGHUNT.md, "TTS offline"): Indic-Speak (gated; its
  inference code cannot be read without access), Maya 2 (no pinnable release; Linux and NVIDIA only), ZONOS3-Mini (an
  Indian accent with a dose; on a processor only through its C++ tool). To-do #7 (round 2's rest): F5-TTS, VibeVoice, the
  Indian voice donations for every engine that clones and the engines not run here — done; the new Indian voices
  measured until the owner stopped the survey at 104 (below; more: `scripts/accent-survey/finish-7.sh WORK --surveys`).
- **Indian accents, lightest first** (owner, 21 Nov 2026: "keep a note that shows ranked all the Indian accents in order
  of increasing Indian accent thickness … the topmost … as British sounding as possible … name the model … Don't clutter
  the page … a kind of text pop-up … when the user clicks a button"): a small button beside the accent groups opens a
  dialog (`openRanking` in `src/tools/tts-offline.ts`, `rankIndian` / `strength` / `ACCENT_WORDS` in `plan.ts`): every
  Indian voice that was measured, lightest first — #, a tick (chooses the voice as the list does), the voice and its
  model, a bar and words for the Indian accent (very light at −0.2 and below — Indian 5th – 15th of the 16 accents —,
  light up to 0, clear up to 0.25, strong above), what it sounds like otherwise (English (England), Scottish, American …);
  then, folded under one line, the Indian voices not measured, by model, with the reason (an account, a size this
  machine cannot run). **The survey of 21 Nov 2026:** 104 voices measured (192 recordings), 77 heard as Indian first;
  lightest: XTTS-v2's voices made from VCTK p251 and p248, Kyutai's and XTTS-v2's VCTK p376, XTTS-v2's voice donations
  "Indian guy" and Imran; strongest: some of Kyutai's voice donations (Aadi, Rahul) and goonj's Indian English voices.
  **Stopped there at the owner's word** (21 Nov 2026: "if there are enough top Indian accents ranked, then can we stop
  the remaining ranking altogether … without loss of any functionality") — every voice stays in the catalogue and its
  scripts; the 470 not measured are listed with the reason (`NOT_MEASURED` in the generator: copies of recordings
  already measured — Chatterbox / Turbo, VoxCPM2, VibeVoice, the rest of XTTS-v2 and Kyutai —, F5 too slow here, Bark
  and Veena stopped, Indic Parler and Pocket cloning gated). **How it is measured** (`scripts/accent-survey/`): every runnable Indian voice reads
  the same two British sentences through driver.py; SpeechBrain's CommonAccent classifier (ECAPA-TDNN on Common Voice,
  16 accents, pinned revision) scores each recording; a voice's `heard.indian` = its Indian score minus its best other
  score, averaged over the two sentences (above 0: heard as Indian first), `heard.like` = the closest other accent. The raw
  scores are committed (`scripts/data/indian-accents.json`, from `python3 scripts/make-indian-accents.py WORK`); the
  generator turns them into the catalogue's `heard`, and the unit suite works them out again from the raw scores. To
  measure again: `python3 scripts/accent-survey/run.py WORK` (hours on a processor), then the two scripts.
- **To update:** change a pin or a revision in `scripts/make-offline-tts-catalogue.py` (packages: `ENGINES`), make its lock
  again (`python3 scripts/make-offline-tts-locks.py ENGINE`), run the generator, run the engine on a short text with its
  lock (`smoke.py` above), both suites.
Tests: Kokoro 24 kHz mono, plausible length and energy, female median F0 > male + 40 Hz (Heart vs Michael), British
voice, 2× speed ≈ half the length, Piper 22.05 kHz with female above male pitch, MP3 frames, sentence progress, stop,
markdown → text.
**As built after the Nov 2026 bug hunt** (e2e 16; docs/BUGHUNT.md tab 146): Stop ends the run at once and Speak works
again right after (it stayed busy for good); the worker takes runs one after another (two shared one ONNX session) and
a cancelled run ends at its next sentence; the sentence shown is the one being heard; a system voice that fails is
said; a .txt in Windows-1252 or UTF-16 is decoded as the CSV tab does; the model download grows its buffer when a
server sends more than it announced; WAV written by the browser's own 16-bit rule (see the Audio Recorder).

**Batch 4 (owner-requested):**
- **`bc` console** — PC only, shown **inside the Scientific Calculator tab** next to the keypad calculator (owner's
  explicit request; phones show only the keypad). Engine: BusyBox's `bc` (Gavin Howard's bc, arbitrary precision,
  `-l` maths library) from our BusyBox wasm build — **BUILT** (`src/tools/bc-console.ts`, runs in the terminal worker;
  each Enter replays the session through `bc -lq` so variables/functions persist and shows only the new output;
  errors shown without breaking the session; e2e `tests/e2e/bc-console.e2e.mjs` 30).
  **Every result in a variable (to-do #10, owner, 21 Nov 2026 — done):** each number bc prints gets the next free name —
  A … Z, AA … ZZ, AAA …, as Excel names its columns — shown at the right end of its row (a click puts `$A` into the
  input); one Enter that prints several rows (a loop, `1; 2`) names each row. A later line uses it as `$A`; names are
  case-insensitive (`$a` is `$A`). `$total = 7 * 6` names a result yourself (a letter first, then letters, digits, _);
  the automatic names skip a name the user took. **A $ name is set once:** `$A = …` again, `$A++`, `++$A`, `$A += 1` …
  are refused with what it holds; a name not yet set is said. The names are our glue (`src/lib/bcvars.ts`, unit
  `tests/unit/bcvars.test.mjs` 35): `$A` is replaced by the number as bc printed it, in brackets, before bc sees the
  line — never inside strings or comments, never a bc variable (bc's capital letters are hex digits); bc's own lower-case
  variables, loops and `define` functions work as before. Text rows (`print "…"`) and obase above 16 get no name. "Clear
  session" starts the names again at A.
  **bc's own variables are $ names too (to-do #25, owner, 26 Nov 2026 — done):** "> interest=20.78 / > $interest … The interest
  variable should also be set, and the user should be able to use this interest variable as $interest subsequently." A
  variable the session has set — `interest=20.78`, `rate = 7.5` inside a line with other statements, a loop's `i++` and
  `total += i`, a global set inside `define` (not its parameters or `auto` variables), and `scale`, `ibase`, `obase` — is
  reached as `$interest` (`$Interest` too); it is put in as the variable itself, `(interest)`, so it is the value bc holds
  at that point (a later `interest = 21` is seen; a result's name keeps its number). Where a result has the same name
  (`$a` and bc's `a`), the result's name comes first and the console says so once; a $ name of a bc variable is for
  reading (`$interest += 1`, `$interest = 5` refused: change it without the $); "not set" names both ways to set a name
  and lists bc's variables with the results' names. Unit `bcvars` 79 (the substituted session also run by the native GNU
  bc), e2e `bc-console` 44.
- **Linux Terminal — owner instructions (Nov 16 2026):** include **as many BusyBox applets as possible**; when an
  applet needs a syscall WASI lacks, look for a browser-side shim that covers it (e.g. exec/fork → run another
  BusyBox instance on the same in-memory FS via a host import; identity → /etc/passwd in the FS; uname/nproc/df →
  host values) and include it; **every included applet must have its own passing test case**. Be very thorough with
  testing for this app and for all apps. Leave out only what cannot work in a browser tab (networking, mount,
  process lists, full-screen tty apps).
- **Linux Terminal** (`terminal`, Software, **PC only — owner confirmed explicitly**) — **BUILT** (see below).
  BusyBox 1.38.0 (C, GPL-2.0) compiled by us to wasm32-wasi (`wasm/busybox/build.sh` → `src/wasm/bin/busybox.wasm`,
  ~525 KB, **130 applets**); runs in a Web Worker (`src/workers/terminal.worker.ts`). Runtime (`src/lib/terminal/`):
  `vfs.ts` in-memory FS (files, dirs, symlinks, hard links, /dev/null|zero|urandom|random|full|stdin|stdout|stderr),
  `wasi.ts` our WASI preview-1 host (output cap = SIGPIPE stand-in, 60 s per-program limit, tty vs pipe, stdin
  consumption tracking, fd-3 preopen fallback, `supertools.spawn`/`ncpu` host imports), `shell.ts` our shell (quoting,
  `$VAR ${…:-…} $(…) \`…\` $((…))`, globbing, pipes run stage by stage, all redirects incl. here-docs/strings,
  `&& || ;`, if/elif/else, for, while, until, case, `{ }`, `( )`, builtins cd pwd export unset read history clear type
  which help source sh exit break continue, `tar -z/-j` turned into pipelines), `system.ts` boot (/home/user, /etc/passwd
  + group, /bin symlinks for every applet). BusyBox shims (`wasm/busybox/compat.h`, `wasi_stubs.c`): exec/spawn → host
  runs another instance on the same FS (xargs, find -exec, env, nice, nohup, flock); identity (user, uid 0, host
  "superutils"); uname; nproc; chmod accepted without effect (WASI cannot store permissions); stat adds 755/644 bits;
  own realpath; dup2 via fd_renumber; setjmp/longjmp via wasm exception handling. UI (`src/tools/software/terminal.ts`):
  colour output, history, Tab completion, Ctrl+L, multi-line paste runs as a script, drag-drop upload, file panel with
  **Upload**, per-file **Download**, folder download as .tar, click-to-cd. Left out (cannot work in a browser tab):
  networking, mount, process lists (ps/top/kill), full-screen tty apps (vi, less, top). Tests:
  `tests/unit/terminal-applets.test.mjs` (**every applet has a known-answer case; the suite fails if one is added
  without**), `terminal.test.mjs` (shell), `busybox.test.mjs` (raw module under Node WASI), `tests/e2e/terminal.e2e.mjs`.
  **As built after the Nov 2026 bug hunt** (e2e 22; docs/BUGHUNT.md tab 156, docs/WASM-AUDIT.md 153): a crashed shell
  worker (out of memory) is started again with a line that says so — its files are gone; the file panel's errors in
  words; Ctrl+C during a command says why it cannot be interrupted (a synchronous WebAssembly call cannot be reached
  without shared memory, which GitHub Pages cannot enable) and that it stops by itself after 60 s. BusyBox 1.38.0 is the
  newest release (its ash / hush are not built in). **v86** (a real Linux in an emulated PC): **left out completely — owner, 20 Nov 2026** (do not suggest it again).

Removed by the owner from batch 3: Spin the Wheel, Tambola/Housie, Secret Santa, Scoreboard.

**Wallpapers — no longer rejected (owner, 21 Nov 2026: "I changed my mind. You can use the wallpaper tab. Make a note of
this.").** Declined on 16 Nov (photo wallpapers via Wikimedia Commons / NASA, or a procedural generator); the same day the
owner added "Wallpapers from Wikimedia and Museums" and the "NASA Image Explorer" to `docs/potentials.md` (#115, #114).
They are allowed; like every candidate, built when the owner picks them, after the size check and the approval of
their data hosts.

Rejected by the owner: Typing Speed Test, Tuner, Metronome, Discount Calculator, Unit Price Compare, News Shorts
(hourly AI news summaries — considered via GitHub Actions + llama.cpp; owner declined), Local AI / LLM tab and
Key-Sentence Summariser (in-browser llama.cpp/WebLLM with ~1.7B model — owner declined), and from `docs/potentials.md` (Nov 16 2026): Chess Board + Analysis (Stockfish),
Python/JS Linter & Formatter (Ruff/Biome), Offline Translation (Mozilla Bergamot); and (20 Nov 2026) **v86** — a real Linux
in an emulated PC, for the Terminal or a tab of its own: "leave out V86 completely"; and (20 Nov 2026, to make room for
apps used more often) **Speech to Text** — removed from the site — with **Auto Subtitles** (potentials #13).
Not added because a PC-only tool already covers them: Video Trimmer, Video → MP3, Audio Cutter (FFmpeg),
Image Converter (Batch Images). Optional "nice to have" ideas not requested: GIF maker, screenshot
beautifier, palette extractor, image compare, tone generator, white noise, pace calculator, recipe scaler,
breathing guide, ICS creator, TOTP, subnet/chmod calculators, YAML↔JSON, cron explainer, SVG optimiser,
favicon generator.

The owner's original items b) "YouTube clip creator" and h) "YouTube downloader" are merged into
**YouTube Clip** (agreed — they are the same job).

### Deliberately left out (owner agreed)
Currency converter/live rates, cloud speech-to-text, notes/to-do (needs state), income-tax calculator
(rules change yearly), speed test, IP lookup, weather, translation, maps, URL shortener.

---

## 3. Per-tool requirements and design

### Image Editor
Upload → edit → **Save** downloads the file. Crop (free + aspect presets), rotate 90°, flip, straighten,
resize, brightness, contrast, exposure, saturation, vibrance, hue, temperature, tint, sharpen.
**Reduce file size**: MozJPEG / WebP / PNG (OxiPNG) with quality slider, live output size, and a
**target size** mode (binary search on quality, e.g. "under 200 KB"). Strip EXIF/GPS. Share button on
mobile (Web Share) so iPhone users can save to Photos. Large photos (>16 MP) are processed in wasm
memory, not canvas (iOS canvas limit).
**As built after the Nov 2026 bug hunt** (`src/tools/image-editor.ts`, geometry `src/lib/editor-geom.ts`; unit
`tests/unit/editor-geom.test.mjs` 6, e2e `tests/e2e/image-editor.e2e.mjs` 37): the live preview and the adjustments,
geometry and sharpening are imgproc.wasm's; **resizing on export is @jsquash/resize** (Squoosh's Lanczos-3 in linear
light, premultiplied alpha; in the codec worker — docs/WASM-AUDIT.md 109). Straightening keeps the largest centred
rectangle of the picture's shape without an empty corner (k = min(w / (w·cos + h·sin), h / (w·sin + h·cos))); the size
boxes take whole numbers 1 – 16,384. JPEG export puts a transparent picture on white (the codec worker, for every tab);
WebP and PNG keep transparency. **Batch Images** (`src/tools/batch.ts`, e2e 21): the same resize; sizes and the scale
(0 – 400 %) checked; Stop; files that cannot be read listed under the results. The shared result list
(`resultList` in `src/lib/imgtools.ts`) gives a second result of one name " (2)" (zip downloads keep every file).

### Passport Photo (India first)
Camera (owner, Nov 16 2026: **on phones use the phone's camera, on PC use the webcam** — one "Use camera" button opens
the live camera with getUserMedia on both: phone front/selfie camera by default + "Switch camera" for the back camera;
PC webcam; oval face guide, 3-second timer, selfie view un-mirrored) or upload (the picker does not force the camera: with
`capture` a phone opens only the camera, so a photo already taken could not be chosen — fixed 20 Nov 2026). **Busy real-world backgrounds (house, furniture, walls, people) are fully replaced** by the
preset's required colour (segmentation + guided-filter matte), never just lightened. Background → pure
white via MediaPipe `selfie_multiclass_256x256` mask refined by `imgproc` guided filter at full
resolution. Auto-framing from MediaPipe face landmarks (chin, eyes, crown estimate). Output JPEG at
300 dpi with DPI metadata, optional max-KB target, and a 4×6 in / A4 print sheet with copies.
Presets — **owner request: as many countries as possible, with background-colour rules, not just sizes.**
Data lives in `src/lib/passport-specs.ts` (36 presets: India ×4 first, then Americas, Europe, Asia-Pacific,
Middle East & Africa). Each preset records print size (mm), head height (chin-to-crown, mm) where published,
**required background colour** (+ accepted alternatives; the tool fills exactly that colour — e.g. UK = cream or
light grey, France = light blue/grey and *white is forbidden*, most others white), digital upload limits (px, KB)
where published, and notes. Custom size + background picker (white, off-white, light grey, cream, light blue, blue,
red). Only rules known with confidence are included; the UI tells users to confirm with the official site.
Unit test checks every preset is well-formed.
Note shown to user: some agencies reject digitally altered photos; lighting on the face matters.
Wayland/X11 is irrelevant for cameras.
**As built after the Nov 2026 bug hunt** (e2e `tests/e2e/passport.e2e.mjs` 25): a photo without a face hides the result
and says why (the newest photo wins); Cancel ends the camera's countdown; camera errors in words (`src/lib/camera.ts`,
shared with the QR scanner and the Photo Dictionary); the custom size is 10 – 150 mm; the online-upload copy is
resized with @jsquash/resize.

### Photo & Signature Resizer — as built after the Nov 2026 bug hunt
(`formphoto` in `src/tools/formphoto.ts`, presets and `kbRange` in `src/lib/form-specs.ts`; unit
`tests/unit/form-specs.test.mjs` 80, e2e `tests/e2e/formphoto.e2e.mjs` 47.) **KB limits are read the strict way**:
portals differ in what a KB is, so the file is at most maxKB × 1,000 and at least minKB × 1,024 bytes (both readings
pass; 50 – 50 KB, where they leave no room, is 50,000 bytes); the result line names the bytes. Order: crop (imgproc;
signatures, thumbs and declarations cleaned to white paper first) → @jsquash/resize to the exact pixels → MozJPEG at the
highest quality under the maximum → the dpi into the JFIF header (`encodeInRange`, shared with the Passport tab; the
size is judged with it) → JPEG comment segments up to the minimum (`m_jpeg_pad`, exact to the byte). A file that cannot
get under the maximum is not downloaded on its own (reason + "Download anyway"). Width and height 10 – 5,000 px, each
box refused with its own reason; the frame follows the boxes while they hold a valid size (the face is found once per
photo); the newest photo or kind wins.

### Background Remover — as built after the Nov 2026 bug hunt
(`bgremove` in `src/tools/bgremove.ts`, `personMask` in `src/lib/segment.ts`; e2e `tests/e2e/bgremove.e2e.mjs` 31.)
MediaPipe's selfie multiclass model → imgproc's person mask (hair + skin + clothes, accessories only next to the
person) → guided-filter matte at full size → transparent PNG, a colour (five swatches with a pressed state, or any
colour), a blurred background, or another photo (cover-cropped, resized with @jsquash/resize when saved). A mask
holding less than 0.3 % of the picture is "No person was found" (Save refuses with that reason); the status line says
how much of the photo the person fills. The newest photo and the newest background photo win. People only — objects
and animals would need another model (docs/WASM-AUDIT.md, 114).

### Blur & Redact, Watermark, Text on Image, Collage — as built after the Nov 2026 bug hunt
- `redact` (e2e 47): Save is refused while faces are still being looked for (it would save every face visible); the
  newest photo wins; boxes drawn during the search are kept; a failed search is said in the status line.
  **Every face at once, or only the faces chosen (to-do #15; owner, 26 Nov 2026: "a toggle to find all faces and redact,
  or … selectively choose only that face he wants to redact … any number of faces manually to redact and undo them, or
  select all the faces in one shot"):** a switch **"Redact every face found"** — on (the default, as before): every face
  hidden when it is found; off: the faces are found and outlined, none hidden until chosen; it keeps its setting for
  the next photo (while the page is open), and flipped it does the same to the photo shown. A tap (click, Enter) on a
  face hides it, another shows it again (`aria-pressed`); **"Redact all faces"** / **"Show all faces"** in one go; boxes
  drawn by hand stay as they are. **Undo** (and Ctrl+Z / ⌘Z) takes back the last change, step by step, back to how the
  photo began — taps, all / none, the switch, a box drawn, "Remove my boxes" (a box drawn during the face search keeps
  its Undo: the faces are added to what Undo brings back). The line under the photo: "6 faces found · 2 hidden · 1 box
  of your own"; Save saves what is shown. e2e: a group photo of six faces, black bars — the saved file's pixels at each
  face (hidden or the photo's own) with the switch on and off, two taps and one taken back, Undo and Ctrl+Z, all and
  none, Undo to the beginning; the switch kept for the portrait and undone there; phone touch targets.
- `watermark` (e2e 19): the preview is the first photo that opens; "Clear photos"; empty text refused; photos that
  fail are listed under the results; the saved photos' logo resized with @jsquash/resize.
  **The diagonal, and PDFs and Word documents (to-do #17; owner, 26 Nov 2026: "a watermark-style option; the watermark should
  be from the bottom left to the top right, diagonally right across the picture … I should be able to upload a PDF or a Word
  document, and the style of the watermark chosen should be applied to every page of this PDF or Word document"):**
  - **"Diagonal"**, a position beside the nine and "Tiled": one mark from the bottom left to the top right, turned by the
    picture's (or page's) own diagonal (atan(height ÷ width) — steeper on a tall photo), centred, as large as the diagonal
    holds inside the margin (the glyphs' own box, turned, touches it on the side that limits it); "Length along the
    diagonal" (20 – 100 %) takes the Size slider's place. Text or logo. The geometry of every document mark is
    `src/lib/wmlayout.ts` (`placeMarks`: the nine positions from the edges, the tiles, the diagonal — sizes a share of the
    page's shorter side, as on a photo; unit `wmlayout` 49).
  - **"Add PDFs or Word documents"** beside "Add photos": every page gets the mark as chosen, each page by its own shape
    (/Rotate and size); the preview shows the first document's first page (a PDF exactly as the file gets it; a Word page
    as Word will draw the mark, the page's own text left out). **PDF** (`markPdf` in `src/lib/docmark.ts`, MuPDF, as the
    PDF Watermark tab): drawn into each page's own content under an ExtGState for the opacity; the pages' text stays text.
    Text in Sans, Serif and Mono is vector text in PDF's standard fonts (Helvetica, Times-Roman, Courier; its glyph box
    measured from MuPDF's own drawing of it); Meme (Anton), Script and other scripts are a picture of the text made by the
    browser at up to 300 dpi; the shadow as on a photo — under vector text a picture of the same glyphs drawn by MuPDF and
    blurred by imgproc.wasm; a logo as chosen, with its transparency. A password is asked for (the shared prompt of the
    PDF tabs, `passwordAsker` in `src/lib/pdfui.ts`); the copy has none, and a signed PDF is said to lose its signature.
    **Word** (`markDocx` in `src/lib/docxmark.ts`; .docx and .docm; the old .doc and password-protected files are sent back
    with what to do): Word's own watermark — VML shapes in the headers, as Design → Watermark writes them (a text path:
    the font — Impact, Arial, Georgia, Courier New, Segoe Script for the tab's five —, colour, opacity, Word's shadow, which
    is not blurred; a logo as a picture with its opacity in its transparency), behind the text. **Every section gets a
    header part of its own for each header that shows on its pages** (default; first page with "Different first page";
    even pages with "Different odd and even pages"): a section that used the one before it ("Link to previous") gets a
    copy of it, so each mark is placed for its own page shape and nothing else in the headers changes; the mark goes at
    the start of the header's first paragraph (no new line in the header). One mark is named as Word names its
    watermarks (PowerPlusWaterMarkObject, WordPictureWatermark — Design → Watermark → Remove takes it away); tiles are
    shapes of their own; an earlier watermark is replaced. 7-Zip (7z-wasm) takes the zip apart and makes it again —
    `[Content_Types].xml` first, no folder entries (`exact` in the 7-Zip worker); the browser's DOMParser and
    XMLSerializer edit the XML. **Found with LibreOffice:** it keeps one shape of a `w:pict` (each shape is a run of its
    own); it sizes a text watermark by its width with its own line height (its letters taller than Word's) and grows it
    down from a top given in points — so a mark in the page's middle is centred by alignment, as Word writes its own.
    White text on a document: "shows only by its shadow" (or "does not show on a white page" without one).
  - e2e `watermark-docs` 57: photos of three shapes (angle within 1.5°, centred, the glyphs' turned box inside the margin
    reaching 97 %+; 50 % → half; a 5 : 1 logo's pixels as the fit worked out in the test); a PDF of five pages of four
    shapes, two turned by /Rotate and one with its box away from 0, 0, read back by MuPDF (the mark along each page's own
    diagonal, centred, inside the margin; the pages' text and the mark still text; tiled in every quarter; bottom right
    at the margin; the shadow; Meme as a picture; a password-protected PDF); `tests/fixtures/docs/sections.docx`
    (`scripts/make-docx-fixture.py`: four sections, A4 portrait and landscape and US Letter, own, linked, first-page and
    even-page headers, a table at the top of a header) read back by **python-docx** (every header a page shows has one
    mark; the headers' and the body's text as they were) and drawn by **LibreOffice** (all six pages, each along its own
    diagonal; tiled; a logo); watermarked again → replaced; the old .doc and a file that is no Word document said.
  - **The first page, the cover, with or without the mark (to-do #34; owner, 27 Nov 2026: "in the Watermark app for uploaded
    documents only, have an option to include (or not) the watermark on the first page or cover page..")**: a switch
    "Watermark the first page (the cover) too" under the documents — there only when documents are added, on by default
    (every page, as before), kept for the next document while the page is open. Off: a **PDF's** page 1 is left exactly as
    it was (`o.cover` in `markPdf`; a PDF of one page is refused with the reason; the preview shows page 2 and says so). A
    **Word document's** first section gets Word's own "Different first page" (`w:titlePg`, in its place among the
    section's properties) where it had none, and the cover a header of its own — a copy of the header page 1 showed —
    and a footer of its own — a copy of the footer page 1 showed, its page-number field too —, both without the mark; a
    first-page header or footer that was stored but not in use (Word keeps them when "Different first page" is switched
    off) stays off page 1, and a later section that took its first-page footer from section 1 keeps the one it had
    (pinned by a reference of its own; its headers have their own copies anyway). Where section 1 had a different first
    page already, its first-page header is left without the mark (an earlier watermark taken out). e2e `watermark-cover`
    40 — MuPDF: page 1 drawn exactly as the original's, pages 2 – 5 along their diagonals; python-docx and LibreOffice on
    `sections.docx` and `tests/fixtures/docs/cover.docx` (`scripts/make-docx-fixture.py`: a footer with a page number,
    a first-page header and footer stored but not in use, a later section taking them); a document marked whole, then
    with the cover left out (its earlier mark taken out), then whole again.
- `caption` (unit `textwrap.test.mjs` 18, e2e 14): `wrapLines` in `src/lib/textwrap.ts` breaks an over-long word
  (a web address, Chinese / Japanese without spaces) between grapheme clusters; text is made smaller until each block
  is at most 45 % of the height.
- `collage` (e2e 19): the saved photos resized with @jsquash/resize; an A4 JPEG says 300 dpi.
- `signature` (Signature Maker, `src/tools/signature.ts`, e2e `tests/e2e/signature.e2e.mjs` 24): draw (strokes kept in the
  pad's CSS pixels and scaled with the pad, so a narrower window or a turned phone keeps the whole signature), type (the
  three OFL handwriting fonts are fetched when "Type" is chosen — the pad needs none) or a photo (imgproc `inkToAlpha`;
  the newest photo wins; blank paper: "No ink was found in the photo"). The ink colour is the colour of the whole
  signature, strokes drawn before it was chosen too. The photo from a file or the camera (phones: the back camera;
  PCs: the webcam — §3 "Camera in every tab that takes a picture"); the picker does not force the camera.

### Social Media Sizer — BUILT (potentials #92; owner, 21 Nov 2026; built 4 Dec 2026 — the last of group 3 of the suggested order)
(`socialsizer` in `src/tools/socialsizer.ts` + `.css`, the sizes and the crops `src/lib/socialsizes.ts` (no DOM); unit `tests/unit/socialsizes.test.mjs` 47,
e2e `tests/e2e/socialsizer.e2e.mjs` 68 (+ the camera sweep's entry); fixtures `tests/fixtures/social/` — the astronaut's portrait pasted into made-up
photos at known places, a checkered block as the busiest part, `truth.json` — made by `python3 scripts/make-social-photos.py`.) The owner's words
(potentials #92): "one photo → every size at once — WhatsApp DP, Instagram post (square and 4 : 5), story, carousel slices and the 3 × 3 grid, YouTube
thumbnail, LinkedIn and X banners — the crop following the faces; each picture saved, or all as a .zip".
- **The sizes** (`SIZES`, Dec 2026 — the platforms' help pages and the usual guides agree): WhatsApp — profile photo 640 × 640 (shown in a circle),
  status 1080 × 1920; Instagram — posts 1080 × 1080, 1080 × 1350 (4 : 5) and 1080 × 1440 (3 : 4, the profile grid's own shape since January 2025), story /
  reel 1080 × 1920, profile photo 320 × 320, **a carousel** (one picture across 2 – 10 slides of 4 : 5, 1 : 1 or 3 : 4 — as many as the photo's shape
  holds at first) and **a profile grid** (one picture across 1 – 3 rows of three 3 : 4 tiles); YouTube — thumbnail 1280 × 720 under 2 MB; LinkedIn —
  background 1584 × 396, post 1200 × 627, profile photo 400 × 400; X — header 1500 × 500, post 1600 × 900, profile photo 400 × 400; Facebook — cover
  851 × 315, profile photo 320 × 320.
- **Where each crop goes** (`cropFor`): **on the faces** — BlazeFace on the whole photo and on tiles (the Blur & Redact tab's `detectFaces`, on a copy of
  at most 2,000 px) — the largest crop of the size's shape, across on the faces' middle, down a little low so that they stand a little above the crop's
  middle as a portrait is framed, never so low that the top face's hair is cut where the crop could hold the faces with it, and never so that a face or a
  chin is cut where it could hold them without (`onFaces`); **a profile photo** head and shoulders — a square of 3 face boxes of the largest face (or the
  faces of a group with room round them), the faces a little above the middle (`roundFrame`); **no face**: the busiest part — imgproc.wasm's
  `p_busy_window` (gradient energy, the Wallpapers'), on a 480-px copy, for each shape; a flat picture: the middle.
- **A card a size** (by platform; the platforms chosen as chips, kept while the page is open): the crop as the size will show it — a profile photo's
  circle, a story's top and bottom under the app's buttons, where a profile photo covers LinkedIn's and X's banners (roughly), a carousel's joints and
  slide numbers, a grid's tiles with **the order they are posted in** (1 first — the bottom right: Instagram shows the newest post at the top left);
  its pixels, what the platform does with it, "On the faces." / "On the busiest part." / "Placed by you."; **"Enlarged 2.2 ×"** where the photo has
  fewer pixels there than the size (more than 1.15 ×); a carousel's slides and shape, a grid's rows.
- **Adjust** (a dialog; full screen on phones): the photo with the crop on it (the platform's circle, the joints) — dragged (mouse or finger), moved by
  the arrow keys (Shift: further), zoomed by + and − or the slider (100 – 500 %, a profile photo's to 1,000 %), **Back on the faces**; the card follows.
- **Saved:** each picture cut from the photo (kept at most 4,320 px long — a 3 × 3 grid's 3,240 × 4,320), its rows copied, made the size's exact pixels by
  Squoosh's Lanczos (the codec worker), MozJPEG at 90 (YouTube's: lower until under 2 MB); named `<photo>-<size>-<w>x<h>.jpg`, a slide
  `…-carousel-2-of-3-…`, a tile `…-grid-post-1-of-9-…`. **A PC:** one picture downloaded, a carousel's or a grid's a .zip, **Save all (.zip)** with a
  folder a platform. **A phone:** the share sheet — ten pictures at a time (Chrome on Android takes no more), the first in the tap where the browser still
  counts it as one, else "Share the picture(s)" — a tap of its own —, "Share pictures 11–20 of 27" for the rest. Nothing is stored or sent.
- **Lazy:** at open the tab's code (20 KB, 4 KB of styles); imgproc.wasm, MediaPipe and BlazeFace with the first photo, the codec worker with the first
  save, fflate with the first .zip. A photo under 100 px a side is refused; the newest photo wins (one chosen while the faces are looked for).
- **Measured** (e2e): both faces of the group photo found inside their portraits; every crop of its size's shape, inside the photo, holding the faces;
  every saved picture exactly its pixels, of its crop (mean luma within 2 of 255 of the photo's crop drawn the same size; a centred crop 25 – 40); each
  of a carousel's three slides its third; a grid's tiles in their posting order; Save all: 28 pictures in six folders, each of the pixels its name says;
  no face: every crop holding the checkered block; on a phone 27 pictures shared ten at a time, each once.

### EXIF / Photo Info — as built after the Nov 2026 bug hunt
(`exif` in `src/tools/images.ts`; shaping `src/lib/photoinfo.ts`, engine `src/lib/exiftool.ts` in
`src/workers/exiftool.worker.ts` + `src/lib/exiftool-client.ts`; unit `tests/unit/exiftool.test.mjs` 87 — needs
`apt install libimage-exiftool-perl` for the native reference; e2e `tests/e2e/exif.e2e.mjs` 33.) **ExifTool 13.42**
(`@uswriting/exiftool`, Perl on zeroperl; `public/vendor/exiftool/zeroperl.wasm`, 25 MB / 7.6 MB gzipped, fetched with
the first photo, one job at a time in its worker, ended on leave). Reading: `-json -G1 -a -c %+.8f -m`; the summary
cards (location with decimal and DMS and an OpenStreetMap link, camera, exposure), "This photo gives away: …" (place,
date, camera or phone, serial numbers, names, people, an embedded preview, software, descriptions), every tag by
group; a broken GPS block or 0, 0 is no position. "Save without metadata": `-q -q -m -all= --icc_profile:all
-tagsfromfile @ -orientation -jfif:all` — the file keeps its format and its picture's bytes; the result is read
again (a position left would be refused); formats ExifTool cannot write are re-saved as JPEG. A file that is no
picture is named for what it is.

### Cartoonizer ("Prisma-like") — BUILT (`src/tools/cartoon.ts`, e2e `tests/e2e/cartoon.e2e.mjs` 45, `cartoon-detail.e2e.mjs` 10)
Two engines, picked with a "Filters | AI art styles" switch; tiles show live thumbnails of the user's photo / the style.
- **Filters** (own C in `imgproc.wasm`, instant): Cartoon (bilateral smoothing → DoG edge lines (Winnemöller, τ≈0.985)
  → k-means colours; settings: colours, ink lines, smoothing), Oil paint (Kuwahara; brush size), Watercolour (abstraction
  + pigment pooling at wash edges + paper fibres; no settings), Pencil sketch and Colour pencil (colour dodge + graphite
  shading in dark areas; stroke softness), Comic (posterise + 45° halftone dots + DoG lines; dot size). XDoG thresholding
  was dropped: it inked every pixel darker than ~75 % grey (black blobs), DoG lines ink only real edges.
  Filter sizes are tuned for ≤ 1000 px and scale with larger images (`scale` arg in C), so the full-size save
  (≤ 4000 px PC, ≤ 2400 px phone) looks like the 1200 / 900 px preview (e2e: 2400 px save vs preview, mean diff < 20).
- **AI art styles**: Magenta *arbitrary image stylization* (Ghiasi et al. 2017, Apache-2.0) on TF.js 4.22 in a worker
  (`src/workers/style.worker.ts`, wrapper `src/lib/style-transfer.ts`). Backend order: **WebGL** (GPU via
  OffscreenCanvas; `WEBGL_CONV_IM2COL` off — im2col of the last 9×9 conv needs a 13033² texture) → **WebAssembly**
  (`@tensorflow/tfjs-backend-wasm`, XNNPACK C++ → wasm, SIMD; files in `public/vendor/tfjs/`) → CPU. Software WebGL
  (SwiftShader/llvmpipe, e.g. headless or no GPU driver) is detected and skipped: WebAssembly is ~15× faster there.
  `#/cartoon?backend=wasm|webgl|cpu` forces one (diagnostic; the e2e suite checks WebGL and WebAssembly give the same
  picture, mean diff < 4). 8 built-in styles are **drawn procedurally at run time** (`src/lib/style-art.ts`, canvas 2D,
  deterministic PRNG — Night swirls, Mosaic, Stained glass, Cubist, Ink wash, Impressionist, Flames, Pop art; no
  copyrighted art shipped); "Use your own painting as the style" adds any image. **Strength** (default 70 %) blends the
  style vector with the photo's own (Magenta's interpolation; 0 % ≈ the photo). Size 512 / 1024 / 1600 px on PC
  (1024 default on a real GPU, 512 on CPU paths), 512 / 768 on phones; the result is saved as shown (JPEG).
  "Hold to compare" (pointer, or Space / Enter held) shows the original. Measured: 512 px ≈ 6 s on WebAssembly (sandbox CPU).
- **As built after the Nov 2026 bug hunt** (e2e 45): a see-through photo or painting is put on white first (`onWhite`
  in `src/lib/imgio.ts`); one AI painting at a time — a change meanwhile waits and only the newest settings follow;
  Save in AI mode gives only a painting made with the current photo, style, strength and size (else the reason).
- **Finer, more detailed results (to-do #16; owner, 26 Nov 2026: "The Cartoonizer app's output is too coarse-grained. Make it
  more fine-grained with more detail, more like the Prisma app"; the models at Claude's discretion):**
  - **Why it was coarse:** the AI styles painted at 512 px on a processor (1024 on a real graphics card) and saved at that
    size; the network paints strokes of a fixed size in pixels, so a small painting has big strokes. The filters were
    tuned for 1000 px pictures, with ten colours.
  - **AI styles — "Brush strokes"** (in place of Size): Finest 4096 px (PC), Fine 2048 px (phones 1536), Medium 1024, Bold
    512 — never above the photo's own size; the painting is saved at that size. Defaults: Fine on a real graphics card,
    Medium on WebAssembly and the CPU. **Above 1024 px (768 on phones) the picture is painted in tiles** of 512 px
    overlapping by 96, blended linearly (`tiled` in `src/workers/style.worker.ts`), with the progress in the status line:
    the transformer normalises every layer by its features' mean and variance over the whole picture (conditional
    instance norm), so a tile normalised by its own statistics differs from its neighbours — **the whole picture is run
    once at 1024 px for those 26 statistics, and every tile is run with them fed to the graph in place of its own**
    (TF.js executes from fed intermediate nodes). Measured: tiles with their own statistics left visible bands; tiles
    fed the statistics of the whole picture at their own scale give the one-pass painting back (e2e: 0.9 of 255 and
    less); fed them at a smaller scale they are seamless and keep the style, the strokes as fine as the tiles' scale.
    Time on this sandbox's processor (WebAssembly, one thread): Medium (1024 × 740, one pass) 14.9 s, Fine (1800 × 1300,
    15 tiles) 77.7 s; a graphics card does it in seconds. `#/cartoon?tiles=same` (diagnostic) paints in tiles at every size with the statistics at the
    painting's own size — the suite compares that with the one-pass painting.
  - **Filters — "Detail"** Fine (the default) / Medium / Bold: the size (2000 / 1000 / 600 px) a filter's lines, brushes and
    smoothing are drawn for — the preview and the full-size save scale alike; Colours 14 by default (4 – 32). Two fixes
    in imgproc.wasm made the save look like its preview at fine detail: the line finder's blur is an exact Gaussian below
    σ 3 (`gauss_exact_f`: the three-box approximation cannot go below σ ≈ 1.4), and the colour quantiser starts from the
    luminance quantiles of the picture, not from pixels picked by index (each size started elsewhere and could settle on
    other colours) — the save against its preview, measured on the astronaut: 9.5 → 2.0 of 255.
  - **Measured** (e2e `cartoon-detail` 10; "detail kept" = the correlation of the edges, Sobel magnitudes, of the result
    and of the photo at the photo's size): AI style on a photo of a book page (1800 × 1300) — Fine 0.147 against Bold 0.045
    (the page readable through the strokes at Fine, blobs at Bold — the style's own strokes carry most of a painting's
    edges); Cartoon filter at 1200 px — Fine 0.946 against Bold 0.888.
  - **How cartoony, in grades (to-do #33; owner, 27 Nov 2026: "In the Cartoonizer app, in the cartoon filter, have some kind
    of gradation selection as to less cartoony or more cartoony.")**: "How cartoony" above the Cartoon filter's settings —
    **Subtle** (32 colours, ink lines 0.4, smoothing 1, Fine detail) · **Light** (20, 0.7, 2, Fine) · **Medium** (14, 0.9, 2,
    Fine — the filter's old defaults, lit at first) · **Strong** (8, 1.3, 3, Medium detail) · **Extreme** (5, 1.8, 5, Bold):
    fewer colours, darker and thicker ink lines and more smoothing grade by grade (`GRADES` in `src/tools/cartoon.ts`; no
    engine change). A grade moves the sliders and Detail to its values (the line under it names them); a slider or Detail
    moved afterwards makes a mix of your own (no grade lit) until a grade is picked again; the grades are the Cartoon
    filter's only. **Measured** (e2e `cartoon-grades` 23, from the results the tab shows): the difference from the photo
    (coffee 6.2 → 8.5 → 10.3 → 13.8 → 18.2; astronaut 5.8 → 21.5), the share of flat areas (73 → 91 %; 74 → 87 %) grow and
    the photo's edges kept (0.945 → 0.694; 0.968 → 0.788) fall from each grade to the next; Extreme saved at full size as
    its preview; a phone's grade buttons 44 px.
  - **Anime looks (offered 26 Nov 2026; built at the owner's word of 28 Nov 2026, "finish off the small choices"):** a third
    kind beside Filters and AI art styles (`src/lib/anime.ts`, worker `src/workers/anime.worker.ts` + `src/lib/anime-client.ts`;
    unit `anime` 28, e2e `cartoon-anime` 25). **AnimeGAN v2**'s **Hayao**, **Shinkai** and **Paprika** (Asher Chan /
    TachibanaYoshino — free for non-commercial use: personal use) and bryandlee's **face portrait v2** (MIT), each an ONNX graph
    of 8.6 MB (vumichien's and akhaliq's conversions on Hugging Face, pinned by SHA-256 in `scripts/assets.json`), run by ONNX
    Runtime Web (the app's copy, one thread) in a worker; a look's graph is fetched from this site the first time it is chosen,
    with its progress ("Fetching the Hayao look (4.3 of 8.6 MB, once a visit)…"), and the two used last are kept for the visit.
    **The picture in and out as the looks' own code makes them** (imgproc.wasm's C, `p_anime_in` / `p_anime_out`: RGB as
    v / 127.5 − 1 in single precision, the last row and column repeated to a multiple of 8; (y + 1) × 127.5 held to 0 … 255 and
    truncated, the padding cut off). **Size** — 1,536 / 1,024 / 512 px on a PC (1,024 at first), 1,024 / 768 / 512 on phones
    (768) —, never above the photo's own; the face portrait at 512 px at most (its export fixed 512 × 512: a smaller picture is
    padded by its edges). **Strength** mixes the drawing with the photo (imgproc's composite) without drawing again; Hold to
    compare; the tiles show what each look makes of the coffee photo and the astronaut's face (`public/data/anime/`, 160 px,
    fetched when the kind is first chosen). Save gives the drawing shown (`<photo>-anime-<look>.jpg`, JPEG 90), and is refused
    with what to do while a drawing is under way; a graph that cannot be fetched is said and fetched at the next try; leaving
    the tab ends the worker (the graphs with it). Nothing of it is fetched before the kind is chosen.
    **Measured:** ONNX Runtime Web gives native ONNX Runtime's pixels — a 100 × 66 crop of the coffee photo (no multiple of
    8: the padding) through each look, the scene looks within a step of rounding (unit; `tests/fixtures/anime/`, `python3
    scripts/make-anime-reference.py` — `pip install onnxruntime`); the face portrait within a few steps of 255: its export
    normalises each layer over all its values at once (8.4 million in a 512 × 512 picture) and ONNX Runtime Web's
    InstanceNormalization adds them up less exactly than the native one (its first layer 0.4 % off; native ONNX Runtime agrees
    with itself to 1, all optimisations on or off). In the browser the whole coffee photo at 600 × 400 (Hayao) and the
    astronaut (the face portrait) against native's, 20 px block by block (`blocks.json`); Hayao at 600 × 400 in about 8 s on
    this sandbox's processor.
  - **Looked at, not added:** White-box Cartoonization (a TensorFlow model — a cartoon look of its own). Real paintings as
    styles (public-domain Van Gogh, Hokusai …) would look more like Prisma's; Wikimedia is not reachable from this sandbox,
    and the built-in styles stay drawn by the page.

### Image to SVG — BUILT (potentials #1; owner's pick of 27 Nov 2026 — group 3 of the suggested order)
(`tosvg` in `src/tools/tosvg.ts`, the pipelines `src/lib/vectorize.ts` (no DOM) in `src/workers/vector.worker.ts` + `src/lib/vector-client.ts`; the
engines VTracer 0.6.5 (our vtracer.wasm — §5.1v), Potrace 1.16 (esm-potrace-wasm) and imgproc.wasm's `flat.c`; unit `tests/unit/vector.test.mjs` 65,
e2e `tests/e2e/tosvg.e2e.mjs` 25 (+ the camera sweep's entry); fixtures `tests/fixtures/vector/` by `python3 scripts/make-vector-fixtures.py`.) The
owner's words (potentials #1): "trace a logo, signature or scan into vectors".
- **Colour** (VTracer: each colour a shape, stacked, or cut out of one another): four kinds — **Logo** (colour detail 6 bits, gradient steps 16,
  specks under 4 px left out, curves), **Drawing** (7, 10, 6), **Photo as a poster** (8, 6, 10, corners from 75°), **Pixel art** (every colour, the
  pixels' own edges) — and the sliders (colour detail, gradient steps, specks, corners), the edges (curves, straight lines, pixels), "cut the shapes
  out of one another". The long side traced at most 1,600 px.
- **Black and white** (Potrace): a threshold (by hand or **Otsu's**), or **"a photo of paper"** (a signature, a page: imgproc's document clean-up
  finds the ink however the light falls, then 128 — measured on a signature photographed on paper lit unevenly: the ink traced overlaps the stroke
  as it was drawn by 86.9 %, Otsu's one threshold 39.2 % — the shadow turns to ink); invert; specks; smoothness (alphamax 0 – 1.33); curves joined
  (opticurve); the ink colour (the SVG's fill). The long side traced at most 3,000 px; the paper see-through.
- **The tab:** a picture (or the camera; Paste image); the picture and the SVG side by side, the shapes, the SVG's size and the threshold under it;
  every change traced again (the newest wins); **Download SVG** (the picture's name), **Copy SVG code**, **Save PNG** (as the picture, twice, four
  times, 2,048 px wide). A picture chosen in one kind is traced at the other kind's size when the kind changes. Nothing at open: the worker, VTracer,
  Potrace and imgproc with the first picture.
- **Measured:** VTracer's SVG byte for byte the native tool's (built on musl — on glibc its trigonometry differs in the last digit now and then, and
  a corner of a photo's path with it), on a logo, pixel art, photos and black and white; Potrace's paths the native potrace 1.16's; the logo's
  pixels inside its shapes 100 % in the colour drawn (99.3 % of all — the rest on its edges, a pixel either way), drawn by librsvg; pixel art's 576
  pixels back exactly.

### Clipart Maker — BUILT (potentials #117; owner, 26 Nov 2026; built 28 Nov 2026 — group 3 of the suggested order)
(`clipart` in `src/tools/clipart.ts`, the pipeline `src/lib/vectorize.ts` (`clipParts`, `cutMask`), the styles `src/lib/clipart.ts` (no DOM), the
worker `src/workers/vector.worker.ts`; unit `tests/unit/vector.test.mjs` (with Image to SVG), e2e `tests/e2e/clipart.e2e.mjs` 31 (+ the camera
sweep's entry).) The owner's words: "a new clipart maker app. User should be able to upload a picture and you should convert the picture into a
clip art as best you can."
- **The subject cut out:** U²-Net small (**u2netp**, rembg's model, Apache-2.0, 4.6 MB in `public/models/u2netp`, fetched from this site with the
  first photo, once a visit, with its progress) on ONNX Runtime Web, its input and output as rembg makes them (imgproc's `p_u2_planes` /
  `p_u2_mask` — held to rembg's own steps in Python: the subject overlaps by 99.2 – 99.99 %), on the photo at most 1,024 px; refined by imgproc's
  guided filter; islands and holes under 0.2 % of the picture taken in. A mask holding less than 1 % of the photo found nothing: the whole photo
  is used, and said.
- **From the photo's own pixels:** the subject's box taken from the photo (not the 1,024 px copy) at the clip art's size — 1,024 / 800 / 640 px for
  Fine / Medium / Bold —, the mask resized to it.
- **Two smoothings** (imgproc, sizes for 800 px, scaled): **light** (bilateral) for the ink lines, **strong** (bilateral, then Kuwahara) for the
  colours. **Flat colours** (`p_clip_flat`): k-means in CIE Lab seeded by **greedy k-means++** (scikit-learn's: 2 + ln k candidates a step, the best
  kept — one draw missed a small colour of its own, an eye or a button, one time in eight on the test picture) from a fixed seed (the same photo
  gives the same clip art); a mode filter evens the edges; areas under the detail's share of the picture (0.05 / 0.12 / 0.3 %) taken into their
  neighbours; **each colour the mean of its own pixels** (a speck taken in does not tint the area it joins). **Ink lines** (`p_clip_lines`):
  Winnemöller's difference of Gaussians (the Cartoonizer's line finder) at 1.5 px for 800 px, inside the subject and not at its edge (its outline
  is drawn there), specks of line left out — the eyes, nose and mouth the flat colours smooth away (measured: 6.3 % of the astronaut's face is ink).
- **Traced** by VTracer (stacked shapes; the subject's outline; the lines) and **composed in a style** (`clipSvg`): **Cartoon** (a black outline,
  the ink lines), **Flat** (colours only — icons, slides), **Sticker** (the ink lines, an outline in a darker shade, a white border, a soft
  shadow), **Line art** (white shapes with lines round every colour, the ink lines — a colouring page), **Silhouette** (the shape in one colour).
  Outline none / black / a darker shade, thin / medium / thick, ink lines, a line round every colour, the border, the shadow, the ink colour: a
  style or a switch changes the SVG at once (the same tracing); colours (3 – 24), the detail and the cut make it again.
- **The tab:** a photo (or the camera; Paste image); the clip art on a see-through chequer, its colours, shapes, size and time; **Hold to compare**;
  **Download SVG** (`<photo>-clipart.svg`), **Save PNG** (512 – 4,096 px, see-through); phones: the fixed bar. The newest photo wins. The choices
  are kept while the page is open; nothing is stored. Nothing at open: the worker, the engines and the model with the first photo.

### Wallpapers — BUILT (potentials #115; owner, 21 Nov 2026; built 28 Nov 2026 — group 1 of the suggested order)
(`wallpapers` in `src/tools/wallpapers.ts` + `.css`, the services and the crop `src/lib/wallpapers.ts` (no DOM), the dialog, the crop and the save
`src/lib/wallmaker.ts` + `.css` (shared with the NASA Image Explorer since 28 Nov 2026), the busiest part imgproc.wasm's `p_busy_window`; unit `tests/unit/wallpapers.test.mjs` 48 (+ the busy window in `imgproc`), e2e `tests/e2e/wallpapers.e2e.mjs` 86; fixtures
`tests/fixtures/wallpapers/` — the services' answers recorded by `python3 scripts/make-wallpaper-fixtures.py` (Commons' search answer written in its
API's format from the feed's real Picture of the Day: Commons refused the recording machine, HTTP 429) and three test pictures.) The owner's words
(potentials #115; 21 Nov 2026: "I changed my mind. You can use the wallpaper tab"): "Wikimedia Commons' Picture of the Day and Featured Pictures
(author and licence shown, as CC BY-SA asks), public-domain masterpieces of the Met, Art Institute of Chicago and Cleveland (CC0) → browse or search
(landscapes, space, nature, flowers, paintings by artist or period) → each sized exactly to the screen it is for (phone upright, monitor across, real
pixels; crop keeps the subject — faces by BlazeFace, else the busiest part), with the picture's story (Wikipedia summary); 'Today's pick' rather than
an auto-changing wallpaper".
- **The sources** (their APIs, anonymous, CORS; only the words searched and the pictures asked for go to them): **Wikimedia Commons** — its Picture
  of the Day by Wikipedia's featured feed (`en.wikipedia.org/api/rest_v1/feed/featured/YYYY/MM/DD`: the reader's date, the day before when it has
  none yet) and a search among its **featured pictures** (MediaWiki's action API: `incategory:"Featured_pictures_on_Wikimedia_Commons"
  filetype:bitmap` and the words, with each file's author, licence and its address, description); the pictures from `upload.wikimedia.org` at
  Wikimedia's standard thumbnail widths (330, 500, 960, 1,280, 1,920, 3,840 — it may refuse others), or the original past them; **the Met** — its
  search v1.1 (the v1 search was retired on 1 October 2026) for paintings with pictures, each object asked for (the search does not keep to the
  public domain: twice a page is asked, the public-domain ones kept), its web-large picture and the original; **the Art Institute of Chicago** — its
  search (public domain, a picture, paintings, the words), its IIIF server for a picture of any width up to its own and 74 megapixels; its
  descriptions are CC BY 4.0 (credited under them). **Left out: the Cleveland Museum of Art** — its picture server sends no CORS header, so a page
  cannot read a picture to fit it (said in the tab).
- **Today's picks:** Commons' Picture of the Day, a highlight of the Met (its highlights at offset day % 400, the first in the public domain) and of
  the Art Institute (its "boosted" works, page day % 120 + 1) — the day's number counted from the reader's own date: the same picks for everyone on a day.
- **Finding:** a source (all, or one), topics — Landscapes (lit at first), Mountains, Sea and coast, Space (Commons only), Nature, Flowers, Birds and
  animals, Cities, Night, Impressionism (the museums), India, Japan — each with the words each source is asked for, or words of one's own (Enter); the
  sources' pictures in turn, the same picture once; **More pictures** until each source has no more (a source that said it has none is not asked
  again). A refusal (Wikimedia's 429: "Wikimedia is busy — it limits how often it is asked. Try again in a minute."), no connection or another error
  is said under the grid, the other sources' pictures shown. Thumbnails fetched as they come into view (six at a time), shown from blob: addresses.
- **A picture opened** (a dialog; full screen on phones): its title, artist and date, the source and its licence (a link), the credit to give ("King of
  Hearts, CC BY-SA 3.0, via Wikimedia Commons"), its description, the full-size original and its page at the source; **its story** — the Wikipedia
  article its description links to (Commons) or the artist's (the museums), by the Photo Dictionary's `wikiSummary`, CC BY-SA 4.0 said.
- **The wallpaper:** "The screen it is for" — **this screen in its real pixels** (its size × the device pixel ratio), this screen turned, phones
  upright (Android 1080 × 2400 and 1440 × 3200, iPhone 12 – 14, 15 – 16, Pro Max / Plus, 16 Pro Max), computers across (1366 × 768 to 4K, ultrawide
  3440 × 1440), tablets, or another size (100 – 8,192 px a side, whole pixels; refused with the reason). The crop: the largest of the screen's shape
  inside the picture, **on the faces** (BlazeFace — the Blur & Redact tab's `detectFaces`, the whole picture and tiles; a little above the middle, as
  a portrait is framed — never so low that the top face's hair is cut where the crop holds the faces: fixed 4 Dec 2026, found by the Social Media
  Sizer's suite), else **on the busiest part** (imgproc `p_busy_window`: the window of the crop's size with the most gradient energy on a
  240-px copy, with a slight pull to the middle); dragged (mouse or finger), moved with the arrow keys (Shift: further), zoomed (100 – 400 %; + and −),
  "Centre on the subject". The picture and the crop are drawn in the picture's own shape, no taller than 70 % of the window (52 % on phones).
- **Saved:** the crop cut from a rendition wide enough for the screen's pixels (`neededWidth`: Commons' standard width that is enough, else the
  original; the Art Institute's IIIF width; the Met's original), the progress said; resized to the screen's exact pixels by Squoosh's Lanczos (the
  codec worker), MozJPEG at quality 90, **the credit written into the file** — a JPEG comment segment after the JFIF header: title, artist, date,
  credit, licence and its address, the page at the source. Named after the title and the size (`Lower-Manhattan-…-1170x2532.jpg`); PCs download it,
  phones share it (else download); a crop with fewer pixels than the screen is said ("enlarged to fit").
- **Kept while the page is open:** today's picks, the search and what it found (shown again without asking), the screen chosen and another size;
  nothing is stored. **Lazy:** at open the tab's code (28 KB, 4 KB of styles) and the services' answers; imgproc.wasm, the codec worker and BlazeFace
  with the first picture opened. Leaving the tab revokes its blob: addresses and removes its dialog.
- **Measured** (unit on the recorded answers, e2e on stand-in services): the answers read (authors, licences, descriptions, renditions; the Met's
  objects outside the public domain left out); the crop on the face where Blur & Redact finds it (a face at the right of a wide picture) and on a
  checkered block (a wide and a tall picture); every saved JPEG exactly the screen's pixels, of the crop's part of the picture (mean luma difference
  under 6 of 255 from the crop drawn from the source; a centred crop at least 3 × and 10 levels further), its credit in the comment (read back by
  Pillow in the unit suite); the rendition asked for (Commons' 1,920 px thumbnail for Full HD, the original for a phone's crop of a panorama, the
  Art Institute's 3,840 px IIIF picture for 4K, the Met's original).

### NASA Image Explorer — BUILT (potentials #114; owner, 21 Nov 2026; built 28 Nov 2026 — the last of group 1 of the suggested order)
(`nasa` in `src/tools/nasa.ts` + `.css`, the service `src/lib/nasa.ts` (no DOM), the dialog, crop and save the Wallpapers' `src/lib/wallmaker.ts`;
unit `tests/unit/nasa.test.mjs` 36, e2e `tests/e2e/nasa.e2e.mjs` 58; fixtures `tests/fixtures/nasa/` — NASA's own answers recorded by `python3
scripts/make-nasa-fixtures.py` —, the pictures and the video test files.) The owner's words (potentials #114): "search NASA's image and video library
— missions, planets, astronauts, the Earth from space, 140,000+ items, most public domain (NASA's own; an item credited to someone else says so) —
by words, mission or year → a grid, a large view with the caption, date, NASA centre and credit, the full-size original to download, and 'Save as
wallpaper': cropped and sized exactly to the screen it is for … The Astronomy Picture of the Day too, if it can be reached without a key".
- **The service:** NASA's API (`images-api.nasa.gov`: `/search` — words, `media_type`, `year_start` / `year_end`, `center`, 24 a page —, `/asset/<id>`
  — an item's files), CORS, no key. **Its file server, images-assets.nasa.gov (CloudFront in front of an S3 bucket), sends no CORS header** —
  a page cannot read a picture from it (checked 28 Nov 2026); **the bucket itself answers CORS** (`Access-Control-Allow-Origin: *`) at S3's own
  address, `https://s3.amazonaws.com/images-assets.nasa.gov/…` — the same files: the tab reads every picture, thumbnail and caption there, and the
  CSP allows that one path (`connect-src https://s3.amazonaws.com/images-assets.nasa.gov/` — CSP matches a source's path). Videos play from the
  file server itself (a `<video>` needs no CORS; `media-src https:`). **The Astronomy Picture of the Day is left out:** its API asks for a key
  (NASA's shared demo key allows 10 requests an hour from an address) and answered "Internal Service Error" twice on 28 Nov 2026 — said in the tab.
- **Searching:** words (Enter or Search), topics — Earth from space (lit at first), The Moon, Mars, Nebulae, Galaxies, The Sun, Jupiter and
  Saturn, Astronauts, Launches, Space station, Apollo, Hubble, James Webb, Auroras —, Pictures / Videos / Both, years from – to (four digits, 1920
  to next year; one that is none, or the two the wrong way round, said and nothing asked), a NASA centre (Ames … Stennis); a filter changed
  searches with the words in the box; **More** while NASA has a next page; "24 of 19,493 shown". Thumbnails as they come into view (six at a time),
  from blob: addresses; a video's tile marked "Video".
- **An item opened** (the Wallpapers' dialog; full screen on phones): its date and centre, the photographer, NASA's credit (the secondary
  creator, else "Credit: …" in the description) and **the parties credited beside NASA** (`othersIn`: ESA, a university … — "their terms may
  apply"; NASA's own: "not copyrighted in the United States", with NASA's guidelines linked), place, album, its description (as text; a long one
  folded to six lines with "Read all"), its keywords as buttons (a tap closes the dialog and searches it), the item at NASA. **A picture:** the
  wallpaper maker (this screen, turned, phones, monitors, any size; faces, else the busiest part; moved and zoomed; saved at the screen's pixels
  from the rendition wide enough — `renditionFor`: NASA's listed renditions by width, the original last — with the credit in the JPEG) and
  **Download the original** (read at the bucket, saved as `<id>.jpg`). **A video:** its file list asked (`/asset/<id>`), the medium MP4 played
  (else mobile, small, large, the original) with its poster, **its captions** (SRT made WebVTT by `toVtt`, or WebVTT) as a track shown at once,
  and a link to the original video (it may be gigabytes: not fetched into the page); an item NASA lists no file for is said.
- **Kept while the page is open:** the search and what it found (shown again without asking); nothing is stored. **Lazy:** at open the tab's code
  (17 KB with its styles; the maker 25 KB, shared with Wallpapers) and the first search; imgproc.wasm, the codec worker and BlazeFace with the first
  picture opened. Leaving the tab removes its dialog, stops a video and revokes its blob: addresses.
- **Measured** (unit on NASA's recorded answers, e2e on a stand-in NASA — `tests/lib/nasastub.mjs`: the bucket answers CORS, the file server does
  not, as the real ones): every item's renditions, original, credit and captions read; addresses escaped once (an id with spaces and a curly
  apostrophe); the thumbnails and pictures read at the bucket and never at the file server; the wallpaper 1920 × 1080 of the crop's part of the
  picture (mean luma difference under 6 of 255) cut from the original at the bucket; the original downloaded byte for byte; a video played from
  the file server, its three captions shown at their times.

### Long Screenshot Stitcher — BUILT (potentials #87; built 28 Nov 2026 — the first of group 2 of the suggested order)
(`stitch` in `src/tools/stitch.ts` + `.css`, the worker `src/workers/stitch.worker.ts`, the order and the picture `src/lib/stitch.ts` (no DOM), the engine
`wasm/imgproc/stitch.c` in imgproc.wasm; unit `tests/unit/stitch.test.mjs` 106, e2e `tests/e2e/stitch.e2e.mjs` 32; fixtures `tests/fixtures/stitch/` with
`truth.json` — every screenshot's page offset, the part that scrolls, what floats over it —, made by `python3 scripts/make-stitch-shots.py`.) The owner's
words (potentials #87): "several overlapping screenshots of a chat or a web page → one tall picture, the overlaps found by themselves".
- **Every two screenshots placed against each other** (`p_st_pair`): a row is known by the mean luma of bands of 24 px (`p_scroll_sig`, the
  Screenshot tab's), its detail (the steps across it — counted only when the row also differs from a neighbour: the inside of a bubble is the same
  row after row, and two bubbles of one width would look alike) and its mean. **Votes:** each row of b with detail looks up a's rows of nearly the
  same mean (a sorted index) and a few bands alike, and votes for their distance; the screenshots' shift gathers the votes of all the rows they share.
  **Checked row by row:** for each shift voted for (and its neighbours), a row of detail scores +1 when it matches (at most a tenth of its bands off
  by more than 4 levels) and −2 when it does not; the best stretch (Kadane's maximum sum) is what the two share. **Bands that stay put on either side
  are left out** (the same at that place in the other screenshot): a date chip floating over the top of the messages, a "scroll down" button, a
  cookie banner, a chat's wallpaper that does not move. A shift to a quarter of a row (screenshots made smaller after they were taken move by no
  whole number of rows). Shifts under 8 rows are no scroll (the bars match there); two screenshots that close are the same one (left out, said).
- **A join is believed** when its stretch scores 12 and more, above any other shift's, and a fifth of all the rows the shift lays over each other
  match — **measured:** real overlaps 32 % and more, coincidences (a site's header that moved when the browser's address bar hid, two alike rows) 7 %
  at most. A second shift close behind (a run of the same message) makes the join "unsure", said on its row.
- **The order by itself** (`arrange`): the strongest links first (Kruskal's forest), each group's screenshots by the page row each starts at;
  groups that share nothing under a line (a grey band), in the order given. **By hand:** up / down (the joins follow — a pair the wrong way round is
  under a line), "Find the order again"; ✕ takes one out.
- **A forwarded copy among full-size screenshots** (a different width): made as wide as the others for the picture (Lanczos, imgproc.wasm), but
  matched at the size it was sent in — the sharp one made as small, each band over three rows (JPEG's noise evened out), the shift scaled up.
- **Where they join** (`p_st_seam`): the row, in the stretch and as far again on either side, whose three rows differ least pixel for pixel — what
  floats and the bars differ there, so the join keeps away from them; ties nearest the stretch's middle. The picture is planned in page rows (a
  screenshot whose share lies inside its neighbours' gives nothing): the first screenshot from its top, each next from its join, the last to its
  bottom. **The bars** (`bars`: rows at the top and bottom that a majority of the others of its size keep where they are — a clock that changed is
  one short run): "Leave out the bars at the top" / "at the bottom" crop each group's first and last screenshot.
- **The tab:** screenshots chosen, dropped or pasted (Ctrl+V, "Paste image") — any order, more at any time; no camera (exempt: no camera takes a
  screenshot). The list top to bottom: a thumbnail, the name, "Joined under … — n rows in common", "Nothing in common with …: under a line", "The
  same as …: left out", "Made 720 px wide like the others (it was 480)"; ↑ ↓ ✕. The picture's preview (each screenshot made the preview's width once,
  OpenCV's area resize; drawn in canvases of 4,000 rows), the joins marked (a switch), its size. **Save picture** — PNG (sharp text; for chats and
  pages usually the smaller file — measured: 361 KB against a JPEG's 592) or JPEG (at most 65,535 rows) —, Share on phones, **Copy** on PCs (PNG);
  named `<first screenshot>-long.png`. A picture above 100 megapixels (phones 50) is refused with the reason. A note: WhatsApp makes a tall photo
  small — send it as a document. The order, the choices and the screenshots last while the page is open; nothing is stored. **Lazy:** at open the
  tab's code (8 KB, 2 KB of styles); the worker (25 KB) and imgproc.wasm with the first screenshot; the codec worker with the first save.
- **Measured** (the test screenshots, of our own making: a chat over a wallpaper that stays put, its clock and the contact's line changing, a date
  chip and a scroll-down button floating, a scrollbar's thumb; a dark chat; the chat forwarded as JPEGs two thirds the size; a news page whose
  address bar hides, with a header and a cookie banner that stay; repeated "Ok"s; a sliver and nine tenths in common; a forwarded copy among
  full-size ones; names out of order with a duplicate and a stranger): every one of the 19 pairs that share rows placed by its true shift (to half
  a row), none of the others joined; every page row once and in order; nothing floating kept where another screenshot shows the page clean; in the
  browser every row of the saved PNG (read back by `tests/lib/png.mjs`) a screenshot's row at its page row. Six screenshots of 720 × 1600 in about
  1.2 s.

### Screenshot Annotator & How-To Guide — BUILT (potentials #113; built 28 Nov 2026 — group 2 of the suggested order)
(`annotate` in `src/tools/annotate.ts` + `.css`, the marks `src/lib/annotate.ts` (no DOM but the drawing context passed in), the mosaic imgproc.wasm's
`p_mosaic_rect`; unit `tests/unit/annotate.test.mjs` 80, e2e `tests/e2e/annotate.e2e.mjs` 78 (+ the camera sweep's entry and the Screenshot suite's
hand-over); the test pictures made in the suite, read back by `tests/lib/png.mjs` — which reads palette PNGs now, as OxiPNG writes them.) The owner's
words (potentials #113): "a screenshot or photo (pasted with Ctrl+V, chosen, taken with the camera, or straight from the Screenshot tab) → arrows,
boxes, circles, numbered step markers, highlighter, text callouts, blur or pixelate (passwords, account numbers: burnt into the pixels when saved),
crop, undo / redo → PNG / JPEG or the clipboard. How-to guide: several annotated screenshots, each with a caption ('Step 3: tap Renew') → one PDF, or
one tall picture for WhatsApp — 'how to renew the policy online', for parents".
- **In:** pictures chosen, dropped, pasted (Ctrl+V or "Paste image") or taken with the camera (it stays open: every Snap a picture), several at once;
  the Screenshot tab's **Annotate** hands its shot over. A picture longer than 4,096 px a side is made smaller (Squoosh's resize); at most 40
  pictures (phones 20).
- **The marks** (each kept in the picture's own pixels, so a crop or a zoom never moves one; sizes in a thousandth of the picture's longer side, so a
  phone's and a PC's screenshot look alike): **Arrow** (a drag from where it starts to what it points at; a tap: an arrow pointing there from the
  upper left — the other side near an edge), **Box**, **Circle** (a drag; a tap: a box of the usual size there), **Step number** (each tap the next:
  1, 2, 3 — a marker's number is its place among the picture's markers; "Number the step markers on from picture to picture" carries them across the
  guide), **Text** (typed, then a tap: on a label — white letters on red, blue, green, purple, near-black on yellow, orange, white: large bold text's
  3 : 1 — or letters only with an outline; Noto Sans Bold from this site, fetched with the first picture), **Highlighter** (the canvas's multiply at
  60 %: yellow over white, black text stays black), **Pen**; colours (eight and any), Thin / Medium / Thick, a soft shadow. **Select**: a press on a
  mark's line chooses it (an arrow inside a box before the box; the insides of boxes, circles and hidden areas at a second look), its handles (an
  arrow's ends, a box's corners and sides), drag to move, its colour, size or words changed, **Delete**. With a drawing tool, the mark just drawn can
  be adjusted by its handles at once.
- **Hide** (burnt into the pixels when saved — nothing under it is kept): **Pixelate** (imgproc.wasm's `p_mosaic_rect`: blocks larger than half the
  area's height, 10 – 28 units; the grid at a random place and each block's colour moved by up to ±20 levels, the numbers chosen once per area so it
  looks the same each time — rendering candidate texts and pixelating them the same way, Depix's attack on pixelated passwords, finds neither the grid
  nor the exact means; a sliver of a block at an edge joins its neighbour — found by the suite: tiny corner blocks kept a few original pixels),
  **Blur** (two passes, σ 0.3 of the short side, 4 – 24 units), **Solid**. The tab says it: for a password, PIN or one-time code choose Solid — a
  short number pixelated or blurred can sometimes be guessed. An area covers every pixel it touches (floor and ceiling).
- **Crop:** a box drawn anew on the whole picture, moved or sized by its handles, Done / Whole picture / Cancel; the marks outside it are kept and come
  back with the whole picture. **Undo / Redo** (Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y anywhere in the tab but a text box): every change — a mark, a move, a
  colour, a crop, a picture added, moved or removed — up to 200 steps; captions keep their own undo.
- **Mouse, finger and keys:** one finger draws; two fingers move and zoom the view (pinch); Zoom in / out / Fit. The picture is a focusable drawing
  area: Enter adds the tool's mark in the middle of what is in view, the arrows move the mark chosen (Shift: further), Alt with the arrows sizes it
  (a crop too), Delete removes it, N / P choose the next or previous mark, Escape lets it go.
- **Out:** **Save picture** — PNG (OxiPNG) or JPEG (MozJPEG, 90) at the picture's (or the crop's) own pixels; **Copy** on PCs (the PNG handed to the
  clipboard as a promise in the click); phones: Save makes the file and offers Share — a tap of its own. **The guide:** the pictures in order with a
  caption each (the strip: choose, move up / down, remove — Undo brings it back), a title, "Number the steps (Step 1, Step 2 …)" — **Save the guide as
  PDF** (A4: MuPDF's HTML layout with Noto Sans, the title on page 1, each step's heading, caption and picture kept together on one page — packed in
  order, a picture as large as its page leaves room for, at most 0.6 pt a pixel; screenshots as PNG, photos as JPEG — imgproc's flat share; page
  numbers) or **Save as one tall picture** (1,080 px wide, the title, each step's heading and caption, the pictures in a thin frame; PNG or JPEG; at
  most 100 megapixels, phones 50; the WhatsApp note).
- **Kept while the page is open** — the pictures, their marks and captions, the title, the tools' colours and sizes: another tab and back, they are
  there (the Screenshot tab's next shot joins the guide); nothing is stored. **Lazy:** at open the tab's code (41 KB, 3 KB of styles); the fonts with
  the first picture, imgproc.wasm with the first hidden area or the PDF, MuPDF with the PDF, the codec worker with the first save.
- **Measured** (e2e, every saved PNG read back): each mark where it was drawn and every other pixel as it was; the pixelated area with no square of
  the test checkerboard left, every pixel a block's grey; Solid every pixel covered; blurred, neighbouring squares within 15 levels (black and white
  before); undo and redo through the styles; a box moved 100 pixels; a crop of 400 × 300 with the arrow at its place; the PDF read by MuPDF — two A4
  pages, the title, each step's heading and caption with its picture, the marks in the pictures and not in the text; the tall picture 1,080 px wide.

### Screenshot Finder — BUILT (potentials #76; built 28 Nov 2026 — group 2 of the suggested order)
(`finder` in `src/tools/finder.ts` + `.css`, its steps `src/lib/finder.ts` (no DOM), the readers `sparseReader` in `src/lib/ocr.ts`, the search
`wasm/textcore/find.c` in textcore.wasm; unit `tests/unit/finder.test.mjs` 77, e2e `tests/e2e/finder.e2e.mjs` 77 (+ the camera sweep's entry); the test
pictures `tests/fixtures/finder/` with `truth.json` — what must be found, the queries and what they find in order, every text drawn on each screenshot and
where each word was drawn —, made by `python3 scripts/make-finder-shots.py` (needs pillow and pillow-heif).) The owner's words (potentials #76): "drop
hundreds of screenshots and photos (a folder on a PC) and search the words inside them — 'that PNR', 'the Wi-Fi password someone sent'; the text is read on
the device and forgotten when the tab is left".
- **Pictures in:** chosen (any number), dropped — a folder too (its pictures and those of the folders inside it; hidden files and other files left out)
  —, the camera (it stays open: every Snap a picture), or **"Choose a folder"** on a PC (File System Access; where a browser has none, the
  `webkitdirectory` picker); a folder's pictures keep their paths ("Screenshots/Chats/…"). At most 5,000 pictures (phones 1,500); a picture chosen
  again is said and not read twice; a file that is no picture is said. HEIC opens through libheif (the codec worker) and is shown large as a JPEG of
  it. The newest pictures are read first.
- **Reading** (a pool: up to three readers at once on a PC — half the processor's cores —, one on a phone; the first reader fetches Tesseract's files,
  the others start when it has them, from the browser's cache; each about 150 MB): a picture at most 6 megapixels (a phone's screenshot at its own
  size, a 12-megapixel photo at half), a tall one (a scrolling screenshot) at least 1,000 px wide and at most 12,000 long (`readSize`); **made ready by
  imgproc.wasm** (`prepare`): light text on a dark screen turned dark on light (the mean luma under 110), the document clean-up — it evens out a
  chat's bubbles and a page's lighting so the text stands on white —, and a screenshot (a fifth of it exactly one colour, `p_flat_share`) read with
  **Sauvola's** local thresholds, a photo with Otsu's; then Tesseract's **sparse-text mode** (11: every word wherever it stands — labels, buttons,
  bubbles; the order of the words does not matter to a search). **Measured** (the seven test screenshots, 275 words; four photographed pages, 984):
  as they were 96.0 % / 69.2 % of the words read; turned light 96.0 %; with the clean-up 98.5 % / 76.3 %; with the clean-up and Sauvola 99.6 % / 75.0 %
  — so Sauvola for screenshots only (the dark chat's sent bubbles were lost whole before: Otsu's one threshold took the green bubble for ink). About
  0.4 s a screenshot here. A word the OCR is less than 15 % sure of is left out of the index (the grain of a photo without text: "pt"); a picture
  "without text" has no word of three letters or digits read 30 % sure. **Stop reading** / **Go on reading**; what is read can be searched at once;
  "Reading: 120 of 500 pictures · 3 at a time · about 2 min left"; the screen kept on (phones). A reader that cannot be fetched is said and Go on
  tries again; a picture that cannot be opened is listed under "n could not be opened".
- **The search** (textcore.wasm's `find.c`, as it is typed): each word of the query against the pictures' words — the same word; the beginning or the
  inside of one ("gmail" in an address, "2032" in "2,032.71"); words read apart typed together ("4521678903" for "4521 678 903") and words written
  together typed apart ("wi fi" for "Wi-Fi"); the OCR's slips (O for 0, l for 1, vv for w); one slip of the keyboard ("pasword") and, in a long code of
  letters and digits, one slip of the OCR ("kT7mq2Vr9w" read "KT7mq2Vrow") — a number one digit apart is another number and matches nothing; small
  words ("the") left out unless they are all the query is. **The order** (`rank`): the pictures with all the words first, then more of them, then the
  engine's score (words next to each other, exact before a slip), then the newest — **the date in the file's name** where phones and computers
  write it (`takenAt`: Screenshot_20261102-190712_WhatsApp, Screenshot 2026-11-03 at 10.12.44, IMG_20261201_081530, WhatsApp Image … at 19.07.12,
  Screenshot from … 10-12-44; IMG-20261102-WA0012 the date alone), else the file's own date. "3 pictures have all the words · 2 have some of them";
  the first 240 shown.
- **What a search shows:** a tile a picture — a 3 : 4 window on it, a tall screenshot moved so that the first word found stands in its middle (CSS
  container units), **the words found marked on it** (their boxes from the reading); the name (or path), when it was taken, "2 of 3 words"; the line(s)
  the words stand on with the words marked. Enter opens the first. **The picture large** (a dialog; full screen on phones): the words marked, the first
  brought into view in a tall screenshot, the line, **Save the picture** (the file itself; phones: Share or save), **Copy the text**, all the text read
  in it. **Save all the text (.txt)**: every picture's name, date and text (CRLF). **Start over** forgets them.
- **Nothing kept:** the pictures, their thumbnails (blob URLs) and what was read are forgotten when the tab is left (the readers ended, the index
  freed); nothing is stored, nothing sent. **Lazy:** at open the tab's code (15 KB, 3 KB of styles); Tesseract, imgproc.wasm and textcore.wasm with
  the first picture.
- **Measured** (e2e, in the browser): the 11 test pictures read in about 4 s with three readers; every query of truth.json finds its pictures in the
  order above; every word that must be found is found and marked in its line; the marks stand on the words where the generator drew them; the viewer's
  picture saved byte for byte; folders by File System Access, by `webkitdirectory` and dropped.

### Duplicate Photo Finder — BUILT (potentials #20; built 10 Dec 2026 — the third of group 7 of the suggested order)
(`dupphotos` in `src/tools/dupphotos.ts` + `.css`, the reckoning `src/lib/dupphotos.ts` (no DOM), the worker `src/workers/dupphotos.worker.ts` (several
at once), the engine imgproc.wasm — **Meta's PDQ ported to C** (`wasm/imgproc/pdq.c`) and the check of a pair (`wasm/imgproc/dup.c`); unit
`tests/unit/dupphotos.test.mjs` 64, e2e `tests/e2e/dupphotos.e2e.mjs` 68; fixtures `tests/fixtures/dupphotos/` — a gallery of 27 photos and
screenshots in folders, made by `python3 scripts/make-dupphotos-fixtures.py` from the repository's own pictures (re-saves, WhatsApp-sized copies, a
HEIC, turned and mirrored copies, a crop, a sticker, a payment receipt and its WhatsApp copy, the receipt with its amount changed, photos that only
look alike, a file that is no picture), with `truth.json` (6 groups, 8 photos alone), and `pdq-reference.json` — Meta's own C++ PDQ (the source of
pdqhash 0.2.9 on PyPI, SHA-256 checked, built and run by `python3 scripts/make-dupphotos-reference.py`).) The owner's row (potentials #20): "find exact
and near-duplicate photos to clean up a gallery | perceptual hashing (dHash/pHash, the method used by imagededup / dupeGuru) | own C in imgproc | both
(folder picker on PC, multi-select on phones)".
- **Photos in:** chosen (any number — a phone's picker takes many at once), dropped (a folder too, with the folders inside it), or **Choose a folder** on
  a PC (File System Access, read only; where a browser has none, the `webkitdirectory` picker); JPEG, PNG, WebP, GIF, BMP, HEIC / HEIF, AVIF, TIFF by
  their names, other files left out and counted; at most 20,000 photos (phones 3,000); a folder's own "Duplicates" (the copies moved there before)
  left out, and said. **Turned and mirrored copies too** and **Edited copies too — cropped a little, something added or changed (slower)**, both on; a
  switch changed compares again without reading the photos again.
- **1. The same file:** photos of the same size read whole and fingerprinted by XXH128 (hash-wasm, the hash worker) — the same bytes under two names.
- **2. Each photo's fingerprint** (one of each set of exact copies), in up to four workers at once (phones two; half the processor's cores): decoded by
  the browser upright (its EXIF turn), a see-through picture on white, **squeezed whole to 320 × 320** and hashed by **PDQ** (Meta's perceptual hash of
  its ThreatExchange project: the luminance blurred by Jarosz's box filter, decimated to 64 × 64, a 16 × 16 DCT, each coefficient against the median —
  256 bits and a quality) — **all eight turns and mirrors at once** (PDQ's dihedral hashes: on a square the blur and the decimation are symmetric, so a
  copy turned or mirrored hashes exactly as one of the photo's eight). A HEIC the browser cannot decode is decoded by the app's libheif and hashed from
  its pixels; a stand-in is kept for the later looks (a JPEG of it at most 640 px long). Ported to C from Meta's C++ **bit for bit**: every picture of
  the reference gives the quality and eight hashes Meta's own code gives.
- **3. The nearest** (`p_pdq_near`): for each photo its 8 nearest by Hamming distance over the eight turns (or its own way only) within 90 bits (31
  without edited copies) — a gallery of a thousand screenshots of one app costs at most 8 checks a photo.
- **4. Each pair compared pixel by pixel** (`p_dup_check`, the grey 320 × 320 of both — `p_dup_grey` —, the second turned as its hash said): within 31
  bits **the same picture** is looked for round the same place; 32 – 90 bits **an edited copy** over scales 0.88 – 1.14 and shifts of an eighth (coarse
  to fine: 32, 64, 320 px); the tones matched first (a table from one picture's levels to the other's: re-saves, brighter, darker, grey, sepia stay
  alike), then blocks of 20 px — alike when they correlate, or both flat and alike in tone. **The same picture:** 80 % of the blocks alike; **an edited
  copy:** a correlation of 0.9 at 64 × 64 and 93 % of the blocks alike (two photos of one desk with another card on it: 86 %). **Something put on one**
  (`dup_added`: a sticker, a stamp, a date — blocks of 10 px whose tones the table cannot explain, by their mean or by detail one side lacks; a copy
  softer than the other first made as soft, direction by direction — a thumbnail squeezed unevenly passed for a stamp): an edited copy, never the same
  picture. **A finer look** (`p_dup_fine`) at two the check finds the same picture at the same place: both drawn at the smaller one's own resolution (at
  most 1,024 px long; a HEIC's stand-in 640), smoothed 3 × 3, the tones matched, the best shift within 4 px, blocks of a 48th of the long side each at
  its best of ±1 px — unlike where both have detail and correlate under 0.3, or their means differ by 24: **at 320 × 320 two screenshots of one app —
  two payments, two balances — are alike; a few characters changed make an edited copy** (the receipt with its amount changed: 2 of 1,008 blocks
  unlike, both on the amount; the receipt and its WhatsApp copy two thirds the size: none). **Each step is tried again once, after a pause, when it
  fails** (a photo the browser could not decode while its memory ran short, a worker that ended): the answer must not depend on how busy the device
  is; pairs that still could not be compared are counted and said; a pair whose finer look could not be had is shown as an edited copy ("could only be
  compared roughly — look before removing"), or left out when only the same picture is asked for.
- **The groups:** photos joined by their links; each member's relation to the photo kept — the loosest link on its best path (the same file before the
  same picture before an edited copy) and its turn ("The same picture, turned a quarter to the left", "An edited copy, mirrored"); **the photo kept** —
  the most pixels, then the earliest (the original came first), the larger file, the shorter path; "Keep this one" chooses another. **Marked to remove at
  first:** exact copies and the same picture — **never an edited copy** (look first); every tick can be changed. The largest groups first, 30 at a time;
  chips All / Exact copies / The same picture / Edited copies with their counts; "6 groups of copies · 10 extra copies · 5 photos marked to remove (…)".
- **Compare:** the copy beside the photo kept, each drawn at 720 px, the copy turned back to the kept one's way, **the parts that differ outlined** on
  the photo kept (the check's 16 × 16 parts unlike or with something put on one; for two at the same place, the parts the finer look found changed —
  the receipt's amount; its WhatsApp copy "Every part compared is alike").
- **Nothing deleted:** on a PC with a folder chosen, **Move the n marked photos into “Duplicates”** — a folder inside the one chosen (the browser asks
  once for leave to change it; its own move where it has one, else copied whole, checked and removed) — and **Put them back** (each under its own name,
  "(2)" where that is taken); without a folder, or on a phone, the list says which to remove in the Photos app. **Save the list (.csv)** — every photo
  of every group: group, Keep / Remove / Keep for now, its relation, path, bytes, pixels, date, PDQ distance, blocks alike
  (`duplicates-<folder>-YYYY-MM-DD.csv`).
- **Nothing kept:** the photos, their fingerprints and thumbnails live in the page and go when the tab is left (the workers ended, the blob URLs let go);
  nothing is stored or sent; **Stop** keeps what was compared so far. **No camera** (EXEMPT in the sweep): it looks for copies among photos already
  taken — one taken here and now is a copy of nothing. "How photos are compared" says how, with PDQ's licence (its terms ask a binary to carry the
  notice). **Lazy:** at open the tab's code (28 KB, 5 KB of styles); the workers (32 KB with imgproc's binding) and imgproc.wasm with the first photo,
  the hash worker with photos of one size, libheif with a HEIC.
- **Measured** (45 pictures of the repository × 30 kinds of copies, 1,350 copies — docs/WASM-AUDIT.md 235): **every copy found** of re-saves at JPEG 95,
  75, 50 and 20, half size, WhatsApp's 1,600 px, PNG, WebP, HEIC, darker, more contrast, more saturated, grey, sepia, sharpened, turned a quarter or
  upside down, mirrored (45 of 45 each); a quarter size 44, brighter 43, blurred 44, cropped 3 % 41, a sticker 42, a stamp 33, a border 8, cropped 6 %
  5, tilted 2° 1, cropped 10 % (all round or off one side) and a frame none — 1,071 in all; of the 6,441 pairs of different pictures near enough to be
  compared, **none joined** but real copies (the same picture under another name among the fixtures) and receipts whose amount was changed (edited
  copies, by the finer look). PDQ chosen over pHash and dHash by the same measure (fewer pairs of different pictures within reach; dHash also finds
  stickers and stamps, but 47 such pairs). Unit: the hash bit for bit as Meta's, its turns, `p_pdq_near` against a search written in the test, the
  check on copies made in the test (resized, darker, cropped, a sticker, turned) and pictures that only look alike, the finer look on the receipts, the
  grey levels against the integer formula. e2e: the gallery's groups, photos kept, relations, turns and marks as truth.json says, the CSV, Compare, the
  filters, Keep this one, the switches, failures injected into every step (each retried, nothing lost), Stop, a folder by File System Access (moved
  into Duplicates and put back, with and without the browser's own move; a refusal), by its input and dropped, leaving lets go of the workers and the
  pictures, WCAG 2.2 A / AA in both themes, phones (two workers, two columns, 44-px controls).

### Photo Organizer (PC) — BUILT (potentials #63; built 10 Dec 2026 — the last of group 7 of the suggested order)
(`photoorg` in `src/tools/photoorg.ts` + `.css`, the reckoning `src/lib/photoorg.ts` (no DOM), ExifTool's runs `src/lib/photoorg-perl.ts`, the worker
`src/workers/photoorg.worker.ts`; unit `tests/unit/photoorg.test.mjs` 67, e2e `tests/e2e/photoorg.e2e.mjs` 73; fixtures `tests/fixtures/photoorg/` — a
holiday's folder: a Canon an hour behind, a RAW with its JPEG, a burst of two in one second, a Lightroom sidecar, a Pixel's photos and its video (dated in
UTC), an iPhone's Live Photo, WhatsApp images and a screenshot dated only by their names, a scan with only its last edit, a download with only its file's
date, a text file named .jpg —, made by `python3 scripts/make-photoorg-fixtures.py` with `truth.json`.) The owner's row (potentials #63): "rename photos by
the date taken, shift a wrong camera clock, find photos without a date | ExifTool (on the site) + File System Access | PC".
- **The folder:** **Choose a folder** (File System Access, read first; the browser asks once for leave to change it when a change is made) or one dropped (its
  handle; else its entries — read, not changed); without a folder picker the `webkitdirectory` input (read, not changed: the list holds the new names —
  "Chrome or Edge on a PC can rename and change the files"). Photos (JPEG, HEIC, PNG, WebP, AVIF, JPEG XL, TIFF, GIF, BMP), RAW (DNG, CR2, CR3, NEF, ARW,
  RAF, RW2, ORF, PEF …), videos (MP4, MOV, 3GP, MTS, AVI, MKV, WebM …) and sidecars (.xmp, .aae, .thm) in it and the folders inside it; other files left
  out and counted; at most 20,000. **Read it again** after changes made elsewhere.
- **The dates:** ExifTool's library (Image::ExifTool on zeroperl — the EXIF tab's Perl, nothing new on the site) driven by our Perl scripts in one
  interpreter a worker (two on a PC with eight cores and more): 40 files a run, only the tags the tab needs, values as `exiftool -j` writes them, its
  errors and warnings; a file ExifTool reads as something else (text named .jpg) is "not a photo or a video (ExifTool reads it as TXT)". **The date
  taken** (`dateTaken`), most trusted first: EXIF's DateTimeOriginal with its sub-seconds and zone, the date digitized, a photo program's XMP date, a
  video's own date with its zone (Apple's Keys), QuickTime's date — UTC by its specification, shown in this computer's zone, unless the file's name holds
  that very time (the camera wrote local time) —, a PNG's creation time; none inside: the date in the name (IMG_20261102_190712, PXL_…, Screenshot_…,
  VID-…-WA…, "WhatsApp Image … at …", "Screenshot … at …", "2026-11-02 19.07.12" — a day alone where the name has no time), the last edit, the file's date.
  **The camera:** make and model as people say them ("Canon EOS 600D", "Sony" for SONY), a serial number telling two of one model apart.
- **What it shows:** "16 photos and videos in 7 folders (and 1 sidecar): 10 with the date taken inside, 3 with a date only in their name, 2 without one · 1
  file ExifTool could not read · 3 cameras", the cameras with their files and days; the table — the file, its date taken, where it came from (Camera,
  Photo program, Video, Video (UTC), Picture, File name, Last edit, File date — the full words on hover), the camera, the new name — filtered (All, Date
  taken inside, Date in the name, No date, Not read; a camera), 200 rows at a time.
- **Rename by the date taken** (`planRenames`): a pattern — 2026-11-02 19.07.12 (at first), 2026-11-02_19-07-12, 20261102_190712, IMG_20261102_190712
  (videos VID_), with the camera, or one's own of {YYYY} {YY} {MM} {MMM} {DD} {hh} {mm} {ss} {name} {camera} {type} (the year, month and day needed; a day
  alone leaves the time out with its separators; characters Windows refuses replaced); "Keep the old name after the date"; "Extensions in small letters";
  where they are, or into year, month or day folders (made inside the folder chosen); photos without a date inside left as they are, or named by the date
  in their name, or by the file's date. **Files that belong together keep one name** (`companions`: one folder, one name before the extension — a RAW and
  its JPEG, a Live Photo's picture and video, a photo and its sidecar, x.CR2.xmp too —, their dates within two minutes). **Names that would be the same are
  numbered** " (2)" in the order taken (a burst by its sub-seconds); names of other files are avoided without regard to case (as Windows and macOS compare
  them). "10 files to rename · 1 named so already · 6 left as they are", the first new names, every new name in the table.
- **Renaming:** the browser's own move (`FileSystemFileHandle.move`), else copied whole, checked and the old removed; a file whose present name another
  takes — or that only changes its capitals — goes through a hidden temporary name first, so that no file is ever moved onto another; a name that is taken
  by a file outside the list is not used (said); each file keeps its date modified where the browser moves it.
- **Put a camera's clock right** (`shiftOps`): which photos — a camera (the one with the most photos at first) or all with a date inside —; **by an
  amount** (later or earlier, days, hours, minutes, seconds), **from a photo whose real time is known** (a photo of a clock, a phone or a screen: its picture
  shown, the time the camera wrote filled in to be corrected), or **from one time zone to another**; said before it is made ("5 files 1 hour later — the
  first, 2 Nov 2026, 18:07:12, becomes 2 Nov 2026, 19:07:12"). Every date the camera wrote is moved by ExifTool's own shift (calendar arithmetic; sub-seconds
  and zones kept) — EXIF's three, XMP's, a video's QuickTime, track and Keys dates —, the sidecars of the photos chosen with them; not the GPS's time (the
  satellites' clock is right), not a camera's "0000:00:00".
- **Photos and videos without a date taken** (`setOps`): the date in its name, its file's date, or a date typed → EXIF's DateTimeOriginal, CreateDate and
  OffsetTimeOriginal (this computer's zone at that time); a video's QuickTime date in UTC; a day alone writes 00:00. Then they are renamed with the others.
- **Writing a file's dates:** its bytes checked against what was read (changed since: "read the folder again"), ExifTool rewrites it in the worker's
  memory — into a file sized beforehand and written in place, so a 92 MB video takes 0.8 s and 48 MB —, the new file read back (its dates, no error),
  written over the old in the folder and its size checked; files above 1.5 GB are not rewritten (said).
- **Undo** (every change while the tab is open, the last first: "Undo: the names of 10 files" — the folders it made removed when empty; "the shift of 6
  files"; "the dates written into 3 files" — taken out again); **Stop** (reading: the batch under way kept, the rest dated by their names or files' dates,
  said; changing: what was done kept and undoable, nothing left at a temporary name); "Done here"; files that could not be changed listed with the reason;
  **Save the list (.csv)** — File, Kind, Date taken, From, Camera, New name, Done (`photos-<folder>-YYYY-MM-DD.csv`, UTF-8 with a BOM, CRLF).
- **Nothing kept:** the list lives in the page and goes when the tab is left (the workers ended, the reference photo's picture let go); nothing is stored
  or sent. **Lazy:** at open the tab's code (39 KB, 3 KB of styles) — nothing else; the workers (5 KB) and ExifTool (zeroperl.wasm, 25 MB, from this site)
  with the first folder. No camera (no picture picker: it takes a folder of photos already taken).
- **Measured:** unit — every tag of every test file as the **native exiftool** reads it (errors and warnings, an empty file, random bytes, half a JPEG);
  each file's date taken, its source and camera as truth.json says; companions, renames, clashes, patterns, shifts in words; a JPEG, a DNG, a sidecar, an
  MP4 and a MOV shifted an hour — the native exiftool sees exactly those dates moved, a JPEG's and a DNG's other bytes the same (`exiftool -all=` copies
  equal), a video's media data byte for byte and its streams' FFmpeg hashes equal —, then back; dates written into a PNG, a WhatsApp JPEG and a JPEG
  without EXIF and taken out; an 11 MB video shifted three times with Perl's memory flat. e2e — the folder of stand-in handles in Asia/Kolkata: every date,
  source and camera, the summary; the default renames (a burst numbered, the sidecar and the Live Photo together) and their undo; IMG_ names into month
  folders with the dates in names, the folders removed on undo; Stop half way; a camera's clock an hour later — every date it wrote, the DNG's and the
  sidecar's, read back by the native exiftool, every other file untouched — and undone; the same shift from the photo's real time; from UTC to India; dates
  written from names and read back (+05:30), then taken out; the list; leave refused; a swap through temporary names without the browser's move; the
  webkitdirectory input in UTC (the video's date 13:45), Stop while reading, 68 files by two workers, a dropped folder; WCAG 2.2 A / AA in both themes;
  the phone's note.

### OpenPGP
Generate key pair (name, email, passphrase) → download armored public/private keys. Encrypt file
(to one or more public keys, optional signing), decrypt (+ verify), detached sign, verify, clearsign
text, symmetric (passphrase) encrypt/decrypt. Binary or ASCII-armored output.
**Profile: GnuPG-compatible** — v4 keys, Ed25519 (sign) + Curve25519 (encrypt), AES-256, SHA-512,
SEIPDv1 with MDC, iterated+salted S2K for passphrases (GnuPG cannot read Argon2 S2K yet).
Decryption accepts v4 and v6 (RFC 9580, AEAD/OCB, Argon2) input.
**As built after the Nov 2026 bug hunt** (`src/tools/pgp.ts`, reading what was pasted `src/lib/pgptext.ts`; unit
`tests/unit/pgp.test.mjs` 35 — the RFC 9580 Appendix A vectors in `tests/fixtures/pgp/rfc9580/`; e2e `tests/e2e/pgp.e2e.mjs`
34 against gpg 2.4): the armored block is found anywhere in what was pasted or chosen (an e-mail around it); **every
key block is read on its own** (OpenPGP.js reads only the first block of a text — a second recipient was dropped);
the wrong kind of thing in a box is named; the library's errors are said in words; a decrypted file takes the name
stored in the message; a message for another key names the key IDs; a good signature shows the signing key's
fingerprint and the date; decrypted text is shown whenever it is text. Engine: OpenPGP.js stays (docs/WASM-AUDIT.md,
tab 100: rPGP is low-level and its semantics layer is experimental).
**A second mode, "Latest standard (RFC 9580)"** (owner, 21 Nov 2026: "keep the existing functionality exactly the same
and add another, new mode which uses the latest OpenPGP standard, which may or may not be compatible with GPG";
settings and words `src/lib/pgpstd.ts`; unit `tests/unit/pgp9580.test.mjs` 68, e2e `tests/e2e/pgp9580.e2e.mjs` 40 —
against **rPGP** (rsop 0.12, rpgp 0.21) and **Sequoia PGP** (sqop 0.38, Sequoia 2.4), found by `$RSOP` / `$SQOP` or on
the PATH (build commands: docs/HANDOFF.md; skipped with a note where missing)). A "Standard" switch above the five
actions: **GnuPG-compatible** (the default — the tab exactly as it was; `gpgConfig` is its old settings, its suite
unchanged) or **Latest standard**: Generate makes a **v6 key**, Ed25519 + X25519 or Ed448 + X448, its secret parts
locked with **Argon2** (3 passes, 4 lanes, 64 MiB — RFC 9580's second recommended setting; the first wants 2 GiB, too
much for a phone) and AES-256 in OCB mode, asking for SEIPDv2 with AES-256 / OCB; Encrypt writes **SEIPDv2** (AEAD; OCB
first, the cipher both sides list) with v6 session keys, a password through Argon2 into a v6 SKESK; a recipient key
that does not offer SEIPDv2 (every GnuPG key) gets **SEIPDv1 with v3 session keys, as RFC 9580 §5.1 requires** — the tab
names those keys; Sign makes v6 signatures with a v6 key (SHA-512); **every result says its format** ("Format: SEIPDv2 —
AES-256 in OCB mode (AEAD, RFC 9580) · v6 session key for 1 key", "Made: v6 signature (RFC 9580) · Ed25519 · SHA-512"),
Decrypt and Verify too (also what another program made: Sequoia stretches passwords with iterated S2K inside a v6
SKESK, and the line says so). GnuPG 2.4 reads none of it (it follows LibrePGP) — said in the tab; it still decrypts the
SEIPDv1 messages this mode writes to its keys. A message encrypted with `format: 'object'` (to read its format)
keeps its data as a stream: `readOut` joins what `armor()` / `write()` give (the tab showed "[object Object]"). **Not there: post-quantum keys** (RFC 9980,
ML-KEM-768 + X25519 / ML-DSA-65 + Ed25519 — rPGP and Sequoia have them); OpenPGP.js 6.3.2, the newest release, does not.
A later step when the library has them (engine unchanged: docs/WASM-AUDIT.md, tab 100).
**Every password and passphrase of Encrypt is typed twice (to-do #30; owner, 26 Nov 2026: "in OpenPGP, for all possible
encrypt modes where a password or passphrase is asked, it should be asked twice (2 input fields), not just once"), in
both standards:** the message password with "Repeat password" (a typo there locks the message for good) and the signing
key's passphrase with "Repeat passphrase"; a line under the boxes says, as they are typed, when the two differ; Encrypt
refuses two that differ and makes nothing; Enter in the second box encrypts. Generate asked twice already; Decrypt and
Sign open what exists — one box. e2e `pgp` 40 (+6), `pgp9580` 27 with rPGP's rsop (its encrypting helper fills both boxes).

### Sodium Encrypt (libsodium, symmetric only)
Files **and** typed text. Argon2id (`crypto_pwhash`) derives a key; data encrypted with
`crypto_secretstream_xchacha20poly1305` in 64 KiB chunks (authenticated, detects truncation/reordering,
constant memory). Strength presets: Interactive (ops 2, 64 MiB), Moderate (ops 3, 256 MiB, default on
PC), Sensitive (ops 4, 1 GiB, PC only). Parameters stored in the header. Text output is Base64.
**File format** (all integers little-endian) — see `docs/sodium-format.md` and the reference decryptor
`tools/sodium_decrypt.py` (PyNaCl), so files are never locked to this app:
```
magic   8 bytes  "USODIUM1"
alg     1 byte   2 = Argon2id13
ops     4 bytes  opslimit
mem     4 bytes  memlimit in KiB
chunk   4 bytes  plaintext chunk size (65536)
salt   16 bytes
header 24 bytes  secretstream header
then ciphertext chunks: each = chunk plaintext + 17 bytes; last chunk carries TAG_FINAL
```
The 41..61-byte header (everything before the first chunk) is also used as additional data? — No: AD is
empty; integrity of parameters is implicit because wrong parameters derive a wrong key and the first
chunk fails to authenticate.
**As built after the Nov 2026 bug hunt** (`sodium_` in `src/tools/security.ts`; format `src/lib/usodium.ts` and
`src/lib/sodium-format.ts`; unit `tests/unit/usodium.test.mjs` 43, e2e `tests/e2e/sodium.e2e.mjs` 25): **the cryptography is
libsodium.js** (`libsodium-wrappers-sumo`, libsodium 1.0.22 — `src/wasm/libsodium.ts`) in the crypto worker; the 61-byte
header stays crypto.wasm's (our C); the format is unchanged (files of either engine open with the other; PyNaCl's
reference decryptor opens both). Encrypted text is read as people paste it — Base64 standard or URL-safe, broken over
lines, in quotation marks, or a whole share link (`readEncryptedText`); a .txt file holding it is read as the encrypted
bytes (`encryptedTextFile`); what is not encrypted text is said in words. The key derivation shows an indeterminate
progress with the memory it takes, and a failure to get that memory is said. The version in the note comes from the
worker after a run. The password box is a new password when encrypting and a plain one when decrypting (the browser must not offer to
make one up there).

### Encrypted Share Link — as built after the Nov 2026 bug hunt
(`sharelink` in `src/tools/security.ts`, reading a link `readShareLink` in `src/lib/sodium-format.ts`; unit in
`tests/unit/usodium.test.mjs`, e2e `tests/e2e/sharelink.e2e.mjs` 26.) The message is encrypted as Sodium Encrypt's text is
(USODIUM1, Argon2id "Interactive", libsodium.js in the crypto worker) and the bytes go into the link as URL-safe Base64
after `#/sharelink?d=` — the fragment, which browsers never send. **Composer:** message, password of at least 6
characters typed twice, "Copy link" / "Share"; a link longer than 2,000 characters gets a note with its length (some
apps cut long links; for a long text, Sodium Encrypt and a file). **Recipient:** the link is read as the page opens —
what follows `d=` up to the next `&`, space, quotation mark or bracket, without the full stop or comma of a sentence,
percent-escapes undone, white space dropped; a link that is empty, holds characters a link never has, is cut short
(a length Base64 cannot have, or fewer than 78 bytes) or was not made by this tab is said in words and there is no
Decrypt button. An empty password is asked for; a failure of the cipher says "the password is wrong, or the link was
cut or changed on the way" (the two cannot be told apart). Enter decrypts; the password box is not a new-password
box. "New message" goes back to the composer.

### Hash / Checksum
Algorithms: MD5, SHA-1 (legacy, labelled), SHA-256, SHA-512, SHA3-256, SHA3-512, BLAKE2b-256,
BLAKE2b-512, CRC-32. Streaming (large files), progress, paste an expected checksum to verify, compare
two files, hash typed text.
**As built after the Nov 2026 bug hunt** (`hash` in `src/tools/security.ts`; algorithms `src/lib/hashes.ts`, expected
checksums and lists `src/lib/checksums.ts`, worker `src/workers/hash.worker.ts` + `src/lib/hash-client.ts`; unit
`tests/unit/hash.test.mjs` 106, e2e `tests/e2e/hash.e2e.mjs` 40; reference `python3 scripts/make-hash-reference.py` —
needs `pip install pycryptodomex blake3 xxhash crc32c`; the unit and e2e suites also run sha*sum, b2sum, cksum, openssl,
and — where installed — `xxhsum` and `rhash` (`apt install xxhash rhash`)). **Engine: hash-wasm 4.13** (docs/WASM-AUDIT.md,
103) in its own worker, fetched with the first Compute or the first typed text; **Stop** ends a run. 23 algorithms: the
nine above, and under "More algorithms" SHA-224, SHA-384, SHA3-224, SHA3-384, Keccak-256, BLAKE2s-256, BLAKE3,
RIPEMD-160, CRC-32C, CRC-64 (XZ), Adler-32, xxHash64, XXH3-64, XXH128 (each chip's tooltip says where it is used).
Files are read 4 MiB at a time (progress with bytes and speed); text is hashed as it is typed (UTF-8). Shown as hex,
HEX or Base64; Copy gives what is shown. **The expected checksum** box (or a checksum list chosen with the files —
SHA256SUMS, *.sha256, *.md5, *.sfv, B2SUMS …, read and not hashed) takes a checksum as people paste it: hex in any case,
in groups or bytes apart, `0x`, Base64 / URL-safe Base64 (16 bytes and more), lines of sha*sum / b2sum / b3sum /
xxhsum (also `--tag` and `*binary` and coreutils' escaped names), openssl dgst, .sfv, certutil -hashfile, Get-FileHash
(table and list), `sha384-…` integrity values, and a download page's sentence ("SHA-256: …"). Lines with a file name
check that file (by the name as written, its last part, then without regard to case); a list's summary names the
files that do not match and the listed files that were not chosen. An algorithm the checksum names, or the usual one
of its length (8 → CRC-32, 16 → xxHash64, 32 → MD5, 40 → SHA-1, 56 → SHA-224, 64 → SHA-256, 96 → SHA-384, 128 → SHA-512)
is worked out as well when not chosen, and the tab says so; a mismatch names the other algorithms of that length with
"Try those too"; the verdict follows the box as it changes. **Two or more files** are compared by size and a secure
hash (BLAKE3 on the side when only weak ones are chosen) and the identical ones named. **Checksum list** card: the
files in the format of the command-line tool (CRC-32 as .sfv), Download as SHA256SUMS, MD5SUMS, B2SUMS, B3SUMS …
(`sha256sum -c` accepts it; a name with a backslash is written as it is — Ubuntu 26.04's `sha256sum`, uutils 0.10, and BusyBox read no escaped line — and only a line break is escaped as coreutils escapes it).

### Passwords
Random passwords (length, sets, exclude look-alikes, require each set) and diceware passphrases
(EFF large wordlist, 7776 words, CC-BY 3.0, `public/data/eff_large_wordlist.txt`). Shows entropy bits.
Randomness from libsodium `randombytes_uniform` (→ `crypto.getRandomValues`).
**Password Generator as built after the Nov 2026 bug hunt** (`password` in `src/tools/security.ts`, `src/lib/passwords.ts`;
unit `tests/unit/passwords.test.mjs` 25, e2e `tests/e2e/password.e2e.mjs` 25): randomness from **libsodium.js**
(`randombytes_uniform`, docs/WASM-AUDIT.md 104; the chunk comes as the tab opens — passwords are shown at once).
Length 4 – 128 by slider or box; upper, lower, digits, symbols (the symbols box: only printable ASCII that is not a
letter or digit, each once; what else was typed is named); "Avoid look-alikes" drops I l 1 | O 0 o ` ' ". With two or
more sets and a length that can hold them, every set is used at least once (a draw that misses one is drawn again, so
every allowed password is equally likely). The entropy is log2 of the number of passwords the settings allow
(inclusion–exclusion, BigInt) — Weak < 40, Fair < 64, Strong < 90 bits, Very strong above; the line under it gives the
alphabet's size and the rule. Five passwords, each with "Copy password n"; a click selects a whole password.
**Passphrase Generator as built** (`passphrase` in `src/tools/security.ts`, `src/lib/passphrases.ts`; unit
`tests/unit/passphrases.test.mjs` 13, e2e `tests/e2e/passphrase.e2e.mjs` 16): libsodium.js `randombytes_uniform` (docs/
WASM-AUDIT.md 105); the EFF large list is checked as it arrives (exactly 7,776 different words of a – z and hyphens,
else "the word list did not arrive whole" and nothing is made; SHA-256 `6d557f06…` in the unit suite); 3 – 12 words,
separator hyphen / space / dot / underscore / none, capitals, a digit after a random word; entropy = words × log2(7,776)
+ log2(10 × words) with the digit; "Copy passphrase n".

### Is This Screenshot Real? — BUILT (potentials #82; built 28 Nov 2026 — group 2 of the suggested order)
(`realcheck` in `src/tools/realcheck.ts` + `.css`, the rules `src/lib/realcheck.ts` (no DOM), the picture's checks `src/workers/realcheck.worker.ts`,
the engines **jpegcoef.wasm** (libjpeg-turbo 3.1.3's coefficient reader and our C, `wasm/jpegcoef/glue.c` — §5.1w) and imgproc.wasm's `forensic.c`; unit
`tests/unit/realcheck.test.mjs` 95, e2e `tests/e2e/realcheck.e2e.mjs` 42; fixtures `tests/fixtures/realcheck/` with `truth.json` — a receipt received by
WhatsApp, a genuine PNG, an amount changed after a JPEG save, Photoshop's metadata, a preview that still shows the old amount, text no payment app
writes, a photo with a part cloned (also stored turned), a camera's photo —, made by `python3 scripts/make-realcheck-shots.py`; measured on `python3
scripts/make-realcheck-eval.py OUT` with `node scripts/measure-realcheck.mjs OUT`.) The owner's words (potentials #82): "a 'payment successful' UPI
screenshot or any photo checked for signs of editing — the software that saved it (ExifTool), a second JPEG save (error-level analysis, the quantization
tables), patched or copied areas — with plain words on what it can and cannot prove (signs, never a proof that a picture is genuine)".
- **An earlier JPEG save, and the parts not saved like the rest** (JPEG ghosts — H. Farid, 2009): a JPEG's **stored DCT coefficients** read by
  jpegcoef.wasm (libjpeg-turbo's `jpeg_read_coefficients`: baseline, progressive and arithmetic-coded files; no pixel decoded — the coefficients are
  exact, decoded pixels are rounded and clipped), each 8 × 8 block's luminance quantized again at every quality from 30 to the file's own (libjpeg's
  standard tables; the file's quality told from its tables) and its error summed — the DCT is orthonormal, so the coefficients' error is the pixels'
  (Parseval) → a curve over the qualities. **An earlier save** is a dip of that curve below the file's quality, the curve rising after it to more than
  1.06 × its depth, on 200 blocks with texture and more; its quality where the coefficients sit closest to a quality's grid near the dip (`jc_grid`).
  **The parts:** each block's error at the earlier quality, Farid's normalisation, smoothed over 5 × 5 blocks; blocks above the median + max(4 × the
  median deviation, 0.06) make an area when it holds 12 blocks and more over two rows, stands out by more than 0.08 and holds less than a fifth of the
  blocks looked at; areas within 24 px are one. Left out: blocks with a colour clipped at 0 or 255 in 5 % of their pixels (`p_block_clip` — a saturated
  bubble loses in decoding what a save left in it), flat blocks, blocks whose errors hardly change with the quality (a faint line), a JPEG's partial last
  row and column. A JPEG with tables of its own (a camera's, a program's) or a quality below 45 is not looked at, and said.
- **A PNG that was a JPEG:** the same ghosts in its pixels (imgproc `p_jpeg_ghost`, `p_jpeg_grid`): a phone saves a screenshot straight as a PNG; one
  that went through a JPEG first was sent through a chat app, or edited and saved as a PNG — and a part changed after that JPEG is found the same way.
- **Copied areas** (J. Fridrich's copy-move search, imgproc `p_copy_move`: 16 × 16 blocks by the means of their 4 × 4 parts, sorted, the shifts that
  many share and that no repeating pattern explains): in a photo only — a screenshot (a fifth of it exactly one colour) repeats its letters and icons
  by nature, and the tab says so —, on a copy at most 1,024 px long.
- **The preview inside the file** (ExifTool's ThumbnailImage, PreviewImage, PhotoshopThumbnail — `readPreviews`): against the picture made as small, in
  12 × 12 cells (`p_cell_diff`; dark bars round a camera's 4 : 3 preview trimmed): cells that differ by 8 levels and more and by 6 × the typical cell + 4
  are outlined — the old amount where the picture shows a new one; a preview of another shape: the picture was cropped after it was made.
- **The metadata** (ExifTool, as the EXIF tab reads it): an editing program in its software tags or comment (Photoshop, Lightroom, GIMP, Snapseed,
  PicsArt, Canva, Pixlr, Photopea …), an editing history (XMP), changed long after it was taken (worth a look), the camera, a screenshot program, no
  metadata at all (said: usual for screenshots and for anything sent through a chat app).
- **The text** (read as the Screenshot Finder reads a screenshot: Tesseract's sparse text, the picture made ready by imgproc): a weekday that is not
  the date's, a date still to come, the status bar's clock 2 – 60 minutes before the payment's time (a 12-hour clock taken modulo 12 hours), a UPI
  reference that is not 12 digits, the amount in large letters against the amount on its labelled row (a ₹ read as 7, as % or not at all allowed
  for). Dates, times and amounts by the Paper Deadlines tab's readers (`src/lib/deadlines.ts`).
- **The answer, in plain words:** "A sign of editing found" / "3 signs of editing found" (any strong sign), "Saved again — no clear sign of editing" (only
  saves), or "No sign of editing found"; the signs in three groups — **Signs of editing**, **Worth a look**, **About the file** — each with its
  places outlined on the picture (the first two at first; "On the picture" shows or hides them); the file's facts (kind and size, the JPEG's quality,
  tables and colour sampling, the earlier save's quality, screenshot or photo, the software, camera, dates, comment, the preview's size); **Error levels
  — look for yourself** (the picture saved again at quality 90, the difference × 12 as a heat scale: imgproc `p_ela`); the text read; **What this can
  and cannot tell** (a fake made from scratch, or shown by a fake-payment app, leaves no trace — no sign found is not genuine; a chat app saves the
  picture again; the OCR may misread a digit; an editing program says the picture went through it, not what was changed). Under it, always: **"Only
  your account proves a payment"** — open the bank's or the UPI app's own history before handing over goods or money.
- **The tab:** a screenshot or photo chosen, dropped or pasted (Ctrl+V, "Paste image") — **no camera** (exempt: a picture taken here and now has
  nothing to check); a JPEG's EXIF turn followed (the blocks as stored, the places on the picture as shown — `orientBox`); four checks at once, each
  with its progress (the picture, the metadata, the preview, the text); the newest picture wins. Nothing is stored or sent. **Lazy:** at open the tab's
  code (26 KB, 2 KB of styles); with the first picture the worker (26 KB), imgproc.wasm, jpegcoef.wasm (125 KB), ExifTool and Tesseract; leaving the
  tab ends the worker and the reader.
- **Measured** (`make-realcheck-eval.py`: 17 pictures of the repository — the Finder's screenshots, a chat, a dark chat, two web pages, the receipt,
  the astronaut and four JPEG photos — saved once at ten qualities, twice (60 – 95 → 78 – 98, and the other way round), and edited between the two
  saves (a rectangle painted the colour round it and an amount drawn in, as an amount is changed); 19 as PNGs: never a JPEG, a JPEG made a PNG at four
  qualities, and edited after that JPEG): **JPEG** — an earlier save found on 243 of 251 files saved before at a lower quality (its quality exact on
  212, within 2 on 241) and on none of 225 saved once (or before at a higher quality, which leaves no trace); the edited part found on 86 of 119
  files edited after a save, and **an area on none of the 323 files nobody edited**; **PNG** — the JPEG before found on all 152 (exact 142, within 2:
  150), on none of 19 never a JPEG; the edited part on 50 of 76, an area on none of 95. The edited part by the saves: 14 – 17 of 17 where
  the two are 10 qualities apart and more (60 → 80, 70 → 90, 78 → 92, 80 → 95), 13 of 17 at 75 → 85, and missed where they are close — 85 → 95
  9 of 17, 90 → 98 2 of 17 —; a PNG made from a JPEG at 60 or 75 19 of 19, at 85 12 of 19, at 92 none: two saves that close leave the edited part
  nothing to stand out by. About 0.3 s a 720 × 1600 JPEG and 0.4 s a PNG in Node; in the browser each test picture checked in 0.4 – 1.4 s, its
  verdict and places as truth.json says.

### Scam & QR Check — BUILT (potentials #83; built 28 Nov 2026 — group 2 of the suggested order)
(`scamcheck` in `src/tools/scamcheck.ts` + `.css`, the engine's answers `src/lib/links.ts`, the engine **devcore-links.wasm** (`wasm/devcore/src/links.rs`,
`links_data.rs` — feature `links`, 1.9 MB) — §3a; unit `tests/unit/links.test.mjs` 40, e2e `tests/e2e/scamcheck.e2e.mjs` 42 (+ the camera sweep's entry);
the references `tests/fixtures/links/reference.json` from `/usr/bin/python3.12 -I scripts/make-links-reference.py` (publicsuffixlist, PyICU,
Unicode's own data files at a pinned commit) and ClearURLs 1.28.0's own code run in Node (`tests/lib/clearurls-ref.mjs`); the QR pictures by
`python3 scripts/make-scam-qr.py`.) The owner's words (potentials #83): "paste an SMS, WhatsApp message or link, or scan a QR before paying → checked
on the phone: the domain it really goes to, look-alike letters, short links, a UPI QR that asks you to pay, the wording scams use — a verdict and
what to do".
- **In:** a text box (an SMS, a WhatsApp or e-mail text, a link, a UPI ID; at most 20,000 characters — said), **Paste**, the examples; **a QR code**
  — a picture chosen or dropped, **Paste image**, or the camera (phones: the back camera; PCs: the webcam) — read by zxing-cpp (several codes in one
  picture), its text put in the box and checked ("The QR code holds a UPI payment request"); a picture without a code is said with how to take one.
- **Every link** (`links:analyse`): **the site it really goes to** — the registrable domain by the **Public Suffix List** (psl 2.1.266: github.io,
  web.app, s3.amazonaws.com are sites anyone can make — said with the service's name), the name as it travels (xn--…) beside the one shown;
  **the brand it is** (a list of Indian and world banks, shops, government sites, couriers, payment apps, mail and social sites with their own
  addresses — State Bank of India: sbi.co.in, onlinesbi.sbi, sbi.bank.in …; YouTube: youtube.com, youtu.be …) **or imitates**: look-alike letters
  of other alphabets (UTS #39's skeletons: hdfcbаnk.com with a Cyrillic а — "‘а’ (Cyrillic letters) where hdfcbank has ‘a’"), characters no
  name is written with (UTS #39's identifier profile — Chrome shows such names as xn--…), the brand's own address put in front of another site
  (indiapost.gov.in-track.cc), one letter away (a typo — a scam on a risky ending or a site anyone can make), the brand's name in another site
  (sbi-kyc-update.in); a short link (bit.ly … — cannot be followed here: nothing is sent), a brand's own short links (amzn.to, forms.gle) as
  theirs; places on a brand's site anyone can fill (a Google Form, a GitHub page — said); an address of numbers, another port, plain http, user
  info before an @, an app file (.apk), javascript:, an Android intent and where it falls back to; a redirect (Google's, Facebook's, YouTube's)
  unwrapped and its target checked too; **a UPI link** (upi://pay, a mandate): who it pays, the amount as India writes it (₹4,999), the note, the
  handle's app or bank, "it asks YOU to pay — a QR code or a UPI link can only take money from you", a refund or a prize named in it, a bank's
  name typed into the payee's name, AutoPay.
- **The message** (`links:scan`): its links, e-mail addresses, UPI IDs and phone numbers (an Indian number, a number abroad, toll-free), and
  **the wording scams use**, read with every link and UPI ID masked (the words inside an address are not the message's; a sentence that runs over
  one is): a code asked for (OTP, PIN, CVV), scan or PIN to receive, pay first to receive (a refund, a prize, a loan, earnings, a parcel; "pay …
  to claim"), approve a request, screen-sharing apps, app files, KYC / PAN / Aadhaar updates, threats to block, electricity cut tonight, hurry,
  prizes, fees, easy jobs, sure returns, police and courts, "digital arrest", parcels held, a call to a number — a "never share your OTP" warning
  is no sign (negations read). **The verdict:** a scam (any strong sign), be careful, the real site (a link alone, the brand's own), or no sign
  found; signs that are innocent alone but together, with a link or a number to act on, are what scam messages look like (said).
- **The answer:** the verdict with its signs in one line ("4 signs — asks you to update your KYC …; and 1 more"); the message with each link,
  number, UPI ID and scam phrase marked (a number inside a phrase carries both marks; a legend of what it has); the signs in three groups;
  a card for each link (the site, the brand or what it imitates, as written, its signs, where a redirect leads, **Copy the clean link** for a link
  that is not a scam's); the phone numbers; **what to do** — do not open, call or pay; call the bank on its own number; India's cyber-fraud
  helpline **1930**, cybercrime.gov.in, Sanchar Saathi's Chakshu — and that no sign found is no proof. Everything happens on the device; the
  text is kept while the page is open (nothing stored); a link handed over by Clean Link opens here. **Lazy:** at open the tab's code (14 KB with
  its styles); devcore-links.wasm with the first text, zxing-cpp with the first picture.
- **Measured** (unit, the engine against independent readers): the Public Suffix List as publicsuffixlist reads the same list version (115 hosts);
  the skeletons as Unicode 18.0's confusables.txt makes them and as ICU 74 does where the versions agree, the restriction levels as ICU's
  SpoofChecker with UTS #39's profile (102 texts); 815 links cleaned exactly as ClearURLs 1.28.0 cleans them (a sample link for 196 of its 206
  providers, 400 with the parts every site loses), and the addresses it blocks outright; 42 links and 20 messages with their known verdicts and
  signs; every span on its text; 1,500 random texts, none traps; a lone surrogate refused by the engine and mended by the page. e2e: every example, single links, three QR pictures (a "refund" request, a shop's sticker photographed turned and soft, two codes in
  one picture — read by zbar as by the tab), the clipboard's text and picture, the webcam showing a code, nothing sent anywhere.

### Clean Link — BUILT (potentials #101; built 28 Nov 2026 — group 2 of the suggested order)
(`cleanlink` in `src/tools/cleanlink.ts` + `.css`, the engine devcore-links.wasm (Scam & QR Check's); e2e `tests/e2e/cleanlink.e2e.mjs` 35.) The owner's
words (potentials #101): "paste a link → its tracking parts (utm_, fbclid, gclid, igshid, si …) taken off, Amazon and Flipkart links cut to the
product, redirects unwrapped — copy or share the clean link".
- **The cleaning** (`clean` of the engine): **ClearURLs' rules** (`data.min.json` at a pinned commit, LGPL-3.0 — every provider's tracking
  parameters, referral marketing left as ClearURLs leaves it by default, its redirect rules, its exceptions) applied as the extension applies them
  (held to its own code: the same address for 815 links); **the product's own address** beside it — Amazon's /dp/<code>
  (the product's name in the path and /ref=… out), Flipkart's /<name>/p/<item>?pid=<variant> (the variant kept, as Flipkart's Share gives it; the
  words searched out); redirect wrappers unwrapped (Google's /url?q=, Facebook's l.php, YouTube's /redirect …) and the target cleaned in turn.
- **The tab:** a box (a link, or a text with links; Paste; examples) → a card a link: the clean link (large, a tap selects it), **Copy**, **Share**
  (phones), **Open** (a new tab, no referrer — not for a scam's link); "It went through Google's redirect — unwrapped"; "Amazon's product link
  cut to the product's own address"; **Taken off: n parts** (folded above six) — each part, what it is ("the share ID — tells the site who shared
  the link") and whose rule; "clean already"; a short link (where it leads shows only when opened — nothing is sent); **where it goes** ("It goes to
  amazon.in — Amazon's own address"; a redirect: where it leads); a scam's link said ("looks like a scam" and why) with **Check it in Scam & QR
  Check** (the link carried over). A text with several links: **the text with clean links** (Copy the text, Copy all the clean links, Share) and
  "3 links · 2 cleaned". The text kept while the page is open; nothing stored or sent. **Lazy:** at open the tab's code (8 KB with its styles);
  devcore-links.wasm with the first link.
- **Measured:** every example and the links of a text cleaned exactly as ClearURLs 1.28.0 itself cleans them (its code run in Node in the suite; 815 links in the unit suite),
  the product links to the product's own address; Copy, Open's address and attributes, the hand-over to Scam & QR Check.

### Zip
Create zip (optional AES-256 password, WinZip AE-2 format) from multiple files; extract zip (incl.
AES/ZipCrypto passwords) and 7z/rar/tar/gz/bz2/xz via libarchive. Download single entries or all.
**Create Zip as built after the Nov 2026 bug hunt** (`zip` in `src/tools/archive.ts`, names and password rules
`src/lib/archive-names.ts`, worker `src/workers/sevenzip.worker.ts` + `src/lib/sevenzip-client.ts`; unit
`tests/unit/archive-names.test.mjs` 13, e2e `tests/e2e/zip.e2e.mjs` 28 — Python's zipfile, pyzipper, py7zr and the
native 7z read the results; `pip install pyzipper py7zr`, `apt install 7zip`). **Engine: 7-Zip 24.09 compiled to
WebAssembly (7z-wasm)**, fetched with the first archive, a fresh instance per archive, the files mounted read-only
(WORKERFS) with their own dates; **Stop**. Formats: **Zip** (deflate 0 – 9, UTF-8 names, AES-256 in WinZip's format) or
**7z** (LZMA2, AES-256, file names encrypted too unless switched off). Password: at least 4 characters, typed twice;
for a zip ASCII only (7-Zip and WinRAR cannot take other letters for a zip) — 7z takes any. Names: folder paths kept,
no leading / or .. parts, the same name again becomes "name (2).ext". Above 1.5 GB of input (256 MB on phones) a zip is
written by **zip.js** piece by piece (said in the tab) and a 7z is refused — 7-Zip holds the archive in memory.
**Extract Archive as built** (`unzip` in `src/tools/archive.ts`, the listing `src/lib/sevenzip-text.ts`, safe names
`safeParts` in `src/lib/archive-names.ts`; e2e `tests/e2e/unzip.e2e.mjs` 38 — `apt install unar` for the RAR reference):
**7-Zip (7z-wasm) reads every archive** — zip (AES, ZipCrypto), 7z (encrypted names too), RAR 1.5 – 5 (encrypted
headers too), tar, gz, bz2, xz, iso, cab, wim, cpio, arj, lzh, rpm, deb, dmg …; a tar inside gzip / bzip2 / xz is opened
in its turn. The password is asked for when needed and the same file opened again with Open or Enter; a wrong password
and a damaged archive are said (7z / RAR headers that do not decrypt: "wrong password — or damaged"). Files listed with
size and a lock when encrypted (first 2,000); one file at a time, "Save all to a folder" (File System Access; names made
safe) or "Download all as .zip" (7-Zip re-zips them) — the last two up to 1.5 GB (256 MB on phones). Stop.

### QR Codes
Generate: text, URL, Wi-Fi (WPA/WEP/none), UPI payment link (`upi://pay?pa=…&pn=…&am=…`), email, phone,
SMS, contact card. Error-correction level, size, colours, PNG/SVG download. Scan: camera (back camera
on phones) or image upload.
**QR Generator as built after the Nov 2026 bug hunt** (`qr` in `src/tools/codes.ts`, contents and checks
`src/lib/qrdata.ts`; unit `tests/unit/codes.test.mjs` 39, e2e `tests/e2e/qr.e2e.mjs` 27 — read back by the Scanner tab
and by zbar, `apt install zbar-tools`). Engine zxing-wasm 3.1.7 (docs/WASM-AUDIT.md 106). Wi-Fi as ZXing describes it
(\ ; , : " escaped; WPA 8 – 63 characters or 64 hex digits, WEP lengths, SSID ≤ 32 bytes — warnings, the code is still
made); UPI as NPCI writes it (`pa=` with its @, values percent-encoded, `am=` with two decimals and `cu=INR`; the
amount read as people type it — ₹ / Rs / INR, Indian or international commas; "49,50", three decimals, 0 or less are
refused and no code is made; a note above ₹1 lakh, for a UPI ID that does not look like one, and for notes over 50
characters); vCard 3.0 (RFC 2426 escaping); mailto (subject and body percent-encoded); SMSTO and tel with the digits
and +; VEVENT (RFC 5545 escaping of the title and place, local times in UTC, an end before the start refused). "What
the code holds" shows the exact text. Colours: a light code on a dark ground or contrast below 3 : 1 is warned about.
Too much text is said in words. The newest text wins when zxing answers out of order. PNG (256 – 4,096 px, saved as
qr-code.png) and SVG.
**Barcode Generator as built** (`barcode` in `src/tools/codes.ts`, checks `src/lib/barcodes.ts`; unit
`tests/unit/barcodes.test.mjs` 26 — GS1 check digits against python-stdnum, `python3 scripts/make-barcode-reference.py`;
e2e `tests/e2e/barcode.e2e.mjs` 50 — read back by the Scanner tab, zbar and libdmtx). Twelve formats (EAN-13, EAN-8,
UPC-A, UPC-E, Code 128, Code 39, Code 93, ITF, Codabar, Data Matrix, PDF417, Aztec). Before zint draws: EAN / UPC digits
only (hyphens and spaces of an ISBN dropped), the check digit added or checked ("should be 0, not 1"), zeros zint
adds in front said and the full number shown; UPC-E 6 – 8 digits with number system 0 / 1; ITF digits (a zero added
in front of an odd count, under 6 digits pointed out); Code 39 upper-cased with a note, its characters checked;
Codabar's A – D start and stop; Code 128 Latin-1 only, Code 93 ASCII only (the 2-D formats take any text). zint's own
errors without their numbers. A typed value stays when the format changes; an untouched sample is replaced.
**QR & Barcode Scanner as built** (`scan` in `src/tools/codes.ts`, `describeCode` in `src/lib/qrdata.ts`; e2e
`tests/e2e/scan.e2e.mjs` 21): back camera (getUserMedia; a second Start ends the first stream; refused / missing / busy
cameras said in words; a frame every 250 ms, one that cannot be read is skipped), an image file, or a screenshot pasted
with Ctrl+V. Each code once, newest first, titled with its format ("QR code · Wi-Fi network") and shown field by
field: Wi-Fi (network, password with its own copy button, security, hidden), UPI (payee, ID, amount, note; "Pay with a
UPI app"), vCard / MECARD ("Save contact (.vcf)", CRLF), VEVENT ("Add to calendar (.ics)", wrapped in VCALENDAR; UTC
times in local time), mailto, SMSTO / sms:, tel:, geo:, http(s) links (the site shown; opened in a new tab with
noopener); javascript: and data: stay text. The raw text is always shown with Copy; Clear empties the list.

### Visiting Card → Contact — BUILT (potentials #89; owner's pick of 27 Nov 2026 — group 4 of the suggested order)
(`visitcard` in `src/tools/visitcard.ts`, the card's wording and the vCard `src/lib/visitcard.ts` (no DOM), the second look
`src/lib/snapsecond.ts`; the numbers by devcore-ids.wasm's `ids:tel`; unit `tests/unit/visitcard.test.mjs` 80, e2e `tests/e2e/visitcard.e2e.mjs`
30 (+ the camera sweep's entry); fixtures `tests/fixtures/snaps/card-*.jpg` — eight cards of our own making, `truth.json` —, by `python3
scripts/make-snap-photos.py`.) The owner's words (potentials #89): "photograph a business card → name, phone numbers, e-mail, company,
address → a contact file (.vcf) to save, or its QR" — "phone numbers by #33's libphonenumber if built": #33 is not built, so the
Number Detective's engine reads them (libphonenumber's rules for India, every country's calling code).
- **Reading the photo:** the camera helpers' way (`SNAP_READ`, §3 "Router Sticker → Wi-Fi QR") — with `invertDark` for a dark card
  (PaddleOCR read one as it stood: "Parther", the e-mail's domain wrong, the address lost; turned over, Tesseract read it all) — and a
  QR code on the card by zxing-cpp: a **vCard** (2.1 with quoted-printable, 3.0 as iPhones write it — grouped properties, several
  TYPE parameters —, 4.0 with tel: URIs) or a **MECARD** is read exactly, and the printed text adds what it leaves out (`mergeContacts`).
- **The card's wording** (`readCard`): each line cut into its parts (two columns: an address beside the numbers); then, in this
  order, **e-mail addresses** (a label before them, spaces round the @, © read for @), **websites** (www., http(s)://, or a bare domain
  in lower case with a known ending — not B.Tech, Pvt. Ltd. or St. Mary's), **phone numbers** (labels before them — M, Mob, Mobile,
  Cell, WhatsApp, HP; Tel, Ph, T, P; O, Off, Office, W, Direct, Board; R, Res, Home; F, Fax; Toll free — or after them in brackets:
  (M), (O), and (0), an (O) read as a zero; a second number after a slash takes the first's label; "+44 (0)20" the trunk (0) left
  out; not the PIN code of an address, not a GSTIN), **the address** (lines of one column one after another that score as an
  address: a PIN code, a UK postcode, a US state and ZIP, street words — Road, Floor, Plot, Nagar, Suite …; St and Dr only after a
  word —, a house number, a country, an Indian state), then **the name** (a few capitalised words, no digit, no company or title word;
  scored by the size of its letters, a title before it — Dr., Shri, CA … —, and above all by agreeing with an e-mail address on the
  card: ananya.iyer@ → Ananya Iyer), **the company** (Pvt. Ltd., LLP, Inc …, company words, and a domain it spells: kaverisoft.in ←
  Kaveri Software), **the job title** (title words; next to the name scores more); what is left is "Also on the card" (a slogan, a
  GSTIN), each line addable to the note.
- **Names** (`splitName`): a title before (Dr., Mr., Prof., Er., Adv., CA, Shri, Smt. …) and degrees after (", MD", MBBS, PhD …) set
  apart; the last word the last name (a switch: the family name first); a name in capitals given its capitals only at the start of
  each part (ANANYA IYER → Ananya Iyer, O'BRIEN → O'Brien). **Addresses** (`parseAddress`): the street, city, state or region,
  postcode and country — "Bengaluru 560001", "Ahmedabad, Gujarat 382445", "London W1G 9PF, United Kingdom", "San Jose, CA 95134", a
  state after the PIN ("Bengaluru - 560 034, Karnataka").
- **Numbers** (`phoneOf`, the engine's `ids:tel` — §5.1 devcore): an Indian number in libphonenumber's international form (+91 98450
  12345, +91 80 4112 3456) with its kind (mobile, landline and its place, toll-free); another country's with its calling code and the
  card's grouping (+44 20 7946 0958; its own rules are not checked — said under the box); **a number printed without a calling code on
  a card from abroad is that country's first** — the card's calling code from its other numbers, else its address (a US state and
  ZIP: +1; a UK postcode: +44; a country named; the trunk 0 dropped where the country has one): "020 7946 0959" on a London card is no
  landline of Pune, whose STD code is 020 too. The kind: the card's label, else the engine's (a mobile number → Mobile, else Work).
- **A line read again:** a phone number's, an e-mail address's or a website's line Tesseract was unsure of (a word under 90) goes to
  PaddleOCR's recogniser (`secondLook`); the surer reading is kept, but **a number that keeps libphonenumber's rules is never given up
  for one that breaks them**.
- **The contact file:** vCard 3.0 (RFC 2426) — N, FN, ORG, TITLE, TEL with its TYPE (CELL; WORK,VOICE; HOME,VOICE; WORK,FAX), EMAIL,
  URL (https:// added to a bare domain), ADR;TYPE=WORK by its parts, NOTE; text escaped, CRLF, lines folded at 75 octets never inside a
  character; several contacts in one file. Named after the person ("Ananya Iyer.vcf"; "contacts-4.vcf").
- **The tab:** a photo (or the camera; Paste image) → a contact card: the name (one box, its parts said under it), job title,
  company, numbers (kind and number, what the engine says of each under it; on phones the number on a row of its own), e-mail
  addresses, websites, the address by its parts, a note, "Also on the card", "What was read on the card"; its QR code (the vCard, error
  correction L) beside it, following every box; **Save contact (.vcf)** (phones: the share sheet — Contacts), **Save QR (PNG)**,
  **Read the other side** (the next photo is added to this contact: a card with more on its back), Remove. Each photo adds a contact
  at the top; "Save all n contacts (.vcf)", "Remove all", "Type a contact by hand"; phones: the main action in the fixed bar. The
  contacts last while the page is open; nothing is stored. Nothing at open: the OCR, zxing-cpp and devcore-ids.wasm come with the
  first photo, PaddleOCR with an unsure line.
- **Measured** (eight photos — an Indian card with (M) and (0); one with its company above the name and "Mob: … | Tel: …"; a doctor's
  card from London in two columns; one with a vCard QR code, a fax and two mobiles after a slash; a card from the United States; a
  dark card; a card's front and back): every field as printed in Node and in the browser, the two sides one contact; every .vcf the tab
  saves read by **vobject** (Python, the independent reader: N's five parts, FN, the numbers' TYPEs, ADR by its parts, folded NOTE with
  ₹ and Devanagari), the QR code read back by **zbar** and its vCard by vobject.

### Router Sticker → Wi-Fi QR — BUILT (potentials #88; owner's pick of 27 Nov 2026 — group 4 of the suggested order)
(`wifiqr` in `src/tools/wifiqr.ts`, the label's wording `src/lib/wifilabel.ts` (no DOM), the camera helpers' reading `src/lib/snaptext.ts`,
the code `src/lib/qrdraw.ts`; unit `tests/unit/wifiqr.test.mjs` 40, e2e `tests/e2e/wifiqr.e2e.mjs` 24 (+ the camera sweep's entry);
fixtures `tests/fixtures/snaps/router-*.jpg` with `truth.json`, made by `python3 scripts/make-snap-photos.py` — labels of our own
making photographed on a desk; the unit suite reads them through the tabs' own reading path in Node, `tests/lib/snapread.mjs`.) The
owner's words (potentials #88): "photograph the label under the router → its network name and password read → a Wi-Fi QR for guests".
- **Reading the photo** (the camera helpers' way, `SNAP_READ` in `src/lib/snaptext.ts`): the OCR's reading path (§3 OCR, "one reading
  path") with two options made for small things — `layout: 'both'` (read as one block and as a page, the better score kept: as one
  uniform block Tesseract dropped a visiting card's name set larger than the rest; laid out as a page it read nothing of a label with a
  QR code on it and misread a receipt's total) and `small` (a page found that gave fewer than 25 words is still the thing: the whole
  photo, read too, is kept only with clearly more words read surely — confidence 80 and up —, not for more words: a desk's grain read
  as letters gave more, and won); and `invertDark` (light text on a dark ground turned dark on light first — a dark visiting card,
  28 Nov 2026). `linesOf`: each line cut into parts at gaps wider than 1.1 × its height (a label's two columns, a QR code's specks
  beside a value), specks — signs alone, short words read under 45 — left out; a group of digits never by its confidence (Tesseract
  gave "+91 98470" of a dark card's number a confidence of 0, read right). A QR code on the label is read by zxing-cpp on the photo.
- **The label's wording** (`readLabel`): keys as routers print them — SSID, Network Name (SSID), Wi-Fi / WLAN / Wireless Name, Wireless
  Password/PIN, Network Key (Password), WLAN / Wi-Fi / WPA / WEP Key, PSK, Passphrase, Password —, a band in brackets or around the key
  ((2.4G), 5G SSID, (5GHz)), a key's value up to the next key or the part's end (two fields on a line; a value standing apart in the
  next part — a label set as a table — taken), the word right after "Key:" its value whatever it says ("Password: password"), a key
  after a word only with its colon ("Default SSID:"). **Not the Wi-Fi password, set aside and listed:** a password named for the
  router (Admin / Login / Web …), a plain "Password" on a line with a user name or right under one, the WPS PIN, the address of the
  settings page. Names and passwords paired by band, else one password for every name, else in order; a QR code's network (WIFI:,
  ZXing's escapes) first and exact, its lines found on the label. **Characters to look at again** (0 / O, 1 / l / I, 5 / S, 2 / Z,
  8 / B, 6 / G, 9 / g / q, u / v, rn / m, vv / w) named for a password read by the OCR; a WPA password under 8 or over 63 characters
  pointed out.
- **A name's or a password's line read again** when Tesseract was unsure of it (a word under 90): its crop from the picture read goes
  to PaddleOCR (the second reader) — **its recogniser alone, the crop being one line** (`src/lib/snapsecond.ts`, shared with the
  Visiting Card tab; `paddleRead`'s `line` option, 28 Nov 2026: the detector cut a short line into boxes that overlap and their texts
  joined twice what stood in both — "+91 98450" + "0 12345 (M)") —, and the value each reader gives is weighed by the readers'
  confidences (`secondBetter`: the shares of words read right at each confidence, measured for the OCR) — measured: a label's
  "kT7mq2Vr9w" read "kT7mq2Vrow" at 74 by Tesseract in the browser, right by PaddleOCR. The line under the picker says so.
- **The tab:** a photo (or the camera; Paste image), the progress; each network a card — "Network 1 · 5 GHz", "from the label's QR
  code" or "read from the label — check it" — with its name, password (monospace), security (WPA / WPA2 / WPA3, WEP, No password) and
  "Hidden network", all editable, the QR code following the boxes (the QR tab's `wifi()` writer, drawn by zxing-cpp); **Save QR (PNG)**,
  **Card for guests** (1200 × 1650 px: the code, the network and the password — to print or show), Copy password; "Add a network by
  hand"; "Not the Wi-Fi password" (what was set aside, and what it is for); "What was read on the label". Nothing at open: the OCR,
  zxing-cpp and PaddleOCR come with the first photo. The photo and the password never leave the device.
- **Measured** (the five photos — a dual-band router's label, a fiber gateway's with its admin login under the Wi-Fi password, one with
  "Network Name (SSID)" / "Network Key (Password)", a login line and a WPS PIN, an LTE router's with a QR code, the first one
  photographed with the phone held sideways): every network and password as printed, nothing else taken for them, in Node and in the
  browser; every code the tab makes read back by **zbar** (`zbarimg`) — the PNG, the guests' card, after an edit, an open network.

### Number Detective — BUILT (potentials #84; owner's pick of 27 Nov 2026 — group 2 of the suggested order)
(`numcheck` in `src/tools/numcheck.ts`, glue `src/lib/numcheck.ts`, engine `wasm/devcore/src/ids.rs` → **devcore-ids.wasm**
(feature `ids`, 1.1 MB with its tables); unit `tests/unit/numcheck.test.mjs` 68, e2e `tests/e2e/numcheck.e2e.mjs` 33.) The owner's
words (potentials #84): "paste any number or code → what it is and whether it is valid, offline: Aadhaar (Verhoeff), PAN, GSTIN
(mod 36), IFSC, IMEI and card numbers (Luhn), ISBN, vehicle registration (the state code), PIN code (the region), UPI ID, phone
number".
- **What it reads** (one entry a line, up to 50; a label in front is read too — "PAN:", "IFSC code -", "Mobile no.", "IBAN" —
  and puts that kind first): **Aadhaar** (Verhoeff; never 0 / 1 first, never a palindrome — python-stdnum's rules), a **masked
  Aadhaar** (XXXX XXXX 1234), the **VID** (16 digits, Verhoeff), **PAN** (its shape; the 4th letter names the holder — P individual,
  C company, H HUF …; 0000 refused; its check letter's rule is not public, said), **GSTIN** (the state code, the PAN or a tax
  deductor's TAN inside, the registration count, Z, the mod-36 check character — 25, 28, 38, 97, 99 named), **TAN**, **voter ID**
  (EPIC: Luhn on its digits, stdnum's rule, worded softly — older cards differ), **IFSC** (the bank by RBI's code; a sub-member
  bank working through another's code named as itself; **every branch of RBI's list**: 176,918 codes of 257 banks — in the list,
  not in it, or no bank has that code), **UPI ID** (its shape, the handle's app or bank for 55 well-known handles, a mobile
  number before the @, an e-mail address refused), **PIN code** (India Post's directory: 19,586 PIN codes — district(s), state,
  zone; a post office the directory files under another state named apart; one not in the directory: the place of its first
  three digits; zone 9 the Army Postal Service), **Indian phone numbers** (libphonenumber's own patterns for India, run by
  regex-lite: mobile, landline (its place and STD code), toll-free, shared cost, premium, UAN; its national and international
  forms; written with +91, 0, 91 or nothing; short numbers 100, 101, 102, 108, 112, 139, 1091, 1098, 1930; another country's number
  named by its calling code), **vehicle numbers** (the state of the RTO code — old codes OR, UA, TS, DN named; Bharat series;
  Delhi's class letter), **driving licences** (the national format), **passport** (its shape only), **CIN** (listed, the state
  of the Registrar, the year, the kind of company), **Udyam**, **UAN**, **bank account numbers** (9 – 18 digits, said to have no
  check digit); **cards** (Luhn; the network by Braintree's credit-card-type rules — the longest matching prefix, ties to the
  first tried — with RuPay's ranges first; the security code's name and length; numbers of no network are no card),
  **IMEI** (Luhn, the 14-digit form, IMEISV; the type allocation code; the reporting body of the first two digits), **SIM numbers**
  (ICCID: 89, the country by calling code, Luhn), **ISBN** (10 and 13; hyphenated by the International ISBN Agency's ranges as
  stdnum splits them; the other form; the group's language or country), **ISSN** (and its barcode), **barcodes** (EAN-8, UPC-A,
  EAN-13, GTIN-14: the check digit, the GS1 office of the prefix — "not where the product was made"), **IBAN** (mod 97, the
  registry's length and structure per country; India has none, said), **SWIFT / BIC**, **ISIN** (Luhn on the letters as numbers;
  INE / INF named), **VIN** (the North American check digit — "makers elsewhere need not use it" —, the maker and country by
  vininfo's tables, the model year's two readings).
- **Which reading leads** (`score`): a label's kind first; a check that passes before a shape that fits; ten bare digits are a
  mobile number before an ISBN-10 that happens to pass (an ISBN-10 leads with its hyphens or its label); short "cards" (12 – 14
  digits) and UPC-A barcodes after an Aadhaar number. A failed check is shown only when nothing passes; weak readings (an account
  number, a UAN, a passport's shape) only when nothing stronger fits. Every reading has its verdict — Valid / Check failed (with
  the number as its check digit would make it, and Copy) / Right shape / Not in the list —, its fields and its notes.
- **The tables** (`scripts/make-ids-data.py` → `wasm/devcore/data/ids/*.bin` and `wasm/devcore/src/ids_tables.rs`, committed):
  India Post's "All India Pincode Directory" (data.gov.in, **GODL-India: attribution shown in the tab**) as cleaned by
  @devzoy/indian-pincode 2.1.0 (snapshot 2025.10.03); RBI's IFSC lists as Razorpay's `ifsc` 2.0.50 carries them (14 Nov 2025;
  fetched by `npm pack` into node_modules/.cache, SHA-512 checked — its package pulls in the old `request`, so it is no
  devDependency); libphonenumber 9.0.44's Indian patterns, formats and 8,823 landline places, the calling codes and region names;
  the ISBN ranges of 4 January 2026 and SWIFT's IBAN registry as python-stdnum 2.2 has them; credit-card-type 10.3.1 + RuPay
  (NPCI's ranges); gs1-prefix 1.0.0; vininfo 2.0.0's makers. **To update:** bump a pin in the script, run it, `bash
  wasm/devcore/build.sh` (or the `ids` feature alone), `python3 scripts/make-numcheck-reference.py`, both suites.
- **The tab:** a box (as you type; examples to tap — made-up numbers that pass, the networks' and registries' own test numbers),
  a card a line with "Most likely" / "Could also be", the value with Copy (as the network or registry prints it), the sources at
  the foot; the engine (1.1 MB) fetched with the first number; the text kept while the page is open. Nothing typed leaves the
  device; a valid check digit is said to prove a number was not mistyped — not that it was issued or whose it is.

### Aadhaar & e-Invoice QR Verifier — BUILT (potentials #30, round 3's India-first list; built 5 Dec 2026 — the second of group 6 of the suggested order)
(`idqr` in `src/tools/idqr.ts` + `.css`, the readers and checks `src/lib/idqr.ts` (no DOM), UIDAI's keys `src/lib/idqr-keys.json` (`node
scripts/make-idqr-keys.mjs` from the certificates in `scripts/data/idqr/` — where each came from and how it was checked: its README); unit
`tests/unit/idqr.test.mjs` 124, e2e `tests/e2e/idqr.e2e.mjs` 51 (+ the camera sweep's entry); fixtures `tests/fixtures/idqr/` — UIDAI's own published
test QR, made-up cards of every layout signed with a test key of the script's own (never UIDAI's: its certificate says so), e-invoice tokens,
pictures of the codes, a phone's photo of a card on a desk, an e-Aadhaar-like PDF behind a password, a PDF with a PKCS #7 signature, `truth.json` —
made by `python3 scripts/make-idqr-fixtures.py`.) The owner's row (potentials #30): "scan the Secure QR on an Aadhaar card / e-Aadhaar or a GST
e-invoice; show the fields (and Aadhaar photo) and check the government's digital signature, offline".
- **What a code is** (`kindOf`): a long number (100 digits and more) — an Aadhaar **Secure QR**; XML with `PrintLetterBarcodeData` (or QPDA,
  QPDB, QDB) — the **older QR** of Aadhaar letters made before 2018; a token of three parts whose payload's `data` holds an invoice (SellerGstin,
  Irn) — a **GST e-invoice's signed QR**; another token, or anything else (a UPI link …) — said as what it is.
- **The Secure QR** (`readSecure`; UIDAI's "Secure QR Code" specification as UIDAI's sample and the open-source readers agree): the decimal
  number made bytes (BigInt, big-endian), unpacked as gzip (the browser's DecompressionStream; at most 64 KB — more is no Aadhaar QR), fields
  ended by 0xFF — **the first layout** (2019 – 2022): the e-mail / mobile indicator, the reference ID (the Aadhaar number's last 4 digits and
  when UIDAI made the QR, YYYYMMDDhhmmssSSS in India time), name, date (or year) of birth, gender, care of, district, landmark, house,
  location, PIN code, post office, state, street, sub-district, village / town / city; **version 2 and later** (2022 –): "V2" first and the
  mobile number's last 4 digits after the VTC (versions 3 – 5 read as 2's, a newer one said); then the photo (a bare JPEG 2000 codestream), the
  hashes of the registered e-mail address and mobile number (32 bytes each, as the indicator says) and 256 bytes of signature. **Where the
  photo ends** (its EOC mark, FF D9) says how many hashes follow — the readers of version 2 disagree whether it still carries them (pyaadhaar
  and Anon Aadhaar: yes; itxshakil/aadhaar-offline: no): both shapes are read, and a QR without them says the mobile number and e-mail cannot
  be checked. Text with letters, a number cut short (under 600 digits), longer than a QR holds (8,000), that does not unpack, unpacks to too
  little or too much, has too few fields or a first field no Secure QR has — each said in words.
- **UIDAI's signature** (`whoSigned`, `verdictSecure`): RSA-2048, PKCS #1 v1.5, SHA-256 over everything before the signature, checked by the
  browser's **WebCrypto** with UIDAI's public keys — **bundled: UIDAI's keys of 2017** ("DS UNIQUE IDENTIFICATION AUTHORITY OF INDIA 4",
  e-Mudhra — it verifies UIDAI's own published test QR), **2021** ("… 05", 26 Feb 2021 – 27 Feb 2024) **and 2024** (21 Feb 2024 – 16 Feb
  2026); **UIDAI's key of 2026** ("DS Unique Identification Authority of India 06", to 3 Feb 2029) **pinned by its SHA-256 fingerprint
  only** — uidai.gov.in cannot be reached from where the site is built: a copy the reader adds, or one found in an e-Aadhaar's own PDF
  signature, counts as UIDAI's when its fingerprint is that one. **Verdicts:** "Signed by UIDAI — genuine and unchanged" (the key named with
  its years; a QR made outside the key's years said — the date is part of what was signed); "Signed by the key you added — not one this page
  knows as UIDAI's" (unchanged since that key signed it, but only UIDAI's key shows UIDAI made it); "Not checked: the QR is newer than UIDAI's
  keys on this page" (made after 16 Feb 2026, without the 2026 key: where to get it); "The signature does not match" (changed, or not UIDAI's;
  a QR made between the 2017 key's end and the 2021 key's start — June 2020 – February 2021 — may be signed with a key the page does not have:
  said).
- **The card shown:** the verdict, **the photo** (MuPDF draws the JPEG 2000 — the codestream put into JP2's boxes with its size and sRGB first,
  `jp2Of`: for a bare one MuPDF warned "unknown JPX colorspace"), name, date or year of birth, gender, the address as one line in an e-Aadhaar's
  order, the Aadhaar number as UIDAI's masked Aadhaar prints it ("XXXX XXXX 2697" — the QR holds only the last 4 digits), the mobile number's
  last 4 (version 2), what is registered with it, when UIDAI made the QR (India time), the layout. **A mobile number or e-mail address checked**
  against the QR's hashes (`matches`: UIDAI's scheme — SHA-256 of the value as hex, repeated as often as the Aadhaar number's last digit says, 0
  and 1 once; a number with +91, a 0 or spaces read as its 10 digits, an address as typed and in lower case): "✓ It matches: this is the mobile
  number registered with this Aadhaar" / "✗ It does not match …" — as a bank's offline KYC checks it; nothing leaves the device.
- **The older XML QR** (`readXml`): its attributes (uid, name, gender, yob / dob, the address's parts made one line), the Aadhaar number masked
  with **Show** / Hide and **its check digit** (devcore-ids: Verhoeff — "not mistyped; not proof that it was issued"); **"Not signed — it cannot
  be verified"**: plain text anyone can make.
- **The GST e-invoice's signed QR** (`readJwt`, `invoiceFields`, `verdictInvoice`): the token's header (RS256, kid, x5t) and payload (`data` —
  the invoice as JSON —, `iss`); the seller's and buyer's GSTIN, each checked by devcore-ids (the state code, the PAN inside, the mod-36 check
  character), the document's number, type (invoice, credit note, debit note), date and total value (₹ in Indian grouping), the items, the main
  HSN code, the **IRN** (64 hex characters — said when it is not), when it was made, who issued it, the signing certificate's SHA-1 thumbprint.
  **The invoice registration portals' public keys are not where a page can fetch them** (given to registered taxpayers; einvoice1.gst.gov.in
  cannot be reached from where the site is built): "Not checked: the e-invoice portal's key is not in this page" — the portal's certificate
  added checks it: "Signed by the key you added — unchanged" (and "It is the certificate the QR names" when its SHA-1 thumbprint is the token's
  x5t), or "The signature does not match the keys you added" (the thumbprint the QR names said); a token not signed RS256 is said.
- **Codes in:** a picture — chosen, dropped, pasted (Ctrl+V, **Paste image**) or the camera (phones: the back camera; PCs: the webcam) — read
  by zxing-cpp (up to 8 codes a picture; "the whole code in view, flat and sharp" when none); **a PDF** — an e-Aadhaar (its password asked for:
  the first four letters of the name in capitals and the year of birth, said in the tab) or an e-invoice —: its first 6 pages drawn by MuPDF at
  300 dpi and read, again at 600 dpi in overlapping quarters where nothing was found (a small code); **its digital signatures' certificates**
  (the PKCS #7 of each `/Contents` — `signatureContents` in `src/lib/pdf.ts` —, read by devcore-x509, which now gives each key's
  SubjectPublicKeyInfo): a UIDAI key among them is used, the signers named ("the PDF's own signature is not checked here"); **text** a QR
  scanner app read, pasted (Enter or Check). The same code twice is shown once ("shown already").
- **The keys it checks with:** the bundled ones; the 2026 key "not in this page" (its file, `uidai_offline_publickey_2026.cer`, and its
  fingerprint, to add it); those found in a PDF; and **those added** — a certificate file (.cer, .crt, .pem, .der, .p7b …) or pasted PEM, read
  by devcore-x509 (RSA only; another kind said), each with ✕. Every code shown is checked again when a key is added or removed.
- **Kept while the page is open:** the codes checked (another tab and back: shown again) and the keys added — a stored key would be a new kind
  of setting, which needs the owner's word; nothing is stored or sent. **Lazy:** at open the tab's code (30 KB with its readers and UIDAI's three
  certificates, 1.5 KB of styles) — nothing else; zxing-cpp with the first picture, MuPDF with a PDF or a photo to draw, devcore-x509 with a
  certificate or a signed PDF, devcore-ids with a GSTIN or an XML QR's number.
- **Measured:** UIDAI's own test QR (Sumit Kumar, made 8 March 2019) read field by field and **verified by UIDAI's key of 2017** — a genuine
  UIDAI signature; one letter changed, no key verifies it; the made-up cards (version 2 with and without hashes, the first layout, version 5)
  read against truth.json, the photos drawn by MuPDF at the sizes Pillow reads (in JP2's boxes the same pixels, without the warning), the mobile
  numbers and e-mail addresses matched by the scheme (hashed 7 times, once, 9 times) and other values not; the bundled keys held to node:crypto's
  reading of the certificates (fingerprints, public keys, validity); the e-invoice's token verified by the test certificate (its x5t that
  certificate's SHA-1, as node:crypto counts it), refused when tampered, the thumbprint named when another key signed it; random bytes and a
  gzip that unpacks to far too much refused in words. In the browser: every kind of code pasted, a QR picture, a phone's photo of the card on a
  desk, the webcam showing it, the e-Aadhaar-like PDF (a wrong password refused), a signed PDF's signer named, keys added and removed, the
  codes kept through another tab, blob URLs let go, nothing asked of another site, axe-core in both themes, the phone.

### DIGIPIN & Plus Codes — BUILT (potentials #31, round 3's India-first list; built 10 Dec 2026 — the third of group 6 of the suggested order)
(`digipin` in `src/tools/digipin.ts` + `.css`, the reading, the towns and the words `src/lib/digipin.ts` (no DOM), the towns `src/lib/plusplaces.json`
(`scripts/make-plus-places.py`), the codes geo.wasm — `wasm/geo/codes.c`: India Post's DIGIPIN ported to C; `wasm/geo/olc/`: Google's Open Location Code
in C, vendored, with our exact floor `wasm/geo/olc_exact.h` (§5.1n); unit `tests/unit/digipin.test.mjs` 55, e2e `tests/e2e/digipin.e2e.mjs` 52; fixtures
`tests/fixtures/plus/` — Google's four test files and `reference.json` from Google's Python (`scripts/make-plus-reference.py`) — and
`tests/fixtures/digipin/digipin.js`, India Post's own code.) The owner's row (potentials #31): "India Post's 10-character digital address ⇄
latitude/longitude, plus Google Plus Codes".
- **DIGIPIN** (India Post, Apache-2.0 — github.com/INDIAPOST-gov/digipin, `src/digipin.js` of May 2026): a box of 2.5° – 38.5° N, 63.5° – 99.5° E cut
  into 4 × 4 squares ten times over, a character a square (F C 9 8 / J 3 2 7 / K 4 5 6 / L M P T); ten characters name a square of about 3.8 m (less
  across further north); written as one run of 10 characters since India Post dropped the hyphens (May 2026). Ported to C line for line — the same
  double arithmetic in the same order —, so every code and every middle is India Post's to the last bit.
- **Plus Codes** (Google's Open Location Code, Apache-2.0): Google's C (1.0.0) with one change made at build time — its `floorl` replaced by an exact
  floor (a typed 40.6 is stored a hair below 40.6, and `floorl` put the code one cell south: 13 of Google's own 302 test encodings failed) — and two
  of its faults worked around (a longitude of exactly −540° came out a column past the last; a 15-digit code lost its last digit when shortened):
  `wasm/geo/olc/README.md`.
- **What it reads** (`readInput`): a DIGIPIN (either case; spaces, hyphens, dots — the older XXX-XXX-XXXX said —; a label "DIGIPIN:"); a Plus Code
  (whole; short with a town before or after it — "J675+HJ New Delhi", "Plus Code: J675+HJ, New Delhi, Delhi"; padded); coordinates (decimals,
  degrees, minutes and seconds — the Coordinates tab's reader —, "lat … lon …", "@…"); a map link — Google Maps (the place's own point `!3d…!4d…`
  before the map's middle `@…`; `query=`, `q=`, `ll=`), OpenStreetMap (its marker, else its map's middle), Apple Maps, geo: (RFC 5870, its `?q=`),
  plus.codes, Bing's `cp=`, Waze's `ll=`, a Plus Code in a link. Said in words: a short link (maps.app.goo.gl, goo.gl/maps … — it shows its place
  only when opened, and this tab sends nothing anywhere), what3words (one company's system: its words are not open), a 0 or a letter DIGIPIN does not
  use, nine or eleven characters, a "+" code of the wrong letters, a longitude written first (GeoJSON's order), numbers out of range.
- **A short Plus Code** names a place only beside a town: **the town after it** — the towns (`src/lib/plusplaces.json`: GeoNames via geonamescache
  3.0.2, **CC BY 4.0, said in the tab**; India's places of 1,000 people and more — 7,051 —, the world's of 50,000 and more: 18,244 in all; the World
  Clock's names and other names — Bombay, Bangalore —, countries and their other names); the first part of the text that names one ("Connaught
  Place, New Delhi, Delhi"), a country after it ("Cambridge, UK"), the largest of a name (said where several share it) —, or **your location**; else
  the tab asks for one.
- **Its short form** (`shortForm`; Google's rule: four digits off, the town within 0.3°): the town typed, else the town the point lies deepest in —
  each town reaching as far as its people would fill at 10,000 a km² (Delhi 19 km, Chennai 12 km, a village of 1,000 0.5 km) —, else the nearest:
  India Post's own example is "4663+P3 Chennai", not a village GeoNames lists inside Chennai, and a point in Gurugram "… Gurugram"; the country after
  a town abroad ("… London, United Kingdom"). Every short form gives its code back from its town.
- **Your location** ("Use my location": the device's position, high accuracy, 20 s): the box gets its coordinates and the place says how closely the
  device measured them (beyond 50 m: the DIGIPIN may be of a place nearby); a short code waiting for a place is made whole from it instead; every
  other place says how far it is from you and which way. Refusals in words (blocked — where to allow it, on an iPhone and elsewhere —, too slow, no
  position). Kept while the tab is open, forgotten when it is left; never stored or sent.
- **The place:** how the line was read ("Read as a DIGIPIN: the middle of its square is shown", "… a short Plus Code beside New Delhi: the whole code
  is 7JWVJ675+HJ"); **the DIGIPIN** (its square's size; "None here" outside India Post's grid), **the Plus Code** (its cell's size, the short form
  beside its town, a code one digit more exact), **the coordinates** (six decimals; degrees, minutes and seconds); **links that open it** in Google
  Maps (its Maps URLs), OpenStreetMap (a marker), Apple Maps, a map app (geo:, Android) and plus.codes — in a new tab, nothing fetched by the page;
  **a QR code** of a map link (any phone's camera opens it), a geo: link, the Plus Code or the DIGIPIN (zxing-cpp), Save QR (PNG); **Copy** each,
  **Copy all**, **Share** (phones), **Copy a link to this place** (`#/digipin?q=4T396F42L7` opens the tab on it; the address is not changed as you
  type); **how the DIGIPIN narrows it down** (each character's square, about 1,000 km down to 3.8 m).
- **Several lines** (up to 1,000): a table — the line, what it was read as, latitude, longitude, DIGIPIN, Plus Code, a note (why a line is none,
  "outside India Post's grid") —, **Download CSV** (UTF-8 with a BOM, for Excel), **Copy as a table** (tab-separated).
- **Kept while the page is open:** the text and what the QR code holds; nothing is stored or sent. **Lazy:** at open the tab's code (23 KB, 2 KB of
  styles) — nothing else; geo.wasm (53 KB) with the first place, the towns (0.61 MB) with the first short code or short form, zxing-cpp with the
  first QR code.
- **Measured** (unit): Google's encoding.csv (302 points and the integers each is made from), decoding.csv (420), validityTests.csv (25) and
  shortCodeTests.csv (19) all as Google says; Google's Python (openlocationcode 1.0.1) on 1,414 points — their integers exact by Python's
  `decimal` —, 1,312 encodings, 1,000 decodings, 500 codes shortened and 2,000 made whole, 2,000 texts; India Post's own `digipin.js` beside ours on
  38,009 points (a GPS's, typed, on the grid's lines at all ten levels, the box's edges) — every code the same — and 20,000 random codes, their middles
  to India Post's six decimals; 40 ways of giving a place and 13 that are none; short forms near 300 random towns, each giving its code back. In the
  browser: each example held to India Post's code and to a Plus Code decoder written in the test, the QR code read back by zbar, the CSV, your
  location (and a short code made whole from it), refusals, nothing sent anywhere, WCAG 2.2 A / AA in both themes, the phone.

### Folder Space Map (PC) — BUILT (potentials #102; owner, 21 Nov 2026; built 10 Dec 2026 — the first of group 7 of the suggested order)
(`spacemap` in `src/tools/spacemap.ts` + `.css`, the list of files and the words `src/lib/spacemap.ts` (no DOM), the engine `wasm/devcore/src/folders.rs` →
**devcore-folders.wasm** (feature `folders`, 0.19 MB); unit `tests/unit/spacemap.test.mjs` 51 — d3-hierarchy 3.1.3 itself the reference (a devDependency) —,
e2e `tests/e2e/spacemap.e2e.mjs` 59 — made-up folders of File System Access handles and entries whose every size and date is known, a real folder through
the input.) The owner's row (potentials #102): "what fills a folder as nested boxes, the biggest, oldest and duplicate files (same size first, then only those
hashed in 4 MB slices) | File System Access (Chrome, Edge on PCs) + hash-wasm (on the site) + an own treemap layout in WebAssembly | PC — Windows and Linux".
- **Choosing a folder:** **Choose a folder** (the browser's folder picker, File System Access, read only — `showDirectoryPicker({ mode: 'read', id })`), or
  one **dropped** on the tab (its handle where the browser gives one, `getAsFileSystemHandle`; else its entries, the FileSystemEntry API); where there is no
  picker, the `webkitdirectory` input. Chrome and Edge do not let a page see a whole drive, the home folder itself or system folders (said, with what to do).
  **Only names, sizes and dates are read** — eight folders and 64 files at a time; "Reading Documents… 12,400 files · 38.2 GB · 640 folders · 6 s" every
  quarter second; **Stop** (the map of what was read, said); at most 2.5 million files and 128 levels (said); folders the system keeps closed counted and one
  named ("for example Home/AppData"), files that cannot be read counted. **Read it again** reads the same folder afresh (the input's files are as they were
  when chosen: it asks for the folder again). A million files take a minute or two and about 100 MB.
- **The engine** (`folders:load`): the folders and files as columns (each file's folder, size, date, extension, kind), checked (a folder before its parent, a
  file in no folder, a size beyond 2⁵³ — refused in words); each folder's size, files, folders, newest and oldest file; the kinds' bytes a folder; each
  folder's contents largest first.
- **The map** (`folders:layout`): **d3-hierarchy's squarified treemap** (Bruls, Huizing and van Wijk; the golden-ratio aspect of d3's default made 1 : 1,
  squares) — `treemapSquarify`, its dice and slice and d3's padding ported operation for operation, so every box is d3's to the last bit (the unit suite
  holds 8,723 boxes of 307 random folders to d3 itself). The folder shown fills the canvas; a folder with room (40 px wide, its 18-px header and 16 px more)
  **opens** — its name and size in its header, its contents inside —, one without is a box tinted by the kind that fills it most; **files coloured by their
  kind**, their name and size where they fit; the largest 30,000 boxes, shallow first (said when more). **Hover:** what it is (a folder's size, share,
  files, dates; a file's kind, size, share, date, folder). **Click** a folder to open it, a file to choose it; **right-click or Backspace** goes up (from
  anywhere in the tab or with nothing focused); breadcrumbs and **Up**. The canvas is drawn at the screen's pixels and again when its width changes.
- **The kinds** (`KINDS`): Videos, Pictures, Music & sound, Documents, Archives & disk images, Programs, Code & data, Other — by extension (.ts a video from
  1 MB, else code; .d.ts code). **Colours:** seven categorical hues in a fixed order and a grey for Other, each theme its own steps, checked by the dataviz
  validator (neighbours told apart under the three kinds of colour blindness, in light and dark); colour never alone — the tooltip, the legend and the lists
  name every box. **The legend:** each kind's bytes, share and files; a click shows that kind alone (the others greyed; pressed). **Extensions that fill it
  most** (the 25 largest: size, share, files).
- **What fills it** (`folders:kids`): every item of the folder shown, largest first — a bar of its share, size, files, newest change; 200 rows, Show more; a
  name opens the folder or chooses the file, and lights its box on the map. **Biggest / Oldest / Newest files** (`folders:top`, in every folder inside it): 50,
  up to 1,000; the oldest with "Of these 50, 46 files (6.5 GB) have not changed for over two years"; a name shows the file on the map (its folder opened, the
  file chosen); **Save the list (.csv)** — File, Folder, Bytes, Size, Changed (`Home-biggest-files.csv`). **A file chosen:** its name, its path inside the
  folder chosen (a page is not told where that folder is on the computer), its size to the byte, kind and date; **Copy the path**, **Open its folder**.
- **Duplicates** (`folders:same`, `folders:dupes`): only files of the same size (from 1 byte) can be the same — only those are read: **the first 4 MB of each**
  (XXH128 by hash-wasm in the hash worker, four at a time), then **the whole of those over 4 MB that still agree**; the groups that free the most first ("3
  copies of 6.00 MB · 12.0 MB could be freed"), each path a button to the map; a file changed since the folder was read is left out, and said; a file that
  cannot be read is counted; **Stop**: only what was compared whole is listed — "Stopped before every file was compared: 28 groups … found so far"; **Save the
  list (.csv)**. The list stays, named for its folder, while other folders are opened; a new read clears it. Hard links show as duplicates and files kept only
  in the cloud are downloaded when read (both said).
- **Nothing kept:** the list of files lives in the page and goes when the tab is left (the engine and the hash worker with it); nothing is written to the
  folder, stored or sent. **Lazy:** at open the tab's code (33 KB, 4 KB of styles) — nothing else; devcore-folders.wasm with the first folder read, the hash
  worker with the first duplicate search.
- **Measured:** unit — the boxes as above; the Bruls example (6, 6, 4, 3, 2, 2, 1 in 6 × 4: its rows and areas); a budget gives the first boxes of the whole
  layout, shallow first; the lists, kinds, extensions and same-size groups of 40 random folders against JavaScript written in the test; a million files in
  20,000 folders loaded in 0.3 s, laid out in 3 ms, its 100 biggest in 17 ms. e2e — the map of a made-up home folder of 387 files sampled pixel by pixel
  against d3-hierarchy's own treemap at the canvas's size (every file box of the kind's colour, every open folder's header where d3 puts it), opened into
  Videos the same; the contents, sizes and shares; the biggest, oldest and newest files and their CSV; a kind alone; the tooltip; up by Up, a right-click
  and Backspace; a file of a list shown on the map and its path copied; duplicates of real contents — the same first 4 MB with another tail, the same
  size, a file grown since it was read, empty files —, their CSV; Stop while reading and while comparing; a folder and a file that cannot be read; a
  picker refused or cancelled; 60,000 files in 1,500 folders; folders dropped (handles, entries) and chosen through the input, read again; leaving lets go
  of the engine and the worker; WCAG 2.2 A / AA in both themes; phones are told it is for computers.

### Backup Checker (PC) — BUILT (potentials #112; owner, 21 Nov 2026; built 10 Dec 2026 — the second of group 7 of the suggested order)
(`backup` in `src/tools/backup.ts` + `.css`, the engine's answers, the verdict, the report and the list `src/lib/backup.ts` (no DOM), the folders read by
`src/lib/folderscan.ts` (shared with the Folder Space Map), the engine `wasm/devcore/src/backup.rs` → **devcore-backup.wasm** (feature `backup`, 0.35 MB); unit
`tests/unit/backup.test.mjs` 112 — a hand-made pair with every case, the drive's clock, 40 random pairs against a truth worked out in the test, 300,000 files
a side —, e2e `tests/e2e/backup.e2e.mjs` 69.) The owner's row (potentials #112): "choose the original folder and its copy (an external disk, a pen drive, a
network share mounted on the PC) → every file compared: missing from the copy, extra in it, changed (size and date first; the contents by hash when asked),
moved to another folder (found by its hash), and names the other system cannot hold … → a report to save (.txt / .csv); nothing is ever written to either
folder" — PC, Windows and Linux.
- **The two folders:** "The original" and "The copy", each chosen (the browser's folder picker, read only — `showDirectoryPicker({ mode: 'read', id })`, an
  id a side so each remembers its place), dropped on its box (a handle, or entries) or on the tab (the first box still empty), or through the folder input
  where there is no picker; only names, sizes and dates read (the Folder Space Map's scanner: eight folders and 64 files at a time, progress, Stop, 2.5
  million files at most; folders the system keeps closed named); **Read it again** (after copying what was missing; the input's files: the folder chosen
  again). Compared as soon as both are read. Said: what each read left out, that Chrome keeps pages out of a whole drive and system folders — choose the
  backup folder on the drive.
- **One inside the other** (the handles' `isSameEntry` and `resolve`): the same folder twice is refused ("This is the same folder as the original — choose
  its copy."); a copy inside the original (Home and Home/Backup) is left out of the original for the comparison, the original inside the copy likewise — and
  said, in the answer and the report. **Nothing matched** and the copy holds a folder of the original's name (the copy chosen a level too high, E: rather
  than E:\Projects): "Compare with E/Projects" compares from it (the other way round too).
- **The comparison** (`backup:compare`): folder by folder from the top, the names paired — exact names first, then **names written otherwise** (another case,
  another Unicode form — NFD names from a Mac —; of several, the one of the same size first) —, each pair of files: **the same**; **another size**;
  **another date only** (the same size; dates within 2 s are the same — FAT keeps two-second dates); **off by the drive's clock** (a switch, on: FAT32 and
  exFAT pen drives keep local time — files come back an hour apart across daylight saving, or every file a time zone apart where Linux reads them as UTC:
  the offset most pairs of one size share, a whole number of quarter hours up to 14 hours, found from at least two and half of the pairs whose dates
  differ — "the copy's dates 5 h 30 min ahead" —; such files and those an hour off count as the same, listed apart). **Missing from the copy** (a folder the
  copy lacks is one row: its files and bytes), **extra in it**, **maybe moved** (a missing file with the name and size of an extra one elsewhere).
- **Names Windows or Linux cannot hold** (on the original): characters Windows does not allow (< > : " \ | ? * and control characters — a FAT or exFAT
  drive anywhere), names Windows keeps for devices (CON, PRN, AUX, NUL, COM0 – 9, LPT0 – 9, any extension), names that end with a space or a dot, **names
  that differ only in case** (fine on Linux, one file on Windows and a Mac), names longer than 255 (UTF-16 for Windows, bytes for Linux), **paths longer
  than 260 characters** (counted from a drive's top, E:\…), **files of 4 GB and more** (a FAT32 pen drive) — each with what is wrong ("AUX", "and
  “report.doc”", "273 characters") and why; a missing file with such a name (or in a folder that has one) is said to be maybe why.
- **The contents compared** (on request — "Files whose dates differ (4 files, 82.0 KB)" or "Every file (13 files, 216 KB)", what each reads worked out
  first): both copies of each pair read and fingerprinted by **BLAKE3** (hash-wasm, the hash worker; four at a time) — the same contents, another date
  (listed), other contents (changed — **a file of the same size and date with other contents: "the copy may be damaged"**), not read (a file changed since
  the folders were read: said, "read them again"); **files missing on one side and extra on the other that share a size are read too — the same contents
  is a move** ("Moved in the copy: Old/letter.docx → Archive/letter.docx"). The answer grows each second as files are compared; **Stop** keeps what was
  compared, the rest is left to compare ("Every file (37 files, …)"); a file compared once is not read again.
- **The answer:** one sentence — "The copy does not hold all of the original: 7 files (4.66 GB) missing, 1 file changed and 2 files with another date." or
  "The copy holds every file of the original (60 files, 180 KB) — every file the same to the byte." (by names, sizes and dates until the contents are
  compared: said) — with an icon; a table (the same, missing, changed, another date only, extra, moved, names written otherwise, names Windows or Linux
  cannot hold, off by the drive's clock, the same contents another date, not read), each row leading to **its list** (folded `<details>`, 200 rows at a
  time, "Show 200 more of …"; each row its path, sizes, dates, what is wrong); hints (the copy made without its dates — cp without -p —, names that may be
  why files are missing, a damaged copy).
- **Saved:** **the report** (`backup-check-<original>-YYYY-MM-DD.txt`, CRLF): the two folders with their files, bytes and folders, when, what was compared
  and how, notes (a folder left out, what could not be read), the answer, the counts, then every list — a folder the copy lacks as one line; **the list**
  (`….csv`, UTF-8 with a BOM, for Excel): one difference a row — every missing and extra file, also inside a missing folder, each with both paths, sizes in
  bytes, dates as a spreadsheet reads them (2026-09-21 10:00:00) and a note. Paths with the system's separator (Windows "\").
- **Nothing kept:** the lists live in the engine and go when the tab is left (the engine and the hash worker with it); nothing is written to either folder,
  stored or sent. **Lazy:** at open the tab's code (32 KB, 3 KB of styles) — nothing else; devcore-backup.wasm when both folders are read, the hash worker
  with the first comparison of the contents.
- **Measured:** unit — the hand-made pair (every case above, NFD and NFC names, 256-character names, a Hindi name of 270 bytes, a 5 GB file), the drive's
  clock (5 h 30 min found, an hour across daylight saving, 9 of 20 pairs off is no clock, mixed offsets), 40 random pairs (3,915 files) against a truth the
  test works out itself — every status, list and count —, the report and the list, malformed input refused in words; 300,000 files a side loaded in 0.23 s
  and compared in 0.16 s. e2e — a pair of 19 and 16 files with every kind of difference: the answer, every row of the table and every list as worked out in
  the test, the clock switched off and on, the contents compared (the damaged copy, the move, the file changed since), the report and the list read back,
  Read it again, Stop and the rest compared, the same folder, one inside the other, a level too high, a closed folder, drops (handles and entries), real
  folders through the input, Windows' "\", 50,000 files a side read and compared in 0.4 s, nothing fetched before both are read, leaving lets go of the
  engine and the worker, WCAG 2.2 A / AA in both themes, the phone note.

### Calculator
Sub-tabs: **Scientific** (own parser: + − × ÷ ^ √ ∛ ! nPr nCr %; "a + b%" / "a − b%" add or take off b % of a like phone/Google
calculators (200 + 10% = 220), b% elsewhere = b/100; sin/cos/tan + inverses + hyperbolic,
ln, log10, log2, exp, abs, π, e, DEG/RAD, ANS, memory M+/M−/MR/MC, keyboard input, history for the
session), **Units** (length, mass, temperature, area, volume, speed, data, time, pressure, energy,
cooking), **Dates** (difference, add/subtract, age, weekday), **Finance – India** (EMI + amortisation,
GST add/remove at 5/12/18/28%, SIP, FD/RD compound, percentage, number to words in lakh/crore and
international), **Time zones** (convert a time between zones via `Intl`).

**Unit Converter as built after the Nov 2026 bug hunt** (`src/lib/units.ts` + `units` in `src/tools/calculators.ts`; unit
`tests/unit/units.test.mjs` 93, e2e 56): 13 quantities (length, mass, temperature, area with gaj / cent / guntha /
ground / bigha, volume with metric and US kitchen measures and UK units, speed, data, time, pressure with kgf/cm² and
torr, energy, power, angle, fuel economy); every factor is the exact definition and is held to **GNU Units**
(`scripts/make-units-reference.py`, 3,222 conversions); results with 10 significant digits (whole numbers and large
values with all digits, tiny ones as 9.094947018 × 10⁻¹³ — never 0), a click copies the plain number; notes for
temperatures below absolute zero and a fuel economy of 0.

**Date Calculator as built after the Nov 2026 bug hunt** (`src/lib/dates.ts` + `dates` in `src/tools/calculators.ts`; unit
`tests/unit/dates.test.mjs` 22 — 6,985 cases of **Python's datetime**, `scripts/make-dates-reference.py`; e2e 58): dates
are UTC midnights of the proleptic Gregorian calendar for the years 1 to 9999 (read with `setUTCFullYear`: `Date.UTC`
takes the years 0 – 99 for 1900 – 1999); **today is the reader's local date** (`today()` in `src/lib/form.ts`, shared by
every calculator with a date box); months are added with the day held back to the month's end and a span is the
opposite of adding (31 Jan → 28 Feb is one month); "Count end date" counts it in days, weeks and years-months-days
alike; whole numbers only in Add / subtract, results outside the calendar are refused; Age gives total months, the
next birthday (29 February on the 28th in other years, said so) and the age it brings.

**Finance calculators as built after the Nov 2026 bug hunt** (`src/lib/finance.ts` = what each tab refuses and how it
reads a period; the arithmetic is mathcore's; reference `tests/fixtures/finance/reference.json` from
`scripts/make-finance-reference.py`, which needs `pip install mpmath numpy-financial`). Shared rules: an amount is above
0 and at most ₹10 lakh crore; a rate is 0 – 1,000 % a year; a period is at most 100 years; a result beyond ₹10,000 lakh
crore is refused; every refusal says why; a period that is not whole months is counted as the nearest month and the
tab says so. Shared form helper (`calcForm` in `src/lib/form.ts`): a unit beside a box may follow another field, a
field may be shown only for some choices (`show`), `notes` explain how the input was read, an opened `<details>` stays
open while the numbers change; `fmtINR` writes paise with both digits (₹12.10).
- `emi` (unit `tests/unit/emi.test.mjs` 76, e2e 61): reducing balance; instalment P·r / (1 − (1 + r)^−n) and the
  yearly schedule in closed forms (`expm1` / `log1p`: right at a rate of 10⁻¹³ % and at 1,000 % over 100 years, where
  the textbook formula and the month-by-month recurrence break down). The EMI is shown to the rupee; total payment
  and total interest are instalment × months on the exact instalment (as lenders' calculators show them). Tenure in
  years or months (the number stays when the unit is switched); "Instalments" row; schedule with principal, interest
  and balance per year, the last part-year labelled with its months, ending at exactly ₹0.
- `gst` (unit `tests/unit/gst.test.mjs` 38, e2e 34): whole paise as on an invoice (mathcore `m_gst`, the arithmetic
  of an invoice line). Before tax: CGST and SGST are each the half rate rounded on its own, the GST is their sum
  (so it is an even number of paise; IGST on the same amount may differ by a paisa — as on real invoices).
  Including tax: the tax is found first (amount × rate / (100 + rate), per half for CGST / SGST) and the base is what
  is left, so base + GST gives the typed amount back to the paisa. Seven slabs + "Other" (0 – 100 %, three
  decimals). An amount is read as it is written (₹1.005 is ₹1.01) and a third decimal is rounded with a note. A
  negative amount (a credit) is the mirror image. Limit ₹10 lakh crore.
- `sip` (unit `tests/unit/sip.test.mjs` 52, e2e 39): monthly instalments at the start of each month, monthly rate =
  annual / 12 (the AMFI / Groww convention), optional yearly step-up (0 – 1,000 %); or a lump sum compounded yearly
  (the period may be a fraction of a year). Expected return above −100 % (a loss is shown as one) and at most
  1,000 %. Maturity value, invested and gains are whole rupees that add up as shown; wealth multiple; "Instalments"
  row; the step-up box only for the monthly SIP.
- `fd` (unit `tests/unit/fd.test.mjs` 38, e2e 38): fixed deposit A = P·(1 + r/n)^(n·t) (quarterly by default; monthly,
  half-yearly, yearly, or simple interest; the tenure may be a fraction of a year — banks pay simple interest on a
  broken period, which differs by a few rupees) or recurring deposit (each monthly instalment grows for the time it
  has left — the banks' formula). Effective annual yield to three decimals. mathcore `growth()` puts back what the
  division r/n and the addition 1 + r/n lost, so 1,200 periods keep 15 digits.
- `percent` (`src/lib/percent.ts`; unit `tests/unit/percent.test.mjs` 59, e2e 41): six questions — A % of B, A as a
  percentage of B, % change from A to B (divided by |A|; "+" before an increase, 0 % without a sign), A increased /
  decreased by B %, A is B % of what. The two numbers are taken as decimals (whole number × power of ten) and the
  answer is one division of whole numbers, so it is the nearest double to the exact answer (a small difference of
  two decimals keeps its digits); beyond 2^53 plain doubles. Ten significant digits (`fmtUnit`), tiny and huge
  answers as × 10ⁿ, never rounded to 0; a reason under the card where there is no answer (B = 0, a change from 0);
  a click copies plain digits.
- `words` (`src/lib/words.ts`; unit `tests/unit/words.test.mjs` 144, e2e 62): whole numbers below 10¹⁹ in words by
  mathcore `m_words` — lakh / crore ("one lakh crore" beyond) or million … quintillion, with "and" as British and
  Indian English place it (inside a group of hundreds, and before a last part below a hundred: "One Lakh and One") —
  held to **num2words** (`pip install num2words --no-deps`, `python3 scripts/make-words-reference.py`). Sentences:
  "Rupees … and … Paise Only" (one paisa; under a rupee "Five Paise Only"), "… Dollars and … Cents Only" (one dollar,
  one cent), or a plain number (any sign, up to 30 decimals read digit by digit). Around the amount ₹ $ Rs. INR USD,
  digit commas, spaces, a leading + and a closing "/-" are accepted. "Digits" groups with BigInt (all 19 digits).
  `rupeesInWords()` of the same file words the totals of the GST Invoice and the Rent Receipt.
- `timezone` (`src/lib/tz.ts`; unit `tests/unit/tz.test.mjs` 74, e2e 43): date + time in a "From zone" → the instant
  → its reading in a "To zone" (large, copyable), the difference in words, and thirty cities. The zone database is
  the browser's Intl. `zoneOffset` in whole seconds (local mean time: Kolkata UTC+05:53:28 in 1850) for any year
  (`utcMs`: `Date.UTC` reads 0 – 99 as 1900 – 1999); `wallToInstant`: a reading that exists twice is its first
  instant, one that does not exist is read with the offset from before the change (02:30 → 3:30 am) — as Python and
  java.time do — with a note; `modernZone`: 21 renamed zones under their current names (not the merely linked ones:
  Europe/Bratislava stays). Held to **Python's zoneinfo** (`python3 scripts/make-tz-reference.py`; leave out zones
  whose pre-1970 history depends on the distribution's "backzone" build — Europe/Amsterdam).
- Health (`src/lib/health.ts`; unit `tests/unit/health.test.mjs` 47; reference `python3 scripts/make-health-reference.py`):
  `bmi` (e2e 33) — metric (cm, kg) or imperial (feet + inches, lb) in boxes of their own; the BMI is shown with one
  decimal (decimal rounding) and classed by that number, Asian-Indian (18.5 / 23 / 25) or WHO (18.5 / 25 / 30); the
  healthy weight range is exactly the weights the tab classes Normal (both ends, steps of 0.1 kg or lb) and the
  tab says how far the weight is from it; height 50 – 300 cm, weight 2 – 700 kg. `calories` (e2e 24) —
  Mifflin–St Jeor (10·kg + 6.25·cm − 5·years + 5 / − 161) × activity; targets ± 275 and ± 550 kcal (7,700 kcal a
  kilogram); a target under 1,200 kcal (women) / 1,500 kcal (men) is marked "too low" with a note; ages 15 – 110,
  100 – 250 cm, 20 – 400 kg. `duedate` (e2e 29) — Naegele's rule: first day of the last period + 280 days +
  (cycle − 28); a whole cycle of 20 – 45 days (empty = 28); weeks completed today (the reader's local date),
  trimesters to 13 weeks 6 days and 27 weeks 6 days, days to go.
- Small ones (`src/lib/smallcalc.ts`; unit `tests/unit/smallcalc.test.mjs` 53; reference
  `python3 scripts/make-smallcalc-reference.py`): `tip` (e2e 19) — whole paise; each share is rounded UP (paisa,
  rupee or ₹10) so the bill is covered, "Collected" = share × people, "Left over" = what that leaves; people a whole
  number ≥ 1. `fuel` (e2e 22) — distance × trips ÷ mileage × price, per person, per km (= price ÷ mileage); "1
  litre", small amounts with three decimals. `gpa` (e2e 20) — credit-weighted mean on a 10-point or 4-point scale,
  CBSE / AICTE percentage (× 9.5) on the 10-point one; a row outside the scale, with negative credits or with one
  box empty is left out and named.
- Numerals (`src/lib/numerals.ts`; unit `tests/unit/numerals.test.mjs` 109; reference
  `python3 scripts/make-numerals-reference.py`, needs `pip install roman numpy`): `base` (e2e 37) — whole numbers of
  any length between bases 2 and 36 (mathcore `m_base_convert`: limbs of 2³², digits in and out in chunks of the
  largest power of the base below 2³²); a sign in front; **a prefix only in its own base** (0x in 16, 0o in 8, 0b in
  2 — elsewhere those letters are digits); spaces, commas and _ skipped; at most 10,000 digits a box; a wrong
  digit is named and the other boxes are emptied; the custom base must be a whole number 2 – 36. `roman` (e2e 26)
  — 1 to 3,999 both ways; additive forms (IIII, MDCCCCX, up to MMMM…) are read with the standard form named
  (`m_from_roman_loose`); Unicode numerals, spaces and lower case accepted; the numeral taken apart.
- Loans and retirement (`src/tools/finance2.ts`, plans in `src/lib/finance.ts`; unit `tests/unit/finance2.test.mjs`
  66; reference `python3 scripts/make-finance2-reference.py` → `tests/fixtures/finance2/reference.json`, mpmath at 60
  digits): `prepay` (e2e 21) — the loan month by month (mathcore `m_prepay`): a part-prepayment after N instalments
  (0 = now, before the next one; a whole number below the months left), once or every 12 months from then on,
  with the instalment kept (the loan ends sooner: "3 years 4 months earlier") or the tenure kept (a new, lower
  instalment); a prepayment is capped at what is owed, with a note when it closes the loan; "Prepaid in all";
  "Interest saved" is the difference of the two interests as shown. `ppf` (e2e 17) — a yearly deposit of ₹500 –
  ₹1,50,000 at the start of each year, compounded yearly, whole years 1 – 50, a note when the years are not a
  maturity (15, then blocks of 5). `epf` (e2e 17) — **as the EPFO keeps the account**: 12 % of basic + DA from the
  member, 12 % from the employer less 8.33 % of pay up to ₹15,000 for the pension scheme (EPS, shown, not in the
  corpus); interest on the balance each month opened with, **credited once a year**; pay rises once a year; whole
  ages 15 – 74, retirement above the age and at most 75. `nps` (e2e 19) — monthly contributions at the start of each
  month to the age of 60 (whole ages 18 – 59), monthly rate = annual / 12; "Subscriber": the least share of the
  corpus that must buy an annuity is **40 % for government subscribers and 20 % for everyone else (PFRDA's exit
  rules of December 2025)** — `NPS_MIN_ANNUITY` in `finance.ts`, the one place to change when the rule changes;
  lump sum + annuity = the corpus as shown; pension = annuity × rate / 12; a note for a corpus of up to ₹8 lakh.
  `inflation` (e2e 17) — (1 + r)^years by the engine's `growth()`; rates above −100 % (deflation: "Purchasing power
  gained", "Years for prices to halve"), 0 % "Never — prices stay as they are", at most 100 years.
- Body and sleep (`src/tools/finance2.ts` on `src/lib/health.ts`; unit `tests/unit/body.test.mjs` 77; reference
  `python3 scripts/make-body-reference.py` → `tests/fixtures/body/reference.json`): `bodyfat` (e2e 22) — the US
  Navy equations (Hodgdon and Beckett 1984, centimetres; mathcore `m_bodyfat`); height 100 – 250 cm, neck 20 – 80,
  waist 40 – 250, hip 50 – 250 (the hip box only for women), weight optional (20 – 400 kg); a man's waist must be
  larger than his neck; a result of 0 % or less, or 75 % and more, is refused with the figure ("no body has");
  shown with one decimal and classed **by that number** on the ACE chart (men 2 / 6 / 14 / 18 / 25, women
  10 / 14 / 21 / 25 / 32; "Below essential fat" with a note); fat mass = weight × shown %, lean = the rest.
  `idealweight` (e2e 18) — the healthy BMI ranges of the BMI tab (`healthyRange`, one routine for both tabs: Asian
  18.5 – 23 on top, WHO 18.5 – 25) and Devine, Robinson, Miller, Hamwi (mathcore `m_idealweight`: inches over 5
  feet; **below 152.4 cm the formulas have no answer** — NaN in the engine, a note in the tab); 100 – 250 cm;
  metric, or feet + inches with pounds. `sleep` (e2e 22) — whole 90-minute cycles (6, 5, 4, 3) back from a wake-up
  time or forward from a bedtime, plus whole minutes 0 – 180 to fall asleep (empty = 0); each row says the day it
  falls on; "Go to bed now" reads the clock and is worked out again when the minute changes (an interval, cleared
  on leave); times in the reader's locale.
- `coords` (e2e 34; `src/lib/coords.ts`, engine `geo.wasm` — §5.1n; unit `tests/unit/geo.test.mjs` 69; reference
  `python3 scripts/make-geo-reference.py`, needs `pip install geographiclib mpmath`): **reading** — decimal degrees
  or degrees, minutes, seconds; minus signs of every kind (−, –), N / S / E / W or the words before or after, a
  decimal comma, ° ′ ″ and their keyboard stand-ins, `deg` / `min` / `sec`, `28d36m50s`, `28:36:50`; only the last
  number may have decimals, minutes and seconds below 60, two numbers always separated; the wrong letter for the
  axis, a letter with a minus sign, values outside ±90 / ±180 are refused with the reason, prefixed "Point A: …".
  A pair in a latitude box ("28.6139, 77.2090", "28°36′50″N 77°12′32″E") fills both boxes (`splitPair`; a comma
  between digits without a space and without decimal points is a decimal comma). **Writing** — six decimals (a
  plain minus, for pasting), DMS with two decimals of a second and degrees with four decimals of a minute, rounded
  as decimals and carried (never 60.00″). **The answer** — distance (km with two decimals, metres under a
  kilometre), miles (1,609.344 m) and nautical miles (1,852 m), initial bearing and bearing on arrival with their
  compass points, the half-way point: the **geodesic on the WGS-84 ellipsoid**; the sphere's (haversine, mean
  radius 6,371,008.8 m) beside it. Notes: the same place (no bearing), exactly opposite points, nearly opposite
  ones (beyond 19,900 km). Point B optional — both boxes or neither.
- Number formatting shared by the calculators (`src/lib/form.ts`, unit `tests/unit/moneyfmt.test.mjs` 79):
  `roundDec(x, d)` (in `src/lib/round.ts`, no DOM) rounds a number as it is written with 15 digits, half away from zero (7.1225 → 7.123, 1.005 →
  1.01; Intl and toFixed round the binary value down) and leaves numbers that need more than 15 digits alone;
  `fmtN`, `fmtIntl` and `fmtINR` use it.

**Scientific Calculator as built after the Nov 2026 bug hunt** (`src/tools/calc.ts`, text helpers `src/lib/calc-text.ts`,
engine `wasm/mathcore` `m_expr_*`; unit `tests/unit/calc.test.mjs` 243 — 3,005 answers of **mpmath at 50 digits** and
Python's exact integers, `scripts/make-calc-reference.py` (needs `pip install mpmath`) → `tests/fixtures/calc/reference.json`;
e2e `tests/e2e/calc.e2e.mjs` 140):
- **Answers people expect at round values:** degrees are reduced to 0…90 exactly (sin 180° = 0, cos 90° = 0, tan 45° = 1);
  in radians a result smaller than the gap between x and the next double is 0 (sin π, cos π/2); tan / sec / csc / cot at
  a pole are refused. (−8)^(1/3) = −2: a negative number has a real power when the exponent is a fraction with an odd
  denominator. nCr / nPr by multiplying (nCr(200, 2) = 19900; k > n gives 0); x! = Γ(x + 1) also for negative
  non-whole x; round(x, n) rounds the decimal as written (round(1.005, 2) = 1.01); log(125, 5) = 3 exactly.
- **What has no answer is refused with its reason** and the expression stays, the history and Ans untouched: a
  division by zero (also 0^−1, mod(a, 0), and inside: 5 ÷ (1 ÷ 0) is not 0), no real result (√ / log of a negative
  number, log 0, asin 2, a pole), too large (beyond 1.8 × 10^308). ∞ is an answer only when ∞ was typed.
- **Reading:** names in any case (Sin, PI, Ans); × ÷ − · √ ∛ π ² ³ ∞ and `**`; things side by side are multiplied (2π,
  3(4+1), 2 sin 30) but two numbers are not ("2 3", "1.2.3" → "A sign is missing between two numbers"); a letter x
  between two operands is × ("2x3"), any other letter is an unknown name (this tab has no unknowns — the graphing
  tab does); at most 100 brackets / signs / functions inside one another; commas in numbers get a hint.
  Percent: `a + b%` / `a − b%` add or take off b % of a only when the term is a bare value with % (10%, −10%);
  `(10%)`, `5×10%` are ordinary values.
- **Display (`fmtNum`, shared with the Math tabs):** whole numbers up to 2^53 digit for digit; otherwise 12
  significant digits (15 from 10^11 on), which hides binary noise; beyond that ten digits and an exponent.
- **Going on from a result is exact:** after "=" the box shows the rounded result, `Ans` holds it exactly; an
  operator (key, keyboard or paste) continues from `ans`, a digit or name starts anew; "=" again changes nothing;
  ±, 1/x and M+ work on the exact value; MR puts back all digits when the rounded form would be another number; a
  history row brings back its expression together with the Ans it was worked out with. Copy result copies the
  result (also of an expression not yet worked out).

### Bill Splitter by Photo — BUILT (potentials #78; owner's pick of 27 Nov 2026 — group 4 of the suggested order)
(`billsplit` in `src/tools/billsplit.ts`, the bill's wording `src/lib/billsplit.ts` (no DOM), the split mathcore's `m_bill_split` (own C —
§5.1b); unit `tests/unit/billsplit.test.mjs` 34, e2e `tests/e2e/billsplit.e2e.mjs` 20 (+ the camera sweep's entry); fixture
`tests/fixtures/snaps/restaurant.jpg` with `truth.json`, by `python3 scripts/make-snap-photos.py`.) The owner's words (potentials #78):
"photograph a restaurant bill → its lines read → tap who had what → each person's share with tax, service and tip in whole paise, and a
UPI QR for each to pay the one who paid".
- **Reading:** the camera helpers' way (`SNAP_READ`, §3 "Router Sticker → Wi-Fi QR"); a line with an amount Tesseract was unsure of (a
  word under 90) read again by PaddleOCR's recogniser (`secondLook`) — the surer reading's amounts put back in their places, the line's
  columns kept.
- **The bill** (`readBill`): the restaurant's name (the first line with letters before the items — no amount, bill number or GSTIN on
  it) and the date; **a line's amounts are the numbers after its last letter** (the currency's letters — Rs., INR, a ₹ read as ¥ — not
  counted): "2 x Cappuccino 360.00", "Croissant x3 450.00", "Naan x 2 120.00", columns Qty / Rate / Amount — an item's rate × quantity
  checked against its amount; **the charges** by their words, with their rates — sub total, service charge, CGST / SGST / IGST / UTGST /
  VAT / cess, a discount (negative), packing, delivery, the round-off (−0.32, (0.32), 0.32-), a tip or gratuity printed on the bill —;
  the total (Grand Total, Net Payable, Amount Due, Total …). **What does not add up is said** (`problemsOf`): an item's rate ×
  quantity, the items against the sub total, a charge against its rate of what it is charged on (GST on the items with the service
  charge, packing and a discount — or on fewer of them, as bills differ), the items and charges against the total.
- **The split** (mathcore `m_bill_split`): each person's exact share of the items is a fraction (an item shared by three is a third
  each; units — "2 of the 4" — in the engine); each extra (the service charge, a tax, a discount, the round-off, a tip) in proportion to
  those shares, or equally among the people who had anything; **the columns rounded cumulatively** — the items, the items and the
  first extra, … the whole bill — each by the largest remainder (ties to the earlier person), a cell the difference of two. So every
  person's items and total are within a paisa of the exact share, every cell within two, each row adds up to its total and each column
  to its amount — the shares to the bill. (The first version rounded each item on its own: the first person paid every leftover paisa,
  five paise more than the last of three who had the same.) Exact in __int128 (any real bill: forty people, a crore of rupees); beyond
  that, the same in double precision.
- **The tab:** a photo (or the camera; Paste image; or "Type the bill by hand") → **The bill**: each item — name, quantity, amount, all
  editable, added or removed — with a chip for each person, pressed for who had it (everyone at first; "Everyone had everything"); the
  charges (editable); "The bill adds up …" or what to check. **Who was there:** the names (Me, Friend 1, Friend 2 at first; added,
  removed), who paid and their UPI ID, a tip — None / 5 % / 10 % / an amount, by what each had or shared equally. **Each one's share:**
  the total and its parts; for everyone but the one who paid **a UPI QR code for exactly that amount** (the QR tab's `upi()`: `pa`,
  `pn`, `am` with two decimals, `cu=INR`, a note), Save QR (PNG), on phones "Pay … with a UPI app" (the upi:// link); **Copy the split**
  (and Share on phones) — "Me: ₹694.46 (paid) / Asha: ₹694.45 / … / Pay Me — UPI me@ybl". Names and amounts last while the page is
  open; nothing is stored. Nothing at open: the OCR and mathcore come with the first photo.
- **Measured:** the restaurant bill photographed (six items with quantities, the sub total, a 5 % service charge, CGST and SGST at
  2.5 %, a round-off of −0.32, ₹1,907.00) read whole in Node and in the browser — every item, every charge, the total, "the bill adds
  up"; the split held to an exact reckoning in BigInt fractions (in the unit suite) over 3,000 random bills, and a bill of 60 people
  beyond __int128; a share's code read back by zbar — pay me@ybl exactly that share.

### Trip Settle-Up — BUILT (potentials #111; owner, 21 Nov 2026; built 5 Dec 2026 — the first of group 6 of the suggested order)
(`trip` in `src/tools/trip.ts` + `.css`, the splits, the reckoning, the summary and the details file `src/lib/trip.ts` (no DOM), the engine mathcore's
`m_trip_split` and `m_settle` (own C — §5.1b); unit `tests/unit/trip.test.mjs` 38, e2e `tests/e2e/trip.e2e.mjs` 65.) The owner's row (potentials #111):
"every expense of a trip or a shared flat's month — who paid, how much, for whom (everyone, some of them, or unequal shares) → each person's balance in
whole paise and the fewest payments that settle everyone … each payment with a UPI QR and link for the exact amount to the payee's UPI ID, and a summary
to share on WhatsApp; 'Save details / Load details' as a file of one's own".
- **The people** (up to 60): a name ("Person 3" while empty) and a UPI ID — needed only by those who get money back; added, removed — one who paid an
  expense is refused ("Ravi paid 3 expenses: change who paid them first.") —, **Bring back** after a removal (until the next change).
- **The expenses** (up to 2,000): what, the amount (₹; Indian or plain grouping; **below zero a refund**), who paid, the date (kept in the file), and how it
  was shared — **Everyone equally**, **Some of them equally** (a button a person, pressed or not), **By shares** (2 : 1 : 1, to two decimals), **By
  percentages** (adding up to 100 %, to two decimals), **By exact amounts** (to the paisa, adding up to the expense). A split chosen anew starts from one
  share each, percentages that add up to 100 (33.34, 33.33, 33.33) or amounts that add up to the expense. Each expense's line gives each one's share, or
  why it cannot be shared ("The percentages of “Fuel” add up to 116.66 %, not 100 %.", "The amounts of “Groceries” add up to ₹966.66; the expense is
  ₹999.99.", no one chosen) — that expense left out of the reckoning until put right, said in the settle-up too. A person added is taken in by every expense
  shared by everyone, not by "some of them" until chosen (nor given shares, a percentage or an amount). Removed: Bring back.
- **Each one's share** (`m_trip_split`): each expense's weights — 1 each, hundredths of shares, basis points, or each one's paise for exact amounts —;
  the exact shares as fractions over one denominator (the least common multiple of the expenses' weight sums, below 2¹⁰⁰) in __int128, the columns
  rounded cumulatively — the shares of the first expense, of the first two … — each by the largest remainder (ties to the earlier person), a cell the
  difference of two: **every person's total within a paisa of the exact share, every cell within two, exact amounts kept, each expense adding up to its
  amount and the totals to what was spent**. Beyond __int128, the same in double precision (said: a share may be a paisa off). ₹9,000.01 among three is
  3,000.01 + 3,000.00 + 3,000.00.
- **The fewest payments** (`m_settle`): the balances (paid − share); with k people not settled the fewest payments are k − g, g the most groups into
  which they can be cut whose balances each add up to zero (a group settles in one payment fewer than its people, and no fewer). **For up to 20 with a
  balance a search over every subset finds g** (each subset's sum, and the most groups of a subset — the most of the subset without one of its people,
  one more when the subset adds up to zero: 9 MB for 20) and the groups are read back from it; beyond 20, pairs whose balances cancel pay each other and
  the rest are one group — never more than k − 1 payments (said). In each group its largest debtor pays its largest creditor until all are settled:
  every payment goes from one who owes to one who is owed.
- **The settle-up:** "₹27,000.00 spent in 7 expenses · 3 people"; a table — Person, Paid, Share, Balance ("gets back", "owes", "settled"; on phones the
  words above the amounts); "2 payments settle everyone" — "The fewest possible — no other way settles everyone in fewer payments" —, each "Meera pays Ravi
  ₹3,758.35" with **the payee's UPI code for exactly that amount** (the QR tab's `upi()`: `pa`, `pn`, `am` with two decimals, `cu=INR`, `tn` "Goa,
  December — settle-up from Meera", at most 50 characters; drawn by zxing-cpp), **Save QR (PNG)** (`Meera-pays-Ravi.png`), on phones **"Pay ₹3,758.35 with a
  UPI app"** (the upi:// link); a payee without a UPI ID: "Type Ravi’s UPI ID above for a code to scan." **Copy the settle-up** (and Share on phones):
  the trip's name, what was spent, each payment with the payee's UPI ID, each one's paid, share and balance — to paste into WhatsApp.
- **Save details / Load details:** a JSON file of one's own (`goa-december-2026-settle-up.json`: SuperUtils, the kind `trip-settle-up`, format 1, the
  trip); read back value by value — a payer not of the trip becomes the first person, a split this tab does not know everyone equally, an expense that
  cannot be read is left out, beyond 60 people or 2,000 expenses the first are read: each said —; a file that is not JSON, holds other details or is of a
  newer format refused in words. **New trip** (Bring back). The trip is kept while the page is open; nothing is stored or sent.
- **Lazy:** at open the tab's code (19 KB, 3 KB of styles) and mathcore (a small engine, 165 KB: the settle-up as it is typed); zxing-cpp with the first
  code.
- **Measured:** unit — 3,000 random trips (every kind of split, refunds) against an exact reckoning in BigInt fractions (304,015 cells: each expense adds
  up, exact amounts kept, every cell within two paise, every total within one), a trip beyond __int128; 2,500 random sets of balances against a search
  over every partition (9,917 payments — the fewest each time), 20 people with balances proven in 13 ms, 32 settled by the greedy rule; e2e — a trip of
  every kind of split, each share within a paisa of the exact one worked out in the test, the payments the fewest by a subset search written in the
  test, each payment's code read back by **zbar** (the payee, the amount, INR, the note), a details file in another page, 25 people (24 payments, the
  note), WCAG 2.2 A / AA in both themes, the phone.

### Calendar Converter — BUILT (potentials #34; built 10 Dec 2026 — the last of group 6 of the suggested order)
(`calendars` in `src/tools/calendars.ts` + `.css`, the engine `src/lib/calendars.ts` (no DOM), the official tables `src/lib/calendardata.ts` (`python3
scripts/make-calendar-data.py`, 4.9 KB); unit `tests/unit/calendars.test.mjs` 76, e2e `tests/e2e/calendars.e2e.mjs` 55; the references
`tests/fixtures/calendars/reference.json` from `scripts/make-calendar-reference.py` — convertdate 2.4.0, hijridate 2.6.0, pyluach 2.3.0, lunardate 0.3.1,
sxtwl 2.0.7, korean_lunar_calendar 0.4.0 and jdatetime 6.1.1 in a venv of their own (`python3 -m venv V && V/bin/pip install …`, run with `V/bin/python
-I`) — and `dotnet.json` from `scripts/calendar-net` (.NET 10's UmAlQura, Chinese and Korean calendars: `dotnet run -c Release --project
scripts/calendar-net -- tests/fixtures/calendars/dotnet.json`).) The owner's row (potentials #34): "Gregorian ⇄ Indian National (Saka), Hijri, Hebrew,
Persian, Chinese, Buddhist".
- **The calendars** (14, 1 – 9999 CE): Gregorian (reckoned backwards before 15 October 1582 — said, with the Julian date of the time), Indian National
  (Saka), Hijri — Umm al-Qura (Saudi Arabia's) and tabular —, Hebrew, Persian (Solar Hijri), Chinese (lunar), Buddhist (Thai), Julian; under "More
  calendars": Japanese (its eras, from 1873), Taiwan (Minguo, from 1912), Korean (Dangi), Coptic, Ethiopian.
- **The engine: the browser's own calendars** — `Intl.DateTimeFormat` (ICU, compiled C++ in every browser), read with `formatToParts` in
  `en-US-u-ca-<calendar>-nu-latn` at noon UTC (the Chinese and Korean years by `relatedYear`) — and turned around (a date in a calendar → its day) by a
  binary search on the year and a scan of the month boundaries (each month's end looked for at 28 and 31 days, then by halving), a year built on from
  the year before. The Julian calendar, Julian Day Numbers and ISO weeks by arithmetic (Fliegel and Van Flandern).
- **Where ICU is wrong, the official tables** (measured in ICU 78 — Node 22's and Chromium 153's alike): its Chinese calendar is a day off in 15 years of
  1901 – 2100 against the Hong Kong Observatory (1917, 1922, 1953 – 1955, 1987, 1998, 2012, 2018, 2026, 2027, 2029, 2030, 2057, 2070 — Chinese New Year
  1954 on 4 February, the HKO's 3rd; 2027 on the 7th, the HKO's 6th; the leap month wrong in 1917, 1922 and 1987), its Korean in 2017 (the 2nd month a
  day late, KASI), its Umm al-Qura in 211 of the 600 months of 1451 – 1500 AH (hijridate and .NET agree in all 600). So `src/lib/calendardata.ts`
  carries the HKO's Chinese months of 1901 – 2100 (lunardate; sxtwl agrees 1901 – 2098 and gives 2099 – 2100), KASI's Korean months of 1901 – 2049
  (korean_lunar_calendar) and Saudi Arabia's Umm al-Qura of 1343 – 1500 AH (1924 – 2077; hijridate, its 28- and 31-day months of 1343 – 1364 as
  published); ICU outside them (its Umm al-Qura outside 1300 – 1600 AH is the tabular calendar) — said under the date. Where they meet: ICU equals the
  tables at 1901 and 2101 (Chinese), 1901 and 2050 (Korean), 1500 / 1501 AH; ICU's last month of 1342 AH cut to 28 days to meet the tables' 1343.
- **"A date in any calendar":** the calendar, its era (Japanese), the year, the month (a Chinese leap month as "Leap 6th month (闰六月)"), the day;
  **Day before / Today / Day after** (phones: the bar at the foot). A year changed keeps the month by its name — a Hebrew Adar II becomes Adar in a common
  year, a Chinese leap month the month of its number (said) —; a day past a shorter month's end becomes its last (said); a Japanese date past its era's end
  is said ("1 May 2019 is in the Reiwa era (Reiwa 1), not Heisei."); a year out of range is said with the calendar's range. Enter and the change event
  that follows are one change (the second used to clear what the first said — found by the e2e suite).
- **"The same day in every calendar":** the weekday and date, Today or how many days from today, the days of note on it; each calendar's date in English
  and **in its own script** — Arabic with Saudi Arabia's digits, Hebrew in Hebrew letters, Persian, Chinese, Thai, Japanese, Minguo, Korean, Coptic in
  Arabic, Amharic — with its language and direction; Copy each. **Hebrew is written by the tab** (`gematria`, `hebrewYear`): Chromium's reduced ICU
  data writes "57870330 12:00 PM" for the Hebrew date style in Hebrew, and digits for the fields — the tab writes it as ICU's full data does, its habits
  included (ט״ו and ט״ז for 15 and 16; a final letter only for pe, תש״ף; רח״צ, ד״ש, שד״מ for 298, 304, 344 — numbers that would spell ill-omened words;
  the thousands outside the sixth millennium, ה׳ אלפים). The Chinese, Korean and Umm al-Qura forms too (their dates are the tables'). The other natives by
  Intl's fields, not its date styles (the Coptic era left out: ICU writes "AM" in Latin letters in Arabic text). **Notes:** the Hebrew and Hijri days
  begin at sunset the evening before; Umm al-Qura is Saudi Arabia's (where the crescent's sighting begins the month, often a day later); outside the
  tables; the Gregorian before 1582; the Julian's days behind; each year's facts (leap, length, the Chinese cycle — stem, branch, element, animal, yin
  or yang, its place in the 60). **More calendars and day counts** (Julian Day Number, Modified Julian Date, ISO week, day of the year); **Copy all**,
  **Share** (phones), **Copy a link to this date** (`#/calendars?date=YYYY-MM-DD&cal=…` — without `cal`, the Gregorian); **About the calendars**.
- **The month:** a wall calendar of the chosen calendar's month — the week from the reader's own first day (Intl.Locale's week info) —, **a second
  calendar under each day** (chosen), days of note marked (a dot; their names in the button's), today ringed; a day a button (a roving tab stop):
  the arrows a day or a week, Page Up / Page Down a month, Home / End; each day's name begins with what it shows ("1 10 Dec — 1 Rajab 1448 AH — …":
  WCAG 2.5.3). **The year:** its facts and span, its months (first day and length) for the non-Gregorian calendars, its days of note, **the new years** of
  the other calendars in that Gregorian year; Previous / Next year (the same date). **"The same date every year":** by any calendar, 10 years at a time
  up to 100 — a Hebrew date in Adar in Adar II of a leap year, a Chinese leap month's date in its number's month, a 30th on a 29-day month's 29th
  (each said) —, **Copy the list**.
- **Days of note** (`FEASTS`): Islamic New Year, Ashura, Ramadan begins, Eid al-Fitr, Eid al-Adha; Rosh Hashanah, Yom Kippur, Sukkot, Hanukkah, Purim
  (Adar II in a leap year), Passover, Shavuot; the Spring Festival, Lantern, Dragon Boat, Qixi, Mid-Autumn, Double Ninth; Seollal, Chuseok; Nowruz,
  Sizdah Bedar, Yalda; the Indian national calendar's New Year; Nayrouz; Enkutatash, Meskel; Orthodox Christmas and the Old New Year — "by the
  calendar's dates; a community's own announcement decides".
- **Kept while the page is open:** the date and its calendar, the calendar under each day, the "every year" one; nothing stored or sent. **Lazy:** at
  open the tab's code (42 KB with the engine and the tables, 4 KB of styles) — nothing else.
- **Measured:** unit — Hebrew against pyluach (5000 – 6499), the tabular Hijri against convertdate (1 – 9600 AH), Umm al-Qura against hijridate (exact,
  28- and 31-day months included) and .NET (1420 – 1500 AH: no month differs; before 1420 the published copies differ — informational), Persian against
  jdatetime's 33-year rule (1 – 1501) and the equinox at Tehran (convertdate, 1277 – 1699), Indian and Coptic against convertdate, Ethiopian = Coptic +
  276, Chinese against lunardate, sxtwl and .NET (2057 alone differs — .NET the odd one out), Korean against KASI and .NET, the Julian calendar and JDN
  against convertdate (2,000 days), ISO weeks against Python's isocalendar; 400 random days a calendar and every day of 2026 there and back; Hebrew in
  Hebrew letters against Node's full ICU on 100,927 days and every number 1 – 999. e2e (Chromium) — 272 dates of 24 days from 1 CE to 9999 in 14
  calendars held to the references (months and days worked out in the test from the references' years), convertdate's Julian days, the dates in their
  own scripts, a Hebrew leap month and a Japanese era typed, the keys of the month, the new years, Chinese New Year 2028 – 2037 as the HKO has them,
  Copy and the link, kept through another tab, WCAG 2.2 A / AA in both themes, the phone.

### Text & Dev
Word/char/line/reading-time counts; case conversion (UPPER, lower, Title, Sentence, camel, snake, kebab);
sort/dedupe/trim/reverse lines; find & replace (regex); diff two texts (Myers line + word diff);
JSON format/minify/validate with error position; Base64, URL, HTML-entity, hex encode/decode;
Unix epoch ↔ date; UUID v4/v7; colour converter (HEX/RGB/HSL/OKLCH) with picker; JWT decode (no verify).

**As built after the Nov 2026 bug hunt** (Software, PC only; `src/tools/text.ts` json + regex, `src/tools/software/dev1.ts`
base64 / urlenc / epoch / uuid / color / jwt, `src/tools/software/data2.ts` xml / json2types / jsondiff / mdtable / mockdata;
unit `tests/unit/devdata.test.mjs`, references `tests/fixtures/devdata/reference.json`):
- `json`: the formatter changes white space only (devcore-json): member order, duplicate keys (pointed out) and the
  spelling of numbers and strings are kept; indent 2 / 4 / tab, minify, sort keys; a worded message with line, column and
  "Show it" for every mistake; accepts exactly what JSON.parse accepts.
- `regex` — **flavours (to-do #8, owner, 21 Nov 2026; done — ten: JavaScript, PCRE2, Perl, Python's re and regex module, Java, .NET, Go, Ruby, POSIX ERE)**: a Flavour
  list above the pattern; each flavour is the engine its language runs (`src/lib/regex/`, one adapter each, one answer
  shape; `src/workers/regex.worker.ts` fetches an engine the first time its flavour is chosen):
  **JavaScript** — the browser's RegExp, as before (flags g i m s u v y d; without g, Replace changes the first match);
  **PCRE2** — `pcre2-wasm` 10.49 (the text always UTF; flags i m s x n U J D A u = UCP; PCRE2's own global loop and
  pcre2_substitute, extended: `$1 ${name} \U…\E`; a runaway pattern stops at PCRE2's own match limit, said);
  **Perl** — Perl 5.42's own engine: zeroperl, the Perl the EXIF tab runs ExifTool on (`public/vendor/exiftool/zeroperl.wasm`,
  nothing new on the site; one interpreter kept warm; `window` / `document` set for it as in the EXIF worker); flags i m s
  x n a; m//g's matches, @- / @+; the replacement read as Perl reads s///'s (`$1 $+{name} \U…\E`, code in `@{[ … ]}`
  runs); Perl's own error words. One script (`SCRIPT` in `src/lib/regex/perl.ts`) runs in the tab and, as the
  reference, in the native perl;
  **Python** — the `re` of the Python tab's CPython 3.14 (a fresh interpreter a run, ≈ 0.1 – 0.2 s; flags i m s x a;
  `\1 \g<name>`; Python's own error words); **Python (regex module)** — mrab-regex 2026.11.19 (what pip installs as
  "regex"), built into the same CPython (§5.1m; the one interpreter is fetched once for both Python flavours): fuzzy
  matching `(?:colour){e<=1}`, \p{…}, nested sets, recursion, \G …; flags i m s x a, V (version 1: set operations, full
  case-folding), f (full case-folding), b / e (fuzzy: best match, improved fit), p (POSIX leftmost longest), r (from the
  end), w (Unicode word boundaries and line breaks); **Java** — OpenJDK 21's own java.util.regex (Pattern, Matcher and
  the JDK's Unicode tables: `\p{…}`, case folding, `\N{name}`) compiled to WebAssembly (GC) by TeaVM (`wasm/javaregex`,
  §5.1r; 0.86 MB): every answer is Java 21's — flags i m s x d u U c (CANON_EQ through the browser's normalize), `$1`
  `${name}`, Java's error words, Java's StackOverflowError on patterns that recurse too deep, an empty match between the
  halves of a surrogate pair as Java makes it; **.NET** — .NET 10's own System.Text.RegularExpressions on Microsoft's
  WebAssembly runtime (browser-wasm; `wasm/dotnetregex`, §5.1s; 5.1 MB, the files in `public/engines/dotnet-regex/`):
  flags i m s n x, r (RightToLeft), e (ECMAScript), N (NonBacktracking); balancing groups, class subtraction; .NET
  numbers the unnamed groups first, then the named ones; `$1 ${name} $& $` $' $+ $_ $$`, an unknown `$n` kept as text;
  .NET's own error words; **Go** — Go's own regexp compiled by us (`wasm/regexgo`, §5.1p; flags i m s
  U as `(?flags)`; `$1 ${name}`, ReplaceAllString / Expand; no empty match right after a match); **Ruby** — Oniguruma
  (`vscode-oniguruma` 2.0.1) with Ruby's syntax, and around it what Oniguruma does not do as Ruby (Onigmo) does: \w \d
  \s \b ASCII (Oniguruma's ASCII options), `{n,m}` with m < n refused, String#scan's walk (an empty match moves one
  character on), `rb_reg_regsub`'s replacement (`\1 … \9 \k<name> \0 \& \` \' \\`; with named groups plain ones do
  not capture and \1 gives nothing); flags i m (Ruby's m: . matches a new line — ^ $ are always line anchors) x.
  **POSIX ERE** — GNU's regex, the engine grep -E and sed -E run on Linux (gnulib's regcomp / regexec from GNU grep 3.12's
  source, compiled by us: `wasm/posixre`, §5.1q, 112 KB; glibc's are the same code): the longest of the leftmost matches,
  POSIX classes, back-references, GNU's \w \s \b \< \>; flags i, m (REG_NEWLINE); GNU sed's walk (no empty match
  right after a match) and sed's replacement (`& \1 … \9 \& \\ \n \t \U \L \u \l \E`, `sedSub`); GNU's error words.
  The flags box lists the flavour's letters with what each does and refuses others ("“g” is not a flag in Python");
  JavaScript's g and "Replace every match" (the other flavours) stand for each other when the flavour changes.
  **Time limits** start when the engine begins the matching (a first download is not counted): JavaScript 2 s, PCRE2,
  Perl, Java, .NET, Ruby and POSIX 5 s, both Pythons and Go 10 s; when a limit fires for an older request the newest runs in a fresh worker (it used
  to wait behind the stuck one for ever). Matches, groups and names as each engine gives them; indexes in the page's
  own counting (UTF-16); matches found from the end (regex module r, .NET r) are listed as found and highlighted in
  their places. **Tests:** unit `regex-flavours.test.mjs` 559 — 398 cases held to the native engines
  (`tests/fixtures/regex/reference.json` from `python3 scripts/make-regex-reference.py`: CPython 3.14 via uv — with the
  regex module at the build's version from PyPI in a fresh venv —, the JDK whose source the Java engine is built from
  (RegexRun.java on its own java.util.regex), the .NET runtime of the machine (RegexRun.cs, invariant culture), Go's regexp
  built natively, the system's libpcre2-8 through `scripts/regex-ref/pcre2ref.c` — needs `libpcre2-dev`, Ruby 3.3, the
  system's perl 5.38, glibc's regex through ctypes with its walk checked against GNU sed marking every match, and GNU
  sed for every POSIX replacement; three cases differ by version — PCRE2 10.49 / 10.42, Perl 5.42 / 5.38, newer Unicode
  — named in the suite); e2e `regex-flavours.e2e.mjs` 84 and `regex.e2e.mjs` 32.
- `base64` (devcore-enc): text or file ⇄ Base64 / URL-safe / data: URL; decoding takes messy input (no padding, line
  breaks, %3D, data: URLs); binary results are recognised by their first bytes, shown as hex and saved under a fitting
  name; long output is cut on screen only.
- `urlenc`: component (optionally form style), whole URL (the browser's URL parser: no double encoding, Punycode), lenient
  decode (Windows-1252 escapes, stray %, "+" = space only in queries, "Decode again" for double encoding); URL parts.
- `epoch`: seconds / ms / µs / ns by the number of digits or chosen; group separators, fractions, 1.7e9; ISO 8601,
  RFC 2822 and dd/mm/yyyy [hh:mm[:ss]] (day first) dates; says how the input was read; picker in step both ways.
- `uuid`: v4 / v7 (v7 strictly increasing); the switches rewrite the shown IDs; inspector: version, variant, time of
  v1 / v6 / v7, clock sequence, node, nil / max; accepts braces, urn:uuid:, no hyphens.
- `color`: every box reads any CSS colour (hex 3 / 4 / 6 / 8, rgb(), hsl(), hwb(), oklch(), oklab(), names; alpha kept,
  Opacity slider); OKLCH outside sRGB is mapped as CSS Color 4 §13.2 (mathcore `m_color` op 5) with a note; printed
  HSL (1 decimal) and OKLCH (2 / 5 / 2 decimals) give every 8-bit colour back exactly (all 16.7 M checked once).
- `jwt`: "Bearer …", quotes and wrapped tokens; claims printed losslessly (devcore-json); iat / nbf / exp / auth_time in
  UTC, local time and words; expired / not valid yet / never expires; exp as a string or in milliseconds noted; alg
  none, empty or damaged signature, JWE (5 parts), payloads that are not objects or not JSON.
- `xml`: devcore-xml lays out elements that contain only elements and leaves everything else as typed (declaration,
  DOCTYPE, entities, CDATA, text, xml:space); the browser's DOMParser checks well-formedness and runs XPath (prefixes
  from the document, `xml:` and `d:` for the default namespace); files are decoded as they declare (BOM / encoding=).
- `json2types` (devcore-j2t): root lists and plain values are type aliases; Go and Rust map every key exactly (tags,
  serde rename; keys encoding/json cannot tag are marked); Java = one public record with the others nested; Java and
  Python keep keys that are valid names and rename the rest with a comment; optional vs nullable; int64 / uint64 /
  float / BigInteger from the digits; type names never shadow built-ins; notes say what the reader must know.
- `jsondiff` (devcore-jsondiff): RFC 6902 patch + table of rows with both values; lists aligned by equal elements and
  by `id`; numbers by value, never rounded; Swap; download.
- `mdtable`: grid editor ⇄ GFM table; imports CSV / TSV / semicolons (separator found by sheet.wasm) or a Markdown
  table (also inside other text); `<br>` for line breaks; padding by display width (CJK, emoji = 2); the editor shows
  the first 200 rows of a big table.
- `mockdata`: 22 field types (India-first); ranges validated and explained (swapped, not a number, dates as
  yyyy-mm-dd or dd/mm/yyyy); 53-bit uniform integers; unique column names; quoted SQL names; same rows in every format.
- `keycode` (Key Codes; to-do #26, owner, 26 Nov 2026: "When I press alt+W, I'm not getting the alt+W code. Is this even
  possible? if so do it." — possible: the W key's event carries "Alt held"; there is no single code): a key pressed with
  modifiers is shown as one combination, large — "Alt + W" (Ctrl, Alt, AltGr, Shift, Win / Super / Command in that order;
  the key by its place, with the keyboard's own letters from `navigator.keyboard.getLayoutMap()` where Latin, so a Mac's
  Option + W that types "∑" is Option + W; what it types under the codes where it is not the key's name). **As a
  shortcut:** `Alt+W`, VS Code's `alt+w` (win / meta / cmd), the JavaScript test (`e.altKey && e.code === 'KeyW'`), and
  what a terminal receives — **xterm.js's rules** (the terminal of VS Code: Esc w, ^W, Esc [1;5A …; AltGr and Option give
  the character typed), held to xterm.js 6.0.0's own `evaluateKeyboardEvent` and keydown / keypress handling over 4,642
  key events on Windows, Linux and the Mac (`tests/unit/keycombo.test.mjs`, `@xterm/xterm` a devDependency). Recent keys
  are combinations: a modifier pressed alone opens a row that the key pressed while it is held takes over (Ctrl → Ctrl +
  Shift → Ctrl + Shift + K is one row; Windows' AltGr — a Ctrl of its own, then Ctrl + Alt — too); letting a modifier go
  ends it. **Windows' lone Alt:** its release is taken by the page (else Chrome's menu takes the focus and the next key
  never arrives). The combinations the system and Chrome keep are named per system (they cannot be tested from a page:
  Playwright's keys go straight to the page, past them). `src/lib/keycombo.ts`; unit `keycombo` 28, e2e `keycode` 41
  (Linux, Windows and a Mac through `asOS`).

### Graphing Calculator — as built after the Nov 2026 bug hunt
(`graph` in `src/tools/math.ts`, view arithmetic `src/lib/graph.ts`, engine mathcore `m_expr_*`; unit
`tests/unit/graph.test.mjs` 60, e2e `tests/e2e/graph.e2e.mjs` 52.)
- **Up to six functions of x**, each in its own colour: `2x + 1`, `y = …`, `f(x) = …`, and `x = 2` for a vertical
  line (the right side must be a number). Any other equation, another letter (y, z, t), `Ans` or text the engine
  cannot read is refused **with the reason under the box**; nothing of that function is drawn.
- **Sampling is the engine's** (`m_expr_plot`, two samples a pixel): for every pair of neighbouring samples it says
  whether the curve runs unbroken between them. Samples further apart than 8 px are examined by halving the stretch
  (following the half with the larger difference): a jump (floor), a pole (1/x, tan) or a hole keeps or grows the
  difference, a steep but unbroken curve (1000x) loses it; at the limit of doubles a steep curve is told from a
  jump by its neighbours (same direction, like pace). Values far outside the picture are drawn at 4 heights off.
- **The view:** 50 px per unit at first; zoom by wheel (about the cursor), pinch (about the point between the
  fingers), the buttons and + / − (about the centre), pan by dragging or the arrow keys, 0 and "Reset view".
  `clampScale`: 10⁻¹² … 10¹² px per unit and never finer than 10¹³ ÷ the distance from the origin, so a pixel is
  always thousands of doubles wide (deeper, the grid loop of the old page never ended — a frozen tab);
  `ticks()` counts grid lines as whole multiples of a 1-2-5 step; `tickLabel` gives each the digits its step needs.
- Readout under the graph: x, y of the pointer and every function's value there ("undefined" where it has none).
  Radians / degrees. Save PNG (what is on screen, at the device's pixel ratio). On wide screens (≥ 1000 px) the
  function list stands beside the graph.

### Equation Solver — as built after the Nov 2026 bug hunt
(`equation` in `src/tools/math.ts`; `src/lib/exact.ts` = fractions on BigInt, `src/lib/equations.ts`; engine mathcore;
unit `tests/unit/equations.test.mjs` 62, e2e `tests/e2e/equation.e2e.mjs` 54; reference
`python3 scripts/make-equations-reference.py` → `tests/fixtures/equations/reference.json`, needs `pip install mpmath`.)
- **Quadratic, cubic, simultaneous (2 – 4 unknowns): solved from the decimals as typed.** `parseDec` turns each box
  into an exact fraction; the discriminant (quadratic: b² − 4ac; cubic: 18abcd − 4b³d + b²c² − 4ac³ − 27a²d²) is
  worked out exactly, so the **kind** of the answer is certain — two real roots / one twice / complex; three real /
  one twice / one three times / one real and a pair — and repeated roots are exact fractions. Other roots: the
  quadratic's by an integer square root with 128 guard bits (the root without cancellation first, the other from
  x₁x₂ = c/a); the cubic's from mathcore's real root (`m_cubic`, Kahan's iteration), brought to the nearest double by
  Newton's step on the exact polynomial, then the exact quadratic that is left (deflated from the top, or from the
  bottom where the root is the large one). Linear systems: Gauss–Jordan on fractions → one solution, "No solution:
  the equations contradict each other", or "Infinitely many solutions … only r of the n say something new".
  A root that is a fraction shows it beside the decimal ("= 1/3"). Real roots ascending; a pair with +i first;
  complex numbers written −1 + 2i, 2i, −i.
- **Any equation in x:** mathcore `m_find_roots` on 20,000 steps of the range (sign changes by bisection, touching
  roots by minimising |f|, poles rejected), up to 50 roots listed (a note when the list is full, and when a step is
  wider than 0.05); radians / degrees. Not an equation with an answer: no x in it (true or false as it stands),
  both sides equal everywhere, another letter (y, z, t, Ans), two = signs — each said.
- Answers are live (also as the tab opens) and Enter solves; refusals name the box ("Coefficient a is empty — use 0
  for a term that is missing"; a = 0 gives the solution of what is left). The grid of the simultaneous equations
  keeps what was typed through a change of size.

### Statistics — as built after the Nov 2026 bug hunt
(`stats` in `src/tools/math.ts`, reading of the boxes `src/lib/stats.ts`, engine mathcore `m_stats` / `m_modes` /
`m_regress`; unit `tests/unit/stats.test.mjs` 27, e2e 27; reference `python3 scripts/make-stats-reference.py`.)
Numbers separated by commas, semicolons, spaces or line breaks (a real minus sign is read; what is not a number is
named under the result). **Sums are exact** (Shewchuk's `fsum`); deviations from the rounded mean are taken in a
power-of-two unit and corrected for the mean's rounding (squares and cubes), so data of 10³⁰⁰, of 10⁻³⁰⁰ and of
10⁹ + a few keep their figures. Quartiles: linear interpolation at (n − 1)·q (Excel's QUARTILE.INC, NumPy's default —
said in the tab); mode: the most frequent values when anything repeats, else "none"; skewness of the population
(m₃ / m₂^1.5, shown with ten decimals); geometric and harmonic mean: 0 with a zero among the numbers, none with a
negative one (as Python's statistics module) — each "—" has its reason. The sorted row shows the first 1,000 values.
Regression (optional box, one "x, y" pair a line; other lines are named and left out): least-squares line and
Pearson's r; all x equal → no line, all y equal → a level line and no r.

### Matrix Calculator — as built after the Nov 2026 bug hunt
(`matrix` in `src/tools/math.ts`, `src/lib/matrix.ts` on `src/lib/exact.ts`, engine mathcore for large matrices; unit
`tests/unit/matrix.test.mjs` 54, e2e 35; reference `python3 scripts/make-matrix-reference.py`, needs numpy.)
Cells are whole numbers, decimals, powers of ten or fractions (3/4), separated by spaces, commas or tabs; a row a
line, or on one line with semicolons; brackets and bars are ignored; a real minus sign is read. A + B, A − B, A × B,
det, inverse, transpose, rank, trace and Aⁿ (n whole, 0 – 1000) are worked out on **exact fractions** while the
matrix has at most 400 cells (and a power stays affordable: cells × n ≤ 20,000); the result is shown as decimals
(twelve digits) or, at a press, as fractions, and Copy gives a tab-separated grid. Larger matrices (up to 60 × 60) go
to mathcore in double precision — the line under the result says so; there "singular" and the rank are judged
against the size of the entries (n·ε·max |a|, as NumPy's matrix_rank). Refusals name the matrix, the row and the
shapes ("To add, both matrices need the same shape — A is 2 × 3 and B is 2 × 2").

### Fraction Calculator and Prime / LCM / GCD — as built after the Nov 2026 bug hunt
(`fraction`, `primes` in `src/tools/math.ts`; wording `src/lib/fractions.ts`, `src/lib/primes.ts`; engine mathcore.)
- **`fraction`** (unit `tests/unit/fraction.test.mjs` 34, e2e 26; reference `python3 scripts/make-fraction-reference.py`):
  mathcore `m_frac_eval` reads fractions (3/4), mixed numbers (2 1/2), decimals and powers of ten (taken exactly),
  + − × ÷ (also * / :), whole powers up to ±1,000 and brackets on **128-bit whole numbers with overflow checks**
  (38 digits; beyond: "too large to keep exact here"). "2/3" without spaces is one number (1/3 ÷ 2/3 = 1/2); a power
  comes first (2/3^2 = 2/9). TS tidies ½ ¼ ¾ …, the fraction slashes and odd spaces. Answer: the fraction in lowest
  terms, the mixed number, and the **decimal written exactly** — every digit where it ends, the repeating digits in
  brackets (1/6 = 0.1(6)), "…" after forty digits where the period is longer than 30. Refusals quote the part that
  could not be read, or say: a bracket is not closed, a division by zero, a power that is no whole number.
- **`primes`** (unit `tests/unit/primes.test.mjs` 8, e2e 28; reference `python3 scripts/make-primes-reference.py`,
  needs sympy): whole numbers from 1 to 2⁶⁴ − 1 separated by commas or spaces (+ and _ allowed; anything else is
  named and left out); per number: prime or its factors, and the next prime (none within 64 bits after
  18446744073709551557); for two and more numbers GCD and LCM (the LCM exact beyond 64 bits, by BigInt on mathcore's
  gcd); the first 20 numbers are taken apart.

### Periodic Table — as built after the Nov 2026 bug hunt
(`periodic` in `src/tools/math.ts`, data and search `src/lib/elements.ts`; unit `tests/unit/periodic.test.mjs` 41,
e2e 46; reference `python3 scripts/make-periodic-reference.py`, needs `pip install mendeleev`.) 118 elements: IUPAC
names (Aluminium, Caesium, Sulfur) and abridged standard atomic weights, `[n]` = mass number of the longest-lived
isotope where there is no stable one (explained on the card); group (La and Ac stand in group 3, Ce – Lu and
Th – Lr have none), period, block, category, ground-state electron configuration — "(predicted)" from element 104 on.
Layout: 18 columns, the f-block (15 + 15) in two rows below, markers 57–71 and 89–103 in the gaps. Search
(`findElement`): the symbol exactly, then the number, the name or an alias exactly (aluminum, cesium, sulphur,
wolfram, aurum …), then the first name that begins with the text; `elementMatches` decides what stays lit (symbol,
name, alias or number begins with it; or the category, from four letters on). The legend is a filter (one category
at a time, combined with the search); the shown element is outlined; arrow keys move through the table; "No element
matches …" when nothing does.

### Word Counter — as built after the Nov 2026 bug hunt
(`wordcount` in `src/tools/text.ts`, `src/lib/wordcount.ts`, engine `textkit.wasm` — §5.1o; unit
`tests/unit/wordcount.test.mjs` 125, e2e `tests/e2e/wordcount.e2e.mjs` 36; reference
`python3 scripts/make-wordcount-reference.py` → `tests/fixtures/wordcount/reference.json`, needs `pip install pysbd regex`.)
The same numbers in every browser: nothing is counted with the browser's own segmenter (Chromium's word rules differ
from Safari's and Firefox's — `docs/WASM-AUDIT.md`, tab 90), except the words of Thai, Lao, Khmer and Burmese.
- **Words:** what stands between two spaces and holds a letter or a digit — the count of Microsoft Word and `wc -w`,
  which a word limit is checked against: "don't", "e-mail", "U.S.A.", "km/h", "R&D", "9:30", "10/11/2026", "word(s)"
  and a web or e-mail address are one word each. Corrected where that is plainly not a reader's count: a dash or an
  ellipsis between two words separates them ("stop—go", "wait...what", "x--y"; a range of numbers, 2019–2026, stays
  one), and so does a comma, semicolon, ? or ! with a letter right behind it; danda, Ethiopic wordspace and Tibetan
  tsheg divide; **every Chinese character and kana is a word** (as Word counts); Thai, Lao, Khmer and Burmese
  stretches are cut by the browser's dictionary (`Intl.Segmenter`) and added in `wordcount.ts`.
- **Characters:** extended grapheme clusters (an emoji with its skin tone, a letter with its marks, an Indic conjunct,
  CR LF are one each); line breaks count, but not among "no spaces".
- **Sentences:** Unicode's sentence boundaries, and on top: a piece without a letter or digit is none (***); no end
  after a title or a fixed abbreviation (Dr., Mr., Smt., Shri., Prof., vs., e.g., i.e. …), after an initial (one
  capital letter other than I: "A. P. J. Abdul Kalam"), after No. / Fig. / Rs. / p. **before a number**, after a full
  stop with a letter right behind it (".NET"), after ? or ! inside a web address, or after a quoted question that
  goes on in lower case ("Why now?" he asked.). An abbreviation that may end a sentence (U.S., Ltd., etc.) does so
  before a capital. The end of a line always ends the sentence.
- **Lines** as a text box shows them (a line break at the very end starts none). **Paragraphs:** the blocks between
  blank lines — a row without a letter, digit or emoji (***, ---) separates like a blank line; a text without any
  blank line is one paragraph a line.
- **Average word length** in characters as counted above, without the marks around a word. **Reading time** at 238
  words a minute, **speaking time** at 150 ("45 sec", "3 min", "1 hr 5 min").
- **Top keywords:** the words used at least twice, most used first (ties in order of first use), ten at most; lower
  case, a curly apostrophe as a straight one, without a possessive 's; left out: Snowball's English stop words and
  the usual contractions, numbers, words of one or two letters (in alphabets only), single Chinese characters, web
  addresses. "No word is used more than once." when that is so.
- **The tab:** nothing is fetched while the box is empty (the engine comes with the first text); a text above
  200,000 characters is counted when the typing pauses (1.2 MB takes 0.1 s; a keystroke stays under a millisecond);
  a click on a count copies the plain number; "How these are counted" states the rules; a failed download of the
  engine is said and tried again at the next keystroke.

### Case Converter — as built after the Nov 2026 bug hunt
(`caseConv` in `src/tools/text.ts`, names and hints `src/lib/caseconv.ts`, engine textkit.wasm `tk_case` —
`wasm/textkit/src/case.rs`, §5.1o; unit `tests/unit/caseconv.test.mjs` 79, e2e `tests/e2e/case.e2e.mjs` 43; reference
`python3 scripts/make-case-reference.py` → `tests/fixtures/caseconv/reference.json`, needs `pip install titlecase regex`.)
Thirteen conversions of the text, **line by line** (line breaks, blank lines and tabs stay as they are), the same in
every browser and language setting (nothing uses the browser's locale):
- **UPPER CASE / lower case:** Unicode's full case mapping (ß → SS, ﬁ → FI, the Greek final sigma).
- **Title Case:** John Gruber's rules as the Python package `titlecase` carries them out (the reference of the
  tests): every word gets its capital except a, an, and, as, at, but, by, en, for, if, in, of, on, or, the, to, v,
  via, vs inside a line; the first and the last word of a line always, and a small word after `: . ; ? ! -`; a word
  with a capital inside (iPhone, NASA) or a full stop inside (example.com) stays as typed; the parts of a compound
  are handled one by one (State-of-the-Art); a line in capitals is lowered first; Mc, O', d' names; Mr / Mrs / Ms /
  Dr. **On purpose not as the package:** no "a word without vowels is an acronym" guess (it wrote "Pvt Ltd" as "PVT
  LTD"); "Mc" only with three letters behind it and not on the writer's own capitals (MCQs); a word left as typed
  is not touched by the first / last / after-a-colon rules; tabs and blank lines kept; typographic apostrophes.
- **Sentence case:** lower case, a capital at the start of the text, of every line and after `. ! ? …` (with closing
  quotes or brackets) and a space — the first letter may stand behind an opening quotation mark or bracket; none
  after a single letter with a full stop (e.g., p.m., an initial) or after a title or fixed abbreviation (the list
  of the Word Counter); the English "I", "I'm", "I'll", "I've", "I'd". Names cannot be known and stay small.
- **Capitalized Case:** every word with a capital, the rest small (Word's "Capitalize Each Word"); a word begins
  after a space, hyphen, slash, bracket or quotation mark, not after an apostrophe.
- **camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, dot.case:** one name per line. Words are runs of
  letters and digits with the marks that belong to them (grapheme clusters: Hindi vowel signs, accents written as
  marks), cut at lower→Upper, before the last capital of a run of capitals (XMLHttp → XML, Http) and at
  digit→Upper (v2Api → v2, Api) — as npm's `change-case` cuts; an apostrophe between letters is dropped.
- **aLtErNaTiNg** (by position in the text) and **iNVERSE**, as they always were.
- **The tab:** the sample sentence is converted as the tab opens (so textkit.wasm is fetched at open — on the lazy
  test's list); each row has its own copy button ("Copy snake_case") and a tooltip that says what it does; results
  keep their line breaks on screen; a result is shown up to 20,000 characters and copied whole; a text above
  200,000 characters is converted when the typing pauses.

### Line Tools — as built after the Nov 2026 bug hunt
(`lines` in `src/tools/text.ts`, the work `src/lib/linetools.ts`; unit `tests/unit/linetools.test.mjs` 80, e2e
`tests/e2e/lines.e2e.mjs` 36; reference `python3 scripts/make-lines-reference.py` → `tests/fixtures/lines/reference.json`.)
In this order: split (a line break at the very end starts no line; an empty box has no lines) → **Trim spaces** →
**Remove empty lines** (a line of spaces is empty) → **Remove duplicates** (the first of each stays; the same
letters written two ways — NFC — are one line; "…ignoring case" also takes ß as ss) → **Sort** → **Reverse order**
→ **Number lines** ("1. ") + prefix + suffix. Sort: *Keep order*; *A → Z* / *Z → A* by the browser's `Intl.Collator`
in the reader's language, digits as numbers ("item 2" before "item 10", v1.9 before v1.10), small before capital and
plain before accented where nothing else differs; *0 → 9* by the number a line begins with (`leadingNumber`: sign or
−, ₹ $ € £ ¥ Rs INR USD, thousands commas incl. Indian grouping, decimals, exponent; equal numbers keep their order,
lines without a number come last and are counted); *By length* in characters as the Word Counter counts them
(textkit.wasm `tk_line_lengths`), equal lengths A → Z; *Shuffle* (crypto.wasm's fair permutation) — the order stays
while other options change and is made anew by "Shuffle again" or a change of the lines. Engines are fetched when
their option is chosen (none at open). The line under the result: "8 lines in → 6 lines out · 1 empty line and 1
duplicate removed". A list above 200,000 characters is worked on when the typing pauses.

### Find & Replace — as built after the Nov 2026 bug hunt
(`replace` in `src/tools/text.ts`, `src/lib/findreplace.ts`, the search in `src/workers/regex.worker.ts`; unit
`tests/unit/findreplace.test.mjs` 61, e2e `tests/e2e/replace.e2e.mjs` 28; reference
`python3 scripts/make-replace-reference.py` → `tests/fixtures/replace/reference.json`.)
The engine is the browser's `RegExp` (the dialect of the Regex Tester tab), run **in a worker and ended after 5
seconds** — a pattern that never ends cannot freeze the page. `plan(find, rep, options)` builds the search: flags
`g`, `m` (^ and $ at every line), `u`, and `i` unless "Case sensitive"; without "Regular expression" every character
of both boxes stands for itself; "Whole words" wraps the pattern in look-arounds on `[\p{L}\p{N}\p{M}_]` (a Hindi
vowel sign or a combining accent continues a word); a pattern that only the older, non-Unicode mode accepts (`\-`,
a lone brace) is run in that mode with a note. In "Replace with", with a regular expression: `$1` … `$9`,
`$<name>`, `$&` and `$0` (the whole match), `$$`, and `\n` `\t` `\r` `\\`. A pattern that is not valid is refused
in a sentence, the box is marked and the text shown unchanged. Under the result: "2 replacements" / "No match —
nothing was replaced." (the count stops at 10,00,000+).

### Text Diff — as built after the Nov 2026 bug hunt
(`diff` in `src/tools/text.ts`, `src/lib/textdiff.ts`, engine **textkit-diff.wasm** — `wasm/textkit/src/diff.rs` on
the `similar` crate, §5.1o; wrapper `src/wasm/textdiff.ts`; unit `tests/unit/textdiff.test.mjs` 51, e2e
`tests/e2e/diff.e2e.mjs` 30; reference `python3 scripts/make-diff-reference.py` → `tests/fixtures/diff/reference.json`.)
- **Lines:** Myers' shortest edit script (as GNU `diff -d` counts). Every row has its number in the original and in
  the changed text and its sign; in a changed line the part that changed is marked (`similar`'s inline changes with
  semantic clean-up; a line replaced by quite another one is not cut up). A last line is the same line whether or
  not a line break follows it; if the texts differ only in that, the tab says so. Unchanged runs are folded with
  three lines kept beside each change (`foldRows`; a click unfolds); at most 5,000 rows are drawn.
- **Words:** pieces by Unicode's word boundaries — a word, a space, a sign are pieces of their own; the counts are
  of words (pieces with a letter or digit). **Characters:** grapheme clusters.
- **Copy as patch / Download .diff:** a unified diff with three lines of context made from the texts as they are
  ("\ No newline at end of file" where it applies), headers `--- original` / `+++ changed`; GNU `patch` and the Patch
  tab apply it.
- A time limit of 2 s on the search for the shortest diff; past it the diff shown is still correct and a note says
  it may not be the shortest. Texts above 20,000 characters are compared when the typing pauses. The sample pair is
  compared as the tab opens (so the module is fetched at open — on the lazy test's list).
- **Two files, a file on GitHub at two commits, a proper patch (to-do #14; owner, 26 Nov 2026: "add 2 more text input
  options. One is to upload two local files. The second option is to name a file in a public GitHub repository with two
  different commit hashes. Also, add the option to download the difference as a universal patch file format."):**
  "Compare": **Typed text** (as before) · **Two files** · **A file on GitHub** (`src/lib/ghdiff.ts`, no DOM; unit `ghdiff`
  37, e2e `diff-sources` 22).
  - **Two files:** "Original file" / "Changed file", read as the other text tabs read files (`readTextFile`: UTF-16 by its
    mark, UTF-8, else Windows-1252; a file that is not text said under the pickers); each named with its lines. The texts
    are compared **as they are, line ends included** (a text box would give them back with LF only); a pair that differs
    only in its line ends is said, and so is a pair whose line ends differ (every line then shows as changed).
  - **A file on GitHub:** the repository (owner/name; a github.com address of the repository, a file — which fills the
    path and the first commit —, a folder or a commit; a raw.githubusercontent.com address; a clone address), the file's
    path, "From commit" and "To commit" (a hash, full or short, a branch or a tag), Compare (or Enter). A full hash goes
    straight to `raw.githubusercontent.com/<owner>/<repo>/<commit>/<path>`; anything else is first made a full commit by
    `api.github.com/repos/<owner>/<repo>/commits/<ref>`. Said in words: no public repository of that name (a private one
    cannot be read without an account), no such commit, branch or tag, no such file at that commit ("it may have been
    added later, moved or deleted"), a file that is not text or above 20 MB, GitHub's 60 look-ups an hour used up (with
    when it starts again — GitHub exposes its X-RateLimit headers to pages, or says "rate limit" in its message), no
    connection. Only the repository, the path and the commits are sent. Checked by hand against GitHub (26 Nov 2026):
    this repository's todo.md from b8e3a26 to 846158b, the patch applied by git apply gives the later file exactly.
  - **Download .patch** (was .diff; Copy as patch as before): two files — `--- <original's name>` / `+++ <changed's name>`,
    saved as `<changed file>.patch` (GNU patch applies it to the original; the hunks are GNU diff -u's); a file of a
    repository — a note of the repository and the two commits (full hashes, with what was typed), then `diff --git
    a/<path> b/<path>`, `--- a/<path>`, `+++ b/<path>`, as git diff writes them (git apply and patch -p1 take it at the
    repository's root), saved as `<file>.patch`; typed text — `original` / `changed`, `changes.patch`.
  - **GitHub as a data host** (approved by the owner): the CSP's connect-src, §3a's table and `no-external.e2e.mjs` list
    `raw.githubusercontent.com` and `api.github.com`; the suites stand in for both with `page.route`.
- **Side by side, change by change (to-do #35; owner, 27 Nov 2026: "an interactive side-by-side diff with next and previous.
  as in to cycle through next and previous diff hunks"):** a fourth view beside Lines, Words and Characters, for every source
  (typed text, two files, a file on GitHub); the other three unchanged.
  - **The columns:** the original on the left, the changed text on the right — named Original / Changed, the two files'
    names, or the commits ("v1.0 (1f0e3d2)", a hash as it was typed) —, every line with its number and its sign (− on the
    left, + on the right: the colour is not alone), one grid so a row's two lines always stand level and wrap inside their
    column; an empty side hatched; unchanged runs folded as in the line view (three lines beside each change); the names
    stay at the top of the list (sticky); the line above, the patch and its download as in the line view.
  - **The lines of a change paired** (`pair_lines`, our Rust in textkit-diff.wasm — mode 3 of `tk_diff`): of a change's
    removed and added lines, those that correspond stand in one row — of all the pairings that keep the order on both sides
    and pair only lines at least 0.6 alike, the one most alike in all (dynamic programming; likeness 2·M / (|a| + |b|), M
    the characters the two have in common in order — the ratio of Python's difflib —, for two lines longer than 400
    characters together their words and signs: unrelated paragraphs share many letters in order, few words); a line of
    nothing but spaces is paired with none; the lines left between two pairs stand side by side in order, the longer side's
    last ones alone; equal totals: the pairs as early as they can be. So a line put in above a changed one stands alone and
    the changed line stays beside what it became (row by row — GitHub's way — "b" stood beside "NEW"). A change of more than
    100 × 100 lines, or one met after 300 ms of weighing, is paired in order. Each row of two lines marks what differs
    between those two lines (similar's inline refinement on the pair; the line view marks within the whole change).
  - **Previous change / Next change** (buttons; **N / P** in the list when it has the focus — WCAG 2.1.4: single keys only
    in the component —; **Alt+↓ / Alt+↑** anywhere in the tab but a text box, as Meld and WinMerge): from one change (a run of
    rows between two unchanged lines — GNU diff's commands, one for one, wherever the engine removed and added the same
    lines) to the next, **round and round** (Next on the last goes to the first, Previous on the first to the last); the
    current change outlined in the accent colour (aria-current) and brought a third of the way down the list, its top
    under the names, the buttons and the list in the window; a click on a change makes it the current one. The words beside
    them: "2 changes — Next goes to the first.", "Change 2 of 4 — original line 3,001, changed line 3,001", "1 line added:
    changed line 5" (aria-live); identical texts: "No changes to go through." and the buttons off. Above 5,000 drawn rows the
    changes among them.
  - Engine: mode 3 is the same diff as mode 0 (counts, patch, line ends equal), in 1 – 30 ms on ordinary texts (a run of
    100 × 100 alike lines 6 ms, 50 × 50 lines of 2,000 characters 28 ms); the module 0.69 → 0.71 MB. `approx` is now set by
    the comparing alone (it counted the time spent marking changed lines too). Unit `textdiff` 80 (the 160 GNU pairs: the
    columns, GNU diff's commands on the 147 pairs where the engine removed and added the same lines, a patch of a hunk per
    change applied by GNU patch; the pairing held to an exhaustive search on 300 edited texts — code, paragraphs, Windows
    line ends, Hindi and emoji — and the reference pairs; known answers), e2e `diff-side` 55 (the keys, round and round,
    8,000 lines with four changes each brought into view, two files and GitHub naming the columns, a phone, axe-core in both
    themes).

### Fancy Text — as built after the Nov 2026 bug hunt
(`fancy` in `src/tools/text.ts`, the styles `src/lib/fancy.ts`, characters by textkit.wasm `tk_clusters` — §5.1o; unit
`tests/unit/fancy.test.mjs` 81, e2e `tests/e2e/fancy.e2e.mjs` 51; reference `python3 scripts/make-fancy-reference.py`
→ `tests/fixtures/fancy/reference.json`.)
Eighteen styles of the text in the box (several lines; line breaks are kept): Bold, Italic, Bold italic, Script, Bold
script, Fraktur, Double-struck, Sans-serif, Sans bold, Sans italic, Monospace, Circled, Fullwidth, Small caps, Upside
down, Strikethrough, Underline, Squared.
- **The alphabets are tables** — the characters Unicode names for each style (Mathematical Alphanumeric Symbols, with
  the letters that block leaves out taken from Letterlike Symbols: ℎ, ℬ ℰ ℱ ℋ ℐ ℒ ℳ ℛ ℯ ℊ ℴ, ℭ ℌ ℑ ℜ ℨ, ℂ ℍ ℕ ℙ ℚ ℝ ℤ);
  digits where Unicode has them (bold, double-struck, sans, sans bold, monospace, circled ⓪ ① … ⑨, fullwidth). The
  reference of the tests looks every character up **by its name** in the Unicode Character Database. An accented
  Latin letter is opened into letter + accent (`normalize('NFD')`), takes the style and keeps the accent; what has no
  styled form (Hindi, emoji, ß, Greek) stays as it is. Small caps: Unicode's small capital letters (x has none; q is
  ǫ, as the real small capital Q is missing from most fonts).
- **Three styles work character by character** (`BY_CHARACTER`): Strikethrough (U+0336) and Underline (U+0332) put one
  mark after every character a reader sees — not inside an emoji sequence, not after each vowel sign; a line break
  gets none. Upside down: the characters in reverse order (so the last line comes first), each turned over — letters,
  digits (6 ↔ 9, 0 and 8 stay), `. , ! ? ' " & _ ;` and brackets, which change places.
  **Characters are told apart by textkit.wasm** (`tk_clusters`: extended grapheme clusters of Unicode 17.0, the ones
  the Word Counter counts) — fetched with the first text that goes beyond Latin letters with accents, everyday
  punctuation and currency signs (`needsEngine`); such a plain text is cut without the engine (`plainClusters`: a
  letter with the accents behind it, exactly what the engine gives — the unit suite compares them). Nothing is
  fetched as the tab opens. If the download fails, the fifteen table styles are there, the three rows are empty, a
  note says why, and the next change tries again.
- **The tab:** a tap anywhere on a row copies it; every copy button is named after its style ("Copy Fraktur"). A row
  shows the style of the first 2,000 characters of a long text (`shownPart`: cut between two characters; Upside down
  shows the end of the text, as its result begins with it) and the tab says so; Copy styles the whole text. A
  keystroke at the end of 200,000 characters takes a few milliseconds.

### Emoji & Symbols — as built after the Nov 2026 bug hunt
(`emoji` in `src/tools/text.ts`; data and search records `src/lib/emoji.ts` on `src/lib/emoji-data.json`; which emoji
the device can draw `src/lib/emoji-support.ts`; ranking textcore.wasm; unit `tests/unit/emoji.test.mjs` 84, e2e
`tests/e2e/emoji.e2e.mjs` 66.)
- **Data: `src/lib/emoji-data.json`, made by `python3 scripts/make-emoji-data.py`** (committed; run it again after
  an update of the package — the unit suite fails when the file was made from another version than the installed
  one). Emoji: **emojibase-data** (`en/data.json`: Unicode's list with the CLDR names and keywords, the Emoji version
  of each, and every skin-tone variant) + the shortcodes of GitHub and Slack ("thumbsup", "pray") + a few Indian
  words (`EXTRA` in the script: namaste, chai, diwali, bharat, roti …). 1,923 emoji in Unicode's nine groups and
  order (Emoji 18); 332 have five skin tones each (the variants where everyone has the same tone). Symbols: eight
  groups, 237 characters (`SYMBOLS` in the script — Arrows, Math, Greek, Superscripts & subscripts, Currency,
  Punctuation, Check & stars, Misc), each with its name from the Unicode Character Database and the words people
  look for it with (`ALIAS`: tick, sqrt, half, rupee …).
- **Search** (one box for both lists): the records `[name, keywords, group]` are ranked by **textcore.wasm** — the
  engine of the tool search (whole phrase, whole word, beginning, stem, slips of the keyboard) — fetched with the
  first search and indexed once (20 ms; a query takes 2 ms). Results: a card "Emoji — n" and a card "Symbols — n",
  best first, the open list's card on top. A symbol is also found by its group's name and its code point ("20b9").
  An emoji or symbol typed or pasted into the box is found as itself (`byCharacter`; any skin tone) — that is how
  to learn a name. Enter copies the best match. If the engine cannot be fetched the tab says so, the lists stay,
  and the next key tries again.
- **Skin tone:** six hands (the plain one and five tones) beside the list switch; the chosen tone is shown and
  copied wherever an emoji has it ("thumbs up: medium skin tone").
- **Emoji the device cannot draw are left out:** as the tab opens, one new emoji of each Emoji version from 12 on is
  drawn on a canvas (`missingEmojiVersions`: a colour glyph looks the same in black and in white text, a
  missing-glyph box does not; versions that added only sequences are told by the width). The tab says how many are
  left out and "Show them anyway" brings them back. Where no colour emoji can be found at all, nothing is left
  out. (Windows has no flag glyphs: flags show as two letters there and are copied as flags.)
- **The tab:** a cell's title and label are its name (a symbol's: "Indian rupee sign · U+20B9"); a tap copies and the
  line under the box says what was copied; nothing but the tab's own code and data is fetched at open.

### Morse Code — as built after the Nov 2026 bug hunt
(`morse` in `src/tools/text.ts`, alphabet / conversions / timing `src/lib/morse.ts`; unit `tests/unit/morse.test.mjs`
52, e2e `tests/e2e/morse.e2e.mjs` 42; reference `python3 scripts/make-morse-reference.py` — needs `apt install cw`:
unixcw's libcw read through ctypes → `tests/fixtures/morse/reference.json`.)
- **The alphabet** (`MORSE`, 62 characters): A – Z, 0 – 9, `. , ? ' ! / ( ) & : ; = + - _ " $ @` and É È À Ä Ö Ü Ñ Ç —
  as unixcw codes them; "!" is -.-.-- (the code in general use; not in ITU-R M.1677-1).
- **Text → Morse** (`encode`): capitals; letters apart by a space, words by " / ", lines stay lines; an accent
  without a code of its own is left off (ê as E, ß as SS); % as the ITU says (0/0); × as X; typographic apostrophe,
  quotes and dashes as the plain ones; `<SK>` (letters in angle brackets) is a procedural signal — its letters
  without gaps. Characters without a code are left out and **named under the result**.
- **Morse → text** (`decode`): dots and dashes also as · • − – — _; words apart by a slash, a bar, a tab or two and
  more spaces; a line stays a line; `...---...` is <SOS>, and <SK> <BK> <KA> <SN> <HH> and CH are read; a group
  that is no code is shown as U+FFFD and named.
- **Direction:** Auto (Morse when the box holds nothing but dots, dashes and separators), or forced either way.
- **Sound** (`schedule`): one unit = 1.2 s ÷ words a minute (PARIS = 50 units); dot 1, dash 3, 1 between the parts
  of a letter, 3 between letters, 7 between words and lines. One oscillator, its gain rising and falling over 5 ms
  per tone (no clicks); Play becomes Stop; a new text, a new speed or leaving the tab ends the sound; the length is
  said beforehand; speed 5 – 40 wpm, pitch 400 – 1,000 Hz (also while it plays).
- **The tab:** the result is a box whose letter groups never break over two lines; Copy gives plain dots, dashes
  and spaces; a chart of the alphabet under the Play button. Nothing but the tab's own code is fetched.

### Lorem Ipsum — as built after the Nov 2026 bug hunt
(`lorem` in `src/tools/text.ts`, reading the count and the layout `src/lib/lorem.ts`, engine **textkit-lorem.wasm** —
`wasm/textkit/src/lorem.rs` on the `lipsum` crate, §5.1o; wrapper `src/wasm/lorem.ts`; unit `tests/unit/lorem.test.mjs`
95, e2e `tests/e2e/lorem.e2e.mjs` 39; reference `python3 scripts/make-lorem-reference.py` →
`tests/fixtures/lorem/reference.json`.)
- **The text:** the Markov chain of word pairs of the `lipsum` crate over its two texts — the classic passage and
  Cicero's *De finibus*, book I — so every two neighbouring words follow each other in one of them. Our glue: the
  texts are cleaned before the chain learns them (quotation marks, dashes, footnote marks, brackets, Roman
  initials) and learned as circles (the crate's chain jumped into the middle of a sentence at a text's end); a
  sentence ends at . ? or !, or at the first comma, colon or semicolon after 24 words, at 40 at the latest;
  paragraphs of 4 – 8 sentences.
- **Paragraphs / Sentences / Words**, exactly as many as asked: 1 – 200 / 1 – 2,000 / 1 – 20,000 (they start at 3 / 5 /
  50). The count is a text box with the number keys (digit commas and spaces read; ↑ / ↓ step by one); what it
  cannot make is refused in a sentence and the text stays.
- **"Start with Lorem ipsum…"** (on): the classic first sentence word for word — "Lorem ipsum dolor sit amet,
  consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua." — then the chain
  from its last two words; off: the text begins where one of Cicero's sentences begins.
- **One seed per text** (32 bytes from `crypto.getRandomValues`): a new number, the opening switch or the format keep
  it — five paragraphs begin with the three that were there — and **Regenerate** makes a new one.
- **Plain text** (paragraphs apart by a blank line) or **HTML** (each in `<p>`); Copy and the box's copy button give
  what is shown; the line under it: "3 paragraphs · 18 sentences · 316 words · 2,135 characters" (the Word Counter
  tab counts the same). A failed download of the engine is said; the next change or Regenerate tries again.

### Spell Checker — BUILT (potentials #10; owner, 26 Nov 2026; built 28 Nov 2026 — group 3 of the suggested order)
(`spell` in `src/tools/spell.ts`, the text's words and changes `src/lib/spelltext.ts` (no DOM), engine `wasm/hunspell` → **hunspell.wasm**
(our build of Hunspell 1.7.6 with our order of suggestions, `wasm/hunspell/rank.hxx`; 0.66 MB) in `src/workers/spell.worker.ts`; unit
`tests/unit/spell.test.mjs` 51, e2e `tests/e2e/spell.e2e.mjs` 65; reference `tests/fixtures/spell/reference.json` from `python3
scripts/make-spell-reference.py` — the native build of the same source that `wasm/hunspell/build.sh` leaves at `$WORK/native/hsref`.) The
owner's words (potentials #10): "the app should be able to take text from the clipboard, and upload text files. The spell checking
operation should involve the usual cycling through of all ill spelt words with suggestions to fix. A download and copy button should also
be there for the end result".
- **In:** a text box (at most 1,000,000 characters); **Paste** (the clipboard's text, at the caret or over the selection; where the browser
  will not let the page read it, Ctrl+V is said), **Open a text file** (.txt, .md, .csv, .srt … — decoded as the other text tabs do) or a
  file dropped on the box.
- **The marks:** each misspelt word underlined in the box itself — a copy of the text under the transparent text area, with its font,
  padding, wrapping and scroll (`.sp-back`); the current one shaded; a click on a marked word makes it the current one; typing moves the
  marks and the current word with the text (`moved`, `diffSpan`). Checked when the typing pauses (250 ms; 600 ms above 200,000
  characters), each different word once.
- **Left alone** (`tokens`): web and e-mail addresses and file names, whole; words with digits (2nd, B2B), in CAPITALS (NASA, GST), and
  capitalised words in mid-sentence (names: Ramesh, Infosys — a full stop after a title or an initial ends no sentence: Dr. Rao, A. P. J.
  Abdul Kalam) — each a switch under "What is left alone"; a capitalised word at a sentence's start is checked.
- **The walk** (Word's spelling pane): "n of N", the word in its sentence (`around`), the suggestions — eight, then "n more" —, the first
  in "Change to"; **Change** (with "Change to" still empty, the first suggestion once it has come), **Change all (n)**, **Ignore** (here),
  **Ignore all**, **Add to dictionary** (kept while the page is open — nothing stored), a word typed in "Change to" and Enter (it takes the
  capitals of the word it replaces: Recieve → Receive), **Previous / Next** round and round, **Undo** (30 steps: changes, ignoring,
  adding, Paste, Open, Clear). Wide screens: the pane beside the text, kept in view; phones: Ignore, Change and Next in the fixed bar.
- **Languages:** English (United States) — SCOWL's en_US; English (United Kingdom) — SCOWL's en_GB with -ise; **English (India)** — the
  British dictionary (Indian English spells as British English does) with our list of 412 words added by Hunspell's `add_dic`
  (`public/data/spell/en-IN.dic`, `python3 scripts/make-spell-india.py`: lakh, crore, paise; the languages, states and cities — India's of
  the World Clock's list —; festivals, food, dress, words of public life and of every day: prepone, Aadhaar, challan, godown …). The first
  one by the browser's language (en-IN → India; en-GB, AU, NZ, IE, ZA → British; else American); kept while the page is open.
- **The order of the suggestions** (`rank.hxx`, compiled into the module and into the native reference): Hunspell's candidates, each
  scored by how common the word is — wordfreq's Zipf frequency, the Photo Dictionary's `public/data/dict/freq.txt`, fetched with the
  first suggestion (1.3 MB gzipped; until it is there, Hunspell's own order) — less 3 × how far it is from what was typed (a weighted edit
  distance on lower case: a letter for another 1, the same letter with another accent 0.3, a vowel for a vowel 0.75, a key beside it 0.8;
  a letter in or out 1, a doubled one 0.5, a vowel 0.8, a space, hyphen or apostrophe 0.4; two swapped 0.9), less 0.1 × Hunspell's
  rank, less 1 for two words (as common as their parts together by chance: Zipf₁ + Zipf₂ − 9), less 0.5 for a capital the typed word
  lacks, plus 2 where the dictionary's own table of misspellings (its REP lines: alot → a lot) makes it of the typed word. **Measured**
  on codespell 2.4.1's list of common misspellings (fitted on its even-numbered half, tested on the odd-numbered one), the right word
  first: 86.3 → 89.6 %; capitalised, as at a sentence's start, 81.9 → 89.5 % (Hunspell lists a capitalised word's own candidates before
  its lower-case form's: "Teh" had "The" ninth); words written together 77.8 → 90.3 %; 131 classic misspellings of people (not fitted
  on) 80.2 → 89.3 %, capitalised 69.5 → 90.8 % — en-GB alike. Ranking by frequency alone was worse than Hunspell's order (84 %).
- **Out:** **Copy** and **Download** — under the file's own name (.txt, .md, .csv, .srt …), else spell-checked.txt.
- **Lazy:** nothing at open; the module and the language's dictionary with the first text (each dictionary 0.55 MB, 0.19 MB gzipped;
  India's list 4 KB), the frequencies with the first suggestion; the worker ends when the tab is left.
- **Measured** (the unit suite): the module's suggestions are native Hunspell 1.7.6's, built from the same source (32-bit x86, as wasm32 —
  Hunspell's word hash is a `long`, and on a 64-bit machine equally scored suggestions come out in another order), for 1,300 misspellings
  in both dictionaries, word for word; the order is the native build's and the script's own Python reading of the rules, list for list.

### PDF / EPUB Creator (PC) — BUILT (potentials #72; owner, 21 Nov 2026; built 5 Dec 2026 — the first of group 5 of the suggested order)
(`creator` in `src/tools/creator.ts` + `.css`, the document's walker `src/lib/richtext.ts` (no DOM: a tree of tags, attributes and children — the browser's
DOM in the tab, parse5's in the unit suite), the PDF and the EPUB `src/lib/docmake.ts`, Literata's ligatures `src/lib/fontfix.ts`; unit
`tests/unit/creator.test.mjs` 55, e2e `tests/e2e/creator.e2e.mjs` 80 (+ the camera sweep's entry); fixtures `tests/fixtures/creator/` — what Word 365, Google
Docs and a web page put on the clipboard, written by hand in their shapes, and LibreOffice's HTML of a document made by python-docx (`python3
scripts/make-creator-fixtures.py`).) The owner's words (potentials #72): "kind of like a rich text editor where the user can either type, copy, paste, and
even embed another PDF and copy paste pictures, insert pictures, and finally there should be an option to convert to either PDF or EPUB. Use all the
existing functionality that is already there" — PC only.
- **The editor:** the browser's own editing (contentEditable; its undo and redo); **paragraphs are `<div>`s** — Chrome puts a list made of a paragraph
  inside it, and `<p><ul>` is no HTML (a draft opened again broke apart), `<div><ul>` is; the walker reads a div as a paragraph. **The toolbar**
  (WAI-ARIA's toolbar: the style list and one stop for Tab among the buttons, the arrow keys, Home / End): the paragraph's style (Paragraph, Heading 1 –
  4, Quote, Code block), bold, italic, underline, strike-through, superscript, subscript, code, bulleted and numbered lists, indent less / more (Tab and
  Shift+Tab in a list), align left / centre / right / justify, link (Ctrl+K: a site made https://, an e-mail address mailto:, a phone number tel:; what is
  none of them said), remove link, table, a line across, page break, insert picture, insert a PDF, clear formatting, undo, redo — a button pressed where
  the caret's text has its mark; Ctrl+B / I / U as the browser has them. A toolbar action acts on the live selection while the document has the focus
  (a selectionchange may arrive after keys typed fast — Tab indented the item before), on the last one when the style list or a panel took the focus.
  **Blocks at the document's top level** (an embedded PDF, a page break, a table): in place of a blank line, else after the block the caret is in — a
  paragraph split at the caret first —, never inside a list, a heading or a table (Chrome moves a caret put between two blocks into the end of the first:
  a list's last item). **A table's bar** while the caret is in a cell (rows above / below, columns left / right, the header row on / off, delete row,
  column, table); Tab and Shift+Tab move from cell to cell, Tab in the last adds a row. **A picture's bar** on a click: its width (25 %, 33 %, half,
  75 %, full, its own size), its description (alt), Remove (or Delete). The line under it: the words (an embedded PDF's face not counted), the pictures,
  the PDFs and their pages, the page breaks, "not saved yet" / "saved". Scrolled into view, a panel or a control stops below the sticky toolbar too.
- **Pasted and dropped** (`cleanPaste`): HTML from **Word** (its title a heading; numbered headings with their numbers; `mso-list` paragraphs made real
  lists — nested by level, numbered or bulleted by the marker, a list going on at its number —; quotes), **Google Docs** (marks from the spans' styles;
  its `<b style="font-weight:normal">` wrapper no bold), **LibreOffice** and web pages: headings (5 and 6 as 4), paragraphs, bold, italic, underline
  (not again on a link), strike-through, superscript, subscript, code, links (http, https, mailto, tel only), lists, quotes, code blocks, tables
  (colspan, rowspan; a caption a bold line), alignment — scripts, styles, forms, classes, fonts, colours, sizes and Office's namespaces left out.
  **Pictures in it as data** become the document's pictures; pictures on a website (the page fetches nothing from other sites) or on the computer (Word
  copies them as files a page cannot read) are counted and said, with what to do. A picture alone on the clipboard (a screenshot) or dropped: a picture;
  plain text: paragraphs; a file dropped: a picture, a PDF (its panel), .html / .md / .txt put in where it was dropped.
- **Pictures** (Insert picture — chosen, dropped, or the webcam: it stays open, every Snap a picture): JPEG, PNG and GIF kept byte for byte where they
  are upright and at most 3,200 px long; a JPEG turned by its EXIF, a larger picture, HEIC, WebP, AVIF … decoded by the app's loader, made at most
  3,200 px (Squoosh's resize) and saved again — a JPEG (MozJPEG 88), a PNG where it is see-through (OxiPNG).
- **Another PDF** (Insert a PDF; its password asked for, and the copy kept without it — in the page's memory only): its pages small (MuPDF, as they come
  into view), chosen by a click or typed ("3, 1", "2-5" — in the order typed), **as its own pages** (in the PDF the pages themselves: grafted, their text
  still text, their comments and form fields made part of them, under a bookmark of their own — "federal-register-3p.pdf (2 pages)") or **as pictures
  in the text** (drawn at 200 dpi of the text's width, a JPEG each); in an EPUB pictures either way. In the document a block of its own: its name, its
  pages, how it goes in, its first six pages small, Change pages, Remove.
- **Save as PDF** (`makePdf`): laid out by MuPDF's HTML engine (an in-memory EPUB, as the GST Invoice's PDFs) in **Literata** (Serif) or **Noto Sans**
  (Sans), 10 – 14 pt, A4 or US Letter, margins narrow (1.27 cm), normal (2.54) or wide (3.81); a page break starts a page; pictures at their width
  (their own size at 96 px an inch, at most the text's width and 92 % of its height); an embedded PDF's pages grafted in where it stands; **links** made
  again on the drawn pages (MuPDF's writer drops them; mailto: and tel: come back as "OEBPS/…" paths — mended); **bookmarks** from the headings,
  nested by level, an embedded PDF under the heading before it with its own bookmarks inside; page numbers — none, "3" or "Page 3 of 12" — on the text's
  pages only (an embedded PDF's pages counted, not numbered); title, author, language, "SuperUtils PDF / EPUB Creator" as its creator, the bookmarks shown
  on opening; fonts subset. **Literata's ligatures off** (`withoutLigatures`: its GSUB feature `liga` renamed — MuPDF's PDF writer gives the Th, ff, ffi,
  ffl and ft glyphs no Unicode: "the office" read "the o□ce" to a search and a copy); MuPDF's EPUB page margin (2 em) set to 0.
- **Save as EPUB** (`makeEpub`): EPUB 3 with an NCX — a chapter at each first-level heading and at each page break, the contents from Heading 1 and 2,
  the pictures, an embedded PDF's pages as pictures (1,400 px wide), a cover with the title and the author (a switch), the language; epubcheck finds
  nothing. **Read it here** opens it in the EPUB Reader.
- **Drafts:** **Save draft** (Ctrl+S) — one .html (it opens in a browser too) with the pictures as data, the PDFs in Base64 (protected ones without their
  password), the settings and the title; **Open…** — a draft of this tab, any web page (cleaned), Markdown (cmark-gfm, the Markdown Editor's) or text, in
  place of the document; **New**. With changes not saved, Open… and New ask first, and the page asks before it is closed (after the tab is left too: the
  document is still in memory). The document, its pictures and PDFs, the title and the settings are kept while the page is open; nothing is stored or sent.
- **Lazy:** at open the tab's code (33 KB, 5 KB of styles) and the walker (11 KB); MuPDF, the fonts and docmake (17 KB) with the first PDF or EPUB (MuPDF
  with an embedded PDF); the codec worker with a picture to remake; cmark-gfm with a Markdown file.
- **Measured** (unit — the walker on parse5's trees, the PDF and the EPUB from Node's MuPDF; e2e — the tab in Chromium): Word's, Google Docs', LibreOffice's
  and a web page's clipboard HTML cleaned to exactly what is expected; the PDF read back by MuPDF, poppler (pdffonts: Literata Regular, Bold, Italic and
  Bold Italic embedded and subset; pdftotext: the text in order, no U+FFFD) and pypdf (the outline, the metadata, /UseOutlines, the language); the grafted
  pages' text exactly their source's, in the order chosen; the links; page numbers on the text's pages only; the EPUBs through epubcheck; a draft saved, a
  new document, the draft opened again — the same EPUB comes of it, chapter for chapter.

### Printable Paper — BUILT (potentials #97; owner, 21 Nov 2026; built 5 Dec 2026 — the second of group 5 of the suggested order)
(`paper` in `src/tools/paper.ts` + `.css`, the pages `src/lib/paper.ts` (no DOM), the tracing letters `src/lib/strokefonts.json` (`node
scripts/make-stroke-fonts.mjs`), Noto Sans's widths `src/lib/notowidths.json` (`python3 scripts/make-noto-widths.py`); unit `tests/unit/paper.test.mjs` 60,
e2e `tests/e2e/paper.e2e.mjs` 83; the PDFs read by pdfplumber — `tests/lib/paper_check.py`, `pip install pdfplumber`.) The owner's words (potentials #97):
"graph (1 / 2 / 5 mm), dotted, isometric, hexagonal, music staff, calligraphy and handwriting guides, kids' letter-tracing sheets (A – Z, 0 – 9, cursive),
planner pages (day, week, month, to-do) → a PDF at the exact size (A4, A5, Letter) with margins for a binder".
- **The pages** (`build`): a list in millimetres from the page's top left — layers of lines, polylines, dots, rectangles and circles that share a colour,
  a width and a dash, and words — which the preview draws on a canvas and `paperPdf` writes as a PDF page's content with MuPDF: the same coordinates.
  - **Graph:** squares of 1, 2, 2.5, 5, 10 mm, ¼, ⅕, ⅛ inch or any (0.5 – 50 mm), whole squares centred in the area; heavier lines every 2 – 10
    squares (on 1 mm paper every 10, and one halfway — engineering paper's 5 mm).
  - **Dot grid:** 2.5 – 10 mm, ¼ and ⅕ inch; dots of 0.3, 0.5 or 0.8 mm (lines of no length with round ends).
  - **Lined:** wide (8.7 mm), college (7.1), narrow (6.35) ruled, 6, 8, 10 mm; plain, a margin line, Cornell notes (a cue column of 57 mm, a summary of 50.8).
  - **Isometric:** triangles of 5, 10 mm, ¼ or ½ inch — lines at 30°, 90° and 150° (upright: isometric drawing) or at 0°, 60° and 120° (across: a
    triangle grid), or dots at their corners.
  - **Hexagons:** sides of 3 – 10 mm, ¼ or ½ inch, flat or pointed top, each side drawn once.
  - **Music:** five-line staves, grand staves (treble and bass joined), a staff with guitar tablature, six- or four-line tablature; staves 6 – 10 mm
    high; none or 2 – 4 bars a line.
  - **Handwriting:** three lines (a dashed middle), four lines, or **the Indian four-line copybook** (red and blue, the sets 2.5 letter heights apart,
    as school notebooks have them); letters 6 – 20 mm high.
  - **Calligraphy:** broad-edged hands in nib widths — Italic 4 : 5 : 4 (capitals 7, leaning 7° from upright), Foundational 3 : 4 : 3, Gothic
    (Textura) 2 : 5 : 2, Uncial, Roman capitals —, a ladder of nib-width squares at each line's start to check the pen against; pointed-pen hands in
    parts of the x-height — Copperplate 3 : 2 : 3 leaning 35° (55° from the line), Spencerian 3 : 1 : 3 leaning 38°, brush lettering; slant lines, the
    capital line dashed.
  - **Letter tracing:** capitals A – Z, small letters, both (Aa – Zz), numbers 0 – 9, or words of one's own (a line each); print or cursive — the
    **Hershey fonts' single strokes** (Hershey Sans 1-stroke and Hershey Script 1-stroke of hersheytext 2.0.0; curves flattened to 8 segments; their
    acknowledgement said under the options); each row a model in dark ink, then copies to trace — dots, dashes or light grey —, room to write without
    help if asked; letters 10 – 30 mm high, 1 – 3 rows each; a word too long for a row set smaller, letters without a shape (another script) left out —
    both said; no words typed yet: said, and nothing to save.
  - **Planner:** a day (its weekday and date, a schedule hour by hour from … to …, 12- or 24-hour, top priorities, to-do, notes), a week (its days, the
    ISO week number when weeks start on Monday), a month (a calendar, Monday or Sunday first), a to-do list — from a date, a page each: up to 366 days,
    106 weeks, 60 months or 100 lists.
- **The page:** A4, A5, A3, B5, US Letter, US Legal, Half Letter, upright or across; margins 0 – 20 mm; a binding margin 10 – 25 mm wider on the left,
  or two-sided (the left of odd pages, the right of even ones); light marks where a punch's holes go — ISO 838's two holes 80 mm apart and 12 mm from
  the edge, four holes, the US three holes 4¼ in apart; the lines' colour (six and any) and weight (0.1 – 0.4 mm); 1 – 200 pages; at the top a name and
  date, or a title line; page numbers (from two pages); **a 100 mm line at the foot to check the printer's scale**.
- **The PDF** (`paperPdf`): the paper's exact size in points; pages drawn alike share one content stream (200 pages of graph paper stay small); words in
  Noto Sans (WinAnsi, subset), placed by its own widths (`notowidths.json` — MuPDF's /Widths are the same); `PrintScaling /None` asks a reader to print it
  at 100 %; a title and the creator. Named after what it is: `graph-paper-quarter-inch-squares-us-letter.pdf`.
- **The tab:** the kinds as a radio group of tiles (the arrow keys, Home, End); each kind's options; the page's options; **the preview** — the page on a
  canvas, whole (beside the options on a wide screen, as tall as the window leaves room for) or close up at 4 px a mm, page by page; **Save PDF** (phones:
  the bar at the foot) and the reminder to print at 100 % ("Actual size", not "Fit to page"). A phone shows the preview under the kinds. US Letter at first
  for an American browser (en-US, en-CA, en-PH, es-MX, es-US), else A4. Kept while the page is open; nothing stored or sent. **Lazy:** at open the tab's
  code (43 KB, 2 KB of styles); Noto Sans with the first page that has words (the preview's FontFace; its bytes for the PDF with the first Save), MuPDF
  with the first Save, the tracing letters (62 KB) with the first tracing sheet.
- **Measured:** unit — every paper size in points to 0.001; the lines where they must be, read back by **pdfplumber** (a 5-mm grid's lines 5 mm apart
  and centred, heavier ones every 10; isometric lines at 30°, 90° and 150° crossing every 5 mm, its dots each 5 mm from six neighbours; hexagons' sides
  and angles, no side twice; staves of five lines; the copybook's colours and spacing; the hands' heights in nib widths, their slant and ladder; the
  punch marks, the check line); the planners' months and weeks as **Python's calendar** and datetime give them (ISO weeks across a year's end); every
  glyph's strokes as hersheytext's own SVG font draws them; the model letters read back as A – Z by **Tesseract**; the words' widths as MuPDF measures
  them; Noto Sans embedded and subset (poppler's pdffonts). e2e — **the preview is the PDF**: every kind's preview against MuPDF's drawing of its
  saved page at the preview's scale (4 px a mm), in squares of 2 mm (black lines of 0.4 mm, with words): on average 0.2 – 1.4 of 255 apart, no square
  more than 12 — a drawing moved by 1 mm differs by 12 – 33 on average; the options in the files (US Letter and A5 across in points, three pages,
  page 2's binding margin on the right and its number, odd pages sharing one drawing, PrintScaling /None); the planners' months, ISO week 53 of 2026
  and a day's hours in the files' text; the tracing letters fetched only when tracing is chosen; a word set smaller, letters without a shape and words
  not typed yet said; the kinds' keys; US Letter for en-US, A4 for en-GB; the choices kept after leaving the tab, nothing kept in memory; the phone
  (one column, the preview under the kinds, Save PDF at the foot, every control 44 px); axe-core in both themes.

### Label & Sticker Sheets — BUILT (potentials #18, round 2; built 5 Dec 2026 — the third of group 5 of the suggested order)
(`labels` in `src/tools/labels.ts` + `.css`, the sheets and the labels `src/lib/labels.ts` (no DOM), the sheets' sizes `src/lib/labelsheets.json` (`python3
scripts/make-label-sheets.py`), the pages drawn and written `src/lib/vecpage.ts` (moved out of Printable Paper, shared since) with Noto Sans by
`src/lib/notofont.ts`; unit `tests/unit/labels.test.mjs` 131, e2e `tests/e2e/labels.e2e.mjs` 54; the codes read back label by label by `tests/lib/labelcodes.mjs`.)
The owner's row (potentials #18): "QR codes, barcodes or addresses laid out on standard A4 label sheets (e.g. 24 / 48 / 65 per page) → PDF to print".
- **The sheets** (31, `labelsheets.json` — one a line): **A4** — Avery's L7160 (21 of 63.5 × 38.1 mm), L7159 (24), L7161 (18), L7162 (16), L7163 (14),
  L7164 (12), L7173 (10), L7165 (8), L7166 (6), L7169 (4), L7168 (2), L7167 (1), L7651 (65 of 38.1 × 21.2), L7636 (48), L7654 (40), L7656 (84), L7780 (24
  round, 40 mm), L7120's size (35 squares of 35 mm); **US Letter** — Avery's 5160 (30 of 1 × 2⅝ in), 5161 (20), 5162 (14), 5163 (10), 5164 (6), 5168 (4),
  5165 (1), 5167 (80), 5195 (60), 22806 (12 squares of 2 in), 22807 (12 round, 2 in), 22805's size (24 squares of 1½ in), 5294's size (12 round, 2½ in) —
  each with the codes of the same layout (J8160, Label Planet's LP21/63; 8160, 5260, 18160 …), its use and its corners (rounded, square, round). **The
  numbers** are the makers' published templates: Label Planet's template pages for the A4 sheets (the corners' radii OnlineLabels'), Avery's Presta
  templates for the Letter ones (the pitch from the page and the margins, equal gaps); three sheets whose own template was not to be had are laid out as
  OnlineLabels' sheet of the same size and count, and say so ("print a test page first"). The script checks every label inside the page and the margins
  equal on both sides (to 0.15 mm). The sheet chosen first: Avery 5160 on US Letter for an American browser, L7160 on A4 for the others. **A sheet of
  one's own:** labels across and down, width and height, top and left margins, the distances edge to edge, the shape — in mm or inches (the paper's
  unit at first); what cannot be (a label narrower than 5 mm, labels that overlap, a sheet larger than the page, more than 300 labels) said in words, and
  nothing saved.
- **What goes on the labels:** **a list** (a block of lines a label, blank lines between them — or a line a label, a row pasted from a spreadsheet a cell
  a line: tabs), **one label, repeated** (1 – 200 sheets from the first label to print), **numbered** (before and after the number, the first number,
  how many — at most 5,000 —, counting by, digits with zeros in front, lines above the number on every label: ASSET-0001 …), or **a spreadsheet** (.xlsx,
  .xls, .ods, .csv … read by sheet.wasm through the CSV / Excel tab's reader; its sheets; "the first row holds the columns' names", guessed; "On each
  label" a template — `{Name}`, `{City} {PIN}` on one line, columns by name without regard to case or by letter, a button a column to put it at the caret;
  a line whose columns are all empty left out, a column that is not there said and printed as typed).
- **A code:** QR code, Data Matrix, Code 128, EAN-13, UPC-A, EAN-8, Code 39, ITF — **zint's** (zxing-wasm, the QR Generator's engine), fetched with the
  first code, each code made once. What it holds: the label's text (a barcode's on one line), its first or last line (that line printed too, or not), a
  text of its own (one label, repeated — a web address), the number (numbered), a template of columns (a spreadsheet: `{SKU}`,
  `https://example.com/item/{ID}`). A barcode's digits checked as the Barcode tab checks them (`checkBarcode`: an EAN's check digit …), a code that
  cannot be made said with the labels it is missing from. **Drawn as vectors:** zint's SVG read back as its rectangles (`codeFromSvg` — the unit suite
  holds them to zint's own module matrix) and written as filled rectangles in the PDF, sharp at any printer's resolution; a barcode's digits under it in
  Noto Sans. **Where it goes:** beside the text (a 2-D code a square of the label's height, at most 45 % of its width; a barcode at most 55 %), above the
  text (the text under it centred) or alone. Said when the codes come out small: a barcode's narrowest bar under 0.25 mm, a 2-D code's squares under
  0.3 mm.
- **The text:** Noto Sans, left or centred, the largest size (6 – 48 pt, 12 at first), the space inside each label (1 – 5 mm), the first line in bold;
  fitted label by label (`fitText`): its lines kept whole down to 70 % of the largest size (an address keeps its shape), then wrapped at the largest
  size that fits, down to 5 pt, where what does not fit is cut with "…" and the labels are named. ₹ is written "Rs." (the PDF's simple font has no rupee
  sign — said); characters of another script print as "?" (said).
- **Printing:** **start at label n** (a sheet with labels already used: 1 the top left — or a click on a label of the preview), **copies of each label**,
  **outlines** of the labels (for a test print on plain paper: grey dashes), and "The printer prints a little off?" — everything moved right or down by
  −10 … 10 mm. The PDF: the paper's exact size, Noto Sans embedded and subset, pages drawn alike one content stream, `PrintScaling /None`; named after the
  sheet (`labels-avery-5160.pdf`, `labels-own-sheet.pdf`); "Print it at 100 % (“Actual size”), not “Fit to page”" said, and a test page on plain paper.
- **The preview** is the PDF: the same page of vectors drawn on a canvas (`paintPage`), whole or close up, page by page, with where the labels are (shaded
  where used; the preview only); "21 labels on 1 page · A4 · Avery L7160". Wide screens: the options beside the preview; phones: the preview after the
  options and Save PDF in the bar at the foot.
- **Kept while the page is open:** the sheet, a sheet of one's own, what goes on the labels (a spreadsheet's rows too), the options; nothing stored or sent.
  **Lazy:** at open the tab's code (38 KB with its sheets, 2 KB of styles) and Noto Sans (the sample labels' words); zint with the first code, sheet.wasm
  with the first spreadsheet, MuPDF with the first Save.
- **Measured:** every sheet's labels inside its page, each sheet's count its name's; the words of every label inside its label on all 31 sheets (MuPDF's
  text of the saved PDF, and **pdfplumber** for the outlines and words of four sheets); zint's rectangles its module matrix for eight kinds; a sheet of 21
  asset tags' QR codes read back by **zbar** label by label (all 21; on the whole page zbar misses some — zxing-cpp reads all 21 there) and each kind of
  code read back (Data Matrix by zxing-cpp); 600 random texts fitted inside their boxes; in the browser the preview against MuPDF's drawing of the saved
  page (mean 0.12 of 255 in 2-mm cells; a drawing moved by 1 mm is found), a spreadsheet's rows (a CSV's three rows, a Code 128 of `{SKU}` above the text
  read back by zbar), the start label clicked on the preview, the phone.

### Family Emergency Card — BUILT (potentials #90; owner, 21 Nov 2026; built 5 Dec 2026 — the fourth of group 5 of the suggested order)
(`emergency` in `src/tools/emergency.ts` + `.css`, the details, the QR text, the cards, stickers and lock screen `src/lib/ice.ts` (no DOM) on the label tab's
sheets and the page writer `src/lib/vecpage.ts`; unit `tests/unit/emergency.test.mjs` 68, e2e `tests/e2e/emergency.e2e.mjs` 71; the codes read back label by
label by `tests/lib/labelcodes.mjs`.) The owner's row (potentials #90): "a wallet card (85.6 × 54 mm) and a bag sticker with blood group, allergies,
medicines and emergency numbers, as text and a QR any phone reads offline → printable PDF; 'Save details / Load details' as a file of your own, like the
GST Invoice".
- **The details** (a person each, up to 12 — "Add a person" copies the contacts, the doctor, the insurance and the address of the one shown): name, date of
  birth, blood group (A+ … O−, and the Bombay blood group, said in words: only Bombay blood can be given), weight (a child's medicine goes by it), allergies
  and reactions, medical conditions, medicines, medical notes (a line or a semicolon between items), organ donor (not said / yes / no), languages, up to
  three emergency contacts (name, relationship, phone), the doctor and their phone, the insurer, the policy and its helpline, the address.
- **What the QR code holds** (`qrText`): every detail as plain text, a line each — "IN CASE OF EMERGENCY", "Name: …", "Born: 12 March 1988", "Blood group:
  B+ (B positive)", the allergies, conditions, medicines and notes on a line each, "Emergency contacts:" with "- Rahul Iyer (husband): +91 98450 12345",
  the doctor, the insurance, the address (the wallet card only), "Updated: 5 December 2026". Any phone's camera shows it as it is, without the internet or
  an app. **In UTF-8** (`utf8Opts`: ECI 26 for text beyond ASCII — zint otherwise picks Windows-1252 or ISO-8859-1 without saying so, and readers took an
  em dash for U+0097; the Label & Sticker Sheets tab had the same fault and is mended with it); error correction M; zint (zxing-wasm), drawn as vectors.
- **The wallet card** (`walletPages`): the front and the back side by side, each the size of a bank card (ISO/IEC 7810 ID-1, 85.6 × 54 mm, corners of
  3.18 mm), four pairs a page (A4 or US Letter), an outline to cut along and a dashed fold between the halves — cut out, folded, glued back to back,
  laminated or kept in a card sleeve. **The front:** a red band "IN CASE OF EMERGENCY · ICE", the name, born and weight, the blood group in a red badge,
  allergies (in red), conditions and medicines, and at the foot "CALL" the first contact with their number large. **The back:** the band, every contact,
  the doctor, the insurance, the notes, organ donor, languages, the address, "Updated …", and the QR code (up to 32 mm) "Scan for all the details (no
  internet needed)". Fields fitted label by label (`fitFields`: the labels in small capitals, the values wrapped — a phone number never broken, a masked
  one neither —, the largest size that fits down to the smallest, cut with "…" only there and said: the QR code holds it all). Copies 1 – 20 each.
- **Stickers** (`stickerPages`): on the label tab's sheets large enough (rectangles 60 – 110 × 33 – 100 mm: Avery L7173, 5163 …), from any label (typed, or
  a click on the preview), any number of each person: the band, the name, blood group, allergies, conditions, the contacts, and a QR code where the label
  holds one of 17 mm — **never the address**; **"The name on the stickers"** off (a child's school bag: strangers read it) leaves the name out of the QR code
  too; outlines for a test print.
- **The lock screen's picture** (`lockPage`): the phone's exact pixels — this phone's own on a phone (its screen × the device pixel ratio), or Android
  1080 × 2400 and 1440 × 3200, iPhone 12 – 16 Pro Max, SE — a dark ground, the details on a white panel between the clock and the shortcuts, the QR code
  at its foot (no address); PNG; how to set it as the lock screen on an iPhone and on Android, and that the phone's own medical ID is worth filling in too.
- **The example:** an example card at open (Ananya Iyer's made-up details, "+91 98XXX XXXXX"), "Example" over the preview, Save off — and **its QR code a
  dashed square "QR code"** (`SAMPLE`): no code is made of made-up details (one that scans would mislead), and zint is not fetched until there are
  details.
- **Save details / Load details** (`detailsFile`, `readDetails`): a JSON file of one's own (`emergency-card-details.json`: SuperUtils, the kind, a format
  number, when, the people) — nothing is kept in the browser; reading one checks every value (a blood group not on the list, a date that is none, more
  than three contacts, fields beyond 2,000 characters — left out and said), refuses in words a file that is not JSON, holds another tab's details, no one
  or a newer format. Remove a person — "Bring back" puts them back where they were.
- **The tab:** the family on the left (the people as chips, the form of the one chosen), what to make and the preview on the right (on phones one under
  another); the preview **is the PDF** — the same vectors on a canvas (`paintPage`), the wallet cards' part of the page ("The cards") or close up, page by
  page; stickers' sheet with where the labels are; the lock screen as the picture. **Save PDF** (`emergency-card-ananya-iyer.pdf`,
  `emergency-cards.pdf`, `emergency-stickers-avery-5163.pdf`: MuPDF, Noto Sans subset, PrintScaling /None, "print at 100 %" said) and **Save picture**
  (`emergency-lock-screen-kavya-iyer-1080x2400.png`); phones: the bar at the foot. Kept while the page is open; nothing stored or sent. **Lazy:** at open
  the tab's code (37 KB, 2 KB of styles) and Noto Sans (the example's words); zint with the first details, MuPDF with the first Save.
- **Measured:** unit — the QR text's known answers; on A4 and US Letter every word inside its card's front or back, the fold and the outline where they
  must be; every back's code read back by **zbar** exactly (Devanagari and an em dash too); stickers on every sheet the tab offers — each word and code
  inside its label, no address, zbar label by label, the code without the name; lock screens of 1080 × 2400 and 750 × 1334 — the code read back from the
  picture; 500 random sets of fields fitted inside their boxes; the details file round trip and its refusals. e2e — the preview against MuPDF's drawing of
  the saved page (mean 0.49 of 255 in 2-mm cells; a drawing moved by 1 mm is found), every detail typed read back from the back's code, two people with
  three copies on two pages, "For", stickers from labels 3 and 5 (typed, clicked), the name off on the sticker and in its code, the lock screen's PNG at
  the phone's pixels with its code, Save details and Load details in another page, a person removed and brought back, nothing stored, WCAG 2.2 A / AA in
  both themes, the phone (this phone's 1170 × 2532).

### PDF Library Search — BUILT (potentials #91; owner, 21 Nov 2026; built 5 Dec 2026 — the last of group 5 of the suggested order)
(`library` in `src/tools/library.ts` + `.css`, its worker `src/workers/library.worker.ts`, the search's words and marks `src/lib/library.ts` (no DOM), the files
and the index `src/lib/libindex.ts`, the folders `src/lib/folderwalk.ts` (shared with the Screenshot Finder); unit `tests/unit/library.test.mjs` 102, e2e
`tests/e2e/library.e2e.mjs` 82; fixtures `tests/fixtures/library/` — a PDF with words broken by hand at known places and page labels i, ii, 1, 2, one locked
with a password, a scan, a damaged file, a PowerPoint and a Word file, `truth.json` (the page of every test word) — made by `python3
scripts/make-library-fixtures.py`, beside the repository's e-books, sheets and the Federal Register's pages.) The owner's words (potentials #91): "choose or
drop a folder of PDFs and EPUBs … → every word of every file searchable, each hit with its page and a small preview, a click opens that page; the index
lives in memory and goes with the tab".
- **What it reads** (MuPDF, in the worker): **PDFs** (a password asked for — the copy is read with it; page labels), **e-books** — EPUB, MOBI, FictionBook,
  text, web pages — laid out on pages of 520 × 720 px at 16 px (the EPUB Reader's look), **Word, Excel and PowerPoint files** (.docx, .xlsx, .pptx — MuPDF
  lays them out; their title and author from docProps/core.xml). Refused in words: the old Office formats (.doc, .xls, .ppt) and Office files locked with a
  password (both OLE files: MuPDF reads neither), books with DRM, comics (no text), files larger than 1.5 GB, damaged files. A scan (a page with fewer
  than 20 characters) is read and counted: the tab points to Make PDF Searchable.
- **Files in:** chosen (any number; a phone's picker takes many at once), dropped, **a folder** on a PC — "Choose a folder" (File System Access; where a
  browser has none, the webkitdirectory picker) or a folder dropped on the tab — with the folders inside it; hidden files and other kinds left out and
  counted; at most 20,000 files; the same file twice taken once. The picker shrinks to one line ("Add more …") once there are files.
- **Reading** (one file after another, about 40 ms of it a step — searches, snippets and pages are answered between two steps): each page's text into
  **SQLite's FTS5** (`porter unicode61 remove_diacritics 2`: words in any form — ledger finds ledgers —, accents ignored; a second table holds the files'
  names, titles and authors). **Words broken at a line's end are made whole** (our TypeScript, `pageIndexText`): MuPDF's own joining also joined names
  ("Ortiz-" / "León") and compounds — so a soft hyphen always joins, a capital after the break keeps the hyphen, a compound the document writes with its
  hyphen inside a line keeps it, anything else is joined and **its parts are kept in a second column** (ranked at 0.4): "processing" is found whole and
  "self-evident" by "evident". **Stop reading / Go on reading**; what is read can be searched at once; "Reading memo.docx (3 of 12 pages) — 4 of 13 files
  read". As much text as the device holds in a search (600 MB on a PC, 100 MB on a phone — then said, and the rest left unread).
- **The list of files:** each with its kind and pages, or waiting, reading (n of N pages), no text — a scan, needs its password (a box for it, Enter), the
  password did not open it, could not be read (the reason); ✕ removes a file from the list and the index; "Start over".
- **The search** (typed — as it is typed the last word is a beginning, "zephyr" finds "zephyrine"; Enter searches and brings the results into view, a
  phone's keyboard put away): all the words or any of them, "a phrase in quotes", -word leaves pages out, word* every word that begins so; each term is
  given to FTS5 quoted as typed, so the page and the search are cut into words by the same tokenizer. **Files whose name, title or author has the words**
  first (marked), then **the files in order of their three best pages** (bm25, `groupHits`): each file with its folder, kind, title and author and its
  count, **its three best pages in page order**, each with **where it is** — a PDF's page by its label ("Page i (1 of 4)"), a book's by its chapter and
  share ("Chapter 3 · 7 % · page 33 of 465 as laid out here"), an Office file's page —, **a snippet** of 24 words with the words marked, and
  **a small picture of the page with the words marked** (drawn as it comes into view); "Show all n pages", 100 more at a time; 30 files, then "Show more
  files"; "3 pages in 1 file." (above 20,000 pages: "the best 20,000 of n shown"). While files are still read the results do not jump: "More pages read — update the
  results". **Copy the list** (each file, its pages and their snippets as text).
- **The page large** (a dialog; full screen on phones): the page drawn as wide as the window with the words marked (MuPDF's characters: the words FTS5's
  highlight() marked, a word broken over two lines marked on both, the parts of a word made whole marked where the page's text has nothing else), the
  first place brought into view; **Previous / Next result** (N / P, Alt+↑ / ↓), the file's pages (← / →), **Smaller / Larger** (100 – 400 %; + − and 0;
  kept from page to page; the picture within 16 megapixels — an iPhone's canvas holds 16.7), "Result 3 of 41 · 2 places marked"; **Open the PDF at this
  page** (the file itself in a new browser tab, `#page=N`; phones: Share the PDF), **Open in the EPUB Reader** (a book: the EPUB Reader opens in a new
  browser tab at that place — the file handed over by a BroadcastChannel, `offer` / `claim` in `src/lib/handoff.ts`, the token in `#/ebook?take=…`
  taken off the address; the library's index stays where it is), **Copy the page's text**. Phones: "Previous", "Next", "Copy" in two rows of 44-px buttons.
- **Nothing kept:** the files, their index and the pages drawn live in the worker's memory and go when the tab is left (the worker ended, blob URLs let
  go); nothing is stored or sent. **Lazy:** at open the tab's code (24 KB, 4 KB of styles); the worker (249 KB with SQLite's JavaScript), SQLite's
  WebAssembly and MuPDF with the first file.
- **Measured:** 2,617 pages of 119 arXiv papers read by MuPDF in 11 s (4.2 ms a page) and indexed in 0.8 s more, 14.8 MB of index for 8.1 MB of text; a
  common word over all of them in 46 ms, 40 snippets in 16 ms. Unit: every test word on exactly its pages; every word poppler reads on a page of four PDFs
  (`pdftotext -raw`) found on that page (a broken word whole or as its parts); every word of four e-books found; the marks where MuPDF's own search finds
  the words; e2e: the 13 files read in a few seconds, every search of truth.json, the page large, a PDF opened at its page (the blob the file itself), a
  book opened in the EPUB Reader at the page with the word, Stop / Go on, folders three ways, WCAG 2.2 in both themes, the phone.

### Diagram Editor (PC) — BUILT (potentials #54; owner, 26 Nov 2026; built 28 Nov 2026 — the last of group 3)
(`diagram` in `src/tools/diagram.ts`, its files `src/lib/diagramfile.ts` (no DOM), the editor fetched at build time by
`scripts/fetch-drawio.mjs` with our files `scripts/drawio/`; unit `tests/unit/diagram.test.mjs` 106, e2e `tests/e2e/diagram.e2e.mjs` 50;
fixtures `tests/fixtures/diagram/` — `media.vsdx` (a Visio drawing made with Visio, from the Python package vsdx) and `flow.drawio`, `.png`,
`.svg` saved by the tab, `node scripts/make-diagram-fixtures.mjs`.) The owner's words: "a Draw.io clone app - pc only with standard diagram
shapes, uml, flowcharts etc" (26 Nov 2026), and for this tab only: "Even if it's JavaScript for this particular one, it's okay" (21 Nov).
- **The editor is draw.io 32.7.7 itself** (Apache-2.0; not a clone — every shape library, UML, flowcharts, ER, BPMN, network, cloud, floor
  plans, mock-ups …), the release file's editor (53 MB in 2,719 files of its 126 MB — left out: the cloud integrations, the stand-alone
  viewers, the unminified sources, 60 other languages, the Java server's files with its cloud keys, the service worker, live collaboration,
  the hosted site's other pages, the plugins that talk to other services), served from `public/drawio/` — never from another site.
- **In a frame of its own** (`drawio/index.html`, same site): draw.io's page **changed by us** (Apache-2.0 §4(b); each changed file says
  so; `public/drawio/README.txt` lists them) — a **Content-Security-Policy** of its own (`script-src 'self'`, `connect-src 'self' blob:
  data:`, no eval, no other host anywhere; draw.io runs whole under it), **`js/superutils-frame.js` before draw.io's scripts** (its
  localStorage and sessionStorage last only while the page is open; no IndexedDB, Cache Storage, cookies or service worker), **our
  `js/PreConfig.js`** (no export server, no error reports, no news, no plugins from other sites) and **`js/PostConfig.js`** (draw.io's two
  lines, and `window.superutilsEditor`, a handle on the editor for the tab — to open Visio and Gliffy files with draw.io's own importers),
  the hosted site's meta tags, links and loading logo left out. The address: `embed=1&proto=json` (draw.io's embed protocol, JSON
  messages), `stealth=1&lockdown=1&local=1&pwa=0` (nothing of draw.io's own services, storage or offline app), `lang=en`,
  `noExitBtn=1&saveAndExit=0`, `libraries=1` ("More Shapes"), `modified=unsavedChanges` (draw.io's own status line), `dark=auto` (the
  system's theme). The site's CSP allows the frame (`frame-src 'self'`).
- **The protocol** (the frame says `init` → the tab sends `load` with `autosave: 1` → every change comes back as `autosave` with the
  diagram): **Save** (the tab's button, draw.io's own Save button and Ctrl+S — `invokeAction save` → `save`) downloads `<name>.drawio`
  (draw.io's uncompressed `<mxfile>`), and `status` clears draw.io's "Unsaved changes"; **PNG** and **SVG** (`export` `xmlpng` at 2×, a
  border of 10, / `xmlsvg`) download `<name>.drawio.png` / `.drawio.svg` with the diagram inside the picture (a PNG's `tEXt` chunk
  `mxfile`, an SVG's `content` attribute) — open them here again to edit; **PDF…** opens draw.io's own PDF dialog (`invokeAction
  exportPdf`: the browser's print window — "Save as PDF"; draw.io's web PDF needs no server); **New…** draw.io's templates (`template`
  with a callback: blank, or a template and its name). More formats (JPEG, WebP, HTML, XML …, transparency, size): draw.io's own File
  → Export as, which downloads from the frame. A name box (the file names: `safeName` — no characters a system refuses, not a Windows
  device name, at most 120 characters).
- **Open** (the button, or a file dropped on the bar — one dropped on the editor is put into the diagram, as draw.io does): what a file is
  by its first bytes, else its name (`kindOf`); **.drawio / .xml** (an `<mxfile>` or `<mxGraphModel>`; a shape library is said to be one —
  File → Open Library from); **an editable PNG** (the diagram in its `tEXt` / `zTXt` chunk, read by `pngDiagram`) and **SVG** (its
  `content`, `svgDiagram`) — a picture without one is refused with what to do; **Visio** (.vsdx, .vsd …) and **Gliffy** through
  draw.io's own importers (`superutilsEditor.importVisio` / `importGliffy`); **Mermaid** and **PlantUML** text made into shapes that
  can be edited (`load` with a `descriptor`). Anything else refused in words. A diagram with changes not saved: Open and New ask first.
- **Stateless:** the diagram and its name are kept while the page is open (another tab and back: still there, with "Unsaved changes");
  nothing is stored; while it has changes not saved **the page asks before it is closed** — after the tab is left too (the diagram is
  still in memory). Leaving the tab removes the frame (draw.io's memory goes with it).
- **When the editor cannot be fetched:** seen at the frame's load (draw.io's page waits for its scripts: no `EditorUi` there means its
  code did not come) and said, with Try again; a frame that loads but never says `init` is said after 60 s.
- **Measured:** the editor starts in about 1.5 s here; opening the tab fetches about 22 MB (app.min.js 12, extensions 4.8, stencils
  3.9, shapes 1.5 — about 6 MB over the wire) — the lazy suite's `AT_OPEN`, the editor being the tab's first view; no request to another
  site, no CSP violation, nothing stored (localStorage, IndexedDB, service worker, Cache Storage, cookies checked); the files read back by
  Python (ElementTree: the .drawio, the SVG's `content`; Pillow: the PNG's text chunk) and the SVG drawn by librsvg; the Visio drawing
  made with Visio opened with its six shapes and their texts; Mermaid made into shapes and connectors; PlantUML; Gliffy.

### CSV / Excel (PC) — as built after the Nov 2026 bug hunt
(`sheet` in `src/tools/sheet.ts`, around it `src/lib/sheetdata.ts`, engine sheet.wasm — §5.1f; unit `tests/unit/sheet.test.mjs`
120 and `sheetdata.test.mjs` 42, e2e `tests/e2e/sheet.e2e.mjs` 32; fixtures and reference `python3
scripts/make-sheet-fixtures.py` — needs `pip install openpyxl` and LibreOffice: every cell of kinds.xlsx, base.xlsx / .xls /
.ods is held to **LibreOffice Calc's** reading, `soffice --convert-to csv` with the cells as shown.)
- **Reading:** a zip or OLE file → calamine (xlsx, xlsm, xlsb, xls, ods): Excel's error values as Excel writes them
  (#DIV/0!, #N/A, #NAME?, #GETTING_DATA), dates as ISO text, a time alone as hh:mm:ss, a duration with its hours going
  past 24 (255:10:10). Anything else is text, decoded by its byte-order mark (UTF-16 LE / BE, UTF-8), as UTF-8 when it is
  valid, else Windows-1252 (what Excel on Windows saves) — the line under the table names it; a file that is not text
  (NUL bytes) is refused. Text that is a web page with tables (bank statements saved as ".xls") → one sheet per table,
  the cells on the grid as the HTML table model puts them (colspan / rowspan), a layout table around tables left out;
  Excel 2003 XML → its worksheets (ss:Index, MergeAcross / MergeDown, Number / Boolean / DateTime). JSON → one sheet
  (objects → a column per key in the order they appear; a number a double cannot hold as written stays text — the
  browser's JSON.parse source). Otherwise CSV: the separator (comma, semicolon, tab, pipe) is the one under which the
  first 50 records, read as CSV, most often have the same number of fields; each new file is detected afresh; the
  line names it. The newest file wins.
- **Showing:** numbers as Excel's "General" shows them — 15 significant digits (0.1 + 0.2 is 0.3), whole numbers up to
  2^53 digit for digit, an exponent beyond (1E+21, 1.25E-7); TRUE / FALSE; the first 1,000 rows (filtered rows keep
  their numbers; a sheet above 20,000 rows is filtered when the typing pauses).
- **Writing:** CSV (BOM) and TSV give the cells as shown. JSON: objects keyed by the header (a repeated heading →
  Value_2, an empty one or a column beyond the header → its letter), arrays without one. "Numbers and dates written as
  text become real numbers and dates": in .xlsx a cell becomes a number only when a double holds it exactly as written
  (no leading zero, no +, not 16 digits of an ID), and ISO dates / times (2026-11-20, 2026-11-20 10:30[:15], 10:30[:15])
  become Excel dates with their format; in JSON whole columns that sheet.wasm types INTEGER (within 2^53) or REAL become
  numbers. .xlsx: sheet names Excel accepts (31 characters, none of [ ] : * ? / \\, no apostrophe at an end, not
  "History", unique without regard to case); a CSV's sheet is named after the file; Excel's limits said in words
  ("Cell C6 of “x” holds 40000 characters; an Excel cell holds at most 32,767"; 1,048,576 rows; 16,384 columns).

### SliceDiceGrapher — BUILT (potentials #75, with Chart Maker #25; owner, 21 Nov 2026; built 28 Nov 2026 — group 3 of the suggested order)
(`slicedice` in `src/tools/slicedice.ts`, the data, pivots, presets, tables and graphs' options `src/lib/slicedice.ts` (no DOM), the engine
`src/lib/pivotengine.ts`, the graphs `src/lib/charts.ts`; unit `tests/unit/slicedice.test.mjs` 83, e2e `tests/e2e/slicedice.e2e.mjs` 47; fixtures
`tests/fixtures/slicedice/` — 240 sales as CSV and .xlsx, the first 30 as Excel, LibreOffice Calc and Google Sheets put them on the clipboard
and as its plain text, 13 as an American Excel does, and pandas' answers (`reference.json`) — by `python3 scripts/make-slicedice-fixtures.py`.)
The owner's words: "copy a set of rows and columns, basically a sheet from Excel or LibreOffice or any such open source spreadsheet software out
there, both on Linux and Windows, and paste it in the app, or upload an Excel file itself with data. Then the app should be able to create
different pivots and create different graphs based on standard presets … have a download button to be able to save it as an image".
- **In:** **a pasted range** — Ctrl+V anywhere in the tab, the paste box (a phone's long press → Paste), or **Paste** (the Async Clipboard API,
  asking for the spreadsheet's own HTML: `unsanitized: ['text/html']`); the clipboard's HTML read with the value behind each cell (`pasteTables`:
  Excel's `x:num`, LibreOffice's `sdval`, Google Sheets' `data-sheets-value`): **a date's day number decides it** (46119 is 7 April 2026 — an
  American Excel's 4/7/2026 needs no guess of the order), a number shown rounded keeps its exact value (12 % for 0.125) and its format from the
  text, Excel's accounting zero ("₹ -") is 0; the largest table of a web page; colspan and rowspan on the grid. Plain text (tabs, or a separator
  found) by sheet.wasm; typed CSV with "Read this text". **A file** — .xlsx .xlsm .xlsb .xls .ods .csv .tsv (and the CSV / Excel tab's other
  kinds: `readSpreadsheet` in `src/lib/sheetdata.ts`, shared); a workbook's sheets to choose from. **The sample** — 360 sales of a tea and spice
  trader over two years (a fixed seed).
- **The columns** (`readGrid`): the first row the names when none of its cells is a number or a date (a switch); a last row "Total" / "Grand
  total" left out and said (a switch keeps it); numbers as India and the world write them (₹ / Rs. / INR / $ / € / £, Indian and international
  grouping, brackets and Dr for negatives, %, 1.2E+05; a code with a leading zero, a phone or account number stays text); dates day first unless
  a date says month first (ISO, 28/11/2026, 28 Nov 2026, Nov 28, 2026, Nov 2026); a column is numbers or dates when four in five of its cells
  are. "Columns" lists each with what it was read as (a choice: Numbers, Dates, Text) and what is in it; "The first rows as read".
- **The pivots** — **Perspective 5.10** (its C++ engine in WebAssembly, in a worker): rows (up to three levels), a split (columns), values
  (up to four: sum, count, average, minimum, maximum, distinct count — or the number of rows — each shown as the value, % of the grand total,
  of the group above, of the row, of the column, or a running total down the rows), filters (is one of / is not one of / contains; at least /
  at most a number or a date), dates by year, quarter, month, week, day, month of the year or day of the week, the order (labels A → Z, Z → A,
  largest or smallest value first, within each group), the top N groups, subtotals and the total. **No median:** Perspective's is not the
  middle of a larger group (docs/WASM-AUDIT.md 202); **the box plot's five numbers are mathcore's** (exact; quartiles as Excel's QUARTILE.INC).
  The table on the screen: Excel's layout (a group's label once; subtotals at the top of their group, the total last, in bold), the first 500
  rows (the files have all).
- **Presets** (`presetsFor`, from the columns' kinds: categories of 2 – 60 values, measures — an amount by its name or its currency first, a
  price or rate after counts —, dates): the total of the first measure by the first category, the trend by month (by day, quarter or year by the
  dates' span), the category × month, its share (donut), the top 10 of the category with the most values, the number of rows, the average, two
  levels (treemap), year against year (two years and more), the spread (histogram), two measures against each other (scatter), the Pareto and the
  box plot.
- **Graphs** (ECharts 6.1, tree-shaken, `src/lib/charts.ts`): columns (side by side, stacked, 100 %), bars (stacked), line, area (stacked),
  pie, donut, scatter, heatmap, treemap, sunburst, waterfall, funnel, Pareto (the cumulative share, its 80 % line), histogram (about 20 bins of a
  nice width, counted by the engine), box plot, columns + line (a second axis) — values in their column's format (₹ in lakhs, %), a legend for
  more than one series, tooltips, ECharts' description for screen readers; drawn as each card comes into view; the theme followed. On the
  screen the card's heading is the title; a picture saved has it inside.
- **The board:** every preset as a card — its graph, its kind of graph (a choice), "The pivot" (folded), Edit (into the editor), Remove;
  "Bring back the presets". **The editor:** "Start from" a preset or nothing, the title (it follows what the pivot shows until typed), rows,
  split, values, filters (a list of the values to tick), the order, the top N, subtotals, total, the graph — drawn as it changes; "Add to the
  board", or "Save to the board" for a card being changed.
- **Downloads** (owner: "a download button to be able to save it as an image"): under every graph and in the editor — **PNG** (2× or 4×, white
  or see-through, chosen once for all; a picture larger than 16 megapixels made at the scale that fits, said), **SVG**, the table as **PNG**
  (drawn by the tab; the first rows that fit a picture, said), **CSV** (UTF-8 with a BOM; numbers plain, shares with %), **Excel** (sheet.wasm:
  the header and the totals in bold, numbers in their format — `[$₹-4009]#,##,##0.00`, `0.0%`), **Copy** (tab-separated, to paste into a
  spreadsheet); phones share the pictures. **Download all (.zip)** (the phone's bar): every graph as PNG and SVG, every table as PNG and CSV,
  and `tables.xlsx` with a sheet a table.
- **Kept while the page is open** (nothing stored): the data, the board as it was (a card removed stays removed), the pictures' size and
  background; back in the tab the engines are fetched again and the board drawn as it was.
- **Lazy:** at open the tab's own code (70 KB); with the first data Perspective (its client's JavaScript 65 KB and WebAssembly 0.64 MB, the
  engine 2.65 MB in its worker), ECharts (0.72 MB), sheet.wasm for files and the downloads, mathcore for a box plot; the worker ends when the
  tab is left.
- **Measured:** the 15 pivots of the reference cell for cell against pandas, the box plot against NumPy, the three clipboards and the plain text
  giving the 30 rows exactly (unit); in the browser the board of the sample in about half a second, 20,000 pasted rows to the board in a few
  seconds, every download read back (the PNG's size and its see-through corner, the SVG's text, the CSV, the Excel file by openpyxl, the zip by
  Python's zipfile).

### Markdown Editor — as built after the Nov 2026 bug hunt
(`markdown` in `src/tools/markdown.ts`, heading ids `src/lib/mdslug.ts`, engine `src/wasm/markdown.ts` — §5.1e; unit
`tests/unit/markdown.test.mjs` 29, e2e `tests/e2e/markdown.e2e.mjs` 46.) **cmark-gfm 0.29.0.gfm.13** with GitHub's
extensions (tables, strikethrough, autolinks, tag filter, task lists, footnotes) in its safe mode; the unit suite runs
the 744 examples of the GFM spec and cmark-gfm's test files at that tag (`tests/fixtures/markdown/`; 12 differ only
as GitHub's extensions make them). The HTML is tidied in an **inert DOMParser document** before it is shown: pictures
from other sites are not fetched (a note with their description; the .html shows them), links leave in a new tab with
noopener, headings get **GitHub's ids** (github-slugger's rule, held to the npm package), ids are prefixed "md-" in the
preview, and links inside the document scroll the preview pane (the address never changes: "#fn-1" would leave the
tab). Toolbar and Ctrl+B / I / K: inline marks wrap the selection and come off on a second press (asterisk runs: 1 or 3
italic, 2 or 3 bold), line formats come off when every line has them, a heading of another level is replaced, empty
lines are skipped by lists; every edit goes through the browser's insertText, so Ctrl+Z undoes it. Counts are of the
rendered text. Above 200,000 characters the preview is drawn when the typing pauses. Files: decoded by their mark,
UTF-8 or Windows-1252, CR LF → LF, Ctrl+Z brings the text before back; a file dropped on the editor is opened.
Printing — the button, Ctrl+P or the menu — shows the preview only (beforeprint / afterprint). The .html: the first
rendered h1 as its title, GitHub's ids.
**Copy, "Copy with formatting" (to-do #29; owner, 26 Nov 2026: "copy the rendered markdown with formatting so that he can
paste it in, say, another Microsoft Word or any rich text setting. so basically a 'copy with formatting' toggle"):** on (the
default, kept while the page is open) the rendered document goes onto the clipboard as HTML and plain text together
(`ClipboardItem`; without it the page's own copy event carries both) — made for pasting (`src/lib/mdcopy.ts`): styles
written on each element (code in Consolas / Courier New, the table's borders and the columns' alignment, the quote's bar,
strike-through — Word, Google Docs and mail drop style sheets), headings, lists and links left to the program pasted
into, task boxes as ☐ / ☑, footnotes as superscript numbers with the notes after a rule, no ids or links inside the
document, a code block's language out of `lang`, pictures as the .html has them (nothing fetched by the page); the plain
text as the document reads (laid out off the screen for a moment). Off: the Markdown as typed. e2e `markdown-copy` 21 —
the clipboard read back in both forms, and **LibreOffice** turns the copied HTML into a .docx as Word would take it:
Heading 1 – 3, the nested list's level, the table's 6 cells, the code's font.

### SQLite Playground (PC) — as built after the Nov 2026 bug hunt
(`src/tools/software/sqlite.ts`, engine `src/lib/sqlite-engine.ts`, worker `src/workers/sqlite.worker.ts`; unit
`tests/unit/sqlite.test.mjs` 106, e2e `tests/e2e/sqlite.e2e.mjs` 63.) Engine: the **official SQLite WebAssembly build**
(`@sqlite.org/sqlite-wasm`, SQLite 3.54: FTS5, JSON, maths, R-tree; no FTS3/4) in a worker; `sqlite-engine.ts` drives its
C API and also runs under Node, where the unit suite holds it to **the native SQLite** (Python's `sqlite3`):
`tests/fixtures/sqlite/reference.json` = 32 scripts, 160 statements with the type of every value, the rows each data
change reports and every error text (`python3 scripts/make-sqlite-reference.py`, which also writes the fixture
databases and CSV files).
- **A script** is cut into statements by SQLite's own parser (`sqlite3_prepare_v3` + its tail pointer): semicolons in
  strings, comments and trigger bodies never split one. An error names the statement, its line and column, and nothing
  after it runs; lines that start with a dot get "that is a command of the sqlite3 program".
- **Values keep their type:** INTEGER beyond 2^53 exact, REAL in SQLite's own writing (`1.0`, `1.0e+300`, `Inf`), NULL
  beside empty text, blobs by their first bytes and length (an empty blob is a blob, not NULL).
- **"N rows changed"** = the statement's own changes (`sqlite3_changes64`, what other tools call rows affected), shown
  for every INSERT / UPDATE / DELETE / REPLACE — also 0; trigger and cascade changes are not added.
- **Limits:** 2,000 rows on screen, up to 1,000,000 kept for CSV / JSON (CSV by sheet.wasm, RFC 4180, BOM; JSON with
  exact numbers); a time limit (10 s – 10 min, a progress handler) ends a statement that never finishes and leaves the
  database as it was; one action at a time (a second one is told to wait).
- **Files:** checked before they replace anything (not a database / text / workbook / damaged → the reason, and the
  open database stays); write-ahead-log files open with a note; a replaced database that held something can be brought
  back once (the button stays until used). The download keeps the file's name and warns when a transaction is open.
- **Imports** (CSV, TSV, semicolons, .xlsx / .xls / .ods — every sheet with rows becomes a table): sheet.wasm says
  what each column can be stored as without loss (`types`): codes with leading zeros and numbers no REAL can hold
  stay TEXT, long ids are exact INTEGERs; repeated or empty column names, taken or reserved table names are made
  usable; any name is only ever a quoted name. Numbers beyond the 64-bit range are bound as REAL (the binding would
  wrap them round).
- **Tables panel:** tables, virtual tables, views with columns, keys, generated columns, indexes, triggers and row
  counts, attached and temporary databases too; storage tables of FTS5 / R-tree hidden; an object that cannot be read
  (a module this build lacks, a view on a dropped column) is listed with the reason. "Show rows" quotes any name.
- An open transaction after a run is pointed out with COMMIT / ROLLBACK buttons.

### SQL Formatter (PC) — as built after the Nov 2026 bug hunt
(`src/tools/software/sqlfmt.ts`, engine `wasm/devcore/src/sqlfmt.rs` → `devcore-sqlfmt.wasm` 0.21 MB, no crates beside
serde_json; unit `tests/unit/sqlfmt.test.mjs` 113, e2e `tests/e2e/sqlfmt.e2e.mjs` 49.) **Our own formatter**: no
established WebAssembly SQL formatter exists, and the `sqlformat` crate the tab used changed the meaning of SQL
(`docs/WASM-AUDIT.md`, tab 53). The rule it is built on: **a formatter may change white space and the case of
keywords — nothing else.**
- **Four steps:** `lex` (the lexical rules of each dialect: what a string, a quoted name, a comment, a number, a
  variable, an operator is) → `analyse` (is this word a keyword *here*? clauses, blocks, statements) → `layout`
  (white space between the tokens; a token is never altered beyond the case of a keyword) → **guard**: the result is
  tokenized again and must hold the tokens of the input in order, else the input is returned untouched (`kept`; the
  tab says so). The unit suite demands that the guard never has to step in.
- **Dialects:** Auto-detect (default), Standard SQL, PostgreSQL, MySQL / MariaDB, SQLite, SQL Server, Oracle. Detection
  reads the text as each dialect and scores what it finds (a string that never ends counts against a reading); the
  tab shows "Read as …". What differs: backslashes in strings (MySQL, PostgreSQL `E'…'`), `"…"` strings (MySQL),
  `$$…$$` (PostgreSQL), `q'[…]'` (Oracle), `[names]` (SQL Server, SQLite) versus subscripts (PostgreSQL), `#` comments
  (MySQL) / `#temp` (SQL Server) / operator (PostgreSQL), nested comments (PostgreSQL, SQL Server, standard),
  PostgreSQL's own rule for operators. Where a reading is unsure the safe one is taken: `--` starts a comment in every
  dialect (MySQL's `5--5` is then simply left as typed), unknown signs keep the spacing they came with, a function
  and its bracket are never pulled apart or pushed together (MySQL reads `count (` differently).
- **Keywords:** UPPER / lower / as typed. A word changes case only where it is used as a keyword: about 60 words are
  keywords everywhere (SELECT, FROM …); 330 more only in their place (`key` after PRIMARY, `offset` before a number,
  `rows` in a window frame, `first` after NULLS, types after a column name or `::`); never next to a dot, never the
  name after AS, never the first word of an entry in CREATE TABLE ( … ). Functions keep their case.
- **Layout:** the style the tab always had (clauses on their own lines, their content indented, one entry a line,
  subqueries as blocks, short brackets on the line) plus: CTEs, MERGE (a line per WHEN), windows (PARTITION BY /
  ORDER BY / frame a line each), INSERT … ON CONFLICT, ALTER TABLE (an action a line), DDL on one line with its
  definition list as a block, the query of CREATE VIEW / EXPLAIN on its own lines, long lists of short entries
  filled to 72 columns, a bracket that fits its line (80) kept on it, AND / OR breaking only in conditions, the AND
  of a join condition one level deeper. Comments stay where they were (behind their line, or on a line of their
  own); a comma that follows a comment moves in front of it. Lines are indented at most 50 levels.
- **Scripts:** statements without semicolons are told apart (a second SELECT, a command at the start of a line, GO);
  BEGIN … END, IF … THEN … ELSE … END IF, LOOP, WHILE … DO, TRY / CATCH indent their statements; `BEGIN;` is a
  transaction, CASE … END no block. One line per statement keeps the line break after a `--` comment and between two
  parts of a string.
- **The tab:** warnings for text, comments, quoted names and brackets that never close (with the line); a script of
  megabytes is formatted in a fraction of a second, the box shows its first 10,00,000 characters, Copy and Download
  give all; the download is named after the opened file.
- **Tests:** an independent reader of SQL written in the unit suite (1,692 formattings of the 141-statement,
  5-dialect corpus `tests/fixtures/sqlfmt/corpus.json`: same tokens, only keywords change case, all stable); the
  SQLite engine runs original and result (rows, column names, errors, database); 224 keyword-like names × 48
  statement shapes; the recorded layout (`layout.json`, `node scripts/make-sqlfmt-layout.mjs` — read its diff); the
  tokens of each dialect; 4,000 broken texts. e2e: what the tab shows is read by the **native SQLite**, **sqlglot**
  and **sqlparse** (`tests/lib/sqlfmt_check.py`; the last two are skipped with a note where they are not installed).

### Code Formatter (PC) — as built after the Nov 2026 bug hunt
(`src/tools/software/prettier.ts`, engines `src/lib/codefmt.ts` in `src/workers/codefmt.worker.ts`, page side
`src/lib/codefmt-client.ts`; unit `tests/unit/codefmt.test.mjs` 205, e2e `tests/e2e/prettier.e2e.mjs` 85; the tab's id
stays `prettier`.) Ten languages. **Which engine formats which** was decided by evidence (`docs/WASM-AUDIT.md`,
tab 54): every candidate's results were read again by a parser that belongs to none of them, on hazard texts and on
real files.
| Language | Engine | Beside it |
|---|---|---|
| JS / JSX, TS / TSX, CSS, SCSS, YAML, GraphQL | **Biome's official WebAssembly build** (`@biomejs/wasm-web`, 70 MB / 18 MB over the wire) | Prettier when Biome cannot read the text |
| JSON | **`@dprint/json`** (0.66 MB) — the one formatter that leaves every number as typed (Biome and Prettier respell `1.50`, `1E+10`) | Prettier for text it refuses |
| HTML, Vue | **`dprint-plugin-markup`** (markup_fmt, 2 MB) for the markup; scripts, styles, template expressions and JSON blocks go to Biome / `@dprint/json` through the plugin's host callback | Prettier for omitted end tags, a Pug template, a Less block |
| Markdown | **Prettier** (JavaScript) — Biome's and dprint's Markdown formatters change what a document renders to | — |
- **Our glue at the seam** (`markup()` in `src/lib/codefmt.ts`): a Vue expression is formatted with semicolons and
  without trailing commas; a handler of several statements stays as typed (Vue needs the `;`, and over lines inside an
  attribute it reads worse); nothing with a double quote goes back into a double-quoted attribute; `let <pattern> = 0`
  (the variables of a slot or `v-for`, as the plugin wraps them) must come back on one line or the expression is left
  as typed; attributes of plain HTML (`style="…"`, `onclick="…"`) stay as typed, so a page without `<script>` /
  `<style>` never needs Biome; **`rootBreaks`** puts touching top-level elements on their own lines where a block is
  involved (the plugin leaves `</section><footer>` and `</template><script>` on one line); **the letters guard** — a
  markup result that does not hold the same letters as the input is not used (Prettier formats instead).
- **Fallback:** a refusal by the language's engine → Prettier formats, and the tab says so with the engine's reason
  and place ("Biome, the formatter for CSS, could not read this text — … (line 1, column 4) — so Prettier formatted
  it"). If Prettier cannot read it either, its message with the code frame is shown. An engine that cannot be fetched
  is an error, never a silent switch. Vue through Prettier with "Semicolons" off keeps the semicolons when a handler
  has several statements (Prettier would write `@click="a = 1⏎ b()"`, which Vue cannot compile) and says so.
- **Lazy:** nothing is fetched before the first Format; then the worker and only the engine the language needs
  (JSON: the JSON plugin; plain HTML: the markup plugin; Markdown: Prettier's two chunks). TypeScript text is tried
  as `.ts`, `.tsx` and `.d.ts` (a file's name decides which first). Biome's `tailwindDirectives` is on for CSS and
  off for SCSS (it breaks `@forward … as x-*`); parameter decorators are allowed.
- **The tab:** language (a typed text survives the switch; only a sample is replaced), Open a file (by extension —
  .mjs .cjs .jsx .tsx .mts .cts .d.ts .jsonc .json5 .yml .markdown .gql .htm …), print width 40–160, indent, semicolons,
  quotes, trailing commas with a line that says what they mean for the chosen language, Format (Ctrl+Enter), Format
  as you type (a slow answer cannot overwrite a newer one), Copy, Download (the file's own name, or
  `formatted.<ext>`). Markdown: lines are not re-wrapped and code fences are left alone.
- **Known limits (recorded, not hidden):** Biome refuses custom properties holding `[ … ]` / `{ … }` and old IE hacks
  (→ Prettier, which adds a `;` inside `--x: {a:b}`); a YAML flow list whose `]` stands in column 1 (→ Prettier); in
  Vue a `<i18n lang="json">` block is left as typed; a result formatted by Prettier may change once more when
  formatted again (the second time the WebAssembly engine can read it). Prettier's own Markdown faults remain (a list
  followed by a line that holds one space; tabs in a list's code block).
- **To update an engine:** bump the package, `node scripts/make-codefmt-layout.mjs`, **read the diff** of
  `tests/fixtures/codefmt/layout.json`, run both suites. The independent readers are `tests/lib/codefmt-check.mjs`
  (each allowance named where it is made); the engines for Node are `tests/lib/codefmt-node.mjs`.

### Graphviz (PC) — as built after the Nov 2026 bug hunt
(`src/tools/software/graphviz.ts`, helpers `src/lib/graphviz-text.ts`, client `src/lib/graphviz-client.ts`, worker
`src/workers/graphviz.worker.ts`, wrapper `src/wasm/graphviz.ts`; unit `tests/unit/graphviz.test.mjs` 686, e2e
`tests/e2e/graphviz.e2e.mjs` 81.) Engine: **our own build of Graphviz 16.1.0** (§5.1l) — the existing WebAssembly
builds (Viz.js, hpcc) trap on valid graphs (`docs/WASM-AUDIT.md`, tab 55). The reference of the tests is the **native
`dot`** built from the same source.
- **Draws what `dot` draws on Linux:** with glibc's `qsort` and `rand` in the module, dot, neato, circo, osage and
  patchwork give the SVG of the native tool byte for byte (457 graph files of the Graphviz sources, every one); fdp,
  sfdp and twopi where the last digit of sin / cos does not decide (the drawing then differs, the nodes, sizes and
  edges never).
- **A fresh instance of the engine for every drawing** (≈ 1 ms; the page compiles the module once and hands it to
  the worker). Graphviz the library counts on across graphs (ids of gradients and link anchors), so a reused instance
  did not draw the same text the same way twice; and nothing a failed graph leaves behind reaches the next one.
- **Text is measured by the browser:** Graphviz asks its "textlayout" plugin for the size of every piece of text; ours
  (in `glue.c`) passes the question to the import `supertools.text_width`, which the worker answers from an
  OffscreenCanvas with exactly the font words the SVG will carry (`cssFont`; `fontnames=svg|ps` followed as the SVG
  writer does). Labels in any script and font fit their nodes. Without a canvas (or in the unit harness: -1) Graphviz
  falls back to its built-in tables, as a native build without Pango does.
- **Prism overlap removal** (`overlap=prism`, `overlap=false`, sfdp's default) and sfdp's `smoothing=triangle|rng`
  work: they need a Delaunay triangulation, which Graphviz takes from GTS and which no WebAssembly build had — ours is
  `wasm/graphviz/st_delaunay.h`, a C port of Delaunator. Not there (GTS only): the spline router for parallel edges in
  the spring engines, which needs a triangulation with fixed segments.
- **As the dot program reads a file:** several graphs in one text (a chooser "2 of 3" appears; a graph that starts on
  the line on which the one before ends is not seen, as with dot), a graph's own `layout=` decides the engine (the tab
  says so), messages name the line of the whole text ("Go to line"); `charset=` is set to UTF-8 because the text
  always arrives as UTF-8 — files are decoded when opened (UTF-8, UTF-16 by its mark, Big5 when named, else
  Windows-1252), binary files and files over 20 MB are refused.
- **The tab:** one layout gives the picture and the chosen text format (plain, JSON, DOT with positions, xdot, canon;
  shown as Graphviz writes it, the first 5,00,000 characters on screen, Copy and Download give all). The newest text
  wins: a layout that holds up a newer text for 400 ms is ended (worker terminated); Stop for a long one. After an
  error the last drawing stays, dimmed, and SVG / PNG / Copy / the text download are refused until the text draws
  again. Messages: Graphviz's doubled "Warning: Warning:" said once, repeats counted, eight lines shown. PNG at
  1× / 2× / 4× on white, within the canvas limits (16,384 px a side, 100 megapixels; made smaller with a note when it
  would not fit). Download names from the opened file, "-2" for the second graph. Control characters XML forbids are
  left out of the SVG with a note. Fit / 100 % / 200 %. Ctrl+Enter draws at once.
- **Assertions stay in the build.** Where Graphviz fails one of its own checks the tool aborts and the module traps at
  the same check; the tab says which ("cp" in chanSearch, ortho.c line 390) and the next graph gets a new instance.
  Known faults of Graphviz 16.1.0 that the hazard graphs ran into (the tool has them too): `splines=ortho` with a loop
  in circo and twopi; in fdp an HTML name `<y>` beside a plain name `"y"` (the tool aborts; the module draws with `<y>`
  never placed).
- **Not loaded:** pictures and files a graph points to (`image=`, `shapefile=`): nothing enters or leaves the page.
- **To update Graphviz:** bump the version and SHA-256 in `wasm/graphviz/build.sh`, check that the two patches still
  apply, build (it leaves the native tool), `DOT=$WORK/native/cmd/dot/dot_static node
  scripts/make-graphviz-reference.mjs`, **read the diff** of `tests/fixtures/graphviz/reference.json`, run both suites.

### Paper Deadlines → Calendar — BUILT (potentials #77; owner's pick of 27 Nov 2026 — group 4 of the suggested order)
(`deadlines` in `src/tools/deadlines.ts`, the paper's dates and the calendar file `src/lib/deadlines.ts` (no DOM); unit
`tests/unit/deadlines.test.mjs` 58, e2e `tests/e2e/deadlines.e2e.mjs` 21 (+ the camera sweep's entry); reference
`tests/fixtures/deadlines/reference.json` from `python3 scripts/make-deadlines-reference.py` (Python's dateutil, the independent reader
— needs `pip install python-dateutil`); fixtures `tests/fixtures/snaps/notice-*.jpg` — a bill, an insurance renewal letter, a school
circular of our own making — by `python3 scripts/make-snap-photos.py`.) The owner's words (potentials #77): "photograph a bill, school
circular, notice or insurance letter → every date and amount found ("due 30 Nov", "renew by", "within 15 days") → one tap per reminder
into the calendar (.ics)".
- **Reading:** the camera helpers' way (`SNAP_READ`, §3 "Router Sticker → Wi-Fi QR"); a line with a date or an amount Tesseract was
  unsure of (a word under 90) read again by PaddleOCR's recogniser (`secondLook`), the surer kept — one digit read wrong and the
  reminder comes on the wrong day. Or a message's text pasted ("Or paste the text of a message").
- **Sentences** (`sentencesOf`): Tesseract puts blank lines inside a paragraph ("… expires on" / blank / "31 January 2027.") — a line
  that ends with a word a sentence cannot end with (on, by, of, the, will …) runs on over it; a label and its value ("Due date:
  15/12/2026" — a colon after a letter, not "10:00"), a heading and a greeting ("Dear Parents,") stand alone; the parts of a line apart;
  no sentence ends after "Rs.", "Mr.", "No.", "Ltd." or an initial.
- **Dates** (`datesIn`): 15/12/2026, 15-12-26, 15.12.2026 (day first as in India — a switch: month first, as in the United States; a
  number above 12 decides either way), 2026-12-15, "6th December 2026", "Saturday, 6th Dec 2026", "1st of March, 2027", "07-Nov-2026",
  "December 6, 2026", "Dec. 6th" — not a circular's number (42/2026-27), a policy number, 1.25 %, a month and a year alone, "2 Market
  Road", an IP address or a version. **No year written:** the next such date on or after the paper's earliest full date, else after
  today — said under it.
- **What each date is** (`labelOf`, from the words before it in its sentence): **a deadline** (due, by, before, last date, expires,
  renew, pay, submit, return, disconnect …: ticked, a reminder 3 days before at 9 am), **an event** (held, meeting, exam, interview,
  appointment … or a time beside it — "at 10:00 am", "4 p.m.", "14:30 hrs": ticked, 1 day before), **the paper's own date** (a label
  that ends with Date, Bill date, Dated … — not a due, expiry or last date: not ticked), another date (not ticked); a date already past
  is not ticked and said. **Counted deadlines:** "within 7 days of the bill date", "within 15 days of the date of this circular", "30
  days after expiry" — counted from the paper's date of that name (days, weeks, months; a month's day held at its end). **Amounts**
  (₹ — read as ¥ by Tesseract —, Rs., INR in Indian grouping, "/-", $, €, £): the sentence's own, else the paper's one amount payable
  beside a payment's deadline. The title: what it is, the paper's heading, the amount ("Due date — Godavari Power Distribution Co.
  Ltd. (₹2,032.71)").
- **The calendar file** (`icsOf`, iCalendar RFC 5545): all-day events (DTSTART;VALUE=DATE) or timed ones in floating local time (the
  paper's 10:00 am is the reader's), an hour long; a reminder (VALARM DISPLAY) — on the day at 9 am, 1 day, 3 days or 1 week before
  (an all-day event's "3 days before at 9 am" is TRIGGER:-P2DT15H, as Apple's and Google's calendars write it), or none; SUMMARY and
  DESCRIPTION (the sentence, the amount, the paper) escaped; a UID each; CRLF, folded at 75 octets.
- **The tab:** a photo (or the camera; Paste image) → "Reminders": the paper's heading and date; a row a date, by date — a tick (44 px
  to a finger), its kind, the amount, its title, date, time (empty: all day) and reminder (all editable), how it was read ("15 days after
  1 December 2026", "the year is not written: taken as 2027", "already past"), the sentence; **Add to calendar (.ics)** per row and **Add
  the n ticked reminders (.ics)** (phones: the fixed bar, the share sheet — the calendar); "Amounts on the paper", "What was read on
  the paper". The switch is kept while the page is open; nothing is stored. Nothing at open: the OCR comes with the first photo.
- **Measured** (the three papers, photographed): every date as printed with what it is for, the counted deadlines (5 December — 7 days
  after the bill date; 2 March 2027 — 30 days after the expiry; 16 December — 15 days after the circular), the meeting at 10:00, the
  amounts — in Node and in the browser; 80 dates as Python's dateutil reads them; every file the tab saves read by **vobject**.

### World Clock — BUILT (potentials #73; owner, 21 Nov 2026; built 28 Nov 2026 — group 3 of the suggested order)
(`worldclock` in `src/tools/worldclock.ts`, its cities, sun and words `src/lib/worldclock.ts` (no DOM), the cities `src/lib/worldcities.json`
(`python3 scripts/make-worldclock-cities.py`), the sun mathcore's `m_sun` (§5.1b); unit `tests/unit/worldclock.test.mjs` 39, e2e
`tests/e2e/worldclock.e2e.mjs` 55; reference `tests/fixtures/worldclock/reference.json` from `python3 scripts/make-worldclock-reference.py` —
astral 3.2 and Python's zoneinfo, `pip install astral==3.2 geonamescache==3.0.2`.) The owner's words (potentials #73): "a world clock with
live ticking of time … standard presets, city presets, all the important ones. Definitely like New York, San Francisco, London, Mumbai,
Sydney, Hong Kong, Singapore … use the common code from time converter".
- **The cities** (`allCities`): GeoNames' cities15000 as geonamescache 3.0.2 carries it (**CC BY 4.0 — said in the tab**) — every city of
  300,000 people and more, every country's capital, the largest city of every zone GeoNames uses (356 zones), a few well-known smaller
  places (Geneva, Oxford, Cupertino, Shimla, Leh, Tromsø …): 2,149 cities, largest first, one line each (86 KB, in the tab's chunk). Names as
  English writes them: Cologne, Seville, "New York" (GeoNames: Köln, Sevilla, New York City), a scholar's marks dropped for Indian, Arabic-
  script, Japanese, Chinese and Korean names (Thane, Ghaziabad, Kofu — GeoNames: Thāne, Ghāziābād, Kōfu); other names people use as aliases
  (Bombay, Bangalore, Madras, Calcutta, Gurgaon, Goa → Panaji, Peking, Saigon, Kiev, NYC, SF …), a US state or UK nation, the country and
  its other names (USA, UK, UAE, Bharat …). Ids: the name's letters and digits and the country ("new-york-us", "tromso-no"), made the same
  in the script and in TypeScript (the unit suite holds all 2,149). A zone of its own is a place too: "utc", "tz:Europe/Lisbon".
- **A card:** the time ticking by the second (the digits — 12 or 24 hours — and a dial, light by day and dark by night where the city has
  a place on the globe), the date there and its day against yours (Today, Tomorrow, Yesterday), how far from your time ("−10 h 30 min from
  you", in words for a screen reader), the zone line (UTC offset · tzdata's abbreviation where it has letters — EST, BST, IST, AEDT; tzdata
  writes "+04" for Dubai, which is left out — · the English name from the browser's CLDR: "Eastern Standard Time", "British Summer Time"),
  **sunrise and sunset** to the nearest minute with the daylight's length, or "The sun does not rise today (polar night)" / "does not set
  today (midnight sun)", a sun or a moon beside the name (day or night there now, by the last sunrise or sunset), and **the next clock
  change** ("Clocks go forward 1 hour on Sun, 14 Mar 2027 at 2:00 am (to 3:00 am)", "— in 4 days" within a week, or "No clock changes in
  the coming year"). Your own clock first ("You": your zone, no sun — the page does not ask where you are).
- **The sun** (`sunEvent`, mathcore `m_sun`): NOAA's equations as astral 3.2 has them — the event of the UTC date, again a day before or
  after when it falls on another local date, none when that does not either; the sun staying up or down from the hour angle. **Clock
  changes** (`nextChange`): the zone's offset by Intl a day at a time for 400 days, the change found to the second by halving.
- **The tab:** the search (a combobox: the arrows, Enter adds, Escape empties) over textcore.wasm's ranking — cities by name, other names,
  state and country; zones by their name, abbreviations ("IST" finds India, Israel and Ireland), English names ("Eastern Time") and offset
  ("UTC+5:30", "+9"), the zones of the largest cities first — each suggestion with its time there now; **sets** (Popular — the owner's
  seven, the first list —, Around the world, Stock markets, India & the world, Asia & Pacific, Europe & Africa, Americas) replace the list;
  move earlier / later, remove; **Undo** for an add, a removal or a set; **12 h / 24 h** (the browser's own way at first); **Look ahead**
  (−12 … +12 hours in quarter hours: every card at that time, its date, sun and day or night with it; "Back to now"). The list is kept while
  the page is open and carried in the address (`#/worldclock?c=new-york-us,london-gb,tz%3AEurope%2FLisbon&h=24` — a link opens that list;
  unknown ids left out); nothing is stored. Phones: one column, the sets in one row that scrolls sideways.
- **Lazy:** at open the tab's code (142 KB with the cities and tzdata's abbreviations) and mathcore (a small engine); textcore.wasm with the
  first focus of the search box (its index of 2,149 cities and the zones built then).
- **Measured:** the sun — 15,624 sunrises and sunsets of 161 cities on 49 days of 2026 – 2027, within 0.5 ms of astral, and the 150 days the
  sun stays up or down and the 4 without the event on that date the same; the clock changes — every change of offset of 2026 – 2027 in
  357 zones (389) to the second, as zoneinfo over tzdata 2026e gives it (the unit suite runs on Node's Intl; the e2e suite on Chromium's:
  New York, London, Sydney, Lord Howe's half hour).

### Magnifier — BUILT (potentials #100; owner, 21 Nov 2026; built 29 Nov 2026 — the first of group 3 of the suggested order)
(`magnifier` in `src/tools/magnifier.ts` + `.css`, the looks for a picture saved imgproc.wasm's `p_look`; unit `tests/unit/imgproc.test.mjs` (the
looks held to the CSS filters' formulas), e2e `tests/e2e/magnifier.e2e.mjs` 69.) The owner's words (potentials #100): "the phone's back camera (or a
PC's webcam) as a magnifying glass — zoom (the camera's own where the browser gives it), freeze the frame and move around it, high contrast,
inverted and yellow-on-black, the torch — medicine labels, bills, small print".
- **The camera:** Start asks for the back camera on phones, the webcam on PCs (a second webcam: Switch camera), up to 4K, its continuous focus
  where it has one — by its own getUserMedia, not the shared live camera (`livecam.ts` takes photos; a magnifier needs the camera's zoom and
  light on a running view). The screen is kept on while it runs (`screenOn`); refusals in words (`cameraError`); a camera that stops is said; one
  that answers after the tab was left is closed at once.
- **Zoom:** the camera's own zoom first (`applyConstraints({ advanced: [{ zoom }] })` where `getCapabilities()` offers it — Chrome on Android;
  from 1× up, an ultra-wide's 0.5× not used), digital beyond it (the picture scaled, up to 8× more, 40× in all); a webcam without its own zoom
  1 – 8×. Pinch, drag, Ctrl + the wheel (the wheel alone in full screen), the slider (logarithmic), − and +, the keys (+, −, the arrows, 0, F,
  L); the zoom in a badge ("2.5×"); the view held at the picture's edges.
- **The view takes the camera's shape exactly** (`--ar` / `--arn` from the frame; a phone turned gives the other shape): what is shown is the
  frame round the point chosen at the zoom, and Save gives exactly that.
- **Freeze / Live:** the frame kept in a canvas, zoomed and moved round; Live goes back to the camera.
- **Looks for reading:** Normal, High contrast (grey, the contrast raised round the middle), White on black, Yellow on black, Black on yellow; the
  contrast 1 – 4× (2× at first). On the screen by the browser's own filters (`grayscale(1) contrast(k) invert(1)`, a yellow layer multiplied); in
  a picture saved by imgproc.wasm's `p_look` — the same arithmetic (Rec. 709's grey, a table of 256). The look is kept while the page is open.
- **The light:** the camera's torch (`advanced: [{ torch }]`) where it has one (Chrome on Android); else, on a phone, a line says to use a lamp or
  the torch of the phone's quick settings.
- **Full screen:** the picture fills the screen (the Fullscreen API; an overlay where a page has none — iPhones) with a bar of its own: Freeze /
  Live and "Leave full screen" (Esc on a PC).
- **Save picture:** what is in view at the camera's own pixels (a 1280 × 720 webcam at 2× → 640 × 360), in the look shown, JPEG 92,
  `magnifier-YYYYMMDD-HHMMSS.jpg`; PCs download it; phones share it in the tap (to Photos), and where the browser used the tap up while the
  picture was made (Safari), "Share the picture" is a tap of its own.
- **The layout:** a wide screen (1,000 px and more): the controls beside the picture, all in sight; a phone: the zoom under the picture, Freeze,
  Light and Full screen in the bar at the foot (words only, three in a row); the words on how to use it give way to the picture while it runs.
- **Nothing at open:** the camera with Start, imgproc.wasm with the first picture saved in a look; leaving the tab closes the camera and lets the
  screen go. Nothing is stored or sent.
- **Measured** (e2e, a stand-in camera showing a known picture): the saved picture's size and its blocks where the view shows them, at 2× in the
  middle and moved; each look's pixels in the file and on the screen alike (within a few levels); the camera's own zoom to its 5× and digital
  beyond (10× = 5 × 2); a pinch from 80 to 160 px apart → 2×; the light on and off; Freeze keeping the frame while the camera's picture changes.

### Measure from a Photo — BUILT (potentials #80; owner, 21 Nov 2026; built 29 Nov 2026 — group 3 of the suggested order)
(`measure` in `src/tools/measure.ts` + `.css`, the references, units and words `src/lib/measure.ts` (no DOM), the engine `wasm/imgproc/measure.c` in
imgproc.wasm; unit `tests/unit/measure.test.mjs` 62, e2e `tests/e2e/measure.e2e.mjs` 51 (+ the camera sweep's entry); fixtures `tests/fixtures/measure/` —
five photos drawn through a pinhole camera, with `truth.json` (every corner's place in the photo, every object's size in mm), made by `python3
scripts/make-measure-photos.py`.) The owner's words (potentials #80): "an A4 sheet or a bank card (85.6 × 54 mm) in the picture → tap its corners →
measure anything in the same plane — a window, a wall, a sofa, a TV — straightened by one homography".
- **The references** (`REFS`): A4 (ISO 216: ±2 mm), a bank card, Aadhaar, PAN or driving licence (ISO/IEC 7810 ID-1, 85.60 × 53.98 mm), US Letter, A5,
  the ₹500, ₹200 and the new series' ₹100, ₹50, ₹20 and ₹10 notes (RBI's sizes, ±1 mm), floor tiles of 600 and 300 mm, or a size of one's own; each
  with its tolerance, which goes into every measurement's range. The choice is kept while the page is open.
- **Finding it:** with each photo the Doc Scanner's page finder (DocCornerNet, else the paper's outline) — taken only when its corners make the
  reference's shape within 12 % (a window is no A4 sheet) and cover 0.05 – 70 % of the photo; else **one tap inside the reference** finds it
  (`p_seed_quad`: on a copy at most 1,024 px long, the region of the tapped colour that stays inside the edges round it — no pixel on a step steeper
  than the level's —, grown at five levels; its holes filled (the print on a sheet, a card's chip and number); the largest quadrilateral with its
  corners on the region's hull; the region that fills its quadrilateral best and is largest; a region that runs off the photo — a wall, a table —
  is none); a tap that finds nothing is the first of four corners; **"Tap its corners"** asks for the four corners only.
- **Snapped to its own edges** (`p_snap_quad_in`): along each side, samples every 3 px, each profile averaged over five lines along the edge (±1.2
  px); which way the reference's own edge steps (lighter or darker inwards) by a vote of the first strong step from inside; then each sample's
  strongest step that way, to a fraction of a pixel (a parabola); a line through them (least squares, then again without the points far from it);
  the corners where the lines meet. A tile's own edge, not the far side of the joint round it; a sheet's edge, not the print beyond it. A little way
  round (four pixels of the 1,024-px copy) a reference found from a tap; 0.8 % of the photo's longer side round corners found or tapped. The
  snap reports its points' scatter about their lines: **how surely the corners are placed** = 5 × that scatter ÷ √(points an edge), at least a
  quarter pixel (`cornerSigma` — on rendered photos of a printed sheet, sharp and soft, with a phone's noise, the corners' real error was 0.8 – 2.5 ×
  2·rms/√points; the unit suite holds it: over nine photos the RMS error is 0.72 of the sigma said, no photo above 1.23).
- **Which way round it lies** (`p_rect_shape`, Z. Zhang and L.-W. He's whiteboard method): the ratio of its two sides from its four corners and the
  lens — the photo's own focal length from its EXIF (FocalLengthIn35mmFilm), else found from the corners —, so an A4 sheet lying across is read as
  297 × 210; its shape against the reference's said when 8 % off ("check that they sit on its corners …"); "Turn it" for the other way round.
- **Measuring** (`p_measure`): every point tapped maps onto the surface by the one homography from the reference's corners to its rectangle (mm;
  Hartley-normalised, double precision; a point beyond the surface's horizon is "not on the reference's surface"). **Length** (two taps), **Width ×
  height** (four corners: each side the mean of the two opposite ones, the diagonal — and, where it has a screen's shape (4 : 3, 3 : 2, 16 : 10, 16 :
  9, 18 : 9, 19.5 : 9, 21 : 9, within 3 %) and size (≤ 122″), "a 55″ screen"), **Area** (tap round it; the first corner again, or "Close the shape";
  its perimeter). **Each with its 95 % range**: the reference's corners (by `cornerSigma`, or 0.4 of a screen pixel where placed by hand), the points
  (0.4 of a screen pixel at the zoom they were placed at, at least a pixel) and the reference's size (its tolerance) jittered 400 times from a fixed
  seed, the range read from the 2.5 and 97.5 % points (a few jitters that tip the surface past its horizon would swamp a mean square); wider than a
  quarter of the value, or past the horizon in one jitter in twenty: "too uncertain — it could be anything from … to …: put the reference nearer
  what you measure, come closer, or use a larger reference".
- **The tab:** a photo (or the camera; drop, paste) at most 4,096 px long; the photo on a canvas the shape of the photo, the reference outlined in
  yellow with its size ("A4 sheet: 297 × 210 mm"), each measurement in its colour with its value; **drag a point** (a loupe four times as large beside
  the finger), a tap on a point places a new one there (handles lie close together on a phone); zoom by pinching, Ctrl + the wheel, − / + and "Whole
  photo"; the keyboard: a crosshair moved by the arrows (Shift: further), Enter places a point or picks up the one under it, Escape, + / −, 0; units
  cm, m, mm, feet and inches, inches (kept while the page is open); the list — each measurement, its range ("95 % sure: width ± 6.4 cm, height ± 3.8
  cm · diagonal 180.6 cm"), Remove; **Save the picture** (the photo at its own size with the reference and the measurements drawn on it,
  `<photo>-measured.jpg`; phones share it in the tap, else "Share the picture"); **Draw it straight** (the surface round the reference and the
  measurements as seen square on, ~2,000 px, with a scale bar — `p_plane_warp`; at most 25 × the reference's size from it; saved as
  `<photo>-straight.jpg`); **Copy the measurements** (text). Phones: Length, Width × height and Area in the bar at the foot. The line under the photo
  says what to tap next. Nothing is stored or sent. **Lazy:** at open the tab's code (27 KB, 2 KB of styles); imgproc.wasm, metacore (the EXIF) and
  the page finder (its worker, ONNX Runtime and DocCornerNet) with the first photo.
- **Measured** (the photos drawn through a pinhole camera, the truth the scene's millimetres): the surface's points from 200 random views back within
  µm a metre; on the five photos — a window (1,200 × 1,350 mm) beside a small A4 sheet on a cream wall, a phone beside a large sheet on a desk, a
  book's area beside a bank card on a wooden table, a 55-inch TV beside a sheet lying across, a rug beside a 600-mm tile — the reference found from a
  tap and snapped within 0.04 – 0.42 px, which way round it lies right, every object's size inside the range given and within 0.5 % (the window
  1203.9 × 1351.5 mm, the TV a 55″ screen); in the browser the same through taps at the page's resolution, within 2 % (a phone's whole-photo view
  too); the page finder takes the large sheet by itself and leaves the small one to a tap.

### Everyday timers and randomness — as built after the Nov 2026 bug hunt
(`src/tools/everyday.ts`; e2e `stopwatch` 21, `countdown` 44, `pomodoro` 37, `interval` 23, `dice` 21, `coin` 18, `rng` 37,
`picker` 18, `teams` 18; docs/BUGHUNT.md tabs 157 – 165, docs/WASM-AUDIT.md 154 – 155.)
- **The timers ring in a background tab.** `runner()`: a frame loop while the tab is shown (the display), **one timeout
  per planned end, all set when the run starts or its plan changes** (none chained — Chrome runs a timeout set by a
  timeout only once a minute after five minutes in the background), a 1 s interval (the tab's title; the catch-up after
  a sleep) and the moment the tab is shown again. Steps end at their **planned** times (the next begins when the last was
  due); several ended at once (a sleep) → one beep, for the last. **`timerNow()`** = performance.now() + the time the
  computer slept (the wall clock running ahead by more than a second; performance.now() and the timeouts stand still
  in sleep on macOS and Linux). The screen wake lock is asked for again whenever the tab is shown and let go at once if
  it arrives after a Pause. The alarm's AudioContext is opened in the Start tap (Safari) and closed on leave; the
  end-of-run alarm follows the last step's double beep. The tests switch frames and our interval off to stand for a
  background tab, and lag performance.now() behind the wall clock for a sleep.
- Countdown: at most 99:59:59 (said); title "mm:ss · Countdown" also in the background, "Time’s up · Countdown". Pomodoro /
  Interval: title "mm:ss · step"; **a setting changed during a run keeps the run** — the step being timed stays with the
  time spent in it (made shorter than that: it ends now, the next starts whole), a step no longer in the plan gives way
  to the one at its place, a timer not yet started shows the new plan from step 1; presets (Tabata …) start over.
  Interval: "Get ready" 0 – 60 s (0 leaves it out). Stopwatch: no empty lap from a second Lap while stopped.
- Randomness: Dice and Coin use **libsodium.js** (`randombytes_uniform`; Coin fetches it with the first flip, Dice rolls
  at open); Random Number, Picker and Teams **crypto.wasm** (the same routine plus draws without repeats and shuffles).
  Random Number: ranges up to 2⁵³ (above 2³² three draws give 53 bits, drawn again in the incomplete last block),
  numbers beyond ±(2⁵³ − 1) refused, empty boxes asked for. Teams: once there is more than one line a line is one name
  ("Sharma, Rahul"); a single line is split at its commas; a count of 0 / empty is asked for. Coin: the spin restarts on
  every flip (Web Animations; none with reduced motion).

### Device tabs — as built after the Nov 2026 bug hunt
(`src/tools/device.ts`, maths `src/lib/sensors.ts`; unit `tests/unit/sensors.test.mjs` 25; e2e `webcam` 27, `mic` 26,
`speaker` 30, `keyboard` 25, `pixels` 19, `touch` 18, `screen` 18, `level` 26, `compass` 22, `soundmeter` 18, `ruler` 17;
docs/BUGHUNT.md tabs 166 – 176, docs/WASM-AUDIT.md 156.)
- **Camera and microphone:** `mediaGate()` per tab — the newest getUserMedia request wins, a stream that arrives for an
  older request or after the tab was left is stopped at once; errors in words (`mediaError`: denied, none, gone, busy);
  a device that stops by itself is said. Microphone and Sound Meter open their AudioContext in the tap (Safari).
  Microphone: one 5 s recording at a time, no playback after the tab was left. Fake media in the suites:
  `tests/e2e/_media.mjs` (`__gumError`, **`__gumDelay`** for a permission question still open).
- Dead Pixel Test: without full screen (iPhones) a tap on the last colour ends the test (the hint says so); the
  resting mouse pointer hides. Ruler: the calibration is kept in device pixels — a browser zoom keeps the ruler's size
  (resize + a resolution media query), with a note. Dice: the roll in words for screen readers (`.sr-only`, announced);
  Random Number, List Picker and Team Splitter announce their results.
- Speaker: every stop is a 20 ms fade; the sweep fades in and out. Keyboard: the main block (78 keys, "n of 78 keys
  tested"), the navigation keys and the number pad; keys on no drawing named; held keys released when the window loses
  the focus. Screen Info: refresh rate = 1000 ÷ the median gap of 60 frames' time stamps; Windows by its client-hint
  number (13+ → Windows 11, `platformName`); WebGPU "Available" only with an adapter; the table at once, the rate after.
- **Compass:** `headingOf(alpha, beta, gamma, angle)` — the heading of the screen's top (in landscape a side of the
  phone: `angle` from `window.orientation`, else `screen.orientation.angle`), or of the back camera when the phone is
  within 30° of upright; iPhone: `webkitCompassHeading` + the screen's angle. Magnetic north on both (Safari's heading
  is magnetic too). **Level:** `screenTilt(beta, gamma, angle)` turns the tilt to the screen's axes; the numbers are
  "left–right · front–back". **Sound Meter:** levels kept in dB of full scale, the offset added when shown (min / avg /
  max move with it); avg = the energy average (Leq); unweighted, said.

### Audio Recorder — BUILT (`src/tools/audio.ts`, shared UI `src/lib/audioui.ts`; e2e `tests/e2e/audio.e2e.mjs` 21)
Record the mic (MediaRecorder: Opus/WebM, AAC/M4A on Safari; 128 kbps) with pause/resume, big timer, live level meter
with clip mark and a scrolling waveform; microphone picker; "voice clean-up" (browser echo/noise/AGC) on by default,
optional stereo; Screen Wake Lock while recording (phones). Or open any audio/video file the browser can decode.
Waveform trim editor (peaks from audio.wasm; drag either edge, or type Start/End seconds; "Whole recording"), play
the selection with a playhead. Clean up: normalise (loudest point to −1 dB) and 0.3 s fades. Save as **MP3** (own
LAME 4.0 wasm: 64/128/192/320 kbps CBR or VBR V2, with the LAME/Info tag), **WAV** 16-bit (own C), or **Original**
(the recorded codec cut by packet copy with mediabunny — no re-encoding, and MediaRecorder's missing duration is
fixed; WAV/FLAC originals keep their real sample rate). Volume/fade changes need MP3 or WAV (explained in a toast).
`recorder()`, `waveEditor()`, `savePanel()` and `copyTrim()` are reused by Noise Remover and Pitch & Speed.
**As built after the Nov 2026 bug hunt** (e2e 23): **files are decoded at their own rate** (`decodeAudio` in
`src/lib/audio-client.ts`: mediabunny reads the rate from the headers, an OfflineAudioContext of that rate decodes — a
plain AudioContext resamples to the device's rate; shared by every audio tab); the newest file or recording wins;
microphone errors in words (busy, unplugged — the next try takes the default —, blocked). **16-bit WAV round trip:**
Chromium reads 16-bit PCM as s ÷ 32767 above zero and s ÷ 32768 below, Firefox and Safari ÷ 32768 for both;
`int16Asymmetric()` finds the rule once (one sample decoded) and audio.wasm's writer inverts it (`a_wav` flag), so a
file opened and saved unchanged keeps every sample (the suite compares exactly). Under heavy parallel load in one
headless browser Chromium's MediaRecorder has been seen to ignore `pause()` (docs/BUGHUNT.md, tab 147); the harness
re-runs the suite alone.

### Video Compressor — BUILT (`src/tools/video.ts`; e2e `tests/e2e/video.e2e.mjs` 16)
Engine: the browser's own encoders/decoders through **WebCodecs** (compiled C++ in the browser, hardware where
available) + **mediabunny** for demux/mux (MP4 out, fast-start). A pure-wasm encoder (x264/libaom/ffmpeg.wasm) is
10–50× slower on phones and needs no less code; WebCodecs is the standard, hardware-accelerated path, so it is the
engine here (§3a). Open MP4/MOV/WebM/MKV → info (size, length, resolution, fps, codecs, bitrates) + preview.
"By quality" (High/Medium/Small = 0.10/0.06/0.035 bits per pixel per frame, AV1 × 0.65, never above 90 % of the
original bitrate) or "To a size" (WhatsApp 16 MB, Email 25 MB, Discord 10 MB, 8/50 MB, custom): bitrate = target ×
0.96 / duration − sound; if the encoder overshoots it re-runs up to twice at a scaled bitrate; impossible targets are
explained. Resolution caps by the short side (2160…240p, even sizes), fps cap 30/24, H.264 (plays everywhere) or AV1
(offered only if the browser can encode it). Sound: kept by packet copy when MP4 accepts it (AAC/MP3/Opus — no quality
loss; Chromium on Linux has no AAC encoder), re-encoded (64 kbps) or removed; Vorbis from WebM is re-encoded. Result:
size + % saved, player, Download/Share; cancel. Tests: clip.mp4 (H.264/AAC) → smaller, avc1 + mp4a copied, 640×360,
3 s, decoded frame at 1 s matches the original; 240p no sound (426×240, 1 track); 150 KB target; impossible target;
AV1 (av01) frame match; WebM VP8/Vorbis → H.264 + re-encoded sound; phone layout.
**As built after the Nov 2026 bug hunt** (e2e 30; docs/BUGHUNT.md tab 150, docs/WASM-AUDIT.md 147): **the sound of the MP4
is AAC everywhere** — AAC and MP3 are copied as they are, any other sound (Opus, a WebM's Vorbis — which mediabunny would
put into the MP4 as it is) becomes AAC at its own bitrate (128 – 256 kbps), "Smaller" is AAC 64 kbps; where the browser
has no AAC encoder (Linux Chromium, Firefox) **@mediabunny/aac-encoder** (libavcodec's AAC in WebAssembly, 1.1 MB) is
fetched for it (`ensureAac` in `src/lib/aac.ts`; ffprobe reads every result back in the suite). "To a size" never goes
above the original's own bitrate (a target above the file's size made it bigger; the result says it was already
under); a target of 0 is refused; the target is named as chosen ("50 MB"); a run keeps its own file and a new file
ends it; Cancel works between the size mode's retries; the newest file wins.

### Slideshow Maker — BUILT (`src/tools/slideshow.ts`; e2e `tests/e2e/slideshow.e2e.mjs` 20 + `slideshow-whole.e2e.mjs` 21)
Photos (our loader: HEIC, EXIF orientation, downscaled to the output size) + optional music → MP4. Frames composed
on an OffscreenCanvas at 30 fps: crossfade (≤ 0.8 s, fade in/out from black), gentle zoom/pan (Ken Burns, on by
default), "Fill" (cover) or "Fit" with a blurred background (a 24 px copy stretched — works on Safari without
`ctx.filter`); shapes 16:9 / 9:16 (phones default) / 1:1 / 4:5 at 1080p or 720p; 1–10 s per photo or "fit to the
music". WebCodecs via mediabunny `CanvasSource` (H.264, else VP9/AV1, QUALITY_HIGH, key frame every 2 s); music looped
or cut to the length with 0.4 s fade-in / ≤ 2.5 s fade-out (our audio.wasm), AAC or Opus (no AAC encoder on Linux
Chromium). Reorder (◀ ▶), remove, live preview with music, progress + cancel, Download/Share. Tests: 3 real photos +
660 Hz MP3 → H.264 1280×720, 6 s, music track; the photo on screen at 1/3/5 s is the right one (diff 6–11 vs 57–75 for
the others); reorder; 9:16 → 720×1280; fit to music → 2 s; music frequency; phone defaults to 9:16.
**As built after the Nov 2026 bug hunt** (e2e 19; tab 151): the music is AAC everywhere (`ensureAac`; it was Opus where
the browser has no AAC encoder); a video is made from a copy of the photos and settings taken when it starts (a photo
removed meanwhile is closed afterwards — drawing it failed the video; a shape changed halfway changed the rest); the
newest music wins.
**Whole pictures (to-do #19; owner, 26 Nov 2026: "none of the pictures get cut at all … the original pictures in their
full, original uncut form") — a third look beside Fill and Fit, which stay exactly as they were:** every photo is entire
on screen for all its time (`placement` in `src/lib/slideshow-geom.ts`): fitted inside the frame, the gentle zoom from
92 % of the fitted size up to it (never past it), the pan only within the room left beside the photo; around it the
blurred photo, black, white or any colour (the start and the end fade from and to that colour); the thumbnails whole
too. Unit `slideshow-geom.test.mjs` 12 (46,000 placements — 8 video shapes × 8 photo shapes, zoom on and off, every frame
of 10 s: inside the frame, the shape kept; Fill and Fit equal to the formula they always had); e2e `slideshow-whole` 21 (a
4 : 1 panorama, a 1 : 3 strip and a square with a coloured square in each corner, made into videos of all four shapes:
the four squares whole in every frame read, from the first to the last frame of each photo; the colour around; the
control — Fit with the zoom, unchanged, cuts the panorama, and the check sees it).

### Best Shot from a Video — BUILT (potentials #99; owner, 21 Nov 2026; built 4 Dec 2026 — the first of group 4 of the suggested order)
(`bestshot` in `src/tools/bestshot.ts` + `.css`, the moments' order `src/lib/bestshot.ts` (no DOM), the frames read `src/lib/vframes.ts`, a frame's and a face's
sharpness imgproc.wasm's `p_sharpness` (`wasm/imgproc/video.c`); unit `tests/unit/bestshot.test.mjs` 81 (+ the sharpness in `imgproc`), e2e
`tests/e2e/bestshot.e2e.mjs` 54; fixtures `tests/fixtures/bestshot/` — the astronaut's portrait with its eyes painted shut or its smile painted neutral in
known seconds (only the painted parts softened), frames blurred where the camera "shook", every frame's number drawn at its bottom right, `truth.json` —
made by `python3 scripts/make-bestshot-videos.py`.) The owner's words (potentials #99): "a short video of kids, pets or a moment → the sharpest frames
where every face has its eyes open (and smiles, if asked) → full-size photos".
- **Reading the video** (`src/lib/vframes.ts`): mediabunny takes the file apart (MP4, MOV, WebM, MKV — refused in words: no video, no video in it, a
  kind this browser cannot decode), the browser's WebCodecs decode it, mediabunny's CanvasSink draws each frame upright (a phone's rotation applied)
  at 960 px on its long side. **Moments:** windows of a quarter of a second (`windowOf`: longer in a long video — at most 240 moments; a video longer
  than 15 minutes read to that point), every frame of a window looked at (above 12 frames a window: ten spread across it, `sampleTimes`), its
  sharpest frame (at 480 px) kept as the window's moment. Progress and **Stop** (the moments read so far).
- **Each moment's faces:** MediaPipe's Face Landmarker (the Passport tab's model, IMAGE mode, up to 8 faces, its blendshapes) on the 960-px frame and
  — until three frames show they add nothing — on four overlapping quarters (its own face finder misses faces under about a tenth of the frame; a face
  cut by a quarter's inner edge is the whole frame's): each face's box, **eyes shut** (the larger of eyeBlinkLeft / Right; shut from 0.5),
  **smile** (mouthSmileLeft / Right; from 0.5) and **its own sharpness, measured at one scale** (the face made 160 px on its long side by OpenCV's
  area resize: a face near the camera and one far from it compare).
- **How sharp** (`p_sharpness`, own C): the variance of the Laplacian of the luma (Pech-Pacheco et al., 2000 — the autofocus measure most
  comparisons rank first), compared only within one video. **How sharp against the sharpest** (`rel`): a moment's (its faces', where the video has
  faces) against the 90th percentile of the video's moments — one noisy frame does not set the scale: Sharp from 0.6, Fairly sharp from 0.3, Soft
  below (blur takes the measure down fast: a shaken frame keeps 1 – 10 %).
- **The order** (`score`): the faces the video usually shows (`usualFaces`: the most that a fifth of its moments have); **flawless moments first** —
  every one of those faces there, every pair of eyes open, not soft —, and when **"Smiles too"** is on, those where every face smiles before the other
  flawless ones; then the rest. Within each: how sharp (its place among the moments, the faces' own weighing 70 %) × what is wrong with it — a pair of
  eyes shut × 0.3 each, a face missing × (n / N)^1.5, the eyes' scores a little (more open, better), no smile × 0.4 – 1 when asked. **The picks**
  (`pick`): the best 3 – 12 (6 at first), at least 0.6 s apart (more in a long video: a third of each pick's share, at most 5 s) — a moment and the
  frame beside it are one photo.
- **The tab:** a video (chosen or dropped; nothing at open) → progress ("Reading the video: 0:04.2 of 0:08.0 · 2 faces in view") → **The best
  moments** — a card a pick, its rank, the frame with each face outlined (green: open, red: shut), its time and its words ("Both pairs of eyes open ·
  Both smiling · Sharp", "1 pair of eyes shut", "1 of 2 faces"), **Save photo**; **Every moment** — a bar a moment (the higher, the better a photo;
  the picks in the accent colour, shut eyes red) and a slider through them all (its spoken value: the time and the words), the moment shown large,
  **Save this moment**; **Save all (.zip)** (`<video>-best-shots.zip`). How many photos and "Smiles too" are kept while the page is open (nothing
  stored).
- **The photos:** the frame of the moment decoded again **at the video's full size, upright** (mediabunny's CanvasSink at its own size), MozJPEG at 92,
  named `<video>-0m02.4s.jpg` (`photoName`: rounded to the tenth before it is written — 59.97 s is "1m00.0s"). A PC downloads one photo or a .zip; a
  phone shares them (ten at a time), and where the browser used the tap up while the photos were made, "Share the photo(s)" is a tap of its own.
- **Lazy:** at open the tab's code (14 KB, 1 KB of styles); mediabunny, imgproc.wasm, MediaPipe and its face model with the first video, the codec
  worker with the first photo, fflate with the first .zip. Leaving the tab closes the video and lets every picture go.
- **Measured** (e2e, the videos' truth): the group video (two faces, 8 s) read in about 5 s here — each second's moments as the truth says (one pair
  shut, both shut, a face gone: every moment), the first pick in the best second, no pick with shut eyes, "Smiles too" putting the neutral mouths after
  the smiling ones; **every saved photo the very frame of its moment** (its number read back) at 960 × 540, within 3 of 255 of the native FFmpeg's
  decoding of that frame; the phone's video (stored across, shown upright) saved 540 × 960 upright; no face: the sharp second first.

### Video Face Blur — BUILT (potentials #17; built 4 Dec 2026 — the second of group 4 of the suggested order)
(`faceblur` in `src/tools/faceblur.ts` + `.css`, the tracks `src/lib/facetrack.ts` (no DOM), the frames read `src/lib/vframes.ts` (Best Shot's), the covers
imgproc.wasm's `p_face_cover` (`wasm/imgproc/video.c`); unit `tests/unit/facetrack.test.mjs` 46 (+ the covers in `imgproc`), e2e `tests/e2e/faceblur.e2e.mjs` 63;
fixtures `tests/fixtures/faceblur/` — copies of the astronaut's portrait moving through a still scene (one walking across and growing, one walking out at the
side, a small one coming in at the top), a phone's video stored across and shown upright, one without a face, with sound (AAC, Opus); every frame's number
at its bottom right; `truth.json` — every frame's face boxes and each person's whole box — made by `python3 scripts/make-faceblur-videos.py`, BT.709 and
tagged so.) The owner's words (potentials #17): "Blur every face (or chosen ones) through a whole video before sharing".
- **Finding the faces:** the frames read upright by mediabunny and WebCodecs at 960 px on their long side, about 15 a second; MediaPipe's **BlazeFace**
  (the Blur & Redact tab's model) on the whole frame (a face 0.5 sure and more), on its four overlapping quarters (0.6 of each side; 0.6), once a second
  on tiles of a third and a quarter of the frame's short side (0.65 — the model misses faces under about a tenth of what it looks at), and on a window
  three times the size of each small face being followed (0.55); a face cut by a tile's inner edge left to its neighbour; one face found twice (boxes that
  overlap by a third, or share 40 % of the smaller) kept once, the surer.
- **Following them** (`Tracker` in `src/lib/facetrack.ts`): each face found joined to the track it continues, the best match first — boxes that overlap
  (IoU 0.15 and more), else where the track was going (its move measured over a quarter of a second, at most half a second of it carried on), within
  three quarters of a face's size and of a like size —, else a new track; a track not seen for a second ends. **A face found surely** — on average 0.75
  sure, or once 0.88 (BlazeFace gives a face 0.85 – 0.99; a dark visor, a printed patch, a row of black and white blocks 0.55 – 0.81) — is covered;
  the others are listed as "maybe", folded away, not covered unless switched on.
- **Where a cover goes at every frame** (`boxAt`): the face's box interpolated between sightings (gaps up to a second), and **carried on along its move
  0.3 s before its first sighting and after its last — 0.6 s where it comes or goes at the frame's edge** (a face leaving the frame is lost by the
  model before it is gone: about 65 % of it still in the frame) —, the move measured over a quarter of a second (one box a little off is not magnified),
  the box grown by half its size a second carried; **the cover** (`coverOf`) an oval through the box's corners — 0.75 of its width and 0.85 of its height
  each way, raised a tenth (the model's box stops at the brow; the hair above it is the face's too). Measured on the test videos: the box the model
  gives is 0.78 × 0.70 of the face from its fringe to its chin; the oval holds that face whole.
- **Covering** (`p_face_cover`, own C): the oval **blurred** (a Gaussian of 0.3 of its radius, twice), **pixelated** (blocks of a 3.5th of its radius,
  the grid at a place of its own and each block's colour moved by up to ±12 — one seed a face, so its grid stays put from frame to frame) or **black**;
  a soft edge of a fifth of its radius beyond it. Painted onto each frame drawn upright on a canvas.
- **The video made:** mediabunny's Conversion — every frame through the covers, H.264 by WebCodecs (the graphics card's where there is one) at 1.15 × the
  original's bitrate (600 kb/s at least), upright (a phone's rotation drawn into the frames, no rotation tag), MP4 with its index at the front; the
  sound copied as it is where an MP4 holds it (AAC, MP3), else made AAC at its own bitrate (128 – 256 kb/s; `ensureAac` where the browser has no AAC
  encoder). Colours as the browser draws them (BT.709; a phone's HDR video comes out SDR — the frames are drawn on a canvas).
- **The tab:** a video (chosen or dropped; nothing at open) → "Finding the faces: 0:02.4 of 0:06.0 · 2 faces in view" and **Stop** (the faces found so
  far, said) → **The video** — the preview with each face's oval drawn over it (shaded: covered; dashed: kept, "not covered"), a tap on a face switches
  it — and **Cover with** Blur / Pixelate / Black; **The faces found** — a card a face: its picture (its largest sighting), the seconds it is seen
  ("0:02 – 0:06"), a **Cover** switch, **Show** (the preview at that moment); "3 faces found · all covered", **Cover all** (the sure ones), **Cover
  none**; **Maybe not faces (n)** folded; no face: "No face was found in this video — nothing to cover." **Cover the faces and make the video** →
  progress, Stop → **The video with the faces covered** — the video, "663 KB · all 3 faces blurred · made in 1.6 s", **Download** (PCs;
  `<video>-faces-covered.mp4`) or **Save** (phones: the share sheet); a choice changed afterwards says so ("make the video again"); a new video ends a
  making under way. The cover kind is kept while the page is open; nothing is stored or sent.
- **Lazy:** at open the tab's code (18 KB, 1 KB of styles); mediabunny, imgproc.wasm, MediaPipe and BlazeFace with the first video; the AAC encoder only
  for a sound an MP4 does not hold where the browser has none. Leaving the tab ends a conversion, closes the video and lets every picture go.
- **Measured** (e2e, read back frame by frame by the native FFmpeg against the original): the walking video (6 s, three people) — the three found, each
  one track, the "maybe" ones none of them; every face's oval (the fringe to the chin) covered in every frame it is in: blurred, at most 9 % of its fine
  detail left (the correlation of the detail, the luma less its 5 × 5 mean, with the original's), pixelated 20 %, black a mean luma of 16; the still scene
  round the people kept (every 16-px block with detail keeps 83 % of it and more); every frame there and in order (their numbers read back); the sound
  copied packet for packet; a face switched off keeps 96 % of its detail while the others stay covered; the phone's video made upright, its Opus made
  AAC (the same tone). Found in about 14 s here (6 s of video, one thread of a headless browser), made in about 1.5 s.
- **Not found** (the model's limits — look at the preview before sharing): faces turned to a profile or away, under a mask or a visor, very small ones in
  the distance (the smallest face of the test videos, 37 px across at 960 px, is found in every frame looked at); a stretch of a second or less without a sighting is
  covered all the same (interpolated), a longer one only round it.

### Lecture Video → Slides (PC) — BUILT (potentials #85; owner, 21 Nov 2026; built 5 Dec 2026 — the third of group 4 of the suggested order)
(`lecture` in `src/tools/lecture.ts` + `.css`, the slides found `src/lib/slides.ts` (no DOM), the frames read `src/lib/vframes.ts` (Best Shot's), the
signatures and their comparing imgproc.wasm's `p_slide_*` and `p_trim_dark` (`wasm/imgproc/video.c`); unit `tests/unit/slides.test.mjs` 92, e2e
`tests/e2e/lecture.e2e.mjs` 112; fixtures `tests/fixtures/lecture/` — a lecture with the speaker in a corner, a slide built up in three steps, a fade, a
mouse pointer, a slide shown again; a meeting's layout with the speaker in a band beside the slides moving now and then and black bars; 4 : 3 dark slides
with the camera cutting away to the speaker for 10 s; a talking head — with `truth.json` (which slide is shown when) and `slides/<id>.png` (each slide as
drawn), made by `python3 scripts/make-lecture-videos.py` (needs numpy and the native ffmpeg).) The owner's words (potentials #85): "drop a recorded class
or webinar → each slide caught once when it changes → a searchable PDF of the slides (and their text as .txt)" — PC (long videos).
- **Looking at the video:** mediabunny takes the file apart (MP4, MOV, WebM, MKV — refused in words: no video, a kind this browser cannot decode), the
  browser's WebCodecs decode it, and the frames are drawn upright at 512 px on their long side **twice a second** (each half second's middle; once a
  second beyond an hour; the first 4 hours of a longer video, said) — `canvasesAtTimestamps`, the frame shown at each time. Each frame's **signature**
  (`p_slide_sig`): cells of 8 px, each its mean brightness and its detail (the steps between pixels inside the cell — not across its edge: a cell next
  to a changing one keeps its own). Progress and **Stop** (the slides up to there).
- **What is left out** (`analyse`): **a camera's stretches** — three pairs of frames running and more, each with over 30 % of the whole picture
  changed (the lecture cutting away to the speaker, a film) — are left out of what is counted; **what changes on its own all through** (`p_slide_moving`:
  a cell changed in over half the pairs, or again right after changing in 3 pairs and more (5 % of them in a long video) — a speaker's picture in a
  corner or a band, a clock; the box of each piece of them filled where the piece fills half of it — a speaker's plain wall changes little —, one cell
  round them); **black bars and a speaker's band along a side** (`p_slide_area`: edge rows and columns dark and flat all through — no cell brighter than
  24 or with detail above 6 — or four fifths moving, cut off: the slides' rectangle); at full size what is left of a bar inside a cell trimmed
  (`p_trim_dark`).
- **Finding the slides:** where more than 1 % of the slides' cells change between two frames the slide changes (`p_slide_pairs`); a stretch of fewer
  than two frames between is a transition (a fade, a slide flying in); a stretch split where it drifts 2 % from how it began and stays there (a slide
  written on slowly); a piece with detail in under 0.3 % of the cells a blank screen (black between two parts, a white fade) — no slide; pieces side by
  side that look alike (under 1 % of the cells differing), at most a moment between them (a pointer's quick pass, a flicker), one piece. **A slide that
  builds up** — a look that only adds to the one before (three quarters of what changed gained detail on the slide's plain ground, at most 5 % lost
  it) — is that slide a step further: kept at its last step ("built up in 3 steps"; a switch). **A slide shown again** — a piece that looks like a
  slide seen before — is kept once, where it was first shown, with both times (a switch). The stretches that kept changing 10 s and more (a camera, a
  film, a demonstration) are said: nothing is taken from them. Whole camera or film: "The whole picture keeps changing — a camera or a film, not
  slides."; a dark video: said.
- **Each slide's picture:** the frame most like the slide's final look (`p_slide_dist` against the median of its frames — **no mouse pointer or
  notification passing over it**; on a tie the later), decoded again **at the video's full size**, cut to the slides' area, JPEG 90.
- **Its text** (a switch, on): the picture with the speaker's cells painted white (they would read as letters), made at least 1,080 px tall (at most
  2.5 ×), read by the OCR tab's reading path (Tesseract, the language chosen — English, French, Spanish, German or mixed) **as one block and as a page,
  the better reading kept** (`layout: 'both'` — laid out as a page Tesseract dropped a one-word title on a dark band; read as one block it reads two
  columns across).
- **The tab:** a video (chosen or dropped; nothing at open) → "Looking at the video: 0:42 of 1:10" → **The slides**: "6 slides found in 1:10 of video ·
  2 build-up steps folded into their slides · 1 slide shown again, kept once · the speaker's picture left out"; the stretches that kept changing; a card a
  slide — "Slide 3", **its times as buttons** (each plays the video from there), "built up in 3 steps", **Keep**, its picture, its text (folded under its
  first line), Save picture; the video under them. A choice changed finds the slides again from the signatures kept — the video is not looked at again,
  a picture or a text already made not made again. **Downloads** (the slides kept): **Save PDF** — a page a slide, 960 pt wide (a widescreen slide's
  13.33 in.), the picture at its pixels, **its text an invisible layer** (the Make PDF Searchable tab's `textLayer` + `stampPage`: search, select and copy
  in any reader), **a bookmark a slide** ("Slide 3 · 0:22 — The light reactions"), titled after the video — `<video>-slides.pdf`; **Save text (.txt)** —
  each slide's number, times and text, CRLF; **Save pictures (.zip)** — `<video>-slide-01.jpg` …. The choices are kept while the page is open; nothing is
  stored or sent.
- **Lazy:** at open the tab's code (18 KB, 1 KB of styles); mediabunny and imgproc.wasm with the first video, Tesseract with the first slide read, MuPDF
  with the PDF, fflate with the .zip. Leaving the tab ends the work, closes the video and lets every picture go.
- **Measured** (unit on the four videos read by the native FFmpeg; e2e in the browser): every slide found once, when it is shown as truth.json says (to a
  step), its picture the slide it should be (the nearest of the drawn slides, within 8 of 255) — the pointer's slide pictured without the pointer, the
  slide built up in three steps one slide, the slide shown again once with its two times; the speaker's corner and band left out and nothing of the slides
  with them; the dark 4 : 3 slides cut from their bars, the camera's stretch said; a talking head no slides; each slide's title and 85 %+ of its words
  read; the PDF read back by MuPDF (6 pages of 960 × 540 pt, each page's text its slide's, a bookmark a slide leading to its page); the 70-s lecture
  looked at, pictured and read in about 21 s here (one thread of a headless browser).

### Subtitle Sync — BUILT (potentials #64; owner, 21 Nov 2026; built 5 Dec 2026 — the fourth of group 4 of the suggested order)
(`subsync` in `src/tools/subsync.ts` + `.css`, its worker `src/workers/subsync.worker.ts`, its helpers `src/lib/subtitles.ts` (no DOM), the engine
`wasm/subsync` → **subsync.wasm** (Rust, 0.63 MB; binding `src/wasm/subsync.ts` — §5.1x); unit `tests/unit/subsync.test.mjs` 164, e2e
`tests/e2e/subsync.e2e.mjs` 75; fixtures `tests/fixtures/subsync/` — three minutes of LibriSpeech readings made an "episode" (a video with its sound, and its
sound alone with an 18-s advert put in) with its subtitles in five formats; the same subtitles 4.25 s late, at PAL speed, 3.1 s early in Windows-1252 with
CRLF, in UTF-16, and a French translation in time; `truth.json` says where every line belongs — made by `python3 scripts/make-subsync-fixtures.py`; the
references `scripts/make-subsync-reference.py` (ffsubsync 0.5.1 and pysubs2 1.9.1 in a venv of their own) and `scripts/earshot-ref` (Earshot built
natively).) The owner's words (potentials #64): "shift or stretch an .srt to match a video, or line it up with the speech automatically (ffsubsync's method,
MIT)".
- **The subtitles** (`ss_parse` / `ss_write`): **SRT, WebVTT, ASS / SSA, SBV (YouTube) and MicroDVD**, told apart by their content; the encoding by its
  byte-order mark (UTF-16 LE / BE), UTF-8 when the bytes are, else **chardetng** (Firefox's detector) for a legacy one — **written back in place: only the
  times change**, every other byte as it was (numbers, styles, positions, notes, line ends, the encoding; WebVTT's times inside a cue moved with it); each
  time in the file's own form (SRT's comma, WebVTT's short form under an hour, ASS's centiseconds, MicroDVD's frames at its rate), an unchanged time with
  its own bytes; a time that would come before 0:00 written as 0:00, and said. A MicroDVD that does not say its frame rate: asked for (read at 23.976
  meanwhile). A file with no subtitle time in it, and subtitles without a line of dialogue (only [Music], ♪ — ffsubsync's `_is_metadata`), are said.
- **By the video's speech** (a video or its sound — MP4, MKV, WebM, MOV, MP3, M4A, WAV, OGG, FLAC …): in the worker **mediabunny** takes the file apart and
  the browser's **WebCodecs** decode its sound a piece at a time — a film's sound is never in memory whole —, resampled to 16 kHz (audio.wasm's
  windowed-sinc kernel, streamed) and heard by **Earshot 2.0** (pykeio's voice detector, a 19-KB network, compiled in with WebAssembly SIMD): a voice's
  probability every 16 ms, made **ffsubsync's signal** (100 values a second). Where a browser cannot decode the sound in pieces (Safari, Firefox for some
  codecs) the page decodes it whole at 16 kHz (up to 400 MB; `#/subsync?decode=whole` forces it). **Stop** keeps what was heard. Measured on the fixtures:
  196 s of sound heard in 0.9 s here (in the browser, the video read and heard in about 2 s).
- **The alignment is ffsubsync 0.5.1's, ported** (`wasm/subsync/src/align.rs`): the subtitles' signal (a line of dialogue 1, the rest −1; a line at most
  10 s) cross-correlated with the speech's by FFT at each frame-rate ratio ffsubsync tries (24 / 23.976, 25 / 23.976, 25 / 24 and their inverses; against
  subtitles also the ratio of the two spans), the best score kept; with **"The video has cuts or adverts …"** its split (`compute_split_offsets`: an
  offset a run of lines, a penalty for each change). Ours beside it: a frame-rate ratio only where it moves the dialogue by 0.5 s and more; where several
  offsets in a row score alike, the middle one; times to the microsecond as ffsubsync's timedeltas. "Try frame-rate changes too" (on), "How far off they
  may be" (30 s – 10 min; 1 minute at first).
- **By other subtitles** that are in time (the same video's, in any language): their lines of dialogue are the signal.
- **By hand:** move them all (seconds or a time — 2.5, −1.2, 1:02.5 — and −1 / −0.1 / +0.1 / +1 s); **by two lines** (a line near the start and one near the
  end, and when each should start — "Use the player's time" takes it from the preview —: a line through both, a stretch of ½ – 2×); **a frame rate**
  (made for 23.976 – 60, the video at 23.976 – 60: the times × from / to).
- **The result:** in words — "Lined up with the video's speech: moved 0.75 s earlier and stretched 23.976 → 25 fps.", the share of the dialogue's time on
  speech before → after; an uncertain fit said (a score below 0, or under 45 % on speech) with what to try; a better fit in parts said ("switch on The
  video has cuts…"); with cuts each run of lines and its move ("Lines 17–28: moved 19.1 s later"). Fine-tuning ±0.5 / ±0.1 s and Reset. **A timeline**
  (the speech heard — or the other subtitles' lines —, the lines as they were and as they will be, the times under it; a click plays from there). **The
  lines before and after** (number, was, now, the text without its markup; the first 3,000). **A preview:** the video — or the sound, the line being
  said written under the player — with the subtitles as a track, at the new timing or as they were. **Download** in the same format and encoding, named
  after the video (`episode.srt` beside `episode.mp4`: a player finds it by itself), else `<subtitles>-synced.<ext>`; phones: the fixed bar (and Share).
  The choices are kept while the page is open; nothing is stored or sent.
- **Lazy:** at open the tab's code (28 KB, 2 KB of styles); subsync.wasm with the first subtitles; the worker (8 KB) and its mediabunny (0.38 MB) with the
  first video. Leaving the tab ends the worker and lets the video and the track go.
- **Measured** (unit: the engine against ffsubsync's own aligners, pysubs2 and native Earshot; e2e: the tab, every saved file read back by the suite's own
  reader of each format): the voice detector score for score as native Earshot (within 6 of 32,768, every frame on the same side of ½); the alignment
  offset for offset and score for score as ffsubsync's FFTAligner and split on the same signals; every line of dialogue within 20 ms of where it belongs
  for the late, PAL-speed, early Windows-1252 and UTF-16 subtitles, the advert found where it is (19 s, lines within 70 ms), exact against subtitles in
  time, within 1 ms from two lines' times; every format moved by hand with nothing but its times changed. Earshot measured against RNNoise (on the site; the
  owner's row named it): 88.5 against 79.2 % of the speech heard, the advert's music taken for speech 61 against 78 % of its time, 11 – 14 × faster —
  docs/WASM-AUDIT.md 222.

### GIF Maker — BUILT (potentials #6; owner's pick of 28 Nov 2026; built 5 Dec 2026 — the last of group 4 of the suggested order)
(`gif` in `src/tools/gif.ts` + `.css`, the plan `src/lib/gifplan.ts` (no DOM), the encoder `src/workers/gif.worker.ts` (gifski-wasm 2.2.0); unit
`tests/unit/gifplan.test.mjs` 22, e2e `tests/e2e/gif.e2e.mjs` 75 (+ the camera sweep's entry); fixtures `tests/fixtures/gif/` — a 30-fps video whose every
frame carries its number in eight blocks inside every crop of the tab's shapes, photos of one colour each in three shapes, a photo turned by its EXIF,
`truth.json` — made by `python3 scripts/make-gif-fixtures.py`; Best Shot's 10-fps videos too.) The owner's words (potentials #6): "video or photos →
high-quality GIF", with gifski, "the best-quality GIF encoder".
- **The encoder: gifski** (jamsinclair's gifski-wasm, its single-thread build; 0.29 MB): a palette of its own for each frame, carried across frames, and
  temporal dithering — thousands of colours a frame where an ordinary GIF has 256. **Measured** (`docs/WASM-AUDIT.md`, tab 223: the same 30 frames of
  480 × 270, each GIF read back): at quality 90 against the FFmpeg tab's recipe (one palette, Bayer dither) at about the same size, 3.5 – 7 dB better
  (PSNR 38.4 against 34.9 on a photo, 40.6 / 37.4 on a scene, 52.0 / 44.9 on graphics, 49.0 / 42.8 on slides); FFmpeg's best (a palette a frame,
  Floyd–Steinberg) 1.5 – 3.4 dB below gifski at 2.5 – 5 × the size. gifski's call cannot be interrupted: **Stop** ends its worker.
- **A video:** chosen or dropped (mediabunny and the browser's decoders — WebCodecs; refused in words: not a video, no video in it, a kind this browser
  cannot decode); a player; **Start at / End at** typed as times (1.5, 0:01.5, 1:02), or **Use the player's time** (held inside the video — an end past
  it said); **Speed** (0.25 – 4 ×), **Played** forward, backward or as a **boomerang** (forward, then back without the ends twice — it loops). The
  moments (`videoPlan`): one a GIF frame at the GIF's frames a second, `speed / fps` seconds of the video apart, each read a tenth of a millisecond after
  it (a moment worked out as 0.19999999 s gave the frame before the one at 0.2 s); each moment's frame drawn upright (a phone's rotation applied) at the
  GIF's size by mediabunny's CanvasSink, **the shape cut from the middle** (`fit: 'cover'`). **A picture repeated** (a GIF faster than its video, a slow
  motion) is one frame shown for all its time (`mergeRepeats` — gifski would merge them anyway; the GIF's line counts the frames it has).
- **Photos:** chosen, dropped or taken with the camera (it stays open: every Snap a photo; HEIC and EXIF turns through the app's loader, `loadImg`), in
  the order chosen — moved up and down, removed; **Each photo for** 0.2 – 5 s, **Fade into the next** none – 1 s (a looping GIF also fades from the last
  photo back to the first; `photoPlan`: the fade's frames at the GIF's frames a second, `k / (n + 1)` of the next photo — drawn by the canvas's own
  blending —, each photo still its seconds); a photo of another shape **whole** on white or black bars, or **filling** the frame (its edges cut). The
  GIF takes the first photo's shape unless a shape is chosen. One photo: two frames (gifski needs two).
- **The GIF:** **Size** 240 – 1,080 px wide (never wider than the picture), **Shape** as it is, square, 4 : 5, 9 : 16 (a story), 16 : 9 (`outSize`:
  even sides), **Smoothness** 5 – 50 frames a second (a browser shows a delay under 2 centiseconds as 10 — 50 is the most), **Quality** 1 – 100 (90 at
  first; lower — a smaller file), **Loop forever** or **Play once** (no loop block — gifski-wasm writes either; another count it cannot). **Each frame's
  delay in whole centiseconds** (`centis`: 30 frames a second → 3, 4, 3 … — the whole keeps time; the GIF's delays exactly those). The plan says the
  frames, the size, the length and about how long gifski takes; **what a device can hold** (`budget`: gifski holds about 6.5 × the frames it is handed —
  92 MB of frames took 602 MB): the frames' pictures at most 160 MB on a computer, 64 MB on a phone — beyond it said ("That is 200 frames of 640 × 360 —
  184 MB of pictures, more than this computer can turn into a GIF (160 MB): make it shorter, smaller or fewer frames a second.") and Make refused.
- **Made:** the frames read (or drawn) one by one and handed to the worker, each picture once; gifski makes the GIF (the progress counts its seconds);
  the GIF shown on a chequer, "131 KB · 480 × 270 · 60 frames · 4.0 s, looping · made in 3.6 s."; **Download the GIF** (`<video>.gif`,
  `<first photo>-animated.gif`), **Share** on phones (the share sheet — Photos); phones: Make the GIF and Stop in the bar at the foot. **A GIF is made
  of what was there when Make was pressed** (its settings, span and photos taken then — a photo removed meanwhile is let go when it is made); another
  video chosen meanwhile stops it. The choices are kept while the page is open; nothing is stored or sent.
- **Lazy:** at open the tab's code (14 KB, 2 KB of styles); mediabunny with the first video, the app's photo loader with the first photo, the worker
  and gifski with the first GIF. Leaving the tab ends the worker, closes the video and lets every picture go.
- **Measured** (e2e, every GIF read back by the native FFmpeg): 4 s of the 30-fps video at 15 a second — 60 frames, each the video's frame of its
  moment (0, 2, 4 … 118 read back from their blocks), delays 7, 6, 7 … — 400 cs, its pixels within 3.5 of 255 of FFmpeg's decoding of that frame, made
  in about 3.6 s here; twice as fast every fourth frame; backward; the boomerang's 118 frames; a span typed; the square and 9 : 16 cut from the middle as
  FFmpeg's crop; once (no loop block); quality 30 a third of the size; a 10-fps video at 20 a second — its 40 frames once each, 10 cs; the phone's video
  upright (480 × 854); photos in their order, on white and black bars and filling the frame, a fade's middle the mix of the two (124, 105, 45 against
  125, 105, 45), the loop fading back to the first, a photo turned by its EXIF upright; Stop while gifski works, then a GIF again.

### Noise Remover — BUILT (`src/tools/noise.ts`, worker `src/workers/noise.worker.ts`; e2e `tests/e2e/noise.e2e.mjs` 25, `noise-studio.e2e.mjs` 28)
"Kind of cleaning", chosen above the file picker: **Remove noise** (RNNoise, as below — the default, unchanged) or **Studio
voice** (to-do #20, below).
**Xiph RNNoise 0.2** (recurrent network trained on speech + noise, C, BSD-3) as **Jitsi builds it** —
`@jitsi/rnnoise-wasm` 0.2.1 (Apache-2.0; its "sync" file, which carries the 0.2 model with the WebAssembly inlined,
1.9 MB / 1.34 MB gzipped; the package's `rnnoise.wasm` still has the 0.1 model and is not used), fetched only when the
tab cleans something (docs/WASM-AUDIT.md, tab 144: our own build ran the release's debugging float weights). It equals
the release as RNNoise's configure builds it (8-bit weights). Pipeline in one worker: audio.wasm resamples to 48 kHz
and scales to ±32768 (`a_scale`) → RNNoise in 10 ms frames, one at a time through the module's memory
(`src/wasm/rnnoise.ts`: its two frames of lag removed, so the output lines up with the input; the voice probability of
a frame = the larger of the channels) → back to ±1 and to the file's rate. **The worker keeps the input and the fully
cleaned sound:** Strength (0 – 100 %) is then only mixed (`a_mix2`) — 0 % is the file sample for sample, 50 % the exact
middle; nothing is cleaned again. A newer file ends the cleaning of an older one; Save waits for the file just chosen
and refuses after a failure with the reason; a new file is selected whole, a new strength keeps the selection.
Voice-activity share reported, A/B button ("Hear the original"), waveform trim, MP3/WAV. Open a file or record
(recorder with the browser's own noise suppression off).
Tests: unit `tests/unit/rnnoise.test.mjs` (26) — **every 10 ms frame within 0.02 dB and every voice probability within
0.001 of the native RNNoise 0.2 release** (`bash scripts/make-rnnoise-reference.sh` → `tests/fixtures/rnnoise/
reference.json`: the release from the Ubuntu archive, compiled with `-DDISABLE_DEBUG_FLOAT` and the generic C path, run
by `scripts/rnnoise-ref/driver.c`), white noise −20 dB+, speech kept within 6 dB, pauses −15 dB+, lag 0 to the sample,
channels independent, odd lengths, the module's memory flat over a minute; e2e — LibriSpeech sample + seeded white
noise at 5 dB SNR (`tests/fixtures/speech/`, `scripts/make-speech-fixtures.mjs`) → SNR against the clean reference
from 5.0 to 11.5 dB, rate and length kept, strength 0 / 50 % exact, a strength is a mix, Save right after another file,
the newest file, a 4-minute file superseded, a voice on the right channel only, 48 kHz without resampling, a file that
is no sound, the microphone, leaving mid-clean, phone layout.
**Studio voice (to-do #20; owner, 26 Nov 2026: "when I record my voice, say out in the open, in traffic or outside, when I remove
the noise, there should be a new option so that it should sound as if I'm speaking in the studio, like they do in movie studio
editing"; then: "Just use your discretion and get the best quality" — chosen by measurement, no samples first):**
- **The noise taken out: DeepFilterNet 3** (Schröter et al., 48 kHz; the official v0.5.6 checkpoint as an ONNX graph —
  `soniqo/DeepFilterNet3-ONNX`, MIT, 8.6 MB, SHA-256 pinned in `scripts/assets.json`, `public/models/deepfilternet3/`) on ONNX
  Runtime Web (the app's copy) in the noise worker, fetched from this site the first time Studio voice cleans something, once
  a visit, with its progress. **Its signal processing is our C in audio.wasm** (`wasm/audio/studio.c`, a port of DeepFilterNet's
  libDF — no WebAssembly build of it exists): a 960-point STFT with a 480-sample hop and the Vorbis window, 32 ERB bands of at
  least two bins, their powers in dB less a running mean (α 0.99), the first 96 bins over their running magnitude, the
  network's mask on the bands, its deep filter (order 5, two frames ahead) on the noisy spectrum below bin 96, overlap-add,
  the STFT's 480 samples of delay taken off — held to libDF to float precision (130 dB apart natively; unit `dfn`).
  **Recordings of any length** (`src/lib/studio.ts`): segments of 10 s, each read from 3 s before to 1 s after it, joined by
  0.5 s crossfades (the network's GRUs keep a memory from a segment's start): 40 dB apart from one pass over 31 s and as clean,
  the network's memory and time those of 14.5 s. Two channels of one sound are cleaned once.
- **Chosen by measurement** (the LibriSpeech sentence with DEMAND's street traffic, public square, train station and café
  recordings mixed in at 0 / 5 / 10 dB; SI-SDR against the clean speech; DNSMOS P.835 — Microsoft's speech-quality predictor):
  mean SI-SDR noisy 5.0 → RNNoise 10.6 → **DeepFilterNet 3 14.6 dB**; DNSMOS overall 2.55 → 3.10 → **3.18**; Ceva's DPDFNet-8
  48 kHz (ONNX, 14.9 MB) level with it or below; MossFormer2 48 kHz (ONNX, 229 MB, 27 × the size) better only on café chatter
  (−0.3 OVRL elsewhere at the square and the station); WPE dereverberation (nara_wpe) before it: +0.3 – 0.9 dB SI-SDR in a room,
  no DNSMOS gain in noise — not added; restoration networks (VoiceFixer, Resemble Enhance — generative, hundreds of MB) not
  needed: the tab's own recordings and phone files carry the full band (docs/WASM-AUDIT.md, Noise Remover).
- **The studio finish** ("Studio finish" switch, on; `a_studio_finish` in studio.c, at 48 kHz): a 4th-order Butterworth
  rumble filter at 75 Hz; a downward expander 25 dB below the voice's level (1 : 2, at most 10 dB — quieter pauses); warmth and
  presence (+3 dB below 160 Hz, −3 dB at 350 Hz, +3 dB at 3.5 kHz, +2.25 dB above 10 kHz); a compressor (3 : 1 from 6 dB under
  the voice's level, 5 ms / 100 ms, channels linked); a de-esser (the band above 6 kHz lowered by up to 8 dB while it holds
  more than −8 dB of the energy); the loudness brought to **−16 LUFS as heard on two speakers** (ITU-R BS.1770-4, gated; a mono
  file counted on both — BS.1770's dual mono —, so it is measured −19 on its one channel) and the true peak held at **−1.5 dBTP**
  (4× oversampled, a look-ahead limiter of ±1.5 ms, 80 ms release; measured again and brought back up to four times). The
  thresholds follow the voice's own gated loudness. DNSMOS overall 3.18 → **3.30** (signal 3.41 → 3.54). Measured and not
  taken: −16 LUFS on a mono file's one channel (natural speech's peaks then limited by 3 dB and more half the time — DNSMOS
  marked it down, 3.21); the EQ at ±4 dB (scored higher still — not chased: DNSMOS likes brightness); a peak compressor
  before the limiter (changed nothing measurable); a phase rotator (−0.4 to −1.4 dB of peak only). The line under the
  result says what it did ("Studio finish: −24.0 → −16.1 LUFS, peaks at −1.5 dBTP · the pauses lowered by 3.2 dB · …").
- **Strength** mixes as in Remove noise: without the finish at the file's rate (0 % is the file sample for sample, 50 % the
  exact middle); with it, mixed at 48 kHz and then finished. The finish switched or a new strength is mixed in the worker,
  never cleaned again. Saved as `<name>-studio.mp3 / .wav`. Speed: 10.4 s cleaned in 3.1 s in headless Chromium (one thread).
- **Tests:** unit `tests/unit/dfn.test.mjs` 33 — the STFT, the features, the network on ONNX Runtime Web and the cleaned sound
  held to DeepFilterNet's own libDF + ONNX Runtime (`python3 scripts/make-dfn-reference.py` → `tests/fixtures/dfn/
  reference.json`; needs `pip install deepfilterlib==0.5.6 onnxruntime soundfile numpy`), an identity network through the
  segments (25 s back sample for sample), 31 s in segments against one pass, loudness and true peak against FFmpeg's ebur128
  (the native ffmpeg), every step of the finish on signals with a known answer, silence; e2e `noise-studio` 28 — the traffic
  fixture (`tests/fixtures/speech/traffic-speech.wav`, made by the same script) SI-SDR 5.0 → 15.5 dB (RNNoise 11.2), −16 LUFS
  as heard on two speakers by a BS.1770 written in the suite and by FFmpeg, nothing fetched for Remove noise, the model once
  a visit with its progress, strength 0 / 50 % exact, the finish and the strength mixed not cleaned, A/B, a stereo file of
  one voice cleaned once, leaving mid-clean, a model that cannot be fetched said and fetched at the next try, the phone.
  Both suites also in Chrome on Windows (the Windows check, run 16: noise-studio 28 / 28, noise 25 / 25; run 17: FFmpeg 9.1's
  ebur128 there −16 LUFS, true peak −1.5 dBTP).

### Pitch & Speed — BUILT (`src/tools/pitch.ts`, engine `src/lib/stretch.ts`; e2e `tests/e2e/pitch.e2e.mjs` 18)
Open any audio/video file → speed 0.5–2× (pitch kept) and pitch −12…+12 semitones (length kept), both by **Signalsmith
Stretch** 1.3.2 (`signalsmith-stretch`, MIT — its authors' WebAssembly / AudioWorklet release; docs/WASM-AUDIT.md, tab
145: 7 – 15 dB cleaner on a chord than our WSOLA, which it replaced) rendered offline: an OfflineAudioContext of the
file's rate, the node fed the whole file and started 0.25 s ahead (its latency is 0.12 s; started at 0 it fades in),
the lead cut off, length = input ÷ speed. The worklet loads the package's own file by URL (the package would make a
blob: module, which the CSP refuses); nothing is fetched before the first change. Pitch is within a few cents (speed
alone ≤ 2.4, with a pitch shift ≤ 5.0 — measured; inaudible). One rendering at a time: settings changed during one are
rendered once after it; "Original" is the file itself. A selection follows its passage when the speed changes; the
newest file wins; Save waits for the file and the settings shown and refuses after a failure. Presets (Practice
75 %, Half speed, 1.25×, Podcast 1.5×, ±1 tone, Nightcore, Slowed, Deep voice, Chipmunk); result on the waveform editor
(trim, play); MP3 192 kbps default / WAV. Tests: 440 Hz stereo WAV → "Original" sample for sample, 1.5× = 58,800
samples at 440 Hz (< 3 cents) and full level from the first 10 ms, +7 st = 659.26 Hz and −5 st (< 6 cents) with the
length kept, a C-major chord's stray energy below −40 dB (−47.2), MP3 length, stereo balance, a selection at another
speed, four speeds during a minute-long rendering → at most three renderings, Save at once after another file, the
newest file, a file that is no sound, leaving mid-rendering.
(Audio Recorder) Tests: fake microphone (pause excluded from the length), and a generated 440 Hz / silence / 880 Hz stereo WAV:
exact 1.00 s trims, the 880 Hz part found by zero crossings, channel levels kept, MP3 decoded by the browser,
normalise peak −1 dB, fade envelope.

### World Radio — BUILT (potentials #116; owner, 21 & 28 Nov 2026; built 28 Nov 2026 — the first app of the suggested order's group 1)
(`worldradio` in `src/tools/worldradio.ts` + `.css`, the directory `src/lib/radio.ts` (no DOM), the site's player `src/lib/radioplayer.ts` + `.css`;
unit `tests/unit/radio.test.mjs` 47 (+ World Radio's section in `settings` 46), e2e `tests/e2e/worldradio.e2e.mjs` 82; fixtures `tests/fixtures/radio/`
— the directory's answers recorded by `python3 scripts/make-radio-fixtures.py` (305 stations: India's most listened, All India Radio's, the quick
picks' genres, the world's most listened; the countries, the 300 languages and genres with the most stations), test streams made with ffmpeg
(`tone.mp3`, `short.mp3`, an HLS stream `hls/`).) The owner's words: "add world radio also" (21 Nov); "listen to different radio stations all
across the world, including India. You should remember my favorite stations … the settings page will have the world radio section in it. I
should have an option to keep playing when I switch to another app. A station that won't play (offline, http-only, a format the browser can't
play) is skipped and the reason is said, never a silent failure" (28 Nov).
- **The directory:** Radio Browser (radio-browser.info: an open, community-run directory of 50,000+ stations, no key) — its servers `all`, `de1`,
  `de2` asked in turn (`directory`: one that cannot be reached, times out after 8 s, sends no JSON or answers 5xx → the next; a refusal (4xx)
  said; the one that answered last asked first; a newer search aborts the older), `credentials: 'omit'`, no referrer. A station read
  (`stationOf`): its id (lower case), name, the address the directory resolved (`url_resolved`), website (http(s) only), country and code,
  state, languages, tags (once each, lower case, at most 12), codec, bitrate, HLS (the directory's flag or an .m3u8 address), the last check,
  listens in the last day, likes — control characters out; the same stream listed twice kept once. Broken stations (`hidebroken`) left out.
- **The quick picks** (`PICKS`): **India — most listened** (the tab opens on it), **All India Radio** (searches for All India Radio, Akashvani,
  Aakashvani, Vividh Bharati / Bharti and "AIR " merged, the names checked again — the directory's name search finds "air " in "Fair FM" and "On
  Air"), **Indian news**, **Devotional** (devotional, spiritual, bhakti, mantra, religious), **Bollywood**, **Indian classical** (classical,
  carnatic, hindustani classical), **World — most listened**; a pick of several searches is merged and ordered by listeners. **The search:** a
  name (as it is typed, 450 ms), a country (India first, then by stations; English names from the browser's Intl), a language and a genre (the
  directory's, with at least 5 / 15 stations; India's first in a group of their own), the order (most listened, most liked, A → Z, surprise me);
  a page of 60, **More stations**. Back to nothing chosen: India's most listened.
- **The player** (`src/lib/radioplayer.ts` — two `<audio>` "decks" for the whole site, appended to the page's body, outside every tab): a station is
  tried (`tryStation`): **not a web stream** (rtsp:, mms:) → said; a codec the browser says it cannot play (`canPlayType`: WMA …; an HLS stream
  where the browser has no HLS) → said without asking for it; **a plain-HTTP stream is asked for over HTTPS** (a secure page plays no other) and,
  failing, said as "plain HTTP only — or off the air"; else the stream is asked for and given 15 s to start (`CONNECT_MS`) — no answer, a refusal,
  a stream that is no sound: "its server did not send the stream — it is off the air, or it refused" (or "off the air — the directory could not
  reach it either" when its last check failed). **In a list, or with Next, a station that does not play is skipped:** marked in the list with its
  reason, the next one tried — at most five in a row (`MAX_SKIPS`), then it stops and says so; once one plays, the line says which did not
  ("Plain HTTP Radio did not play (…) — playing HLS Wave instead"). Chosen again by hand, a marked station is tried again. **The lock screen's card stays
  through Next and Previous** (to-do #41, owner, 28 Nov 2026: after Next on a locked phone "that locked screen world radio card stops being
  shown"): a phone shows a page's media card while one of its media players lives, and a new source on an element tears its player down —
  so the next station connects on the other deck while the one before waits, paused, with its source (the card kept, naming the new station
  at once), and is let go once the new station sounds (a station skipped on the way is tried on the same other deck). **Pause only
  pauses** — the card stays, with Play — and the connection is let go after 2 minutes (`RELEASE_MS`); **Play connects afresh** on the other
  deck (live, not a stale buffer). On iPhones, which let a page start sound only from a tap, element by element, the other deck is given
  the first tap too, so that Next from the lock screen can play on it. Stop lets both go (the card with them); Previous / Next past the
  marked ones. A stream that breaks off or ends is connected again
  once — again after it has played for 30 s and more, not for ever ('pause' comes before 'ended' at a stream's end: it is not a pause). The
  directory's count of listeners: once a station a visit (`/json/url/<id>`, which the directory asks clients to call). **Volume** (kept in the
  Settings without a file of its own; not on iPhones — Safari ignores it: the phone's buttons), **sleep timer** (15 min – 2 h: the sound fades out
  over its last 8 s, then stops; "Stops at …"). **The lock screen and the media keys** (Media Session): the station's name, country and language,
  a picture of its letter (drawn — no logo from another site), play / pause / stop / next / previous.
- **"Keep playing in other apps"** (a switch, off at first; the owner, 28 Nov 2026): on, the station plays on while another app of the site is
  open — a small player at the foot of every other page (`.radio-mini`: the station's letter and name, its state, Pause / Play, Stop; its name
  leads back to World Radio; on phones above a tab's fixed action bar), the pages keep their last lines clear of it; off, leaving World Radio
  stops the sound (`onLeave` → `left()`). Switched off on the Settings page while it plays elsewhere: stopped.
- **Favourites** (the Settings' World Radio section — `superutils.app.worldradio.v1`, the settings file after every change, export and import):
  ☆ on any row and on the station playing; "★ Your favourites (n)" a quick pick of its own; up to 500; what plays and shows each is kept
  (id, name, stream address, country, language, format, website, tags), so a favourite plays without the directory. Opening the favourites asks
  the directory for their current entries (`/json/stations/byuuid`, 50 at a time) and brings a moved stream's address up to date (quietly: it goes
  into the next settings file); one the directory could not reach at its last check is marked. The Settings page lists them (each taken off with
  ✕), the switch and the volume.
- **HLS without hls.js:** Chrome (Windows, Linux, Android), Safari and the iPhone play HLS themselves (`canPlayType('application/vnd.apple.mpegurl')`;
  the suite plays an HLS stream in Chromium 153); a browser without it (Firefox) is told "its stream is HLS, which this browser cannot play" and
  the station skipped — no JavaScript player added (`docs/WASM-AUDIT.md`, tab 205).
- **The tab:** the station playing (its letter in a circle, name, country, languages, genres, format, listens and likes, its website in a new tab
  — noopener, no referrer —, the state, a line for what happened), Previous / Play-Pause / Next / Stop (phones: the fixed bar at the foot,
  Pause in words, the others as icons), the volume, the sleep timer, the switch; the quick picks, the search, the stations (each a row: letter,
  name, country · languages · genres · format, its state or why it did not play; the row plays it; ☆), the note (Radio Browser, the data a stream
  takes — about 30 – 60 MB an hour —, the count of listeners). The list, the pick and the search are kept while the page is open; nothing but
  the Settings' section is stored. Nothing at open but the tab's code (31 KB) and the directory's answers (India's stations and the three lists).

### PDF Toolkit
Merge, split (ranges / every page), reorder (drag thumbnails), rotate, delete pages, images → PDF
(page size A4/Letter/fit, margins), PDF → images (PNG/JPEG at chosen DPI), **compress** (recompress
embedded images with MozJPEG at a chosen max resolution/quality; "rasterise" mode for scans; "target
size" mode tries levels until the file is under the limit).
**As built after the Nov 2026 bug hunt** (tabs 126 – 138, 42 bugs: docs/BUGHUNT.md "Documents — PDF"; MuPDF 1.28 stays —
docs/WASM-AUDIT.md 124 – 135; unit `tests/unit/pdfpages.test.mjs`, read back by MuPDF and by **pypdf**
(`tests/lib/pdfpages_check.py`, `pip install pypdf`); test PDFs with annotations, links, forms and outlines from
`tests/lib/pdfannot.mjs`):
- **Nothing but the page content used to survive Merge, Split and Organize** (MuPDF's `graftPage` copies no
  annotations): `mergePdfs` in `src/lib/pdf.ts` copies comments, highlights, stamps, links (renumbered), form fields
  with their values (a repeated field name becomes "name (2)", said) and the outlines, with one graft map per file
  (shared fonts and images once); Split and Organize use MuPDF's `rearrangePages` on the file opened afresh. Split
  makes one part at a time; "Every N pages" is a box; page lists take "1 3 5", "1..3" and other dashes (`parseRanges`).
- **A run keeps its own file:** PDF → Images, Compress, Page Numbers and Watermark (`pageRun` in `src/tools/pdf.ts`) —
  a PDF chosen during a run ends it without a result (the old file's pages were saved under the new name); leaving the
  tab ends it; long runs show "Page n of N…" and give the page a breath. Organize draws its tiles at once and the
  pictures one by one (the newest PDF wins); "Rotate all left / right". PDF → Text works page by page and lists form
  values; Copy / .txt of a PDF without text say why.
- **Sizes:** pages are drawn at most 16,384 px a side and 100 megapixels (PDF → Images, Compress "Scanned pages"), the
  pages drawn smaller are named; image names padded (p01 …). Images → PDF "Fit to image" keeps the paper size of a
  file stating ≥ 150 dpi (a 300 dpi A4 scan stays A4); "Sort by file name". Compress: a KB is 1,000 bytes, a target
  under 20 KB refused, images with a colour-key mask kept as they are.
- **Sign PDF:** the signature belongs to the page it was put on (it went on the page shown when saving), stays on the
  page near its edges, strokes scale with the pad; Clear wins over a signature still being made; typed signatures are
  sized to the font's measured bounds (`typedSignature`, shared with the Signature Maker).
- **Fill PDF Form:** an unset radio group shows nothing chosen; ✓ ✔ ✗ ✘ in "type anywhere" are ZapfDingbats with a
  ToUnicode map; a ₹ in a field is stored but MuPDF draws fields with a Latin / Greek / Cyrillic font (known limit,
  said — "Rs." shows everywhere).
- **Unlock / Protect:** a digitally signed PDF (an e-Aadhaar) is unlocked or protected with a warning that the copy no
  longer proves the signature (`signatureCount`); a password outside SASLprep's tables (₹, emoji) is warned about.

### Statement PDF Unlocker — BUILT (potentials #190; owner's pick of 10 Dec 2026 — the first of group 1 of the third suggested order)
(`statement-unlock` in `src/tools/pdfpass.ts` + `pdfpass.css`, the rules and the candidates `src/lib/pdfpass.ts` (no DOM), the open
`tryPasswords` in `src/lib/pdf.ts`; unit `tests/unit/pdfpass.test.mjs` 34, e2e `tests/e2e/pdfpass.e2e.mjs` 32; fixtures
`tests/fixtures/pdfpass/` — 15 locked PDFs of our own making, each with a marker inside it, and `truth.json` — by `python3
scripts/make-pdfpass-pdfs.py` (reportlab + pypdf).) The owner's words (potentials #190): "a bank or card statement, an e-Aadhaar, a
Form 16 or an AIS that is locked with a password built from your own details — the password made from the details you type by the
issuer's documented rule, tried here on the device; the unlocked copy saved".
- **The password is never guessed:** it is **built from the details the user types** by the rule the issuer publishes (its help page),
  and tried locally with MuPDF — no brute force, no dictionary, nothing sent anywhere. **The user's own documents**, opened with
  **the user's own details**.
- **The rules** (`RULES`, each `{ id, label, make(details) }`): e-Aadhaar — the first 4 letters of the name in capitals and the birth
  year (PRIY1995); AIS / ITR-V — the PAN in small letters and the date of birth DDMMYYYY (abcde1234f01011995); Form 26AS — DDMMYYYY;
  CDSL CAS — the PAN in capitals; SBI e-mailed statement — the last 5 of the mobile number and DDMMYY; HDFC — the Customer ID; Axis —
  the first 4 of the name in capitals and DDMM; ICICI / Kotak account statement — DDMMYYYY; PNB / Indian Bank — the account number;
  CIBIL — DDMMYYYY; a credit card — the card's last 4 and DDMMYYYY, DDMM and the last 4, or the first 4 of the name and the last 4;
  CAMS / KFintech — the password the user set (asked for). `parseDob` reads an ISO date (the box's `type="date"`) into day, month and
  year; a rule that a detail does not reach (no mobile for SBI) makes nothing.
- **The issuers** (`ISSUERS` / `ISSUER`, grouped — banks, cards, tax, depositories, mutual funds, Aadhaar): each names the rules it uses
  (its own format tried first), the details it needs (`needs`) and a note with the published format. `candidates(issuerId, details)`:
  the custom password first (where one is typed), then the issuer's own rules, then every other rule — deduped, each `{ pw, ruleId,
  label }` — so a statement whose issuer the user is unsure of still opens if any documented format fits.
- **The tab:** files chosen (several at once; kept as `{ name, bytes }`), a grouped "Kind of document" list (optgroups by issuer), the
  detail boxes it needs (`fieldsFor(issuerId)` — name, date of birth, PAN, mobile, Customer ID, account number, the card's last 4, or a
  password of one's own; each `autocomplete="off"`), the issuer's note; **Unlock** runs `candidates` + `tryPasswords` on each file:
  **opened** — "opened with <the format's name>", the signed-PDF warning where a signature would be lost (`signatureCount`), **Save the
  unlocked copy** (a copy with no password); **needs no password** — said, nothing to do; **none of the formats fit** — said, with what
  to check (the details, or that CAMS / KFintech use a password of one's own). Several opened → **Save all N unlocked copies (.zip)**
  (fflate). The details and the files are kept while the page is open; nothing is stored or sent. **No camera** (no picture picker:
  it takes PDFs). **Lazy:** at open the tab's code (12 KB, 0.1 KB of styles); MuPDF with the first Unlock.
- **Measured** (e2e, every unlocked copy read back by pypdf in Node, `python3 -I`): each fixture opened by its issuer's own format
  (the password built from its details), the copy saved with no encryption and its marker still inside it; a wrong date of birth opens
  nothing (no false unlock); the restrictions-only PDF (AES-256, owner password, empty user password) and a plain PDF say "opens without
  a password already"; a PDF whose password no rule builds says "none of the formats"; two files → "Save all 2" and both open; no page
  errors; the phone has no sideways scroll. Unit: `parseDob`; every rule re-derived independently and held to each fixture's password;
  the candidates deduped and custom-first; `fieldsFor` in canonical order; the issuers well-formed.

### PDF Redact — BUILT (potentials #61; owner's pick of 27 Nov 2026 — group 2 of the suggested order)
(`pdf-redact` in `src/tools/pdfredact.ts`, the library `src/lib/redact.ts` and `src/lib/redact-pictures.ts` (no DOM: the unit suite
runs them in Node on the real MuPDF, Tesseract and zxing-cpp); unit `tests/unit/redact.test.mjs` 26, e2e
`tests/e2e/pdf-redact.e2e.mjs` 45; fixtures `tests/fixtures/redact/` with what is in them (`truth.json`), made by
`python3 scripts/make-redact-pdfs.py` — needs reportlab, pypdf, Pillow and segno.) The owner's words (potentials #61): "black out an
Aadhaar number, PAN, account number or address so the text is really gone from the PDF (not a box over it)".
- **Finding:** each page's text with every character's box (MuPDF's structured text) → the Number Detective's scan
  (devcore-ids.wasm `ids:scan`: Aadhaar numbers and VIDs (Verhoeff), masked Aadhaar, PAN, GSTIN, card numbers (Luhn and a
  network's length), Indian phone numbers (libphonenumber's patterns), e-mail addresses, UPI IDs, IFSC codes, account numbers
  (9 – 18 digits after "A/c", "Account No." …), dates of birth (after "DOB", "Date of birth"), and the reader's words — any line
  typed, whole words, without regard to case or spacing) → a place per match, a box per line it covers. The chips choose the
  kinds (Aadhaar, PAN, phone, e-mail, account, card, UPI and date of birth at first; IFSC and GSTIN when chosen — an invoice
  needs its own). **Comments and form fields are made part of the pages first** (`bakeAll`): a phone number in a sticky note
  or a PAN in a form field is found and removed like the rest. **Pictures** (on at first, "OCR — slower"): a page that is a
  picture without text (a scan: under 20 characters, over 40 % picture) is drawn at 3 px a point and read by the OCR tab's
  Tesseract laid out as a page; every page, drawn at 2 px a point, is searched for QR codes and barcodes by zxing-cpp (an
  e-Aadhaar's QR code holds the number and the address) — a code's box with its quiet zone.
- **The list and the pages:** the places by kind (in the chips' order), each with its page, its text and a tick; "Keep all" /
  "Redact all" a kind; the pages drawn as they come into view, a box over each place (red: redacted; grey, dashed: kept) — a
  click on a box keeps or redacts it (a pointer's shortcut: the list's ticks are the control for the keyboard and screen
  readers — the boxes are as small as the text, WCAG 2.5.8's "equivalent"); **Draw a box** over anything else — a photo, a
  signature, an address — with the mouse or a finger.
- **Redacting** (`redact`, on a fresh copy of the file each time): two passes of MuPDF's own redaction a page — (1) the text: a
  band through the middle third of each place's line (`band`), so only that line's characters go: **MuPDF removes every
  character whose box (the font's ascent to its descent, taller than its ink) touches a redaction — on lines set solid a box over
  one line took letters of the lines above and below**; for a box drawn by hand, a band through each run of the characters whose
  middle it covers (`boxRuns`); for text read in a picture, the whole box (an invisible text layer under it goes too); (2) the
  cover: each place's whole box — the pixels of any picture under it made black, vector drawings inside it removed, a black box
  drawn. **Hidden places** ("Also remove hidden information", on): the document's information (title, author, subject …), its
  XMP metadata, attached files, scripts (document JavaScript, open and additional actions), the tag tree for screen readers (it
  holds the text), page thumbnails (pictures of the pages as they were) and editors' private page data; a bookmark that names a
  redacted value is renamed "(redacted)" in any case. Saved whole — no incremental update (the old text would stay in the file),
  objects deduplicated and unused ones dropped, no encryption: a protected PDF is asked for its password and the copy has none
  (said); a digitally signed PDF is said to lose its signature.
- **Read again before it is offered** (`check`): the saved file opened afresh, every page's text, the document's details,
  bookmarks and comments scanned once more with the same kinds and words — "Read again: none of the redacted text is anywhere in
  the new file", or the values still there and where.
- **Measured** on the test PDFs (a statement of three pages — 17 places of 12 kinds on 10-point lines set solid, a sticky note, a
  form field, the PAN in the title, the Aadhaar number in the subject and in a bookmark, a page turned by /Rotate 90, a page in an
  embedded font; a scan of two pages — a picture only, and a picture under an invisible OCR layer — with a QR code that holds an
  Aadhaar number): every value gone as MuPDF, **poppler's pdftotext** and **pypdf** read the saved file (text, details,
  bookmarks) and from the file with every stream decompressed; every word around them kept, on the lines set solid too; black
  over every place; the scan's numbers no longer read by OCR and no code found by zxing-cpp or **zbar**, the rest of the letter
  still read; the invisible layer without the numbers.
- **The tab:** a PDF (a password asked for) → "What to find" (the chips, words, the two switches, Find; a search runs at once with
  the chosen kinds) → "Places found" (the line "16 places to redact on 3 pages", the list, Draw a box, the pages) → "Redact and
  save" (the phone's bar) → what was removed, the check, the hidden information removed, Download (phones: Share or save)
  `<name>-redacted.pdf`. The chips, words and switches are kept while the page is open. Nothing at open: MuPDF and
  devcore-ids.wasm with the first PDF, Tesseract with a scanned page, zxing-cpp with the first search for codes.

### Safe ID Copy — BUILT (potentials #93; owner's pick of 27 Nov 2026 — group 2 of the suggested order)
(`idcopy` in `src/tools/idcopy.ts`, the rules `src/lib/idcopy.ts` (no DOM), codes on a picture `src/lib/codesread.ts` (shared with PDF
Redact); unit `tests/unit/idcopy.test.mjs` 36, e2e `tests/e2e/idcopy.e2e.mjs` 34 (+ the camera sweep's entry); fixtures
`tests/fixtures/idcopy/` — photos of a made-up specimen card (not any real card's design) and an e-letter PDF behind a password,
`truth.json` — made by `python3 scripts/make-id-photos.py`.) The owner's words (potentials #93): "before an Aadhaar, PAN, passport or
driving-licence copy is sent for KYC — the first 8 Aadhaar digits hidden (the last 4 shown, as UIDAI's masked Aadhaar does), 'For
<purpose> only · <date>' stamped across it, the result flattened into one picture or PDF so the stamp cannot be lifted off; a photo,
or the e-Aadhaar PDF (its password asked for: MuPDF opens it); said in the tab: the copy no longer carries UIDAI's digital signature".
- **A photo** (or the camera — PCs: the webcam; several, a card's front and back): **the card found by the Doc Scanner's finder**
  (DocCornerNet on ONNX Runtime, else the outline imgproc finds — `startQuad`) **and straightened with a margin round it**
  (`expandQuad`: the corners pushed out from the middle by 14 % of its size — both finders stop short of a card's dark band along
  its top, which merges with a dark desk: measured on the specimen card, 4 – 6 % of its height; the OCR's own page finder keeps
  only the light part of a page and cut the band off); then read by the OCR tab's reading path **as it is** (`readPage`, clean-up
  off, set upright and level) — `pre` is the picture the copy is made of, the words' boxes fit it. A photo without a card edge is
  used whole.
- **A PDF** (an e-Aadhaar; the password asked for, the copy has none — said): each page drawn at 200 dpi (the long side at most
  2,400 px); its numbers from the page's own text (MuPDF's characters and their boxes); a page that is a picture (under 20
  characters) read by the OCR. "The copy is made of pictures of the pages: it no longer carries the PDF's digital signature (an
  e-Aadhaar's proves it came from UIDAI) — whoever must check that needs the original file."
- **What is hidden** (`digitCovers`): every Aadhaar number the Number Detective's scan finds (`ids:scan`, Verhoeff) and every
  number in its shape that fails the check (`idShapes`: 4 4 4 digits — a digit misread by the OCR is as private); **its first 8
  digits** under a white box with "XXXX XXXX" (the last 4 left, as UIDAI's masked Aadhaar prints it); **a VID's first 12** (4 4 4 4
  digits after "VID", or one that passes its check — a card number has the same shape); an OCR word's box shared evenly among its
  characters (digits are of one width), so the box ends at the 8th digit — numbers written without spaces too. **QR codes**
  (zxing-cpp): one that holds the full number (`qrNumber`: older cards' XML, `uid="…"`; `<uid>`; the bare number) covered
  ("QR code hidden"); UIDAI's Secure QR (one long signed number — only the last 4 digits in it) kept unless "Cover every QR
  code". Switches: Aadhaar numbers, VIDs, every QR code; each place a tick in the list (the boxes on the picture are a pointer's
  shortcut); **Draw a box** (black) over anything else — a photo, an address, a signature.
- **The stamp** (`stampText`): "For <purpose> only · <date>" — the purpose as typed ("KYC" when empty; its own "for" / "only"
  kept once), the date from a date box (today at first, "27 Nov 2026"); red, blue or black at 15 – 60 % (30 % at first), bold,
  in rows across the whole picture turned 30° (`placeMarks` of the Watermark tab, tiled): no part can be cut off without it.
- **Saved — flattened:** **PDF** (`packPages`: A4 pages, each picture as wide as the text area and no wider than its pixels at 150
  dpi, down the page while they fit — a card's two sides on one page; an A4 page on its own) of JPEGs (MozJPEG, quality 86) —
  pictures only, no text; or **one picture** (JPEG, the copies one under another). Named `<first file>-safe-copy.pdf / .jpg`;
  a PC downloads at once, a phone shares from a tap of its own. The choices are kept while the page is open.
- **Measured** (e2e, in the browser, read back in Node): the two photos of the card — the number found on both sides, the VID
  on the back, the front's QR (it holds the number) covered, the back's Secure QR kept; Tesseract reads the last 4 digits and
  "XXXX" in the copy and never the first 8; zbar reads the Secure QR and not the other; the stamp's pink covers 1 % and more of
  the page; the PDF has no text layer. The e-letter: three places and the VID hidden, its QR covered, no first 8 digits, no
  password. The scanned PDF of PDF Redact's fixtures: the picture page read by the OCR, the number and the QR hidden.
- **Nothing at open:** MuPDF, the finder, the OCR, devcore-ids.wasm and zxing-cpp come with the first photo or PDF.

### Make PDF Searchable — BUILT (potentials #3; owner's pick of 27 Nov 2026 — group 2 of the suggested order)
(`pdf-ocr` in `src/tools/pdfocr.ts`, the text layer `src/lib/searchable.ts` (no DOM); unit `tests/unit/searchable.test.mjs` 28, e2e
`tests/e2e/pdf-ocr.e2e.mjs` 50; fixtures `tests/fixtures/searchable/` — scanned pages upright, lying a quarter to the left, upside
down and shown through /Rotate 90, a page of real text; `truth.json` has every word's box on the page as shown — made by `python3
scripts/make-searchable-pdfs.py`.) The owner's words (potentials #3): "add an OCR text layer to scanned PDFs" — the idea behind
OCRmyPDF.
- **Which pages:** a page with 20 characters of text and more is left as it is (a page of real text, or one read before —
  OCRmyPDF's `--skip-text`); every other page is read, also one without a picture (its letters may be drawn as shapes).
- **Which way up:** a 1,000 px drawing of the page and the OCR's `uprightByReading` (the letters' look, quick readings where it is
  not sure). **"Turn pages that lie sideways or upside down upright"** (on): the page's /Rotate is turned — the page shows upright
  in every reader (OCRmyPDF's `--rotate-pages`); off: the page stays as it is and its words are written along its lines.
- **Reading:** the page drawn at up to 300 dpi (at most 3,000 px — the reading path's size) and read by the OCR tab's reading
  path with its clean-up (the document clean-up, ruled lines and list marks cleared, columns read as a page, a watermark taken out;
  PaddleOCR, the second reader, for a soft page) — **never straightened**: `readPage`'s `straighten: false` (the words must keep
  their places on the page); four languages and "Mixed".
- **The text layer** (`textLayer`): each word as invisible text (render mode 3) in Helvetica (WinAnsi; a ligature written out, a
  character it lacks a "?"), at its box — each line one size (its height ÷ Helvetica's 0.93 em) and one baseline (above the
  descent), each word stretched to its box (Tz) with a space after it, so that readers of the text see words; the text matrix
  turned with the page (`toPage`, `DIRS`: a picture read turned t quarter turns maps back onto the page as shown). Drawn by
  `stampPage` in the page's shown coordinates (any /Rotate); the page's own content untouched (it draws exactly as before).
- **Saved:** `<name>-searchable.pdf`, the password kept (`encrypt=keep`; said, or that it could not be); read again — the words
  written are counted in the new file's text ("every word written is in the new file's text"); pages that read poorly (a soft or
  small scan) named; a signed PDF said to lose its signature. **Stop** keeps the pages read so far. The text read under "The text
  read" (Copy). A PC downloads at once; a phone shares from a tap of its own.
- **Measured** (e2e, in the browser; the file read back in Node): every scanned page of the fixture 95 %+ of its words in MuPDF's
  and poppler's text; a search finds a word over its place in the scan on all four (upright, turned upright from sideways and
  upside down, the /Rotate 90 page; and with turning off, along the sideways lines); the pages draw exactly as before; the page of
  real text untouched; the four pages read in about 10 s.

### PDF Compare — BUILT (potentials #15; owner's pick of 27 Nov 2026 — group 2 of the suggested order)
(`pdf-compare` in `src/tools/pdfcompare.ts`, the comparison `src/lib/pdfcompare.ts` (no DOM), engine `wasm/textkit/src/tokens.rs` →
**textkit-tokens.wasm** (feature `tokens`, 0.20 MB); unit `tests/unit/pdfcompare.test.mjs` 45, e2e `tests/e2e/pdf-compare.e2e.mjs` 44;
fixtures `tests/fixtures/compare/` — two versions of a supply agreement and the ten edits between them (`truth.json`), made by
`python3 scripts/make-compare-pdfs.py`.) The owner's words (potentials #15): "Two versions of a contract or agreement side by side,
changes highlighted on the pages".
- **Reading** (`tokensOf`): each page's characters with their boxes — MuPDF's structured text (`pageText` of PDF Redact), or on a
  scanned page the OCR's reading path (turned upright by `uprightByReading`, read at up to 300 dpi with the clean-up, never
  straightened; `ocrText` gives each character a share of its word's box and maps it back onto the page as shown) — become
  tokens: words (letters, digits and their marks; an apostrophe or a hyphen between letters and a full stop or a comma between
  digits inside the word: "Buyer’s", "e-mail", "1,25,000") and every other sign on its own. **A word broken over two lines**
  ("agree-" / "ment", or a soft hyphen) is one word, with a box on each line; it keeps its hyphen only where the documents
  write it with one elsewhere ("well-known"). **Running heads and page numbers** are left out (PDF → EPUB's rule, `headerKeys`,
  in the frame of the page's text — a page shown turned has them at a side; an option).
- **Comparing** (`keyOf`, `compare`): tokens in their compatibility form (ﬁ is fi), typographic quotes and apostrophes plain;
  capitals and punctuation ignored when asked. The engine: the `similar` crate's **patience algorithm** (chosen by measurement:
  on 60 stretches of real legal prose — the Federal Register's pages, a paper — with 615 known edits it found 609 exactly and
  no change that was not made; Myers' algorithm 598 and 10 changes that were none, a "the" matched far away; histogram 608, but
  it told a moved clause as the two clauses round it moved the other way — docs/WASM-AUDIT.md 190); then ours: **runs that are
  only added or removed slide** to where they read best (from a sentence's end, ending with one — git's indent heuristic for
  words); **a short equal run between two changes is taken into them** (diff-match-patch's semantic clean-up, capped at 3
  tokens and 20 characters: "thirty (30" → "sixty (60" is one change, not two round the "("); **a removed run put back
  elsewhere is a move** (the same tokens, or 80 % of them in order: "moved, with small changes"). A 5 s limit on the search.
- **The tab:** two pickers (passwords asked for; Swap), the options (capitals the same, punctuation left out, running heads
  left out, read scanned pages, their language), Compare → "10 changes: 5 changed, 3 added, 1 removed, 1 moved · 19 words
  added, 11 removed"; what is compared (words — not fonts, colours, pictures or the layout); notes for scanned pages read by
  the OCR ("a word it misreads shows as a change") or left unread. **The list:** each change with its kind, page and words in
  their context (struck / green / blue), a button that makes it current. **Previous / Next change** (round and round; Alt+↑ /
  Alt+↓ anywhere but a text box, N / P in the list or the pages), "Change 3 of 10 — original page 1, changed page 1"; the
  current change outlined on both sides and brought a third of the way down each column. **The pages side by side** (PC):
  each version's pages drawn by MuPDF as they come into view, the changes marked where their words stand — red on the
  original (taken out, changed), green on the new version (added, changed), blue for a move, a thin bar where words were added
  or taken out on the other side; a click on a mark makes it current. **Scroll the two together** (on): the word at the top
  of one column brought to the same height in the other (`counterpart`: an unchanged word's partner, a changed word to its
  change). **Phones:** one version at a time (Original / Changed). **Saved:** both PDFs with the changes as comments that any
  reader shows (`markPdf`: strike-outs on the original — "Now: …" —, highlights on the new version — "Was: …" —, carets
  where words were added or taken out, the move's places; the password kept) — `<name>-compared.pdf` —, and the list (Copy,
  `<changed>-changes.txt`). Nothing at open: MuPDF with the first PDF, textkit-tokens.wasm with Compare, the OCR with a
  scanned page.
- **Measured:** the test agreement (another font size, width, line and page breaks; ten words broken with hyphens; curly
  against straight quotes; other running heads and page counts) — exactly the ten edits; with every page of the new version
  turned (/Rotate 90) — the same ten, marked down the page; the new version scanned — the ten (a moved paragraph "with small
  changes" where the OCR ran two words together) and two signature lines the OCR does not read; the marked PDFs read back by
  MuPDF (each highlight and strike-out over its change's words), pypdf (the comments) and poppler (the text unchanged).

### PDF Tables → Excel — BUILT (potentials #16; owner's pick of 27 Nov 2026 — group 2 of the suggested order)
(`pdf-tables` in `src/tools/pdftables.ts`, the cells, the joining and the reading of amounts and dates `src/lib/pdftables.ts` (no DOM),
the finder `wasm/textcore/table.c` in **textcore.wasm** (`t_tables`, own C), the .xlsx and the CSV by **sheet.wasm**; unit
`tests/unit/pdftables.test.mjs` 71, e2e `tests/e2e/pdf-tables.e2e.mjs` 32; fixtures `tests/fixtures/tables/` — a bank statement of
two pages, the same with ruled lines, an electricity bill with two tables among its paragraphs, the statement's first page as a
scan; `truth.json` holds every cell — made by `python3 scripts/make-table-pdfs.py`.) The owner's words (potentials #16): "Bank-statement
PDFs → clean rows in Excel/CSV". MuPDF's own table finder (`table-hunt`) loses columns on every one of these PDFs: docs/WASM-AUDIT.md 191.
- **Reading a page:** its words with their boxes (MuPDF's characters, words between spaces; text running up or down a margin left
  out) and its ruled lines (PDF → EPUB's `readRules`: thin filled bars and stroked lines). A scanned page (`pageKind` of PDF Redact)
  is read by the OCR's reading path (set upright by `uprightByReading`, at up to 300 dpi, with the clean-up, never straightened),
  each word's box as tall as its line (`ocrWords`: the OCR's boxes hold only the ink, and the finder measures its gaps in word
  heights); "Read scanned pages" and their language are options.
- **Finding the tables** (`t_tables`, Tabula's and Camelot's two ways): **ruled** — horizontal and vertical lines that touch make a
  grid; two lines and more each way and two cells and more with words in them are a table, its columns and rows between the lines,
  the rows above the first with a number its header (at most two). **Lined up** — words on one line make a line, cut into chunks at
  gaps wider than 0.6 of the usual word height; runs of lines of two chunks and more (no gap above 2.2 word heights), with the
  narrow one-chunk lines among them (a narration wrapped onto a second line), are a table when three lines have two chunks; its
  columns are the stretches no chunk of its lines with a number covers (a chunk wider than 45 % of the table — a total across
  columns — left out); three of its lines must reach two columns or more (label-and-value lines, "Account number: … IFSC: …",
  are no table); a row starts at a line with a word in the **key column** (the leftmost one 80 % of the lines with numbers fill —
  the date) and takes the lines under it; up to two lines above, without numbers and in two columns or more, within 3.5 word
  heights, are its header (a rule between them). A one-chunk line at the end is a note under the table unless it follows as
  closely as a wrapped line. Tables in reading order, top to bottom.
- **A cell's text** (`cellText`): its words line by line, the lines joined by a space — or by nothing after a "/" or "-" (a
  narration wrapped at a slash: "…/CHEQUE 004521/" + "NARMADA PACKAGING LLP"). **A table that runs on over pages** (`joinPages`, an
  option, on): a table at the top of a page continues the last table of the page before when it has the same columns (within 2 %
  of the width) or the same header — the repeated header left out.
- **Amounts and dates** (`typed`, an option, on): 1,25,000.00 → 125000, (1,234.00) and 1,234.00 Dr → −1234, Cr and ₹ / Rs. / INR
  dropped; dates day first (07/11/2026, 7-11-26, 7 Nov 2026, 07-Nov-2026 → 7 November 2026; 31/02/2026 stays text); a reference
  or account number stays text (no grouping and more than 9 digits, or more than 15; a leading zero: 005953). **In the .xlsx a
  date is a real date shown as printed** (`excelCell` → sheet.wasm's `{ date, format, shown }`: 07/11/2026 → `dd\/mm\/yyyy`, the
  separators escaped — Excel reads a bare / in a date format as the computer's own separator, 01-11-2026 on many Indian Windows
  set-ups); in the CSV dates are ISO (2026-11-07) and amounts plain numbers. Off: every cell as printed.
- **The tab:** a PDF (a password asked for) → "Reading the tables" (the three switches, the language), the progress page by page
  → "Tables": "1 table found (a table that runs on over pages is one)"; each table a card — its pages, "46 rows · 7 columns ·
  columns that line up · a header row · joined over 2 pages, the header they repeat left out", the first 30 rows as printed
  (amounts right-aligned; the header sticky; the table scrolls in its own box), Excel / CSV (with a BOM, for Excel) / Copy (tab
  separated, to paste into a spreadsheet); **Save as Excel** (the phone's bar): every table a sheet ("Table 1 (pages 1–2)"), the
  header bold and frozen with a filter — `<name>-tables.xlsx`, `<name>-table-1.csv`. **The pages:** drawn by MuPDF as they come
  into view, each table outlined and numbered, its columns dashed; **Draw a table** — drag a box round a table it missed: the words
  inside are one table (`force`), "Table 3 (drawn)", with Remove. No table: what a table needs, said. The choices are kept while
  the page is open. Nothing at open: MuPDF, textcore.wasm and sheet.wasm with the first PDF, the OCR with a scanned page.
- **Measured:** the statement — one table of 46 rows and 7 columns over its two pages, every cell as printed (the narrations wrapped
  over two lines, the last one at the foot of page 2), the header read once; the ruled statement the same, its grid read, and
  **pdfplumber** (the unit suite's reference) reads its cells as ours do; the bill — its two tables and nothing of its paragraphs;
  the scan — the 30 rows of its first page, 90 %+ of the cells as printed, the header over the rule; the Excel file read back by
  **openpyxl** (dates datetime, amounts numbers, references text) and shown by **LibreOffice** with the dates as printed.

### Doc Scanner
Camera or upload; automatic page detection with draggable corners; perspective correction; enhance modes (Colour
clean, Grey, B/W adaptive threshold); multi-page → PDF (A4/Letter/fit) or JPEGs.
**As built after the Nov 2026 bug hunt** (`src/tools/scanner.ts`; page finder `src/lib/pagefind.ts` (glue, no DOM),
`src/workers/pagefind.worker.ts`, `src/lib/pagefind-client.ts`; unit `tests/unit/pagefind.test.mjs` 38, e2e
`tests/e2e/scanner.e2e.mjs` 37; fixtures `python3 scripts/make-scan-photos.py` (photos with exact corners) and
`python3 scripts/make-scanner-reference.py` (OpenCV's area resize) — need `pip install scikit-image
opencv-python-headless`):
- **Finding the page** (docs/WASM-AUDIT.md 121): the preview (1,100 px; 900 on phones) is made 224 × 224 with imgproc's
  `resizeArea` (OpenCV's INTER_AREA, pixel for pixel — what the network was trained on) and given to **DocCornerNet
  LEAN** (scanic-ml 0.2.0, MIT, 1.9 MB) on **ONNX Runtime Web 1.31** (the app's copy, shared with Text-to-Speech) in a
  worker, fetched with the first page (about 5 MB over the wire). Its corners are used when P(document) ≥ 0.5 and they
  make a convex page of at least 2 % of the photo (`startQuad`); else imgproc's outline (Otsu + the largest region);
  else the whole photo, 2 % in from the edges. The line under the photo says which ("page found", "outline of the paper
  found", "no page found"). If the finder cannot be fetched the tab says so once and goes on with the outline.
- **Pages:** only the preview is kept; the photo is read again, one page at a time, when saving (phones run out of
  memory with full-size photos). Every page has a thumbnail; move earlier / later (off at the ends), rotate, delete,
  "Whole photo", "Start over". Corners that cross or fold back are said under the editor, the preview dims, and saving
  is refused with the page's number. Handles: 26 px drawn, 46 px to touch, arrow keys (Shift = larger steps), a screen
  reader hears where each one is.
- **Saving:** pages straightened at up to 3,000 px; PDF (MuPDF): colour and grey pages as JPEG (quality 80), black and
  white as PNG (lossless — the smallest and crispest); A4 and Letter fit the page (turned for a landscape scan); "Fit to
  scan" = the scan's shape with A4's long side (297 mm). JPGs: quality 80 (B & W 85). Phones and PCs: "Use camera" /
  "Use webcam" — the camera stays open and every Snap adds a page (owner, 20 Nov 2026) — and "Choose photos"; Share.

### Book Page Flattener — BUILT (potentials #96; owner, 21 Nov 2026; built 27 Nov 2026 — group 1 of the suggested order)
(`bookflat` in `src/tools/bookflat.ts`, steps `src/lib/bookflat.ts` (no DOM), engine `wasm/imgproc/flatten.c` in
imgproc.wasm; unit `tests/unit/bookflat.test.mjs` 106, e2e `tests/e2e/bookflat.e2e.mjs` 37; fixtures `tests/fixtures/books/`
with ground truth, made by `python3 scripts/make-book-photos.py` — `tele.jpg` taken with a phone's 2× lens and saying so in
its EXIF, `--focal F --exif`.) The owner's words (potentials #96): "photograph two pages
of an open book → the curve near the spine flattened, the two pages split left and right, the lines straight → clean pages as
pictures or a PDF; the OCR tab and the Photo Dictionary then read printed books as well as a Kindle page."
- **The engine** (`p_book_fit`, `p_book_render`, `p_book_locate`, `p_book_project`; bindings `bookFit` / `bookRender` /
  `bookLocate` / `bookProject` in `src/wasm/imgproc.ts`): **Matt Zucker's page-dewarp method** (MIT, as page-dewarp 0.3.4
  has it) in our C — the text mask (mean adaptive threshold, dilated along the lines), word blobs (`cm_label`), chained
  into lines (spans: edges of at most 100 px, 1 px of overlap and 7.5° of turn, best first), sampled every 20 px; the page
  a sheet bent along one axis (z = a cubic of x, end slopes held within ±0.5) seen by a pinhole camera — its pose, the
  cubic, a height per line and a place per sample fitted so the model's points fall where the photo has them. **The
  camera's focal length** is the photo's own where it says it (EXIF FocalLengthIn35mmFilm, as phones write it: `focalFrom35`
  in `src/lib/bookflat.ts` — 26 mm on a 4 : 3 photo is 1.50 half-widths of the longer side), else 1.45 (a phone's main
  camera, a webcam); page-dewarp's 1.2 is a wider lens's. Each page's record keeps the focal length it was fitted with. **Ours** (measured, and why:
  docs/WASM-AUDIT.md 179): the fit by Levenberg–Marquardt with the per-sample unknowns eliminated (a Schur complement —
  milliseconds; page-dewarp's Powell took 5 – 90 s a page); the **working size from the letter height** (letters about
  7 px: close-ups and far shots alike); the **gutter** of a spread found from the word blobs in four bands before lines
  are chained (a straight line through the widest empty stretches near the middle; a gutter is at least 4 % of the text's
  width — wider than two columns of one page — and each side holds a fifth of the text), lines never chained across it;
  a strip of the facing page at a side left out; **lines held to the page's margins** (a second pass: the lines whose
  ends meet the densest start / end — justified text; indents, short last lines and headings free; a line the model fits
  far worse than the others — a table's ruled pieces, a caption beside a figure — left out and the page fitted again);
  **word blobs that are no print left out**: the paper's own top and bottom edges (the table on one side of the blob: the
  light end of the grey 3 px above and below it apart by more than 30 and a sixth) and specks of the table's grain (darker
  than the grey round them by less than the photo's words are — their darkest tenth above the words' median + 0.2, kept
  within 0.75 – 0.9); **the page's extent from the paper**: from the text outwards along the model until the light end of
  nine samples across the edge falls below the paper just inside the text (its 80th percentile, raised by the lightest
  step on the way) — page numbers, running heads and the margins come with it, a light table and a foreshortened margin
  are found; **a page of a spread reaches the gutter** on its inner side (the words nearest the spine stand on the steepest
  curl and seldom join a line of the fit; the spine's shadow is no paper's edge); at least half a line's height round the
  text; **drawn along the paper** — across, by the length along the curved sheet (the cubic's arc length), so the words
  near the spine are not squeezed —, bicubically in colour at the photo's own resolution.
- **Measured** (photos of `scripts/make-book-photos.py`: two printed pages (Literata, Liberation Serif, Noto Sans) bent
  near the spine — the slope falling off from the spine, θ0·e^(−s/L), a different curl per page and along the spine;
  `--thick` steeper and deeper; a phone's still or a video frame, turned and tilted; `--focal` another lens; the ground
  truth = where each printed point was seen): lines bent 0.026 line spacings (thick books 0.038; the photo 0.50;
  Leptonica's dewarp 0.27, page-dewarp 0.13); the flat page 0.38 % of its width on average from where the text was printed
  (40 pages; the photo 1.3 – 2.6 %), its shape within 0.8 % of the printed page's; photos of a 2× zoom, an ultra-wide lens
  and a webcam-like one, with the lens from their EXIF, 0.26 % (42 pages; without it, a 2× zoom's 1.75 %); 80 of 82 pages
  end at the paper with their running head and page number; OCR (the app's reading path) of 16 photos 90.7 → 92.4 % of
  the words, every page as well as the photo or better.
- **Which way up:** the letters' guess first (`textTurns` of `src/lib/upright.ts`); a fit is taken as lines of print only
  when they are (`found()`: 8 samples a line and more, fitted within 3 px — a photo held sideways makes short "lines" of
  letters joined across, about 4 samples each, fitted at 5 – 7 px); else the photo turned a quarter either way is tried
  and the turn that found the most text kept. A photo without print (a cup of coffee) gives no page, said.
- **Also a step of the OCR tab and the Photo Dictionary** (their shared reading path flattens a photo of an open book before
  it is read: §3 OCR, "Books").
- **The tab:** photos (or the camera — page after page, as the Doc Scanner) → each photo's pages flattened at once; a strip
  of every page in order, named ("Page 2: right page of IMG_0042.jpg"); for the page chosen: the photo with what was found
  drawn on it (a dot for each sample — the left page's orange, the right's green —, the gutter dashed, each page's outline
  as the model sees it, the chosen one heavier) beside the flat page; "Pages in this photo": Find out / One page / Two pages;
  **"Camera lens"**: "As the photo says (52 mm)" where its EXIF does, else "Main camera or webcam (1×, about 26 mm)", and
  Ultra-wide (0.5×), Zoom 2×, 3×, 5× for a photo that lost its EXIF in a chat app (a zoomed page flattened as the main
  camera's comes out skewed); turn the photo a quarter by hand; move a photo earlier or
  later; remove it. Clean-up: Colour (the paper whitened, the gutter's shadow evened out) / Grey / B & W / Original (imgproc
  `docEnhance`). Save: one PDF (MuPDF; "Fit to page" — each page its own shape, A4's length — A4 or Letter; B & W pages as
  PNG) or JPEGs (`book-page-01.jpg` …); Share on phones. Only a copy of each photo (≤ 1,600 px) is kept; the photo is read
  again when saving and each page drawn at most 3,200 px (2,400 on phones) from it at up to 4,000 px.


### Old Photo Album Scanner — BUILT (potentials #98; owner, 21 Nov 2026; built 29 Nov 2026 — group 3 of the suggested order)
(`album` in `src/tools/album.ts` + `.css`, the steps `src/lib/album.ts` (no DOM) in `src/workers/album.worker.ts`, the engine `wasm/imgproc/album.c` in
imgproc.wasm; unit `tests/unit/album.test.mjs` 42, e2e `tests/e2e/album.e2e.mjs` 35 (+ the camera sweep's two entries); fixtures `tests/fixtures/album/` — a
glossy print shot four times with a lamp's reflection moving with the camera, four prints on a dark table, three on a black album page (one under photo
corners, one faded), three on a scanner's white lid, with `truth.json` (every print's corners, the print as it is without glare) — made by `python3
scripts/make-album-photos.py`.) The owner's words (potentials #98): "a print photographed 3 – 4 times from different angles → the shots aligned and the
glare taken out (each spot kept from a shot where it does not shine); or several prints on a flatbed scan or a table → each found, straightened and
saved on its own — a parents' album digitised in an evening".
- **One print, glare out:** shots chosen, dropped or taken with the camera (it stays open: every Snap a shot), each read at most 2,400 px long (phones
  2,000); **the print found in each** by the finder below (the largest print covering 4 % of the shot; else the whole shot to drag in from — said); its
  corners adjustable (the shared corner editor: drag, the arrow keys), **Find the print**, **Snap to its edges** (`p_snap_quad`), remove a shot. **The
  frame** is the first shot's — unless another shows the print 1.3 times as large —: the print's shape from its corners and the lens (`p_rect_shape`;
  the photo's EXIF focal length, else the one the corners imply, else a phone's main camera), its size from its longest sides in the shot (at most
  2,400 px; phones 2,000). **Every other shot** is drawn into a copy of the frame at most 800 px long by its own corners — in the quarter turn that looks
  most like the first (`p_ncc`: a shot taken with the phone sideways) — and **lined up** with the first (`p_align_h`: Lucas–Kanade on a pyramid of four
  levels — a homography's eight parameters with a gain and an offset of the brightness, Tukey's weights, pixels at 242 and above left out); a shot that
  does not look like the same print (a correlation under 0.3), cannot be lined up, or lines up worse than 18 levels or over less than 35 % of the print is
  left out and said. **Joined** (`p_fuse`): each shot's colours matched to the first's (the median of their ratios where neither shines nor is dark), at
  every pixel the shots weighted by exp(−(L − L_min) / 10) of their brightness above the darkest there — glare only adds light. Joined again whenever a
  shot or a corner changes; the report: the shots joined, how much of the print came from the others where the first shone, each shot's glare.
  **Hold to compare** (the first shot alone, straight, its glare in it); turned a quarter either way; **Save picture** (JPEG 92, `<first shot>-scan.jpg`;
  phones share).
- **Several prints at once:** one photo or scan (at most 4,000 px; phones 3,000) → **the prints found** (`p_find_prints`, on a copy at most 1,200 px
  long): each pixel's ΔE in CIE Lab from the background — the median of a band 3 % deep round the edges —; Otsu's threshold **with hysteresis** (the
  pixels joined to clearly different ones that differ at all — 2.5 × the band's own spread, at least 5: a print's dark night sky on a dark table stays
  with the print); closed, **holes filled**; each part covering 0.4 – 90 % of the picture: its hull, the largest quadrilateral on it, then **its sides
  fitted from the directions of its outline on the hull** (two pairs of near-parallel sides; a corner cut off by a photo corner, a notch where the print
  is the background's colour, go another way or lie inside the hull and are left out; Tukey-reweighted lines) and the corners where they meet; snapped
  at the photo's resolution; top to bottom, then left to right. The photo with each print outlined and numbered; a tap on one (or ‹ ›) chooses it, its
  corners to drag; **Add a print**, **Remove this print**, **Snap to its edges**, **Find the prints again**; each print drawn straight in a grid (turn
  either way and Save each); **Save all prints** (one JPEG — several in `<photo>-prints.zip` —, listed under Saved). Tip: on a scanner, a sheet of dark
  paper over the prints in place of the white lid.
- **For both:** **Restore faded colours** (`p_auto_levels`: each channel stretched from its 0.5 % to its 99.5 % point, read inside 8 % of each side so
  that a print's white border does not set the bright end — measured: 16.7 levels from the picture against 23.8 read over the border); **Trim the edges a
  little** (0.6 % off each side — no sliver of the table, a scanner's shadow line; on at first). Kept while the page is open; the photos live in the
  worker; nothing is stored or sent. **Lazy:** at open the tab's code (16 KB, 1 KB of styles); the worker (27 KB) and imgproc.wasm with the first photo;
  leaving the tab ends the worker.
- **Measured** (unit, on the test photos; e2e in the browser): every shot's print found by itself within 0.12 px; the joined print 1.48 levels from the
  print as the first shot's camera sees it without its reflection (that shot alone 9.3), 1.1 – 1.8 where each shot shone (alone 21 – 25) — in the
  browser, saved, 1.62 and 1.2 – 2.0; with corners off by up to 8 px, one shot's corners turned and another print among the shots, 1.47 (the stranger
  left out, the turned shot turned back); two shots alone 2.4 and 1.5 where each shone; every print of the three scenes found, its corners within 0.05 –
  2.4 px (the largest on the scanner: its shadow line), the one under photo corners within 0.07; drawn straight, a cat print 4.1 levels from its picture
  on the table and 2.1 on the scanner; the faded print restored 16.7 levels from its picture (faded 42.1; in the browser 18.6 against 42.4).

### Newspaper Clipper — BUILT (potentials #110; owner, 21 Nov 2026; built 27 Nov 2026 — group 1 of the suggested order)
(`clipper` in `src/tools/clipper.ts`, steps `src/lib/clipper.ts` (no DOM), the hand-over to Text-to-Speech `src/lib/handoff.ts`;
unit `tests/unit/clipper.test.mjs` 156, e2e `tests/e2e/clipper.e2e.mjs` 48; fixtures `tests/fixtures/news/` with every story's
words, made by `python3 scripts/make-newspaper-photos.py`; measured with `node scripts/measure-clipper.mjs DIR` — the tab's own
code in Node.) The owner's words (potentials #110): "photograph a newspaper article that runs over several columns → the page
found and straightened, the reader taps the blocks of the article (a page holds several stories) → its columns stacked one
under another in reading order with the headline on top — PDF → EPUB's rule for side-by-side pieces, each marked 'part 1',
'part 2' … → one clean, tall picture that reads on a phone by scrolling, a PDF, or its text (to copy, or to hear with the
Text-to-Speech voices); an article continued on another page joined from a second photo".
- **Reading a page** (`readClip`): the photo at most 4,000 px → the page found and straightened (the OCR tab's finder:
  `src/lib/pagecrop.ts`, the Doc Scanner's network where the outline is not a page's) → set upright and level
  (`src/lib/upright.ts`) → **sharpened** (imgproc's unsharp mask, 1.0) and cleaned up (`docEnhance`, grey) → read by Tesseract
  **laid out as a page** (PSM 3: its blocks — a headline, a column, a caption). Read again **sharper** (2.0), the reading that
  scores better kept, when the first shows that Tesseract's layout went wrong: words in blocks it took for vertical text
  (`readingOf` counts them: `vertical`) or five lines of the page that no word covers (`unreadLines`: imgproc's ink regions with
  the words left out). Measured: Tesseract's layout lost whole columns next to a picture (its halftone finder grows into
  touching letters) and took soft columns for vertical text — both coming and going with a 1 % change of size; the light mask
  read both picture pages whole (536 → 673, 597 → 675 words), changed nothing on sharp pages; the strong one read the soft page
  (136 → 626). **The pictures**: the ink left once the words read are taken away, in areas three lines high and wide and more
  (`picturesOf`) — a photo, a drawing, a chart; blocks of their own.
- **The blocks** (`blocksOf`, on Tesseract's words): **a headline's line** has letters 1.3 × as wide as the text's and words
  1.15 × as tall (letter width, not height: Tesseract's boxes of a whole line of justified text were sometimes twice as tall as
  its letters); runs of headline lines are headlines wherever they stand in a block (inside one, only standing apart from the
  lines round it); a headline's lines that came as blocks of their own are one; a block over two columns is cut at the gutters
  no word crosses, and at gaps of a line and a half; a line read across the columns under a wide headline goes to the columns
  it stands over.
- **A story from its headline** (`storyOf`, on core boxes — `coreBox`: one word's box reaching into the block under it decides
  nothing): the headline, the first row of blocks under it (its columns, its picture and caption), the columns beside them that
  start with them (a short headline) unless a nearer headline of their own stands above them or their row goes up, block by
  block, to another headline (the columns under another story's picture), and each column on down to the next headline or a
  wide gap. **The order** (`readingOrder`): textcore's XY-cut on the blocks' core boxes, cut at gaps of 2 px (a headline can
  stand 10 px over its columns). Measured on 16 photos of the generator (`measure-clipper.mjs`, each story's headline tapped,
  the clipping held to the story as printed — its headline, its picture's caption, its text): **93 of 127 stories clipped
  whole** (95 % of their words in order, nothing of other stories), nearly all on the sharp photos; the misses are soft or
  badly lit photos (Tesseract reads them poorly — the tab says so) and a page whose edge the page finder cut.
- **The tab:** photos (or the camera — page after page, a story continued on another page joined from its photo) → each read
  in turn with its progress ("reading the page… 64 %", "again, sharper"); the page shown with every block outlined (dashed: a
  headline, dotted: a picture) and tappable — **a headline puts its whole story in** (tapped again, takes it out), any block
  goes in or out; "Stories on this page" lists the headlines as buttons (a phone's finger needs no tiny box); each chosen block
  carries its part number. **The clipping:** the parts in order, each movable up / down within its photo or taken out; the
  preview; **"Mark the parts"** (on: "Part 1", "Part 2" … — "· photo 2" when photos are joined) as large as the text; the
  clipping as wide as the story's widest column at the photo's own resolution (a second photo's text drawn the same size); a
  headline wider than that set again word by word to the width (it keeps its size); a picture made smaller to fit; a margin
  round it. Clean-up Colour / Grey / B & W / Original (`docEnhance` on each page). **Save picture** (JPEG, PNG in B & W; named
  after the headline), **Save PDF** (A4 pages inside half-inch margins, each ending between two lines or two parts —
  `pageCuts`), Share on phones; **its text** (editable) — Copy, Save .txt (CRLF), **Read aloud**: the Text-to-Speech tab opens
  with it (`give('tts', …)` / `take('tts')`, in memory: nothing stored). A photo read poorly (confidence below 60, fewer than
  25 words) gets "a sharper photo — closer, in good light, the phone held still — reads better". Each page is kept as a JPEG
  (a phone's memory) and a copy of at most 1,400 px for the screen; the clipping is cut from the JPEG when saved, in memory
  (no canvas limit).
### OCR
Tesseract 5 LSTM (tesseract.js-core wasm), **languages English, French, Spanish, German** (owner decision Nov 16 2026:
"don't bother about Hindi"; `@tesseract.js-data/{eng,fra,spa,deu}` 4.0.0_best_int, MIT, vendored) + "Mixed" (all four).
`cacheMethod: 'none'` so models are never stored in IndexedDB (stateless). Image upload, camera, or paste from
clipboard; optional pre-clean (imgproc doc enhance, grey); low-confidence words highlighted; copy / download `.txt`.
**As built after the Nov 2026 bug hunt** (`src/tools/ocr.ts`, engine `src/lib/ocr.ts` — shared with the Photo
Dictionary; e2e `tests/e2e/ocr.e2e.mjs` 24): tesseract.js 7.0.0 (docs/WASM-AUDIT.md 122). A failed download of the engine
or a language is caught through Tesseract.js's error handler (it otherwise waits for ever) and said in words; the next
try starts afresh. The picture goes to Tesseract.js as the PNG bytes it would make of it itself (`imageBytes`; it made them
after it was called, and a tab left in that moment had its worker ended under it — an uncaught error, found by the PDF
Redact suite); a worker ended so is refused in words. A reading below 60 % confidence is tried turned the three other ways (a copy of ≤ 1,200 px) and the
picture read the way that is clearly better (≥ 60 % and 20 points more), the line says so; buttons turn the picture
by hand. With the clean-up on, a dark picture (mean luma < 110) is inverted first. The newest picture or language wins.
**Camera (owner, 20 Nov 2026: "take a photo with the camera if it's on the phone, or with the webcam if it's on the
PC"; the first tab with it — then every picture tab: §3 "Camera in every tab that takes a picture"; e2e 57):** the
picker's own camera; Snap takes the full frame into the editor, scrolled into view (`reveal`), and its text downloads
under the photo's name (camera-20261120-211503.txt). The picker does not force the camera (screenshots, photos already
taken; an iPhone's picker also offers its camera app).
**Paste image (to-do #37; owner, 27 Nov 2026: "Make both ocr app and photo dictionary app take images, as input, from the
clipboard", "Make a paste button for ocr and photo dictionary apps on the pc too"; this tab and the Photo Dictionary):** a
"Paste image" button beside "Use webcam" / "Use camera", on PCs and phones (`imageInput(…, { paste: true })`; the button steps
aside with the camera's while the camera is open). It reads the clipboard with the browser's Async Clipboard API
(`src/lib/clipimage.ts`; read in the tap itself — Safari reads only there): Chrome on Windows, Linux and Android asks once
for leave, iPhone Safari shows its own "Paste" to tap. The picture (PNG first, then JPEG, WebP …; an SVG drawing last)
arrives as a chosen file does, named clipboard-20261127-091503.png (-2 … within a second), so the text downloads as
clipboard-….txt. Said under the buttons, in the device's words: text instead of a picture or an empty clipboard (how to
copy a picture there — a right-click's Copy image, a screenshot to the clipboard: Win+Shift+S, Shift+PrtScn; press and hold
on Android; Photos → Share → Copy Photo on an iPhone; a picture *file* copied in a file manager arrives only with Ctrl+V),
a refusal (where to allow it: the site settings' Clipboard; on an iPhone, tap Safari's Paste), a page without the focus.
A newer picture wins over a slow clipboard. Ctrl+V as before (it needs no leave). Where the browser cannot read the
clipboard from a button, there is no button. Unit `clipimage` 37, e2e `paste-image` 29 (Chromium's real clipboard granted
and refused, a stand-in for the rest; the OCR's text and the Photo Dictionary's words the same as the file's).
**The text on the clipboard as soon as it is read (to-do #38; owner, 27 Nov 2026: "Both the ocr and the photo dictionary app
should copy the ocr text to the clipboard immediately after conversion"; this tab and the Photo Dictionary):** the OCR tab's
text as its box shows it (the lists' marks and indentation kept), the Photo Dictionary's whole text (its words broken over two
lines put together, as shown), and the line beside Copy ("Copy the text" in the Photo Dictionary, a button of its own there)
says "Copied to the clipboard.". **Begun in the tap that starts the reading** (`src/lib/clipwrite.ts`, `laterCopy`): Chrome
writes to the clipboard while the page has the focus, Safari and Firefox only within a tap — and a reading takes seconds; so
the tap hands the clipboard a ClipboardItem whose text is still a promise, given when the text is read (Chrome and Safari
take such an item; Chromium keeps it until the text arrives). The tap is **Extract text** in the OCR tab, and in the Photo
Dictionary — whose reading starts as the photo arrives — **Snap, Paste image or Ctrl+V** (`imageInput`'s `onTap`, called in
the tap before anything is awaited; a tap's copy is the next reading's within 15 s, `FRESH_MS`); a photo chosen as a file
begins its copy when its reading starts (Chrome writes then; Safari refuses). Where the item is refused, the text itself is
written once it is there; where that is refused too (Safari, a photo chosen from the gallery), the line says "Not copied by
itself: this browser lets a page copy only when you tap — press “Copy”." and the button does it in one tap. **Dropped** — the
clipboard left exactly as it was — when nothing is read, a newer picture comes, the language or the turn is changed, or the
tab is left (the promised item rejected: no write left waiting). Not awaited by the reading: the buttons stay free. Unit
`clipwrite` 29 (stand-ins of the browsers' clipboards: promised items taken, refused, both refused, no ClipboardItem, one
that cannot take a promise, none), e2e `ocr-copy` 25 (Chromium's real clipboard: every write recorded with the event it was
made in — `click` for Extract text, Paste image and Snap, `paste` for Ctrl+V, none for a file —, the text handed over and
read back exactly; nothing read, a newer picture, the tab left → the clipboard as it was; no leave → said, Copy does it; a
stand-in with Safari's rule: the gallery photo said and copied by the button, Paste image copied by itself; a phone). The
suites share the browser's clipboard: the OCR and paste-image suites read without the leave to write (the OCR suite gives it
for its Copy check only), so their readings do not write to it.
**A photographed page straightened first (owner, 21 Nov 2026: "just like the photo dictionary, the OCR app should also
work really well from my phone" — `todo.md` #9; e2e 64):** with the clean-up on, the page of a camera's photo (a Kindle's
screen in its black body, a sheet on a table) is found and straightened before it is read (`src/lib/pagecrop.ts`, the
Photo Dictionary's) and shown in place of the photo, so the unsure words are marked on what was read; the line says
"the page was found and straightened". A page that gives fewer than 25 words → the whole picture is read too, the better
kept. A screenshot or a scan made by a program (more than a fifth of it exactly one colour: imgproc `p_flat_share`) is
read as it is — a white panel in it is no page. Measured on the generated Kindle photos: the clean-up of before read
1 % of a still in Noto Sans (the black body divided by itself), the photo as it is 81 %, straightened and cleaned 99 %.
Phones' Snap takes the camera's still (§3 Photo Dictionary, Progress). A reading below 60 % confidence (`POOR`) adds
"the text reads poorly: a sharper photo, closer and in good light, reads better" to the line under the text.
**The phone held sideways (owner, 21 Nov 2026 — `todo.md` #11: "turn it 90 degrees horizontally, either with my left hand or my
right hand … it can't understand a thing"):** both this tab and the Photo Dictionary set the text upright before it is
read (`src/lib/upright.ts` on imgproc's `p_text_turns`): after the page is found and straightened, the lines' axis
comes from each letter's nearest neighbour (letters of a word stand closer than the lines) and which end is up from the
letters that rise above the x-height against those that drop below the baseline (Latin script: more ascenders); looked
at 1,200 px long, then 800 and 1,800 (letters too small at one size, specks at another). Where only the axis is clear
(a blurred frame of a whole Kindle photo) a copy of at most 1,000 px is read both ways round and the better reading's
way kept (`uprightByReading`). The line says "the text stood sideways: the picture was turned a quarter to the left to
read it"; a picture turned with the buttons is read as it is shown. Works on the picture alone — a phone held either
way, a gallery photo, a page held sideways to a webcam. Measured: the page found in each of the four real photos turned
four ways gives the right turn in all 16 cases (unit `textturns.test.mjs` 36); the Kindle photo turned 90°, 270° and
180° reads 95 %+ of its words in this tab and gives 90 %+ of the upright photo's uncommon words in the Photo Dictionary,
also from a phone still lying across the picture (e2e).
**At any angle (owner, 21 Nov 2026: "especially on the phone, when I click it at different angles"):** both tabs level a
slanted photo and set it upright before it is read (`src/lib/upright.ts`), from two looks at the ink, both own C in
imgproc.wasm: **the lines** (`p_text_lines`: the ink of letter and word size projected across every direction, by a
degree and then a tenth; the direction with the sharpest profile — Postl's criterion, as Leptonica's skew finder uses
it — is the lines'; sound where letters run together on a soft photo, and exact to a tenth of a degree on the real
pages) and **the letters** (`p_text_turns`: the axis from each letter's nearest neighbour, the top from the letters that
rise above the x-height against those that drop below the baseline). A slant of 5° and more is levelled (the picture
turned back on a canvas that holds every corner, the new corners white). **Nothing they say is trusted alone**
(`uprightByReading`): on a soft photo the letters run together into words and a look can be wrong — the first version,
live for a few hours, turned two upright photos of the Kindle set over or sideways and read 2 % and 0 % of their words
instead of 98 % and 80 % (docs/BUGHUNT.md). Each picture a look suggests, and the picture as it is, is read quickly — the
middle, at most 1,000 px a side at its own scale (smaller copies and 700 px crops decided worse) — and scored by the words
read right as the OCR's confidence in each puts them (`score`: words of two letters and more; not the average
confidence — a page lying sideways is read confidently in a few places, the OCR turning some lines by itself); a change
is kept only when it scores above 1.15 × the picture as it is + 3. Nothing is read when both looks say upright and level
(never wrong on the set); only the picture as it is when its lines run across, nothing needs levelling and it reads at
65 % confidence or more (text upside down reads far below); when the looks see the lines run different ways (a desk's
stripes in a whole photo), each one's direction and slant is tried. The line says "the picture was levelled (12°) to read
it" ("levelled (7°) and turned a quarter to the left"; the Photo Dictionary: "the photo was …"). **Measured**
(`node scripts/measure-ocr.mjs DIR --prep page,page+level --tilt DEG`: the 24 Kindle and newspaper photos of
`scripts/make-kindle-photos.py`, turned on their own ground with a camera's noise; the page found and straightened →
also set upright and level): level 67.0 → 67.0 % of the words read right (none worse), turned 25° 53.9 → 63.0 %, −35°
46.1 → 59.3 %, a quarter 55.8 → 66.0 %, upside down 1.8 → 65.8 %. The cost: about one quick reading more for most upright
photos (two thirds of them; none where both looks agree). What still fails is the page finder on some tilted whole
photos (it takes a wrong outline) and photos too soft to read at any angle. Unit `textturns.test.mjs` 74 (the pages of
three real photos turned 8° … 200° come back level — the profiles measure the turn exactly —, a reader that knows the
page: wrong suggestions refused, the right way round kept) and `imgproc.test.mjs` (a made-up page at known angles and in
four orientations); e2e: the whole Kindle photo turned 30° and −40° reads 95 %+ of its words, a close-up of its screen
(no edge, words cut at the sides) turned 20° and −25° 90 %+ of the words of the close-up as it is, the two soft upright
photos the first version spoiled (`kindle-blur`, `kindle-comfortaa`) read as they stand — and the Photo Dictionary gives
90 %+ of the same uncommon words (`tests/e2e/_tilt.mjs`).
**A soft photo's way up (4 Dec 2026):** a soft photo reads as garbage every way round, and the scores of garbage decide nothing —
the tiled report of the document set was read upside down (24.7 upright against 33.8 turned over, both at 23 – 24 % confidence) and
gave 2.8 % of its words. Where the way chosen reads below 50 % (`UNSURE` in `src/lib/upright.ts`), the second reader (PaddleOCR)
reads the same windows — only its lines read across them count (a line it finds running up or down it turns and reads, so a window
lying sideways would read as well as one set upright) —, scored by its own measure of the words read right, and a way it reads
clearly better than every other (1.15 × + 3) is taken; where it cannot tell them apart, or is not there, the first choice stands.
The tab says "PaddleOCR is finding which way up the text stands". **Measured** on 282 photos of nine sets (the Kindle and newspaper
photos as they are, turned a quarter and a half, the document sets and the check sets): none reads worse; the tiled report 2.8 →
37.5 % of its words. Unit `textturns` (a stand-in second reader that knows the page), `readpage` (PaddleOCR's lines across and down).
**Documents — one reading path for both tabs (to-do #18; owner, 26 Nov 2026: "can u make the ocr app's ocr capability the
same quality as the Photo Dictionary's … works very poorly for a document that has formatting, rich text formatting like
bullet points, indentation, etc., especially using the phone camera. Also improve the quality when the document has a
watermark"; "no need to keep bullets and indentation in the text;.. but the ocr shold not get confused by them" — corrected
later the same day for the OCR tab, whose text is to keep them: to-do #31; "One
shared reading path is fine.. but make sure no functionality is compramised.. the high quality of the ocr is paramount
!!!"):** both tabs read through `readPage` (`src/lib/readpage.ts`), and each asks for its own steps (`ReadOptions`) — the
OCR tab: its clean-up switch, light text on a dark ground turned over, the turn buttons, a poor reading tried the other
ways round, four languages; the Photo Dictionary: "Photo of a screen". The engines are passed in (`ReadEngines`), so
`scripts/measure-ocr.mjs` (`--prep read`) and the unit suites run exactly the tabs' code. In order:
1. the picture turned as the reader turned it; at most 3,000 px;
2. **the page** (clean-up on): the Kindle finder's outline (`p_page_quad`) is checked edge by edge — a page is lighter
   than what lies around it (`p_quad_steps`: a step of 20 and more; an edge along the photo's border counts); with fewer
   than four such edges (a white sheet on a light desk) the Doc Scanner's network is asked too (DocCornerNet on ONNX
   Runtime, src/lib/pagefind.ts — fetched only then), its 224 px look fitted to the photo's edges (`p_refine_quad`; a
   corner may lie outside the photo where the page runs off it), and the outline with more real edges is taken. **An
   outline that leaves a fifth of the photo's letters outside is no page** (`p_quad_text`: on a scan with a strong
   CONFIDENTIAL the white area its letters fence in passed for the page; pages leave 0 – 8 % outside, such regions 25 –
   73 %). A flat picture's outline square on is a screenshot's panel (left alone); **no outline more elongated than 6 : 1
   is a page** (`MAX_ASPECT`: the most elongated page found in the measured photos is 1.49 : 1 — on Windows, where Chrome
   draws the OCR suite's dark test sentence in Arial, the outline of its one line was straightened as a page and its
   descenders cut off: "iumps … lazv doa"). Straightened; a strip of the desk or
   of a screen's bezel along its edges painted the paper's colour (`p_clear_border`: with a dark strip down its side
   Tesseract dropped a form's title);
3. upright and level (`src/lib/upright.ts`, above); its quick readings look at the window with the most ink
   (`p_ink_window` — the middle of a form is often blank paper) and read one block;
4. the clean-up: (OCR tab) a dark picture turned over; ("Photo of a screen") the moiré blurred; the document clean-up;
   **a watermark taken out** (`p_clear_wash`, below); **ruled lines and list marks cleared, the columns counted**
   (`p_clear_marks`, own C): a mark is the first thing on its
   line (nothing just before it — also no word run together on a soft photo, longer than the search for neighbours
   reaches: "UI" after a blob "Scuba Configuration" was cleared as a ticked box; `cm_run_before`, to-do #31),
   followed by a gap wider than every word space of that line — ● ○ ■ ▪ ◆ ► □ ☐ ☑ ☒, Word's "o" after a tab; a box
   (□ ☐ ☑ ☒: a frame with ink in its four corners, which no letter has) by any gap, as a checklist sets it off by a word
   space (to-do #31: a Google Docs checklist's boxes stayed and were read as "[J" and "[0"); **faint marks** — a box or a
   ring drawn in thin grey strokes, which a phone's photo softens below the ink threshold in places (a checklist's ☐ whose
   top and bottom came out fainter than its sides: two bars in the ink) — are looked for on the light ink: a frame or a
   round mark, the first thing on its line, paler than the letters after it, and only where another mark of the page
   stands at the same place on another line (a list: a pale letter of a light watermark stands alone); on a soft page
   (its letters pale) a blob without a hole as dark as the letters and as tall as they are (0.85 of the x-height and
   more) is a letter whose hole the blur closed — the "a." of a lettered list, set off by a tab, which #18's clean-up
   erased as a dot, or a roman "ii." run together — and stays; a small mark drawn thin is as pale but shorter (the ➢ of a
   soft frame, 0.67 – 0.78 of the x-height: kept, they made Tesseract read 33 % of the page instead of 46 %) and is
   cleared. Every mark cleared is listed where it
   stood and as what it was (the OCR tab puts it back: "The page's lists", below); and
   what only looks like one stays (the Spanish "o" after a word space, "i.", a colon, the dot of an i, a bullet between
   two words, a degree sign; and the word "a" at the start of a Kindle line, which a soft photo makes a solid blob — the
   first version cleared it); a rule is a long thin run with paper beside it from 2 px out (a table's grid, a signature
   line — not the middle of a soft word, not a bold word's top and bottom: the first version erased "Department" and
   "configuration" on a video frame of a form);
5. read as one block (Tesseract's mode 6, what Tesseract.js does unless told), or **as a page** (mode 3: its layout
   analysis reads each column on its own) when the page has two columns or more — gutters on a page of at least twelve
   bands of text, columns at least eighteen x-heights wide, the lines on the left reaching the gutter — within three
   x-heights in half its bands: a column set ragged-right ends a word short of it (a newsletter photographed with a phone was
   read straight across its two columns until 3 Dec 2026, 57.9 → 99.1 % of its words; `tests/fixtures/ocr/ragged-columns.png`)
   — (a form's labels and a table's cells are no columns). A page with rules, list marks or columns read less surely than 85 % is **read again
   the other way** and the reading with more words surely read kept (`score`, by 3 %);
6. a page found that gave fewer than 25 words: the whole photo read too, the better kept; (OCR tab) a reading below
   60 % tried the other ways round.
**Watermarks:** one as strong as printers make them (CONFIDENTIAL in grey, a red DRAFT, a blue stamp) is a second,
lighter level of ink under the text — laid out as a page, Tesseract took the text under CONFIDENTIAL's big letters for a
picture and left a paragraph out. When the ink of a light page has such a level of its own (a narrow peak in the greys,
with darker text below it), its broad strokes — wider than any letter's — are painted the paper's colour
(`p_clear_wash`); the text over it is darker and stays. Never on a page whose text is the grey itself (a Kindle's — the
first version painted a whole Kindle page white) or on a dark page. A light watermark needed nothing of its own: the
document clean-up and the page checks above read it as well as a plain page. Measured on the same six pages plain, with
a light watermark and with a strong one (each a phone's still, a video frame and a scan): plain 73.7 → 85.8 %, light
watermark 69.6 → 88.4 %, strong 74.4 → 82.3 % (a newsletter under a strong CONFIDENTIAL 50.3 → 90.6 %).
**Measured** (`node scripts/measure-ocr.mjs DIR --prep read` against the code before #18, checked out at d456729 and run
as the tabs ran it — `--prep page+level --psm 6`): the Kindle and newspaper photos 65.4 → 68.0 % of their words read right;
36 photos of the documents of `scripts/make-format-docs.mjs` (a phone's still, a video frame, a scan each) 71.6 → 87.1 %;
the same pages laid out harder 63.3 → 75.3 %; with watermarks (54) 72.5 → 85.5 %; lines that begin with a stray sign (a
bullet read as a letter) 148 → 73, 136 → 65, 225 → 116. **No photo reads worse:** a photo counts as worse only beyond
its own noise — the old code on the same photo shifted by 2 px moves up to 9 points on soft document photos (a form's
video frame 86.3 → 77.5 %), Kindle photos hardly at all. Time (Node, a quiet 4-core machine, 12 photos): 6.6 → 7.2 s a
photo, the Kindle photos as before. **PaddleOCR** (PP-OCRv6, RapidOCR 3.10, on the photos as they are) read less than the
new path on every set — Kindle 67.4, documents 81.6, harder 72.7, watermarks 81.6 % — but more on soft video frames
(watermarked frames 68.5 against 61.0 %): Tesseract stays the first reader; PaddleOCR became the second, for soft photos,
at the owner's word (below). The measuring script used to read every page in mode 3,
which the tabs never did (Tesseract.js reads mode 6 unless told): the earlier numbers of this section were of mode 3.
Not measured: Tesseract's float "best" models (the tabs use best_int, the same network in 8 bits) — the host refused
the download here. Unit `pageclean.test.mjs` 50 (`tests/fixtures/ocr/`: marks.jpg — every kind of mark and its
look-alikes, a table; columns.jpg; soft.jpg — blurred justified lines that begin with "a"; the watermark taken out, grey
text and dark pages left alone), `readpage.test.mjs` 22 (a stand-in reader: every step of both tabs), `pagecrop.test.mjs`
47 (with the real watermark scan
`doc-memo-watermark-scan.jpg` and the network); e2e OCR and Photo Dictionary: three photographed documents
(`doc-checklist-draft-still`, `doc-newsletter-frame`, `doc-memo-still`: 85 – 92 %+ of their words in reading order, no
mark read as a letter, no rule as |) and the watermark scan read whole (95 %+).
**The second reader: PaddleOCR for soft photos (owner, 26 Nov 2026: "Ok use PaddleOCR fallback for soft photos").** A
reading Tesseract is unsure of — its confidence below 88 (`SOFT` in `src/lib/readpage.ts`: soft video frames, a shaken
still) — is read again by **PaddleOCR**: PP-OCRv6's small detector and recogniser (Apache-2.0, 31.2 MB, out of the RapidOCR
3.10.0 wheel on PyPI — `scripts/assets.json`) on ONNX Runtime Web in a worker of its own (`src/workers/paddle.worker.ts`),
fetched from this site with the first soft photo and kept for the visit. It reads the page Tesseract read (found,
straightened, set upright and level) as it stands, or cleaned up where the clean-up cleared list marks or turned a dark
page over (`secondPicture`: the clean-up is made for Tesseract — on a Kindle's grey e-ink it cost PaddleOCR up to 10 points
a photo, and on formatted documents the marks and rules it clears are what PaddleOCR misread). **The reading with more
words read right as each reader's own confidences say is kept** (`expectedRight`: every word of three letters and more
counts the share of words its reader gets right at its confidence — `RIGHT`, measured on the training photos and made
monotone; Tesseract's words at 95 are right 97 times in 100, PaddleOCR's at 99.9 only 91: it is sure of words that are not
there). The pipeline is RapidOCR's, ported (`src/lib/paddle.ts`; the pixel steps in imgproc.wasm in OpenCV's own
arithmetic — INTER_LINEAR's fixed point, fillPoly's pixels for the box scores) and held to RapidOCR's Python (unit
`paddle` 51, `scripts/make-paddle-reference.py`), **without its direction classifier** (it turned 134 of 3,611 upright
lines over, every one then read as garbage; the page is set upright before). A page of columns is read column by column:
textcore's XY-cut is given the middles of PaddleOCR's boxes (`cutInput` — the boxes reach past their text, neighbouring
lines touch, and the narrow gap under a title above two columns hid the way into them: in order, 19,986 → 26,547 of the
27,859 words PaddleOCR read on the multi-column photos). Both tabs say it in the line ("the photo was soft: PaddleOCR
read it"), show the progress ("Fetching PaddleOCR, the second reader (12.0 of 31.2 MB, once a visit)…", "PaddleOCR is reading
the soft photo: line 12 of 41…"), mark its words below 85 as unsure and give the "snap again" hint below 85
(`PADDLE_UNSURE`, `PADDLE_POOR`); models that cannot be fetched leave Tesseract's reading, the reason in the line.
**Measured** (the readings of `OCR_JSON=DIR OCR_JSON_MAXCONF=92 node scripts/measure-ocr.mjs SET --prep read --paddle`;
the rule worked out on 114 photos, checked on 78 made afresh — `make-kindle-photos.py --first 100`, `PHOTO_SALT=check1
make-doc-photos.py` — and on 12 newspapers more, `--first 200`): training 80.6 → 86.6 % of the words read right (Kindle
and newspapers 67.9 → 71.9, documents 87.1 → 93.1, harder 75.3 → 81.6, watermarked 85.5 → 92.2); the second set 83.8 →
93.4 % (Kindle and newspapers 80.0 → 89.7, documents 85.3 → 94.3, watermarked 84.4 → 94.5); 20 newspapers 52.6 → 65.6 %;
**no photo worse.** A newspaper whose columns stand closer than PaddleOCR's boxes reach is read across them (one box for
two columns' lines: newspaper-101, 75.5 % against Tesseract's 97.9) — such pages were read surely by Tesseract and never
reached the second reader. The cost: a soft photo is read once more — 15 – 30 s in Node on a 4-core machine, a phone
longer, with the progress shown; a sharp photo nothing. Unit `readpage` 38 (both readers, the picture, the columns, the
rule), `paddle` 51; e2e OCR 91 (a soft checklist frame 60 → 93 % and a two-column newsletter frame 72.5 → 94 %, the
models fetched only then — three files, once a visit —, refused models), Photo Dictionary 124 (the checklist frame: 21 of
the 25 uncommon words of a clean copy, Tesseract alone 16).

**The page's lists kept in the OCR tab's text (to-do #31; owner, 26 Nov 2026: "In the OCR app, the rich formatting should be
preserved, the bullet points, etc. In the photo dictionary app, it need not be, only because the actual OCR rendition is
needed for me to further select a phrase that I could then look up in Wikipedia"; the owner's choices: plain text with the
marks at the line starts and nested items indented — in the text box, Copy and the .txt —, lists only: bullets, check
boxes, numbered and lettered items, indentation).** The reading is not changed — its words, their order and its lines stay
as the reader gave them (`readingOf` in src/lib/ocr.ts gives Tesseract's lines; PaddleOCR's reading has its lines too). The
marks the clean-up clears before the page is read (step 4) are listed by `p_clear_marks` — where each stood and what it
was: a dot, a ring (Word's o; a ring whose hole the blur closed, by being paler than the letter after it), a square, a
diamond, a triangle, an empty box, a box with a tick or a cross (by the quarters of the box its ink fills — a cross fills
all four, a tick leaves the top left empty), a ring round a dot — and `src/lib/listtext.ts` sets the reading out with them:
- each mark is put back before the word that followed it — • ◦ ▪ ◆ ► ☐ ☑ ☒ ◉ (the size of a mark is not told: ● and • are
  one) — matched by the height of that word, so a page not quite level keeps its marks on their lines; a mark PaddleOCR
  read as a character (it reads the page as it stands when the clean-up saw fewer than two signs of a list) is left out;
- a line that begins with a list's label as text — a number, letter or roman numeral (i … xxxix) with its full stop or
  bracket (1. 2) (3) a. B) iv.), or a mark the reader read itself (– - * + > ➢ ✓ …) — is an item too; "1.2" (a numbered
  heading) and a number alone are not;
- an item is indented four spaces a level: the levels are the places the items' marks or labels stand at, left to right,
  counted afresh for each list — a list ends at a line that starts left of its items' text, at the top of a new column,
  or well below its last line (three lines' heights);
- a line an item runs on to (it starts under the item's text, within three quarters of an x-height — a table right after
  a checklist starts a little left of it and is no part of the last item) is set under that text — four spaces a level
  and the mark's or label's width and a space; a line under a parent item after its sub-list belongs to the parent;
- the blank lines Tesseract puts between one list's items (its paragraphs) are left out where they stand as close as
  lines; around a list they stay.
A page without a list keeps the reading's text exactly. The Photo Dictionary keeps its text plain (its e2e suite checks
that no mark comes back). **The reading itself** changed only where the clean-up did: checklist boxes cleared after a word
space, faint marks cleared, a soft "a." or "ii." kept as letters (step 4) — and a label kept counts with the cleared marks
where the marks decide which picture PaddleOCR reads and whether a page is read again (`listSigns` in src/lib/readpage.ts:
counted as the marks are, a soft report frame with its "ii." kept went to PaddleOCR as it stood and read 70 % of its words
where it had read 74 %). **Measured** (`OCR_LIST=DIR node scripts/measure-ocr.mjs SET --prep read --paddle` against the
build before #31 on the same sets; every list line of the pages held to `scripts/make-format-docs.mjs`'s `<page>.lists.json`
by `tests/lib/listscore.mjs`): **the reading as before** — the same photos read in the same order by both builds
(Tesseract learns from the pages read before it in a process): the documents (108 photos of 18 pages — a phone's still,
a video frame and a scan of each, photographed twice) 92.2 → 92.2 % and 94.5 → 94.5 % of their words read right, the
harder set 81.7 → 81.6 %, the Kindle sets 71.9 → 71.9 % and 89.7 → 89.7 % (every photo as before), newspapers 66.4 →
66.3 %; no photo worse beyond its own noise — the most, a soft memo frame 92.1 → 89.8 % (shifted by 2 px it reads alike
or better: 91.1 / 92.4 / 92.8 against 91.1 / 91.8 / 92.8) and a soft checklist frame 81.7 → 80.2 % (one ○ more cleared,
PaddleOCR reads its line a little otherwise; shifted: −2.0, 0, 0, where the old build alone moves 3.5 points); stray
signs where bullets stood 193 → 189 lines; every photo's text holds exactly the reading's words. **The lists** on those
108 photos (before: none — no marks, no indentation): 565 of the 756 list items set out as on the page, mark or number
and level (74.7 %: scans 90.5 %, phone stills 79.8 %, soft video frames 54.0 %), 285 of the 334 lines an item runs on to
set under its text (85.3 %), the marks the clean-up clears written as what they were 89.4 %; 20 lines set out as list
lines where the page has none.
**Not kept:** a ✓ used as a bullet (the clean-up does not clear it; Tesseract reads "v" or "+"), ➢ (read as ">" or ">»":
its indentation is kept, not its look; on a soft photo, its point blurred round, it is cleared and written •), a mark too
soft or too small to see; headings and tables (the owner: lists only).
Tests: unit `listtext` 73 (marks, levels, run-on lines, numbers and letters, paragraphs, columns, a table after a checklist, a slanted page,
PaddleOCR's reading of a mark, Tesseract's real reading of the memo photo: 14 of 14 items, 9 of 9 run-on lines),
`pageclean` 71 (each mark of marks.jpg listed as what it is; four lossless pictures of what `p_clear_marks` gets —
`OCR_MARKS=DIR node scripts/measure-ocr.mjs … --only PHOTO` writes them as `PHOTO.read.marks.png`: a phone's still of a
checklist — faint rings and boxes —, a soft memo frame — closed rings, the "a." kept —, a soft report frame — its ➢
cleared, its "ii." kept —, a soft form frame — "UI" after a word run together kept), `readpage` 39 (`listSigns`),
`pagecrop` 50; e2e OCR 95 (the photographed memo, checklist and
newsletter held to their pages' lists; .txt and Copy with the marks), Photo Dictionary 127 (its text stays plain) — both also on Windows (the Windows check, runs 12 – 13).

**Books — their pages flattened first (potentials #96 as a step of both tabs, the last of the owner's group 1; built 27 Nov
2026 — the owner, 21 Nov 2026: "the OCR tab and the Photo Dictionary then read printed books as well as a Kindle page").**
With the clean-up on, before the page finder (`bookPages` in `src/lib/readpage.ts`): the Book Page Flattener's fit
(imgproc's `p_book_fit`, `wasm/imgproc/flatten.c`) on a copy of at most 1,600 px, the photo turned a quarter either way when
the lines run up and down it (`analyse` of `src/lib/bookflat.ts`), the camera's lens from the photo's EXIF where it says
(FocalLengthIn35mmFilm: both tabs read it with `readExif`; else a phone's main camera — measured: wide-angle photos 94.0 →
96.0 % with their lens). **A book** (`isBook`): **two pages** either side of a gutter (no flat photo of the ~400 measured gave
the fit two pages) — kept when the flat pages read surely (Tesseract's confidence 88 and more: every such spread read better
or as well); read unsurely (a soft close-up), the page is read the usual way too, each reading gets its second reader
(PaddleOCR) where it is soft, and the reading with more words read right as each reader's confidences say is kept — on a tie
the flat pages, whose words stand in order (measured: a soft 2× close-up read 13 % of its words flattened against 32 % the
usual way); **one page** — bent by 1.2 % of its width and more (`bendOf`: the paper's curve against its chord; flat pages
0.05 – 1.1 %, a book's 1.2 – 9 %), 15 lines and more, fitted within 1.6 px — **read both ways**, the flat page kept only when
its reading scores 5 % more than the page found the usual way (`BOOK_BY`; a strong watermark's big diagonal letters bend a
flat page's fit as a curl does — flattened, such pages read 4 – 70 % of their words instead of 90 – 100 %). Each page is drawn flat from the photo at the
photo's resolution (`renderPage`), a spread's left page above its right one with a white gap (`stackPages`: one block of text,
in order), then set upright (a book photographed upside down), cleaned up and read as any page; the OCR tab shows the flat
pages in place of the photo and says "the book's two pages were flattened (the curve near the spine taken out) and are read
left, then right"; the Photo Dictionary's line says it too. Flat pages that give fewer than 25 words: the page found the usual
way is read too, the better kept. A poor reading tried the other ways round (the OCR tab's retry) takes the page finder, as
before. **Measured** with the tabs' own code (`node scripts/measure-ocr.mjs SET --prep read --paddle`; `read+noflat` and
`read+flatall` force the step off, or on every page whose lines are found; the photo sets made by `scripts/make-book-photos.py`,
`make-kindle-photos.py`, `make-format-docs.mjs` + `make-doc-photos.py`; `--focal F --exif` for other lenses): 16 photos of
open books 90.2 → 93.2 % of their words read right in order, 12 of thick books 53.7 → 88.0 % (a thick book's single pages 62.6
→ 92.7 %), 8 taken with an ultra-wide lens 84.9 → 96.0 %, 8 close-ups with a 2× lens 63.9 → 67.3 % (soft: some read under a
third either way), the repository's four 82.4 → 98.3 % (`thick.jpg` 35.0 → 98.6 %); **no photo reads worse** — of 390 flat photos (Kindle pages and
newspapers, documents, the same with watermarks, each set twice) the rule took two, both strong CONFIDENTIAL newsletters, read
them both ways and kept the usual reading. Forced onto flat pages the step costs points (newspapers 87.2 → 83.3 %, watermarked
documents 92.2 → 88.4 %): hence the rule. The cost: the fit on every photo read with the clean-up (0.1 – 0.2 s in Node), a
second reading for a single page that passes the rule or an unsure spread (and its second reader). Unit `readpage` 70, e2e
`ocr-books` 25 (both tabs on `tests/fixtures/books`: 97.8 – 99.1 % of the words in order in the browser; the Photo Dictionary
finds 90 %+ of the uncommon words of a clean copy of the text).

### Camera in every tab that takes a picture (owner, 20 Nov 2026)
Owner: "In all apps that offer to upload an image, also add the option of taking a photo if it's a phone app, and take
the photo with a webcam if it's a PC app." No engine to fetch: the browser's getUserMedia.
- **`liveCamera` (`src/lib/livecam.ts`):** "Use camera" on phones — the back camera; the camera-switch symbol turns to
  the front one — and "Use webcam" on PCs — the default webcam; "Switch camera" goes through the others when there are
  more. A live view in the page (up to 4K, the whole picture, not mirrored so text reads the right way; a selfie's view —
  the résumé photo, `facing: 'user'`, front camera first — is mirrored as a mirror is, the photo is not). Snap hands
  over the frame as pixels and, for tabs that read files, as a JPEG (quality 0.92) named as a phone names its photos:
  camera-20261120-211503.jpg (-2, -3 … within a second). One photo: Snap closes it; several (`multiple`): it stays
  open, a shutter flash (none with reduced motion) and "n photos taken", Done closes it.
- **It closes** on Snap, Cancel / Done, a file chosen, dropped or pasted instead, another camera of the page opening (one
  at a time — an iPhone cannot hold two), its box hidden by another mode (a ResizeObserver: no camera left running
  unseen), and when the tab is left (`onLeave`, registered as it opens — no tab has to remember it). A camera that
  answers after that (the permission question was still open) is stopped at once; one that stops by itself is said;
  refusals in words (`cameraError`). While it is open a phone's fixed action bar steps aside (`html.cam-open`) and
  `reveal(el)` (`src/ui.ts`) brings the view and its buttons in between the sticky tab rows and the screen's foot.
- **Where:** built into `imageInput` — Image Editor, Photo & Signature Resizer, Background Remover, Cartoonizer, Image to SVG, Clipart Maker, Blur &
  Redact, Text on Image, OCR, Signature Maker, Sign PDF, Photo Dictionary (21 Nov 2026), and the camera helpers of 27 – 28 Nov
  2026 — Router Sticker → Wi-Fi QR, Visiting Card → Contact, Paper Deadlines → Calendar, Bill Splitter by Photo, Camera Reader, the Screenshot Annotator (28 Nov 2026 — several pictures: the camera stays open, every Snap a picture of the guide), Measure
  from a Photo (29 Nov 2026), Handwriting Analysis and the Social Media Sizer (4 Dec 2026), the Aadhaar & e-Invoice QR Verifier (5 Dec 2026)
  (`camera: false` for Passport
  Photo, which has a camera of its own); `imagePicker` (a file picker with the camera, photos arriving as files) — Batch Images,
  HEIC → JPG, Watermark (photos and the logo), Collage, Doc Scanner, Images → PDF, Slideshow (several photos each), the PDF / EPUB Creator's pictures
  (5 Dec 2026 — the camera stays open, every Snap a picture in the document), the GIF Maker's photos
  (5 Dec 2026 — the camera stays open, every Snap a photo of the slideshow), Safe ID
  Copy (a card's sides), the Screenshot Finder (28 Nov 2026 — every Snap a picture to search; "Choose a folder" beside the camera on PCs), the
  Old Photo Album Scanner (29 Nov 2026 — shots of one print: the camera stays open, every Snap a shot; and a photo of several prints), the
  Cartoonizer's own style painting, the Background Remover's background photo, the logo / signature / photo of GST
  Invoice, Rent Receipt and Resume; EXIF / Photo Info (owner, 21 Nov 2026 — a photo taken in the page carries no
  metadata, and the tab says so: "Taken here in the browser …"); FFmpeg's main picker (owner, 21 Nov 2026 — the
  snapped photo is the file to work on) and its picture inputs (logo, the picture for a sound, picture-in-picture;
  shown when a task asks for one). The phones' native camera inputs (Doc Scanner, Signature Maker, Sign PDF) are gone
  — the live camera does it on both. **Beside the camera button, "Paste image"** where a tab asks for it (`paste: true`:
  the OCR and the Photo Dictionary — to-do #37; `liveCamera`'s `beside` holds it in the camera's row).
- **Without a camera, on purpose** (EXEMPT in the sweep): SVG Optimizer (it takes SVG drawings, which no camera makes); the Long Screenshot
  Stitcher (it joins screenshots, which no camera takes — a photo of a screen does not line up with another row for row); Is This
  Screenshot Real? (it checks a picture someone sent — one taken here and now has nothing to check); the Duplicate Photo Finder (it looks for
  copies among photos already taken — one taken here and now is a copy of nothing); the QR & Barcode Scanner keeps a camera of its own.
- **Tests:** `tests/e2e/camera.e2e.mjs` — every picture picker a tab shows, on a PC and a phone, has the camera in its
  card; in every tab the stand-in camera (`tests/e2e/_camera.mjs`: a canvas stream showing a sentence) is opened, Snap
  pressed (twice and Done where a tab takes several) and the tab's result checked; modes, one camera at a time,
  leaving; phones: the back camera, the résumé selfie mirrored, pages one after another in the Doc Scanner. The OCR
  suite holds the component's behaviour in detail (what Snap takes is read back; Switch; late and refused answers).

### Photo Dictionary (`photodict`, Text, **PC + mobile** — owner request, owner chose the name) — BUILT
**Owner, 21 Nov 2026:** "Looks like you missed out the photo dictionary app" — it was mobile only (the owner's choice of
16 Nov), so a PC showed only "made for phones"; asked, the owner chose **PC + phone, the photo from the webcam on a PC**.
Its own camera gave way to the shared live camera of every picture tab (`imageInput` — the back camera on phones, the
webcam on PCs, "Switch camera", closed on leave); "Share list" sits in the phone's fixed bar once there is a list. e2e
55: a PC's webcam showing the book page → Snap → the same 20 words as the photo file. **"Paste image"** beside the camera
button, on PCs and phones (to-do #37 — as the OCR tab: §3 OCR, "Paste image"). **The page's whole text on the clipboard as
soon as it is read**, with "Copy the text" beside it (to-do #38 — §3 OCR, "The text on the clipboard").
**The upgrade (owner, 21 Nov 2026 — "make a note of this and build it out when you come to it"; after the PDF → EPUB
fix) — BUILT 21 Nov 2026** (items 1 – 4: 31dbd3e; item 5: abe1d69, cd07746, 5617e29, d4f5b2d and the "snap again" hint
after them):
1. **Wikipedia under every word:** after the OCR and the word list, each word gets — besides its dictionary meaning — a
   **live look-up on the Wikipedia API**, shown in a little box under the meaning (a summary of the article). This adds
   `en.wikipedia.org` (Wikimedia REST, e.g. `/api/rest_v1/page/summary/<title>`, CORS without a key) to the approved
   data APIs: CSP `connect-src`, §3a's table, `no-external.e2e.mjs`'s allowlist; only the word (or phrase) is sent; the
   reply shown as plain text; mocked in the tests.
2. **As many words as are uncommon, not a fixed 20:** the list stops where the words turn common ("the" …) — fewer than
   20 when the page has fewer uncommon words, more than 20 when it has more.
   **Shown A → Z (to-do #12, owner, 21 Nov 2026 — done):** "don't change the list of words, just sort them in alphabetical
   order … so that I can quickly locate the word which is in my mind": the same cards — the words the ranking chose,
   their meanings and rarity labels — in alphabetical order without regard to case or accents (`alphabetical` in
   `src/lib/dictionary.ts`; the ranking still decides which words, and looks the rarest up first); the line above says
   "A → Z", Share list gives the same order; a phrase you select stays at the top. Unit `photodict-order` 6, e2e 115.
3. **The complete OCR text before the list, on phones and PCs,** where a phrase can be **selected** (touch selection on a
   phone, the mouse on a PC) and **searched on Wikipedia**: the phrase is added to the list — looked up on Wikipedia
   only (a phrase has no dictionary entry).
4. **Words broken over two lines are one word** (owner, 21 Nov 2026: "If words have a hyphen or a dash between them
   because they have to go to the next line … treat them as one word"): every line-end mark OCR gives — `-`, `‐`, `–`,
   `—`, `¬`, the soft hyphen — joins the two halves in the word list, in the shown text (a tap on either half looks up
   the whole word), in a selected phrase and in the Wikipedia look-up; a real compound that falls at a line end keeps
   its hyphen (well-known, self-evident). (The ranking already joins a line-end `-` when a half is no word or the joined
   word is at least as common — `rare.c`; the rest is new.)
5. **The phone's photo of a Kindle page reads as well as it can** (owner, 21 Nov 2026: "it has to work extremely well on
   my phone, especially when I take pictures of my Kindle" — the standing note at the top; his report: worse on the
   phone than with the webcam): Snap takes the camera's full-resolution still where the browser can (ImageCapture
   `takePhoto`, Android Chrome; continuous autofocus), else the frame; a set of Kindle-page photos (generated: e-ink
   grey, moiré, tilt, blur, noise; and the owner's own when he sends them — "Save this photo" under the thumbnail saves
   exactly what was read) with the words read right measured for each clean-up (moiré, contrast, straightening, scale),
   the best kept, and the suite holds that accuracy.
   **Progress (21 Nov 2026):** the measuring is built — `scripts/make-kindle-photos.py OUT --count N` (photos of a
   Kindle Paperwhite page in Literata / Noto Sans / Liberation Serif / Comfortaa and of newspapers, the camera's still or
   a video frame, tilt, focus, noise, glare, moiré, each with its words) and `node scripts/measure-ocr.mjs OUT --prep
   app,page` (the app's OCR and imgproc in Node: words read right, rare words found). **The page found and straightened
   first** (`src/lib/pagecrop.ts` on imgproc's `p_page_quad`: of every bright region the cleanest quadrilateral of a
   page's size that does not run off the photo, at five thresholds, and the light area inside a dark body — a Kindle on a
   light desk, glare on its body) raised the words read right from 28 % to the high 90s on most photos (Comfortaa 0 → 93 %,
   a video frame 0 → 97 %); the Photo Dictionary reads the straightened page and, when it gives fewer than 25 words, the
   whole photo too (the better kept). **Snap on a phone takes the camera's still** (`stillOf` in `src/lib/livecam.ts`:
   ImageCapture `takePhoto`, at most 4096 px wide, turned to the live picture's way round; continuous autofocus asked
   for; the frame where there is none — Safari — or it fails). The OCR tab straightens a photographed page too (#9).
   **What is left reads badly because the photo does** (out of focus, shaken, text a few pixels high in a video frame):
   no clean-up read those (sharpening, upscaling, Sauvola thresholding — docs/WASM-AUDIT.md, tab 122), and PaddleOCR, the
   second reader for soft photos since 26 Nov 2026 (§3 OCR, "The second reader"), reads only some of them; so a reading
   below 60 % confidence (`POOR` in `src/lib/ocr.ts`; sharp photos read at 94 – 95 %; PaddleOCR's below 85), or a page read
   as fewer than 25 words, gets a "snap again" hint above the list (the OCR tab: in its line).
**Owner, 21 Nov 2026: build this upgrade next — after the Indian-accent ranking in progress, before the rest of the
voice work, the rename and the regex flavours, and before anything from `docs/potentials.md`** (`todo.md` #6).
(`src/tools/photodict.ts`, engine `src/lib/dictionary.ts`, ranking `wasm/textcore/rare.c`; e2e `tests/e2e/photodict.e2e.mjs`
96 checks on photographed-page fixtures — a book page, Kindle stills and video frames; unit `tests/unit/rare.test.mjs` 65 checks.) **As built** (bug hunt of Nov 2026:
`docs/BUGHUNT.md`, tab 99)**:**
- Data (`public/data/dict/`, **committed**, 38 MB raw / 11 MB gzip, rebuilt by hand with `node scripts/build-dict.mjs`):
  `freq.txt` = wordfreq 3.1.1 `large_en` (311,698 words, Zipf×10 buckets; wheel SHA-256 pinned from PyPI);
  `<xx>.json` / `<xxx>.json` = English Wiktionary entries from kaikki.org (streamed, ~3.4 GB JSONL; SHA-256 + date of the
  input recorded in `meta.json`, which also lists the shard files and the 3-letter `split` prefixes) for every word
  wordfreq knows + the lemmas their forms point to (145,851 words, 1,305 shards ≤ 370 KB). Kept per entry: part of
  speech, US IPA, ≤ 5 senses (current before obsolete/archaic, usage labels, one short example), form-of links
  ("geese" → goose, "colour" → color). Proper names, affixes, symbols, phrases are left out. Committed because kaikki
  updates the file in place (a pinned hash would break every build) — regenerate deliberately.
  (kaikki.org was added to this environment's network allowlist for the build; it is never contacted at run time.)
- Ranking (C): tokens (Latin letters, ’ apostrophes, hyphens; possessives stripped; a line-break hyphen is joined when
  a half is not a word or the joined word is at least as common, tolerating OCR noise at the margin), lemmas for
  unknown regular inflections (−s/−es/−ies/−ed/−ing/−er/−est/−ly, doubled consonants, one level of recursion), stop
  words and tokens < 3 letters or mixed with digits dropped, names = always capitalised + capitalised mid-sentence
  (the full stop of a title — Mr., Dr., Prof., St. … — or of an initial — J. — ends no sentence, and a title with its
  full stop is no candidate). Letters U+00C0 – U+024F are lowered by a table generated from Python's `str.lower()`.
  Candidates with Zipf < 4.5, rarest first (unknown to wordfreq = rarest), then count, then first appearance.
- Lookup (TS): bundled entry → if it is only an inflection, its lemma's card with the note ("plural of goose"); an
  inflection of a common word ("rode" → ride) is skipped as common; capitalised names not in the bundle are skipped
  ("Names skipped" list); others go online (≤ 25 per photo, rarest first, 5 s timeout, session cache).
- UI: "Use camera" on phones / "Use webcam" on PCs (the shared live camera: back camera viewfinder + Snap, which waits
  for the first frame) or "Choose a photo of a page" (a photo chosen while another is being read is shown at once and
  read next; the older result is not shown); "Photo of a
  screen" adds a moiré blur; document clean-up always; cards in **Literata** (OFL, self-hosted) with rarity, part of
  speech · IPA, senses + examples, "More meanings"; Not found / Names skipped lists; recognised text with every word
  tappable (lookup card, works for common words too); "Share list" (Web Share, else copy); attribution line.
- Not built from the original notes: the Open English WordNet fallback — the bundle already covers every word wordfreq
  knows and rarer words go online (WordNet's GitHub releases are also unreachable from the dev sandbox).
**Original design notes:**
Owner's words: photograph text (Kindle screen, newspaper, book) with the phone camera → OCR it → sort the words by
how common they are in English, **rarest (hardest) first**, leaving out common words ("and", "the", …) → show at most
**20 words**, each with its **dictionary meaning underneath in a nice, readable font**.
- Input: back camera (`capture="environment"`; live viewfinder via getUserMedia with a "Snap" button) or a photo from
  the gallery; Kindle/phone-screen photos get a pre-clean (moiré/glare: `imgproc` doc enhance, grey mode).
- OCR: the existing Tesseract English engine (same vendored files as the OCR tool).
- Word ranking (compute in own C, `textcore` wasm): tokenise, fold case, strip possessives/hyphen breaks, lemmatise
  ("running" → run, "geese" → goose: rule-based + exception lists), drop stop words, numbers, single letters and
  OCR junk (not in the dictionary), drop the most common words (Zipf frequency ≥ ~4.5) → sort by general-English
  frequency ascending (wordfreq Zipf scores), tie-break by count in the photo → top 20. Capitalised words that are
  only names (not in the dictionary) are skipped.
- Dictionary: the owner asked for "the most comprehensive open-source American Oxford English dictionary". **The
  Oxford dictionaries (OED, Oxford American, Lexico) are proprietary — not open source — so they cannot be bundled.**
  Decision: **English Wiktionary** (machine-readable extraction from kaikki.org / wiktextract; CC-BY-SA 4.0 + GFDL)
  — the largest open English dictionary, with US spellings, parts of speech, IPA pronunciation, usage labels and
  examples — trimmed to English entries; fallback **Open English WordNet** (CC-BY 4.0) for any word Wiktionary
  lacks. Data is sharded by word prefix and served from this site; the phone fetches only the shards it needs.
  Prepared at build time by a script with SHA-256-pinned sources (never fetched from another host at runtime).
  Attribution shown in the tool.
- **Online fallback (owner request):** a word **not found in the bundled dictionary** is looked up online — only
  then, and only that single word (the photo and the rest of the text never leave the phone). Providers in order:
  Wikimedia's Wiktionary REST definition endpoint, then the Free Dictionary API (see §3a "Approved data APIs").
  Rules: lookups run in parallel with a ~5 s timeout each, at most ~25 per photo, results cached in memory for the
  session only; definitions arrive as HTML snippets and are rendered as **plain text** (parsed with DOMParser,
  `textContent` only — never `innerHTML`). A word found online is marked "from Wiktionary online" on its card. If
  neither the local dictionary nor the APIs know the word (OCR misread, a name), it is dropped from the top 20 and
  the next-rarest word takes its place; such words are listed in a collapsed "Not found" line so nothing is hidden.
  Offline / API down → a short note, local results still shown. A setting "Look up missing words online" (on by
  default) lets the owner turn it off.
- Frequency list: **wordfreq** English data (CC-BY-SA 4.0), shipped as a compact table. Words absent from it count
  as rarest, so they are the candidates that trigger online lookups.
- Output: cards "word · part of speech · pronunciation", 1–3 senses each with an example, serif reading font; tap a
  word to see all senses; tap a word in the recognised text to look it up; copy/share the list.
- Tests: e2e with a real photographed page fixture (known rare words expected in the top 20, "the"/"and" absent);
  unit tests for tokenising, lemmatising and ranking.

### Camera Reader — BUILT (potentials #81; owner's pick of 27 Nov 2026 — group 4 of the suggested order)
(`camreader` in `src/tools/camreader.ts`, the page's pieces and how each is spoken `src/lib/readertext.ts` (no DOM), the player
`src/lib/sayer.ts`, the screen kept on `src/lib/wakelock.ts`; unit `tests/unit/camreader.test.mjs` 33, e2e `tests/e2e/camreader.e2e.mjs` 26 (+ the
camera sweep's entry); fixtures `tests/fixtures/snaps/leaflet.jpg`, `leaflet-b.jpg`, `menu.jpg`, `letter.jpg` with `truth.json`, by `python3
scripts/make-snap-photos.py`.) The owner's words (potentials #81): "point the phone at printed text — a letter, a medicine leaflet, a menu —
and it is read aloud (English); for parents, elders, small print".
- **Reading:** the OCR tab's own reading path and options (`readPage`: the page found and straightened, set upright and level, cleaned up,
  a page of columns read column by column, PaddleOCR for a soft photo — the café's menu, its dot leaders making Tesseract unsure, is read
  by it; a book's pages drawn flat), English; the page's lists set out as the OCR tab sets them (`listText`).
- **The pieces** (`pageParas`): paragraphs of pieces, a piece a sentence (`sentencesOf`: not after Mr., Dr., Tab., No., e.g., an initial,
  a list's number), or a line that stands alone — **a line stopped short of its column's width** (an address, a label in bold of the
  text's size — "Dosage"), **a line ending with a number** (a menu's price), unless the next line runs on in small letters; lines that
  reach the column's width run on, a word broken over two lines made whole. **Headings** by their size — each word's type size from its
  box and its letters (`emOf`: a word of small letters alone is about half the size, one with an ascender, a capital or a digit about
  three quarters, one with both all of it; slashes and commas counted) — a fifth larger than the text (a tenth for a short paragraph of
  its own without closing punctuation; a third for a line of one or two words), or a short line in capitals (KAVERI CAFE). List items
  (a mark or a label) each their own paragraph, their next lines joined. The pauses: 0.3 s between sentences, 0.5 s after a line that
  stands alone, 0.6 s after an item, 0.8 s after a paragraph (0.5 s for a short one), 0.9 s after a heading.
- **What is spoken** (`spokenText`; the voices' normalisers read the rest — numbers, decimals, ordinals, Mr.): amounts in rupees (₹, a ₹
  read as ¥, Rs., INR, Indian commas, paise, "/-"; a menu's "60.00" as 60); **medicine units** after a number (mg, mcg, g, kg, ml, l, IU,
  cm, mm, km, kcal, hrs, min, pcs, %, °C — also read as *C —, °F; one and many); **doses** 1-0-1 and ½-0-½ (morning, afternoon, night)
  as "1, 0, 1", "x 5 days" as "for 5 days", ranges (4–6 → 4 to 6), "1 x 10" as "1 by 10"; **dates** day first (27/11/2026, 5-6-26,
  01.12.2026 → 27 November 2026; an impossible date left); **times** as "10 AM", "2:30 PM" (eSpeak says "AM" right, "A M" not);
  **phone numbers, PIN codes and long numbers** digit by digit (not an amount or a year); the abbreviations of prescriptions, leaflets
  and letters (Tab., Cap., Inj., Syp., approx., e.g., i.e., No., Govt., Dept., Pvt., Ltd., Smt., Rd., Mob., Tel. …); a menu's dot
  leaders a pause; list marks, rules and signs a reader misread (Chinese and Japanese characters on an English page) left out.
- **The player** (`sayer`): the Text-to-Speech tab's voices — Kokoro (US, British) and Piper (Indian English) in the Text-to-Speech
  worker (a worker of its own here), **one request a piece and three asked for ahead**, the sound laid end to end on one AudioContext
  with each piece's pause after it; or a voice of this device (Web Speech, on-device English voices — they start at once), one
  utterance a piece. **The piece being heard is the one whose sound has begun by the AudioContext's clock**, so it is marked as it is
  heard and a pause (the clock stands still) keeps it. Pause and go on, Back and Next, a tap on any sentence reads from there; a new
  voice or speed goes on from the piece being heard; Stop. **Sound may start without a tap** only after one: any tap or key in the tab
  unlocks it (Safari starts an AudioContext and Web Speech only in a user's gesture) — a photo chosen with a tap is read aloud as soon
  as it is read; else "Tap “Read aloud” to hear it." The screen is kept on while it reads.
- **The tab:** a photo (the back camera on phones, the webcam on PCs; a file; Paste image) → the progress → the page shown large (24 px;
  18 – 40 px by "Smaller text" / "Larger text"), headings in bold, list items with their marks, the piece being heard marked (a background
  and an underline) and kept in view; the player — Back, Read aloud / Pause / Go on / Read again, Next, Stop — sticky above the text on
  PCs, in the bar at the foot of the screen on phones; voice (the Text-to-Speech voices and this device's), speed (Slower 0.8×, Normal,
  Faster 1.2×), "Read aloud as soon as the page is read" (on); Copy the text; **Open in Text-to-Speech (save as MP3)** (the text handed
  over, `give('tts', …)`). A soft photo is said ("PaddleOCR read it"); a poor reading gets the "a sharper photo …" hint; a photo without
  text: "No text was found on this photo …". The choices are kept while the page is open; nothing is stored. Nothing at open: the OCR
  with the first photo, the voice with the first sound.
- **Measured:** the four papers read in Node and in the browser — every piece as printed, in order: the leaflet's title a heading; the
  medicine leaflet's heading, labels, sentences and three list items, spoken with its units, dose and range in words; the menu a line
  an item, its prices in rupees; the letter's address a line at a time, its dates and times in words, the PIN code digit by digit; a
  two-column newsletter (a soft video frame) 85 %+ of its words in order; a photo of coffee nothing to read. In the browser every piece is
  marked in turn and **Whisper** (tests/lib/transcribe.py) hears the leaflet read by Kokoro (85 %+ of its words in order), the medicine
  leaflet read by the Indian English voice (two thirds and more), the letter's dates, times and name; Faster is shorter; a pause keeps
  everything still.

### Handwriting Analysis — BUILT (potentials #103; owner, 21 Nov 2026; built 4 Dec 2026 — group 3 of the suggested order)
(`handwriting` in `src/tools/handwriting.ts` + `.css`, the profile, its bands and the readings `src/lib/handwriting.ts` (no DOM), the engine
`wasm/imgproc/hand.c` in imgproc.wasm (`p_hand_measure`, run in the imgproc worker); unit `tests/unit/handwriting.test.mjs` 172, e2e
`tests/e2e/handwriting.e2e.mjs` 53 (+ the camera sweep's entry); fixtures `tests/fixtures/hand/` — eight pages written in handwriting fonts
(Kalam, Dancing Script, Patrick Hand, Homemade Apple, Indie Flower, Cedarville Cursive, Shadows Into Light, Caveat) word by word with their own
size, slant and spacing by a pen of the page's width, on white, cream and ruled paper, A4, A5 and US Letter, photographed through a pinhole
camera, scanned, held sideways and from close up, with `truth.json` measuring each clean page — made by `python3 scripts/make-hand-pages.py`.)
The owner's words: "a new app … that scans a handwritten page by a human and then studies the handwriting and gives an analysis of the person's
character. Basically, handwriting analysis." — the measurements real; the character reading what graphology traditionally says, for fun, and said so.
- **The page:** a photo (or the camera; drop, paste), kept at most 3,200 px long; the Doc Scanner's finder (DocCornerNet, else the paper's
  outline). **An outline is the page only when the paper steps lighter than the desk on two of its edges and more and nearly all the writing is
  inside it** (pagecrop's `quadSteps` and `quadText` — in a close-up the finders outline a stretch of the page itself, cutting through the words),
  **and has a paper's shape** (a cat's head is no page); its corners snapped onto the paper's own edges at the photo's resolution (imgproc's
  `snapQuad`: the kalam photo's within 0.5 px of their truth). No page, and the picture itself a paper's shape (within 1.5 %): a scan — the whole
  picture is the page. Else **part of a page** ("Only part of a page is in the photo"): measured as it is, at most 1,600 px long, every size
  against the letters' height (no millimetres, no margins) — the same at any scale (measured). A paper chosen for it: the whole photo's corners to drag.
- **The paper:** by the outline's true shape — its corners and the lens (the photo's EXIF focal length, else a phone's main camera, 26 mm; found
  from the corners, the lens was unstable for a page seen nearly square on: one A4 photo was read as US Letter) — A4, US Letter or Legal; A5
  and B5 have A4's shape: chosen by hand, and **the reader's choice among papers of one shape stays** for the next photo (the summary says
  "measured on A5"); "Another size…" (50 – 600 mm a side). Straightened at **8 px a millimetre**.
- **Which way it reads:** read as it lies and turned a quarter (on a canvas of the turned page's shape — a page written along its long side too):
  the way whose slant changes least from word to word and whose lines change direction least from line to line is kept (`crossness` = the slant's
  spread / 5° + the baselines' spread / 0.5° — the test pages read the right way 0.8 – 2.1, turned a quarter 3.1 – 8.1; the close-up 1.7 against
  15.6); then **the right way up** — English has far more ascenders than descenders (upright 2.7 – 4.2 a descender, upside down 0.27 – 1.26): where
  they do not say upright, read turned over too, the way with more ascenders kept. Said: "It lay sideways in the photo: turned upright", "It was
  upside down: turned over". **Turn a quarter** by hand: the reader's turn stands (no turning back by the ascenders).
- **No writing:** a reading is writing when it has 4 words and more, reads as writing does (crossness ≤ 4) and its strokes keep a pen's width
  (their width varies by 6 – 27 % on the test pages, 46 – 114 % in photos without writing — a flower turned a quarter made one "line" of five
  "words" as level as writing): else "No handwriting was found in the photo — …".
- **Measured** (`p_hand_measure`, own C — no WebAssembly module measures handwriting; docs/WASM-AUDIT.md 217): the ink against the paper's own
  level (the lighting divided out; hysteresis), a notebook's rules and margin line taken out where no stroke crosses them; the lines (the rows' ink
  repeating at the line pitch, the letters chained into lines; lines merged or dropped again once their baselines are known); each line's
  baseline (a robust line through the letters' lowest points), its letter height (the third quartile of the small letters' tops), ascenders and
  tails; the slant (Vinciarelli and Luettin's shear at which the ink stands in the most unbroken columns), a word's and a line's; in the slant's
  frame the gaps between words and between letters, and how many letters are joined (the strokes through the middle zone); the loops above, in
  and below the middle zone; the strokes' width and darkness across them; the margins, the spacing, the baselines' slopes and every spread.
- **The profile** (`profile`): Size and zones (the letter height in mm — graphology's small below 2.5 mm, large above 3.5 —, tall letters and tails
  against it, how even from word to word), Slant (degrees; right / upright / left; its spread), The lines (their direction, words off their line,
  from line to line), Spacing (words in mm and letter heights, letters not joined, lines), Margins (left and its drift down the page, right without
  the last line, top / bottom), The pen (stroke width, darkness — "what pen pressure is read from — the pen and the light change it too"),
  Joining, Loops — each value with its band (graphology's usual divisions, `BANDS`).
- **What graphology reads into it — for fun:** under the disclaimer — "For fun only. The measurements above are real; the reading below is what
  graphology traditionally says about them — and controlled studies have not shown that graphology can read character (G. Dean's review of some
  200 studies, 1992); the British Psychological Society advised against using it to choose people (1993). Nothing here is a way to judge a person
  — not for a job, a match or a friendship." — the traditional reading of each band (`READINGS`), by section.
- **The page, measured:** the straightened page with each line's baseline (red), the letters' height (blue), tall letters and tails (dashed green
  and orange) and the words' boxes; a switch hides them.
- **Out:** **Save the page** (that drawing, JPEG, `<photo>-handwriting.jpg`; phones share it), **Copy the report** (the measures, the paper, the
  reading and its disclaimer as text). A corner dragged (or moved by the keys) measures again; "Find the page again". The newest photo wins; kept
  while the page is open: the marks switch, another size; nothing is stored or sent. **Lazy:** at open the tab's code (22 KB, 2 KB of styles);
  imgproc.wasm and the page finder (its worker, ONNX Runtime, DocCornerNet) with the first photo.
- **Measured** (unit: the pages straightened by their true corners; e2e: the tab finding them itself): lines exact; words within 3 % (a joined hand
  whose words' strokes overlap leaves no gap between words: dancing 83 %, homemade 71 – 73 %); letter height within 8 %, slant within 1.5°, word
  gaps within 8 %, line spacing within 3.5 %, margins within 0.6 mm (by the tab 1.6), the strokes' width within 15 % of the pixels' truth; the
  close-up's sizes against the letters' height within 12 – 15 %; held sideways, upside down, scanned, A5 chosen, US Letter by its shape: as written.

### FFmpeg (PC) — BUILT (`src/tools/ffmpeg.ts`; e2e `tests/e2e/ffmpeg.e2e.mjs` 75, `ffmpeg-sound` 15, `ffmpeg-fixes` 51, `ffmpeg-effects` 55)
ffmpeg.wasm 0.12 single-threaded core = **FFmpeg 5.1.4** (libx264/x265, libvpx, LAME, Opus, Vorbis, Theora, WebP,
freetype/libass, zimg; GitHub Pages cannot send COOP/COEP, so no multi-threaded core; no service worker) in its own
worker, loaded on first use (≈ 31 MB) and terminated when the tab is left. Inputs are **mounted with WORKERFS** (read
in place, not copied into memory); FFmpeg probes the streams on open. 16 tasks, each building an argument list shown
as the equivalent command line with the real file names (copyable; "Edit as arguments" switches to the raw box):
convert (MP4/MOV H.264+AAC, WebM **VP8**+Opus, MKV copy, MP3, M4A, WAV, FLAC, OGG Opus, GIF), extract audio (copy
into the right container, or MP3/WAV), remove audio, trim (fast copy with the MP4 edit list, or exact re-encode;
`-ss` + `-t`), compress (CRF 18–35, speed preset), resize (`scale=-2:H,setsar=1`), fps, rotate/flip, centre crop to a
shape, GIF (palettegen/paletteuse), add audio to video, EBU R128 loudness (−16 LUFS), speed (setpts + chained atempo),
frames (PNG/JPEG → zip), audio → MP4 (picture + sound with `-t` = probed length, animated waveform, or M4A), own
arguments (in1.ext / in2.ext, last word = output). Non-zero exit = failure: FFmpeg's own error line is shown and the
log opens. Stop = terminate the worker ("Stopped.", no error); a new file chosen during a job ends it (its probe reset the job's log and the outputs took the new name), probes of a second file or of clips wait for a running job, outputs are named after the file the job ran on (Nov 2026 hunt, tab 152; libav.js checked as a replacement: docs/WASM-AUDIT.md 149). **Known limits of this core:** libvpx-vp9 and libx265 wait forever for
threads (so presets use VP8/x264 and the raw box warns); FFmpeg 5.1 ignores input `-to` and `-shortest` with a looped
picture (handled with `-t`); **its Opus encoder crashes on two channels and more** at complexity 5 and above (made at 4 —
"Sound at its own level" below). Replacing it with our own build of current FFmpeg stays on the §3a audit list — and is
`docs/potentials.md` U3 (owner, 26 Nov 2026: with the stabiliser, Rubber Band and VP9 / H.265 it would bring). The 22 new
jobs the core can do as it is: to-do #32, built (27 Nov 2026 — "22 new jobs" below).
Tests: clip.mp4/tone.wav/tone.mp3 → WebM plays, AAC copy, MP3 440 Hz, no-sound copy, fast trim ≈ 1 s and exact 1.00 s,
426×240, rotate 360×640, square crop, GIF89a 320 px, 2× = 1.5 s, 3 frames zipped, merge 660 Hz, raw hflip, bad filter
reported, loudness changed, waveform 1280×720, picture + sound 2 s.
**21 new jobs (owner, 20 Nov 2026 — todo.md item 2; the list = the owner's six + popular FFmpeg uses found on the
web, sources in docs/BUGHUNT.md).** The jobs are `src/lib/ffjobs.ts` (pure: `buildJob(job, options, ctx)` → arguments,
output names, text files to write, fonts, `jpeg`; every refusal a sentence — no picture, no sound, a time after the
end, a reverse too long for memory (`maxReverseSeconds`: 700 MB of frames), fades longer than the clip, a timelapse
under half a second …; `parseProbe` reads `ffmpeg -i`). The task list is a native `<select>` in eight groups:
**Convert and extract** (convert, extract audio, remove audio, picture at a moment, extract frames, contact sheet —
`fps=n/length,scale=320:-2,tile`, GIF, audio → MP4), **Cut and join** (trim, cut a part out — trim / atrim + concat,
join clips — every clip fitted to the first one's size with black bars at 30 fps, silence for a clip without sound,
or "Fast" with the concat demuxer when the clips match; a clip list with move / remove, split into equal parts — the
segment muxer, no re-encoding, so parts start at key frames; loop n times — `-stream_loop`, boomerang, reverse),
**Size and shape** (compress, resize, crop, fit to 9:16 / 16:9 / 1:1 / 4:5 at 720 px with a blurred copy or bars,
rotate / flip, frame rate), **Picture** (colours — `eq` brightness / contrast / saturation, black and white;
stabilise — `deshake` (the core has no vid.stab); clean up grain — `hqdn3d` light / medium / strong; deinterlace —
`bwdif`; fade in / out — `fade` + `afade` from the probed length; text — an ASS script drawn by libass in Noto Sans
(our vendored TTFs written to /fonts), position / size / colour / box; logo — `overlay` of a picture scaled to 10 – 30 %
of the width, a corner, an opacity; picture-in-picture — a second video in a corner, `eof_action=pass`), **Speed**
(speed up / slow down, timelapse 8× – 60× without sound), **Sound** (volume 25 – 300 %, loudness, remove silence — the
ends, or every pause longer than 0.5 / 1 / 2 s (FFmpeg 5.1's `silenceremove`; 6.1 reads `stop_duration` differently),
add audio — replace, or music under the sound with `amix normalize=0` and the music looped; sound settings — mono /
stereo, 44.1 / 48 kHz), **Subtitles** (burn in a .srt / .vtt / .ass file or the video's own track — libass with Noto
Sans; add a file as a track — mov_text in MP4, SRT / ASS in MKV, a language; extract the first track as SRT / WebVTT /
ASS; picture subtitles (DVD / Blu-ray) are refused with the reason), **Expert** (own arguments).
- **This core's JPEG encoder crashes the page.** ffmpeg.wasm's mjpeg overflows a buffer when it spends many bits on a
  block (`-q:v 3` on a 640 × 360 frame, `-q:v 4` on a detailed one): the page dies, or memory is damaged for the jobs
  after it (that was the "function signature mismatch" of the subtitle renderer seen in the e2e suite). So FFmpeg
  writes PNG and **MozJPEG** (jSquash, the app's encoder) makes every JPEG (thumbnail, contact sheet, frames) at quality
  90; "Your own arguments" refuses JPEG output from FFmpeg with the reason. (The tab's old "Extract frames → JPEG" used
  `-q:v 2` and crashed the page on ordinary videos.)
- A failed job gets a new core (cheap insurance); every other job runs on the same one. A new core for every job was
  tried and dropped: slow, and it crashed the page run after run.
- **The test browser's own crash (Nov 2026):** Playwright's headless shell (Chrome for Testing 153) segfaults its
  renderer when, after about 60 jobs on one FFmpeg, Stop ends a command and Run starts a new FFmpeg; the full Chromium
  build does not (`E2E_CHANNEL=chromium E2E_FF_SAME_PAGE=1 node tests/e2e.mjs ffmpeg`: 72 / 72). The suite therefore runs
  its Stop checks on a fresh page; look again with a newer Playwright (docs/BUGHUNT.md, "FFmpeg after a long session").
- Tests: unit `tests/unit/ffjobs.test.mjs` (202) — every job's command run by a **native FFmpeg 6.1** (`apt install
  ffmpeg`) on the fixtures and read back with ffprobe, decoded pixels and sound levels; every refusal; the probe reader
  against ffprobe. e2e `tests/e2e/ffmpeg.e2e.mjs` runs every new job on ffmpeg.wasm in the browser. Fixtures
  `tests/fixtures/media/` subs.srt, clip-subs.mkv, silent-320.mp4, pauses.wav, kf6.mp4.
**Sound at its own level (to-do #23; owner, 26 Nov 2026: "the audio volume of the output resultant videos and audio files
seems to be lower than when I hear it from the original. Please confirm … If this is indeed the case, then please fix.")**
— confirmed, and fixed in `src/lib/ffjobs.ts` ("sound kept at its level"). Every job was measured against its original —
EBU R128 integrated loudness, a mono file as heard on two speakers (`ebur128=dualmono=true`) — on mono, stereo, 5.1 and
an AC-3's 5.1(side), by the native FFmpeg 6.1 and by the tab's FFmpeg 5.1 in the browser:
- **A mono sound made stereo was 3 dB lower:** FFmpeg's own upmix puts mono on each side at 0.71 — "Sound settings →
  Stereo" (`-ac 2`), **Join clips** (every clip was made stereo), the music under a mono voice (amix's layout). Now on
  both sides at full level (`pan=stereo|c0=c0|c1=c0`, `upmix`), as players play mono; a join of mono clips stays mono, of
  5.1 clips 5.1 (a mix of kinds: stereo).
- **"Mono"** is the average of the two sides (`toMono`, as Audacity mixes them): the same sound on both sides keeps its
  level, a two-microphone recording comes out about 1.4 dB quieter (the sides partly cancel), sides that differ
  completely 3 dB — said in the tab. (FFmpeg's `-ac 1` adds them at 0.71: 3 dB louder for the same sound on both sides,
  and clipping.) "Mono" of a mono sound and "Stereo" of a stereo one are refused with that reason.
- **5.1:** AAC and Opus got the stereo bitrate for six channels (Opus lost 2 dB — its upper bands); now as much a channel
  as stereo gets (`kbpsFor`: AAC 160 → 480 kb/s, Opus 128 → 384). An AC-3 / DTS "5.1(side)" was refused by libopus
  ("Invalid channel layout 5.1(side) for specified mapping family -1") and written by the AAC encoder with a PCE, which
  ffprobe and players read as "unknown": now asked for as 5.1 (`-ch_layout 5.1`; the side channels go to the back at
  gain 1). 5.1 mixed into two (MP3, "Stereo") measures 0.6 – 0.8 dB lower: R128 counts the surround channels 1.5 dB
  more in 5.1 than in a stereo mix — players mix it down the same way.
- **This core's Opus encoder crashed on every stereo sound** — "RuntimeError: memory access out of bounds" at the first
  frame (libopus 1.3.1 in ffmpeg.wasm 0.12): 20, 40 and 60 ms frames at complexity 5 and above, which turn on its pitch
  pre-filter and its late transient check (10 ms frames and complexity 4 and below run; mono runs). Convert → WebM / OGG
  and Volume / Sound settings of a WebM failed on any stereo or 5.1 file — unseen, as every media fixture was mono. Now
  two channels and more are made at `-compression_level:a 4` (`OPUS_SAFE`; a noise-to-mask measure put it level with
  the default at these bitrates, docs/BUGHUNT.md), and "Your own arguments" that make Opus and set no complexity get it
  too (the warning says so).
- **Exact trim of a WebM** put H.264 into the WebM, which the muxer refused: now an MP4; the sound of an exact trim with
  its encoder named (it was the container's default: AAC at 128 kb/s for any number of channels, or libopus).
- **Kept, and said:** "Normalise loudness" brings the file to −16 LUFS on purpose — louder or quieter (the tab says so);
  a speed change of noise-like sound (rain, applause) loses up to 1.3 dB — atempo's WSOLA crossfades its pieces, which
  adds unrelated sound in power — while speech and music keep their level (within 0.4 dB).
**"Extract audio" in plain sight (to-do #22; owner, 26 Nov 2026: "the extracted audio is by default in the .m4a format. Add
an MP3 audio formats also for the download.")** — MP3 was there, in a list whose first entry ("Keep the original codec")
was already chosen, and was not found. Now buttons: **As it is (.m4a)** — the file's own kind named after the probe
(`keptAudioExt`) — · **MP3** · **WAV** · **FLAC** · **OGG (Opus)**; MP3 shows its quality — **VBR V2** (LAME's recommended
setting, ≈ 190 kb/s; the default), **128**, **192** or **320 kb/s** (`mp3Args`). An extracted sound that is not MP3 gets
**"Download as MP3"** beside its Download: the file just extracted is made MP3 by the same FFmpeg at the quality chosen
under MP3 (`mp3Of`; no second run of the job; Stop works; a second click downloads the same MP3). The format and the
quality are kept while the page is open — through other files and other tabs (module memory; nothing stored). Unit
`ffjobs`: the arguments; MP3 at V2 / 128 / 320 natively — LAME's frames, the bitrate, 3.00 s, the original's loudness;
"Download as MP3" of an .m4a. e2e: the five buttons, "Download as MP3" on the .m4a (valid frames, VBR, 440 Hz, the length),
320 kb/s in every frame, the choice kept through another file and through leaving the tab, the MP3 of a stereo .m4a at the
original's loudness.
Tests: unit `ffjobs` 202 (the arguments; 14 jobs × mono, stereo and 5.1 files run natively within 0.5 dB of the
original — a trimmed or cut file against the same part —, 5.1 mixed down within −1 – 0 dB, mono → stereo, joins, the
music under a mono voice against a reference mix); e2e `ffmpeg` (stereo → WebM / OGG and own arguments with Opus run;
5.1(side) → WebM / MP4 as 5.1; mono → stereo and joins at the original's loudness — read by the native FFmpeg where it is
installed). Fixtures `stereo.mp4` (the voice as two microphones hear it) and `surround.mkv` (AC-3 5.1(side)): `node
scripts/make-sound-fixtures.mjs`.
**22 new jobs (to-do #32; owner, 26 Nov 2026: "include all the new cool FFmpeg features that you just mentioned above,
leaving out the 3 that would require you to build the new FFmpeg module"; started 27 Nov 2026: "yes go ahead with #32").**
All on the tab's FFmpeg 5.1 as it is — every filter was looked for in the core and run in it first (a Node runner of the
core, scratch work) —, nothing added to the site: 61 jobs in ten groups (`JOB_GROUPS`; "Effects" and "Information and
privacy" are new). What the tab gained for them (`Built` in `src/lib/ffjobs.ts`): **a measuring pass first** (`then`: the
first command's log decides the second — the black bars, the side of a voice, the hum's frequency, the loudness for a bleep
or an effect; the command box shows both, "Edit as arguments" says why it cannot take two); **a report** instead of a file
(`report`: Analyse — Copy, Download `<name>-analysis.txt`); **outputs named from the log** (`names`: the scenes by their
times); **made again while too big** (`next`: the sticker); **notes** under the result (what was found and done). A refusal
after a measuring pass keeps its FFmpeg (only a failed command starts a new one); **after 12 commands the next job starts a
new FFmpeg** (`RECYCLE` in `src/tools/ffmpeg.ts`: after about twenty of these jobs on one core a command failed with "memory
access out of bounds" — each half of the sequence alone ran clean and the heap stayed at 67 – 80 MB: state left by earlier
commands, not a leak; a new core loads from the browser's cache in a second or two).
- **Fixes:** **MKV → MP4 at once** (`remuxPlan`: before the run every stream is listed with what happens to it — a picture
  an MP4 holds copied (H.265 tagged hvc1, for Apple), a sound an MP4 holds copied, any other made AAC at its level, SRT /
  ASS / WebVTT made MP4 text, picture subtitles, attachments and data tracks left out, chapters kept; an MP4, or a picture an
  MP4 cannot hold as it is (VP8 …), refused with what to do); **sound out of step** (earlier or later by ms or s, to the
  sample; the picture copied, the length kept); **a voice on one side** (found by each side's RMS, 6 dB apart at least, or
  chosen; swap); **mains hum** (its frequency found first — the mains drifts, and a notch 0.1 Hz off took out only a third
  of the hum: the band around 50 / 60 Hz, a 3.3 Hz notch at each of nine candidates 0.05 Hz apart, the quietest once the notch has
  settled; no clear valley → the nominal frequency, said; then ten notches 3 + 0.3·k Hz wide: the hum −35 dB and more, the
  speech within half a decibel, a mains at 50.1 Hz found); **a lecture evened out** (dynaudnorm — FFmpeg 5.1's speechnorm left the
  speakers 20 dB apart; under 6 now); **HDR → SDR** (HLG and PQ; BT.2408 — HDR's reference white, 203 cd/m², becomes SDR
  white, a mobius knee up to 1000 cd/m²; BT.709 colours and tags; Dolby Vision 5 refused; measured on HLG and PQ clips made
  by BT.2100's formulas against the SDR picture they were made from: within 12 of 255, skin within 15 — zimg applies HLG's
  system gamma to each colour, so saturated colours come out a little richer); **black bars** (cropdetect over the whole
  video — its key frames above a minute —, then crop; a video without bars said); **a logo removed** (delogo; the box on a
  picture of the video at a time chosen, dragged or typed in pixels, kept a pixel inside the frame — delogo refuses a box on
  its edge); **location and metadata removed** (what the file says listed first — the place in degrees, dates, device,
  names, chapters, data tracks; copied without it all, bitexact; the copy read again and what is left said).
- **Effects:** **transitions** (16 of xfade's; every clip fitted to the first one's size at 30 fps and held to its exact
  length, the sound crossfaded at equal power — no dip; sound files too); **green screen** (chromakey + despill over a photo
  or a video cut to the shape; a shorter background repeats); **split screen, one above the other, a 2 × 2 grid** (tiles of
  the first one's shape, the sound of one or all mixed at their levels); **light trails** (lagfun in RGB) and **motion blur**
  (tmix); **a music visualiser** (showcqt's bars, a scrolling spectrum, a stereo scope; over a picture with their black
  keyed out; 1280 × 720, x264 ultrafast — the drawing takes a tenth of the time); **the sound as a picture** (showwavespic,
  a strip a channel; a spectrogram of 512 rows by the scrolling showspectrum — the whole sound across one frame of 1600
  columns, a longer sound by 1600 blocks of 1024 samples spread over it —, its frequency legend; the note gives the span); **smooth slow motion** (minterpolate; the work it takes here said
  before the run, refused above 20 minutes of it); **360° → a normal view** (direction, field of view) **or a tiny planet**,
  **a wide lens straightened** (lenscorrection); **sound effects** (8D, slowed + reverb, bass boost, telephone, old radio,
  echo — the effect measured with the file in one pass and brought back to the file's loudness, within 0.8 dB); **bleep**
  (a 1 kHz beep as loud as the file, or silence, over stretches typed as times); **an animated WhatsApp sticker** (a WebP of
  512 × 512, at most 10 s and 500 KB: 15 pictures a second at quality 75, then four smaller tries, else the reason);
  **the scene finder** (the first picture and every change of scene, named by their times, JPEG by MozJPEG, zipped); **a
  file analysed** (EBU R128 loudness, loudness range and true peak; black, frozen and silent stretches — a report).
- **Found in FFmpeg 5.1** (docs/BUGHUNT.md, "FFmpeg: 22 new jobs"): **showspectrumpic draws wrong pictures** — it never
  sets its hop (6.1 does: `hop_size = spf`), so each analysis window held one column's samples and zeros: dim, the
  frequencies off, black at 1024 rows (only a rectangular window came out right); its spectrum transform is fast only at a
  power-of-two height (800 rows: 100 s for 2 s of sound, 512 rows: 0.2 s); speechnorm evens out nothing; ebur128 prints a
  summary of −70 LUFS before the real one (the last of each instance is read); delogo needs its box a pixel inside the
  frame.
- **Tests:** unit `ffjobs2` 136 (the parsers of the measuring passes, the probe's new details against ffprobe, every refusal,
  every job run by the native FFmpeg and measured — pixels, samples, levels, loudness, packets), `ffjobs` 202; e2e
  `ffmpeg-fixes` 51 and `ffmpeg-effects` 55 — the same jobs in the browser, on mono, stereo and 5.1 files, read
  back by the native FFmpeg (`tests/lib/ffread.mjs`, shared with the unit suite). Fixtures: `node
  scripts/make-ffmpeg-fixtures.mjs` (17 files; the HDR clips by BT.2100's formulas, not by zscale). All four FFmpeg suites
  also in Chrome on Windows (the Windows check, run 18: 196 / 196, read back by the native FFmpeg 9.1 there).

### PDF → EPUB (PC) — BUILT (`src/tools/epub/epub.ts`, engine `src/lib/pdf2epub.ts`; unit `tests/unit/pdf2epub.test.mjs` 656 + `xycut.test.mjs` 50, e2e `tests/e2e/epub.e2e.mjs` 74)
**The owner's integrity rule (29 Nov 2026; standing — to-do #42, built 29 Nov – 3 Dec 2026):** "the reader reading the converted technical
document on his Kindle or Kobo should understand 100% what the document means. Technically, there should be a 100% integrity of
the content matter. This is very, very important. and actually not just the inline math, but the content integrity of the entire
PDF should be maintained. The whole point is it should be reflowable text … The page splitting is very good. Keep that. Don't
remove that." And of inline expressions: "the integrity of the inline expressions should not SUFFER, but the reflow text around it
should be normal text that can be reflowed." → a standard EPUB of reflowing text for Kindle and Kobo; an inline expression is text
where it is exact, else a picture of exactly that expression (in the line, or on its own line when too tall); never a word of the
sentence inside a picture; every word of the PDF accounted for (the check of to-do #42); the page splitting kept as it is.
**The owner's regression rule (3 Dec 2026; standing):** "as I give you more sets pairs of EPUB and PDFs to test, whatever fixes
you're making, apply these new fixes in the testing of the new PDFs also. And when you test new PDFs, make sure you don't introduce
new bugs. Also, each time you find a new bug in a new PDF and you fix it, make sure you kind of do a mini regression test on all the
other PDFs I also gave you." → every PDF the owner sends joins **one regression set** (kept in the scratchpad, never committed —
their licences; a new session asks for them again), with the repository's test PDFs; **every fix is measured on all of them** and
**no number may get worse**: `node scripts/epub-corpus.mjs <folder of PDFs> --baseline before.json --save now.json` (one process a
PDF, four at a time; the table of words lost, sentence words in formula pictures, maths pairs out of place, glyphs not described,
characters a reader's font may lack, words out of order, drawings in no picture (since 4 Dec 2026); exit 1 when one is worse) —
`tests/unit/epub-corpus.test.mjs` measures one (`EPUB_CORPUS`,
`EPUB_ONLY`, `EPUB_SAVE`, `EPUB_BASELINE`). The set on 3 Dec 2026: arvix1, the lattice-QCD paper, the magnetic WGC paper, the
Thirring-model paper, the NLS-systems paper (57 pages), a Portuguese PhD thesis (262 pages), the Z2-gauge paper; and freely
downloadable technical PDFs (the owner: "feel free to use any other technical PDFs which you can freely download from the internet
to test, as this is extremely important").
**Nothing left out (owner, 3 Dec 2026, later; standing):** "In the pdf to epub work your doing, don't leave out any material from
the pdf.. I want, citations , footnotes, everything!!!" → every part of the PDF reaches the EPUB: the papers' own footnotes as linked
notes (the mark in the text to its note and back), every citation linked to its reference — numbered and author–year —, and what
the converter used to drop: the arXiv stamp up the margin (a note on its page), running heads, the printed page numbers, the PDF's
web links (to-do #42, reopened; `todo.md`). The integrity check counts a word the EPUB lacks as lost wherever it stood.
**Every inline expression a picture on a line of its own (owner, 3 Dec 2026, later; standing — it replaces "text where exact"
as the default):** "I don't care about not being able to search inside the inline expression. Just make each inline expression
an image and put it on the next line in it's exact form.. I don't think will be any problem with the horizontal with since you
doing everything anyway top to bottom vertically right?" and "the algorithm becomes foolproof and very simple. You won't have to
worry about cases which you didn't tackle here, which come later" → each inline expression is a picture of exactly what the PDF
prints, on a line of its own, the sentence going on after it (one TeX broke over two lines: its two pieces, one under the other);
"text where exact" stays a setting. What stays to get right is the boundary — every glyph of the expression in its picture,
nothing of the words beside it or of the lines above and below — and the integrity check measures it on every paper.
**As built for the pictures (to-do #42k, 3 Dec 2026):** the tab's setting "Each formula in a sentence a picture on a line of its
own, exactly as printed (off: text where it is exact)", on at first (`formulas: 'pictures'`; the Audiobook reads with `'text'` — a
picture is not read aloud).
- **For PC readers too (to-do #42o; the owner, 4 Dec 2026, with a screenshot of arvix1 in Okular: "Why is the 1.22 and the 90 degrees
  and the 45 degrees and the last math expression so huge? … Can't you make them smaller?" — and, asked, the setting):** a formula's
  picture is drawn at about 170 px to the em of its text and sized in em by its style (`width:…em`, `display: block` for one on a
  line of its own) — Kindle, Kobo, phones, browsers and MuPDF show it at the text's size. **Okular** (Qt's rich text) takes no
  notice of a style's em, nor of `display: block`, and showed each picture at its own pixels, ten times the text. The tab's setting
  "For PC readers too (Okular) …" (`pcReaders`, off at first) gives every picture sized in em HTML's `width` and `height` as well,
  in CSS px at `PX_EM` = 14 to the em (Okular's text: a 10-point font on a 96-dpi screen, 13.3 px) — `sizeAttrs` in
  `src/lib/pdf2epub.ts`; a figure sized in % keeps none; never wider than 560 px or taller than 760 (`PC_PAGE` — Okular lays an
  EPUB out on pages of 600 × 800 px with 20 round the text: a wider picture went off the page); the pictures keep their pixels
  (Okular scales them down: sharp when zoomed). Okular sets them in the line (it puts no picture on a line of its own); one too
  wide for the rest of the line moves to the next, and the text goes on after it. **Why a setting:** MuPDF (the site's EPUB
  Reader; SumatraPDF's MuPDF path) lets the attributes win over the style, so with them the formulas no longer follow its text
  size. SumatraPDF's own EPUB engine reads neither (`HtmlFormatter::EmitImage`: the pixel size). **Measured:** real Okular 23.08
  (Ubuntu's, under Xvfb) shows the owner's page as in the screenshot without the setting and every formula at the text's size
  with it; Qt 6.12's rich text (PySide6 — the Windows Okular is built on Qt 6) gives the pictures no size without it and exactly
  the attributes with it (`tests/lib/qtlayout.py`, run by the unit suite where `QT_PYTHON` names a Python with PySide6).
- **What an expression is** (`exprMarks` in `readPage`, a line at a time): **the core** — the glyphs of a maths font (never the
  document's own text face, whatever its name: STIX General and XITS set the text of some papers), not a bullet or a footnote's mark
  after a word, not a sign set between two words of the text with no room (the underscore of a web address in the Symbol font,
  "ntsc_aviation"); a raised or lowered mark of an expression or of a number. **Grown from it a piece at a time, as TeX writes a
  formula** (the text font's pieces: numbers, words, a function's name, relations, operators, brackets, punctuation, accents set
  apart): a relation or an operator next to it (up to an em away — a justified line stretches the room round a relation: "g = 1" stood
  0.6 em apart), a number after a relation or an operator or set against it, a bracket set against it, a function's name (cos, sin,
  exp …), a unit set against it or after a thin space narrower than the line's room between words (\mathrm{rad} before /√Hz, \,mW),
  a letter or two set against it (the d of dx); never a hyphen or a dash of the text font (TeX's minus is U+2212 of its maths font:
  the κ-dependence), a quotation mark or an apostrophe, the sentence's punctuation unless set right against it, a word of the
  sentence. A formula TeX broke after a relation or an operator at a line's end goes on at the start of the next (two pictures, one
  under the other). A bracket of the sentence's at an expression's edge, without its partner inside, goes back to the sentence.
- **Its picture** is drawn as a formula in a line always was (its own line's ink only; ink inside the box of another line's glyph
  is that line's — a line below judged by where its letters' ink can be, 0.8 em above its baseline to 0.3 below, its raised and
  lowered marks as MuPDF gives them: a caption's letters with boxes 10 pt tall had whitened the subscript Q of J_Q̃ in the line
  above, and the band without its raised marks let the ² of x² of the line below into the picture above); the pieces of one
  expression are one picture however far a justified line stretched the room between them (up to an em: "D_T ≃" at 0.68 em was two);
  a fraction's bar or a big radical inside it taken in, described "num/den" and "√(…)" (TeX's big radical has no Unicode meaning:
  "3.03λL/π" lost its √); on a line of its own (`img.own`, a block), its width in em, the sentence going on after it; a word's own
  mark (the asterisk after an author's name) stays beside its word.
- **The page is read as before** — displays, tables, paragraphs, lists and references from the lines as text — and the pictures
  put in place of the expressions afterwards (`pruns`, `stext`): a paragraph's line with a formula never becomes a display's.
  Also fixed on the way: a display's number is the one in its own column (the Z2 paper p. 14: a display of the left column took
  (A9) and (A12) of the right one, and its picture ran across the page); a line without a word with two maths glyphs and more is a
  display's (the Thirring paper's (10): "(κ + 1)β² … (κ + 1)(m + |ω|)(1 − y²)" ran into its paragraph).
- **The check counts** (`tests/lib/epubwords.mjs`): every glyph of a maths font in a picture (`mathsAsText`, 0 on every paper in
  this mode); maths fonts as the converter knows them (STIX, newtx …), the document's text face never one; a sentence's word only at
  the text's size (newtx's \mathrm{elem} subscript is the formula's) and no unit of a quantity (GeV, µrad, kHz); a name set against
  an opening bracket of a formula a function's (Gamma(N, 1)); TeX's √ where its ink is, not its box; a glyph of another line in any
  formula's picture (it may lie in its own formula's too). The maths test paper's last page has the case of a formula over a line
  whose formula reaches up into it.
- **Speed (to-do #42l):** MuPDF draws every glyph of a page's text for each drawing, however small (26 ms a drawing on the Thirring
  paper, a corner of 10 × 10 pt or a third of the page): a page's formulas are read from **bands** — a formula and the next ones in
  reading order, at most 12 megapixels, drawn once at the formulas' scale; each formula is read where it stands in its band (the
  band's pixel grid is the page's: the same pixels as drawn alone). The formulas of a page are drawn at **one scale per text size**
  (the page's text size within 6 %, another to a quarter of a point — lines of one size are measured 9.96 and 10.06 pt). The
  picture's pixel work is imgproc.wasm's (`fpic.c`: the ink's components, the picture of those kept). The Thirring paper 54 → 16 s.
- **No line of a sentence in a display's picture (to-do #42m; the owner: "I hope you're only changing inline expressions to images
  and not regular reflow words?"):** a display takes no line of a sentence beside it (`besideOf`: a line that touches its column's
  edge and has words of three letters, the two side by side) nor a short tail after its fraction ("if α ≠ β"); a fraction or a
  matrix TeX set taller than a line inside a sentence is a display read between the sentence's halves (its `row`), **the formula's
  part in the sentence's line with it** (`Line.split`, read in both settings: "t = ±" of "t = ±π/(4|α²−β²|)", "H_D =" before its
  matrix); a list's numbered rows (`ITEM`: "(iii)", "(b)", "2.") whose next lines start under their text, a line right over a
  display ("One has"), a paragraph's line that is mostly maths under one — the sentence's. Words TeX set inside a display ("+
  (sextic term).") stay the display's; the check takes up to three words right after an operator or a relation as the formula's.
  The cases: the maths test paper's pp. 4 – 5.
- **"≠" (to-do #42m):** TeX's \neq is CMSY's slash (U+0338, of no width, set before the relation's room, its ink over the "=");
  joined to the relation after it (`NEGATED`) it is "≠" in the text — drawn apart it had been a picture of nothing and the text
  setting wrote "=" for every "≠". In picture mode the formula's left side is set against it ("Λ ≠ 0." whole), and a Greek letter
  alone is taken at a relation's room as a number is ("Λ ∈ ℝ¹²"); stacked accents (ˆ¯π, mathptmx) are drawn with their letter.
  The check counts every slash and negated sign outside the pictures against the negated signs of the text (`symbolCheck`, a
  slash placed by its ink — `slashInk`).
- **Accents over a letter of the text's italic (to-do #42n; the thesis, set with mathptmx):** TeX moves an accent over an italic
  letter to the right by the letter's slant — over mathptmx's narrow f its middle stood past the letter, and the text setting wrote
  "f" and a combining tilde a reader's font may not place. The letter under an accent is the one under its middle, else the one it
  overlaps most; a letter alone of an italic or a maths font under an accent that makes no letter of WGL4 is a symbol (`acc`: the
  f̃ of $\tilde f$ is a formula — a picture on its own line in picture mode, drawn with its letter in the text setting). TeX's
  \accent sets a cedilla before its letter: it goes onto the letter its middle is nearer (Ambruş, not Ambru̧s). Stacked accents
  are described hat over bar (alt "π̄̂"). The check's maths pairs stand within 0.8 em of each other's baselines (with the thesis's
  tall font boxes the "(" of a line touched a subscript's comma in the line above) — a radical's sign and an extension font's
  glyphs, hung from their origins, are exempt.
**As built for the integrity rule (to-do #42; unit `pdf2epub` 656, e2e `epub` 74):**
- **The check** (`tests/lib/epubwords.mjs`, run on every repository PDF by the unit suite, and on the owner's arXiv paper with
  `ARVIX=/path/arvix1.pdf` — not committed, arXiv's licence): every word of the PDF (MuPDF's characters; accents and marks set apart
  joined to their letter; a word broken at a line's end joined) is in its page's EPUB text, or inside a region the conversion reports
  it drew or left out on purpose (`PageReport.regions`: header, margin, page, part, fig, table, eq, inline), or in a picture's alt —
  else lost; no word of the page's text font inside a formula's picture (in a display, two of one line are a sentence), and **no
  word of another line inside a formula drawn in a line**, whatever its length or font (the report gives each line formula's
  baseline and size); and `symbolCheck`: every two glyphs of a formula that touch stand side by side in the EPUB's text, on their
  level (raised, lowered, nested), a letter never split from its mark by a picture (a word of the text keeps its word: "Feri" and
  its asterisk); and every glyph inside a formula's picture is one its description names (`notDescribed` — a "(" drawn in the
  picture of x⃗ ⟶ −x⃗ and written before it was shown twice). The owner's paper: **0 words lost of 10,966, no sentence word in a
  formula picture, 0 of 767 maths pairs out of place, no glyph written twice**; every repository PDF 0 / 0 / 0 / 0.
- **What every e-reader's fonts carry** (`safeChar`: WGL4 — Latin-1 and Extended-A, Greek, Cyrillic, the common punctuation,
  ← ↑ → ↓ ↔ and ± × ÷ − √ ∞ ≈ ≠ ≤ ≥ ∂ ∆ ∑ ∏ ∫): a maths glyph outside it (≃ ⟶ ∼ ϵ ℏ ⟨ ⟩, the arrow of x⃗) is a small picture in
  the line — MuPDF's own fonts showed blanks for ⟶ and x⃗'s arrow, as a Kindle's may —; an accent that makes no single such
  letter with its letter (F̃, k̂, L̄) is drawn with it (an accent TeX set at the end of the words before its letter gets a span
  of its own first); a pictured raised or lowered mark takes its maths letter (R_⊕, e^∗); the text holds only WGL4 (unit: the
  maths paper's and arvix1's text, character by character). Glyphs of a line written as text are never in a formula's picture
  (ink inside such a glyph's box is that glyph's). A combining mark TeX sets before its glyph in a font of its own (∇⃗) stands on
  it in the description, and the room before a formula is measured from where its glyphs show ("gauge, ∇⃗ · A⃗").
- **Lines** (`readPage`): spans from MuPDF's characters — a span's box and baseline its visible characters' —; one printed line
  stays one line (a piece on its baseline joins it whatever its box: TeX's extension font); a line's size from glyphs on one
  baseline; its text band from glyphs whose boxes stand on the baseline (a radical sign hangs from its bar in the line above);
  a combining mark MuPDF gives before its letter after it (x⃗), an accent set apart onto its letter (ê, F̃), TeX's pieced arrows
  one (⟶ ⟵ ⟹ ⟸ ⟷); raised and lowered marks by baseline, TeX's script size and italic correction, stacked (C²ₙ, P^{−1/2}_{rx}),
  a mark of a mark inside it (e^{−βL_{path}}); a radical takes its radicand's baseline, its bar (the page read again with its
  rules) says how far the radicand goes — √(P_rx), √(N)η, rad/√Hz.
- **Formulas in lines** (`ruled`, `inline`): text where every glyph is exact; else a picture of exactly that formula — its own
  line's ink only (its dark components, not a speck of the lines above and below), drawn at about 170 px to the em, sized in
  em so it grows with the reader's font, on the baseline; taller than a line and a half (2.2 em) or wider than 20 em, **on a
  line of its own inside its paragraph** (`img.own`), the sentence going on after it. Each described in characters as TeX writes
  them (alt="√(λL/π)", "1/2", "θ_{A→B→A}", "F^{µν}"; `texish`). A fraction or a radical with its bar in a line is one picture
  with what stands over and under the bar. A fraction in display style inside a sentence takes the display path: a picture of its
  own between the sentence's halves.
- **Displays**: lines mostly maths, a display fraction's numerator and denominator (by their baselines round the bar), two
  pieces on one row (TeX's \qquad), a tall radical's ink outside MuPDF's box — one picture with its number as text; a
  paragraph's line that is mostly maths stays text; two columns stay apart where a display juts into the gutter. A number TeX
  set alone on the row under a display that fills the line ((A1)) is that display's number; a display's picture holds no glyph
  of a line written as text — each such glyph, whole, and its soft edge whitened (`drawWithout`: the brackets of (A1) rose above
  their box into the formula's).
- **References** (`toHtml`, `linkReferences`; the owner, 29 Nov 2026: "the references in square brackets … clickable footnotes"):
  a list of references (lines that start [1], [2], [3] … whose entries read like references — a year, et al., a journal's
  abbreviation, a DOI —, or the label that goes on with the list of the part before) is an entry a paragraph whatever its lines'
  indents; where the PDF links its citations (hyperref's `#nameddest=cite.…`, resolved to the entry whose label stands at the
  destination) a bracketed number is a link only when a link of the PDF on its paragraph leads to that entry — each link used
  once, every number of a bracket needing its own (an interval [1, 2] stays text) —; without links, a bracket of numbers that
  are all entries' cites the next list after it (a chapter's own), never after a relation (r = [1, 2]). Citations are EPUB 3
  noterefs (`<a epub:type="noteref" href="p0017.xhtml#ref-2" id="cite-2-1">2</a>`), entries endnotes whose label links back to
  the first citation (`epub:type="backlink"` — Kindle's pop-up notes want the two ways), ids by list where lists share numbers.
  A web address LaTeX broke over lines reads whole. The owner's paper: 95 cited numbers linked, 69 entries one paragraph each.
- **Words broken at a line's end** (`vocabulary`, `keepsHyphen`): the document's own words decide — a compound it writes with a
  hyphen inside a line keeps it ("non-perturbative"), a word it writes whole is joined ("re-" + "gion" → "region"); else both halves
  are words of three letters and more → the hyphen stays. Also across a part's end and a page's end (the half on the next page goes
  back to the word).
- **Characters beyond U+FFFF** (`src/lib/pdfunicode.ts`, 3 Dec 2026): MuPDF 1.28.6 cuts every ToUnicode target beyond U+FFFF to
  its low 16 bits, in simple and CID fonts (𝐾 U+1D43E came out as the Hangul syllable 퐾 U+D43E — the owner's Z2 paper, set with
  newtxmath, had 1,138 of them in its text; every paper with AMS's MSBM10 has a few). Each font's own map is read (its ToUnicode, or
  the uXXXXX names of a simple font's Differences) and what MuPDF cut is put back, font by font; a cut value the same font also maps
  a code to is left alone. **Mathematical italic, bold and bold-italic letters and digits** (and ℎ) are then plain letters in `<i>` /
  `<b>` (`mathStyle`): text a reader's font carries; script, fraktur, double-struck, sans-serif and monospace letters (ℛ is no R)
  stay as they are — outside WGL4, drawn. The check reads the maps itself (`cutRepair` in tests/lib/epubwords.mjs); the unit suite
  holds both to poppler.
- **Shadings** (3 Dec 2026): our MuPDF device has no `fillShade` — mupdf.js 1.28.6 wraps a shading for it without taking a
  reference, yet its finalizer drops one when the wrapper is collected: the shading was freed while the document held it, and the
  owner's 262-page thesis faulted from page 70 on ("Unexpected mesh type 9808383", "table index is out of bounds"). A unit check
  spies on mupdf.js's finalizer registrations: reading a page with a shading makes no Shade wrapper.
- **The document's text face on every page** (3 Dec 2026): the face most characters of the whole document are set in (the
  families of pass 1 added up, `docBody`) is text on every page, as the page's own is — a page of plots whose labels in another
  face outnumber its words made its captions maths (the owner's lattice paper: 288 caption words drawn into display pictures).
- **Glyphs without a meaning** (TeX's extension fonts — the wide tildes and hats of CMEX10, LMMathExtension10 — give U+FFFD, and
  boxes below their own baseline, where their ink is not): they do not vote for a line's size or baseline (`hangs`: a 10-pt tilde
  over a 6-pt subscript of a 9-pt caption made the caption's line 10 pt on the tildes' baseline, the owner's WGC paper p. 8); one
  joins the line whose letter it stands over, its origin on that letter's baseline; a formula's picture measures how far down it
  reaches from its glyphs that mean something (`solid`), and keeps no ink of a lower line's text glyph (letters with boxes 10 pt
  tall reached up over the tildes: the WGC paper's "subscripts" of the next line was drawn into the formula); a mark drawn takes
  its letter only across a real overlap (a hairline did: "(det D_f)^*" of the thesis lost "det"). The check skips such glyphs
  in its maths pairs. Their pictures are exact; their descriptions cannot name them (alt "J_Q⟩" for |J_{Q̃}⟩).
- **The maths test paper** `tests/fixtures/pdf/maths-paper.pdf` (ours: `scripts/maths-paper.tex`, `bash scripts/make-maths-pdf.sh`
  — pdflatex, `apt install texlive-latex-base texlive-latex-recommended texlive-fonts-recommended lmodern`) holds every case above —
  its appendix, a page of its own, the display with (A1) under it and "gauge, ∇⃗ · A⃗", and a caption in small type set in Latin
  Modern with wide tildes over subscripts (as the WGC paper); a third page of plots (a sans-serif table) whose caption, in small
  type with 10-pt tildes, is the paper's text face. The unit suite checks its readings exactly, and checks a copy whose Latin
  Modern fonts give their FontBBox as Ascent and Descent (the WGC paper's: letters with boxes 10 pt tall). Its third page holds
  the cases of the owner's papers of 3 Dec 2026 (below); its fourth and fifth (one column) the sentence lines under displays of the
  NLS paper, the Thirring paper and the thesis, and a "≠" after a fraction (to-do #42m); its sixth a fraction at script size set in a
  sentence right under a display ("we obtain u_ε(x₀) ≤ 1/(cos a(1+ε)). Hence, …") and a Reynolds number cited ("Re = 1 [2]."); its
  seventh the cases of the arXiv corpus (below); its eighth two displays whose fraction bars have one extent with sentences between
  them, and a footnote with a sum and a fraction in display style in its sentence (arXiv 2612.02647).
- **The Times test paper** `tests/fixtures/pdf/maths-times.pdf` (`scripts/maths-times.tex`, built by the same script) is set as the
  owner's thesis is — mathptmx: the maths letters in the text's own italic, Greek from Symbol (StandardSymL), relations from CMSY,
  \mathcal from CMSY, 12 pt — with the thesis's cases (and, since #42n, its accents over italic letters — f̃, f̄_{0,i}, π̄̂ — and
  the cedilla of TeX's \accent, "Ambruş"); the unit suite checks it also with the thesis's fonts (NimbusRomNo9L, CMR10,
  CMSY10, CMMI10 giving their FontBBox as Ascent and Descent: CMSY10's descent −960, a relation's box nearly an em under its line).
- **The edges on the owner's papers** (3 Dec 2026, later — each measured on the whole set, each held by a test paper where it can
  be made; docs/BUGHUNT.md): a span cut where its visible characters' baseline jumps (MuPDF's "] = (" of two fractions side by side
  on three baselines, the Thirring paper's (A11)); a number flush at the column's edge under a display wider than its column is its
  number; a page's text size measured again without the cells of its tables without rules (a page of plots set as a table of
  numbers: every 10-pt line was a heading); a word set against a formula is the sentence's past six letters ("d+1dimensional"); a
  raised maths glyph at a line's start set against a word is a note's label ("ᵃNext"); letters in an italic face right after a
  relation are its right-hand side (mathptmx: "∆⁻ = ddd"); a function's name up to 0.27 em after a raised or lowered mark (TeX's
  script space: "m_T sinh y"); the ink of a lowered mark of the line above stays out of a formula's picture (the lattice paper's
  comma of p_{T,J}); a maths glyph's line band to 0.4 em under its baseline (CMSY's tall boxes merged lines, the thesis p. 253);
  an appendix's number with a letter and a dot, "(C.2)", is an equation number; esint's glyphs (their Unicode wrong) are pictures,
  and an extension font's operator hung from a raised origin is set on its line (the WGC paper's ∮). Descriptions: a space round a
  function's name and after a comma ("m_T cosh y, p_T cos ϕ_p"). The check: words cut where a number meets a word, a note's label,
  an italic right-hand side, glyphs judged where their ink can be (an em above the baseline to a third of one below).
- **The check counts more** (3 Dec 2026): a word of any text face (no maths font) at the document's text size or a little smaller
  (0.8 — a caption's, a footnote's, not a subscript's) is a sentence's word on every page, whatever the page's own text font —
  a caption on a page of plots, in small type (CMR9 beside CMR10) or in another face drawn into a picture was not seen.
- **Nothing left out — what the converter used to drop** (3 Dec 2026): a running head or foot is kept the first time it is seen
  (`<p class="rh">`, small and grey, at the top or foot of its page; later pages repeat it — two that differ by more than the page
  number, as the Federal Register's printer's slug with each page's frame number, are both kept), a drawing beside it (a logo)
  too; the number a page prints — a bare page number, or one at either end of a running head that changes from page to page —
  goes into the page's marker, "Page 3 (printed 47700)"; sideways text that is text (three letters or digits in a row: arXiv's
  stamp) is a note at the end of its page (`<p class="margin">` — a tall bracket of a formula is "sideways" by its box and stays in
  its formula's picture). On a page kept as its picture (a scan) none of this is added: it is in the picture. The option "Running
  heads once, printed page numbers in the page markers" (on) — off, every page keeps them where they stand. The check: a word
  left out of a page as a running head must be in the book (kept on another page) or in the page's marker, else it is lost.
  The Audiobook does not read the kept heads. Measured: the two-column paper's 12 words, the Federal Register's 63, arvix1's 1
  are now in the book.
- **Footnotes linked both ways (to-do #42h; the owner, 3 Dec 2026: "I want, citations , footnotes, everything!!!"):** a short
  rule (30 pt to half the page, in its lower 60 %) is a footnote rule when the line under it is set smaller than the text (within
  18 pt, its left edge within 12 pt), or begins with a note's label (`noteLabel`: a raised number, letter or ∗ † ‡ § ¶ ‖ #, or one of
  the symbols at the text's height) up to 2.5 lines under it and indented up to 2.2 em (REVTeX sets its notes 18.7 pt under the
  rule, a thesis indents the mark 14 pt); a rule lies "in a line" (an underline, a strike-through) only from 0.6 em above that
  line's baseline to 0.3 em under it — by the baseline, not the boxes (a raised number's box reached up to the rule; with the
  thesis's tall font boxes the line over the rule reached down to it); a rule inside a formula is its fraction's bar, one that only
  touches a display under it is no part of it. **Every line under the rule in its part is a note** (`<p class="fnote">`, smaller):
  a new note at each line that begins with a label (a number at the text's height only where no label of the block is raised —
  "10 seconds." at a line's start is a note's text); a note without a label right under the next part's rule goes on with the last
  note of the page (the Federal Register sets its notes across three columns; a word broken there joined). **Each note is linked
  with its mark** (`linkNotes`, after the references' pass): the last mark with its label before it in the text, outside notes and
  links — raised after a word (two letters and more, or one of the text's own: "balloon B³") or a sign, or a picture of the raised
  label alone ("Feri∗", "p₀ ⁶"), first; then after a bracket or a picture; then after a lone italic letter ("resonances i⁹"); last, a
  formula's picture whose description ends with the label raised (TeX gives "σ_gg⁴" no sign of which it is: the picture is the
  link) — never after a digit, in the text or in a description (10⁴). The mark is an EPUB 3 noteref (`<sup><a epub:type="noteref"
  href="#fn-3-1" id="fnref-3-1">1</a></sup>`), the note `<p class="fnote" id="fn-3-1" epub:type="footnote">` with its label a link
  back (`epub:type="backlink"`) — Kindle's pop-up notes want the two ways; the notes stay visible where they stand. **A raised mark
  after a bracket of words or a citation is a note's** ("(MCAS)⁸", "(GPI)¹", "[23]¹" — the Federal Register's was drawn as a formula
  on a line of its own); TeX's "(a + b)²" sets its ")" alone after maths glyphs and stays a formula. A word broken at a column's foot
  over its notes is joined to the next column's first word ("com-" / "pletes": the column's last item was its notes). **The notes
  paper** `tests/fixtures/pdf/notes-paper.pdf` (`scripts/notes-paper.tex`, the same build script) holds the cases. Measured: arvix1
  8 notes, WGC 17, the Federal Register 15, the thesis 63 — every one linked to the right mark (each looked at); no note on the papers
  without footnotes. The Audiobook leaves out (or reads at the page's end) exactly the `p.fnote` paragraphs.
- **A broad corpus; two columns and IEEE's titles (3 Dec 2026 — the owner: "Download and test multi column PDF from arxiv too", "Download
  all sorts of papers to test.. single column multi column complicated diagrams complicated large formula multiline formula, which contains
  citations foot notes, internal links etc"):** 145 recent arXiv papers of 33 categories in the regression set (the scratchpad; not
  committed), 29 of them two-column. **The check measures the reading order** (`outOfOrder`: the PDF's words in the order the page draws
  them — TeX draws a page column by column — against the EPUB's text, their longest common run; the corpus table's "out of order"), and
  joins small capitals into one word. **Fixed on them:** a display's pieces are never joined across the gutter between two text columns
  (`columnGutters` — IEEE's columns stand 12 pt apart, and a matrix in the left column joined maths in the right: the page was read
  across); a justified line of a column with words of a sentence is no display's piece (`paraLine`); lines are laid out, and judged as a
  paragraph's, by their text band (`bandOf`: a caption's maths glyph boxes 30 pt tall hid the gap over the columns; a big ∑ with limits
  in a sentence); headings in small capitals of the text's size, centred or numbered ("II. PRELIMINARIES AND SYMBOLS" — run into its
  paragraph, and "VIII. PROOFS" into the last reference), italic numbered titles over a paragraph ("A. Proof of Proposition 1"), a
  numbered title under another a heading of its own; a line of a bold paragraph (IEEE's bold abstract) no heading.
- **Citations of every kind linked to their entries (to-do #42i; the owner, 3 Dec 2026: "I want, citations , footnotes,
  everything!!!"):** a bibliography is found from its heading ("References", "Bibliography", "Literature Cited", in any size or style
  — `BIB_HEAD`) to the next heading, across parts and pages (`ctx.bib`), and its entries read in the style it has: **"[n]"** as before;
  **"n."** labels (the Royal Society's, Vancouver's — `dotLabel`, numbers in a row at the list's left, reading like references);
  **alphabetic labels** "[AS23]", "[CdP18]" (amsalpha's — 10 of 145 corpus papers; `alphaLabel`), cited "[AS23, Theorem 1.1]", "[BN83;
  CW19]" label by label; **author–year entries** (natbib, A&A, Econometrica, APA, Chicago, ACL, abbrvnat) — the first lines of a hanging
  indent (or, without one, a line that reads like an entry's start after an entry's end or blank space), kept only when most of
  them read like an entry (an author and a year: `entryKey` of `src/lib/authoryear.ts`), each cited by name and year — "(Cody et al.,
  2014; Fischer et al., 2023)", "Liu et al. (2015)", "Hunt & Reffert (2021, 2023)", "Smith (2014a,b)", "van der Walt et al.",
  "Ortiz-León et al.", the "Gaia Collaboration et al.", ACL's "Orevaoghene Ahia, … 2023" cited as "Ahia et al." (`firsts`) —
  `findCites` / `resolveCite` / `linkCitations`, the PDF's own links deciding between entries that fit alike. A single "[1]" under a
  heading "References" is a list too. Each entry an EPUB 3 endnote whose label (or, author–year, its authors and year) links back
  to the first citation. **ACM's labels** set in a column of their own beside the entries — and given by MuPDF after the entries'
  text, in three spans "[", "1", "]" — are taken onto their entry's line (the list was read as all its entries, then all its
  labels); so are **biblatex's alphabetic labels** set the same way ("[Bah25]"; a label holds any capital letter and "+" — "[Hör67]",
  "[Cha+23]", biblatex's "+" for et al.: arXiv 2612.02005 had none of its 118 citations linked, now all 118; 2612.03523 0 → 37 of 40, 2612.00857 0 → 30 of 31). **Raised numbers** — Nature's, Science's and the cite package's citations,
  "antiferromagnets¹⁻⁵" — are linked where the PDF links each number to its entry (arXiv 2612.01564: 0 → 50 of its 56; a raised number the PDF does not link — "10⁴",
  a footnote's mark — stays as it is), **by a link that stands on the number** (`PageLink.text`: the characters under each link) —
  REVTeX sets an author's footnote ("∗") at the head of the bibliography, and its link, on the line of the affiliations' "¹", leads
  right above entry 1: the "¹" after the first author's name took it (arXiv 2612.01491, p. 1; the owner's lattice paper, p. 1, "Zhi-Chao
  Gong,¹"). Test papers of our own: `scripts/cites-paper.tex` → `tests/fixtures/pdf/cites-paper.pdf` (two columns, natbib authoryear,
  hyperref) and `cites-paper-nolinks.pdf` (the same without links), `scripts/cites-numbered.tex` → `cites-numbered.pdf` ("1." labels,
  "References" in the text's size, an appendix after the list); the unit suite holds all 37 of the first's citations to their entries.
  The corpus measures `citesLinked` beside the PDF's own cite links (`pdfCites`) and `notesLinked` — numbers that must not fall.
- **A line across the gutter touching the columns** (to-do #42g): a line of keywords under an abstract, set right above the start of
  the right-hand column, left neither a gutter nor a gap: the two columns were read across, a line of each in turn (arXiv 2612.04070,
  p. 1). textcore.wasm's XY-cut (`span`, PDF → EPUB only) cuts the fewest boxes at a region's top or foot that lie wholly above
  (below) the rest when the rest splits into two real columns or more.
- **What the corpus showed next** (3 Dec 2026, later; to-do #42g — docs/BUGHUNT.md): **newtx's extension font** (txexs: Ascent 1444,
  Descent −2960 — every glyph boxed 4.4 em tall, its integrals and sums named, the larger with a variation selector) — such glyphs
  measured by their ink (`measureExtGlyphs`, MuPDF's `Text.getBounds` of the one glyph; the advance stays MuPDF's), a big operator
  with a real character set on its line by its ink (`BIG_OP`), a variation selector of a maths font no character, what stands
  under a radical's bar its formula's; txfonts' `rtxmi` a maths font. **Text columns are of about one width** (textcore.wasm's
  `has_columns`: the narrowest at least 0.6 of the widest — a table of turns, actions and observations was read as three parts).
  **The reading order's gutters** (`orderGutters`) come from the lines no wider than 0.6 of the text, grouped by where they start,
  a column ending where most of its lines end, and only between the columns' tops and feet (a caption across the page joined two
  columns into one, and an overfull line bridged the gutter); a display group three rows tall and more stands in the order where its
  lines are, not on the row of the sentence line beside a piece. **A fraction at script size set in a sentence's line** is a display
  between the sentence's halves; a piece or group in a sentence's line is never joined across a gap to one that is not; textcore's
  XY-cut reads a block in rows (tops within 0.3 of a row's height), each left to right (`put_rows`). An operator's name is no word
  of a denominator; Re and Im are not operator names (the Reynolds number), and a line that cites is a sentence's. LNCS's labels
  "1." … "10." set right-aligned are found (1.2 em of slack); an ACM label has nothing just before it on its baseline (the "2."
  that ends "x²/2." is none). The check compares a description and a glyph decomposed (𝑆 under \widehat is "Ŝ"). **The txfonts
  test paper** `scripts/maths-tx.tex` → `tests/fixtures/pdf/maths-tx.pdf` (built by `bash scripts/make-maths-pdf.sh`; its
  extension font then described as txexs is by `scripts/txexs-like.mjs`): integrals and sums in sentences and displays, a radical
  over "2 log N", three numbered displays.
- **That round's regressions mended** (3 Dec 2026, later; to-do #42g — docs/BUGHUNT.md, "the 21 papers the round made worse"):
  pieces in and out of a sentence's line are joined only when they touch — a fraction's piece across no gap (its two parts always
  together), another piece across 0.4 em (a matrix's rows), a piece with a radical by its text band (TeX's radical box stands a third
  of an em above its ink), and a sentence's fraction piece only with what stands over or under it or on its baseline; a formula of a
  sentence's line and a display are never one row. A glyph set into a run of spaces of a line and drawn before it is taken in there
  (Word's chart legends); a relation under a small mark (\stackrel) and a small fraction's denominator under its numerator stay on
  their line; TeX's \notin slash is a negation (U+0338); a formula's piece split from a sentence's line stays one of the page's lines;
  a sign of the sentence whose ink runs into a formula's glyph is drawn in the picture and described, not written; a closing bracket
  whose opening one is the sentence's gives back what stands before it; digits ending a word are no formula's number (a mark set
  against them is theirs); a list's item set in by its label's room, and a line reaching its column's extent, are paragraph lines; a
  row of numbers is no prose; displays are not joined across the reading order's gutters; a rule in a line takes the picture before
  it as a radical's sign only when it is one ("√", or TeX's big radical without a meaning), and a formula's picture set against the
  rule, or going on after it with an operator's room, is one picture with it (the thesis, pp. 246 – 247); textcore's XY-cut cuts two blocks of
  balanced columns across the gap between them (`band_cut`: a body, then its bibliography) and joins a row by the smaller box's
  height. The check: a display region's sentence words are counted unless written as text; an extension font's glyphs and the
  baseline's punctuation are placed by their ink. **The maths paper's page 7** (one column) holds the cases: a display set without
  room under it over "O = Z[(1+√5)/2]" (by hand, from +10 pt down to −4 pt of room: the display, then the ring's fraction its own),
  "(n−1)/(n−2f+1)" and "n/(n−2f)" in a sentence, "O7⁻", \stackrel in a sentence, an item set in by its label, a booktabs table of
  numbers in small type; the unit suite draws a letter into a legend's run of spaces.
- **An aligned display of fractions; the next regression mended** (3 Dec 2026, later; to-do #42g — docs/BUGHUNT.md, "an aligned display
  of fractions, a large initial letter"): **running text** is a line of five words of two letters and more **of which two are words of
  the text** (`textWords`: on the baseline, in a text font, not glued to another span's letters, not an operator's name) — the rows of
  2610.22896's (D15) – (D17), whose "words" were subscripts ("N_life", "t_now"), maths italic and "exp", are a display's (needing five,
  sentence lines full of maths with two to four were drawn into displays: seven papers); a paragraph's line beside a row has words of
  its own (`ownWords`), no fraction's bar stands between two lines of a paragraph, a numerator or denominator is found by its glyphs'
  edge at the bar too; a lowered digit after a letter is the formula's index ("∆BIC_{K0}"), one mark is one element; IEEE's large
  initial letter makes no text "small" (judged against the largest span of three characters); a formula's description in TeX's drawing
  order with the room round a relation; the reading order's gutters go on to the columns' head and foot through the lines wholly on
  one side (two displays at the foot of two columns were one picture across the page — 2611.10333). The check: the set relations
  (⊂ ∈ ∉ ≺ ≪ ≅ …) are relations, the words after them a formula's operands; a small mark more than 0.9 em off a formula's baseline in
  its picture belongs to the line it hangs from (a fraction in an exponent stands an em up). **The txfonts paper** holds the cases:
  the aligned display (4) – (6), "∆BIC_{K0}", "BP ⊂ NBP = ENBP(1) ⊂ …", δ = (q^m − q^{m−1} − q^{⌊(m−3)/2⌋+i} − 1)/2 in a sentence; the
  unit suite builds the large initial letter and the two displays at the columns' foot.
- **More maths fonts; a comma's tail** (3 Dec 2026, later; to-do #42g — docs/BUGHUNT.md, "Libertine's, Fourier's and mathabx's maths
  fonts"): the maths fonts of Linux Libertine with newtxmath (LibertineMathMI, -RM), Fourier (Fourier-Math-*; its extension font too),
  mathabx (TeX-matha, -mathb, -mathx) and Mathematica are maths fonts (eight papers of the corpus: their formulas were written as text);
  mathabx's glyphs have no meaning (its Unicode map names each slot by a letter — "(" a "p", ">" an "ą"): drawn, never written; a
  minus in a raised or lowered mark is the formula's ("A^{one−loop, φ}", Fourier); a lowered mark of the line above is judged where
  its ink can be, down to its baseline and 0.3 of its size (`low`: Libertine's maths italic declares almost no depth, and the tail of
  the comma of "RR_{S,i}" was drawn in the picture of the formula under it); two display groups of two rows and more side by side over
  the same rows, nothing between them, no gutter, are one display (`columnsOfOne` — TeX's align with a column of conditions 9 em to the
  right), and a line without a word with one maths glyph and a lone italic letter is maths (`lone` — "w_i(g) ≤ 1" in txfonts); a digit
  glued to a word joins the formula only on that word's baseline (K0 of ∆BIC_{K0}, not the 0 of dx⁰ in a fraction's denominator — the
  round before cut the thesis's du^j/dx^0 in two). The check: the text size by the most words within 3 % (`bodySize` — MuPDF gives a
  9-pt body 8.9, 9 and 9.1); words a display's row sets after its formula on its baseline, six and fewer, the display's own ("for every
  i ∈ N"); an operator's name up to 0.1 em before its bracket a function's, its contents a maths font's or the text's italic letter.
  **The txfonts paper's page 2** holds the cases (with a copy whose rtxmi declares Libertine's depth); **the Times paper** the thesis's
  du^j/dx^0. A display group no larger than a speck that holds a letter or a digit stays a line of the page (the lone-letter rule made a
  table's header "J" a display, and the speck rule dropped it: arXiv 2612.02128 — the maths paper's page 7, a lone maths "i").
- **Text turned sideways** (4 Dec 2026; to-do #42g): a line MuPDF reads turned (its direction not across the page — up, down or at an
  angle) makes a line only with the spans of its own MuPDF line (`Span.turned`) and is never one of the text's (`Line.turned`, in
  `vertical`): a heatmap's 41 axis labels, each turned 90°, their boxes side by side, were joined into one line across the plot and drawn
  as a formula under it (arXiv 2612.02276, p. 17). Such text in a figure or a table (a plot drawn with its grid is a ruled region to the
  table finder: arXiv 2611.41624, p. 11) or beside it — touching, or an axis's title up to 1.5 em off (7.5 pt from its panels' frames,
  2611.41665, p. 9) —, no larger than 1.2 × the page's text and no longer than the picture, is that picture's — it grows to hold it (an
  axis's title, the labels); the rest is a note at the end of the page
  (arXiv's stamp; any turned label no figure holds — nothing left out). A narrow drawing beside a figure and level with it (a colour bar,
  matplotlib's a picture: 15 pt from its plot, at most 0.15 of its width, within 2 × the text size) is that figure's (`strips`). The page
  rule "most of its text runs sideways → the page as a picture" counts only turned lines that run on (tall and narrow), as before. **The
  check reads a turned line as its words, whole** (each letter was a "word" of its own, too short to count — a label dropped or drawn into a
  formula was not seen): a turned word is never a formula's in a line (inside one's picture it is another line's), and it is left out of
  the order measure (margin notes stand at the page's end on purpose). The test: a generated page in `pdf2epub.test.mjs` — 30 labels
  turned 90° under a heatmap, a colour bar (a picture) and its numbers, the axes' titles (one turned), arXiv's stamp. **And the check's
  words:** a word goes on into a MuPDF line that starts inside or right after its last glyph on its baseline (a ligature's parts — the "ffi"
  of "efficient" given as f, then f and i of no width at the glyph's start, each a line of its own: "ef", "fi", "cient" were "lost", arXiv
  2612.03368); a glyph of no width ends where the glyph before it ends; a combining mark of a text font goes on with its word.
- **A word space MuPDF does not give; a "table" across sentences; a footnote's formula** (4 Dec 2026; to-do #42g): a gap of a quarter
  of an em between two glyphs is a word space, a fifth of one beside a maths symbol (MuPDF gave none after "Ω" before "and all":
  "Ωand all" — the word was lost, and "∈ Ω" was split from its formula; arXiv 2612.03529). Stacked rules of one extent make no table
  when a line of running text lies across them, between their top and foot, reaching out of their extent (`across` in
  `ruledTables`): the fraction bars of two displays, (E.15) and (E.17) of arXiv 2612.02647 p. 40, 6 pt apart in their ends, made a
  "table" that took the two sentences between them, their centres left of the bars. A sentence of a footnote or a caption in smaller
  type (three words and more, at 0.75 of the text's size or more) is a sentence's line for the displays (`sentencePiece`): a sum
  and a fraction in display style in a footnote took "¹⁸We have used the identity" into their picture (p. 36). **A formula set in a
  note's sentence is a picture on a line of its own inside the note** (`img.own`), the note one paragraph, linked whole — as a
  block between the note's halves it made two notes, the second without its label; a maths piece set against such a formula in the
  sentence's line (the ∑ beside "the identity", a line of its own with its limits over and under it) puts the formula in that
  sentence (`pieceIn`) — left out, it was drawn twice, the second time empty. Two pieces of one printed line (one baseline, the
  second after the first) are joined with a space, never a break or a new paragraph. A word of the text's face set against a bracket
  of another face is the sentence's, not the formula's: "BCH(63, 36)" — the code's name typed outside the formula, Times before
  Computer Modern's bracket — drew "BCH" in the picture (2612.01012, p. 7; where the text's face is the maths roman, as in Computer
  Modern papers, the two cannot be told apart). The test paper's page 8 holds the two cases of 2612.02647 (each seen to fail before
  its fix); the unit suite builds the Ω line.
- **Right to left; the figures' labels; plots of marks; a symbol turned in a sentence** (4 Dec 2026, later; to-do #42g): **a line of a
  right-to-left script** (`rtlText`: more letters of Hebrew, Arabic, Syriac, Thaana or N'Ko than of any other) is read right to left —
  MuPDF gives it in pieces left to right, each piece in reading order: the pieces are put in order from their start on the right (an
  Arabic paper's lines came out scrambled, a word split between pieces: arXiv 2612.03484, pp. 5, 18); its paragraph, heading, note or
  reference carries `dir="rtl"`; a combining mark of such a script that MuPDF gives before its letter goes after it (a run of marks
  whole: shadda and tanwin); **a right-to-left font whose glyphs the PDF gives no width** (Amiri's joined forms, each drawn where the
  shaper put it) has only the PDF's own spaces — MuPDF read its glyphs again with `inhibit-spaces` — and no room is measured before
  its pieces ("مُ نْ صَ بًّا" was a word a letter). **Text turned sideways** that MuPDF gives a glyph a line (labels set at 45°): the
  next turned glyph in the same direction and size, within 1.5 em along and 0.2 em across, goes on the same line (each glyph was a note
  of its own: arXiv 2612.02349, p. 15); **a label no larger than 1.2 × the document's text** (not only the page's: a page of plots whose
  only text is its smaller caption); **a turned title goes to the figure it stands beside** — its middle level with the figure, or
  over or under it — before one whose corner it only comes near, judged by the figures as they stood before that round's titles, the
  nearest of them (the title of a lower panel, 4 pt from the upper panel's corner and 7 pt beside its own, went to the upper one, which
  then reached over the lower: arXiv 2612.02260, p. 5; a right column's title just right of the gutter went to the left column's plot:
  2612.03491, p. 8); **a line one figure holds joins no other** (the subtitle between two panels joined both, and they became one figure
  level with the other column's text); a table takes no turned title a figure holds or is nearer to (2612.01107, p. 8); **a table or an
  equation is not widened for the reading order across a figure beside it** (two confusion matrices under a caption across the page were
  made as wide as the caption, past the next column's panels, and the page under them could not be cut into its columns — 2612.02260,
  p. 5). **A plot of marks** — dots, error bars, short strokes, each too small to be a drawing, its grid too light to be ink —: marks
  within 1.5 em of one another, eight and more, make one drawing, and a few marks more within 3 em of it join it (its lowest points under
  an empty stretch of the axis); not a line's own ink (an underline, a radical's sign by a maths line) nor a mark a drawing, picture or
  table holds (arXiv 2612.03499, p. 9: rows of error bars under labels turned 45° — read as a table's cells before those labels were
  kept apart, after it the lower row was in no picture). **A symbol turned in a line of text** — at most four signs, no letter or digit,
  a glyph's size, beside a flat span on its band — is a piece of that line (`Span.rot`): drawn, never written as its character, its
  box its ink's (70 % of the turned glyph's box, which is half as wide again as the glyph): TeX's diagonal step "↘", a "−→" turned 45°,
  was no label and no note — it was in no picture (arXiv 2612.02276, p. 5). **The check:** a right-to-left line's words in reading order
  for the order measure (`rtlOrder`: piece by piece from the right, a left-to-right phrase in it whole); the PDF's own spaces of such a
  font, a cursive word not cut at its letters' heights, small capitals across sizes; **a word broken at a page's foot joined with the next
  page's first word** ("Trotter-" + "ized", arXiv 2612.03554, pp. 13 – 14). **Tests** (`pdf2epub.test.mjs`): a Hebrew paragraph; MuPDF's
  pieces of an Arabic line and of a Hebrew one replayed into readPage and into the check; labels at 45° on a page of plots; a page of two
  columns — a plot each above, a caption across, a ruled table and two stacked panels with turned titles under it (each fix seen to
  fail alone; 9ee35c0's code reads it 103 words out of order); a "→" turned 45° in a sentence, in both settings; `rtlOrder`; a word broken
  over two pages.
- **What the sideways round made worse, mended; drawings in no picture counted** (4 Dec 2026; to-do #42g): **fonts that declare
  their glyphs 0.45 em tall, standing on the baseline** (TeXGyreTermesX, LinLibertineT: MuPDF's box of every letter from the baseline up
  0.45 em, nothing under it) get a text line's height (0.7 em up, 0.2 down) in readPage — their ascenders and descenders stood out of every
  line, were taken for drawings, and five "figures" cut a bibliography (arXiv 2612.02170); **a bare number at a page's head or foot is the
  page's number only where it keeps in step with the pages** as the numbers of three pages and more do (`headerKeys`: a plot's tick label
  "60" at the top of a page was taken for one, 2611.37616); **citations inside a figure or a table drawn as a picture are listed under it**,
  each linked to its entry — `<p class="cites">Cited in the table above: …</p>` (2612.02782: 8 citations were in the picture alone; the
  Audiobook leaves the line out); **a figure's labels**: a row of tick numbers as wide as its plot, and a short title centred over it, are
  the figure's, and a line touching two figures side by side joins them (2612.01491, 2611.29888); **a figure is widened for the reading
  order only across a column gutter** — each box on its side of the gutter's middle —, never across a figure beside it in one column (a
  Feynman diagram beside equation (66), 2612.02695: the sentence after them was read between the diagram and its equation); **the rule that
  writes "BCH" of "BCH(63, 36)" as the sentence's word takes upright words on the baseline only**, and a raised or lowered mark may stand
  TeX's \scriptspace (half a point) from the formula piece after it ("E_A(Θ̂, Θ)" — E and its lowered A in the text's own italic — was cut
  in two, 2612.03851 p. 6; the txfonts paper's "_{S,i}" is one picture now). **The check counts drawings in no picture** (`inkLost` in
  `tests/lib/epubwords.mjs`): the page drawn at 1.5 px/pt, every character, every region the conversion reports and every thin straight
  rule masked (a short-box font's characters as a text line), what ink is left grouped — a frame (95 % of its ink on its edges) and specks
  apart, a drawing of 3 pt² and more is lost; the unit suite asks for none on every repository PDF; the corpus table's "drawings lost".
  **Tests** (`pdf2epub.test.mjs`, each failing on the code before the round): the citations paper with its fonts declaring 0.45-em boxes;
  a tick label at a page's top; a ruled table whose cells cite (numbered and alphabetic labels); two plots side by side with their tick
  rows and titles; a diagram beside a numbered equation; E_A at 10 and 9 pt.
- **What the short-box round made worse, mended** (4 Dec 2026, later; to-do #42g): **a legend over a figure is the figure's**, and a word broken
  at a page's foot goes on with the next page's first line of running text (2611.23582); **an axis's tick numbers, each a line of its own**
  — three bare numbers and more, one under another or on one baseline, at even steps, their values in order, within an em and a half of a
  figure — are the figure's (`axisTicks`: two bar charts' "100 80 … 0" were paragraphs and the top one the page's number, 2612.03777); **a
  text font's maths asterisk** (U+2217, TeX Gyre Termes' and Latin Modern's "asteriskmath") is written "*" (2611.37616); **a raised and a
  lowered mark stacked at one place go together**, with the letter they stand on ("s⁺_Φ", 2611.38328); **a paragraph's line at its
  paragraph's pitch is never merged with a display under it**, **a display of its own takes no small piece under or over it on a sentence's
  row of its own column** (a proof's □; a formula of a sentence still takes its own — the footnote's "=" of the test paper's p. 8; the
  display's own "," or "." on its rows stays in its picture — 2612.01876, 2612.01841, beside a line of the other column), and **a rule with words of the text under it
  and nothing over it is no overline or fraction bar** (a table's bottom rule over its caption) — 2612.02128, sentence words in formula
  pictures 17 → 0; **a piece of words between formulas on the row of a sentence piece that reaches its column's edge is the sentence's**
  (`sentencePiece`: the middle of "Consequently, ρ ≤ (n−1)/(n−2f+1) if n is odd. If n is even, ρ ≤ n/(n−2f) when …", cut by fractions at
  script size, was drawn into the third fraction's picture — 2612.02170); **parts one under another are read top to bottom** (textcore's
  XY-cut in PDF → EPUB's mode, `span`: a part of a vertical split wholly above or below all the others is no column — an "and" under a
  display at the left margin, its display's rows starting further in, was read before the display: the NLS paper, p. 20; the OCR's,
  the Clipper's and PDF for Kindle's cut unchanged). The check: a row whose sentence goes on outside a display's picture, right beside
  it on its baseline, has its words in the picture counted whatever the row's maths (four words between fractions passed as TeX's \text
  in a display); an operator's name with a raised index set against it
  and a bracket after it ("Clust^{avg}(v)") is the formula's. Tests: two bar charts at a page's top; an author's ∗ in a text font; stacked
  marks; a paragraph's last line over a display, a □ on a sentence's row under one, a table's rule over its caption, and a sentence's line
  cut by three fractions in italics (each fails on the code before it).
- **A table at the head of a page; a word broken over a page in the check; lone zero-width spaces** (4 Dec 2026, later; to-do #42g): a
  rule in the top or bottom tenth of the page, wider than half of it, is a running head's — unless it lines up with a rule of the same
  width further in the page and is not right over or under the running head: a booktabs table at a page's head (its top rule and the
  rule under its header there) was dropped as a figure and its cells read as loose text (arXiv 2611.38183, p. 4); a zero-width space,
  word joiner or no-break space that stands alone is left out of the text (2612.00113: 93, each a box on a Kindle without the glyph). The
  check pairs a word broken at a page's foot with the first word of any line of the next page in the word's size (not the first 60
  lines only: a figure of tick labels came first, 2612.00187). Tests: the table at a page's head and under a running head's rule, the
  figure of 80 ticks before the broken word's end, `xmlText`.
- **A name set like a logo; small capitals after a number** (4 Dec 2026, later; to-do #42f): "TRENTo" of the owner's thesis — "TRENT"
  in small capitals just under 0.8 of the text, its R 0.23 em lower, the "o" at the text's size (in a heading, in the bold face) — is one
  word: a letter of the size of its neighbours, set against them and less than 0.35 em off their baseline, is no raised or lowered mark
  (`logo`; it was T<sub>R</sub>ENTo), and the check does not cut a word where a small capital meets a lower-case letter of the text's size
  in the same family, nor at a dropped letter of its neighbours' size. A smaller span on a line's own baseline joins that line whatever the room before it (a
  contents entry whose title begins in small capitals, 1.07 em after its number, was cut from it: "4.34.4TRENTo"). The thesis's words
  lost 19 → 1 (pictures), 22 → 4 (text). Tests: the check's words, the contents page's lines, the EPUB (each fails on 5fc72bd).
  **A ruled table is drawn with every line it takes** (a line whose centre lies in it, no wider than it): the legend under a plot
  read as a ruled table, its last entry "√sNN = 27 GeV" 18 pt past the plot's frame, was the table's yet cut off its picture (the
  thesis, p. 181) — the thesis's words lost 1 → 0 (pictures), 4 → 3 (text). Test: a legend's rows under a ruled table. **The space the
  PDF set before an accent** ("the Hamiltonian operator ˆH": mathptmx's hat after a space, both a size smaller than the words) is the
  word's room — it was dropped when the hat was cut off its span for the accent rule, and the text setting wrote "operatorĤ"; in a
  raised mark it stays between the mark's pieces ("e^{−i Ĥt}"). The thesis's text setting 3 → 0. Tests: both cases.
- **Sentences full of symbols** (4 Dec 2026, later; to-do #42g): **a line that begins — after a list's label — with two words of the
  text, where its column's lines start** (or a paragraph's indent in), is a sentence's line however much maths follows (`leads`): arXiv
  2612.01941 is set in Computer Modern Sans, every digit and bracket of a formula a maths font's, and "For all n₁ = 0, 1, …, and n₂ = 0,
  1, …:", "For any n₁ = 0, 1, …, the r.v. …," and the item "i) for all t ∈ (0, b), N₁(t) ∼ G₀(Q/(1+Q)), where …" were taken for display
  rows and drawn into the displays under them with their words (pp. 4, 7). **A line of a formula's group that goes on with the
  sentence's words after the formula** — the sentence's line before the formula ending within an em and a half of it on that row
  (`goesOn`) — is cut at the formula's end and its words leave the group: "dx. For a > 0 and" after the gamma function's integral, whose
  limits stood apart from the line (p. 3); judged again once the formula's small pieces have joined the group. **A line of running text
  the group took in beside a formula set in it leaves the group whole** (or cut where the formula ends): "for r > 1. Moreover, j*(r) = …"
  after the fraction 1/(4(1−s)²r²) set in a sentence's line between two displays (arXiv 2612.03529, p. 14). **The halves of a sentence
  round such a formula stand on the formula's row for the reading order** (`rowOf`) — "and" before the fraction was read after the
  line's second half, whose box rose with its raised marks —, **and such a formula is tall by its lines of the text's size** (an
  integral's limits over and under it made it "three rows tall", and it was read before the sentence's first half). The six papers:
  sentence words in formula pictures 39 → 18, nothing else changed. **The sans test paper** `tests/fixtures/pdf/maths-sans.pdf`
  (`scripts/maths-sans.tex`, built by the same script) holds the four cases: on d4bef98 13 sentence words in its pictures, now none, in
  both settings; its tests check each sentence's order too (each fails on d4bef98).
- **A formula's stacked parts kept in its sentence; a small fraction's denominator apart from the sentence's line; an author's marks;
  what the check took for another line's** (4 Dec 2026, later; to-do #42g): **a line of running text takes the small pieces MuPDF gives
  before the rest of it** — the second row of a sum's limits (\substack), a radical's sign whose box reaches over the line's band — when
  the line goes on on its own baseline right after them (`stacked`: script-size pieces or glyphs without a meaning, within 2 em of the
  band, from 2 em before the line's last span, at most twelve; the band as it was — a matrix's tall brackets would take its rows; the
  first piece under or over the line's own glyphs, or right against its end — a tall formula set after a word's room, the integral of
  "the gamma function ∫₀^∞ x^{α−1}e^{−x}dx. For a > 0", stays a display between the sentence's halves): "(iii) For every real X ≥ 3,
  ∑_{q∈P2, q≥X} 1/q ≤ log(√p+1)/(X log X)." was cut in seven at the sum's second row and its pieces scattered, one read before the
  sentence (arXiv 2612.02165, p. 17); "O = Z[(1+√5)/2]" of the maths paper's p. 7 is now a picture in its sentence, not a display of
  its own. Running text: three words of three letters and more in the text's faces on its baseline — a display's row holds none, and
  taking its pieces cut ½ from its 2 (the owner's NLS paper, p. 38). **A line begun by the denominator of a fraction of the script size
  whose numerator stands on a line of its own takes nothing of the sentence's size** (`Acc.den`, `fracDen`): the radical's tall box in
  the denominator of "Let ℓ = 1/√2(‖ψ‖² + ‖φ‖²), …, Choose θ ∈ R" took the rest of the sentence into the denominator's line, and the
  numerator "1", 0.93 em after its "=", was read after "R" (2610.22823, p. 33); the fraction is a display between the sentence's halves,
  as every such fraction is (κ(MV) = (n−1)/(n−2f+1) of the maths paper, "G(r) = C_{N,s}ω²_N / (N(N−2s)²)" of 2612.03529, p. 17). *Tried
  and dropped:* measuring a numerator from where its fraction begins, and taking its denominator into the line — every small fraction of
  a sentence's line went into the line (15 checks of the suite failed: those fractions, a 40-pt glyph's next line, a large initial
  letter's lines run together). **A line of running text is never joined to a piece that stands off its text band** (a display's group):
  the matrix of "let W be the unitary matrix (1/√2)(…)" touched the line above, and the display took both lines with their words
  (2610.22823, p. 33). **A line that is a candidate of its own and a member of another group is freed from the first** (", including
  vague" after a fraction and a sum set in the sentence: 2612.01876, p. 82). **An author's marks**: "Zucchelli^{a,∗}" in a paper set in
  STIX (its STIXGeneral a maths font by its name, and the text's face) — the marks after a word are a raised run, the name text (it was
  drawn into a formula's picture with its marks, 2611.41624, p. 1); a mark drawn takes its letter only when that is a formula's (a maths
  font's, or a short piece — no word of the text's upright face). **The note linker takes a note's label out of a run of labels apart by
  commas** — "Yunes^{1,¶}" (2612.02660, p. 1) —, below a mark raised alone. **"P[" with the sentence's words after it** gives its bracket
  back to the sentence ("P[some grid interior contains two marks]", 2612.01876, p. 48) — only with the sentence's words right after it
  on its line. dist and diam are operator names (2611.37896, p. 14). **The check:** brackets nested (a stack), carried through MuPDF's
  line breaks inside one printed line, a maths glyph set against a group's last word — "(y_N/√N → y in the interior)." (2612.01876,
  p. 13); a function's name before a Greek letter or a symbol ("Law(∆)", p. 81); **a big operator's limits** — a small word under or
  over a sum, product or integral (an extension font's glyph, or ∑ ∏ ∫ …) set on the formula's line, within an em of it by its row —
  are the formula's, whatever line they are nearer (the rows of \substack hang 1.6 em under the sum, 1.26 em over the next line; set as
  the sum's subscript, "k = ∑_{q∈P2, y≤q<q*} q", the second row's words stand an em and more right of the sum: 2612.02165, p. 18); a
  fraction set right after a glyph — its numerator over a bar on the line's maths axis that begins after the glyph — is no mark of it
  ("3 dµ_t/dy": "3" written and the fraction drawn); a running head's words are matched last (2611.41624, p. 6). **The Latin Modern
  test paper** `tests/fixtures/pdf/maths-lm.pdf` (`scripts/maths-lm.tex`, built by the same script) holds the cases; on 351a264 (the
  converter and the check) its sentence words in pictures are "some", "including vague", "iii for every real", "that let the"
  (pictures) and "including vague", "iii for every real", "that let" (text), now none; its tests (and those of the notes, the STIX
  author line and the check's order) fail on 351a264.
  **What r186 found worse, mended the same day:** **":=" is one relation** — a colon set against the relation after it is the
  formula's ("X_p := argmin_{X∈K_B(Θ)} ½‖X − X⁰‖²_Θ" was cut at its colon — X_p drawn, ":" written, "= argmin …" drawn: arXiv
  2612.03851, p. 5); **a piece of a formula reaches as far right as the furthest of its glyphs so far** — MuPDF gives a mark stacked
  under another after it, and the lowered d of "C^{θ^k_weak}_d" came after "weak", 15 pt left of the ")" that closes the subscript's
  bracket: the formula was cut there (2612.02005, p. 9); an accent's overhang does not count (the comma after f̃ stays the sentence's).
  In the text setting **marks the text cannot write as printed are drawn** — a run of marks holding a third level, or a mark given back
  under or over one before it (written "C^{θk} weak d") —, **limits under a word are drawn with it** (argmin with \limits: its letters
  were drawn in the limits' picture and written as well), and **TeX's big radical** (a glyph of the extension font without a meaning)
  **is drawn with what stands under its bar** and described "√(…)" — the page read again with its rules where it has one
  (`needRules`; "‖X‖_Θ := √(g_Θ(X, X))" was written "√ g_Θ(X, X)", the radical's extent lost). A line of names with their initials in
  italics ("A. Researcher and B. Scientist", the two-column paper's authors) is no italic title. **The check:** a name that takes its
  limits under it as a big operator does (argmin, max, lim, sup, det … — \operatorname* or \limits in a sentence) has them as the
  formula's (2612.03851, p. 5); a mark of a mark — set right after a larger glyph of the formula, under or over it — is the formula's
  (the t of L^∞_t and the d of C, an em under the line: 2612.02005, p. 9); a radical's sign and a glyph above its own origin are no
  pair (the "n" of the line above touched the box of the small √ of "Z[(1+√5)/2]": 2612.02246, p. 12). The Latin Modern paper holds
  the three cases, three sentences more (they fail on 351a264).
  **What r187 found worse, mended the same day:** **a word after a formula is measured from the formula's last glyph, as it always
  was** — the reach above counts for signs and brackets only: "after θ̂ has been obtained" (the box of the wide hat reaches past θ, and
  "has" was drawn in the picture: arXiv 2612.02805, p. 28), "the step size α^{exhaust}_{opt} that the search returns" (2611.37616,
  p. 19); **limits under a word are drawn with it only when the word takes limits** — lim, max, min, sup, inf, det, Pr, gcd, argmin,
  argmax, ess sup … (`LIMIT_OP`): in the text setting a mark set under a word's end was taken for limits and the word drawn with it —
  an author's affiliation mark after the name (the owner's lattice paper, p. 1; four of the owner's papers 0 → 103 sentence words in
  pictures); **ink that begins half an em and more under all of a formula's glyphs is not the formula's** — the bar of a V̄ two lines
  down, 12 pt under "B^{dx}_ρ := {x ∈ R^{dx}", was drawn in its picture once the page was read with its rules (2612.03851, p. 3). The
  Latin Modern paper holds the first two (two sentences more), the unit suite the others (an affiliation's marks under a title; glyphs
  with deep boxes over a rule 12 pt under them) — each fails on the code before it.
  **Measured on all papers** (r188 — this round with the late mends — against r182 = 351a264): **no paper worse in any measure**;
  the 152 arXiv papers: sentence words in pictures 287 → 202, glyphs not described 57 → 42, maths pairs out of place 96 → 90, words out
  of order 3618 → 3518, drawings lost 740 → 739, citations linked 9073 → 9331 (biblatex's labels and raised numbers: 2612.02005 0 → 118,
  2612.03523 0 → 37, 2612.00857 0 → 30, 2612.01564 0 → 50), notes linked 375 → 378, no word lost that was not lost before (60); the
  owner's seven papers: no word lost and no sentence word in a picture in either setting, glyphs not described 3 → 1, maths pairs out
  of place (text setting) 354 → 339, maths written as text (text setting) 15,434 → 15,392. r188 had one link more on two papers — an
  author's mark linked to reference 1 (2612.01491, the owner's lattice paper) —, mended after it (below, "by a link that stands on the
  number").
- **The four that were left — built (4 Dec 2026; to-do #42j; the owner: "Finish the four")** (owner, 3 Dec 2026: "don't leave out any material
  from the pdf.. I want, citations , footnotes, everything!!!"):
  **(1) Drawings the figure finder passed over** (it looks for ink darker than 215 in regions of 36 × 36 pt and more): a second look
  at the page's ink (`loose`: paler ink too, to 235 of 255, from 2 pt², outside the text with the room a glyph's ink may take, the
  pictures, tables and figures; not a formula's own ink — a radical's tail, a big bracket, by the maths glyphs' boxes, `mathInk` —, not
  the shading or frame of a paragraph, not a decoration of the running head) and, inside a line's box, the ink round no glyph (an icon
  between two words). What it finds: near a figure (an em and a half; a thin piece only short and nearer) — the figure's; a legend's
  block (a marker before a short line on its band, up to two ems: matplotlib's handles) up to three ems off a figure — the figure's;
  pieces an em apart (frames round text two ems), **and small drawings of a like size in a row, up to four of their heights apart,
  nothing written between them** (spins drawn one by one), 20 × 16 pt and more (three in a row: 20 × 5), not only frames round text,
  no running text inside, **not small drawings standing in a line of text next to its words** (`inLine`: on its band, each no wider
  than two of its letters — stars in a sentence stay its small pictures) — a figure of their own (a pale flowchart, a donut chart, a chart of icons, a Feynman diagram as an equation's
  left side); a drawing just over a ruled region's edge — the region's (a plot read as a table); a "table" whose edge cuts through
  three drawings — a drawing; **a small drawing on a line of text** — a small picture at its place in the line (`marks`: a list's
  bullet drawn as a square, an icon before a name, a college's crest in an affiliation, a bar of a chart between its label and its
  number). The figures also take **a column of short labels beside them** (`labelColumn`: three short lines and more, no sentence,
  level with it, within an em and a half, their near edges together — a chart's values and differences 6.5 pt right of its bars) and
  **panels of one figure side by side** are one picture (level with each other over half the smaller's height, within an em, nothing
  of the text between them, no gutter of the text columns between them). The check counts what is left (`inkLost`).
  **(2) The PDF's web links as links** (`webLinks`: http, https, ftp, mailto — a link to a file or a script is none; the address as
  the browser's URL parser writes it): the characters under a link's rectangle carry its address (`hrefAt`, the smallest rectangle
  holding a character's middle), written as `<a class="url" href="…">` round their words; an address LaTeX broke over lines (a link on
  each line) or a run of each style is one link (`joinLinks`); arXiv's stamp up the margin links to the paper's page (its link's
  rectangle beside MuPDF's turned glyph boxes: the line holds it along 80 % and across 20 %). **A citation under a web link** (a
  publisher's "[1]" to its DOI) is still linked to its entry, and no link stands inside another (`unnestLinks`: the web link is cut
  round the citation's or the entry's link back; its pieces without a letter or digit, the brackets, are no link — XHTML forbids a
  link in a link). In the corpus no paper links a citation outside; the test makes one.
  **(3) Small drawings** — under the old finder's 36 × 36 pt: found by (1), from 2 pt².
  **(4) Raised citations the PDF does not link** (Nature's, Science's, the ACS's style without hyperref — arXiv 2612.02191: none of
  its 32 linked): only in a document without the PDF's citation links whose raised numbers, read in order, are such citations (the
  style numbers its references in the order they are first cited: five new numbers and more, four in five within two of their place,
  every number an entry of the numbered list after it, at most one in twenty missing), each raised number linked to its entry; never a
  footnote's mark (a note with that label on the page), a power of a letter or a unit (R², m², cm² — `UNITS`), nor a mark before the
  paper's first heading (the affiliations). A range's dash set in another font ("¹⁻³": the dash a span of its own after its raised
  "1") is no formula's power (`exprMarks`: the mark before it raised as high); **a citation a word processor wrapped to the next line's
  start**, raised there, is no lowered mark of the line above (`fits`: a span under the line's text band two ems before its end).
  **Measured** (r196 against r188, r189 and r192 — the owner's papers in both settings, 152 arXiv papers; nothing worse — r188's one
  link more on the owner's lattice paper was an author's mark, mended since): see docs/BUGHUNT.md, "The four"; drawings in no picture
  on the owner's papers 46 → 0, on the arXiv papers 739 → 38; web links written 463 and 3,128; on the arXiv papers citations linked
  9,332 → 9,391, notes 378 → 395, words out of order 3,518 → 3,328, words lost 60 → 56; raised citations of 2612.02191 0 → 31.
  **What it made worse on the way, mended:** a chart's column of numbers 6.5 pt beside it had been taken in by luck
  (three bold numbers read as an axis's ticks); found larger by its pale drawings, the chart no longer passed for that, and the numbers
  were read as text after it (2612.03368, p. 5) — `labelColumn`; the panels of Figure 1 of 2612.02128 (p. 21) had been joined by an
  axis's labels touching two of them, and with the drawings found that had been lost they were five pictures, their labels text between
  them — panels side by side; a citation under a web link was no longer linked (the test page) — `unnestLinks`.
**Owner's rule for the reading order (21 Nov 2026; standing):** "in the original PDF, whenever there are multiple columns
or things which are not exactly top to bottom, then you should make it top to bottom in the EPUB and space it out
correctly, and add your own little text and markers saying … this section of the original page is now the next section
in the vertical form … Don't write the word from the original PDF, but just say page 1, part 1, page 1, part 2, page 1,
part 3, that kind of thing." → everything that stands side by side in a PDF page (columns, blocks left and right) is
laid out one after another, top to bottom, spaced apart, each piece introduced by a marker of our own — "Page 1, part
1", "Page 1, part 2" … (the labels "Page N · Column K" became these) — never words taken from the PDF.
**Purpose (owner, 21 Nov 2026):** "this new PDF to EPUB functionality … is so that technical and scientific PDFs, or any
PDFs that have things in multiple columns or sections in one page, can nicely flow onto an EPUB in a normal vertical
fashion with word reflow … vanilla PDFs with text only will also … get rendered into EPUBs that way." → text is always
real, reflowable text (the reader's font and size); what cannot reflow without losing its layout — figures, tables,
display equations — is a picture sized to its column; a page with nothing side by side has no part markers.
**Owner's strict rule for pictures (21 Nov 2026; standing):** "maintain original images as images in the new EPUB. Don't
do OCR of any sort. If in the original PDF it's an image, preserve it as an image in the new EPUB", and then: "Don't drop
any images from the original page at all. That's a strict rule. If it's a full page image in the original PDF, then
include it as a full, the same image in the new EPUB … preserve all original images exactly."
**As built after the owner's test PDFs (21 Nov 2026; docs/BUGHUNT.md "PDF → EPUB, the owner's test PDFs").** The owner's
five pairs (AJUR_January_2016p5 — a journal page; 2611.25554v1 — an arXiv paper from Word; another_one — REVTeX two
columns; test_1 — a LaTeX paper; test_2 — 115 pages of REVTeX lecture notes) were converted and read page by page:
- **Parts:** textcore's `t_xycut(boxes, heavy, n, gx, gy, minh, hd, …)` returns a part per position: at the first vertical
  split outside any part with two sides that count — a real column, or a side holding a heavy box (a figure or a table
  of ≥ 1.5 % of the page) — every counting side is a part of its own; a side that does not count (a margin note) joins
  the part after it. Each segment of a page with parts gets `<h4 class="part">Page N, part K</h4>` (the toggle "Mark the
  parts of a page laid out side by side"); the summary says "n laid out in parts · figures · tables · equations".
  `hd` (0.8 × body): boxes at the top of one column that end above where every other column begins, with a gap under
  them across the region (an epigraph), are read before the columns.
- **Contents pages:** page numbers flush right (three or more sharing their right edge) join the entry on their row
  ("I. Equilibrium … 3", `keep`: a line each) — unless another cell stands before the entry (a table of three columns).
- **Tables:** ruled — grids, stacked rules of one extent, growing over table rows above and below (a table cut by the
  page), a ruled region with drawn ink inside it is a figure (a plot's frame); without rules — rows of short cells
  aligned in three places, built from lines that are not running text (in two columns a line of the other column beside
  a formula's pieces made a "table" across the page) and not contents entries; rows mostly maths are a formula; a
  paragraph's line inside ends the table. A table is a picture, `<div class="fig tbl">`, sized in em.
- **Display equations** (lines mostly in a maths font, or of pictures): grouped by distance in ems of the body text (on
  one row up to 1.5 em, up to 4 em where running text spans the gap — never across a gutter; close above / below;
  stacked); groups closer than 0.9 em that overlap merge; a paragraph's line that is mostly maths stays text (also a list
  item's next line, under its text); what stands inside, small pieces beside, short lines stacked right beside it (a
  fraction in the text font), the limits of a sum in small type under it; groups that grew into each other are one
  picture; the picture takes in ink that runs out of MuPDF's boxes (a big Σ); its number = the nearest label to the right
  on its rows with nothing between (`<p class="eqno">`). A formula inside a line is a small picture in the line (em-sized,
  on the baseline); raised / lowered marks are `<sup>` / `<sub>` (by baseline, or by box when MuPDF's origin hides the
  rise).
- **TeX's habits mended:** an accent set before its letter (in a span, or a run of another style: "Gröbner", "q̇", "n̂",
  "Šmejkal"); a line that is only an accent goes into the box of the line under it; ≠ drawn as "=" with a slash; chess
  and dingbat fonts (SkakNew-Figurine gave "KQRNBp") are pictures.
- **Pictures — the strict rule:** our MuPDF device reads every picture the page draws (images and image masks), with its
  clip, soft masks and blended groups, whether anything visible is drawn over it afterwards, and the image object it
  comes from. **No picture is dropped** (any size; a logo repeated in every footer; one that fills the page). A picture
  with nothing over it is **its own bytes**: a JPEG of the PDF copied byte for byte, any other image its own pixels as
  PNG (`picBytes`); with labels over it or drawn together with other pictures, its region is drawn as the page shows it
  at the picture's own resolution (never below the screen's), in colour, PNG when none of it is a JPEG. The greyscale
  option touches only our own drawings (formulas, tables, vector figures). A figure is as wide on the screen as in its
  column. A page that is one picture: that picture exactly, the page's visible text after it as text. **A scanned page
  under invisible OCR text** (render mode 3, counted by the device) keeps its picture and **the OCR text is not used**. A
  picture under a page of running text (a slide's background) stands first, exactly, and the text is read as text.
- Footnote separators: one `<hr class="fn"/>` (a rule inside a line of rule glyphs is the same rule).
As built after the Nov 2026 bug hunt (docs/BUGHUNT.md tab 139, docs/WASM-AUDIT.md 136):
- **Text:** MuPDF's structured text with `preserve-spans` — each span in one font — joined into lines (same baseline,
  close after one another; a space where the PDF leaves a gap without one); a line takes the size and the weight most
  of its characters have (MuPDF gives a line the font of its first character: "**Theorem 1.** Let …" is no bold line).
  Lines that run up or down the page (arXiv's stamp, the Federal Register's) are kept apart: left out with the running
  headers, else a note at the end of the page; a page whose text mostly runs sideways is a picture. Lines off the page
  are dropped. Characters XML does not allow (MuPDF passes U+FFFF of a broken Unicode map through) and C1 controls are
  left out (`xmlText`).
- **Running headers / footers:** top / bottom 10 % lines whose first 12 letters repeat on ≥ 40 % of the chosen pages
  (OCR slips like "VICKSBUEG" still match) and page numbers on their own (`pageNumberLike`: digits, "Page n", "n of m",
  "– n –", a real Roman numeral — not "ill" or "civil"). Their ink stays text for the figure finder (it came back as
  a picture). Since 3 Dec 2026 kept once, the page numbers in the page markers (below, "Nothing left out").
- **Figures:** every picture of the PDF (see the strict rule above) ∪ ink outside every text line and outside the
  pictures on a 1.5 px/pt drawing (imgproc `p_ink_regions`), merged until no two touch; lines inside a figure and short
  labels touching it (or beside a ruled diagram) belong to it.
- **Order and columns:** textcore's XY-cut (`t_xycut(boxes, gx, gy, minh)`: vertical gutters first, then the widest
  horizontal gap, recursively): gutters of 0.45 × the body text (the Federal Register's are 7.5 pt), and only real
  columns are numbered — at least three lines and a tenth of the page high (a note in the margin, table cells are not).
  The body size is the size most characters have; more than three "heading" lines in a row are text.
- **Paragraphs and headings:** the page's line pitch, indents, short last lines, a size change after a sentence end;
  headings by size (≥ 1.18 × body) or short bold lines; de-hyphenation (keeps "e-reader"). Unreadable lines (more than
  a tenth U+FFFD, private-use or control characters — a maths font without a Unicode map) are a picture in their
  place; a column is one picture when most of it is unreadable or with "Columns as pictures".
- **Pictures:** MuPDF draws just the figure (a display list into a pixmap of its box) so that a column is as wide as the
  screen (Paperwhite 1236 px / Scribe 1860 px), a figure across the page as wide as the screen, within 32 megapixels
  and 16,384 px a side; greyscale MozJPEG by default; a page without text is a picture as wide as the screen.
- **The book:** one XHTML per PDF page (`page-break-before`, "Page N, part K" markers), EPUB 3 with the PDF's
  bookmarks as the contents (nested; a bookmark of a page left out → the next page that is in; else one entry per page
  with its first heading), a page list, an NCX for older readers (bookmarks of one file share its play order), the
  PDF's /Lang as the language (else English), `dcterms:modified`, urn:uuid; mimetype stored first; fflate.
- **The tab:** a conversion keeps the PDF it started with; a newer PDF or leaving the tab ends it (`Stopped`); progress
  for both passes ("Reading the text: page n of N…", "Page n of N…") and a pause every 30 ms (300 pages: the longest
  gap between frames 0.25 s — it was 3.6 s); the preview (first three pages in reading order) lets its pictures go
  with the next PDF, run or the tab; a PDF without pages is refused; the summary counts in words.
- **Tests:** unit — the engine in Node on its own engines (`EpubEngines`): the Federal Register's first three pages
  (public domain, `tests/fixtures/pdf/federal-register-3p.pdf`) held to poppler's `pdftotext` (`python3
  scripts/make-epub-reference.py` → `tests/fixtures/epub/reference.json`, needs poppler-utils); the OCR'd Vicksburg pages
  kept as their pictures (no OCR text); pictures byte for byte / pixel for pixel; generated PDFs for each rule above;
  the generated two-column paper to the order its generator wrote (poppler reads it wrong); generated PDFs for bold
  run-in headings, broken Unicode maps, unreadable formulas, bookmarks, /Lang, stamps, sideways, offset and huge pages.
  e2e — the tab in Chromium, every XHTML parsed as XML, the EPUB re-opened by MuPDF, races and responsiveness.
  **epubcheck** (the W3C's validator, Java 21): both suites run it on every EPUB where installed — `EPUBCHECK=/path/
  epubcheck.jar`, or a release unpacked under `/opt/epubcheck*` (github.com/w3c/epubcheck/releases; 5.2.1 used); errors
  and warnings fail.
Original notes: Kindle Paperwhite now, Scribe later. Requirements: preserve **page breaks**; detect **columns** in technical
PDFs, split them vertically, extract text and figures per column in reading order, and label sections
**"Page N · Column K"**. Pipeline per page: PDF.js text items (positions, font size) → render page →
mask text → connected "ink" regions = figures (raster + vector diagrams, tables) cropped as images →
recursive XY-cut on whitespace for columns (handles full-width title/abstract above two columns) →
paragraphs (line spacing), de-hyphenation, heading detection by font size, header/footer/page-number
removal (repeated across pages) → one XHTML file per PDF page. Fallbacks: garbled text (bad ToUnicode)
or math-heavy column → that column as image; scanned page → page image. Modes: Reflow (default) and
Column images. EPUB 3 + NCX (EPUB 2 fallback), validated with epubcheck in development, compatible with
Send-to-Kindle. Image width presets: Paperwhite 1236 px / Scribe 1860 px; greyscale option.

### PDF for Kindle — BUILT (potentials #109; owner, 21 Nov 2026; built 27 Nov 2026 — group 1 of the suggested order)
(`kindlepdf` in `src/tools/kindlepdf.ts`, engine `src/lib/kindlepdf.ts`, the cuts `wasm/imgproc/kindle.c`; unit
`tests/unit/kindlepdf.test.mjs` 68, e2e `tests/e2e/kindlepdf.e2e.mjs` 36; fixtures `tests/fixtures/kindle/` with the place of every
line, figure, formula and table, made by `node scripts/make-kindle-pdfs.mjs`.) The owner's words (potentials #109, "keep separate
from the PDF → EPUB app"): "technical and scientific PDFs kept exactly as typeset — formulas, figures and tables as the authors
laid them out, nothing reflowed — but readable on a Kindle's 6 – 7″ screen: the white margins trimmed, a page of two columns cut
into its columns in reading order, each column cut into screen-high pieces at the gaps between lines (never through a line of
text, a formula or a figure) → a new PDF whose pages have the Kindle screen's shape …, a small 'p. 3 · 2 of 4' on each piece.
The pieces stay vector … pictures only for scanned pages (greyscale, contrast raised for e-ink)."
- **A page's regions** (`regionsOf`): its lines (PDF → EPUB's reader, `readPage`), its pictures and what is drawn outside the
  text (imgproc's ink regions — plots, formulas drawn as lines, tables' rules), the running heads and page numbers left out
  when chosen (PDF → EPUB's `headerKeys`; the stamp up a margin with them); textcore's XY-cut on them, and each run of items in
  reading order with one part — the full-width flow, or one side of what stands side by side — is a region: the title and the
  abstract, the left column, the right column, a figure across the page. Thin rules (round a note, under a masthead, between
  columns) are drawn but take no part in finding the regions: one across two columns' tops joined them (the Federal Register).
- **The cuts** (`wasm/imgproc/kindle.c`, at 2 px/pt): a region's rows where a piece may end are those with no pixel darker than
  160 (a tint and the anti-aliased fringe of letters are paper: lines set 10 on 10 pt leave a point between them) outside every
  protected interval — a line's letters from above its x-height to its baseline, a picture, a vector figure, a display formula
  (lines in a maths font with what is drawn round them: a fraction's bar), a figure with its caption ("Figure 3", "Table 2", or
  a line set right under it within its width: "(b) Brown bear"), a table with the caption above it. A piece ends at the lowest
  gap of half a line's height or more (a paragraph's end, a heading) past 65 % of the room left on the screen, else at the
  lowest gap: the screen filled. A region that holds no gap within a whole screen is tried again without its figures' and
  formulas' protection (a table taller than a screen is cut between its rows), else drawn smaller, whole.
- **The screens** (`layOut`): pages of the screen's shape (the Kindle's pixels: Paperwhite 7″ / Colorsoft / Oasis 1264 × 1680,
  Paperwhite 6.8″ 1236 × 1648, Kindle 6″ 1072 × 1448, Scribe 1860 × 2480, or another size, 300 – 4,000 px), as wide as the page's
  text columns — regions side by side holding a fifth of its text or more (side-by-side figures are no text columns: the
  full-width text under them keeps its size) — so a column fills the screen's width; a wider region (a title, an abstract
  across two columns) drawn smaller to fit. The pieces of a page follow one another, a thin rule where the text jumps to the
  next column; each PDF page starts a new screen; "p. 3 · 2 of 4" in grey at the foot (page 3, its second screen of four).
  The PDF's bookmarks point at the first screen of their page.
- **Vector pieces** (`pieceForm`): a piece is the page itself — grafted into the new PDF (one graft map: fonts and pictures
  once for all the pieces), every character outside the piece taken out by MuPDF's redaction, its content made a Form XObject,
  drawn clipped to the piece. The Kindle can look words up and search; each word is in the PDF once. **The redaction areas**
  (`redactionAreas`): MuPDF removes a character whose box — its advance by the font's ascent and descent, taller than the ink —
  touches an area, and the boxes of two lines overlap the gap between them (the first version lost the first line of every
  piece); so four big rectangles stand off the piece by the page's largest character box, and the outside characters nearer
  than that are caught by thin bands through their centres, one band a run along a line — no box inside reaches another
  line's centre. Drawings entirely under the big rectangles are removed too (the file stays small); pictures stay and are
  clipped. Comments and filled form fields are baked into the pages first.
- **Other pages:** a scanned page (a picture over half the page with no visible text, or with its text hidden — an OCR layer)
  is cut the same way on its ink (the paper whitened by imgproc's clean-up, greyscale) and its pieces are greyscale JPEGs at
  the screen's resolution; its running head and page number left out where its OCR layer finds them; the OCR text itself is not
  used. A page whose text runs sideways (a table turned) is kept whole on one screen, said ("turn the Kindle to read it").
  An empty page is left out.
- **Measured** on the repository's PDFs: every line of text on the screens exactly once, nothing else, but the running heads,
  page numbers and the Federal Register's margin stamp (the two-column paper, the Federal Register's three columns,
  side-by-side figures, the fixtures); every vector piece drawn by MuPDF exactly as the page draws it (mean difference 0.00 of
  255 at 3 px/pt; at 2 px/pt MuPDF snaps small glyphs drawn through a form otherwise, at 4 it samples photos otherwise —
  edges, not letters); the Federal Register's 3 pages make 29 screens of large type (its columns 172 pt wide fill the screen).
- **The tab:** a PDF (a password asked for), the Kindle, "Leave out running heads and page numbers", "Number the screens",
  pages; "Make PDF for Kindle" with the progress page by page; the result (`<name>-kindle.pdf`, its size, screens, columns,
  scanned pages, pieces drawn smaller), Download (Share on phones), how to send it (Send to Kindle *as a PDF* — "Convert" off,
  no "convert" in an e-mail's subject: converting reflows it), a preview a screen at a time (Previous / Next), the page report.
  The choices are kept while the page is open. A newer PDF or leaving the tab ends a conversion.

### EPUB Reader — BUILT (potentials #71; owner, 20 Nov 2026; built 27 Nov 2026 — group 1 of the suggested order)
(`ebook` in `src/tools/ebook.ts`, engine `src/lib/ebook.ts` (no DOM), worker `src/workers/ebook.worker.ts` + `src/lib/ebook-client.ts`;
unit `tests/unit/ebook.test.mjs` 148, e2e `tests/e2e/ebook.e2e.mjs` 59; fixtures `tests/fixtures/ebooks/` with every word of each
book, made by `python3 scripts/make-ebooks.py`.) The owner's words (potentials #71): "read .epub books (and FB2, CBZ comics — MuPDF
reads those too; MOBI to be checked) — contents, page turning (tap, swipe, keys), font size and margins, light / dark / sepia,
search in the book, go to a page or chapter; the book never leaves the device".
- **What opens** (`openFile`: what a file is, from its bytes, not its name): **EPUB** 2 and 3 (nav or NCX), **MOBI** (Mobipocket,
  PalmDOC-compressed — what Calibre writes; its title and author from its EXTH header, which MuPDF does not read; a KF8-only
  AZW3 gets a note: its text is read, its pictures and styles may be missing — no such file to test with), **FictionBook** (also
  zipped), comics — **CBZ**, **CBT**, and **CBR** / **CB7** handed to **7-Zip** (on the site) and opened as the zip it makes (a
  comic's title and writer from ComicInfo.xml) —, **plain text** made a web page (`textToHtml`: lines broken by hand joined so
  the text reflows, short lines kept, chapter lines and short lines in capitals made headings — the contents), **web pages**.
  **Refused in words:** a book with DRM (Adobe ADEPT, Readium LCP, Apple FairPlay, Mobipocket encryption — MuPDF reads past a
  MOBI's encryption field and would show garbage; font obfuscation alone is no DRM), Amazon's KFX, MOBI's HUFF/CDIC compression,
  a PDF (the browser shows PDFs; PDF for Kindle cuts them for a Kindle), a Word document, a zip without a book or pictures.
- **Laid out by MuPDF in the reader's worker** at the page's size in CSS px with the font size as its em; **the look is a user
  style sheet** (`readerCSS`; MuPDF lets user CSS win at equal specificity): the reader's margins in place of the book's (`@page`
  and body margins off; the margins are the space the tab draws round the page — Narrow / Normal / Wide), the font for the body
  text (**Literata** (TTF, on the site since this tab), **Serif** — MuPDF's Times —, **Sans** — Noto Sans, on the site —, or
  **the book's own**; code stays monospace and wraps instead of running off the page), line spacing (the book's, or 1.25 – 2),
  justified (PCs) or left-aligned (phones: MuPDF does not hyphenate, and a phone's justified lines open wide), the book's own
  styles on or off, and **Light / Sepia / Dark / Black** — in all but Light every text takes the theme's colour and no box paints
  a background; the page is drawn on the theme's colour (a pixmap filled first: no premultiplied edges). Fonts reach MuPDF through
  its font hook (`fontHook`); a script none of MuPDF's built-in fonts covers (Latin, Greek, Cyrillic, Chinese / Japanese /
  Korean) is recorded and the tab says that text is left out (Arabic, Hebrew, Indic scripts — unless the book's own fonts have
  them). MOBI's `<mbp:pagebreak/>` breaks the page (`page-break-after`: MuPDF ignores page-break-before in user CSS).
- **The place is kept** when the look or the window changes (`anchorOf` / `findAnchor`): the first words of the page are looked
  for on the new pages, from the same share of the book outwards; a page without words (the cover) keeps the share. Measured in
  the unit suite at four other sizes and shapes, and in the browser after a larger font and a narrower window.
- **The tab:** the page area fills the window under the sticky rows (`--navh`); a wide window shows **two pages side by side**
  (Auto / One page / Two pages; a spread is named by its right page's chapter); **turning:** the arrows, Page Up / Down, Space,
  Home / End, the wheel (a pause between turns), a tap at the left third (back) or the right two thirds (forward), a swipe,
  buttons, a slider; **Contents** (the book's own, nested, each entry with its page; the current one marked) and **Go to page**;
  **Back to page n** after any jump (a link, the contents, a search hit); **links** inside the book followed, links to the web
  opened in a new tab; **search** (case and accents ignored, MuPDF's search with the line round each hit, from this page round the
  book, hits as they are found, Stop; the hits marked on the page); **selection** — a drag with the mouse, a long press on a word
  on a phone (then the finger extends it) — with Copy, Search the book, Read aloud; **▷ reads the page here** (to-do #40, below);
  **reading mode** (the reader fills the screen, real full screen where the browser allows; Esc leaves; a tap in the middle shows or
  hides the bars). The book last read — its file handle and place — is kept while the page is open, and coming back offers "Go
  back to “Title” — page n of N"; between visits, the books the reader asks it to remember (to-do #40, below).
- **"Remember book" (to-do #40; owner, 27 Nov 2026 — his words in todo.md's Done):** a switch beside the book's title (on phones
  the tools take a row of their own under it). Switched on: **"Processing…"** over the whole page (a modal dialog Esc does not
  close; shown at least 0.6 s so it is seen) while the **fingerprint** of the file is made — **XXH128** by hash-wasm in the hash
  worker (measured in V8 on 64 MB: XXH128 2.6 GB/s, BLAKE3 0.56, MD5 0.58, SHA-1 0.70 — the fastest, and 128 bits tell books apart);
  then the book — fingerprint, title, author and **its exact place**: the first words of the page and their share of the book
  (`anchorOf`, found again in any layout by `findAnchor`) with the page as laid out then — goes into the Settings' EPUB Reader
  section (this browser, and a settings file); "Remembered: open … again and it opens at this page." **Kept up to date as the
  pages turn** — quietly (`setQuietly`: stored at once, no settings file a page — the place goes into the next file and Export;
  Claude's judgement — a file a page turn would be a download a page —, kept so by the owner, 28 Nov 2026: "finish off the small
  choices"). **Opening a book:** when any book is remembered, its
  fingerprint is made while it is laid out and looked up; found → it opens where it was left ("Back where you left off: page 212
  of 380."), the switch on — another visit, another file name, another text size or window (the same words). Switched off →
  forgotten (a settings file follows). Every book switched on is remembered until forgotten (at most 1,000; each a few hundred
  bytes) — Claude's default for the open question "how many", kept by the owner the same day; the start of the tab lists them ("Books you asked it to remember").
  Focus goes back to the page after the switch (the arrow keys turn the pages again).
- **▷ — the page read aloud here (to-do #40):** no jump to the Text-to-Speech tab. The page shown — both pages of a spread — or
  the selection: a sentence a piece (`src/lib/ebookread.ts`: MuPDF's text → paragraphs → sentences, what is said by the
  Audiobook's `speechText`, 0.3 s after a sentence and 0.8 s after a paragraph; a sentence the page cuts off is read to its end
  from the next page when it plainly goes on), played by the Camera Reader's player (`src/lib/sayer.ts`: Kokoro and Piper in the
  Text-to-Speech worker, or a voice of this device). **The first ▷: all the voices** — US and British English (Kokoro), Indian
  English (Piper), this device's own — with the speed (Slower / Normal / Faster) and the download said; the choice kept in the
  Settings and used from then on ("Voice…" on the reading bar, and the Settings page, change it). **The sentence being heard is
  marked on the page** (green; `findOnPage` in `src/lib/ebook.ts`: MuPDF's search for it on its page, across lines — in the unit
  suite every sentence read was found, 570 of 570). A bar over the page: what is read and with which voice, Pause / Go on,
  Voice…, Stop; a page turned (or the look changed) stops it; it ends at the page's end.
- **Lazy:** nothing at the tab's start; the worker, MuPDF and Literata's four files (1.0 MB) with the first book; Noto Sans only
  when chosen; 7-Zip only for a CBR / CB7. The worker ends when the tab is left (the book's memory with it).
- **Found while building it** (docs/BUGHUNT.md): the worker lost the first book (MuPDF's top-level await in a module worker, see
  §4); the page area changed size when Back or the selection bar appeared and laid the book out again in a loop (both now take no
  room from it); a FictionBook's title is lost once the book is styled (read right after opening, `metaOf`).

### Articles → Kindle — BUILT (potentials #106; owner, 21 Nov 2026; built 27 Nov 2026 — group 1 of the suggested order)
(`articles` in `src/tools/articles.ts`, steps `src/lib/articles.ts` (no DOM), engine `wasm/article` → `src/wasm/bin/article.wasm`
(binding `src/wasm/article.ts`); unit `tests/unit/articles.test.mjs` 198, e2e `tests/e2e/articles.e2e.mjs` 49; fixtures
`tests/fixtures/articles/` with what is known about each page, made by `python3 scripts/make-article-pages.py` and
`node scripts/make-article-mhtml.mjs` — Chrome's own MHTML, saved by Chromium.) The owner's words (potentials #106): "a web
article saved with Ctrl+S (.html, .mhtml) or pasted → the article alone — no ads, menus or pop-ups — with its pictures, title,
author and date → an EPUB ready for Send to Kindle; several articles → one EPUB with a contents page (a weekend's reading)".
- **What it takes** (`pagesOf`, by the bytes, not only the name): Chrome's and Edge's "Webpage, Single File" (**.mhtml** — and
  Chrome on Android's "Download page"), Safari's **web archive** (an iPhone's Share → Options → "Web Archive"; a Mac's Save As),
  a page saved "**complete**" with its "…_files" folder (chosen as a folder on a PC, or dropped — a dropped folder's files are
  read with their paths), **HTML only**, a **text file**, and a **pasted selection** (the browser's HTML of it: text and links).
  The MHTML and the web archive are taken apart by our readers in article.wasm (below); an HTML file's text is decoded by its
  mark, the character set its container or its `<meta>` gives, else UTF-8 when valid, else Windows-1252 (`decodeHtml`, the
  browser's TextDecoder); the page's address from the save (Chrome's "saved from" mark, the MHTML's, the archive's), else its
  canonical link or og:url (`canonicalOf`). "How to save a web page on this device" in the tab says it per browser.
- **The article** (`articleOf`): article.wasm runs **dom_smoothie 0.20.0** — Mozilla Readability's algorithm, the engine of
  Firefox's Reader View, in Rust — and writes the article as **XHTML for an EPUB** (`xhtml.rs`, ours): the text's own elements
  under their HTML names, HTML's content models kept (a list holds items, a table its parts in order, a list of terms its
  groups, a paragraph no blocks, no link in a link), only links' addresses (http, https, mailto, the article's own #ids),
  descriptions, a list's start, spans, lang and dir as attributes; scripts, styles, forms, inline SVG left out; a video or an
  embedded page a link to it; MathML its TeX source; a tracking pixel (1 × 1) no picture; pictures as placeholders with every
  address they may come from (a `<picture>`'s sources, the srcset largest first, src, lazy-loading attributes). Its title,
  author (the "By" and a date after a separator cut off — `cleanByline`), site, date (the metadata's, else the article's
  `<time>`: **Chrome's MHTML leaves the page's scripts out, and its JSON-LD with them**), language, the text (a line a block).
  Reader View's own doubt (`readable`) is said; a page in which it finds no article is used whole, and said; "Use the whole
  page" (in the Preview) when it left something out. **Ours beside it:** the page's og:image on top when it was saved and the
  article does not show it (Readability — Firefox's too — leaves a lead photo above the article's text out); a pasted selection
  without a title is titled by its first heading; a frame of a Chrome MHTML points at its saved part (cid:) — its address is
  put back, so the video becomes a link.
- **Its pictures** (`pictureFor`): among the saved files by address (resolved against the page's), Content-ID, data: URL, or a
  path in the folder (escaped or not; the file's name when it is the only one). In the book (`convert` in the tab): JPEG, PNG
  and GIF that fit are kept **byte for byte**; WebP, AVIF, SVG and pictures larger than 1,600 × 2,400 are drawn again (MozJPEG,
  OxiPNG when transparent — the app's codec worker); a picture not saved with the page is left out and counted.
- **The EPUB** (`makeEpub`): a chapter per article — its title, "author · site · date · n min read" and its address on top —,
  its second-level headings in the contents, a contents page for several articles (titles with the same line), a cover drawn
  by the tab (the title and the articles, 1,200 × 1,800; optional), EPUB 3 with an NCX for older readers, the language of the
  first article, dc:date / publisher / source / description for one article; epubcheck 5.2.1 finds nothing. File: the book's
  title (`Articles-27-November-2026.epub`). Download, Share (phones), **Read it here** (the EPUB Reader opens it — the hand-over
  `src/lib/handoff.ts` carries a file), and how to send it with Send to Kindle.
- **The tab:** the articles as cards — the title (editable), the line under it, the pictures found ("2 of 3"), what to know
  (Reader View's doubt, pictures not saved — how to keep them —, videos as links), up / down / Remove, a **Preview** (the
  article as the book has it, its pictures from the saved files as blob: URLs, links in a new tab); the book's title and
  author follow the articles until typed; Pictures and the cover switches kept while the page is open. Nothing is fetched at
  open: article.wasm (1.1 MB) with the first page.
- **Measured:** on Mozilla Readability's own 128 test pages, 99.8 % of the expected words (the differences: embeds written as
  links, code blocks kept); on the fixtures, held word for word to Readability.js 0.6.0 run in the browser's DOM — every word
  it keeps is kept, and beyond it only the embed link, a code block under `md:hidden` (dom_smoothie 0.19's fix) and a heading
  with a `scroll-…` class (0.20's) that Readability.js drops.

### PDF / EPUB → Audiobook — BUILT (potentials #14; owner's pick of 27 Nov 2026 — group 1 of the suggested order)
(`audiobook` in `src/tools/audiobook.ts`; the book's text `src/lib/audiobook.ts` (no DOM) in `src/workers/bookread.worker.ts`; the
speech `src/workers/audiobook.worker.ts` on `src/lib/speech.ts` — the Text-to-Speech worker's engine, shared since — and
`src/lib/speechtext.ts`; the voices `src/lib/voices.ts`; unit `tests/unit/audiobook.test.mjs` 61 and `audio` 64 (the MP3
stream), e2e `tests/e2e/audiobook.e2e.mjs` 55; fixtures `tests/fixtures/audiobook/` with every track's words, made by
`python3 scripts/make-audiobook-books.py`.) The owner's words (potentials #14): "Read a book or PDF aloud into MP3s, one per
chapter" — MuPDF's text, the Kokoro / Piper voices, our LAME; PC and phones (long books best on a PC).
- **The book's text** (`readReflowable`, `readPdf`): EPUB, MOBI, FictionBook, plain text and web pages (what the EPUB Reader's
  `openFile` takes; comics, DRM and Amazon's formats refused in words) are laid out by MuPDF on pages 100,000 px tall — an EPUB's
  file is one page, a MOBI's headings stand at known heights — with paragraph margins forced (MOBI and many EPUBs set paragraphs
  without space: MuPDF gave one block for a chapter); MuPDF's blocks are cut where a paragraph begins inside one (an indented
  line after a short or finished one), lines joined (after a hyphen without a space), a drop cap joined to its word (MuPDF does
  no floats: it stands inline). The contents (the book's own, or MuPDF's from a MOBI's or a text's headings) resolved to page
  and height (`resolveLinkDestination`: a `#id` inside a file — Project Gutenberg's books are one file). **Footnote marks** are
  taken out of the XHTML before MuPDF reads it (`stripNotes`: EPUB 3's noteref and ARIA's, a raised link, a link round a raised
  mark, a link that is only a number or [1] or †; MuPDF's CSS reads no `epub:type`) and FictionBook's by CSS; the notes
  (`<aside epub:type="footnote">`, FictionBook's notes) are left out unless "Read the footnotes"; pictures are taken out (MuPDF
  writes "[image]" for one it cannot find). **A PDF** goes through the PDF → EPUB engine (reading order, columns, words broken
  over lines joined, running heads and page numbers by its 40 % rule, figures, tables and display formulas found — no pictures
  made: `jpeg` gives an empty one) and its XHTML is read (`pdfPageBlocks`): page labels, parts' markers, pictures, an
  equation's number and a figure's label (a few words without a sentence's end beside it) out, raised note marks out (with a
  space: the engine keeps none; linked or in italics), the footnotes — the engine's `p.fnote` paragraphs (to-do #42h; it had left
  out everything after a page's first footnote rule, a two-column page's second column with it) — and the margin notes out unless
  asked for (then read after the page's text). **Running heads it
  keeps** (`dropRunningHeads`: a book alternates its title and the chapter's, each on fewer than 40 % of the pages): a page's
  first or last paragraph of a few words that is the book's title, the author or a chapter's title after its first showing,
  that copies a heading on its page, or that stands at the edge of three pages; a paragraph that goes on over a page is joined
  ("break-" + "water", `joinPages`); a contents page is left out (`dropContents`: a paragraph holding three titles, or three
  titles in a row); a bookmark well down a page begins at its heading there (`pdfIndex`). A PDF of pictures only (a scan) is
  refused: "the OCR tab reads the text of a page's picture".
- **The tracks** (`buildTracks`): one per entry of the contents, at the deepest level whose tracks are 250 words and more at
  the median (a paper's subsections of a few lines are read inside their section); entries at one place are one ("The Watches
  — The First Watch"); a track of fewer than 30 words goes with the next (a part's title page: "Part One: The Rock — Chapter 1.
  The Keeper"; generic front matter's names dropped from the title); contents, index, copyright, cover, "also by", about the
  author: not ticked at first; a track that is only its heading is none. Without contents: the headings (`how: 'headings'`);
  without headings: parts of about 2,500 words (17 minutes) ended at paragraphs. The text spoken (`speechText`): a web address
  as its site, bracketed marks out; Kokoro's own normaliser reads numbers, money, times, titles.
- **The speech** (`src/workers/audiobook.worker.ts`): each track's paragraphs said by the voice (Kokoro's US and British voices at
  24 kHz, Piper's Indian English at 22.05 kHz — the TTS tab's voices; `src/lib/speech.ts` is their engine) straight into an
  **MP3 stream** (audio.wasm `a_mp3s_*`, LAME 4.0: only the MP3 is kept — an hour of speech is 29 MB at 64 kbps, 345 MB as
  samples; fed in any pieces it is byte for byte the one-shot encoder's file), mono at 48 / 64 / 96 kbps, with **ID3v2.3 tags**
  (UTF-16: title, the book, the author as artist and album artist, track n/N, genre "Audiobook", language) and the **cover** (an
  EPUB's own, a PDF's first page; at most 500 px, JPEG; marked front cover — LAME writes "other") through LAME's own id3tag
  code; the LAME / Xing frame written after the tag (gapless: players drop the encoder's delay and padding). The pauses of a
  book read aloud (`PAUSE`, shorter when faster): 0.75 s before a track, 2 s after (an audiobook's room tone), 0.6 s after a
  paragraph, 1 s after a heading and 0.5 s more before it, 1.6 s for a break between scenes.
- **The tab:** Choose a book (or drop it) → its title and author (to edit), cover, how its tracks were found and what is not
  read ("4 footnote marks, 4 notes, 8 running heads and page numbers"); "Read the footnotes"; the tracks — a check box, the
  title (to edit: it goes into the file's name and its tag), words and length at the chosen speed, ▷ a sample of its beginning;
  Choose all / none; the line "3 of 5 tracks chosen · 92,345 words · about 10 h 15 min of speech at 1×". Voice (the TTS tab's,
  in groups), speed 0.5 – 2×, MP3 quality, "Listen to a sample". **Make the audiobook**: the progress, the tracks being made,
  the speech made, how fast ("3.0× as fast as it is spoken") and the time left; **Stop** (the workers end at once). On a PC
  **one to four speech engines at once** (default half the processor's cores, at most three; each a worker with its own ONNX
  session, about 400 MB): the first fetches the voice, the others start when it has it (from the browser's cache); measured
  here, Piper with two engines: 44 s of speech in 14 s. The MP3s: **kept in the page** (each playable, its Download; "Download
  all (.zip)" — a folder named after the book with the MP3s, numbered "01 The Harbour.mp3", and an .m3u playlist; Share on
  phones), or on a PC **saved into a folder as they are made** (File System Access) — a folder that already holds some tracks
  is carried on from (a run that was stopped, the page closed: choose the same folder). A track made with the same voice,
  speed, quality and titles is not made again. The screen is kept on while it works (a phone that sleeps stops the page); the
  tab says a laptop on battery may pause a background tab. The choices are kept while the page is open. Nothing at open: the
  reading worker (MuPDF; textcore and imgproc for a PDF) with the first book — it ends when the book is read —, the speech
  workers (the voice's model, espeak.wasm, audio.wasm) with the first sample or run; all end when the tab is left.
- **Tests:** unit `audiobook` 61 — every word of every test book in order, held to its own word list (novel.epub, old.epub's
  NCX, book.mobi, plain.txt, tale.fb2, long.epub's 36 chapters word for word, a Gutenberg-style EPUB, a text without headings,
  a 16-page book PDF with bookmarks, running heads, a footnote, a figure, two columns and a chapter that starts mid-page — made
  by reportlab), what must not be heard absent, the rules on made-up blocks; `audio` 64 — the stream byte for byte the one-shot
  file, mutagen reads every tag and the cover, FFmpeg decodes exactly the samples fed. e2e `audiobook` 55 — real MP3s (Piper,
  two engines; Kokoro) read back by ffprobe (tags, cover), FFmpeg (the exact gapless length from the LAME frame, the silences
  at the ends) and **Whisper** (faster-whisper base.en, `tests/lib/transcribe.py` — `pip install faster-whisper`; skipped with a
  note where missing): each file says its own chapter, far more than any other; the zip; a folder carried on from; Stop; a PDF;
  footnotes; a protected PDF; refusals; axe-core with a book open in both themes; the phone.

### Screencast (PC) — BUILT (`src/tools/screencast.ts`; e2e `tests/e2e/screencast.e2e.mjs` 50)
Chrome on Windows/Linux. "Screen, window or tab" (Chrome's picker; own tab excluded; surface switching allowed) or
"An area": choose a screen, drag a rectangle on the live preview (a page cannot draw on the desktop); the rectangle is
cut from every frame live with WebCodecs `VideoFrame` `visibleRect` (MediaStreamTrackProcessor → Generator; canvas
`captureStream` fallback). Sound: the tab/screen's shared audio (Windows: system audio with "Entire screen"; Linux:
choose the "Monitor of …" input), optional microphone mixed in with Web Audio. MediaRecorder: MP4 H.264 (+ AAC where
the browser has it, else Opus) or WebM VP9/Opus, 8 Mbit/s, 30/60/15 fps; 3-second countdown, pause/resume, stops when
sharing ends. Recordings kept in memory are remuxed by mediabunny (packet copy) so they get a duration/seek index;
"Save straight to a file while recording" streams chunks to disk with File System Access (long recordings).
X11/Wayland note from `src/linux.ts`. Tests (Chromium's fake picker): MP4 H.264 ≈ 2.2 s; pause not counted; area =
half the screen; WebM with a finite duration; microphone track; streaming to a (stubbed) file.
**As built after the Nov 2026 bug hunt** (tab 153): the recording is finished by `finishRecording` (`src/lib/aac.ts`):
duration index, and an MP4's sound as AAC (Linux Chromium's recorder writes Opus into MP4; re-encoded, the picture
copied; if that fails, copied as it was — the sound is never dropped); Start cannot be pressed twice during the
countdown; sharing ended during the countdown is said and the next Start asks again.
**21 Nov 2026 (owner's questions; e2e 32):** **an area recording was black** — the crop made each frame a `VideoFrame`
with `visibleRect`, which MediaRecorder encoded as black for BGRA frames (Chrome's usual screen frames; Chromium's test
screen sends I420, where it worked, so the size check passed): the rectangle is now drawn onto an OffscreenCanvas of its
size frame by frame (any kind of frame; black around what is left if the shared picture shrinks). The video **is** the
rectangle at the screen's own pixels (owner: "only the rectangular area becomes the full screen of the video?" — yes):
the suite records a known picture (red around four colours) and reads the file's pixels with ffmpeg. **"Show the mouse
pointer"** (owner: "add an option to exclude the mouse"; on by default): the capture's `cursor` ('always' / 'never'),
asked for when sharing starts — Chrome keeps a live track's setting, so the pointer or the shared sound changed on an
open share ends it ("… is set when sharing starts: choose what to record again"; also when changed while Chrome's
picker is open), the frame rate is applied to the open share; the line under the preview says what the browser reports
("no mouse pointer", "with the mouse pointer: this browser keeps it in, though it was asked to leave it out", or "may
still record" where it reports nothing — whether Chrome honours 'never' depends on its version and the system; its test
screen has no pointer, so the suite sets the report). The switches are locked while recording. A share ended while its
picture was on its way no longer leaves the tab waiting.
**Countdowns and the sound level (to-do #21; owner, 26 Nov 2026: "add … a 5-second countdown, an 8-second countdown, and a
custom countdown in seconds … the volume of the output video seemed a little lower than the normal. Please check and
confirm this. If it is actually so, then fix it."; e2e 50):**
- **Countdown before recording:** Off · 3 s (the default) · 5 s · 8 s · Custom — whole seconds, 1 to 120 (`countdownSecs`;
  another number is marked "Whole seconds, 1 to 120." and Start says why it does not begin). The choice is kept while the
  page is open (module memory, through other tabs; nothing stored). The countdown also shows in a small window that
  stays on top (Document Picture-in-Picture, `src/lib/pipcount.ts`, shared with the Screenshot tab), so it can be seen
  with the browser minimised — "Start now" and "Cancel" in it; it is closed 250 ms before the first frame, so it is never
  recorded. A Cancel button on the page ends the countdown too ("Cancelled.", nothing recorded). Where the browser gives
  no such window (or no click is left for it — after the save dialog), the countdown is in the page only.
- **The sound level — checked, not lower:** a known tone as the shared sound (440 Hz, amplitude 0.3) and another as the
  microphone (1 kHz, 0.2), recorded as MP4 and WebM with and without the microphone: each tone's amplitude in the file
  (Goertzel over the middle second, ffmpeg decoding) is the one played within 0.02 dB — the recorder, the mix with the
  microphone (Web Audio: sources added, a mono source on both sides at full level) and an MP4's Opus re-encoded as AAC
  (Linux Chromium) change no level; the suite holds it within 0.5 dB. The tab records the shared sound at the level the
  browser hands it over (the system's or the tab's playback before the volume control); what it cannot see: Chrome's
  processing of a real microphone (echo cancellation, noise suppression, automatic gain — asked for, as calls do), and
  Windows lowering other sounds while a "communications" microphone is open (Sound settings → Communications).
- **"Bring the sound to a normal loudness"** (owner, 26 Nov 2026: "Yes" — offered after the check): a button under a
  recording that has sound (`src/lib/normalize.ts`). FFmpeg's loudnorm (the FFmpeg tab's ffmpeg.wasm — the existing
  module that measures EBU R128 and limits true peaks; fetched on the first press, let go on leave) in two passes on the
  sound alone: the first measures; the second brings it to **−16 LUFS** with **one gain for the whole recording**
  (`linear`), or — where one gain would push a peak above −1.5 dBTP, the loudness range is above 20 LU, or the sound has
  no range at all (a steady tone) — loudnorm's dynamic mode. The new sound (AAC 160 kb/s in an MP4, Opus in a WebM — the
  stereo Opus at complexity 4) is joined to the recording's own video packets by mediabunny (`joinSound`, the two tracks
  in time order; the picture never re-encoded, ffmpeg's md5 of the video stream equal before and after). The line under
  it says before → after ("−30.8 → −15.9 LUFS (+14.8 dB), one gain for the whole recording"); silence, no sound, or
  already within 0.5 LU of −16 is said and nothing changes; "Download the original" keeps the one before. Recordings
  saved straight to a file are pointed to the FFmpeg tab's "Normalise loudness". e2e: a quiet MP4 with a changing level
  (linear) and a steady WebM tone (dynamic) both −16 ± 0.5 LUFS, the picture's packets identical; one already at −16.

### Screenshot (PC) — BUILT (`src/tools/screenshot.ts`; e2e `tests/e2e/screenshot.e2e.mjs` 68)
Share once (Chrome's picker: screen, window or tab; own tab excluded; optional mouse pointer) → "Take screenshot"
now or after 3/5/10 s. With a delay, a small always-on-top **Document Picture-in-Picture** window counts down with
"Snap now" and "Cancel" (the owner minimises the browser: Win+↓ / Super+H); it closes itself 250 ms before the
frame is grabbed. The frame is read at full resolution (MediaStreamTrackProcessor → VideoFrame; `<video>` fallback).
Editor: crop box (shared `cropBox`), **PNG** (our OxiPNG), **JPEG** (our MozJPEG, q 90), **Copy** to the clipboard
(PNG); gallery of this visit's shots (click to reopen). The share stays alive for more shots ("Stop sharing" ends
it). A web page cannot screenshot silently, minimise the browser or see the active window (said in the tab).
Tests: full-size PNG, JPEG, cropped PNG = 84 %, clipboard PNG, 3 s delay, PiP "Snap now" (< 1.5 s) and "Cancel",
gallery, stop sharing. **"Annotate"** (28 Nov 2026, potentials #113): the shot, cropped as shown, is handed to the Screenshot Annotator & How-To
Guide (`give('annotate', file)`, `src/lib/handoff.ts` — in memory), which opens with it as step 1 (e2e: the annotated PNG the shot's size).
**As built after the Nov 2026 bug hunt** (tab 154): each shot's copy of the shared track is stopped (they kept the screen
shared after "Stop sharing"); shots not shown are kept as lossless PNG (not 33 MB of pixels each) and decoded again
when opened; sharing stopped during the countdown is said; no new share during the countdown.
**21 Nov 2026 (e2e 22):** "Show the mouse pointer" (off by default) did nothing when changed during a share (Chrome keeps
a live track's `cursor`): a change now ends the share ("… share again"), also while the picker is open; the status line
says what the browser reports for the pointer; the switch is locked during the countdown.
**An area drawn with the mouse (to-do #24; owner, 26 Nov 2026: "add the ability for the user to draw a rectangular area with
his mouse also as an option to take the screenshot"):** "Take": **The whole picture** (as before) or **An area (draw a
rectangle)**, kept while the page is open. A page cannot draw over the desktop, so — as Windows' Snipping Tool does — the
frame is taken first (after the countdown, which comes first with a delay) and shown frozen over the whole window
(`src/lib/areapick.ts`): **full screen at once while the click that started it lasts** (Chrome keeps a click 5 s; a long
countdown leaves a "Full screen" button), at the screen's own pixels — one device pixel a frame pixel when it fits, the
screen in a full-screen window of its size lies exactly over it; a larger frame fitted (`layoutOf` in
`src/lib/areageom.ts`) — and dimmed. The mouse or a finger drags a rectangle (its size in pixels beside it as it grows);
its four corners and four sides adjust it, a drag inside moves it, a drag outside starts anew; the keys: an arrow starts
the middle half, arrows move it (Shift: 10 px), Ctrl with an arrow sizes it, Ctrl+A takes all; **Enter, a double-click or
"Take this area"** take it, **Esc or Cancel** cancel (in full screen Esc reaches the page through the Keyboard Lock API: a
short press cancels, a long one leaves full screen), "Whole picture" takes all of it. Points are pixel edges, so the
rectangle drawn is the pixels taken; the area goes to the editor at full resolution (`cropImg`: rows copied as they are)
and the editor says where it was ("an area at 100, 50 of 640×360"). The rest of the page is inert meanwhile; leaving the
tab closes it. Tests: unit `areageom` 37 (every pixel edge found again from where it is drawn, at 1:1 and fitted; drags,
moves, edges and corners, turning over; the crop against a pixel-by-pixel copy); e2e — a known noise picture shared (a
rectangle one pixel off never matches), the area's PNG byte for byte the same rectangle of the whole shot: dragged with the
mouse, a corner and a side adjusted and moved and taken by a double-click, the keys alone, a finger (CDP touches), "Whole
picture", Esc, a 3 s delay (full screen offered or taken), a 1920 × 1080 screen fitted into the view, leaving the tab.
**Scrolling screenshots (to-do #28; owner, 26 Nov 2026: "Make a new option also for scrolling screenshots in the
screenshot app."):** "Take" → **A scrolling page**: one tall picture of something longer than the screen, made of the views
taken while it scrolls. **Who scrolls:** a page cannot scroll another window, and Chrome's Captured Surface Control has no
programmatic scrolling (the early `sendWheel` proposal shipped as `CaptureController.forwardWheel(element)`, Chrome 136,
which forwards the user's own wheel turned over an element to the shared tab; checked in this sandbox's Chromium: no
`sendWheel`) — so **a shared tab** is shown here and scrolled with the mouse wheel over its picture (Chrome asks once; the
share keeps this tab in front, `setFocusBehavior('focus-capturing-application')`), and **a window or a screen** is scrolled
by hand where it is, at any pace (the tab says so on a line of its own for the whole capture; come back and press Stop). A
countdown first, if one is set. **Joining** (`src/workers/scrollshot.worker.ts` → `src/lib/scrollstitch.ts` → imgproc.wasm's
`p_scroll_match`): every new frame (the newest one when the joining falls behind) is placed against the view kept before
by its rows — rows that stay put at the top and bottom (a sticky header, a footer, a chat's input box) are kept once; the
shift of the rest is the one under which the overlap differs least against the detail it holds (a blank overlap is no
evidence); the overlap's pixels are checked. Screens are captured exactly, so the picture is pixel for pixel the page.
Said as it happens: the views and the picture's size; a view that does not fit (scrolled too fast — more than a view at
once — or sideways): scroll back a little and it goes on; a blank stretch longer than the view (nothing to place by);
the window resized, or the picture at 100 million pixels — stopped, the picture so far kept. **The result** goes to the
editor (crop, PNG, JPEG, Copy; a long picture in a box that scrolls); above 32,000 rows it comes in parts (a browser's
canvas holds 32,767 a side), part 1 shown, the others in the gallery. Unit `scrollstitch` 24 (synthetic pages: header +
page + footer pixel for pixel — steady, scrolled back, up first, after a jump, repeated rows, parts, the pixel limit; a
jump, sideways, resized, a blank stretch said; a capture off by 2 in every pixel still placed); e2e screenshot (a made-up
640 × 480 view of a 2,400-row page with a sticky header and footer: a tab scrolled by the wheel over its picture and a
window by hand with a jump of 600 rows on the way — every row of the PNG as the page drawn whole; Stop lets the wheel go;
leaving the tab ends it).

### YouTube Clip (PC) — BUILT (`src/tools/youtube.ts`; e2e `tests/e2e/youtube.e2e.mjs` 13)
Inputs: "Two links" (YouTube's Share → Start at… / right-click → "Copy video URL at current time" at the start and
at the end) or "One link + times" (1:02, 1:02:03, 62, 1m2s). Links: watch?v=, youtu.be, shorts/, live/, embed/,
m./music. hosts, `t=` / `start=` / `#t=`; different videos and end ≤ start are refused.
1. **yt-dlp command** (original quality): `yt-dlp --download-sections "*START-END" -f "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]"
   --merge-output-format mp4 -o "%(title)s [start-end].%(ext)s" URL`, optional `--force-keyframes-at-cuts` (exact) or
   `-x --audio-format mp3` (sound only); install hints for Windows (winget), Linux (pipx) and Android (Termux).
   **"Download latest yt-dlp"** (owner, 20 Nov 2026; `src/lib/ytdlp.ts`): a link to GitHub's
   `github.com/yt-dlp/yt-dlp/releases/latest/download/<file>` (always the newest release) for this computer —
   yt-dlp.exe / yt-dlp_arm64.exe / yt-dlp_x86.exe (Chromium's architecture and bitness), yt-dlp_macos, yt-dlp_linux /
   yt-dlp_linux_aarch64, the Python zipapp elsewhere — the other six under "Other systems", how to run it; a link, not a
   request: nothing is fetched by the page and the CSP is unchanged. **What else yt-dlp needs is said** (owner, 20 Nov 2026: Ubuntu's apt
   yt-dlp 2026.03.17 without a JavaScript runtime got "HTTP error 403 Forbidden"): since November 2025 yt-dlp runs
   YouTube's player code with a JavaScript runtime — Deno by default (2.3+), Node 22+ or QuickJS with `--js-runtimes`
   (yt-dlp's EJS wiki). `needsHint(file)` under the download button (Windows: winget DenoLand.Deno; macOS: brew; Linux:
   Deno's installer and why the distribution's yt-dlp will not do; Termux: nodejs + `--js-runtimes node`, pip
   "yt-dlp[default]") and `TROUBLE_403` beside the command (what the two messages mean; `yt-dlp -U`).
2. **Record in this browser**: nothing is requested from YouTube until "Load the player"; then the privacy-enhanced
   `youtube-nocookie.com/embed/ID?enablejsapi=1&start=…` player (owner-approved `frame-src`; `connect-src` stays
   'self'; no YouTube script in our page). It is driven with the IFrame API's postMessage protocol ("listening"
   handshake → onReady/infoDelivery with currentTime/playerState; commands mute, seekTo, playVideo, pauseVideo,
   unMute); embedding errors 101/150/152 are explained. "Record clip": the owner shares THIS tab (preferCurrentTab),
   Region Capture (`CropTarget.fromElement(player)` + `track.cropTo`) crops to the player, the player seeks to the
   start (muted), then records until the player reports the end time; remuxed with mediabunny; Download. If
   something other than this tab is shared, the result says it is NOT cropped.
Tests: link/time parsing known answers, exact yt-dlp command, sound-only, refusals, nothing loaded before "Load the
player"; recording with a routed fake player (Playwright serves youtube-nocookie.com): commands received, 2→5 s ≈ 3 s.
Headless Chromium's display capture is a synthetic monitor, so Region Capture itself cannot run in the tests (the
reported crop state is checked).
**As built after the Nov 2026 bug hunt** (tab 155; links and times in `src/lib/ytclip.ts`, unit `ytclip.test.mjs` 41): a
link to another video unloads the player (it recorded the old video at the new times); a recording keeps its clip and
cannot be started twice; the MP4's sound is AAC (`finishRecording`); minutes and seconds above 59 are refused; times
are rounded before they are written (no "0:60").

### Settings page — BUILT (to-do #39; owner, 27 – 28 Nov 2026)
(`#/settings`, a page of the shell, not a tab: the store `src/settings.ts` (part of the start page, small), the page `src/settingspage.ts`
and `.css` (fetched with the page), the file `src/lib/settingsfile.ts` (fetched with the first file); unit `tests/unit/settings.test.mjs` 32,
e2e `tests/e2e/settings.e2e.mjs` 96.) The owner's words (28 Nov 2026): "the storage for all the settings in the settings page should be in
the browser. Each app should have, if necessary, … a section of that app in the settings page … when I change something in the settings
page, it should be reflected in the browser storage, and then … in that part of the app that requires it. And the other way around … whenever
something is changed in the overall consolidated settings, a new settings file should be immediately downloaded to the local device. So
something like superutils_settings_ mmdd_ hour minute."
- **One store, every view in step:** each section is what one part of the site keeps, under its own `localStorage` key (§1 rule 1), each
  value checked as it is read, stored or imported (a wrong type, a value out of range or a choice the app does not offer falls back to its
  default; unknown fields dropped). A change in an app, on the Settings page or by an import changes the store and every view of it at once;
  another open tab of the site follows (the `storage` event) — an open app too: its voice, its words, its cities — and writes no file.
- **The sections** (the set the owner chose, 28 Nov 2026): **Favorites** (the starred apps; removed there, the star goes off); **The list of
  apps** (folded or not); **Text-to-Speech** (the voice — the site's voices, or one of this device's own, kept by its name — and the speed);
  **Camera Reader** (voice, speed, text size, "read aloud as soon as the page is read"); **PDF / EPUB → Audiobook** (voice, speed, MP3
  quality); **EPUB Reader** (font, text size, line spacing, theme, margins, text edge, one or two pages, the book's own styles — "as the
  device suits" until chosen; since to-do #40 the reading voice and speed of its ▷ — "Not chosen yet" until the first ▷ — and **the remembered books**, each with its place, when it was last read and Forget (the reader open in another tab turns its switch off)); **Spell Checker** (the language; the words added with "Add to dictionary" — kept between visits now — each
  removable there); **World Clock** (its cities, added with its search or a set, moved, taken off — each removable there —, and the 12 /
  24-hour clock; owner, 28 Nov 2026: "when I add new cities, it gets saved in the settings page"); **World Radio** (its favourite stations —
  each taken off with ✕ —, "Keep playing in other apps", the volume; potentials #116, 28 Nov 2026). Each section links to its app. A link to
  the World Clock with a list of its own (`?c=…`) shows that list without storing it until something is changed there.
- **A settings file after every change** ("Save a settings file after every change", on: this device's own switch, not in the file):
  `superutils_settings_YYYYMMDD_HHMM.json` (the year added so the files sort across years — told to the owner), 1.5 s after the last of a
  burst of changes (a slider dragged is one file), by the tab where the change was made: JSON — `{ "app": "SuperUtils", "kind": "settings",
  "format": 1, "saved": "2026-11-28T10:42:07+05:30", "settings": { "favorites": […], "applist": {…}, "tts": {…}, … } }`. Downloaded (Chrome
  asks once to allow several downloads; an iPhone asks each time), or — on a PC whose browser allows it (File System Access: Chrome, Edge) —
  written into a folder chosen once ("Choose a folder for the files"; a second file in the same minute replaces that minute's; after a
  browser restart the browser asks again, "Allow writing to …", and until then each file is downloaded; "Download the files instead").
  **Export settings now**: a file at once (with the switch off too). The files card names the last file and where it went.
- **Import settings…:** a settings file → the sections it holds replace what is kept (the others stay); apps the site does not have,
  sections this version does not know and values it cannot take are named and left out; a file of a newer version, of another program or
  not JSON is refused in words and changes nothing. An import is a change: one settings file after it.
- **A Chromium fault kept away** (found 28 Nov 2026 in Chromium 153 — docs/BUGHUNT.md, "Settings"): a folder's handle read back from
  IndexedDB in a private (Incognito) window closes the whole browser — a real folder and the private file system alike; a normal profile
  is fine. A page cannot ask whether it is in a private window, but its storage quota is a share of the memory there and of the disk
  otherwise: below twice the script heap's limit (`privateWindow()` in `settingsfile.ts`) the folder is kept for the visit only — never
  stored, never read back — and the page says so. The handle is read from IndexedDB once a visit (another open tab's choice reaches it by a
  BroadcastChannel). **Google Chrome 158** (stable, 28 Nov 2026 — the Windows check, run 21, and its Linux job, run 22) gives a private
  window a normal profile's quota (10 GiB): the page cannot tell, treats it as a normal window, and the handle read back does not close
  Chrome 158 on Windows or on Linux — the fault is Chromium 153's (this sandbox's); the guard stays for browsers that still have it.
- **The shell:** a change of Favorites no longer draws the Settings page again (its import message vanished and the page jumped to the top
  when a favorite was removed there) — only the tab row's count.
- **Tests:** unit — every section's checks, a change told as made here or in another tab, the snapshot, an import (replaced, kept, refused,
  named), the file's name; e2e — the header link, every section both ways (a star; the list folded; a voice and a speed in each speech app;
  a page read by the Camera Reader at the size chosen and not read aloud by itself; a book opened in the theme and size chosen; a word added
  in the Spell Checker, kept after a reload, taken out on the page; a set of cities, a city taken off, 24 hours), a burst of changes one
  file, the file's name and contents, the switch off (no file) and Export now, an import and the refusals, two tabs of the site following
  each other with one file a change, the folder in a private window (for the visit) and in a normal profile the suite launches (remembered
  after a reload), axe-core in both themes, the phone. Every other suite's pages have the file after every change off (`page({
  settingsFiles: true })` keeps it on), so that their own downloads are not taken for settings files.

### Linux X11 vs Wayland (owner requirement: auto-detect)
**Every app, not only the capture tabs (owner, 21 Nov 2026 — the standing note at the top):** the detection below is
shared by all tabs on Linux; each uses it where the two display servers differ.
No web API reports the display server and Chrome's UA says `X11; Linux` on both, so `src/linux.ts` detects it:
1. **Passive** (instant): Wayland never tells clients their global window position, so Chrome reports
   `screenX == screenY == 0` there. Non-zero position ⇒ **X11** (or Chrome under XWayland, which behaves as X11).
   Zero ⇒ **Wayland (likely)** — a maximised X11 window at the top-left corner can also be 0,0.
2. **Active** (one click, "Confirm"): open a tiny popup, `moveTo(120, 120)`, read its `screenX`. X11 honours
   the move; Wayland ignores it. Result is kept in memory for the session only.
Implemented in `src/linux.ts` (`linuxBanner()`). Used by Screencast, Screenshot and YouTube Clip: they show "Detected: X11 / Wayland", and on Wayland explain that
the desktop portal (GNOME/KDE) shows its own picker after Chrome's, keep the capture alive for repeated shots
(avoids repeated portal prompts), and show the right minimise shortcut. If capture fails on Wayland they point
to `chrome://flags/#enable-webrtc-pipewire-capturer` and the `xdg-desktop-portal` packages.

---

## 3a. Engine policy (owner rule) and engine inventory

**Rule (owner, latest wording 18 Nov 2026 — STANDING RULE #1):** for every utility, prefer a WebAssembly engine over a
JavaScript library. Order of preference:
1. An existing, tried-and-tested WebAssembly module that is already out there (a famous, good one) — the upstream
   project's **official** wasm build (e.g. SQLite's, Artifex's MuPDF) or a widely used third-party build, at its
   latest stable version. Look for one first. **If it does not cover every feature asked for the utility it is
   still used for what it covers**, and the missing features are added beside it: (a) a supplementary WebAssembly
   module of our own, (b) an existing JS/TS library, (c) our own JS/TS (owner's tweak of 18 Nov 2026). A module
   that breaks a hard requirement of §1 or has no open-source licence is not used.
2. If there is none at all: our own wasm build from open-source code — the upstream C/C++/Rust source (verified by
   checksum/signature) or our own C / Rust on top of it; functionality that exists only as JavaScript/TypeScript is
   made into a WebAssembly module here (a port to Rust / C, or compiling it) when that is possible and fits the tool.
3. A JavaScript/TypeScript library as it is — **only when that is not doable** in this framework or for the features
   needed. **Record why** (table "JavaScript-only components" below).
Simple UI logic (calculators, timers, text tools) is plain TypeScript. Everything is vendored and served
from this site — **nothing is loaded from the internet at runtime**. Never violate a licence: record every
third-party component and its licence in §6. Because of AGPL (MuPDF) and GPL (FFmpeg) the repository must
stay **public** (the source of the deployed site is then available to every user, satisfying both).

| Engine | Language → wasm | Built by | Used by |
|---|---|---|---|
| libsodium 1.0.20 + own MD5/SHA-1/SHA-3/CRC-32 + OpenBSD bcrypt + own CSPRNG helpers (shuffle, sampling, UUID v4/v7 — v7 values always increase: RFC 9562 §6.2 method 2, a random step inside one millisecond, clock steps back of up to 10 s tolerated) + USODIUM1 header | C | **us** (`wasm/crypto`) | rng, picker, teams (draws without repeats, shuffles — what libsodium.js lacks: `docs/WASM-AUDIT.md` 155), uuid, mock data, line shuffle; the USODIUM1 header for sodium and sharelink (beside libsodium.js); its hashes (`u_hash_*`) are no longer called (hash-wasm since Nov 2026) |
| **libsodium.js** — `libsodium-wrappers-sumo` 0.8.4 (libsodium **1.0.22**; the sumo build: the standard one has no Argon2) | C | the libsodium project (official WebAssembly build, embedded in the module) — binding `src/wasm/libsodium.ts`, format `src/lib/usodium.ts`, in `src/workers/crypto.worker.ts` | sodium, sharelink: Argon2id + XChaCha20-Poly1305 secretstream (`docs/WASM-AUDIT.md`, tab 101); password, passphrase, dice, coin: randombytes_uniform (tabs 104, 105, 155) |
| imgproc (adjustments, resize, OpenCV's area resize (`p_resize_area`, equal to cv2's INTER_AREA), lossless orient/crop, filters, matting, warp + homography, doc enhance, the page in a photo (`p_page_quad`) and whether an outline is a page's (`p_quad_steps`: the step across each edge; `p_quad_text`: the letters it leaves outside), an outline fitted to the photo's edges (`p_refine_quad`), strips of the desk along a straightened page painted (`p_clear_border`), which way up the text stands and how its lines slant (`p_text_turns`: the letters; `p_text_lines`: projection profiles), where the text is (`p_ink_window`), a watermark's broad strokes taken out (`p_clear_wash`), the views of a scrolling
screenshot placed against each other (`p_scroll_sig`, `p_scroll_match`: rows that stay put, the shift by the overlap's
difference over its detail, the overlap's pixels), **a mosaic that leaves nothing to match against** (`p_mosaic_rect`: the Screenshot Annotator's Pixelate — the grid at a random place, slivers at the edges joined to their neighbours, each block's colour moved by up to ±20), ruled lines and list marks cleared and the columns counted (`p_clear_marks`); **book pages flattened** (`flatten.c`: `p_book_fit`, `p_book_render`, `p_book_locate` — page-dewarp's method, Levenberg–Marquardt, the gutter, the margins); **where a region of a PDF page may be cut for a Kindle's screen** (`kindle.c`: `p_blank_rows` — rows with no ink outside the letters' bodies, figures and formulas; `p_next_cut` — the lowest paragraph gap past 65 % of the room, else the lowest gap); PaddleOCR's steps around its networks, as RapidOCR takes them in OpenCV's arithmetic (`p_resize_linear` / `p_net_planes`: cv2.resize INTER_LINEAR in its own fixed point; `p_db_boxes`: DBPostProcess, its box score over cv2.fillPoly's exact pixels; `p_crop_quad`: get_rotate_crop_image; `p_ctc`: CTC's greedy reading); **flat colours, masks, black and white and ink lines for Image to SVG and the Clipart Maker** (`flat.c`: `p_clip_flat` — greedy k-means++ in CIE Lab, a mode filter, specks taken in, each colour the mean of its own pixels; `p_clip_mask`, `p_clip_lines` — Winnemöller's DoG inside the subject, not at its edge; `p_bw` — a threshold or Otsu's; `p_u2_planes` / `p_u2_mask` — U²-Net's input and output as rembg makes them); AnimeGAN v2's input and output as its own code makes them (`p_anime_in` / `p_anime_out`, the Cartoonizer's anime looks); the busiest part of a picture for a crop (`p_busy_window`: gradient energy on a 240-px copy, an integral image, a slight pull to the middle — the Wallpapers); **screenshots placed against each other** (`stitch.c`: `p_st_rows` — each row's bands, detail and mean, a soft copy's bands over three rows; `p_st_pair` — votes for the shift, Kadane's best stretch of matching rows, bands that stay put left out, a quarter of a row; `p_st_seam` — where their pixels agree; `p_st_same` — the bars); **the Magnifier's looks for a picture saved** (`p_look`: Rec. 709's grey, the contrast round the middle, inverted, yellow — the arithmetic of the CSS filters it shows); **a picture looked at for signs of editing** (`forensic.c`: `p_jpeg_ghost` / `p_jpeg_grid` — Farid's JPEG ghosts in a picture's pixels, each block's error at every quality and how close it sits to each quality's grid; `p_ela` — error levels as a picture; `p_copy_move` — Fridrich's search for copied areas; `p_cell_diff` — a preview against the picture; `p_block_clip` — the blocks a decoder clipped); **a flat surface measured from a reference lying on it** (`measure.c`: `p_plane_map` — one homography from the reference's corners to its rectangle, Hartley-normalised, in double precision; `p_rect_shape` — which way round it lies, from its corners and the lens (Zhang and He); `p_measure` — a length, a rectangle's sides or an area with its 95 % range, the corners, the points and the reference's size jittered; `p_plane_warp` — the surface drawn straight; `p_seed_quad` — the reference from one tap inside it; `p_snap_quad` / `p_snap_quad_in` — its corners snapped to its own edges, with the fit's scatter); **shots of one print joined without their glare, several prints found in one picture** (`album.c`: `p_align_h` — Lucas–Kanade on a pyramid, a homography with a gain and an offset, Tukey's weights, glare left out; `p_fuse` — each spot from the shots where it does not shine; `p_warp_h`, `p_album_map`; `p_find_prints` — CIE Lab against the background with hysteresis, holes filled, each print's sides fitted from the directions of its outline on the hull; `p_auto_levels`; `p_ncc`); **a formula's picture for PDF → EPUB** (`fpic.c`: `p_fpic_label` — the dark pixels' 8-connected components of its drawing and their boxes; `p_fpic_out` — the picture of the ones kept with their 2-px soft edge, the rest white); **a page of handwriting measured** (`hand.c`: `p_hand_measure` — the ink against the paper's own level, a notebook's rules taken out; the lines by the rows' autocorrelation; each line's baseline (Tukey's weights), letter height, ascenders and tails; the slant (Vinciarelli and Luettin's shear); the gaps between words and letters in the slant's frame, the joins; the loops; the strokes' width and darkness across them; the margins and the spacing); **how sharp a frame, or a face in it, is** (`video.c`: `p_sharpness` — the variance of the Laplacian of the luma over a box, Pech-Pacheco 2000); **a face covered** (`video.c`: `p_face_cover` — an oval blurred, pixelated with a grid of its own or filled, with a soft edge); **the slides of a lecture video** (`video.c`: `p_slide_sig` — a frame's cells of 8 px, each its mean brightness and the detail inside it; `p_slide_cmp`, `p_slide_pairs`, `p_slide_dist` — the cells changed between two frames, frame after frame, or against one look, gained or lost on a plain ground; `p_slide_rank` — each cell's median or largest over frames; `p_slide_moving` — what changes on its own all through, a speaker's box; `p_slide_area` — the slides' rectangle without black bars or a speaker's band; `p_trim_dark` — what is left of a bar inside a cell, at full size); **a photo's fingerprint and its copies** (`pdq.c`: `p_pdq` — Meta's PDQ ported from its C++, bit for bit, the eight turns and mirrors at once; `p_pdq_near` — each picture's nearest by Hamming distance over the turns; `dup.c`: `p_dup_grey`; `p_dup_check` — two pictures compared at 320 × 320, their tones matched, over scales and shifts, block by block, something put on one (`dup_added`); `p_dup_fine` — two found the same looked at again at their own resolution)) | C (own code) | **us** (`wasm/imgproc`) | image tools, scanner, passport, cartoon, ocr and photodict (pages found, set upright and level, rules and list marks cleared — to-do #18; the second reader's pixel work), bookflat, wallpapers, nasa, stitch, annotate (the mosaic), finder (a picture made ready: turned light, cleaned up, a screenshot told from a photo), realcheck (a PNG's ghosts, error levels, copied areas, the preview compared), magnifier (the looks of a picture saved), measure (the reference found, snapped and measured from), album (the shots lined up and joined, the prints found and drawn straight), epub (each formula's picture), handwriting (a page measured), socialsizer (the busiest part of a photo for each crop), bestshot (each frame's and each face's sharpness), faceblur (every face's cover), lecture (the slides found and cut to their area), dupphotos (each photo's PDQ fingerprint, its nearest, each pair compared) |
| jpegcoef: **libjpeg-turbo 3.1.3**'s decoder as far as the stored DCT coefficients (`jpeg_read_coefficients`: baseline, progressive, arithmetic-coded; no pixel decoded) + our C (`glue.c`): the quantization tables and sampling, each block's error at every quality from the stored coefficients (exact, where decoded pixels are rounded and clipped), how close they sit to each quality's grid, and the reading of both (`jc_analyse`: an earlier save, its quality, the areas not saved like the rest) | C | **us** (`wasm/jpegcoef`, 125 KB; no WebAssembly build gives a JPEG's coefficients — jSquash's MozJPEG and every browser decoder give pixels: `docs/WASM-AUDIT.md`, tab 211) | realcheck |
| metacore (EXIF → JSON, lossless metadata strip JPEG/PNG/WebP, JPEG DPI, image sniffing) | C (own code) | **us** (`wasm/metacore`) | exif, image loading, passport/formphoto DPI |
| BusyBox 1.38.0 (130 applets) + compat shims | C | **us** (`wasm/busybox`) | terminal, bc console |
| jq 1.8.2 (+ oniguruma) | C | **us** (`wasm/jq`) | jq |
| CPython 3.14.8 (+ zlib 1.3.2; **SQLite 3.54.1, bzip2 1.0.8 and liblzma 5.8.4** — the C libraries of sqlite3, bz2 and lzma, linked in (28 Nov 2026); stdlib as .pyc in python314.zip with tzdata 2026.6; **the regex module 2026.11.19** — mrab-regex's C extension built in as `_regex`) **+ our changes** (§5.1m: recursion guard for a browser's two stacks, lru_cache in Python, pbkdf2_hmac fallback, socket stand-in + asyncio loop without sockets, local time from the host, regex-wasm.patch) | C | **us** (`wasm/python`, python.wasm 9.6 MB + python314.zip 5.76 MB, loaded on the first Run; run by our WASI host `src/lib/terminal/wasi.ts` in `src/workers/python.worker.ts`) | python; regex (the Python re and regex-module flavours, `src/lib/regex/python.ts`) |
| Graphviz **16.1.0** (cgraph, gvc, dot/neato/fdp/sfdp/circo/twopi/osage/patchwork, core renderers; the official release archive) + Expat 2.9.0 **+ our changes** (§5.1l: `storeline.patch` — an upstream crash on labels that start with an empty line; `triangulation.patch` + `st_delaunay.h` — prism overlap removal on our C port of Delaunator instead of GTS; glibc's `qsort` and `rand`; assertions kept; text measured by the host through a "textlayout" plugin) | C / C++ | **us** (`wasm/graphviz`, 1.65 MB / 0.56 MB gz, a fresh instance per drawing in `src/workers/graphviz.worker.ts`; the existing builds — Viz.js, hpcc — trap on valid graphs: `docs/WASM-AUDIT.md`, tab 55) | graphviz |
| audio: **LAME 4.0** libmp3lame (MP3 encoder) + own C (WAV writer — 16-bit by the browser's own rule, waveform peaks, levels, gain/fades, scale, mix, Kaiser windowed-sinc resampler) + `studio.c`: **DeepFilterNet 3's signal processing** (a C port of libDF's STFT, ERB features, norms, mask and deep filter — held to libDF) and **the studio finish** (rumble filter, expander, EQ, compressor, de-esser, BS.1770-4 loudness, 4× oversampled true-peak limiter — held to FFmpeg's ebur128); **MP3 as a stream** (`a_mp3s_*`: fed a piece at a time, ID3v2.3 tags and a cover through LAME's own id3tag code, the LAME / Xing frame written after the tag — the Audiobook) | C | **us** (`wasm/audio`) | audio (and tts, noise — Studio voice —, pitch, slideshow, audiobook) |
| Signalsmith Stretch 1.3.2 (tempo and pitch, polyphonic) | C++ | Signalsmith Audio (official `signalsmith-stretch`, WebAssembly in an AudioWorklet) — rendered offline by `src/lib/stretch.ts` | pitch (replaced our WSOLA in Nov 2026: `docs/WASM-AUDIT.md`, tab 145) |
| espeak: **eSpeak NG 1.52.0** (+ English phoneme tables and dictionary compiled from the same release, linked in, served to its fopen/stat from memory) + glue (IPA for Kokoro, piper-phonemize-style sentences) | C | **us** (`wasm/espeak`) | tts, audiobook, camreader |
| geo: Charles Karney's **geodesic.c 2.2** (GeographicLib's geodesic routines in C, MIT; the two files unmodified from the PROJ 9.9.0 release) + glue (inverse problem on WGS-84, half-way point, the haversine great circle for comparison); **Google's Open Location Code in C 1.0.0** (Plus Codes, Apache-2.0, vendored in `wasm/geo/olc` — its `floorl` replaced at build time by our exact floor, `olc_exact.h`) and **India Post's DIGIPIN** ported to C (`codes.c`, Apache-2.0) | C | **us** (`wasm/geo`, 53 KB; no tried-and-tested WebAssembly geodesic module exists — `docs/WASM-AUDIT.md`, tab 82 —, nor one of DIGIPIN or Plus Codes — tab 231) | coords, digipin |
| gifski (Kornel Lesiński's GIF encoder — pngquant's author: a palette of its own for each frame, carried across frames, temporal dithering) | Rust | jamsinclair (`gifski-wasm` 2.2.0, its single-thread build — GitHub Pages gives a page no shared memory) — in `src/workers/gif.worker.ts`; measured against FFmpeg's palette filters: `docs/WASM-AUDIT.md`, tab 223 | gif |
| subsync: **Earshot 2.0** (pykeio's voice detector — a 19-KB network in pure Rust, with WebAssembly SIMD), **chardetng 1.0 / encoding_rs** (a subtitle file's legacy encoding), **realfft / rustfft** (the cross-correlation) + ours: the five subtitle formats read and their times written back in place, **ffsubsync 0.5.1's alignment ported** (its FFT over frame-rate ratios, its split for cuts — held to ffsubsync's own aligners), a streaming resampler (audio.wasm's kernel) | Rust | **us** (`wasm/subsync`, 0.63 MB — §5.1x; ffsubsync is Python, and RNNoise — on the site — heard less speech and more music, 11 – 14 × slower: `docs/WASM-AUDIT.md`, tab 222) | subsync |
| textcore: tool-search ranking, rare-word ranking (tokeniser, lemmatiser, wordfreq hash table), XY-cut reading order (columns numbered only where they are real: `minh`), **the Screenshot Finder's index** (`find.c`: pictures' words, a query's words the same, a prefix or inside, read apart or together, the OCR's slips, one slip of the keyboard, the words that matched), **the tables of a page** (`table.c`, `t_tables`: ruled grids and columns that line up — Tabula's and Camelot's two ways; MuPDF's own `table-hunt` loses columns: docs/WASM-AUDIT.md 191) | C (own code) | **us** (`wasm/textcore`) | search box, emoji (search), photodict, epub, clipper (the order of a story's parts), kindlepdf (a page's regions), pdf-tables, worldclock (the city search), finder (the search of the pictures' words) |
| textkit: **unicode-segmentation 1.13.3** (the Rust ecosystem's UAX #29 implementation, Unicode 17.0, MIT / Apache-2.0: extended grapheme clusters, sentence boundaries) + our counting rules: words as a word limit counts them, abbreviations and initials, lines and paragraphs, keywords (Snowball's stop words); **the Case Converter's thirteen conversions** (`case.rs`: Title Case is a port of the Python package `titlecase` 2.4.1 — Gruber's rules, MIT; the code cases cut words as npm's `change-case` does; case mapping by Rust's standard library) | Rust | **us** (`wasm/textkit`, crates.io via `Cargo.lock`, two modules by Cargo features: **textkit.wasm** 217 KB — fetched with the Word Counter's first text, with the Case Converter, and with the first Fancy Text that has an emoji or another script — and **textkit-diff.wasm** 0.71 MB = the **`similar` crate 3.2.1** (Apache-2.0: Myers in linear space with a time limit, line / word / grapheme diffs, inline changes, unified diffs) + our glue and our pairing of a change's lines side by side (`pair_lines`: likeness by a bounded Myers search, the best order-keeping pairing by dynamic programming — to-do #35), fetched by the Text Diff only; and **textkit-lorem.wasm** 0.13 MB = the **`lipsum` crate 0.9.1** (MIT: a Markov chain over the classic passage and Cicero's *De finibus*, with rand 0.8 / rand_chacha 0.3) + our glue (cleaned texts learned as circles, exact counts), fetched by the Lorem Ipsum tab; and **textkit-tokens.wasm** 0.20 MB = the same `similar` crate's **patience algorithm** on two documents' tokens + ours (`tokens.rs`: runs that are only added or removed slid to where they read best, short equal runs taken into the changes round them, moves), fetched by PDF Compare's first Compare; the existing module — ICU4X's official build — is one file of 20 MB: `docs/WASM-AUDIT.md`, tab 90) | wordcount, case, lines ("By length"), fancy (characters); diff (textkit-diff); lorem (textkit-lorem); pdf-compare (textkit-tokens) |
| Hunspell 1.7.6 (the spell checker of LibreOffice, Firefox and Chrome) **+ ours**: its time limits ten times as long (a WebAssembly build — and a phone — is slower than the desktop), its file streams read through C's stdio from memory (`stdio_stream.hxx`), and our order of the suggestions (`rank.hxx`: wordfreq's frequencies, a weighted edit distance, the dictionary's table of misspellings) | C++ | **us** (`wasm/hunspell`, 0.66 MB; the existing builds — hunspell-asm 4.0.2, hunspell-wasm 0.3.0 — give other suggestions than Hunspell 1.7.6 or cut them short: `docs/WASM-AUDIT.md`, tab 198) | spell |
| VTracer 0.6.5 (visioncortex's colour tracer; visioncortex 0.8.10) | Rust | **us** (`wasm/vtracer`, plain exports on wasm32-wasip1, 0.17 MB; the existing npm build, `vectortracer`, is its demo's glue tied to a canvas and a DOM — `docs/WASM-AUDIT.md`, tab 199) — the same SVG as the native tool, byte for byte (built on musl's maths library, as wasi-libc's) | tosvg (colour), clipart (every shape, the outline, the ink lines) |
| Potrace 1.16 (Peter Selinger's black-and-white tracer) | C | esm-potrace-wasm 0.5.1 (Emscripten, the engine of SVGcode; GPL-2.0) — in `src/workers/vector.worker.ts`, fetched with the first black-and-white tracing | tosvg (black and white) |
| sheet: calamine 0.38 (read .xlsx .xlsm .xlsb .xls .ods) + rust_xlsxwriter 0.102 (write .xlsx; `dates`: ISO dates as dates, and a date in the form it was printed in — `{ date, format, shown }`) + csv 1 + serde_json | Rust | **us** (`wasm/sheet`, crates.io sources verified by `Cargo.lock`, target wasm32-wasip1) | sheet, pdf-tables, labels (a spreadsheet's rows, through `readSpreadsheet`) |
| article: **dom_smoothie 0.20.0** (Mozilla Readability's algorithm in Rust, MIT; on dom_query 0.30 / html5ever) + ours: the article written as XHTML for an EPUB (`xhtml.rs`), Chrome's MHTML read (`mhtml.rs`: MIME headers, multiparts, base64, quoted-printable, encoded words) and Safari's web archive (`webarchive.rs`: Apple's binary property list) | Rust | **us** (`wasm/article`, crates.io via `Cargo.lock`, opt-level s, 1.1 MB; the author's npm build — dom-smoothie-js 0.16.0 — is a Node.js build four releases behind, with faults later releases fixed: `docs/WASM-AUDIT.md`, tab 183) | articles |
| svgo: **OXVG 0.0.9** (Rust port of SVGO's plugins; lightningcss for `<style>`) + our glue: DOCTYPE / entities allowed, nesting limit 256, **our own safe preset** (OXVG's `Jobs::safe()` is not safe), `sv_diff` (do two rasters look alike? — the tab renders every result next to its original and falls back to the safe result when the full optimisation changed the picture) | Rust | **us** (`wasm/svgo`, crates.io via `Cargo.lock`, opt-level z, 4.9 MB / 1.3 MB gz, loaded with the first SVG; unit `tests/unit/svgo.test.mjs`, hazard drawings `tests/fixtures/svg/hazards.json`) | svgo |
| keys — the **supplement** to hash-wasm for the key tabs (owner's tweak of 18 Nov 2026: what the existing module does not cover): lenient Base32 secrets, HOTP counters and truncation; checked parameters, random salts, PHC strings for scrypt / PBKDF2 and the reader of pasted hashes; RustCrypto **argon2** for Argon2 version 1.0 hashes (v=16 or no version, keyid / data), which hash-wasm does not read; RustCrypto **ssh-key** (OpenSSH Ed25519 generation), **aes + ctr + bcrypt-pbkdf** and our own OpenSSH wire reader (inspect Ed25519 / RSA / ECDSA / DSA keys, encrypted private keys, authorized_keys / known_hosts lines); API keys | Rust | **us** (`wasm/keys`, 0.31 MB; no existing WebAssembly module makes or reads OpenSSH key files) | totp, pwhash (with hash-wasm); sshkey, apikey |
| zxcvbn 3.1.1 (Rust port of Dropbox's estimator + its word lists) **+ our four fixes** (`wasm/zxcvbn/zxcvbn-fixes.patch`, applied by build.sh to the SHA-256-checked crate: ALL-CAPS words with a digit, repeats taken for sequences, single-character l33t words, keyboard-walk degree divided in integers) | Rust | **us** (`wasm/zxcvbn`, 2.2 MB, loaded with the first password; guesses + scores equal the Python reference for 304 passwords — `tests/unit/zxcvbn.test.mjs`) | pwstrength |
| formats: **serde_yaml_ng** (unsafe-libyaml = libyaml translated to Rust), **toml**, **jsonschema** 0.61 (no network/file resolvers) + own schema inference | Rust | **us** (`wasm/formats`, two modules: formats-yaml 0.42 MB, formats-schema 2.7 MB) | yaml, jsonschema |
| devcore: ipnet (CIDR), croner + chrono (cron; zone offsets from the browser's Intl via an `env.tz_offset` import, so no tz database), **own port of npm's semver** (`semver_npm.rs`: the package's range / comparator / inc logic with its own regular expressions on regex-lite — the nodejs-semver crate gave different answers), **own Unicode-aware glob matcher** (`globm`; globset matches bytes), **own unified-diff reader / applier** (`patchm`: offsets, white space, fuzz, like GNU patch; diffy refused most real patches), data-encoding + bs58 + own Ascii85/Z85 (long inputs go through data-encoding in pieces: it refuses 8 MiB and more on a 32-bit target), **own protobuf, MessagePack and CBOR readers** (`bin.rs`; rmpv and ciborium could not show CBOR `undefined` / simple values / long bignums or MessagePack's unused 0xc1, and reported errors as Rust debug text), x509-parser + sha1/sha2 (+ own PEM / PKCS #7 reader), **own SQL formatter** (`sqlfmt.rs`: a tokenizer for standard SQL, PostgreSQL, MySQL, SQLite, SQL Server and Oracle; changes white space and the case of keywords only and checks its result against the input — the sqlformat crate changed the meaning of SQL), own hex dump + search, **own lossless JSON reader / formatter** (`jsonfmt.rs`: changes white space only — member order, duplicate keys and number spelling kept; worded errors with line / column; JSON.parse → JSON.stringify reordered keys, dropped duplicates and rounded big numbers), **own JSON diff** (`jsondiff.rs`, RFC 6902 on that reader: lists aligned by equal elements (LCS) and records by `id`, numbers by value and never rounded), **own XML formatter** (`xmlfmt.rs`: re-indents elements that hold only elements, everything else byte-for-byte — declaration, DOCTYPE, entities, CDATA, text; the DOM round trip lost or rewrote all of these), **own JSON → types generator** (`j2t.rs`: TypeScript / Go / Rust serde / Java records / Python dataclasses; the e2e suite compiles its output with tsc, go, rustc, javac and python; crates unicode-ident (MIT / Apache-2.0 + Unicode-3.0) for Python identifiers and unicode-general-category (Apache-2.0) for what Go's struct tags accept) | Rust | **us** (`wasm/devcore`, crates.io via `Cargo.lock`, wasm32-wasip1; one `dc_call(op, input)` entry; **one module per tab** via Cargo features → `devcore-<feature>.wasm`, 67–650 KB) | cidr, x509, cron, semver, glob, patch, sqlfmt, hexview, baseenc, bindecode, base64 (devcore-enc), json + jwt (devcore-json), jsondiff, xml, json2types (devcore-j2t); numcheck (devcore-ids: **our Number Detective** — Verhoeff, Luhn and mod 36 / 97 / 11 checks, India Post's PIN directory, RBI's IFSC list, libphonenumber's Indian patterns on regex-lite, the ISBN ranges walked as stdnum's numdb walks them; no WebAssembly module checks Indian IDs: `docs/WASM-AUDIT.md`, tab 186); pdf-redact and idcopy (devcore-ids `ids:scan`: the numbers in a page's text); visitcard (devcore-ids `ids:tel`: a phone number as a card prints it → its calling code and country, E.164, and for an Indian number libphonenumber's kind, forms and place); scamcheck and cleanlink (**devcore-links**, 1.9 MB — **our link checker**: the url and idna crates (WHATWG URL, UTS #46), the **psl** crate's Public Suffix List (the site an address belongs to), **unicode-security** (UTS #39: confusable skeletons, mixed scripts, the identifier profile), linkify, regex-lite; **ClearURLs' cleaning ported to Rust on its own rules file** (LGPL-3.0, pinned), Amazon's and Flipkart's product addresses, brands' own addresses, shorteners, services anyone can make a site on, the wording scams use — `wasm/devcore/src/links.rs`, `links_data.rs`; held to ClearURLs run in Node, publicsuffixlist, Unicode's confusables.txt and ICU's SpoofChecker: `docs/WASM-AUDIT.md`, tabs 212, 213); idqr (devcore-x509: certificates and their keys — those the reader adds and those in a PDF's signature, each with its SubjectPublicKeyInfo; devcore-ids: an XML QR's Aadhaar number, an e-invoice's GSTINs); spacemap (**devcore-folders**, 0.19 MB — **our folder engine**: a folder's tree as columns, each folder's totals, contents, biggest / oldest / newest files, kinds and extensions, same-size groups and duplicate groups by hash, and **d3-hierarchy 3.1.3's squarified treemap ported operation for operation** — its boxes d3's to the last bit; no WebAssembly treemap exists: `docs/WASM-AUDIT.md`, tab 233); backup (**devcore-backup**, 0.35 MB — **our backup checker**: two folders' trees matched folder by folder and file by file — exact names, then names written otherwise (another case, another Unicode form: the **unicode-normalization** crate's NFC) —, each pair's status (the same, another size, another date only, off by a drive's clock — the offset most pairs of one size share, in whole quarter hours), what is missing or extra (a folder the other lacks as one row), the names Windows or Linux cannot hold, the files that may have moved, the contents' verdicts and moves by their hashes, every list in the folder's order; no WebAssembly folder comparison exists: `docs/WASM-AUDIT.md`, tab 234) |
| cmark-gfm 0.29.0.gfm.13 (GitHub Flavored Markdown) | C | **us** (`wasm/markdown`, source from the PyPI `cmarkgfm` sdist, SHA-256 pinned) | markdown |
| libyaml 0.2.5 + toml++ 3 | C / C++ | **us** (`wasm/formats`) | yaml |
| MuPDF 1.28 | C | Artifex (official `mupdf` npm) | all PDF tools, PDF → EPUB, PDF for Kindle (the pieces: the page grafted, redacted, drawn as a form), Watermark (PDFs: to-do #17), Book Page Flattener and Newspaper Clipper (their PDFs), EPUB Reader (EPUB, MOBI, FictionBook, comics, text laid out at any size with HarfBuzz and drawn — in the reader's worker, `src/workers/ebook.worker.ts`), Audiobook (a book's text: laid out on pages 100,000 px tall, its contents resolved to page and height — in `src/workers/bookread.worker.ts`; a PDF through the PDF → EPUB engine), PDF Redact (its redaction in two passes — the text by a band through each line, then pictures' pixels, drawings and a black box; comments and form fields baked first; the saved file read again), Safe ID Copy (an e-Aadhaar's pages drawn and their text read; the copy's PDF of pictures), Make PDF Searchable (each page's invisible text layer, `stampPage`; the password kept), PDF Compare (each page's characters with their boxes, the pages drawn, the changes written as comments), PDF Tables (each page's words and ruled lines, the pages drawn), Lecture Video → Slides (a page a slide, its text an invisible layer — `stampPage` —, a bookmark a slide), PDF / EPUB Creator (the document laid out from an in-memory EPUB, its links and bookmarks made again; an embedded PDF's pages grafted, or drawn as pictures), Printable Paper, Label & Sticker Sheets and the Family Emergency Card (pages of vectors written as content streams — `src/lib/vecpage.ts`), PDF Library Search (the text of every page with each character's box — PDFs, e-books laid out on pages, Word, Excel and PowerPoint files —, the pages drawn with the words marked; in its worker) |
| ExifTool 13.42 on zeroperl (Perl 5 compiled to WebAssembly with ExifTool's library inside) | Perl / C | Phil Harvey (ExifTool), uswriting / 6over3 (`@uswriting/exiftool` 1.0.9, `@6over3/zeroperl-ts` 1.0.10) — run in `src/workers/exiftool.worker.ts` | exif (replaced metacore's reader and stripper in Nov 2026: `docs/WASM-AUDIT.md`, tab 120); regex (the Perl flavour, the same module: `src/lib/regex/perl.ts`); realcheck (the tags it reads, and the previews inside the file: `readPreviews`); photoorg (its library driven by our Perl scripts in one interpreter a worker — a batch of photos' dates read in one run, a file's dates written and read back in another: `src/lib/photoorg-perl.ts`) |
| hash-wasm 4.13.0 (hand-tuned C → wasm, one small binary per algorithm, embedded in the package; streaming; HMAC over any of its hashes; Argon2, bcrypt, scrypt, PBKDF2) | C | Dani Biró (`hash-wasm` npm, ~10 M downloads a month) — wrappers `src/lib/hmac.ts`, `src/lib/totp.ts`, `src/lib/pwhash.ts`, `src/lib/hashes.ts` (in `src/workers/hash.worker.ts`); only the algorithms a tab uses are bundled into its chunk, loaded with the tab's first result | hash (23 algorithms), hmac (all of it), totp (the HMAC), pwhash (Argon2id / i / d, bcrypt, scrypt, PBKDF2) — replaced RustCrypto builds and crypto.wasm's hashes of ours in Nov 2026 (`docs/WASM-AUDIT.md`); ebook (a remembered book's fingerprint, XXH128 — to-do #40) |
| ONNX Runtime Web 1.31 (CPU/WebAssembly, SIMD) | C++ | Microsoft (official `onnxruntime-web` wasm build) | tts, audiobook and camreader (Kokoro, Piper — `src/lib/speech.ts`, one session a worker; the Audiobook runs one to four workers at once); scanner and idcopy (DocCornerNet LEAN, scanic-ml 0.2.0: the page's — a card's — corners — `docs/WASM-AUDIT.md`, tab 121); ocr, photodict and clipper (the same network, asked where the Kindle finder's outline is not a page's — to-do #18; and **PaddleOCR's PP-OCRv6 detector and recogniser, the second reader for soft photos** — owner, 26 Nov 2026: `src/lib/paddle.ts` in `src/workers/paddle.worker.ts`); noise (**DeepFilterNet 3**, the Studio voice — to-do #20: `src/workers/noise.worker.ts`); clipart (**U²-Net small**, rembg's u2netp: the subject cut out — `src/workers/vector.worker.ts`); cartoon (**AnimeGAN v2**'s Hayao, Shinkai and Paprika and the face portrait v2: the anime looks — `src/workers/anime.worker.ts`) |
| SQLite 3.54 | C | SQLite project (official `@sqlite.org/sqlite-wasm`), run in `src/workers/sqlite.worker.ts` (terminated on leave) | sqlite; library (FTS5: the library's full-text index, its ranking, snippets and marked words — in `src/workers/library.worker.ts`) |
| Perspective 5.10 (the pivot engine: group by, split by, aggregates, filters, date expressions) | C++ (engine), Rust (client) | FINOS (official `@perspective-dev/server` and `/client`, Apache-2.0) — the engine in the package's worker script, its two WebAssembly files fetched by `src/lib/pivotengine.ts` and handed over once a page | slicedice (its median is not used: docs/WASM-AUDIT.md 202) |
| PCRE2 (pcre2-wasm 10.49.3: PCRE2 compiled by Emscripten, the WebAssembly inside the package) | C | gudoshnikovn (`pcre2-wasm`, MIT; PCRE2 BSD-3 with the PCRE2 exception) — in `src/workers/regex.worker.ts` | regex (the PCRE2 flavour: `docs/WASM-AUDIT.md`, tab 178) |
| Oniguruma (vscode-oniguruma 2.0.1) | C | Microsoft (`vscode-oniguruma`, MIT; Oniguruma BSD-2) — the build VS Code and Shiki run | regex (the Ruby flavour, with Ruby's rules beside it in `src/lib/regex/ruby.ts`) |
| Go's regexp (Go 1.24.7's standard library, GOOS=wasip1) | Go | **us** (`wasm/regexgo`, 2.6 MB — §5.1p; `re2-wasm` rejected: `docs/WASM-AUDIT.md`, tab 178) | regex (the Go flavour) |
| GNU regex (gnulib's regcomp / regexec, from GNU grep 3.12's source; glibc's are the same code) | C | **us** (`wasm/posixre`, 112 KB — §5.1q) | regex (the POSIX ERE flavour) |
| OpenJDK 21's java.util.regex + java.lang.Character with its Unicode data (the JDK's own source, packages renamed `ojdk.*`) on TeaVM 0.16.0's class library | Java → WebAssembly GC | **us** (`wasm/javaregex`, 0.86 MB — §5.1r; TeaVM's own java.util.regex is Apache Harmony's: other messages, other answers) | regex (the Java flavour) |
| .NET 10.0.15's runtime for browser-wasm (`dotnet.native.wasm`, Mono's interpreter, CoreLib) + System.Text.RegularExpressions, trimmed | C / C# | Microsoft (the official runtime pack `Microsoft.NETCore.App.Runtime.Mono.browser-wasm` from NuGet, published by `dotnet publish`; `wasm/dotnetregex`, §5.1s) | regex (the .NET flavour) |
| Biome 2.6.8 (formatter for JS / JSX / TS / TSX, CSS, SCSS, YAML, GraphQL; 70 MB) | Rust | Biome project (official `@biomejs/wasm-web`), run in `src/workers/codefmt.worker.ts` (terminated on leave) | prettier (Code Formatter) |
| dprint plugins: `@dprint/json` 0.26 and `dprint-plugin-markup` 0.28 (markup_fmt) — the JSON and HTML / Vue engines of `deno fmt` — behind the host `@dprint/formatter` 0.6 (JavaScript, 40 KB) | Rust | dprint project / g-plane (the plugins are published as WebAssembly: that is how dprint runs them) | prettier (Code Formatter) |
| FFmpeg | C | ffmpeg.wasm project | ffmpeg |
| MozJPEG, libwebp, OxiPNG, Squoosh's resize (Lanczos-3 in linear light) | C / Rust | jSquash (Squoosh codecs; `@jsquash/resize` since Nov 2026) | image encoders; resizing in the Image Editor and Batch Images (`docs/WASM-AUDIT.md`, tabs 109, 110); the Wallpapers' and the NASA Image Explorer's wallpaper (Lanczos to the screen's pixels, MozJPEG); the Social Media Sizer's pictures (each size's exact pixels) |
| libheif + libde265 | C++ | libheif-js | heic |
| Little CMS 2.16 | C | lcms-wasm (Matt DesLauriers; npm 1.0.5) — in the codec worker, fetched for a HEIC with a non-sRGB ICC profile | heic and every tab that opens HEIC: Display P3 → sRGB (`docs/WASM-AUDIT.md`, tab 111) |
| Tesseract 5 | C++ | tesseract.js-core | ocr, photodict, clipper (laid out as a page: its blocks), pdf-redact (a scanned page's numbers), idcopy (a card's numbers, through the reading path), pdf-ocr (each scanned page, through the reading path — never straightened), pdf-compare (a scanned page's words, the same way), pdf-tables (a scanned page's words, the same way), wifiqr (a router's label, through the reading path with the camera helpers' options — `SNAP_READ`), visitcard (a business card, the same way), deadlines (a paper's dates, the same way), billsplit (a restaurant bill, the same way), camreader (a page to read aloud, through the reading path with the OCR tab's options), finder (every picture in the sparse-text mode — `sparseReader`, a pool of up to three workers; screenshots with Sauvola's thresholds), realcheck (a picture's text, read as the Finder reads it), lecture (each slide's text, through the reading path as one block and as a page — the better kept) |
| zxing-cpp | C++ | zxing-wasm | qr, barcode, scan, pdf-redact (QR codes and barcodes on the pages), idcopy (a QR that holds the number) — `src/lib/codesread.ts`; wifiqr (a QR code on a router's label read; the Wi-Fi code drawn — `src/lib/qrdraw.ts`); visitcard (a vCard or MECARD on a card read; the contact's code drawn); billsplit (each share's UPI code drawn); scamcheck (the codes in a picture, the camera's or a pasted one); labels (every label's QR code or barcode — zint's SVG read back as its rectangles, `codeFromSvg`, and written into the PDF as vectors); emergency (each person's QR code of their details, in UTF-8 — ECI 26); idqr (an Aadhaar card's or a GST e-invoice's QR — from a picture, the camera or a PDF's page) |
| 7-Zip 24.09 (`7zz`, the command line, Emscripten build with WORKERFS) | C++ | use-strict (`7z-wasm` npm 1.2.0) — run in `src/workers/sevenzip.worker.ts`, a fresh instance per archive | zip (zip and 7z with AES-256; `docs/WASM-AUDIT.md`, tab 107), unzip (reads every archive; tab 108), watermark (a Word document taken apart and zipped again: to-do #17), ebook (a CBR or CB7 comic unpacked into a zip for MuPDF) |
| MediaPipe Tasks (TFLite) | C++ | Google (official) | passport, bgremove, redact; formphoto, wallpapers, nasa and socialsizer (BlazeFace, through the Blur & Redact tab's `detectFaces`); bestshot (the Face Landmarker's blendshapes: eyes shut, smiles); faceblur (BlazeFace on every frame looked at, its tiles and windows) |
| RNNoise 0.2 (Xiph, BSD-3; the 0.2 model, 8-bit weights — the release as its configure builds it) | C | Jitsi (`@jitsi/rnnoise-wasm` 0.2.1, Emscripten; the "sync" file) — frames, lag and voice probability in `src/wasm/rnnoise.ts`, resampling / scaling / mixing in audio.wasm (`src/workers/noise.worker.ts`) | noise (replaced our own build in Nov 2026: `docs/WASM-AUDIT.md`, tab 144) |
| Browser-native C++ (WebCodecs, WebCrypto, Web Speech, MediaRecorder, DecompressionStream, Intl's calendars) | — | the browser | video (H.264/AV1 encode + decode, hardware-accelerated), audio recorder, tts, screencast, pbkdf2; idqr (WebCrypto: UIDAI's and the e-invoice portals' RSA signatures, the SHA-256 of a mobile number or e-mail address; DecompressionStream: the Secure QR's gzip); calendars (Intl.DateTimeFormat — ICU's calendars —, with the official Chinese, Korean and Umm al-Qura tables beside it where ICU is wrong: `docs/WASM-AUDIT.md`, tab 232) |

JavaScript-only components (no C/C++ equivalent exists for the job):
| Library | Why JS | Used by |
|---|---|---|
| own `src/lib/curl.ts` (shell word splitting for bash and cmd.exe, curl option table, code generators) | no tried-and-tested WebAssembly build of a curl command-line parser exists (curl's own parser is tied to libcurl and its tool's globals); it is string parsing of one short line and code templating. A Rust port into devcore is part of the JS/TS → WebAssembly sweep (`docs/potentials.md` #74) | curl |
| OpenPGP.js 6 (LGPL-3.0) — both standards of the tab (GnuPG-compatible and RFC 9580) | the audited browser OpenPGP implementation (Proton Mail); no WebAssembly OpenPGP module exists, and the Rust one that could be built (rPGP) is low-level — which key to use and whether it is valid is left to the caller, and its semantics layer (rpgpie) is marked experimental by its authors: swapping it in would lower the tab's security (`docs/WASM-AUDIT.md`, tab 100; to look at again) | pgp |
| Mermaid 12 (MIT) | Mermaid exists only as JavaScript; `securityLevel: 'strict'` (labels sanitised), bundled by Vite | mermaid |
| draw.io 32.7.7 (Apache-2.0; its mxGraph inside; fetched at build time by `scripts/fetch-drawio.mjs`, not bundled) | no compiled diagram editor exists, and the owner allowed JavaScript for this tab (21 Nov 2026: "Even if it's JavaScript for this particular one, it's okay. Don't change the rule"); the real editor is hosted, not a clone (`docs/WASM-AUDIT.md`, tab 203) | diagram |
| Apache ECharts 6.1 (Apache-2.0; zrender BSD-3-Clause) | no WebAssembly charting library exists; tree-shaken to the nine charts and seven components drawn (0.72 MB, `src/lib/charts.ts`), PNG and SVG built in; the parts used make no code from strings (docs/WASM-AUDIT.md 202) | slicedice |
| Prettier 3 standalone (MIT) | Markdown: both WebAssembly Markdown formatters (Biome's, dprint's) change what a document renders to (`docs/WASM-AUDIT.md`, tab 54). And the fallback for text the WebAssembly engines of the other nine languages cannot read (owner's tweak: (b) an existing JS library for what the module does not cover); each parser is fetched only then | prettier |
| TensorFlow.js (Apache-2.0) | runs the Magenta style-transfer graph on the GPU via WebGL; its **wasm backend** (XNNPACK, C++ → wasm, tier 2 official build) is the CPU path | cartoon (neural) |
| zip.js (BSD-3) | zips larger than 7-Zip can hold in the browser's memory (above 1.5 GB of input, 256 MB on phones): zip.js streams; 7-Zip (7z-wasm) makes every other archive (`docs/WASM-AUDIT.md`, tab 107) | zip (large zips) |
| mediabunny (MPL-2.0) | MP4 muxing around the browser's hardware WebCodecs encoders; cutting audio without re-encoding (packet copy); a video's frames drawn upright around WebCodecs' decoders (CanvasSink); a video made again frame by frame (Conversion with its `process`); a video's sound read a piece at a time (AudioSampleSink, in Subtitle Sync's worker); a span of a video's frames drawn at a GIF's size, its shape cut from the middle (CanvasSink, `fit: 'cover'`) | video, audio, bestshot, faceblur, lecture, subsync, gif |
| — beside it, WebAssembly: @mediabunny/aac-encoder (libavcodec's AAC-LC) | the AAC encoder browsers without one lack (Linux Chromium, Firefox); fetched only then (`src/lib/aac.ts`) | video, slideshow, screencast, youtube |

**Audit of handwritten WebAssembly against existing modules (owner, 18 Nov 2026): `docs/WASM-AUDIT.md`** — per tab: our
module, the existing candidates (version, downloads), what failed or passed, the decision. Kept current as the bug hunt
moves on.

**Audit list (STANDING RULE #1)** — by the owner's 18 Nov 2026 wording, existing tried-and-tested WebAssembly
builds are the first choice and stay as they are (jSquash MozJPEG/libwebp/OxiPNG, libheif-js, tesseract.js-core, zxing-wasm,
7z-wasm — 7-Zip, which replaced libarchive.js and zip.js's reading in Nov 2026 —, the ffmpeg.wasm core): **no replacement needed, just keep them at the latest stable version** (the
ffmpeg.wasm core is FFmpeg 5.1.4 and cannot run libvpx-vp9/libx265 single-threaded — a newer wasm build of FFmpeg, ours or
someone else's, would be an upgrade, not an obligation). What remains optional is moving **JavaScript** components to
WebAssembly where a route exists:
| JavaScript component | Possible WebAssembly route | Status |
|---|---|---|
| zip.js (AES-256 zip creation) | 7-Zip (7z-wasm) makes the archives since Nov 2026; zip.js only for zips that do not fit in memory | done (tab 107) |
| mediabunny (MP4/WebM mux + demux around WebCodecs) | minimp4 (C, CC0) muxer around WebCodecs | optional |
| semver (npm, used only by tests now — the Semver tab runs our Rust port of it in devcore-semver.wasm, checked against the package over 16,380 version × range pairs) | — | done |
| `src/lib/curl.ts` (cURL command parser, Nov 2026) | Rust module in devcore (`devcore-curl.wasm`) | waiting (`docs/potentials.md` #74) |
| own TS parsers for future tools | write them in C/Rust from the start | EXIF/strip/DPI/sniff **done** (metacore); search ranking **done** (textcore `search.c`, identical rankings verified) |
**Audit of our own TypeScript (done Nov 2026, owner request "convert everything you can"):** moved to C — image
geometry (orient/crop/homography → imgproc), EXIF/strip/DPI/sniff (→ metacore), search ranking + word frequency
(→ textcore), shuffles/sampling/UUIDs/USODIUM1 header (→ crypto), matrix add/sub/transpose/trace/power, working
days, colour spaces + WCAG contrast (→ mathcore). **Deliberately left in TypeScript** (record new cases here):
browser-native engines that are already compiled C++ (JSON.parse, RegExp, Intl.Segmenter/Collator/DateTimeFormat,
String case mapping, canvas, WebCrypto, Date); string formatting/parsing of user input (hex colour, matrix text,
dates); per-animation-frame loops over ≤ 4k samples (audio meter RMS/peak, waveform and graph grid drawing) where
copying into wasm costs more than the loop; Damerau-Levenshtein etc. are all in C now.
Nov 2026 (small developer tabs, `src/tools/software/dev1.ts`, `data2.ts`, `src/lib/color.ts`): reading what a person typed — a
timestamp or date (`parseStamp`), a CSS colour (`parseColor`; the maths and the gamut mapping are in mathcore), a UUID's
fields, a JWT's three parts (`atob` + `TextDecoder`), percent-escapes (the browser's `URL` parser, `encodeURIComponent`
and `TextDecoder` do the work; the Windows-1252 fallback is a per-run retry), Markdown table layout and the assembly of
mock rows (random numbers from crypto.wasm) — is string glue around browser-native or wasm engines and stays in TS;
the Regex Tester is the browser's own RegExp, run in a worker (`src/workers/regex.worker.ts`) so it can be stopped.
Nov 2026 (Percentage): `src/lib/percent.ts` — six formulas on two typed numbers, done on their decimals with one
division of whole numbers (no loop, no data).
Nov 2026 (Tip, Fuel, GPA, BMI's range, due date): `src/lib/smallcalc.ts`, `src/lib/health.ts` — a few multiplications
and one division each, checks and wording; BMI and BMR themselves are mathcore's.
Nov 2026 (Equation Solver): `src/lib/exact.ts` + `src/lib/equations.ts` — exact fractions on the browser's BigInt
(compiled big-number arithmetic, like JSON.parse or RegExp in this list): discriminants, elimination on at most 4 × 4,
Newton's step with exact residuals. mathcore's exact fractions are 64-bit and overflow here; the iterations and the
root search stay in mathcore.
Nov 2026 (Find & Replace): `src/lib/findreplace.ts` — the pattern and the replacement as the browser's RegExp wants
them (`docs/WASM-AUDIT.md`, tab 93: the same dialect as the Regex Tester); the search itself runs in the regex worker.
Nov 2026 (Line Tools): `src/lib/linetools.ts` — split, trim, a `Set` for duplicates, reading a leading number, and
`Array.sort` on the browser's `Intl.Collator` (compiled ICU, in the reader's language: `docs/WASM-AUDIT.md`, tab 92);
the shuffle is crypto.wasm's and the line lengths are textkit.wasm's.
Nov 2026 (Lorem Ipsum): `src/lib/lorem.ts` — reading the count, the `<p>` layout and the line under the text; the
text is textkit-lorem.wasm's (`docs/WASM-AUDIT.md`, tab 98).
Dec 2026 (PDF → EPUB, characters beyond U+FFFF): `src/lib/pdfunicode.ts` reads a font's ToUnicode map with a few regular
expressions to put back what MuPDF cut to 16 bits — glue around MuPDF's own text extraction, a short text a font.
Nov 2026 (OCR's second reader, PaddleOCR): `src/lib/paddle.ts` — RapidOCR's size rules (a few multiplications and Python's
rounding), sorting a page's few hundred line boxes, and the lines made into a reading (words, their boxes along each line,
the text in order); `expectedRight` in `src/lib/readpage.ts` — a table look-up per word. The networks are ONNX Runtime's,
every pixel loop, the box finding and the decoding imgproc.wasm's (`docs/WASM-AUDIT.md`, tab 122).
Nov 2026 (the OCR tab's lists, to-do #31): `src/lib/listtext.ts` — the reading's lines and the marks' boxes compared, a
list's label matched by a regular expression, the levels counted from where the items stand: string glue around the
readers' output; what each mark was and where it stood is imgproc.wasm's (`p_clear_marks` lists it — own C).
Nov 2026 (Screenshot's scrolling capture, to-do #28): `src/lib/scrollstitch.ts` — the bookkeeping of which rows of which
view join the picture, and the rows copied (`TypedArray.set`); every comparison of rows and pixels is imgproc.wasm's
(`p_scroll_sig`, `p_scroll_match`, own C — no WebAssembly module joins scrolled views).
Nov 2026 (Watermark's diagonal and documents, to-do #17): `src/lib/wmlayout.ts` — where a mark goes on a page (a few
multiplications and a rotation per mark); `src/lib/docxmark.ts` — which header part each section shows, and VML shapes put
into them: the XML is read and written by the browser's DOMParser and XMLSerializer (compiled C++), the zip by 7-Zip
(7z-wasm); `src/lib/docmark.ts` — PDF content-stream text around MuPDF, whose drawing of the glyphs gives their box and the
shadow (blurred by imgproc.wasm). No WebAssembly module edits a Word document in place (docx-rs, a Rust crate, builds documents
from its own model of them; a header changed in place, everything else byte for byte, is what a document needs —
`docs/WASM-AUDIT.md`, Watermark).
Nov 2026 (Newspaper Clipper, potentials #110): `src/lib/clipper.ts` — which of Tesseract's words make a headline, a block,
a story, and where each piece goes in the clipping: rules over a few hundred word boxes a page (glue around the reader's output,
as `src/lib/listtext.ts`); the pixels are imgproc.wasm's (unsharp mask, clean-up, ink regions), the order textcore.wasm's
XY-cut. No WebAssembly module finds a newspaper's articles (`docs/WASM-AUDIT.md`, tab 180). The pieces are copied out of a
page a row at a time (`TypedArray.set`) and made smaller by imgproc's resize.
Nov 2026 (PDF / EPUB → Audiobook, potentials #14): `src/lib/audiobook.ts` — MuPDF's structured text (and the PDF → EPUB engine's
XHTML) made into paragraphs and tracks: string glue and rules over a few thousand blocks a book (which block begins a chapter,
which line is a running head, which link is a footnote mark); the layout is MuPDF's, the speech ONNX Runtime's and
espeak.wasm's, the MP3 and its tags audio.wasm's (LAME). No WebAssembly module makes audiobooks (`docs/WASM-AUDIT.md`, tab 184).
Nov 2026 (SliceDiceGrapher, potentials #75): `src/lib/slicedice.ts` — numbers and dates read as sheets write them (regular expressions), the
clipboard's HTML walked for its cells and the values behind them, a pivot turned into Perspective's views and its answer into a table (a tree
of a few thousand rows ordered and shown as asked), the CSV and Excel cells, the presets and the graphs' options — glue around Perspective,
mathcore, sheet.wasm and ECharts; the pivot PNG is drawn by the browser's canvas (`docs/WASM-AUDIT.md`, tab 202).
Nov 2026 (Paper Deadlines → Calendar, potentials #77): `src/lib/deadlines.ts` — dates, times and amounts found by regular expressions, a
paper's lines made into sentences, dates counted on with the browser's Date in UTC, the iCalendar file written as text: string glue
around the readers' output (`docs/WASM-AUDIT.md`, tab 194).
Nov 2026 (the Settings page, to-do #39): `src/settings.ts`, `src/lib/settingsfile.ts` — values checked by a comparison or two, the browser's JSON, localStorage, IndexedDB and File System Access: nothing for an engine to do (`docs/WASM-AUDIT.md`, 201).
Dec 2026 (Trip Settle-Up, potentials #111): `src/lib/trip.ts` — the splits as typed (a regular expression and a sum a field), the reckoning handed
to mathcore and its answer named, the summary as text, the details file checked value by value; the shares and the payments are mathcore's
(`m_trip_split`, `m_settle` — own C; `docs/WASM-AUDIT.md`, tab 229).
Dec 2026 (Aadhaar & e-Invoice QR Verifier, potentials #30): `src/lib/idqr.ts` — a QR's number made bytes (the browser's BigInt), unpacked by the
browser's DecompressionStream (compiled zlib), its fields cut at their 0xFF marks, a token's three parts read (atob, JSON.parse), the signatures and the
hashes checked by WebCrypto (the browser's own C++), a photo's JPEG 2000 codestream put into JP2's boxes for MuPDF (a few bytes written): no
WebAssembly module reads Aadhaar QRs, and nothing here loops over pixels or data (`docs/WASM-AUDIT.md`, tab 230).
Dec 2026 (Calendar Converter, potentials #34): `src/lib/calendars.ts` — Intl's calendars read (formatToParts) and turned around by a binary search
and a scan of month boundaries (a few hundred formatter calls a year, cached), the tables walked (a sum a month), Julian Day Numbers and ISO weeks (a
few divisions), gematria (a table look-up a letter); the calendars are ICU's, compiled C++ in every browser — no WebAssembly module would do more
(`docs/WASM-AUDIT.md`, tab 232).
Dec 2026 (DIGIPIN & Plus Codes, potentials #31): `src/lib/digipin.ts` — a line read by regular expressions (a code, coordinates, a map link), towns
looked up in a Map by their folded names and the nearest found by a scan of 18,244 (a subtraction or two a town), the short form, sizes and words; the
codes are geo.wasm's (codes.c, Google's olc.c), the distances Karney's geodesic.c (`docs/WASM-AUDIT.md`, tab 231).
Dec 2026 (Duplicate Photo Finder, potentials #20): `src/lib/dupphotos.ts` — the pairs to compare from the engine's nearest (a map), the verdict of a pair
(a few comparisons of the engine's numbers), the groups (union-find, a breadth-first search over three kinds of link, 2 × 2 matrices for the turns), the
photo kept (a sort), the CSV and the words; the worker draws each photo with the browser's canvas (its decoder, its resize); every fingerprint, distance
and pixel comparison is imgproc.wasm's (`pdq.c`, `dup.c`), the exact copies' fingerprints hash-wasm's (`docs/WASM-AUDIT.md`, tab 235).
Dec 2026 (Photo Organizer, potentials #63): `src/lib/photoorg.ts` — which of a file's dates is its date taken (a list in order of trust), a pattern filled in,
the names (a sort and a set of names taken), shifts written as ExifTool takes them, the CSV; the tab renames with the browser's File System Access; every
date read, shifted or written is ExifTool's (Perl on zeroperl), the Perl that drives it ours (`src/lib/photoorg-perl.ts`; `docs/WASM-AUDIT.md`, tab 236).
Dec 2026 (Statement PDF Unlocker, potentials #190): `src/lib/pdfpass.ts` — the password built from the user's typed details by an issuer's documented rule
(a few string joins and a date split a rule), the candidates deduped, the fields a kind needs; the open and the try are MuPDF's (`tryPasswords` in
`src/lib/pdf.ts`: `authenticatePassword` per candidate — no engine of our own, no brute force; `docs/WASM-AUDIT.md`, tab 237).
Dec 2026 (Backup Checker, potentials #112): `src/lib/backup.ts` — the two folders' lists packed for the engine (the browser's TextEncoder), its answers
typed, the verdict, the report and the list written as text; `src/lib/folderscan.ts` (shared with the Folder Space Map since) — the folders walked with the
browser's File System Access, entries or the input's files, a read made anew from a part of one (`reScan`: a copy found inside the original left out); the
tab's `relation()` asks the browser's handles (isSameEntry, resolve); every match, status, list, verdict and move is devcore-backup.wasm's, every hash
hash-wasm's (`docs/WASM-AUDIT.md`, tab 234).
Dec 2026 (Folder Space Map, potentials #102): `src/lib/spacemap.ts` — a file's kind by its extension (a look-up), the columns of the list grown as a folder is
read (typed arrays copied when full), paths joined, sizes, dates and shares worded, the CSV written; the tab walks the folder with the browser's File System
Access (or its entries, or the input's files) and draws the boxes on a canvas; every total, list, layout and grouping is devcore-folders.wasm's, every
hash hash-wasm's (`docs/WASM-AUDIT.md`, tab 233).
Dec 2026 (PDF Library Search, potentials #91): `src/lib/library.ts` — a typed search made FTS5's query (a regular expression a term), words broken at a
line's end made whole (one regular expression a page, a look-up in the document's words), the page's words from MuPDF's characters and the boxes of the
words FTS5 marked (a comparison a character), files ordered by their three best pages (a sort); the index, its ranking, snippets and marks are SQLite's
FTS5, the text and the pages MuPDF's (`docs/WASM-AUDIT.md`, tab 228).
Dec 2026 (PDF / EPUB Creator, potentials #72): `src/lib/richtext.ts` — a paste's and the editor's HTML walked and written again (rules over a tree the
browser's DOMParser makes: which tags, marks and attributes stay); `src/lib/fontfix.ts` — four bytes renamed in a font's table; the editor is the browser's own
editing, the layout, the PDF and the embedded pages MuPDF's (`docs/WASM-AUDIT.md`, tab 224).
Dec 2026 (Printable Paper, potentials #97): `src/lib/paper.ts` — the lines, dots and shapes of each kind of paper (a few multiplications a line, a few
thousand lines a page), a planner's dates (the browser's Date in UTC), the tracing letters' strokes from the Hershey fonts' data (Bézier curves flattened),
words placed by Noto Sans's widths; the PDF is MuPDF's, the preview the browser's canvas — no WebAssembly module makes ruled paper (`docs/WASM-AUDIT.md`,
tab 225).
Dec 2026 (Label & Sticker Sheets, potentials #18): `src/lib/labels.ts` — where each label of a sheet stands (a multiplication a label), the text fitted
(a sum of Noto Sans's widths a line), a typed list or a spreadsheet's rows through a template (string glue), zint's SVG read back as its rectangles (a regular
expression); `src/lib/vecpage.ts` (Printable Paper's, shared) writes the pages; the codes are zint's, the PDF MuPDF's, a spreadsheet sheet.wasm's
(`docs/WASM-AUDIT.md`, tab 226).
Dec 2026 (Family Emergency Card, potentials #90): `src/lib/ice.ts` — a person's details as lines of text, the cards', stickers' and lock screen's places (a
few multiplications a field) and the fields fitted (sums of Noto Sans's widths), the details file checked value by value; the codes are zint's, the PDF
MuPDF's, the picture the canvas's (`docs/WASM-AUDIT.md`, tab 227).
Dec 2026 (GIF Maker, potentials #6): `src/lib/gifplan.ts` — a video's moments and each frame's delay (a few multiplications a frame, rounded so that the
whole keeps time), runs of one picture merged, a slideshow's frames and fades planned, the size and what a device can hold; the frames are drawn by
mediabunny and WebCodecs (a video's) and the canvas (photos — a fade by the canvas's own blending); the GIF is gifski's (`docs/WASM-AUDIT.md`, tab 223).
Dec 2026 (Subtitle Sync, potentials #64): `src/lib/subtitles.ts` — a cue's text without its markup (regular expressions), ffsubsync's rule for a
line that is no dialogue, the moves by hand (a few multiplications); the tab draws the timeline on a canvas; the formats, the encodings, the voice detector
and the alignment are subsync.wasm's, the sound mediabunny's and WebCodecs' (`docs/WASM-AUDIT.md`, tab 222).
Dec 2026 (Lecture Video → Slides, potentials #85): `src/lib/slides.ts` — where a run of frames begins and ends (a comparison of counts a frame),
pieces joined, build-ups and repeats told apart (a few comparisons of looks a piece), the times worked out; every cell of every frame is compared by
imgproc.wasm (`p_slide_*`), the frames read by mediabunny and WebCodecs, the text by Tesseract, the PDF by MuPDF (`docs/WASM-AUDIT.md`, tab 221).
Dec 2026 (Video Face Blur, potentials #17): `src/lib/facetrack.ts` — faces joined to tracks (a greedy match of tens of boxes a frame by their overlap or
distance), a box interpolated or carried on (a few multiplications), an oval's size; every pixel is the engines' — BlazeFace's faces, imgproc.wasm's covers
(`p_face_cover`), WebCodecs' decoding and encoding through mediabunny (`docs/WASM-AUDIT.md`, tab 220).
Dec 2026 (Best Shot from a Video, potentials #99): `src/lib/bestshot.ts` — the moments' places by sharpness (a sort), a 90th percentile, a few
multiplications a moment and a greedy pick of at most 12 among at most 240; `src/lib/vframes.ts` — glue around mediabunny and WebCodecs; every pixel is
the engines' — imgproc.wasm's sharpness (`p_sharpness`), MediaPipe's faces, MozJPEG (`docs/WASM-AUDIT.md`, tab 219).
Dec 2026 (Social Media Sizer, potentials #92): `src/lib/socialsizes.ts` — the platforms' sizes (a table), where each crop goes (a few
multiplications and clamps on the faces' boxes), a carousel's slides and a grid's tiles (rounding), the file names; the tab copies a crop's rows
(`TypedArray.set`); every pixel is the engines' — BlazeFace's faces, imgproc.wasm's busiest part (`p_busy_window`), Squoosh's resize and MozJPEG
(`docs/WASM-AUDIT.md`, tab 218).
Dec 2026 (Handwriting Analysis, potentials #103): `src/lib/handwriting.ts` — the engine's numbers named, put into graphology's bands and words,
the paper's size by its shape; the tab's which-way choice compares two numbers of two readings; every pixel — the ink, the lines, the slant, the
gaps, the pen — is imgproc.wasm's (`hand.c`; `docs/WASM-AUDIT.md`, tab 217).
Nov 2026 (Old Photo Album Scanner, potentials #98): `src/lib/album.ts` — the print's size from its sides, the reference shot chosen by area,
a quad's corners reordered for a quarter turn or moved in by a share; every pixel and every fit — the warps, the alignment, the joining, the prints
found and their sides, the stretch — is imgproc.wasm's (`album.c`; `docs/WASM-AUDIT.md`, tab 216).
Nov 2026 (Measure from a Photo, potentials #80): `src/lib/measure.ts` — the references' sizes, four tapped corners put in order (a sort by angle),
units and words; every geometric computation — the homography, the reference's shape, the jitter, the straight picture, the region from a tap, the
snapping — is imgproc.wasm's (`measure.c`; `docs/WASM-AUDIT.md`, tab 215).
Nov 2026 (Magnifier, potentials #100): `src/tools/magnifier.ts` — where the picture stands (a scale and a shift a frame, the camera's zoom
asked for), the pointers and keys; the looks on the screen are the browser's CSS filters (compiled C++), on a picture saved imgproc.wasm's
`p_look` (`docs/WASM-AUDIT.md`, tab 214).
Nov 2026 (Scam & QR Check and Clean Link, potentials #83, #101): `src/lib/links.ts` — the engine's answers typed, a text with each link replaced by its
clean form (spans in UTF-16 units), an amount as India writes it, the examples; the pages mark the message by those spans. Every check is
devcore-links.wasm's (`docs/WASM-AUDIT.md`, tabs 212, 213).
Nov 2026 (Is This Screenshot Real?, potentials #82): `src/lib/realcheck.ts` — the signs in words, the text checks (a weekday, a date, a
clock, a reference, two amounts: regular expressions and a comparison or two on the OCR's rows), the metadata's editors by a regular expression,
boxes merged and turned with the picture, a dip found in a curve of 70 numbers; every pixel and coefficient is jpegcoef.wasm's or imgproc.wasm's
(`docs/WASM-AUDIT.md`, tab 211).
Nov 2026 (Screenshot Finder, potentials #76): `src/lib/finder.ts` — a date read from a file's name (one regular expression), the size a picture is
read at (two multiplications), the order of what a search finds (a sort); the reading is Tesseract's, every pixel imgproc.wasm's (`prepare`: histogram,
invert, flat share, document clean-up), the search textcore.wasm's `find.c` (`docs/WASM-AUDIT.md`, tab 210).
Nov 2026 (Screenshot Annotator & How-To Guide, potentials #113): `src/lib/annotate.ts` — the marks' geometry (where a press takes a mark, handles,
moves: a few comparisons and multiplications per mark), drawn by the browser's canvas (Skia, compiled C++ — arrows, boxes, text, the highlighter's
multiply); every pixel of a hidden area is imgproc.wasm's (`p_mosaic_rect`, `p_blur_rect`, `p_fill_rect`); the guide's pages packed by a sum of
heights, laid out by MuPDF; the tall picture's pieces copied row by row (`TypedArray.set`) and encoded by jSquash (`docs/WASM-AUDIT.md`, tab 209).
Nov 2026 (Long Screenshot Stitcher, potentials #87): `src/lib/stitch.ts` — the screenshots ordered by the page rows their shifts give (Kruskal's
forest over at most a few dozen links), duplicates and groups, the picture planned in page rows and its rows copied (`TypedArray.set`): glue around
imgproc.wasm, which compares every row and pixel (`stitch.c`; `docs/WASM-AUDIT.md`, tab 208).
Nov 2026 (NASA Image Explorer, potentials #114): `src/lib/nasa.ts` — NASA's answers read, its addresses escaped, SRT captions made WebVTT (a
few regular expressions); `src/lib/wallmaker.ts` (shared with Wallpapers) — the dialog, the crop's handling and the save: glue around imgproc.wasm,
BlazeFace and jSquash (`docs/WASM-AUDIT.md`, tab 207).
Nov 2026 (Wallpapers, potentials #115): `src/lib/wallpapers.ts` — the services' addresses and their answers read (JSON; HTML descriptions as
text by regular expressions), a picture's renditions named, the crop's arithmetic (a few multiplications) and the credit put into the JPEG (a
comment segment copied in with `TypedArray.set`); the busiest part is imgproc.wasm's (`p_busy_window`), the faces BlazeFace's, the resize and the
JPEG jSquash's (`docs/WASM-AUDIT.md`, tab 206).
Nov 2026 (World Clock, potentials #73): `src/lib/worldclock.ts` — a city's line read, its id made, the words of a card, a zone's offset by
the browser's Intl a day at a time with a halving to the second for its next change: glue around Intl (compiled ICU), mathcore (`m_sun`)
and textcore's search (`docs/WASM-AUDIT.md`, tab 197).
Nov 2026 (Spell Checker, potentials #10): `src/lib/spelltext.ts` — the text cut into words by one regular expression, what is left alone
(addresses, digits, capitals, names) by a few more, positions moved after an edit: string glue around hunspell.wasm, which checks, suggests
and orders (`docs/WASM-AUDIT.md`, tab 198).
Nov 2026 (Camera Reader, potentials #81): `src/lib/readertext.ts` — a page's lines made into paragraphs and pieces (a few comparisons of
the words' boxes), sentences cut and printed matter made speakable by regular expressions: string glue around the readers' output;
`src/lib/sayer.ts` — the pieces' sound laid end to end on the browser's Web Audio (the voices are espeak.wasm and ONNX Runtime in the
Text-to-Speech worker) (`docs/WASM-AUDIT.md`, tab 196).
Nov 2026 (Bill Splitter by Photo, potentials #78): `src/lib/billsplit.ts` — a bill's lines sorted into items, charges and a total by
regular expressions, what does not add up said, the split written as text; the split itself is mathcore's (`m_bill_split`, own C —
`docs/WASM-AUDIT.md`, tab 195).
Nov 2026 (Visiting Card → Contact, potentials #89): `src/lib/visitcard.ts` — a card's lines sorted into a contact by regular expressions and
scores (labels, keywords, the letters' size, an e-mail address agreeing with a name), addresses split at their commas, the vCard written
and read as text: string glue around Tesseract, zxing-cpp, PaddleOCR and devcore-ids.wasm (`docs/WASM-AUDIT.md`, tab 193).
Nov 2026 (Router Sticker → Wi-Fi QR, potentials #88): `src/lib/wifilabel.ts` (a label's keys and values by regular expressions,
pairing by band), `src/lib/snaptext.ts` (the reading's words grouped by the gaps between them) — string glue around the OCR, zxing-cpp
and PaddleOCR; `src/lib/qrdraw.ts` draws zint's SVG on the browser's canvas (`docs/WASM-AUDIT.md`, tab 192).
Nov 2026 (PDF Tables → Excel, potentials #16): `src/lib/pdftables.ts` — a page's words from MuPDF's characters, a cell's text from
its words, tables of consecutive pages joined, amounts and dates read by regular expressions: glue around MuPDF, Tesseract,
textcore.wasm's finder (`table.c`) and sheet.wasm (`docs/WASM-AUDIT.md`, tab 191).
Nov 2026 (Make PDF Searchable, potentials #3): `src/lib/searchable.ts` — a word's place on the page (a turn and a scale) and the
text operators that write it (a few multiplications a word); the reading is the OCR's path, the writing MuPDF's (`docs/WASM-
AUDIT.md`, tab 189).
Nov 2026 (Safe ID Copy, potentials #93): `src/lib/idcopy.ts` — which characters a number's first 8 digits are (a count),
a regular expression for numbers in Aadhaar's shape, a QR code's text looked at, the stamp's words, pictures placed on A4 pages (a
few multiplications); the drawing is the browser's canvas; the finding, the reading, the codes and the PDF are devcore-ids.wasm,
DocCornerNet / imgproc, Tesseract, zxing-cpp and MuPDF (`docs/WASM-AUDIT.md`, tab 188).
Nov 2026 (PDF Redact, potentials #61): `src/lib/redact.ts`, `src/lib/redact-pictures.ts` — which characters a place covers (a
few comparisons per character box), the rectangles handed to MuPDF's redaction, and the PDF objects that hold hidden text named
and deleted: glue around MuPDF (the redaction, drawing and saving), devcore-ids.wasm (the finding), Tesseract and zxing-cpp; no
WebAssembly module redacts a PDF but MuPDF (`docs/WASM-AUDIT.md`, tab 187).
Nov 2026 (Articles → Kindle, potentials #106): `src/lib/articles.ts` — which file is what (its first bytes), the HTML's character set
(the browser's TextDecoder), a picture's addresses matched with the saved files' (the browser's URL parser), the EPUB's files
written as text and zipped by fflate; the article, its XHTML and the readers of the saved files are article.wasm's; the
pictures are drawn by the codec worker (MozJPEG, OxiPNG, Squoosh's resize). The cover is drawn by the browser's canvas.
Nov 2026 (the book step of the OCR tab and the Photo Dictionary, potentials #96): `bendOf` (a cubic evaluated at 64 points),
`isBook` (a few comparisons of the fit's numbers) and `stackPages` (rows copied with `TypedArray.set`) in `src/lib/readpage.ts`
— glue around imgproc.wasm's fit and drawing (`flatten.c`), which do the work.
Nov 2026 (the EPUB Reader's ▷ and "Remember book", to-do #40): `src/lib/ebookread.ts` — a page's text cut into paragraphs and
sentences by regular expressions (string glue around MuPDF's text, its search marking each sentence, and the voices); the
remembered books are a list kept by the Settings; the fingerprint is hash-wasm's XXH128.
Nov 2026 (the text copied as soon as it is read, to-do #38): `src/lib/clipwrite.ts` — the browser's Async Clipboard API
(a ClipboardItem with a promised text, writeText where that is refused); no engine has work to do.
Nov 2026 (Paste image, to-do #37): `src/lib/clipimage.ts` — the browser's Async Clipboard API, a choice among the formats
it offers and a file name; no engine has work to do.
Nov 2026 (Screenshot's area, to-do #24): `src/lib/areageom.ts` — the rectangle's arithmetic (where the frame stands, a
drag, a move, an edge) and the area copied row by row with `TypedArray.set` (a memory copy per row, no pixel computed);
`src/lib/areapick.ts` draws the frozen frame with the browser's canvas. No engine has anything to do here.
Nov 2026 (Key Codes, to-do #26): `src/lib/keycombo.ts` — a key event named as a combination and the bytes a terminal
receives: tables of key codes and names (xterm.js's rules, held to xterm.js itself), string glue around the browser's
KeyboardEvent; no WebAssembly module exists for it and none would have work to do (`docs/WASM-AUDIT.md`, tab `keycode`).
Nov 2026 (Morse Code): `src/lib/morse.ts` — a table of 62 codes, a look-up per character and a list of tone times for
the browser's Web Audio; no WebAssembly Morse module exists and none would have work to do (`docs/WASM-AUDIT.md`, tab 97).
Nov 2026 (Emoji & Symbols): `src/lib/emoji.ts` (records for the search engine, the pick of a skin-tone variant) and
`src/lib/emoji-support.ts` (ten characters drawn on the browser's canvas to see which emoji the device's font has); the
ranking is textcore.wasm's (`docs/WASM-AUDIT.md`, tab 96).
Nov 2026 (Fancy Text): `src/lib/fancy.ts` — the tables (which character stands for which: data, nothing to
compute) and `String.prototype.normalize` (the browser's ICU) for accented letters; the characters of a text with emoji
or another script are told apart by textkit.wasm (`docs/WASM-AUDIT.md`, tab 95).
Nov 2026 (Case Converter): nothing — the conversions are textkit.wasm's; `src/lib/caseconv.ts` holds the row names,
the tooltips and the cut of a long result for the screen.
Nov 2026 (Word Counter): the words of Thai, Lao, Khmer and Burmese stretches are cut by the browser's `Intl.Segmenter`
(its dictionaries; `src/lib/wordcount.ts`) and added to textkit.wasm's count — the part the engine does not cover.
Nov 2026 (Coordinates, Sleep Cycle): `src/lib/coords.ts` — reading a coordinate as a person typed it (one regular
expression on a short string) and writing it back; the sleep times are one subtraction of minutes per row. The
geodesic itself is geo.wasm.
Nov 2026 (CSV / Excel): `src/lib/sheetdata.ts` — the "Excel" files that are web pages or Excel 2003 XML are parsed by the
browser's DOMParser (its HTML5 / XML parser, compiled C++) and laid on a grid by our TS; a CSV's encoding is the
browser's TextDecoder; numbers shown with 15 digits (`toPrecision`); JSON in and out with JSON.parse / stringify.
calamine (sheet.wasm) reads neither format (docs/WASM-AUDIT.md, tab 137).
Nov 2026 (Python Scratchpad): `src/lib/termtext.ts` (what a terminal would show for the program's output: display
code that feeds the DOM), `src/lib/python-hints.ts` (one sentence per known error), `src/lib/tzinfo.ts` (the browser's
Intl answering the C library's questions about local time; the zone table it uses is data made by a script) stay in TS.
Third-party WebAssembly builds in use (accepted, see above): MuPDF, SQLite, MediaPipe Tasks, ONNX Runtime, RNNoise (Jitsi's build), Signalsmith Stretch, jSquash, libheif-js, tesseract.js-core, zxing-wasm, 7z-wasm (7-Zip), ffmpeg.wasm, hash-wasm, libsodium.js, Biome, the dprint JSON and markup plugins. Staying JS (no compiled
equivalent, reasons above): OpenPGP.js, Mermaid, TensorFlow.js; Prettier for Markdown and as the Code Formatter's fallback. (sql-formatter was replaced by a build of the sqlformat crate, and that in Nov 2026 by our own Rust formatter: `docs/WASM-AUDIT.md`, tab 53.)

### Approved data APIs (connect-src allowlist)
Add a host here and to the CSP `connect-src` in `index.html` (and the allowlist in `tests/e2e/no-external.e2e.mjs`)
only when a tool needs live data and the owner has accepted that tool. **Approved:**
| Host | Used by | What is sent | Why |
|---|---|---|---|
| `en.wiktionary.org` (Wikimedia REST: `/api/rest_v1/page/definition/<word>`) | `photodict` | one word | online fallback for words missing from the bundled dictionary (owner request) |
| `api.dictionaryapi.dev` (Free Dictionary API: `/api/v2/entries/en/<word>`) | `photodict` | one word | second fallback if Wiktionary has no entry or is down |
| `raw.githubusercontent.com` (a file of a public repository at a commit: `/<owner>/<repo>/<commit>/<path>`) | `diff` (to-do #14) | the repository, the file's path and a commit | the Text Diff's "a file of a public GitHub repository at two commits" — approved by the owner, 26 Nov 2026: "yes u may contact raw.githubusercontent.com and api.github.com in real time"; in the CSP since #14 was built (26 Nov 2026) |
| `api.github.com` (REST, no key: a short hash or a branch made a full commit, a path missing at a commit explained) | `diff` (to-do #14) | the repository, the path, the commits | what the raw files cannot say (60 requests an hour without an account, said when used up) — approved with the host above |
| `en.wikipedia.org` (Wikimedia REST: `/api/rest_v1/page/summary/<title>`) | `photodict`, `wallpapers` | one word, or the phrase the reader selected; a picture's article or artist | a short summary under each word and phrase (owner, 21 Nov 2026; `src/lib/wikipedia.ts`; a switch turns it off); a picture's story (Wallpapers) |
| `en.wikipedia.org` (Wikimedia REST: `/api/rest_v1/feed/featured/<y>/<m>/<d>`) | `wallpapers` | the reader's date | Wikimedia Commons' Picture of the Day (owner, 21 Nov 2026; approved with the pick of group 1, 28 Nov 2026) |
| `commons.wikimedia.org` (MediaWiki's action API: `/w/api.php?action=query&generator=search…&origin=*`) | `wallpapers` | the words searched | Commons' featured pictures with their author, licence and description — Wikimedia limits how often it is asked (its 429 is said) |
| `upload.wikimedia.org` (the files) | `wallpapers` | a picture's address | Commons' pictures: a thumbnail of a standard width, or the original |
| `collectionapi.metmuseum.org` (the Met's Open Access API: `/public/collection/v1.1/search`, `/v1/objects/<id>`) and `images.metmuseum.org` (its pictures) | `wallpapers` | the words searched, an object's id, a picture's address | the Met's public-domain paintings (CC0) |
| `api.artic.edu` (`/api/v1/artworks/search?params=…`) and `www.artic.edu` (IIIF: `/iiif/2/<id>/full/<w>,/0/default.jpg`) | `wallpapers` | the words searched, a picture's id and width | the Art Institute of Chicago's public-domain paintings (CC0; their descriptions CC BY 4.0, credited) |
| `images-api.nasa.gov` (NASA's Image and Video Library: `/search`, `/asset/<id>`) | `nasa` | the words searched, the filters, an item's id | NASA's pictures and videos (owner, 21 Nov 2026; approved with the pick of group 1, 28 Nov 2026) |
| `s3.amazonaws.com/images-assets.nasa.gov/` — **that path only** (NASA's bucket at S3's own address) | `nasa` | a file's address | NASA's files (thumbnails, renditions, originals, captions): the bucket answers CORS, its file server images-assets.nasa.gov does not; videos play from the file server (`media-src https:`) |
| `all.api.radio-browser.info`, `de1.api.radio-browser.info`, `de2.api.radio-browser.info` (Radio Browser: `/json/stations/search`, `/json/stations/byuuid`, `/json/countries`, `/json/languages`, `/json/tags`, `/json/url/<id>`) | `worldradio` | a search (a station's name, a country, a language, a genre), the ids of the favourites; a station's id when it is played (the directory's count of listeners) | the stations of the world (owner, 21 & 28 Nov 2026; approved with the pick of group 1, 28 Nov 2026) — one server after another; the stations' **streams** come from their own servers (`media-src https:`, sound only) |
All are free, need no key or account, send CORS headers, set no cookies we read. **Live in the CSP** (`connect-src 'self' blob:
data: https://en.wiktionary.org https://api.dictionaryapi.dev https://en.wikipedia.org https://raw.githubusercontent.com
https://api.github.com https://all.api.radio-browser.info https://de1.api.radio-browser.info https://de2.api.radio-browser.info
https://commons.wikimedia.org https://upload.wikimedia.org https://collectionapi.metmuseum.org https://images.metmuseum.org https://api.artic.edu
https://www.artic.edu https://images-api.nasa.gov https://s3.amazonaws.com/images-assets.nasa.gov/` — Wikipedia since 21 Nov 2026, the two
GitHub hosts since 26 Nov 2026, Radio Browser, the Wallpapers' six and NASA's two since 28 Nov 2026; `media-src … https:` since
28 Nov 2026); `no-external.e2e.mjs` asserts that connect-src lists exactly these hosts, that media-src allows `https:` and nothing else
of other hosts, and that no code directive (nor img-src) allows any host; World Radio's route may call its directory as it opens
(`AT_OPEN`), the Wallpapers' its services (today's picks, the landscapes) and the NASA Image Explorer NASA's (a topic's pictures), no
other route any of them. e2e tests never hit them: Playwright `page.route` serves recorded responses (the dev sandbox cannot
reach them anyway); the harness routes every page's requests to Radio Browser to recorded answers (`tests/lib/radiostub.mjs`,
`tests/fixtures/radio/` from `python3 scripts/make-radio-fixtures.py`) and to the Wallpapers' services (`tests/lib/wallstub.mjs`,
`tests/fixtures/wallpapers/` from `python3 scripts/make-wallpaper-fixtures.py`; their pictures test pictures) and to NASA (`tests/lib/nasastub.mjs`,
`tests/fixtures/nasa/` from `python3 scripts/make-nasa-fixtures.py`) — the sweeps over every tab never reach them. Candidate tools offered to the owner: currency converter (frankfurter.app, ECB rates),
weather (Open-Meteo), IP/network info, clock-accuracy check (network time).

## 4. Architecture

- **Vite + TypeScript, no UI framework.** Small DOM helper `h()` in `src/ui.ts`.
- **Hash routing** (`#/pgp`) — GitHub Pages has no SPA fallback. Vite `base: './'` so the site works under
  `/utils/`.
- Each tool lives in `src/tools/<id>.ts` (or a folder) and exports `mount(root: HTMLElement): Cleanup | void`.
  Tools are **lazy-loaded** with dynamic `import()` so a phone only downloads what it opens.
- Registry: `src/tools/registry.ts` (id, title, group, icon, `pcOnly`, loader).
- Layout: header (title + search) → category tab bar → utility tab bar → tool content. Same structure on
  mobile with swipeable sticky rows. PC-only tools hidden when `isMobile()` (`src/platform.ts`).
- **CSP** in `index.html` `<meta http-equiv="Content-Security-Policy">`: `default-src 'self'`,
  `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self' blob:`, `connect-src 'self' blob: data:`,
  `img-src 'self' blob: data:`, `media-src 'self' blob: data: mediastream: https:` (World Radio's streams), `style-src 'self' 'unsafe-inline'`,
  `frame-src 'self' https://www.youtube-nocookie.com` (the Diagram Editor's draw.io page; the YouTube player), `object-src 'none'`.
- Our wasm modules are WASI "reactor" modules (no Emscripten); `src/wasm/wasi.ts` is a tiny shim
  (`random_get` → `crypto.getRandomValues`, `fd_write` → console, everything else ENOSYS).

### Lazy dependencies per tab + release on leave (owner rule, Nov 16 2026)
Owner: "make the full site faster, more responsive and memory efficient — load dependencies from the site's host
**per app/tab, only when the user selects that tab**". Rules (enforced by `tests/e2e/lazy.e2e.mjs`):
1. **The shell loads no engine.** Home and category pages fetch only `index.html`, the entry JS/CSS and the icons they
   show (180 KB in 11 files on 4 Dec 2026, 214 tabs: 93 KB of the shell's own — index.html, the entry's code and styles, the shared controls,
   the Settings' store — and 87 KB of the registry and its icons, a line and an icon a tab; the test holds the first under 96 KB and the second
   under 460 bytes a tab — one budget of 180 KB in all until the 214th tab reached it): no `.wasm`, `vendor/`, `models/`, `data/` or font file.
   **A tab's own styles load with the tab** (27 Nov 2026 — the stylesheet had reached 86 of the start page's 180 KB): a rule
   whose classes only one tool module uses lives in a stylesheet beside it (`src/tools/<module>.css`, imported by the module —
   Vite loads it with the tab's chunk); `src/styles.css` keeps what the shell and the shared components use (56 KB built).
   `python3 scripts/split-tab-css.py` moves the rules that have become tab-only (54 tab stylesheets made the first time — 376
   of the 1,105 rules, each in exactly one place; every tab's first view, PC and phone, drawn the same before and after). Its
   rules, each learnt from a wrong first try (found by comparing screenshots of every tab): **a class is named in a string**
   ('…', "…", `…` — a variable called `el` is no class `.el`); **a class a file builds from a beginning** (`btn-${variant}`,
   `note note-${kind}`, `kb-key kb-${code}`, `'md-' + x`) counts as that file's for every class with that beginning (ghost
   buttons had borders, green notes went blue); **a rule stays when a later rule here of the same specificity, setting a
   property it sets, could style the same element** — a tab's sheet loads after this one, so the moved rule would win where
   it lost (`.kb-key { flex: 1 1 0 }` over `.kb-Space { flex-grow: 6 }`: the keyboard's wide keys narrow). Rules moved keep
   their order, @media blocks with them. A new tab's styles go straight into its own sheet (§8).
   **The icons come in two parts** (`scripts/gen-icons.mjs`, run before every build): `src/icons.gen.ts` — the icons named
   in the shell's files (`src/main.ts` and what it imports, not the tabs: the categories, every tab's icon, the header,
   the shared controls of `src/ui.ts`) — and `src/icons-tabs.gen.ts`, the tabs' own button icons (99 of 282, 15 KB), which
   the registry's loaders fetch with every tab (`withIcons` in `src/registry.ts`; one file, once a visit). An icon the map
   does not hold is drawn as a circle with `data-missing="<name>"`: the lazy suite fails on one on the start page or in
   any tab's first view, desktop and phone (27 Nov 2026: the start page had reached 181 KB with all 282 icons). The search box's
   engine (textcore.wasm, own instance via `newTextcore()`) **and the search keywords of all tabs** (`src/keywords.ts`,
   22 KB, by `loadKeywords()` in `src/registry.ts`) load when the box is first focused/typed in (`ensureSearch()` in
   `src/main.ts` → `initSearch()` in `src/search.ts`). Until then `kw` of every registry entry is empty: code that
   needs keywords (tests, `scripts/gen-toollist.mjs`) awaits `loadKeywords()` first.
2. **Opening a tab loads only that tab's code** (its dynamic-import chunk, < 400 KB). Engines, models, data files,
   fonts and workers load on **first use** — a file chosen, a button pressed, the first Enter — never at module
   load and never at mount, except where the tab's first view needs them. Allowed at open (listed with the reason
   in `AT_OPEN` in the test): our three small engines (mathcore/crypto/textcore ≤ 170 KB: live results as you
   type), invoice/rent/resume (MuPDF + Noto Sans: the live PDF preview is the main view), markdown (cmark-gfm,
   sample preview), terminal (BusyBox: the shell is ready at once), qr/barcode (zxing-cpp: drawn as you type),
   caption/watermark (fonts of the first preview), coords (geo.wasm, 36 KB: the sample distance), password, passphrase and dice (libsodium.js, 0.53 MB: the first passwords, the first roll; the EFF word list, 62 KB), case
   (textkit.wasm, 0.21 MB: the sample sentence in all its conversions), diff (textkit-diff.wasm, 0.71 MB: the sample
   pair compared), cidr/cron/semver/glob/patch (their devcore-<tab>.wasm: the
   sample is computed live), json/jwt/xml/json2types/jsondiff/base64 (their devcore module: the sample is formatted,
   decoded, compared or converted at once), mermaid (the sample diagram), graphviz (the sample graph: its module
   and worker), diagram (draw.io in its own page: the editor is the tab's first view), labels (Noto Sans: the sample labels' words). Adding to
   that list needs a reason in the test.
   Examples of deferral: bc console starts BusyBox on its first Enter; Image Editor instantiates imgproc with
   the first photo; CSV/Excel loads sheet.wasm with the first file; Photo Dictionary loads the word list and
   Literata while OCR runs; PDF tabs load MuPDF when a PDF is chosen; the OCR tab and the Photo Dictionary fetch the Doc
   Scanner's page network (its worker, ONNX Runtime and DocCornerNet) only for a photo whose page the Kindle finder
   cannot outline (to-do #18), and PaddleOCR, the second reader (its worker and 31.2 MB of models), only for a photo
   Tesseract reads unsurely (owner, 26 Nov 2026); the Noise Remover fetches DeepFilterNet 3 (8.6 MB) only when Studio
   voice cleans something (to-do #20).
3. **Release on leave** (`src/lifecycle.ts`): engine loaders are made with `lazyEngine(key, load)` (one promise for
   every caller, forgotten when the tab is left — **and when the load fails, so that the next call tries again**;
   `.reset()` after a trap) or register `onLeave(key, release)` themselves; workers are created
   through `trackWorker(worker, key, onEnd)`. `main.ts` `teardown()` calls `releaseAll()` on every navigation:
   workers are terminated (imgproc, codec, crypto, style-transfer, OCR, bc), cached wasm instances are dropped
   (textcore, mathcore, metacore, markdown, sheet, sodium, imgproc direct), MediaPipe tasks are `close()`d,
   dictionary tables/shards and PDF fonts are dropped. Pending calls of a released worker are dropped silently
   (the tab is gone; no stray error toast). Coming back re-creates them (HTTP cache makes it fast).
   `globalThis.__superutilsLive()` → `{ workers, resources }` (used by the test: 0 after leaving).
   **The one exception — World Radio's sound** (owner, 28 Nov 2026): with "Keep playing in other apps" on, the station plays on after
   the tab is left — the site's two `<audio>` decks live outside every tab (`src/lib/radioplayer.ts`), with a small player at the foot of
   the other pages; off (the default), leaving stops it as every tab lets its things go. Nothing else of the tab stays.
4. **Limitation:** libraries that load into the main thread as ES modules stay in memory until the page reloads
   (the browser never unloads an imported module): MuPDF (its wasm heap), zxing-cpp, the MediaPipe runtime,
   libheif, OpenPGP.js. Their *data* is released; only the code/heap stays. Moving MuPDF into a worker (so it can
   be terminated) is a possible later improvement — the EPUB Reader does so already (`src/workers/ebook.worker.ts`: the
   book and MuPDF's heap end with the worker when the tab is left). **In a module worker, import a module with a top-level
   await (MuPDF waits for its WebAssembly) dynamically, after `onmessage` is set:** a message that arrives while a static
   import still waits finds no handler and is lost (the reader's first book never opened).
5. New tools: put every heavy import behind a function called on first use; wrap a wasm engine in `lazyEngine`;
   create workers with `trackWorker`; register caches with `onLeave`; never start work in `mount` that the first view does not show.

### Directory map
```
index.html                 app entry (CSP, root element)
src/main.ts                shell: router, nav, home grid
src/registry.ts            every tab (id, title, category, platform, loader); src/keywords.ts = their search keywords (lazy)
src/icons.gen.ts           GENERATED (scripts/gen-icons.mjs): the Lucide icons the start page shows; icons-tabs.gen.ts the tabs' own (with a tab)
src/lifecycle.ts           onLeave / trackWorker / releaseAll: free a tab's workers + engines when it is left
src/settings.ts            the Settings' store (one localStorage key a section, the file after every change); settingspage.ts the page (#/settings, lazy)
src/ui.ts                  DOM helpers & widgets (file picker/drop, sliders, progress, download, toast)
src/platform.ts            mobile / capability detection
src/wasm/                  loaders for our wasm (wasi.ts, imgproc.ts, crypto.ts)
src/tools/                 one module per tool
src/styles.css             all styles (light/dark via prefers-color-scheme)
wasm/crypto/               libsodium glue + own hash C sources + build.sh
wasm/imgproc/              own image-processing C source + build.sh
wasm/tools/                verify-minisign.mjs
src/wasm/bin/*.wasm        COMMITTED build outputs of our wasm modules (imported with ?url)
public/models/             ML models — FETCHED by scripts/fetch-assets.mjs from scripts/assets.json (SHA-256 pinned, gitignored)
public/data/               COMMITTED data files (EFF wordlist, …)
public/engines/            COMMITTED engines served as their build wrote them (dotnet-regex: wasm/dotnetregex/build.sh)
public/vendor/             GENERATED by scripts/vendor.mjs from node_modules (gitignored)
public/drawio/             GENERATED by scripts/fetch-drawio.mjs: draw.io 32.7.7, pinned by SHA-256, our page and scripts from scripts/drawio/ (gitignored)
scripts/vendor.mjs         copies vendored runtime files (ffmpeg core, mediapipe wasm, tesseract, …)
tools/sodium_decrypt.py    reference decryptor for the Sodium format
docs/                      format specs
.github/workflows/pages.yml  build + deploy to GitHub Pages
```

---

## 5. Building our WebAssembly modules

Toolchain: **Zig** (its `zig cc` is clang + bundled wasi-libc). Install without root:
```bash
python3 -m pip download ziglang==0.17.1 --no-deps -d /tmp/zig
python3 -m zipfile -e /tmp/zig/ziglang-*.whl /tmp/zig/x && chmod +x /tmp/zig/x/ziglang/zig
export ZIG=/tmp/zig/x/ziglang/zig
```

### 5.1 libsodium → `src/wasm/bin/crypto.wasm`
Source: the libsodium **stable** tarball vendored inside the crates.io crate `libsodium-sys-stable`
(crates.io is reachable from restricted sandboxes; github.com/download.libsodium.org may not be).
It is **verified with minisign** against libsodium's official public key
`RWQf6LRCGA9i53mlYecO4IzT51TGPpvWucNSCh1CBM0QTaLn73Y7GFO3` before use.
```bash
ZIG=/path/to/zig wasm/crypto/build.sh      # downloads crate, verifies signature, builds, writes src/wasm/bin/crypto.wasm
```
The script: fetch `https://static.crates.io/crates/libsodium-sys-stable/libsodium-sys-stable-<ver>.crate`,
extract `LATEST.tar.gz` + `.minisig`, run `node wasm/tools/verify-minisign.mjs`, `./configure
--host=wasm32-wasi --disable-ssp --disable-shared --without-pthreads` with `CC="zig cc --target=wasm32-wasi"`,
`make`, then link `libsodium.a` + `glue.c` + `hashes.c` as a reactor (`-mexec-model=reactor`) exporting only
the functions listed in `glue.c`. To upgrade libsodium: bump the crate version in `build.sh`, rebuild,
run the self-test (`node wasm/crypto/test.mjs`), commit the new wasm.
Last built from: libsodium **1.0.20-stable** (tarball signed 2025-04-05, crate 1.22.3).

### 5.1b mathcore → `src/wasm/bin/mathcore.wasm`
Own C (`wasm/mathcore/mathcore.c`, ~700 lines): expression compiler + bytecode VM (also evaluates whole plot ranges
in one call; "a ± b%" = percentage of the running total), root finding (sign changes + touching/double roots by
minimising |f|), quadratic/cubic, det/inverse/matmul/rank/linear solve, statistics + regression,
64-bit primes (deterministic Miller–Rabin) and Pollard-rho factorisation, exact fractions (int64 with overflow
detection; "2/3" without spaces is one fraction, so 1/3 ÷ 2/3 = 1/2), arbitrary-length base conversion, Roman numerals, number→words (Indian + international), finance
(EMI, amortisation, SIP, FD/RD, PPF, EPF, NPS, prepayment), health (BMI, BMR, body fat, ideal weight),
colour (RGB ⇄ HSL ⇄ OKLCH, WCAG luminance / contrast, and `m_color` op 5: OKLCH → sRGB with the CSS Color 4 gamut mapping).
Finance since Nov 2026: `m_emi` and `m_amortize_yearly` in closed forms (see §3 "Finance calculators as built");
`m_gst` (GST on one amount in whole paise, forwards and backwards, 128-bit products); `paise()` reads an amount as it
is written with 15 digits (1.005 is 101 paise — also for the invoice lines); periods are clamped before they become
loop counts. `m_prepay` (out[7]: instalment, interest without and with the prepayment, months taken, the last
instalment, prepaid in all, 1 when a prepayment closed the loan; a loan is closed below half a paisa), `m_epf`
(out[5]: corpus, the member's and the employer's contributions, the pension-scheme share, interest — the EPFO's
method, see §3), `m_nps` (no silent floor on the annuity share; months clamped), `m_ppf` (years clamped).
`m_bill_split` (the Bill Splitter by Photo, 28 Nov 2026): a bill's items and extras split in whole paise — the exact shares as fractions
over one denominator in __int128 (overflow checked), the cumulative columns rounded by the largest remainder (§3 "Bill Splitter by
Photo"); beyond __int128 the same in double precision (returns 1). The module is 156.6 KB with it.
`m_sun(y, mo, d, lat, lon, out[3])` (the World Clock, 28 Nov 2026): sunrise, sunset and solar noon in minutes after 0 h UTC of that UTC date —
NOAA's equations exactly as astral 3.2 has them (two passes of the hour angle, zenith 90° + 32′ + the refraction at it, latitude held within
±89.8°); NaN for an event that does not happen, and the return value says whether the sun stays up (1) or down (−1). 159.5 KB with it.
`m_trip_split(ne, np, amount, w, exact, out)` and `m_settle(n, bal, out, info)` (Trip Settle-Up, 5 Dec 2026): each one's share of a trip's expenses in
whole paise — the exact shares over one denominator in __int128, the columns rounded cumulatively by the largest remainder (each total within a paisa
of the exact share, each cell within two, exact amounts kept), double precision beyond __int128 (returns 1) —; and the fewest payments that settle the
balances — k − g, g found by a search over every subset for up to 20 with a balance (info[0] 1: proven), else cancelling pairs and one group; in each
group the largest debtor pays the largest creditor (§3 "Trip Settle-Up"). 165.0 KB with them.
`wasm/mathcore/build.sh` (exports every `API m_*` function). Expression engine since Nov 2026 (details in §3
"Scientific Calculator as built"): names without regard to case, one decimal point per number, no implicit product of
two numbers, nesting limit 100, exact trigonometry at round angles (`sind` / `cosd`, the "gap" rule in radians),
`power_fn` (real powers of negatives), `ncr` / `npr` by multiplying, Γ without overflow up to 171 and NaN at its poles,
divisions by zero and undefined values as NaN with a reason (`m_expr_why`: 1 division by zero, 2 outside the
function's domain — the graphing tab draws a gap there), decimal `round`, the bare-percent rule. `m_expr_plot(h, x0, dx, n, tol, y, join)` samples a curve for the graphing tab and marks which neighbours are
joined (see §3 "Graphing Calculator"). `m_quadratic` / `m_cubic` are W. Kahan's (1986): coefficients scaled by a power of two,
the discriminant with fma where its two products nearly cancel, the cubic's real root by Newton's iteration from a
start that cannot overshoot, then the quadratic that is left. TS wrapper: `src/wasm/mathcore.ts` (`bindMathcore`
works in the browser and in Node tests). Tests: `tests/unit/mathcore.test.mjs` (~150 known-answer checks).

### 5.1c metacore → `src/wasm/bin/metacore.wasm`
Own C (`wasm/metacore/metacore.c`): `m_sniff`, `m_exif_json` (bounds-checked TIFF/IFD walker, depth ≤ 4, ≤ 512 entries),
`m_strip` (JPEG keeps JFIF + ICC; PNG drops eXIf/tEXt/zTXt/iTXt/tIME; WebP drops EXIF/XMP and fixes VP8X flags + RIFF
size), `m_jpeg_set_dpi`. TS wrapper `src/wasm/metacore.ts`; display shaping in `src/lib/exif.ts`. Tests:
`tests/unit/exif.test.mjs` (real files, synthetic WebP, fuzzed/truncated inputs must never trap).

### 5.1d BusyBox → `src/wasm/bin/busybox.wasm`
`ZIG=… wasm/busybox/build.sh`: downloads `busybox_1.38.0.orig.tar.bz2` from the Ubuntu archive (busybox.net is not
reachable from the sandbox) and checks SHA-256 `34f9ea6f…` (from Ubuntu's .dsc); `make allnoconfig` + `applets.cfg`;
patches: spawn() → host import, ed's `open(f, 0)`, stat function pointers; zig cc wrappers (compat.h pre-included,
`-mexception-handling -mllvm -wasm-enable-sjlj`), LLVM `ar` and `wasm-ld`; final link done by the script (BusyBox's
trylink loses `main`, which WASI's `_start` only references weakly). Adding an applet: put it in `applets.cfg`, rebuild,
add a case to `tests/unit/terminal-applets.test.mjs` (the suite refuses untested applets).

### 5.1f sheet → `src/wasm/bin/sheet.wasm` (Rust)
`wasm/sheet/build.sh` = `cargo build --release --locked --target wasm32-wasip1` (needs `rustup target add wasm32-wasip1`;
Rust 1.97 is installed in the sandbox; crates.io is reachable). Plain exported functions + JSON, no wasm-bindgen
(`wasm32-unknown-unknown` pulled wasm-bindgen in through zip → getrandom; on wasip1 getrandom uses WASI `random_get`).
Exports `sheet_read`, `csv_read` (delimiter sniffing over the first 50 lines), `xlsx_write` (bold frozen header +
autofilter, numeric text → numbers except leading-zero codes, column widths; a date in the form printed `{ date, format, shown }`; since
28 Nov 2026 a number in a number format `{ num, format, bold, shown }` and text in bold `{ text, bold }` — SliceDiceGrapher's pivots),
`csv_write`. Dates → ISO text; Excel
time-only cells → `hh:mm:ss`; ODS durations → `h:mm:ss`; encrypted workbooks and empty files get clear messages;
hidden sheets flagged. Imports only WASI random/clock/environ/fd_write/proc_exit (the browser shim and the unit
harness both implement a real clock). ~1.4 MB, loaded only by the PC-only `sheet` tab. Tests `tests/unit/sheet.test.mjs`
(33, real files from python-calamine's test data in `tests/fixtures/sheets/`).

### 5.1g audio → `src/wasm/bin/audio.wasm`
`ZIG=… wasm/audio/build.sh`: downloads `lame_4.0.orig.tar.gz` from the Ubuntu archive (lame.sourceforge.io is not
reachable from the sandbox; SHA-256 `3df5124d…` from Ubuntu's signed `lame_4.0-1.dsc`; LAME 4.0 = upstream release
of 2026-07-11), uses our `wasm/audio/lame-config.h` (from LAME's own configure run as a cross build), compiles
`libmp3lame/*.c` (no frontend, decoder, NASM or SSE) + `audio.c` with `-O2 -msimd128`, exports every `API a_*`.
~253 KB. TS wrapper `src/wasm/audio.ts` (`bindAudio`), worker `src/workers/audio.worker.ts`, client
`src/lib/audio-client.ts` (`audio(op, …)`, tracked worker). Tests `tests/unit/audio.test.mjs` (35: WAV bytes — every
16-bit value back as it was under both browsers' rules, peaks, resampler pass band + alias rejection, scale and mix, MP3
frame chain + Info/Xing tag). The WSOLA time stretch is gone (Nov 2026: Signalsmith Stretch, tab 145).

### 5.1h rnnoise — no longer ours (Jitsi's build since Nov 2026)
The Noise Remover runs `@jitsi/rnnoise-wasm` (docs/WASM-AUDIT.md, tab 144). What stays is the **native reference**:
`bash scripts/make-rnnoise-reference.sh` fetches `rnnoise_0.2+ds.orig.tar.xz` from the Ubuntu archive (xiph.org is
blocked in the sandbox; Debian's repack of upstream 0.2 incl. the trained model, SHA-256 `db2718ee…` from the signed
.dsc; model version `0b50c45` checked), compiles it with the system's cc as the release's configure would
(`-DDISABLE_DEBUG_FLOAT`: the 8-bit weights) on the generic C path (`-U__SSE2__ …`, as every WebAssembly build) —
`scripts/rnnoise-ref/os_support.h` supplies the `OPUS_CLEAR` macro that path includes but the release does not ship —
and runs `scripts/rnnoise-ref/driver.c`. **To update:** a newer `@jitsi/rnnoise-wasm`; if it carries another RNNoise,
point the script at that release and run both suites.

### 5.1i espeak → `src/wasm/bin/espeak.wasm`
`ZIG=… wasm/espeak/build.sh` (also needs gcc, make, autoconf, automake, libtool, pkg-config): downloads
`espeak-ng_1.52.0+dfsg.orig.tar.gz` from the Ubuntu archive (SHA-256 `d2a886ba…` from the signed .dsc); a **native**
build compiles `phontab/phonindex/phondata/intonations` and `en_dict`; a Python step turns them + `lang/gmw/en(-US)`
into C arrays (`espeak_data.c`, voice paths lower-cased as eSpeak looks them up); `memfs.h` (force-included) sends
`fopen` to `es_fopen` and the build points `GetFileLength`'s `stat` at `es_stat` — both served from memory with musl's
`fmemopen`; `tmpnam` is stubbed (WASI has none); our `config.h`. Glue: `es_init` (voice gmw/en-us), `es_voice`,
`es_phonemes(text, 0|1)` (mode 1 = `TranslateClauseWithTerminator`, as piper-phonemize). ~1.2 MB. **WASI note:** this is
the first module that links wasi-libc's pre-open scan: `fd_prestat_get` must answer EBADF (8), not ENOSYS, or start-up
aborts with exit 71 — fixed in `src/wasm/wasi.ts` and the unit harness.

### 5.1j whisper — removed (owner, 20 Nov 2026)
Speech to Text and our whisper.cpp 1.8.3 build (`wasm/whisper`, `src/wasm/bin/whisper.wasm`) were removed at the owner's
word to make room on the site; the last commit that has them is `f1e9f21` (`git show f1e9f21:wasm/whisper/build.sh`).
**Big models** (still supported by `scripts/fetch-assets.mjs`): `scripts/assets.json` entries with `"split": N` are
verified, then stored as `<name>.0 … .k` (≤ N bytes) + `<name>.parts.json` (sha256, size, part sizes) and the whole file
removed, so no deployed file exceeds 100 MB.

### 5.1k jq → `src/wasm/bin/jq.wasm`
`ZIG=… wasm/jq/build.sh`: downloads `jq_1.8.2.orig.tar.gz` from the Ubuntu archive (github.com is blocked in the sandbox;
SHA-256 `71b8d6e8…`), configures with a zig cc wrapper (`-D_WASI_EMULATED_SIGNAL/PROCESS_CLOCKS/MMAN`), builds the
bundled oniguruma, decNumber and libjq, and links `glue.c` as a reactor (`jq_run(filter, input, len, flags, args_json)`:
flags = -r -c -s -n -S --tab -j -a -R -e; one input source shared by the main loop and `input`/`inputs` through
`jq_set_input_cb`; `$ARGS` built like main.c; exit codes 0 / 2 bad input / 3 compile / 5 runtime, halt_error's code).
~0.96 MB. Wrapper `src/wasm/jq.ts`; e2e compares outputs with the native jq.
**Local time:** wasi-libc has no time zones, so `localtime` and `strflocaltime` answered in UTC. `wasm/jq/hosttz.c`
(the same mechanism as CPython's, §5.1m): jq is compiled with `-Dlocaltime_r=supertools_localtime_r
-Dmktime=supertools_mktime -Dtimegm=supertools_timegm`; the first two ask the host (`supertools.tz_info`, answered by
`tzInfoImport` in `src/lib/tzinfo.ts`: the browser's zone through Intl, tzdata's abbreviations from
`src/lib/tzabbr.json`, fetched by the jq worker the first time a filter mentions local time); the third names the UTC
zone "GMT" for `%Z`, as glibc — and so the jq command line — does. The host resolves a wall-clock reading as glibc's
mktime does: it starts from the offset of its last answer (a reading that exists twice therefore depends on the
conversions before it, as on the desktop; a new run starts clean), and a reading that does not exist lands after the
gap (02:30 → 03:30; with an explicit daylight flag, on the side the flag does not name). Limits: abbreviations before
1970 are outside the table (the offset is printed, "+0553" where tzdata says "LMT").
**Tests:** `tests/unit/jq.test.mjs` (4,990): the jq manual's examples, **the native jq 1.8.2** for 4,903 filter ×
option × input cases (`tests/fixtures/jq/reference.json`, `scripts/make-jq-reference.mjs`) and for **891 local-time
cases in 27 zones** (`tests/fixtures/jq/localtime.json`, `JQ=/path/to/jq-1.8.2/jq node scripts/make-jq-localtime.mjs`);
e2e `tests/e2e/jq.e2e.mjs` (68, four browser time zones).

### 5.1l graphviz → `src/wasm/bin/graphviz.wasm`
`ZIG=… wasm/graphviz/build.sh` (≈ 4 min; needs a host C/C++ compiler, make and patch): **Graphviz 16.1.0** from the
project's own release archive (gitlab.com, package "graphviz-releases"; SHA-256 as published next to it — the archive
ships the generated parsers, so no bison / flex / cmake) and `expat_2.9.0.orig.tar.gz` from the Ubuntu archive (SHA-256
from the signed .dsc). Steps: our two patches are applied; a **native** autotools build of that source (without GTS,
Pango, zlib …; static) gives the exact list of sources per library and leaves the **reference tool**
`$WORK/native/cmd/dot/dot_static` (WORK defaults to /tmp/graphviz-build); the same files are compiled for wasm32-wasi
with our `config.h`, `expat_config.h`, `compat.h` (force-included: prototypes wasi-libc lacks — an implicit declaration
gets the wrong wasm signature and traps) and `fstreamshim.h` (VPSC's debug log stream); `cxxabi_stubs.c` (throw =
abort; flockfile no-op). Plugins are linked statically (`lt_preloaded_symbols`).
**Our changes (each file says why):**
- `storeline.patch` (lib/common/labels.c, one line): a label whose first line is empty left a text span
  uninitialised; freeing the label then called whatever stood in its `free_layout` — the native tool survives by luck
  (valgrind shows the read), every WebAssembly build traps. Worth reporting upstream.
- `triangulation.patch` + `st_delaunay.h`: lib/neatogen/delaunay.c gets a third branch beside "GTS" and "nothing" that
  takes the Delaunay triangulation from our C port of **Delaunator 5.1.0** (ISC) with the `orient2d` of
  **robust-predicates 3.0.3** (Unlicense); overlap.c, adjust.c and sfdpinit.c accept it where they ask for GTS → prism
  overlap removal and sfdp's smoothing. The port makes the arrays the original makes for every input (unit suite,
  against the npm package). Against a native Graphviz built with GTS, on 449 graph files: sfdp 447 identical, neato +
  prism 442, fdp + prism 432, twopi 382, circo 359 (points on one circle have more than one triangulation).
- `qsort.c` (glibc's merge sort: equal elements keep their order — Graphviz's comparison functions call different
  elements equal, and the order decides which layout is drawn) and `rand.c` (glibc's `rand()`; sfdp's starting
  positions): with them the module draws what `dot` draws on Linux.
- `-UNDEBUG` (**zig cc defines NDEBUG by itself at -O2**): the assertions stay in, as in the tool; a failed one is a
  trap at that check instead of a run with a null pointer, which WebAssembly does not notice. `-ffile-prefix-map`
  keeps the build directory out of the messages (and of the module).
- `glue.c`: `gv_layout(src, engine, index)` (several graphs in one text, read a line at a time like dot; the graph's
  own `layout=`; `charset` → UTF-8; messages with the line of the whole text), `gv_format(format)` any number of
  times on one layout (a failed format's job is cleared — Graphviz would run it again and end in exit(1)),
  `gv_done`, `gv_count`, `gv_engine`, `gv_version`, `gv_render` (the three in one); a fresh GVC context per graph;
  the "textlayout" plugin that asks the import `supertools.text_width(family, weight, style, stretch, size, text)`
  (a negative answer = Graphviz's own tables); for the tests `gv_delaunay`, `gv_rand`, `gv_sort_pairs`.
**Tests:** `tests/unit/graphviz.test.mjs` (686): 3,464 drawings of the native tool (240 graph files of the Graphviz
sources and 200 hazard graphs × 8 engines; `scripts/make-graphviz-reference.mjs`, `tests/lib/graphviz-ref.mjs`), the
triangulation against Delaunator and exact arithmetic, `rand()` against glibc's values, qsort against a stable sort,
prism against geometry, the measuring import against what the SVG says. Text measuring in a real browser is the e2e
suite's. **Do not install libgts-dev expecting the reference tool to change:** build.sh passes `--without-gts`.
Licences of what is compiled in: Graphviz EPL-2.0, Expat MIT, Delaunator ISC, robust-predicates Unlicense (public
domain); the two glibc routines are written anew from the published algorithm (no glibc code).

### 5.1m python → `src/wasm/bin/python.wasm` + `python314.zip`
`ZIG=… wasm/python/build.sh` (≈ 12 min on 4 cores; host C compiler, make, xz, patch): CPython 3.14.8, zlib 1.3.2, SQLite 3.54.1,
bzip2 1.0.8 and xz 5.8.4 from the Ubuntu archive, tzdata 2026.6 and the regex module 2026.11.19 from PyPI (all SHA-256 pinned).
**sqlite3, bz2 and lzma** (owner, 28 Nov 2026: "finish off the small choices" — the offer of 20 Nov): SQLite's amalgamation made by its
own build (its Jim Tcl — no Tcl needed) and compiled twice, for wasm32-wasi and natively (the native Python that makes the tests'
reference runs the same SQLite and options; liblzma too, so a compressor writes the same bytes); WASI has no file locking, mmap or
threads, so SQLite opens files with its `unix-none` VFS (one program, an in-memory file system), no WAL (`journal_mode=WAL` stays
"delete"), temporary tables in memory, single-threaded (`sqlite3.threadsafety` 0), FTS3/4/5, R-tree, maths functions and dbstat in,
local time from the host (as CPython's); `dbm` and `shelve` use `dbm.sqlite3`, as on a desktop. Configure's link checks add
`-lsqlite3`, so each library is named by its folder (`-L… -lsqlite3`) — an archive alone left `_sqlite3` "missing". +1.9 MB. A native CPython is built first (the cross build's "build Python"),
then CPython's **own** WASI configuration (`Tools/wasm/wasi/config.site-wasm32-wasi` + our `config.site.extra`: no
socket module; functions zig's wasi-libc declares but lacks) with zig cc (a wrapper drops `--stack-first`, which zig
rejects). `wasi_start.c` (linked in through LIBS, constructors): links the main thread into musl's thread list — zig's
single-threaded libc leaves it NULL and `pthread_key_delete` then loops forever at interpreter exit — and `chdir($PWD)`
(wasi-libc starts in "/"). Upstream sources unmodified apart from the changes listed below. The stdlib is compiled to .pyc by the same CPython version and
zipped without tests/IDLE/Tk/venv/ensurepip/curses (+ tzdata for zoneinfo, + `wasm/python/lib/*.py`); CPython finds `/lib/python314.zip`
on its default path. Our WASI host's `poll_oneoff` now honours the clock id (time.sleep uses absolute monotonic
deadlines).
**Our changes to CPython (Nov 2026 bug hunt; all in `wasm/python/`, applied by build.sh):**
- `stack-guard.patch` (ceval / pystate headers): CPython 3.14 watches the address of the C stack, but WebAssembly has
  two stacks and the browser's own (≈ 1 MB, unreachable from wasm) overflows first — "Maximum call stack size
  exceeded" killed the run. Every recursion check site now pads the linear-memory stack (`SUPERTOOLS_STACK_PAD=512`,
  eval loop `SUPERTOOLS_EVAL_PAD=384`, budget `SUPERTOOLS_C_STACK=580000`), so nested C calls end in Python's own
  `RecursionError: Stack overflow` (measured in Chromium: `__repr__` / `__eq__` ≈ 300 levels, json / repr of nested
  lists ≈ 1,000, pickle ≈ 460, sorted(key=…) ≈ 140; plain Python recursion, generators and deepcopy are not limited).
- `patch-stdlib.py` (on the copy of Lib/ that is zipped): **functools.lru_cache / cache use the pure-Python wrapper**
  (through the C one a cached recursive function stopped at 241 levels; now it nests no C calls) — and
  `lib/sitecustomize.py` starts every program with **recursion limit 2000** (the wrapper costs a frame per level, so
  memoised recursion reaches the depth it reaches on a desktop); **hashlib.pbkdf2_hmac** has CPython 3.11's Python
  fallback again (CPython ≥ 3.12 takes it from OpenSSL only; no OpenSSL here; `scrypt` stays absent).
- `lib/_socket.py` (stand-in: constants and helpers exist, opening a connection raises OSError "there is no network
  here") — without it `import socket` failed and with it asyncio, doctest, pdb, logging.handlers, email.utils,
  http.client, urllib.request; `lib/_superutils_asyncio.py` + `sitecustomize.py`: an asyncio event loop without
  sockets and threads (to_thread / run_in_executor run inline). `pydoc_data` (help("if")) and `dbm.dumb` (shelve) are
  kept in the zip.
- **Local time:** wasi-libc has no time-zone database. `wasi_start.c` renames `localtime_r` / `mktime`
  (`-Dlocaltime_r=supertools_localtime_r …`) to versions that ask the host (`supertools.tz_info` import, answered by
  `src/lib/tzinfo.ts`): the offset at a moment comes from the browser's Intl; tzdata's abbreviation and daylight flag
  from **`src/lib/tzabbr.json`** (`python3 scripts/make-tzabbr.py`, generated from the tzdata inside python314.zip:
  per zone "offset/isdst=NAME …" newest first, plus the periods in which the simple rule — daylight = the larger of
  the year's two offsets — is wrong, e.g. Moscow 2011, Lisbon 1996). The Python worker fetches the table with the
  interpreter. **Run make-tzabbr.py again after every rebuild of python314.zip with another tzdata.**
- **The regex module** (mrab-regex 2026.11.19, Apache-2.0 AND CNRI-Python; the Regex Tester's "Python (regex module)" and
  `import regex` in the Python tab): its C extension is compiled in as the built-in module `_regex` (`Modules/Setup.local`
  written before configure — a WebAssembly program cannot load an extension from a file, and makesetup cannot give a
  built-in a dotted name); its package is zipped with `regex_ext.py` as `regex/_regex.py`, which hands the package the
  built-in module. **`regex-wasm.patch`:** five functions were declared with fewer parameters than CPython calls them
  with (two getters, three METH_NOARGS methods); native code does not notice, WebAssembly traps on the indirect call —
  Pattern.groupindex, pickling, Match.capturesdict(), allcaptures(), allspans() (the unit suite calls each; worth
  reporting upstream). +0.8 MB.
- Absent, with a hint in the tab (`src/lib/python-hints.ts`): ctypes, curses, readline, compression.zstd, ssl,
  tkinter, turtle, mmap, fcntl, termios, pwd, grp, resource, syslog, venv, ensurepip (the unit suite checks that this
  list is exactly what fails to import); threads, processes, the network.
**The tab (`src/tools/software/python.ts`, worker `src/workers/python.worker.ts`):** output pane `src/lib/termtext.ts`
(a text model + a view drawn once per frame: \r / \b / ESC[K / clears / ANSI colours as a terminal shows them; the
last 600,000 characters on screen, of one line at most 200,000; Copy and Save output give everything); the worker
sends every write at once at a human pace, a flood in pieces a millisecond apart, and what is waiting at any system
call (`onCall`); stdin is handed over a line at a time and a line that answers a prompt is echoed (`stdinLines`,
`onStdinRead`); limits 32 MB of output / 30 minutes (`onAbort`); hints for errors particular to the tab; Enter keeps
the indentation; "All as .zip" for written files.
**Tests:** `tests/unit/python.test.mjs` (223) — 92 programs (`tests/fixtures/python/cases/*.py`: language, standard
library, uncaught errors, input, files, asyncio, local time in 20 zones; `datastores.py` — sqlite3 (types, errors, transactions,
functions of one's own, a database file's size and bytes, backup, serialize, FTS5 / FTS4 / R-tree, dbm and shelve, local time in four
zones), bz2 and lzma (the bytes they write at each level and check, streams made by the system's xz and bzip2 programs, files,
tarfile, zipfile, shutil)) must print what **native CPython 3.14.8**
prints, byte for byte on stdout and stderr (`tests/fixtures/python/reference.json`, made with the build's own native
interpreter: `$WORK/native/python scripts/make-python-reference.py`); local time against the zone files inside the
build for 51 zones × 575 moments; nested-call table; RFC 6070; host options; hints. `tests/unit/termtext.test.mjs`
(61, incl. 3,000 random streams against a cell-by-cell terminal). e2e `tests/e2e/python.e2e.mjs` (90).

### 5.1n geo → `src/wasm/bin/geo.wasm`
`ZIG=… wasm/geo/build.sh`: downloads `proj_9.9.0.orig.tar.gz` from the Ubuntu archive (SHA-256 `791a0610…` from the
signed `proj_9.9.0-1.dsc`), takes **only** `src/geodesic.c` and `src/geodesic.h` — Charles Karney's C implementation
of GeographicLib's geodesic routines, version 2.2.0, MIT, which PROJ ships unmodified — and compiles them with
`glue.c` as a reactor (53 KB with the codes below; 36 KB without). **Since 10 Dec 2026 also the DIGIPIN & Plus Codes tab's codes:** Google's
Open Location Code in C (`wasm/geo/olc/`: olc.c, olc.h, olc_private.h of github.com/google/open-location-code, Apache-2.0, kept exactly as fetched —
their SHA-256 checked by the build, `olc/README.md`), compiled from a copy whose two `floorl(degrees × precision)` are made `olc_exact_floor(…)`
(`olc_exact.h`: the product worked out exactly — the double's 53-bit significand times the precision in 128-bit integers — and floored, unless the
cell edge above it is stored as this very double: the typed decimal was the edge); and `codes.c`: India Post's DIGIPIN ported line for line
(`g_dp_encode`, `g_dp_decode` with the cell after each character) and the Plus Codes' glue (`g_olc_encode`, `g_olc_decode`, `g_olc_kind`,
`g_olc_shorten`, `g_olc_recover`, `g_olc_integers`; strings through `g_str()`, numbers through `g_box()`), which works around two faults of olc.c (a
longitude of exactly −540° …; a 15-digit code shortened). `-ffp-contract=off`. Bindings `digipin`, `digipinCell`, `plus`, `plusCell`, `plusKind`,
`plusShorten`, `plusRecover`, `plusIntegers` in `src/wasm/geo.ts`; tests `tests/unit/digipin.test.mjs` (55: Google's test data, Google's Python
`openlocationcode` 1.0.1 — `python3 -m venv V && V/bin/pip install openlocationcode==1.0.1`, `V/bin/python -I scripts/make-plus-reference.py` —
and India Post's own `digipin.js`). **To update the Plus Codes:** the three files from the repository again, their SHA-256 in `olc/README.md` and
`build.sh`, check the two `floorl` lines are still there, build, the reference script, both suites. Exports: `g_inverse(lat1, lon1, lat2, lon2)` fills a static buffer (`g_out()`): metres
along the geodesic on WGS-84 (a = 6,378,137 m, 1/f = 298.257223563), the azimuths at both ends (−180 … 180), metres
and bearing on a sphere of the mean radius 6,371,008.8 m (haversine), latitude and longitude half-way
(`geod_direct` at half the distance); `g_version()`. No allocation, no imports beyond the WASI start-up. Wrapper
`src/wasm/geo.ts` (`bindGeo`, bearings turned to 0 … 360). Tests `tests/unit/geo.test.mjs` (69): 437 pairs within
20 nm of Karney's Python implementation (`tests/fixtures/geo/reference.json`; 352 of them confirmed there with
Vincenty's formula in mpmath), the example of geodesic.h (JFK → Changi 15,347,512.94 m), a quarter of the equator,
half a meridian, the date line, there and back. **To update:** a newer PROJ release in build.sh (URL + SHA-256
from its .dsc), check the version line, `python3 scripts/make-geo-reference.py`, both suites.

### 5.1o textkit → `src/wasm/bin/textkit.wasm` + `textkit-diff.wasm` + `textkit-lorem.wasm` + `textkit-tokens.wasm` (Rust)
`wasm/textkit/build.sh` builds the crate twice with `cargo build --release --locked --target wasm32-wasip1
--no-default-features --features <f>` (no zig needed): feature `text` → **textkit.wasm** (Word Counter, Case Converter,
line lengths), feature `diff` → **textkit-diff.wasm** (Text Diff; built with `opt-level = "s"`: the `similar` crate is
generic over every token type and algorithm — 0.71 MB instead of 0.9). Feature `lorem` → **textkit-lorem.wasm** (Lorem Ipsum, also
`opt-level = "s"`, 0.13 MB): `src/lorem.rs` on the **`lipsum` crate 0.9.1** (MIT) — `tk_lorem(unit, n, classic, seed32)` →
`{ paragraphs: [...], sentences, words }` (unit 0 paragraphs, 1 sentences, 2 words). The two texts are the crate's
own constants, cleaned and learned as circles (see §3 "Lorem Ipsum"). Feature `tokens` → **textkit-tokens.wasm** (PDF Compare,
`opt-level = "s"`, 0.20 MB): `src/tokens.rs` — `tk_tokens(a, lenA, b, lenB, limit_ms)`, each list one token a line →
`{ same, removed, added, approx, changes: [[start in a, tokens of a, start in b, tokens of b], …], moves: [[i, j, exact], …] }`
(see §3 "PDF Compare"); a module of its own so that the Text Diff does not carry the patience algorithm. Dependencies (crates.io, pinned by
`Cargo.lock`): **`unicode-segmentation` 1.13.3** (MIT / Apache-2.0; Unicode 17.0) and, for `diff`, **`similar` 3.2.1**
(Apache-2.0). `src/diff.rs`: `tk_diff(a, lenA, b, lenB, mode, limit_ms)` → JSON — mode 0 lines:
`{ added, removed, same, approx, rows: [[kind, lineA, lineB, [[marked, text], …]], …], unified, endA, endB }`, mode 1
words / 2 characters: `{ …, spans: [[kind, text], …] }` (kind 0 same, 1 only in the original, 2 only in the changed
text); mode 3 side by side (to-do #35): mode 0's answer with `rows` of `[0, lineA, lineB, parts]`, `[1, lineA, 0, parts]`,
`[2, 0, lineB, parts]` and `[3, lineA, lineB, partsA, partsB]` — a removed and an added line in one row (`pair_lines`: §3
"Text Diff", side by side); `approx` = the time limit ended the search for the line diff (not the marking or the pairing). Wrapper `src/wasm/textdiff.ts`. Our code
(`src/lib.rs`, ~250 lines): `tk_stats(text, len)` → JSON in `tk_out_ptr()` / `tk_out_len()`:
`{ words, chars, noSpace, sentences, paragraphs, lines, wordChars, bytes, top: [[word, count], …] }`; `tk_alloc` /
`tk_free`. The rules are those of §3 "Word Counter". `src/case.rs` (~260 lines): `tk_case(text, len)` → a JSON array
of the thirteen conversions of §3 "Case Converter", in the order of `CASE_NAMES` (`src/lib/caseconv.ts`). `tk_line_lengths(text, len)`
→ a JSON array: the characters of every line (Line Tools, "By length"). `tk_clusters(text, len)` → a JSON array: the length in
UTF-16 units of every character a reader sees, in order (Fancy Text cuts its own string with them). Speed: plain ASCII is counted without the segmenter (between
two ASCII characters there is always a cluster boundary, except inside CR LF); a stretch around other characters
goes to the crate. No imports beyond the WASI start-up. Wrapper `src/wasm/textkit.ts` (`bindTextkit`, `textkit()`).
**To update:** `cargo update -p unicode-segmentation` in `wasm/textkit`, build, run `node tests/unit.mjs wordcount`
— the comparison with ICU needs a Node whose `process.versions.unicode` equals the crate's Unicode version (the
suite says so when it has to skip it).

### 5.1p regexgo → `src/wasm/bin/regex-go.wasm` (Go)
`bash wasm/regexgo/build.sh` (needs Go ≥ 1.21; built with 1.24.7): `GOOS=wasip1 GOARCH=wasm go build -trimpath
-ldflags="-s -w -buildid="` of `wasm/regexgo/main.go` — Go's own regexp package as a WASI command run by
`src/lib/terminal/wasi.ts`: the request on stdin as "<byte length>:<bytes>" fields (pattern, flags, text, a replacement
or not, the replacement, every match, shown, counted), the answer as JSON on stdout (UTF-8 byte offsets of
FindAllStringSubmatchIndex, SubexpNames, ReplaceAllString or one Expand, the compile error with the pattern as typed).
No encoding/json on purpose (2.6 MB without it, 3.6 MB with it). The same source built natively is the reference of
the unit suite (`scripts/make-regex-reference.py`). **To update:** a newer Go, build.sh, the reference script, both suites.

### 5.1q posixre → `src/wasm/bin/posix-re.wasm`
`ZIG=… bash wasm/posixre/build.sh`: `grep_3.12.orig.tar.xz` from the Ubuntu archive (SHA-256 `2649b27c…` from the signed
`grep_3.12-1.dsc`); compiles its `lib/regex.c` (which includes regcomp.c, regexec.c, regex_internal.c — gnulib's regex,
the same code as glibc's) and `lib/malloc/dynarray_*.c` with `wasm/posixre/config.h` (GNU's own `config.hin` first —
its `_GL_ATTRIBUTE_*` blocks —, then what configure would find in wasi-libc; no GNULIB_LOCK: single-threaded) and
`glue.c`: `px_run(pattern, len, text, len, flags, shown, counted)` — regcomp with REG_EXTENDED (+ REG_ICASE, REG_NEWLINE)
in the C.UTF-8 locale, the walk of GNU sed's s///g with REG_STARTEND (the text before the start stays visible to \b and
back-references), JSON of UTF-8 byte offsets in `px_out()`. Stripped, 112 KB. **To update:** a newer grep source in
build.sh (URL + SHA-256 from its .dsc), the reference script (glibc's regex is the reference), both suites.

### 5.1r javaregex → `src/wasm/bin/java-regex.wasm` + `src/lib/regex/teavm-runtime.js`
`bash wasm/javaregex/build.sh` (≈ 1 min; needs `apt install openjdk-21-jdk-headless openjdk-21-source` — the same version,
because the unit suite's reference is that JDK's own java.util.regex — Maven and python3; TeaVM 0.16.0 comes from Maven
Central). Steps: **`prepare.py`** writes the sources: OpenJDK's `java/util/regex/*` and `jdk/internal/util/regex/Grapheme`
from the JDK's `src.zip` as `ojdk.util.regex` / `ojdk.internal.regex` (TeaVM has its own `java.util.regex` — Apache
Harmony's — which must not be the one compiled), the JDK's `java.lang.Character` with `CharacterData*` and `CharacterName`
as `ojdk.lang` (so `\p{…}`, case folding and `\N{…}` answer from the JDK's Unicode 15.0 tables, not TeaVM's), our glue
(`java/superutils/`: `RegexRun` — the run, shared with the native reference `Native` —, `Main` with the one `@JSExport`,
`Norm`, `Support`) and three generated classes: `Version`, `UniNameData` (the JDK's `uniName.dat`, 157,710 bytes, in
string constants — TeaVM loads no class-path resources) and `CombiningClass` (the JDK's canonical combining classes,
dumped by `Dump.java` from `sun.text.Normalizer`, for CANON_EQ). Its changes to OpenJDK's code are exact replacements
that must apply (`PATCHES`): VM annotations, the CDS archive and constant descriptors left out, `java.text.Normalizer` →
the browser's `String.prototype.normalize` through a JSO class (decompositions of assigned characters never change),
`ArraysSupport` → `Support`, `Class.getPrimitiveClass`, `sun.nio.cs`, the old `String(byte[], hibyte, …)` constructor,
and **`Pattern.namedGroups()` without `Map.copyOf`**: TeaVM's empty immutable map takes a remainder by its size in
`get()` and traps (`${x}` with no such group — found by the unit suite). **Maven** runs TeaVM (`pom.xml`, target
WEBASSEMBLY_GC). **`patch-runtime.py`** turns TeaVM's runtime (`wasm-gc-module-runtime.js` from teavm-core) into
`src/lib/regex/teavm-runtime.js` **without code made from strings**: TeaVM's JSO glue is made with the Function
constructor (eval — refused by a CSP without 'unsafe-eval'); each such place is a closure now, the one `@JSBody` script
TeaVM's classes ask for (`return str;`) is in a table, and the build fails if any `new Function` / `eval(` is left.
Note: TeaVM traps on an integer division by zero where Java throws ArithmeticException; `java.ts` gives a new instance
after any trap, and after a stack overflow (said in Java's words). WebAssembly GC needs Chrome 119+ (the tab is PC only).
**To update:** a newer JDK 21 source (apt), or TeaVM (`teavm.version` in `pom.xml`): build.sh, then the reference script
(`python3 scripts/make-regex-reference.py`), both suites; a patch that no longer applies names itself.

### 5.1s dotnetregex → `public/engines/dotnet-regex/_framework/`
`bash wasm/dotnetregex/build.sh` (≈ 1 min; needs `apt install dotnet-sdk-10.0` and nuget.org): `dotnet publish` of
`DotnetRegex.csproj` (`Microsoft.NET.Sdk.WebAssembly`, browser-wasm — no workload: Microsoft's prebuilt runtime from the
NuGet runtime pack) in a copy under `$WORK`, the `_framework` folder copied as it is to `public/engines/dotnet-regex/`
(committed: `dotnet.js` loads its siblings by name, so the files are served as published and the worker imports
`engines/dotnet-regex/_framework/dotnet.js` by its address). `RegexRun.cs` is the run (shared with the native reference
`native/`), `Exports.cs` its one `[JSExport]`. Trimmed; `UseSystemResourceKeys=false` (a trimmed build keeps only the
resource keys of its messages: "MakeException, (, 1, InsufficientClosingParentheses" instead of .NET's words);
`InvariantGlobalization` (the reference runs invariant too). **In a worker:** `dotnet.js` treats a worker as its
"sidecar" only when the worker has no `onmessage` handler — the regex worker has one, and `dotnet.create()` then waits
for ever after loading the assemblies; `src/lib/regex/dotnet.ts` sets `globalThis.dotnetSidecar = true` first. The
runtime's one Function constructor is in the debugger protocol's `callFunctionOn` (runs only with a .NET debugger
attached). **To update:** a newer `dotnet-sdk-10.0` (apt), build.sh, the reference script, both suites.

### 5.1t article → `src/wasm/bin/article.wasm` (Rust)
`bash wasm/article/build.sh` = `cargo build --release --locked --target wasm32-wasip1` (no zig): **dom_smoothie 0.20.0** (MIT,
crates.io, pinned by `Cargo.lock` with dom_query 0.30, html5ever 0.40 …) and our three files — `xhtml.rs` (the writer of the
article's XHTML and its text), `mhtml.rs` (MIME: headers unfolded, parameters, multiparts nested, base64, quoted-printable,
RFC 2047 words), `webarchive.rs` (the bplist00 format: objects, offset table, trailer; bounds-checked). Exports: `ar_read(html,
len, url, ulen, flags)` (flags 1 = the whole page, 2 = strict visibility) → JSON (the metadata, `xhtml`, `text`, `words`,
`images`, `dropped`, `readable`); `ar_mhtml` / `ar_webarchive(bytes, len)` → JSON of the parts and their bytes in `ar_blob_ptr()` /
`ar_blob_len()`; `ar_alloc` / `ar_free` / `ar_out_ptr` / `ar_out_len` / `ar_blob_free`. `panic = "abort"`: a panic is a trap,
the binding's engine is made again (`lazyEngine`). **To update:** `cargo update -p dom_smoothie` in `wasm/article`, build.sh,
`node scripts/make-article-mhtml.mjs` only if the pages change, both suites; Mozilla's own test pages (`git clone --depth 1 --branch
0.6.0 https://github.com/mozilla/readability`, test/test-pages) for a measure of the words kept.

### 5.1u hunspell → `src/wasm/bin/hunspell.wasm`
`ZIG=… bash wasm/hunspell/build.sh` (≈ 1 min): `hunspell_1.7.6.orig.tar.gz` from the Ubuntu archive (SHA-256 `4fa9c52a…` from the signed
`hunspell_1.7.6-3.dsc`); its time limits for suggestions (250 / 100 / 50 ms in `atypes.hxx`) made ten times as long — each line checked,
the build fails if Hunspell changes them —; its `std::ifstream`s replaced by `StdioStream` (`wasm/hunspell/stdio_stream.hxx`: C's stdio;
zig's C++ library for WASI has no file streams), which opens a file through `hunspell_open_file` — in the module the bytes handed over
with `hs_file` (fmemopen), in the reference `fopen`. `glue.cxx`: `hs_file` / `hs_unfile`, `hs_create(aff, dic)` (and the affix file's
REP lines kept for the order), `hs_add_dic`, `hs_spell`, `hs_suggest(h, word, ranked)`, `hs_freq(text)` (wordfreq's list for the order),
`hs_rank(h, word, list)` (the tests order what native Hunspell gave), `hs_add` / `hs_add_with_affix` / `hs_remove`, `hs_version`; words in
and out UTF-8. The script also builds **the native reference** from the same source, the same changes and `rank.hxx`
(`scripts/hunspell-ref/ref.cxx` → `$WORK/native/hsref`, 32-bit x86 with zig's C++ library, as wasm32 — Hunspell's word hash is a
`long`). **To update:** a newer Hunspell in build.sh (URL + SHA-256 from its .dsc), the time-limit lines, `python3
scripts/make-spell-reference.py`, both suites; new dictionaries: bump dictionary-en / dictionary-en-gb (`scripts/vendor.mjs` copies
them to `public/vendor/spell/`), `python3 scripts/make-spell-india.py`, the reference script, both suites.

### 5.1v vtracer → `src/wasm/bin/vtracer.wasm` (Rust)
`bash wasm/vtracer/build.sh` = `cargo build --release --locked --target wasm32-wasip1` (no zig): **vtracer 0.6.5** with **visioncortex 0.8.10**
(MIT OR Apache-2.0, crates.io, pinned by `Cargo.lock`) behind four plain exports (`wasm/vtracer/src/lib.rs`): `vt_alloc` / `vt_free`, `vt_trace(rgba,
w, h, color, cutout, mode, filter_speckle, color_precision, layer_difference, corner_threshold, length_threshold, max_iterations, splice_threshold,
precision)` → 0 and the SVG in `vt_out_ptr()` / `vt_out_len()`, or 1 and the message. WASI's random_get only (VTracer picks a key colour at random for
see-through pictures). 0.17 MB. **The reference:** the native command-line VTracer of the same version built on musl (`rustup target add
x86_64-unknown-linux-musl; cargo install vtracer --version 0.6.5 --target x86_64-unknown-linux-musl`, `$VTRACER`) — wasi-libc's maths functions are
musl's, so the two write the same SVG byte for byte. **To update:** bump the version in `Cargo.toml`, `cargo update -p vtracer`, build, rebuild the
reference with the new version, `node tests/unit.mjs vector`.

### 5.1w jpegcoef → `src/wasm/bin/jpegcoef.wasm`
`ZIG=… bash wasm/jpegcoef/build.sh` (seconds): `libjpeg-turbo_3.1.3.orig.tar.gz` from the Ubuntu archive (libjpeg-turbo.org's release; SHA-256
`3a13a5ba…` from Ubuntu's signed `libjpeg-turbo_3.1.3-4ubuntu2.dsc`); our `jconfig.h` / `jconfigint.h` for wasm32 (what CMake would write: no SIMD,
arithmetic decoding on, `SIZEOF_SIZE_T` 4) and `jversion.h` from its template; compiled: the decoder's sources as far as `jpeg_read_coefficients`
(jdapimin, jdtrans, jdinput, jdmarker, jdhuff, jdphuff, jdarith, jaricom, jcomapi, jerror, jmemmgr, jmemnobs, jdatasrc, jpeg_nbits, and the
8 / 12-bit wrappers the transcoder asks for) — no pixel is decoded — with `glue.c`: `jc_open(buf, len, max_px)` (2 when larger than the limit),
`jc_info` (components, sampling, each one's table in natural order, progressive, arithmetic, warnings), `jc_coefs`, `jc_ghost(c, q0, q1, err,
energy)` (each block's error at every quality, from the stored coefficients — exact, where decoded pixels are rounded and clipped), `jc_grid` (how
close the coefficients sit to each quality's grid), `jc_analyse` (the reading of both: an earlier save, its quality, the areas — its thresholds named
at the top of the file), `jc_msg`, `jc_close`, `jc_version`. libjpeg's `error_exit` writes its message and traps: the page makes a new instance
(`newJpegcoef`, one per file in the worker). Binding `src/wasm/jpegcoef.ts` (`bindJpegcoef`; `stdTable`, `tableQuality`). **Tests:**
`tests/unit/realcheck.test.mjs` — the tables and sampling as Pillow reads them, the coefficients turned back into pixels against MuPDF's decoding,
the same coefficients from a baseline and a progressive file (Pillow), libjpeg-turbo's own arithmetic-coded test image against its baseline one, a
damaged and a cut file. **To update:** a newer release in build.sh (URL + SHA-256 from its .dsc), build, `node tests/unit.mjs realcheck`, `node
scripts/measure-realcheck.mjs OUT` on `python3 scripts/make-realcheck-eval.py OUT` (the numbers of §3).

### 5.1x subsync → `src/wasm/bin/subsync.wasm` (Rust)
`bash wasm/subsync/build.sh` = `RUSTFLAGS="-C target-feature=+simd128" cargo build --release --locked --target wasm32-wasip1` at opt-level s (no zig;
`rustup target add wasm32-wasip1`): **Earshot 2.0.0** (MIT OR Apache-2.0; default features off, `std`: its WebAssembly SIMD path needs +simd128),
**chardetng 1.0.0** + **encoding_rs 0.8** (MIT OR Apache-2.0; WHATWG's index data BSD-3-Clause), **realfft 3.5.1** / **rustfft 6.4.1** (MIT OR Apache-2.0),
pinned by `Cargo.lock`, and ours — `formats.rs` (the five formats read, their times written back in place), `align.rs` (ffsubsync's alignment), `resample.rs`
(audio.wasm's windowed-sinc kernel, streamed), `vad.rs` (Earshot at 16 kHz: 256-sample frames → the 100-Hz signal), `json.rs`. Exports: `ss_parse(buf, len,
fps)` / `ss_write(buf, len, times, n, fps)` (the file's cues, encoding, warnings; the file with new times, `ss_clamped`), `ss_align(reference, n, cues, opts)`
(the offset, ratio, scores, every ratio tried, the split), `ss_ref_signal` (other subtitles as a signal), `ss_vad_new(rate)` / `ss_vad_push(h, pcm, frames,
channels, last)` / `ss_vad_signal(h, lag)` / `ss_vad_scores` / `ss_vad_free` (the voice detector fed in pieces), `ss_vad_frames` (16-kHz frames scored at
once, for the tests), `ss_rs_*` (the resampler alone), `ss_alloc` / `ss_free` and the out-buffer getters. 0.63 MB. **The references:** `scripts/earshot-ref`
(the same Earshot built natively: `cargo build --release --manifest-path scripts/earshot-ref/Cargo.toml`, its scores of `clip16k.wav`), and
`scripts/make-subsync-reference.py` in a venv of its own (`python3 -m venv $V && $V/bin/pip install ffsubsync==0.5.1 pysubs2==1.9.1`; run with
`$V/bin/python -I scripts/make-subsync-reference.py`: pysubs2's reading of every fixture, Earshot's signals through FFmpeg's resampler, ffsubsync's own
aligners on them → `tests/fixtures/subsync/reference.json`, `voice-*.u8`). **To update:** bump a crate in `Cargo.toml`, `cargo update -p <crate>`,
build.sh, the two references if Earshot changed, `node tests/unit.mjs subsync`, `node tests/e2e.mjs subsync`.

### 5.1e markdown → `src/wasm/bin/markdown.wasm`
`ZIG=… wasm/markdown/build.sh`: downloads the `cmarkgfm` 2025.10.22 sdist from PyPI (SHA-256 `5bec6100…`), which vendors
cmark-gfm 0.29.0.gfm.13 (latest upstream) plus its CMake-generated headers (`generated/unix`), and links all of
`src/*.c` (minus the CLI) + `extensions/*.c` + `glue.c` (`md_html(src, len, flags, &outlen)`: GFM tables,
strikethrough, autolinks, tag filter, task lists, footnotes; flags = smart punctuation, hard breaks; raw HTML and
unsafe URLs always suppressed). TS wrapper `src/wasm/markdown.ts`; tests `tests/unit/markdown.test.mjs` (25).

**Rebuild everything we compile ourselves:** `ZIG=/path/to/zig wasm/build-all.sh` (builds each module, then runs
the unit tests).

### 5.2 Image processing → `src/wasm/bin/imgproc.wasm`
Own C (`wasm/imgproc/imgproc.c`, and `wasm/imgproc/flatten.c` — the Book Page Flattener — which imgproc.c includes at its
end: it uses the component labeller; build.sh reads the exports of both files). `wasm/imgproc/build.sh` compiles with
`zig cc --target=wasm32-wasi -O3 -msimd128 -mexec-model=reactor`. TS wrapper `src/wasm/imgproc.ts` (`bindImgproc`; `imgproc(op, ...)` runs ops in `src/workers/imgproc.worker.ts`). Tests: `tests/unit/imgproc.test.mjs` (synthetic images, known answers). Ops: adjust (tone LUT + temp/tint/hue/sat/vibrance), Lanczos-3 resize (premultiplied), Gaussian blur, unsharp mask, rotate, bilateral, cartoon (XDoG + k-means), Kuwahara, sketch, watercolour, halftone, pixelate/blur rect, guided-filter alpha + composite, page detection, perspective warp, document enhance (colour/grey/B&W), histogram.

---

## 6. Vendored third-party code and models

npm packages (pinned in `package-lock.json`) are bundled by Vite or copied to `public/vendor/` by
`scripts/vendor.mjs` (runs automatically before `dev` and `build`).

| Package | Licence | Used by |
|---|---|---|
| openpgp | LGPL-3.0 | OpenPGP |
| @ffmpeg/ffmpeg, @ffmpeg/util, @ffmpeg/core | MIT / GPL-2.0+ (core) | FFmpeg |
| mupdf (Artifex, official wasm) | AGPL-3.0 | all PDF tools, Doc Scanner PDF output |
| @sqlite.org/sqlite-wasm 3.54.1-build1 (SQLite's official WebAssembly build, FTS5 in it) | SQLite: public domain; the package Apache-2.0 | SQLite Playground, PDF Library Search |
| fflate | MIT | EPUB zip (PDF → EPUB, Articles → Kindle); SliceDiceGrapher's Download all; the Social Media Sizer's .zip; Lecture Video → Slides' pictures |
| @perspective-dev/client 5.10.0, @perspective-dev/server 5.10.0 (Perspective — FINOS) | Apache-2.0 | SliceDiceGrapher (the pivots) |
| echarts 6.1.0 (Apache ECharts, with zrender) | Apache-2.0 (zrender BSD-3-Clause) | SliceDiceGrapher (the graphs) |
| *not a package — fetched by `scripts/fetch-drawio.mjs`:* draw.io 32.7.7 (draw.io Ltd / draw.io AG; draw.war of jgraph/drawio) | Apache-2.0 (the icons and stencils: not for use in or with Atlassian products; the templates CC BY 4.0; libavoid LGPL-2.1) — `public/drawio/LICENSE`, `README.txt`; not affiliated with draw.io (its trademark: the tab is "Diagram Editor") | Diagram Editor |
| *test only:* media.vsdx of the Python package vsdx 0.6.1 (a Visio drawing made with Visio) | BSD-3-Clause | the Diagram Editor's Visio file (`tests/fixtures/diagram/`) |
| @jsquash/jpeg (MozJPEG), /webp, /oxipng, /resize | Apache-2.0 (+ codec licences) | image encoders; resizing |
| @mediapipe/tasks-vision | Apache-2.0 | Passport |
| @tensorflow/tfjs-core, -converter, -backend-webgl, -backend-wasm (XNNPACK wasm), -backend-cpu | Apache-2.0 | Cartoonizer style transfer |
| tesseract.js, tesseract.js-core, @tesseract.js-data/eng, /fra, /spa, /deu | Apache-2.0 / MIT | OCR |
| zxing-wasm | MIT (zxing-cpp Apache-2.0) | QR |
| @zip.js/zip.js | BSD-3-Clause | Zip, Batch Images |
| 7z-wasm 1.2.0 (7-Zip 24.09) | LGPL-2.1 + unRAR restriction (the unRAR code may not be used to re-create RAR compression) | Create Zip, Extract Archive |
| @fontsource/anton (Anton font) | OFL-1.1 | Text on Image (meme style), Watermark |
| @fontsource/great-vibes, /dancing-script, /caveat | OFL-1.1 | Signature Maker (typed signatures) |
| @fontsource/literata (Literata, Google's reading typeface) | OFL-1.1 | Photo Dictionary cards |
| emojibase-data 18.0.0 (Unicode's emoji list with CLDR names and keywords; shortcodes of GitHub's gemoji and Slack's emoji-data) — a devDependency: `scripts/make-emoji-data.py` cuts it down to `src/lib/emoji-data.json`, which is what ships | MIT (the Unicode data: Unicode License v3) | Emoji & Symbols |
| onnxruntime-web 1.31.1 | MIT | Text-to-Speech (Kokoro, Piper), Doc Scanner (page finder), OCR and Photo Dictionary (the page finder; PaddleOCR) |
| scanic-ml 0.2.0 (DocCornerNet LEAN, the page-corner network; its own trimmed ONNX Runtime build is not used) | MIT | Doc Scanner |
| hash-wasm 4.13.0 | MIT | Hash / Checksum, HMAC Generator, TOTP, Password Hash Tool |
| pcre2-wasm 10.49.3 (PCRE2) | MIT (PCRE2: BSD-3-Clause WITH PCRE2-exception) | Regex Tester (PCRE2) |
| vscode-oniguruma 2.0.1 (Oniguruma) | MIT (Oniguruma: BSD-2-Clause) | Regex Tester (Ruby) |
| *built in:* Go's standard library (regexp, the runtime) in regex-go.wasm | BSD-3-Clause (the Go licence) | Regex Tester (Go) |
| *built in:* gnulib's regex (from GNU grep 3.12) in posix-re.wasm | LGPL-2.1-or-later | Regex Tester (POSIX ERE) |
| *built in:* regex 2026.11.19 (mrab-regex, PyPI) in python.wasm + python314.zip | Apache-2.0 AND CNRI-Python | Regex Tester (Python regex module), Python Scratchpad |
| *built in:* SQLite 3.54.1, bzip2 1.0.8 and liblzma (xz 5.8.4) in python.wasm (the modules sqlite3, bz2, lzma) | public domain (SQLite) / bzip2's BSD-style licence / 0BSD (liblzma) | Python Scratchpad |
| *built in:* OpenJDK 21's java.util.regex, java.lang.Character and its Unicode data (uniName.dat) in java-regex.wasm | GPL-2.0 WITH Classpath-exception-2.0 | Regex Tester (Java) |
| *built in:* TeaVM 0.16.0's class library in java-regex.wasm, and its WebAssembly GC runtime (`src/lib/regex/teavm-runtime.js`, patched) | Apache-2.0 | Regex Tester (Java) |
| .NET 10.0.15 runtime for browser-wasm and its libraries (System.Private.CoreLib, System.Text.RegularExpressions …), in `public/engines/dotnet-regex/` | MIT | Regex Tester (.NET) |
| libsodium-wrappers-sumo 0.8.4 (+ libsodium-sumo; libsodium 1.0.22 compiled to WebAssembly by its author) | ISC | Sodium Encrypt, Encrypted Share Link, Password Generator, Passphrase Generator |
| mediabunny | MPL-2.0 | Video Compressor, Audio Recorder (cut without re-encoding) |
| @mediabunny/aac-encoder 1.66.2 (FFmpeg's AAC encoder in WebAssembly) | MPL-2.0 (FFmpeg's code: LGPL-2.1) | Video Compressor, Slideshow, Screencast, YouTube Clip |
| @jitsi/rnnoise-wasm 0.2.1 (RNNoise 0.2 compiled to WebAssembly by Jitsi) | Apache-2.0 (RNNoise: BSD-3-Clause) | Noise Remover |
| signalsmith-stretch 1.3.2 (Signalsmith Stretch, WebAssembly + AudioWorklet) | MIT | Pitch & Speed |
| lcms-wasm 1.0.5 (Little CMS 2.16) | MIT | HEIC colours (Display P3 → sRGB) |
| *built in:* earshot 2.0.0 (pykeio's voice activity detector and its network), chardetng 1.0.0, encoding_rs 0.8.44, realfft 3.5.1, rustfft 6.4.1 in subsync.wasm | MIT OR Apache-2.0 (encoding_rs: also WHATWG's index data, BSD-3-Clause) | Subtitle Sync |
| *test only (pip, in a venv of its own):* ffsubsync 0.5.1, pysubs2 1.9.1 | MIT | the references of `tests/unit/subsync.test.mjs` (`scripts/make-subsync-reference.py`) |
| *built in:* libjpeg-turbo 3.1.3 (its decoder as far as the coefficients) in jpegcoef.wasm | IJG License AND BSD-3-Clause (its zlib-licensed SIMD code is not built) | Is This Screenshot Real? |
| *test only:* libjpeg-turbo's test images testorig.jpg and testimgari.jpg (`tests/fixtures/realcheck/`) | IJG License | the jpegcoef suite |
| *built in:* url 2.5.9, idna 1.1.0, psl 2.1.266 (with the Public Suffix List), unicode-security 0.1.3 (with Unicode's confusables), unicode-script 0.5.9, linkify 0.12.0, regex-lite 0.1.9 in devcore-links.wasm | MIT OR Apache-2.0 (the Public Suffix List: MPL-2.0; Unicode's data: Unicode-3.0) | Scam & QR Check, Clean Link |
| *built in:* ClearURLs' rules (`data.min.json` of ClearURLs/Rules at a pinned commit — `wasm/devcore/data/links/`) in devcore-links.wasm | LGPL-3.0 | Clean Link, Scam & QR Check |
| *test only:* ClearURLs 1.28.0's cleaning code with ip-range-check (`tests/fixtures/links/clearurls-addon/`) | LGPL-3.0 / MIT | the reference of the link checker's cleaning |
| *test only (pip / apt):* publicsuffixlist 1.1.2.20261128, PyICU (ICU 74.2); Unicode's confusables.txt and IdentifierStatus.txt (unicodetools at a pinned commit, fetched by the script, not committed) | MPL-2.0 / MIT, Unicode-3.0 | the references of `tests/unit/links.test.mjs` |
| esm-potrace-wasm 0.5.1 (Potrace 1.16 compiled to WebAssembly) | GPL-2.0 | Image to SVG (black and white) |
| gifski-wasm 2.2.0 (gifski — its gifski-lite fork with imagequant 4.3.1 — compiled to WebAssembly; the single-thread build) | AGPL-3.0-or-later | GIF Maker |
| *built in:* vtracer 0.6.5 and visioncortex 0.8.10 in vtracer.wasm | MIT OR Apache-2.0 | Image to SVG, Clipart Maker |
| *test only (apt / cargo / pip, not shipped):* potrace 1.16, librsvg's rsvg-convert, vtracer 0.6.5's command line, onnxruntime (Python) | GPL-2.0 / LGPL-2.1+ / MIT OR Apache-2.0 / MIT | the references of `tests/unit/vector.test.mjs` and the SVGs drawn in the e2e suites |
| dictionary-en 4.0.0, dictionary-en-gb 3.0.0 (SCOWL's en_US and en_GB-ise Hunspell dictionaries, wordlist.aspell.net) | MIT AND BSD | Spell Checker |
| *built in:* Hunspell 1.7.6 in hunspell.wasm | MPL-1.1 / GPL-2.0+ / LGPL-2.1+ (tri-licensed) | Spell Checker |
| @uswriting/exiftool 1.0.9 + @6over3/zeroperl-ts 1.0.10 (ExifTool 13.42; Perl 5) | Apache-2.0 (the packages); ExifTool and Perl: the Artistic License or GPL-1.0+ | EXIF / Photo Info |
| @biomejs/wasm-web 2.6.8 (Biome's official WebAssembly build) | MIT OR Apache-2.0 | Code Formatter |
| @dprint/formatter 0.6.0, @dprint/json 0.26.0, dprint-plugin-markup 0.28.0 (markup_fmt) | MIT | Code Formatter |
| prettier 3 | MIT | Code Formatter (Markdown; fallback) |
| *test only (devDependencies, not shipped):* typescript-classic (= typescript 5.9.3), postcss, postcss-scss, parse5, graphql, marked, @vue/compiler-sfc, yaml | Apache-2.0 / MIT / ISC | independent readers of the Code Formatter's suites |
| *test only:* delaunator 5.1.0 | ISC | the original that `wasm/graphviz/st_delaunay.h` (our C port, shipped inside graphviz.wasm) is held to |
| *built in:* unicode-normalization 0.1.26 (NFC of names written in another Unicode form — a Mac's) in devcore-backup.wasm | MIT OR Apache-2.0 | Backup Checker |
| *built in:* PDQ (Meta's perceptual hash, from its ThreatExchange project; ported from its C++ to C in `wasm/imgproc/pdq.c`) in imgproc.wasm | BSD-2-Clause-style (Meta Platforms' notice — kept in `pdq.c` and shown in the tab, as its terms ask a binary to carry it) | Duplicate Photo Finder |
| *test only (pip, not shipped):* pdqhash 0.2.9 (Meta's own C++ PDQ inside — its source built by `scripts/make-dupphotos-reference.py`), imagehash (pHash and dHash, for the measure of docs/WASM-AUDIT.md 235) | MIT; BSD-2-Clause | the PDQ reference (`tests/fixtures/dupphotos/pdq-reference.json`) and the choice of hash |
| *test only:* d3-hierarchy 3.1.3 | ISC | the original that devcore-folders' treemap (our Rust port of its squarify, shipped inside devcore-folders.wasm) is held to, box for box (`tests/unit/spacemap.test.mjs`, `tests/e2e/spacemap.e2e.mjs`) |
| *test only:* change-case 5.4.4 | MIT | the reference of the Case Converter's code cases (`tests/unit/caseconv.test.mjs`) |
| *test only:* github-slugger 2.0.0 | ISC | the reference of the Markdown Editor's heading ids (`tests/unit/markdown.test.mjs`) |
| *test only:* @fontsource/comfortaa 5.3.0 (Comfortaa) | OFL-1.1 | a Kindle font of the owner's in the test photos of `scripts/make-kindle-photos.py` (Photo Dictionary) |
| *test only:* unicode-emoji-json 0.9.0 | MIT | another reading of Unicode's emoji list, which the Emoji tab's data is held to (`tests/unit/emoji.test.mjs`) |
| *test only:* @xterm/xterm 6.0.0 (its TypeScript source, transpiled in the test) | MIT | what a terminal receives for a key, which the Key Codes tab's "A terminal receives" is held to (`tests/unit/keycombo.test.mjs`) |
| *test only:* axe-core 4.14.1 (Deque's accessibility checker) | MPL-2.0 | `tests/e2e/a11y.e2e.mjs`: WCAG 2.2 A / AA on every page, desktop light and dark, phone dark |
| *test only:* @mozilla/readability 0.6.0 (Readability.js, Firefox's Reader View) | Apache-2.0 | `tests/e2e/articles.e2e.mjs`: the article Articles → Kindle finds, held to Firefox's |
| *test only (pip, not shipped):* faster-whisper 1.2.1 with Whisper base.en (OpenAI's model, CTranslate2's conversion) | MIT | `tests/lib/transcribe.py`: what the Audiobook's MP3s say, heard by an independent ear |
| *test only (pip / apt):* python-docx 1.2.0, python-pptx 1.0.2, pypdf 6.17.0; poppler-utils' pdftotext | MIT / MIT / BSD-3-Clause; GPL-2.0 | PDF Library Search's test files (`scripts/make-library-fixtures.py`, with reportlab and Pillow) and the words poppler reads on a page (`tests/unit/library.test.mjs`) |
| *test only (pip):* mutagen, reportlab | GPL-2.0+ (mutagen), BSD (reportlab) | the MP3s' ID3 tags read back (`tests/unit/audio.test.mjs`); the Audiobook's test PDF made (`scripts/make-audiobook-books.py`) |
| *test only (pip):* pdfplumber (on pdfminer.six), openpyxl | MIT | PDF Tables → Excel: a second reading of the ruled statement's cells, the Excel file read back (`tests/unit/pdftables.test.mjs`) |
| *test only (pip):* vobject 0.9.9 | Apache-2.0 | Visiting Card → Contact and Paper Deadlines: the .vcf and .ics files read by an independent reader (`tests/unit/visitcard.test.mjs`, `deadlines.test.mjs` and their e2e suites) |
| *not a package:* UIDAI's public certificates of 2017, 2021 and 2024 (`scripts/data/idqr/`, carried in `src/lib/idqr-keys.json`; taken from Anon Aadhaar's packages `aa-circuits` 0.0.1 and `@anon-aadhaar/react` 2.4.3, MIT, and checked — `scripts/data/idqr/README.md`) and UIDAI's published test QR | public data (UIDAI publishes them for anyone to check its signatures) | Aadhaar & e-Invoice QR Verifier |
| *test only (pip):* cryptography, segno, python-stdnum, reportlab, pypdf, Pillow (with OpenJPEG) | Apache-2.0 OR BSD-3-Clause / BSD-3-Clause / LGPL-2.1+ / BSD / BSD-3-Clause / MIT-CMU | the Aadhaar & e-Invoice QR Verifier's test cards, e-invoices, pictures and PDFs (`scripts/make-idqr-fixtures.py`) |
| *test only (pip):* codespell 2.4.1's list of common misspellings (dictionary.txt) | GPL-2.0 | the Spell Checker's order of suggestions fitted and measured (`scripts/make-spell-reference.py`; a part of it in `tests/fixtures/spell/reference.json`) |
| *test only (pip):* python-dateutil | Apache-2.0 / BSD-3-Clause | Paper Deadlines: dates read by an independent reader (`scripts/make-deadlines-reference.py`) |
| @expo-google-fonts/noto-sans (Noto Sans TTF: regular, bold, italic, bold italic) | OFL-1.1 (package MIT) | PDFs made by GST Invoice, Rent Receipt, Resume Builder and the PDF / EPUB Creator (its Sans; bold italic since the Creator); EPUB Reader (its Sans); Printable Paper, Label & Sticker Sheets and the Family Emergency Card (their words) |
| *not a package — fetched by `scripts/make-stroke-fonts.mjs` (`npm pack`, its SHA-512 checked):* hersheytext 2.0.0 (the Hershey fonts as SVG fonts — Hershey Sans 1-stroke and Hershey Script 1-stroke), whose strokes are kept in `src/lib/strokefonts.json` (shipped; the tab's tracing chunk) | MIT (the package); the Hershey fonts: free for any use provided their acknowledgements go with the data (kept in the file and said in the tab) and the data is not in the U.S. NTIS's own format | Printable Paper (letter tracing) |
| *test only (pip):* pdfplumber (pdfminer.six) | MIT | Printable Paper: the PDFs' lines, dots and words read by an independent reader (`tests/lib/paper_check.py`) |
| @expo-google-fonts/literata 0.4.3 (Literata TTF: regular, italic, bold, bold italic — four files, 1.0 MB on the site) | OFL-1.1 (package MIT) | EPUB Reader (the text's font; MuPDF's FreeType reads no WOFF, so @fontsource/literata's files cannot serve); the PDF / EPUB Creator's PDFs (its Serif — ligatures switched off, `src/lib/fontfix.ts`) |

**The World Clock's cities** (`src/lib/worldcities.json`, `scripts/make-worldclock-cities.py`): GeoNames (geonames.org) — **CC BY 4.0:
attribution shown in the tab** — as geonamescache 3.0.2 (MIT) carries it. Test only (pip): astral 3.2 (Apache-2.0) — the sun's reference.

**The Calendar Converter's tables** (`src/lib/calendardata.ts`, `scripts/make-calendar-data.py`): the Hong Kong Observatory's Chinese months of
1901 – 2100 as lunardate 0.3.1 (GPL-3.0-or-later) carries them and sxtwl 2.0.7 (BSD) confirms, KASI's Korean months of 1901 – 2049 as
korean_lunar_calendar 0.4.0 (MIT) carries them, Saudi Arabia's Umm al-Qura months of 1343 – 1500 AH as hijridate 2.6.0 (MIT) carries them — calendar
facts (the dates themselves), kept as month lengths. Test only (pip, in a venv of their own): convertdate 2.4.0 (MIT), pyluach 2.3.0 (MIT), jdatetime 6.1.1
(PSF-2.0) and the packages above make `tests/fixtures/calendars/reference.json`; .NET 10's calendars make `dotnet.json` (`scripts/calendar-net`, MIT).

**The DIGIPIN & Plus Codes tab's towns** (`src/lib/plusplaces.json`, `scripts/make-plus-places.py`): GeoNames (geonames.org) — **CC BY 4.0:
attribution shown in the tab** — as geonamescache 3.0.2 (MIT) carries it. Built in (geo.wasm): Google's Open Location Code in C 1.0.0 (`wasm/geo/olc/`,
Apache-2.0) and India Post's DIGIPIN, ported to C (Apache-2.0). Test only: India Post's `digipin.js` and Google's test data (`tests/fixtures/digipin/`,
`tests/fixtures/plus/`, Apache-2.0); (pip) openlocationcode 1.0.1 (Google's Python, Apache-2.0) — the reference answers.

**The Number Detective's tables** (inside devcore-ids.wasm; `scripts/make-ids-data.py`): India Post's All India Pincode
Directory (Department of Posts, data.gov.in — **Government Open Data License – India: attribution**, shown in the tab) as cleaned
by @devzoy/indian-pincode 2.1.0 (MIT); RBI's IFSC lists via Razorpay's `ifsc` 2.0.50 (MIT; the data public domain);
libphonenumber's metadata and geocoding via `phonenumbers` 9.0.44 (Apache-2.0); the ISBN ranges and the IBAN registry via
python-stdnum 2.2 (LGPL-2.1+); credit-card-type 10.3.1 (MIT); gs1-prefix 1.0.0 (MIT); vininfo 2.0.0 (BSD-3-Clause). Test only:
india-post-pincode 1.0.0 (MIT) and gs1-prefix-code-to-country-code 1.0.3 (ISC) — second readings of the PIN directory and of
the GS1 prefixes; python-stdnum, phonenumbers and vininfo (pip) make the reference answers.

**Data files committed in `public/data/`**: EFF large wordlist (CC-BY 3.0); `dict/` — English Wiktionary via
wiktextract/kaikki.org (CC-BY-SA 4.0 + GFDL, Wiktionary contributors) and wordfreq 3.1.1 English frequencies (CC-BY-SA
4.0, Robyn Speer). Attribution is shown in the Photo Dictionary.

**draw.io is not committed either** (53 MB in 2,719 files): `scripts/fetch-drawio.mjs` (in `predev` / `prebuild`, after
fetch-assets) takes the release file draw.war 32.7.7 from the layer of draw.io's own Docker image `jgraph/drawio:32.7.7` that holds
it — Docker Hub serves a layer by its SHA-256 (the pin; no manifest is read, so no pull is counted) — else from the GitHub release,
checks the war against its pinned SHA-256, keeps it in `node_modules/.cache/superutils-assets`, and unpacks the editor's files into
`public/drawio/` with our changed page, `js/PreConfig.js`, `js/PostConfig.js`, `js/superutils-frame.js`, the licence and a README
(`scripts/drawio/`); it does nothing when `public/drawio/.superutils.json` says the same war and the same files of ours. **To
update draw.io:** the new version's war SHA-256 and size, and its Docker layer's digest (`curl` the tag's manifest from
`registry-1.docker.io` with an anonymous token: the layer whose history line is "COPY /tmp/drawio/build/draw.war /tmp"), in the
script; check the LEAVE_OUT rules against the new war's folders, `node scripts/fetch-drawio.mjs`, `npm run build`, `node
scripts/make-diagram-fixtures.mjs`, both suites (`diagram`).

**Models are not committed** (too large for git). `scripts/assets.json` lists each model's URL, pinned SHA-256,
size, licence and users; `scripts/fetch-assets.mjs` downloads them into `public/models/` (curl, retries) and refuses
any file whose hash differs. It runs automatically in `predev`/`prebuild` (so CI fetches them too); `npm run assets`
runs it by hand; `node scripts/fetch-assets.mjs --pin <name>` records the hash of a NEW entry once (review + commit).
Current entries (all Apache-2.0, Google MediaPipe, versioned URLs `…/float16|float32/1/…`):
- `mediapipe/blaze_face_short_range.tflite` (0.2 MB) — redact (and passport framing; the faces the Photo & Signature Resizer, Wallpapers, the NASA
  Image Explorer and the Social Media Sizer crop on)
- `mediapipe/face_landmarker.task` (3.8 MB) — passport
- `mediapipe/selfie_multiclass_256x256.tflite` (16.4 MB) — passport, bgremove
- `paddleocr/PP-OCRv6_det_small.onnx` (9.9 MB) and `paddleocr/PP-OCRv6_rec_small.onnx` (21.2 MB) — ocr, photodict: the
  second reader for soft photos. **Apache-2.0** (PaddleOCR, PaddlePaddle; converted to ONNX by RapidAI). Not from a URL of
  their own: `"member"` entries — the file inside the **RapidOCR 3.10.0 wheel on PyPI**, the wheel's SHA-256 checked
  (`"archiveSha256"`, kept in `node_modules/.cache/superutils-assets`, never deployed), then the file's; the recogniser's
  alphabet (18,708 characters) is written beside it from the model's metadata (`"metadata": "character"` →
  `PP-OCRv6_rec_small.onnx.character.txt`: ONNX Runtime Web cannot read a model's metadata). RapidOCR's direction
  classifier (PP-OCRv4, 0.6 MB) is left out (§3 OCR, "The second reader").
- `u2netp/u2netp.onnx` (4.6 MB) — clipart: **U²-Net small** (Qin et al. 2020, Apache-2.0) as rembg ships it (`github.com/danielgatis/rembg` release
  v0.0.0, SHA-256 `309c8469…`); the subject of a photo cut out.
- `deepfilternet3/deepfilter.onnx` (8.6 MB) — noise (Studio voice): DeepFilterNet 3's v0.5.6 checkpoint as an FP32 ONNX graph
  (`huggingface.co/soniqo/DeepFilterNet3-ONNX`, revision 63d8ba44, SHA-256 `e1157049…`). **MIT** (DeepFilterNet by Hendrik
  Schröter and contributors, MIT OR Apache-2.0; the export published under MIT). The graph only — its signal processing is
  ours (`wasm/audio/studio.c`).
- `animegan/AnimeGANv2_Hayao.onnx`, `…_Shinkai.onnx`, `…_Paprika.onnx` (8.6 MB each) — cartoon (the anime looks): AnimeGAN v2's
  generators (Asher Chan / TachibanaYoshino, github.com/TachibanaYoshino/AnimeGANv2) — **free for non-commercial use** ("made
  freely available to academic and non-academic entities for non-commercial purposes": personal use) —, converted to ONNX by
  vumichien (Hugging Face, pinned revisions); `animegan/face_paint_512_v2.onnx` (8.6 MB) — the face portrait v2, **MIT**
  (bryandlee, github.com/bryandlee/animegan2-pytorch), converted by akhaliq. The tiles `public/data/anime/*.jpg` (committed, 23 KB)
  are what they make of the coffee photo (CC0) and the astronaut (public domain, NASA): `scripts/make-anime-reference.py`.
**MediaPipe telemetry removed:** tasks-vision ≥ 1.2 has a usage logger that POSTs to `odml.pa.googleapis.com` every
60 s and on `close()`; `vite.config.ts` (`noMediapipeTelemetry`) turns its flush into a no-op at build time and fails
the build if that code changes shape; `no-external.e2e.mjs` checks no telemetry host is left in `dist/`.
MediaPipe runtime: `src/lib/mediapipe.ts` (FilesetResolver → `vendor/mediapipe`, models via `document.baseURI`);
BlazeFace runs on the CPU delegate (XNNPACK; as fast as WebGL for a tiny model, no GPU stalls), larger models try
GPU then fall back to CPU.
- `magenta/{predictor,transformer}/…` (9.6 + 7.8 MB, Apache-2.0) — Magenta arbitrary style transfer (cartoon). Upstream
  only has the legacy TF.js format (`tensorflowjs_model.pb` GraphDef + `weights_manifest.json` + shards, from
  https://storage.googleapis.com/magentadata/js/checkpoints/style/arbitrary/…), which TF.js ≥ 1.0 cannot load. Each file
  is SHA-256 pinned; the `.pb` entry has `"convert": "magenta"`, so `fetch-assets.mjs` then runs
  `scripts/convert-magenta.mjs` (our dependency-free protobuf reader → GraphDef JSON → `model.json`, graph-model
  format; weights untouched). Verified: strength 0 reproduces the photo; WebGL = WebAssembly output.

Rejected: `@jspawn/ghostscript-wasm` (unmaintained 2022 single-maintainer build of Ghostscript; safety).

---

## 7. Develop, test, deploy

```bash
npm ci
npm run dev        # http://localhost:5173  (vendor files copied first)
npm run build      # → dist/
npm run preview    # serve dist/
```
**Node bug workaround (unit tests):** `tests/unit.mjs` sets `--no-turbo-fast-api-calls` — Node 22's WASI functions are
V8 fast API calls, and a uvwasi allocation inside one can start a GC that crashes V8 (SIGSEGV seen in `busybox.test`).
The Vite SSR loader in the harness runs without a file watcher (`server.watch: null`).

**Tests (fast and parallel — owner requirement):**
```bash
npm test                 # node tests/unit.mjs — all unit suites concurrently in one process (~1 s)
npm run build && npm run test:e2e   # node tests/e2e.mjs — one Chromium, suites run concurrently (~15 s)
node tests/unit.mjs mathcore keys   # filter by file name (several = any of them); same for e2e: node tests/e2e.mjs cidr chmod.
UNIT_VERBOSE=1 node tests/unit.mjs album   # every passing check listed too (their messages carry what was measured); E2E_VERBOSE=1 the same for e2e
E2E_CONCURRENCY=8 node tests/e2e.mjs
E2E_DIST=<folder> node tests/e2e.mjs …   # test another build (npx vite build --outDir <folder>): never rebuild dist under a run
E2E_TZ=Asia/Kolkata node tests/e2e.mjs … # every page in another time zone (the suites are written in UTC)
E2E_CHANNEL=chromium node tests/e2e.mjs … # the full Chromium (new headless mode) instead of Playwright's headless shell
DEBUG=pw:browser E2E_CHROME_ARGS="--enable-logging=stderr --v=0" node tests/e2e.mjs …   # why a page crashed
```
- `tests/unit/*.test.mjs` export `default async (t, { load, wasm })`; `t.ok/eq/near/throws`; `load()` = Vite SSR
  import of any `src/` module; `wasm(name)` instantiates `src/wasm/bin/<name>.wasm` with a WASI shim.
- `tests/e2e/*.e2e.mjs` export `default async ({ base, page, ok, download, tmp, devices })`; `page(opts)` makes an
  isolated context (console errors collected in `page.errors`; the Settings' file after every change off — `page({ settingsFiles:
  true })` keeps it on; a context is a private, Incognito-like profile: a test that needs a normal one launches it, as the Settings
  suite does).
- **Owner rule (bulletproof testing):** besides the whole-app suites (`shell`, `every-tab`, `lazy`, `no-external`), **every
  utility tab has its own independent e2e suite** (`tests/e2e/<tool-or-group>.e2e.mjs`), all suites run in parallel,
  and every wasm module has unit tests. Use **real media files** wherever possible: real photos with EXIF/GPS
  (public-domain samples from scikit-image / Pillow test data), real HEIC (pillow-heif test files), real PDFs incl.
  encrypted ones (PDF library test corpora), real audio/video (generated with the Playwright-bundled ffmpeg at
  `/opt/pw-browsers/ffmpeg-*`), a real face via Chromium's `--use-file-for-fake-video-capture` (passport, webcam),
  and speech produced by our own TTS for the STT round trip. Fixtures live in `tests/fixtures/` (committed, small;
  `tests/fixtures/README.md` records each file's source and licence).
- Every tool must have e2e coverage of its main flow with known answers; every wasm module must have unit tests.
  **Status (16 Nov 2026): every built tab has its own suite** (`tests/e2e/<id>.e2e.mjs`). Shared helpers: `_phone.mjs`
  (phone layout), `_pconly.mjs` / `_mobileonly.mjs` (platform notes), `_stats.mjs` (χ² for random tools), `_phases.mjs`
  (fake-clock timers), `_media.mjs` (fake camera/microphone), `_scanback.mjs`, `tests/lib/calc.mjs`, `tests/lib/pdfcheck.mjs`.
  Timers use Playwright's fake clock; device tabs use fake media streams, CDP touches and dispatched orientation events
  (see `docs/HANDOFF.md` §3–5).
- **Suites run on Linux and on the Windows runner** (to-do #13): a check that means one system says so with
  `asOS(page, 'windows' | 'linux')` (`tests/e2e/_os.mjs`: user agent, client hints, platform) — never by doing nothing;
  file names by `basename` / `join` (never `split('/')`); file hashes in Node (Git Bash's `sha256sum` escapes Windows
  paths and writes binary-mode lines — a reference list in `--text`); a Python snippet takes paths as arguments, not in
  its source (`\U…` is an escape); `import()` of a path through `pathToFileURL`; the gpg program from `$GPG`; native
  Python's output with `\r\n` turned back. `.gitattributes` (`* -text`) checks every file out as stored, on Windows too.
  A suite runs its reference tools through `tests/lib/child.mjs` (node:child_process with a time limit — 3 minutes unless
  a call sets its own — on the synchronous calls: every suite shares one Node process, so a tool that waits for ever, as
  Python's `getpass` does on Windows with a pipe for its input, stopped every suite of a run); a tool that takes a
  password reads it from its standard input when that is no terminal.
- `no-external.e2e.mjs` visits every route on desktop + phone (sharded) and fails on any request to another host,
  any CSP violation or any page error.
- **Sweeps over every tab** (Nov 2026): `touch-targets.e2e.mjs` — on a phone, the hit area of every visible control of
  every tab ≥ 44 × 44 px (measured with elementFromPoint), sliders ≥ 44 px tall, no sideways scroll; `a11y.e2e.mjs` —
  axe-core with the WCAG 2.2 A / AA rules on every page (desktop light and dark, phone dark: contrast, names, ARIA,
  keyboard access, 24 px targets); `tests/unit/css-vars.test.mjs` — every CSS custom property used is defined and
  every light colour token has a dark value. Colour of small text: `--hint` (≥ 4.5 : 1 in both themes), never
  `--faint` (icons and graphics only). A control without a visible label takes one (`select(…, label)`).
  `camera.e2e.mjs` — the camera beside every picture picker (owner rule, §2) and its photo reaching every tab.
  `scroll-focus.e2e.mjs` — what the browser scrolls into view lands below the sticky tab rows and, on phones, above a tab's
  fixed action bar (WCAG 2.2, 2.4.11 Focus Not Obscured): a control reached with Tab or Shift+Tab (Chromium centres it, so
  the rows hid it only when they took more than half the window — Software's open list on a laptop; Firefox and Safari
  align it to the edge) and anything `scrollIntoView()` brings in (to the top edge: under the rows, always). `html`'s
  `scroll-padding-top` follows the rows' height (`--navh`, kept by a ResizeObserver in `src/main.ts` — the rows fold, wrap
  and are hidden on the home page), `scroll-padding-bottom` makes room for the phone's bar.
  `junk-files.e2e.mjs` — an empty file and random bytes in every file picker: no tab may throw (text tabs read files
  with `readTextFile` from `src/lib/textfile.ts`: UTF-16 by its mark, UTF-8, else Windows-1252; binary refused).
  `engine-download.e2e.mjs` — every desktop tab with its engine's download refused: no uncaught failure (the shell says
  one nothing else caught, with "Try again"), and "Try again" works when the connection is back.
  **Blob URLs:** the harness records every blob URL a page makes and lets go; `released(page, id)` leaves the tab and
  returns what it still holds (a result kept in memory until the page reloads). Every tab that shows results from blob
  URLs checks it in its suite; a new one must too.
  **Big input:** a box that feeds a heavy step has a length (`maxlength`), a result box shows a part of a huge result
  and says so (Copy / Download give all), and work on a text above 200,000 characters waits for a pause in the typing.
- `tests/shoot.mjs <dir> <routes> [desktop|mobile|both]` takes screenshots for visual checks (phone = iPhone 13).
Playwright is the pre-installed global one (no `playwright install`); CI runs build + unit tests.

**Compute rule (owner):** algorithms and loops run in WebAssembly (own C where practical); TypeScript only builds
UI, formats output and does trivial glue arithmetic (unit factors, a single multiplication, Date/Intl handling).

**Deploy — from `main` (owner, 26 Nov 2026: "commit the current changes to the branch, then merge the branch to main,
push main, and start making subsequent changes to main, and also … tell GitHub to make the site live off of main"):**
`.github/workflows/pages.yml` builds and runs the unit suites on every push to `main` and publishes that build. **All
work is committed and pushed to `main` since 26 Nov 2026** (the working branch `claude/exciting-bohr-b9yfwc` was merged
into it — a fast-forward — and is no longer pushed to). **Live since 20 Nov 2026 at https://ddastoor.github.io/utils/**
(Settings → Pages → Source: GitHub Actions). GitHub lets a branch publish only when the `github-pages` environment allows
it: **the owner allowed `main` under Settings → Environments → github-pages → Deployment branches and tags on 27 Nov 2026**
(the session's tools cannot change repository settings; until then every deploy job from main was refused and the site
stayed at 1d5e8dc, published from the old branch). **Published from main since 27 Nov 2026** — the first: 754d1b5 (run 523,
its deploy job re-run once the setting was made). A push that passes the unit suites goes live within about four minutes;
a run whose deploy job was refused or failed is published by re-running its failed jobs (the build's artifact is kept).
GitHub's runner is Ubuntu 26.04 (`ubuntu-latest`): its coreutils are uutils (Rust), not GNU — a unit check that runs a
system tool must work with both. GitHub Pages limits: a published site ≤ 1 GB (512 MB on 20 Nov 2026, after Speech to Text was removed: 488 MB of room), 100 GB / month soft
bandwidth, 10 minutes per deployment.

## 8. Adding a new tool (checklist)
0. **Apply STANDING RULE #1 first** (top of this file): for every engine/library/algorithm the tool needs, pick
   an existing tried-and-tested WebAssembly module first (look for one; if it covers only part of what the owner
   asked for the tool, use it for that part and add the rest beside it: a supplementary WebAssembly module of our
   own → an existing JS/TS library → our own JS/TS); if there is none at all, our own WebAssembly build
   from open-source code (also a port of JS/TS-only functionality where that is possible); only if that is not
   doable, a JS/TS library as it is; record the choice and reason in §3a and the tab's entry in
   `docs/WASM-AUDIT.md`. Everything is hosted in the app.
0b. **Apply STANDING RULE #2 throughout:** extensive tests are written with the tool (unit + its own e2e suite,
   independent references where they exist); run, fix the bug or the test, run again until green.
1. Create `src/tools/<id>.ts` exporting `mount(root)`; use helpers from `src/ui.ts`. Its own styles go in `src/tools/<id>.css`,
   imported by it (§4: the start page carries only the shell's).
2. Register it in `src/registry.ts` (id, title, desc, category, icon, `platform`: 'both' unless the owner says PC
   only, or it genuinely needs phone hardware → 'mobile') and give it rich keywords in `src/keywords.ts` (the unit
   suite refuses a tab without a line there, and a line without a tab). Add search cases (`tests/search-cases.mjs`).
3. Heavy dependencies: dynamic-import inside the tool **on first use** (not at mount — §4 "Lazy dependencies");
   workers via `trackWorker`, caches via `onLeave` (`src/lifecycle.ts`); vendor runtime files via
   `scripts/vendor.mjs`; never load from a CDN; keep the CSP intact. `tests/e2e/lazy.e2e.mjs` checks every tab.
4. Add a smoke test in `tests/e2e.mjs`, update §2/§3 of this file, commit, push.
5. A tab that takes a picture uses `imageInput` or `imagePicker` (`src/lib/imgtools.ts`): the camera — the phone's, the
   PC's webcam — comes with it (owner rule, §2); `tests/e2e/camera.e2e.mjs` checks every picker.
