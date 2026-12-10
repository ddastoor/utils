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
    }
    // pictures that only look alike: screenshots of one phone's apps, receipts that differ in an amount, chats
    const pairs = [['finder/Screenshot_20261106-090102_Pay.png', 'finder/Screenshot_20261101-120001_Mail.png'], ['stitch/chat-1.png', 'stitch/chat-2.png'], ['finder/Screenshot_20261020-213344_WhatsApp.png', 'finder/Screenshot_20261102-190712_WhatsApp.png']];
    for (const [a, b] of pairs) {
      const A = sq(FX(a)), B = sq(FX(b)), m = nearest(ip.pdq(A), ip.pdq(B));
      const c = ip.dupCheck(grey(A), grey(B), N, m.turn, m.d > 31, 0.9);
      t.ok(!(c.coarse >= 0.9 && c.blocks >= (m.d > 31 ? 0.93 : 0.8)), `check: ${a.split('/').pop()} and ${b.split('/').pop()} are no copies (${m.d} bits; ${c.stopped ? 'stopped at 64 × 64' : `${Math.round(c.blocks * 100)} % of the blocks agree`})`);
    }
  }
};
