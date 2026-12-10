//! The Folder Space Map's engine (feature "folders"). A folder tree arrives as numbers only — each folder's parent, each
//! file's folder, size, date, kind and extension (the names stay in the page) — and stays here while the tab is open:
//!   folders:load   the tree (binary, below) → each folder's totals (binary)
//!   folders:layout nested boxes of a folder: d3-hierarchy's squarified treemap with its padding, ported operation for
//!                  operation (d3-hierarchy 3.1.3, ISC: squarifyRatio, treemapDice, treemapSlice and the treemap's
//!                  positionNode), so every box is the one d3 gives; folders too small to hold their contents are not
//!                  opened, boxes smaller than a pixel are not given, and at most `max` boxes, shallow ones first
//!   folders:kids   a folder's contents, largest first
//!   folders:top    the biggest, oldest or newest files of a folder and the folders inside it
//!   folders:kinds  bytes and files of each kind; folders:exts the extensions that fill the most
//!   folders:same   files of one size (two and more), the duplicates' candidates
//!   folders:dupes  candidates whose hashes agree, grouped (binary in: ids and 16-byte hashes)
use crate::{arg, js, R};
use serde_json::{json, Value};
use std::cell::RefCell;

/// Kinds of file (the page names them): videos, pictures, music, documents, archives, programs, code and data, other.
pub const K: usize = 8;

struct Tree {
    fparent: Vec<i32>,
    parent: Vec<i32>,
    size: Vec<u64>,
    mtime: Vec<f64>,
    kind: Vec<u8>,
    ext: Vec<u32>,
    fsize: Vec<u64>,
    ffolders: Vec<u64>,
    fkind: Vec<u64>,
    start: Vec<u32>,
    kids: Vec<i32>,
    pre: Vec<u32>,
}

thread_local! { static TREE: RefCell<Option<Tree>> = RefCell::new(None); }

struct Rd<'a> { b: &'a [u8], at: usize }
impl<'a> Rd<'a> {
    fn take(&mut self, n: usize) -> Result<&'a [u8], String> {
        if self.at + n > self.b.len() { return Err("the folder list is cut short".into()); }
        let s = &self.b[self.at..self.at + n];
        self.at += n;
        Ok(s)
    }
    fn u32(&mut self) -> Result<u32, String> { Ok(u32::from_le_bytes(self.take(4)?.try_into().unwrap())) }
    fn i32s(&mut self, n: usize) -> Result<Vec<i32>, String> { Ok(self.take(n * 4)?.chunks_exact(4).map(|c| i32::from_le_bytes(c.try_into().unwrap())).collect()) }
    fn u32s(&mut self, n: usize) -> Result<Vec<u32>, String> { Ok(self.take(n * 4)?.chunks_exact(4).map(|c| u32::from_le_bytes(c.try_into().unwrap())).collect()) }
    fn f64s(&mut self, n: usize) -> Result<Vec<f64>, String> { Ok(self.take(n * 8)?.chunks_exact(8).map(|c| f64::from_le_bytes(c.try_into().unwrap())).collect()) }
}

fn with<T>(f: impl FnOnce(&Tree) -> Result<T, String>) -> Result<T, String> {
    TREE.with(|t| match t.borrow().as_ref() { Some(t) => f(t), None => Err("no folder has been read".into()) })
}

const MAX_SIZE: f64 = 9007199254740992.0; // 2^53: sizes add up exactly below it

