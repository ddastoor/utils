// imgproc.wasm on synthetic images with known answers.
export default async (t, { load, wasm }) => {
  const { bindImgproc } = await load('/src/wasm/imgproc.ts');
  const ip = bindImgproc(await wasm('imgproc'));
  const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b, a = 255] = f(x, y); d.set([r, g, b, a], (y * w + x) * 4); } return { data: d, width: w, height: h }; };
  const px = (im, x, y) => Array.from(im.data.slice((y * im.width + x) * 4, (y * im.width + x) * 4 + 4));
  const maxDiff = (a, b) => { let m = 0; for (let i = 0; i < a.data.length; i++) m = Math.max(m, Math.abs(a.data[i] - b.data[i])); return m; };
  const mean = (im, c = 0) => { let s = 0; for (let i = c; i < im.data.length; i += 4) s += im.data[i]; return s / (im.data.length / 4); };
  const grad = img(64, 48, (x, y) => [x * 4, y * 5, 128]);

  t.ok(maxDiff(ip.adjust(grad, {}), grad) <= 1, 'adjust with no changes is identity');
  t.ok(mean(ip.adjust(grad, { bright: 0.3 })) > mean(grad) + 20, 'brightness raises mean');
  t.ok(mean(ip.adjust(grad, { exposure: -1 })) < mean(grad), 'negative exposure darkens');
  const sat0 = ip.adjust(img(4, 4, () => [200, 50, 50]), { sat: -1 }); t.ok(Math.abs(px(sat0, 0, 0)[0] - px(sat0, 0, 0)[1]) <= 1, 'saturation −1 → grey');
  const hue = ip.adjust(img(2, 2, () => [255, 0, 0]), { hue: 120 }); t.ok(px(hue, 0, 0)[1] > px(hue, 0, 0)[0], 'hue +120° turns red towards green');
  const warm = ip.adjust(img(2, 2, () => [128, 128, 128]), { temp: 0.5 }); t.ok(px(warm, 0, 0)[0] > px(warm, 0, 0)[2], 'warm temperature: red > blue');

  const solid = img(50, 30, () => [10, 200, 90]);
  const r1 = ip.resize(solid, 17, 11); t.eq([r1.width, r1.height], [17, 11], 'resize dims'); t.ok(px(r1, 8, 5).slice(0, 3).every((v, i) => Math.abs(v - [10, 200, 90][i]) <= 1), 'resize keeps solid colour');
  const checker = img(64, 64, (x, y) => ((x + y) % 2 ? [255, 255, 255] : [0, 0, 0]));
  const half = ip.resize(checker, 16, 16); t.ok(Math.abs(px(half, 8, 8)[0] - 128) < 12, 'downscaled checkerboard ≈ mid-grey (antialiased)');
  const transparent = ip.resize(img(10, 10, (x) => (x < 5 ? [255, 0, 0, 255] : [0, 255, 0, 0])), 5, 5); t.ok(px(transparent, 2, 2)[1] < 40, 'premultiplied: transparent green does not bleed');
  t.ok(Math.abs(mean(ip.blur(grad, 3)) - mean(grad)) < 1.5, 'blur preserves mean');
  // the Magnifier's looks (p_look): the CSS filters the tab shows — grayscale(1) (Rec. 709's weights), contrast(k) round the
  // middle, invert(1), and a yellow layer multiplied (#ff0) — on the pixels saved; held to those filters' formulas
  {
    const N = 4096, rnd = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32; })();
    const src = img(64, 64, () => [Math.floor(rnd() * 256), Math.floor(rnd() * 256), Math.floor(rnd() * 256), Math.floor(rnd() * 256)]);
    const css = (r, g, b, mode, k) => {
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      let v = Math.min(255, Math.max(0, (L - 127.5) * k + 127.5));
      if (mode === 2 || mode === 3) v = 255 - v;
      return [v, v, mode >= 3 ? 0 : v];
    };
    for (const k of [1, 1.5, 2, 3, 4]) for (const mode of [1, 2, 3, 4]) {
      const out = ip.look({ data: src.data.slice(), width: 64, height: 64 }, mode, k);
      let worst = 0, alpha = true;
      for (let i = 0; i < N; i++) {
        const o = i * 4, want = css(src.data[o], src.data[o + 1], src.data[o + 2], mode, k);
        for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(out.data[o + c] - want[c]));
        if (out.data[o + 3] !== src.data[o + 3]) alpha = false;
      }
      // the grey is rounded once before the contrast (a table of 256): at most half a step × k, and the last rounding
      t.ok(worst <= Math.ceil(k / 2) + 1 && alpha, `look ${mode} at contrast ${k}×: every pixel as the CSS filters make it (worst ${worst}), alpha kept`);
    }
    t.eq(px(ip.look(img(1, 1, () => [255, 255, 255]), 2, 2), 0, 0), [0, 0, 0, 255], 'white on black: white paper turns black');
    t.eq(px(ip.look(img(1, 1, () => [0, 0, 0]), 3, 2), 0, 0), [255, 255, 0, 255], 'yellow on black: black ink turns yellow');
    t.eq(px(ip.look(img(1, 1, () => [255, 255, 255]), 4, 2), 0, 0), [255, 255, 0, 255], 'black on yellow: white paper turns yellow');
    t.eq(px(ip.look(img(1, 1, () => [192, 64, 32]), 1, 1), 0, 0), [89, 89, 89, 255], 'high contrast at 1×: the grey of Rec. 709 (192, 64, 32 → 89)');
    t.eq(Array.from(ip.look({ data: src.data.slice(), width: 64, height: 64 }, 0, 2).data), Array.from(src.data), 'Normal leaves every pixel as it was');
  }
  // the busiest part (Wallpapers: a crop that keeps the subject when no face is found)
  {
    const busy = img(600, 400, (x, y) => (x >= 400 && x < 520 && y >= 60 && y < 180 ? (((x >> 2) + (y >> 2)) % 2 ? [30, 30, 30] : [230, 230, 230]) : [120 + (x >> 4), 160, 200 - (y >> 4)]));
    const hold = (b, ww, wh) => b.x <= 400 && b.x + ww >= 520 && b.y <= 60 && b.y + wh >= 180;
    const tall = ip.busyWindow(busy, 200, 400), wide = ip.busyWindow(busy, 600, 150), small = ip.busyWindow(busy, 150, 150);
    t.ok(hold(tall, 200, 400) && hold(wide, 600, 150) && hold(small, 150, 150), `the busiest window holds the detailed block whatever its shape (${JSON.stringify([tall, wide, small])})`);
    t.ok(tall.detail > 0 && small.detail > tall.detail, 'its detail is said, more for a window that is all detail');
    t.eq(ip.busyWindow(img(300, 200, () => [128, 128, 128]), 100, 200), { x: 100, y: 0, detail: 0 }, 'a flat picture: the middle, no detail');
    t.eq(ip.busyWindow(busy, 600, 400), { x: 0, y: 0, detail: 0 }, 'a window as large as the picture: the picture');
    const edge = img(400, 200, (x) => [x < 200 ? 0 : 255, x < 200 ? 0 : 255, x < 200 ? 0 : 255]);
    const e1 = ip.busyWindow(edge, 100, 200);
    t.ok(e1.x <= 200 && e1.x + 100 >= 200, `one hard edge: the window over it (${e1.x})`);
  }
  // how sharp a picture, or a box of it, is (Best Shot from a Video): the variance of the Laplacian of the luma — held to the definition
  // written out here (luma 0.299 R + 0.587 G + 0.114 B, the 4-neighbour Laplacian at every pixel of the box with its four neighbours inside
  // the picture, the population variance)
  {
    const ref = (im, x0 = 0, y0 = 0, x1 = im.width, y1 = im.height) => {
      const L = (x, y) => { const i = (y * im.width + x) * 4; return 0.299 * im.data[i] + 0.587 * im.data[i + 1] + 0.114 * im.data[i + 2]; };
      let s = 0, s2 = 0, n = 0;
      for (let y = Math.max(1, y0); y < Math.min(im.height - 1, y1); y++) for (let x = Math.max(1, x0); x < Math.min(im.width - 1, x1); x++) {
        const v = L(x, y - 1) + L(x, y + 1) + L(x - 1, y) + L(x + 1, y) - 4 * L(x, y); s += v; s2 += v * v; n++;
      }
      return n ? s2 / n - (s / n) ** 2 : 0;
    };
    let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
    const noise = img(97, 61, () => [rnd() * 255, rnd() * 255, rnd() * 255]);
    const rel = (a, b) => Math.abs(a - b) / Math.max(1, Math.abs(b));
    t.ok(rel(ip.sharpness(noise), ref(noise)) < 1e-5, `sharpness of a noisy picture as defined (${ip.sharpness(noise).toFixed(2)} against ${ref(noise).toFixed(2)})`);
    t.ok(rel(ip.sharpness(noise, 10, 7, 50, 40), ref(noise, 10, 7, 50, 40)) < 1e-5, 'and of a box of it');
    t.ok(rel(ip.sharpness(noise, -20, -20, 500, 500), ref(noise)) < 1e-5, 'a box beyond the picture: the picture');
    t.eq(ip.sharpness(img(40, 30, () => [90, 140, 200])), 0, 'a flat picture: 0');
    t.ok(ip.sharpness(img(40, 30, (x, y) => [x * 3, y * 4, 50])) < 1e-6, 'a linear gradient: 0 (its Laplacian is 0; the luma in single precision leaves 1e-10)');
    t.eq(ip.sharpness(noise, 30, 30, 30, 50), 0, 'an empty box: 0');
    const check = img(120, 80, (x, y) => (((x >> 2) + (y >> 2)) % 2 ? [20, 20, 20] : [235, 235, 235]));
    const soft = ip.blur(check, 2), softer = ip.blur(check, 4);
    t.ok(ip.sharpness(check) > ip.sharpness(soft) * 3 && ip.sharpness(soft) > ip.sharpness(softer), `blurred, less sharp: ${ip.sharpness(check).toFixed(0)} > ${ip.sharpness(soft).toFixed(0)} > ${ip.sharpness(softer).toFixed(0)}`);
    const half = img(120, 80, (x, y) => (x < 60 ? (((x >> 2) + (y >> 2)) % 2 ? [20, 20, 20] : [235, 235, 235]) : [128, 128, 128]));
    t.ok(ip.sharpness(half, 0, 0, 59, 80) > 1000 && ip.sharpness(half, 62, 0, 120, 80) === 0, 'a box sees only what lies in it (the checkered half, the flat half)');
  }
  // a face's cover (Video Face Blur, p_face_cover): an oval blurred, pixelated or filled, with a soft edge — inside it covered, outside its
  // soft edge every pixel as it was, the soft edge between the two; the alpha kept
  {
    const check = () => img(160, 120, (x, y) => (((x >> 2) + (y >> 2)) % 2 ? [30, 60, 90] : [220, 200, 180]));
    const orig = check(), cx = 70, cy = 55, rx = 30, ry = 40, soft = Math.max(2, 0.2 * Math.min(rx, ry));
    const r = (x, y) => Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
    const zones = (out) => {
      let inside = 0, outsideChanged = 0, between = 0, betweenBad = 0;
      for (let y = 0; y < 120; y++) for (let x = 0; x < 160; x++) {
        const q = r(x, y), a = px(out, x, y), o = px(orig, x, y);
        if (q > 1 + soft / Math.min(rx, ry) + 0.02) { if (a.some((v, c) => v !== o[c])) outsideChanged++; }
        else if (q <= 1) inside++;
        else { between++; if (a[3] !== o[3]) betweenBad++; }
      }
      return { inside, outsideChanged, between, betweenBad };
    };
    // black: every pixel of the oval exactly the colour
    const black = ip.faceCover(check(), cx, cy, rx, ry, 2, 0, [16, 16, 20, 255]);
    let notBlack = 0;
    for (let y = 0; y < 120; y++) for (let x = 0; x < 160; x++) if (r(x, y) <= 1 && px(black, x, y).slice(0, 3).join() !== '16,16,20') notBlack++;
    const zb = zones(black);
    t.ok(notBlack === 0 && zb.inside > 3000, `a face covered in black: every pixel of its oval the colour (${zb.inside} pixels, ${notBlack} not)`);
    t.eq(zb.outsideChanged, 0, 'and every pixel beyond its soft edge as it was');
    // the soft edge: a pixel halfway through it halfway between the two
    const mid = (() => { for (let x = cx; x < 160; x++) { const q = r(x, cy); if (q > 1 + soft / Math.min(rx, ry) / 2) return x; } return -1; })();
    const mv = px(black, mid, cy)[0], ov = px(orig, mid, cy)[0], want = ov + (16 - ov) * (1 - (r(mid, cy) - 1) * Math.min(rx, ry) / soft);
    t.ok(Math.abs(mv - want) <= 1, `the soft edge fades from the cover to the picture (${mv} where ${want.toFixed(1)})`);
    // blur: the checkerboard's detail gone inside, the picture's average colour kept; alpha as it was
    const blur = ip.faceCover(check(), cx, cy, rx, ry, 0, 8);
    const det = (im) => ip.sharpness(im, cx - 18, cy - 25, cx + 18, cy + 25);
    t.ok(det(blur) < det(orig) / 50, `blurred: the oval's detail gone (${det(blur).toFixed(1)} against ${det(orig).toFixed(0)})`);
    const zbl = zones(blur);
    t.ok(zbl.outsideChanged === 0 && zbl.betweenBad === 0, `blurred: nothing beyond the soft edge changed, the alpha kept (${zbl.outsideChanged}, ${zbl.betweenBad})`);
    const meanOf = (im) => { let s = 0, n = 0; for (let y = cy - 20; y < cy + 20; y++) for (let x = cx - 15; x < cx + 15; x++) { s += px(im, x, y)[0]; n++; } return s / n; };
    t.ok(Math.abs(meanOf(blur) - meanOf(orig)) < 12, `blurred: its colours averaged, not darkened (${meanOf(blur).toFixed(0)} against ${meanOf(orig).toFixed(0)})`);
    // pixelated: blocks; the same seed the same picture, another seed another grid
    const pa = ip.faceCover(check(), cx, cy, rx, ry, 1, 12, [0, 0, 0, 255], 7), pb = ip.faceCover(check(), cx, cy, rx, ry, 1, 12, [0, 0, 0, 255], 7), pc = ip.faceCover(check(), cx, cy, rx, ry, 1, 12, [0, 0, 0, 255], 8);
    t.ok(det(pa) < det(orig) / 3 && zones(pa).outsideChanged === 0, `pixelated: the oval's fine detail gone (${det(pa).toFixed(0)}), nothing outside changed`);
    t.ok(maxDiff(pa, pb) === 0 && maxDiff(pa, pc) > 0, 'the same seed gives the same blocks (a face keeps its grid from frame to frame); another seed others');
    // an oval running off the picture: the part inside covered; an oval too small: nothing
    const offp = ip.faceCover(check(), 150, 10, 30, 30, 2, 0, [16, 16, 20, 255]);
    t.eq(px(offp, 159, 0).slice(0, 3), [16, 16, 20], 'an oval running off the picture: the part inside covered');
    t.eq(maxDiff(ip.faceCover(check(), 70, 55, 0.5, 20, 2, 0), orig), 0, 'an oval under a pixel wide: nothing changed');
  }
  const sharp = ip.sharpen(img(20, 1, (x) => (x < 10 ? [100, 100, 100] : [150, 150, 150])), 1.5, 1); t.ok(px(sharp, 9, 0)[0] < 100 && px(sharp, 10, 0)[0] > 150, 'sharpen adds overshoot at an edge');

  const tall = img(30, 20, (x, y) => [x * 8, y * 12, 0]);
  const rot = ip.rotate(tall, 90, 20, 30);
  t.ok(px(rot, 0, 0)[1] > 200 && px(rot, 0, 0)[0] < 15, 'rotate 90° clockwise: bottom-left moves to top-left');

  const pix = ip.pixelateRect(grad, 0, 0, 8, 8, 8); t.eq(px(pix, 0, 0), px(pix, 7, 7), 'pixelate block uniform');
  t.ok(maxDiff(ip.blurRect(grad, 40, 40, 10, 5, 4), grad) > 0, 'blur rect changes region');

  // matting: full mask → opaque, empty → transparent
  t.ok(ip.guidedAlpha(grad, new Uint8Array(16).fill(255), 4, 4).every((a) => a > 245), 'guided alpha: foreground');
  t.ok(ip.guidedAlpha(grad, new Uint8Array(16).fill(0), 4, 4).every((a) => a < 10), 'guided alpha: background');
  const comp = ip.composite(solid, new Uint8Array(50 * 30).fill(0), 0xffffff); t.eq(px(comp, 3, 3), [255, 255, 255, 255], 'composite onto white');

  // document: bright page on dark table → corners found
  const page = img(400, 300, (x, y) => { const inside = (x > 60 && x < 340 && y > 40 && y < 260); return inside ? [235, 235, 230] : [40, 45, 50]; });
  const q = ip.detectQuad(page);
  t.ok(q.confidence > 30, `page detected (confidence ${q.confidence})`);
  const want = [60, 40, 340, 40, 340, 260, 60, 260];
  t.ok(q.corners.every((v, i) => Math.abs(v - want[i]) < 6), `corners near truth ${q.corners.map((v) => v.toFixed(0))}`);
  const flat = ip.warp(page, want, 280, 220); t.ok(mean(flat) > 220, 'warp extracts the page');
  // warp of an axis-aligned quad = exact crop + scale (homography solved in C)
  const ramp = img(40, 40, (x, y) => [x * 6, y * 6, 0, 255]);
  const sub = ip.warp(ramp, [10, 10, 30, 10, 30, 30, 10, 30], 20, 20);
  t.ok(Math.abs(px(sub, 0, 0)[0] - 63) <= 4 && Math.abs(px(sub, 19, 19)[1] - 177) <= 4, `warp quad → exact sub-image (${px(sub, 0, 0)}, ${px(sub, 19, 19)})`);
  t.throws(() => ip.warp(ramp, [5, 5, 5, 5, 5, 5, 5, 5], 10, 10), 'degenerate quad rejected');
  // lossless orientation transforms (EXIF 1–8) and crop
  const o = img(3, 2, (x, y) => [x * 100, y * 100, 7, 255]); // pixel (x,y) encodes its own coordinates
  const at = (im, x, y) => { const p = px(im, x, y); return [p[0] / 100, p[1] / 100]; };
  const o6 = ip.orient(o, 6); t.eq([o6.width, o6.height], [2, 3], 'orient 6 swaps dims'); t.eq(at(o6, 1, 0), [0, 0], 'orient 6 (90° CW): top-left → top-right'); t.eq(at(o6, 0, 2), [2, 1], 'orient 6: bottom-right → bottom-left');
  const o8 = ip.orient(o, 8); t.eq(at(o8, 0, 2), [0, 0], 'orient 8 (90° CCW): top-left → bottom-left');
  const o3 = ip.orient(o, 3); t.eq(at(o3, 0, 0), [2, 1], 'orient 3 (180°)');
  t.eq(at(ip.orient(o, 2), 0, 0), [2, 0], 'orient 2 flips horizontally'); t.eq(at(ip.orient(o, 4), 0, 0), [0, 1], 'orient 4 flips vertically');
  t.eq(at(ip.orient(o, 5), 1, 2), [2, 1], 'orient 5 transposes'); t.eq(at(ip.orient(o, 7), 0, 0), [2, 1], 'orient 7 transverse');
  const four = [6, 6, 6, 6].reduce((im, k) => ip.orient(im, k), o); t.eq(Array.from(four.data), Array.from(o.data), 'four quarter turns = identity');
  t.ok(ip.orient(o, 1) === o, 'orient 1 is a no-op');
  const c = ip.crop(o, 1, 1, 5, 5); t.eq([c.width, c.height], [2, 1], 'crop clamps to image'); t.eq(at(c, 0, 0), [1, 1], 'crop origin');
  const lit = img(200, 150, (x) => [120 + x / 2, 120 + x / 2, 120 + x / 2]);
  const clean = ip.docEnhance(lit, 0); t.ok(Math.abs(px(clean, 5, 75)[0] - px(clean, 195, 75)[0]) < 25, 'doc enhance flattens uneven lighting');
  const bw = ip.docEnhance(img(100, 100, (x, y) => ((x > 40 && x < 60 && y > 40 && y < 60) ? [30, 30, 30] : [220, 220, 220])), 2);
  t.ok(px(bw, 50, 50)[0] === 0 && px(bw, 5, 5)[0] === 255, 'B/W mode: text black, paper white');

  // artistic filters run and change the image
  const photo = img(96, 72, (x, y) => [128 + 100 * Math.sin(x / 9), 128 + 100 * Math.cos(y / 7), (x * y) % 256]);
  for (const [name, f] of [['cartoon', () => ip.cartoon(photo)], ['kuwahara', () => ip.kuwahara(photo, 4)], ['sketch', () => ip.sketch(photo)], ['watercolor', () => ip.watercolor(photo)], ['halftone', () => ip.halftone(photo)], ['bilateral', () => ip.bilateral(photo)]]) {
    const out = f(); t.ok(out.width === 96 && maxDiff(out, photo) > 10, `${name} transforms the image`);
  }
  const h = ip.histogram(solid); t.eq([h[10], h[256 + 200], h[512 + 90]], [1500, 1500, 1500], 'histogram counts');
  // alpha bounding box + ink extraction (signature tool)
  const sig = img(50, 30, (x, y) => (x >= 10 && x < 20 && y >= 5 && y < 12 ? [0, 0, 0, 255] : [0, 0, 0, 0]));
  t.eq(ip.alphaBBox(sig), { x: 10, y: 5, w: 10, h: 7 }, 'alpha bounding box');
  t.eq(ip.alphaBBox(img(5, 5, () => [0, 0, 0, 0])).w, 0, 'empty → w = 0');
  // paper with a light→dark lighting gradient and dark ink strokes: only the ink becomes opaque
  const paper = img(120, 80, (x, y) => { const base = 235 - x * 0.6; const ink = (y > 35 && y < 42 && x > 20 && x < 100) || (x > 55 && x < 60 && y > 10 && y < 70); return ink ? [30, 30, 60, 255] : [base, base, base - 5, 255]; });
  const ink = ip.inkToAlpha(paper, 0x0b2a8a);
  t.ok(px(ink, 40, 38)[3] > 230 && px(ink, 57, 20)[3] > 230, 'ink strokes opaque');
  t.ok(px(ink, 5, 5)[3] < 10 && px(ink, 115, 75)[3] < 10, 'paper transparent at both ends of the lighting gradient');
  t.eq(px(ink, 40, 38).slice(0, 3), [0x0b, 0x2a, 0x8a], 'ink recoloured');
  t.eq(ip.inkToAlpha(paper, 0, true).data[(38 * 120 + 40) * 4], 30, 'keep original ink colour');
  // fill + NMS (Blur & Redact)
  const fr = ip.fillRect(img(10, 10, () => [200, 200, 200, 255]), 2, 3, 4, 2, [1, 2, 3, 255]);
  t.eq([px(fr, 2, 3), px(fr, 5, 4), px(fr, 6, 3)[0], px(fr, 2, 5)[0]], [[1, 2, 3, 255], [1, 2, 3, 255], 200, 200], 'fillRect fills exactly the rectangle');
  t.eq(ip.fillRect(img(4, 4, () => [9, 9, 9, 255]), -5, -5, 100, 100).data[0], 0, 'fillRect clamps to the image');
  const keep = ip.nms([[0, 0, 10, 10, 0.9], [1, 1, 10, 10, 0.8], [50, 50, 10, 10, 0.7], [2, 2, 4, 4, 0.95], [100, 0, 5, 5, 0.1]], 0.3, 0.6);
  t.eq(keep, [3, 2, 4], 'NMS: highest first; overlapping and contained boxes dropped; distant ones kept');
  t.eq(ip.nms([]), [], 'NMS of nothing');
  // page detection falls back to the whole image when the outline is degenerate (text scan without paper edges)
  const scanLike = img(200, 120, (x, y) => ((y % 12 < 3 && x > 20 && x < 180 && y > 10) || (x < 40 && y > 100) ? [20, 20, 20, 255] : [235, 235, 235, 255]));
  const dq = ip.detectQuad(scanLike);
  t.ok(dq.confidence === 0 || Math.abs(dq.corners[4] - dq.corners[0]) > 100, `degenerate page outline rejected (conf ${dq.confidence})`);
  // person mask from selfie-multiclass planes: accessories count only next to the person
  {
    const w = 40, hh = 10, n = w * hh, cats = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) { const x = i % w; cats[i] = 1; if (x >= 10 && x < 20) { cats[i] = 0; cats[4 * n + i] = 1; } if (x === 20 || x === 21) { cats[i] = 0.4; cats[5 * n + i] = 0.6; } if (x >= 34) { cats[i] = 0.4; cats[5 * n + i] = 0.6; } }
    const m = ip.personMask(cats, w, hh, 3);
    t.ok(m[5 * w + 15] > 250, 'clothes → person');
    t.ok(m[5 * w + 20] > 120, 'accessory touching the person is kept');
    t.ok(m[5 * w + 37] < 20, 'accessory far from the person (e.g. a flag) is dropped');
    t.ok(m[5 * w + 2] < 5, 'background stays background');
    const bgc = ip.compositeImg(img(4, 1, () => [200, 0, 0, 255]), new Uint8Array([255, 0, 128, 0]), img(4, 1, () => [0, 0, 200, 255]));
    t.eq([px(bgc, 0, 0).slice(0, 3), px(bgc, 1, 0).slice(0, 3), px(bgc, 2, 0)[0]], [[200, 0, 0], [0, 0, 200], 100], 'compositeImg blends by alpha');
  }
  // expand: grey / grey+alpha / RGB → RGBA
  const ex1 = ip.expand(new Uint8Array([10, 200]), 2, 1, 1), ex2 = ip.expand(new Uint8Array([7, 99]), 1, 1, 2), ex3 = ip.expand(new Uint8Array([1, 2, 3, 4, 5, 6]), 2, 1, 3);
  t.eq(Array.from(ex1.data), [10, 10, 10, 255, 200, 200, 200, 255], 'expand grey → RGBA');
  t.eq(Array.from(ex2.data), [7, 7, 7, 99], 'expand grey+alpha → RGBA');
  t.eq(Array.from(ex3.data), [1, 2, 3, 255, 4, 5, 6, 255], 'expand RGB → RGBA');

  // p_text_lines — the lines' direction from projection profiles (owner, 21 Nov 2026: photos "at different angles"). A
  // made-up page: 14 lines of "words" (dark blocks with gaps) on white, each word with taller strokes rising above its
  // band now and then (as b d f h k l t do) and a few dropping below it (g j p q y); turned by known angles.
  { const W = 900, H = 700, pg = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(255) };
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
    const ink = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) pg.data.fill(30, (y * W + x) * 4, (y * W + x) * 4 + 3); };
    for (let line = 0; line < 14; line++) {
      const y = 60 + line * 42; let x = 40;
      while (x < W - 60) {
        const len = 30 + Math.floor(rnd() * 70);
        for (let c = x; c < x + len - 6; c += 9) {
          ink(c, y, c + 6, y + 14); // the x-height band
          const r = rnd(); if (r < 0.3) ink(c + 1, y - 9, c + 4, y); else if (r < 0.37) ink(c + 1, y + 14, c + 4, y + 21); // rising, dropping
        }
        x += len + 12;
      }
    }
    const turnBy = (deg) => { const a = (Math.abs(deg % 90) * Math.PI) / 180, q = Math.round(deg / 90) % 2 !== 0, w0 = q ? H : W, h0 = q ? W : H;
      return ip.rotate(pg, deg, Math.round(w0 * Math.cos(a) + h0 * Math.sin(a)), Math.round(w0 * Math.sin(a) + h0 * Math.cos(a)), 0xffffffff); };
    const up = ip.textLines(pg);
    t.ok(Math.abs(up.angle) < 0.15 && up.turns === 0 && up.contrast > 2 && Math.abs(up.pitch - 42) < 1, `upright: lines at ${up.angle}°, turns ${up.turns}, pitch ${up.pitch.toFixed(1)} px (42), contrast ${up.contrast.toFixed(1)}`);
    for (const deg of [7, -12, 25, -40]) {
      const r = ip.textLines(turnBy(deg));
      t.ok(Math.abs(r.angle - deg) < 0.3 && r.turns === 0, `turned ${deg}°: lines at ${r.angle.toFixed(2)}° (positive: falling to the right), upright once levelled (turns ${r.turns})`);
    }
    for (const [o, want, angle] of [[6, 3, 90], [3, 2, 0], [8, 1, 90]]) { // a quarter to the right, upside down, a quarter to the left
      const r = ip.textLines(ip.orient(pg, o));
      t.ok(Math.abs(Math.abs(r.angle) - angle) < 0.3 && r.turns === want, `orientation ${o}: lines at ${r.angle}°, ${want} quarter turns to the right set it upright (got ${r.turns}; ink beside the band ${Math.round(r.low)} / ${Math.round(r.high)})`);
    }
    const blank = { width: 400, height: 300, data: new Uint8ClampedArray(400 * 300 * 4).fill(240) };
    t.eq(ip.textLines(blank).turns, -1, 'a blank sheet: no lines (-1)');
    t.eq(ip.textLines({ width: 20, height: 20, data: new Uint8ClampedArray(1600).fill(0) }).turns, -1, 'a picture too small: no lines (-1)');
  }

  // PDF → EPUB, a formula's picture (fpic.c, to-do #42l): held to the JavaScript it replaced — the dark pixels' 8-connected
  // components by a fill from each one not yet labelled, in scan order; the picture of the kept ones with the 2-px edge
  {
    const ref = (src, off, st, nc, w, h, keepOf, q) => {
      const lab = new Int32Array(w * h).fill(-1), dark = new Uint8Array(w * h), comps = [];
      for (let y = 0, i = 0; y < h; y++) for (let x = 0, p = off + y * st; x < w; x++, i++, p += nc) dark[i] = src[p] + src[p + 1] + src[p + 2] < 600 ? 1 : 0;
      for (let i0 = 0; i0 < w * h; i0++) {
        if (!dark[i0] || lab[i0] >= 0) continue;
        const k = comps.length, c = { x0: w, y0: h, x1: -1, y1: -1 }, stack = [i0];
        lab[i0] = k;
        while (stack.length) {
          const i = stack.pop(), x = i % w, y = (i - x) / w;
          c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const j = yy * w + xx;
            if (lab[j] < 0 && dark[j]) { lab[j] = k; stack.push(j); }
          }
        }
        comps.push(c);
      }
      if (!keepOf) return { comps };
      const keep = comps.map((_, k) => keepOf(k));
      const [qx0, qy0, qx1, qy1] = q, mine = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) if (lab[i] >= 0 && keep[lab[i]]) {
        const x = i % w, y = (i - x) / w;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && !(lab[yy * w + xx] >= 0 && !keep[lab[yy * w + xx]])) mine[yy * w + xx] = 1; }
      }
      const ow = qx1 - qx0, oh = qy1 - qy0, out = new Uint8ClampedArray(ow * oh * 4);
      for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
        const i = (y + qy0) * w + x + qx0, o = (y * ow + x) * 4, p = off + (y + qy0) * st + (x + qx0) * nc, k = mine[i];
        out[o] = k ? src[p] : 255; out[o + 1] = k ? src[p + 1] : 255; out[o + 2] = k ? src[p + 2] : 255; out[o + 3] = 255;
      }
      return { comps, keep, out };
    };
    // a deterministic generator: ink blobs (letters), lines across (other lines' ink), grey noise near the threshold
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
    const make = (W, H, nc, pad) => {
      const st = W * nc + pad, src = new Uint8Array(st * H + 7).fill(255), off = 3;
      const put = (x, y, v) => { const p = off + y * st + x * nc; src[p] = v; src[p + 1] = Math.min(255, v + 5); src[p + 2] = Math.max(0, v - 5); if (nc > 3) src[p + 3] = 200; };
      for (let b = 0; b < 30; b++) { const cx = rnd() * W | 0, cy = rnd() * H | 0, r = 1 + rnd() * 6; for (let y = Math.max(0, cy - r | 0); y < Math.min(H, cy + r + 1 | 0); y++) for (let x = Math.max(0, cx - r | 0); x < Math.min(W, cx + r + 1 | 0); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(x, y, rnd() * 120 | 0); }
      for (let x = 0; x < W; x++) put(x, 2, 30);                                  // a line along the top (touches the sides)
      for (let i = 0; i < W * H / 20; i++) put(rnd() * W | 0, rnd() * H | 0, 190 + (rnd() * 30 | 0)); // r+g+b round 600
      return { src, off: off - 0, st, W, H, nc };
    };
    let bad = 0, cases = 0, comps = 0;
    for (const [W, H, nc, pad] of [[1, 1, 3, 0], [7, 3, 3, 0], [64, 40, 3, 0], [120, 50, 4, 0], [97, 61, 3, 5], [300, 90, 3, 0], [33, 200, 4, 3]]) {
      for (let rep = 0; rep < 3; rep++) {
        const g = make(W, H, nc, pad);
        const r = ref(g.src, g.off, g.st, g.nc, g.W, g.H);
        const f = ip.fpic(g.src, g.off, g.st, g.nc, g.W, g.H);
        try {
          const same = f.n === r.comps.length && r.comps.every((c, k) => f.boxes[4 * k] === c.x0 && f.boxes[4 * k + 1] === c.y0 && f.boxes[4 * k + 2] === c.x1 && f.boxes[4 * k + 3] === c.y1);
          cases++; comps += r.comps.length; if (!same) { bad++; continue; }
          const keepOf = (k) => (k * 7 + rep) % 3 !== 0;
          // the box: the kept components' box, one pixel more each way (as the converter makes it), or a part of the picture
          let qx0 = W, qy0 = H, qx1 = 0, qy1 = 0;
          r.comps.forEach((c, k) => { if (keepOf(k)) { qx0 = Math.min(qx0, c.x0); qy0 = Math.min(qy0, c.y0); qx1 = Math.max(qx1, c.x1 + 1); qy1 = Math.max(qy1, c.y1 + 1); } });
          if (!(qx1 > qx0)) { qx0 = 0; qy0 = 0; qx1 = W; qy1 = H; }
          const q = [Math.max(0, qx0 - 1), Math.max(0, qy0 - 1), Math.min(W, qx1 + 1), Math.min(H, qy1 + 1)];
          const rr = ref(g.src, g.off, g.st, g.nc, g.W, g.H, keepOf, q);
          const o = f.out(Uint8Array.from(rr.keep, (k) => (k ? 1 : 0)), ...q);
          if (o.width !== q[2] - q[0] || o.height !== q[3] - q[1] || o.data.length !== rr.out.length || o.data.some((v, i) => v !== rr.out[i])) bad++;
        } finally { f.done(); }
      }
    }
    t.ok(bad === 0, `formula pictures: ${cases} drawings with ${comps} pieces of ink — the components, their boxes in scan order and the picture of the kept ones as the JavaScript made them (${bad} differ)`);
    // all dark, all light
    const D = new Uint8Array(5 * 4 * 3).fill(0), L = new Uint8Array(5 * 4 * 3).fill(255);
    const fd = ip.fpic(D, 0, 15, 3, 5, 4); t.eq([fd.n, ...fd.boxes], [1, 0, 0, 4, 3], 'all dark: one piece, the whole drawing'); fd.done();
    const fl = ip.fpic(L, 0, 15, 3, 5, 4); t.eq(fl.n, 0, 'all light: no piece'); t.eq(Array.from(fl.out(new Uint8Array(0), 0, 0, 5, 4).data.slice(0, 8)), [255, 255, 255, 255, 255, 255, 255, 255], 'and its picture is white'); fl.done();
  }
};
