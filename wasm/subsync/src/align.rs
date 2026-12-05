//! Subtitles lined up with the speech: ffsubsync's method (ffsubsync 0.5.1, MIT — aligners.py, split_aligner.py,
//! speech_transformers.py), ported. Both sides become signals of 100 samples a second: the reference is where someone speaks (a
//! voice detector's probability, or another subtitle file's cues), the subtitles are where their lines of dialogue stand (a
//! line that is only a sound — [Door slams], ♪ — is no speech; cues longer than 10 s count as 10 s). Each is mapped to −1 … 1,
//! and their cross-correlation, by FFT, gives for every offset how well they agree; the best offset within the limit wins. The
//! subtitles are also tried stretched by the ratios of the usual frame rates (24 / 23.976, 25 / 23.976, 25 / 24 and their
//! inverses — a film's subtitles on a PAL release, or the other way round), and, against a subtitle file, by the ratio of the
//! two files' spans; the best score of all wins.
//!
//! Cuts — an advert break, a scene put in or taken out —: alass's idea as ffsubsync 0.5.1 has it (split_aligner.py): every
//! cue may take its own offset, but each change of offset between two cues costs a penalty (5 s of overlap); dynamic
//! programming finds the offsets that overlap the speech most, less the penalties. Ours beside the port: the reference's
//! probabilities are read as speech from 0.5 (ffsubsync's split takes anything above 0 — its voice detectors give 0 or 1),
//! and the back-pointers are kept as a bit a cue and offset (ffsubsync keeps an int64).
use realfft::RealFftPlanner;

pub const RATE: f64 = 100.0;
const MAX_CUE: f64 = 10.0;
pub const RATIOS: [f64; 3] = [24.0 / 23.976, 25.0 / 23.976, 25.0 / 24.0];

#[derive(Clone, Copy)]
pub struct CueIn { pub start: f64, pub end: f64, pub speech: bool }

/// A cue's start and end as ffsubsync holds them at a frame-rate ratio, in seconds: whole microseconds (its times are Python
/// timedeltas), the end held within MAX_CUE of the start (its parser), each scaled by the ratio and rounded to the microsecond,
/// half to even (its SubtitleScaler: timedelta(seconds=t × ratio)). The page's times have at most six decimals (the parser
/// writes them so), so × 10⁶ rounded gives the microseconds back.
fn us_times(c: &CueIn, ratio: f64) -> (f64, f64) {
    let s0 = (c.start * 1e6).round();
    let e0 = (c.end * 1e6).round().min(s0 + MAX_CUE * 1e6);
    let (s, e) = if ratio == 1.0 { (s0, e0) } else { ((s0 / 1e6 * ratio * 1e6).round_ties_even(), (e0 / 1e6 * ratio * 1e6).round_ties_even()) };
    (s / 1e6, e / 1e6)
}

/// the subtitles' speech signal at a frame-rate ratio: 100 samples a second, min(1 / ratio, 1) where a line of dialogue stands
/// (SubtitleSpeechTransformer: the start and the length each rounded to a sample, half to even as Python rounds)
fn sub_signal(cues: &[CueIn], ratio: f64) -> Vec<f64> {
    let mut max_t: f64 = 0.0;
    for c in cues { max_t = max_t.max(us_times(c, ratio).1); }
    let n = (max_t * RATE) as usize + 2;
    let mut s = vec![0.0; n];
    let v = (1.0 / ratio).min(1.0);
    for c in cues {
        if !c.speech { continue; }
        let (st, en) = us_times(c, ratio);
        let a = (st * RATE).round_ties_even();
        if a < 0.0 { continue; }   // a cue before 0:00 (it cannot be placed on the signal; ffsubsync's parser drops it)
        let b = a + ((en - st) * RATE).round_ties_even();
        if b <= a { continue; }
        for x in s.iter_mut().take((b as usize).min(n)).skip(a as usize) { *x = v; }
    }
    s
}

