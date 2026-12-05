// Subtitle Sync's engine (subsync.wasm — wasm/subsync) and helpers (src/lib/subtitles.ts), held to independent readings:
//   · the subtitle files as pysubs2 1.9.1 reads them, and as the fixtures' generator wrote them (truth.json);
//   · what we write, read back by pysubs2 where it is installed (pip install pysubs2), and byte for byte where nothing changed;
//   · the resampler as audio.wasm's a_resample (the same kernel), fed in pieces;
//   · the voice detector score for score as Earshot 2.0.0 built for this machine (scripts/earshot-ref);
//   · the alignment as ffsubsync 0.5.1's own aligners (FFTAligner over its frame-rate ratios, compute_split_offsets) on the
//     same signals — tests/fixtures/subsync/reference.json, from scripts/make-subsync-reference.py;
//   · the result against where the speech truly is (truth.json), for every variant: late, early, PAL speed, UTF-16, a cut.
// Where the native FFmpeg is installed, the whole pipeline — the episode decoded, resampled and scored here — is held to the
// signal the reference script made.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from '../lib/child.mjs';

const FXDIR = new URL('../fixtures/subsync/', import.meta.url);
const fx = (n) => new Uint8Array(readFileSync(new URL(n, FXDIR)));
const SUBS = ['episode.srt', 'episode.vtt', 'episode.ass', 'episode.sbv', 'episode.sub', 'late.srt', 'pal.srt', 'early-cp1252.srt', 'utf16.srt', 'fr.srt'];
const have = (c, a = ['-version']) => { try { execFileSync(c, a, { stdio: 'ignore' }); return true; } catch { return false; } };

