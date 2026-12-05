// Lecture Video → Slides (potentials #85; owner, 21 Nov 2026): "drop a recorded class or webinar → each slide caught once when it changes →
// a searchable PDF of the slides (and their text as .txt)". mediabunny + WebCodecs read the frames twice a second (once a second beyond an
// hour), imgproc.wasm cuts each into cells and compares them (p_slide_*), src/lib/slides.ts finds the slides — a speaker's picture and black
// bars left out, a slide that builds up kept at its last step, a slide shown again kept once —, each slide's best frame is read again at the
// video's full size, Tesseract reads its text, MuPDF writes the PDF (a page a slide, its text an invisible layer — src/lib/searchable.ts —,
// a bookmark a slide). PC only (long videos). The video never leaves the device; nothing is stored.
import { h, card, button, note, clear, actions, toast, errMsg, baseName, downloadBlob, fmtBytes, filePicker, progress, toggle, select, field, type Mount } from '../ui';
import { imgprocDirect, type Img } from '../wasm/imgproc';
import { onLeave } from '../lifecycle';
import { openVideo, fitSize, frameAt, type OpenVideo } from '../lib/vframes';
import { encodeImg } from '../lib/imgio';
import * as SL from '../lib/slides';
import type { OcrLang, OcrResult } from '../lib/ocr';
import './lecture.css';

/** kept while the page is open */
const opts = { builds: true, repeats: true, read: true, lang: 'eng' as OcrLang };
/** a slide's picture is read at least this tall (a small video's letters made larger for the reader), made at most this many times larger */
const READ_H = 1080, READ_MAX = 2.5;
/** a PDF page this wide (pt): a widescreen slide's 13.33 inches */
const PAGE_W = 960;

interface Pic { jpeg: Blob; url: string; w: number; h: number; x0: number; y0: number; fw: number; fh: number }
interface Read { text: string; r: OcrResult; rw: number; rh: number }
interface Card { n: number; sl: SL.Slide; frame: number; keep: boolean; pic?: Pic; read?: Read; el: HTMLElement; body: HTMLElement }

