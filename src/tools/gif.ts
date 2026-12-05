// GIF Maker (potentials #6; the owner's pick of 28 Nov 2026 — group 4): "video or photos → high-quality GIF", with gifski, "the best-quality
// GIF encoder". A video's moments are read at the GIF's size by mediabunny and the browser's decoders (WebCodecs, src/lib/vframes.ts) — the
// shape cut from the middle by its CanvasSink —; photos are drawn on a canvas, a fade between two by the canvas's own blending; gifski
// (jamsinclair's gifski-wasm, in src/workers/gif.worker.ts) makes the GIF: a palette of its own for each frame, thousands of colours.
// The plan — which moments, how long each frame is shown, the slideshow's fades, the size, what a device can hold — is src/lib/gifplan.ts.
// Nothing leaves the device.
import { h, card, button, note, clear, actions, errMsg, baseName, saveButtons, filePicker, progress, select, segmented, field, input, slider, type Mount } from '../ui';
import { trackWorker, onLeave, releaseNow } from '../lifecycle';
import { isMobile } from '../platform';
import { imagePicker } from '../lib/imgtools';
import { openVideo, clock, type OpenVideo } from '../lib/vframes';
import { readClock } from '../lib/subtitles';
import * as P from '../lib/gifplan';
import './gif.css';

type Source = 'video' | 'photos';
/** kept while the page is open */
const opts = {
  source: 'video' as Source, width: 480, shape: 'as-is' as P.Shape, fps: 15, quality: 90, loop: 'forever' as 'forever' | 'once',
  speed: 1, play: 'forward' as P.Play, each: 1, fade: 0, fit: 'contain' as 'contain' | 'cover', bars: 'white' as 'white' | 'black',
};
const VIDEO_ACCEPT = 'video/*,.mp4,.m4v,.mov,.webm,.mkv,.avi,.3gp';
/** a photo is kept at most this long (its long side) — enough for a 1080-px GIF */
const PHOTO_MAX = isMobile ? 1600 : 2160;
/** a counter the tests wait on (data-<key>) */
const bump = (el: HTMLElement, k: string) => { el.dataset[k] = String(+(el.dataset[k] || 0) + 1); };
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
const kb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

interface Photo { name: string; bmp: ImageBitmap; w: number; h: number; thumb: HTMLCanvasElement }
interface Vid { file: File; ov: OpenVideo; url: string }
/** a GIF being made: what it is made of, taken when Make was pressed */
interface Run { my: number; o: typeof opts; start: number; end: number; vid: Vid | null; photos: Photo[] }

