// Every tool (tab) in the app. Each utility is its own tab inside a category tab.
// `kw` = search keywords. `platform`: 'both' (default), 'pc' (desktop only, hidden on phones) or
// 'mobile' (phone only, hidden on desktop).
import type { Mount } from './ui';

export type CatId = 'images' | 'documents' | 'security' | 'media' | 'calculators' | 'math' | 'text' | 'software' | 'codes' | 'everyday' | 'device';

export type Platform = 'both' | 'pc' | 'mobile';
export interface Category { id: CatId; title: string; icon: string }
export interface Tool {
  id: string;
  title: string;
  desc: string;
  cat: CatId;
  icon: string;
  kw: string[];
  platform: Platform;
  load: () => Promise<Mount>;
}

export const CATEGORIES: Category[] = [
  { id: 'images', title: 'Images', icon: 'Image' },
  { id: 'documents', title: 'Documents', icon: 'FileText' },
  { id: 'security', title: 'Security', icon: 'ShieldCheck' },
  { id: 'media', title: 'Media', icon: 'Clapperboard' },
  { id: 'calculators', title: 'Calculators', icon: 'Calculator' },
  { id: 'math', title: 'Math & Science', icon: 'Sigma' },
  { id: 'text', title: 'Text', icon: 'LetterText' },
  { id: 'software', title: 'Software', icon: 'SquareTerminal' },
  { id: 'codes', title: 'Codes & Files', icon: 'QrCode' },
  { id: 'everyday', title: 'Everyday', icon: 'Timer' },
  { id: 'device', title: 'Device', icon: 'Smartphone' },
];

/** A tab's code comes with the icons of the tabs' own buttons (src/icons-tabs.gen.ts, one small file, fetched once): the
 *  start page carries only the icons it shows. */
const withIcons = (load: () => Promise<Mount>) => () => Promise.all([import('./icons-tabs.gen'), load()]).then(([, m]) => m);
const t = (
  id: string, title: string, desc: string, cat: CatId, icon: string,
  load: () => Promise<Mount>, platform: Platform = 'both',
): Tool => ({ id, title, desc, cat, icon, kw: [], load: withIcons(load), platform });

const img = () => import('./tools/images');
const canv = () => import('./tools/canvas-tools');
const pdf = () => import('./tools/pdf');
const sec = () => import('./tools/security');
const calcs = () => import('./tools/calculators');
const text = () => import('./tools/text');
const swData = () => import('./tools/software/data');
const swDev1 = () => import('./tools/software/dev1');
const swNet = () => import('./tools/software/net');
const swMisc = () => import('./tools/software/misc');
const codes = () => import('./tools/codes');
const files = () => import('./tools/archive');
const every = () => import('./tools/everyday');
const math = () => import('./tools/math');
const fin = () => import('./tools/finance2');
const docgen = () => import('./tools/docgen');
const swRef = () => import('./tools/software/ref');
const swBits = () => import('./tools/software/bits');
const swWeb = () => import('./tools/software/web');
const dev = () => import('./tools/device');

