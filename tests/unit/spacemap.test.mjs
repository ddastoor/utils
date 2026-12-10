// The Folder Space Map's engine (devcore-folders.wasm, wasm/devcore/src/folders.rs) and its page-side list (src/lib/spacemap.ts).
//  - The nested boxes are held to d3-hierarchy 3.1.3 itself (its treemap with squarify, paddingTop / Left / Right / Bottom and
//    paddingInner — the engine ports it operation for operation): on random folder trees every box the engine gives is d3's to
//    the last bit, and every box d3 gives that the engine's rules show (a parent that opens, at least `min` across) is given.
//  - Totals, the biggest / oldest / newest files of a folder, kinds, extensions, files of one size and groups of equal
//    hashes against plain references written here; the limits; the errors in words; a million files timed.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const d3 = require('d3-hierarchy');

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export default async (t, { load, wasm }) => {
  const { bindDevcore } = await load('/src/wasm/devcore.ts');
  const S = await load('/src/lib/spacemap.ts');
  const fresh = async () => S.spaceEngine(bindDevcore(await wasm('devcore-folders')));
  const eng = await fresh();

  // ---- the page's list
  t.eq(S.extOfName('Movie.MP4'), 'mp4', 'an extension in lower case');
  t.eq(S.extOfName('.bashrc'), '', 'a name that starts with its only dot has none');
  t.eq(S.extOfName('archive.tar.gz'), 'gz', 'the last part');
  t.eq(S.extOfName('README'), '', 'none');
  t.eq(S.extOfName('x.'), '', 'a dot at the end: none');
  t.eq(S.extOfName('a.averyverylongext'), '', 'longer than 12 letters: none');
  t.eq(S.KINDS[S.kindOfExt('mkv')].name, 'Videos', 'mkv is a video');
  t.eq(S.KINDS[S.kindOfExt('heic')].name, 'Pictures', 'heic is a picture');
  t.eq(S.KINDS[S.kindOfExt('flac')].name, 'Music & sound', 'flac is sound');
  t.eq(S.KINDS[S.kindOfExt('docx')].name, 'Documents', 'docx is a document');
  t.eq(S.KINDS[S.kindOfExt('iso')].name, 'Archives & disk images', 'iso is a disk image');
  t.eq(S.KINDS[S.kindOfExt('msi')].name, 'Programs', 'msi is a program');
  t.eq(S.KINDS[S.kindOfExt('gguf')].name, 'Code & data', 'gguf is data');
  t.eq(S.KINDS[S.kindOfExt('xyz')].name, 'Other', 'an unknown extension is Other');
  t.eq(S.KINDS[S.kindOf('recording.ts', 3e8)].name, 'Videos', 'a large .ts is a video stream');
  t.eq(S.KINDS[S.kindOf('index.ts', 4000)].name, 'Code & data', 'a small .ts is TypeScript');
  t.eq(S.KINDS[S.kindOf('lib.dom.d.ts', 2e6)].name, 'Code & data', 'a .d.ts is TypeScript, however large');
  t.eq(S.KINDS[S.kindOfExt('')].name, 'Other', 'no extension is Other');
  { const dupe = new Map(); let clash = ''; S.KINDS.forEach((k, i) => { for (const e of k.exts.split(' ')) if (e) { if (dupe.has(e)) clash += ` ${e}`; dupe.set(e, i); } }); t.ok(!clash, `every extension in one kind${clash ? ':' + clash : ''}`); }
  {
    const L = new S.FolderList();
    const r = L.folder(-1, 'Home'), a = L.folder(r, 'Videos'), b = L.folder(a, '2024');
    L.file(b, 'trip.mp4', 1234.9, 1.7e12); L.file(r, 'notes.txt', -5, NaN);
    t.eq(L.folderPath(b), 'Home/Videos/2024', 'a folder\'s path');
    t.eq(L.filePath(0, '\\'), 'Home\\Videos\\2024\\trip.mp4', 'a file\'s path with another separator');
    t.eq(JSON.stringify(L.chain(b)), '[0,1,2]', 'the folders down to one');
    t.ok(L.within(b, a) && !L.within(a, b), 'within');
    t.eq(L.size[0], 1234, 'a size in whole bytes');
    t.eq(L.size[1], 0, 'a size that is none is 0');
    t.ok(Number.isNaN(L.mtime[1]), 'a date that is none is NaN');
    t.eq(L.bytes, 1234, 'the bytes so far');
    t.throws(() => L.folder(7, 'x'), 'a folder whose parent is not listed is refused');
    t.throws(() => L.file(9, 'x', 1, 1), 'a file whose folder is not listed is refused');
  }

  // ---- random trees
  const build = (seed, o = {}) => {
    const r = rng(seed), L = new S.FolderList();
    const nf = o.folders ?? 1 + Math.floor(r() * 60), nfile = o.files ?? Math.floor(r() * 400);
    L.folder(-1, 'root');
    for (let f = 1; f < nf; f++) L.folder(Math.floor(r() * f * (o.deep ? 1 : r())), `f${f}`); // deep: any earlier folder
    const exts = ['mp4', 'jpg', 'mp3', 'pdf', 'zip', 'exe', 'json', 'xyz', ''];
    const pool = [0, 1, 7, 4096, 65536, 4194304, 4194305, 1e9, 2 ** 40, 12345];
    for (let i = 0; i < nfile; i++) {
      const p = Math.floor(r() * L.nf);
      const size = r() < 0.35 ? pool[Math.floor(r() * pool.length)] : Math.floor(r() ** 4 * 5e8);
      const date = r() < 0.05 ? NaN : 1.0e12 + Math.floor(r() * 7e11);
      const e = exts[Math.floor(r() * exts.length)];
      L.file(p, `file${i}${e ? '.' + e : ''}`, size, date);
    }
    return L;
  };
  // reference totals
  const totals = (L) => {
    const size = new Array(L.nf).fill(0), files = new Array(L.nf).fill(0), folders = new Array(L.nf).fill(0), nw = new Array(L.nf).fill(-Infinity), od = new Array(L.nf).fill(Infinity);
    const kinds = Array.from({ length: L.nf }, () => new Array(8).fill(0));
    for (let i = 0; i < L.n; i++) {
      for (let g = L.parent[i]; g >= 0; g = L.fParent[g]) {
        size[g] += L.size[i]; files[g]++; kinds[g][L.kind[i]] += L.size[i];
        if (!Number.isNaN(L.mtime[i])) { nw[g] = Math.max(nw[g], L.mtime[i]); od[g] = Math.min(od[g], L.mtime[i]); }
      }
    }
    for (let f = 1; f < L.nf; f++) for (let g = L.fParent[f]; g >= 0; g = L.fParent[g]) folders[g]++;
    return { size, files, folders, nw, od, kinds };
  };
  const mainKind = (row) => { let b = 0; for (let k = 1; k < 8; k++) if (row[k] > row[b]) b = k; return b; };
  // d3: the folder `node` and everything in it, the same contents in the same order (folders by number, then files)
  const d3tree = (L, node, o) => {
    const kidsOf = Array.from({ length: L.nf }, () => []);
    for (let f = 1; f < L.nf; f++) kidsOf[L.fParent[f]].push({ id: f });
    for (let i = 0; i < L.n; i++) kidsOf[L.parent[i]].push({ id: -1 - i, size: L.size[i] });
    const mk = (d) => (d.id >= 0 ? { id: d.id, children: kidsOf[d.id].map(mk) } : d);
    const root = d3.hierarchy(mk({ id: node }), (d) => (d.children && d.children.length ? d.children : null))
      .sum((d) => (d.id < 0 ? d.size : 0)).sort((a, b) => b.value - a.value);
    const opens = (n) => !!n.children && n.x1 - n.x0 >= o.minw && n.y1 - n.y0 >= o.hdr + o.minh;
    const tm = d3.treemap().size([o.w, o.h]).tile(d3.treemapSquarify.ratio(o.ratio)).paddingInner(o.gap)
      .paddingTop((n) => (n.depth === 0 ? o.pad : opens(n) ? o.hdr : 0))
      .paddingLeft((n) => (n.depth === 0 || opens(n) ? o.pad : 0))
      .paddingRight((n) => (n.depth === 0 || opens(n) ? o.pad : 0))
      .paddingBottom((n) => (n.depth === 0 || opens(n) ? o.pad : 0));
    tm(root);
    // what the engine shows: the folder, and the contents of every folder that opens, at least `min` across
    const want = new Map([[node, { n: root, flag: 3 }]]);
    const q = [root];
    while (q.length) {
      const n = q.shift();
      for (const c of n.children || []) {
        if (c.x1 - c.x0 < o.min || c.y1 - c.y0 < o.min) continue;
        const flag = c.data.id < 0 ? 0 : opens(c) ? 2 : 1;
        want.set(c.data.id, { n: c, flag });
        if (flag === 2) q.push(c);
      }
    }
    return want;
  };
  const same = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b));
  let trees = 0, boxes = 0;
  const bad = [];
  for (let seed = 1; seed <= 160; seed++) {
    const L = build(seed, seed % 8 === 0 ? { folders: 250, files: 4000, deep: seed % 16 === 0 } : { deep: seed % 3 === 0 });
    const tot = eng.load(L), ref = totals(L);
    for (let f = 0; f < L.nf; f++) {
      const w = [tot.size[f] === ref.size[f], tot.files[f] === ref.files[f], tot.folders[f] === ref.folders[f], same(tot.newest[f], Number.isFinite(ref.nw[f]) ? ref.nw[f] : NaN), same(tot.oldest[f], Number.isFinite(ref.od[f]) ? ref.od[f] : NaN)];
      if (w.includes(false)) { bad.push(`seed ${seed} folder ${f} totals ${w}`); break; }
    }
    const r = rng(seed * 7);
    for (const node of [0, Math.floor(r() * L.nf)]) {
      if (ref.size[node] === 0) continue;
      const o = { w: 200 + Math.floor(r() * 1400), h: 150 + Math.floor(r() * 800), hdr: [16, 18][seed % 2], pad: [2, 3, 0][seed % 3], gap: [1, 2, 0][seed % 3], minw: 30, minh: 14, min: [1, 0.5, 3][seed % 3], ratio: [1, (1 + Math.sqrt(5)) / 2, 2][seed % 3], max: 1e6 };
      const got = eng.layout(node, o.w, o.h, o), want = d3tree(L, node, o);
      trees++;
      if (got.cut) { bad.push(`seed ${seed}: cut short`); continue; }
      const seen = new Set();
      for (const b of got.boxes) {
        boxes++;
        const w = want.get(b.ref);
        seen.add(b.ref);
        if (!w) { bad.push(`seed ${seed} node ${node}: box ${b.ref} is not d3's`); break; }
        const n = w.n;
        if (!(b.x0 === n.x0 && b.y0 === n.y0 && b.x1 === n.x1 && b.y1 === n.y1)) { bad.push(`seed ${seed} node ${node} ${b.ref}: ${[b.x0, b.y0, b.x1, b.y1]} ≠ d3 ${[n.x0, n.y0, n.x1, n.y1]}`); break; }
        if (b.flag !== w.flag) { bad.push(`seed ${seed} ${b.ref}: flag ${b.flag} ≠ ${w.flag}`); break; }
        if (b.depth !== n.depth) { bad.push(`seed ${seed} ${b.ref}: depth ${b.depth} ≠ ${n.depth}`); break; }
        const k = b.ref >= 0 ? mainKind(ref.kinds[b.ref]) : L.kind[-1 - b.ref];
        if (b.kind !== k) { bad.push(`seed ${seed} ${b.ref}: kind ${b.kind} ≠ ${k}`); break; }
      }
      const missing = [...want.keys()].filter((k) => !seen.has(k));
      if (missing.length) bad.push(`seed ${seed} node ${node}: ${missing.length} of d3's boxes not given (${missing.slice(0, 3)})`);
    }
  }
  t.ok(!bad.length && trees > 250, `${trees} layouts of random trees: ${boxes} boxes, each d3-hierarchy's to the last bit, none missing${bad.length ? ' — ' + bad.slice(0, 4).join(' | ') : ''}`);

  // the classic example of Bruls, Huizing and van Wijk (2000): 6, 6, 4, 3, 2, 2, 1 in a 6 × 4 rectangle
  {
    const L = new S.FolderList(); L.folder(-1, 'r');
    for (const v of [6, 6, 4, 3, 2, 2, 1]) L.file(0, `${v}`, v, 0);
    eng.load(L);
    const { boxes: bx } = eng.layout(0, 6, 4, { pad: 0, gap: 0, min: 0 });
    const area = bx.slice(1).map((b) => +((b.x1 - b.x0) * (b.y1 - b.y0)).toFixed(9));
    t.eq(JSON.stringify(area), '[6,6,4,3,2,2,1]', 'the paper\'s example: each box its value\'s area');
    t.eq(JSON.stringify(bx.slice(1, 3).map((b) => [b.x0, b.y0, b.x1, b.y1])), '[[0,0,3,2],[0,2,3,4]]', 'the first row: 6 and 6 one over the other, 3 wide (as in the paper)');
    const worst = Math.max(...bx.slice(1).map((b) => Math.max((b.x1 - b.x0) / (b.y1 - b.y0), (b.y1 - b.y0) / (b.x1 - b.x0))));
    t.ok(worst < 3.01, `no box longer than 3 : 1 (${worst.toFixed(2)})`);
  }

  // the limit: shallow boxes first, the rest cut and said
  {
    const L = build(99, { folders: 300, files: 6000, deep: true });
    eng.load(L);
    const all = eng.layout(0, 1600, 1000, { max: 1e6 }), part = eng.layout(0, 1600, 1000, { max: 300 });
    t.ok(!all.cut && all.boxes.length > 300, `without a limit: ${all.boxes.length} boxes`);
    t.ok(part.cut && part.boxes.length === 300, 'at most 300 boxes, and said');
    t.ok(part.boxes.every((b, i) => JSON.stringify(b) === JSON.stringify(all.boxes[i])), 'the 300 are the first 300 of all (level by level)');
    const depths = part.boxes.map((b) => b.depth);
    t.ok(depths.every((d, i) => !i || d >= depths[i - 1]), 'shallow boxes before deeper ones');
  }

  // ---- lists of a folder
  {
    let wrong = '';
    for (let seed = 200; seed < 240 && !wrong; seed++) {
      const L = build(seed, { folders: 40, files: 700 });
      eng.load(L);
      const ref = totals(L);
      for (const node of [0, 1 + (seed % (L.nf - 1))]) {
        const inside = []; for (let i = 0; i < L.n; i++) if (L.within(L.parent[i], node)) inside.push(i);
        const bySize = [...inside].sort((a, b) => L.size[b] - L.size[a] || a - b).slice(0, 25);
        const dated = inside.filter((i) => !Number.isNaN(L.mtime[i]));
        const byOld = [...dated].sort((a, b) => L.mtime[a] - L.mtime[b] || a - b).slice(0, 25);
        const byNew = [...dated].sort((a, b) => L.mtime[b] - L.mtime[a] || a - b).slice(0, 25);
        const g = (by) => eng.top(node, by, 25);
        if (JSON.stringify(g('size').ids) !== JSON.stringify(bySize)) wrong = `seed ${seed} biggest`;
        else if (JSON.stringify(g('old').ids) !== JSON.stringify(byOld)) wrong = `seed ${seed} oldest`;
        else if (JSON.stringify(g('new').ids) !== JSON.stringify(byNew)) wrong = `seed ${seed} newest`;
        else if (g('size').total !== inside.length) wrong = `seed ${seed} total`;
        const kd = eng.kinds(node);
        const kb = new Array(8).fill(0), kf = new Array(8).fill(0); for (const i of inside) { kb[L.kind[i]] += L.size[i]; kf[L.kind[i]]++; }
        if (!wrong && (JSON.stringify(kd.bytes) !== JSON.stringify(kb) || JSON.stringify(kd.files) !== JSON.stringify(kf))) wrong = `seed ${seed} kinds`;
        if (!wrong && JSON.stringify(kd.bytes) !== JSON.stringify(ref.kinds[node])) wrong = `seed ${seed} kinds against the totals`;
        const ex = new Map(); for (const i of inside) { const e = ex.get(L.ext[i]) || [L.ext[i], 0, 0]; e[1] += L.size[i]; e[2]++; ex.set(L.ext[i], e); }
        const exRef = [...ex.values()].sort((a, b) => b[1] - a[1] || b[2] - a[2] || a[0] - b[0]);
        const exGot = eng.exts(node, 5);
        if (!wrong && (JSON.stringify(exGot.exts) !== JSON.stringify(exRef.slice(0, 5)) || exGot.total !== exRef.length)) wrong = `seed ${seed} extensions`;
        // files of one size
        const bySz = new Map(); for (const i of inside) if (L.size[i] >= 1) (bySz.get(L.size[i]) || bySz.set(L.size[i], []).get(L.size[i])).push(i);
        const grp = [...bySz.entries()].filter(([, v]) => v.length >= 2).map(([s, v]) => [s, v.sort((a, b) => a - b)]).sort((a, b) => b[0] * (b[1].length - 1) - a[0] * (a[1].length - 1) || b[0] - a[0]);
        const sm = eng.same(node, 1, 4 << 20);
        if (!wrong && JSON.stringify(sm.groups) !== JSON.stringify(grp)) wrong = `seed ${seed} files of one size`;
        if (!wrong && sm.read !== grp.reduce((s, [sz, v]) => s + Math.min(sz, 4 << 20) * v.length, 0)) wrong = `seed ${seed} the bytes to read`;
        // the contents, largest first
        const kidsRef = []; for (let f = 1; f < L.nf; f++) if (L.fParent[f] === node) kidsRef.push([f, ref.size[f]]);
        for (let i = 0; i < L.n; i++) if (L.parent[i] === node) kidsRef.push([-1 - i, L.size[i]]);
        kidsRef.sort((a, b) => b[1] - a[1]); // stable: folders by number, then files
        const kk = eng.kids(node, 10);
        if (!wrong && (kk.total !== kidsRef.length || JSON.stringify(kk.kids) !== JSON.stringify(kidsRef.slice(0, 10).map((x) => x[0])))) wrong = `seed ${seed} contents`;
      }
    }
    t.ok(!wrong, `40 random trees: biggest, oldest, newest, kinds, extensions, files of one size, the bytes to read and the contents as written here${wrong ? ' — ' + wrong : ''}`);
  }
  // groups of equal hashes
  {
    const L = new S.FolderList(); L.folder(-1, 'r');
    const r = rng(5), sizes = [100, 100, 100, 100, 7, 7, 2 ** 33, 2 ** 33, 2 ** 33, 50];
    sizes.forEach((s, i) => L.file(0, `f${i}`, s, 0));
    eng.load(L);
    const H = (k) => Uint8Array.from({ length: 16 }, (_, j) => (k * 31 + j) & 255);
    const hs = [H(1), H(1), H(2), H(1), H(3), H(3), H(9), H(9), H(9), H(1)];
    const ids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const flat = new Uint8Array(16 * ids.length); hs.forEach((h, i) => flat.set(h, i * 16));
    const got = eng.dupes(ids, flat);
    t.eq(JSON.stringify(got.groups), JSON.stringify([[2 ** 33, [6, 7, 8]], [100, [0, 1, 3]], [7, [4, 5]]]), 'equal size and hash: grouped, the group that frees the most first; equal hash of another size apart');
    void r;
    t.throws(() => eng.dupes([0, 1], new Uint8Array(16)), 'hashes that do not match the files are refused');
  }

  // ---- errors in words
  {
    const e = await fresh();
    let msg = '';
    try { e.top(0, 'size', 5); } catch (x) { msg = x.message; }
    t.eq(msg, 'no folder has been read', 'before a folder is read: said');
    const bad = (mod, want) => {
      const L = new S.FolderList(); L.folder(-1, 'r'); L.folder(0, 'a'); L.file(1, 'x', 5, 0);
      mod(L);
      let m = ''; try { e.load(L); } catch (x) { m = x.message; }
      t.ok(m.includes(want), `refused: ${want} (${m})`);
    };
    bad((L) => { L.fParent[1] = 1; }, 'comes before its parent');
    bad((L) => { L.parent[0] = 9; }, 'is in no folder');
    bad((L) => { L.size[0] = 1.5; }, 'has a size of 1.5');
    bad((L) => { L.size[0] = 2 ** 54; }, 'has a size of');
    bad((L) => { L.kind[0] = 8; }, 'has no kind');
    let m2 = ''; try { e.layout(5, 100, 100); } catch (x) { m2 = x.message; }
    t.ok(m2 === 'no folder has been read' || m2.includes('no folder 5'), 'a folder that is not there: said');
    const L = new S.FolderList(); L.folder(-1, 'r'); L.file(0, 'x', 5, 0); e.load(L);
    let m3 = ''; try { e.layout(0, 0, 100); } catch (x) { m3 = x.message; }
    t.eq(m3, 'the map has no room', 'no room: said');
    let m4 = ''; try { e.top(3, 'size'); } catch (x) { m4 = x.message; }
    t.eq(m4, 'there is no folder 3', 'a folder that is not there: said');
  }

  // ---- a million files
  {
    const r = rng(77), L = new S.FolderList();
    L.folder(-1, 'Drive');
    for (let f = 1; f < 20000; f++) L.folder(Math.floor(r() * f), `d${f}`);
    const t0 = performance.now();
    for (let i = 0; i < 1000000; i++) L.file(Math.floor(r() * L.nf), `f${i}.jpg`, Math.floor(r() ** 3 * 2e7), 1.6e12 + i);
    const t1 = performance.now();
    const e = await fresh();
    const tot = e.load(L);
    const t2 = performance.now();
    const lay = e.layout(0, 1400, 800, { max: 30000 });
    const t3 = performance.now();
    const top = e.top(0, 'size', 100);
    const t4 = performance.now();
    t.ok(tot.files[0] === 1e6 && lay.boxes.length > 1000 && top.ids.length === 100, `a million files in 20,000 folders: listed ${(t1 - t0).toFixed(0)} ms, loaded ${(t2 - t1).toFixed(0)} ms, ${lay.boxes.length} boxes in ${(t3 - t2).toFixed(0)} ms, the 100 biggest in ${(t4 - t3).toFixed(0)} ms`);
    t.ok(t2 - t1 < 4000 && t3 - t2 < 1500, 'loaded in under 4 s and laid out in under 1.5 s');
  }
};
