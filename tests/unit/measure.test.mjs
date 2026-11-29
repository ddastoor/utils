// Measure from a Photo's engine (imgproc.wasm: p_plane_map, p_rect_shape, p_measure, p_plane_warp) held to the geometry the pictures are
// made with: a pinhole camera (focal length, principal point, a pose) looking at a wall on which a reference rectangle and the things
// to measure lie at known places — the truth is the wall's own millimetres, not a homography of ours.
export default async (t, { load, wasm }) => {
  const { bindImgproc } = await load('/src/wasm/imgproc.ts');
  const ip = bindImgproc(await wasm('imgproc'));
  const M = await load('/src/lib/measure.ts');

  // a seeded random source (the same cases every run)
  let seed = 20261129;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  /** a camera: the wall point (X, Y) mm → the picture's px; yaw / pitch / roll in degrees, the wall `dist` mm away along the axis */
  const camera = ({ f = 1500, w = 4000, h = 3000, yaw = 0, pitch = 0, roll = 0, dist = 2000, cx = 0, cy = 0 }) => {
    const r = (d) => (d * Math.PI) / 180, [a, b, c] = [r(yaw), r(pitch), r(roll)];
    const Ry = [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
    const Rx = [[1, 0, 0], [0, Math.cos(b), -Math.sin(b)], [0, Math.sin(b), Math.cos(b)]];
    const Rz = [[Math.cos(c), -Math.sin(c), 0], [Math.sin(c), Math.cos(c), 0], [0, 0, 1]];
    const mul = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));
    const R = mul(Rz, mul(Rx, Ry));
    // the wall's point (cx, cy) lies on the camera's axis at `dist`
    return {
      f, w, h,
      /** whether the picture's point (u, v) shows the wall at all: its ray meets the wall in front of the camera */
      hits: (u, v) => {
        const d = [(u - w / 2) / f, (v - h / 2) / f, 1], n = [R[0][2], R[1][2], R[2][2]], t0 = [0, 0, dist];
        return (n[0] * t0[0] + n[1] * t0[1] + n[2] * t0[2]) / (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) > 0;
      },
      at: (X, Y) => {
        const x = X - cx, y = Y - cy;
        const Xc = R[0][0] * x + R[0][1] * y, Yc = R[1][0] * x + R[1][1] * y, Zc = R[2][0] * x + R[2][1] * y + dist;
        return [f * Xc / Zc + w / 2, f * Yc / Zc + h / 2, Zc];
      },
    };
  };
  const quadOf = (cam, X0, Y0, W, H) => [cam.at(X0, Y0), cam.at(X0 + W, Y0), cam.at(X0 + W, Y0 + H), cam.at(X0, Y0 + H)].flatMap((p) => p.slice(0, 2));
  const poses = [];
  for (let i = 0; i < 200; i++) poses.push({ yaw: (rnd() - 0.5) * 70, pitch: (rnd() - 0.5) * 70, roll: (rnd() - 0.5) * 60, dist: 900 + rnd() * 2600, f: 900 + rnd() * 2600, cx: 300 + rnd() * 400, cy: 200 + rnd() * 400 });
  // an A4 sheet (210 × 297) taped to the wall at 400, 300 mm; a window of 1200 × 1500 mm at −300, −200 (partly round the sheet: on the same wall)
  const A4 = [400, 300, 210, 297];

  // ---- every point of the wall back where it was (mm from the sheet's corner TL)
  {
    let worst = 0, n = 0;
    for (const p of poses) {
      const cam = camera(p), q = quadOf(cam, ...A4);
      const pts = [[-300, -200], [900, -200], [900, 1300], [-300, 1300], [520, 450], [0, 0]].filter(([X, Y]) => cam.at(X, Y)[2] > 50);
      const got = ip.planeMap(q, 210, 297, pts.map(([X, Y]) => cam.at(X, Y).slice(0, 2)));
      pts.forEach(([X, Y], i) => { const e = Math.hypot(got[i][0] - (X - 400), got[i][1] - (Y - 300)); worst = Math.max(worst, e / Math.max(100, Math.hypot(X - 400, Y - 300))); n++; });
    }
    t.ok(worst < 2e-5, `the wall's points mapped back from 200 views: within ${(worst * 1e6).toFixed(2)} µm a metre of where they are (${n} points)`);
  }

  // ---- lengths, rectangles, areas: exact without noise
  {
    let wl = 0, wr = 0, wa = 0;
    for (const p of poses) {
      const cam = camera(p), q = quadOf(cam, ...A4), px = (X, Y) => cam.at(X, Y).slice(0, 2);
      const line = ip.measure(q, 210, 297, [0, 0], [px(-300, -200), px(900, 1300)], 0, 0, 0, 1);
      wl = Math.max(wl, Math.abs(line.value[0] - Math.hypot(1200, 1500)) / Math.hypot(1200, 1500));
      const rect = ip.measure(q, 210, 297, [0, 0], [px(-300, -200), px(900, -200), px(900, 1300), px(-300, 1300)], 2, 0, 0, 1);
      wr = Math.max(wr, Math.abs(rect.value[0] - 1200) / 1200, Math.abs(rect.value[1] - 1500) / 1500, Math.abs(rect.value[2] - Math.hypot(1200, 1500)) / Math.hypot(1200, 1500));
      const tri = ip.measure(q, 210, 297, [0, 0], [px(0, 0), px(800, 100), px(300, 900)], 1, 0, 0, 1);
      const area = Math.abs((800 * 900 - 100 * 300) / 2), per = Math.hypot(800, 100) + Math.hypot(500, 800) + Math.hypot(300, 900);
      wa = Math.max(wa, Math.abs(tri.value[0] - area) / area, Math.abs(tri.value[1] - per) / per);
    }
    t.ok(wl < 1e-5, `a line across the window from 200 views: its length exact (worst ${(wl * 100).toExponential(1)} %)`);
    t.ok(wr < 1e-5, `the window by its corners: 1,200 × 1,500 mm and its diagonal, exact (worst ${(wr * 100).toExponential(1)} %)`);
    t.ok(wa < 1e-5, `a triangle: its area and perimeter exact (worst ${(wa * 100).toExponential(1)} %)`);
  }

  // ---- the reference's shape from its corners alone (Zhang and He): which way round it lies
  {
    let worst = 0, worstF = 0, n = 0, given = 0;
    for (const p of poses) {
      const cam = camera(p), q = quadOf(cam, ...A4);
      const tilt = Math.max(Math.abs(p.yaw), Math.abs(p.pitch));
      const s = ip.rectShape(q, cam.w / 2, cam.h / 2);
      if (tilt > 8 && s.found > 0) { worst = Math.max(worst, Math.abs(s.ratio / (210 / 297) - 1)); worstF = Math.max(worstF, Math.abs(s.found / p.f - 1)); n++; }
      const g = ip.rectShape(q, cam.w / 2, cam.h / 2, p.f);
      given = Math.max(given, Math.abs(g.ratio / (210 / 297) - 1));
    }
    t.ok(n > 150 && worst < 0.01 && worstF < 0.01, `the sheet's shape found from its corners in ${n} tilted views within ${(worst * 100).toFixed(3)} %, and the focal length within ${(worstF * 100).toFixed(3)} %`);
    t.ok(given < 1e-4, `with the photo's focal length given: the shape within ${(given * 100).toExponential(1)} % in every view`);
    const front = camera({ f: 2000 }), fq = quadOf(front, ...A4), fs = ip.rectShape(fq, 2000, 1500);
    t.ok(fs.found === 0 && Math.abs(fs.ratio - 210 / 297) < 1e-4, `seen square on: no focal length to find, the shape the corners' own (${fs.ratio.toFixed(5)})`);
    // the sheet turned a quarter on the wall: its first side is its long one — told apart
    let right = 0, all = 0;
    for (const p of poses) {
      if (Math.max(Math.abs(p.yaw), Math.abs(p.pitch)) < 5) continue;
      const cam = camera(p), up = quadOf(cam, 400, 300, 210, 297), across = quadOf(cam, 400, 300, 297, 210);
      const a = M.orientRef(ip.rectShape(up, cam.w / 2, cam.h / 2), 210, 297), b = M.orientRef(ip.rectShape(across, cam.w / 2, cam.h / 2), 210, 297);
      if (a.W === 210 && a.H === 297 && b.W === 297 && b.H === 210) right++;
      all++;
    }
    t.ok(right === all, `upright or across: which way round the sheet lies, told in ${right} of ${all} views`);
  }

  // ---- the spread said is the spread found: photos with the corners and points placed with a σ of 1.5 px
  {
    const cam = camera({ yaw: 35, pitch: -20, roll: 8, dist: 2200, f: 1600 }), sig = 1.5;
    const q = quadOf(cam, ...A4), a = cam.at(-300, -200).slice(0, 2), b = cam.at(900, 1300).slice(0, 2), truth = Math.hypot(1200, 1500);
    const said = ip.measure(q, 210, 297, [0, 0], [a, b], 0, sig, sig, 1000);
    const vals = [];
    for (let i = 0; i < 600; i++) {
      const jq = q.map((v) => v + sig * gauss()), ja = a.map((v) => v + sig * gauss()), jb = b.map((v) => v + sig * gauss());
      vals.push(ip.measure(jq, 210, 297, [0, 0], [ja, jb], 0, 0, 0, 1).value[0]);
    }
    vals.sort((x, y) => x - y);
    const pct = (q) => vals[Math.round(q * (vals.length - 1))], found = (pct(0.84135) - pct(0.15865)) / 2;
    t.ok(Math.abs(said.sd[0] / found - 1) < 0.2, `the spread said (${said.sd[0].toFixed(1)} mm) is the spread found over 600 noisy placings (${found.toFixed(1)} mm)`);
    t.ok(said.lo[0] < truth && truth < said.hi[0] && said.lost === 0, `…its 95 % range ${said.lo[0].toFixed(0)} – ${said.hi[0].toFixed(0)} mm holds the truth (${truth.toFixed(0)})`);
    // calibrated: in photos placed with that noise, the range each one gives holds the truth about 95 times in 100
    let held = 0;
    for (let i = 0; i < 300; i++) {
      const jq = q.map((v) => v + sig * gauss()), ja = a.map((v) => v + sig * gauss()), jb = b.map((v) => v + sig * gauss());
      const m = ip.measure(jq, 210, 297, [0, 0], [ja, jb], 0, sig, sig, 300);
      if (m.lo[0] <= truth && truth <= m.hi[0]) held++;
    }
    t.ok(held >= 270 && held <= 299, `the 95 % range of each of 300 noisy photos holds the true length ${held} times`);
    // the sheet's own tolerance (ISO 216: ±2 mm) widens it: about 2 / 297 of the length
    const tol = ip.measure(q, 210, 297, [2, 2], [a, b], 0, 0, 0, 1000);
    t.ok(tol.sd[0] > truth * 0.0025 && tol.sd[0] < truth * 0.006, `the paper's ±2 mm alone: ±${tol.sd[0].toFixed(1)} mm on ${truth.toFixed(0)} mm`);
    // a card (85.6 × 54 mm) far from a 2 m line: too uncertain to give — said; next to a 300 mm line it measures it well
    const card = quadOf(cam, 450, 350, 85.6, 53.98);
    const far = ip.measure(card, 85.6, 53.98, [0.13, 0.06], [a, b], 0, sig, sig, 1000);
    t.ok(Math.abs(far.value[0] - truth) / truth < 1e-4 && M.tooUncertain(far), `a card measuring a 2 m line across the room: the value exact without noise, but its range ${far.lo[0].toFixed(0)} – ${far.hi[0].toFixed(0)} mm (${(far.lost * 100).toFixed(1)} % beyond the horizon) — too uncertain, said`);
    t.ok(Math.abs(far.value[0] - truth) / truth < 1e-4, '…');
    // photographed from 60 cm, the card some 230 px wide: a 300 mm line beside it measured to a few millimetres
    const close = camera({ yaw: 20, pitch: -12, roll: 4, dist: 600, f: 1600, cx: 500, cy: 420 });
    const cq = quadOf(close, 450, 350, 85.6, 53.98);
    const near = ip.measure(cq, 85.6, 53.98, [0.13, 0.06], [close.at(300, 470).slice(0, 2), close.at(600, 470).slice(0, 2)], 0, sig, sig, 1000);
    t.ok(!M.tooUncertain(near) && near.lo[0] < 300 && near.hi[0] > 300 && Math.abs(near.value[0] - 300) < 0.05, `…from 60 cm, a 300 mm line beside it given: ${near.value[0].toFixed(1)} mm, 95 % ${near.lo[0].toFixed(1)} – ${near.hi[0].toFixed(1)}`);
    t.ok(!M.tooUncertain(said), 'an A4 sheet measuring the 2 m line: given');
  }

  // ---- what cannot be measured
  {
    const cam = camera({ pitch: 55, dist: 1500, f: 1200 }), q = quadOf(cam, ...A4);
    // a point of the picture beyond the wall's horizon: its ray never meets the wall
    let sky = null;
    for (let v = -30000; v <= 30000 && !sky; v += 500) for (let u = -30000; u <= 30000 && !sky; u += 500) if (!cam.hits(u, v)) sky = [u, v];
    const m = ip.planeMap(q, 210, 297, [sky]);
    t.ok(Number.isNaN(m[0][0]), `a point beyond the wall's horizon maps to nothing (${m[0]})`);
    t.ok(ip.measure(q, 210, 297, [0, 0], [cam.at(400, 300).slice(0, 2), sky], 0, 1, 1, 50) === null, '…and a line to it is not measured');
    t.ok(ip.planeMap([0, 0, 10, 0, 20, 0, 30, 0], 210, 297, [[1, 1]]) === null, 'four corners on one line make no rectangle');
  }

  // ---- the wall drawn straight: a checkerboard of 50 mm squares photographed at a slant comes back square
  {
    const cam = camera({ yaw: 30, pitch: 15, roll: -5, dist: 1500, f: 900, w: 800, h: 600, cx: 500, cy: 450 });
    const q = quadOf(cam, ...A4);
    // the photo: every pixel's wall point by the inverse of the camera (solved by the homography of four far points — the photo itself)
    const img = { width: 800, height: 600, data: new Uint8ClampedArray(800 * 600 * 4) };
    const back = ip.planeMap(q, 210, 297, Array.from({ length: 800 * 600 }, (_, i) => [i % 800 + 0.5, Math.floor(i / 800) + 0.5]));
    back.forEach(([X, Y], i) => { const v = Number.isNaN(X) ? 128 : (Math.floor((X + 400) / 50) + Math.floor((Y + 300) / 50)) % 2 ? 230 : 25; img.data.set([v, v, v, 255], i * 4); });
    // straight at 2 mm a pixel over the 400 × 400 mm round the sheet's corner
    const s = ip.planeWarp(img, q, 210, 297, -100, -100, 2, 200, 200);
    let good = 0, n = 0;
    for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
      // the middle of each 50 mm square: (−100 + 25 + 50·gx) mm → px
      const X = -75 + 50 * gx, Y = -75 + 50 * gy, x = Math.floor((X + 100) / 2), y = Math.floor((Y + 100) / 2);
      const v = s.data[(y * 200 + x) * 4], want = (Math.floor((X + 400) / 50) + Math.floor((Y + 300) / 50)) % 2 ? 230 : 25;
      if (Math.abs(v - want) < 40) good++;
      n++;
    }
    t.ok(good === n, `drawn straight, each 50 mm square of the slanted checkerboard is where it lies on the wall (${good} of ${n})`);
  }

  // ---- the corners snapped to the reference's edges, whichever side is lighter (a white sheet on a dark table, a dark card on a light wall)
  {
    const W = 640, H = 480, truth = [[132.3, 96.8], [478.6, 121.4], [455.2, 377.9], [151.7, 352.2]];
    const inside = (x, y) => truth.every((a, i) => { const b = truth[(i + 1) % 4]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
    const draw = (fg, bg, blur) => {
      const g = new Float32Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let c = 0; for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) c += inside(x + (sx + 0.5) / 4, y + (sy + 0.5) / 4) ? 1 : 0;
        g[y * W + x] = bg + (fg - bg) * c / 16;
      }
      let o = g;
      if (blur) { o = new Float32Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let sum = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += g[(y + dy) * W + x + dx]; o[y * W + x] = sum / 9; } }
      const img = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) };
      for (let i = 0; i < W * H; i++) { const v = o[i] + (rnd() - 0.5) * 8; img.data.set([v, v, v, 255], i * 4); }
      return img;
    };
    for (const [name, fg, bg, blur] of [['a white sheet on a dark table', 235, 60, false], ['a dark card on a light wall', 40, 220, false], ['a soft photo of a sheet', 230, 90, true]]) {
      const img = draw(fg, bg, blur), start = truth.flatMap(([x, y]) => [x + (rnd() - 0.5) * 6, y + (rnd() - 0.5) * 6]);
      const r = ip.snapQuad(img, start, 6);
      const err = Math.max(...truth.map(([x, y], i) => Math.hypot(r.corners[2 * i] - x, r.corners[2 * i + 1] - y)));
      t.ok(r.edges === 4 && err < 0.45, `${name}: corners placed 3 px off snapped to its edges, within ${err.toFixed(2)} px (4 edges)`);
    }
    const flat = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(128) }, start = truth.flat();
    const r = ip.snapQuad(flat, start, 6);
    t.ok(r.edges === 0 && r.corners.every((v, i) => Math.abs(v - start[i]) < 1e-3), 'no edges to snap to: the corners as they were');
  }

  // ---- the page's arithmetic: units, a TV's size, which way round
  t.eq(M.fmtLen(1234.5, 'cm'), '123.5 cm', 'cm with one decimal');
  t.eq(M.fmtLen(1234.5, 'm'), '1.23 m', 'm with two decimals');
  t.eq(M.fmtLen(1219.2, 'ftin'), '4 ft 0 in', 'feet and inches (1,219.2 mm = 4 ft)');
  t.eq(M.fmtLen(1226, 'ftin'), '4 ft ¼ in', 'feet and inches to a quarter inch');
  t.eq(M.fmtLen(25.4 * 55, 'in'), '55 in', 'inches');
  t.eq(M.fmtArea(1.5e6, 'm'), '1.5 m²', 'an area in m²');
  t.eq(M.fmtArea(92903.04 * 12, 'ftin'), '12 sq ft', 'an area in square feet');
  t.eq(M.tvSize(1397), '55″', 'a diagonal of 1,397 mm is a 55-inch screen');
  const o = M.orientRef({ ratio: 1.38, focal: 1500, found: 1500 }, 210, 297);
  t.ok(o.W === 297 && o.H === 210 && o.off < 0.03, `a first side 1.38 × the second: the sheet lies across (${JSON.stringify(o)})`);
  t.ok(M.orientRef({ ratio: 1.0, focal: 1500, found: 1500 }, 210, 297).off > 0.15, 'a square where an A4 sheet should be: far from its shape — said');
  t.ok(M.REFS.every((r) => r.w > 0 && r.h > 0 && r.tol.length === 2 && r.name), `${M.REFS.length} references, each with its size and tolerance`);
};