/// where the first and last speech stand in a signal (> 0.5): the span ffsubsync compares two subtitle files' lengths by
fn span(s: &[f64]) -> Option<usize> {
    let first = s.iter().position(|&x| x > 0.5)?;
    let last = s.iter().rposition(|&x| x > 0.5)?;
    Some(last - first)
}

/// FFTAligner: the best offset (samples; the subtitles' sample j stands on the reference's j + offset) within ±max, and its score
fn fft_align(reference: &[f64], sub: &[f64], max: Option<usize>) -> Option<(f64, i64)> {
    if reference.is_empty() || sub.is_empty() { return None; }
    let (r, s) = (reference.len(), sub.len());
    let n = (r + s).next_power_of_two();
    let mut planner = RealFftPlanner::<f64>::new();
    let fwd = planner.plan_fft_forward(n);
    let inv = planner.plan_fft_inverse(n);
    // a = [0 … 0, 2·sub − 1] (the subtitles at the end), b = reverse([2·ref − 1, 0 … 0])
    let mut a = vec![0.0; n];
    for (i, &x) in sub.iter().enumerate() { a[n - s + i] = 2.0 * x - 1.0; }
    let mut b = vec![0.0; n];
    for (i, &x) in reference.iter().enumerate() { b[n - 1 - i] = 2.0 * x - 1.0; }
    let mut fa = fwd.make_output_vec();
    let mut fb = fwd.make_output_vec();
    fwd.process(&mut a, &mut fa).ok()?;
    fwd.process(&mut b, &mut fb).ok()?;
    for (x, y) in fa.iter_mut().zip(fb.iter()) { *x *= *y; }
    // the imaginary parts of the first and last bins are zero for a real signal; realfft refuses others
    fa[0].im = 0.0;
    let last = fa.len() - 1;
    fa[last].im = 0.0;
    let mut c = inv.make_output_vec();
    inv.process(&mut fa, &mut c).ok()?;
    let scale = 1.0 / n as f64;
    // offset = n − 1 − index − s; only |offset| < max (ffsubsync: indexes in [n − 1 − s − max, n − 1 − s + max))
    let (lo, hi) = match max {
        Some(m) => ((n as i64 - 1 - s as i64 - m as i64).max(0) as usize, ((n as i64 - 1 - s as i64 + m as i64).max(0) as usize).min(n)),
        None => (0, n),
    };
    let mut best = (f64::NEG_INFINITY, 0usize);
    for (i, &v) in c.iter().enumerate().take(hi).skip(lo) { let v = v * scale; if v > best.0 { best = (v, i); } }
    if !best.0.is_finite() { return None; }
    // Ours beside the port: several offsets in a row can score the same — against reference subtitles the scores are whole
    // numbers, and a line that fits inside a longer one fits at every offset that keeps it inside. ffsubsync takes the first
    // (its float noise decides which); the middle of the run is the fit that leaves the most room on both sides.
    let tol = 1e-9 * best.0.abs().max(1.0);
    let (mut a0, mut a1) = (best.1, best.1);
    while a0 > lo && (c[a0 - 1] * scale - best.0).abs() <= tol { a0 -= 1; }
    while a1 + 1 < hi && (c[a1 + 1] * scale - best.0).abs() <= tol { a1 += 1; }
    let mid = (a0 + a1) / 2;
    Some((best.0, n as i64 - 1 - mid as i64 - s as i64))
}

pub struct Global { pub ratio: f64, pub offset: f64, pub score: f64, pub tried: Vec<(f64, f64, f64)> }

/// MaxScoreAligner over the ratios: the best (ratio, offset in s, score). `subs_ref`: the reference is a subtitle file (its span's
/// ratio is tried too, as ffsubsync does).
/// A frame-rate ratio is worth trying only where it moves the dialogue by half a second and more from its first line to its last:
/// 24 / 23.976 (1.001) does over a film (7 s in two hours) but not over three minutes, where its best offset can score a little
/// above the right one by chance (measured: an episode of 3 min with a cut lined up at 1.001).
pub const MIN_DRIFT: f64 = 0.5;

