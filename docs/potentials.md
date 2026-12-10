# Potential new tabs — waiting for the owner's go-ahead

Open-source projects suggested on **16 Nov 2026** in answer to the owner's questions "Any other interesting GitHub utility
projects which you can add as utility tabs?" (round 1), "Any more interesting and useful open source, legal and free
GitHub projects … given all the restraints and conditions I have put?" (round 2) and "Any more cool open source projects,
not just GitHub, in general … maintaining the rules and constraints" (round 3).

**Status: none accepted yet. Build nothing from this list until the owner picks.**

**Reminder rule (owner, 16 Nov 2026):** remind the owner about this list and ask whether to build any of it:
- when the current per-tab test work is finished, before starting the Software tabs;
- at the start of any new session that resumes from `docs/RESUME.md`.

**Size check first (owner, 20 Nov 2026 — standing rule, CLAUDE.md top):** when the owner names a tab from this list,
first estimate how many MB it adds to the deployed site, give the new total against GitHub Pages' 1 GB cap (512 MB on
20 Nov 2026), say what existing app or model could be removed to make room if needed — and **wait for the owner's
decision** before building anything.

**The process (owner, 21 Nov 2026; agreed):** "after all the to-dos, we'll start going through potentials.md. So you show
me potentials.md apps. Then I will select either one app or a bunch of apps, and you build them out and then remove them
from potential.md, and then we repeat this process." — show this list, the owner picks one or several, the size check
for each, build and test, remove the built ones from this file, show the list again.