/// Input: u32 folders, u32 files, i32 folder parents (−1 for the first; every other a folder listed before it), i32 the
/// files' folders, f64 sizes (whole bytes), f64 dates (ms; NaN unknown), u32 extensions (the page's numbers), u8 kinds.
/// Output: five f64 per folder, in order — bytes, files, folders inside it (all levels), newest and oldest date (NaN
/// when it holds no file).
pub fn load(input: &[u8]) -> R {
    let mut r = Rd { b: input, at: 0 };
    let nf = r.u32()? as usize;
    let n = r.u32()? as usize;
    if nf == 0 { return Err("a tree needs its first folder".into()); }
    let fparent = r.i32s(nf)?;
    let parent = r.i32s(n)?;
    let sizes = r.f64s(n)?;
    let mtime = r.f64s(n)?;
    let ext = r.u32s(n)?;
    let kind = r.take(n)?.to_vec();
    if r.at != input.len() { return Err("the folder list is longer than it says".into()); }
    if fparent[0] != -1 { return Err("the first folder has a parent".into()); }
    for (f, &p) in fparent.iter().enumerate().skip(1) {
        if p < 0 || p as usize >= f { return Err(format!("folder {f} comes before its parent")); }
    }
    let mut size = Vec::with_capacity(n);
    for i in 0..n {
        let p = parent[i];
        if p < 0 || p as usize >= nf { return Err(format!("file {i} is in no folder")); }
        let s = sizes[i];
        if !(s >= 0.0 && s <= MAX_SIZE) || s.fract() != 0.0 { return Err(format!("file {i} has a size of {s}")); }
        size.push(s as u64);
        if kind[i] as usize >= K { return Err(format!("file {i} has no kind")); }
    }
    let mut fsize = vec![0u64; nf];
    let mut ffiles = vec![0u64; nf];
    let mut ffolders = vec![0u64; nf];
    let mut fnew = vec![f64::NEG_INFINITY; nf];
    let mut fold = vec![f64::INFINITY; nf];
    let mut fkind = vec![0u64; nf * K];
    for i in 0..n {
        let p = parent[i] as usize;
        fsize[p] += size[i];
        ffiles[p] += 1;
        fkind[p * K + kind[i] as usize] += size[i];
        let t = mtime[i];
        if !t.is_nan() {
            if t > fnew[p] { fnew[p] = t; }
            if t < fold[p] { fold[p] = t; }
        }
    }
    for f in (1..nf).rev() {
        let p = fparent[f] as usize;
        fsize[p] += fsize[f];
        ffiles[p] += ffiles[f];
        ffolders[p] += ffolders[f] + 1;
        if fnew[f] > fnew[p] { fnew[p] = fnew[f]; }
        if fold[f] < fold[p] { fold[p] = fold[f]; }
        for k in 0..K { fkind[p * K + k] += fkind[f * K + k]; }
    }
    if fsize[0] as f64 > MAX_SIZE { return Err("the files add up to more than 8 PB".into()); }
    // contents: the folders inside it in their order, then its files in theirs; largest first, equal ones as they came
    let mut count = vec![0u32; nf + 1];
    for &p in &fparent[1..] { count[p as usize] += 1; }
    for &p in &parent { count[p as usize] += 1; }
    let mut start = vec![0u32; nf + 1];
    for f in 0..nf { start[f + 1] = start[f] + count[f]; }
    let mut fill: Vec<u32> = start[..nf].to_vec();
    let mut kids = vec![0i32; (nf - 1) + n];
    for (f, &p) in fparent.iter().enumerate().skip(1) {
        let p = p as usize;
        kids[fill[p] as usize] = f as i32;
        fill[p] += 1;
    }
    for (i, &p) in parent.iter().enumerate() {
        let p = p as usize;
        kids[fill[p] as usize] = -1 - i as i32;
        fill[p] += 1;
    }
    for f in 0..nf {
        let s = &mut kids[start[f] as usize..start[f + 1] as usize];
        s.sort_by(|a, b| {
            let va = if *a >= 0 { fsize[*a as usize] } else { size[(-1 - *a) as usize] };
            let vb = if *b >= 0 { fsize[*b as usize] } else { size[(-1 - *b) as usize] };
            vb.cmp(&va)
        });
    }
    // pre-order numbers: a folder's subtree is pre[f] ..= pre[f] + ffolders[f]
    let mut pre = vec![0u32; nf];
    let mut stack = vec![0usize];
    let mut c = 0u32;
    while let Some(f) = stack.pop() {
        pre[f] = c;
        c += 1;
        for &k in kids[start[f] as usize..start[f + 1] as usize].iter().rev() {
            if k >= 0 { stack.push(k as usize); }
        }
    }
    let mut out = Vec::with_capacity(nf * 40);
    let put = |out: &mut Vec<u8>, v: f64| out.extend_from_slice(&v.to_le_bytes());
    for f in 0..nf { put(&mut out, fsize[f] as f64); }
    for f in 0..nf { put(&mut out, ffiles[f] as f64); }
    for f in 0..nf { put(&mut out, ffolders[f] as f64); }
    for f in 0..nf { put(&mut out, if fnew[f].is_finite() { fnew[f] } else { f64::NAN }); }
    for f in 0..nf { put(&mut out, if fold[f].is_finite() { fold[f] } else { f64::NAN }); }
    TREE.with(|t| *t.borrow_mut() = Some(Tree { fparent, parent, size, mtime, kind, ext, fsize, ffolders, fkind, start, kids, pre }));
    Ok(out)
}

