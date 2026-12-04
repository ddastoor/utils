// Social Media Sizer (potentials #92): src/lib/socialsizes.ts in Node — the sizes, a carousel's slides and a grid's tiles, where each crop
// goes (on the faces, the busiest part, the middle), a crop moved and zoomed, tiles that join, the posting order, the file names.
export default async (t, { load }) => {
  const S = await load('/src/lib/socialsizes.ts');
  const byId = (id) => S.SIZES.find((s) => s.id === id);
  const L = (o = {}) => ({ slides: 3, slide: '4x5', rows: 3, ...o });
  const inside = (b, w, h, eps = 1e-6) => b.x >= -eps && b.y >= -eps && b.x + b.w <= w + eps && b.y + b.h <= h + eps;
  const holds = (b, f, eps = 1e-6) => f.x >= b.x - eps && f.y >= b.y - eps && f.x + f.w <= b.x + b.w + eps && f.y + f.h <= b.y + b.h + eps;
  const ratio = (b) => b.w / b.h;

  // ================================================================== the sizes
  const ids = S.SIZES.map((s) => s.id);
  t.eq(new Set(ids).size, ids.length, `every size has its own id (${ids.length})`);
  t.eq(new Set(S.SIZES.map((s) => s.slug)).size, ids.length, 'every size has its own name in the files');
  t.ok(S.SIZES.every((s) => S.PLATFORMS.some((p) => p.id === s.platform)), 'every size belongs to a platform');
  t.ok(S.PLATFORMS.every((p) => S.SIZES.some((s) => s.platform === p.id)), 'every platform has a size');
  t.ok(S.SIZES.every((s) => Number.isInteger(s.w) && Number.isInteger(s.h) && s.w >= 300 && s.h >= 300 || s.kind === 'banner'), 'whole pixels; only banners are less than 300 px tall');
  t.ok(S.SIZES.every((s) => /^[a-z0-9-]+$/.test(s.slug) && s.note.length > 3 && s.name.length > 2), 'names in the files are lower case and plain; every size says what it is');
  t.ok(S.SIZES.filter((s) => s.kind === 'round').every((s) => s.w === s.h), 'profile photos are square');
  t.eq([byId('wa-dp').w, byId('ig-portrait').h, byId('ig-story').h, byId('yt-thumb').w, byId('li-banner').w, byId('li-banner').h, byId('x-header').h, byId('fb-cover').w],
    [640, 1350, 1920, 1280, 1584, 396, 500, 851], 'the sizes the platforms ask for (WhatsApp 640, Instagram 1080 × 1350 and × 1920, YouTube 1280, LinkedIn 1584 × 396, X 500, Facebook 851)');
  t.eq(byId('yt-thumb').maxBytes, 2_000_000, "YouTube's thumbnail under 2 MB");
  t.ok(S.SIZES.filter((s) => s.avatar).every((s) => s.kind === 'banner' && s.avatar.r > 0 && s.avatar.cx < 0.3), 'where a profile photo covers a banner: at its left, banners only');

  // ================================================================== slides and tiles
  const car = byId('ig-carousel'), grid = byId('ig-grid'), sq = byId('ig-square');
  t.eq(S.partsOf(car, L()), { w: 1080, h: 1350, cols: 3, rows: 1 }, 'a carousel: its slides side by side (4 : 5)');
  t.eq(S.partsOf(car, L({ slides: 7, slide: '1x1' })), { w: 1080, h: 1080, cols: 7, rows: 1 }, '… seven square slides');
  t.eq([S.partsOf(car, L({ slides: 1 })).cols, S.partsOf(car, L({ slides: 40 })).cols, S.partsOf(car, L({ slides: NaN })).cols, S.partsOf(car, L({ slide: 'x' })).h], [2, 10, 2, 1350],
    '… 2 – 10 slides (Instagram takes 20 pictures but a picture across more is a strip); an unknown shape is 4 : 5');
  t.eq(S.partsOf(grid, L()), { w: 1080, h: 1440, cols: 3, rows: 3 }, 'a profile grid: 3 × 3 tiles of 3 : 4');
  t.eq([S.partsOf(grid, L({ rows: 1 })).rows, S.partsOf(grid, L({ rows: 9 })).rows, S.partsOf(grid, L({ rows: 0 })).rows], [1, 3, 1], '… 1 – 3 rows of 3');
  t.eq(S.partsOf(sq, L({ slides: 7, rows: 1 })), { w: 1080, h: 1080, cols: 1, rows: 1 }, 'any other size: one picture');
  t.eq([S.outSize(car, L()), S.outSize(grid, L({ rows: 2 })), S.outSize(byId('li-banner'), L())], [{ w: 3240, h: 1350 }, { w: 3240, h: 2880 }, { w: 1584, h: 396 }], 'the whole picture of a size');
  t.eq([S.suggestSlides(3000, 2000, '4x5'), S.suggestSlides(4000, 1000, '4x5'), S.suggestSlides(9000, 1000, '1x1'), S.suggestSlides(1000, 2000, '4x5'), S.suggestSlides(3000, 1000, '3x4')], [2, 5, 9, 2, 4],
    'slides suggested for a photo: as many of the slide\'s shape as fit across it (2 – 10)');

  // ================================================================== tiles that join
  const tilesOk = (box, cols, rows) => {
    const ts = S.tiles(box, cols, rows);
    let ok = ts.length === cols * rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = ts[j * cols + i];
      ok &&= [a.x, a.y, a.w, a.h].every(Number.isInteger) && a.w >= 1 && a.h >= 1;
      if (i < cols - 1) ok &&= ts[j * cols + i + 1].x === a.x + a.w && ts[j * cols + i + 1].y === a.y; // its neighbour begins where it ends
      if (j < rows - 1) ok &&= ts[(j + 1) * cols + i].y === a.y + a.h && ts[(j + 1) * cols + i].x === a.x;
    }
    const first = ts[0], last = ts[ts.length - 1];
    ok &&= first.x === Math.round(box.x) && first.y === Math.round(box.y) && last.x + last.w === Math.round(box.x + box.w) && last.y + last.h === Math.round(box.y + box.h);
    const widths = ts.slice(0, cols).map((a) => a.w), heights = ts.filter((_, k) => k % cols === 0).map((a) => a.h);
    ok &&= Math.max(...widths) - Math.min(...widths) <= 1 && Math.max(...heights) - Math.min(...heights) <= 1; // as even as whole pixels allow
    return ok;
  };
  let bad = 0, rnd = 7;
  const next = () => ((rnd = (rnd * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < 400; k++) {
    const box = { x: next() * 3000, y: next() * 2000, w: 50 + next() * 4000, h: 50 + next() * 3000 };
    if (!tilesOk(box, 1 + Math.floor(next() * 10), 1 + Math.floor(next() * 3))) bad++;
  }
  t.eq(bad, 0, 'tiles of 400 random crops: whole pixels, each beginning where its neighbour ends, the crop covered exactly, as even as whole pixels allow');
  t.eq(S.tiles({ x: 10, y: 20, w: 300, h: 400 }, 3, 1).map((b) => [b.x, b.w]), [[10, 100], [110, 100], [210, 100]], '… a crop of 300 in three slides of 100');
  t.eq(S.tiles({ x: 0.4, y: 0, w: 100, h: 9 }, 3, 1).map((b) => [b.x, b.w]), [[0, 34], [34, 33], [67, 33]], '… 100 px across three: 34, 33, 33');

  // ================================================================== the posting order of a grid
  t.eq(Array.from({ length: 9 }, (_, i) => S.postNumber(i, 9)), [9, 8, 7, 6, 5, 4, 3, 2, 1],
    'a grid\'s tiles posted from the bottom right (1) to the top left (9): the newest post shows at the top left');
  t.eq(Array.from({ length: 3 }, (_, i) => S.postNumber(i, 3)), [3, 2, 1], '… one row of 3');

  // ================================================================== the crops
  const W = 3000, H = 2000, faces = [{ x: 2180, y: 420, w: 170, h: 170 }, { x: 1540, y: 1230, w: 110, h: 110 }];
  let wrong = [];
  for (const s of S.SIZES) {
    const { box, how } = S.cropFor(s, L(), W, H, faces);
    const t0 = s.kind === 'round' ? { w: 1, h: 1 } : S.outSize(s, L());
    if (!inside(box, W, H)) wrong.push(`${s.id} outside`);
    if (Math.abs(ratio(box) - t0.w / t0.h) > 1e-9 * (t0.w / t0.h)) wrong.push(`${s.id} shape ${ratio(box)}`);
    if (how !== 'faces') wrong.push(`${s.id} ${how}`);
    const fb = faces.map((f) => ({ x: f.x, y: f.y - 0.35 * f.h, w: f.w, h: f.h * 1.5 })); // a face with its hair and chin
    const fit = { x: Math.min(...fb.map((f) => f.x)), y: Math.min(...fb.map((f) => f.y)) };
    fit.w = Math.max(...fb.map((f) => f.x + f.w)) - fit.x; fit.h = Math.max(...fb.map((f) => f.y + f.h)) - fit.y;
    if (box.w >= fit.w && box.h >= fit.h && !fb.every((f) => holds(box, f))) wrong.push(`${s.id} misses a face`);
  }
  t.eq(wrong, [], 'every size\'s crop: inside the photo, of its shape, on the faces — holding both (with their hair and chins) where it is large enough');
  const story = S.cropFor(byId('ig-story'), L(), W, H, faces).box;
  t.ok(story.h === H && Math.abs(story.w - H * 1080 / 1920) < 1e-9, `a story from a landscape photo: the whole height (${story.w.toFixed(0)} × ${story.h})`);
  const midFaces = (Math.min(...faces.map((f) => f.x)) + Math.max(...faces.map((f) => f.x + f.w))) / 2;
  t.ok(Math.abs(story.x + story.w / 2 - midFaces) < 0.1 * 170, `… centred across between the faces (${(story.x + story.w / 2).toFixed(0)}; the faces' middle ${midFaces.toFixed(0)})`);
  const banner = S.cropFor(byId('li-banner'), L(), W, H, faces).box;
  t.ok(banner.w === W && Math.abs(banner.h - 750) < 1e-9 && banner.y > 300 && banner.y < 800, `a banner: the whole width, on the faces' middle a little low (${banner.y.toFixed(0)} – ${(banner.y + banner.h).toFixed(0)})`);

  const solo = S.onFaces(1200, 2400, 1080, 1920, [{ x: 500, y: 1100, w: 200, h: 200 }]), soloAt = (1100 - 90 + 1100 + 230) / 2;
  t.ok(Math.abs((soloAt - solo.y) / solo.h - 0.42) < 0.005, `a portrait's framing: the face (with its hair) 42 % down a story, a little above the middle (${(((soloAt - solo.y) / solo.h) * 100).toFixed(1)} %)`);
  const two = S.onFaces(3000, 2000, 1500, 500, [{ x: 2180, y: 420, w: 170, h: 170 }, { x: 1540, y: 1230, w: 110, h: 110 }]);
  t.ok(two.y <= 420 - 0.3 * 170 && two.y + two.h >= 1230 + 1.15 * 110, `a header of 3 : 1 just tall enough for two faces one above the other: no hair or chin cut by the portrait's framing (${two.y.toFixed(0)} – ${(two.y + two.h).toFixed(0)})`);

  // a profile photo: head and shoulders
  const one = [{ x: 1000, y: 500, w: 200, h: 220 }];
  const rf = S.roundFrame(W, H, one);
  t.ok(Math.abs(rf.w - S.ROUND_FACES * 220) < 1e-9 && rf.w === rf.h, `a profile photo of one face: a square of ${S.ROUND_FACES} face boxes (${rf.w})`);
  t.ok(holds(rf, { x: 1000 - 60, y: 500 - 120, w: 320, h: 220 + 240 }), '… the face with its hair, chin and some shoulder in it');
  const faceMid = 500 + 110, frac = (faceMid - rf.y) / rf.h;
  t.ok(frac > 0.35 && frac < 0.5, `… the face a little above the middle (at ${(frac * 100).toFixed(0)} % down)`);
  const rg = S.roundFrame(W, H, faces);
  t.ok(faces.every((f) => holds(rg, f)) && rg.w <= H, `… of a group: every face in it (${rg.w.toFixed(0)} px)`);
  t.eq(S.roundFrame(W, H, []), { x: 500, y: 0, w: 2000, h: 2000 }, '… of no face: the largest square in the middle');
  const edge = S.roundFrame(800, 600, [{ x: 0, y: 0, w: 300, h: 300 }]);
  t.ok(edge.x === 0 && edge.y === 0 && edge.w === 600, `… a face at the corner of a small photo: the square kept inside it (${edge.w})`);

  // no face: the busiest part, else the middle
  const sqr = byId('ig-square');
  const busy = S.cropFor(sqr, L(), 2400, 1600, [], { x: 800, y: 0 });
  t.eq([busy.how, busy.box.x, busy.box.w], ['busy', 800, 1600], 'no face: the crop on the busiest window found for its shape');
  const mid = S.cropFor(sqr, L(), 2400, 1600, [], null);
  t.eq([mid.how, mid.box.x, mid.box.y, mid.box.w], ['middle', 400, 0, 1600], '… none found (a flat picture): the largest crop in the middle');
  t.eq(S.cropFor(byId('wa-dp'), L(), 2400, 1600, [], { x: 0, y: 0 }).how, 'middle', '… a profile photo without a face: the middle');

  // a crop moved and zoomed by hand
  const z = S.cropAt(sqr, L(), W, H, 0.5, 2900, 100);
  t.ok(Math.abs(z.w - 1000) < 1e-9 && z.x + z.w === W && z.y === 0, `zoom 2 × at a corner: half the largest square, kept inside (${z.x}, ${z.y}, ${z.w})`);
  t.ok(Math.abs(S.zoomOf(sqr, L(), W, H, z) - 0.5) < 1e-12, '… its zoom read back');
  t.eq([S.cropAt(sqr, L(), W, H, 0.01, 1500, 1000).w, S.cropAt(byId('wa-dp'), L(), W, H, 0.01, 1500, 1000).w, S.cropAt(sqr, L(), W, H, 9, 0, 0).w], [400, 200, 2000],
    '… zoom held at 5 × (a profile photo\'s at 10 ×) and at the whole photo');
  const cz = S.cropAt(car, L({ slides: 5 }), W, H, 1, W / 2, H / 2);
  t.ok(Math.abs(ratio(cz) - 5 * 1080 / 1350) < 1e-9, `a carousel's crop has its slides' shape together (${ratio(cz).toFixed(3)})`);

  t.eq([S.enlargement({ w: 2000 }, 1080), S.enlargement({ w: 540 }, 1080), S.enlargement({ w: 0 }, 1080)], [1, 2, 1080], 'how much a crop is enlarged');

  // ================================================================== file names
  t.eq(S.fileName('IMG_2041.HEIC', byId('wa-dp'), 640, 640), 'IMG_2041-whatsapp-dp-640x640.jpg', 'a file named after the photo, the size and its pixels');
  t.eq(S.fileName('my photo.jpg', car, 1080, 1350, 2, 3), 'my-photo-instagram-carousel-2-of-3-1080x1350.jpg', '… a slide by its place');
  t.eq(S.fileName('a.png', grid, 1080, 1440, 1, 9), 'a-instagram-grid-post-1-of-9-1080x1440.jpg', '… a grid\'s tile by the order it is posted in');
  t.eq([S.fileName('', sq, 1, 1), S.fileName('...', sq, 1, 1), S.fileName('a/b:c*?.jpg', sq, 1, 1), S.fileName('.hidden.jpg', sq, 1, 1), S.fileName('x'.repeat(200) + '.jpg', sq, 1, 1).length],
    ['photo-instagram-square-1x1.jpg', 'photo-instagram-square-1x1.jpg', 'a-b-c-instagram-square-1x1.jpg', 'hidden-instagram-square-1x1.jpg', 60 + '-instagram-square-1x1.jpg'.length], '… characters a system refuses taken out, no dot at the start (a hidden file); a long name cut');
};
