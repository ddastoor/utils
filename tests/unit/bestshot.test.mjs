// Best Shot from a Video (potentials #99): which moments make the best photos (src/lib/bestshot.ts) and the frame reader's helpers
// (src/lib/vframes.ts) — known answers: the places of values, the faces a video usually shows, each fault's cost (eyes shut, a face
// missing, no smile when smiles are asked for), the picks a gap apart, the words, the file names, the sizes and times a video is read at.
export default async (t, { load }) => {
  const B = await load('/src/lib/bestshot.ts');
  const V = await load('/src/lib/vframes.ts');
  const face = (blink = 0.05, smile = 0.2, sharp = 10) => ({ box: { x: 0, y: 0, w: 100, h: 100 }, blink, smile, sharp });
  const mom = (time, sharp, faces = []) => ({ t: time, sharp, faces });
  const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

  // ---------------------------------------------------------------- ranks
  t.eq(B.ranks([3, 1, 2]), [1, 0, 0.5], 'ranks: the least 0, the most 1');
  t.eq(B.ranks([1, 1, 2]), [0.25, 0.25, 1], 'ranks: ties share the mean of their places');
  t.eq(B.ranks([7]), [1], 'ranks: one value is the most');
  t.eq(B.ranks([]), [], 'ranks: none');
  t.eq(B.ranks([5, 5, 5, 5]), [0.5, 0.5, 0.5, 0.5], 'ranks: all equal — the middle');

  // ---------------------------------------------------------------- the faces a video usually shows
  const two = (n) => Array.from({ length: n }, (_, i) => mom(i, 1, [face(), face()]));
  t.eq(B.usualFaces([...two(8), mom(8, 1, [face()]), mom(9, 1, [face()])]), 2, 'usual faces: two in most moments');
  t.eq(B.usualFaces([...two(9), mom(9, 1, [face(), face(), face()])]), 2, 'usual faces: a third face in one moment of ten does not count');
  t.eq(B.usualFaces([...two(8), mom(8, 1, [face(), face(), face()]), mom(9, 1, [face(), face(), face()])]), 3, 'usual faces: three in a fifth of the moments do');
  t.eq(B.usualFaces([mom(0, 1), mom(1, 1)]), 0, 'usual faces: none');
  t.eq(B.usualFaces([]), 0, 'usual faces: no moments');
  t.eq(B.usualFaces([...Array.from({ length: 19 }, (_, i) => mom(i, 1)), mom(19, 1, [face()])]), 0, 'usual faces: a face in one moment of twenty (a poster) is none');

  // ---------------------------------------------------------------- what each fault costs
  {
    // ten moments of two faces, each sharper than the one before; the sharpest has one pair of eyes shut
    const ms = Array.from({ length: 10 }, (_, i) => mom(i, i, [face(i === 9 ? 0.8 : 0.1, 0.2, i), face(0.1, 0.2, i)]));
    const sc = B.score(ms);
    t.ok(sc[8].score > sc[9].score * 2, `eyes shut: the sharpest moment with a pair of eyes shut scores far below the next sharpest (${sc[9].score.toFixed(3)} against ${sc[8].score.toFixed(3)})`);
    t.eq([sc[9].shut, sc[8].shut], [1, 0], 'eyes shut: counted');
    t.ok(near(sc[9].sharpness, 1) && near(sc[0].sharpness, 0), 'sharpness 0 – 1 against the video\'s other moments');
    t.ok(sc.every((m, i) => i === 0 || i === 9 || m.score > sc[i - 1].score), 'otherwise the sharper, the better');
  }
  {
    // equally sharp moments: the cost of each fault alone, as a ratio of scores
    const base = Array.from({ length: 6 }, (_, i) => mom(i, 5, [face(0, 0.2, 5), face(0, 0.2, 5)]));
    const one = mom(6, 5, [face(0, 0.2, 5)]);
    const shut1 = mom(7, 5, [face(0.6, 0.2, 5), face(0, 0.2, 5)]);
    const shut2 = mom(8, 5, [face(0.6, 0.2, 5), face(0.6, 0.2, 5)]);
    const sc = B.score([...base, one, shut1, shut2]);
    t.ok(near(sc[6].base / sc[0].base, Math.pow(1 / 2, 1.5)), `a face missing of the two the video shows: × (1/2)^1.5 (${(sc[6].base / sc[0].base).toFixed(4)})`);
    t.eq(sc[6].missing, 1, 'a face missing: counted');
    t.ok(near(sc[7].base / sc[0].base, 0.3 * (1 - 0.2 * 0.3)), `one pair of eyes shut: × 0.3, and a little less for the shut eyes' score (${(sc[7].base / sc[0].base).toFixed(4)})`);
    t.ok(near(sc[8].base / sc[0].base, 0.15 * (1 - 0.2 * 0.6)), `two pairs shut: × 0.15 (${(sc[8].base / sc[0].base).toFixed(4)})`);
    t.eq(sc.map((m) => m.flawless), [true, true, true, true, true, true, false, false, false], 'flawless: every face there, every pair of eyes open, not soft');
    t.ok(sc.slice(0, 6).every((m) => sc.slice(6).every((x) => m.score > x.score)), 'every flawless moment before every flawed one');
    t.eq([sc[7].shut, sc[8].shut], [1, 2], 'pairs of eyes shut: counted');
    // the eyes' score itself breaks ties: more open, better
    const ties = B.score([mom(0, 5, [face(0.0)]), mom(1, 5, [face(0.4)])]);
    t.ok(ties[0].score > ties[1].score && ties[1].shut === 0, 'eyes more open break a tie (0.4 is not shut)');
    t.ok(B.score([mom(0, 5, [face(B.BLINK)])])[0].shut === 1 && B.score([mom(0, 5, [face(B.BLINK - 0.01)])])[0].shut === 0, `shut from ${B.BLINK} on`);
  }
  {
    // smiles: a sharper neutral moment against a less sharp smiling one
    const ms = [mom(0, 1, [face(0, 0.15, 1)]), mom(1, 2, [face(0, 0.15, 2)]), mom(2, 4, [face(0, 0.9, 4)]), mom(3, 5, [face(0, 0.15, 5)]), mom(4, 3, [face(0, 0.12, 3)])];
    const off = B.score(ms), on = B.score(ms, { smiles: true });
    const top = (sc) => [...sc].sort((a, b) => b.score - a.score)[0].t;
    t.eq(top(off), 3, 'smiles not asked for: the sharpest moment first');
    t.eq(top(on), 2, 'smiles asked for: the smiling moment first');
    t.eq(on.map((m) => m.smiling), [false, false, true, false, false], 'smiling: every face from SMILE on');
    t.ok(B.score([mom(0, 1, [face(0, 0.9), face(0, 0.4)])])[0].smiling === false, 'smiling: not when one face does not');
  }
  {
    // no faces: sharpness alone
    const ms = [mom(0, 3), mom(1, 9), mom(2, 1), mom(3, 5)];
    const sc = B.score(ms);
    t.eq([...sc].sort((a, b) => b.score - a.score).map((m) => m.t), [1, 3, 0, 2], 'no faces: by sharpness alone');
    t.ok(sc.every((m) => m.shut === 0 && m.missing === 0 && m.smiling === false), 'no faces: nothing shut, missing or smiling');
    t.eq(B.score(ms, { smiles: true }).map((m) => m.score), sc.map((m) => m.score), 'no faces: smiles asked for change nothing');
  }
  {
    // flawless first: a fairly sharp moment with every pair of eyes open before the sharpest with one shut; a soft one is no flawless one
    const ms = [...Array.from({ length: 8 }, (_, i) => mom(i, 10, [face(0, 0.2, 100), face(0, 0.2, 100)])),
      mom(8, 20, [face(0.7, 0.2, 140), face(0, 0.2, 140)]),     // the sharpest, one pair shut
      mom(9, 5, [face(0, 0.2, 40), face(0, 0.2, 40)]),          // fairly sharp (0.4 of the sharpest), open
      mom(10, 2, [face(0, 0.2, 10), face(0, 0.2, 10)])];         // soft (0.1), open
    const sc = B.score(ms);
    t.ok(sc[9].flawless && sc[9].score > sc[8].score, `a fairly sharp moment with every pair of eyes open before the sharpest with a pair shut (${sc[9].score.toFixed(3)} > ${sc[8].score.toFixed(3)})`);
    t.ok(near(sc[9].rel, 0.4) && near(sc[10].rel, 0.1) && sc[8].rel === 1, `how sharp against the sharpest (their 90th percentile): ${sc[9].rel.toFixed(2)}, ${sc[10].rel.toFixed(2)}`);
    t.ok(!sc[10].flawless && sc[10].score < 1, 'a soft moment is no flawless one, eyes open or not');
    t.eq(B.words(sc[9], 2).at(-1), 'Fairly sharp', 'its words: fairly sharp');
    t.eq(B.words(sc[10], 2).at(-1), 'Soft', 'and soft');
    // one frame much sharper than the rest (noise) does not make the others soft: the 90th percentile is the reference
    const noisy = [...Array.from({ length: 19 }, (_, i) => mom(i, 10, [face(0, 0.2, 100 + i)])), mom(19, 10, [face(0, 0.2, 5000)])];
    t.ok(B.score(noisy).slice(0, 19).every((m) => m.flawless && m.rel > 0.8), 'one outlier frame does not set the scale');
    // smiles asked for: every face smiling first, then the other flawless moments, then the flawed ones
    const sm = [mom(0, 10, [face(0, 0.9, 100), face(0, 0.9, 100)]), mom(1, 10, [face(0, 0.1, 150), face(0, 0.1, 150)]), mom(2, 10, [face(0.8, 0.95, 160), face(0, 0.95, 160)]), mom(3, 10, [face(0, 0.9, 90), face(0, 0.2, 90)])];
    const order = (sc) => [...sc].sort((a, b) => b.score - a.score).map((m) => m.t);
    t.eq(order(B.score(sm, { smiles: true })), [0, 1, 3, 2], 'smiles asked for: all smiling first, then the other open-eyed ones, then a smiling one with eyes shut');
    t.eq(order(B.score(sm)), [1, 0, 3, 2], 'smiles not asked for: the open-eyed ones by sharpness, eyes shut last');
  }
  {
    // a face's own sharpness weighs more than the frame's
    const ms = [mom(0, 10, [face(0, 0.2, 1)]), mom(1, 1, [face(0, 0.2, 10)])];
    const sc = B.score(ms);
    t.ok(sc[1].score > sc[0].score, 'a sharp face in a soft frame beats a soft face in a sharp frame');
  }

  // ---------------------------------------------------------------- picks a gap apart
  {
    const sc = [{ t: 1, score: 0.9 }, { t: 1.2, score: 0.95 }, { t: 3, score: 0.5 }, { t: 0, score: 0.5 }, { t: 0.5, score: 0.4 }];
    t.eq(B.pick(sc, 3, 0.6).map((m) => m.t), [1.2, 0, 3], 'pick: best first, none within the gap of one picked, ties to the earlier');
    t.eq(B.pick(sc, 2, 0.6).map((m) => m.t), [1.2, 0], 'pick: at most n');
    t.eq(B.pick(sc, 10, 0.6).map((m) => m.t), [1.2, 0, 3], 'pick: fewer when the gap leaves no more');
    t.eq(B.pick(sc, 10, 0.1).map((m) => m.t), [1.2, 1, 0, 3, 0.5], 'pick: a small gap takes them all');
    t.eq(B.pick([], 3, 1), [], 'pick: none');
    t.eq(B.pick([{ t: 2.7, score: 1 }, { t: 3.3, score: 0.9 }, { t: 3.9, score: 0.8 }, { t: 3.2, score: 0.95 }], 5, 0.6).map((m) => m.t), [2.7, 3.3, 3.9], 'pick: frames exactly the gap apart are apart (3.3 − 2.7 is 0.5999… in a double)');
  }
  t.eq([B.windowOf(8), B.windowOf(60), B.windowOf(120), B.windowOf(900)], [0.25, 0.25, 0.5, 3.75], 'a window: a quarter of a second, longer in a long video (240 moments at most)');
  t.eq([B.gapOf(8, 6), B.gapOf(60, 6), B.gapOf(600, 6)].map((x) => +x.toFixed(4)), [0.6, 3.3333, 5], 'the gap between picks: 0.6 s at least, 5 s at most, else a third of a pick\'s share');

  // ---------------------------------------------------------------- words
  {
    const w = (faces, usual, sharpness = 1, o = {}) => {
      const [m] = B.score([mom(0, 1, faces)], o);
      return B.words({ ...m, rel: sharpness, missing: Math.max(0, usual - faces.length) }, usual);
    };
    t.eq(w([face()], 1), ['Eyes open', 'Sharp'], 'words: one face, open');
    t.eq(w([face(0.7)], 1), ['Eyes shut', 'Sharp'], 'words: one face, shut');
    t.eq(w([face(), face()], 2, 0.5), ['Both pairs of eyes open', 'Fairly sharp'], 'words: two faces open, fairly sharp');
    t.eq(w([face(), face(), face()], 3), ['All 3 pairs of eyes open', 'Sharp'], 'words: three faces open');
    t.eq(w([face(0.7), face(0.8)], 2), ['Both pairs of eyes shut', 'Sharp'], 'words: both pairs shut');
    t.eq(w([face(0.7), face()], 2, 0.2), ['1 pair of eyes shut', 'Soft'], 'words: one pair of two shut, soft');
    t.eq(w([face(0.7), face(0.9), face()], 3), ['2 pairs of eyes shut', 'Sharp'], 'words: two pairs shut');
    t.eq(w([face()], 2), ['Eyes open', '1 of 2 faces', 'Sharp'], 'words: a face missing');
    t.eq(w([face(0, 0.9), face(0, 0.8)], 2), ['Both pairs of eyes open', 'Both smiling', 'Sharp'], 'words: both smiling');
    t.eq(w([face(0, 0.9), face(0, 0.8), face(0, 0.7)], 3), ['All 3 pairs of eyes open', 'All smiling', 'Sharp'], 'words: all smiling');
    t.eq(w([face(0, 0.9)], 1), ['Eyes open', 'Smiling', 'Sharp'], 'words: one face smiling');
    t.eq(w([], 0, 0.85), ['Sharp'], 'words: no faces — how sharp alone');
    t.eq(w([face()], 0, 0.1), ['Soft'], 'words: a stray face in a video without faces says nothing of eyes');
  }

  // ---------------------------------------------------------------- file names
  t.eq(B.photoName('beach', 2.44), 'beach-0m02.4s.jpg', 'a photo\'s name: the video\'s, the minute and the second to the tenth');
  t.eq(B.photoName('beach', 59.97), 'beach-1m00.0s.jpg', 'rounded before it is written: 59.97 s is 1m00.0s, never 0m60.0s');
  t.eq(B.photoName('beach', 125.06), 'beach-2m05.1s.jpg', 'minutes');
  t.eq(B.photoName('a:b/c*d?', 1), 'a-b-c-d-0m01.0s.jpg', 'characters a system refuses made dashes');
  t.eq(B.photoName('..hidden.', 1), 'hidden-0m01.0s.jpg', 'no dot at the start (a hidden file) nor at the end');
  t.eq(B.photoName('', 1), 'video-0m01.0s.jpg', 'no name: "video"');
  t.eq(B.safeBase('Our trip: day 1'), 'Our trip- day 1', 'the zip\'s name the same way');

  // ---------------------------------------------------------------- the frame reader's helpers
  t.eq(V.fitSize(1920, 1080, 960), { w: 960, h: 540 }, 'fitSize: a full-HD video read at 960 px');
  t.eq(V.fitSize(1080, 1920, 960), { w: 540, h: 960 }, 'fitSize: upright');
  t.eq(V.fitSize(640, 360, 960), { w: 640, h: 360 }, 'fitSize: never larger than the video');
  t.eq(V.fitSize(853, 480, 960), { w: 852, h: 480 }, 'fitSize: even, and not a pixel larger (853 → 852)');
  t.eq(V.fitSize(1000, 563, 960), { w: 960, h: 540 }, 'fitSize: rounded down to even');
  t.eq(V.fitSize(3, 1, 960), { w: 2, h: 2 }, 'fitSize: at least 2 × 2');
  t.eq(V.sampleTimes(8, 10, 0.25), null, 'sampleTimes: few frames a window — read them all');
  t.eq(V.sampleTimes(8, 0, 0.25), null, 'sampleTimes: an unknown frame rate — read them all');
  {
    const ts = V.sampleTimes(60, 60, 1);
    t.eq(ts.length, 600, 'sampleTimes: ten a window at 60 fps');
    t.ok(ts.every((x, i) => i === 0 || x > ts[i - 1]) && ts[0] > 0 && ts[ts.length - 1] < 60, 'sampleTimes: in order, inside the video');
    t.ok(Array.from({ length: 60 }, (_, w) => ts.filter((x) => x >= w && x < w + 1).length).every((n) => n === 10), 'sampleTimes: ten in every window');
    const tail = V.sampleTimes(10.5, 60, 1);
    t.ok(tail.filter((x) => x >= 10).length === 10 && tail.every((x) => x < 10.5), 'sampleTimes: the last, shorter window too, inside the video');
  }
  t.eq([V.clock(62.4), V.clock(5), V.clock(0), V.clock(62.4, false), V.clock(59.97), V.clock(599.96), V.clock(3725.25)], ['1:02.4', '0:05.0', '0:00.0', '1:02', '1:00.0', '10:00.0', '62:05.3'], 'clock: minutes and seconds, rounded to the tenth before they are written');
};
