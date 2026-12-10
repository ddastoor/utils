//! The Backup Checker's engine (feature "backup"). Two folder trees arrive with their names — the original and its copy, each
//! as the Folder Space Map lists one (every folder after the folder that holds it, every file after its folder) — and stay
//! here while the tab is open:
//!   backup:load     both trees (binary, below) → their totals
//!   backup:compare  matched folder by folder, name by name: as written, then written otherwise (another case, another
//!                   Unicode form — what Windows and a Mac take for the same name); each file of the original the same,
//!                   off by the drive's clock (a FAT or exFAT drive keeps local time: an hour apart across daylight saving,
//!                   or a whole time zone apart when another system reads it as UTC), another date only, another size, or
//!                   missing from the copy; each file of the copy matched or extra; a missing file with the name and size
//!                   of an extra one noted (moved?); the names in the original that Windows or Linux cannot hold → the
//!                   summary
//!   backup:summary  the summary again
//!   backup:list     one kind of difference, in path order, a page at a time
//!   backup:work     what the page must read to compare contents (binary): pairs of one size, and the unmatched files of
//!                   either side that share a size with an unmatched file of the other (moved or renamed?)
//!   backup:verdict  the contents compared by the page (binary in) → the summary
//!   backup:moves    the hashes of unmatched files (binary in) → files found moved, paired → the summary
//! Path order: a folder, its files by name, then the folders inside it by name, each with all it holds.
use crate::{arg, js, R};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::HashMap;
use unicode_normalization::UnicodeNormalization;

const MAX_SIZE: f64 = 9007199254740992.0; // 2^53
const QUARTER: f64 = 900_000.0; // time zones are whole quarter hours apart
const FAT32_MAX: f64 = 4294967295.0; // 2^32 − 1 bytes: a FAT32 file's largest size

// a file of the original: how it stands against the copy
const SAME: u8 = 0;
const CLOCK: u8 = 1; // the same size, the dates off by the drive's clock (see `compare`)
const DATE: u8 = 2; // the same size, another date
const SIZE: u8 = 3; // another size
const MISSING: u8 = 4;
// what comparing the contents said
const UNCHECKED: u8 = 0;
const EQUAL: u8 = 1;
const DIFFER: u8 = 2;
const UNREAD: u8 = 3;
// names the other system cannot hold
const P_CHARS: u8 = 0; // < > : " \ | ? * or a control character (Windows, and FAT / exFAT drives anywhere)
const P_RESERVED: u8 = 1; // CON, PRN, AUX, NUL, COM0–9, LPT0–9 … with or without an extension
const P_END: u8 = 2; // ends with a space or a dot (Windows drops them)
const P_CASE: u8 = 3; // another name of its folder that differs only in case (one file on Windows and on a Mac)
const P_LONG_NAME: u8 = 4; // more than 255 UTF-16 units (Windows) or 255 bytes (Linux)
const P_LONG_PATH: u8 = 5; // longer than Windows' 260 characters from a drive's top
const P_FAT32: u8 = 6; // larger than 4 GB: a FAT32 pen drive cannot hold it
const P_KINDS: usize = 7;

struct Side {
    nf: usize,
    n: usize,
    fparent: Vec<i32>,
    parent: Vec<i32>,
    size: Vec<f64>,
    mtime: Vec<f64>,
    names: Vec<u8>,
    ends: Vec<u32>, // the folders' names, then the files'
    sub_start: Vec<u32>,
    sub: Vec<u32>, // each folder's folders, by name
    fil_start: Vec<u32>,
    fil: Vec<u32>, // each folder's files, by name
    ffiles: Vec<f64>, // files in each folder, all levels
    fbytes: Vec<f64>,
}

impl Side {
    fn text(&self, k: usize) -> &str {
        let s = if k == 0 { 0 } else { self.ends[k - 1] as usize };
        // every name was checked as UTF-8 when it was read
        unsafe { std::str::from_utf8_unchecked(&self.names[s..self.ends[k] as usize]) }
    }
    fn fname(&self, f: usize) -> &str { self.text(f) }
    fn name(&self, i: usize) -> &str { self.text(self.nf + i) }
    fn subs(&self, f: usize) -> &[u32] { &self.sub[self.sub_start[f] as usize..self.sub_start[f + 1] as usize] }
    fn files(&self, f: usize) -> &[u32] { &self.fil[self.fil_start[f] as usize..self.fil_start[f + 1] as usize] }
}

struct Cmp {
    fam: Vec<i32>, // folder of the original → its folder in the copy
    fbm: Vec<i32>,
    fhow: Vec<u8>, // 1: matched by a name written otherwise
    am: Vec<i32>, // file of the original → its file in the copy
    bm: Vec<i32>,
    how: Vec<u8>,
    st: Vec<u8>,
    newer: Vec<i8>, // +1 the original's is newer, −1 the copy's, 0 the same or unknown
    chk: Vec<u8>,
    mv: Vec<i32>, // found moved (by their contents): original → copy, and back
    bmv: Vec<i32>,
    maybe: Vec<i32>, // the same name and size elsewhere: original → copy, and back
    bmaybe: Vec<i32>,
    fprob: Vec<Vec<(u8, Value)>>, // each folder's name problems, each file's
    prob: Vec<Vec<(u8, Value)>>,
    fbad: Vec<bool>, // a folder the copy lacks whose name (or an outer missing folder's) has a problem
    shift: i32, // the drive's clock: the copy's dates ahead of the original's by this many quarter hours (0: none found)
}

