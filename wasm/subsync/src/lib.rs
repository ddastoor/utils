//! SuperUtils subtitle engine (wasm32-wasip1) for the Subtitle Sync tab.
//!
//!   ss_parse(file, len, fps) → 0, JSON in ss_out_ptr() / ss_out_len(), the text it was read from in ss_buf_ptr() / ss_buf_len():
//!     { format, label, fileLabel, bom, utf16, crlf, fps, fpsDeclared, warnings, cues: [[start, end, kind, textFrom, textTo], …] }
//!     (an error: 1, and its words in the out buffer)
//!   ss_write(file, len, fps, times, n) → 0, the new file in the out buffer (times: 2 × cues seconds); ss_clamped() the times put
//!     at 0:00 because they would have come before it
//!   ss_align(reference, nref, cues, ncues, maxOffset, flags, splitPenalty, lengthPenalty) → 0, JSON:
//!     { ratio, offset, score, tried: [[ratio, offset, score], …], before, after, split?: { ratio, score, offsets: [...] } }
//!     reference: 100 samples a second (a voice probability, or 0 / 1); cues: start, end, speech (1 / 0) — 3 doubles a cue
//!     flags: 1 the reference is subtitles · 2 fix frame rates · 4 find cuts (split) · 8 read the reference as speech from 0.5
//!   ss_rs_new(inRate, outRate, gain) → a resampler; ss_rs_push(h, planar, frames, ch, last) → samples out, ss_rs_ptr(h); ss_rs_free(h)
//!   ss_vad_new(inRate) → a voice detector (Earshot); ss_vad_push(h, planar, frames, ch, last) → the seconds heard so far;
//!     ss_vad_signal(h, lag) → n values every 10 ms in ss_vad_ptr(h); ss_vad_scores(h) → the 16-ms frames' scores in ss_vad_ptr(h);
//!     ss_vad_free(h)
//!   ss_vad_frames(p, n) → Earshot's scores of n floats of 16-kHz sound, 256 a frame (the tests' way in), in ss_f32_ptr()
//!   ss_ref_signal(cues, n) → reference subtitles as a signal (1 where a line of dialogue stands, 100 samples a second) in ss_f32_ptr()
mod align;
mod formats;
mod json;
mod resample;
mod vad;

use std::cell::RefCell;

thread_local! {
    static OUT: RefCell<Vec<u8>> = RefCell::new(Vec::new());
    static BUF: RefCell<Vec<u8>> = RefCell::new(Vec::new());
    static CLAMPED: RefCell<usize> = RefCell::new(0);
    static RS: RefCell<Vec<Option<resample::Resampler>>> = RefCell::new(Vec::new());
    static VADS: RefCell<Vec<Option<(vad::Vad, Vec<f32>)>>> = RefCell::new(Vec::new());
    static F32: RefCell<Vec<f32>> = RefCell::new(Vec::new());
}

fn out(v: Vec<u8>) { OUT.with(|o| *o.borrow_mut() = v); }
fn fail(m: &str) -> i32 { out(m.as_bytes().to_vec()); 1 }

#[no_mangle] pub extern "C" fn ss_alloc(n: usize) -> *mut u8 { let mut v = Vec::<u8>::with_capacity(n.max(1)); let p = v.as_mut_ptr(); std::mem::forget(v); p }
#[no_mangle] pub unsafe extern "C" fn ss_free(p: *mut u8, n: usize) { drop(Vec::from_raw_parts(p, 0, n.max(1))); }
#[no_mangle] pub extern "C" fn ss_out_ptr() -> *const u8 { OUT.with(|o| o.borrow().as_ptr()) }
#[no_mangle] pub extern "C" fn ss_out_len() -> usize { OUT.with(|o| o.borrow().len()) }
#[no_mangle] pub extern "C" fn ss_buf_ptr() -> *const u8 { BUF.with(|o| o.borrow().as_ptr()) }
#[no_mangle] pub extern "C" fn ss_buf_len() -> usize { BUF.with(|o| o.borrow().len()) }
#[no_mangle] pub extern "C" fn ss_clamped() -> usize { CLAMPED.with(|c| *c.borrow()) }

