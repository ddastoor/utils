//! Subtitle files read on their own bytes, and written back with only their times changed.
//!
//! Five formats: SubRip (.srt), WebVTT (.vtt), Advanced SubStation Alpha / SubStation Alpha (.ass, .ssa), YouTube's SubViewer
//! (.sbv) and MicroDVD (.sub, frames). Each cue's times are read with the place in the file where each is written; writing puts
//! the new times in those places, in the format's own way of writing them (its separator, the width of its hours, centiseconds
//! in ASS, frames in MicroDVD), and copies every other byte as it was — the text, its markup, styles, comments, notes, line
//! ends, the byte-order mark. Files in Windows-1252 or any other encoding that keeps ASCII as ASCII are read and written on
//! their bytes (a time is ASCII); UTF-16 is turned into UTF-8 to be read and back into UTF-16 to be written.
use crate::json::Json;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Format { Srt, Vtt, Ass, Sbv, MicroDvd }
impl Format {
    pub fn name(self) -> &'static str {
        match self { Format::Srt => "srt", Format::Vtt => "vtt", Format::Ass => "ass", Format::Sbv => "sbv", Format::MicroDvd => "sub" }
    }
}

/// How a time is written where it stands, so that the new one is written the same way.
#[derive(Clone, Copy, Debug)]
pub enum Style {
    /// h:mm:ss + a separator and `frac` digits (SRT, SBV, VTT, ASS); `hw` the width of the hours (0: no hours — VTT's mm:ss.ttt)
    Clock { hw: u8, sep: u8, frac: u8 },
    /// a frame number (MicroDVD)
    Frame,
}

#[derive(Clone, Debug)]
pub struct Field {
    pub a: usize,
    pub b: usize,
    /// 0 the start, 1 the end, 2 a time inside the cue's text (WebVTT's karaoke timestamps)
    pub which: u8,
    pub style: Style,
    pub value: f64,
}

#[derive(Clone, Debug)]
pub struct Cue {
    pub start: f64,
    pub end: f64,
    /// 0 shown; 1 not shown (an ASS comment, a picture or sound event) — its times move with the others
    pub kind: u8,
    /// the bytes of its text as written (markup included), in the parsed buffer
    pub text: (usize, usize),
    pub fields: Vec<Field>,
}

pub struct Parsed {
    pub format: Format,
    /// the encoding the parsed buffer's text is in (for the page's TextDecoder)
    pub label: &'static str,
    /// the file's own encoding
    pub file_label: &'static str,
    pub bom: usize,
    /// Some(little-endian?) when the file is UTF-16 (the buffer is then its UTF-8 copy)
    pub utf16: Option<bool>,
    pub crlf: bool,
    pub fps: f64,
    pub fps_declared: bool,
    pub buf: Vec<u8>,
    pub cues: Vec<Cue>,
    pub warnings: Vec<String>,
}

// ------------------------------------------------------------------ encodings
fn sniff(b: &[u8]) -> (usize, Option<bool>, &'static str) {
    if b.starts_with(&[0xEF, 0xBB, 0xBF]) { return (3, None, "utf-8"); }
    if b.starts_with(&[0xFF, 0xFE]) { return (2, Some(true), "utf-16le"); }
    if b.starts_with(&[0xFE, 0xFF]) { return (2, Some(false), "utf-16be"); }
    // UTF-16 without a mark: ASCII's zero bytes on one side
    let n = b.len().min(4000) & !1;
    if n >= 8 {
        let (mut ze, mut zo) = (0, 0);
        for i in (0..n).step_by(2) { if b[i] == 0 { ze += 1; } if b[i + 1] == 0 { zo += 1; } }
        let half = n / 2;
        if zo * 10 > half * 6 && ze * 10 < half { return (0, Some(true), "utf-16le"); }
        if ze * 10 > half * 6 && zo * 10 < half { return (0, Some(false), "utf-16be"); }
    }
    if std::str::from_utf8(b).is_ok() { return (0, None, "utf-8"); }
    let mut d = chardetng::EncodingDetector::new(chardetng::Iso2022JpDetection::Deny);
    d.feed(b, true);
    let e = d.guess(None, chardetng::Utf8Detection::Deny);
    (0, None, label_of(e))
}