struct State { a: Side, b: Side, c: Option<Cmp> }
thread_local! { static ST: RefCell<Option<State>> = RefCell::new(None); }

struct Rd<'a> { b: &'a [u8], at: usize }
impl<'a> Rd<'a> {
    fn take(&mut self, n: usize) -> Result<&'a [u8], String> {
        if n > self.b.len() - self.at { return Err("the folder lists are cut short".into()); }
        let s = &self.b[self.at..self.at + n];
        self.at += n;
        Ok(s)
    }
    fn u32(&mut self) -> Result<u32, String> { Ok(u32::from_le_bytes(self.take(4)?.try_into().unwrap())) }
    fn i32s(&mut self, n: usize) -> Result<Vec<i32>, String> { Ok(self.take(n.checked_mul(4).ok_or("too many")?)?.chunks_exact(4).map(|c| i32::from_le_bytes(c.try_into().unwrap())).collect()) }
    fn u32s(&mut self, n: usize) -> Result<Vec<u32>, String> { Ok(self.take(n.checked_mul(4).ok_or("too many")?)?.chunks_exact(4).map(|c| u32::from_le_bytes(c.try_into().unwrap())).collect()) }
    fn f64s(&mut self, n: usize) -> Result<Vec<f64>, String> { Ok(self.take(n.checked_mul(8).ok_or("too many")?)?.chunks_exact(8).map(|c| f64::from_le_bytes(c.try_into().unwrap())).collect()) }
}

/// A character as Windows compares names: its upper case where that is one character of the Basic Multilingual Plane (NTFS
/// keeps an upper-case table of UTF-16 units: ß stays ß, nothing outside the BMP changes).
fn up(c: char) -> char {
    if (c as u32) > 0xFFFF { return c; }
    let mut u = c.to_uppercase();
    match (u.next(), u.next()) {
        (Some(x), None) if (x as u32) <= 0xFFFF => x,
        _ => c,
    }
}
/// A name as Windows and a Mac take it: in Unicode's composed form (a Mac's é may be e + ◌́), upper case.
fn fold(s: &str) -> String { s.nfc().map(up).collect() }
/// A name as Windows takes it within a folder (no normalising there): upper case.
fn upkey(s: &str) -> String { s.chars().map(up).collect() }
fn u16len(s: &str) -> usize { s.chars().map(|c| c.len_utf16()).sum() }

/// The order names are listed in: without regard to case, then as written.
fn order<'a>(ids: &mut [u32], name: impl Fn(u32) -> &'a str) {
    ids.sort_by_cached_key(|&i| { let s = name(i); (s.to_lowercase(), s) });
}

fn read_side(r: &mut Rd, which: &str) -> Result<Side, String> {
    let nf = r.u32()? as usize;
    let n = r.u32()? as usize;
    if nf == 0 { return Err(format!("{which} needs its first folder")); }
    if nf > 50_000_000 || n > 50_000_000 { return Err(format!("{which} holds more than the engine can take")); }
    let fparent = r.i32s(nf)?;
    let parent = r.i32s(n)?;
    let size = r.f64s(n)?;
    let mtime = r.f64s(n)?;
    let ends = r.u32s(nf + n)?;
    let nb = r.u32()? as usize;
    let names = r.take(nb)?.to_vec();
    if fparent[0] != -1 { return Err(format!("the first folder of {which} has a parent")); }
    for (f, &p) in fparent.iter().enumerate().skip(1) {
        if p < 0 || p as usize >= f { return Err(format!("folder {f} of {which} comes before its parent")); }
    }
    for i in 0..n {
        let p = parent[i];
        if p < 0 || p as usize >= nf { return Err(format!("file {i} of {which} is in no folder")); }
        let s = size[i];
        if !(s >= 0.0 && s <= MAX_SIZE) || s.fract() != 0.0 { return Err(format!("file {i} of {which} has a size of {s}")); }
    }
    let mut prev = 0u32;
    for (k, &e) in ends.iter().enumerate() {
        if e < prev || e as usize > nb { return Err(format!("the names of {which} are cut short")); }
        if std::str::from_utf8(&names[prev as usize..e as usize]).is_err() { return Err(format!("name {k} of {which} is not UTF-8")); }
        prev = e;
    }
    if prev as usize != nb { return Err(format!("the names of {which} are longer than they say")); }
    let mut side = Side { nf, n, fparent, parent, size, mtime, names, ends, sub_start: vec![], sub: vec![], fil_start: vec![], fil: vec![], ffiles: vec![0.0; nf], fbytes: vec![0.0; nf] };
    // each folder's folders and files (CSR), by name
    let mut cs = vec![0u32; nf + 1];
    let mut cf = vec![0u32; nf + 1];
    for &p in &side.fparent[1..] { cs[p as usize + 1] += 1; }
    for &p in &side.parent { cf[p as usize + 1] += 1; }
    for f in 0..nf { cs[f + 1] += cs[f]; cf[f + 1] += cf[f]; }
    let mut sub = vec![0u32; nf - 1];
    let mut fil = vec![0u32; n];
    let (mut fs, mut ff) = (cs[..nf].to_vec(), cf[..nf].to_vec());
    for f in 1..nf { let p = side.fparent[f] as usize; sub[fs[p] as usize] = f as u32; fs[p] += 1; }
    for i in 0..n { let p = side.parent[i] as usize; fil[ff[p] as usize] = i as u32; ff[p] += 1; }
    for f in 0..nf {
        order(&mut sub[cs[f] as usize..cs[f + 1] as usize], |g| side.fname(g as usize));
        order(&mut fil[cf[f] as usize..cf[f + 1] as usize], |i| side.name(i as usize));
    }
    side.sub_start = cs;
    side.sub = sub;
    side.fil_start = cf;
    side.fil = fil;
    for i in 0..n { let p = side.parent[i] as usize; side.ffiles[p] += 1.0; side.fbytes[p] += side.size[i]; }
    for f in (1..nf).rev() { let p = side.fparent[f] as usize; side.ffiles[p] += side.ffiles[f]; side.fbytes[p] += side.fbytes[f]; }
    if side.fbytes[0] > MAX_SIZE { return Err(format!("the files of {which} add up to more than 8 PB")); }
    Ok(side)
}