impl Tree {
    fn value(&self, k: i32) -> u64 { if k >= 0 { self.fsize[k as usize] } else { self.size[(-1 - k) as usize] } }
    fn inside(&self, node: usize, file: usize) -> bool {
        let p = self.pre[self.parent[file] as usize];
        let a = self.pre[node];
        p >= a && (p - a) as u64 <= self.ffolders[node]
    }
    fn kids(&self, f: usize) -> &[i32] { &self.kids[self.start[f] as usize..self.start[f + 1] as usize] }
    fn main_kind(&self, f: usize) -> u8 {
        let row = &self.fkind[f * K..f * K + K];
        let mut best = 0;
        for k in 1..K { if row[k] > row[best] { best = k; } }
        best as u8
    }
    fn node(&self, a: &Value) -> Result<usize, String> {
        let f = a.get("node").and_then(|x| x.as_i64()).unwrap_or(0);
        if f < 0 || f as usize >= self.fparent.len() { return Err(format!("there is no folder {f}")); }
        Ok(f as usize)
    }
}

/// JavaScript's Math.max of two numbers (NaN if either is NaN — Rust's f64::max would pick the other).
fn jmax(a: f64, b: f64) -> f64 { if a.is_nan() || b.is_nan() { f64::NAN } else if a > b { a } else { b } }

/// d3-hierarchy's squarifyRatio over values largest first (zero values at the end take no room and get no box),
/// treemapDice for rows across, treemapSlice for rows down — the same operations in the same order, so the same
/// numbers. `boxes[i]` gets value i's tile.
pub fn squarify(vals: &[f64], total: f64, ratio: f64, mut x0: f64, mut y0: f64, x1: f64, y1: f64, boxes: &mut [[f64; 4]]) {
    let n = vals.len();
    let (mut i0, mut i1) = (0usize, 0usize);
    let mut value = total;
    while i0 < n {
        let dx = x1 - x0;
        let dy = y1 - y0;
        // find the next non-empty node
        let mut sum;
        loop {
            sum = vals[i1];
            i1 += 1;
            if !(sum == 0.0 && i1 < n) { break; }
        }
        let mut min_v = sum;
        let mut max_v = sum;
        let alpha = jmax(dy / dx, dx / dy) / (value * ratio);
        let mut beta = sum * sum * alpha;
        let mut min_ratio = jmax(max_v / beta, beta / min_v);
        // keep adding nodes while the aspect ratio maintains or improves
        while i1 < n {
            let v = vals[i1];
            sum += v;
            if v < min_v { min_v = v; }
            if v > max_v { max_v = v; }
            beta = sum * sum * alpha;
            let new_ratio = jmax(max_v / beta, beta / min_v);
            if new_ratio > min_ratio { sum -= v; break; }
            min_ratio = new_ratio;
            i1 += 1;
        }
        // d3: treemapDice(row, x0, y0, x1, value ? y0 += dy * sumValue / value : y1) — the arguments are read left to
        // right, so the row gets the old y0 and the new one as its bottom (treemapSlice likewise with x0)
        if dx < dy {
            let old = y0;
            let bottom = if value != 0.0 { y0 += dy * sum / value; y0 } else { y1 };
            dice(&vals[i0..i1], sum, x0, old, x1, bottom, &mut boxes[i0..i1]);
        } else {
            let old = x0;
            let right = if value != 0.0 { x0 += dx * sum / value; x0 } else { x1 };
            slice(&vals[i0..i1], sum, old, y0, right, y1, &mut boxes[i0..i1]);
        }
        value -= sum;
        i0 = i1;
    }
}