export const TOOLS: Tool[] = [
  // ---------------------------------------------------------------- Images
  t('image', 'Image Editor', 'Crop, rotate, adjust colours and reduce file size.', 'images', 'SlidersHorizontal', () => import('./tools/image-editor').then((m) => m.mount)),
  t('batch', 'Batch Images', 'Resize and convert many images at once.', 'images', 'Images', () => import('./tools/batch').then((m) => m.mount), 'pc'),
  t('heic', 'HEIC → JPG', 'Convert iPhone HEIC/HEIF photos to JPG or PNG.', 'images', 'FileImage', () => import('./tools/heic').then((m) => m.mount)),
  t('passport', 'Passport Photo', 'Take or upload a photo; white background; Indian & world sizes.', 'images', 'SquareUser', () => import('./tools/passport').then((m) => m.mount)),
  t('formphoto', 'Photo & Signature Resizer', 'Exact pixel size and KB limits for exam and job forms.', 'images', 'IdCard', () => import('./tools/formphoto').then((m) => m.mount)),
  t('bgremove', 'Background Remover', 'Remove or replace the background of a portrait.', 'images', 'Eraser', () => import('./tools/bgremove').then((m) => m.mount)),
  t('cartoon', 'Cartoonizer', 'Turn a photo into a cartoon, painting or sketch.', 'images', 'Palette', () => import('./tools/cartoon').then((m) => m.mount)),
  t('tosvg', 'Image to SVG', 'Trace a logo, signature or scan into a vector SVG: in colour or black and white.', 'images', 'Spline', () => import('./tools/tosvg').then((m) => m.mount)),
  t('clipart', 'Clipart Maker', 'A photo made into clip art: the subject cut out in flat colours, as a cartoon, a sticker, line art or a silhouette.', 'images', 'Shapes', () => import('./tools/clipart').then((m) => m.mount)),
  t('redact', 'Blur & Redact', 'Blur faces or hide parts of an image before sharing.', 'images', 'EyeOff', () => import('./tools/redact').then((m) => m.mount)),
  t('watermark', 'Watermark', 'Add a text or logo watermark to photos.', 'images', 'Stamp', () => canv().then((m) => m.watermark)),
  t('caption', 'Text on Image', 'Add captions or meme text to a picture.', 'images', 'Type', () => canv().then((m) => m.caption)),
  t('collage', 'Collage Maker', 'Combine photos into a grid.', 'images', 'LayoutGrid', () => canv().then((m) => m.collage)),
  t('socialsizer', 'Social Media Sizer', 'One photo cut to every size WhatsApp, Instagram, YouTube, LinkedIn, X and Facebook ask for — on the faces; a carousel’s slides and a profile grid’s tiles that join.', 'images', 'Proportions', () => import('./tools/socialsizer').then((m) => m.mount)),
  t('stitch', 'Long Screenshot Stitcher', 'Screenshots of one chat or page, taken while scrolling, joined into one tall picture — the parts they share found by themselves.', 'images', 'GalleryVerticalEnd', () => import('./tools/stitch').then((m) => m.mount)),
  t('annotate', 'Screenshot Annotator & How-To Guide', 'Arrows, boxes, numbered steps, text, highlighter and blur on a screenshot or photo — several with captions make a how-to guide: one PDF or one tall picture.', 'images', 'PenTool', () => import('./tools/annotate').then((m) => m.mount)),
  t('finder', 'Screenshot Finder', 'Hundreds of screenshots and photos, or a folder of them, read on the device — then search the words inside them: that PNR, the Wi-Fi password someone sent.', 'images', 'ScanSearch', () => import('./tools/finder').then((m) => m.mount)),
  t('dupphotos', 'Duplicate Photo Finder', 'The same photo saved more than once — resized, sent through WhatsApp, turned, mirrored or edited — found among your photos or a whole folder; the best one kept, the copies marked to clear.', 'images', 'CopyMinus', () => import('./tools/dupphotos').then((m) => m.mount)),
  t('photoorg', 'Photo Organizer', 'A folder of photos and videos renamed by the date they were taken, a camera’s wrong clock put right in its files, the date written into photos that have none — read and changed on this computer.', 'images', 'CalendarClock', () => import('./tools/photoorg').then((m) => m.mount), 'pc'),
  t('wallpapers', 'Wallpapers', 'Wikimedia’s best photos and museums’ masterpieces, sized exactly for your phone or monitor.', 'images', 'Wallpaper', () => import('./tools/wallpapers').then((m) => m.mount)),
  t('nasa', 'NASA Image Explorer', 'NASA’s pictures and videos — missions, planets, astronauts, the Earth from space; any picture as a wallpaper.', 'images', 'Rocket', () => import('./tools/nasa').then((m) => m.mount)),
  t('exif', 'EXIF / Photo Info', 'See hidden photo details (camera, date, GPS) and strip them.', 'images', 'Info', () => img().then((m) => m.exif)),
  t('scanner', 'Doc Scanner', 'Photograph documents, straighten and clean them, save as PDF.', 'images', 'ScanLine', () => import('./tools/scanner').then((m) => m.mount)),
  t('clipper', 'Newspaper Clipper', 'Photograph a newspaper page and clip one article: its columns in order, as one picture, a PDF or its text.', 'images', 'Newspaper', () => import('./tools/clipper').then((m) => m.mount)),
  t('bookflat', 'Book Page Flattener', 'Photograph an open book: the curved pages flattened, split and straightened.', 'images', 'BookOpen', () => import('./tools/bookflat').then((m) => m.mount)),
  t('album', 'Old Photo Album Scanner', 'Old prints made into pictures: one print photographed from a few angles and joined without its glare, or several prints in one photo or scan, each straightened and saved.', 'images', 'Album', () => import('./tools/album').then((m) => m.mount)),
  t('ocr', 'OCR', 'Extract text from an image (English, French, Spanish, German).', 'images', 'ScanText', () => import('./tools/ocr').then((m) => m.mount)),
  t('signature', 'Signature Maker', 'Draw your signature and save a transparent PNG.', 'images', 'PenLine', () => import('./tools/signature').then((m) => m.mount)),

  // ---------------------------------------------------------------- Documents
  t('pdf-merge', 'Merge PDF', 'Combine several PDFs into one.', 'documents', 'Merge', () => pdf().then((m) => m.merge)),
  t('pdf-split', 'Split PDF', 'Split a PDF into parts or pick pages.', 'documents', 'Split', () => pdf().then((m) => m.split)),
  t('pdf-organize', 'Organize PDF', 'Reorder, rotate and delete pages.', 'documents', 'Layers', () => pdf().then((m) => m.organize)),
  t('img2pdf', 'Images → PDF', 'Turn photos into a PDF.', 'documents', 'FileInput', () => pdf().then((m) => m.img2pdf)),
  t('pdf2img', 'PDF → Images', 'Save PDF pages as JPG or PNG.', 'documents', 'FileOutput', () => pdf().then((m) => m.pdf2img)),
  t('pdf-compress', 'Compress PDF', 'Make a PDF smaller, optionally under a size limit.', 'documents', 'Minimize2', () => import('./tools/pdf-compress').then((m) => m.mount)),
  t('pdf-sign', 'Sign PDF', 'Draw or type your signature and place it on a PDF.', 'documents', 'Signature', () => import('./tools/pdf-sign').then((m) => m.sign)),
  t('pdf-fill', 'Fill PDF Form', 'Fill in PDF form fields or type on any PDF.', 'documents', 'ClipboardPen', () => import('./tools/pdf-sign').then((m) => m.fill)),
  t('pdf-redact', 'PDF Redact', 'Take Aadhaar, PAN, phone and account numbers, names or any part of a page out of a PDF for good — not a box over them.', 'documents', 'EyeOff', () => import('./tools/pdfredact').then((m) => m.mount)),
  t('idcopy', 'Safe ID Copy', 'Hide the first 8 digits of an Aadhaar number and stamp “For … only” across an ID copy — a photo or an e-Aadhaar PDF — before you send it.', 'documents', 'IdCard', () => import('./tools/idcopy').then((m) => m.mount)),
  t('pdf-ocr', 'Make PDF Searchable', 'Read a scanned PDF’s pages and add their words as invisible text, so you can search the PDF and copy its words.', 'documents', 'FileSearch', () => import('./tools/pdfocr').then((m) => m.mount)),
  t('pdf-compare', 'PDF Compare', 'Two versions of a contract or agreement compared word by word: the changes marked on their pages side by side.', 'documents', 'GitCompareArrows', () => import('./tools/pdfcompare').then((m) => m.mount)),
  t('pdf-tables', 'PDF Tables → Excel', 'The tables of a bank statement or a bill as Excel or CSV — rows and columns as printed, amounts as numbers.', 'documents', 'FileSpreadsheet', () => import('./tools/pdftables').then((m) => m.mount)),
  t('pdf-unlock', 'Unlock PDF', 'Remove the password from a PDF you can open.', 'documents', 'LockOpen', () => import('./tools/pdf-secure').then((m) => m.unlock)),
  t('statement-unlock', 'Statement PDF Unlocker', 'Open a password-protected e-Aadhaar, e-PAN, AIS, ITR-V, bank or card statement, CAS or CIBIL report — type your own details, the password is built by the issuer’s format and tried here, and a copy that opens without a password is saved.', 'documents', 'KeyRound', () => import('./tools/pdfpass').then((m) => m.unlockStatement)),
  t('idekyc', 'Aadhaar Offline e-KYC Reader', 'Open the Aadhaar Paperless Offline e-KYC ZIP from myAadhaar with your Share Code: its name, date of birth, address and photo, whether UIDAI’s digital signature is genuine, and a mobile or e-mail checked against the file — all on your device.', 'documents', 'ShieldCheck', () => import('./tools/idekyc').then((m) => m.mount)),
  t('statement', 'UPI & Bank Statement Analyser', 'A bank or card statement (PDF, Excel or CSV) → each UPI, IMPS, NEFT or ATM line decoded (to whom, which bank, the reference), spending by month and by kind, recurring payments and EMIs, cash withdrawals and the biggest payments — graphs and an Excel export, all on your device.', 'documents', 'ChartColumn', () => import('./tools/statement').then((m) => m.mount)),
  t('epf-passbook', 'EPF Passbook Reader', 'An EPFO member passbook (PDF, Excel or CSV) → each month’s employee, employer and pension (EPS) shares, the interest credited each financial year, the months with no contribution or one credited late, and the balance over the years as a graph — with an Excel and CSV export, all on your device.', 'documents', 'PiggyBank', () => import('./tools/epf').then((m) => m.mount)),
  t('itforms', 'Form 16 / AIS / 26AS Reader', 'Your Form 16, Form 26AS and AIS read together on your device → the salary and deductions, the TDS by quarter and by deductor across all three, and what to put right before filing: TDS that does not match, or a deductor or income the Form 16 does not cover (bank interest, dividend). No tax is worked out; nothing leaves your device.', 'documents', 'ReceiptIndianRupee', () => import('./tools/itforms').then((m) => m.mount)),
  t('creditreport', 'Credit Report Reader', 'A CIBIL, Experian, Equifax or CRIF report (PDF) read on your device → every loan and card, the payment history month by month (days past due), the enquiries, and what to dispute flagged (an account overdue, a status that hurts your score, a loan you closed still shown open) with the bureau’s dispute page linked. Nothing leaves your device.', 'documents', 'CreditCard', () => import('./tools/creditreport').then((m) => m.mount)),
  t('pdf-protect', 'Protect PDF', 'Add a password to a PDF (AES-256).', 'documents', 'FileLock', () => import('./tools/pdf-secure').then((m) => m.protect)),
  t('pdf2text', 'PDF → Text', 'Extract all text from a PDF.', 'documents', 'FileText', () => pdf().then((m) => m.pdf2text)),
  t('pdf-pagenum', 'PDF Page Numbers', 'Add page numbers to a PDF.', 'documents', 'ListOrdered', () => pdf().then((m) => m.pagenum)),
  t('pdf-watermark', 'PDF Watermark', 'Stamp text like CONFIDENTIAL on every page.', 'documents', 'Droplet', () => pdf().then((m) => m.watermark)),
  t('epub', 'PDF → EPUB', 'Convert PDFs to Kindle-friendly EPUB, column by column.', 'documents', 'BookOpen', () => import('./tools/epub/epub').then((m) => m.mount), 'pc'),
  t('kindlepdf', 'PDF for Kindle', 'Read technical PDFs on a Kindle exactly as typeset: margins trimmed, columns cut into screen-high pieces, text kept.', 'documents', 'Tablet', () => import('./tools/kindlepdf').then((m) => m.mount)),
  t('articles', 'Articles → Kindle', 'Saved web articles made into one e-book for a Kindle: the article alone, with its pictures, title, author and date.', 'documents', 'BookUp', () => import('./tools/articles').then((m) => m.mount)),
  t('ebook', 'EPUB Reader', 'Read e-books — EPUB, MOBI, FB2, comics, text — with contents, search, fonts, sizes and themes.', 'documents', 'BookOpenText', () => import('./tools/ebook').then((m) => m.mount)),
  t('audiobook', 'PDF / EPUB → Audiobook', 'A book read aloud into MP3s, one per chapter, by natural voices made on this device — US, British or Indian English.', 'documents', 'BookAudio', () => import('./tools/audiobook').then((m) => m.mount)),
  t('slicedice', 'SliceDiceGrapher', 'Paste a range from Excel or open a spreadsheet: pivots and graphs in a click, presets from your columns, every graph and pivot saved as a picture.', 'documents', 'ChartNoAxesCombined', () => import('./tools/slicedice').then((m) => m.mount)),
  t('creator', 'PDF / EPUB Creator', 'Type or paste from Word, Google Docs or a web page, add pictures and other PDFs’ pages, and save it all as a PDF or an EPUB.', 'documents', 'FilePen', () => import('./tools/creator').then((m) => m.mount), 'pc'),
  t('diagram', 'Diagram Editor', 'Flowcharts, UML, network diagrams, org charts and more with standard shapes — open and save .drawio, Visio and editable PNG / SVG.', 'documents', 'Workflow', () => import('./tools/diagram').then((m) => m.mount), 'pc'),
  t('sheet', 'CSV / Excel', 'View CSV and Excel files; convert CSV ⇄ XLSX ⇄ JSON.', 'documents', 'Sheet', () => import('./tools/sheet').then((m) => m.mount), 'pc'),
  t('markdown', 'Markdown Editor', 'Write Markdown with live preview; export HTML or PDF.', 'documents', 'NotebookPen', () => import('./tools/markdown').then((m) => m.mount)),
  t('invoice', 'GST Invoice', 'Create a GST invoice and save it as PDF.', 'documents', 'ReceiptText', () => docgen().then((m) => m.invoice)),
  t('rent', 'Rent Receipt', 'Monthly rent receipts for HRA claims.', 'documents', 'House', () => docgen().then((m) => m.rent)),
  t('resume', 'Resume Builder', 'Fill a form and get a clean PDF resume.', 'documents', 'FileUser', () => docgen().then((m) => m.resume)),
  t('paper', 'Printable Paper', 'Graph, dot, lined and isometric paper, music staves, handwriting and calligraphy guides, letter tracing and planners — a PDF at the exact size, to print.', 'documents', 'Printer', () => import('./tools/paper').then((m) => m.mount)),
  t('labels', 'Label & Sticker Sheets', 'Addresses, names, QR codes and barcodes laid out on a standard sheet of labels (A4 and US Letter, Avery\'s layouts) or a sheet of your own — a PDF at the exact size, to print.', 'documents', 'Tags', () => import('./tools/labels').then((m) => m.mount)),
  t('emergency', 'Family Emergency Card', 'A wallet card, bag stickers and a lock-screen picture for each of the family: blood group, allergies, medicines and emergency numbers, as text and a QR code any phone reads without the internet.', 'documents', 'HeartPulse', () => import('./tools/emergency').then((m) => m.mount)),
  t('library', 'PDF Library Search', 'Search every word of a folder of PDFs, e-books and Word, Excel or PowerPoint files at once: each page found with its words marked, a click shows it. Read on your device, nothing stored.', 'documents', 'LibraryBig', () => import('./tools/library').then((m) => m.mount)),

  // ---------------------------------------------------------------- Security
  t('pgp', 'OpenPGP', 'Keys, encrypt, decrypt, sign and verify (GnuPG compatible).', 'security', 'KeyRound', () => import('./tools/pgp').then((m) => m.mount)),
  t('sodium', 'Sodium Encrypt', 'Password-encrypt files or text (Argon2id + XChaCha20).', 'security', 'Lock', () => sec().then((m) => m.sodium)),
  t('sharelink', 'Encrypted Share Link', 'Turn a secret message into a password-protected link.', 'security', 'Link', () => sec().then((m) => m.sharelink)),
  t('hash', 'Hash / Checksum', 'SHA-256, MD5, SHA-3, BLAKE2/3, CRC, xxHash of files or text — and check a download against its checksum.', 'security', 'Fingerprint', () => sec().then((m) => m.hash)),
  t('password', 'Password Generator', 'Strong random passwords.', 'security', 'Asterisk', () => sec().then((m) => m.password)),
  t('passphrase', 'Passphrase Generator', 'Memorable diceware passphrases.', 'security', 'BookKey', () => sec().then((m) => m.passphrase)),
  t('realcheck', 'Is This Screenshot Real?', 'A payment screenshot or a photo checked for signs of editing — an amount painted over, a part copied, an editing app, what a payment app never writes. Signs, never a proof.', 'security', 'ScanEye', () => import('./tools/realcheck').then((m) => m.mount)),
  t('scamcheck', 'Scam & QR Check', 'Is this message, link, QR code or UPI request a scam? The site a link really goes to, look-alike names, the tricks scam messages use — checked on the phone.', 'security', 'ShieldAlert', () => import('./tools/scamcheck').then((m) => m.mount)),
  t('cleanlink', 'Clean Link', 'A link without its tracking parts (utm_, fbclid, si, igsh …) — Amazon and Flipkart links cut to the product, redirects unwrapped — and where it really goes.', 'security', 'Link2', () => import('./tools/cleanlink').then((m) => m.mount)),

  // ---------------------------------------------------------------- Media
  t('video', 'Video Compressor', 'Shrink videos to a target size (e.g. for WhatsApp).', 'media', 'Video', () => import('./tools/video').then((m) => m.mount)),
  t('audio', 'Audio Recorder', 'Record your voice, trim, and save.', 'media', 'AudioWaveform', () => import('./tools/audio').then((m) => m.mount)),
  t('tts', 'Text-to-Speech', 'Read text aloud with on-device voices.', 'media', 'AudioLines', () => import('./tools/tts').then((m) => m.mount)),
  t('noise', 'Noise Remover', 'Remove background noise from voice recordings.', 'media', 'AudioWaveform', () => import('./tools/noise').then((m) => m.mount)),
  t('pitch', 'Pitch & Speed', 'Change tempo or pitch of audio independently.', 'media', 'Gauge', () => import('./tools/pitch').then((m) => m.mount)),
  t('gif', 'GIF Maker', 'A video or photos → a high-quality animated GIF: a span of a video (faster, slower, backwards or a boomerang) or a slideshow with fades, made by gifski — thousands of colours a frame.', 'media', 'SquarePlay', () => import('./tools/gif').then((m) => m.mount)),
  t('slideshow', 'Slideshow Maker', 'Photos + music → MP4 video.', 'media', 'GalleryHorizontal', () => import('./tools/slideshow').then((m) => m.mount)),
  t('faceblur', 'Video Face Blur', 'Every face in a video — or only the ones you choose — blurred, pixelated or blacked out through the whole video before you share it.', 'media', 'ScanFace', () => import('./tools/faceblur').then((m) => m.mount)),
  t('bestshot', 'Best Shot from a Video', 'A short video of kids, pets or a moment → its sharpest moments where every face has its eyes open, saved as full-size photos.', 'media', 'ImagePlay', () => import('./tools/bestshot').then((m) => m.mount)),
  t('subsync', 'Subtitle Sync', 'Subtitles too early, too late or drifting: lined up with the video’s speech, with other subtitles, or by hand — SRT, VTT, ASS and more.', 'media', 'Captions', () => import('./tools/subsync').then((m) => m.mount)),
  t('worldradio', 'World Radio', 'Radio stations of India and the world — favourites, and it plays on in other apps.', 'media', 'Radio', () => import('./tools/worldradio').then((m) => m.mount)),

  t('lecture', 'Lecture Video → Slides', 'A recorded class or webinar → each slide caught once, when it changes → a PDF of the slides you can search, their text and pictures.', 'media', 'Presentation', () => import('./tools/lecture').then((m) => m.mount), 'pc'),
  t('ffmpeg', 'FFmpeg', 'Convert, trim, extract audio, compress — FFmpeg in your browser.', 'media', 'Clapperboard', () => import('./tools/ffmpeg').then((m) => m.mount), 'pc'),
  t('screencast', 'Screencast', 'Record your screen, a window, a tab or an area to MP4.', 'media', 'MonitorPlay', () => import('./tools/screencast').then((m) => m.mount), 'pc'),
  t('screenshot', 'Screenshot', 'Delayed screenshots of a screen, window, tab or area.', 'media', 'Camera', () => import('./tools/screenshot').then((m) => m.mount), 'pc'),
  t('youtube', 'YouTube Clip', 'Clip a YouTube video between two times to MP4.', 'media', 'Film', () => import('./tools/youtube').then((m) => m.mount), 'pc'),

  // ---------------------------------------------------------------- Calculators
  t('calc', 'Scientific Calculator', 'Scientific calculator with history.', 'calculators', 'Calculator', () => import('./tools/calc').then((m) => m.mount)),
  t('units', 'Unit Converter', 'Length, weight, temperature, area, volume, speed, data…', 'calculators', 'ArrowLeftRight', () => calcs().then((m) => m.units)),
  t('dates', 'Date Calculator', 'Days between dates, add days, age, weekday.', 'calculators', 'CalendarDays', () => calcs().then((m) => m.dates)),
  t('calendars', 'Calendar Converter', 'A date in the Gregorian, Indian national (Saka), Islamic (Hijri), Hebrew, Persian, Chinese, Buddhist and seven more calendars → the same day in all of them, its month and its days of note.', 'calculators', 'Calendars', () => import('./tools/calendars').then((m) => m.mount)),
  t('emi', 'EMI Calculator', 'Loan EMI with amortisation schedule.', 'calculators', 'Landmark', () => calcs().then((m) => m.emi)),
  t('gst', 'GST Calculator', 'Add or remove GST at any rate, to the paisa: CGST + SGST or IGST.', 'calculators', 'Receipt', () => calcs().then((m) => m.gst)),
  t('sip', 'SIP Calculator', 'Mutual fund SIP / lumpsum returns.', 'calculators', 'TrendingUp', () => calcs().then((m) => m.sip)),
  t('fd', 'FD / RD Calculator', 'Fixed and recurring deposit maturity.', 'calculators', 'PiggyBank', () => calcs().then((m) => m.fd)),
  t('percent', 'Percentage Calculator', 'X% of Y, % change, what percent, discount, the whole from a part.', 'calculators', 'Percent', () => calcs().then((m) => m.percent)),
  t('words', 'Number to Words', 'Amount in words — lakh/crore or million.', 'calculators', 'IndianRupee', () => calcs().then((m) => m.words)),
  t('timezone', 'Time Zone Converter', 'Convert a time between any two zones, with the world\'s cities beside it.', 'calculators', 'Globe', () => calcs().then((m) => m.timezone)),
  t('bmi', 'BMI Calculator', 'Body mass index, with Indian and WHO cut-offs and your healthy weight range.', 'calculators', 'Scale', () => calcs().then((m) => m.bmi)),
  t('calories', 'Calorie Calculator', 'BMR and daily calories (TDEE).', 'calculators', 'Flame', () => calcs().then((m) => m.calories)),
  t('duedate', 'Pregnancy Due Date', 'Estimated due date and week.', 'calculators', 'Baby', () => calcs().then((m) => m.duedate)),
  t('tip', 'Tip & Bill Splitter', 'Split a bill with tip among people.', 'calculators', 'HandCoins', () => calcs().then((m) => m.tip)),
  t('billsplit', 'Bill Splitter by Photo', 'Photograph a restaurant bill, tap who had what: each share with tax, service and tip in whole paise, and a UPI code to pay.', 'calculators', 'ReceiptIndianRupee', () => import('./tools/billsplit').then((m) => m.mount)),
  t('trip', 'Trip Settle-Up', 'A trip’s or a shared flat’s expenses — who paid, for whom — → each one’s share in whole paise and the fewest payments that settle everyone, each with a UPI code.', 'calculators', 'Luggage', () => import('./tools/trip').then((m) => m.mount)),
  t('fuel', 'Fuel Cost Calculator', 'Trip fuel cost and mileage.', 'calculators', 'Fuel', () => calcs().then((m) => m.fuel)),
  t('gpa', 'GPA Calculator', 'GPA / CGPA from grades and credits; CGPA to %.', 'calculators', 'GraduationCap', () => calcs().then((m) => m.gpa)),
  t('base', 'Number Base Converter', 'Binary, octal, decimal, hex.', 'calculators', 'Binary', () => calcs().then((m) => m.base)),
  t('roman', 'Roman Numerals', 'Convert to and from Roman numerals.', 'calculators', 'ScrollText', () => calcs().then((m) => m.roman)),
  t('prepay', 'Loan Prepayment', 'Interest and months saved by prepaying a loan — once or every year, shorter tenure or lower EMI.', 'calculators', 'BanknoteArrowDown', () => fin().then((m) => m.prepay)),
  t('ppf', 'PPF Calculator', 'Public Provident Fund: balance at maturity for a yearly deposit, 15 years and extensions.', 'calculators', 'Landmark', () => fin().then((m) => m.ppf)),
  t('epf', 'EPF Calculator', 'Employee Provident Fund corpus at retirement: your 12 %, the employer\'s share, the pension scheme, yearly interest.', 'calculators', 'Briefcase', () => fin().then((m) => m.epf)),
  t('nps', 'NPS Calculator', 'National Pension System: corpus at 60, lump sum, annuity and monthly pension.', 'calculators', 'Umbrella', () => fin().then((m) => m.nps)),
  t('inflation', 'Inflation Calculator', 'Future cost of things and what today\'s money will be worth, years for prices to double.', 'calculators', 'TrendingDown', () => fin().then((m) => m.inflation)),
  t('sleep', 'Sleep Cycle', 'Best times to go to bed or to wake up, in 90-minute sleep cycles — also from now.', 'calculators', 'Moon', () => fin().then((m) => m.sleep)),
  t('bodyfat', 'Body Fat', 'Body fat % from a tape measure (US Navy method), its class, fat and lean mass.', 'calculators', 'PersonStanding', () => fin().then((m) => m.bodyfat)),
  t('idealweight', 'Ideal Weight', 'Healthy weight range for a height (BMI) and ideal body weight by four formulas, kg or lb.', 'calculators', 'Weight', () => fin().then((m) => m.idealweight)),
  t('coords', 'Coordinates Converter', 'Decimal ⇄ degrees-minutes-seconds, and the distance and bearing between two points (WGS-84).', 'calculators', 'MapPin', () => fin().then((m) => m.coords)),

  // ---------------------------------------------------------------- Math & Science
  t('graph', 'Graphing Calculator', 'Plot up to six functions of x; zoom, pan, read values, save as PNG.', 'math', 'ChartSpline', () => math().then((m) => m.graph)),
  t('equation', 'Equation Solver', 'Any equation in x, quadratic, cubic and simultaneous linear equations — exact for the numbers typed.', 'math', 'Variable', () => math().then((m) => m.equation)),
  t('stats', 'Statistics', 'Mean, median, mode, quartiles, standard deviation, skewness; regression line and correlation.', 'math', 'ChartColumn', () => math().then((m) => m.stats)),
  t('matrix', 'Matrix Calculator', 'Add, multiply, invert, determinant, rank, powers — exact, in fractions or decimals.', 'math', 'Grid3x3', () => math().then((m) => m.matrix)),
  t('fraction', 'Fraction Calculator', 'Exact arithmetic with fractions and mixed numbers; repeating decimals.', 'math', 'Divide', () => math().then((m) => m.fraction)),
  t('primes', 'Prime / LCM / GCD', 'Prime check, prime factors, next prime, GCD (HCF) and LCM of whole numbers up to 64 bits.', 'math', 'Sigma', () => math().then((m) => m.primes)),
  t('periodic', 'Periodic Table', 'The 118 elements: search by symbol, name or number; mass, group, period, block, electron configuration.', 'math', 'Atom', () => math().then((m) => m.periodic)),

  // ---------------------------------------------------------------- Text
  t('wordcount', 'Word Counter', 'Words, characters, sentences, reading time.', 'text', 'WholeWord', () => text().then((m) => m.wordcount)),
  t('case', 'Case Converter', 'UPPER, lower, Title, camelCase, snake_case…', 'text', 'CaseSensitive', () => text().then((m) => m.caseConv)),
  t('lines', 'Line Tools', 'Sort, dedupe, trim, reverse, shuffle lines.', 'text', 'ListFilter', () => text().then((m) => m.lines)),
  t('replace', 'Find & Replace', 'Find and replace, with regex support.', 'text', 'Replace', () => text().then((m) => m.replace)),
  t('diff', 'Text Diff', 'Compare two texts side by side.', 'text', 'Diff', () => text().then((m) => m.diff)),
  t('json', 'JSON Formatter', 'Format, minify and validate JSON.', 'software', 'Braces', () => text().then((m) => m.json), 'pc'),
  t('regex', 'Regex Tester', 'Test regular expressions with live highlighting.', 'software', 'Regex', () => text().then((m) => m.regex), 'pc'),
  t('base64', 'Base64', 'Encode/decode Base64 text or files.', 'software', 'FileDigit', () => swDev1().then((m) => m.base64), 'pc'),
  t('urlenc', 'URL Encoder', 'Percent-encode or decode URLs; inspect query strings.', 'software', 'Link2', () => swDev1().then((m) => m.urlenc), 'pc'),
  t('epoch', 'Epoch Converter', 'Unix timestamp ⇄ date.', 'software', 'Clock', () => swDev1().then((m) => m.epoch), 'pc'),
  t('uuid', 'UUID Generator', 'UUID v4 and v7.', 'software', 'Hash', () => swDev1().then((m) => m.uuid), 'pc'),
  t('color', 'Color Converter', 'HEX, RGB, HSL, OKLCH with a picker.', 'software', 'Pipette', () => swDev1().then((m) => m.color), 'pc'),
  t('jwt', 'JWT Decoder', 'Decode JSON Web Tokens.', 'software', 'KeySquare', () => swDev1().then((m) => m.jwt), 'pc'),
  t('fancy', 'Fancy Text', 'Stylish Unicode text for bios and posts.', 'text', 'Sparkles', () => text().then((m) => m.fancy)),
  t('emoji', 'Emoji & Symbols', 'Search and copy emoji and symbols.', 'text', 'Smile', () => text().then((m) => m.emoji)),
  t('morse', 'Morse Code', 'Text ⇄ Morse, with sound.', 'text', 'Radio', () => text().then((m) => m.morse)),
  t('lorem', 'Lorem Ipsum', 'Placeholder text generator.', 'text', 'Text', () => text().then((m) => m.lorem)),
  t('spell', 'Spell Checker', 'Misspelt words underlined and gone through one by one, with suggestions: American, British or Indian English.', 'text', 'SpellCheck', () => import('./tools/spell').then((m) => m.mount)),
  t('camreader', 'Camera Reader', 'Point the camera at a letter, a medicine leaflet or a menu: it is read aloud, the part being read marked.', 'text', 'Speech', () => import('./tools/camreader').then((m) => m.mount), 'both'),
  t('handwriting', 'Handwriting Analysis', 'Photograph a handwritten page: its slant, size, spacing, lines, margins and pen measured — and, for fun, what graphology reads into them.', 'text', 'PenLine', () => import('./tools/handwriting').then((m) => m.mount)),
  t('photodict', 'Photo Dictionary', 'Photograph a page; get the hardest words with their dictionary meanings.', 'text', 'BookOpenText', () => import('./tools/photodict').then((m) => m.mount), 'both'),

  // ---------------------------------------------------------------- Software (all PC only)
  t('sqlite', 'SQLite Playground', 'Open a .db or CSV, run SQL, export results.', 'software', 'Database', () => swData().then((m) => m.sqlite), 'pc'),
  t('jq', 'jq Playground', 'Run jq filters on JSON.', 'software', 'Filter', () => swData().then((m) => m.jq), 'pc'),
  t('yaml', 'YAML ⇄ JSON ⇄ TOML', 'Convert and validate config formats.', 'software', 'FileCog', () => swData().then((m) => m.yaml), 'pc'),
  t('xml', 'XML Formatter / XPath', 'Pretty-print XML and evaluate XPath.', 'software', 'CodeXml', () => swData().then((m) => m.xml), 'pc'),
  t('json2types', 'JSON → Types', 'Generate TypeScript, Go, Rust, Java or Python types.', 'software', 'FileType', () => swData().then((m) => m.json2types), 'pc'),
  t('jsondiff', 'JSON Diff', 'Structural diff of two JSON documents.', 'software', 'GitCompare', () => swData().then((m) => m.jsondiff), 'pc'),
  t('sqlfmt', 'SQL Formatter', 'Format SQL for PostgreSQL, MySQL, SQLite, SQL Server and Oracle: clauses, indentation, keyword case — nothing else changes.', 'software', 'TextQuote', () => swData().then((m) => m.sqlfmt), 'pc'),
  t('prettier', 'Code Formatter', 'Tidy JS, TS, CSS, SCSS, HTML, JSON, YAML, Markdown, GraphQL and Vue.', 'software', 'Wand', () => swData().then((m) => m.prettier), 'pc'),
  t('mockdata', 'Mock Data Generator', 'Fake rows as JSON, CSV or SQL inserts.', 'software', 'DatabaseZap', () => swData().then((m) => m.mockdata), 'pc'),
  t('mdtable', 'Markdown Table', 'Build Markdown tables from a grid or CSV.', 'software', 'Table', () => swData().then((m) => m.mdtable), 'pc'),
  t('cidr', 'Subnet / CIDR Calculator', 'IPv4/IPv6 ranges, masks, hosts, subnetting.', 'software', 'Network', () => swNet().then((m) => m.cidr), 'pc'),
  t('chmod', 'chmod Calculator', 'Unix permissions ⇄ octal.', 'software', 'FileKey', () => swNet().then((m) => m.chmod), 'pc'),
  t('x509', 'Certificate Decoder', 'Decode X.509 certificates and CSRs (PEM/DER).', 'software', 'ShieldCheck', () => swNet().then((m) => m.x509), 'pc'),
  t('sshkey', 'SSH Key Generator', 'Ed25519 key pairs in OpenSSH format.', 'software', 'KeySquare', () => swNet().then((m) => m.sshkey), 'pc'),
  t('hmac', 'HMAC Generator', 'HMAC-SHA256/512 for webhook signatures.', 'software', 'BadgeCheck', () => swNet().then((m) => m.hmac), 'pc'),
  t('pwhash', 'Password Hash Tool', 'Generate and verify Argon2id, bcrypt, PBKDF2 hashes.', 'software', 'LockKeyhole', () => swNet().then((m) => m.pwhash), 'pc'),
  t('apikey', 'API Key Generator', 'Random secrets as hex, base64url, prefixed tokens.', 'software', 'KeyRound', () => swNet().then((m) => m.apikey), 'pc'),
  t('curl', 'cURL Converter', 'curl command → fetch, Python, Go, Node.', 'software', 'Terminal', () => swNet().then((m) => m.curl), 'pc'),
  t('cron', 'Cron Explainer', 'Explain cron expressions and list next runs.', 'software', 'CalendarClock', () => swMisc().then((m) => m.cron), 'pc'),
  t('escape', 'String Escape', 'Escape/unescape JSON, Java/C, SQL, shell, HTML, regex.', 'software', 'Quote', () => swMisc().then((m) => m.escape), 'pc'),
  t('unicode', 'Unicode Inspector', 'Code points; find invisible and look-alike characters.', 'software', 'Search', () => swMisc().then((m) => m.unicode), 'pc'),
  t('hexview', 'Hex Viewer', 'Hex dump any file; detect file type.', 'software', 'Binary', () => swMisc().then((m) => m.hexview), 'pc'),
  t('logview', 'Log Viewer', 'Filter logs by level/regex; parse JSON logs.', 'software', 'ScrollText', () => swMisc().then((m) => m.logview), 'pc'),
  t('mermaid', 'Mermaid Diagrams', 'Sequence, flow, ER, Gantt diagrams → SVG/PNG.', 'software', 'Workflow', () => swMisc().then((m) => m.mermaid), 'pc'),
  t('sla', 'SLA / Uptime Calculator', 'Allowed downtime for an availability target.', 'software', 'Activity', () => swMisc().then((m) => m.sla), 'pc'),
  t('transfer', 'Data Transfer Calculator', 'Size, bandwidth and transfer time.', 'software', 'Gauge', () => swMisc().then((m) => m.transfer), 'pc'),
  t('semver', 'Semver Checker', 'Check version ranges, compare and bump versions.', 'software', 'Tag', () => swMisc().then((m) => m.semver), 'pc'),
  t('glob', 'Glob Tester', 'Test glob patterns against paths.', 'software', 'FolderSearch', () => swMisc().then((m) => m.glob), 'pc'),
  t('terminal', 'Linux Terminal', 'BusyBox shell with an in-browser filesystem (upload/download files).', 'software', 'SquareTerminal', () => import('./tools/software/terminal').then((m) => m.mount), 'pc'),
  t('graphviz', 'Graphviz (DOT)', 'Draw graphs written in the DOT language: eight layout engines, SVG / PNG, positions as text.', 'software', 'Share2', () => import('./tools/software/graphviz').then((m) => m.mount), 'pc'),
  t('python', 'Python Scratchpad', 'Run Python 3.14 (CPython) in the browser.', 'software', 'FileCode', () => import('./tools/software/python').then((m) => m.mount), 'pc'),
  t('totp', 'TOTP / 2FA Codes', 'Generate one-time codes from a 2FA secret.', 'software', 'ShieldEllipsis', () => swNet().then((m) => m.totp), 'pc'),
  t('pwstrength', 'Password Strength', 'Estimate how hard a password is to crack.', 'software', 'ShieldQuestion', () => swNet().then((m) => m.pwstrength), 'pc'),
  t('jsonschema', 'JSON Schema', 'Validate JSON against a schema; infer a schema.', 'software', 'FileCheck', () => swData().then((m) => m.jsonschema), 'pc'),
  t('bitwise', 'Bitwise Calculator', 'AND, OR, XOR, shifts with a bit view.', 'software', 'ToggleRight', () => swBits().then((m) => m.bitwise), 'pc'),
  t('ieee754', 'IEEE-754 Inspector', 'How floats and doubles are stored.', 'software', 'Microchip', () => swBits().then((m) => m.ieee754), 'pc'),
  t('contrast', 'Contrast Checker', 'WCAG colour contrast ratio.', 'software', 'Contrast', () => swWeb().then((m) => m.contrast), 'pc'),
  t('baseenc', 'Base32 / Base58 / Ascii85', 'Encode and decode binary-to-text formats.', 'software', 'FileDigit', () => swBits().then((m) => m.baseenc), 'pc'),
  t('bindecode', 'Protobuf / MsgPack / CBOR', 'Decode binary messages without a schema.', 'software', 'Binary', () => swBits().then((m) => m.bindecode), 'pc'),
  t('httpstatus', 'HTTP Status Codes', 'What every HTTP status code means.', 'software', 'Server', () => swRef().then((m) => m.httpstatus), 'pc'),
  t('mime', 'MIME Types', 'File extension ⇄ MIME type lookup.', 'software', 'FileType2', () => swRef().then((m) => m.mime), 'pc'),
  t('ports', 'Port Numbers', 'Well-known TCP/UDP ports.', 'software', 'Cable', () => swRef().then((m) => m.ports), 'pc'),
  t('ascii', 'ASCII Table', 'ASCII codes in dec, hex, oct, binary.', 'software', 'Table2', () => swRef().then((m) => m.ascii), 'pc'),
  t('keycode', 'Key Codes', 'Inspect keyboard events (key, code, keyCode).', 'software', 'Command', () => swRef().then((m) => m.keycode), 'pc'),
  t('gradient', 'CSS Gradient', 'Build linear/radial gradients.', 'software', 'Blend', () => swWeb().then((m) => m.gradient), 'pc'),
  t('shadow', 'CSS Box Shadow', 'Design box shadows visually.', 'software', 'SquareDashed', () => swWeb().then((m) => m.shadow), 'pc'),
  t('svgo', 'SVG Optimizer', 'Minify SVG files.', 'software', 'PenTool', () => swWeb().then((m) => m.svgo), 'pc'),
  t('patch', 'Patch Applier', 'Apply a unified diff to text.', 'software', 'FileDiff', () => swMisc().then((m) => m.patch), 'pc'),

  // ---------------------------------------------------------------- Codes & Files
  t('qr', 'QR Generator', 'QR codes for links, Wi-Fi, UPI, contacts…', 'codes', 'QrCode', () => codes().then((m) => m.qr)),
  t('barcode', 'Barcode Generator', 'EAN, UPC, Code 128, Data Matrix, PDF417…', 'codes', 'Barcode', () => codes().then((m) => m.barcode)),
  t('scan', 'QR & Barcode Scanner', 'Scan with the camera or from an image.', 'codes', 'ScanQrCode', () => codes().then((m) => m.scan)),
  t('visitcard', 'Visiting Card → Contact', 'Photograph a business card: its name, numbers, e-mail and address made into a contact to save, or its QR code.', 'codes', 'Contact', () => import('./tools/visitcard').then((m) => m.mount)),
  t('wifiqr', 'Router Sticker → Wi-Fi QR', 'Photograph the label under your router: its network name and password read, and a Wi-Fi QR code made for guests.', 'codes', 'Wifi', () => import('./tools/wifiqr').then((m) => m.mount)),
  t('numcheck', 'Number Detective', 'Paste any number or code: what it is and whether it is valid — Aadhaar, PAN, GSTIN, IFSC, UPI, PIN, phone, IMEI, card, ISBN, IBAN …', 'codes', 'SearchCheck', () => import('./tools/numcheck').then((m) => m.mount)),
  t('idqr', 'Aadhaar & e-Invoice QR Verifier', 'Scan the Secure QR of an Aadhaar card or e-Aadhaar, or a GST e-invoice’s QR: what it holds, the photo, and whether UIDAI’s signature is genuine — offline.', 'codes', 'IdCard', () => import('./tools/idqr').then((m) => m.mount)),
  t('digipin', 'DIGIPIN & Plus Codes', 'India Post’s 10-character digital address and Google’s Plus Codes ⇄ latitude and longitude: type a code, coordinates or a map link, or use your location — map links, a QR code, several at once.', 'codes', 'MapPinHouse', () => import('./tools/digipin').then((m) => m.mount)),
  t('spacemap', 'Folder Space Map', 'What fills a folder, as nested boxes: the biggest folders and files at a glance, the oldest files, the kinds of file and duplicate files — read on this computer.', 'codes', 'HardDrive', () => import('./tools/spacemap').then((m) => m.mount), 'pc'),
  t('backup', 'Backup Checker', 'Check a backup: the original folder and its copy on an external disk, a pen drive or a network share compared file by file — what is missing, extra, changed or moved, and names the other system cannot hold.', 'codes', 'FolderCheck', () => import('./tools/backup').then((m) => m.mount), 'pc'),
  t('zip', 'Create Zip', 'Zip files, optionally with a password.', 'codes', 'FileArchive', () => files().then((m) => m.zip)),
  t('unzip', 'Extract Archive', 'Open zip, 7z, rar, tar, gz files.', 'codes', 'PackageOpen', () => files().then((m) => m.unzip)),

  // ---------------------------------------------------------------- Everyday
  t('deadlines', 'Paper Deadlines → Calendar', 'Photograph a bill, notice or school circular: its due dates and meetings found, each a reminder for your calendar.', 'everyday', 'CalendarPlus', () => import('./tools/deadlines').then((m) => m.mount)),
  t('worldclock', 'World Clock', 'Live clocks for any city: day or night, sunrise and sunset, the next clock change.', 'everyday', 'Earth', () => import('./tools/worldclock').then((m) => m.mount)),
  t('measure', 'Measure from a Photo', 'Photograph something with an A4 sheet or a bank card lying flat on it: lengths, a window’s width and height, a TV’s size, areas — each with how sure it is.', 'everyday', 'RulerDimensionLine', () => import('./tools/measure').then((m) => m.mount)),
  t('magnifier', 'Magnifier', 'Your phone’s camera — or a webcam — as a magnifying glass for small print: zoom, freeze the picture, high-contrast looks, the light.', 'everyday', 'ZoomIn', () => import('./tools/magnifier').then((m) => m.mount)),
  t('stopwatch', 'Stopwatch', 'Stopwatch with laps.', 'everyday', 'Timer', () => every().then((m) => m.stopwatch)),
  t('countdown', 'Countdown Timer', 'Countdown with alarm.', 'everyday', 'Hourglass', () => every().then((m) => m.countdown)),
  t('pomodoro', 'Pomodoro', 'Focus / break cycles.', 'everyday', 'AlarmClock', () => every().then((m) => m.pomodoro)),
  t('interval', 'Interval Timer', 'Work/rest rounds for workouts.', 'everyday', 'Repeat', () => every().then((m) => m.interval)),
  t('dice', 'Dice Roller', 'Roll one or more dice.', 'everyday', 'Dices', () => every().then((m) => m.dice)),
  t('coin', 'Coin Flip', 'Heads or tails.', 'everyday', 'Coins', () => every().then((m) => m.coin)),
  t('rng', 'Random Number', 'Random numbers in a range.', 'everyday', 'Shuffle', () => every().then((m) => m.rng)),
  t('picker', 'List Picker', 'Pick random items from a list.', 'everyday', 'ListChecks', () => every().then((m) => m.picker)),
  t('teams', 'Team Splitter', 'Split names into random teams.', 'everyday', 'Users', () => every().then((m) => m.teams)),

  // ---------------------------------------------------------------- Device
  t('webcam', 'Webcam Test', 'Check your camera and its resolution.', 'device', 'Webcam', () => dev().then((m) => m.webcam)),
  t('mic', 'Microphone Test', 'Check your microphone level and playback.', 'device', 'Mic', () => dev().then((m) => m.mic)),
  t('speaker', 'Speaker Test', 'Left/right channel and frequency test.', 'device', 'Speaker', () => dev().then((m) => m.speaker)),
  t('keyboard', 'Keyboard Test', 'See which keys register.', 'device', 'Keyboard', () => dev().then((m) => m.keyboard), 'pc'),
  t('pixels', 'Dead Pixel Test', 'Full-screen colours to spot dead pixels.', 'device', 'Monitor', () => dev().then((m) => m.pixels)),
  t('touch', 'Touch Test', 'Draw to test the touchscreen.', 'device', 'Hand', () => dev().then((m) => m.touch), 'mobile'),
  t('screen', 'Screen Info', 'Resolution, pixel ratio, browser and device details.', 'device', 'MonitorSmartphone', () => dev().then((m) => m.screen)),
  t('level', 'Bubble Level', 'Spirit level using motion sensors.', 'device', 'Crosshair', () => dev().then((m) => m.level), 'mobile'),
  t('compass', 'Compass', 'Compass heading.', 'device', 'Compass', () => dev().then((m) => m.compass), 'mobile'),
  t('soundmeter', 'Sound Meter', 'Approximate noise level in dB.', 'device', 'Gauge', () => dev().then((m) => m.soundmeter)),
  t('ruler', 'Ruler', 'On-screen ruler (calibrate with a card).', 'device', 'Ruler', () => dev().then((m) => m.ruler)),
];

export const TOOL_BY_ID = new Map(TOOLS.map((x) => [x.id, x]));

/** The search keywords of every tab live in their own file (src/keywords.ts, 20 KB): the start page does not need
 *  them. The search box calls this the first time it is used; `kw` of every tool is filled then. */
let keywordsLoaded: Promise<void> | null = null;
export function loadKeywords(): Promise<void> {
  return (keywordsLoaded ||= import('./keywords').then(({ KEYWORDS }) => {
    for (const tool of TOOLS) tool.kw = (KEYWORDS[tool.id] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  }));
}