/** 1:02, or 1:02:03 past an hour */
export function hms(t: number): string {
  const s = Math.max(0, Math.round(t)), hh = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0');
  return hh ? `${hh}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
}
const spans = (sh: Array<[number, number]>) => sh.map(([a, b]) => `${hms(a)} – ${hms(b)}`).join(', ');
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const mount: Mount = (root) => {
  let alive = true, seq = 0, stopping = false;
  let video: OpenVideo | null = null, name = 'video', samples: SL.Samples | null = null, step = 0.5, end = 0, sw = 0, sh = 0;
  let an: SL.Analysis | null = null, cards: Card[] = [], src = '', readEnd = 0;
  const urls = new Set<string>();
  // a slide's picture and its text by the frame they are of: the same when the choices change
  const pics = new Map<number, Pic>(), reads = new Map<number, Read>();
  let ip: Awaited<ReturnType<typeof imgprocDirect>>;

  const status = h('p', { class: 'small lec-status', role: 'status', 'aria-live': 'polite' });
  const bar = progress();
  let progCard: HTMLElement;
  const stopB = button('Stop', () => { stopping = true; }, { icon: 'Square', small: true });
  stopB.hidden = true;
  const tidy = () => { if (progCard) progCard.hidden = bar.hidden !== false && stopB.hidden && !status.textContent; };
  const say = (t: string) => { status.textContent = t; tidy(); };
  const working = (p: number | null, text: string) => { if (progCard) progCard.hidden = false; bar.set(p, text); };
  const idle = () => { bar.done(); stopB.hidden = true; tidy(); };

  // ---------------------------------------------------------------- the choices
  const again = () => { if (samples && video) find(++seq); };
  const buildsT = toggle('A slide that builds up (lines coming one at a time): keep only its last step', opts.builds, (v) => { opts.builds = v; again(); });
  const repeatsT = toggle('A slide shown again: keep it once, where it was first shown', opts.repeats, (v) => { opts.repeats = v; again(); });
  const readT = toggle('Read the slides’ text (OCR) — the PDF can then be searched', opts.read, (v) => { opts.read = v; langF.hidden = !v; again(); });
  const langS = select<OcrLang>([['eng', 'English'], ['fra', 'Français'], ['spa', 'Español'], ['deu', 'Deutsch'], ['eng+fra+spa+deu', 'Mixed / not sure']], opts.lang, (v) => { opts.lang = v; reads.clear(); again(); }, 'The slides’ language');
  const langF = field('The slides’ language', langS);
  langF.hidden = !opts.read;

  // ---------------------------------------------------------------- reading the video
  const scan = async (f: File) => {
    const my = ++seq;
    stopping = false;
    reset();
    name = baseName(f.name) || 'video';
    work.hidden = false; say(''); working(null, 'Opening the video…');
    let v: OpenVideo;
    try { v = await openVideo(f); } catch (e) { if (my === seq) { idle(); say(errMsg(e)); } return; }
    if (!alive || my !== seq) { v.input.dispose(); return; }
    video = v;
    const { duration, width, height } = v.info;
    if (!(duration > 0)) { idle(); say('This video has no frames to read.'); return; }
    src = URL.createObjectURL(f); player.src = src;
    ip = await imgprocDirect();
    if (!alive || my !== seq) return;
    step = SL.stepOf(duration); end = Math.min(duration, SL.MAX_SECONDS);
    ({ w: sw, h: sh } = fitSize(width, height, SL.SIZE));
    const times = SL.lookTimes(duration, step);
    const cv = new OffscreenCanvas(sw, sh), g = cv.getContext('2d', { willReadFrequently: true })!;
    const sink = new v.mb.CanvasSink(v.track, { width: sw, height: sh, fit: 'fill', poolSize: 2 });
    let s: SL.Samples | null = null, i = 0, t0 = performance.now(), last = 0;
    stopB.hidden = false;
    const long = duration > SL.MAX_SECONDS ? ` (its first ${hms(SL.MAX_SECONDS)})` : '';
    try {
      // each time asked for gives the frame shown then — the same frame twice in a video of few frames a second
      for await (const c of sink.canvasesAtTimestamps(times)) {
        const tt = times[i++];
        if (!alive || my !== seq) return;
        if (stopping) break;
        if (!c) continue;
        g.drawImage(c.canvas as OffscreenCanvas, 0, 0);
        const d = g.getImageData(0, 0, sw, sh);
        const sig = ip.slideSig({ data: d.data, width: sw, height: sh }, SL.CELL);
        s ??= new SL.Samples(sig.gw, sig.gh, Math.min(times.length, 2048));
        s.add(tt, sig); last = tt;
        if (performance.now() - t0 > 120) {
          t0 = performance.now();
          working(tt / end, `Looking at the video${long}: ${hms(tt)} of ${hms(end)}`);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    } catch (e) {
      if (!alive || my !== seq) return;
      if (!s) { idle(); say(`The video could not be read: ${errMsg(e)}`); return; }
      say(`The video could not be read past ${hms(last)}: ${errMsg(e)} — the slides up to there.`);
    }
    if (!alive || my !== seq) return;
    if (!s) { idle(); say('No frame of this video could be read.'); return; }
    readEnd = stopping ? last + step / 2 : end;
    samples = s;
    work.dataset.looked = String(s.k);
    await find(my);
  };

  // ---------------------------------------------------------------- the slides: found, pictured, read
  const find = async (my: number) => {
    if (!samples || !video) return;
    const stoppedLooking = readEnd < end - step;
    stopping = false;
    an = SL.analyse(samples, ip, { step, end: readEnd, builds: opts.builds, repeats: opts.repeats });
    clear(list); cards = [];
    results.hidden = false; dl.hidden = true;
    delete work.dataset.ready;
    if (an.none) {
      idle();
      say(an.none);
      summary.textContent = '';
      busyNote.replaceChildren();
      Object.assign(work.dataset, { ready: String(my), slides: '0' });
      return;
    }
    const s = samples, N = an.slides.length;
    cards = an.slides.map((sl, k) => card1(k + 1, sl));
    list.append(...cards.map((c) => c.el));
    tell(stoppedLooking);
    stopB.hidden = false;
    let stoppedAt = -1;
    for (const c of cards) {
      if (!alive || my !== seq) return;
      if (stopping) { stoppedAt = c.n; break; }
      try {
        working((c.n - 1) / N, `Slide ${c.n} of ${N}: its picture at full size…`);
        c.pic = await pictureOf(c.frame);
        if (!alive || my !== seq) return;
        fill(c);
        if (opts.read) {
          working((c.n - 0.5) / N, `Slide ${c.n} of ${N}: reading its text…`);
          c.read = await readOf(c.frame, c.pic, my);
          if (!alive || my !== seq) return;
          fill(c);
        }
      } catch (e) {
        if (!alive || my !== seq) return;
        c.body.append(note(`This slide could not be ${c.pic ? 'read' : 'pictured'}: ${errMsg(e)}`, 'warn'));
      }
      void s;
    }
    idle();
    if (stoppedAt > 0) {
      // the slides not pictured are left out of the downloads
      for (const c of cards) if (!c.pic) { c.keep = false; c.el.classList.add('lec-off'); c.body.replaceChildren(h('p', { class: 'small muted' }, 'Stopped before this slide: not in the downloads.')); }
      say(`Stopped at slide ${stoppedAt}: the slides before it are ready.`);
    } else if (!stoppedLooking) say('');
    dl.hidden = !cards.some((c) => c.pic);
    Object.assign(work.dataset, { ready: String(my), slides: String(N) });
  };

  /** what was found, said */
  const tell = (stoppedLooking: boolean) => {
    if (!an || !samples) return;
    const N = an.slides.length, folded = an.slides.reduce((a, x) => a + x.steps, 0), shownAgain = an.slides.filter((x) => x.shown.length > 1).length;
    const parts = [`${plural(N, 'slide')} found in ${hms(readEnd)} of video`];
    if (opts.builds && folded) parts.push(`${plural(folded, 'build-up step')} folded into ${folded === 1 ? 'its slide' : 'their slides'}`);
    if (opts.repeats && shownAgain) parts.push(`${plural(shownAgain, 'slide')} shown again, kept once`);
    const left = an.moving.reduce((a, v) => a + (v ? 1 : 0), 0);
    const ar = an.area!, full = ar.x0 === 0 && ar.y0 === 0 && ar.x1 === samples.gw && ar.y1 === samples.gh;
    if (!full) parts.push('the black bars or the speaker’s band round the slides left out');
    if (left && full) parts.push('the speaker’s picture left out of the comparing');
    summary.textContent = `${parts.join(' · ')}.${stoppedLooking ? ` Stopped at ${hms(readEnd)}: the slides up to there.` : ''}`;
    busyNote.replaceChildren(...(an.busy.length ? [note(`${an.busy.map(([a, b]) => `${hms(a)} – ${hms(b)}`).join(', ')}: the picture kept changing — a camera, a film or a demonstration, not slides; nothing was taken from ${an.busy.length === 1 ? 'it' : 'them'}.`, 'info')] : []));
  };

  /** a slide's card: its picture, when it is shown, its text, Keep */
  const card1 = (n: number, sl: SL.Slide): Card => {
    const frame = sl.best;
    const body = h('div', { class: 'lec-body stack' }, h('p', { class: 'small muted' }, 'Waiting…'));
    const keep = h('input', { type: 'checkbox', checked: true, 'aria-label': `Keep slide ${n}` }) as HTMLInputElement;
    const el = h('article', { class: 'lec-slide', 'data-n': String(n) },
      h('div', { class: 'lec-head' },
        h('strong', null, `Slide ${n}`),
        h('label', { class: 'lec-keep small' }, keep, ' Keep')),
      h('div', { class: 'lec-times small' }, ...sl.shown.flatMap(([a, b], i) => [i ? ', ' : '', h('button', { type: 'button', class: 'link-btn', title: 'Play the video from here', 'aria-label': `${hms(a)} – ${hms(b)}: play the video from here`, onclick: () => play(a) }, `${hms(a)} – ${hms(b)}`)]),
        sl.steps ? h('span', { class: 'muted' }, ` · built up in ${sl.steps + 1} steps`) : null),
      body);
    const c: Card = { n, sl, frame, keep: true, el, body };
    keep.addEventListener('change', () => { c.keep = keep.checked; el.classList.toggle('lec-off', !c.keep); });
    return c;
  };
  const fill = (c: Card) => {
    if (!c.pic) return;
    const kids: Node[] = [h('img', { class: 'lec-pic', src: c.pic.url, alt: `Slide ${c.n}`, width: c.pic.w, height: c.pic.h, loading: 'lazy' })];
    if (c.read) {
      const lines = c.read.text.split('\n').map((x) => x.trim()).filter(Boolean);
      kids.push(lines.length ? h('details', { class: 'lec-text' }, h('summary', null, lines[0].slice(0, 90) || `Slide ${c.n}`), h('pre', null, lines.join('\n'))) : h('p', { class: 'small muted' }, 'No text was read on this slide.'));
    } else if (opts.read) kids.push(h('p', { class: 'small muted' }, 'Its text: being read…'));
    kids.push(h('div', { class: 'row' }, button('Save picture', () => downloadBlob(c.pic!.jpeg, `${name}-slide-${String(c.n).padStart(2, '0')}.jpg`), { icon: 'Download', small: true, variant: 'ghost' })));
    c.body.replaceChildren(...kids);
  };

  /** a slide's picture: its frame at the video's full size, cut to where the slides are (what is left of black bars inside a cell
   *  trimmed), as a JPEG */
  const pictureOf = async (j: number): Promise<Pic> => {
    const hit = pics.get(j);
    if (hit) return hit;
    const full = await frameAt(video!, samples!.t[j]);
    const a = SL.areaPixels(an!.area!, samples!.gw, samples!.gh, sw, sh, full.width, full.height);
    const tr = ip.trimDark(full, a.x0, a.y0, a.x1, a.y1, Math.ceil((SL.CELL * full.width) / sw) + 2);
    const img = ip.crop(full, tr.x0, tr.y0, tr.x1 - tr.x0, tr.y1 - tr.y0);
    const jpeg = await encodeImg(img, 'jpeg', 90);
    const url = URL.createObjectURL(jpeg); urls.add(url);
    const p: Pic = { jpeg, url, w: img.width, h: img.height, x0: tr.x0, y0: tr.y0, fw: full.width, fh: full.height };
    pics.set(j, p);
    return p;
  };

  /** a slide's text: its picture with the speaker's cells painted out (they would read as letters) and small letters made larger, read by
   *  the OCR tab's reading path as one block and as a page (a slide's lines are of mixed sizes: laid out as a page, Tesseract dropped a
   *  one-word title on a dark band — "Summary"; read as one block, it reads two columns across), the better reading kept */
  const readOf = async (j: number, p: Pic, my: number): Promise<Read> => {
    const hit = reads.get(j);
    if (hit) return hit;
    const bmp = await createImageBitmap(p.jpeg);
    const oc = new OffscreenCanvas(p.w, p.h), og = oc.getContext('2d', { willReadFrequently: true })!;
    og.drawImage(bmp, 0, 0); bmp.close?.();
    let img: Img = { data: og.getImageData(0, 0, p.w, p.h).data, width: p.w, height: p.h };
    const { gw, gh } = samples!, kx = p.fw / sw, ky = p.fh / sh;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      if (!an!.moving[y * gw + x]) continue;
      const X = Math.floor(x * SL.CELL * kx) - p.x0, Y = Math.floor(y * SL.CELL * ky) - p.y0, w = Math.ceil(SL.CELL * kx) + 1, hh = Math.ceil(SL.CELL * ky) + 1;
      if (X + w <= 0 || Y + hh <= 0 || X >= p.w || Y >= p.h) continue;
      img = ip.fillRect(img, X, Y, w, hh, [255, 255, 255, 255]);
    }
    const k = Math.min(READ_MAX, READ_H / img.height);
    if (k > 1.05) img = ip.resize(img, Math.round(img.width * k), Math.round(img.height * k));
    const { readPage } = await import('../lib/readpage');
    const reading = await readPage(img, { lang: opts.lang, clean: false, straighten: false, auto: false, layout: 'both', retryTurns: false, stale: () => !alive || my !== seq });
    if (!reading) throw new Error('stopped');
    const out: Read = { text: reading.r.text.trim(), r: reading.r, rw: reading.img.width, rh: reading.img.height };
    reads.set(j, out);
    return out;
  };

  // ---------------------------------------------------------------- the downloads
  const kept = () => cards.filter((c) => c.keep && c.pic);
  const titleOf = (c: Card) => c.read?.text.split('\n').map((x) => x.trim()).find(Boolean)?.slice(0, 70) || '';
  const savePdf = async () => {
    const ks = kept();
    if (!ks.length) { toast('No slide is kept: tick “Keep” on the slides to save.', 'info'); return; }
    working(null, 'Making the PDF…');
    try {
      const { imagesToPdf, stampPage, mupdf } = await import('../lib/pdf');
      const { textLayer } = await import('../lib/searchable');
      const pages = await Promise.all(ks.map(async (c) => ({ bytes: new Uint8Array(await c.pic!.jpeg.arrayBuffer()), width: c.pic!.w, height: c.pic!.h, pt: [PAGE_W, (PAGE_W * c.pic!.h) / c.pic!.w] as [number, number] })));
      const m: any = await mupdf();
      const doc = m.Document.openDocument(await imagesToPdf(pages, { size: 'fit' }), 'application/pdf').asPDF();
      const helv = new m.Font('Helvetica');
      const width = (x: string) => { let w = 0; for (const ch of x) w += helv.advanceGlyph(helv.encodeCharacter(ch.codePointAt(0)!), 0); return w; };
      let words = 0;
      for (let i = 0; i < ks.length; i++) {
        const c = ks[i];
        if (!c.read || !c.read.r.words.length) continue;
        const H = (PAGE_W * c.pic!.h) / c.pic!.w, lay = textLayer(c.read.r, { t: 0, Wr: c.read.rw, Hr: c.read.rh, s: c.read.rw / PAGE_W, H, width });
        if (lay.words) { await stampPage(doc, i, () => lay.ops, { font: true }); words += lay.words; }
      }
      // a bookmark a slide: its number, when it is first shown, its title
      const it = doc.outlineIterator();
      ks.forEach((c, i) => it.insert({ title: `Slide ${c.n} · ${hms(c.sl.shown[0][0])}${titleOf(c) ? ` — ${titleOf(c)}` : ''}`, uri: doc.formatLinkURI({ type: 'Fit', page: i }) }));
      doc.setMetaData('info:Title', `${name} — slides`);
      doc.setMetaData('info:Creator', 'SuperUtils — Lecture Video → Slides');
      const bytes = doc.saveToBuffer('compress,garbage').asUint8Array().slice();
      const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' }), fname = `${name}-slides.pdf`;
      downloadBlob(blob, fname);
      say(`Saved ${fname}: ${plural(ks.length, 'page')}${words ? `, ${plural(words, 'word')} to search` : ''} (${fmtBytes(blob.size)}).`);
    } catch (e) { toast(`The PDF could not be made: ${errMsg(e)}`, 'err'); }
    finally { bar.done(); tidy(); }
  };
  const textAll = () => {
    const ks = kept();
    const out = [`${name} — ${plural(ks.length, 'slide')}`, ''];
    for (const c of ks) {
      out.push(`Slide ${c.n} · ${spans(c.sl.shown)}`);
      out.push(c.read ? (c.read.text.replace(/\r?\n/g, '\r\n') || '(no text read)') : '(its text was not read)');
      out.push('');
    }
    return out.join('\r\n');
  };
  const saveText = () => {
    const ks = kept();
    if (!ks.length) { toast('No slide is kept: tick “Keep” on the slides to save.', 'info'); return; }
    const fname = `${name}-slides.txt`;
    downloadBlob(new Blob([textAll()], { type: 'text/plain;charset=utf-8' }), fname);
    say(`Saved ${fname}.`);
  };
  const saveZip = async () => {
    const ks = kept();
    if (!ks.length) { toast('No slide is kept: tick “Keep” on the slides to save.', 'info'); return; }
    working(null, 'Making the .zip…');
    try {
      const { zipSync } = await import('fflate');
      const z: Record<string, [Uint8Array, { level: 0 }]> = {};
      for (const c of ks) z[`${name}-slide-${String(c.n).padStart(2, '0')}.jpg`] = [new Uint8Array(await c.pic!.jpeg.arrayBuffer()), { level: 0 }];
      const blob = new Blob([zipSync(z) as BlobPart], { type: 'application/zip' }), fname = `${name}-slides.zip`;
      downloadBlob(blob, fname);
      say(`Saved ${fname}: ${plural(ks.length, 'picture')} (${fmtBytes(blob.size)}).`);
    } catch (e) { toast(`The .zip could not be made: ${errMsg(e)}`, 'err'); }
    finally { bar.done(); tidy(); }
  };

  // ---------------------------------------------------------------- the page
  const player = h('video', { class: 'lec-video', controls: true, preload: 'metadata', 'aria-label': 'The video' }) as HTMLVideoElement;
  const play = (t: number) => { player.currentTime = t; player.scrollIntoView({ block: 'nearest' }); player.play().catch(() => {}); };
  const summary = h('p', { class: 'lec-summary' });
  const busyNote = h('div');
  const list = h('div', { class: 'lec-list' });
  const dl = actions(
    button('Save PDF', () => savePdf(), { icon: 'FileDown', variant: 'primary', title: 'A page a slide — its text searchable when it was read' }),
    button('Save text (.txt)', () => saveText(), { icon: 'FileText' }),
    button('Save pictures (.zip)', () => saveZip(), { icon: 'Images' }));
  dl.hidden = true;
  const results = h('div', { class: 'stack', hidden: true },
    card('The slides', h('div', { class: 'stack' }, summary, busyNote, list)), dl,
    card('The video', h('div', { class: 'stack' }, player, h('p', { class: 'small muted' }, 'A slide’s times play the video from there.'))));
  progCard = card(null, h('div', { class: 'stack' }, h('div', { class: 'row lec-progress' }, bar, stopB), status));
  const work = h('div', { class: 'stack lec-work', hidden: true }, progCard, results);
  const picker = filePicker({ accept: 'video/*,.mp4,.mov,.m4v,.webm,.mkv', label: 'Choose a video', hint: 'a recorded class, lecture or webinar — or drop one here · MP4, MOV, WebM, MKV', onFiles: (fs) => scan(fs[0]) });
  root.append(card(null, h('div', { class: 'stack' }, picker,
    h('div', { class: 'stack lec-opts' }, buildsT, repeatsT, readT, langF),
    note('Each slide is caught once, when it changes — the speaker’s picture, a mouse pointer and black bars left out — and saved as a PDF you can search, its text, or pictures. The video is read on this device and never sent anywhere.'))), work);

  const reset = () => {
    for (const u of urls) URL.revokeObjectURL(u); urls.clear();
    pics.clear(); reads.clear();
    if (src) { URL.revokeObjectURL(src); src = ''; player.removeAttribute('src'); player.load(); }
    video?.input.dispose(); video = null; samples = null; an = null;
    cards = []; clear(list); results.hidden = true; dl.hidden = true;
    summary.textContent = ''; busyNote.replaceChildren();
    delete work.dataset.ready; delete work.dataset.slides; delete work.dataset.looked;
  };
  const leave = () => {
    if (!alive) return;
    alive = false; seq++; stopping = true;
    try { player.pause(); } catch { /* */ }
    reset();
  };
  onLeave('lecture', leave);
  return leave;
};