fn dice(vals: &[f64], value: f64, mut x0: f64, y0: f64, x1: f64, y1: f64, out: &mut [[f64; 4]]) {
    let k = if value != 0.0 { (x1 - x0) / value } else { value };
    for (i, &v) in vals.iter().enumerate() {
        let a = x0;
        x0 += v * k;
        out[i] = [a, y0, x0, y1];
    }
}

fn slice(vals: &[f64], value: f64, x0: f64, mut y0: f64, x1: f64, y1: f64, out: &mut [[f64; 4]]) {
    let k = if value != 0.0 { (y1 - y0) / value } else { value };
    for (i, &v) in vals.iter().enumerate() {
        let a = y0;
        y0 += v * k;
        out[i] = [x0, a, x1, y0];
    }
}

/// The bytes a group of equal files could free: all but one.
fn waste(size: u64, n: usize) -> u128 { size as u128 * (n as u128 - 1) }

fn num(a: &Value, k: &str, d: f64) -> f64 { a.get(k).and_then(|x| x.as_f64()).unwrap_or(d) }

/// Nested boxes of folder `node` in a w × h area: the folder (flag 3), then level by level each folder or file whose box
/// is at least `min` wide and tall (folders open — flag 2, a header of `hdr` and `pad` round their contents — when at
/// least `minw` wide and `hdr + minh` tall; else flag 1). `gap` between neighbours (d3's paddingInner). Eight f64 a box:
/// x0, y0, x1, y1, the folder (≥ 0) or −1 − the file, flag, depth, kind (a folder's: the kind that fills it most).
/// Before them: the count and 1 when `max` stopped it.
pub fn layout(input: &[u8]) -> R {
    let a = arg(input)?;
    with(|t| {
        let node = t.node(&a)?;
        let (w, h) = (num(&a, "w", 0.0), num(&a, "h", 0.0));
        if !(w > 0.0 && h > 0.0 && w < 1e7 && h < 1e7) { return Err("the map has no room".into()); }
        let hdr = num(&a, "hdr", 16.0);
        let pad = num(&a, "pad", 2.0);
        let gap = num(&a, "gap", 1.0);
        let minw = num(&a, "minw", 30.0);
        let minh = num(&a, "minh", 14.0);
        let min = num(&a, "min", 1.0);
        let max = num(&a, "max", 30000.0).max(1.0) as usize;
        let ratio = num(&a, "ratio", 1.0).max(1.0);
        let mut out: Vec<f64> = vec![0.0, 0.0];
        let mut count = 0usize;
        let mut cut = false;
        let put = |out: &mut Vec<f64>, b: [f64; 4], r: i32, flag: u8, depth: u32, kind: u8| {
            out.extend_from_slice(&[b[0], b[1], b[2], b[3], r as f64, flag as f64, depth as f64, kind as f64]);
        };
        put(&mut out, [0.0, 0.0, w, h], node as i32, 3, 0, t.main_kind(node));
        count += 1;
        let mut queue = std::collections::VecDeque::new();
        queue.push_back((node, [0.0, 0.0, w, h], 0u32, true));
        let mut vals: Vec<f64> = Vec::new();
        let mut tiles: Vec<[f64; 4]> = Vec::new();
        'outer: while let Some((f, b, depth, root)) = queue.pop_front() {
            let total = t.fsize[f] as f64;
            if total == 0.0 { continue; }
            // d3's positionNode: p = paddingInner / 2 for the contents, which take paddingLeft − p … from the box
            let p = gap / 2.0;
            let top = if root { pad } else { hdr };
            let mut x0 = b[0] + (pad - p);
            let mut y0 = b[1] + (top - p);
            let mut x1 = b[2] - (pad - p);
            let mut y1 = b[3] - (pad - p);
            if x1 < x0 { x0 = (x0 + x1) / 2.0; x1 = x0; }
            if y1 < y0 { y0 = (y0 + y1) / 2.0; y1 = y0; }
            let kids = t.kids(f);
            vals.clear();
            vals.extend(kids.iter().map(|&k| t.value(k) as f64));
            let live = vals.iter().take_while(|&&v| v > 0.0).count();
            tiles.clear();
            tiles.resize(live, [0.0; 4]);
            squarify(&vals[..live], total, ratio, x0, y0, x1, y1, &mut tiles);
            for i in 0..live {
                // each child: its tile less p on every side (d3: paddingStack[depth])
                let tb = tiles[i];
                let mut cx0 = tb[0] + p;
                let mut cy0 = tb[1] + p;
                let mut cx1 = tb[2] - p;
                let mut cy1 = tb[3] - p;
                if cx1 < cx0 { cx0 = (cx0 + cx1) / 2.0; cx1 = cx0; }
                if cy1 < cy0 { cy0 = (cy0 + cy1) / 2.0; cy1 = cy0; }
                if cx1 - cx0 < min || cy1 - cy0 < min { continue; }
                if count >= max { cut = true; break 'outer; }
                let k = kids[i];
                let cb = [cx0, cy0, cx1, cy1];
                if k >= 0 {
                    let g = k as usize;
                    let opens = t.start[g + 1] > t.start[g] && cx1 - cx0 >= minw && cy1 - cy0 >= hdr + minh;
                    put(&mut out, cb, k, if opens { 2 } else { 1 }, depth + 1, t.main_kind(g));
                    if opens { queue.push_back((g, cb, depth + 1, false)); }
                } else {
                    put(&mut out, cb, k, 0, depth + 1, t.kind[(-1 - k) as usize]);
                }
                count += 1;
            }
        }
        out[0] = count as f64;
        out[1] = if cut { 1.0 } else { 0.0 };
        let mut bytes = Vec::with_capacity(out.len() * 8);
        for v in out { bytes.extend_from_slice(&v.to_le_bytes()); }
        Ok(bytes)
    })
}

