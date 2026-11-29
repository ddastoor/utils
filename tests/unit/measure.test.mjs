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
      /** the wall's point (X, Y) the picture's point (u, v) shows, and how far along its ray (≤ 0: behind the camera) */
      back: (u, v) => {
        const d = [(u - w / 2) / f, (v - h / 2) / f, 1];
        const rd = [0, 1, 2].map((i) => R[0][i] * d[0] + R[1][i] * d[1] + R[2][i] * d[2]), rt = [0, 1, 2].map((i) => R[2][i] * dist);
        const k = rt[2] / rd[2];
        return [k * rd[0] - rt[0] + cx, k * rd[1] - rt[1] + cy, k];
      },
      at: (X, Y) => {
        const x = X - cx, y = Y - cy;
        const Xc = R[0][0] * x + R[0][1] * y, Yc = R[1][0] * x + R[1][1] * y, Zc = R[2][0] * x + R[2][1] * y + dist;
        return [f * Xc / Zc + w / 2, f * Yc / Zc + h / 2, Zc];
      },
    };
  };
  const quadOf = (cam, X0, Y0, W, H) => [cam.at(X0, Y0), cam.at(X0 + W, Y0), cam.at(X0 + W, Y0 + H), cam.at(X0, Y0 + H)].flatMap((p) => p.slice(0, 2));
  /** the scene seen by the camera: 2 × 2 samples a pixel, a phone's noise */
  const shoot = (cam, color) => {
    const img = { width: cam.w, height: cam.h, data: new Uint8ClampedArray(cam.w * cam.h * 4) };
    for (let y = 0; y < cam.h; y++) for (let x = 0; x < cam.w; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
        const [X, Y] = cam.back(x + (sx + 0.5) / 2, y + (sy + 0.5) / 2), c = color(X, Y);
        r += c[0]; g += c[1]; b += c[2];
      }
      const nz = gauss() * 2.5, o = (y * cam.w + x) * 4;
      img.data[o] = r / 4 + nz; img.data[o + 1] = g / 4 + nz; img.data[o + 2] = b / 4 + nz; img.data[o + 3] = 255;
    }
    return img;
  };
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

  // ---- the reference found from one tap inside it, then snapped (a printed sheet on a wall, a card with its design on a table, a
  // wall that runs off the photo); the scene drawn through the camera (2 × 2 samples a pixel, noise as a phone's)
  {
    // a printed A4 sheet (lines of letters: thin strokes) on a cream wall lit from the left
    const sheet = (X, Y) => {
      const light = 1 - 0.00018 * (X + 600);
      const inA4 = X >= 400 && X <= 610 && Y >= 300 && Y <= 597;
      if (inA4) {
        const lx = X - 400, ly = Y - 300, line = Math.floor((ly - 30) / 7);
        const ink = lx > 25 && lx < 185 && ly > 30 && ly < 260 && line % 1 === 0 && (ly - 30) % 7 < 2.6 && (lx % 1.3) < 0.38;
        const v = ink ? 40 : 244;
        return [v * light, v * light, (ink ? 50 : 238) * light];
      }
      const tex = 6 * Math.sin(X * 0.21) * Math.sin(Y * 0.17);
      return [(214 + tex) * light, (198 + tex) * light, (168 + tex) * light];
    };
    // a card (85.6 × 53.98) with a stripe, a chip and its number printed in from its edges, on a wooden table
    const card = (X, Y) => {
      const lx = X - 300, ly = Y - 200;
      if (lx >= 0 && lx <= 85.6 && ly >= 0 && ly <= 53.98) {
        if (lx > 8 && lx < 20 && ly > 18 && ly < 27) return [212, 175, 80]; // the chip
        if (ly > 36 && ly < 41 && lx > 8 && lx < 70 && (lx % 2.4) < 1.5) return [235, 235, 240]; // its number
        if (ly > 5 && ly < 11) return [60, 110, 200]; // a stripe of the design
        return [28, 64, 150];
      }
      const grain = 14 * Math.sin(Y * 0.9 + 3 * Math.sin(X * 0.05)) + 6 * Math.sin(X * 0.31);
      return [150 + grain, 102 + grain * 0.7, 62 + grain * 0.4];
    };
    const cases = [
      ['a printed A4 sheet on a cream wall, seen at a slant', camera({ w: 1600, h: 1200, f: 1300, yaw: 24, pitch: -12, roll: 6, dist: 1900, cx: 500, cy: 440 }), sheet, [400, 300, 210, 297], [505, 450]],
      ['a tap on a line of print: the sheet all the same', camera({ w: 1600, h: 1200, f: 1300, yaw: -15, pitch: 18, roll: -4, dist: 1600, cx: 520, cy: 470 }), sheet, [400, 300, 210, 297], [440, 331.2]],
      ['a card with its design on a wooden table, from above at an angle', camera({ w: 1600, h: 1200, f: 1400, yaw: 10, pitch: 28, roll: 21, dist: 420, cx: 343, cy: 227 }), card, [300, 200, 85.6, 53.98], [350, 230]],
    ];
    for (const [name, cam, color, [X0, Y0, W, H], [tx, ty]] of cases) {
      const img = shoot(cam, color), truth = quadOf(cam, X0, Y0, W, H), tap = cam.at(tx, ty);
      const r = ip.seedQuad(img, tap[0], tap[1]);
      if (!r) { t.ok(false, `${name}: found from one tap`); continue; }
      const rough = Math.max(...[0, 1, 2, 3].map((i) => Math.hypot(r.corners[2 * i] - truth[2 * i], r.corners[2 * i + 1] - truth[2 * i + 1])));
      const s = ip.snapQuad(img, r.corners, M.seedSearch(img.width, img.height), true);
      const err = Math.max(...[0, 1, 2, 3].map((i) => Math.hypot(s.corners[2 * i] - truth[2 * i], s.corners[2 * i + 1] - truth[2 * i + 1])));
      t.ok(r.fill > 0.9 && rough < 6 && s.edges === 4 && err < 0.8, `${name}: found from one tap (its corners ${rough.toFixed(1)} px off, fill ${r.fill}), snapped within ${err.toFixed(2)} px`);
    }
    const [, cam, color] = cases[0], img = shoot(cam, color), wall = cam.at(150, 700);
    t.ok(ip.seedQuad(img, wall[0], wall[1]) === null, 'a tap on the wall, which runs off the photo: no reference');
  }

  // ---- how surely the snap says it placed the corners (cornerSigma, from its own fit) against how far they really are: a printed sheet
  // photographed sharp and soft, with little and much noise, at random slants and sizes
  {
    const blurred = (img, R) => {
      const W = img.width, H = img.height, a = Float32Array.from(img.data);
      for (let pass = 0; pass < 2; pass++) for (const horiz of [true, false]) {
        const out = new Float32Array(a.length);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
          let s = 0, n = 0;
          for (let k = -R; k <= R; k++) { const xx = horiz ? x + k : x, yy = horiz ? y : y + k; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; s += a[(yy * W + xx) * 4 + c]; n++; }
          out[(y * W + x) * 4 + c] = s / n;
        }
        for (let i = 0; i < a.length; i += 4) { a[i] = out[i]; a[i + 1] = out[i + 1]; a[i + 2] = out[i + 2]; }
      }
      return { width: W, height: H, data: Uint8ClampedArray.from(a) };
    };
    const sheetOnly = (X, Y) => {
      const light = 1 - 0.00018 * (X + 600);
      if (X >= 400 && X <= 610 && Y >= 300 && Y <= 597) {
        const lx = X - 400, ly = Y - 300, ink = lx > 25 && lx < 185 && ly > 30 && ly < 260 && (ly - 30) % 7 < 2.6 && (lx % 1.3) < 0.38;
        return ink ? [40 * light, 40 * light, 50 * light] : [244 * light, 244 * light, 238 * light];
      }
      const tex = 6 * Math.sin(X * 0.21) * Math.sin(Y * 0.17);
      return [(214 + tex) * light, (198 + tex) * light, (168 + tex) * light];
    };
    let worst = 0, n = 0, sum2 = 0;
    const said = [];
    for (let i = 0; i < 9; i++) {
      const cam = camera({ w: 640, h: 480, f: 520 + rnd() * 380, yaw: (rnd() - 0.5) * 60, pitch: (rnd() - 0.5) * 50, roll: (rnd() - 0.5) * 40, dist: 800 + rnd() * 1600, cx: 505, cy: 450 });
      const truth = [[400, 300], [610, 300], [610, 597], [400, 597]].flatMap(([X, Y]) => cam.at(X, Y).slice(0, 2));
      if (truth.some((v, k) => v < 20 || v > (k % 2 ? 460 : 620)) || Math.hypot(truth[2] - truth[0], truth[3] - truth[1]) < 45) { i--; continue; }
      const blur = i % 3, noise = [1.5, 3, 5][Math.floor(i / 3)];
      let img = shoot(cam, sheetOnly);
      if (blur) img = blurred(img, blur);
      for (let k = 0; k < img.data.length; k += 4) { const z = gauss() * noise; img.data[k] += z; img.data[k + 1] += z; img.data[k + 2] += z; }
      const tap = cam.at(505, 470), f = ip.seedQuad(img, tap[0], tap[1]);
      if (!f) { t.ok(false, `render ${i}: the sheet found from a tap`); continue; }
      const sn = ip.snapQuad(img, f.corners, M.seedSearch(img.width, img.height), true);
      const err = Math.sqrt(sn.corners.reduce((a, v, k) => a + (v - truth[k]) ** 2, 0) / 8), sig = M.cornerSigma(sn.rms, sn.points);
      worst = Math.max(worst, err / sig); sum2 += (err / sig) ** 2; n++;
      said.push(`${err.toFixed(2)}/${sig.toFixed(2)}`);
    }
    // an honest sigma: over all the photos the error is within it (RMS ratio ≤ 1), and no photo's eight coordinates beyond 1.5 × it (the
    // RMS of eight normal draws exceeds 1.58 σ one time in a hundred)
    const pooled = Math.sqrt(sum2 / n);
    t.ok(pooled <= 1 && worst <= 1.5, `the corners' real error against the sigma said, sharp or soft: ${said.join(', ')} px — ${pooled.toFixed(2)} of it over all ${n} photos, at most ${worst.toFixed(2)}`);
  }

  // ---- the test photos (scripts/make-measure-photos.py, drawn through a pinhole camera: their truth is the scene's millimetres), as the tab
  // reads them: the reference from a tap inside it, snapped; which way round it lies (the lens from the EXIF); every object measured from
  // its corners placed within a pixel — the scene's own size inside the 95 % range given, and close
  {
    const { readFileSync } = await import('node:fs');
    const mupdf = await import('mupdf');
    const decode = (path) => {
      const pm = new mupdf.Image(readFileSync(path)).toPixmap(), w = pm.getWidth(), h = pm.getHeight(), n = pm.getNumberOfComponents(), px = pm.getPixels();
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0, j = 0; j < data.length; i += n, j += 4) { data[j] = px[i]; data[j + 1] = px[i + 1]; data[j + 2] = px[i + 2]; data[j + 3] = 255; }
      return { data, width: w, height: h };
    };
    const dir = new URL('../fixtures/measure/', import.meta.url);
    const truth = JSON.parse(readFileSync(new URL('truth.json', dir), 'utf8'));
    for (const [name, ph] of Object.entries(truth.photos)) {
      const img = decode(new URL(`${name}.jpg`, dir));
      const ref = M.REFS.find((r) => r.id === ph.ref);
      const found = ip.seedQuad(img, ph.tap[0], ph.tap[1]);
      if (!found) { t.ok(false, `${name}: the ${ref.short} found from a tap`); continue; }
      const snapped = ip.snapQuad(img, found.corners, M.seedSearch(img.width, img.height), true);
      const quad = snapped.corners;
      const off = Math.max(...[0, 1, 2, 3].map((i) => Math.hypot(quad[2 * i] - ph.refCorners[2 * i], quad[2 * i + 1] - ph.refCorners[2 * i + 1])));
      t.ok(snapped.edges === 4 && off < 1.0, `${name}: the ${ref.short} found from a tap and snapped, its corners within ${off.toFixed(2)} px (4 edges)`);
      const shape = ip.rectShape(quad, img.width / 2, img.height / 2, M.focalPx(truth.focal35, img.width, img.height));
      const o = M.orientRef(shape, ref.w, ref.h);
      const want = ph.refMm[0] >= ph.refMm[1] ? Math.max(ref.w, ref.h) : Math.min(ref.w, ref.h);
      t.ok(o.W === want && o.off < 0.05, `${name}: the ${ref.short}'s first side is its ${want === Math.max(ref.w, ref.h) ? 'long' : 'short'} one (shape ${(o.off * 100).toFixed(1)} % off)`);
      const tol = o.W === ref.w ? ref.tol : [ref.tol[1], ref.tol[0]];
      for (const it of ph.items) {
        const pts = [0, 1, 2, 3].map((i) => [ph.corners?.[2 * i] ?? it.corners[2 * i] + gauss() * 0.7, it.corners[2 * i + 1] + gauss() * 0.7]);
        const kind = it.kind === 'rect' ? 2 : 1;
        const m = ip.measure(quad, o.W, o.H, tol, pts, kind, M.cornerSigma(snapped.rms, snapped.points), 1, 400);
        if (!m) { t.ok(false, `${name}: the ${it.name} measured`); continue; }
        if (it.kind === 'rect') {
          for (const k of [0, 1]) {
            const tr = it.mm[k], v = m.value[k], rel = Math.abs(v - tr) / tr;
            t.ok(m.lo[k] <= tr && tr <= m.hi[k] && rel < 0.03 && !M.tooUncertain(m, k),
              `${name}: the ${it.name}'s ${k ? 'height' : 'width'} ${v.toFixed(1)} mm (95 %: ${m.lo[k].toFixed(1)} – ${m.hi[k].toFixed(1)}), truly ${tr} (${(rel * 100).toFixed(2)} % off)`);
          }
          if (it.inches) t.eq(M.tvSize(m.value[2]), `${it.inches}″`, `${name}: a ${it.inches}-inch screen by its diagonal (${(m.value[2] / 25.4).toFixed(2)} in)`);
        } else {
          const tr = it.mm2, v = m.value[0], rel = Math.abs(v - tr) / tr;
          t.ok(m.lo[0] <= tr && tr <= m.hi[0] && rel < 0.04, `${name}: the ${it.name}'s area ${(v / 100).toFixed(1)} cm² (95 %: ${(m.lo[0] / 100).toFixed(1)} – ${(m.hi[0] / 100).toFixed(1)}), truly ${(tr / 100).toFixed(1)} (${(rel * 100).toFixed(2)} % off)`);
        }
      }
    }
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
