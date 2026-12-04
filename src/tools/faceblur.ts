// Video Face Blur (potentials #17): every face in a video — or the ones chosen — blurred, pixelated or blacked out through the whole video
// before it is shared. mediabunny + WebCodecs read the frames (src/lib/vframes.ts), MediaPipe's BlazeFace finds the faces (the whole frame,
// its quarters, a finer search once a second and a close look around each face being followed), src/lib/facetrack.ts links them into tracks
// and says where each cover goes at every moment, imgproc.wasm covers them (p_face_cover), mediabunny's Conversion with WebCodecs writes the
// MP4 (the sound copied where an MP4 holds it, else AAC). The video never leaves the device; nothing is stored.
import { h, card, button, note, clear, actions, toast, errMsg, baseName, downloadBlob, shareOrDownload, fmtBytes, filePicker, progress, segmented, type Mount } from '../ui';
import { imgprocDirect, type Img } from '../wasm/imgproc';
import { isMobile } from '../platform';
import { onLeave } from '../lifecycle';
import { openVideo, fitSize, sampleTimes, framesOf, clock, type OpenVideo } from '../lib/vframes';
import { Tracker, boxAt, coverOf, type Track, type Det, type Box } from '../lib/facetrack';
import { ensureAac, MP4_COPY_AUDIO } from '../lib/aac';
import './faceblur.css';

/** frames looked at this big, about this many a second */
const SCAN = 960, RATE = 15;
type Mode = 'blur' | 'pixel' | 'black';
const MODES: Array<[Mode, string]> = [['blur', 'Blur'], ['pixel', 'Pixelate'], ['black', 'Black']];
// kept while the page is open
const opts = { mode: 'blur' as Mode };

interface Face extends Track { on: boolean; n: number; thumb: string; best: number; sure: boolean; label: string }
/** a face found surely: on average this sure, or once at least SURE_ONCE (BlazeFace gives a face 0.85 – 0.99; a dark visor, a patterned shirt
 *  or a row of black and white blocks 0.55 – 0.8) */
const SURE = 0.75, SURE_ONCE = 0.88;