/// A folder's contents, largest first: the first `max` (folders ≥ 0, files −1 − id) and how many there are.
pub fn kids(input: &[u8]) -> R {
    let a = arg(input)?;
    with(|t| {
        let f = t.node(&a)?;
        let max = num(&a, "max", 500.0).max(0.0) as usize;
        let k = t.kids(f);
        js(json!({ "total": k.len(), "kids": &k[..k.len().min(max)] }))
    })
}

/// The biggest (`by`: "size"), oldest ("old") or newest ("new") files of folder `node` and the folders inside it: the
/// first `n`, and how many files there are. Ties: the file listed first.
pub fn top(input: &[u8]) -> R {
    let a = arg(input)?;
    with(|t| {
        let f = t.node(&a)?;
        let n = num(&a, "n", 100.0).max(0.0) as usize;
        let by = crate::s(&a, "by");
        let mut ids: Vec<u32> = (0..t.parent.len()).filter(|&i| t.inside(f, i)).map(|i| i as u32).collect();
        let total = ids.len();
        if by == "old" || by == "new" { ids.retain(|&i| !t.mtime[i as usize].is_nan()); }
        let cmp = |x: &u32, y: &u32| -> std::cmp::Ordering {
            let (i, j) = (*x as usize, *y as usize);
            let o = match by {
                "old" => t.mtime[i].total_cmp(&t.mtime[j]),
                "new" => t.mtime[j].total_cmp(&t.mtime[i]),
                _ => t.size[j].cmp(&t.size[i]),
            };
            o.then(i.cmp(&j))
        };
        if ids.len() > n && n > 0 { ids.select_nth_unstable_by(n - 1, cmp); ids.truncate(n); }
        if n == 0 { ids.clear(); }
        ids.sort_by(cmp);
        js(json!({ "ids": ids, "total": total }))
    })
}

/// Bytes and files of each kind in folder `node` (all levels).
pub fn kinds(input: &[u8]) -> R {
    let a = arg(input)?;
    with(|t| {
        let f = t.node(&a)?;
        let mut files = [0u64; K];
        for i in 0..t.parent.len() { if t.inside(f, i) { files[t.kind[i] as usize] += 1; } }
        let bytes: Vec<u64> = t.fkind[f * K..f * K + K].to_vec();
        js(json!({ "bytes": bytes, "files": files }))
    })
}