/// Input: the original, then the copy, each: u32 folders, u32 files, i32 folder parents (−1 for the first; every other a
/// folder listed before it), i32 the files' folders, f64 sizes (whole bytes), f64 dates (ms; NaN unknown), u32 the names'
/// ends (folders, then files: where each name ends in the bytes that follow), u32 the names' bytes, the names (UTF-8).
pub fn load(input: &[u8]) -> R {
    let mut r = Rd { b: input, at: 0 };
    let a = read_side(&mut r, "the original")?;
    let b = read_side(&mut r, "the copy")?;
    if r.at != input.len() { return Err("the folder lists are longer than they say".into()); }
    let out = json!({ "a": totals(&a), "b": totals(&b) });
    ST.with(|t| *t.borrow_mut() = Some(State { a, b, c: None }));
    js(out)
}
fn totals(s: &Side) -> Value { json!({ "folders": s.nf - 1, "files": s.n, "bytes": s.fbytes[0] }) }

fn with<T>(f: impl FnOnce(&State) -> Result<T, String>) -> Result<T, String> {
    ST.with(|t| match t.borrow().as_ref() { Some(s) => f(s), None => Err("no folders have been read".into()) })
}
fn with_mut<T>(f: impl FnOnce(&mut State) -> Result<T, String>) -> Result<T, String> {
    ST.with(|t| match t.borrow_mut().as_mut() { Some(s) => f(s), None => Err("no folders have been read".into()) })
}
fn num(v: &Value, k: &str, d: f64) -> f64 { v.get(k).and_then(|x| x.as_f64()).unwrap_or(d) }
fn flag(v: &Value, k: &str, d: bool) -> bool { v.get(k).and_then(|x| x.as_bool()).unwrap_or(d) }

/// Children of two matched folders paired: by name as written, then by a name written otherwise — first those that are
/// alike (`like`: a file of the same size), then any (two names that differ only in case, one copy).
fn pair<'a>(ak: &[u32], bk: &[u32], aname: impl Fn(u32) -> &'a str, bname: impl Fn(u32) -> &'a str, like: impl Fn(u32, u32) -> bool, am: &mut [i32], bm: &mut [i32], how: &mut [u8]) {
    if ak.is_empty() || bk.is_empty() { return; }
    let mut exact: HashMap<&str, u32> = HashMap::with_capacity(bk.len());
    for &j in bk { exact.entry(bname(j)).or_insert(j); }
    let mut left = false;
    for &i in ak {
        if let Some(&j) = exact.get(aname(i)) {
            if bm[j as usize] < 0 { am[i as usize] = j as i32; bm[j as usize] = i as i32; how[i as usize] = 0; continue; }
        }
        left = true;
    }
    if !left { return; }
    let mut folded: HashMap<String, Vec<u32>> = HashMap::new();
    for &j in bk { if bm[j as usize] < 0 { folded.entry(fold(bname(j))).or_default().push(j); } }
    if folded.is_empty() { return; }
    for round in 0..2 {
        for &i in ak {
            if am[i as usize] >= 0 { continue; }
            if let Some(v) = folded.get(&fold(aname(i))) {
                if let Some(&j) = v.iter().find(|&&j| bm[j as usize] < 0 && (round == 1 || like(i, j))) {
                    am[i as usize] = j as i32; bm[j as usize] = i as i32; how[i as usize] = 1;
                }
            }
        }
    }
}