/** where a picture of sw × sh goes in W × H: whole inside it (bars round it) or filling it (its edges cut) */
function fitRect(sw: number, sh: number, W: number, H: number, fit: 'contain' | 'cover') {
  const s = fit === 'contain' ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
  const w = sw * s, h = sh * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

export const mount: Mount = (root) => {
  let alive = true;
  let vid: Vid | null = null;
  const photos: Photo[] = [];
  let start = 0, end = 0, vidSeq = 0, runSeq = 0, running = false, stopAsked = false, gifUrl = '';
  let result: { blob: Blob; name: string } | null = null;
  /** what a GIF being made still uses, let go once it is made: a photo removed meanwhile, the video before a new one */
  const retired: Photo[] = [], oldVids: Vid[] = [];
  const freeVid = (v: Vid) => { v.ov.input.dispose(); URL.revokeObjectURL(v.url); };

  // ---------------------------------------------------------------- the encoder's worker
  let wk: Worker | null = null, nextId = 1;
  const pend = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
  const failAll = (msg: string) => { for (const p of pend.values()) p.no(new Error(msg)); pend.clear(); };
  const worker = () => {
    if (wk) return wk;
    wk = trackWorker(new Worker(new URL('../workers/gif.worker.ts', import.meta.url), { type: 'module' }), 'gif-worker', () => { failAll('Stopped'); wk = null; });
    wk.onmessage = (ev) => { const d = ev.data, p = pend.get(d.id); if (!p) return; pend.delete(d.id); if (d.error) p.no(new Error(d.error)); else p.ok(d.result); };
    wk.onerror = (e) => { e.preventDefault(); failAll('gifski, the GIF encoder, could not be loaded — check the connection and try again.'); releaseNow('gif-worker'); };
    return wk;
  };
  const call = <R>(msg: any, transfer: Transferable[] = []): Promise<R> => new Promise((ok, no) => { const id = nextId++; pend.set(id, { ok, no }); worker().postMessage({ ...msg, id }, transfer); });

  // ---------------------------------------------------------------- the source: a video
  const vidInfo = h('div', { class: 'gif-info', role: 'status', 'aria-live': 'polite' });
  const player = h('video', { class: 'gif-player', controls: true, playsinline: true, muted: true, preload: 'metadata' }) as HTMLVideoElement;
  player.hidden = true;
  const startIn = input({ value: '0:00.0', attrs: { inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Start at' }, onInput: () => readSpan() });
  const endIn = input({ value: '0:05.0', attrs: { inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'End at' }, onInput: () => readSpan() });
  const spanWords = h('p', { class: 'small gif-words', role: 'status' });
  const useNow = (which: 'start' | 'end') => {
    const b = button(`Use the player’s time`, () => {
      if (!vid) return;
      const t = Math.min(vid.ov.info.duration, Math.max(0, player.currentTime));
      (which === 'start' ? startIn : endIn).value = clock(t);
      readSpan();
    }, { small: true, icon: 'Clock' });
    b.setAttribute('aria-label', `Use the player’s time for the ${which}`); // the two told apart, the words shown first (WCAG 2.5.3)
    return b;
  };
  /** the span typed, held inside the video; said when it cannot be */
  const readSpan = () => {
    if (!vid) return;
    const a = readClock(startIn.value), b = readClock(endIn.value), dur = vid.ov.info.duration;
    if (a == null || b == null) { spanWords.textContent = 'Type a time — 1.5, 0:01.5 or 1:02.'; refresh(); return; }
    start = Math.max(0, Math.min(a, dur)); end = Math.max(0, Math.min(b, dur));
    spanWords.textContent = end - start < 0.1 ? 'The end must come after the start.' : `${clock(start)} – ${clock(end)}: ${(end - start).toFixed(1)} s of the video${a > dur || b > dur ? ` (the video ends at ${clock(dur)})` : ''}.`;
    refresh();
  };
  const speedS = select(P.SPEEDS.map((s) => [String(s), s === 1 ? 'As it plays' : `${s} × ${s < 1 ? '(slower)' : '(faster)'}`] as [string, string]), String(opts.speed), (v) => { opts.speed = +v; refresh(); }, 'Speed');
  const playSeg = segmented<P.Play>([['forward', 'Forward'], ['backward', 'Backward'], ['boomerang', 'Boomerang']], opts.play, (v) => { opts.play = v; refresh(); });
  const loadVideo = async (f: File) => {
    const my = ++vidSeq;
    clear(vidInfo).append(h('p', { class: 'small' }, `Opening ${f.name}…`));
    let ov: OpenVideo;
    try { ov = await openVideo(f); } catch (e) {
      if (my !== vidSeq || !alive) return;
      clear(vidInfo).append(note(`${f.name}: ${errMsg(e)}`, 'err'));
      bump(vidInfo, 'opened');
      return;
    }
    if (my !== vidSeq || !alive) { ov.input.dispose(); return; }
    if (vid) {
      if (running) { stopAsked = true; releaseNow('gif-worker'); oldVids.push(vid); } // a new video: the GIF of the old one is not wanted
      else freeVid(vid);
    }
    vid = { file: f, ov, url: URL.createObjectURL(f) };
    player.src = vid.url; player.hidden = false;
    const i = ov.info;
    clear(vidInfo).append(h('p', { class: 'gif-file' }, h('strong', null, f.name), ` — ${clock(i.duration)} · ${i.width} × ${i.height}${i.fps ? ` · ${Math.round(i.fps * 100) / 100} frames a second` : ''}`));
    startIn.value = clock(0); endIn.value = clock(Math.min(i.duration, 5));
    readSpan();
    bump(vidInfo, 'opened');
  };
  const vidPick = filePicker({ accept: VIDEO_ACCEPT, label: 'Choose a video', hint: 'MP4, MOV, WebM, MKV … — or drop it here', onFiles: (fs) => loadVideo(fs[0]) });
  const videoPanel = h('div', { class: 'stack' }, vidPick, vidInfo, player,
    h('div', { class: 'gif-span' },
      h('div', { class: 'gif-time' }, field('Start at', startIn), useNow('start')),
      h('div', { class: 'gif-time' }, field('End at', endIn), useNow('end'))),
    spanWords,
    h('div', { class: 'gif-row' }, field('Speed', speedS), h('div', { class: 'stack gif-play' }, h('span', { class: 'small' }, 'Played'), playSeg)));

  // ---------------------------------------------------------------- the source: photos
  const photoList = h('ol', { class: 'gif-photos' });
  const photoSay = h('p', { class: 'small', role: 'status', 'aria-live': 'polite' });
  const drawList = () => {
    clear(photoList);
    photos.forEach((p, i) => photoList.append(h('li', { class: 'gif-photo' }, p.thumb,
      h('span', { class: 'gif-photo-name' }, p.name),
      button('', () => { [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]]; drawList(); refresh(); }, { small: true, icon: 'ArrowUp', title: `Move ${p.name} earlier`, disabled: i === 0 }),
      button('', () => { [photos[i + 1], photos[i]] = [photos[i], photos[i + 1]]; drawList(); refresh(); }, { small: true, icon: 'ArrowDown', title: `Move ${p.name} later`, disabled: i === photos.length - 1 }),
      button('', () => { const [x] = photos.splice(i, 1); if (running) retired.push(x); else x.bmp.close(); drawList(); refresh(); }, { small: true, icon: 'X', title: `Remove ${p.name}`, variant: 'ghost' }))));
    photoSay.textContent = photos.length ? `${plural(photos.length, 'photo')} — in this order.` : '';
  };
  /** photos added one batch after another, in the order chosen (a second batch waits for the first) */
  let adding: Promise<void> = Promise.resolve();
  const addPhotos = (fs: File[]) => (adding = adding.then(() => addNow(fs)));
  const addNow = async (fs: File[]) => {
    const { loadImg, previewOf } = await import('../lib/imgio');
    let bad = 0;
    for (const [k, f] of fs.entries()) {
      if (!alive) return;
      photoSay.textContent = `Reading ${f.name} (${k + 1} of ${fs.length})…`;
      try {
        const img = previewOf(await loadImg(f), PHOTO_MAX);
        const bmp = await createImageBitmap(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height));
        if (!alive) { bmp.close(); return; }
        const thumb = h('canvas', { class: 'gif-thumb', width: 96, height: 72, 'aria-hidden': 'true' }) as HTMLCanvasElement;
        const r = fitRect(img.width, img.height, 96, 72, 'cover');
        thumb.getContext('2d')!.drawImage(bmp, r.x, r.y, r.w, r.h);
        photos.push({ name: f.name, bmp, w: img.width, h: img.height, thumb });
      } catch { bad++; }
    }
    if (!alive) return;
    drawList();
    if (bad) photoSay.textContent += ` ${plural(bad, 'file')} could not be read as a photo.`;
    bump(photoSay, 'added');
    refresh();
  };
  const photoPick = imagePicker({ accept: 'image/*,.heic,.heif', multiple: true, label: 'Add photos', hint: 'JPEG, PNG, WebP, HEIC — in the order they should come; move them below', onFiles: (fs) => addPhotos(fs) });
  const eachS = select([['0.2', '0.2 s'], ['0.5', '0.5 s'], ['1', '1 s'], ['1.5', '1.5 s'], ['2', '2 s'], ['3', '3 s'], ['5', '5 s']], String(opts.each), (v) => { opts.each = +v; refresh(); }, 'Each photo for');
  const fadeS = select([['0', 'No fade'], ['0.25', '0.25 s'], ['0.5', '0.5 s'], ['1', '1 s']], String(opts.fade), (v) => { opts.fade = +v; refresh(); }, 'Fade into the next');
  const fitSeg = segmented<'contain' | 'cover'>([['contain', 'Whole (bars round it)'], ['cover', 'Fill (edges cut)']], opts.fit, (v) => { opts.fit = v; showPanels(); refresh(); });
  const barsSeg = segmented<'white' | 'black'>([['white', 'White bars'], ['black', 'Black bars']], opts.bars, (v) => { opts.bars = v; });
  const photosPanel = h('div', { class: 'stack' }, photoPick, photoSay, photoList,
    h('div', { class: 'gif-row' }, field('Each photo for', eachS), field('Fade into the next', fadeS)),
    h('div', { class: 'stack' }, h('span', { class: 'small' }, 'A photo of another shape'), fitSeg, barsSeg));

  // ---------------------------------------------------------------- the GIF
  const sourceSeg = segmented<Source>([['video', 'A video'], ['photos', 'Photos']], opts.source, (v) => { opts.source = v; showPanels(); refresh(); });
  const widthS = select(P.WIDTHS.map((w) => [String(w), `${w} px wide`] as [string, string]), String(opts.width), (v) => { opts.width = +v; refresh(); }, 'Size');
  const shapeS = select(P.SHAPES, opts.shape, (v) => { opts.shape = v; refresh(); }, 'Shape');
  const fpsS = select(P.FPS.map((f) => [String(f), `${f} frames a second`] as [string, string]), String(opts.fps), (v) => { opts.fps = +v; refresh(); }, 'Smoothness');
  const qual = slider({ label: 'Quality', min: 1, max: 100, value: opts.quality, fmt: (v) => `${v}${v >= 90 ? ' — finest' : v <= 50 ? ' — smallest' : ''}`, onInput: (v) => { opts.quality = v; } });
  const loopSeg = segmented<'forever' | 'once'>([['forever', 'Loop forever'], ['once', 'Play once']], opts.loop, (v) => { opts.loop = v; });
  const planWords = h('p', { class: 'gif-plan', role: 'status', 'aria-live': 'polite' });
  const settings = card('The GIF',
    h('div', { class: 'gif-row' }, field('Size', widthS), field('Shape', shapeS), field('Smoothness', fpsS)),
    qual, h('p', { class: 'small gif-words' }, 'gifski gives every frame a palette of its own — thousands of colours; lower quality makes a smaller file.'),
    loopSeg, planWords);

  // ---------------------------------------------------------------- what the settings make
  const sourceSize = () => (opts.source === 'video' ? (vid ? { w: vid.ov.info.width, h: vid.ov.info.height } : null) : photos[0] ? { w: photos[0].w, h: photos[0].h } : null);
  const plan = () => {
    const src = sourceSize();
    if (!src) return null;
    const size = P.outSize(src.w, src.h, opts.shape, opts.width);
    if (opts.source === 'video') {
      if (!vid || end - start < 0.1) return null;
      const v = P.videoPlan({ start, end, fps: opts.fps, speed: opts.speed, play: opts.play });
      return { size, frames: v.order.length, cs: v.cs };
    }
    const f = P.photoPlan(photos.length, opts.each, opts.fade, opts.fps, opts.loop === 'forever');
    return { size, frames: f.length, cs: f.map((x) => x.cs) };
  };
  const makeB = button('Make the GIF', () => make(), { variant: 'primary', icon: 'SquarePlay' });
  const stopB = button('Stop', () => { stopAsked = true; releaseNow('gif-worker'); }, { icon: 'Square' });
  stopB.hidden = true;
  const refresh = () => {
    if (!alive) return;
    const p = plan();
    if (!p) {
      planWords.textContent = opts.source === 'video' ? (vid ? 'Choose a span of the video.' : 'Choose a video first.') : 'Add photos first.';
      makeB.disabled = true; return;
    }
    const b = P.budget(p.frames, p.size.w, p.size.h, isMobile);
    const secs = Math.max(1, Math.round(P.estimateSeconds(p.frames, p.size.w, p.size.h)));
    planWords.textContent = b.ok ? `${plural(p.frames, 'frame')} · ${p.size.w} × ${p.size.h} · ${P.lengthOf(p.cs).toFixed(1)} s — gifski takes about ${secs} s (longer for a busy picture or a slower device).` : b.words;
    planWords.classList.toggle('gif-over', !b.ok);
    makeB.disabled = !b.ok || running;
  };
  const showPanels = () => {
    videoPanel.hidden = opts.source !== 'video';
    photosPanel.hidden = opts.source !== 'photos';
    barsSeg.hidden = opts.fit !== 'contain';
  };

  // ---------------------------------------------------------------- making it
  const bar = progress();
  const status = h('p', { class: 'small gif-status', role: 'status', 'aria-live': 'polite' });
  const img = h('img', { class: 'gif-out', alt: 'The GIF' }) as HTMLImageElement;
  const resultWords = h('p', { class: 'gif-result-words' });
  const saveRow = h('div', { class: 'row' }, ...saveButtons(async () => { if (!result) throw new Error('Make the GIF first.'); return result.blob; }, () => result?.name || 'animation.gif', 'Download the GIF'));
  const resultCard = card('Your GIF', img, resultWords, saveRow);
  resultCard.hidden = true;
  const make = async () => {
    const p = plan();
    if (!p || running) return;
    const my = ++runSeq;
    running = true; stopAsked = false; makeB.disabled = true; stopB.hidden = false; status.textContent = '';
    // what this GIF is made of, as it stands now: settings, span and photos changed meanwhile are for the next one
    const run: Run = { my, o: { ...opts }, start, end, vid: opts.source === 'video' ? vid : null, photos: photos.slice() };
    const { w, h: H } = p.size, t0 = performance.now();
    try {
      await call({ op: 'begin', w, h: H });
      const frames = run.vid ? await videoFrames(run, run.vid, w, H) : await photoFrames(run, w, H);
      if (stopAsked || my !== runSeq) throw new Error('Stopped');
      const est = Math.max(1, Math.round(P.estimateSeconds(frames.length, w, H)));
      const t1 = performance.now();
      bar.set(null, `gifski is making the GIF: ${plural(frames.length, 'frame')} (about ${est} s)…`);
      const tick = setInterval(() => bar.set(null, `gifski is making the GIF: ${plural(frames.length, 'frame')} — ${Math.round((performance.now() - t1) / 1000)} s (about ${est} s)…`), 1000);
      let r: { gif: ArrayBuffer; ms: number };
      try { r = await call({ op: 'encode', frames, quality: run.o.quality, repeat: run.o.loop === 'once' ? 0 : undefined }); } finally { clearInterval(tick); }
      if (my !== runSeq || !alive) return;
      const blob = new Blob([r.gif], { type: 'image/gif' });
      const name = run.vid ? `${baseName(run.vid.file.name)}.gif` : `${baseName(run.photos[0]?.name || 'photos')}-animated.gif`;
      result = { blob, name };
      if (gifUrl) URL.revokeObjectURL(gifUrl);
      gifUrl = URL.createObjectURL(blob);
      img.src = gifUrl;
      const len = frames.reduce((a, f) => a + f.cs, 0) / 100;
      resultWords.textContent = `${kb(blob.size)} · ${w} × ${H} · ${plural(frames.length, 'frame')} · ${len.toFixed(1)} s${run.o.loop === 'once' ? ', played once' : ', looping'} · made in ${((performance.now() - t0) / 1000).toFixed(1)} s.`;
      resultCard.hidden = false;
      status.textContent = '';
      bump(resultCard, 'made');
    } catch (e) {
      if (my !== runSeq || !alive) return;
      status.textContent = /^Stopped$/.test(errMsg(e)) || stopAsked ? 'Stopped — no GIF made.' : errMsg(e);
      bump(status, 'ended');
    } finally {
      if (my === runSeq) {
        running = false; bar.done(); stopB.hidden = true;
        for (const x of retired.splice(0)) if (!photos.includes(x)) x.bmp.close();
        for (const v of oldVids.splice(0)) freeVid(v);
        refresh();
      }
    }
  };
  /** the video's moments read at w × h and handed to the encoder, each picture once; the GIF's frames in their order */
  const videoFrames = async (run: Run, v: Vid, w: number, H: number) => {
    const { my, o } = run;
    const pl = P.videoPlan({ start: run.start, end: run.end, fps: o.fps, speed: o.speed, play: o.play });
    const sink = new v.ov.mb.CanvasSink(v.ov.track, { width: w, height: H, fit: 'cover', poolSize: 2 });
    const keyOf: number[] = [];
    let last = -1, lastTs = NaN, k = 0;
    for await (const c of sink.canvasesAtTimestamps(pl.times)) {
      if (stopAsked || my !== runSeq || !alive) throw new Error('Stopped');
      if (c && c.timestamp !== lastTs) {
        lastTs = c.timestamp; last = k;
        const g = (c.canvas as OffscreenCanvas).getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
        const d = g.getImageData(0, 0, w, H);
        worker().postMessage({ op: 'picture', key: k, rgba: d.data.buffer }, [d.data.buffer]);
      }
      keyOf.push(last);
      k++;
      bar.set(k / pl.times.length, `Reading the video: frame ${k} of ${pl.times.length}`);
    }
    // a moment before the video's first frame: that first frame
    const first = keyOf.find((x) => x >= 0);
    if (first == null) throw new Error('No frame of that span of the video could be decoded.');
    const ids = pl.order.map((i) => (keyOf[i] >= 0 ? keyOf[i] : first));
    return P.mergeRepeats(ids, pl.cs).map((s) => ({ key: s.id, cs: s.cs }));
  };
  /** each frame of the slideshow drawn at w × H — a photo whole or filling the frame, a fade by the canvas's blending */
  const photoFrames = async (run: Run, w: number, H: number) => {
    const { my, o, photos: list } = run;
    const pl = P.photoPlan(list.length, o.each, o.fade, o.fps, o.loop === 'forever');
    // each photo drawn whole or filling the frame, on its bars — kept for the two or three frames that need it (a fade needs two)
    const cache = new Map<number, OffscreenCanvas>();
    const fullOf = (i: number) => {
      let cv = cache.get(i);
      if (cv) return cv;
      cv = new OffscreenCanvas(w, H);
      const g = cv.getContext('2d')!, p = list[i];
      g.fillStyle = o.bars === 'black' ? '#000' : '#fff'; g.fillRect(0, 0, w, H);
      g.imageSmoothingQuality = 'high';
      const r = fitRect(p.w, p.h, w, H, o.fit);
      g.drawImage(p.bmp, r.x, r.y, r.w, r.h);
      if (cache.size >= 3) cache.delete(cache.keys().next().value!);
      cache.set(i, cv);
      return cv;
    };
    const cv = new OffscreenCanvas(w, H), g = cv.getContext('2d', { willReadFrequently: true })!;
    for (const [k, f] of pl.entries()) {
      if (stopAsked || my !== runSeq || !alive) throw new Error('Stopped');
      g.globalAlpha = 1; g.drawImage(fullOf(f.a), 0, 0);
      if (f.mix) { g.globalAlpha = f.mix; g.drawImage(fullOf(f.b), 0, 0); g.globalAlpha = 1; }
      const d = g.getImageData(0, 0, w, H);
      worker().postMessage({ op: 'picture', key: k, rgba: d.data.buffer }, [d.data.buffer]);
      bar.set((k + 1) / pl.length, `Drawing the frames: ${k + 1} of ${pl.length}`);
      if (k % 8 === 7) await new Promise((r) => setTimeout(r, 0));
    }
    return pl.map((f, k) => ({ key: k, cs: f.cs }));
  };

  root.append(
    h('p', { class: 'small gif-intro' }, 'A video or photos made a GIF by gifski — every frame with a palette of its own, thousands of colours where an ordinary GIF has 256. Nothing leaves this device.'),
    card('Make it from', sourceSeg, videoPanel, photosPanel),
    settings,
    actions(makeB, stopB),
    h('div', { class: 'row gif-progress' }, bar), status,
    resultCard,
  );
  showPanels();
  refresh();

  onLeave('gif-tab', () => {
    alive = false;
    player.removeAttribute('src'); player.load();
    if (vid) { freeVid(vid); vid = null; }
    for (const p of [...photos, ...retired]) p.bmp.close();
    photos.length = 0; retired.length = 0;
    for (const v of oldVids.splice(0)) freeVid(v);
    if (gifUrl) URL.revokeObjectURL(gifUrl);
    gifUrl = ''; result = null;
  });
};
