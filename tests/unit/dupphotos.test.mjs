// The Duplicate Photo Finder (potentials #20): its hash — Meta's PDQ ported to C (wasm/imgproc/pdq.c) — held bit for bit to
// Meta's own C++ (tests/fixtures/dupphotos/pdq-reference.json, python3 scripts/make-dupphotos-reference.py), its eight turns,
// the nearest pictures (p_pdq_near) against a search written here, and the check of a pair (wasm/imgproc/dup.c) on copies
// made here — resized, saved darker, cropped a little, a sticker, turned — and on pictures that only look alike.
import { readFileSync } from 'node:fs';
import { readPng } from '../lib/png.mjs';

const FX = (n) => readPng(readFileSync(new URL(`../fixtures/${n}`, import.meta.url)));

export default async (t, { load, wasm }) => {
  const { bindImgproc } = await load('/src/wasm/imgproc.ts');
  const ip = bindImgproc(await wasm('imgproc'));
  const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
  const rgba = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); d.set([r, g, b, 255], (y * w + x) * 4); } return { data: d, width: w, height: h }; };

  // ---------------------------------------------------------------- PDQ: Meta's own C++ bit for bit
  const ref = JSON.parse(readFileSync(new URL('../fixtures/dupphotos/pdq-reference.json', import.meta.url), 'utf8'));
  const cache = new Map();
  const made = (kind, w, h) => rgba(w, h, (x, y) => {
    if (kind === 'gradient') return [Math.floor((x * 255) / Math.max(1, w - 1)), Math.floor((y * 255) / Math.max(1, h - 1)), ((x + y) * 7) % 256];
    if (kind === 'flat') return [128, 128, 128];
    const v = ((x >> 3) + (y >> 3)) % 2 ? 230 : 25;
    return [v, (v + 40) % 256, 255 - v];
  });
  let same = 0;
  for (const c of ref.cases) {
    let img;
    if (c.made) img = made(c.made, c.w, c.h);
    else {
      if (!cache.has(c.file)) cache.set(c.file, FX(c.file));
      const src = cache.get(c.file);
      img = rgba(c.w, c.h, (x, y) => { const k = ((c.y + y * c.step) * src.width + c.x + x * c.step) * 4; return [src.data[k], src.data[k + 1], src.data[k + 2]]; });
    }
    const r = ip.pdq(img), name = `${c.file || c.made} ${c.w}×${c.h}${c.step > 1 ? ` every ${c.step}` : ''}`;
    const ours = Array.from({ length: 8 }, (_, k) => hex(r.hashes.subarray(32 * k, 32 * k + 32)));
    const ok = r.quality === c.quality && ours.every((h, k) => h === c.hashes[k]);
    if (ok) same++;
    else t.ok(false, `PDQ ${name}: quality ${r.quality} (Meta's ${c.quality}); hashes ${ours.map((h, k) => (h === c.hashes[k] ? 'same' : 'differ')).join(', ')}`);
  }
  t.eq(same, ref.cases.length, `PDQ: every picture's quality and eight hashes as Meta's own C++ gives them, bit for bit (${same} of ${ref.cases.length} — a flat picture's hash, made of nothing but rounding, too)`);
  {
    const tiny = ip.pdq(made('gradient', 4, 9));
    t.ok(tiny.quality === 0 && tiny.hashes.every((b) => b === 0), 'PDQ: a picture under 5 px a side has no hash (quality 0), as Meta\'s');
  }

  // ---------------------------------------------------------------- the eight turns
  const N = 320;
  const sq = (img) => ip.resize(img, N, N); // the whole picture squeezed to a square, as the tab makes it
  const turned = (img, t) => {
    const n = img.width, d = new Uint8ClampedArray(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      // where out(x, y) comes from, for out = this turn of img (1 a quarter anticlockwise … as dup.c's dup_turn makes them)
      const [sx, sy] = [[x, y], [n - 1 - y, x], [n - 1 - x, n - 1 - y], [y, n - 1 - x], [x, n - 1 - y], [n - 1 - x, y], [y, x], [n - 1 - y, n - 1 - x]][t];
      d.set(img.data.subarray((sy * n + sx) * 4, (sy * n + sx) * 4 + 4), (y * n + x) * 4);
    }
    return { data: d, width: n, height: n };
  };
  const INV = [0, 3, 2, 1, 4, 5, 6, 7]; // the turn that undoes each
  // the grey levels the tab compares (p_dup_grey, moved from the worker's loop into C): every red × green with 16 blues — the
  // integer formula written here, (299 R + 587 G + 114 B + 500) / 1000 rounded down
  {
    const BL = [0, 1, 17, 63, 64, 100, 127, 128, 129, 150, 191, 200, 233, 250, 254, 255], n = 256 * 256 * BL.length;
    const px = new Uint8Array(n * 4);
    let k = 0;
    for (const b of BL) for (let r = 0; r < 256; r++) for (let g = 0; g < 256; g++) { px[k++] = r; px[k++] = g; px[k++] = b; px[k++] = (r * 7) & 255; }
    const out = ip.dupGrey(px);
    let bad = 0, first = '';
    for (let i = 0; i < n; i++) {
      const want = Math.floor((299 * px[4 * i] + 587 * px[4 * i + 1] + 114 * px[4 * i + 2] + 500) / 1000);
      if (out[i] !== want) { if (!bad) first = ` — first: ${px[4 * i]}, ${px[4 * i + 1]}, ${px[4 * i + 2]} gives ${out[i]}, not ${want}`; bad++; }
    }
    t.ok(out.length === n && bad === 0, `p_dup_grey: ${n.toLocaleString('en-GB')} colours, each grey level the integer formula's (${bad} differ${first})`);
  }
  const grey = (img) => { const g = new Uint8Array(img.width * img.height); for (let i = 0; i < g.length; i++) g[i] = Math.round(0.299 * img.data[4 * i] + 0.587 * img.data[4 * i + 1] + 0.114 * img.data[4 * i + 2]); return g; };
  const nearest = (a, b) => { let best = 999, bt = -1; for (let k = 0; k < 8; k++) { const d = ip.pdqDist(a.hashes, b.hashes.subarray(32 * k)); if (d < best) { best = d; bt = k; } } return { d: best, turn: bt }; };
  for (const f of ['images/coffee.png', 'images/astronaut.png', 'finder/Screenshot_20261106-090102_Pay.png']) {
    const P = sq(FX(f)), hp = ip.pdq(P), gp = grey(P);
    const res = [];
    for (let k = 0; k < 8; k++) {
      const Q = turned(P, k), hq = ip.pdq(Q), m = nearest(hp, hq);
      const c = ip.dupCheck(gp, grey(Q), N, m.turn, false);
      res.push({ k, ...m, fine: c.fine, blocks: c.blocks });
    }
    t.ok(res.every((r) => r.d === 0), `turns (${f}): each of the eight turns of a 320 × 320 picture hashes exactly as one of its eight hashes (distances ${res.map((r) => r.d).join(', ')})`);
    t.eq(res.map((r) => r.turn), INV, `turns (${f}): the turn found undoes the turn made — picture j turned by it looks like picture i`);
    t.ok(res.every((r) => r.fine > 0.999 && r.blocks === 1), `turns (${f}): the check turns the copy back and every block agrees (fine ${Math.min(...res.map((r) => r.fine)).toFixed(4)})`);
  }

  // ---------------------------------------------------------------- the nearest pictures
  {
    const files = ['images/coffee.png', 'images/astronaut.png', 'images/chelsea.png', 'finder/Screenshot_20261106-090102_Pay.png', 'finder/Screenshot_20261101-120001_Mail.png', 'realcheck/receipt-genuine.png', 'realcheck/receipt-photoshop.png', 'stitch/chat-1.png', 'stitch/chat-2.png'];
    const pics = files.map((f) => sq(FX(f)));
    pics.push(turned(pics[0], 5), ip.adjust(pics[1], { bright: 0.08 }), turned(pics[2], 1));
    const hs = pics.map((p) => ip.pdq(p));
    const n = hs.length, all = new Uint8Array(n * 256), q = new Int32Array(n);
    hs.forEach((h, i) => { all.set(h.hashes, i * 256); q[i] = h.quality; });
    q[8] = -1; // a picture that could not be read
    const k = 3, out = ip.pdqNear(all, q, 0, n, 90, 8, 0, k);
    // written here: every other picture, the nearest of its eight turns, the k nearest within 90 bits, ties to the lower j
    let agree = true;
    for (let i = 0; i < n; i++) {
      const want = [];
      if (q[i] >= 0) for (let j = 0; j < n; j++) {
        if (j === i || q[j] < 0) continue;
        const m = nearest(hs[i], hs[j]);
        if (m.d <= 90) want.push([j, m.d, m.turn]);
      }
      want.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      for (let r = 0; r < k; r++) {
        const got = Array.from(out.subarray((i * k + r) * 3, (i * k + r) * 3 + 3)), w = want[r];
        if (w ? got.join() !== w.join() : got[0] !== -1) { agree = false; t.ok(false, `nearest of ${i}, #${r}: ${got} (written here: ${w || 'none'})`); }
      }
    }
    t.ok(agree, `nearest: every picture's ${k} nearest — distance, turn, the order of ties — as a search written here finds them; a picture that could not be read is on neither side`);
    const at = (i, r) => Array.from(out.subarray((i * k + r) * 3, (i * k + r) * 3 + 3));
    t.eq([at(0, 0)[0], at(0, 0)[2]], [9, 5], 'nearest: the mirrored copy of the coffee is its nearest, mirrored back');
    t.eq(at(2, 0)[0], 11, 'nearest: the copy turned a quarter is the cat\'s nearest');
    t.ok(at(1, 0)[0] === 10 && at(1, 0)[1] <= 12, `nearest: the brighter copy is the astronaut's nearest (${at(1, 0)[1]} bits)`);
    const part = ip.pdqNear(all, q, 4, 7, 90, 8, 0, k);
    t.eq(Array.from(part), Array.from(out.subarray(4 * k * 3, 7 * k * 3)), 'nearest: a few rows at a time give the same rows');
  }

  // ---------------------------------------------------------------- the check of a pair
  {
    const P = sq(FX('images/coffee.png')), gp = grey(P), hp = ip.pdq(P);
    const crop = (img, f) => { const w = img.width, m = Math.round(w * f); return ip.resize(ip.crop(img, m, m, w - 2 * m, w - 2 * m), N, N); };
    const sticker = (img) => { const d = new Uint8ClampedArray(img.data); for (let y = 30; y < 90; y++) for (let x = 210; x < 290; x++) d.set([250, 40, 160, 255], (y * N + x) * 4); return { data: d, width: N, height: N }; };
    const cases = [
      ['saved smaller and back', ip.resize(ip.resize(P, 120, 120), N, N), false],
      ['darker', ip.adjust(P, { bright: -0.12 }), false],
      ['cropped 3 %', crop(P, 0.03), true],
      ['with a sticker', sticker(P), true],
    ];
    for (const [what, Q, wide] of cases) {
      const m = nearest(hp, ip.pdq(Q)), c = ip.dupCheck(gp, grey(Q), N, m.turn, wide, wide ? 0.9 : -3);
      t.ok(c.coarse >= 0.9 && c.blocks >= (wide ? 0.93 : 0.8), `check: a copy ${what} (${m.d} bits) — correlation ${c.coarse.toFixed(3)}, ${Math.round(c.blocks * 100)} % of its blocks agree`);
      // at the same place (as near as the same picture): something put on it — dup_added — or nothing
      const n = ip.dupCheck(gp, grey(Q), N, m.turn, false, -3);
      if (what === 'with a sticker') {
        // where something was put on it: on the 16 × 16 map, only under the sticker (x 210 – 290, y 30 – 90 of 320 → parts 10 – 14, 1 – 4)
        const put = Array.from(n.map).map((v, q) => [v, q % 16, Math.floor(q / 16)]).filter(([v]) => v === 3);
        const off = put.filter(([, x, y]) => !(x >= 10 && x <= 14 && y >= 1 && y <= 4));
        t.ok(n.blocks >= 0.8 && n.added >= 1 && put.length >= 1 && !off.length, `check: the sticker at the same place — ${Math.round(n.blocks * 100)} % of the blocks alike, as the same picture, but ${n.added} small blocks with something put on them, marked 3 on the map in ${put.length} parts, all under it (${off.length} elsewhere): an edited copy`);
      }
      else if (!wide) t.ok(n.added === 0 && !n.map.includes(3), `check: a copy ${what} has nothing put on it (dup_added: ${n.added})`);
      if (what === 'with a sticker') {
        // the sticker covers x 210 – 290, y 30 – 90 of 320: blocks 11 – 13 across and 2 – 3 down whole (blocks of 20 px)
        const under = [], far = [];
        for (let gy = 0; gy < 16; gy++) for (let gx = 0; gx < 16; gx++) {
          const v = c.map[gy * 16 + gx];
          if (gx >= 11 && gx <= 13 && gy >= 2 && gy <= 3) under.push(v);
          else if (gx <= 8 || gy >= 6) far.push(v);
        }
        t.ok(under.every((v) => v === 0 || v === 3) && far.every((v) => v === 1 || v === 2), `check: the block map marks the six blocks under the sticker as different or with something put on them (${under.join('')}) and every block far from it as alike (${far.filter((v) => v === 0 || v === 3).length} differ)`);
        t.eq(c.map.filter((v) => v !== 255).length, c.nblocks, 'check: the map holds the blocks compared');
      }
    }
    // pictures that only look alike: screenshots of one phone's apps, receipts that differ in an amount, chats
    const pairs = [['finder/Screenshot_20261106-090102_Pay.png', 'finder/Screenshot_20261101-120001_Mail.png'], ['stitch/chat-1.png', 'stitch/chat-2.png'], ['finder/Screenshot_20261020-213344_WhatsApp.png', 'finder/Screenshot_20261102-190712_WhatsApp.png']];
    for (const [a, b] of pairs) {
      const A = sq(FX(a)), B = sq(FX(b)), m = nearest(ip.pdq(A), ip.pdq(B));
      const c = ip.dupCheck(grey(A), grey(B), N, m.turn, m.d > 31, 0.9);
      t.ok(!(c.coarse >= 0.9 && c.blocks >= (m.d > 31 ? 0.93 : 0.8)), `check: ${a.split('/').pop()} and ${b.split('/').pop()} are no copies (${m.d} bits; ${c.stopped ? 'stopped at 64 × 64' : `${Math.round(c.blocks * 100)} % of the blocks agree`})`);
    }
  }

  // ---------------------------------------------------------------- the finer look (p_dup_fine)
  const L = await load('/src/lib/dupphotos.ts');
  {
    const mupdf = await import('mupdf');
    const decode = (b) => { const pm = new mupdf.Image(b).toPixmap(), W = pm.getWidth(), H = pm.getHeight(), n = pm.getNumberOfComponents(), px = pm.getPixels(); const data = new Uint8ClampedArray(W * H * 4); for (let i = 0, j = 0; j < data.length; i += n, j += 4) { data[j] = px[i]; data[j + 1] = px[n >= 3 ? i + 1 : i]; data[j + 2] = px[n >= 3 ? i + 2 : i]; data[j + 3] = 255; } return { data, width: W, height: H }; };
    const RC = (n) => (n.endsWith('.png') ? FX(`realcheck/${n}`) : decode(readFileSync(new URL(`../fixtures/realcheck/${n}`, import.meta.url))));
    // both drawn at the size the tab draws them in (fineSize: the smaller one's own, at most 1024 px long, a's shape)
    const look = (A, B) => { const [w, h] = L.fineSize(A.width, A.height, Math.max(A.width, A.height), Math.max(B.width, B.height)); return ip.dupFine(grey(ip.resize(A, w, h)), grey(ip.resize(B, w, h)), w, h); };
    const genuine = RC('receipt-genuine.png');
    // the WhatsApp copy (two thirds the size, a JPEG at quality 78), "Photoshop"'s (₹1,250 made ₹7,250), and one that cannot be
    // (another clock, weekday, reference and amount on its row) — "Is This Screenshot Real?"'s test pictures
    const wa = look(genuine, RC('IMG-20261106-WA0007.jpg'));
    t.ok(wa.unlike === 0 && wa.blocks > 1000, `finer look: a receipt and its WhatsApp copy (720 × 1600, a JPEG) — every one of ${wa.blocks} blocks alike at 461 × 1024`);
    for (const [n, what] of [['receipt-photoshop.png', 'its amount changed'], ['receipt-impossible.png', 'its clock, weekday, reference and amount changed']]) {
      const f = look(genuine, RC(n));
      // the amount's box on the receipt (1080 × 2400): x 328 – 752, y 734 – 863 → the 16 × 16 parts x 4 – 11, y 4 – 5
      const at = Array.from(f.map).map((v, k) => [v, k % 16, Math.floor(k / 16)]).filter(([v]) => v === 0);
      const onAmount = at.filter(([, x, y]) => x >= 3 && x <= 12 && y >= 3 && y <= 6).length;
      t.ok(f.unlike >= 1 && (n !== 'receipt-photoshop.png' || onAmount === at.length), `finer look: a receipt and a copy with ${what} — ${f.unlike} of ${f.blocks} blocks differ (${onAmount} of the ${at.length} parts that differ on the amount), at the same place (shift ${f.dx}, ${f.dy})`);
    }
    // a photo at its own resolution: copies that change nothing in it, and one with a little of it changed (two 16-px patches swapped)
    const P0 = FX('images/coffee.png'), W0 = P0.width, H0 = P0.height;
    const swapped = (() => { const d = new Uint8ClampedArray(P0.data); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const a = ((150 + y) * W0 + 200 + x) * 4, b = ((250 + y) * W0 + 420 + x) * 4; for (let c = 0; c < 4; c++) { const v = d[a + c]; d[a + c] = d[b + c]; d[b + c] = v; } } return { data: d, width: W0, height: H0 }; })();
    for (const [what, Q, changed] of [
      ['made two thirds the size', ip.resize(P0, Math.round(W0 * 2 / 3), Math.round(H0 * 2 / 3)), false],
      ['darker', ip.adjust(P0, { bright: -0.12 }), false],
      ['two small patches swapped', swapped, true],
    ]) {
      const f = look(P0, Q);
      t.ok(changed ? f.unlike >= 1 : f.unlike === 0, `finer look: the coffee photo and a copy ${what} — ${f.unlike} of ${f.blocks} blocks differ`);
    }
    t.throws(() => ip.dupFine(new Uint8Array(40 * 40), new Uint8Array(40 * 40), 40, 40), 'finer look: pictures under 48 px are refused');
    // its size, its place in the verdict
    t.eq([L.fineSize(1080, 2400, 2400, 1600), L.fineSize(4032, 3024, 640, 1600), L.fineSize(600, 400, 600, 1200), L.fineSize(100, 40, 100, 100), L.fineSize(40, 40, 40, 900), L.fineSize(0, 0, 0, 0)],
      [[461, 1024], [640, 480], [600, 400], [100, 48], null, null], 'finer look: at the smaller one\'s own resolution (a stand-in\'s 640 px), at most 1024 px long, in the photo kept\'s shape, at least 48 px; none under 48');
    t.eq([L.samePlace({ scale: 1, dx: 0, dy: 0 }), L.samePlace({ scale: 1.01, dx: -1, dy: 1.5 }), L.samePlace({ scale: 1.03, dx: 0, dy: 0 }), L.samePlace({ scale: 1, dx: 2, dy: 0 })], [true, true, false, false], 'finer look: only where the check found the two at the same place and size');
  }

  // ---------------------------------------------------------------- the reckoning (src/lib/dupphotos.ts)
  {
    // addNear: each pair once, its turn read from the lower photo's side
    const pairs = new Map(), k = 2;
    const near = Int32Array.from([1, 10, 1, -1, 999, 0, /* 0 */ 0, 10, 3, 2, 40, 5, /* 1 */ 1, 40, 5, -1, 999, 0 /* 2 */]);
    L.addNear(pairs, 3, near, 0, 3, k);
    t.eq([...pairs.values()].map((p) => [p.i, p.j, p.d, p.turn, p.wide]), [[0, 1, 10, 1, false], [1, 2, 40, 5, true]], 'pairs: each once; i < j; the turn read from i\'s side (photo 1\'s row named 0 with turn 3: from 0\'s side, 1); beyond 31 bits an edited copy is looked for');
    const p2 = new Map();
    L.addNear(p2, 3, Int32Array.from([2, 12, 1, -1, 0, 0]), 1, 2, 1);
    L.addNear(p2, 3, Int32Array.from([1, 12, 3, -1, 0, 0]), 2, 3, 1);
    t.eq([...p2.values()].map((p) => [p.i, p.j, p.turn]), [[1, 2, 1]], 'pairs: the same pair from both sides once, its turn from the lower side');
    t.eq(L.INV.map((x, i) => L.INV[x] === i), Array(8).fill(true), 'turns: undoing a turn\'s undoing is the turn');
  }
  {
    // verdict
    const v = (wide, coarse, blocks, stopped = false) => L.verdict({ i: 0, j: 1, d: wide ? 50 : 10, turn: 0, wide }, { coarse, blocks, stopped });
    t.eq([v(false, 0.99, 0.8), v(false, 0.99, 0.79), v(true, 0.9, 0.93), v(true, 0.89, 0.99), v(true, 0.95, 0.92), v(true, 0.99, 0.99, true)], ['same', null, 'edited', null, null, null], 'verdict: the same picture from 80 % of the blocks alike; an edited copy from a correlation of 0.9 and 93 % of the blocks; a check stopped early is no copy');
    const near = { i: 0, j: 1, d: 10, turn: 0, wide: false }, ok9 = { coarse: 0.99, blocks: 0.9, stopped: false };
    const fine = (unlike) => ({ unlike, blocks: 400, dx: 0, dy: 0, map: new Uint8Array(256) });
    t.eq([L.verdict(near, { ...ok9, added: 0 }), L.verdict(near, { ...ok9, added: 4 }), L.verdict(near, ok9, fine(0)), L.verdict(near, ok9, fine(2)), L.verdict(near, ok9, null), L.verdict(near, { ...ok9, blocks: 0.7 }, fine(0))],
      ['same', 'edited', 'same', 'edited', 'edited', null], 'verdict: as near as the same picture — something put on it (added), or the finer look finding it changed, makes an edited copy; a finer look that could not be had too (never marked unseen); too few blocks alike, nothing');
  }
  {
    // the order of the checks and the union-find
    const order = L.checkOrder(6, [{ i: 3, j: 4, d: 20 }, { i: 0, j: 1, d: 30 }, { i: 1, j: 2, d: 10 }, { i: 0, j: 2, d: 5 }]);
    t.eq(order.map((p) => `${p.i}${p.j}`), ['02', '12', '01', '34'], 'check order: a group of pairs together, nearest first in it');
    const J = new L.Joined(5);
    J.join(0, 1); J.join(3, 4); J.join(1, 2);
    t.eq([J.same(0, 2), J.same(2, 3), J.same(3, 4)], [true, false, true], 'joined: photos linked through another are one group');
  }
  {
    // the keeper: the most pixels, then the one changed first, then the larger file, then the shorter path
    const ph = (w, h, time, size, path) => ({ name: path, path, w, h, time, size, quality: 100 });
    t.eq(L.keeperOf([0, 1, 2], [ph(800, 600, 3, 10, 'a'), ph(1600, 1200, 9, 5, 'b'), ph(1200, 900, 1, 99, 'c')]), 1, 'keeper: the most pixels');
    t.eq(L.keeperOf([0, 1], [ph(800, 600, 3, 10, 'a'), ph(800, 600, 2, 5, 'b')]), 1, 'keeper: as many pixels — the one changed first');
    t.eq(L.keeperOf([0, 1], [ph(800, 600, 3, 10, 'a'), ph(800, 600, 3, 50, 'bb')]), 1, 'keeper: then the larger file');
    t.eq(L.keeperOf([0, 1], [ph(800, 600, 3, 10, 'IMG_1 (1).jpg'), ph(800, 600, 3, 10, 'IMG_1.jpg')]), 1, 'keeper: then the shorter path');
  }
  {
    // groups: relations and turns along a chain — P kept; A = P mirrored (linked to P), B = A turned a quarter to the left
    // (linked to A only): B is P mirrored and turned; the turn composed along the chain is the one that makes B from P
    const P = sq(FX('images/chelsea.png')), A = turned(P, 5), B = turned(A, 1), C = turned(P, 1);
    const pics = [P, A, B, C], hs = pics.map((p) => ip.pdq(p));
    const link = (i, j, kind) => { const m = nearest(hs[i], hs[j]); return { i, j, kind, turn: m.turn, d: m.d, blocks: 1 }; };
    const photos = pics.map((p, i) => ({ name: `p${i}.jpg`, path: `p${i}.jpg`, size: 1000 - i, time: 100 + i, w: 451, h: 300, quality: 100 }));
    const gs = L.groupsOf(photos, [link(0, 1, 'same'), link(1, 2, 'edited'), link(0, 3, 'same')]);
    t.eq(gs.length, 1, 'groups: photos linked through another are one group');
    const g = gs[0], by = Object.fromEntries(g.members.map((m) => [m.idx, m]));
    t.eq(g.keeper, 0, 'groups: the photo changed first kept (as many pixels)');
    const exact = (x, t2) => turned(P, t2).data.every((v, q) => v === x.data[q]);
    t.ok(exact(B, by[2].turn) && exact(A, by[1].turn) && exact(C, by[3].turn), `groups: each member's turn makes it from the photo kept, pixel for pixel — the chain's composed too (A ${by[1].turn}, B ${by[2].turn}, C ${by[3].turn})`);
    t.eq([L.relationText(by[0], g), L.relationText(by[1], g), L.relationText(by[2], g), L.relationText(by[3], g)], ['Kept', 'The same picture, mirrored', 'An edited copy, mirrored and turned', 'The same picture, turned a quarter to the left'], 'groups: the relations in words — the loosest link on the way');
    t.eq(g.kind, 'edited', 'groups: a group with an edited copy is a group of edited copies');
    t.eq(g.members.map((m) => m.idx), [0, 1, 3, 2], 'groups: the photo kept first, then the closest relations');
    const marked = new Set(g.members.filter((m) => L.markedAtFirst(m, g)).map((m) => m.idx));
    t.eq([...marked].sort(), [1, 3], 'groups: copies of the same picture marked to remove at first; an edited copy not');
    const s = L.summary(gs, photos, marked);
    t.eq([s.groups, s.extra, s.marked, s.bytes, s.by.edited], [1, 3, 2, 999 + 997, 1], 'summary: groups, extra copies, marked and their bytes');
    t.eq(L.summaryText(s), '1 group of copies · 3 extra copies · 2 photos marked to remove (1.95 KB)', 'summary in words');
    const csv = L.listCsv(gs, photos, marked).replace(/^\uFEFF/, '').trim().split('\r\n');
    t.eq(csv[0], 'Group,Action,Relation,File,Bytes,Width,Height,Changed,PDQ distance,Blocks alike', 'CSV: its columns');
    t.ok(/^1,Keep,Kept,p0\.jpg,1000,451,300,\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,,$/.test(csv[1]) && /^1,Remove,"The same picture, mirrored",p1\.jpg,999,/.test(csv[2]) && /^1,Keep for now,"An edited copy, mirrored and turned",p2\.jpg,998,451,300,[^,]+,,100 %$/.test(csv[4]), `CSV: a row a photo — the action, the relation quoted, bytes, pixels, date (${csv[4]})`);
    t.eq(L.groupsOf(photos, []), [], 'groups: none without links');
    // another photo chosen to keep: every relation read again from it
    const g2 = L.groupsOf(photos, [link(0, 1, 'same'), link(1, 2, 'edited'), link(0, 3, 'same')], new Set([3]))[0];
    const by2 = Object.fromEntries(g2.members.map((m) => [m.idx, m]));
    const exactFrom = (k, x, t2) => turned(pics[k], t2).data.every((v, q) => v === x.data[q]);
    t.eq(g2.keeper, 3, 'groups: the photo chosen to keep is kept');
    t.ok([0, 1, 2].every((x) => exactFrom(3, pics[x], by2[x].turn)), `groups: kept another, each member's turn still makes it from the photo kept, pixel for pixel (${[0, 1, 2].map((x) => by2[x].turn).join(', ')})`);
    t.eq(L.relationText(by2[0], g2), 'The same picture, turned a quarter to the right', 'groups: the first photo is the one kept turned back');
  }
};