const RESERVED: [&str; 30] = ["CON", "PRN", "AUX", "NUL", "COM0", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
    "LPT0", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9", "COM¹", "COM²", "COM³", "LPT¹", "LPT²", "LPT³"];

/// What keeps a name off Windows (or Linux): its characters, a reserved name, a trailing dot or space, its length.
fn name_problems(s: &str, out: &mut Vec<(u8, Value)>) {
    let mut bad: Vec<String> = Vec::new();
    for c in s.chars() {
        if (c as u32) < 0x20 || "<>:\"\\|?*".contains(c) {
            let shown = if (c as u32) < 0x20 { format!("U+{:04X}", c as u32) } else { c.to_string() };
            if !bad.contains(&shown) { bad.push(shown); }
        }
    }
    if !bad.is_empty() { out.push((P_CHARS, json!(bad.join(" ")))); }
    let stem = s.split('.').next().unwrap_or("").trim_end_matches(' ');
    let su: String = stem.chars().map(|c| c.to_ascii_uppercase()).collect();
    if RESERVED.contains(&su.as_str()) { out.push((P_RESERVED, json!(su))); }
    if s.ends_with(' ') { out.push((P_END, json!("space"))); } else if s.ends_with('.') { out.push((P_END, json!("dot"))); }
    let (w, l) = (u16len(s), s.len());
    if w > 255 || l > 255 { out.push((P_LONG_NAME, json!([w, l]))); }
}

/// Options: tol — how far apart two dates may be and still be the same, ms (2,000: FAT keeps two-second dates); clock —
/// allow for a drive that keeps local time; maxPath — the UTF-16 length a path from the copy's folder may have (256: the
/// folder at a drive's top, "E:\" and the ending make Windows' 260).
pub fn compare(input: &[u8]) -> R {
    let v = arg(input)?;
    let tol = num(&v, "tol", 2000.0).max(0.0);
    let clock = flag(&v, "clock", true);
    let max_path = num(&v, "maxPath", 256.0);
    with_mut(|s| {
        let (a, b) = (&s.a, &s.b);
        let mut c = Cmp {
            fam: vec![-1; a.nf], fbm: vec![-1; b.nf], fhow: vec![0; a.nf],
            am: vec![-1; a.n], bm: vec![-1; b.n], how: vec![0; a.n],
            st: vec![MISSING; a.n], newer: vec![0; a.n], chk: vec![UNCHECKED; a.n],
            mv: vec![-1; a.n], bmv: vec![-1; b.n], maybe: vec![-1; a.n], bmaybe: vec![-1; b.n],
            fprob: vec![Vec::new(); a.nf], prob: vec![Vec::new(); a.n], fbad: vec![false; a.nf], shift: 0,
        };
        c.fam[0] = 0;
        c.fbm[0] = 0;
        for f in 0..a.nf {
            let g = c.fam[f];
            if g < 0 { continue; }
            let g = g as usize;
            pair(a.subs(f), b.subs(g), |x| a.fname(x as usize), |y| b.fname(y as usize), |_, _| true, &mut c.fam, &mut c.fbm, &mut c.fhow);
            pair(a.files(f), b.files(g), |x| a.name(x as usize), |y| b.name(y as usize), |x, y| a.size[x as usize] == b.size[y as usize], &mut c.am, &mut c.bm, &mut c.how);
        }
        // the drive's clock: a FAT or exFAT drive keeps local time. Across daylight saving its files come back an hour off;
        // read on a system that takes them for UTC (Linux mounts FAT so), every file is off by the time zone — 5 h 30 min in
        // India. The offset most files of one size share, a whole number of quarter hours up to 14 hours, is the drive's
        // clock when at least two files and half of those whose dates differ show it.
        let quarters = |d: f64| -> Option<i32> {
            let q = (d / QUARTER).round();
            if (d - q * QUARTER).abs() <= tol && q != 0.0 && q.abs() <= 56.0 { Some(q as i32) } else { None }
        };
        let mut hist: HashMap<i32, u32> = HashMap::new();
        let mut differ = 0u32;
        for i in 0..a.n {
            let j = c.am[i];
            if j < 0 || a.size[i] != b.size[j as usize] { continue; }
            let d = a.mtime[i] - b.mtime[j as usize];
            if !d.is_finite() || d.abs() <= tol { continue; }
            differ += 1;
            if let Some(q) = quarters(d) { *hist.entry(q).or_default() += 1; }
        }
        let mut best: Option<(u32, i32)> = None;
        for (&q, &k) in &hist {
            if k >= 2 && 2 * k >= differ && best.map_or(true, |(bk, bq)| k > bk || (k == bk && q.abs() < bq.abs())) { best = Some((k, q)); }
        }
        let shift = if clock { best.map_or(0, |(_, q)| q) } else { 0 };
        c.shift = -shift; // the copy's dates are ahead when they are larger: d = original − copy
        for i in 0..a.n {
            let j = c.am[i];
            if j < 0 { continue; }
            let j = j as usize;
            let d = a.mtime[i] - b.mtime[j];
            let side = if !d.is_finite() || d.abs() <= tol { 0 } else if d > 0.0 { 1 } else { -1 };
            c.newer[i] = side;
            c.st[i] = if a.size[i] != b.size[j] {
                SIZE
            } else if side == 0 {
                SAME
            } else if clock && quarters(d).map_or(false, |q| q.abs() == 4 || (shift != 0 && (q == shift || (q - shift).abs() == 4))) {
                CLOCK
            } else {
                DATE
            };
            if c.st[i] == CLOCK { c.newer[i] = 0; }
        }
        // a missing file with the name and size of an extra one elsewhere in the copy (moved, or a renamed folder?)
        let mut extra: HashMap<(&str, u64), Vec<u32>> = HashMap::new();
        walk(b, &mut |node| {
            if let Node::File(j) = node { if c.bm[j] < 0 { extra.entry((b.name(j), b.size[j] as u64)).or_default().push(j as u32); } }
            true
        });
        for v in extra.values_mut() { v.reverse(); }
        if !extra.is_empty() {
            walk(a, &mut |node| {
                if let Node::File(i) = node {
                    if c.am[i] < 0 {
                        if let Some(v) = extra.get_mut(&(a.name(i), a.size[i] as u64)) {
                            if let Some(j) = v.pop() { c.maybe[i] = j as i32; c.bmaybe[j as usize] = i as i32; }
                        }
                    }
                }
                true
            });
        }
        // names Windows (or Linux) cannot hold — the original's: they are what is copied
        let mut plen = vec![0usize; a.nf];
        plen[0] = u16len(a.fname(0));
        for f in 1..a.nf {
            let nm = a.fname(f);
            plen[f] = plen[a.fparent[f] as usize] + 1 + u16len(nm);
            name_problems(nm, &mut c.fprob[f]);
        }
        for i in 0..a.n {
            let nm = a.name(i);
            name_problems(nm, &mut c.prob[i]);
            let l = plen[a.parent[i] as usize] + 1 + u16len(nm);
            if l as f64 > max_path { c.prob[i].push((P_LONG_PATH, json!(l))); }
            if a.size[i] > FAT32_MAX { c.prob[i].push((P_FAT32, json!(a.size[i]))); }
        }
        // two names of one folder that Windows takes for one (folders and files alike): each names the other
        for f in 0..a.nf {
            let mut first: HashMap<String, (bool, u32)> = HashMap::new();
            let items: Vec<(bool, u32)> = a.subs(f).iter().map(|&g| (true, g)).chain(a.files(f).iter().map(|&i| (false, i))).collect();
            for (folder, id) in items {
                let nm = if folder { a.fname(id as usize) } else { a.name(id as usize) };
                let key = upkey(nm);
                match first.get(&key) {
                    None => { first.insert(key, (folder, id)); }
                    Some(&(of, oid)) => {
                        let other = if of { a.fname(oid as usize) } else { a.name(oid as usize) };
                        let mine = if folder { &mut c.fprob[id as usize] } else { &mut c.prob[id as usize] };
                        mine.push((P_CASE, json!(other)));
                        let back = if of { &mut c.fprob[oid as usize] } else { &mut c.prob[oid as usize] };
                        if !back.iter().any(|(k, _)| *k == P_CASE) { back.push((P_CASE, json!(nm))); }
                    }
                }
            }
        }
        for p in c.fprob.iter_mut().chain(c.prob.iter_mut()) { p.sort_by_key(|x| x.0); p.dedup_by_key(|x| x.0); }
        for f in 1..a.nf { c.fbad[f] = c.fam[f] < 0 && (!c.fprob[f].is_empty() || c.fbad[a.fparent[f] as usize]); }
        s.c = Some(c);
        Ok(())
    })?;
    summary()
}

enum Node { Folder(usize), File(usize) }
/// Path order: a folder (return false to leave out what it holds), its files, then the folders inside it, each whole.
fn walk(s: &Side, visit: &mut dyn FnMut(Node) -> bool) {
    let mut stack = vec![0usize];
    while let Some(f) = stack.pop() {
        if !visit(Node::Folder(f)) { continue; }
        for &i in s.files(f) { visit(Node::File(i as usize)); }
        for &g in s.subs(f).iter().rev() { stack.push(g as usize); }
    }
}

fn cmp(s: &State) -> Result<&Cmp, String> { s.c.as_ref().ok_or_else(|| "the folders have not been compared".to_string()) }
fn mask(p: &[(u8, Value)]) -> u32 { p.iter().fold(0, |m, (k, _)| m | 1 << k) }
/// Why a file of the original may be missing from the copy: its name, or a missing folder's it is in.
fn bad_name(a: &Side, c: &Cmp, i: usize) -> bool { !c.prob[i].is_empty() || c.fbad[a.parent[i] as usize] }

pub fn summary() -> R {
    with(|s| {
        let (a, b, c) = (&s.a, &s.b, cmp(s)?);
        let (mut same, mut same_b, mut clock, mut date_same, mut unread) = (0u64, 0f64, 0u64, 0u64, 0u64);
        let (mut date, mut date_b, mut date_a_new, mut date_b_new) = (0u64, 0f64, 0u64, 0u64);
        let (mut ch, mut ch_b, mut ch_size, mut ch_cont, mut ch_hidden, mut ch_a_new, mut ch_b_new) = (0u64, 0f64, 0u64, 0u64, 0u64, 0u64, 0u64);
        let (mut miss, mut miss_b, mut miss_bad, mut moved, mut moved_b, mut maybe) = (0u64, 0f64, 0u64, 0u64, 0f64, 0u64);
        let (mut eq, mut df) = (0u64, 0u64);
        for i in 0..a.n {
            match c.chk[i] { EQUAL => eq += 1, DIFFER => df += 1, UNREAD => unread += 1, _ => {} }
            if c.am[i] < 0 {
                if c.mv[i] >= 0 { moved += 1; moved_b += a.size[i]; continue; }
                miss += 1; miss_b += a.size[i];
                if c.maybe[i] >= 0 { maybe += 1; }
                if bad_name(a, c, i) { miss_bad += 1; }
                continue;
            }
            let st = c.st[i];
            if st == SIZE || c.chk[i] == DIFFER {
                ch += 1; ch_b += a.size[i];
                if st == SIZE { ch_size += 1 } else { ch_cont += 1 }
                if st != SIZE && st != DATE { ch_hidden += 1 }
                if c.newer[i] > 0 { ch_a_new += 1 } else if c.newer[i] < 0 { ch_b_new += 1 }
            } else if st == DATE && c.chk[i] != EQUAL {
                date += 1; date_b += a.size[i];
                if c.newer[i] > 0 { date_a_new += 1 } else { date_b_new += 1 }
            } else {
                same += 1; same_b += a.size[i];
                if st == CLOCK { clock += 1 }
                if st == DATE { date_same += 1 }
            }
        }
        let (mut extra, mut extra_b) = (0u64, 0f64);
        for j in 0..b.n { if c.bm[j] < 0 && c.bmv[j] < 0 { extra += 1; extra_b += b.size[j]; } }
        let (mut mf, mut ef) = (0u64, 0u64);
        for f in 1..a.nf { if c.fam[f] < 0 && c.fam[a.fparent[f] as usize] >= 0 { mf += 1; } }
        for g in 1..b.nf { if c.fbm[g] < 0 && c.fbm[b.fparent[g] as usize] >= 0 { ef += 1; } }
        let rf = (1..a.nf).filter(|&f| c.fam[f] >= 0 && c.fhow[f] == 1).count();
        let rn = (0..a.n).filter(|&i| c.am[i] >= 0 && c.how[i] == 1).count();
        let mut pk = [0u64; P_KINDS];
        let mut pitems = 0u64;
        for p in c.fprob.iter().chain(c.prob.iter()) {
            if !p.is_empty() { pitems += 1; }
            for (k, _) in p { pk[*k as usize] += 1; }
        }
        js(json!({
            "a": totals(a), "b": totals(b),
            "same": same, "sameBytes": same_b, "dateSame": date_same,
            "clock": { "n": clock, "shift": c.shift * 15 },
            "date": { "n": date, "bytes": date_b, "newerA": date_a_new, "newerB": date_b_new },
            "changed": { "n": ch, "bytes": ch_b, "size": ch_size, "contents": ch_cont, "hidden": ch_hidden, "newerA": ch_a_new, "newerB": ch_b_new },
            "missing": { "n": miss, "bytes": miss_b, "folders": mf, "badName": miss_bad },
            "extra": { "n": extra, "bytes": extra_b, "folders": ef },
            "moved": { "n": moved, "bytes": moved_b }, "maybe": maybe,
            "renamed": { "folders": rf, "files": rn },
            "checked": { "equal": eq, "differ": df, "unread": unread },
            "problems": { "chars": pk[0], "reserved": pk[1], "end": pk[2], "case": pk[3], "longName": pk[4], "longPath": pk[5], "fat32": pk[6], "items": pitems },
        }))
    })
}

const CATS: [&str; 11] = ["missing", "extra", "changed", "date", "datesame", "clock", "unread", "moved", "maybe", "renamed", "problems"];

/// One kind of difference, in path order: { total, items } from item `from`, at most `n`.
///   missing  [1, folder, files, bytes, found elsewhere, name problems] a folder the copy lacks (whole), or [0, file, the
///            copy's file of its name and size elsewhere or −1, name problems] (bits 1 << kind; with a missing folder's);
///            flat: every file, and the empty folders, never a folder's files folded into it
///   extra    the same for the copy: [1, folder, files, bytes, found, 0], [0, file, the original's file or −1, 0]
///   changed  [file, copy's file, 1 another size | 2 other contents, newer]; date [file, copy's file, newer];
///   clock, datesame (compared equal though their dates differ), unread [file, copy's file]
///   moved    [file, copy's file] found by their contents; maybe [file, copy's file] the same name and size
///   renamed  [1 folder | 0 file, original's, copy's]
///   problems [kind, 1 folder | 0 file, id, detail]; kind: only that kind
pub fn list(input: &[u8]) -> R {
    let v = arg(input)?;
    let cat = v.get("cat").and_then(|x| x.as_str()).unwrap_or("").to_string();
    if !CATS.contains(&cat.as_str()) { return Err(format!("there is no list “{cat}”")); }
    let from = num(&v, "from", 0.0).max(0.0) as usize;
    let n = num(&v, "n", 200.0).max(0.0) as usize;
    let kind = num(&v, "kind", -1.0);
    let flat = flag(&v, "flat", false);
    with(|s| {
        let (a, b, c) = (&s.a, &s.b, cmp(s)?);
        let mut total = 0usize;
        let mut items: Vec<Value> = Vec::new();
        let mut put = |item: Value| { if total >= from && items.len() < n { items.push(item); } total += 1; };
        // files inside a folder the other side lacks that were found elsewhere by their contents
        let found = |side: &Side, top: usize, mv: &[i32], fmatch: &[i32]| -> u64 {
            let mut k = 0u64;
            let mut st = vec![top];
            while let Some(f) = st.pop() {
                for &i in side.files(f) { if mv[i as usize] >= 0 { k += 1; } }
                for &g in side.subs(f) { if fmatch[g as usize] < 0 { st.push(g as usize); } }
            }
            k
        };
        // the name problems of a folder the copy lacks, with those of the missing folders it is in
        let fpm = |f0: usize| -> u32 {
            let (mut m, mut f) = (0u32, f0);
            while f > 0 && c.fam[f] < 0 { m |= mask(&c.fprob[f]); f = a.fparent[f] as usize; }
            m
        };
        match cat.as_str() {
            "missing" => walk(a, &mut |node| match node {
                Node::Folder(f) => {
                    if f == 0 || c.fam[f] >= 0 { return true; }
                    if !flat { put(json!([1, f, a.ffiles[f], a.fbytes[f], found(a, f, &c.mv, &c.fam), fpm(f)])); return false; }
                    if a.files(f).is_empty() && a.subs(f).is_empty() { put(json!([1, f, 0, 0, 0, fpm(f)])); }
                    true
                }
                Node::File(i) => {
                    if c.am[i] < 0 && c.mv[i] < 0 { put(json!([0, i, c.maybe[i], mask(&c.prob[i]) | fpm(a.parent[i] as usize)])); }
                    true
                }
            }),
            "extra" => walk(b, &mut |node| match node {
                Node::Folder(g) => {
                    if g == 0 || c.fbm[g] >= 0 { return true; }
                    if !flat { put(json!([1, g, b.ffiles[g], b.fbytes[g], found(b, g, &c.bmv, &c.fbm), 0])); return false; }
                    if b.files(g).is_empty() && b.subs(g).is_empty() { put(json!([1, g, 0, 0, 0, 0])); }
                    true
                }
                Node::File(j) => { if c.bm[j] < 0 && c.bmv[j] < 0 { put(json!([0, j, c.bmaybe[j], 0])); } true }
            }),
            _ => walk(a, &mut |node| {
                match node {
                    Node::Folder(f) => {
                        if cat == "renamed" && f > 0 && c.fam[f] >= 0 && c.fhow[f] == 1 { put(json!([1, f, c.fam[f]])); }
                        if cat == "problems" && f > 0 { for (k, d) in &c.fprob[f] { if kind < 0.0 || kind == *k as f64 { put(json!([k, 1, f, d])); } } }
                    }
                    Node::File(i) => {
                        let j = c.am[i];
                        let (st, chk) = (c.st[i], c.chk[i]);
                        match cat.as_str() {
                            "changed" => if j >= 0 && (st == SIZE || chk == DIFFER) { put(json!([i, j, if st == SIZE { 1 } else { 2 }, c.newer[i]])); },
                            "date" => if j >= 0 && st == DATE && chk != EQUAL && chk != DIFFER { put(json!([i, j, c.newer[i]])); },
                            "datesame" => if j >= 0 && st == DATE && chk == EQUAL { put(json!([i, j])); },
                            "clock" => if j >= 0 && st == CLOCK && chk != DIFFER { put(json!([i, j])); },
                            "unread" => if j >= 0 && chk == UNREAD { put(json!([i, j])); },
                            "moved" => if c.mv[i] >= 0 { put(json!([i, c.mv[i]])); },
                            "maybe" => if j < 0 && c.mv[i] < 0 && c.maybe[i] >= 0 { put(json!([i, c.maybe[i]])); },
                            "renamed" => if j >= 0 && c.how[i] == 1 { put(json!([0, i, j])); },
                            "problems" => for (k, d) in &c.prob[i] { if kind < 0.0 || kind == *k as f64 { put(json!([k, 0, i, d])); } },
                            _ => {}
                        }
                    }
                }
                true
            }),
        }
        js(json!({ "total": total, "items": items }))
    })
}

/// What to read to compare contents. mode "date": the files of one size whose dates differ; "all": every pair of one size.
/// Output: u32 pairs, (i32 the original's, i32 the copy's) each; u32 and the original's unmatched files that share a size
/// with an unmatched file of the copy; u32 and the copy's that share one with the original's; f64 the bytes all that is.
/// Empty files are left out (all of them are alike), and so are pairs already compared.
pub fn work(input: &[u8]) -> R {
    let v = arg(input)?;
    let all = v.get("mode").and_then(|x| x.as_str()) == Some("all");
    with(|s| {
        let (a, b, c) = (&s.a, &s.b, cmp(s)?);
        let mut pairs: Vec<(i32, i32)> = Vec::new();
        let mut bytes = 0f64;
        let mut sa: HashMap<u64, ()> = HashMap::new();
        let mut sb: HashMap<u64, ()> = HashMap::new();
        for i in 0..a.n { if c.am[i] < 0 && c.mv[i] < 0 && a.size[i] > 0.0 { sa.insert(a.size[i] as u64, ()); } }
        for j in 0..b.n { if c.bm[j] < 0 && c.bmv[j] < 0 && b.size[j] > 0.0 { sb.insert(b.size[j] as u64, ()); } }
        let mut ca: Vec<i32> = Vec::new();
        let mut cb: Vec<i32> = Vec::new();
        walk(a, &mut |node| {
            if let Node::File(i) = node {
                let j = c.am[i];
                if j >= 0 {
                    let st = c.st[i];
                    if a.size[i] > 0.0 && c.chk[i] == UNCHECKED && (st == DATE || (all && (st == SAME || st == CLOCK))) {
                        pairs.push((i as i32, j)); bytes += 2.0 * a.size[i];
                    }
                } else if c.mv[i] < 0 && a.size[i] > 0.0 && sb.contains_key(&(a.size[i] as u64)) { ca.push(i as i32); bytes += a.size[i]; }
            }
            true
        });
        walk(b, &mut |node| {
            if let Node::File(j) = node {
                if c.bm[j] < 0 && c.bmv[j] < 0 && b.size[j] > 0.0 && sa.contains_key(&(b.size[j] as u64)) { cb.push(j as i32); bytes += b.size[j]; }
            }
            true
        });
        let mut out = Vec::with_capacity(20 + pairs.len() * 8 + (ca.len() + cb.len()) * 4);
        out.extend_from_slice(&(pairs.len() as u32).to_le_bytes());
        for (i, j) in &pairs { out.extend_from_slice(&i.to_le_bytes()); out.extend_from_slice(&j.to_le_bytes()); }
        out.extend_from_slice(&(ca.len() as u32).to_le_bytes());
        for i in &ca { out.extend_from_slice(&i.to_le_bytes()); }
        out.extend_from_slice(&(cb.len() as u32).to_le_bytes());
        for j in &cb { out.extend_from_slice(&j.to_le_bytes()); }
        out.extend_from_slice(&bytes.to_le_bytes());
        Ok(out)
    })
}

/// The contents compared by the page. Input: u32 count, then (i32 the original's file, u8 1 equal | 2 differ | 3 not read).
pub fn verdict(input: &[u8]) -> R {
    let mut r = Rd { b: input, at: 0 };
    let k = r.u32()? as usize;
    with_mut(|s| {
        let n = s.a.n;
        let c = s.c.as_mut().ok_or("the folders have not been compared")?;
        for _ in 0..k {
            let i = i32::from_le_bytes(r.take(4)?.try_into().unwrap());
            let v = r.take(1)?[0];
            if i < 0 || i as usize >= n || c.am[i as usize] < 0 { return Err(format!("file {i} has no copy to compare")); }
            if !(EQUAL..=UNREAD).contains(&v) { return Err(format!("no such verdict: {v}")); }
            c.chk[i as usize] = v;
        }
        Ok(())
    })?;
    summary()
}

/// Unmatched files paired by their contents. Input: u32 count, then (u8 0 the original | 1 the copy, i32 file, 32 bytes of
/// its hash). Each of the original's is paired with one of the copy's of the same size and hash — the one of its own name
/// first, else the first given.
pub fn moves(input: &[u8]) -> R {
    let mut r = Rd { b: input, at: 0 };
    let k = r.u32()? as usize;
    with_mut(|s| {
        let (a, b) = (&s.a, &s.b);
        let c = s.c.as_mut().ok_or("the folders have not been compared")?;
        let mut aa: Vec<(usize, [u8; 32])> = Vec::new();
        let mut pool: HashMap<(u64, [u8; 32]), Vec<usize>> = HashMap::new();
        for _ in 0..k {
            let side = r.take(1)?[0];
            let id = i32::from_le_bytes(r.take(4)?.try_into().unwrap());
            let h: [u8; 32] = r.take(32)?.try_into().unwrap();
            match side {
                0 => {
                    if id < 0 || id as usize >= a.n || c.am[id as usize] >= 0 { return Err(format!("file {id} of the original has its copy already")); }
                    aa.push((id as usize, h));
                }
                1 => {
                    if id < 0 || id as usize >= b.n || c.bm[id as usize] >= 0 { return Err(format!("file {id} of the copy has its original already")); }
                    pool.entry((b.size[id as usize] as u64, h)).or_default().push(id as usize);
                }
                _ => return Err(format!("no such side: {side}")),
            }
        }
        for (i, h) in aa {
            if c.mv[i] >= 0 { continue; }
            if let Some(v) = pool.get(&(a.size[i] as u64, h)) {
                let bmv = &c.bmv;
                let pick = v.iter().copied().filter(|&j| bmv[j] < 0).find(|&j| b.name(j) == a.name(i))
                    .or_else(|| v.iter().copied().find(|&j| bmv[j] < 0));
                if let Some(j) = pick { c.mv[i] = j as i32; c.bmv[j] = i as i32; }
            }
        }
        Ok(())
    })?;
    summary()
}
