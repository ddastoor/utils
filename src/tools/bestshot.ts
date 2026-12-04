// Best Shot from a Video (potentials #99; owner, 21 Nov 2026): a short video of kids, pets or a moment → the sharpest frames where every
// face has its eyes open (and smiles, if asked) → full-size photos. mediabunny + WebCodecs read the frames (src/lib/vframes.ts), imgproc.wasm
// says how sharp each is (p_sharpness), MediaPipe's Face Landmarker its faces' eyes and smiles (blendshapes), MozJPEG writes the photos.
// The video never leaves the device; nothing is stored.
import { h, card, button, note, clear, actions, toast, errMsg, baseName, downloadBlob, canShareFiles, fmtBytes, filePicker, progress, toggle, select, type Mount } from '../ui';
import { imgprocDirect, type Img } from '../wasm/imgproc';
import { encodeImg } from '../lib/imgio';
import { isMobile } from '../platform';
import { onLeave } from '../lifecycle';
import { openVideo, fitSize, sampleTimes, framesOf, frameAt, clock, type OpenVideo } from '../lib/vframes';
import * as B from '../lib/bestshot';
import './bestshot.css';

/** frames are looked at this big (their faces found, their sharpness measured), and their sharpness first at this size */
const SCAN = 960, QUICK = 480, THUMB = 480;
/** at most this long a video (longer: in steps — its windows grow) */
const MAX_SECONDS = 15 * 60;
const SHARE_MAX = 10;
// kept while the page is open
const opts = { smiles: false, n: 6 };

interface Shot extends B.Moment { thumb: string; tw: number; th: number }