/// # Safety: `p` points at `n` bytes
#[no_mangle]
pub unsafe extern "C" fn ss_parse(p: *const u8, n: usize, fps: f64) -> i32 {
    let file = std::slice::from_raw_parts(p, n);
    match formats::parse(file, fps) {
        Ok(parsed) => {
            out(formats::to_json(&parsed).into_bytes());
            BUF.with(|b| *b.borrow_mut() = parsed.buf);
            0
        }
        Err(m) => fail(&m),
    }
}

/// # Safety: `p` points at `n` bytes, `t` at `nt` doubles
#[no_mangle]
pub unsafe extern "C" fn ss_write(p: *const u8, n: usize, fps: f64, t: *const f64, nt: usize) -> i32 {
    let file = std::slice::from_raw_parts(p, n);
    let times = std::slice::from_raw_parts(t, nt);
    let parsed = match formats::parse(file, fps) { Ok(x) => x, Err(m) => return fail(&m) };
    match formats::write(&parsed, times) {
        Ok((bytes, clamped)) => { CLAMPED.with(|c| *c.borrow_mut() = clamped); out(bytes); 0 }
        Err(m) => fail(&m),
    }
}

/// # Safety: `r` points at `nr` floats, `c` at 3 × `nc` doubles
#[no_mangle]
pub unsafe extern "C" fn ss_align(r: *const f32, nr: usize, c: *const f64, nc: usize, max_offset: f64, flags: u32, split_penalty: f64, length_penalty: f64) -> i32 {
    let raw = std::slice::from_raw_parts(r, nr);
    let cs = std::slice::from_raw_parts(c, nc * 3);
    let cues: Vec<align::CueIn> = (0..nc).map(|i| align::CueIn { start: cs[3 * i], end: cs[3 * i + 1], speech: cs[3 * i + 2] != 0.0 }).collect();
    let subs_ref = flags & 1 != 0;
    let fix = flags & 2 != 0;
    let hard = flags & 8 != 0;
    let reference: Vec<f64> = raw.iter().map(|&x| { let x = x as f64; if hard { if x >= 0.5 { 1.0 } else { 0.0 } } else { x.clamp(0.0, 1.0) } }).collect();
    if !cues.iter().any(|c| c.speech) { return fail("The subtitles have no line of dialogue to line up (only sounds and music)."); }
    if !reference.iter().any(|&x| x >= 0.5) { return fail(if subs_ref { "The reference subtitles have no line of dialogue." } else { "No speech was heard in the sound." }); }
    let g = match align::global(&reference, &cues, max_offset, fix, subs_ref) { Some(g) => g, None => return fail("The two could not be lined up.") };
    let mut j = json::Json::obj();
    j.num("ratio", g.ratio);
    j.num("offset", g.offset);
    j.num("score", g.score);
    let tried: Vec<String> = g.tried.iter().map(|(r, o, s)| format!("[{},{},{}]", json::num(*r), json::num(*o), json::num(*s))).collect();
    j.raw("tried", &format!("[{}]", tried.join(",")));
    j.num("before", align::on_speech(&reference, &cues, 1.0, &|_| 0.0));
    j.num("after", align::on_speech(&reference, &cues, g.ratio, &|_| g.offset));
    if flags & 4 != 0 {
        let mut ratios = align::ratios_for(&reference, &cues, fix, subs_ref);
        if !ratios.iter().any(|&x| (x - g.ratio).abs() < 1e-12) { ratios.push(g.ratio); }
        let s = align::split_best(&reference, &cues, &ratios, max_offset, split_penalty, length_penalty);
        let mut k = json::Json::obj();
        k.num("ratio", s.ratio);
        k.num("score", s.score);
        k.raw("offsets", &format!("[{}]", s.offsets.iter().map(|&x| json::num(x)).collect::<Vec<_>>().join(",")));
        let offs = s.offsets.clone();
        k.num("after", align::on_speech(&reference, &cues, s.ratio, &|i| offs[i]));
        j.raw("split", &k.end());
    }
    out(j.end().into_bytes());
    0
}

#[no_mangle]
pub extern "C" fn ss_rs_new(in_rate: f64, out_rate: f64, gain: f64) -> u32 {
    RS.with(|r| {
        let mut r = r.borrow_mut();
        let x = resample::Resampler::new(in_rate, out_rate, if gain > 0.0 { gain } else { 1.0 });
        if let Some(i) = r.iter().position(|v| v.is_none()) { r[i] = Some(x); i as u32 + 1 } else { r.push(Some(x)); r.len() as u32 }
    })
}