/// The extensions that fill folder `node` most: [extension, bytes, files] for the first `n`, and how many there are.
pub fn exts(input: &[u8]) -> R {
    let a = arg(input)?;
    with(|t| {
        let f = t.node(&a)?;
        let n = num(&a, "n", 30.0).max(0.0) as usize;
        let top = t.ext.iter().copied().max().map(|m| m as usize + 1).unwrap_or(0);
        let mut acc = vec![(0u64, 0u64); top];
        for i in 0..t.parent.len() {
            if t.inside(f, i) { let e = &mut acc[t.ext[i] as usize]; e.0 += t.size[i]; e.1 += 1; }
        }
        let mut list: Vec<(u32, u64, u64)> = acc.iter().enumerate().filter(|x| x.1 .1 > 0).map(|(e, x)| (e as u32, x.0, x.1)).collect();
        list.sort_by(|x, y| y.1.cmp(&x.1).then(y.2.cmp(&x.2)).then(x.0.cmp(&y.0)));
        let total = list.len();
        list.truncate(n);
        js(json!({ "exts": list.iter().map(|x| json!([x.0, x.1, x.2])).collect::<Vec<_>>(), "total": total }))
    })
}

/// Files of folder `node` that share their size with another (at least `min` bytes): groups of ids, the group that
/// could free the most first (size × (files − 1)); how many files, and the bytes a first look reads (`slice` of each).
pub fn same(input: &[u8]) -> R {
    let a = arg(input)?;
    with(|t| {
        let f = t.node(&a)?;
        let min = num(&a, "min", 1.0).max(1.0) as u64;
        let slice = num(&a, "slice", 4194304.0).max(1.0) as u64;
        let mut ids: Vec<u32> = (0..t.parent.len()).filter(|&i| t.size[i] >= min && t.inside(f, i)).map(|i| i as u32).collect();
        ids.sort_by(|x, y| t.size[*y as usize].cmp(&t.size[*x as usize]).then(x.cmp(y)));
        let mut groups: Vec<(u64, Vec<u32>)> = Vec::new();
        let mut i = 0;
        while i < ids.len() {
            let s = t.size[ids[i] as usize];
            let mut j = i + 1;
            while j < ids.len() && t.size[ids[j] as usize] == s { j += 1; }
            if j - i >= 2 { groups.push((s, ids[i..j].to_vec())); }
            i = j;
        }
        groups.sort_by(|x, y| waste(y.0, y.1.len()).cmp(&waste(x.0, x.1.len())).then(y.0.cmp(&x.0)));
        let files: usize = groups.iter().map(|g| g.1.len()).sum();
        let read: u64 = groups.iter().map(|g| g.0.min(slice) * g.1.len() as u64).sum();
        js(json!({ "groups": groups.iter().map(|g| json!([g.0, g.1])).collect::<Vec<_>>(), "files": files, "read": read }))
    })
}

/// Files whose size and hash agree, grouped (two and more): the group that frees the most first. Input: u32 count,
/// i32 file ids, 16 bytes of hash each.
pub fn dupes(input: &[u8]) -> R {
    let mut r = Rd { b: input, at: 0 };
    let n = r.u32()? as usize;
    let ids = r.i32s(n)?;
    let hs = r.take(n * 16)?;
    if r.at != input.len() { return Err("the hashes do not match the files".into()); }
    with(|t| {
        let mut list: Vec<(u64, &[u8], i32)> = Vec::with_capacity(n);
        for (k, &i) in ids.iter().enumerate() {
            if i < 0 || i as usize >= t.parent.len() { return Err(format!("there is no file {i}")); }
            list.push((t.size[i as usize], &hs[k * 16..k * 16 + 16], i));
        }
        list.sort_by(|x, y| y.0.cmp(&x.0).then(x.1.cmp(y.1)).then(x.2.cmp(&y.2)));
        let mut groups: Vec<(u64, Vec<i32>)> = Vec::new();
        let mut i = 0;
        while i < list.len() {
            let mut j = i + 1;
            while j < list.len() && list[j].0 == list[i].0 && list[j].1 == list[i].1 { j += 1; }
            if j - i >= 2 { groups.push((list[i].0, list[i..j].iter().map(|x| x.2).collect())); }
            i = j;
        }
        groups.sort_by(|x, y| waste(y.0, y.1.len()).cmp(&waste(x.0, x.1.len())).then(y.0.cmp(&x.0)).then(x.1[0].cmp(&y.1[0])));
        js(json!({ "groups": groups.iter().map(|g| json!([g.0, g.1])).collect::<Vec<_>>() }))
    })
}