export const mount: Mount = (root) => {
  let alive = true, seq = 0, stopping = false;
  let video: OpenVideo | null = null, name = 'video';
  let shots: Shot[] = [], scored: (B.Scored & { thumb: string; tw: number; th: number })[] = [], usual = 0;
  const urls = new Set<string>();
  const status = h('p', { class: 'small bs-status', role: 'status', 'aria-live': 'polite' });
  const say = (t: string) => { status.textContent = t; };
  const bar = progress();
  const stopB = button('Stop', () => { stopping = true; }, { icon: 'Square', small: true });
  stopB.hidden = true;

  // ---------------------------------------------------------------- choices
  const smileT = toggle('Smiles too — only moments where every face smiles come first', opts.smiles, (v) => { opts.smiles = v; rank(); });
  const countS = select(['3', '4', '6', '8', '10', '12'].map((v) => [v, `${v} photos`] as [string, string]), String(opts.n), (v) => { opts.n = +v; rank(); }, 'How many photos');

  // ---------------------------------------------------------------- the faces of a frame
  let tiles = true, tileChecks = 0;
  /** the faces of a frame (the Face Landmarker on the whole frame — and, until it is clear they find nothing more, on four overlapping
   *  quarters too: the landmarker's own face finder misses faces under about a tenth of the frame) */
  const facesOf = async (img: ImageData, ip: Awaited<ReturnType<typeof imgprocDirect>>): Promise<B.Face[]> => {
    const { faceExpressions } = await import('../lib/mediapipe');
    const lm = await faceExpressions();
    const found: B.Face[] = [];
    const add = (res: any, ox: number, oy: number, sw: number, sh: number) => {
      let added = 0;
      res.faceLandmarks.forEach((L: Array<{ x: number; y: number }>, i: number) => {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const p of L) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
        const box = { x: ox + x0 * sw, y: oy + y0 * sh, w: (x1 - x0) * sw, h: (y1 - y0) * sh };
        if (box.w < 8 || box.h < 8) return;
        // a face cut by a quarter's inner edge is the whole frame's (or the next quarter's) to find
        const m = 2, inner = (ox > 0 && box.x - ox < m) || (oy > 0 && box.y - oy < m) || (ox + sw < img.width && ox + sw - (box.x + box.w) < m) || (oy + sh < img.height && oy + sh - (box.y + box.h) < m);
        if (inner) return;
        if (found.some((f) => overlap(f.box, box) > 0.5)) return;
        const cat = (n: string) => res.faceBlendshapes[i]?.categories.find((c: any) => c.categoryName === n)?.score ?? 0;
        const sharp = faceSharpness(img, box, ip);
        found.push({ box, blink: Math.max(cat('eyeBlinkLeft'), cat('eyeBlinkRight')), smile: (cat('mouthSmileLeft') + cat('mouthSmileRight')) / 2, sharp });
        added++;
      });
      return added;
    };
    add(lm.detect(img), 0, 0, img.width, img.height);
    if (tiles) {
      const tw = Math.round(img.width * 0.6), th = Math.round(img.height * 0.6);
      let more = 0;
      for (const [tx, ty] of [[0, 0], [img.width - tw, 0], [0, img.height - th], [img.width - tw, img.height - th]]) {
        more += add(lm.detect(crop(img, tx, ty, tw, th)), tx, ty, tw, th);
      }
      if (++tileChecks >= 3 && !more) tiles = false; // three frames whose quarters found nothing the whole frame had not: the whole frame alone
      if (more) tileChecks = -1e9;                      // quarters find faces here: always look at them
    }
    return found;
  };

  // ---------------------------------------------------------------- reading the video
  const scan = async (f: File) => {
    const my = ++seq;
    stopping = false;
    release();
    shots = []; scored = []; usual = 0; tiles = true; tileChecks = 0;
    clear(best); clear(every); results.hidden = true;
    name = baseName(f.name) || 'video';
    work.hidden = false; bar.set(null, 'Opening the video…'); say('');
    let v: OpenVideo;
    try { v = await openVideo(f); } catch (e) { if (my === seq) { bar.done(); say(errMsg(e)); } return; }
    if (!alive || my !== seq) { v.input.dispose(); return; }
    video?.input.dispose(); video = v;
    const { duration, width, height, fps } = v.info;
    if (!(duration > 0)) { bar.done(); say('This video has no frames to read.'); return; }
    if (duration > MAX_SECONDS) say(`A long video (${clock(duration, false)}): read in steps — a moment every ${B.windowOf(Math.min(duration, MAX_SECONDS)).toFixed(1)} s.`);
    const ip = await imgprocDirect();
    const full = fitSize(width, height, SCAN), quick = fitSize(width, height, QUICK), thumb = fitSize(width, height, THUMB);
    const win = B.windowOf(Math.min(duration, MAX_SECONDS)), times = sampleTimes(Math.min(duration, MAX_SECONDS), fps, win);
    const keep = new OffscreenCanvas(full.w, full.h), kg = keep.getContext('2d', { willReadFrequently: true })!;
    const q = new OffscreenCanvas(quick.w, quick.h), qg = q.getContext('2d', { willReadFrequently: true })!;
    const tc = new OffscreenCanvas(thumb.w, thumb.h), tg = tc.getContext('2d')!;
    let cur = -1, bestSharp = -1, bestT = 0, n = 0;
    stopB.hidden = false;
    const finish = async () => {
      if (bestSharp < 0) return;
      const img = kg.getImageData(0, 0, full.w, full.h);
      const faces = await facesOf(img, ip);
      tg.drawImage(keep, 0, 0, thumb.w, thumb.h);
      const blob = await tc.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
      if (!alive || my !== seq) return;
      const url = URL.createObjectURL(blob); urls.add(url);
      // face boxes in the thumbnail's pixels
      const k = thumb.w / full.w;
      shots.push({ t: bestT, sharp: bestSharp, faces: faces.map((x) => ({ ...x, box: { x: x.box.x * k, y: x.box.y * k, w: x.box.w * k, h: x.box.h * k } })), thumb: url, tw: thumb.w, th: thumb.h });
      bestSharp = -1;
    };
    try {
      for await (const fr of framesOf(v, full.w, full.h, times)) {
        if (!alive || my !== seq) return;
        if (stopping) break;
        if (fr.timestamp >= MAX_SECONDS) break;
        const w = Math.floor(fr.timestamp / win);
        if (w !== cur) { await finish(); cur = w; if (!alive || my !== seq) return; }
        qg.drawImage(fr.canvas, 0, 0, quick.w, quick.h);
        const d = qg.getImageData(0, 0, quick.w, quick.h);
        const s = ip.sharpness({ data: d.data, width: quick.w, height: quick.h } as Img);
        if (s > bestSharp) { bestSharp = s; bestT = fr.timestamp; kg.drawImage(fr.canvas, 0, 0); }
        if (++n % 8 === 0) {
          const faces = shots.length ? Math.max(...shots.slice(-8).map((x) => x.faces.length)) : 0;
          bar.set(Math.min(1, fr.timestamp / Math.min(duration, MAX_SECONDS)), `Reading the video: ${clock(fr.timestamp)} of ${clock(duration)}${faces ? ` · ${faces === 1 ? 'a face' : `${faces} faces`} in view` : ''}`);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      await finish();
    } catch (e) {
      if (!alive || my !== seq) return;
      bar.done(); stopB.hidden = true; say(`The video could not be read to its end: ${errMsg(e)}`);
      if (!shots.length) return;
    }
    if (!alive || my !== seq) return;
    bar.done(); stopB.hidden = true;
    if (!shots.length) { say('No frame of this video could be read.'); return; }
    usual = B.usualFaces(shots);
    results.hidden = false;
    rank();
    const read = stopping ? `Stopped at ${clock(shots[shots.length - 1].t)}: the moments read so far. ` : '';
    say(`${read}${shots.length} moments looked at · ${usual ? `${usual === 1 ? 'a face' : `${usual} faces`} in view` : 'no face found: the sharpest moments'}.`);
    Object.assign(work.dataset, { ready: String(my), usual: String(usual), moments: String(shots.length) });
  };

  // ---------------------------------------------------------------- the best moments
  const best = h('div', { class: 'bs-grid' });
  const every = h('div', { class: 'bs-every stack' });
  const chart = h('canvas', { class: 'bs-chart', 'aria-hidden': 'true' }) as HTMLCanvasElement;
  const range = h('input', { type: 'range', class: 'range', min: 0, max: 0, step: 1, 'aria-label': 'Every moment of the video' }) as HTMLInputElement;
  let picks: typeof scored = [];
  const rank = () => {
    if (!shots.length) return;
    smileT.hidden = !usual;
    scored = B.score(shots, { smiles: opts.smiles }).map((m, i) => ({ ...m, thumb: shots[i].thumb, tw: shots[i].tw, th: shots[i].th }));
    const dur = shots[shots.length - 1].t;
    picks = B.pick(scored, opts.n, B.gapOf(dur, opts.n)) as typeof scored;
    clear(best).append(...picks.map((m, i) => shotCard(m, i + 1)));
    Object.assign(work.dataset, { picks: picks.map((m) => m.t.toFixed(3)).join(','), shut: picks.map((m) => m.shut).join(',') });
    drawEvery();
  };
  const preview = (m: (typeof scored)[number], cls = 'bs-pic') => {
    const c = h('canvas', { class: cls, role: 'img', 'aria-label': `The moment at ${clock(m.t)}: ${B.words(m, usual).join(', ')}` }) as HTMLCanvasElement;
    c.width = m.tw; c.height = m.th;
    const img = new Image();
    img.onload = () => {
      const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
      g.lineWidth = Math.max(2, m.tw / 240);
      for (const f of m.faces) { g.strokeStyle = f.blink >= B.BLINK ? '#ff4d4f' : '#2ecc71'; g.strokeRect(f.box.x, f.box.y, f.box.w, f.box.h); }
    };
    img.src = m.thumb;
    return c;
  };
  const shotCard = (m: (typeof scored)[number], i: number) => h('article', { class: 'bs-card', 'data-t': m.t.toFixed(3) },
    h('div', { class: 'bs-pic-wrap' }, preview(m), h('span', { class: 'bs-rank' }, String(i))),
    h('p', { class: 'bs-when' }, h('strong', null, clock(m.t)), ' ', h('span', { class: 'small muted' }, B.words(m, usual).join(' · '))),
    h('div', { class: 'row bs-btns' }, button(isMobile ? 'Save' : 'Save photo', () => save([m]), { icon: 'Download', small: true, title: `Save the moment at ${clock(m.t)} as a photo at the video's full size` })));
  const shown = h('div', { class: 'bs-shown' });
  const drawEvery = () => {
    const W = Math.max(320, Math.min(1200, scored.length * 6)), H = 72, c = chart;
    c.width = W; c.height = H;
    const g = c.getContext('2d')!, max = Math.max(...scored.map((m) => m.score)) || 1, bw = W / scored.length;
    g.clearRect(0, 0, W, H);
    const css = getComputedStyle(root), acc = css.getPropertyValue('--accent').trim() || '#4f46e5', muted = css.getPropertyValue('--faint').trim() || '#aab';
    scored.forEach((m, i) => {
      const bh = Math.max(2, (m.score / max) * (H - 4));
      g.fillStyle = picks.includes(m) ? acc : m.shut ? '#e0787a' : muted;
      g.fillRect(i * bw + 0.5, H - bh, Math.max(1, bw - 1), bh);
    });
    range.max = String(scored.length - 1);
    if (+range.value > scored.length - 1 || !every.childElementCount) range.value = String(scored.indexOf(picks[0] ?? scored[0]));
    if (!every.childElementCount) every.append(chart, range, shown);
    showMoment();
  };
  const showMoment = () => {
    const m = scored[+range.value]; if (!m) return;
    range.setAttribute('aria-valuetext', `${clock(m.t)} — ${B.words(m, usual).join(', ')}`);
    clear(shown).append(preview(m, 'bs-pic bs-big'),
      h('p', { class: 'bs-when' }, h('strong', null, clock(m.t)), ' ', h('span', { class: 'small muted' }, B.words(m, usual).join(' · '))),
      h('div', { class: 'row' }, button('Save this moment', () => save([m]), { icon: 'Download', small: true })));
  };
  range.addEventListener('input', showMoment);

  // ---------------------------------------------------------------- saving: the frame at the video's full size
  const shareRow = h('div', { class: 'row bs-share' });
  const photoOf = async (m: B.Moment) => {
    const img = await frameAt(video!, m.t);
    const blob = await encodeImg(img as Img, 'jpeg', 92);
    return new File([blob], B.photoName(name, m.t), { type: 'image/jpeg' });
  };
  const share = async (files: File[]) => {
    const batches: File[][] = [];
    for (let i = 0; i < files.length; i += SHARE_MAX) batches.push(files.slice(i, i + SHARE_MAX));
    const left = new Set(batches.map((_, i) => i));
    const label = (i: number) => (batches.length === 1 ? (files.length === 1 ? 'Share the photo' : `Share the ${files.length} photos`) : `Share photos ${i * SHARE_MAX + 1}–${Math.min(files.length, (i + 1) * SHARE_MAX)}`);
    const draw = () => clear(shareRow).append(...[...left].map((i) => button(label(i), async () => {
      try { await navigator.share({ files: batches[i] }); left.delete(i); draw(); say(left.size ? 'Shared — tap for the next ones.' : 'Shared.'); } catch (e: any) { if (e?.name !== 'AbortError') throw e; }
    }, { icon: 'Share2', variant: 'primary' })));
    try { await navigator.share({ files: batches[0] }); left.delete(0); } catch (e: any) { if (e?.name === 'AbortError') { clear(shareRow); return; } }
    draw();
    say(left.size === batches.length ? `${files.length === 1 ? 'The photo is' : `${files.length} photos are`} ready — tap “${label(0)}”.` : left.size ? 'Shared — tap for the next ones.' : 'Shared.');
  };
  const save = async (list: B.Moment[]) => {
    if (!video) return;
    const my = seq;
    clear(shareRow);
    try {
      const files: File[] = [];
      for (const m of list) { say(`Making the photo at ${clock(m.t)}…`); files.push(await photoOf(m)); if (!alive || my !== seq) return; }
      if (isMobile && canShareFiles(files.slice(0, SHARE_MAX))) return await share(files);
      if (files.length === 1) { downloadBlob(files[0], files[0].name); say(`Saved ${files[0].name} (${fmtBytes(files[0].size)}).`); return; }
      const { zipSync } = await import('fflate');
      const z: Record<string, [Uint8Array, { level: 0 }]> = {};
      for (const f of files) z[f.name] = [new Uint8Array(await f.arrayBuffer()), { level: 0 }];
      const zip = new Blob([zipSync(z) as BlobPart], { type: 'application/zip' }), zname = `${B.safeBase(name)}-best-shots.zip`;
      downloadBlob(zip, zname);
      say(`Saved ${zname}: ${files.length} photos (${fmtBytes(zip.size)}).`);
    } catch (e) { if (alive && my === seq) { say(''); toast(errMsg(e), 'err'); } }
  };
  const saveAllB = button(isMobile ? 'Save all' : 'Save all (.zip)', () => save(picks), { icon: 'Download', variant: 'primary', title: 'The photos chosen, at the video\'s full size' });

  // ---------------------------------------------------------------- the page
  const picker = filePicker({ accept: 'video/*,.mp4,.mov,.m4v,.webm,.mkv', label: 'Choose a video', hint: 'a short video of kids, pets or a moment — or drop one here · MP4, MOV, WebM, MKV', onFiles: (fs) => scan(fs[0]) });
  const results = h('div', { class: 'stack', hidden: true },
    card('The best moments', h('div', { class: 'stack' }, best)),
    card('Every moment', h('div', { class: 'stack' }, h('p', { class: 'small muted' }, 'Each bar is a moment — the higher, the better a photo it makes; the coloured ones are those above. Move the slider to look through them and save any.'), every)),
    actions(saveAllB, shareRow));
  const work = h('div', { class: 'stack', hidden: true }, card(null, h('div', { class: 'stack' }, h('div', { class: 'row bs-progress' }, bar, stopB), status)), results);
  root.append(card(null, h('div', { class: 'stack' }, picker, h('div', { class: 'row bs-opts' }, smileT, countS),
    note('The sharpest moments where every face has its eyes open, saved as photos at the video’s full size. The video is read on this device and never sent anywhere.'))), work);
  smileT.hidden = false;

  const release = () => { for (const u of urls) URL.revokeObjectURL(u); urls.clear(); };
  const leave = () => {
    if (!alive) return;
    alive = false; seq++;
    release(); video?.input.dispose(); video = null;
  };
  onLeave('bestshot', leave);
  return leave;
};

/** how much of the smaller box the other covers (a face found twice — whole and in a quarter — is one face) */
function overlap(a: B.Box, b: B.Box) {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  return (Math.max(0, x1 - x0) * Math.max(0, y1 - y0)) / (Math.min(a.w * a.h, b.w * b.h) || 1);
}
/** how sharp a face is, measured at one scale — its box made FACE_PX on its long side (OpenCV's area resize): a face near the camera and
 *  one far from it compare (the variance of the Laplacian grows as a picture is made smaller) */
const FACE_PX = 160;
function faceSharpness(img: ImageData, b: B.Box, ip: Awaited<ReturnType<typeof imgprocDirect>>): number {
  const x = Math.max(0, Math.floor(b.x)), y = Math.max(0, Math.floor(b.y));
  const w = Math.min(img.width - x, Math.ceil(b.w)), h = Math.min(img.height - y, Math.ceil(b.h));
  if (w < 8 || h < 8) return 0;
  const k = FACE_PX / Math.max(w, h), part = crop(img, x, y, w, h);
  return ip.sharpness(ip.resizeArea({ data: part.data, width: w, height: h } as Img, Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))));
}
/** a part of a frame (rows copied) */
function crop(img: ImageData, x: number, y: number, w: number, h: number): ImageData {
  const out = new ImageData(w, h);
  for (let r = 0; r < h; r++) { const s = ((y + r) * img.width + x) * 4; out.data.set(img.data.subarray(s, s + w * 4), r * w * 4); }
  return out;
}
