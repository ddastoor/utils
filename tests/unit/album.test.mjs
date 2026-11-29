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
};