/// # Safety: `p` points at `frames × ch` floats
#[no_mangle]
pub unsafe extern "C" fn ss_rs_push(h: u32, p: *const f32, frames: usize, ch: usize, last: u32) -> usize {
    let x = if frames * ch > 0 { std::slice::from_raw_parts(p, frames * ch) } else { &[] };
    RS.with(|r| match r.borrow_mut().get_mut(h as usize - 1).and_then(|v| v.as_mut()) { Some(s) => { s.push(x, frames, ch, last != 0); s.out.len() } None => 0 })
}

#[no_mangle]
pub extern "C" fn ss_rs_ptr(h: u32) -> *const f32 {
    RS.with(|r| r.borrow().get(h as usize - 1).and_then(|v| v.as_ref()).map_or(std::ptr::null(), |s| s.out.as_ptr()))
}

#[no_mangle]
pub extern "C" fn ss_rs_free(h: u32) { RS.with(|r| { if let Some(v) = r.borrow_mut().get_mut(h as usize - 1) { *v = None; } }); }

#[no_mangle]
pub extern "C" fn ss_vad_new(in_rate: f64) -> u32 {
    VADS.with(|r| {
        let mut r = r.borrow_mut();
        let x = Some((vad::Vad::new(in_rate), Vec::new()));
        if let Some(i) = r.iter().position(|v| v.is_none()) { r[i] = x; i as u32 + 1 } else { r.push(x); r.len() as u32 }
    })
}

fn with_vad<T>(h: u32, d: T, f: impl FnOnce(&mut (vad::Vad, Vec<f32>)) -> T) -> T {
    VADS.with(|r| match r.borrow_mut().get_mut((h as usize).wrapping_sub(1)).and_then(|v| v.as_mut()) { Some(v) => f(v), None => d })
}

/// # Safety: `p` points at `frames × ch` floats
#[no_mangle]
pub unsafe extern "C" fn ss_vad_push(h: u32, p: *const f32, frames: usize, ch: usize, last: u32) -> f64 {
    let x = if frames * ch > 0 { std::slice::from_raw_parts(p, frames * ch) } else { &[] };
    with_vad(h, -1.0, |v| { v.0.push(x, frames, ch, last != 0); v.0.fed16 as f64 / earshot::SAMPLE_RATE as f64 })
}

#[no_mangle]
pub extern "C" fn ss_vad_signal(h: u32, lag: f64) -> usize { with_vad(h, 0, |v| { v.1 = v.0.at_100hz(lag); v.1.len() }) }

#[no_mangle]
pub extern "C" fn ss_vad_scores(h: u32) -> usize { with_vad(h, 0, |v| { v.1 = v.0.scores.clone(); v.1.len() }) }

#[no_mangle]
pub extern "C" fn ss_vad_ptr(h: u32) -> *const f32 { with_vad(h, std::ptr::null(), |v| v.1.as_ptr()) }

#[no_mangle]
pub extern "C" fn ss_vad_free(h: u32) { VADS.with(|r| { if let Some(v) = r.borrow_mut().get_mut((h as usize).wrapping_sub(1)) { *v = None; } }); }

/// # Safety: `p` points at `n` floats
#[no_mangle]
pub unsafe extern "C" fn ss_vad_frames(p: *const f32, n: usize) -> usize {
    let x = std::slice::from_raw_parts(p, n);
    let mut det = earshot::Detector::default_boxed();
    let s: Vec<f32> = x.chunks_exact(earshot::FRAME_SIZE).map(|f| det.predict(f).as_f32()).collect();
    let k = s.len();
    F32.with(|o| *o.borrow_mut() = s);
    k
}

#[no_mangle]
pub extern "C" fn ss_f32_ptr() -> *const f32 { F32.with(|o| o.borrow().as_ptr()) }

/// # Safety: `c` points at 3 × `nc` doubles (start, end, speech)
#[no_mangle]
pub unsafe extern "C" fn ss_ref_signal(c: *const f64, nc: usize) -> usize {
    let cs = std::slice::from_raw_parts(c, nc * 3);
    let cues: Vec<align::CueIn> = (0..nc).map(|i| align::CueIn { start: cs[3 * i], end: cs[3 * i + 1], speech: cs[3 * i + 2] != 0.0 }).collect();
    let s: Vec<f32> = align::cue_signal(&cues).into_iter().map(|x| x as f32).collect();
    let k = s.len();
    F32.with(|o| *o.borrow_mut() = s);
    k
}