/// encoding_rs's names as the WHATWG labels a TextDecoder takes
fn label_of(e: &'static encoding_rs::Encoding) -> &'static str {
    let n = e.name();
    // the names are WHATWG's canonical names already; leak-free mapping to &'static str
    match n {
        "UTF-8" => "utf-8", "windows-1252" => "windows-1252", "windows-1250" => "windows-1250", "windows-1251" => "windows-1251",
        "windows-1253" => "windows-1253", "windows-1254" => "windows-1254", "windows-1255" => "windows-1255",
        "windows-1256" => "windows-1256", "windows-1257" => "windows-1257", "windows-1258" => "windows-1258",
        "windows-874" => "windows-874", "ISO-8859-2" => "iso-8859-2", "ISO-8859-4" => "iso-8859-4", "ISO-8859-5" => "iso-8859-5",
        "ISO-8859-6" => "iso-8859-6", "ISO-8859-7" => "iso-8859-7", "ISO-8859-8" => "iso-8859-8", "ISO-8859-13" => "iso-8859-13",
        "KOI8-U" => "koi8-u", "KOI8-R" => "koi8-r", "IBM866" => "ibm866", "Shift_JIS" => "shift_jis", "EUC-JP" => "euc-jp",
        "ISO-2022-JP" => "iso-2022-jp", "EUC-KR" => "euc-kr", "Big5" => "big5", "GBK" => "gbk", "gb18030" => "gb18030",
        _ => "windows-1252",
    }
}

fn utf16_to_utf8(b: &[u8], le: bool) -> Vec<u8> {
    let units: Vec<u16> = b.chunks_exact(2).map(|c| if le { u16::from_le_bytes([c[0], c[1]]) } else { u16::from_be_bytes([c[0], c[1]]) }).collect();
    String::from_utf16_lossy(&units).into_bytes()
}

fn utf8_to_utf16(b: &[u8], le: bool) -> Vec<u8> {
    let s = String::from_utf8_lossy(b);
    let mut out = Vec::with_capacity(b.len() * 2);
    for u in s.encode_utf16() { out.extend_from_slice(&if le { u.to_le_bytes() } else { u.to_be_bytes() }); }
    out
}

// ------------------------------------------------------------------ lines
/// the lines of a buffer: (start, end without its line end, next line's start)
fn lines(b: &[u8]) -> Vec<(usize, usize)> {
    let mut out = Vec::new();
    let mut s = 0;
    for (i, &c) in b.iter().enumerate() {
        if c == b'\n' {
            let e = if i > s && b[i - 1] == b'\r' { i - 1 } else { i };
            out.push((s, e));
            s = i + 1;
        }
    }
    if s < b.len() { let e = if b[b.len() - 1] == b'\r' { b.len() - 1 } else { b.len() }; out.push((s, e)); }
    out
}

fn blank(b: &[u8], (s, e): (usize, usize)) -> bool { b[s..e].iter().all(|c| c.is_ascii_whitespace()) }

fn skip_ws(b: &[u8], mut i: usize, e: usize) -> usize { while i < e && (b[i] == b' ' || b[i] == b'\t') { i += 1; } i }

/// digits at i (at most `max`): (value, end)
fn digits(b: &[u8], i: usize, e: usize, max: usize) -> Option<(u64, usize)> {
    let mut j = i;
    let mut v: u64 = 0;
    while j < e && j - i < max && b[j].is_ascii_digit() { v = v * 10 + (b[j] - b'0') as u64; j += 1; }
    if j == i { None } else { Some((v, j)) }
}

/// A clock time at i: [h:]mm:ss[sep frac]. `need_hours`: hours must be there; `seps`: the separators the fraction may have.
fn clock(b: &[u8], i: usize, e: usize, need_hours: bool, seps: &[u8]) -> Option<(f64, usize, Style)> {
    let (a, j) = digits(b, i, e, 9)?;
    if j >= e || b[j] != b':' { return None; }
    let (m, k) = digits(b, j + 1, e, 2)?;
    let (h, mm, ss, mut end, hw);
    if k < e && b[k] == b':' {
        let (s, l) = digits(b, k + 1, e, 2)?;
        h = a; mm = m; ss = s; end = l; hw = (j - i) as u8;
    } else {
        if need_hours { return None; }
        h = 0; mm = a; ss = m; end = k; hw = 0;
        if j - i > 2 { return None; }
    }
    if mm > 59 || ss > 59 { return None; }
    let mut t = (h * 3600 + mm * 60 + ss) as f64;
    let (mut sep, mut frac) = (b',', 0u8);
    if end < e && seps.contains(&b[end]) && end + 1 < e && b[end + 1].is_ascii_digit() {
        sep = b[end];
        let (f, l) = digits(b, end + 1, e, 9)?;
        frac = (l - end - 1) as u8;
        t += f as f64 / 10f64.powi(frac as i32);
        end = l;
    }
    Some((t, end, Style::Clock { hw, sep, frac }))
}

// ------------------------------------------------------------------ detection
pub fn detect(b: &[u8]) -> Option<Format> {
    let ls = lines(b);
    let mut seen = 0;
    for &(s, e) in &ls {
        if blank(b, (s, e)) { continue; }
        let l = &b[s..e];
        if seen == 0 && l.starts_with(b"WEBVTT") { return Some(Format::Vtt); }
        let low = String::from_utf8_lossy(l).trim().to_ascii_lowercase();
        if matches!(low.as_str(), "[script info]" | "[v4+ styles]" | "[v4 styles]" | "[events]") { return Some(Format::Ass); }
        if l[0] == b'{' && microdvd_head(b, s, e).is_some() { return Some(Format::MicroDvd); }
        if sbv_timing(b, s, e).is_some() { return Some(Format::Sbv); }
        if srt_timing(b, s, e).is_some() { return Some(Format::Srt); }
        seen += 1;
        if seen > 60 { break; }
    }
    None
}

// ------------------------------------------------------------------ SubRip
fn srt_timing(b: &[u8], s: usize, e: usize) -> Option<(f64, f64, Field, Field)> {
    let i = skip_ws(b, s, e);
    let (t0, j, st0) = clock(b, i, e, true, b",.:")?;
    let k = skip_ws(b, j, e);
    if !(k + 3 <= e && &b[k..k + 3] == b"-->") { return None; }
    let l = skip_ws(b, k + 3, e);
    let (t1, m, st1) = clock(b, l, e, true, b",.:")?;
    Some((t0, t1, Field { a: i, b: j, which: 0, style: st0, value: t0 }, Field { a: l, b: m, which: 1, style: st1, value: t1 }))
}

fn is_index(b: &[u8], (s, e): (usize, usize)) -> bool {
    let t = &b[s..e];
    let t = trim(t);
    !t.is_empty() && t.iter().all(|c| c.is_ascii_digit())
}

fn trim(t: &[u8]) -> &[u8] {
    let mut a = 0; let mut z = t.len();
    while a < z && t[a].is_ascii_whitespace() { a += 1; }
    while z > a && t[z - 1].is_ascii_whitespace() { z -= 1; }
    &t[a..z]
}

fn parse_srt(b: &[u8]) -> Vec<Cue> {
    let ls = lines(b);
    let mut cues = Vec::new();
    let mut i = 0;
    while i < ls.len() {
        let (s, e) = ls[i];
        if let Some((t0, t1, f0, f1)) = srt_timing(b, s, e) {
            let mut j = i + 1;
            let ta = if j < ls.len() { ls[j].0 } else { b.len() };
            let mut tb = ta;
            while j < ls.len() && !blank(b, ls[j]) {
                // a cue without the blank line before the next: a number right before a timing line
                if is_index(b, ls[j]) && j + 1 < ls.len() && srt_timing(b, ls[j + 1].0, ls[j + 1].1).is_some() { break; }
                if srt_timing(b, ls[j].0, ls[j].1).is_some() { break; }
                tb = ls[j].1;
                j += 1;
            }
            cues.push(Cue { start: t0, end: t1, kind: 0, text: (ta, tb.max(ta)), fields: vec![f0, f1] });
            i = j;
        } else {
            i += 1;
        }
    }
    cues
}

// ------------------------------------------------------------------ WebVTT
fn vtt_timing(b: &[u8], s: usize, e: usize) -> Option<(f64, f64, Field, Field)> {
    let i = skip_ws(b, s, e);
    let (t0, j, st0) = clock(b, i, e, false, b".,")?;
    let k = skip_ws(b, j, e);
    if !(k + 3 <= e && &b[k..k + 3] == b"-->") { return None; }
    let l = skip_ws(b, k + 3, e);
    let (t1, m, st1) = clock(b, l, e, false, b".,")?;
    Some((t0, t1, Field { a: i, b: j, which: 0, style: st0, value: t0 }, Field { a: l, b: m, which: 1, style: st1, value: t1 }))
}

fn parse_vtt(b: &[u8]) -> Vec<Cue> {
    let ls = lines(b);
    let mut cues = Vec::new();
    let mut i = 0;
    // blocks: runs of lines that are not blank
    while i < ls.len() {
        while i < ls.len() && blank(b, ls[i]) { i += 1; }
        if i >= ls.len() { break; }
        let start = i;
        while i < ls.len() && !blank(b, ls[i]) { i += 1; }
        let block = &ls[start..i];
        let first = &b[block[0].0..block[0].1];
        if first.starts_with(b"WEBVTT") || first.starts_with(b"NOTE") && (first.len() == 4 || first[4] == b' ' || first[4] == b'\t')
            || first == b"STYLE" || first.starts_with(b"STYLE ") || first == b"REGION" || first.starts_with(b"REGION ") {
            continue;
        }
        let ti = if vtt_timing(b, block[0].0, block[0].1).is_some() { 0 } else if block.len() > 1 && vtt_timing(b, block[1].0, block[1].1).is_some() { 1 } else { continue };
        let (t0, t1, f0, f1) = vtt_timing(b, block[ti].0, block[ti].1).unwrap();
        let mut fields = vec![f0, f1];
        let (ta, tb) = if ti + 1 < block.len() { (block[ti + 1].0, block[block.len() - 1].1) } else { (block[ti].1, block[ti].1) };
        // the timestamps inside the text: <00:00:01.500> (karaoke)
        let mut k = ta;
        while k < tb {
            if b[k] == b'<' {
                if let Some((t, end, st)) = clock(b, k + 1, tb, false, b".") {
                    if end < tb && b[end] == b'>' { fields.push(Field { a: k + 1, b: end, which: 2, style: st, value: t }); k = end; }
                }
            }
            k += 1;
        }
        cues.push(Cue { start: t0, end: t1, kind: 0, text: (ta, tb), fields });
    }
    cues
}

// ------------------------------------------------------------------ (Advanced) SubStation Alpha
fn parse_ass(b: &[u8], warnings: &mut Vec<String>) -> Vec<Cue> {
    let ls = lines(b);
    let mut cues = Vec::new();
    let mut in_events = false;
    let mut names: Vec<String> = ["layer", "start", "end", "style", "name", "marginl", "marginr", "marginv", "effect", "text"].iter().map(|s| s.to_string()).collect();
    for &(s, e) in &ls {
        let line = &b[s..e];
        let t = trim(line);
        if t.first() == Some(&b'[') {
            in_events = String::from_utf8_lossy(t).to_ascii_lowercase() == "[events]";
            continue;
        }
        if !in_events { continue; }
        let colon = match line.iter().position(|&c| c == b':') { Some(c) => c, None => continue };
        let key = String::from_utf8_lossy(trim(&line[..colon])).to_ascii_lowercase();
        if key == "format" {
            names = String::from_utf8_lossy(&line[colon + 1..]).split(',').map(|x| x.trim().to_ascii_lowercase()).collect();
            continue;
        }
        if !matches!(key.as_str(), "dialogue" | "comment" | "picture" | "sound" | "movie" | "command") { continue; }
        // the fields: split at the first names.len() − 1 commas (the text may hold commas)
        let mut at = s + colon + 1;
        let mut spans = Vec::with_capacity(names.len());
        for f in 0..names.len() {
            let a = at;
            let z = if f + 1 == names.len() { e } else {
                match b[a..e].iter().position(|&c| c == b',') { Some(p) => a + p, None => e }
            };
            spans.push((a, z));
            at = (z + 1).min(e);
        }
        let idx = |n: &str| names.iter().position(|x| x == n);
        let (si, ei, xi) = match (idx("start"), idx("end")) { (Some(a), Some(z)) => (a, z, idx("text")), _ => { continue; } };
        if si >= spans.len() || ei >= spans.len() { continue; }
        let field = |(a, z): (usize, usize), which: u8| -> Option<Field> {
            let i = skip_ws(b, a, z);
            let (t, j, st) = clock(b, i, z, true, b".:,")?;
            Some(Field { a: i, b: j, which, style: st, value: t })
        };
        let (f0, f1) = match (field(spans[si], 0), field(spans[ei], 1)) { (Some(x), Some(y)) => (x, y), _ => {
            if warnings.len() < 20 { warnings.push(format!("an event whose times could not be read was left as it is: {}", String::from_utf8_lossy(&line[..line.len().min(60)]))); }
            continue;
        } };
        let text = xi.and_then(|x| spans.get(x).copied()).unwrap_or((e, e));
        cues.push(Cue { start: f0.value, end: f1.value, kind: if key == "dialogue" { 0 } else { 1 }, text, fields: vec![f0, f1] });
    }
    cues
}

// ------------------------------------------------------------------ SBV (YouTube)
fn sbv_timing(b: &[u8], s: usize, e: usize) -> Option<(f64, f64, Field, Field)> {
    let i = skip_ws(b, s, e);
    let (t0, j, st0) = clock(b, i, e, true, b".")?;
    if j >= e || b[j] != b',' { return None; }
    let (t1, m, st1) = clock(b, j + 1, e, true, b".")?;
    if skip_ws(b, m, e) != e { return None; }
    if !matches!(st0, Style::Clock { frac: 1..=9, .. }) { return None; }
    Some((t0, t1, Field { a: i, b: j, which: 0, style: st0, value: t0 }, Field { a: j + 1, b: m, which: 1, style: st1, value: t1 }))
}

fn parse_sbv(b: &[u8]) -> Vec<Cue> {
    let ls = lines(b);
    let mut cues = Vec::new();
    let mut i = 0;
    while i < ls.len() {
        if let Some((t0, t1, f0, f1)) = sbv_timing(b, ls[i].0, ls[i].1) {
            let mut j = i + 1;
            let ta = if j < ls.len() { ls[j].0 } else { b.len() };
            let mut tb = ta;
            while j < ls.len() && !blank(b, ls[j]) && sbv_timing(b, ls[j].0, ls[j].1).is_none() { tb = ls[j].1; j += 1; }
            cues.push(Cue { start: t0, end: t1, kind: 0, text: (ta, tb.max(ta)), fields: vec![f0, f1] });
            i = j;
        } else { i += 1; }
    }
    cues
}

// ------------------------------------------------------------------ MicroDVD
/// {start}{end} at the start of a line: (start, end or None, the fields' places, where the text begins)
fn microdvd_head(b: &[u8], s: usize, e: usize) -> Option<(i64, Option<i64>, (usize, usize), (usize, usize), usize)> {
    let i = skip_ws(b, s, e);
    if i >= e || b[i] != b'{' { return None; }
    let neg0 = i + 1 < e && b[i + 1] == b'-';
    let (a, j) = digits(b, i + 1 + neg0 as usize, e, 9)?;
    if j >= e || b[j] != b'}' || j + 1 >= e || b[j + 1] != b'{' { return None; }
    let k = j + 2;
    let neg1 = k < e && b[k] == b'-';
    let (z, l) = match digits(b, k + neg1 as usize, e, 9) { Some((v, l)) => (Some(v as i64 * if neg1 { -1 } else { 1 }), l), None => (None, k) };
    if l >= e || b[l] != b'}' { return None; }
    Some((a as i64 * if neg0 { -1 } else { 1 }, z, (i + 1, j), (k, l), l + 1))
}

fn parse_microdvd(b: &[u8], fps_hint: f64, warnings: &mut Vec<String>) -> (Vec<Cue>, f64, bool) {
    let ls = lines(b);
    let mut heads = Vec::new();
    for &(s, e) in &ls { if let Some(h) = microdvd_head(b, s, e) { heads.push((h, e)); } }
    let (mut fps, mut declared) = (if fps_hint > 0.0 { fps_hint } else { 23.976 }, false);
    let mut first = 0;
    if let Some(&((a, Some(z), _, _, ts), e)) = heads.first() {
        if a == z && (a == 0 || a == 1) {
            if let Ok(v) = String::from_utf8_lossy(trim(&b[ts..e])).parse::<f64>() {
                if v > 1.0 && v < 1000.0 { fps = v; declared = true; first = 1; }
            }
        }
    }
    if !declared && fps_hint <= 0.0 { warnings.push("MicroDVD counts in frames and this file does not say its frame rate: 23.976 is taken until a video says otherwise".into()); }
    let mut cues = Vec::new();
    for &((a, z, fa, fb, ts), e) in &heads[first..] {
        let t0 = a as f64 / fps;
        let t1 = z.map(|z| z as f64 / fps).unwrap_or(t0);
        let mut fields = vec![Field { a: fa.0, b: fa.1, which: 0, style: Style::Frame, value: t0 }];
        if z.is_some() { fields.push(Field { a: fb.0, b: fb.1, which: 1, style: Style::Frame, value: t1 }); }
        cues.push(Cue { start: t0, end: t1, kind: 0, text: (ts, e), fields });
    }
    (cues, fps, declared)
}

// ------------------------------------------------------------------ the whole file
pub fn parse(file: &[u8], fps_hint: f64) -> Result<Parsed, String> {
    if file.is_empty() { return Err("The file is empty.".into()); }
    let (bom, utf16, file_label) = sniff(file);
    let buf: Vec<u8> = match utf16 { Some(le) => utf16_to_utf8(&file[bom..], le), None => file[bom..].to_vec() };
    // a file that is no text: zero bytes where text has none
    if utf16.is_none() && buf.iter().take(8000).filter(|&&c| c == 0).count() > 2 { return Err("This file is not text: it is no subtitle file.".into()); }
    let format = detect(&buf).ok_or_else(|| "No subtitle times were found in this file: it is not SRT, WebVTT, ASS / SSA, SBV or MicroDVD.".to_string())?;
    let crlf = buf.windows(2).any(|w| w == b"\r\n");
    let mut warnings = Vec::new();
    let (mut fps, mut fps_declared) = (0.0, false);
    let cues = match format {
        Format::Srt => parse_srt(&buf),
        Format::Vtt => parse_vtt(&buf),
        Format::Ass => parse_ass(&buf, &mut warnings),
        Format::Sbv => parse_sbv(&buf),
        Format::MicroDvd => { let (c, f, d) = parse_microdvd(&buf, fps_hint, &mut warnings); fps = f; fps_declared = d; c }
    };
    if cues.is_empty() { return Err("The file holds no cue whose times could be read.".into()); }
    let label = if utf16.is_some() { "utf-8" } else { file_label };
    Ok(Parsed { format, label, file_label, bom, utf16, crlf, fps, fps_declared, buf, cues, warnings })
}

// ------------------------------------------------------------------ writing
fn put_clock(out: &mut Vec<u8>, t: f64, hw: u8, sep: u8, frac: u8, short_ok: bool) {
    // rounded to the format's own precision
    let unit = 10f64.powi(frac as i32);
    let n = (t.max(0.0) * unit).round() as u64;
    let f = n % unit as u64;
    let s = n / unit as u64;
    let (h, m, ss) = (s / 3600, (s / 60) % 60, s % 60);
    if hw == 0 && short_ok && h == 0 {
        out.extend_from_slice(format!("{:02}:{:02}", m, ss).as_bytes());
    } else {
        let w = (hw.max(1)) as usize;
        out.extend_from_slice(format!("{:0w$}:{:02}:{:02}", h, m, ss, w = if hw == 0 { 2 } else { w }).as_bytes());
    }
    if frac > 0 { out.push(sep); out.extend_from_slice(format!("{:0w$}", f, w = frac as usize).as_bytes()); }
}

/// The file with every cue's times replaced by times[2i], times[2i + 1] (seconds). Returns the new file and the number of times
/// that would have come before 0:00 (written as 0:00).
pub fn write(p: &Parsed, times: &[f64]) -> Result<(Vec<u8>, usize), String> {
    if times.len() != p.cues.len() * 2 { return Err(format!("{} times were given for {} cues", times.len() / 2, p.cues.len())); }
    let mut edits: Vec<(usize, usize, f64, Style)> = Vec::new();
    let mut clamped = 0;
    for (i, c) in p.cues.iter().enumerate() {
        let (n0, n1) = (times[2 * i], times[2 * i + 1]);
        if !(n0.is_finite() && n1.is_finite()) { return Err("a time is not a number".into()); }
        for f in &c.fields {
            let v = match f.which {
                0 => n0,
                1 => n1,
                _ => {   // a time inside the text keeps its place between the cue's start and end
                    let d = c.end - c.start;
                    if d > 0.0 { n0 + (f.value - c.start) * (n1 - n0) / d } else { n0 + (f.value - c.start) }
                }
            };
            if v < -0.0005 { clamped += 1; }
            // a time that does not change keeps its bytes (a file written back unchanged is the same file)
            if (v - f.value).abs() < 5e-7 { continue; }
            edits.push((f.a, f.b, v, f.style));
        }
    }
    edits.sort_by_key(|e| e.0);
    let b = &p.buf;
    let mut out = Vec::with_capacity(b.len() + edits.len() * 2);
    let mut at = 0;
    for (a, z, v, st) in edits {
        if a < at { continue; }
        out.extend_from_slice(&b[at..a]);
        match st {
            // SubRip, WebVTT and SBV count milliseconds: a time read with fewer digits is written with three (never less precise)
            Style::Clock { hw, sep, frac } => {
                let frac = if matches!(p.format, Format::Srt | Format::Vtt | Format::Sbv) { frac.max(3) } else { frac };
                put_clock(&mut out, v, hw, sep, frac, p.format == Format::Vtt)
            }
            Style::Frame => out.extend_from_slice(format!("{}", (v.max(0.0) * p.fps).round() as i64).as_bytes()),
        }
        at = z;
    }
    out.extend_from_slice(&b[at..]);
    let file = match p.utf16 {
        Some(le) => {
            let mut f = Vec::new();
            if p.bom > 0 { f.extend_from_slice(if le { &[0xFF, 0xFE] } else { &[0xFE, 0xFF] }); }
            f.extend(utf8_to_utf16(&out, le));
            f
        }
        None => { let mut f = Vec::with_capacity(out.len() + 3); if p.bom == 3 { f.extend_from_slice(&[0xEF, 0xBB, 0xBF]); } f.extend(out); f }
    };
    Ok((file, clamped))
}

pub fn to_json(p: &Parsed) -> String {
    let mut j = Json::obj();
    j.str("format", p.format.name());
    j.str("label", p.label);
    j.str("fileLabel", p.file_label);
    j.num("bom", p.bom as f64);
    j.str("utf16", match p.utf16 { Some(true) => "le", Some(false) => "be", None => "" });
    j.bool("crlf", p.crlf);
    j.num("fps", p.fps);
    j.bool("fpsDeclared", p.fps_declared);
    j.strs("warnings", &p.warnings);
    let mut cues = String::from("[");
    for (i, c) in p.cues.iter().enumerate() {
        if i > 0 { cues.push(','); }
        cues.push_str(&format!("[{},{},{},{},{}]", fmt6(c.start), fmt6(c.end), c.kind, c.text.0, c.text.1));
    }
    cues.push(']');
    j.raw("cues", &cues);
    j.end()
}

pub fn fmt6(v: f64) -> String {
    let s = format!("{:.6}", v);
    let s = s.trim_end_matches('0').trim_end_matches('.');
    if s.is_empty() || s == "-" { "0".into() } else { s.to_string() }
}