When the owner picks a tab (after the size check):
1. Mark it **accepted** here.
2. Add it to the registry in the best-fitting category (CLAUDE.md §2 "New utilities").
3. Build it by CLAUDE.md §8, WebAssembly first (STANDING RULE #1).
4. Give it its own thorough e2e suite.
5. When it is built and tested: **remove it from this file** (CLAUDE.md §2 and `docs/TOOLS.md` record it from then on).

Every candidate:
- runs fully on the device;
- compiles to WebAssembly (C/C++/Rust), ships an official wasm build, or (where marked) is a JavaScript-only project;
- is served from this site, with its heavy parts downloaded only when the tab is used (lazy loading, CLAUDE.md §4);
- duplicates no existing tab and nothing the owner rejected.

Platform: "both" = PC + mobile.

## Suggested order (10 Dec 2026 — Claude's third suggestion, once the seven groups of 28 Nov were built)
**Picked by the owner, 10 Dec 2026: "Build in whichever order you feel fit"** — being built in the order below, each app taken off the
lists when it is built. Groups 1 and 2 need nothing new (≈ 0.8 MB); a group that needs a new model or engine (from group 3's 210 and 211
on) gets its measured size first, and waits for the owner's word (CLAUDE.md, size check). The bigger ones and those that need a data host
are asked about one by one.
The site: **675.7 MB** of 1 GB (≈ 324 MB of room). Every app still waiting is in one of the lines below, grouped by what it shares
with the others; the groups in the order suggested — India first and what costs nothing, then the phone, then the PC. Each pick gets
its size check before it is built (CLAUDE.md, top).
1. **India's files and papers** (PC + phone; ≈ 0.2 MB — MuPDF, PDF Tables' engine, SliceDiceGrapher, the Resume Builder's layout and
   mathcore's number to words, all on the site): ~~190 Statement PDF Unlocker~~ (built 10 Dec 2026) · ~~189 Aadhaar Offline e-KYC Reader~~ (built 10 Dec 2026) · ~~193 UPI & Bank
   Statement Analyser~~ (built 10 Dec 2026) · ~~192 EPF Passbook Reader~~ (built 10 Dec 2026) · ~~191 Form 16 / AIS / 26AS Reader~~ (built 10 Dec 2026) · ~~194 Credit Report Reader~~ (built 10 Dec 2026) · 195 Rent Agreement Maker
   · 196 RTI Application Maker · 197 Affidavits & Annexures · 198 Cheque Writer.
2. **India: look-ups, money and dates** (≈ 0.6 MB — devcore-ids' tables, textcore's search, mathcore, Paper Deadlines' readers): 199
   Bank Branch & IFSC Finder · 200 Post Office & PIN Finder · 201 Official Helpline Check · 212 Official Links for Government Services
   · 202 HSN / SAC Code Finder · 203 Land Measure Converter · 204 Small Savings Calculator · 205 Gratuity & Leave Encashment · 206 Exam
   Age Calculator · 207 Child Vaccination Schedule · 208 Train Ticket → Calendar.
3. **The camera reads it** (phones first; ≈ 1 MB — the OCR's reading path, devcore-ids, zxing, imgproc, the voices): 125 Medicine
   Expiry Check · 209 ID Card Reader · 210 Cheque Details Reader · 127 Vehicle Number → RTO · 126 Meter Reading Snap · 128 Sudoku from
   a Photo · 123 Object Counter · 122 Colour Picker & Namer · 141 Stock Counter · 142 QR Treasure Hunt; 211 Rupee Note Reader (≈ 2 MB
   more: a small classifier).
4. **Times and calendars of the world's faiths** (≈ 5 MB, the texts the most, each fetched when opened — Astronomy Engine, our
   WebAssembly build, shared): 215 Panchang & Hindu Calendar · 213 Prayer Times & Ramadan Timetable · 217 Parsi Calendar & Gahs · 218
   Sikh Calendar & Nitnem · 220 Jewish Calendar & Zmanim · 219 Christian Calendar & Daily Readings · 221 Buddhist Calendar · 222 Jain
   Calendar & Pachchakkhan Times · 223 Bahá'í Calendar · 214 Crescent Moon Watch · 216 Religious Anniversaries · 224 World Festivals
   Calendar · 225 Prayer Bead Counter · 228 Visiting a Place of Worship · 226 Sacred Texts Library.
5. **Location on the phone** (mobile only; ≈ 2 MB, the EGM96 geoid — Window Seat's places 3 – 6 more): 159 Train Stop Alarm · 160
   Field Area by Walking · 161 Auto & Taxi Fare Meter · 162 GPS Speedometer & Trip Meter · 163 Back to My Spot · 229 Walk, Run & Ride
   Tracker · 233 Wikipedia Around Me (its host approved already) · 238 Point to Any Place & Find Each Other · 239 GPS Treasure Hunt ·
   240 Compass Darts · 242 Waypoint Logger · 243 Altitude & Trek Helper · 244 True North · 245 Solar Time & Sundial Maker · 246
   Location Test · 164 Qibla (with 213's times) · 165 Solar Panel Helper · 166 Sun Path AR · 172 Lightning Distance · 230 Window Seat.
6. **Sound, light and motion on the phone** (mobile only; ≈ 4 MB, YAMNet the most): 120 Torch, SOS & Morse Light · 121 Morse Reader ·
   181 Light Panel · 145 Hearing Test · 148 Sound Share · 150 RPM from Sound · 147 Echo Ruler · 143 Sound Identifier · 146 Sleep
   Sounds Log · 149 Noise Evidence · 152 Height Meter · 153 G-Force Meter · 154 Vibration Meter · 155 Jump Meter · 156 Walk Counter ·
   151 Pothole Mapper · 158 Tilt Maze · 157 Metal Detector.
7. **More from the phone's camera** (mobile only; ≈ 19 MB, MediaPipe's hand, pose and object models — the rest ≈ 0): 129 Light
   Painting & Long Exposure · 130 Time-lapse Camera · 131 Motion Watch · 132 Clap or Smile Shutter · 133 Funny Face Camera · 137 Drowsy
   Driver Alert · 140 Level Line · 124 Bowling Speed · 94 Pulse from Your Fingertip · 182 Remote Control Tester · 183 Hidden Camera
   Finder · 232 Dashcam with GPS · 241 Geotag Photo Camera (an address only where Nominatim is approved) · 134 Air Drawing · 135 Rep
   Counter & Yoga Check · 136 What's in Front of Me?
8. **Phone hardware only Android's Chrome gives a page** (mobile; ≈ 0 MB — iPhones show the "sorry" message): 173 Heart-Rate Monitor ·
   174 Bluetooth Health Gadgets · 175 Bluetooth Explorer · 176 NFC Tags · 177 Charger Speed Test · 179 Contact → QR · 180 Phone Health
   Check · 138 AR Tape Measure · 139 Will It Fit? · 185 Depth Camera · 186 Thermal Camera Viewer · 184 TV & AC Remote by the Headphone
   Socket (≈ 1 – 5 MB).
9. **Small tools for a PC** (≈ 7 MB; CyberChef 9 more): 9 Shamir Secret Split · 8 age Encrypt · 62 Authenticator Export Reader · 68
   KeePass Vault Viewer · 27 WireGuard Config · 95 Regex from Examples · 41 Favicon & App-Icon Maker · 26 Certificate Maker and 32 PDF
   Digital Signatures (one Mbed TLS build) · 36 Metadata Remover · 60 Code Screenshot · 70 CyberChef.
10. **Media and file formats** (≈ 15 MB): 7 AVIF / JPEG XL · 38 RAW Photo Developer · 19 Music Tag Editor · 11 BPM & Key · 42 Audio
    Effects · 57 Lottie Viewer · 35 DjVu · 37 Hidden Message · U4 JBIG2 in Compress PDF · U5 unpaper in the Doc Scanner · 188 Song ID
    for your own music.
11. **Between devices** (≈ 2 MB): 79 Phone ⇄ PC Beam · 105 Air-Gap File Transfer (148 Sound Share is group 6's).
12. **Science and makers** (≈ 35 – 45 MB): 45 PARI/GP · U6 GMP in Prime / LCM / GCD · U7 PROJ in Coordinates · 23 Circuit Simulator ·
    46 OpenSCAD → STL · 48 ESP32 Flasher · 47 Offline Wikipedia Reader · 86 Your Handwriting as a Font.

**Bigger — each after its size check:** U3 our own FFmpeg (+ 5 – 15 MB) · 4 Document Converter (Pandoc, 58.6) · 2 Photo Upscaler (4.8;
the best model 33.7) · 55 Cut Out Anything (14 – 34) · 21 Whiteboard (17.7) · 104 Typst Studio (≈ 15) · 107 Simple Video Editor (5 –
10) · 108 Audio Editor (10 – 20) · 39 Image Converter (16.3) · 40 Panorama Stitcher (10 – 15) · 43 MIDI → MP3 (9 – 33) · 12 CSV / Excel
SQL (37) · 24 Sky Map (20 – 50) · 144 Bird Song ID (≈ 50) · 28 Code Runner (Lua 0.5; Ruby, PHP and C 30 – 70 each) · 56 Flash Player
(15.3) · 59 Retro DOS (8 – 18) · 58 Map Converter (40) · U2 Full Python (≈ 45) · 49 R Console (48.7) · 69 Data Notebook (≈ 70) · 50
Packet Capture (76) · 51 Scratch (87). **Held back for room:** 5 Vocal Remover (180), 67 Object Eraser (208), 22 LaTeX (≈ 175).
**A data host to approve first:** 29 Breach Check · 52 Food Label · 53 Book Lookup · 167 ISS Overhead · 168 Earthquakes · 169 Air
Quality · 170 Where Am I? · 171 Nearby by Compass · 178 Wi-Fi Dead-Spot Finder · 187 Song ID (and a key of your own) · 227 Places of
Worship Nearby · 231 Route Watch · 234 Nature Around Me · 235 Planes Overhead · 236 Peak Finder · 237 Talking Surroundings. **Not tabs:**
74 the JS/TS → WebAssembly sweep · 119 Fetch ahead (needs the owner's word on lazy loading). **Not suggested:** 118 (no gain), 33 (the
Number Detective reads phone numbers). **From the older `docs/IDEAS.md`, not above:** 1 Office → PDF (MuPDF, ≈ 0), 8 Grammar Check
(Harper), 10 Symbolic Maths (Giac, ≈ 12 MB), and its shorter list (Image Compare, Minisign, Braille, Sheet Music, 3D and DWG viewers,
Font Converter, Gamepad and Mouse tests …).

## Suggested order (28 Nov 2026 — Claude's second suggestion, at the owner's request; nothing accepted until the owner picks; all seven groups built by 10 Dec 2026)
The owner, 28 Nov 2026: "Suggest what to do next from potentials.md.. you can group if you want based on shared functionality".
The site: **668.4 MB** of 1 GB (≈ 332 MB of room). The first suggestion (27 Nov 2026: four groups — reading on the phone and the
Kindle, PDF and ID tools for India, the owner's larger asks, camera helpers) was picked whole and built 27 – 28 Nov 2026.
1. **World Radio and pictures from the web** — the owner's latest wishes (28 Nov: World Radio's favourites in the Settings page,
   playing on in other tabs, a station that fails said and skipped; radio and wallpapers his examples of allowed data): ~~116 World
   Radio~~ (**built 28 Nov 2026** — CLAUDE.md §3 "World Radio"; no hls.js: the owner's browsers play HLS themselves; 31 KB) · ~~115
   Wallpapers from Wikimedia and Museums~~ (**built 28 Nov 2026** — CLAUDE.md §3 "Wallpapers"; Cleveland left out: its picture server lets no
   page read a picture; 34 KB) · ~~114 NASA Image Explorer~~ (**built 28 Nov 2026** — CLAUDE.md §3 "NASA Image Explorer"; its files
   read at NASA's bucket; APOD left out — it needs a key; 17 KB). **Group 1 done.** Shared: approved data hosts, pictures sized to the
   screen (BlazeFace's crop, @jsquash/resize, MozJPEG), a Settings section. The hosts are approved with the pick.
2. **Screenshots and scams** — ~~87 Long Screenshot Stitcher~~ (**built 28 Nov 2026** — CLAUDE.md §3 "Long Screenshot Stitcher"; its own
   engine in imgproc.wasm — votes, then the best stretch of matching rows —, on the Screenshot tab's row signatures; 43 KB) ·
   ~~113 Screenshot Annotator & How-To Guide~~ (**built 28 Nov 2026** — CLAUDE.md §3 "Screenshot Annotator & How-To Guide"; the canvas's
   drawing, imgproc.wasm's mosaic with a random grid, MuPDF's HTML layout for the guide; 44 KB) · ~~76 Screenshot Finder~~ (**built 28 Nov 2026** —
   CLAUDE.md §3 "Screenshot Finder"; a pool of Tesseract readers in the sparse-text mode, each picture made ready by imgproc.wasm, the search our C in
   textcore.wasm — words together or apart, the OCR's slips; 44 KB) · ~~82 Is This Screenshot Real?~~ (**built 28 Nov 2026** — CLAUDE.md §3
   "Is This Screenshot Real?"; a JPEG's stored coefficients read by our jpegcoef.wasm (libjpeg-turbo's reader) — an earlier save, the parts not
   saved like the rest —, imgproc's ghosts, copies and error levels, ExifTool, the OCR's text checks; signs, never a proof; 0.2 MB) ·
   ~~83 Scam & QR Check~~ · ~~101 Clean Link~~ (**both built 28 Nov 2026** — CLAUDE.md §3 "Scam & QR Check", "Clean Link"; one link checker of
   ours, devcore-links.wasm — the Public Suffix List, UTS #39's look-alike letters, ClearURLs' rules ported to Rust, the wording scams use; 1.9 MB).
   **Group 2 is done.**
3. **The camera, round 2** — ~~100 Magnifier~~ (**built 29 Nov 2026** — CLAUDE.md §3 "Magnifier"; the camera's own zoom and light, digital zoom beyond,
   looks for reading by the browser's filters and imgproc's p_look; 14 KB) · ~~80 Measure from a Photo~~ (**built 29 Nov 2026** — CLAUDE.md §3
   "Measure from a Photo"; a reference found from a tap, measured by imgproc's measure.c with each value's range; 55 KB) · ~~98 Old Photo Album Scanner~~ (**built
   29 Nov 2026** — CLAUDE.md §3 "Old Photo Album Scanner"; shots of a print lined up and joined without their glare, prints found in one photo or
   scan and drawn straight — imgproc's album.c; 95 KB) · ~~103 Handwriting Analysis~~ (**built 4 Dec 2026** — CLAUDE.md §3 "Handwriting Analysis";
   the page found and straightened on its paper, measured by imgproc's hand.c — lines, zones, slant, spacing, margins, the pen —, graphology's
   readings for fun under a plain disclaimer; 75 KB) · ~~92 Social Media Sizer~~ (**built 4 Dec 2026** — CLAUDE.md §3 "Social Media Sizer"; every
   size at once on the faces (BlazeFace) or the busiest part, a carousel's slides and a grid's tiles that join; 24 KB). Shared: the live camera, the page
   finder and the homography, MediaPipe's faces. ≈ 0 MB. **Group 3 is done.**
4. **Frames of a video** — ~~99 Best Shot from a Video~~ (**built 4 Dec 2026** — CLAUDE.md §3 "Best Shot from a Video"; moments read by mediabunny
   and WebCodecs, faces' eyes and smiles by the Face Landmarker's blendshapes, sharpness by imgproc's p_sharpness; flawless moments first; every
   photo the frame of its moment at the video's full size; 17 KB) · ~~17 Video Face Blur~~ (**built 4 Dec 2026** — CLAUDE.md §3 "Video Face Blur";
   faces found by BlazeFace on every frame looked at and its tiles, followed into tracks, each covered in every frame by imgproc's p_face_cover —
   blurred, pixelated or black —, the video made again by WebCodecs through mediabunny, its sound kept; 20 KB) · ~~85 Lecture Video → Slides~~ (**built
   5 Dec 2026** — CLAUDE.md §3 "Lecture Video → Slides"; the frames looked at twice a second, compared cell by cell by imgproc's p_slide_* — the
   speaker's picture and black bars left out, build-ups and slides shown again kept once —, each slide pictured at full size and read by Tesseract → a
   searchable PDF, its text, its pictures; 25 KB) · ~~64 Subtitle Sync~~ (**built 5 Dec 2026** — CLAUDE.md §3 "Subtitle Sync"; ffsubsync's
   alignment ported to Rust with Earshot as the voice detector, the subtitles' times rewritten in place in five formats; 1.05 MB) · ~~6 GIF Maker~~
   (**built 5 Dec 2026** — CLAUDE.md §3 "GIF Maker"; a video's span or a slideshow of photos made a GIF by gifski-wasm — 3.5 – 7 dB better than
   FFmpeg's palette at the same size; 0.31 MB). Shared: WebCodecs + mediabunny reading frames, the faces, the OCR. **Group 4 built.**
5. **Making documents** — ~~72 PDF / EPUB Creator~~ (**built 5 Dec 2026** — CLAUDE.md §3 "PDF / EPUB Creator"; the browser's own editing with a
   toolbar, pastes from Word, Google Docs, LibreOffice and web pages cleaned, pictures (the webcam too), another PDF's pages as its own pages or as
   pictures → a PDF laid out by MuPDF in Literata or Noto Sans with links and bookmarks, or an EPUB; drafts as .html; 0.71 MB) · ~~97 Printable Paper~~
   (**built 5 Dec 2026** — CLAUDE.md §3 "Printable Paper"; graph, dot, lined, isometric and hexagon paper, music staves, handwriting and calligraphy
   guides, letter tracing in the Hershey fonts' single strokes, planners → a PDF at the exact size by MuPDF; 0.11 MB) · ~~18 Label & Sticker Sheet
   Maker~~ (**built 5 Dec 2026** — CLAUDE.md §3 "Label & Sticker Sheets"; 31 of Avery's A4 and US Letter layouts or a sheet of one's own, a list, one
   label repeated, numbered labels or a spreadsheet's rows, zint's QR codes and barcodes as vectors → a PDF at the exact size; 42 KB) · ~~90 Family
   Emergency Card~~ (**built 5 Dec 2026** — CLAUDE.md §3 "Family Emergency Card"; a fold-over wallet card, stickers on the label sheets and a lock-screen
   picture for each of the family, with a QR code of every detail in UTF-8; Save / Load details as a file; 39 KB) · ~~91 PDF Library Search~~ (**built 5 Dec
   2026** — CLAUDE.md §3 "PDF Library Search"; files or a folder read by MuPDF into SQLite's FTS5 in a worker, searched as it is typed, each page found
   with a snippet and a small picture with the words marked, the page large, a PDF opened at its page, a book in the EPUB Reader; 0.28 MB). Shared: MuPDF's layout and the Noto fonts, the EPUB writer, zxing's codes. **Group 5 built.**
6. **India first: money, IDs, places, dates** — ~~111 Trip Settle-Up~~ (**built 5 Dec 2026** — CLAUDE.md §3 "Trip Settle-Up"; every kind of split in
   whole paise, the fewest payments by a search over every grouping, each with the payee's UPI code; Save / Load details as a file; 27 KB) · ~~30
   Aadhaar & e-Invoice QR Verifier~~ (**built 5 Dec 2026** — CLAUDE.md §3 "Aadhaar & e-Invoice QR Verifier"; the Secure QR of every layout, its
   photo, UIDAI's signature checked with WebCrypto and UIDAI's keys, a mobile number or e-mail against its hashes, the older XML QR, an e-invoice's
   signed QR; from a picture, the camera, an e-Aadhaar PDF or pasted text; 33 KB) · 31 DIGIPIN & Plus Codes (**built 10 Dec 2026**: a DIGIPIN, a Plus Code — short with a town —, coordinates, a map link or your location → the others, map links, a QR code, several at once; 0.65 MB with the towns) · ~~34 Calendar Converter~~ (**built 10 Dec 2026** — CLAUDE.md §3 "Calendar Converter"; 14 calendars, each in English and its own script, the month with a second calendar under each day, days of note, new years, the same date every year; the browser's own calendars, with the official Chinese, Korean and Umm al-Qura tables where ICU is wrong; 46 KB). Shared: mathcore, zxing, WebCrypto. ≈ 0 MB.
7. **Folders on a PC (Windows and Linux)** — ~~102 Folder Space Map~~ (**built 10 Dec 2026** — CLAUDE.md §3 "Folder Space Map"; 0.23 MB) · ~~112 Backup
   Checker~~ (**built 10 Dec 2026** — CLAUDE.md §3 "Backup Checker"; 0.38 MB) · ~~20 Duplicate Photo Finder~~ (**built 10 Dec 2026** — CLAUDE.md §3 "Duplicate Photo Finder"; 86 KB) · ~~63 Photo Organizer~~ (**built 10 Dec 2026** — CLAUDE.md §3 "Photo Organizer"; 47 KB). **Group 7 done.** Shared: File System Access, hash-wasm, ExifTool. ≈ 0 MB.
All seven: ≈ 2 MB. **Picked by the owner, 28 Nov 2026 ("Ok go ahead with the order you suggest") — being built in this order;
each app taken off the lists below when it is built.** **Bigger — each after its size check:** U3 our own FFmpeg (the stabiliser, Rubber Band, VP9 / H.265; + 5 – 15
MB, 1 – 2 days) · 4 Document Converter (Pandoc, 58.6 MB) · 2 Photo Upscaler (4.8 MB; the best model 33.7) · 55 Cut Out Anything
(14 – 34 MB). Held back for room: 5 Vocal Remover (180 MB), 67 Object Eraser (208 MB), 22 LaTeX (≈ 175 MB). **Not suggested:**
118 (checked: no gain), 119 (bends the lazy-loading rule; measure first), 33 (the Number Detective reads phone numbers already).

## Size check of every candidate (20 Nov 2026)
The site is **512 MB** (511,614,356 bytes, `du -sb dist`, after Speech to Text was removed on 20 Nov 2026 — it was
763 MB) of GitHub Pages' 1 GB for a published site (read as 10⁹ bytes) → **488 MB of room**. A size here is what the tab would ship — one build, without source maps or debug copies —
measured on 20 Nov 2026 from the package's file list (`npm pack <pkg> --dry-run --json`) or the model's file list on
Hugging Face (`huggingface.co/api/models/<repo>/tree/main`). **"est."** = no published build that could be measured
from the sandbox (GitHub is not reachable there): measure it before building.
- **Nothing new — about 0 – 0.3 MB, the tab's own code; its engines are already on the site:** 3 Make PDF Searchable,
  9 Shamir Secret Split, 15 PDF Compare, 16 PDF Tables → Excel, 17 Video Face Blur,
  18 Label Sheets, 20 Duplicate Photos, 27 WireGuard, 30 Aadhaar / e-Invoice QR, 31 DIGIPIN, 34 Calendar Converter,
  36 Metadata Remover, 61 PDF Redact, 62 Authenticator Export, 63 Photo Organizer, 64 Subtitle
  Sync, 76 Screenshot Finder, 77 Paper Deadlines, 78 Bill Splitter by Photo, 79 Phone ⇄ PC Beam, 80 Measure from
  a Photo, 81 Camera Reader, 84 Number Detective, 85 Lecture Video → Slides, 88 Wi-Fi QR from a sticker,
  89 Visiting Card, 90 Emergency Card, 91 PDF Library Search, 92 Social Media Sizer, 93 Safe ID Copy, 94 Pulse from a
  Fingertip, 97 Printable Paper, 98 Old Photo Album Scanner, 99 Best Shot from a
  Video, 100 Magnifier, 102 Folder Space Map, 103 Handwriting Analysis,
  111 Trip Settle-Up, 112 Backup Checker; and 29 Breach Check, 52 Food Label, 53 Book Lookup (each needs its data-API host
  approved first).
- **Small — under 10 MB:** 1 Image to SVG 0.2 (vtracer / potrace) · 117 Clipart Maker ≈ 1 – 6 (vtracer < 1; a general
  cut-out model ≈ 4.7 if things and animals are cut out too — people use the model on the site) · 2 Photo Upscaler 4.8 (Real-ESRGAN general x4v3;
  the best model, x4plus, 33.7 at half precision / 67.1 full) · 6 GIF Maker 0.7 (gifski) · 7 AVIF / JPEG XL 7 (jSquash:
  AVIF 3.5 + 1.2, JXL 1.4 + 0.8; one-thread builds) · 8 age 0.1 · 10 Spell Checker ≈ 3 (Hunspell 0.8 + dictionaries,
  est.) · 11 BPM & Key 0.4 (aubio) · 19 Music Tags 0.7 (TagLib) · 23 Circuit Simulator ≈ 2 (est.) · 25 Chart Maker < 1
  (est.) · 26 Certificate Maker + 32 PDF Signatures ≈ 1 together (one Mbed TLS build, est.) · 33 Phone Numbers ≈ 1 – 2
  (libphonenumber, est.) · 35 DjVu ≈ 1 – 2 (est.) · 37 Hidden Message < 1 (steghide, est.) · 38 RAW Photos 1.4 (LibRaw)
  · 41 Favicon Maker 2.4 (resvg) · 42 Audio Effects ≈ 1 – 2 (SoX, est.) · 45 PARI/GP ≈ 5 – 10 (est.) · 47 Offline
  Wikipedia ≈ 2 – 5 (libzim, est.; the .zim files are the user's own, never hosted) · 48 ESP32 Flasher 0.5 · 57 Lottie
  1.2 (ThorVG) · 60 Code Screenshot ≈ 3 – 6 (Shiki 0.6 + the languages chosen) · 68 KeePass 0.3 (kdbxweb; Argon2 is on
  the site) · 70 CyberChef 9.0 (its OCR data left out: the site has Tesseract) · 86 Handwriting Font ≈ 1 (a font writer + tracing, est.) · 95 Regex from Examples ≈ 0.5 (grex, est.) · 105 Air-Gap Transfer ≈ 1 – 2 (libcimbar, est.) · 106 Articles → Kindle
  ≈ 0.5 (dom_smoothie, est.) · 107 Video Editor ≈ 5 – 10 (Omniclip, est.) · U4 JBIG2 ≈ 1, U5 unpaper < 1, U6 GMP
  ≈ 1 (est.).
- **Medium — 10 to 60 MB:** 4 Document Converter 58.6 (pandoc.wasm) · 12 CSV/Excel SQL 37 (DuckDB, one of its three
  builds: 35.9 + worker) · 21 Whiteboard 17.7 (Excalidraw with its fonts) · 24 Sky Map ≈ 20 – 50 (est.) · 28 Code Runner:
  Lua 0.5, Ruby + 30.6, PHP + ≈ 50 (its ICU data alone 30.8), C + ≈ 70 (est.) · 39 Image Converter 16.3 (ImageMagick) ·
  40 Panorama ≈ 10 – 15 (own OpenCV build with stitching, est.; opencv.js without it is 13.3) · 43 MIDI → MP3 ≈ 9 – 33
  (FluidSynth 2.4 + a SoundFont, est.) · 46 3D → STL 11.1 (OpenSCAD) · 49 R Console 48.7 (webR) · 54 Diagram Editor 49.5
  (draw.io 32.7.4, measured; 42.2 without templates and maths; built 28 Nov 2026 with 32.7.7 and PlantUML's converter: 52.9) · 55 Cut Out Anything 13.8 (SlimSAM, quantized; SAM 2.1 tiny 33.1) + Transformers.js ≈ 1 – 2 ·
  56 Flash Player 15.3 (Ruffle) · 58 Map Converter 40 (GDAL: 28.2 + 11.6 data) · 59 Retro DOS ≈ 8 – 18 (js-dos) · U2 Full
  Python ≈ 45 (Pyodide 13.9 measured + numpy / pandas / matplotlib, est.) · U7 PROJ ≈ 12 (est., with its database) · 104 Typst
  Studio ≈ 15 (the compiler + its fonts, est.) · 108 Audio Editor ≈ 10 – 20 (Wavacity, est.).
- **Large — over 60 MB:** 5 Vocal Remover 180.5 (HTDemucs; 113.1 for vocals only with Open-Unmix) · 22 LaTeX ≈ 175 (est.)
  · 50 Packet Capture 76 (Wiregasm: 73.4 + 2.6) · 51 Scratch 87 (the GUI) + the sprite and sound library it normally
  fetches from Scratch's servers · 67 Object Eraser 208 (LaMa) · 69 Data Notebook ≈ 70 (JupyterLite, est.).
- **Off the list:** U1 Hindi voices (owner's rule, 20 Nov 2026: no Hindi work).
- **In place of a tab's engine:** U3 our own FFmpeg build ≈ 36 – 46 MB in place of FFmpeg's 31 today (est.: + 5 – 15).
- **What could make room, biggest first** (Speech to Text, 238 MB, was removed on 20 Nov 2026): Text-to-Speech's Kokoro voices (US / UK) 94 MB or Piper's (Indian English) 73 MB · Code
  Formatter's Biome 67 MB (Prettier, JavaScript, would format those languages instead) · a whole tab's engine: Photo
  Dictionary 34, FFmpeg 31, OCR 27, EXIF 24. Or, removing nothing: a **second GitHub Pages site** of the owner's
  (`ddastoor.github.io/<another repo>/`) for big models — the same web address (origin), so the CSP and the "served from
  this site" rule hold, with its own 1 GB.

## Round 1 — top picks
| # | New tab | Open-source project | Engine | Download | Platform | Status |
|---|---|---|---|---|---|---|
| 2 | **Photo Upscaler**: 2× / 4×, sharpen blurry or small photos | Real-ESRGAN / Upscayl models | ONNX Runtime Web (already on the site for TTS) | 17–65 MB model | both | waiting |
| 4 | **Document Converter**: DOCX ⇄ Markdown / HTML / EPUB / ODT (owner, 20 Nov 2026: "include all the Pandoc uses when you come to the Pandoc app" — when it is built, every popular Pandoc use gets its own button, as in the FFmpeg tab, no command line needed; search the web for the popular uses first; what pandoc.wasm cannot do is added beside it by STANDING RULE #1 or said in the tab) | Pandoc | official pandoc.wasm | ≈ 50 MB | PC | waiting |
| 5 | **Vocal Remover / Karaoke**: split vocals from music | Demucs (stem separation) | ONNX Runtime Web | 80+ MB model | PC | waiting |

## Round 1 — also good fits
| # | New tab | Project | Notes | Status |
|---|---|---|---|---|
| 6 | **GIF Maker**: video or photos → high-quality GIF | gifski (Rust) | best-quality GIF encoder | **built 5 Dec 2026** — CLAUDE.md §3 "GIF Maker" (gifski-wasm, 0.31 MB on the site) |
| 7 | **AVIF / JPEG XL Converter** | libavif, libjxl (C/C++) | smaller photos than JPEG/WebP | waiting |
| 8 | **age Encrypt**: modern file encryption | age / rage format | files open with the standard `age` tool on any computer; can use our libsodium | waiting |
| 9 | **Shamir Secret Split**: split a password into N parts, any K recover it | ssss-style, in our own C | small; good for family emergency info | waiting |
| 11 | **BPM & Key Detector** for songs | aubio (C) | small | waiting |
| 12 | **CSV/Excel SQL**: query big spreadsheets with SQL | DuckDB-wasm (official) | PC; complements the SQLite tab | waiting |

## Round 2 — reuse engines already on the site (cheapest)
| # | New tab | Built from | What it does | Platform | Status |
|---|---|---|---|---|---|
| 17 | **Video Face Blur** | MediaPipe BlazeFace (already used by Blur & Redact) + WebCodecs | Blur every face (or chosen ones) through a whole video before sharing | both | **built 4 Dec 2026** — CLAUDE.md §3 "Video Face Blur" |
| 18 | **Label & Sticker Sheet Maker** | zxing-cpp + MuPDF (both on the site) | QR codes, barcodes or addresses laid out on standard A4 label sheets (e.g. 24 / 48 / 65 per page) → PDF to print | both | **built 5 Dec 2026** — CLAUDE.md §3 "Label & Sticker Sheets" |

## Round 2 — new open-source engines
| # | New tab | Open-source project | Engine | Download | Platform | Status |
|---|---|---|---|---|---|---|
| 19 | **Music Tag Editor**: title, artist, album, cover art for MP3 / M4A / FLAC / OGG | TagLib (C++, LGPL-2.1 / MPL-1.1) | own wasm build (taglib-wasm, MIT bindings, shows it works) | < 1 MB | both | waiting |
| 20 | **Duplicate Photo Finder**: find exact and near-duplicate photos to clean up a gallery | perceptual hashing (dHash/pHash, the method used by imagededup / dupeGuru) | own C in imgproc | none | both (folder picker on PC, multi-select on phones) | **built 10 Dec 2026** (`dupphotos` — CLAUDE.md §3 "Duplicate Photo Finder": Meta's PDQ ported to C in imgproc.wasm — chosen over pHash and dHash by measure, its eight turns and mirrors at once —, each near pair compared pixel by pixel (the same picture, an edited copy: something put on one, a few characters changed at the photos' own resolution); the photo kept, the copies marked, side by side; moved into a folder "Duplicates" on a PC; a list (.csv)) |
| 21 | **Whiteboard / Sketch Diagrams** (owner: keep): hand-drawn style diagrams, export PNG/SVG, open/save .excalidraw files | Excalidraw (MIT) | JavaScript only — no compiled equivalent (record in §3a); collaboration off | ≈ 2–3 MB | PC | waiting |
| 22 | **LaTeX Editor**: write LaTeX, get a PDF, fully offline | BusyTeX (TeX Live → WebAssembly; pdfTeX / XeTeX / LuaTeX) | own build from upstream; a curated package set hosted here (no package server) | large (≈ 175 MB with packages) | PC | waiting |
| 23 | **Circuit Simulator**: build electronic circuits and watch current flow (students, hobbyists) | Falstad / Sharp CircuitJS1 (GPL-2.0) | JavaScript (Java compiled with GWT) — no compiled equivalent | ≈ 2 MB | PC (works on tablets) | waiting |
| 24 | **Sky Map / Planetarium**: point the phone at the sky to name stars and planets | Stellarium Web Engine (AGPL-3.0, C) | official C source → wasm; star catalogue subset hosted here | tens of MB | both (sensors on phones) | waiting |
| 26 | **Certificate Maker**: CSR, self-signed certificates, PEM ⇄ DER ⇄ PFX/P12 | Mbed TLS (C, Apache-2.0) | own wasm build; complements Certificate Decoder | < 1 MB | PC (Software) | waiting |
| 27 | **WireGuard Config Generator**: keys + config file + QR for the phone app | WireGuard config format | our libsodium (X25519) + zxing QR | none | PC (Software) | waiting |
| 28 | **Code Runner**: Lua / Ruby / PHP / C snippets | Lua (MIT, C), ruby.wasm (official), php-wasm (official), wasm-clang (Apache-2.0) | own Lua build; official builds for the others | Lua < 1 MB; others 10–40 MB each | PC (Software) | waiting |
| 29 | **Password Breach Check** (inside Password Strength) | Have I Been Pwned "Pwned Passwords" range API (free, no key) | only the first 5 characters of the password's SHA-1 are sent (k-anonymity); **needs the owner's approval of a new data-API host** (`api.pwnedpasswords.com`) | none | PC (Software) | waiting |

## Upgrades to existing or planned tabs (round 2)
| # | Upgrade | Project | Notes | Status |
|---|---|---|---|---|
| U1 | **Hindi voices** in Text-to-Speech | Piper `hi_IN` voices (pratham, rohan) | same Piper engine already on the site; dataset licence is non-commercial (personal use is fine). The owner skipped Hindi for OCR, so ask first. | waiting |
| U2 | **"Full Python"** option in the planned Python tab | Pyodide (MPL-2.0, official CPython wasm) | numpy / pandas / matplotlib beside the built-in CPython 3.14 (standard library only); ≈ 10–30 MB, loaded only when chosen | waiting |
| U3 | **Our own FFmpeg build** for the FFmpeg tab (owner, 26 Nov 2026: the three new FFmpeg uses that need it go here — the other 22 are to-do #32): **(1) a good video stabiliser** — vid.stab (GPL-2.0; `vidstabdetect` + `vidstabtransform`, two passes; FFmpeg 5.1's `deshake` only moves the picture against the shake); **(2) high-quality pitch and speed change** — Rubber Band (GPL-2.0; `rubberband`; `atempo` crossfades its pieces — 1.3 dB lower on noise-like sound, to-do #23); **(3) VP9 and H.265 encoding** — libvpx-vp9 and x265 built without threads (in ffmpeg.wasm 0.12 they wait for ever for worker threads; GitHub Pages cannot give SharedArrayBuffer) | current FFmpeg (8.x) + the libraries the tab uses now (x264, LAME, Opus, Vorbis, libvpx, libwebp, freetype / fribidi / libass, zimg) + vid.stab + Rubber Band, compiled by us to WebAssembly (Emscripten, as ffmpeg.wasm's own build scripts, or libav.js's "fat" variant — docs/WASM-AUDIT.md, tab 149) | ≈ 1 – 2 days, then every FFmpeg job's suites again (FFmpeg changed some filters since 5.1: `silenceremove`); the stereo Opus workaround of to-do #23 (`OPUS_SAFE`) comes out if the new build passes the stereo checks; size ≈ 36 – 46 MB in place of today's 31 (est.) | waiting |

## Round 3 — open-source projects from anywhere (not only GitHub)

### India-first
| # | New tab | Open-source project / spec | Engine | Platform | Status |
|---|---|---|---|---|---|
| 30 | **Aadhaar & e-Invoice QR Verifier**: scan the Secure QR on an Aadhaar card / e-Aadhaar or a GST e-invoice; show the fields (and Aadhaar photo) and check the government's digital signature, offline | UIDAI Secure QR specification + UIDAI public certificate; GST e-invoice signed QR (NIC public key) | zxing (on the site) + own C (decompress, field layout) + the browser's WebCrypto RSA check | both | **built 5 Dec 2026** — CLAUDE.md §3 "Aadhaar & e-Invoice QR Verifier" (33 KB: the tab; the browser's DecompressionStream and WebCrypto in place of own C — the same zlib, compiled — zxing, MuPDF, devcore-x509 and devcore-ids on the site — docs/WASM-AUDIT.md 230). UIDAI's key of 2026 could not be fetched (uidai.gov.in is not reachable from where the site is built): pinned by its fingerprint, added by the reader in the tab; the e-invoice portals' keys are not published where a page can fetch them: added by the reader |
| 31 | **DIGIPIN & Plus Codes**: India Post's 10-character digital address ⇄ latitude/longitude, plus Google Plus Codes | DIGIPIN (India Post, Apache-2.0, `INDIAPOST-gov/digipin`); Open Location Code (Apache-2.0) | own C (tiny) | both | **built 10 Dec 2026** (`digipin` — CLAUDE.md §3 "DIGIPIN & Plus Codes") |
| 32 | **PDF Digital Signatures**: verify signed PDFs (DSC-signed, Aadhaar eSign) and sign with your own .pfx certificate | MuPDF (on the site) + Mbed TLS (Apache-2.0) | own wasm build of Mbed TLS | both | waiting |
| 33 | **Phone Number Checker**: valid or not, mobile/landline, country, E.164 / national format | Google libphonenumber (Apache-2.0, C++) | own wasm build | both | waiting |
| 34 | **Calendar Converter**: Gregorian ⇄ Indian National (Saka), Hijri, Hebrew, Persian, Chinese, Buddhist | ICU (in every browser, compiled C++) | browser `Intl` + own glue | both | **built 10 Dec 2026** (`calendars` — CLAUDE.md §3 "Calendar Converter": 14 calendars; ICU's Chinese, Korean and Umm al-Qura dates measured wrong in some years — the official tables carried beside it) |

### Documents, images, media
| # | New tab | Open-source project | Engine | Platform | Status |
|---|---|---|---|---|---|
| 35 | **DjVu → PDF / reader**: old scanned books (archive.org, Indian digital libraries) | DjVuLibre (GPL, C, SourceForge) | own wasm build | both | waiting |
| 36 | **Metadata Remover for any file**: PDF, Word, MP4, MP3, images — see it and strip it before sharing | ExifTool (Perl) on zeroperl (`@uswriting/exiftool`, Apache-2.0 wrapper) | Perl interpreter in wasm (removal with `-all=` to be tested) | both | waiting |
| 37 | **Hidden Message in Photo / Audio**: encrypt a message into a JPEG/BMP/WAV; files open with the standard `steghide` tool | steghide (GPL, C++, SourceForge) | own wasm build | both | waiting |
| 38 | **RAW Photo Developer**: camera RAW (CR2, NEF, ARW, DNG…) → JPEG with exposure/white balance | LibRaw (LGPL-2.1 / CDDL, C++) | own wasm build | both (big files best on PC) | waiting |
| 39 | **Any-Format Image Converter**: TIFF (incl. multi-page → PDF), PSD, TGA, BMP, ICO, EPS… | ImageMagick (`magick-wasm`, official, Apache-2.0-style licence) | official wasm build | both | waiting |
| 40 | **Panorama Stitcher**: join overlapping photos into one wide picture | OpenCV stitching module (Apache-2.0, C++) | own wasm build (opencv.js lacks stitching) | PC | waiting |
| 41 | **Favicon & App-Icon Maker**: one logo → favicon.ico + all PNG sizes + SVG render | resvg (Rust, permissive) + own ICO writer | own wasm build | both | waiting |
| 42 | **Audio Effects**: equaliser, bass boost, reverb, echo, chorus, fade, normalise | SoX (GPL/LGPL, C, SourceForge) | own wasm build | both | waiting |
| 43 | **MIDI Player → MP3**: play .mid files with real instruments and save audio | FluidSynth (LGPL, C) + a free General MIDI SoundFont | own wasm build + our LAME | both | waiting |

### Science, makers, software
| # | New tab | Open-source project | Engine | Platform | Status |
|---|---|---|---|---|---|
| 45 | **Number Theory Console**: factor and test numbers of any size, polynomials, modular arithmetic | PARI/GP (GPL, C; University of Bordeaux) | official WebAssembly build (or own) | PC | waiting |
| 46 | **3D Model from Code → STL**: write a shape, preview it, export for 3D printing | OpenSCAD (GPL, C++) | official openscad-wasm | PC | waiting |
| 47 | **Offline Wikipedia Reader**: open a downloaded .zim file (Wikipedia, Wiktionary, Stack Exchange) and browse it with no internet | Kiwix libzim (GPL, C++) | own wasm build | both (PC best: files are GBs) | waiting |
| 48 | **ESP32 / Arduino Flasher + Serial Monitor** | esptool-js (Espressif, Apache-2.0) | JavaScript + Chrome's Web Serial | PC (Chrome) | waiting |
| 49 | **R Console**: run R scripts and plots | webR (official R → wasm; R is GPL) | official wasm build | PC | waiting |
| 50 | **Packet Capture Viewer**: open .pcap/.pcapng files with Wireshark's own dissectors | Wiregasm (Wireshark → wasm, GPL) | official-community wasm build | PC (Software) | waiting |
| 51 | **Scratch for Kids**: block programming, save/open .sb3 files | Scratch GUI (MIT Scratch Foundation, BSD-3) | JavaScript, self-hosted | PC / tablet | waiting |

### Asked about by the owner (16 Nov 2026)
| # | New tab | Open-source project | Engine | Platform | Status |
|---|---|---|---|---|---|

**#54 Diagram Editor — built 28 Nov 2026** (the tab `diagram`; CLAUDE.md §3 "Diagram Editor"): its legal notes, the owner's question and its answer, the size check and the stateless plan were here; what was built follows them (the licence of v32.7.7 read again: plain Apache 2.0; the tab is called "Diagram Editor", not draw.io; draw.io's own loading logo left out of its page).
- **Not to be built until the owner says so** (the size rule).

### Need the owner's approval of a new data-API host (like the dictionary APIs)
| # | New tab | Data source | What is sent | Status |
|---|---|---|---|---|
| 52 | **Food Label Scanner**: scan a food barcode → ingredients, nutrition, allergens, Nutri-Score | Open Food Facts (open data, ODbL; free, no key) | the barcode number only | waiting |
| 53 | **Book Lookup by ISBN**: scan a book's barcode → title, author, cover, editions | Open Library (Internet Archive; free, no key) | the ISBN only | waiting |

### Upgrades to existing tabs (round 3)
| # | Upgrade | Project | Notes | Status |
|---|---|---|---|---|
| U4 | **Compress PDF: JBIG2** for black-and-white scans (often 5–10× smaller) | jbig2enc (Apache-2.0, C++) + Leptonica | own wasm build | waiting |
| U5 | **Doc Scanner / Make Searchable: unpaper** — deskew, remove black borders and specks | unpaper (GPL-2.0, C) | own wasm build | waiting |
| U6 | **Prime / LCM / GCD beyond 64 bits** | GMP (LGPL, C) | own wasm build; primality and GCD/LCM of any size | waiting |
| U7 | **Coordinates: UTM and other map grids** | PROJ (MIT, C++) | own wasm build | waiting |

## Round 4 — ready-made WebAssembly modules to use as they are (20 Nov 2026)
Asked by the owner: "are there any other ready popular interesting webassembly modules that u can pull in as is and make
a new app out of?" Answered with the ready-made ones already above (#2, #4, #7, #12, #28, #39, #46, #49; IDEAS.md: Typst,
Verovio, basic-pitch) and these new ones (npm versions checked 20 Nov 2026):
| # | New tab | Ready-made module | Platform | Status |
|---|---|---|---|---|
| 55 | **Cut Out Anything** (owner, 20 Nov 2026: "add it to potentials" — keep on the list): tap an object, pet or product in a photo → transparent PNG (the Background Remover does people only) | Segment Anything (SlimSAM / SAM 2 small) through Transformers.js 4.3 on ONNX Runtime Web (already on the site), Apache-2.0 | both | waiting |
| 56 | **Flash Player**: play old .swf games and animations offline (the user's own files) | Ruffle 0.8.0 (`@ruffle-rs/ruffle`, Rust → wasm, MIT OR Apache-2.0) | PC | waiting |
| 57 | **Lottie Animation Viewer**: open .json / .lottie animations, export GIF / MP4 / PNG frames | ThorVG (`@thorvg/lottie-player` 1.1.3 / `@lottiefiles/dotlottie-web` 0.83, MIT) | both | waiting |
| 58 | **Map File Converter**: KML / KMZ ⇄ GPX ⇄ GeoJSON ⇄ Shapefile ⇄ CSV | GDAL (`gdal3.js` 2.8.1, LGPL-2.1) | both | waiting |
| 59 | **Retro DOS PC**: run old DOS programs and games the user owns | js-dos 8.5 (DOSBox → wasm, GPL-2.0) | PC | waiting |
| 60 | **Code Screenshot**: code → a styled, syntax-highlighted PNG / SVG | Shiki 4.6 (MIT; its regex engine Oniguruma as wasm; mostly JavaScript — reason to record in §3a if accepted) | PC (Software) | waiting |

## Round 5 — everyday tools (20 Nov 2026)
Asked by the owner: "any other cool open source projects out there that I could actually use in day-to-day life?" —
the owner said "add all ten". Every one runs in the browser on the device; none uploads anything. Build none until picked.
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 62 | **Authenticator Export Reader**: read Google Authenticator's "Transfer accounts" QR (`otpauth-migration://`) → each account with its own QR, to back up 2FA or move it to another app | zxing-wasm + devcore's protobuf reader (on the site) | both | waiting |
| 63 | **Photo Organizer**: rename photos by the date taken, shift a wrong camera clock, find photos without a date | ExifTool (on the site) + File System Access | PC | **built 10 Dec 2026** (`photoorg` — CLAUDE.md §3 "Photo Organizer": ExifTool's library driven by our Perl in one interpreter a worker — the date taken, its source and the camera of every photo and video; renames by patterns into year / month / day folders, companions together, clashes numbered, swaps through temporary names; a camera's clock put right — an amount, a photo whose real time is known, one zone to another — with its sidecars; dates written into photos without one; every change undone; a list (.csv)) |
| 64 | **Subtitle Sync**: shift or stretch an .srt to match a video, or line it up with the speech automatically (ffsubsync's method, MIT) | audio.wasm + a voice detector (RNNoise's, on the site) — built with Earshot (measured better: docs/WASM-AUDIT.md 222) | both | **built 5 Dec 2026** — CLAUDE.md §3 "Subtitle Sync" |
| 67 | **Object Eraser**: paint over a photobomber, a wire or a blemish and it is filled in | LaMa (Apache-2.0) on ONNX Runtime Web (on the site), ≈ 200 MB model | PC | waiting |
| 68 | **KeePass Vault Viewer**: open a .kdbx (KeePass, KeePassXC, KeePassDX), search, copy passwords, 2FA codes | kdbxweb (MIT, JavaScript) + hash-wasm's Argon2 (on the site) | both | waiting |
| 69 | **Data Notebook**: pandas and charts on a CSV / Excel file, offline | JupyterLite (BSD-3) on Pyodide (MPL-2.0) | PC | waiting |
| 70 | **CyberChef**: GCHQ's data toolkit — 400+ operations chained into recipes (decode, decompress, extract, convert) | CyberChef (Apache-2.0, JavaScript: a reason to record in §3a if accepted) | PC | waiting |

## Round 6 — asked for by the owner (20 – 21 Nov 2026)
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 72 | **PDF / EPUB Creator** (owner, 21 Nov 2026: "add a new potential app … PDF/EPUB creator … PC only … kind of like a rich text editor where the user can either type, copy, paste, and even embed another PDF and copy paste pictures, insert pictures, and finally there should be an option to convert to either PDF or EPUB. Use all the existing functionality that is already there"): a rich-text editor (headings, bold / italic / underline, lists, links, tables, alignment); text typed or pasted (pasted web / Word text keeps its formatting, cleaned); pictures pasted, dropped or inserted (the camera beside the picker — owner rule); another PDF embedded — its pages as pictures, or chosen pages; then **Save as PDF** or **Save as EPUB** | Reuses what is on the site: MuPDF's HTML engine and Noto Sans (`src/lib/htmlpdf.ts`, the GST Invoice / Resume PDFs — fonts subset, links kept), the EPUB writer of PDF → EPUB (`src/lib/pdf2epub.ts`: XHTML pages, nav, NCX, JPEGs), MuPDF to draw an embedded PDF's pages, the codec worker (MozJPEG / OxiPNG) and the shared picture picker with camera; the editor itself is the browser's own editing on our TypeScript (as the Markdown Editor's toolbar) — WebAssembly first would be checked for any editor engine before a JS one (ProseMirror ≈ 0.3 MB if needed). Size: ≈ 0 MB new (no new engine); a JS editor library at most ≈ 0.3 MB | PC | **built 5 Dec 2026** — CLAUDE.md §3 "PDF / EPUB Creator" (0.71 MB: Noto Sans bold italic and the tab; no editor library) |
| 74 | **JS/TS → WebAssembly sweep** (not a tab — moved here from `todo.md` item 1 by the owner, 21 Nov 2026: "for now move 'JS/TS → WebAssembly sweep' from to-do to potentials.md"; the owner's words when it was added, 17 Nov 2026: "Do another sweep and as far as possible replace as much JS/TS code as you can into WebAssembly modules (JS/TS to WebAssembly build-out) if possible, only if doable and possible"): follow STANDING RULE #1 (an existing tried-and-tested WebAssembly module first — used for what it covers, the rest beside it; else our own WebAssembly build from open-source code, a port where the code exists only as JS/TS; JS/TS kept only where that is not doable, the reason in CLAUDE.md §3a) and STANDING RULE #2 (extensive tests for whatever moves). Starting points: CLAUDE.md §3a's "JavaScript-only components" table and audit list (`src/lib/curl.ts` → devcore; zip.js, mediabunny, OpenPGP.js, Mermaid, Prettier, TensorFlow.js) and its "Deliberately left in TypeScript" notes; then every `src/tools/**/*.ts` and `src/lib/*.ts` for loops, parsers and maths still in TypeScript | per item: an existing module where one fits, else our own Rust / C build into `wasm/` | — | waiting |

## Round 7 — things people didn't know they needed (21 Nov 2026)
Owner, 21 Nov 2026: "think of some cool new app ideas and utilities which we humans didn't know we needed. But once we
use them, we wonder how we existed without them" — then: "Add all these latest suggestions to potentials.md." Each runs
on the device and keeps nothing between visits; most only put engines already on the site together (size: ≈ 0 MB new).
**Windows and Linux alike (owner, 21 Nov 2026: "make a note that all these most recent PC Power tools … obviously work on
both Linux and Windows"):** every PC tool of this round — the Folder Space Map, the Backup Checker and Clean Link among them, Lecture Video →
Slides, Regex from Examples — works the same on Windows and Linux (Chrome or Edge; X11 and Wayland), as every tab must
(CLAUDE.md §1, rule 8); its suite runs on both kinds of system's paths and file dialogs where they differ.
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 79 | **Phone ⇄ PC Beam**: send files or text between a phone and a PC straight over the Wi-Fi — no app, account or server: the two screens connect by scanning each other's QR codes (the connection offer and answer, compressed), then the browser's own peer-to-peer link carries the files | WebRTC data channels (the browser's, compiled C++) + zxing (on the site) + fflate; to check first: networks that keep devices apart (guest / office Wi-Fi), iPhone Safari | both | waiting |
| 85 | **Lecture Video → Slides PDF**: drop a recorded class or webinar → each slide caught once when it changes → a searchable PDF of the slides (and their text as .txt) | WebCodecs + mediabunny or ffmpeg.wasm, imgproc (slide changes), Tesseract, MuPDF — all on the site | PC (long videos) | **built 5 Dec 2026** — CLAUDE.md §3 "Lecture Video → Slides" |
| 86 | **Your Handwriting as a Font**: print a grid, fill it by hand, photograph it → a .ttf / .otf of your own handwriting to use anywhere | imgproc (the page found and straightened) + tracing (potrace / vtracer — #1's) + a font writer: candidates Google's `write-fonts` (Rust, Apache-2.0 / MIT) as own wasm, fontTools in the Python tab's CPython | both | waiting |
| 90 | **Family Emergency Card**: a wallet card (85.6 × 54 mm) and a bag sticker with blood group, allergies, medicines and emergency numbers, as text and a QR any phone reads offline → printable PDF; "Save details / Load details" as a file of your own, like the GST Invoice | zxing + MuPDF's HTML layout with Noto Sans (on the site) | both | **built 5 Dec 2026** — CLAUDE.md §3 "Family Emergency Card" (the pages as vectors, `src/lib/vecpage.ts`, not MuPDF's HTML layout; a lock-screen picture beside the card and the stickers) |
| 91 | **PDF Library Search** (owner, 21 Nov 2026: "ok add PDF Library Search" — from the second batch of round 7's question; asked how a web app takes a folder: the browser hands the page the files the reader picks or drops, nothing goes to a server): choose or drop a folder of PDFs and EPUBs ("Choose a folder", a folder dragged from Explorer / Dolphin, or File System Access on Chrome for PCs — Chrome's dialog says "upload", though the files only reach the page in the browser) → every word of every file searchable, each hit with its page and a small preview, a click opens that page; the index lives in memory and goes with the tab | MuPDF (on the site: text of PDFs and EPUBs, page previews) + an index and search of our own in WebAssembly (textcore / textkit) | both (folders on PCs; on phones many files picked at once) | **built 5 Dec 2026** — CLAUDE.md §3 "PDF Library Search" (0.28 MB: the tab and its worker; the index SQLite's FTS5, on the site, not one of our own in textcore — docs/WASM-AUDIT.md 228) |
| 92 | **Social Media Sizer** (owner, 21 Nov 2026: "add to potentials.md … Social Media Sizer" — round 7's second batch): one photo → every size at once — WhatsApp DP, Instagram post (square and 4 : 5), story, carousel slices and the 3 × 3 grid, YouTube thumbnail, LinkedIn and X banners — the crop following the faces; each picture saved, or all as a .zip | MediaPipe BlazeFace (on the site) + @jsquash/resize and MozJPEG (on the site) + fflate (on the site) | both | **built 4 Dec 2026** — CLAUDE.md §3 "Social Media Sizer" |
| 94 | **Pulse from Your Fingertip** (owner, 21 Nov 2026: "add … Pulse from Your Fingertip"): a finger over the phone's back camera with the flash on → the pulse in about 20 seconds from the red light that changes with each heartbeat (photoplethysmography), with a signal-quality bar and the wave drawn; "not a medical device" said plainly. The flash is switched on by the page where the browser allows it (Android Chrome); iPhone Safari gives a page no flash control — bright light behind the finger instead, less sure | the camera (`src/lib/livecam.ts`) + own C (band-pass filter, peaks and autocorrelation; in audio.wasm or a small module of its own) | mobile only (needs a phone's camera and flash) | waiting |
| 95 | **Regex from Examples** (owner, 21 Nov 2026: "add … Regex from Examples"): type a few strings that should match (and, optionally, some that should not) → the regular expression — digits as \\d, repeats folded, case and anchors as chosen — with "Try it in the Regex Tester" | grex (Peter M. Stahl, Rust, Apache-2.0): its own WebAssembly build if one is published (to check), else our own build of the crate | PC (Software) | waiting |
| 97 | **Printable Paper** (owner, 21 Nov 2026: "add …" — round 7's third batch): graph (1 / 2 / 5 mm), dotted, isometric, hexagonal, music staff, calligraphy and handwriting guides, kids' letter-tracing sheets (A – Z, 0 – 9, cursive), planner pages (day, week, month, to-do) → a PDF at the exact size (A4, A5, Letter) with margins for a binder | MuPDF (on the site: vector lines at exact sizes) + the handwriting and Noto fonts on the site | both | **built 5 Dec 2026** — CLAUDE.md §3 "Printable Paper" (0.11 MB: the tab and the Hershey fonts' single strokes for tracing) |
| 99 | **Best Shot from a Video** (owner, 21 Nov 2026: "add …" — round 7's third batch): a short video of kids, pets or a moment → the sharpest frames where every face has its eyes open (and smiles, if asked) → full-size photos | WebCodecs + mediabunny, MediaPipe Face Landmarker (its blink and smile scores), imgproc (sharpness), MozJPEG — all on the site | both | **built 4 Dec 2026** — CLAUDE.md §3 "Best Shot from a Video" |
| 102 | **Folder Space Map** (owner, 21 Nov 2026: "add …" — round 7's third batch); asked whether a whole drive would run out of memory — no: only the files' names, sizes and dates are read, never their contents (a million files ≈ 100 MB of list), and Chrome keeps pages out of system folders and, it seems, the top of a drive — so a big folder (Documents, Downloads, Videos, a data drive's folders)): what fills a folder as nested boxes, the biggest, oldest and duplicate files (same size first, then only those hashed in 4 MB slices) | File System Access (Chrome, Edge on PCs) + hash-wasm (on the site) + an own treemap layout in WebAssembly | PC — Windows and Linux | **built 10 Dec 2026** (`spacemap` — CLAUDE.md §3 "Folder Space Map": d3-hierarchy's squarify ported to Rust in devcore-folders.wasm, every box d3's to the last bit; biggest, oldest, newest, kinds, extensions; duplicates by the first 4 MB, then whole) |
| 104 | **Typst Studio** (owner, 21 Nov 2026: "add …" — round 7's fourth batch, open-source projects included): write letters, reports, résumés, invoices and slides in Typst's simple markup → a beautiful PDF beside it, updated as you type; templates to start from; open / save .typ files. Typst's online package registry is code fetched at run time — not allowed: a chosen set of packages is hosted here instead | Typst (typst/typst, Rust, Apache-2.0) as WebAssembly — the existing build of typst.ts (Myriad-Dreamin, Apache-2.0) first; its fonts hosted here | PC (an editor; phones could view) | waiting |
| 105 | **Air-Gap File Transfer** (owner, 21 Nov 2026: "add …" — round 7's fourth batch, open-source projects included): move a file between a PC and a phone with no network at all — one screen plays animated colour codes (with error-correcting fountain codes, so missed frames do not matter), the other's camera films them and rebuilds the file; for sensitive files and places without Wi-Fi | libcimbar (sz3/libcimbar, C++, MPL-2.0; its authors' own WebAssembly build of the encoder and decoder) + the live camera (on the site) | both | waiting |
| 107 | **Simple Video Editor** (owner, 21 Nov 2026: "add …" — round 7's fourth batch, open-source projects included): a timeline — trim, split and join clips and photos, text titles, music with fades, simple transitions → MP4 (H.264 / AAC), all in the browser | Omniclip (omni-media/omniclip, open source, on the browser's WebCodecs — its licence and upkeep to check) or our own on mediabunny + WebCodecs (on the site) | PC | waiting |
| 108 | **Audio Editor** (owner, 21 Nov 2026: "add …" — round 7's fourth batch, open-source projects included): Audacity in the browser — several tracks, cut / copy / paste, effects, noise reduction, fades, record → WAV / MP3 | Wavacity (Audacity compiled to WebAssembly, GPL — its upkeep and size to check) + our LAME for MP3 (on the site) | PC | waiting |
| 111 | **Trip Settle-Up** (owner, 21 Nov 2026: "add …" — round 7's fifth batch): every expense of a trip or a shared flat's month — who paid, how much, for whom (everyone, some of them, or unequal shares) → each person's balance in whole paise and **the fewest payments that settle everyone** (exact for groups up to about 20: a search for groups whose balances cancel; beyond that, the largest debt paid to the largest credit — never more than one payment fewer than the people), each payment with a UPI QR and link for the exact amount to the payee's UPI ID, and a summary to share on WhatsApp; "Save details / Load details" as a file of one's own (like the GST Invoice), since nothing is kept between visits. Unlike #78 (one bill, by photo) and the Tip & Bill Splitter (one bill, equal shares) | own C in mathcore (balances, the settlement search) + the QR tab's `upi()` and zxing (on the site) | both | **built 5 Dec 2026** — CLAUDE.md §3 "Trip Settle-Up" (27 KB: the tab; mathcore's `m_trip_split` and `m_settle` — docs/WASM-AUDIT.md 229) |
| 112 | **Backup Checker** (owner, 21 Nov 2026: "add …" — round 7's fifth batch): choose the original folder and its copy (an external disk, a pen drive, a network share mounted on the PC) → every file compared: missing from the copy, extra in it, changed (size and date first; the contents by hash when asked — BLAKE3 in 4 MB slices in the hash worker), moved to another folder (found by its hash), and names the other system cannot hold (Windows' forbidden characters and reserved names, two names differing only in case — fine on Linux, one file on Windows —, paths beyond 260 characters, files over 4 GB for a FAT32 pen drive) → a report to save (.txt / .csv); nothing is ever written to either folder. Only names, sizes and dates are read unless the contents are compared (as #102) | File System Access (Chrome, Edge on PCs) + hash-wasm (on the site) + own Rust in devcore for the comparison | PC — Windows and Linux | **built 10 Dec 2026** (`backup` — CLAUDE.md §3 "Backup Checker": two folders matched folder by folder in devcore-backup.wasm — names written otherwise, a drive's clock, the names Windows or Linux cannot hold —; the contents by BLAKE3 on request, moves found by their contents; a report (.txt) and a list (.csv)) |

## Round 8 — free online data (21 Nov 2026)
Owner, 21 Nov 2026: "Any cool new app ideas so that the app connects to free APIs out there on the internet, whether it's
sports, wallpapers, space, cool facts, trivia, something fun, anything?" — then picked the three below. Each fetches
**data** from a public service, which the hard requirements allow (CLAUDE.md §1, rule 2) — but every host must first be
approved by the owner and added to the CSP's `connect-src`, §3a "Approved data APIs" and `no-external.e2e.mjs` (picking
the tab after the size check is that approval). Only services that need **no key or account** (a key in a public page is
public). Pictures are fetched through `connect-src` and shown from `blob:` URLs, so `img-src` stays `'self'`; only the
search words go out; a service that is down is said in words.
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|

## Round 9 — asked for by the owner (26 Nov 2026)
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|

## Round 10 — asked for by the owner (27 Nov 2026)
Asked by the owner: "Suppose we merge all the WebAssembly modules into one big WebAssembly modules for the sake of efficiency
and speed. Is that a good idea or not a good idea?" — **not done**: every tab would fetch and compile all 73 modules (213 MB)
instead of its own (the start page fetches none, the Word Counter 0.2 MB) — too large for an iPhone, and WebAssembly memory
never shrinks, so nothing could be let go when a tab is left (CLAUDE.md §4); the toolchains cannot be linked into one module
(Go's and .NET's runtimes, TeaVM's WebAssembly GC, the official Emscripten builds of FFmpeg, MuPDF, SQLite and ONNX Runtime
with their own glue); BusyBox (GPL-2.0 only) cannot be one program with MuPDF (AGPL-3.0) or Apache-2.0 code; one fault — such
as FFmpeg's damaged memory (to-do #32) — would reach every tool; any change would make every visitor fetch all of it again;
the site keeps every file under 100 MB (CLAUDE.md §5.1j). Two smaller ideas instead — the owner: "Ok, add both to potentials":
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 118 | **One module for the three small engines** (not a tab): mathcore (151.6 KB, 65 KB gzipped), crypto (57.1 KB, 23 KB) and textcore (40.2 KB, 15 KB) linked into one of about 249 KB (104 KB gzipped) — one download and one compilation where a page needs two of them. **Checked on 27 Nov 2026: likely no gain.** Only Mock Data loads two of them together (crypto and mathcore, fetched side by side — over HTTP/2 the second request costs almost nothing); otherwise they meet only when the search box (textcore, fetched on its first use) is used on a page whose tab has one of the others, at another moment; and every tab that needs one of them would fetch all three — Random Number, List Picker, Team Splitter, UUID and Line Tools' shuffle 23 → 104 KB gzipped, the search box 15 → 104 KB. Do it only if a measurement shows a gain (the time to a tab's first result, on a first visit and cached, on a PC and a phone) | our own C (`wasm/mathcore`, `wasm/crypto`, `wasm/textcore`) built into one WASI reactor with one memory; the search box keeps an instance of its own | — | waiting |
| 119 | **Fetch ahead** (not a tab): when the pointer rests on a tab's card or its tab (on phones, which have no hover: as a touch starts), start fetching what that tab needs into the browser's cache — its code at once, its engine too where the engine is small — so the tab opens and gives its first result sooner. **Checked on 27 Nov 2026:** the tabs' code is small (half of the build's 310 code files are under 7.4 KB, nine in ten under 141 KB), so fetching it ahead saves about one round trip to the site (not measured yet); the engines are what takes seconds (MuPDF 9.9 MB, ExifTool 24 MB). **Fetching an engine before its tab is used bends the owner's rule of lazy loading** (CLAUDE.md §1 rule 11, §4: an engine is fetched on first use, never as the tab opens): it would only fill the browser's cache — nothing compiled, no memory held, the release on leave unchanged —, but a card the pointer rests on and that is not opened costs its data. So: the owner's word on that first; engines of a few MB only (never Biome's 67 MB, FFmpeg's 31 MB or a model); nothing where the browser asks to save data or the connection is slow; `tests/e2e/lazy.e2e.mjs` learns the rule; measure first (a click to a tab's first view and to its first result, on a PC and a phone) | the browser's own preloading (`<link rel="modulepreload">` for a tab's code — what a click fetches anyway —, a low-priority `fetch()` for an engine) — nothing new, ≈ 0 MB | — | waiting |

## Round 11 — the phone's own hardware, mobile only (owner, 28 Nov 2026)
Owner, 28 Nov 2026: "suggest many more cool, fun, useful, wild and unique utils for potentials.md for mobile only that include
bar codes, camera, mic, gyroscope, accelormeter, bluetooth, wifi, other phone sensors, location services.. all these can pull
data from api/live servers as i said before, but all code should be statically pulled in statically and hosted on the app
site... if the particular phone model doesn't have that sensor a simple message should show up on the main page saying
something like 'sorry your phone doesn't support necessary hardware/feature'".
- **Mobile only** (`platform: 'mobile'`, hidden on PCs) — each built on what the phone's browser lets a page use; **code** only
  from this site (models and engines vendored and pinned), **data** (the services named) from their hosts while the app runs,
  each host approved when the app is picked (CLAUDE.md §1 rule 2, §3a).
- **The phone lacks it → the app's first page says so:** "Sorry — your phone doesn't support <the camera's light / Bluetooth /
  NFC / AR / a motion sensor …>, which this app needs", with what it needs and which phones have it — found by feature
  detection as the app opens (Bluetooth, NFC, AR, the battery, the torch's capability), or when no reading comes within a
  second or two after Start (motion, compass — iPhones ask for leave first; the Bubble Level and the Compass already do this).
- **Which phones:** Chrome on Android gives a page the most — Web Bluetooth, Web NFC, the torch, vibration, the battery's
  level, the network's type, the contact picker, AR (WebXR on ARCore phones); iPhones (Safari, and every iPhone browser, which
  is Safari inside) give the camera, the microphone, motion and compass (after a tap), location and Web Share, but none of
  Bluetooth, NFC, AR, the battery or vibration — there these apps show the message. A page cannot scan Wi-Fi networks or read
  signal strength, the barometer, the proximity sensor or the phone's temperature on either: none of the apps below needs them.
- **Background:** a web page works while it is open and on screen (the screen kept on where an app must keep watching); it
  cannot run with the screen off like an installed app — said in the apps that watch or count for a long time.

**The camera (and its light)**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 120 | **Torch, SOS & Morse Light**: the camera's light as a torch, a strobe, SOS, or any text flashed in Morse code; the screen as a white light where the torch cannot be switched | the camera track's `torch` (getUserMedia); the Morse table of the Morse Code tab (on the site) · ≈ 0 MB | mobile — the torch on Android (Chrome); on an iPhone where Safari offers it, else the screen | waiting |
| 121 | **Morse Reader**: point the camera at a blinking light — a torch, a lamp, another phone running #120 — or let the microphone hear the beeps → the dots and dashes read and written out as text | imgproc's brightness per frame, Web Audio, the Morse tab's table (on the site) · ≈ 0 MB | mobile | waiting |
| 122 | **Colour Picker & Namer**: the crosshair names the colour under it ("dusty rose · #C8A2A8"), the scene's palette, the nearest of the paint shades you type in; says it aloud — and a view of the scene as colour-blind people see it | imgproc's k-means (on the site), open colour-name lists (CC0) · < 0.1 MB | mobile | waiting |
| 123 | **Object Counter**: photograph pills, coins, seeds, screws, bricks or eggs → each counted and numbered on the picture; a tap adds or takes one away | imgproc's regions (on the site) · ≈ 0 MB | mobile | waiting |
| 124 | **Bowling Speed (cricket)**: film a delivery in slow motion from beside the pitch → tap the release and the bounce → the speed in km/h from the pitch's 20.12 m, frame by frame; a throw, a kick or a smash the same way | WebCodecs' frame times (the browser's own), our arithmetic · ≈ 0 MB | mobile (slow motion where the camera offers it) | waiting |
| 125 | **Medicine Expiry Check**: photograph a medicine strip or bottle → its name, batch, expiry date and MRP read; "expired" or how long is left, in big letters and aloud — for elders | the OCR's reading path, the Paper Deadlines tab's date readers, the Text-to-Speech voices (all on the site) · ≈ 0 MB | mobile | waiting |
| 126 | **Meter Reading Snap**: photograph the electricity, water or gas meter's seven-segment display → the reading, the units since the last reading you type in, the bill by your state's slab tariff | ssocr (GPL-3.0, C → our WebAssembly) · < 0.2 MB | mobile | waiting |
| 127 | **Vehicle Number → RTO**: photograph a number plate → its state, district and RTO (the Number Detective's tables) — not the owner, which is not public | the OCR + devcore-ids.wasm (on the site) · ≈ 0 MB | mobile | waiting |
| 128 | **Sudoku from a Photo**: photograph the newspaper's sudoku → the grid read, solved, and the answer (or one hint at a time) drawn over the photo | the OCR's page finder and Tesseract's digits (on the site), our solver in C · < 0.1 MB | mobile | waiting |
| 129 | **Light Painting & Long Exposure**: the phone held still stacks the camera's frames → light trails of traffic, a sparkler's writing on Diwali, star trails, silky waterfalls; saved as a photo | imgproc's frame stacking (on the site, a new op) · ≈ 0 MB | mobile | waiting |
| 130 | **Time-lapse Camera**: a sunset, a flower opening, clouds — a frame every few seconds while the screen stays on → an MP4 | WebCodecs + mediabunny (on the site) · ≈ 0 MB | mobile | waiting |
| 131 | **Motion Watch**: the phone on a shelf watches a door, a cot or a shop counter; a movement or a sound beeps and keeps snapshots with their times — nothing is sent anywhere | imgproc's frame differences, Web Audio's levels · ≈ 0 MB | mobile | waiting |
| 132 | **Clap or Smile Shutter**: a clap, a shout or everyone smiling takes the photo — group photos without running back from a timer | Web Audio's onsets; MediaPipe's face landmarks (on the site) for smiles · ≈ 0 MB | mobile | waiting |
| 133 | **Funny Face Camera**: moustaches, a turban, glasses, dog ears and masks of our own drawing on faces live; saved as a photo or a short video | MediaPipe Face Landmarker (on the site) · ≈ 0.1 MB | mobile | waiting |
| 134 | **Air Drawing**: draw in the air with a fingertip in front of the camera; the strokes stay on the video; saved as a picture or a clip | MediaPipe Hand Landmarker · ≈ 8 MB (est.) | mobile | waiting |
| 135 | **Rep Counter & Yoga Check**: the camera counts push-ups, squats and sit-ups by the body's joints; in a yoga pose it compares your joints' angles with the asana's and says what to straighten | MediaPipe Pose Landmarker (lite) · ≈ 6 MB (est.) | mobile | waiting |
| 136 | **What's in Front of Me? (for the blind)**: point the camera → it says what it sees ("a chair ahead, a door on the left, two people") and reads any text aloud | MediaPipe Object Detector (EfficientDet-Lite0, 80 everyday objects), the OCR and the voices (on the site) · ≈ 5 MB (est.) | mobile | waiting |
| 137 | **Drowsy Driver Alert**: the phone on the dashboard watches the driver's eyes; long blinks or a nodding head sound a loud alarm — an aid on long drives, never a safety device | MediaPipe Face Landmarker (on the site) · ≈ 0 MB | mobile | waiting |
| 138 | **AR Tape Measure**: tap points in the camera's view of the room → the lengths between them, drawn where they are; a door, a wall, a table (#80 measures from a photo with a card or a sheet in it; this needs nothing in the picture) | WebXR hit testing (the browser's ARCore) · ≈ 0 MB | mobile — Android ARCore phones (Chrome); iPhone: the sorry message | waiting |
| 139 | **Will It Fit? (AR)**: a box the size of a 55-inch TV, a fridge, a sofa, a cupboard (or any size typed in) placed in your room to walk round before you buy | WebXR · ≈ 0 MB | mobile — Android ARCore phones | waiting |
| 140 | **Level Line**: a level or plumb line drawn over the camera's view — hang pictures, shelves and tiles straight; marks where to drill | the camera + the tilt (DeviceOrientation) · ≈ 0 MB | mobile | waiting |
| 141 | **Stock Counter**: scan the barcodes of a shop's or a godown's goods → a count for each item, edits by tap → Excel / CSV for the stock-taking | zxing-wasm and sheet.wasm (on the site) · ≈ 0 MB | mobile | waiting |
| 142 | **QR Treasure Hunt**: make clue cards as QR codes to hide round the house or the school; the players scan them in order and each opens the next clue | zxing-wasm (on the site) · ≈ 0 MB | mobile | waiting |

**The microphone**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 143 | **Sound Identifier**: listens and names what it hears — a dog, a siren, a baby crying, a pressure cooker's whistle, the doorbell — and can flash or vibrate for it, for people who are hard of hearing | YAMNet (Google, Apache-2.0, 521 kinds of sound) on MediaPipe's audio classifier · ≈ 4 MB (est.) | mobile | waiting |
| 144 | **Bird Song ID**: record a bird singing → its name, Indian species among them, and how sure | BirdNET (Cornell Lab and TU Chemnitz; model CC BY-NC-SA 4.0 — personal use), its TensorFlow Lite model · ≈ 50 MB (est.) | mobile | waiting |
| 145 | **Hearing Test**: with earphones, tones from 250 Hz to 8 kHz, softer and softer, each ear → your audiogram and what it means (a reason to see an ENT doctor, not a diagnosis) | Web Audio, our steps · ≈ 0 MB | mobile | waiting |
| 146 | **Sleep Sounds Log**: the phone by the bed keeps the night's sound levels; snoring, sleep-talking and noises marked with their times; listen to those moments, nothing kept after | Web Audio, audio.wasm (on the site); #143's model for snoring · ≈ 0 MB | mobile | waiting |
| 147 | **Echo Ruler (sonar)**: the phone chirps and listens for the echo → how far the wall is (a few metres); a room's echo time (RT60) for musicians | Web Audio, chirps and cross-correlation in our C · ≈ 0 MB | mobile | waiting |
| 148 | **Sound Share**: send a short text, a link, a UPI ID or a Wi-Fi password to phones nearby by sound — no internet, no pairing, no app | ggwave (MIT, C++, its WebAssembly build) · ≈ 0.2 MB | mobile | waiting |
| 149 | **Noise Evidence**: sound levels with the time and the place, for a complaint about loudspeakers at night or building work → a PDF with the readings and a graph | the Sound Meter's levels, location, MuPDF (on the site) · ≈ 0 MB | mobile | waiting |
| 150 | **RPM from Sound**: hold the phone near a ceiling fan, a motor, a pump or an engine → its speed in turns a minute from the sound's pitch | an FFT in audio.wasm · ≈ 0 MB | mobile | waiting |

**Motion: accelerometer, gyroscope, magnetometer**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 151 | **Pothole Mapper**: on a ride the phone notes every jolt with its place → the road's bad patches as a list and a GPX / CSV to report or share | DeviceMotion + Geolocation · ≈ 0 MB | mobile | waiting |
| 152 | **Height Meter**: aim at the top of a tree, a building or a flagpole → its height from the angle and your distance (paced or typed) | DeviceOrientation, our trigonometry · ≈ 0 MB | mobile | waiting |
| 153 | **G-Force Meter**: the pull of a car, a bike, a ride or a lift, live, with its peaks; a lift's speed between floors | DeviceMotion · ≈ 0 MB | mobile | waiting |
| 154 | **Vibration Meter**: the phone on a table, a washing machine or a fan's base → the shaking live, its frequency and its peaks (a tremor too) | DeviceMotion + an FFT · ≈ 0 MB | mobile | waiting |
| 155 | **Jump Meter**: jump holding the phone → your jump's height from the time in the air | DeviceMotion · ≈ 0 MB | mobile | waiting |
| 156 | **Walk Counter**: a walk's steps, distance and pace while the page is open and the screen on — no account, nothing kept | DeviceMotion, our step detector · ≈ 0 MB | mobile | waiting |
| 157 | **Metal Detector**: beeps faster near iron — a nail in a wall, a lost key in the grass | the Magnetometer (Generic Sensor API) · ≈ 0 MB | mobile — Chrome on Android where the browser gives it (on many phones only behind a flag: the sorry message) | waiting |
| 158 | **Tilt Maze (game)**: roll a marble through mazes by tilting the phone — our own levels | DeviceOrientation, canvas · ≈ 0 MB | mobile | waiting |

**Location**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 159 | **Train Stop Alarm**: choose your station (India's railway stations with their places) or any point → the phone rings 2 km before it while the screen stays on — sleep on the overnight train | Geolocation, a station list (open data, bundled) · < 0.5 MB | mobile | waiting |
| 160 | **Field Area by Walking**: walk round a field or a plot → its area in m², acres, bigha, guntha and cents, its outline drawn | Geolocation, geo.wasm (on the site) · ≈ 0 MB | mobile | waiting |
| 161 | **Auto & Taxi Fare Meter**: GPS distance and waiting time → the fare by your city's official auto and taxi chart (Bengaluru, Mumbai, Delhi, Chennai, Kolkata, Hyderabad, Pune …) — check the meter | Geolocation, the charts as our data (they change: kept up to date by hand) · < 0.1 MB | mobile | waiting |
| 162 | **GPS Speedometer & Trip Meter**: speed, trip distance, top and average speed; a mirror view for the windscreen at night | Geolocation · ≈ 0 MB | mobile | waiting |
| 163 | **Back to My Spot**: mark where you parked or pitched the tent → an arrow and the distance lead you back (while the page is open, or from a link you keep) | Geolocation, the compass, geo.wasm · ≈ 0 MB | mobile | waiting |
| 164 | **Qibla & Prayer Times**: the Qibla's direction on the compass and the day's prayer times where you are, by the usual methods | the compass, location, the sun's position as the World Clock works it out (on the site) · ≈ 0 MB | mobile | waiting |
| 165 | **Solar Panel Helper**: the best tilt and direction for a solar panel where you are; laid on the panel, the phone shows how far off it is; the sun's path over the day and the year | location, DeviceOrientation, mathcore's sun · ≈ 0 MB | mobile | waiting |
| 166 | **Sun Path AR**: the sun's path across the sky drawn over the camera's view — where it rises and sets today, in June, in December — and today's golden and blue hours; for photographers and for which rooms of a flat get the sun | the camera, orientation, location, mathcore's sun · ≈ 0 MB | mobile | waiting |
| 167 | **ISS & Satellites Overhead**: when the space station and bright satellites pass over you tonight, and an arrow to find them (#24's Sky Map names the stars) | CelesTrak's orbits (data, no key), SGP4 in our C · < 0.1 MB | mobile | waiting |
| 168 | **Earthquakes Near You**: the latest earthquakes within 1,000 km — how far, how strong, how long ago | the USGS's GeoJSON feeds (data, no key) · ≈ 0 MB | mobile | waiting |
| 169 | **Air Quality Here**: the AQI where you are, hour by hour, PM2.5 and PM10, and what it means for masks, children and a morning walk (offered on its own; the weather was left out in Nov 2026) | Open-Meteo's air-quality API (data, no key) · ≈ 0 MB | mobile | waiting |
| 170 | **Where Am I?**: your place in every form, the address and PIN code, the nearest police station and hospital, 112 to call, and one message with all of it to send | Geolocation, OpenStreetMap's Nominatim and Overpass (data, no key) · ≈ 0 MB | mobile | waiting |
| 171 | **Nearby by Compass**: ATMs, pharmacies, petrol pumps, toilets and hospitals round you as a list with the distance and an arrow to each — no map (maps were left out) | Geolocation, OpenStreetMap's Overpass (data, no key) · ≈ 0 MB | mobile | waiting |
| 172 | **Lightning Distance**: tap at the flash, tap at the thunder → how far the storm is, and whether it is coming closer | the clock · ≈ 0 MB | mobile | waiting |

**Bluetooth, NFC, the battery, the network, contacts**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 173 | **Heart-Rate Monitor**: connect a Bluetooth chest strap or a watch that sends heart rate → live beats, zones, a workout's graph and its CSV | Web Bluetooth (the standard Heart Rate profile) · ≈ 0 MB | mobile — Android (Chrome); iPhone: the sorry message | waiting |
| 174 | **Bluetooth Health Gadgets**: read a Bluetooth thermometer, pulse oximeter, blood-pressure cuff or scale that follows the standard profiles — without its app or an account | Web Bluetooth (GATT health profiles) · ≈ 0 MB | mobile — Android | waiting |
| 175 | **Bluetooth Explorer**: connect to any Bluetooth LE device → its name, battery, maker, firmware, services and values | Web Bluetooth · ≈ 0 MB | mobile — Android | waiting |
| 176 | **NFC Tags**: read any NFC tag (a link, text, a contact, Wi-Fi) and write your own — your contact card, or the Wi-Fi password on a sticker by the door | Web NFC · ≈ 0 MB | mobile — Android (Chrome); iPhone: the sorry message | waiting |
| 177 | **Charger Speed Test**: plugged in, how fast the battery fills (% a minute) and the time to full — compare cables and chargers; unplugged, how fast it drains | the Battery Status API · ≈ 0 MB | mobile — Android | waiting |
| 178 | **Wi-Fi Dead-Spot Finder**: walk room to room; each room's speed and delay measured and ranked — where to put the router or a repeater (a speed test was left out in Nov 2026: this is offered for the rooms) | the Network Information API, a public speed-test server (data) · ≈ 0 MB | mobile | waiting |
| 179 | **Contact → QR**: pick a contact from the phone → its QR code (vCard) or a WhatsApp link to share | the Contact Picker API, zxing-wasm (on the site) · ≈ 0 MB | mobile — Android | waiting |
| 180 | **Phone Health Check**: one walk through the phone's parts — screen, touch, speakers, microphone, cameras, torch, vibration, sensors, GPS, Bluetooth — a report for buying or selling a used phone (what the browser cannot reach is said) | the Device tabs' tests together · ≈ 0 MB | mobile | waiting |
| 181 | **Light Panel**: the screen as a soft light for selfies and video calls, a reading lamp, a night light with a timer, a colour lamp | the screen, Wake Lock · ≈ 0 MB | mobile | waiting |

**Claude's favourites of this round:** 159 Train Stop Alarm, 125 Medicine Expiry Check, 160 Field Area by Walking, 143 Sound Identifier,
124 Bowling Speed, 148 Sound Share, 136 What's in Front of Me?, 161 Auto & Taxi Fare Meter.

## Round 12 — infrared, mobile only (owner, 28 Nov 2026)
Owner, 28 Nov 2026: "add to potential.md ideas for mobile only... for phones with infrared sensors". What a web page can reach:
- **Not reachable from any browser:** a phone's built-in **IR blaster** (Xiaomi, Redmi, POCO, Vivo, iQOO, Honor, Huawei …: Android gives it to
  installed apps only — ConsumerIrManager), the **infrared proximity sensor**, the **face-unlock infrared cameras** (an iPhone's Face ID). An app
  built on them would show the "sorry, your phone doesn't support …" message on every phone, so none is suggested.
- **Reachable:** the **camera sees near-infrared** (a TV remote's LED, a night-vision camera's lights — the front camera often best: many lack the
  filter the main camera has); **infrared time-of-flight depth sensors** through WebXR's depth sensing (Chrome on Android ARCore phones); an
  **infrared dongle in the headphone socket**, driven by sound; **USB-C thermal cameras**, which show up as a camera.

| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 182 | **Remote Control Tester**: point a TV, AC or set-top box remote at the phone's camera and press a button → its infrared LED flashing is seen (the camera shows it as a purple-white light), the blinking spot found → "the remote sends" or "no light — the batteries?", the flashes shown slowed down. The code itself cannot be read: a camera takes 30 – 240 pictures a second, a remote's signal changes 38,000 times a second | the live camera + imgproc's brightness per frame (on the site) · ≈ 0 MB | mobile (the front camera recommended; an iPhone's main cameras filter infrared) | waiting |
| 183 | **Hidden Camera Finder** (a hotel room, a changing room): in the dark, a night-vision camera's infrared lights glow in the phone's camera — points the eye cannot see, marked; with the torch on, a lens shines back as a sharp point while you move round (it reflects the light straight back) — points that stay bright marked. Said plainly: it finds some cameras, and never proves a room has none | the live camera + the torch, imgproc (on the site) · ≈ 0 MB | mobile (the torch on Android; an iPhone: the infrared part) | waiting |
| 184 | **TV & AC Remote by the Headphone Socket**: a 3.5 mm infrared dongle (₹100 – 300; on a USB-C phone with its audio adapter) → the page plays remote codes as sound (a 19 kHz tone, the two channels opposite, makes the dongle's LEDs flash at 38 kHz in the NEC, RC-5, RC-6, Sony and Samsung patterns) → a remote for TVs, set-top boxes, ACs, fans and projectors by make and model; no learning of codes (a phone has no infrared receiver) | Web Audio + our code generator (C → WebAssembly); codes from an open collection of remote codes, bundled — its licence checked when picked · ≈ 1 – 5 MB (est.) | mobile (any phone whose audio output passes 19 kHz — some USB-C adapters cut it off: said) | waiting |
| 185 | **Depth Camera** (infrared time-of-flight, where the phone has it): the distance to what is in the middle of the screen, a coloured view of how far everything is, a depth photo (the background blurred by its distance), a quick 3D scan of an object (a point cloud saved as .ply) | WebXR depth sensing (Chrome's ARCore Depth API; sharper with a ToF sensor) · ≈ 0 MB | mobile — Android ARCore phones (Chrome); iPhone: the sorry message (Safari has no WebXR) | waiting |
| 186 | **Thermal Camera Viewer**: a USB-C thermal camera (TOPDON TC001, InfiRay P2 Pro …) shows up as a camera whose picture carries every point's temperature → colour palettes, the hottest and coldest spots, the temperature under your finger, a picture saved with its scale — a hot wire or charger, a damp wall, a draughty window (not for fevers) | the camera (getUserMedia) + our decoder of the camera's raw frame (as open projects document it), imgproc's palettes · ≈ 0 MB | mobile — Android phones that take a USB camera (a PC too); rugged phones with a built-in thermal camera (Cat S62, Ulefone Armor …) keep it for their own app: the sorry message | waiting |

## Round 13 — a song recogniser (owner, 28 Nov 2026)
Owner, 28 Nov 2026: "also add to potential.md.. a 'now playing'/shazam clone". To recognise a song, a phone's ten seconds of sound are matched
against fingerprints of millions of songs — which only the recognition services have. **Shazam's servers have no public API** (the apps that
use them took it apart — not legal to build on), and a Pixel's own "Now Playing" keeps its song list inside the phone's system. So:

| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 187 | **Song ID ("What's this song?")**: tap, the microphone listens ten seconds → the song, artist, album, year and cover, links to it on Spotify, YouTube and Apple Music (as the service gives them), the lyrics' first lines where given; the songs found this visit in a list (to copy or share). Only the ten-second clip is sent, on your tap | a music-recognition service with a free tier — **AudD** or **ACRCloud** (tens of millions of songs, Bollywood and India's regional music among them; whichever lets a page call it and gives the better free use, checked when picked) — with a key of your own (a free account) typed in once and kept in this browser (a new kind of setting: your word needed); the clip recorded by the browser · ≈ 0 MB; the service's host approved when picked | both (the microphone — a PC too) | waiting |
| 188 | **Song ID for your own music** (no service): your own songs indexed once (a folder of MP3s on a PC, files on a phone) → the microphone recognises which of them is playing, on the device — a party playlist, a wedding DJ's set, a radio recording | Olaf (Overly Lightweight Acoustic Fingerprinting, Joren Six, C, AGPL-3.0; its WebAssembly build) · ≈ 0.2 MB; the index kept while the page is open (keeping it between visits is a new kind of storage: your word needed) | both | waiting |

Not suggested: **"what is playing on this World Radio station"** from the stream itself (the song titles many stations send inside their stream):
a page can read them only from stations that let it (CORS), which few do.

## Round 14 — India: government sites, Aadhaar, PAN and other Indian services (owner, 28 Nov 2026)
Owner, 28 Nov 2026: "Any new ideas to add to potentials.md for mobile and/or PC dealing with useful Indian government websites, Aadhaar card,
PAN card, or any other Indian services?" What a page can and cannot do:
- **Not possible from a page:** asking a government portal anything — PAN–Aadhaar link status, PNR status, e-challans, a vehicle's owner, the EPF
  balance, ITR status, DigiLocker's documents. The portals need a login or a captcha and let no other site ask them (no open API that allows a
  page — CORS); #212 links to the right official page instead.
- **Possible:** reading the files those sites give you (e-Aadhaar, offline e-KYC, Form 16, AIS, EPF passbooks, statements), making the papers
  offices ask for, look-ups in data already on the site (RBI's branches, India Post's PIN codes — the Number Detective's), and the camera.
- Already on the site for these: the Number Detective, Safe ID Copy, PDF Redact, Passport Photo, Photo & Signature Resizer, GST Invoice, Rent
  Receipt, the PPF / EPF / NPS calculators, Scam & QR Check, the Aadhaar & e-Invoice QR Verifier (#30, built 5 Dec 2026); and waiting: #31 DIGIPIN, #32 PDF Digital
  Signatures (DSC, Aadhaar eSign), #127 Vehicle Number → RTO. A Panchang is in docs/IDEAS.md (#11). Left out on purpose: tax calculators (the
  owner's rule — they change every year) and mutual-fund returns (removed by the owner, 21 Nov 2026).

| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| **Files from government and bank sites, read on the device** | | | | |
| 189 | **Aadhaar Offline e-KYC Reader**: UIDAI's Paperless Offline e-KYC (myaadhaar.uidai.gov.in → Offline eKYC: a ZIP locked with your four-digit share code) → name, date of birth, sex, address and the photo; UIDAI's digital signature on it checked ("issued by UIDAI, unchanged"); a mobile number or e-mail checked against the hashes inside, as a bank's offline KYC does; a copy with the number masked. Nothing sent | 7-Zip (on the site) for the ZIP; our Rust in devcore for the XML's canonical form; the browser's WebCrypto for UIDAI's RSA signature (its public certificate bundled); hash-wasm (on the site) · ≈ 0.1 MB | both | **BUILT** (10 Dec 2026 — §3 "Aadhaar Offline e-KYC Reader") |
| 190 | **Statement PDF Unlocker**: the password-protected PDFs India sends — e-Aadhaar (the first four letters of the name in capitals and the year of birth), e-PAN, bank and credit-card statements, CAMS / KFintech / NSDL / CDSL statements, EPFO, insurers — you type your name, date of birth, PAN or customer ID; the tab builds the password by the rule each issuer publishes (the date checked shown) and opens the file → an unlocked copy | MuPDF (PDF Unlock's engine, on the site) · ≈ 0 MB | both | **BUILT** (10 Dec 2026 — §3 "Statement PDF Unlocker") |
| 191 | **Form 16 / AIS / 26AS Reader**: Form 16 (Parts A and B), the Annual Information Statement (its JSON or PDF) and Form 26AS → salary, deductions claimed, TDS by quarter and by deductor; where they disagree (TDS in Form 16 missing from 26AS, interest a bank reported that you did not) — to put right before filing. No tax worked out | MuPDF + PDF Tables' engine (on the site) · ≈ 0 MB | both | **built 10 Dec 2026** |
| 192 | **EPF Passbook Reader**: EPFO's passbook PDF (one per employer) → every month's employee, employer and pension shares, the interest credited each year, months missing or paid late, the balance over the years as a graph; CSV / Excel | MuPDF + PDF Tables' engine + SliceDiceGrapher's charts (on the site) · ≈ 0 MB | both | **built 10 Dec 2026** (§3 "EPF Passbook Reader") |
| 193 | **UPI & Bank Statement Analyser**: a statement (PDF, Excel or CSV) → each UPI narration decoded ("UPI/DR/412345678901/SWIGGY/YESB/…": to whom, which bank, the reference), spending by month and by kind (food, travel, bills, EMIs, people), recurring payments (UPI AutoPay, subscriptions, EMIs), cash withdrawals, the largest payments — graphs and Excel | PDF Tables' engine + sheet.wasm + SliceDiceGrapher (on the site) · ≈ 0 MB | both | **BUILT** (10 Dec 2026 — §3 "UPI & Bank Statement Analyser") |
| 194 | **Credit Report Reader**: a CIBIL, Experian, Equifax or CRIF report PDF (free once a year) → every loan and card, the payment history month by month (days past due), the enquiries; what to dispute flagged (an account not yours, a closed loan still open, a wrong amount), the bureau's dispute page linked | MuPDF + PDF Tables' engine (on the site) · ≈ 0 MB | both | **built 10 Dec 2026** (§3 "Credit Report Reader") |
| **Papers that offices ask for** | | | | |
| 195 | **Rent Agreement Maker**: an 11-month leave-and-licence (or rent) agreement in the usual Indian form — the parties, the premises, rent, deposit, due date, maintenance, lock-in and notice, the yearly rise, the fittings, the witnesses; the first page left for e-stamp paper (the stamp duty by state, where known, said); the tenant's details that police verification asks for. "Save details" to a file of your own | MuPDF's HTML layout (the Resume Builder's engine, on the site) · ≈ 0 MB | both | waiting |
| 196 | **RTI Application Maker**: a request under section 6(1) of the RTI Act, 2005 — the department and its Public Information Officer, your questions as numbered points, the ₹10 fee (postal order, demand draft or court-fee stamp; none below the poverty line, with proof), the date the reply is due (30 days) and the first appeal (section 19) after it — a PDF to post, or text to paste into rtionline.gov.in; the dates into the calendar (.ics) | MuPDF's HTML layout (on the site) · ≈ 0 MB | both | waiting |
| 197 | **Affidavits & Annexures**: the passport annexures as Passport Seva lists them, a name-change affidavit with its gazette notice, an address self-declaration, a gap certificate, a self-declared income — your details typed once ("Save details" to a file of your own), each as a PDF to print on stamp or plain paper | MuPDF's HTML layout (on the site) · ≈ 0 MB | both | waiting |
| 198 | **Cheque Writer**: an Indian CTS-2010 cheque filled and printed straight onto your leaf — the date in its boxes, the payee, the amount in words (lakh, crore) and in figures, "A/c Payee" crossing, "Not over ₹…" — the common banks' leaves laid out, a trial print on plain paper to line it up | the Number to Words engine (mathcore) + MuPDF (on the site) · ≈ 0 MB | both (printing from a PC) | waiting |
| **Look-ups in data already on the site** | | | | |
| 199 | **Bank Branch & IFSC Finder**: a bank and a town or area → its branches with IFSC, MICR and address; an IFSC or MICR code → its branch. RBI's list of 176,918 branches is in the Number Detective's engine since 27 Nov 2026 (docs/IDEAS.md's reason for not recommending it — a large dataset to fetch and keep up — no longer holds) | devcore-ids.wasm + textcore's search (on the site) · ≈ 0 MB | both | waiting |
| 200 | **Post Office & PIN Finder**: a place, post office or district → its PIN code; a PIN → every post office it serves, its district and head office | India Post's directory in devcore-ids.wasm (on the site) · ≈ 0 MB | both | waiting |
| 201 | **Official Helpline Check**: the customer-care numbers banks, card networks, telecoms, UIDAI (1947), the Income Tax Department, EPFO, IRCTC, insurers and the big shops publish on their own sites, bundled with the date checked → find one, or paste a number to see whether the company lists it — fake "customer care" numbers in search results and posts are a common scam (beside Scam & QR Check) | our list + textcore's search · ≈ 0.05 MB | both | waiting |
| 202 | **HSN / SAC Code Finder**: CBIC's codes for goods (HSN) and services (SAC) searched in plain words ("cotton shirt", "repair of mobile phones") → the code, its description and its GST rate as of the list's date (said: the GST Council changes rates); into the GST Invoice | CBIC's list + textcore's search · ≈ 0.5 MB | both | waiting |
| 203 | **Land Measure Converter, state by state**: bigha, biswa, katha, kanal, marla, guntha, cent, ground, ankanam, decimal, dhur … — each a different size in each state (a bigha of Assam is not one of Rajasthan or Bengal) — to acres, hectares, square feet and metres | our table · ≈ 0 MB | both | waiting |
| **Money, dates and family** | | | | |
| 204 | **Small Savings Calculator**: Sukanya Samriddhi (deposits for 15 years, the account to 21), NSC, Kisan Vikas Patra (the months to double), the Senior Citizens' Savings Scheme and the Post Office Monthly Income Scheme (their payouts), Mahila Samman, post-office time deposits — each by its own compounding and payout rule; the quarter's rates filled in and editable (the Finance Ministry sets them every quarter) | mathcore (on the site) · ≈ 0 MB | both | waiting |
| 205 | **Gratuity & Leave Encashment**: the Payment of Gratuity Act's formula (15 / 26 of the last basic + DA × the years, a part year of six months and more counted; 15 / 30 outside the Act) and its ceiling; leave encashment at retirement. No tax worked out | mathcore · ≈ 0 MB | both | waiting |
| 206 | **Exam Age Calculator**: your age on an exam's cut-off date and whether it is within the limits with your category's relaxation (OBC, SC / ST, PwBD, ex-servicemen …), the attempts left — UPSC, SSC, IBPS, RRB, NDA, the state commissions; the cut-off date and limits from the notification, editable | our table · ≈ 0 MB | both | waiting |
| 207 | **Child Vaccination Schedule**: a child's date of birth → every vaccine of India's Universal Immunisation Programme (and the IAP's schedule for the optional ones) with its due date and window, ticked when given, the next ones into the calendar (.ics) as reminders — the Health Ministry's chart | our table · ≈ 0 MB | both | waiting |
| 208 | **Train Ticket → Calendar**: an IRCTC e-ticket PDF or its SMS → the journey (PNR, train, coach and berth, boarding and arrival) into the calendar with reminders, a card with the PNR and berth for the journey; the time Tatkal opens for a journey date (AC 10 am, others 11 am, the day before) as a reminder | MuPDF + Paper Deadlines' readers (on the site) · ≈ 0 MB | both | waiting |
| **The camera (phones first)** | | | | |
| 209 | **ID Card Reader**: photograph a PAN card, Aadhaar (front and back), driving licence, voter ID or a passport's photo page → each field read and checked (the PAN's shape, the Aadhaar's Verhoeff digit, the passport's machine-readable zone and its ICAO 9303 check digits) → copied into a form; nothing kept (Safe ID Copy for sending one) | the OCR + devcore-ids.wasm (on the site) · ≈ 0 MB | both | waiting |
| 210 | **Cheque Details Reader**: photograph a cheque → the MICR line at its foot (E-13B), the IFSC, the account and cheque numbers → the bank and branch (RBI's list) — for a form or to add a payee | Tesseract with an E-13B model + devcore-ids.wasm · ≈ 1 MB (est.) | both | waiting |
| 211 | **Rupee Note Reader**: point the camera at a note → its value said aloud (₹10 – ₹500) by its numerals and colour, for low vision — as RBI's MANI app does; a note's security features cannot be checked by a camera (said) | the OCR + colour + a small classifier · ≈ 2 MB (est.) | both (phones first) | waiting |
| **Getting to the right official page** | | | | |
| 212 | **Official Links for Government Services**: 100+ tasks with the official address and what to keep ready — link PAN and Aadhaar, download e-Aadhaar, update the Aadhaar address, the EPF passbook and claims, ITR status, a passport appointment, e-challans, DigiLocker, Vahan and Sarathi, the electoral roll, PM-Kisan, the Ayushman card … — each address checked to be the government's own (gov.in, nic.in — Scam & QR Check's engine): look-alike sites that charge a fee are a common trap | our list + devcore-links.wasm (on the site) · ≈ 0.05 MB | both | waiting |

No data API is needed: every list is bundled with the date it was checked (helplines, HSN rates, small-savings rates, the vaccination chart, the
password rules), to be brought up to date when the owner asks. In all, about 4 MB if every one of them were built.

## Round 15 — world religions: calendars, prayer times, rituals, texts (owner, 28 Nov 2026)
Owner, 28 Nov 2026: "what about new ideas for potentials.md about very useful info, prayers, calenders, schedules, ritual info etc about world
religions?" How they would work:
- **Computed on the device, for your city** (the browser's location, or a city chosen — the World Clock's list): the sun's and the moon's
  positions, rising and setting, phases and equinoxes by **Astronomy Engine** (Don Cross, MIT, C — our WebAssembly build, ≈ 0.2 MB, shared by
  every idea of this round); the Hebrew, Islamic (Umm al-Qura and civil), Persian, Indian (Saka), Chinese, Buddhist and Ethiopic calendars by the
  browser's own Intl (compiled ICU); each tradition's rules for its feasts and fasts written out as the tradition sets them.
- **Each tab says which method or school it follows and lets you choose** (prayer-time methods, Shafi'i or Hanafi Asr, amanta or purnimanta
  months, the Nanakshahi or the SGPC's dates, Shahenshahi, Kadmi or Fasli), and that a community's own announcement (a moon sighting, a temple's
  calendar) decides.
- **Texts:** old translations that are free (public domain in India); the original scripts shown as text — English first, nothing built for Hindi
  (the owner's rule). Already waiting: #34 Calendar Converter, #164 Qibla & Prayer Times (the phone's compass); a Panchang (docs/IDEAS.md #11) is
  brought in here as #215. Not suggested: horoscope matching and other predictions.

| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| **Times and calendars** | | | | |
| 213 | **Prayer Times & Ramadan Timetable**: the five prayers for your city by the method chosen (Muslim World League, ISNA, Egypt, Umm al-Qura, Karachi — the University of Islamic Sciences, usual in India —, Tehran, Jafari), Asr by Shafi'i or Hanafi, high-latitude rules, minutes added per prayer as a mosque's timetable does; Jumu'ah, Tahajjud (the last third of the night); a month's timetable to print (PDF); Sehri and Iftar through Ramadan; the Hijri date; the Qibla's bearing from your city along the great circle (#164 adds the compass on phones) | Astronomy Engine + the methods' angles (as adhan, MIT, sets them) + geo.wasm (on the site) · ≈ 0.2 MB | both | waiting |
| 214 | **Crescent Moon Watch**: for the start of an Islamic month — the moon's age, altitude and distance from the sun at sunset tonight for your city, and whether the new crescent may be seen (Odeh's criterion: by eye, with binoculars, not at all), the evenings to look; "the sighting your community follows decides" | Astronomy Engine · ≈ 0 MB | both | waiting |
| 215 | **Panchang & Hindu Calendar** (from docs/IDEAS.md #11): for a place and day — tithi, nakshatra, yoga, karana, the weekday, sunrise, sunset and moonrise, the lunar month (amanta and purnimanta) and the samvat; Rahu kaal, Yamaganda, Gulika, Abhijit and the Choghadiya, as the tradition reckons them; Ekadashi with its parana (breaking) window, Pradosh, Sankashti, Purnima, Amavasya; the year's festivals (Makar Sankranti, Maha Shivaratri, Holi, Ram Navami, Janmashtami, Ganesh Chaturthi, Navratri, Dussehra, Diwali …) by the rules that fix them; Lahiri's ayanamsa (the Rashtriya Panchang's); a calendar file | Astronomy Engine + our rules · ≈ 0.2 MB | both | waiting |
| 216 | **Religious Anniversaries**: a date → the same day each year in the calendar a family keeps it by — a Hindu shraddha or birthday by tithi and lunar month (an adhik maas handled), a Jewish yahrzeit or bar / bat mitzvah date (the Hebrew date; Adar in leap years), a Parsi roj-mah birthday or death anniversary (Shahenshahi, Kadmi or Fasli), a Hijri anniversary — the next ten years as a list and a calendar file | the engines of #215, #217, #220 + Intl · ≈ 0 MB | both | waiting |
| 217 | **Parsi (Zoroastrian) Calendar & Gahs**: today's roj and mah in the Shahenshahi, Kadmi and Fasli calendars (the 30 rojs and 12 mahs with their yazatas), the Gatha days and the Muktad, Navroz (Jamshedi Navroz and the Parsi New Year), Khordad Sal, Zarthost no Diso, the jashans (a roj and a mah of one name — Avan, Adar …); the five gahs of today for your city from its sunrise and sunset — Havan, Rapithwin (the Second Havan in the winter months), Uzirin, Aiwisruthrem, Ushahin — with each gah's prayers in Avestan (transliterated) and an English rendering in the public domain (Darmesteter and Mills, Sacred Books of the East); a roj-mah date finder | Astronomy Engine + our calendar tables · ≈ 0.1 MB | both | waiting |
| 218 | **Sikh Calendar & Nitnem**: the Gurpurabs (Prakash and Joti Jot purabs) by the Nanakshahi calendar and by the SGPC's dates, Vaisakhi, Bandi Chhor Divas, Hola Mohalla, the Sangrand, Masya and Puranmashi; the times of Amrit vela, Rehras (at sunset) and Kirtan Sohila for your city; the Nitnem banis in Gurmukhi with transliteration and Macauliffe's English (1909, public domain) where it covers them, searchable, read at your own pace | Astronomy Engine + our tables + an open Gurmukhi text · ≈ 0.5 MB (est.) | both | waiting |
| 219 | **Christian Calendar & Daily Readings**: the liturgical year (Advent to Christ the King, its seasons and colours), Easter by the Western and the Orthodox (Julian) reckonings and the feasts that move with it (Ash Wednesday, Palm Sunday, Good Friday, Ascension, Pentecost), the Roman calendar's solemnities, feasts and saints' days; the day's Mass readings (the Sunday cycle A / B / C, the weekday cycle I / II) shown in a public-domain Bible (World English Bible, Douay-Rheims, King James); the Rosary's mysteries for the weekday; the hours of prayer | our computus + the Lectionary's references + the Bible texts, fetched when the tab is used · ≈ 3 MB | both | waiting |
| 220 | **Jewish Calendar & Zmanim**: the Hebrew date; Shabbat candle-lighting and Havdalah for your city (the minutes your community uses); the week's Torah portion (Israel or the Diaspora); Rosh Chodesh, the holidays and fasts with their start and end times; the Omer count each evening; the day's zmanim — dawn, sunrise, the latest Shema and Tefillah (GRA and Magen Avraham), midday, Mincha, Plag, sunset, nightfall | Intl's Hebrew calendar + our rules for the holidays and portions + Astronomy Engine · ≈ 0.1 MB | both | waiting |
| 221 | **Buddhist Calendar & Observance Days**: the Uposatha days by the moon (full, new and the half moons), Vesak, Asalha Puja, Magha Puja, the Rains Retreat (Vassa) and Kathina, as the Theravada calendars of Sri Lanka, Thailand and Myanmar keep them (where they differ, said), and the Mahayana days by the Chinese lunar calendar; the Refuges, the Five Precepts and the Metta Sutta in Pali with English renderings in the public domain; a meditation timer with bells | Astronomy Engine + Intl's Chinese calendar · ≈ 0.1 MB | both | waiting |
| 222 | **Jain Calendar & Pachchakkhan Times**: the Jain tithis (the Panchang's engine; Vira Nirvana Samvat), Paryushan and Das Lakshan, Mahavir Janma Kalyanak, Ashtami and Chaturdashi, Ayambil Oli; today's times for your city from its sunrise and sunset — Navkarshi (48 minutes after sunrise), Porsi (a quarter of the day), Sadh-porsi, Purimaddh (half the day), Avaddh, and Chauvihar before sunset; the Navkar Mantra in Prakrit with an English rendering | Astronomy Engine + #215's rules · ≈ 0.1 MB | both | waiting |
| 223 | **Bahá'í Calendar**: the Badíʿ date (19 months of 19 days, Ayyám-i-Há), the Nineteen-Day Feasts, the Holy Days (Naw-Rúz by the March equinox at Tehran; the Twin Holy Birthdays by the eighth new moon after Naw-Rúz), the month of the Fast with each day's sunrise and sunset for your city | Astronomy Engine · ≈ 0 MB | both | waiting |
| 224 | **World Festivals Calendar**: one calendar of the year's festivals and holy days across faiths — Hindu, Muslim, Christian, Sikh, Buddhist, Jain, Jewish, Parsi, Bahá'í — each by its own tradition's rule (the engines of #213 – #223), filtered by faith and month, each with a line on what it marks and how it is kept; a calendar file of the ones you choose | the engines above · ≈ 0.1 MB (the descriptions) | both | waiting |
| **Prayer and reading** | | | | |
| 225 | **Prayer Bead Counter**: japa (108 beads to a mala), tasbih (33 × 3 + 1), the Rosary (decades of ten), the Sikh mala — a tap anywhere or a key for each bead, the phone buzzing at each round, rounds and the total, the screen kept on; counts kept while the page is open only (the site keeps nothing) | ≈ 0 MB | both (phones first) | waiting |
| 226 | **Sacred Texts Library**: free (public-domain) translations — the Bhagavad Gita (Sanskrit with Edwin Arnold's and Annie Besant's English), the Dhammapada (Max Müller), the Bible (King James, World English Bible, Douay-Rheims), the Quran (Arabic — Tanzil's text — with Yusuf Ali's and Pickthall's English), Japji Sahib and the banis (Gurmukhi with Macauliffe's English), the Gathas (Mills), the Tao Te Ching and the Analects (Legge), the Jain Sutras (Jacobi) — each fetched from the site when opened; searched (textcore), a verse of the day, chapters read aloud by the site's English voices | textcore + the Text-to-Speech voices (on the site) + the texts · ≈ 2 – 8 MB, a book fetched when opened | both | waiting |
| **Places and customs** | | | | |
| 227 | **Places of Worship Nearby**: temples, mosques, gurdwaras, churches, agiaries (fire temples), synagogues, viharas and derasars near you or a place, from OpenStreetMap — each with its faith, address, website and service or opening times where mapped — on a list and a map, with the distance and the way | OpenStreetMap's Overpass (**a data API: the owner's approval first**, as #170) · ≈ 0.1 MB | both | waiting |
| 228 | **Visiting a Place of Worship**: faith by faith, what visitors are asked — the head covered in a gurdwara, shoes off, modest dress, photography, agiaries open to Parsis only, the langar's customs, Friday prayers, the order of a church service — from each community's own guidance; for travel, and for guests at weddings and funerals of another faith | our text · ≈ 0.05 MB | both | waiting |

In all, about 5 MB if every one were built (the texts the most, each fetched only when opened); one data API (#227), asked for first.

## Round 16 — location, mobile only (owner, 29 Nov 2026)
Owner, 29 Nov 2026: "any more cool ideas to add to potentials.md for mobile only involving location services?" Only new ones: round 11's
location apps (#159 – #172 — the train stop alarm, a field's area, the fare meter, the speedometer, back to a spot, the Qibla, solar panels,
the sun's path, the ISS, earthquakes, air quality, "Where am I?", nearby places, lightning), #24 Sky Map, #31 DIGIPIN & Plus Codes, #213 and
#227 are not repeated. As in round 11:
- **Mobile only** (`platform: 'mobile'`); **code** only from this site, **data** (the hosts named) from their servers while the app runs, each
  host approved when the app is picked. **The phone says when it cannot:** no location given, or only an approximate one (Android's "approximate
  location", an iPhone with "Precise" off — a circle kilometres wide) — the app's first page says so, and where to switch precise location on.
- **On screen only:** a web page gets no location with the screen off or another app in front — the apps that watch keep the screen on (and say
  to plug the phone in on a long trip). **Opened while online:** the site has no offline install (the owner's rule), but once a page is open the
  GPS needs no signal — on a trek, on a train, on a plane in airplane mode.
- **No map** (maps were left out in Nov 2026): directions are arrows and distances, a route is a line drawn on its own, a track is a GPX file for
  any map app; OpenStreetMap's data taken at build time is credited (ODbL).

**On the move**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 229 | **Walk, Run & Ride Tracker**: a walk, run, ride or trek recorded while the screen is on — distance, pace, each kilometre's split said aloud, time moving, the climb, the route drawn; **Follow it back** (the way you came, by an arrow); a GPX loaded to follow, or to race as a ghost runner; saved as GPX, KML or CSV, and a day's trips as Excel for a travel claim | Geolocation; our C (a Kalman filter that smooths the fixes), geo.wasm and sheet.wasm (on the site) · ≈ 0 MB | mobile | waiting |
| 230 | **Window Seat**: on a train, a bus or a plane — the towns, rivers, hills and landmarks you pass, by the side they are on ("Nashik, 12 km to your left"), your speed and height, the next big town and the time to it; GPS works by a window in airplane mode on most phones (open the page before boarding) | Geolocation; OpenStreetMap's towns, rivers, peaks and lakes of India and the world's big cities, taken at build time (ODbL), and the World Clock's 2,149 cities (on the site) · ≈ 3 – 6 MB (est.) | mobile | waiting |
| 231 | **Route Watch** (is the cab going the right way?): the destination chosen → the shortest road route → a warning when the ride leaves it or the distance left stops falling; the ride and the route saved as GPX for a complaint — for night rides and new cities | Geolocation; OSRM's public routing server (data; meant for light use — its policy to check) · ≈ 0 MB | mobile | waiting |
| 232 | **Dashcam with GPS**: the phone on the dashboard films the road with the time, speed and place stamped on the picture, keeping the last few minutes in memory; Save keeps the clip with its track (GPX, and the speed as SRT subtitles) — for an accident or a dispute | the live camera, MediaRecorder / WebCodecs and mediabunny (on the site) · ≈ 0 MB | mobile (the screen on, the phone plugged in) | waiting |

**Around you**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 233 | **Wikipedia Around Me**: the Wikipedia articles about places near you — a fort, a temple, a stepwell, a station, an old bungalow — nearest first, with an arrow and the distance; a tap reads the summary; **Walk mode** reads the next one aloud as you come near it — a heritage walk through Old Delhi, Hampi, Fort Kochi or Varanasi's ghats | Wikipedia's GeoSearch (en.wikipedia.org — a host approved already), the voices (on the site) · ≈ 0 MB | mobile | waiting |
| 234 | **Nature Around Me**: the plants, birds, butterflies and animals people have photographed near you, with their names and the months they are seen — what is in flower now; a nature walk's checklist for children | iNaturalist's open API (data; only photos under Creative Commons licences, each credited; whether its picture host answers a page — CORS — to check) · ≈ 0 MB | mobile | waiting |
| 235 | **Planes Overhead (AR)**: point the phone at a plane → its flight number and airline, its type, height and speed, and where it flies from and to where the network knows the route; without the camera, a list of the planes above you | the planes' own ADS-B broadcasts as an open network collects them — adsb.lol or the OpenSky Network (data, anonymous; CORS to check); the camera and the compass · ≈ 0 MB | mobile | waiting |
| 236 | **Peak Finder**: point the phone at a range → each peak named with its height and distance on the skyline — Kanchenjunga from Darjeeling, Nanda Devi from Kausani, the Dhauladhar from McLeod Ganj | our C draws the skyline from open elevation tiles (AWS's Terrain Tiles — data, about 10 MB a view, est.), the earth's curve and the air's bending allowed for; the peaks from OpenStreetMap at build time · ≈ 1 MB (est.) | mobile | waiting |
| 237 | **Talking Surroundings** (for blind people): turn and listen — which way you face, the road you are on, the next crossing, the bus stop, the shops and gates ahead and how far, read aloud as you turn (BlindSquare's idea) | OpenStreetMap's Overpass (data — the host of #171 and #227), the compass, the voices (on the site) · ≈ 0 MB | mobile | waiting |

**Pointing the way**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 238 | **Point to Any Place & Find Each Other**: an arrow along the great circle to any city, coordinates, a DIGIPIN or Plus Code (#31), the place a photo was taken (its EXIF), or a friend's "I am here" link — which way is home, Kashi, Amritsar or Bodh Gaya; at the Kumbh, a stadium or a beach, each phone sends the other its link and follows it (the place in the link's # part, which no server sees; sent again as you move — a page cannot share live without a server, and there is none); the halfway point of two links | geo.wasm, the compass, ExifTool (on the site) · ≈ 0 MB | mobile | waiting |
| 239 | **GPS Treasure Hunt**: walk round marking spots, each with a clue → one link or QR code holds the hunt, encrypted so the players cannot peek; their phones say warmer or colder, show an arrow near the end, and open each clue only within 10 m of its spot — no server, no account, nothing hidden in the garden (#142 hides QR cards) | geo.wasm, libsodium.js and zxing-wasm (on the site; the Encrypted Share Link's way) · ≈ 0 MB | mobile | waiting |
| 240 | **Compass Darts** (a game): "Point to Tokyo!" — turn, aim, tap → how many degrees off, and how far it is; rounds of cities, countries and wonders — the earth's shape surprises (from Mumbai, New York lies to the north-north-west, not the west) | geo.wasm, the compass, the World Clock's cities (on the site) · ≈ 0 MB | mobile | waiting |

**Records with the place**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 241 | **Geotag Photo Camera**: photos with the place, date, time, direction and height stamped on them and written into their EXIF — as India's "GPS map camera" apps do for site inspections, scheme verification, insurance claims and deliveries; a day's photos → one PDF report (each photo with its stamp, a table of the places, the points as KML); the address where Nominatim is approved, else the coordinates, a DIGIPIN and a Plus Code — not an official geotag where a scheme asks for its own app (said) | the live camera, ExifTool (writes the GPS tags) and MuPDF (on the site); OpenStreetMap's Nominatim for the address (data, the host of #170) · ≈ 0 MB | mobile | waiting |
| 242 | **Waypoint Logger**: mark points — a borewell, boundary stones, the trees of a plantation drive, electric poles, a field's corners — each averaged over a minute for a better position, with its likely error, a name, a note and a photo → CSV, Excel, KML or GPX | Geolocation, geo.wasm and sheet.wasm (on the site) · ≈ 0 MB | mobile | waiting |

**Height, north and the sun**
| # | New tab | Engine | Platform | Status |
|---|---|---|---|---|
| 243 | **Altitude & Trek Helper**: your height above sea level (a phone that gives the height above the WGS-84 ellipsoid is corrected by the geoid — in India the two differ by up to about 100 m), the day's climb, water's boiling point there (why dal and rice take longer), the air's oxygen as a share of sea level's, and the Wilderness Medical Society's rule above 3,000 m (sleep no more than 500 m higher a night, a rest day every 3 – 4 days) with the signs of altitude sickness — for Ladakh, Spiti, Kedarnath, Everest Base Camp; an aid, not medical advice | Geolocation; the EGM96 geoid grid (15′, 2.1 MB, public domain, as GeographicLib ships it) read by our C · ≈ 2 MB | mobile | waiting |
| 244 | **True North** (an upgrade of the Compass, and of every app here that points): the magnetic declination where you are, so the needle shows true north — a degree or two across India, about 13° west in New York, 15° east in Seattle; a phone case's magnet or a car's steel turns it more (said, with how to calibrate) | the World Magnetic Model 2025 (NOAA and the British Geological Survey, public domain), its spherical harmonics in our C · ≈ 0 MB | mobile | waiting |
| 245 | **Solar Time & Sundial Maker**: the sun's own time where you stand — India's clocks keep the time of 82.5° E, so the sun is highest at about 12:40 in Mumbai and 11:25 in Guwahati (on average over the year) — the equation of time through the year, and a sundial for your latitude to print and set up (its gnomon at your latitude, pointed at true north): a school project | mathcore's sun, #244's declination, MuPDF (on the site) · ≈ 0 MB | mobile | waiting |
| 246 | **Location Test** (Device): how good the phone's location is right now — the accuracy as it settles, the fixes as dots round their centre, the time to the first fix, precise or only approximate (and where to switch precise on), the speed, heading and height as reported — when a cab app puts you on the wrong street | Geolocation · ≈ 0 MB | mobile | waiting |

**Upgrades to ideas already here:** #159 Train Stop Alarm could take the metro and bus stops of OpenStreetMap too; #162 the Speedometer the
road's speed limit where OpenStreetMap has it; #152 Height Meter a height by its shadow (the sun's height where you are).

**Claude's favourites of this round:** 230 Window Seat, 233 Wikipedia Around Me, 241 Geotag Photo Camera, 229 Tracker, 236 Peak Finder,
239 GPS Treasure Hunt.

In all, about 6 – 10 MB if every one were built (Window Seat's places and the geoid the most); the data hosts — OSRM, iNaturalist, an ADS-B
network, the terrain tiles, Overpass and Nominatim — asked for first.

## Notes
- **Cheapest wins:** the "reuse engines" tabs still waiting (17, 18), ~~Duplicate Photo Finder~~ (built 10 Dec 2026), WireGuard Config.
- **Heavy ones:** Pandoc, Demucs, the upscaler models, LaTeX and Sky Map download only when their tab is used.
- **JavaScript-only (tier 4, reason recorded if accepted):** Excalidraw and CircuitJS1 have no compiled equivalent.
- **Data API:** #29, #52, #53, round 11's 167 – 171 and 178, #187, #227 and round 16's 231, 234 – 237 and 241 contact another host, each only after the owner approves it
  (CLAUDE.md §3a "Approved data APIs").
- **Round 7 favourites (Claude's pick when suggesting them):** 76 Screenshot Finder, 77 Paper Deadlines, 78 Bill Splitter
  by Photo, 83 Scam & QR Check, 85 Lecture Video → Slides.
- **Round 3 cheapest wins:** DIGIPIN & Plus Codes, Calendar Converter, Aadhaar/e-Invoice QR Verifier,
  Favicon Maker, JBIG2 for scans.

## Removed by the owner (16 – 21 Nov 2026) — do not suggest again
- Chess Board + Analysis (Stockfish)
- Python/JS Linter & Formatter (Ruff / Biome)
- Offline Translation (Mozilla Bergamot)
- v86 — a real Linux in an emulated PC, for the Terminal or a tab of its own (owner, 20 Nov 2026: "leave out V86 completely")
- Auto Subtitles (#13) — owner, 20 Nov 2026: removed together with the Speech to Text tab whose engine it would have reused
  (Speech to Text was taken off the site to make room for apps used more often)
- XIRR / Mutual-fund Returns (#66: the real return from actual SIP and redemption dates, CAGR) — owner, 21 Nov 2026: "remove
  XIRR / Mutual-fund Returns"
- Anki Flashcards from CSV (#44: an .apkg deck for the Anki app) — owner, 21 Nov 2026: "remove 44 Anki Flashcards"
- Kindle Highlights Exporter (#65: `My Clippings.txt` → a file per book, or Anki cards) — owner, 21 Nov 2026: "remove Kindle
  Highlights Exporter (#65)"

## Related
`docs/IDEAS.md` is an earlier, longer research list from 15 Nov 2026, also waiting for the owner. It overlaps with this
one and adds Office → PDF, Redact PDF, AI Magic Eraser, Grammar Check (Harper), Indic Script Converter, Symbolic Math,
Panchang and more.