export const mount: Mount = (root) => {
  let alive = true, seq = 0, stopping = false, conv: any = null;
  let video: OpenVideo | null = null, file: File | null = null, name = 'video', faces: Face[] = [], W = 0, H = 0;
  let src = '', outUrl = '', outBlob: Blob | null = null;
  const urls = new Set<string>();
  const status = h('p', { class: 'small fb-status', role: 'status', 'aria-live': 'polite' });
  const bar = progress();
  /** the card of the progress and the status line: there while work goes on or something is said */
  let progCard: HTMLElement;
  const tidy = () => { if (progCard) progCard.hidden = bar.hidden !== false && stopB.hidden && !status.textContent; };
  const say = (t: string) => { status.textContent = t; tidy(); };
  const working = (p: number | null, text: string) => { if (progCard) progCard.hidden = false; bar.set(p, text); };
  const idle = () => { bar.done(); stopB.hidden = true; tidy(); };
  const stopB = button('Stop', () => { stopping = true; conv?.cancel?.(); }, { icon: 'Square', small: true });
  stopB.hidden = true;

  // ---------------------------------------------------------------- finding the faces of a frame
  let ip: Awaited<ReturnType<typeof imgprocDirect>>;
  /** the faces of a frame (fractions of it): BlazeFace on the whole frame and its four overlapping quarters; `fine` — once a second — on
   *  smaller tiles too (its face finder misses faces under about a tenth of what it looks at); and on a window three times the size of each
   *  small face being followed (`near`) */
  const facesOf = async (img: Img, fine: boolean, near: Box[]): Promise<Det[]> => {
    const { faceDetector, toImageData } = await import('../lib/mediapipe');
    const det = await faceDetector();
    const found: number[][] = [];
    const run = (x0: number, y0: number, w: number, hh: number, minScore: number) => {
      x0 = Math.max(0, Math.min(img.width - w, Math.round(x0))); y0 = Math.max(0, Math.min(img.height - hh, Math.round(y0)));
      w = Math.round(w); hh = Math.round(hh);
      const whole = x0 === 0 && y0 === 0 && w === img.width && hh === img.height;
      let tile = whole ? img : ip.crop(img, x0, y0, w, hh);
      const s = Math.min(1, 640 / Math.max(tile.width, tile.height));
      if (s < 1) tile = ip.resize(tile, Math.round(tile.width * s), Math.round(tile.height * s));
      for (const d of det.detect(toImageData(tile)).detections) {
        const b = d.boundingBox!, score = d.categories?.[0]?.score ?? 0;
        if (score < minScore) continue;
        const m = 2, cut = !whole && ((b.originX < m && x0 > 0) || (b.originY < m && y0 > 0) || (b.originX + b.width > tile.width - m && x0 + w < img.width) || (b.originY + b.height > tile.height - m && y0 + hh < img.height));
        if (cut) continue; // a face cut by a tile's inner edge is the next tile's (or the frame's) to find
        found.push([(x0 + b.originX / s) / img.width, (y0 + b.originY / s) / img.height, b.width / s / img.width, b.height / s / img.height, score]);
      }
    };
    run(0, 0, img.width, img.height, 0.5);
    const qw = img.width * 0.6, qh = img.height * 0.6;
    for (const [x, y] of [[0, 0], [img.width - qw, 0], [0, img.height - qh], [img.width - qw, img.height - qh]]) run(x, y, qw, qh, 0.6);
    if (fine) {
      const S = Math.min(img.width, img.height);
      for (const k of [3, 4]) {
        const side = Math.round(S / k);
        if (side < 96) break;
        const step = Math.round(side * 0.7);
        for (let y = 0; y < img.height; y += step) {
          for (let x = 0; x < img.width; x += step) { run(x, y, side, side, 0.65); if (x + side >= img.width) break; }
          if (y + side >= img.height) break;
        }
      }
    }
    for (const b of near) {
      const side = Math.min(Math.min(img.width, img.height), Math.max(96, 3 * Math.max(b.w * img.width, b.h * img.height)));
      run((b.x + b.w / 2) * img.width - side / 2, (b.y + b.h / 2) * img.height - side / 2, side, side, 0.55);
    }
    // one face found twice — whole and in a tile, or as a face and as the head and shoulders round it — is one face: boxes that overlap by a
    // third, or share 40 % of the smaller one, keep the surer (two faces' boxes do not overlap that much)
    const kept: Det[] = [];
    const order = (ip.nms(found, 0.3, 0.6) as number[]).sort((a, b) => found[b][4] - found[a][4]);
    for (const i of order) {
      const d = { x: found[i][0], y: found[i][1], w: found[i][2], h: found[i][3], score: found[i][4] };
      if (!kept.some((k) => inside(k, d) > 0.4)) kept.push(d);
    }
    return kept;
  };

  // ---------------------------------------------------------------- reading the video
  const scan = async (f: File) => {
    const my = ++seq;
    stopping = false;
    reset();
    name = baseName(f.name) || 'video'; file = f;
    work.hidden = false; say(''); working(null, 'Opening the video…');
    let v: OpenVideo;
    try { v = await openVideo(f); } catch (e) { if (my === seq) { idle(); say(errMsg(e)); } return; }
    if (!alive || my !== seq) { v.input.dispose(); return; }
    video = v;
    const { duration, width, height, fps } = v.info;
    if (!(duration > 0)) { idle(); say('This video has no frames to read.'); return; }
    ip = await imgprocDirect();
    ({ w: W, h: H } = fitSize(width, height, SCAN));
    const tracker = new Tracker({ aspect: width / height, maxGap: 1 });
    const best = new Map<number, { area: number; c: OffscreenCanvas }>(), counts = new Map<number, number>();
    const cv = new OffscreenCanvas(W, H), g = cv.getContext('2d', { willReadFrequently: true })!;
    const times = sampleTimes(duration, fps, 1, RATE);
    let n = 0, next = 0, t0 = performance.now();
    stopB.hidden = false;
    try {
      for await (const fr of framesOf(v, W, H, times)) {
        if (!alive || my !== seq) return;
        if (stopping) break;
        if (!times && fr.timestamp < next - 1e-3) continue;   // every frame read: about RATE a second looked at
        next = fr.timestamp + 1 / RATE;
        g.drawImage(fr.canvas, 0, 0);
        const d = g.getImageData(0, 0, W, H), img: Img = { data: d.data, width: W, height: H };
        const near = tracker.tracks.filter((tr) => fr.timestamp - tr.keys[tr.keys.length - 1].t <= 1 && tr.keys[tr.keys.length - 1].box.h < 0.25)
          .map((tr) => tracker.predict(tr, fr.timestamp));
        const dets = await facesOf(img, n % RATE === 0, near);
        const ids = tracker.add(fr.timestamp, dets);
        ids.forEach((id, j) => {
          counts.set(id, (counts.get(id) || 0) + 1);
          const b = dets[j], area = b.w * b.h, cur = best.get(id);
          if (cur && cur.area >= area) return;
          const side = Math.max(b.w * W, b.h * H) * 1.5, c = cur?.c ?? new OffscreenCanvas(96, 96);
          const cg = c.getContext('2d')!; cg.clearRect(0, 0, 96, 96);
          cg.drawImage(cv, (b.x + b.w / 2) * W - side / 2, (b.y + b.h / 2) * H - side / 2, side, side, 0, 0, 96, 96);
          best.set(id, { area, c });
        });
        n++;
        if (performance.now() - t0 > 120) {
          t0 = performance.now();
          const live = tracker.tracks.filter((tr) => fr.timestamp - tr.keys[tr.keys.length - 1].t < 0.5).length;
          working(Math.min(1, fr.timestamp / duration), `Finding the faces: ${clock(fr.timestamp)} of ${clock(duration)}${live ? ` · ${live === 1 ? 'a face' : `${live} faces`} in view` : ''}`);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    } catch (e) {
      if (!alive || my !== seq) return;
      idle(); say(`The video could not be read to its end: ${errMsg(e)}`);
      return;
    }
    if (!alive || my !== seq) return;
    const stoppedAt = stopping ? next - 1 / RATE : null;
    idle();
    const list: Face[] = [];
    for (const tr of tracker.tracks) {
      const b = best.get(tr.id)!, blob = await b.c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
      if (!alive || my !== seq) return;
      const url = URL.createObjectURL(blob); urls.add(url);
      const sc = tr.keys.map((k) => k.score), sure = sc.reduce((a, b) => a + b, 0) / sc.length >= SURE || Math.max(...sc) >= SURE_ONCE;
      list.push({ ...tr, on: sure, sure, n: counts.get(tr.id) || tr.keys.length, thumb: url, best: b.area, label: '' });
    }
    // the faces found surely first, those seen longest first, then the earliest
    faces = list.sort((a, b) => +b.sure - +a.sure || b.n - a.n || a.keys[0].t - b.keys[0].t);
    let k = 0, m = 0;
    for (const fc of faces) fc.label = fc.sure ? `Face ${++k}` : `Maybe ${++m}`;
    if (stoppedAt !== null) {
      say(`Stopped at ${clock(stoppedAt)}: only the faces found so far — choose the video again to look through it all.`);
      ready.dataset.stopped = String(stoppedAt);
    } else delete ready.dataset.stopped;
    show(my);
  };

  // ---------------------------------------------------------------- the faces found, the preview
  const list = h('div', { class: 'fb-faces' });
  const player = h('video', { class: 'fb-video', controls: true, playsinline: true, muted: true, preload: 'auto' }) as HTMLVideoElement;
  const overlay = h('canvas', { class: 'fb-overlay', 'aria-hidden': 'true' }) as HTMLCanvasElement;
  const stage = h('div', { class: 'fb-stage' }, player, overlay);
  const label = (fc: Face) => fc.label;
  const draw = () => {
    if (!W) return;
    const r = player.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (!r.width) return;
    // the picture inside the player (letterboxed when the box is another shape)
    const vw = player.videoWidth || W, vh = player.videoHeight || H, k = Math.min(r.width / vw, r.height / vh), pw = vw * k, ph = vh * k, ox = (r.width - pw) / 2, oy = (r.height - ph) / 2;
    overlay.width = Math.round(r.width * dpr); overlay.height = Math.round(r.height * dpr);
    overlay.style.width = `${r.width}px`; overlay.style.height = `${r.height}px`;
    const g = overlay.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
    const t = player.currentTime;
    g.font = '600 13px system-ui, sans-serif'; g.textBaseline = 'bottom';
    for (const fc of faces) {
      const b = boxAt(fc, t); if (!b) continue;
      const c = coverOf(b, pw, ph);
      g.beginPath(); g.ellipse(ox + c.cx, oy + c.cy, c.rx, c.ry, 0, 0, Math.PI * 2);
      if (fc.on) { g.fillStyle = 'rgba(20,20,28,0.62)'; g.fill(); g.setLineDash([]); g.strokeStyle = '#2ecc71'; } else { g.setLineDash([6, 5]); g.strokeStyle = '#f5f5f5'; }
      g.lineWidth = 2; g.stroke(); g.setLineDash([]);
      const text = `${label(fc).replace('Face ', '')}${fc.on ? '' : ' · not covered'}`;
      const tw = g.measureText(text).width;                // kept inside the picture: a face at its edge keeps its words
      const tx = Math.max(ox + 3, Math.min(ox + pw - tw - 3, ox + c.cx - c.rx * 0.7)), ty = Math.max(oy + 17, Math.min(oy + ph - 1, oy + c.cy - c.ry - 3));
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(tx - 3, ty - 16, tw + 6, 17);
      g.fillStyle = '#fff'; g.fillText(text, tx, ty);
    }
  };
  let raf = 0;
  const loop = () => { cancelAnimationFrame(raf); draw(); if (!player.paused && alive) raf = requestAnimationFrame(loop); };
  for (const ev of ['play', 'seeked', 'timeupdate', 'loadeddata']) player.addEventListener(ev, loop);
  new ResizeObserver(() => draw()).observe(player);
  // a tap on a face in the picture covers it or shows it
  overlay.addEventListener('click', (e) => {
    const r = player.getBoundingClientRect(), vw = player.videoWidth || W, vh = player.videoHeight || H, k = Math.min(r.width / vw, r.height / vh);
    const pw = vw * k, ph = vh * k, x = e.clientX - r.left - (r.width - pw) / 2, y = e.clientY - r.top - (r.height - ph) / 2;
    for (const fc of faces) {
      const b = boxAt(fc, player.currentTime); if (!b) continue;
      const c = coverOf(b, pw, ph);
      if (((x - c.cx) / c.rx) ** 2 + ((y - c.cy) / c.ry) ** 2 <= 1) { setOn(fc, !fc.on); return; }
    }
  });
  overlay.style.pointerEvents = 'auto';
  const setOn = (fc: Face, on: boolean) => {
    fc.on = on;
    const sw = list.querySelector(`[data-face="${fc.id}"] input`) as HTMLInputElement | null; if (sw) sw.checked = on;
    count(); draw(); outdated();
  };
  const summary = h('p', { class: 'small fb-count' });
  /** the faces that count: those found surely and any "maybe" switched on */
  const counted = () => faces.filter((f) => f.sure || f.on);
  const count = () => {
    const on = faces.filter((f) => f.on).length, n = faces.filter((f) => f.sure).length, all = counted().length;
    summary.textContent = `${n === 1 ? '1 face found' : `${n} faces found`}${all > n ? ` and ${all - n} switched on` : ''} · ${on === 0 ? 'none covered' : on === all ? (on === 1 ? 'it is covered' : 'all covered') : `${on} covered`}`;
    Object.assign(ready.dataset, { faces: String(faces.length), on: faces.filter((f) => f.on).map((f) => f.id).join(',') });
  };
  const faceCard = (fc: Face) => {
    const a = fc.keys[0].t, b = fc.keys[fc.keys.length - 1].t, end = video?.info.duration ?? b;
    const sw = h('input', { type: 'checkbox', class: 'switch-input', checked: fc.on }) as HTMLInputElement;
    sw.addEventListener('change', () => setOn(fc, sw.checked));
    const when = fc.keys.length === 1 ? `seen once, at ${clock(a)}` : `${clock(a, false)} – ${clock(Math.min(end, Math.ceil(b)), false)}`;
    return h('div', { class: 'fb-face', 'data-face': String(fc.id) },
      h('img', { src: fc.thumb, alt: `${label(fc)}, ${when}`, width: 72, height: 72, class: 'fb-thumb', loading: 'lazy' }),
      h('div', { class: 'fb-face-text' },
        h('div', null, h('strong', null, label(fc)), ' ', h('span', { class: 'small muted' }, when)),
        h('div', { class: 'fb-face-do' },
          h('label', { class: 'switch' }, sw, h('span', { class: 'switch-track' }), h('span', { class: 'switch-label' }, 'Cover')),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm fb-go', 'aria-label': `Show ${label(fc)} in the video`, onclick: () => { player.currentTime = Math.min(player.duration || 1e9, fc.keys[Math.floor(fc.keys.length / 2)].t); player.scrollIntoView?.({ block: 'nearest' }); } }, 'Show'))));
  };
  const allB = button('Cover all', () => { faces.forEach((f) => { if (f.sure) setOn(f, true); }); }, { small: true, icon: 'EyeOff', title: 'Every face found surely (the “maybe” ones keep their switch)' });
  const noneB = button('Cover none', () => { faces.forEach((f) => setOn(f, false)); }, { small: true, icon: 'Eye' });
  const modeSeg = segmented<Mode>(MODES, opts.mode, (v) => { opts.mode = v; outdated(); });
  const show = (my: number) => {
    if (my !== seq) return;
    if (src) URL.revokeObjectURL(src);
    src = URL.createObjectURL(file!); player.src = src;
    const sure = faces.filter((f) => f.sure), maybe = faces.filter((f) => !f.sure);
    clear(list).append(...sure.map(faceCard));
    clear(maybeList).append(...maybe.map(faceCard));
    maybeBox.hidden = !maybe.length;
    maybeHead.textContent = `Maybe not faces (${maybe.length}) — not covered unless you switch them on`;
    count();
    results.hidden = false;
    const noFace = !faces.length;
    noneP.hidden = !noFace; facesCard.hidden = noFace; goB.disabled = noFace;
    const ns = faces.filter((f) => f.sure).length;
    if (!ready.dataset.stopped) say(noFace ? '' : ns ? `${ns === 1 ? 'One face' : `${ns} faces`} found — covered. Switch off the ones to keep, or tap them in the video.` : 'Nothing was found surely — look at the “maybe” ones below.');
    ready.dataset.ready = String(my);
    (ready as any).__faces = faces;   // for the e2e suite: the tracks as found
  };
  const noneP = note('No face was found in this video — nothing to cover.', 'info');
  const maybeList = h('div', { class: 'fb-faces' }), maybeHead = h('summary', null, '');
  const maybeBox = h('details', { class: 'fb-maybe' }, maybeHead, h('p', { class: 'small muted' }, 'Found only now and then, or not surely: often a pattern that looks like a face (a dark visor, a printed shirt). Switch on any that is a face.'), maybeList);
  const facesCard = card('The faces found', h('div', { class: 'stack' }, h('div', { class: 'row fb-all' }, summary, allB, noneB), list, maybeBox));

  // ---------------------------------------------------------------- the video made
  const outVideo = h('video', { class: 'fb-video', controls: true, playsinline: true, preload: 'metadata' }) as HTMLVideoElement;
  const outInfo = h('p', { class: 'small fb-out-info', 'aria-live': 'polite' });
  const saveB = button(isMobile ? 'Save' : 'Download', () => { if (outBlob) (isMobile ? shareOrDownload(outBlob, outName()) : (downloadBlob(outBlob, outName()), undefined)); }, { icon: 'Download', variant: 'primary' });
  const outCard = card('The video with the faces covered', h('div', { class: 'stack' }, outVideo, outInfo, h('div', { class: 'row' }, saveB)));
  outCard.hidden = true;
  const outName = () => `${name.replace(/[\\/:*?"<>|]+/g, '-').replace(/^[-.\s]+|[-.\s]+$/g, '') || 'video'}-faces-covered.mp4`;
  /** a choice changed after a video was made: it no longer is what is chosen */
  const outdated = () => { if (!outCard.hidden) { outInfo.textContent = 'The choices changed — make the video again to have them.'; goB.setLabel?.('Make the video again'); } };
  const render = async () => {
    if (!video || !file || !faces.length) return;
    const my = seq, mb = await import('mediabunny');
    stopping = false;
    const on = faces.filter((f) => f.on), mode = opts.mode;
    goB.disabled = true; stopB.hidden = false;
    working(0, 'Making the video…');
    const t0 = performance.now();
    let input: any = null;
    try {
      input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
      const vt = await input.getPrimaryVideoTrack(), at = await input.getPrimaryAudioTrack();
      const [vs, as] = await Promise.all([vt.computePacketStats(300), at ? at.computePacketStats(300) : null]);
      if (!(await mb.canEncodeVideo('avc'))) throw new Error('This browser cannot write H.264 video — Chrome, Edge and Safari can.');
      const audio = !at ? { discard: true } : MP4_COPY_AUDIO.includes(at.codec || '') ? {} : { codec: 'aac', bitrate: Math.max(128000, Math.min(256000, as?.averageBitrate || 128000)) };
      if ((audio as any).codec === 'aac') await ensureAac();
      const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
      let cv: OffscreenCanvas | null = null, g: OffscreenCanvasRenderingContext2D | null = null;
      const duration = video.info.duration;
      let last = 0;
      const paint = (sample: any) => {
        const w = sample.displayWidth, hh = sample.displayHeight;
        if (!cv || cv.width !== w || cv.height !== hh) { cv = new OffscreenCanvas(w, hh); g = cv.getContext('2d', { willReadFrequently: true })!; }
        sample.draw(g!, 0, 0, w, hh);
        const t = sample.timestamp;
        for (const fc of on) {
          const b = boxAt(fc, t); if (!b) continue;
          const c = coverOf(b, w, hh), soft = 0.2 * Math.min(c.rx, c.ry) + 2;
          const x0 = Math.max(0, Math.floor(c.cx - c.rx - soft)), y0 = Math.max(0, Math.floor(c.cy - c.ry - soft));
          const x1 = Math.min(w, Math.ceil(c.cx + c.rx + soft) + 1), y1 = Math.min(hh, Math.ceil(c.cy + c.ry + soft) + 1);
          if (x1 <= x0 || y1 <= y0) continue;
          const part = g!.getImageData(x0, y0, x1 - x0, y1 - y0);
          const r = Math.min(c.rx, c.ry);
          const done = ip.faceCover({ data: part.data, width: part.width, height: part.height }, c.cx - x0, c.cy - y0, c.rx, c.ry,
            mode === 'blur' ? 0 : mode === 'pixel' ? 1 : 2, mode === 'blur' ? Math.max(3, r * 0.3) : Math.max(6, r / 3.5), [16, 16, 20, 255], fc.id * 2654435761);
          part.data.set(done.data);
          g!.putImageData(part, x0, y0);
        }
        if (my === seq && performance.now() - last > 150) { last = performance.now(); working(Math.min(1, t / duration), `Making the video: ${clock(t)} of ${clock(duration)}`); }
        return cv!;
      };
      const c = await mb.Conversion.init({
        input, output,
        video: { codec: 'avc', bitrate: vs.averageBitrate > 0 ? Math.max(600_000, Math.round(vs.averageBitrate * 1.15)) : mb.QUALITY_HIGH, forceTranscode: true, allowTransformationMetadata: false, process: paint },
        audio,
      } as any);
      // a new video, Stop or leaving the tab while it was being set up: not made
      if (!alive || my !== seq || stopping) { await c.cancel?.().catch?.(() => {}); throw new Error('canceled'); }
      conv = c;
      if (!conv.isValid) throw new Error(`This video cannot be written again here: ${(conv.discardedTracks || []).map((d: any) => `${d.track.type} — ${d.reason}`).join(', ') || 'unsupported'}`);
      await conv.execute();
      conv = null;
      if (!alive || my !== seq) return;
      outBlob = new Blob([output.target.buffer!], { type: 'video/mp4' });
      if (outUrl) URL.revokeObjectURL(outUrl);
      outUrl = URL.createObjectURL(outBlob); outVideo.src = outUrl;
      const secs = (performance.now() - t0) / 1000;
      const all = counted().length;
      outInfo.textContent = `${fmtBytes(outBlob.size)} · ${on.length === all ? (on.length === 1 ? 'the face' : `all ${on.length} faces`) : `${on.length} of ${all} faces`} ${mode === 'blur' ? 'blurred' : mode === 'pixel' ? 'pixelated' : 'blacked out'} · made in ${secs < 60 ? `${secs.toFixed(1)} s` : clock(secs, false)}`;
      outCard.hidden = false; goB.setLabel?.('Make the video again');
      ready.dataset.made = String((+(ready.dataset.made || 0)) + 1);
      say('');
    } catch (e: any) {
      conv = null;
      if (!alive || my !== seq) return;
      if (stopping || /cancel/i.test(e?.message || '') || e?.name === 'ConversionCanceledError') say('Stopped — no video was made.');
      else say(`The video could not be made: ${errMsg(e)}`);
    } finally {
      input?.dispose?.();
      if (alive && my === seq) { idle(); goB.disabled = !faces.length; }
    }
  };
  const goB = button('Cover the faces and make the video', () => render(), { icon: 'ScanFace', variant: 'primary' });

  // ---------------------------------------------------------------- the page
  const picker = filePicker({ accept: 'video/*,.mp4,.mov,.m4v,.webm,.mkv', label: 'Choose a video', hint: 'a video to share without the faces in it — or drop one here · MP4, MOV, WebM, MKV', onFiles: (fs) => scan(fs[0]) });
  const ready = h('div', { class: 'stack fb-ready' });
  const results = h('div', { class: 'stack', hidden: true },
    card('The video', h('div', { class: 'stack' }, stage, h('p', { class: 'small muted' }, 'The faces to be covered are shaded; a dashed ring is a face that stays as it is. Tap a face to switch it.'), h('div', { class: 'fb-mode' }, h('span', { class: 'small' }, 'Cover with'), modeSeg))),
    noneP, facesCard, actions(goB), outCard);
  progCard = card(null, h('div', { class: 'stack' }, h('div', { class: 'row fb-progress' }, bar, stopB), status));
  const work = h('div', { class: 'stack fb-work', hidden: true }, progCard, results);
  ready.append(work);
  root.append(card(null, h('div', { class: 'stack' }, picker,
    note('Every face is found and followed through the video, then covered in every frame — choose the ones to keep. The video is read and made on this device and never sent anywhere.'))), ready);

  const reset = () => {
    conv?.cancel?.(); conv = null;                         // a video being made of the one before is not wanted any more
    for (const u of urls) URL.revokeObjectURL(u); urls.clear();
    if (src) { URL.revokeObjectURL(src); src = ''; player.removeAttribute('src'); player.load(); }
    if (outUrl) { URL.revokeObjectURL(outUrl); outUrl = ''; outVideo.removeAttribute('src'); outVideo.load(); }
    outBlob = null; outCard.hidden = true; goB.setLabel?.('Cover the faces and make the video');
    video?.input.dispose(); video = null;
    faces = []; clear(list); results.hidden = true;
    delete ready.dataset.ready; delete ready.dataset.stopped;
  };
  const leave = () => {
    if (!alive) return;
    alive = false; seq++; stopping = true; conv?.cancel?.(); cancelAnimationFrame(raf);
    reset();
  };
  onLeave('faceblur', leave);
  return leave;
};
/** how much of the smaller of two boxes lies inside the other */
function inside(a: Box, b: Box): number {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  return (Math.max(0, x1 - x0) * Math.max(0, y1 - y0)) / (Math.min(a.w * a.h, b.w * b.h) || 1);
}
