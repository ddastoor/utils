// Old Photo Album Scanner (src/lib/album.ts on imgproc.wasm's album.c) held to the truth its test photos were drawn with
// (scripts/make-album-photos.py: a pinhole camera, a lamp's reflection that moves with it; prints laid on a table, an album page and a
// scanner's lid): the shots lined up within a fraction of a pixel, the glare taken out — the joined print against the print as the first
// shot's camera would see it with no reflection —, every print found with its corners.
export default async (t, { load, wasm }) => {
  const { bindImgproc } = await load('/src/wasm/imgproc.ts');
  const ip = bindImgproc(await wasm('imgproc'));
  const A = await load('/src/lib/album.ts');
  const { readFileSync } = await import('node:fs');
  const mupdf = await import('mupdf');
  const decode = (url) => {
    const pm = new mupdf.Image(readFileSync(url)).toPixmap(), w = pm.getWidth(), h = pm.getHeight(), n = pm.getNumberOfComponents(), px = pm.getPixels();
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0, j = 0; j < data.length; i += n, j += 4) { data[j] = px[i]; data[j + 1] = px[i + 1]; data[j + 2] = px[i + 2]; data[j + 3] = 255; }
    return { data, width: w, height: h };
  };
  const dir = new URL('../fixtures/album/', import.meta.url);
  const truth = JSON.parse(readFileSync(new URL('truth.json', dir), 'utf8'));
  const resize = (img, w, h) => {
    const G = ip.albumMap([0, 0, img.width, 0, img.width, img.height, 0, img.height], w, h, null, w, h);
    return ip.warpH(img, G, w, h);
  };
  /** the mean |difference| of two pictures of one size per channel, after each channel of `a` is scaled to `b` (a gain: exposure and white
   *  balance), over the pixels `keep` picks; and the share of those off by more than 40 levels */
  const diff = (a, b, keep = () => true) => {
    const n = a.width * a.height, g = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      let sa = 0, sb = 0;
      for (let i = 0; i < n; i++) if (keep(i)) { sa += a.data[4 * i + c]; sb += b.data[4 * i + c]; }
      g[c] = sb / Math.max(1, sa);
    }
    let s = 0, m = 0, big = 0;
    for (let i = 0; i < n; i++) {
      if (!keep(i) || a.data[4 * i + 3] < 128) continue;
      let d = 0;
      for (let c = 0; c < 3; c++) d += Math.abs(a.data[4 * i + c] * g[c] - b.data[4 * i + c]);
      s += d / 3; m++; if (d / 3 > 40) big++;
    }
    return { mean: s / Math.max(1, m), big: big / Math.max(1, m), n: m };
  };

  // ---- the glare shots
  const G = truth.glare;
  const shots = G.shots.map((s) => ({ img: decode(new URL(s.file, dir)), corners: s.corners, focal: 26 * Math.hypot(truth.width, truth.height) / 43.267 }));
  const truePrint = decode(new URL(G.truth, dir));
  const [TW, TH] = G.truthSize;
  // the print's shape from the reference's corners and the lens
  {
    const s = A.printSize(ip, shots[0].corners, truth.width, truth.height, shots[0].focal);
    t.near(s.ratio, G.mm[0] / G.mm[1], 0.01, `the print's shape from one shot's corners and the lens: ${s.ratio.toFixed(4)} (truly ${G.mm[0] / G.mm[1]})`);
  }
  // every shot alone, straightened by its true corners, against the truth: the glare is there
  const alone = shots.map((s) => resize(A.straighten(ip, s.img, s.corners, TW, TH), TW, TH));
  const glareIn = (k) => {
    // where the lamp shines in shot k: its mirror point (mm) on the frame of the truth
    const [mx, my] = G.shots[k].lampMm, px = mx / G.mm[0] * TW, py = my / G.mm[1] * TH, r = 0.13 * TW;
    return (i) => Math.hypot((i % TW) - px, Math.floor(i / TW) - py) < r;
  };
  alone.forEach((a, k) => {
    const d = diff(a, truePrint, glareIn(k));
    t.ok(d.mean > 15, `shot ${k + 1} alone: its glare ${d.mean.toFixed(1)} levels from the print there`);
  });
  // joined
  const fused = A.fuseShots(ip, shots, { max: TW });
  t.eq([fused.W, fused.H].join('×'), `${TW}×${TH}`, 'the joined print as large as asked');
  t.ok(fused.shots.every((s) => s.used), `every shot lined up and used: ${fused.shots.map((s) => `${s.index + 1}: σ ${s.sigma?.toFixed(1) ?? '—'}, ${(100 * (s.share ?? 1)).toFixed(0)} % compared, turned ${s.turn}${s.why ? ' — ' + s.why : ''}`).join(' · ')}`);
  const whole = diff(fused.img, truePrint), firstAlone = diff(alone[fused.ref], truePrint);
  t.ok(whole.mean < 6, `the joined print against the truth: ${whole.mean.toFixed(2)} levels on average (the reference shot alone ${firstAlone.mean.toFixed(2)}), ${(100 * whole.big).toFixed(2)} % of it off by more than 40`);
  for (let k = 0; k < shots.length; k++) {
    const d = diff(fused.img, truePrint, glareIn(k)), a = diff(alone[k], truePrint, glareIn(k));
    t.ok(d.mean < 8, `where shot ${k + 1} shone, the joined print is ${d.mean.toFixed(1)} levels from the truth (that shot alone ${a.mean.toFixed(1)})`);
  }
  t.ok(fused.shots.every((s, k) => s.shone > 0.02 && s.shone < 0.2), `each shot's glare found: ${fused.shots.map((s) => (100 * s.shone).toFixed(1) + ' %').join(', ')} (truly ${G.shots.map((s) => (100 * s.glareShare).toFixed(1) + ' %').join(', ')})`);

  // ---- several prints in one picture: each found, its corners where they are
  const matchPrints = (found, prints) => prints.map((p) => {
    const cx = (p.corners[0] + p.corners[2] + p.corners[4] + p.corners[6]) / 4, cy = (p.corners[1] + p.corners[3] + p.corners[5] + p.corners[7]) / 4;
    let best = null, bd = Infinity;
    for (const f of found) {
      const fx = (f.corners[0] + f.corners[2] + f.corners[4] + f.corners[6]) / 4, fy = (f.corners[1] + f.corners[3] + f.corners[5] + f.corners[7]) / 4;
      const d = Math.hypot(fx - cx, fy - cy);
      if (d < bd) { bd = d; best = f; }
    }
    if (!best) return { p, f: null, err: Infinity };
    let err = 0;
    for (let k = 0; k < 4; k++) err = Math.max(err, Math.hypot(best.corners[2 * k] - p.corners[2 * k], best.corners[2 * k + 1] - p.corners[2 * k + 1]));
    return { p, f: best, err };
  });
  for (const key of ['table', 'album', 'flatbed']) {
    const sc = truth[key], img = decode(new URL(sc.file, dir));
    const t0 = performance.now(), found = A.findPrintsIn(ip, img), ms = performance.now() - t0;
    t.eq(found.length, sc.prints.length, `${key}: ${found.length} prints found (truly ${sc.prints.length}) in ${ms.toFixed(0)} ms`);
    for (const m of matchPrints(found, sc.prints)) {
      t.ok(m.err < 3, `${key}: the ${m.p.name} print's corners within ${m.err.toFixed(2)} px${m.f ? (m.f.snapped ? ', snapped to its edges' : ', not snapped') + `, fill ${m.f.fill.toFixed(3)}` : ''}`);
    }
  }

  // ---- the prints drawn straight, against the pictures they were printed from (scikit-image's, in tests/fixtures/images)
  const source = (name) => decode(new URL(`../fixtures/images/${name}.png`, import.meta.url));
  /** each channel of `a` fitted to `b` by a gain and an offset (the room's light, the camera's white balance), then the mean |difference| */
  const fitted = (a, b) => {
    const n = a.width * a.height;
    let total = 0;
    for (let c = 0; c < 3; c++) {
      let sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let i = 0; i < n; i++) { const x = a.data[4 * i + c], y = b.data[4 * i + c]; sx += x; sy += y; sxx += x * x; sxy += x * y; }
      const g = (n * sxy - sx * sy) / (n * sxx - sx * sx), o = (sy - g * sx) / n;
      for (let i = 0; i < n; i++) total += Math.abs(a.data[4 * i + c] * g + o - b.data[4 * i + c]);
    }
    return total / (3 * n);
  };
  const plain = (a, b) => { let s = 0; for (let i = 0; i < a.width * a.height; i++) for (let c = 0; c < 3; c++) s += Math.abs(a.data[4 * i + c] - b.data[4 * i + c]); return s / (3 * a.width * a.height); };
  /** the part of a straightened print inside its white border (a share of its width and height) */
  const inner = (img, fx, fy) => {
    const G = ip.albumMap([fx * img.width, fy * img.height, (1 - fx) * img.width, fy * img.height, (1 - fx) * img.width, (1 - fy) * img.height, fx * img.width, (1 - fy) * img.height], img.width, img.height, null, img.width, img.height);
    return ip.warpH(img, G, img.width, img.height);
  };
  const rot90 = (img) => { // a quarter turn clockwise
    const w = img.height, h = img.width, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(img.data.subarray(4 * ((w - 1 - x) * img.width + y), 4 * ((w - 1 - x) * img.width + y) + 4), 4 * (y * w + x));
    return { data, width: w, height: h };
  };
  {
    const table = decode(new URL(truth.table.file, dir)), flat = decode(new URL(truth.flatbed.file, dir)), page = decode(new URL(truth.album.file, dir));
    const chelsea = source('chelsea'), coffee = source('coffee'), astronaut = source('astronaut');
    const fitTo = (img, p, src) => {
      const s = A.printSize(ip, p.corners, img.width, img.height, -1);
      return resize(A.straighten(ip, img, p.corners, s.W, s.H), src.width, src.height);
    };
    const tc = fitTo(table, truth.table.prints[1], chelsea), fc = fitTo(flat, truth.flatbed.prints[1], chelsea);
    const ta = fitTo(table, truth.table.prints[0], astronaut);
    t.ok(fitted(tc, chelsea) < 9, `the table's cat print drawn straight: ${fitted(tc, chelsea).toFixed(2)} levels from its picture (a gain and an offset fitted for the room's light)`);
    t.ok(fitted(fc, chelsea) < 6, `the scanned cat print drawn straight: ${fitted(fc, chelsea).toFixed(2)} levels from its picture`);
    const bx = 5 / 89;
    t.ok(fitted(inner(ta, bx, bx), astronaut) < 10, `the table's bordered print drawn straight, inside its border: ${fitted(inner(ta, bx, bx), astronaut).toFixed(2)} levels from its picture`);
    // a quarter turn: the corners' order moved on draws the print turned
    const s = A.printSize(ip, truth.table.prints[1].corners, table.width, table.height, -1);
    const turned = A.straighten(ip, table, A.turnQuad(truth.table.prints[1].corners, 1), s.H, s.W);
    const back = resize(turned, chelsea.height, chelsea.width), want = rot90(chelsea);
    t.ok(fitted(back, want) < 9, `turned a quarter by its corners' order: ${fitted(back, want).toFixed(2)} levels from the picture turned clockwise`);
    // the faded print on the album page, its colours stretched
    const pc = truth.album.prints[2], ps = A.printSize(ip, pc.corners, page.width, page.height, -1);
    const faded = A.straighten(ip, page, pc.corners, ps.W, ps.H);
    const fx = pc.border / pc.mm[0] + 0.01, fy = pc.border / pc.mm[1] + 0.01;
    const pic = resize(inner(faded, fx, fy), coffee.width, coffee.height), restored = resize(ip.autoLevels(inner(faded, fx, fy), 1, 0), coffee.width, coffee.height);
    t.ok(plain(restored, coffee) < 0.6 * plain(pic, coffee), `the faded print's colours stretched: ${plain(restored, coffee).toFixed(1)} levels from its picture (faded ${plain(pic, coffee).toFixed(1)})`);
    // the whole print with its yellowed border: the stretch read inside the border (8 % off each side) — the border would set the bright end
    const whole = ip.autoLevels(faded, 1), wholeOut = ip.autoLevels(faded, 1, 0);
    const dIn = plain(resize(inner(whole, fx, fy), coffee.width, coffee.height), coffee), dAll = plain(resize(inner(wholeOut, fx, fy), coffee.width, coffee.height), coffee);
    t.ok(dIn < dAll && dIn < 0.6 * plain(pic, coffee), `the whole faded print stretched by what lies inside its border: ${dIn.toFixed(1)} levels from its picture (read over the border too: ${dAll.toFixed(1)})`);
  }
  // ---- the shots in another order, with their corners off by hand, one turned, and a stranger among them
  {
    let r = 7;
    const jitter = () => { r = (r * 1103515245 + 12345) >>> 0; return ((r >>> 8) / 16777216 - 0.5) * 16; };
    const loose = shots.map((s, k) => ({ ...s, corners: k === 0 ? s.corners : s.corners.map((v) => v + jitter()) }));
    loose[2] = { ...loose[2], corners: A.turnQuad(loose[2].corners, 1) };
    const table = decode(new URL(truth.table.file, dir));
    const stranger = { img: table, corners: truth.table.prints[2].corners, focal: shots[0].focal };
    const mixed = [loose[0], loose[1], stranger, loose[3], loose[2]];
    const f = A.fuseShots(ip, mixed, { max: TW });
    const rep = f.shots.map((s) => `${s.index + 1}: ${s.used ? 'used' : 'left out — ' + s.why}${s.turn ? `, turned ${s.turn}` : ''}`).join(' · ');
    t.ok(!f.shots[2].used && f.shots.filter((s) => s.used).length === 4, `corners off by up to 8 px, one shot's corners turned a quarter, another print among them: ${rep}`);
    t.eq(f.shots[4].turn, 3, 'the shot whose corners were turned is turned back');
    // the frame is the first shot's (its corners exact)
    const d = diff(resize(f.img, TW, TH), truePrint);
    t.ok(d.mean < 6, `the joined print from them: ${d.mean.toFixed(2)} levels from the truth`);
  }
  // ---- two shots only: the glare of each taken from the other
  {
    const f = A.fuseShots(ip, [shots[0], shots[1]], { max: TW });
    const d0 = diff(f.img, truePrint, glareIn(0)), d1 = diff(f.img, truePrint, glareIn(1));
    t.ok(d0.mean < 8 && d1.mean < 8, `two shots: ${d0.mean.toFixed(1)} and ${d1.mean.toFixed(1)} levels from the truth where each shone`);
  }
  // ---- the inset: a sliver taken off every side
  {
    const q = truth.flatbed.prints[0].corners, iq = A.insetQuad(ip, q, 0.01);
    const s = A.sides(q), si = A.sides(iq);
    t.ok(si.every((v, k) => Math.abs(v / s[k] - 0.98) < 0.002), `inset by 1 %: the sides ${si.map((v, k) => (v / s[k]).toFixed(4)).join(', ')} of what they were`);
  }

  // ---- the shots' corners as the tab finds them (the print in each shot found and snapped), and the print joined from them
  {
    const found = shots.map((s) => A.findPrintsIn(ip, s.img).sort((a, b) => A.quadArea(b.corners) - A.quadArea(a.corners))[0]);
    found.forEach((f, k) => {
      let err = Infinity;
      if (f) { err = 0; for (let i = 0; i < 4; i++) err = Math.max(err, Math.hypot(f.corners[2 * i] - shots[k].corners[2 * i], f.corners[2 * i + 1] - shots[k].corners[2 * i + 1])); }
      t.ok(err < 1.5, `shot ${k + 1}: the print found by itself, its corners within ${err.toFixed(2)} px of the truth${f && f.snapped ? ' (snapped)' : ''}`);
    });
    if (found.every(Boolean)) {
      const f = A.fuseShots(ip, shots.map((s, k) => ({ ...s, corners: found[k].corners })), { max: TW });
      const d = diff(resize(f.img, TW, TH), truePrint);
      t.ok(d.mean < 6 && f.shots.every((s) => s.used), `the print joined from the corners found: ${d.mean.toFixed(2)} levels from the truth`);
    }
  }
};