export default async (t, { load, wasm }) => {
  const { bindSubsync } = await load('/src/wasm/subsync.ts');
  const S = await load('/src/lib/subtitles.ts');
  const { bindAudio } = await load('/src/wasm/audio.ts');
  const ss = bindSubsync(await wasm('subsync'));
  const truth = JSON.parse(readFileSync(new URL('truth.json', FXDIR), 'utf8'));
  const ref = JSON.parse(readFileSync(new URL('reference.json', FXDIR), 'utf8'));
  const signal = (n) => Float32Array.from(fx(n), (v) => v / 255);
  const parse = (n, fps = 0) => ss.parse(fx(n), fps);

  // ------------------------------------------------------------------ reading the files
  const info = Object.fromEntries(SUBS.map((n) => [n, parse(n)]));
  t.eq(SUBS.map((n) => info[n].format).join(' '), 'srt vtt ass sbv sub srt srt srt srt srt', 'each file read in its own format');
  t.eq([info['early-cp1252.srt'].label, info['early-cp1252.srt'].fileLabel, info['early-cp1252.srt'].crlf], ['windows-1252', 'windows-1252', true], 'a Windows-1252 file with CRLF line ends is known as one');
  t.eq([info['utf16.srt'].utf16, info['utf16.srt'].bom, info['utf16.srt'].label], ['le', 2, 'utf-8'], 'a UTF-16 file: little-endian, its mark, read through a UTF-8 copy');
  t.eq([info['episode.srt'].label, info['episode.srt'].crlf, info['episode.srt'].utf16], ['utf-8', false, ''], 'a UTF-8 file with LF line ends');
  t.eq([info['episode.sub'].fps, info['episode.sub'].fpsDeclared], [23.976, true], "MicroDVD's frame rate read from its first line {1}{1}23.976");
  t.eq(info['episode.ass'].cues.filter((c) => c.kind === 1).length, 1, "the ASS file's Comment line is a cue not shown");

  // against pysubs2 — every cue's times (ms) and text
  for (const [name, events] of Object.entries(ref.pysubs2)) {
    const inf = info[name];
    const cues = S.cuesOf(inf);
    const tol = name.endsWith('.sub') ? 1 : 0;
    const bad = [];
    if (cues.length !== events.length) bad.push(`${cues.length} cues against ${events.length}`);
    events.forEach(([a, b, comment, text], i) => {
      const c = cues[i];
      if (!c) return;
      if (Math.abs(Math.round(c.start * 1000) - a) > tol || Math.abs(Math.round(c.end * 1000) - b) > tol) bad.push(`cue ${i + 1}: ${c.start}–${c.end} against ${a}–${b} ms`);
      if (c.shown === comment) bad.push(`cue ${i + 1}: shown ${c.shown}, pysubs2's comment ${comment}`);
      const norm = (s) => s.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
      // pysubs2 1.9.1 takes a WebVTT cue's identifier line (cue-5) into the cue before it: that tail is left out here
      const theirs = name.endsWith('.vtt') ? text.replace(/\n\n[^\n]*$/, '') : text;
      if (norm(c.text) !== norm(theirs)) bad.push(`cue ${i + 1}: "${c.text}" against "${theirs}"`);
    });
    t.eq(bad, [], `${name}: ${events.length} cues as pysubs2 reads them — times and text`);
  }

  // against the generator's truth
  const speechCues = truth.cues;
  const expect = (name, i) => {
    const v = truth.variants[name] || { scale: 1, offset: 0 };
    const c = speechCues[i];
    return [Math.max(0, c.start * (v.scale ?? 1) + (v.offset ?? 0)), Math.max(0, c.end * (v.scale ?? 1) + (v.offset ?? 0))];
  };
  // the generator wrote whole milliseconds (centiseconds for ASS, frames for MicroDVD): within one step of the format
  for (const [name, tol] of [['episode.srt', 0.0011], ['episode.vtt', 0.0011], ['episode.sbv', 0.0011], ['episode.ass', 0.0101], ['episode.sub', 1 / 23.976 + 1e-6], ['late.srt', 0.0011], ['pal.srt', 0.0011], ['early-cp1252.srt', 0.0011], ['utf16.srt', 0.0011], ['fr.srt', 0.0011]]) {
    const shown = S.cuesOf(info[name]).filter((c) => c.shown);
    let worst = 0;
    shown.forEach((c, i) => { const [a, b] = expect(name, i); worst = Math.max(worst, Math.abs(c.start - a), Math.abs(c.end - b)); });
    t.ok(shown.length === speechCues.length && worst <= tol, `${name}: ${shown.length} cues at the times written (worst ${(worst * 1000).toFixed(2)} ms; the format counts in steps of ${(tol * 1000).toFixed(0)} ms)`);
  }
  // which lines are dialogue (ffsubsync's _is_metadata)
  const speechWanted = speechCues.map((c) => c.speech);
  for (const name of ['episode.srt', 'episode.vtt', 'episode.ass', 'episode.sbv', 'episode.sub', 'utf16.srt']) {
    t.eq(S.cuesOf(info[name]).filter((c) => c.shown).map((c) => c.speech), speechWanted, `${name}: the lines of dialogue told from [Music], [Door slams] and ♪ ♪`);
  }
  {
    const c = S.cuesOf(info['early-cp1252.srt'])[9];
    t.ok(c.text === '[Door slams] (résumé – fine)' && c.speech, '"[Door slams] (résumé – fine)" is dialogue, as ffsubsync reads it: it does not stand all in one pair of brackets');
  }
  t.eq(S.cuesOf(info['early-cp1252.srt'])[2].text, "Nor is mister quilter's manner less\ninteresting than his matter. (café)", 'Windows-1252 text decoded (é)');

  // errors in words
  const err = (bytes, fps = 0) => { try { ss.parse(bytes, fps); return null; } catch (e) { return String(e.message); } };
  t.ok(/empty|nothing/i.test(err(new Uint8Array(0)) || ''), `an empty file is said: ${err(new Uint8Array(0))}`);
  const junk = Uint8Array.from({ length: 4000 }, (_, i) => (i * 2654435761) >>> 24);
  t.ok(err(junk) !== null, `random bytes are no subtitles: ${err(junk)}`);
  t.ok(err(new TextEncoder().encode('Hello there.\nThis is a letter, not subtitles.\n')) !== null, 'text without times is refused');

  // ------------------------------------------------------------------ writing them
  // unchanged times: the very same bytes, for every file
  for (const name of SUBS) {
    const inf = info[name];
    const out = ss.write(fx(name), inf.cues.map((c) => [c.start, c.end]), inf.fps);
    t.ok(Buffer.compare(Buffer.from(out.bytes), Buffer.from(fx(name))) === 0 && out.clamped === 0, `${name} written back unchanged is the same file (${out.bytes.length} bytes)`);
  }
  // moved: every time moved to the format's precision, every other byte kept
  const step = { srt: 0.001, vtt: 0.001, sbv: 0.001, ass: 0.01, sub: 1 / 23.976 };
  const tmp = mkdtempSync(join(tmpdir(), 'subsync-'));
  const written = [];
  for (const name of SUBS) {
    const inf = info[name];
    const m = { scale: 1.0427093760427095, offset: 2.5 };
    const times = S.moved(S.cuesOf(inf), m);
    const out = ss.write(fx(name), times, inf.fps);
    const back = ss.parse(out.bytes, inf.fps);
    const dec = (i) => new TextDecoder(i.label);
    let worst = 0, textSame = back.cues.length === inf.cues.length;
    back.cues.forEach((c, i) => {
      worst = Math.max(worst, Math.abs(c.start - times[i][0]), Math.abs(c.end - times[i][1]));
      if (dec(back).decode(back.buf.subarray(c.from, c.to)) !== dec(inf).decode(inf.buf.subarray(inf.cues[i].from, inf.cues[i].to))) textSame = false;
    });
    const half = step[inf.format] / 2 + 1e-6;
    t.ok(worst <= half && textSame, `${name} moved (× 1.0427 + 2.5 s): times within half its step (${(worst * 1000).toFixed(2)} ms), texts unchanged`);
    t.eq([back.label, back.fileLabel, back.bom, back.utf16, back.crlf, back.format], [inf.label, inf.fileLabel, inf.bom, inf.utf16, inf.crlf, inf.format], `${name} moved keeps its encoding, mark and line ends`);
    const file = join(tmp, name);
    writeFileSync(file, out.bytes);
    written.push([name, file, times, inf]);
  }
  // read back by pysubs2
  const py = spawnSync('python3', ['-I', '-c', 'import pysubs2, sys; print(pysubs2.VERSION)'], { encoding: 'utf8' });
  if (py.status === 0) {
    const script = 'import json, sys, pysubs2\nout = {}\nfor name, path, kw in json.loads(sys.argv[1]):\n    out[name] = [[e.start, e.end] for e in pysubs2.load(path, **kw).events]\nprint(json.dumps(out))';
    const args = written.filter(([n]) => !n.endsWith('.sbv')).map(([n, f]) => [n, f, n === 'early-cp1252.srt' ? { encoding: 'cp1252' } : n === 'utf16.srt' ? { encoding: 'utf-16' } : {}]);
    const r = spawnSync('python3', ['-I', '-c', script, JSON.stringify(args)], { encoding: 'utf8' });
    const got = JSON.parse(r.stdout || '{}');
    for (const [name, , times] of written) {
      if (!got[name]) continue;
      const tol = name.endsWith('.sub') ? 1000 / 23.976 / 2 + 1 : name.endsWith('.ass') ? 5.01 : 0.51;
      let worst = got[name].length === times.length ? 0 : Infinity;
      got[name].forEach(([a, b], i) => { if (times[i]) worst = Math.max(worst, Math.abs(a - times[i][0] * 1000), Math.abs(b - times[i][1] * 1000)); });
      t.ok(got[name].length === times.length && worst <= tol, `pysubs2 ${py.stdout.trim()} reads the moved ${name}: ${got[name].length} cues, within ${worst.toFixed(2)} ms`);
    }
  } else t.ok(true, 'pysubs2 not installed — the moved files were not read back by it (pip install pysubs2)');
  rmSync(tmp, { recursive: true, force: true });

  // times before 0:00 are written as 0:00 and counted
  {
    const inf = info['episode.srt'];
    const out = ss.write(fx('episode.srt'), S.moved(S.cuesOf(inf), { scale: 1, offset: -14 }), 0);
    const back = ss.parse(out.bytes);
    t.ok(out.clamped === 3 && back.cues[0].start === 0 && back.cues[0].end === 0 && back.cues[1].start === 0 && Math.abs(back.cues[1].end - 4.506) < 1e-9, `moved 14 s earlier: the 3 times before 0:00 written as 00:00:00,000 (${out.clamped})`);
  }
  // fewer digits than milliseconds: written with three (never less precise); an unchanged field keeps its bytes
  {
    const src = new TextEncoder().encode('1\n00:00:01,5 --> 00:00:02,25\nHello\n\n2\n00:00:03,000 --> 00:00:04,000\nThere\n');
    const inf = ss.parse(src);
    t.eq(inf.cues.map((c) => [c.start, c.end]), [[1.5, 2.25], [3, 4]], 'an SRT with one or two fraction digits read as tenths and hundredths');
    const out = new TextDecoder().decode(ss.write(src, [[1.5, 2.257], [3.001, 4]], 0).bytes);
    t.eq(out, '1\n00:00:01,5 --> 00:00:02,257\nHello\n\n2\n00:00:03,001 --> 00:00:04,000\nThere\n', 'a moved time gets three digits; times not moved keep their bytes');
  }
  // WebVTT's short form mm:ss.ttt, and an hour past it
  {
    const src = new TextEncoder().encode('WEBVTT\n\n00:01.000 --> 00:02.500\nHi\n\n59:58.000 --> 59:59.900\nLate\n');
    const out = new TextDecoder().decode(ss.write(src, [[2, 3.5], [3600.5, 3601.75]], 0).bytes);
    t.eq(out, 'WEBVTT\n\n00:02.000 --> 00:03.500\nHi\n\n01:00:00.500 --> 01:00:01.750\nLate\n', 'WebVTT: the short form kept under an hour, hours written past it');
    const inner = new TextEncoder().encode('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nOne <00:00:02.000>two\n');
    t.eq(new TextDecoder().decode(ss.write(inner, [[11, 15]], 0).bytes), 'WEBVTT\n\n00:00:11.000 --> 00:00:15.000\nOne <00:00:13.000>two\n', "WebVTT's karaoke time inside a cue keeps its place between the cue's start and end");
  }
  // MicroDVD: frames at the file's rate
  {
    const inf = info['episode.sub'];
    const out = new TextDecoder().decode(ss.write(fx('episode.sub'), S.moved(S.cuesOf(inf), { scale: 1, offset: 1 }), inf.fps).bytes);
    t.ok(out.startsWith('{1}{1}23.976\n{38}{225}[Music]'), `MicroDVD moved 1 s: {14}{201} → {38}{225} at 23.976 fps (${out.slice(0, 30).replace(/\n/g, '⏎')})`);
    const noFps = new TextEncoder().encode('{0}{25}Hello\n{50}{75}World\n');
    const a = ss.parse(noFps, 25), b = ss.parse(noFps, 23.976);
    t.ok(a.fps === 25 && !a.fpsDeclared && a.cues[1].start === 2 && Math.abs(b.cues[1].start - 50 / 23.976) < 1e-6, 'a MicroDVD file that names no frame rate is read at the one given');
  }
  // a count of times that does not fit
  t.ok((() => { try { ss.write(fx('episode.srt'), [[0, 1]], 0); return false; } catch (e) { return /times/.test(e.message); } })(), 'too few times for the cues is refused in words');

  // ------------------------------------------------------------------ helpers
  t.eq(S.plainText('srt', '<i>Hello</i> <font color="red">there</font>\r\n<b>you</b>'), 'Hello there\nyou', 'plain text of SRT: tags left out, lines kept');
  t.eq(S.plainText('ass', '{\\i1}Hello{\\i0}\\Nthere\\hyou'), 'Hello\nthere you', 'plain text of ASS: override tags, \\N and \\h');
  t.eq(S.plainText('vtt', '<v Roger>Hi &amp; bye</v> &lt;3'), 'Hi & bye <3', 'plain text of WebVTT: voice tags and entities');
  t.eq(S.plainText('sub', '{y:i}One|/Two'), 'One\nTwo', 'plain text of MicroDVD: | and / and its control codes');
  // ffsubsync's _is_metadata, case by case (speech_transformers.py)
  for (const [text, edge, want] of [['[Door slams]', false, true], ['(laughs)', false, true], ['♪ ♪', false, true], ['  ', false, true], ['<i></i>', false, true], ['Hello there', false, false],
    ['English subtitles by Asha', true, true], ['English subtitles by Asha', false, false], ['Episode 1 - Pilot', true, true], ['Episode 1 - Pilot', false, false], ['[Laughs] Okay', false, false], ['「笑」', false, true]]) {
    t.eq(S.isMetadata(text, edge), want, `isMetadata(${JSON.stringify(text)}, ${edge}) is ${want}, as ffsubsync's _is_metadata`);
  }
  t.eq([S.readClock('1:02:03.5'), S.readClock('62.5'), S.readClock('1m2.5s'), S.readClock('-3.1'), S.readClock('−0:04,25'), S.readClock('00:01:05,250'), S.readClock('abc'), S.readClock('')], [3723.5, 62.5, 62.5, -3.1, -4.25, 65.25, null, null], 'times as people type them');
  t.eq([S.clock(3723.5), S.clock(65.25), S.clock(-4.25), S.clock(0.0004)], ['1:02:03.500', '1:05.250', '−0:04.250', '0:00.000'], 'times shown');
  t.eq([S.shiftWords(4.25), S.shiftWords(-3.1), S.shiftWords(0.0001), S.shiftWords(75)], ['4.25 s later', '3.1 s earlier', 'not moved', '1:15.000 later'], 'a shift in words');
  const tp = S.twoPoints(10, 12, 100, 105.5);
  t.ok(tp && Math.abs(tp.scale - 93.5 / 90) < 1e-12 && Math.abs(10 * tp.scale + tp.offset - 12) < 1e-9 && Math.abs(100 * tp.scale + tp.offset - 105.5) < 1e-9, 'two points: a line through both');
  t.eq([S.twoPoints(10, 12, 10, 14), S.twoPoints(10, 0, 20, 50)], [null, null], 'two points at one time, or a stretch beyond ½ – 2×, are refused');
  t.eq(S.compose({ scale: 2, offset: 1 }, { scale: 3, offset: -2 }), { scale: 6, offset: 1 }, 'moves composed: first a, then b');
  t.eq(S.compose({ scale: 1, offset: 0, offsets: [1, 2] }, { scale: 1, offset: 0.5 }).offsets, [1.5, 2.5], 'a split composed with a shift');
  t.eq([S.ratioName(25 / 23.976), S.ratioName(23.976 / 25), S.ratioName(1), S.ratioName(1.0001)], ['25 → 23.976 fps', '23.976 → 25 fps', null, null], 'frame-rate ratios named');
  t.eq(S.fpsMove(25, 23.976).scale, 25 / 23.976, 'subtitles made at 25 fps on a video at 23.976: times × 25 / 23.976');
  t.eq(S.segments([0.1, 0.1, 19, 19, 19, 0.1]), [[0, 1, 0.1], [2, 4, 19], [5, 5, 0.1]], 'runs of one offset');

  // ------------------------------------------------------------------ the resampler: audio.wasm's kernel, fed in pieces
  {
    const au = bindAudio(await wasm('audio'));
    let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
    const x = Float32Array.from({ length: 44100 }, (_, i) => 0.5 * Math.sin(i * 0.031) + 0.2 * rnd());
    const whole = au.resample([x], 48000 / 44100)[0];
    const r = ss.resampler(44100, 48000, 1);
    const parts = []; let i = 0, k = 0;
    while (i < x.length) { const n = Math.min(x.length - i, [1, 7, 480, 3001, 64][k++ % 5]); parts.push(r.push(x.subarray(i, i + n), n, 1)); i += n; }
    parts.push(r.push(new Float32Array(0), 0, 1, true)); r.free();
    const y = new Float32Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { y.set(p, o); o += p.length; }
    let same = y.length === whole.length; for (let j = 0; same && j < y.length; j++) if (y[j] !== whole[j]) same = false;
    t.ok(same, `the stream resampler fed in pieces of 1 – 3,001 samples gives what audio.wasm's a_resample gives the whole sound (${y.length} samples, bit for bit)`);
    // stereo is the mean of its channels
    const st = ss.resampler(48000, 48000, 1);
    const a = Float32Array.from({ length: 4800 }, (_, j) => Math.sin(j * 0.05)), b = Float32Array.from({ length: 4800 }, (_, j) => Math.cos(j * 0.07));
    const planar = new Float32Array(9600); planar.set(a); planar.set(b, 4800);
    const ys = [st.push(planar, 4800, 2), st.push(new Float32Array(0), 0, 2, true)]; st.free();
    const mono = au.resample([Float32Array.from(a, (v, j) => (v + b[j]) * 0.5)], 1)[0];
    const got = new Float32Array(ys[0].length + ys[1].length); got.set(ys[0]); got.set(ys[1], ys[0].length);
    let worst = 0; for (let j = 0; j < got.length; j++) worst = Math.max(worst, Math.abs(got[j] - mono[j]));
    t.ok(got.length === mono.length && worst < 1e-6, `two channels made one (their mean) before resampling (worst ${worst.toExponential(1)})`);
  }

  // ------------------------------------------------------------------ the voice detector: Earshot 2.0.0, score for score
  {
    const wav = fx('clip16k.wav');
    const dv = new DataView(wav.buffer, wav.byteOffset);
    let p = 12, data = null;
    while (p + 8 <= wav.length) { const id = String.fromCharCode(...wav.subarray(p, p + 4)), n = dv.getUint32(p + 4, true); if (id === 'data') { data = [p + 8, n]; break; } p += 8 + n + (n & 1); }
    const x = new Float32Array(data[1] / 2); for (let i = 0; i < x.length; i++) x[i] = dv.getInt16(data[0] + 2 * i, true) / 32768;
    const got = Array.from(ss.voiceFrames(x), (v) => Math.round(v * 32768));
    const d = got.map((v, i) => v - ref.clipScores[i]);
    const same = d.filter((v) => v === 0).length, worst = Math.max(...d.map(Math.abs));
    const side = got.every((v, i) => (v >= 16384) === (ref.clipScores[i] >= 16384));
    // the native build runs Earshot's AVX2 code, ours its WebAssembly SIMD code: their fixed-point steps round a little apart
    t.ok(got.length === ref.clipScores.length && worst <= 8 && same / got.length > 0.7 && side, `Earshot in subsync.wasm (WebAssembly SIMD) against the native build (AVX2), ${got.length} frames of 16 ms: ${same} identical, the rest within ${worst} of 32,768, every frame on the same side of ½`);
    const mean = (a, b) => got.slice(a, b).reduce((s, v) => s + v, 0) / (b - a) / 32768;
    t.ok(mean(469, 618) > 0.9 && mean(219, 406) < 0.15, `the clip's speech heard as voice (${mean(469, 618).toFixed(2)}), the quiet before it not (${mean(219, 406).toFixed(2)})`);
    // the stream: the same sound fed at once or in pieces gives the same scores and signal
    let seed = 3; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32) * 2 - 1;
    const y = Float32Array.from({ length: 44100 * 4 }, (_, i) => (i > 44100 && i < 3 * 44100 ? 0.3 * Math.sin(i * 0.02) * Math.sin(i * 0.0007) : 0) + 0.01 * rnd());
    const run = (sizes) => {
      const v = ss.voice(44100); let i = 0, k = 0, heard = 0;
      while (i < y.length) { const n = Math.min(y.length - i, sizes[k++ % sizes.length]); heard = v.push(y.subarray(i, i + n), n, 1); i += n; }
      heard = v.push(new Float32Array(0), 0, 1, true);
      const r = { scores: v.scores(), sig: v.signal(S.VOICE_LAG), heard }; v.free(); return r;
    };
    const one = run([y.length]), many = run([17, 4096, 1, 999]);
    t.ok(one.scores.length === many.scores.length && one.scores.every((v, i) => v === many.scores[i]) && one.sig.every((v, i) => v === many.sig[i]), `a sound fed at once or in pieces of 1 – 4,096 samples gives the same ${one.scores.length} scores and ${one.sig.length} values`);
    t.ok(Math.abs(one.heard - 4) < 0.001 && one.sig.length === 400, `4 s of sound heard and 400 values of 10 ms (${one.heard.toFixed(4)} s)`);
    // the 10-ms grid: each value the overlap-weighted mean of the 16-ms frames (lag taken off)
    const sc = one.scores, fd = 0.016;
    let gridWorst = 0;
    for (let i = 0; i < one.sig.length; i++) {
      const a = i * 0.01 + S.VOICE_LAG, b = a + 0.01; let s = 0, w = 0;
      for (let k = Math.max(0, Math.floor(a / fd)); k < Math.min(sc.length, Math.ceil(b / fd)); k++) { const o = Math.max(0, Math.min(b, (k + 1) * fd) - Math.max(a, k * fd)); s += o * sc[k]; w += o; }
      gridWorst = Math.max(gridWorst, Math.abs((w ? s / w : 0) - one.sig[i]));
    }
    t.ok(gridWorst < 1e-6, `the 10-ms values are the 16-ms scores weighted by their overlap (worst ${gridWorst.toExponential(1)})`);
  }

  // ------------------------------------------------------------------ the alignment, against ffsubsync's own aligners
  const ep = signal('voice-episode.u8'), cut = signal('voice-cut.u8');
  const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
  const cuesFor = (n) => S.cuesOf(info[n]);
  const span = (n) => { const c = cuesFor(n).filter((x) => x.speech); return Math.max(...c.map((x) => x.end)) - Math.min(...c.map((x) => x.start)); };
  for (const [name, runs] of Object.entries(ref.fft)) {
    const r = ss.align(ep, cuesFor(name), { maxOffset: 60, fixFps: true });
    const allowed = runs.filter(([q]) => q === 1 || Math.abs(q - 1) * span(name) >= 0.5);
    const mism = r.tried.filter(([q, o, s]) => { const f = runs.find(([fq]) => Math.abs(fq - q) < 1e-12); return !f || Math.round(o * 100) !== f[1] || !near(s, f[2]); });
    t.ok(r.tried.length === allowed.length && mism.length === 0, `${name}: each frame-rate ratio tried gives ffsubsync's offset and score (${r.tried.length} ratios; ${mism.length} differ)`);
    const best = allowed.reduce((a, b) => (b[2] > a[2] ? b : a));
    t.ok(near(r.ratio, best[0]) && Math.round(r.offset * 100) === best[1], `${name}: the best of them as ffsubsync picks it — ×${r.ratio.toFixed(6)}, ${r.offset.toFixed(2)} s`);
    const one = ss.align(ep, cuesFor(name), { maxOffset: 60, fixFps: false });
    t.ok(one.tried.length === 1 && Math.round(one.offset * 100) === runs[0][1] && near(one.score, runs[0][2]), `${name} without frame-rate changes: ffsubsync's single-ratio result (${one.offset.toFixed(2)} s)`);
  }
  // the frame-rate guard: 1.001 is not tried on 3 minutes of dialogue
  {
    const r = ss.align(ep, cuesFor('episode.srt'), { maxOffset: 60, fixFps: true });
    t.ok(!r.tried.some(([q]) => Math.abs(q - 24 / 23.976) < 1e-9 || Math.abs(q - 23.976 / 24) < 1e-9) && r.tried.some(([q]) => Math.abs(q - 25 / 23.976) < 1e-9), `24 / 23.976 moves ${span('episode.srt').toFixed(0)} s of dialogue by ${(span('episode.srt') * (24 / 23.976 - 1)).toFixed(2)} s — not tried; 25 / 23.976 is`);
    const long = cuesFor('episode.srt').map((c) => ({ ...c, start: c.start * 40, end: c.start * 40 + (c.end - c.start) }));
    const lr = ss.align(new Float32Array(Math.ceil(long.at(-1).end * 100) + 10).fill(1), long, { maxOffset: 60, fixFps: true });
    t.ok(lr.tried.some(([q]) => Math.abs(q - 24 / 23.976) < 1e-9), 'on two hours of dialogue 24 / 23.976 is tried (7 s of drift)');
  }
  // the cut: one offset cannot fit; ffsubsync's split does
  {
    const g = ss.align(cut, cuesFor('episode.srt'), { maxOffset: 60, fixFps: true, split: true });
    const f1 = ref.cutFft.find(([q]) => q === 1);
    t.ok(g.ratio === 1 && Math.round(g.offset * 100) === f1[1], `the cut episode, one offset: ×1 (ffsubsync takes ×1.001 here — ${ref.cutFft.find(([q]) => Math.abs(q - 24 / 23.976) < 1e-9)[2].toFixed(0)} against ${f1[2].toFixed(0)}: the guard), ${g.offset.toFixed(2)} s`);
    const s1 = ref.cutSplit.find(([q]) => q === 1);
    const off = g.split.offsets.map((o) => Math.round(o * 100));
    t.ok(g.split.ratio === 1 && off.every((o, i) => o === s1[1][i]) && near(g.split.score, s1[2]), `with cuts: every line's offset as ffsubsync's compute_split_offsets gives it (${JSON.stringify(S.segments(g.split.offsets).map(([a, b, o]) => [a + 1, b + 1, +o.toFixed(2)]))})`);
    const w = truth.cut;
    const segs = S.segments(g.split.offsets);
    t.ok(segs.length === 2 && segs[1][0] === w.firstCueAfter && Math.abs(segs[1][2] - segs[0][2] - w.shift) < 0.15, `the cut found where it is: lines ${w.firstCueAfter + 1} on moved ${(segs[1][2] - segs[0][2]).toFixed(2)} s more (truth ${w.shift} s)`);
    t.ok(g.split.after > g.after + 0.05, `with the cut, ${(g.split.after * 100).toFixed(0)} % of the dialogue's time on speech (one offset: ${(g.after * 100).toFixed(0)} %)`);
  }
  // reference subtitles in another language
  {
    const frCues = cuesFor('fr.srt');
    const rs = ss.refSignal(frCues);
    const runs = []; for (let i = 0; i < rs.length; i++) if ((rs[i] > 0) !== (i > 0 && rs[i - 1] > 0)) runs.push(i);
    if (rs.length && rs.at(-1) > 0) runs.push(rs.length);
    t.eq(runs, ref.frSignal, 'reference subtitles become a signal where ffsubsync puts their dialogue');
    for (const [name, want] of Object.entries(ref.subsRef)) {
      const r = ss.align(rs, cuesFor(name), { maxOffset: 60, fixFps: true, subsRef: true });
      const best = want.runs.filter(([q]) => q === 1 || Math.abs(q - 1) * span(name) >= 0.5).reduce((a, b) => (b[2] > a[2] ? b : a));
      // against subtitles the scores are whole numbers: where several offsets in a row tie, ffsubsync takes the first and we
      // the middle — the score is the same, the offset within the run
      let ties = 0;
      const mism = r.tried.filter(([q, o, s]) => {
        const f = want.runs.find(([fq]) => Math.abs(fq - q) < 1e-9);
        if (!f || !near(s, f[2])) return true;
        if (Math.round(o * 100) !== f[1]) ties++;
        return false;
      });
      t.ok(mism.length === 0 && near(r.ratio, best[0]) && Math.abs(r.offset * 100 - best[1]) <= 30, `${name} against fr.srt: ffsubsync's scores at every ratio, the spans' ratio ${want.inferred.toFixed(6)} among them (${ties} ties, taken at their middle) — ×${r.ratio.toFixed(6)}, ${r.offset.toFixed(2)} s`);
    }
  }

  // ------------------------------------------------------------------ against the truth: where the speech is
  for (const name of ['episode.srt', 'late.srt', 'pal.srt', 'early-cp1252.srt', 'utf16.srt', 'episode.vtt', 'episode.ass', 'episode.sbv', 'episode.sub']) {
    const cues = cuesFor(name);
    const r = ss.align(ep, cues, { maxOffset: 60, fixFps: true });
    let err = 0, n = 0, k = 0;
    cues.forEach((c) => { if (!c.shown) return; const i = k++; if (!speechCues[i].speech || (name === 'early-cp1252.srt' && i === 0)) return; err += Math.abs(c.start * r.ratio + r.offset - speechCues[i].start); n++; });
    t.ok(err / n < 0.1, `${name} lined up: its lines within ${(err / n * 1000).toFixed(0)} ms of where they belong on average (×${r.ratio.toFixed(4)} ${S.shiftWords(r.offset)})`);
    t.ok(r.after >= 0.6 && r.after >= r.before - 0.02, `${name}: ${(r.before * 100).toFixed(1)} % → ${(r.after * 100).toFixed(1)} % of the dialogue's time on speech`);
  }
  t.ok(Math.abs(ss.align(ep, cuesFor('pal.srt'), { maxOffset: 60, fixFps: true }).ratio - 23.976 / 25) < 1e-9, 'the PAL-speed file found at 23.976 / 25');

  // ------------------------------------------------------------------ refusals
  const refuse = (f) => { try { f(); return null; } catch (e) { return String(e.message); } };
  const noSpeech = cuesFor('episode.srt').map((c) => ({ ...c, speech: false }));
  t.ok(/dialogue/.test(refuse(() => ss.align(ep, noSpeech, { maxOffset: 60 })) || ''), 'subtitles with only sounds and music: said');
  t.ok(/No speech/.test(refuse(() => ss.align(new Float32Array(20000), cuesFor('episode.srt'), { maxOffset: 60 })) || ''), 'a sound without speech: said');

  // ------------------------------------------------------------------ the whole pipeline, where FFmpeg can decode the fixtures
  if (have('ffmpeg')) {
    for (const [file, rate, sigName] of [['episode.mp4', 48000, 'voice-episode.u8'], ['episode-cut.m4a', 44100, 'voice-cut.u8']]) {
      const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', new URL(file, FXDIR).pathname, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-acodec', 'pcm_f32le', '-'], { maxBuffer: 1 << 28 });
      const ch = 1;
      const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
      const v = ss.voice(rate); const t0 = Date.now();
      for (let i = 0; i < x.length; i += 8192) { const c = x.subarray(i, Math.min(x.length, i + 8192)); v.push(c, c.length / ch, ch); }
      v.push(new Float32Array(0), 0, ch, true);
      const sig = v.signal(S.VOICE_LAG); v.free(); const ms = Date.now() - t0;
      const want = signal(sigName);
      const n = Math.min(sig.length, want.length);
      let agree = 0; for (let i = 0; i < n; i++) agree += (sig[i] >= 0.5) === (want[i] >= 0.5);
      t.ok(Math.abs(sig.length - want.length) <= 2 && agree / n > 0.97, `${file}: decoded at ${rate} Hz and scored here — ${(agree / n * 100).toFixed(1)} % of the 10-ms values agree with the reference made through FFmpeg's resampler (${(x.length / rate).toFixed(0)} s in ${ms} ms)`);
      if (file === 'episode-cut.m4a') {
        const g = ss.align(sig, cuesFor('episode.srt'), { maxOffset: 60, fixFps: true, split: true });
        const segs = S.segments(g.split.offsets);
        t.ok(segs.length === 2 && segs[1][0] === truth.cut.firstCueAfter && Math.abs(segs[1][2] - segs[0][2] - truth.cut.shift) < 0.15, `the cut found from this pipeline's own signal too (${JSON.stringify(segs.map(([a, b, o]) => [a + 1, b + 1, +o.toFixed(2)]))})`);
      }
    }
  } else t.ok(true, 'native FFmpeg not installed — the decoded pipeline was not run (apt install ffmpeg)');
};
