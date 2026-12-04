// Video Face Blur (potentials #17): the faces found in a video's frames linked into tracks, and where each cover goes (src/lib/facetrack.ts)
// — known answers: how much two boxes overlap; faces joined to the tracks they continue (by their overlap, or by where a face was going),
// two faces side by side kept apart, a face found again after a short gap the same face, after a long one a new one; a box between
// sightings, carried on before the first and after the last, longer where a face comes or goes at the frame's edge, none across a gap too
// long to bridge; the cover round a box holds it whole. And the paths of the test videos (tests/fixtures/faceblur/truth.json) followed
// through faces found 15 times a second as the face finder finds them (its box measured against the truth on walk.mp4: brow to chin,
// 0.78 × 0.70 of the truth's box), a tenth of them missed, none once less than 65 % of a face is in the frame: the cover holds each face's
// oval in every frame of the video.
import { readFileSync } from 'node:fs';

export default async (t, { load }) => {
  const F = await load('/src/lib/facetrack.ts');
  const box = (x, y, w, h) => ({ x, y, w, h });
  const det = (x, y, w, h, score = 0.95) => ({ x, y, w, h, score });
  const close = (a, b, e = 1e-9) => ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= e);

  // ---------------------------------------------------------------- how much two boxes overlap
  t.near(F.iou(box(0, 0, 1, 1), box(0, 0, 1, 1)), 1, 1e-12, 'iou: the same box — 1');
  t.near(F.iou(box(0, 0, 2, 2), box(1, 1, 2, 2)), 1 / 7, 1e-12, 'iou: a quarter of each — 1 / 7');
  t.near(F.iou(box(0, 0, 4, 4), box(1, 1, 2, 2)), 0.25, 1e-12, 'iou: one inside the other — the smaller over the larger');
  t.eq(F.iou(box(0, 0, 1, 1), box(2, 2, 1, 1)), 0, 'iou: apart — 0');
  t.eq(F.iou(box(0, 0, 1, 1), box(1, 0, 1, 1)), 0, 'iou: touching — 0');
  t.eq(F.iou(box(0, 0, 0, 0), box(0, 0, 0, 0)), 0, 'iou: two empty boxes — 0, not NaN');

  // ---------------------------------------------------------------- tracks
  {
    // two faces side by side walking the same way, found in either order: each keeps its track
    const tr = new F.Tracker({ aspect: 16 / 9, maxGap: 1 });
    let mixed = 0;
    for (let i = 0; i < 45; i++) {
      const a = det(0.1 + 0.006 * i, 0.3, 0.08, 0.15), b = det(0.3 + 0.006 * i, 0.32, 0.08, 0.15);
      const ids = tr.add(i / 15, i % 2 ? [b, a] : [a, b]);
      if ((i % 2 ? ids[1] : ids[0]) !== 1 || (i % 2 ? ids[0] : ids[1]) !== 2) mixed++;
    }
    t.eq(tr.tracks.length, 2, 'two faces side by side: two tracks');
    t.eq(mixed, 0, 'and each face stays with its own, in whichever order they are found');
    t.ok(tr.tracks.every((k) => k.keys.length === 45), 'every sighting kept');
    t.ok(tr.tracks[0].keys.every((k) => k.box.x < 0.4) && tr.tracks[1].keys.every((k) => k.box.x >= 0.3), 'the left face\'s sightings on the left, the right one\'s on the right');
  }
  {
    // a face that moves half its size between two looks (its boxes overlap by a third): followed; then, once its move is known, one that
    // moves its whole size a look (no overlap at all): followed by where it was going
    const tr = new F.Tracker({ aspect: 1, maxGap: 1 });
    for (let i = 0; i < 12; i++) tr.add(i / 15, [det(0.05 + 0.025 * i, 0.4, 0.05, 0.05)]);
    t.eq(tr.tracks.length, 1, `a fast face (half its size a look) is one track (${tr.tracks.length})`);
    t.ok(close(tr.predict(tr.tracks[0], 12 / 15), box(0.05 + 0.025 * 12, 0.4, 0.05, 0.05), 1e-9), 'and its next place is predicted along its move');
    t.ok(close(tr.predict(tr.tracks[0], 3), box(0.05 + 0.025 * 11 + 0.025 * 7.5, 0.4, 0.05, 0.05), 1e-9), 'at most half a second of the move carried on');
    const fast = new F.Tracker({ aspect: 1, maxGap: 1 });
    let ids = [];
    for (let i = 0; i < 15; i++) ids.push(...fast.add(i / 15, [det(i < 5 ? 0.05 + 0.025 * i : 0.15 + 0.05 * (i - 4), 0.4, 0.05, 0.05)]));
    t.eq(new Set(ids).size, 1, `a face speeding up to its whole size a look (no overlap between looks) stays one track (${[...new Set(ids)]})`);
  }
  {
    // a face gone for a while: found again after 0.6 s — the same face; after 1.4 s — a new one
    const tr = new F.Tracker({ aspect: 16 / 9, maxGap: 1 });
    for (let i = 0; i < 15; i++) tr.add(i / 15, [det(0.4, 0.3, 0.1, 0.18)]);
    const back = tr.add(14 / 15 + 0.6, [det(0.41, 0.3, 0.1, 0.18)]);
    t.eq(back, [1], 'gone 0.6 s, found again in its place: the same face');
    const late = tr.add(14 / 15 + 0.6 + 1.4, [det(0.41, 0.3, 0.1, 0.18)]);
    t.eq(late, [2], 'gone 1.4 s (more than a second): a new face');
    const two = tr.add(14 / 15 + 2.1, [det(0.41, 0.3, 0.1, 0.18), det(0.8, 0.6, 0.06, 0.1)]);
    t.eq(two, [2, 3], 'a face that comes in beside one being followed: a new track; the first keeps its own');
    t.eq(tr.add(14 / 15 + 2.2, []), [], 'no face found: nothing added');
    t.eq(tr.tracks.map((k) => k.keys.length), [16, 2, 1], 'each track holds its own sightings');
  }
  {
    // a face and another of a very different size at the same place are not the same face
    const tr = new F.Tracker({ aspect: 1, maxGap: 1 });
    tr.add(0, [det(0.4, 0.4, 0.04, 0.04)]);
    t.eq(tr.add(0.07, [det(0.3, 0.3, 0.3, 0.3)]), [2], 'a box eight times as large round a small face is no continuation of it');
  }

  // ---------------------------------------------------------------- where a face is at any moment
  {
    const A = box(0.4, 0.4, 0.1, 0.1), B = box(0.5, 0.4, 0.12, 0.12);
    const tr = { id: 1, keys: [{ t: 1, box: A, score: 0.9 }, { t: 2, box: B, score: 0.9 }] };
    t.ok(close(F.boxAt(tr, 1), A) && close(F.boxAt(tr, 2), B), 'at a sighting: its box');
    t.ok(close(F.boxAt(tr, 1.5), box(0.45, 0.4, 0.11, 0.11), 1e-12), 'between two sightings: halfway');
    // before the first: carried back along its move (the middle 0.11 → right a second, the size 0.02 a second), grown by half a second's
    // worth of 0.2 s (× 1.1)
    const pre = F.boxAt(tr, 0.8), preW = (0.1 - 0.02 * 0.2) * 1.1;
    t.ok(close(pre, box(0.45 - 0.11 * 0.2 - preW / 2, 0.45 - 0.01 * 0.2 - preW / 2, preW, preW), 1e-12), `0.2 s before the first: carried back and grown (${JSON.stringify(pre)})`);
    t.eq(F.boxAt(tr, 0.6), null, '0.4 s before (more than 0.3 s): not there yet');
    const post = F.boxAt(tr, 2.25), postW = (0.12 + 0.02 * 0.25) * 1.125;
    t.ok(close(post, box(0.56 + 0.11 * 0.25 - postW / 2, 0.46 + 0.01 * 0.25 - postW / 2, postW, postW), 1e-12), `0.25 s after the last: carried on and grown (${JSON.stringify(post)})`);
    t.eq(F.boxAt(tr, 2.4), null, '0.4 s after: gone');
    t.eq(F.spanOf(tr), [0.7, 2.3], 'covered from 0.3 s before its first sighting to 0.3 s after its last');
    // at the frame's edge: a face that goes out through it is carried on longer, along its move — it is still partly in the frame
    const out = { id: 2, keys: [{ t: 3, box: box(0.85, 0.4, 0.1, 0.1), score: 0.9 }, { t: 3.1, box: box(0.9, 0.4, 0.08, 0.1), score: 0.7 }] };
    const late = F.boxAt(out, 3.6);
    t.ok(late && Math.abs(late.x + late.w / 2 - (0.94 + 0.2)) < 1e-9, `going out at the right: carried on 0.5 s along its move (${JSON.stringify(late)})`);
    t.eq(F.boxAt(out, 3.75), null, 'but not past 0.6 s');
    t.near(F.spanOf(out)[1], 3.7, 1e-12, 'its cover lasts 0.6 s after its last sighting');
    const inn = { id: 3, keys: [{ t: 0.5, box: box(0.0, 0.02, 0.1, 0.1), score: 0.9 }, { t: 0.6, box: box(0.03, 0.05, 0.1, 0.1), score: 0.9 }] };
    t.ok(F.boxAt(inn, 0.05) !== null && F.boxAt(inn, 0) !== null, 'coming in at the top left: covered 0.5 s before it was found');
    t.eq(F.spanOf(inn)[0], 0, 'its span starts at the video\'s start (never below 0)');
    t.near(F.spanOf(inn)[1], 0.9, 1e-12, 'and ends 0.3 s after its last sighting (it went nowhere near an edge)');
    // the size carried on never shrinks below half or grows above twice what it was (before the growth of a carried box)
    const grow = { id: 4, keys: [{ t: 0, box: box(0.4, 0.4, 0.02, 0.02), score: 0.9 }, { t: 0.1, box: box(0.38, 0.38, 0.06, 0.06), score: 0.9 }] };
    const g = F.boxAt(grow, 0.35);
    t.ok(g && Math.abs(g.w - 0.12 * 1.125) < 1e-12 && Math.abs(g.h - 0.12 * 1.125) < 1e-12, `a face growing fast: carried on at most twice its size (${g && g.w})`);
    // the move measured over a quarter of a second: one box a little off at the end does not throw it
    const wob = { id: 8, keys: [0, 1, 2, 3, 4, 5].map((i) => ({ t: i / 15, box: box(0.1 + 0.02 * i + (i === 5 ? 0.01 : 0), 0.3, 0.1, 0.1), score: 0.9 })) };
    const wc = F.boxAt(wob, 5 / 15 + 0.3);
    const fromTwo = 0.1 + 0.11 + 0.05 + 0.03 * 4.5, fromQuarter = 0.1 + 0.11 + 0.05 + (0.11 - 0.02) / 4 * 4.5;
    t.ok(wc && Math.abs(wc.x + wc.w / 2 - fromQuarter) < 1e-9, `a jitter of the last box carried over a quarter second, not magnified (${(wc.x + wc.w / 2).toFixed(4)}: ${fromQuarter.toFixed(4)}; from the last two ${fromTwo.toFixed(4)})`);
    // a gap too long to bridge: nothing in its middle, a moment after the one side and before the other
    const gap = { id: 5, keys: [{ t: 1, box: A, score: 0.9 }, { t: 1.1, box: A, score: 0.9 }, { t: 3, box: B, score: 0.9 }, { t: 3.1, box: B, score: 0.9 }] };
    t.eq(F.boxAt(gap, 2), null, 'a gap of 1.9 s: nothing in its middle');
    const grownBy = (b, f) => box(b.x - b.w * (f - 1) / 2, b.y - b.h * (f - 1) / 2, b.w * f, b.h * f);
    t.ok(close(F.boxAt(gap, 1.3), grownBy(A, 1.1), 1e-12), 'a moment after the last sighting before the gap: where it was (it stood still), grown');
    t.ok(close(F.boxAt(gap, 2.8), grownBy(B, 1.1), 1e-12), 'a moment before the first after it: where it will be, grown');
    t.eq(F.boxAt({ id: 6, keys: [] }, 1), null, 'a track without sightings: nowhere');
    const once = { id: 7, keys: [{ t: 2, box: A, score: 0.9 }] };
    t.ok(close(F.boxAt(once, 2), A) && close(F.boxAt(once, 1.8), grownBy(A, 1.1), 1e-12) && close(F.boxAt(once, 2.2), grownBy(A, 1.1), 1e-12) && F.boxAt(once, 2.5) === null, 'a face seen once: where it was, for a moment either side (grown)');
  }

  // ---------------------------------------------------------------- the cover
  {
    let outside = 0;
    for (const [w, h] of [[0.1, 0.1], [0.05, 0.2], [0.3, 0.1], [0.2, 0.25]]) {
      const b = box(0.3, 0.2, w, h), c = F.coverOf(b, 1920, 1080);
      for (const [x, y] of [[b.x, b.y], [b.x + w, b.y], [b.x, b.y + h], [b.x + w, b.y + h]]) {
        if (((x * 1920 - c.cx) / c.rx) ** 2 + ((y * 1080 - c.cy) / c.ry) ** 2 > 1) outside++;
      }
      if (!(c.cy < (b.y + h / 2) * 1080)) outside++;
    }
    t.eq(outside, 0, 'the cover holds the whole box (its four corners), raised a little for the hair above the brow');
    t.eq(F.coverOf(box(0.25, 0.5, 0.5, 0.25), 200, 100), { cx: 100, cy: 62.5 - 2.5, rx: 75, ry: 21.25 }, 'the cover in pixels');
  }

  // ---------------------------------------------------------------- the test videos' paths
  {
    const truth = JSON.parse(readFileSync(new URL('../fixtures/faceblur/truth.json', import.meta.url), 'utf8'));
    let seed = 99;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
    for (const name of ['walk.mp4', 'portrait.mp4']) {
      const T = truth[name], W = T.width, H = T.height, n = T.frames;
      const tracker = new F.Tracker({ aspect: W / H, maxGap: 1 }), whose = new Map();
      // the face finder, 15 times a second: the box it gives round each face (brow to chin), a little off, a tenth missed, none once less
      // than 65 % of the face is in the frame
      for (let k = 0; k * T.fps / 15 < n; k++) {
        const time = k / 15, i = Math.min(n - 1, Math.round(time * T.fps));
        const found = [], from = [];
        for (const [who, [x, y, w, h]] of Object.entries(T.boxes[i])) {
          const shown = (Math.min(W, x + w) - Math.max(0, x)) * (Math.min(H, y + h) - Math.max(0, y)) / (w * h);
          if (shown < 0.65 || rnd() < 0.1) continue;
          const j = () => (rnd() - 0.5) * 0.04;
          const bx = x + (0.11 + j()) * w, by = y + (0.26 + j()) * h, bw = (0.78 + j()) * w, bh = (0.70 + j()) * h;
          // as the face finder gives it: clipped to the frame
          const x0 = Math.max(0, bx), y0 = Math.max(0, by), x1 = Math.min(W, bx + bw), y1 = Math.min(H, by + bh);
          found.push(det(x0 / W, y0 / H, (x1 - x0) / W, (y1 - y0) / H, 0.94)); from.push(who);
        }
        tracker.add(time, found).forEach((id, j) => { const m = whose.get(id) || {}; m[from[j]] = (m[from[j]] || 0) + 1; whose.set(id, m); });
      }
      const faces = Object.keys(T.boxes.reduce((s, b) => Object.assign(s, b), {}));
      const trackOf = {};
      for (const [id, m] of whose) { const [who] = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; (trackOf[who] ||= []).push(id); }
      t.eq(faces.map((f) => (trackOf[f] || []).length), faces.map(() => 1), `${name}: each face one track (${JSON.stringify(trackOf)})`);
      // every frame: the oval of each face, as far as it is in the frame, inside its cover
      let missed = 0, looked = 0;
      const where = [];
      for (let i = 0; i < n; i++) {
        for (const [who, [x, y, w, h]] of Object.entries(T.boxes[i])) {
          const tr = tracker.tracks.find((k) => k.id === trackOf[who][0]), b = F.boxAt(tr, i / T.fps), c = b && F.coverOf(b, W, H);
          for (let a = 0; a < 24; a++) for (const r of [0.33, 0.66, 1]) {
            const px = x + w / 2 + Math.cos((a * Math.PI) / 12) * r * w / 2, py = y + h / 2 + Math.sin((a * Math.PI) / 12) * r * h / 2;
            if (px < 0 || py < 0 || px >= W || py >= H) continue;
            looked++;
            if (!c || ((px - c.cx) / c.rx) ** 2 + ((py - c.cy) / c.ry) ** 2 > 1) { missed++; if (where.length < 6) where.push(`${who}@${i}`); }
          }
        }
      }
      t.eq(missed, 0, `${name}: every point of every face's oval in the frame, in every frame, under its cover (${looked} points; missed at ${where.join(' ')})`);
    }
  }
};
