// Subtitle Sync (potentials #64; the owner's pick of 28 Nov 2026 — group 4): "shift or stretch an .srt to match a video, or line it up with
// the speech automatically (ffsubsync's method, MIT)". The subtitles are read and written back by subsync.wasm — every byte but the times
// kept: SRT, WebVTT, ASS / SSA, SBV, MicroDVD, in their own encoding. Lined up three ways: by the video's speech (its sound read a piece at a
// time in a worker by mediabunny and the browser's decoders, heard by Earshot, ffsubsync's alignment ported — the shift, a frame-rate
// stretch and, asked, the cuts), by other subtitles that are in time (any language), or by hand (a shift, two lines' right times, a frame
// rate). A timeline, the lines before and after, the video with the new subtitles, and the file in its own format. Nothing leaves the device.
import { h, card, button, note, clear, actions, errMsg, baseName, extOf, saveButtons, filePicker, progress, toggle, select, segmented, field, input, readBytes, type Mount } from '../ui';
import { trackWorker, onLeave } from '../lifecycle';
import { subsync, type SubInfo, type AlignResult, type AlignOptions } from '../wasm/subsync';
import * as T from '../lib/subtitles';
import './subsync.css';

type Mode = 'speech' | 'subs' | 'hand';
type Hand = 'shift' | 'points' | 'fps';
interface Subs { file: File; bytes: Uint8Array; info: SubInfo; cues: T.Cue[] }
interface Heard { id: number; signal: Float32Array; duration: number; stopped: boolean }

/** kept while the page is open */
const opts = { mode: 'speech' as Mode, hand: 'shift' as Hand, fixFps: true, cuts: false, max: '60', show: 'new' as 'new' | 'old', fpsFrom: '25', fpsTo: '23.976' };
const FORMAT: Record<string, string> = { srt: 'SubRip', vtt: 'WebVTT', ass: 'ASS / SSA', sbv: 'SBV (YouTube)', sub: 'MicroDVD' };
const SUB_ACCEPT = '.srt,.vtt,.ass,.ssa,.sbv,.sub,.txt,text/plain,text/vtt';
const MEDIA_ACCEPT = 'video/*,audio/*,.mkv,.mka,.mp4,.m4v,.m4a,.mov,.webm,.mp3,.aac,.ogg,.oga,.opus,.flac,.wav';
/** a browser that cannot decode a sound in pieces: the page decodes it whole — up to this size */
const WHOLE_MAX = 400e6;
const pct = (x: number) => `${Math.round(x * 100)} %`;
/** a shift as a move: "moved 4.25 s earlier", or "not moved" */
const moveWords = (o: number) => { const w = T.shiftWords(o); return w === 'not moved' ? w : `moved ${w}`; };
/** ?decode=whole (diagnostic): the sound decoded whole by the page, as where the browser cannot decode it in pieces (Safari, Firefox) */
const forceWhole = () => /[?&]decode=whole\b/.test(location.hash);
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/** WebVTT for the preview's track: each shown line at its time (times before 0:00 held at 0:00) */
function vttOf(cues: T.Cue[], times: Array<[number, number]>): string {
  const ts = (t: number) => {
    const ms = Math.max(0, Math.round(t * 1000)), hh = Math.floor(ms / 3600000), mm = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
  };
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/-->/g, '--&gt;');
  let out = 'WEBVTT\n\n';
  cues.forEach((c, i) => {
    if (!c.shown || !c.text) return;
    const a = Math.max(0, times[i][0]), b = Math.max(0, times[i][1]);
    if (b <= a) return;
    out += `${ts(a)} --> ${ts(b)}\n${esc(c.text)}\n\n`;
  });
  return out;
}