fn dialogue_span(cues: &[CueIn]) -> f64 {
    let (mut a, mut b) = (f64::INFINITY, f64::NEG_INFINITY);
    for c in cues.iter().filter(|c| c.speech) { a = a.min(c.start); b = b.max(c.end); }
    if b > a { b - a } else { 0.0 }
}

/// The ratios to try: 1, and with `fix_fps` the usual frame-rate ratios (and, against reference subtitles, the ratio of the two
/// spans) where they move the dialogue by MIN_DRIFT and more.
pub fn ratios_for(reference: &[f64], cues: &[CueIn], fix_fps: bool, subs_ref: bool) -> Vec<f64> {
    let mut ratios = vec![1.0];
    if !fix_fps { return ratios; }
    let mut cand: Vec<f64> = Vec::new();
    for r in RATIOS { cand.push(r); }
    for r in RATIOS { cand.push(1.0 / r); }
    if subs_ref {
        if let (Some(a), Some(b)) = (span(reference), span(&sub_signal(cues, 1.0))) {
            if b > 0 { let r = a as f64 / b as f64; if r > 0.5 && r < 2.0 { cand.push(r); } }
        }
    }
    let d = dialogue_span(cues);
    for r in cand {
        if (r - 1.0).abs() * d >= MIN_DRIFT && !ratios.iter().any(|&x: &f64| (x - r).abs() < 1e-12) { ratios.push(r); }
    }
    ratios
}

pub fn global(reference: &[f64], cues: &[CueIn], max_offset: f64, fix_fps: bool, subs_ref: bool) -> Option<Global> {
    let max = (max_offset * RATE).abs() as usize;
    let ratios = ratios_for(reference, cues, fix_fps, subs_ref);
    let mut tried = Vec::new();
    let mut best: Option<(f64, i64, f64)> = None;
    for &ratio in &ratios {
        let sub = sub_signal(cues, ratio);
        if let Some((score, off)) = fft_align(reference, &sub, Some(max)) {
            if off.unsigned_abs() as usize > max { continue; }
            tried.push((ratio, off as f64 / RATE, score));
            if best.map_or(true, |b| score > b.0) { best = Some((score, off, ratio)); }
        }
    }
    let (score, off, ratio) = best?;
    Some(Global { ratio, offset: off as f64 / RATE, score, tried })
}

pub struct Split { pub offsets: Vec<f64>, pub score: f64, pub ratio: f64 }

/// compute_split_offsets: an offset for every cue (s), at the given ratio, with a split penalty (s of overlap) and the edge term
pub fn split(reference: &[f64], cues: &[CueIn], ratio: f64, max_offset: f64, split_penalty: f64, length_penalty: f64) -> (Vec<f64>, f64) {
    let n = cues.len();
    if n == 0 { return (vec![], 0.0); }
    const GUARD: f64 = 200.0;
    let max = (max_offset * RATE).abs() as usize;
    let n_off = 2 * max + 1;
    let pad = max + GUARD as usize + 2;
    // the prefix sum of the reference (speech from 0.5), padded at both ends
    let mut padded = Vec::with_capacity(reference.len() + 2 * pad + 1);
    padded.extend(std::iter::repeat(0.0).take(pad));
    let mut acc = 0.0;
    padded.push(0.0);
    for &x in reference { if x >= 0.5 { acc += 1.0; } padded.push(acc); }
    padded.extend(std::iter::repeat(acc).take(pad));
    let max_pos = (padded.len() - 1) as f64;
    let interp = |pos: f64| -> f64 {
        let pos = pos.clamp(0.0, max_pos);
        let lo = (pos.floor() as usize).min(padded.len() - 2);
        let f = pos - lo as f64;
        padded[lo] * (1.0 - f) + padded[lo + 1] * f
    };
    // _cue_sample_bounds: the start in samples, and the end as the start plus the length (not rounded)
    let (starts, ends): (Vec<f64>, Vec<f64>) = cues.iter().map(|c| { let (a, b) = us_times(c, ratio); (a * RATE, a * RATE + (b - a) * RATE) }).unzip();
    let pen = split_penalty * RATE;
    let rating = |i: usize, row: &mut Vec<f64>| {
        row.clear();
        if !cues[i].speech { row.resize(n_off, 0.0); return; }
        let guard = (ends[i] - starts[i]).min(GUARD);
        for k in 0..n_off {
            let o = k as f64 - max as f64;
            let sp = starts[i] + o + pad as f64;
            let ep = ends[i] + o + pad as f64;
            let (cs, ce) = (interp(sp), interp(ep));
            let mut v = ce - cs;
            if length_penalty != 0.0 && guard > 0.0 {
                let gl = cs - interp(sp - guard);
                let gr = interp(ep + guard) - ce;
                v -= length_penalty * (gl + gr);
            }
            row.push(v);
        }
    };
    let words = (n_off + 63) / 64;
    let mut jumped = vec![0u64; n * words];
    let mut from = vec![0usize; n];
    let mut row = Vec::with_capacity(n_off);
    rating(0, &mut row);
    let mut dp = row.clone();
    for i in 1..n {
        let (mut bi, mut bv) = (0, f64::NEG_INFINITY);
        for (k, &v) in dp.iter().enumerate() { if v > bv { bv = v; bi = k; } }
        let jump = bv - pen;
        from[i] = bi;
        rating(i, &mut row);
        for k in 0..n_off {
            if jump > dp[k] { dp[k] = row[k] + jump; jumped[i * words + k / 64] |= 1 << (k % 64); } else { dp[k] += row[k]; }
        }
    }
    let (mut cur, mut total) = (0, f64::NEG_INFINITY);
    for (k, &v) in dp.iter().enumerate() { if v > total { total = v; cur = k; } }
    let mut idx = vec![0usize; n];
    for i in (0..n).rev() {
        idx[i] = cur;
        if i > 0 && jumped[i * words + cur / 64] >> (cur % 64) & 1 == 1 { cur = from[i]; }
    }
    (idx.iter().map(|&k| (k as f64 - max as f64) / RATE).collect(), total)
}

/// the split at every ratio tried; the best score wins (ffsubsync: "joint framerate + split search")
pub fn split_best(reference: &[f64], cues: &[CueIn], ratios: &[f64], max_offset: f64, split_penalty: f64, length_penalty: f64) -> Split {
    let mut best = Split { offsets: vec![], score: f64::NEG_INFINITY, ratio: 1.0 };
    for &r in ratios {
        let (o, s) = split(reference, cues, r, max_offset, split_penalty, length_penalty);
        if s > best.score { best = Split { offsets: o, score: s, ratio: r }; }
    }
    best
}

/// the share of the dialogue's time (cues moved by t·ratio + offset[i]) that lands on speech (reference ≥ 0.5)
pub fn on_speech(reference: &[f64], cues: &[CueIn], ratio: f64, offsets: &dyn Fn(usize) -> f64) -> f64 {
    let (mut on, mut all) = (0.0, 0.0);
    for (i, c) in cues.iter().enumerate() {
        if !c.speech { continue; }
        let a = ((c.start * ratio + offsets(i)) * RATE).round() as i64;
        let b = ((c.end * ratio + offsets(i)) * RATE).round() as i64;
        for k in a..b {
            all += 1.0;
            if k >= 0 && (k as usize) < reference.len() && reference[k as usize] >= 0.5 { on += 1.0; }
        }
    }
    if all > 0.0 { on / all } else { 0.0 }
}

/// a reference signal from subtitle cues (another file in sync): 1 where a line of dialogue stands
pub fn cue_signal(cues: &[CueIn]) -> Vec<f64> {
    let s = sub_signal(cues, 1.0);
    s.into_iter().map(|x| if x > 0.0 { 1.0 } else { 0.0 }).collect()
}