export const mount: Mount = (root) => {
  let alive = true;
  let subs: Subs | null = null, refSubs: Subs | null = null, media: File | null = null, heard: Heard | null = null;
  let speechRes: AlignResult | null = null, subsRes: AlignResult | null = null, extra = 0;
  let subSeq = 0, refSeq = 0, mediaSeq = 0, alignSeq = 0, listening = 0;
  /** counts in data attributes (subtitles read, sound heard, alignments done): what the e2e suite waits on */
  const bump = (el: HTMLElement, k: string) => { el.dataset[k] = String(+(el.dataset[k] || 0) + 1); };
  const halted = new Set<number>();
  const urls = new Set<string>();
  const url = (b: Blob) => { const u = URL.createObjectURL(b); urls.add(u); return u; };
  const drop = (u: string) => { if (u) { URL.revokeObjectURL(u); urls.delete(u); } };

  // ---------------------------------------------------------------- the worker
  let worker: Worker | null = null, nextId = 1;
  const pend = new Map<number, { ok: (v: any) => void; no: (e: Error) => void; progress?: (d: any) => void }>();
  const w = () => {
    if (worker) return worker;
    worker = trackWorker(new Worker(new URL('../workers/subsync.worker.ts', import.meta.url), { type: 'module' }), 'subsync-worker', () => {
      for (const p of pend.values()) p.no(new Error('Stopped'));
      pend.clear(); worker = null; heard = null;
    });
    worker.onmessage = (ev) => {
      const d = ev.data, p = pend.get(d.id);
      if (!p) return;
      if (d.op === 'progress') { p.progress?.(d); return; }
      pend.delete(d.id);
      if (d.error) p.no(Object.assign(new Error(d.error), { cannotDecode: !!d.cannotDecode })); else p.ok(d.result);
    };
    worker.onerror = (e) => { e.preventDefault(); for (const p of pend.values()) p.no(new Error('The sound could not be read here.')); pend.clear(); };
    return worker;
  };
  const call = <R>(msg: any, transfer: Transferable[] = [], progress?: (d: any) => void, id = nextId++): Promise<R> =>
    new Promise((ok, no) => { pend.set(id, { ok, no, progress }); w().postMessage({ ...msg, id }, transfer); });

  // ---------------------------------------------------------------- the subtitles
  const subInfo = h('div', { class: 'ss-info', role: 'status', 'aria-live': 'polite' });
  const fpsS = select(T.FPS.map((f) => [String(f), `${f} frames a second`] as [string, string]), '23.976', () => { if (subs) loadSubs(subs.file); }, 'The subtitles’ frame rate');
  const fpsF = field('MicroDVD counts in frames: at what rate were these made?', fpsS);
  fpsF.hidden = true;
  const describe = (s: Subs) => {
    const speech = s.cues.filter((c) => c.speech).length, shown = s.cues.filter((c) => c.shown);
    const a = Math.min(...shown.map((c) => c.start)), b = Math.max(...shown.map((c) => c.end));
    const enc = s.info.utf16 ? `UTF-16 ${s.info.utf16.toUpperCase()}` : s.info.fileLabel.toUpperCase().replace('WINDOWS', 'Windows');
    const span = shown.length ? ` · ${T.clock(a)} – ${T.clock(b)}` : '';
    return `${FORMAT[s.info.format] || s.info.format} · ${enc}${s.info.format === 'sub' ? ` · ${s.info.fps} frames a second` : ''} · ${plural(shown.length, 'line')} (${speech} of dialogue)${span}`;
  };
  const parse = async (f: File, fps = 0): Promise<Subs> => {
    const bytes = await readBytes(f);
    const ss = await subsync();
    const info = ss.parse(bytes, fps);
    return { file: f, bytes, info, cues: T.cuesOf(info) };
  };
  const loadSubs = async (f: File) => {
    const my = ++subSeq;
    clear(subInfo).append(h('p', { class: 'small' }, `Reading ${f.name}…`));
    let s: Subs;
    try { s = await parse(f, fpsF.hidden ? 0 : +fpsS.value); } catch (e) {
      if (my !== subSeq || !alive) return;
      subs = null; clear(subInfo).append(note(`${f.name}: ${errMsg(e)}`, 'err')); fpsF.hidden = true; bump(subInfo, 'read'); refresh(); return;
    }
    if (my !== subSeq || !alive) return;
    const mdvd = s.info.format === 'sub' && !s.info.fpsDeclared;
    if (mdvd && fpsF.hidden) { fpsF.hidden = false; fpsS.value = String(s.info.fps); }
    if (!mdvd) fpsF.hidden = true;
    subs = s; extra = 0; speechRes = null; subsRes = null;
    shiftIn.value = '0'; shiftWords.textContent = 'not moved';
    const dia = s.cues.map((c, i) => [c, i] as const).filter(([c]) => c.speech);
    if (dia.length) {
      p1.line.value = String(dia[0][1] + 1); p1.at.value = T.clock(dia[0][0].start);
      p2.line.value = String(dia[dia.length - 1][1] + 1); p2.at.value = T.clock(dia[dia.length - 1][0].start);
    }
    p1.line.max = p2.line.max = String(s.cues.length);
    clear(subInfo).append(
      h('p', { class: 'ss-file' }, h('strong', null, f.name), ' — ', describe(s)),
      ...s.info.warnings.filter((x) => !mdvd || !/MicroDVD/.test(x)).slice(0, 5).map((x) => note(x[0].toUpperCase() + x.slice(1) + '.', 'warn')),
      s.cues.some((c) => c.speech) ? '' : note('Every line of these subtitles is a sound or music ([Door slams], ♪) — there is no dialogue to line up with speech; move them by hand.', 'warn'));
    bump(subInfo, 'read');
    autoAlign();
    refresh();
  };
  const subPick = filePicker({ accept: SUB_ACCEPT, label: 'Choose the subtitles', hint: '.srt, .vtt, .ass, .ssa, .sbv or .sub — or drop the file here', onFiles: (fs) => loadSubs(fs[0]) });

  // ---------------------------------------------------------------- the video's speech
  const mediaInfo = h('p', { class: 'small ss-status', role: 'status', 'aria-live': 'polite' });
  const bar = progress();
  const stopB = button('Stop', () => { if (listening) { halted.add(listening); w().postMessage({ op: 'stop', id: listening }); } }, { icon: 'Square', small: true });
  stopB.hidden = true;
  const listen = async (f: File) => {
    const my = ++mediaSeq;
    if (heard) { worker?.postMessage({ op: 'forget', id: heard.id }); heard = null; }
    if (listening) worker?.postMessage({ op: 'stop', id: listening });
    media = f; speechRes = null; extra = opts.mode === 'speech' ? 0 : extra;
    setPlayer(f);
    const id = nextId++;
    listening = id; stopB.hidden = false;
    bar.set(null, 'Opening the sound…'); mediaInfo.textContent = '';
    const onProg = (d: any) => {
      if (my !== mediaSeq) return;
      const dur = d.duration || 0;
      bar.set(dur ? Math.min(1, d.heard / dur) : null, `Listening for speech: ${T.clock(d.heard, false)}${dur ? ` of ${T.clock(dur, false)}` : ''}`);
    };
    try {
      let r: { signal: Float32Array; heard: number; duration: number; stopped: boolean; codec: string };
      try {
        if (forceWhole()) throw Object.assign(new Error('(?decode=whole)'), { cannotDecode: true });
        r = await call({ op: 'listen', file: f }, [], onProg, id);
      } catch (e: any) {
        if (!e?.cannotDecode) throw e;
        r = await whole(f, id, onProg, my, e.message);
      }
      if (my !== mediaSeq || !alive) return;
      heard = { id, signal: r.signal, duration: r.duration, stopped: r.stopped };
      const speech = r.signal.reduce((n, v) => n + (v >= 0.5 ? 1 : 0), 0) / T.RATE;
      mediaInfo.textContent = `${f.name} — ${r.stopped ? `stopped at ${T.clock(r.heard, false)}: ` : ''}${T.clock(r.heard, false)} of sound heard, speech in ${T.clock(speech, false)} of it.`;
      if (speech < 2) mediaInfo.textContent += ' Hardly any speech was heard: there is little to line the subtitles up with.';
      autoAlign();
    } catch (e) {
      if (my !== mediaSeq || !alive) return;
      if (/^Stopped$/.test(errMsg(e))) return;
      heard = null; mediaInfo.textContent = `${f.name}: ${errMsg(e)}`;
    } finally {
      halted.delete(id);
      if (my === mediaSeq) { bar.done(); stopB.hidden = true; listening = 0; bump(mediaInfo, 'heard'); }
      refresh();
    }
  };
  /** The sound decoded whole by the browser (it cannot decode it in pieces): at 16 kHz, its channels kept, handed over a piece at a time */
  const whole = async (f: File, id: number, onProg: (d: any) => void, my: number, why: string) => {
    if (f.size > WHOLE_MAX) throw new Error(`${why} Chrome and Edge decode it a piece at a time; or take its sound out as an .m4a or .mp3 (the FFmpeg tab's "Extract audio") and choose that.`);
    bar.set(null, 'Decoding the sound…');
    const ctx = new OfflineAudioContext(1, 1, 16000);
    let ab: AudioBuffer;
    try { ab = await ctx.decodeAudioData(await f.arrayBuffer()); } catch { throw new Error(`${why} — and could not decode it whole either.`); }
    const ch = ab.numberOfChannels, n = ab.length, step = 16000 * 30;
    for (let i = 0; i < n; i += step) {
      if (my !== mediaSeq) throw new Error('Stopped');
      const k = Math.min(step, n - i), pcm = new Float32Array(k * ch);
      for (let c = 0; c < ch; c++) pcm.set(ab.getChannelData(c).subarray(i, i + k), c * k);
      const stopped = halted.has(id), last = stopped || i + k >= n;
      const msg = { op: 'feed', rate: 16000, pcm, frames: k, channels: ch, last, stopped, duration: ab.duration };
      if (last) return await call<any>(msg, [pcm.buffer], onProg, id);
      w().postMessage({ ...msg, id }, [pcm.buffer]);
      onProg({ heard: (i + k) / 16000, duration: ab.duration });
      await new Promise((r) => setTimeout(r, 0));
    }
    throw new Error('The sound is empty.');
  };
  const mediaPick = filePicker({ accept: MEDIA_ACCEPT, label: 'Choose the video — or its sound', hint: 'MP4, MKV, WebM, MOV, MP3, M4A … — or drop it here', onFiles: (fs) => listen(fs[0]) });

  // ---------------------------------------------------------------- other subtitles in time
  const refInfo = h('div', { class: 'ss-info', role: 'status', 'aria-live': 'polite' });
  const loadRef = async (f: File) => {
    const my = ++refSeq;
    clear(refInfo).append(h('p', { class: 'small' }, `Reading ${f.name}…`));
    try {
      const s = await parse(f);
      if (my !== refSeq || !alive) return;
      refSubs = s; subsRes = null; extra = opts.mode === 'subs' ? 0 : extra;
      clear(refInfo).append(h('p', { class: 'ss-file' }, h('strong', null, f.name), ' — ', describe(s)));
      if (!s.cues.some((c) => c.speech)) refInfo.append(note('These subtitles have no line of dialogue to line up with.', 'warn'));
      autoAlign();
    } catch (e) {
      if (my !== refSeq || !alive) return;
      refSubs = null; clear(refInfo).append(note(`${f.name}: ${errMsg(e)}`, 'err'));
    }
    refresh();
  };
  const refPick = filePicker({ accept: SUB_ACCEPT, label: 'Choose subtitles that are in time', hint: 'the same video’s, in any language — they give the times', onFiles: (fs) => loadRef(fs[0]) });

  // ---------------------------------------------------------------- the choices of the automatic ways
  const fpsT = toggle('Try frame-rate changes too (subtitles made for 23.976, 24 or 25 frames a second)', opts.fixFps, (v) => { opts.fixFps = v; autoAlign(); });
  const cutsT = toggle('The video has cuts or adverts the subtitles do not have (or the other way round)', opts.cuts, (v) => { opts.cuts = v; refresh(); });
  const maxS = select([['30', '30 s'], ['60', '1 minute'], ['120', '2 minutes'], ['300', '5 minutes'], ['600', '10 minutes']], opts.max, (v) => { opts.max = v; autoAlign(); }, 'How far off they may be');
  const autoOpts = h('div', { class: 'stack ss-opts' }, fpsT, cutsT, field('How far off they may be', maxS));

  const alignStatus = h('p', { class: 'small ss-status', role: 'status', 'aria-live': 'polite' });
  const autoAlign = async () => {
    const my = ++alignSeq;
    const mode = opts.mode;
    if (mode === 'hand' || !subs || !subs.cues.some((c) => c.speech)) { alignStatus.textContent = ''; return; }
    if (mode === 'speech' && !heard) return;
    if (mode === 'subs' && !refSubs) return;
    const cues = subs.cues.map((c) => ({ start: c.start, end: c.end, speech: c.speech }));
    const o: AlignOptions = { maxOffset: +opts.max, fixFps: opts.fixFps, split: true };
    alignStatus.textContent = 'Lining them up…';
    try {
      const msg = mode === 'speech' ? { op: 'align', cues, opts: o, ref: heard!.id } : { op: 'align', cues, opts: o, refCues: refSubs!.cues.map((c) => ({ start: c.start, end: c.end, speech: c.speech })) };
      const r = await call<AlignResult>(msg);
      if (my !== alignSeq || !alive) return;
      if (mode === 'speech') speechRes = r; else subsRes = r;
      alignStatus.textContent = '';
    } catch (e) {
      if (my !== alignSeq || !alive) return;
      if (mode === 'speech') speechRes = null; else subsRes = null;
      alignStatus.textContent = /^Stopped$/.test(errMsg(e)) ? '' : errMsg(e);
    }
    refresh();
    bump(alignStatus, 'aligned');
  };

  // ---------------------------------------------------------------- by hand
  const shiftIn = input({ value: '0', attrs: { inputmode: 'decimal', autocomplete: 'off', 'aria-describedby': 'ss-shift-words' }, onInput: (v) => { const t = T.readClock(v); if (t != null) { extra = t; refresh(false); } shiftWords.textContent = t == null ? 'Type seconds (2.5, −1.2) or a time (1:02.5)' : T.shiftWords(t); } });
  const shiftWords = h('span', { class: 'small ss-words', id: 'ss-shift-words' }, 'not moved');
  const nudge = (d: number) => { extra = Math.round((extra + d) * 1000) / 1000; shiftIn.value = String(extra); shiftWords.textContent = T.shiftWords(extra); refresh(false); };
  const nudges = () => h('div', { class: 'ss-nudges', role: 'group', 'aria-label': 'Move them a little' },
    ...[[-1, '−1 s'], [-0.1, '−0.1 s'], [0.1, '+0.1 s'], [1, '+1 s']].map(([d, l]) => button(l as string, () => nudge(d as number), { small: true, title: `${(d as number) < 0 ? 'Earlier' : 'Later'} by ${Math.abs(d as number)} s` })));
  const shiftPanel = h('div', { class: 'stack' }, field('Move every line by (seconds; a minus for earlier)', shiftIn), shiftWords, nudges());

  const point = (k: 1 | 2) => {
    const line = input({ type: 'number', value: '1', min: 1, step: 1, attrs: { 'aria-label': `Line ${k}: its number` }, onInput: () => { showLine(); refresh(false); } });
    const at = input({ value: '', placeholder: '0:42.5', attrs: { inputmode: 'decimal', autocomplete: 'off', 'aria-label': `Line ${k}: the time it should start at` }, onInput: () => refresh(false) });
    const text = h('p', { class: 'small ss-line' });
    const use = button('Use the player’s time', () => { if (player.src) { at.value = T.clock(player.currentTime); refresh(false); } }, { small: true, icon: 'Clock' });
    const showLine = () => {
      const c = subs?.cues[(+line.value | 0) - 1];
      text.textContent = c ? `Now at ${T.clock(c.start)} — ${c.text.replace(/\n/g, ' ').slice(0, 90)}` : 'No line with that number.';
    };
    const el = h('fieldset', { class: 'ss-point' }, h('legend', null, `Line ${k}`), field('Its number', line), text, field('should start at', at), use);
    return { el, line, at, showLine, use };
  };
  const p1 = point(1), p2 = point(2);
  const pointsHelp = h('p', { class: 'small' }, 'Pick a line near the start and one near the end, and say when each should start — play the video to find it. The lines between are moved and stretched to fit.');
  const pointsWords = h('p', { class: 'small ss-words', role: 'status' });
  const pointsPanel = h('div', { class: 'stack' }, pointsHelp, h('div', { class: 'ss-points' }, p1.el, p2.el), pointsWords);
  const pointsMove = (): T.Move | null => {
    if (!subs) return null;
    const a = subs.cues[(+p1.line.value | 0) - 1], b = subs.cues[(+p2.line.value | 0) - 1];
    const t1 = T.readClock(p1.at.value), t2 = T.readClock(p2.at.value);
    if (!a || !b || t1 == null || t2 == null) { pointsWords.textContent = 'Give both lines a number and a time.'; return null; }
    const m = T.twoPoints(a.start, t1, b.start, t2);
    if (!m) { pointsWords.textContent = 'Those two cannot both fit: pick two lines that start at different times, and times in the same order.'; return null; }
    const r = T.ratioName(m.scale), d = a.start * m.scale + m.offset - a.start;
    pointsWords.textContent = Math.abs(m.scale - 1) < 1e-9 ? `Every line ${moveWords(d)}.` : `Line ${+p1.line.value} ${moveWords(d)}, and the times stretched × ${m.scale.toFixed(5)}${r ? ` (${r})` : ''}.`;
    return m;
  };
  const fpsOpts = T.FPS.map((f) => [String(f), String(f)] as [string, string]);
  const fromS = select(fpsOpts, opts.fpsFrom, (v) => { opts.fpsFrom = v; refresh(false); }, 'Made for');
  const toS = select(fpsOpts, opts.fpsTo, (v) => { opts.fpsTo = v; refresh(false); }, 'The video plays at');
  const fpsPanel = h('div', { class: 'stack' }, h('p', { class: 'small' }, 'Subtitles made for one release of a film drift on another that runs at another speed — PAL’s 25 frames a second against a cinema’s 23.976: a line ends up seconds off by the end.'),
    h('div', { class: 'ss-fps' }, field('The subtitles were made for (frames a second)', fromS), field('The video plays at', toS)));
  const handSeg = segmented<Hand>([['shift', 'Move them all'], ['points', 'By two lines'], ['fps', 'Frame rate']], opts.hand, (v) => { opts.hand = v; showPanels(); refresh(false); });
  const handPanel = h('div', { class: 'stack' }, handSeg, shiftPanel, pointsPanel, fpsPanel);

  // ---------------------------------------------------------------- the panels of the three ways
  const speechPanel = h('div', { class: 'stack' }, h('p', { class: 'small' }, 'The video’s sound is listened to here for speech, and the subtitles moved to where it is — ffsubsync’s way: the shift, a frame-rate stretch and, asked, the cuts.'),
    mediaPick, h('div', { class: 'row ss-progress' }, bar, stopB), mediaInfo);
  const subsPanel = h('div', { class: 'stack' }, h('p', { class: 'small' }, 'Subtitles of the same video that are in time — in any language — give the times; yours are moved to fit them.'), refPick, refInfo);
  const modeSeg = segmented<Mode>([['speech', 'By the video’s speech'], ['subs', 'By other subtitles'], ['hand', 'By hand']], opts.mode, (v) => { opts.mode = v; extra = 0; shiftIn.value = '0'; shiftWords.textContent = 'not moved'; showPanels(); autoAlign(); refresh(); });
  const showPanels = () => {
    speechPanel.hidden = opts.mode !== 'speech';
    subsPanel.hidden = opts.mode !== 'subs';
    handPanel.hidden = opts.mode !== 'hand';
    autoOpts.hidden = opts.mode === 'hand';
    shiftPanel.hidden = opts.hand !== 'shift';
    pointsPanel.hidden = opts.hand !== 'points';
    fpsPanel.hidden = opts.hand !== 'fps';
    fineCard.hidden = opts.mode === 'hand' && opts.hand === 'shift';
  };

  // ---------------------------------------------------------------- the move, and what it does
  /** the automatic result as a move (the cuts' offsets a line each, when asked) */
  const autoMove = (r: AlignResult | null): T.Move | null => {
    if (!r) return null;
    if (opts.cuts && r.split) return { scale: r.split.ratio, offset: 0, offsets: r.split.offsets };
    return { scale: r.ratio, offset: r.offset };
  };
  const baseMove = (): T.Move | null => {
    if (!subs) return null;
    if (opts.mode === 'speech') return autoMove(speechRes);
    if (opts.mode === 'subs') return autoMove(subsRes);
    if (opts.hand === 'shift') return T.IDENTITY;
    if (opts.hand === 'points') return pointsMove();
    return T.fpsMove(+opts.fpsFrom, +opts.fpsTo);
  };
  const move = (): T.Move | null => { const b = baseMove(); return b ? T.compose(b, { scale: 1, offset: extra }) : null; };

  // fine-tuning an automatic result
  const fineWords = h('span', { class: 'small ss-words', role: 'status' });
  const fineCard = h('div', { class: 'ss-fine' }, h('span', { class: 'small' }, 'A little earlier or later:'),
    ...[[-0.5, '−0.5 s'], [-0.1, '−0.1 s'], [0.1, '+0.1 s'], [0.5, '+0.5 s']].map(([d, l]) => button(l as string, () => { extra = Math.round((extra + (d as number)) * 1000) / 1000; refresh(false); }, { small: true, title: `${(d as number) < 0 ? 'Earlier' : 'Later'} by ${Math.abs(d as number)} s` })),
    button('Reset', () => { extra = 0; refresh(false); }, { small: true, variant: 'ghost' }), fineWords);

  const summary = h('div', { class: 'ss-summary', role: 'status', 'aria-live': 'polite' });
  const canvas = h('canvas', { class: 'ss-timeline', role: 'img', 'aria-label': 'The timeline' });
  const legend = h('p', { class: 'small ss-legend' },
    h('span', { class: 'ss-key ss-k-speech' }), ' speech heard ', h('span', { class: 'ss-key ss-k-old' }), ' the lines as they were ', h('span', { class: 'ss-key ss-k-new' }), ' as they will be — a click plays the video from there');
  const tableBox = h('div', { class: 'ss-table' });
  const clampNote = h('p', { class: 'small ss-clamp', role: 'status' });
  const resultCard = card('The result', summary, fineCard, canvas, legend, h('details', { class: 'ss-lines', open: true }, h('summary', null, 'The lines, before and after'), tableBox), clampNote);
  resultCard.hidden = true;

  const summarize = (m: T.Move) => {
    clear(summary);
    const r = opts.mode === 'speech' ? speechRes : opts.mode === 'subs' ? subsRes : null;
    const lines: Node[] = [];
    if (r) {
      const by = opts.mode === 'speech' ? 'the video’s speech' : 'the other subtitles';
      if (opts.cuts && r.split) {
        const segs = T.segments(r.split.offsets);
        const stretch = r.split.ratio !== 1 ? ` and stretched ${T.ratioName(r.split.ratio) ?? `× ${r.split.ratio.toFixed(5)}`}` : '';
        if (segs.length === 1) lines.push(h('p', null, h('strong', null, `Lined up with ${by}: ${moveWords(segs[0][2])}${stretch}`), ' — no cut found: one move fits every line.'));
        else {
          lines.push(h('p', null, h('strong', null, `Lined up with ${by} in ${segs.length} parts${stretch}:`)));
          lines.push(h('ul', { class: 'ss-segs' }, ...segs.map(([a, b, o]) => h('li', null, `${a === b ? `Line ${a + 1}` : `Lines ${a + 1}–${b + 1}`}: ${moveWords(o)}`))));
        }
        lines.push(h('p', { class: 'small' }, `${pct(r.split.after)} of the dialogue’s time now falls on ${opts.mode === 'speech' ? 'speech' : 'their lines'} (as they were: ${pct(r.before)}).`));
      } else {
        const stretch = r.ratio !== 1 ? ` and stretched ${T.ratioName(r.ratio) ?? `× ${r.ratio.toFixed(5)}`}` : '';
        lines.push(h('p', null, h('strong', null, `Lined up with ${by}: ${moveWords(r.offset)}${stretch}${!stretch && moveWords(r.offset) === 'not moved' ? ' — they were in time already' : ''}.`)));
        lines.push(h('p', { class: 'small' }, `${pct(r.after)} of the dialogue’s time now falls on ${opts.mode === 'speech' ? 'speech' : 'their lines'} (as they were: ${pct(r.before)}).`));
        if (r.split && T.segments(r.split.offsets).length > 1 && r.split.after > r.after + 0.05) lines.push(note(`The fit is better in parts (${pct(r.split.after)}): if the video has a cut or an advert the subtitles do not, switch on “The video has cuts…” above.`, 'info'));
      }
      const after = opts.cuts && r.split ? r.split.after : r.after;
      if (r.score < 0 || after < 0.45) lines.push(note('The fit is uncertain — watch the preview. If the lines are off, try “The video has cuts…”, a longer “How far off they may be”, or line them up by hand.', 'warn'));
    } else if (opts.mode === 'hand') {
      const d = opts.hand === 'fps' ? `Stretched from ${opts.fpsFrom} to ${opts.fpsTo} frames a second (× ${(+opts.fpsFrom / +opts.fpsTo).toFixed(5)}).`
        : opts.hand === 'points' ? 'Moved and stretched to the two lines’ times.' : extra ? `Every line ${moveWords(extra)}.` : 'Not moved yet: type how far, or use the buttons.';
      lines.push(h('p', null, h('strong', null, d)));
    }
    if (extra && !(opts.mode === 'hand' && opts.hand === 'shift')) lines.push(h('p', { class: 'small' }, `And ${T.shiftWords(extra)} on top.`));
    summary.append(...lines);
    fineWords.textContent = extra ? `${T.shiftWords(extra)} on top` : '';
    void m;
  };

  // the timeline: speech heard, the lines as they were and as they will be
  const draw = (times: Array<[number, number]> | null) => {
    if (!subs) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(280, canvas.clientWidth || 800), H = 96;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const g = canvas.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(root);
    const col = (v: string, f: string) => css.getPropertyValue(v).trim() || f;
    const shown = subs.cues.map((c, i) => [c, i] as const).filter(([c]) => c.shown && c.speech);
    let total = heard && opts.mode === 'speech' ? heard.duration : 0;
    for (const [c, i] of shown) total = Math.max(total, c.end, times ? times[i][1] : 0);
    if (refSubs && opts.mode === 'subs') for (const c of refSubs.cues) total = Math.max(total, c.end);
    total = Math.max(total, 1);
    const x = (t: number) => (Math.max(0, t) / total) * W;
    g.clearRect(0, 0, W, H);
    g.fillStyle = col('--surface-2', '#eee'); g.fillRect(0, 0, W, H);
    // speech (or the other subtitles' lines)
    g.fillStyle = col('--muted', '#888');
    if (opts.mode === 'speech' && heard) {
      const sig = heard.signal, per = sig.length / W;
      for (let px = 0; px < W; px++) {
        const a = Math.floor(px * per), b = Math.max(a + 1, Math.floor((px + 1) * per));
        let on = 0; for (let k = a; k < b && k < sig.length; k++) if (sig[k] >= 0.5) on++;
        if (on) { const f = on / (b - a); g.fillRect(px, 6 + 18 * (1 - f), 1, 18 * f); }
      }
    } else if (opts.mode === 'subs' && refSubs) {
      for (const c of refSubs.cues) if (c.speech) g.fillRect(x(c.start), 6, Math.max(1, x(c.end) - x(c.start)), 18);
    }
    g.fillStyle = col('--faint', '#aaa');
    for (const [c] of shown) g.fillRect(x(c.start), 30, Math.max(1, x(c.end) - x(c.start)), 18);
    if (times) {
      g.fillStyle = col('--accent', '#06c');
      for (const [, i] of shown) g.fillRect(x(times[i][0]), 54, Math.max(1, x(times[i][1]) - x(times[i][0])), 18);
    }
    // the time underneath: a mark and its time every 10 s … 1 h, at most 8 of them (fewer on a narrow screen)
    g.fillStyle = col('--hint', '#666'); g.font = '11px system-ui, sans-serif'; g.textBaseline = 'bottom';
    const most = Math.max(2, Math.min(8, Math.floor(W / 70)));
    const stepT = [10, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200].find((s) => total / s <= most) || 7200;
    for (let t = 0; t < total; t += stepT) {
      g.fillRect(x(t), 74, 1, 5);
      const label = T.clock(t, false), tw = g.measureText(label).width;
      g.fillText(label, Math.min(W - tw - 2, Math.max(0, x(t) - (t ? tw / 2 : 0))), H - 2);
    }
    canvas.dataset.total = String(total);
    canvas.setAttribute('aria-label', `The timeline, 0:00 to ${T.clock(total, false)}: ${opts.mode === 'speech' ? 'speech heard' : opts.mode === 'subs' ? 'the other subtitles' : ''} above, the lines as they were and as they will be below`);
  };
  canvas.addEventListener('click', (e) => {
    const total = +(canvas.dataset.total || 0);
    if (!total || !player.src) return;
    const r = canvas.getBoundingClientRect();
    player.currentTime = Math.max(0, ((e.clientX - r.left) / r.width) * total);
    void player.play().catch(() => {});
  });

  // the lines, before and after
  const MAX_ROWS = 3000;
  const table = (times: Array<[number, number]> | null) => {
    if (!subs) return;
    const rows: HTMLElement[] = [];
    let k = 0;
    subs.cues.forEach((c, i) => {
      if (!c.shown || k >= MAX_ROWS) return;
      k++;
      const now = times ? times[i] : [c.start, c.end];
      const moved = times && Math.abs(now[0] - c.start) >= 0.0005;
      rows.push(h('tr', { class: c.speech ? null : 'ss-sound' },
        h('td', { class: 'num' }, String(i + 1)),
        h('td', { class: 'num ss-t' }, T.clock(c.start)),
        h('td', { class: ['num', 'ss-t', moved && 'ss-moved'] }, T.clock(now[0])),
        h('td', { class: 'ss-text' }, c.text.replace(/\n/g, ' / ') || '—')));
    });
    const shown = subs.cues.filter((c) => c.shown).length;
    clear(tableBox).append(h('div', { class: 'ss-scroll', tabindex: '0', role: 'region', 'aria-label': 'The lines, before and after' }, h('table', { class: 'tbl' },
      h('caption', { class: 'sr-only' }, 'Each line: its number, when it started, when it will start, its text'),
      h('thead', null, h('tr', null, h('th', { class: 'num', scope: 'col' }, '#'), h('th', { class: 'num', scope: 'col' }, 'Was'), h('th', { class: 'num', scope: 'col' }, 'Now'), h('th', { scope: 'col' }, 'Text'))),
      h('tbody', null, rows))),
    shown > MAX_ROWS ? h('p', { class: 'small' }, `The first ${MAX_ROWS.toLocaleString('en-GB')} of ${shown.toLocaleString('en-GB')} lines are shown; the file has them all.`) : '');
  };

  // ---------------------------------------------------------------- the preview
  const player = h('video', { class: 'ss-player', controls: true, playsinline: true, preload: 'metadata' }) as HTMLVideoElement;
  const nowLine = h('p', { class: 'ss-now', 'aria-live': 'off' });
  let trackUrl = '', mediaUrl = '', isAudio = false;
  const showSeg = segmented<'new' | 'old'>([['new', 'The new timing'], ['old', 'As they were']], opts.show, (v) => { opts.show = v; preview(); });
  const watchPick = filePicker({ accept: MEDIA_ACCEPT, label: 'Choose the video to watch them with', hint: 'it is only played here — nothing is listened to', compact: true, onFiles: (fs) => { setPlayer(fs[0]); preview(); } });
  const previewCard = card('Watch them', watchPick, player, nowLine, h('div', { class: 'ss-show' }, h('span', { class: 'small' }, 'Show:'), showSeg));
  previewCard.hidden = true;
  const setPlayer = (f: File) => {
    drop(mediaUrl);
    mediaUrl = url(f);
    isAudio = /^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav|mka)$/i.test(f.name);
    player.classList.toggle('ss-audio', isAudio);
    player.src = mediaUrl;
  };
  const curTimes = () => { const m = move(); return subs && m ? T.moved(subs.cues, m) : null; };
  const preview = () => {
    previewCard.hidden = !subs || !player.src;
    watchPick.hidden = opts.mode === 'speech' && !!media;
    if (previewCard.hidden || !subs) return;
    const times = opts.show === 'old' ? subs.cues.map((c) => [c.start, c.end] as [number, number]) : curTimes() || subs.cues.map((c) => [c.start, c.end] as [number, number]);
    for (const t of [...player.querySelectorAll('track')]) t.remove();
    drop(trackUrl);
    trackUrl = url(new Blob([vttOf(subs.cues, times)], { type: 'text/vtt' }));
    const tr = h('track', { kind: 'subtitles', label: opts.show === 'old' ? 'As they were' : 'The new timing', srclang: 'und', src: trackUrl, default: true }) as HTMLTrackElement;
    player.append(tr);
    tr.track.mode = isAudio ? 'hidden' : 'showing';
    nowTimes = times;
  };
  let nowTimes: Array<[number, number]> | null = null;
  player.addEventListener('timeupdate', () => {
    if (!subs || !nowTimes) return;
    const t = player.currentTime;
    const i = subs.cues.findIndex((c, k) => c.shown && nowTimes![k][0] <= t && t < nowTimes![k][1]);
    nowLine.textContent = isAudio ? (i >= 0 ? subs.cues[i].text.replace(/\n/g, ' / ') : '') : '';
  });

  // ---------------------------------------------------------------- the file
  const outName = () => {
    if (!subs) return 'subtitles.srt';
    const ext = extOf(subs.file.name) || subs.info.format;
    return media && opts.mode === 'speech' ? `${baseName(media.name)}.${ext}` : `${baseName(subs.file.name)}-synced.${ext}`;
  };
  const make = async () => {
    const m = move();
    if (!subs || !m) throw new Error('Nothing to save yet.');
    const ss = await subsync();
    const out = ss.write(subs.bytes, T.moved(subs.cues, m), subs.info.format === 'sub' ? subs.info.fps : 0);
    clampNote.textContent = out.clamped ? `${plural(out.clamped, 'time')} would come before 0:00 — written as 0:00.` : '';
    return new Blob([new Uint8Array(out.bytes)], { type: subs.info.format === 'vtt' ? 'text/vtt' : 'text/plain' });
  };
  const saveRow = actions(...saveButtons(make, outName, 'Download the subtitles'));
  const saveHint = h('p', { class: 'small ss-save-hint' });

  // ---------------------------------------------------------------- drawing it all
  const refresh = (full = true) => {
    if (!alive) return;
    const m = move();
    const times = subs && m ? T.moved(subs.cues, m) : null;
    resultCard.hidden = !subs || (!m && !(opts.mode === 'speech' && heard));
    saveRow.hidden = !subs || !m;
    for (const b of saveRow.querySelectorAll('button')) (b as HTMLButtonElement).disabled = !m;
    saveHint.textContent = subs && m ? `Saved as ${outName()} — ${FORMAT[subs.info.format] || subs.info.format}, in its own encoding: only the times change.${media && opts.mode === 'speech' ? ' Named after the video, a player finds it by itself.' : ''}` : '';
    if (subs && m) summarize(m); else clear(summary);
    if (subs) { p1.showLine(); p2.showLine(); }
    if (subs) { draw(times); table(times); }
    preview();
    void full;
  };

  const workCard = card('How to fix the timing', modeSeg, speechPanel, subsPanel, handPanel, autoOpts, alignStatus);
  root.append(
    h('p', { class: 'small ss-intro' }, 'Subtitles that come too early, too late or drift: line them up with the video’s speech, with other subtitles that are in time, or by hand. SRT, WebVTT, ASS / SSA, SBV and MicroDVD, in their own encoding — nothing but the times changes. Nothing leaves this device.'),
    card('The subtitles', subPick, subInfo, fpsF),
    workCard,
    resultCard,
    previewCard,
    saveHint,
    saveRow,
  );
  showPanels();
  refresh();

  const ro = new ResizeObserver(() => { if (!resultCard.hidden && subs) draw(curTimes()); });
  ro.observe(canvas);
  onLeave('subsync-tab', () => {
    alive = false; ro.disconnect();
    player.removeAttribute('src'); player.load();
    for (const u of urls) URL.revokeObjectURL(u);
    urls.clear();
  });
};
