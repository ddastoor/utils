// textcore t_xycut (reading order, columns and parts) and imgproc p_ink_regions (figure finding) — known answers.
export default async (t, { load, wasm }) => {
  const { bindTextcore } = await load('/src/wasm/textcore.ts');
  const { bindImgproc } = await load('/src/wasm/imgproc.ts');
  const tc = bindTextcore(await wasm('textcore')), ip = bindImgproc(await wasm('imgproc'));
  const lines = (x0, x1, y, n, step = 14) => Array.from({ length: n }, (_, i) => [x0, y + i * step, x1, y + i * step + 10]);
  // title full width, then two columns of 5 lines, then a full-width footnote
  const boxes = [...lines(320, 550, 100, 5), [50, 40, 550, 60], ...lines(50, 280, 100, 5), [50, 400, 550, 410]];
  const r = tc.xycut(boxes);
  t.eq(r.order, [5, 6, 7, 8, 9, 10, 0, 1, 2, 3, 4, 11], 'title, left column top to bottom, right column, footnote');
  t.eq(r.col, [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 0], 'columns numbered; full-width parts are column 0');
  // three columns
  const three = [...lines(400, 550, 50, 3), ...lines(50, 180, 50, 3), ...lines(225, 355, 50, 3)];
  t.eq(tc.xycut(three).col, [1, 1, 1, 2, 2, 2, 3, 3, 3], 'three columns');
  t.eq(tc.xycut(three).order, [3, 4, 5, 6, 7, 8, 0, 1, 2], 'three columns in order');
  // single column, paragraphs separated by blank space; a short last line does not create a column
  const single = [[50, 50, 550, 60], [50, 64, 300, 74], [50, 90, 550, 100], [50, 104, 550, 114]];
  t.eq(tc.xycut(single), { order: [0, 1, 2, 3], col: [0, 0, 0, 0], part: [0, 0, 0, 0] }, 'single column stays in order (and has no parts)');
  // a table row inside the left column keeps column 1
  const tbl = [[50, 50, 120, 60], [140, 50, 280, 60], [50, 64, 280, 74], ...lines(320, 550, 50, 2)];
  t.eq(tc.xycut(tbl).col.slice(0, 3), [1, 1, 1], 'cells side by side inside a column keep its number');
  t.eq(tc.xycut([]), { order: [], col: [], part: [] }, 'no boxes');
  t.eq(tc.xycut([[0, 0, 10, 10]]), { order: [0], col: [0], part: [0] }, 'one box');
  const many = Array.from({ length: 4000 }, (_, i) => [i % 2 ? 320 : 50, Math.floor(i / 2) * 12, i % 2 ? 550 : 280, Math.floor(i / 2) * 12 + 10]);
  const rm = tc.xycut(many);
  t.ok(rm.order.length === 4000 && rm.col[0] === 1 && rm.col[3999] === 2 && rm.order[1999] === 3998, '4000 lines in two columns');
  // span: a line across the gutter at the columns' top, touching the right-hand column's first line (keywords under an abstract,
  // arXiv 2612.04070): without span, one block read across (a line of each column in turn); with it, the line, then the columns
  {
    const kw = [50, 321.3, 385, 331.4], left = lines(50, 296, 337.5, 12, 10.5), right = lines(316, 573, 331.8, 12, 10.5);
    const bx = [kw, ...left, ...right], plain = tc.xycut(bx, 4, 2, 100), sp = tc.xycut(bx, 4, 2, 100, undefined, 0, true);
    t.ok(plain.col.every((c) => c === 0) && plain.order[1] === 13 && plain.order[2] === 1, `without span: no columns, the lines of the two columns in turn (${plain.order.slice(0, 6)})`);
    t.eq(sp.order, [0, ...left.map((_, i) => i + 1), ...right.map((_, i) => i + 13)], 'span: the line across the gutter, then the left column, then the right one');
    t.eq(sp.col, [0, ...left.map(() => 1), ...right.map(() => 2)], 'span: the columns numbered');
    const foot = [...left, ...right.map((b) => [b[0], b[1] - 5.7, b[2], b[3] - 5.7]), [50, 337.5 + 12 * 10.5, 400, 347.5 + 12 * 10.5]];
    const sf = tc.xycut(foot, 4, 2, 100, undefined, 0, true);
    t.ok(sf.order[sf.order.length - 1] === 24 && sf.col[0] === 1 && sf.col[12] === 2, `span: a line across the gutter at the columns' foot comes after them (${sf.order.slice(-3)})`);
    // (not under a caption over a table without rules: its columns — turns, actions, observations, 69, 178 and 170 pt wide — are
    // no text columns; split into parts, a row's action and its observation stood pages apart — arXiv 2612.04093, p. 56). Rows
    // of cells of 1 to 3 lines, under four lines of text, the last right above the table
    // (line bands as the converter gives them: 11.5 pt apart, 10 tall — closer than the cut's 2 pt)
    const head = [[62, 87, 534, 97], [62, 98.5, 345, 108.5], [62, 110, 533, 120], [62, 121.5, 221, 131.5]];
    const cells = [];
    for (let k = 0; k < 6; k++) {
      const y = 132 + 34.5 * k, na = 1 + (k % 3), nb = 3;
      cells.push([74, y, 143, y + 10]);
      for (let j = 0; j < na; j++) cells.push([173, y + 11.5 * j, 350, y + 11.5 * j + 10]);
      for (let j = 0; j < nb; j++) cells.push([362, y + 11.5 * j, 531, y + 11.5 * j + 10]);
    }
    const tb = tc.xycut([...head, ...cells], 4.5, 2, 79, undefined, 8, true);
    const ys = tb.order.map((i) => [...head, ...cells][i][1]);
    t.ok(tb.part.every((p) => p === 0) && ys.every((y, i) => !i || y >= ys[i - 1]), `span: a table's columns of different widths under the lines above it stay one block, read row by row (parts ${[...new Set(tb.part)]})`);
    // (two text columns of one width under such lines are still cut off and read column by column)
    const cols2 = tc.xycut([...head, ...lines(62, 290, 132, 10, 11.5), ...lines(306, 534, 132, 10, 11.5)], 4.5, 2, 79, undefined, 8, true);
    t.eq(cols2.order.slice(4, 6), [4, 5], 'span: two text columns of one width under the lines above them: the left column first');
    t.eq(cols2.col.slice(4), [...Array(10).fill(1), ...Array(10).fill(2)], 'span: and the two columns numbered');
  }
  // a block read in rows: a box joins a row by the smaller of its height and the row's first box's — a figure 49 pt high beside
  // a paragraph, first in the block, took the next two lines into its row, and they were read left to right: the second line,
  // set 10 pt further left, first (arXiv 2611.41829, p. 2)
  const besideFig = [[381.3, 518, 434.7, 566.7], [55.8, 520.5, 441.7, 525.1], [45.3, 532.5, 441.7, 537], [45.5, 544.4, 440.2, 549]];
  t.eq(tc.xycut(besideFig, 4.5, 2, 79, undefined, 8, true).order, [0, 1, 2, 3], 'a block in rows: lines beside a tall figure keep their order');
  // two blocks of columns one above the other (span): REVTeX balances the body's columns before the bibliography, set in two
  // columns of its own — the body's two columns first, then the references' (cut down the gutter first, the left column's body
  // was followed by the left column's references: arXiv 2612.01509, p. 5). Columns that end together over a gap of three line
  // heights and start together under it; a gap in one column only, or columns that do not end together, keep the columns' flow
  const L = (x0, x1, y, n) => lines(x0, x1, y, n, 11.5);
  const bands = [...L(54, 299, 55, 22), ...L(317, 562, 55, 22), ...L(58, 299, 350, 30), ...L(335, 562, 350, 30)];
  const rb = tc.xycut(bands, 4.5, 2, 79, undefined, 8, true);
  t.eq(rb.order, Array.from({ length: 104 }, (_, i) => i), 'two blocks of columns: the body\'s left and right column, then the references\' left and right');
  t.eq([...new Set(rb.part)], [1, 2, 3, 4], 'two blocks of columns: four parts');
  const oneGap = [...L(54, 299, 55, 22), ...L(54, 299, 350, 30), ...L(317, 562, 55, 52)];
  t.eq(tc.xycut(oneGap, 4.5, 2, 79, undefined, 8, true).order, Array.from({ length: 104 }, (_, i) => i), 'a gap in one column only: column by column');
  const ragged = [...L(54, 299, 55, 22), ...L(317, 562, 55, 20), ...L(58, 299, 350, 30), ...L(335, 562, 350, 30)];
  const rr = tc.xycut(ragged, 4.5, 2, 79, undefined, 8, true);
  t.ok(rr.order.indexOf(22 + 20) > rr.order.indexOf(21) && rr.order.indexOf(42) < rr.order.indexOf(22), `columns that do not end together over the gap: column by column (${rr.order.slice(20, 26)})`);
  t.eq(tc.xycut(bands, 4.5, 2, 79).order.slice(0, 23), [...Array.from({ length: 22 }, (_, i) => i), 44], 'without span: down the gutter first, as before');
  // minh: a part counts as a column only with three boxes and that height (the EPUB tab passes a quarter of the page)
  const stamp = [[18, 600, 23, 760]];                                       // a vertical stamp in the left margin
  const cols3 = [...lines(45, 214, 60, 20, 12), ...lines(222, 396, 60, 20, 12), ...lines(404, 575, 60, 20, 12)];
  const rs = tc.xycut([...stamp, ...cols3], 4, 2, 150);
  t.eq(rs.col[0], 0, 'a margin stamp is no column');
  t.eq([...new Set(rs.col.slice(1))], [1, 2, 3], `the three columns beside it are columns 1, 2, 3 (${[...new Set(rs.col)]})`);
  t.eq(rs.order, [0, ...Array.from({ length: 60 }, (_, i) => i + 1)], 'the stamp, then each column top to bottom');
  t.eq(tc.xycut([...stamp, ...cols3], 4, 2).col.slice(0, 2), [1, 2], 'without minh every part of the first split is a column (the old numbering)');
  // the Federal Register's gutters are about 7.5 pt: missed with gx 8 (rows across the columns), found with gx 4
  const fr = [...lines(45, 214.5, 60, 20, 12), ...lines(222, 396.5, 60, 20, 12), ...lines(404, 575, 60, 20, 12)];
  const narrow = tc.xycut(fr, 8, 2, 150);
  t.ok(new Set(narrow.col).size === 1 && narrow.order[1] === 20, `gutters of 7.5 pt are missed with gx 8: rows across the columns (${narrow.order.slice(0, 4)})`);
  const found = tc.xycut(fr, 4, 2, 150);
  t.ok([...new Set(found.col)].join() === '1,2,3' && found.order.every((v, i) => v === i), 'and found with gx 4 (the tab takes the gutter from the body text: 0.45 × its size)');
  const short = [...lines(50, 280, 100, 2), ...lines(320, 550, 100, 2)];
  t.eq(tc.xycut(short, 8, 2, 150), { order: [0, 1, 2, 3], col: [0, 0, 0, 0], part: [0, 0, 0, 0] }, 'two short parts are read left then right but are not labelled columns (nor parts)');
  const table = [[50, 40, 550, 50], [50, 60, 200, 70], [300, 60, 550, 70], [50, 74, 200, 84], [300, 74, 550, 84], [50, 100, 550, 110]];
  t.eq(tc.xycut(table, 8, 2, 150).col, [0, 0, 0, 0, 0, 0], 'the cells of a table in a single-column page are not columns');
  // parts (owner, 21 Nov 2026: what stands side by side is read one after another, "Page N, part K")
  t.eq(r.part, [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 0], 'title and footnote outside the parts; the two columns are parts 1 and 2');
  t.eq(tc.xycut(three).part, [1, 1, 1, 2, 2, 2, 3, 3, 3], 'three columns: three parts');
  t.eq(tc.xycut(tbl).part.slice(0, 3), [1, 1, 1], 'a split inside a part makes no new part');
  t.eq(rs.part, [1, ...Array(20).fill(1), ...Array(20).fill(2), ...Array(20).fill(3)], 'a margin stamp joins the part after it');
  const tail = tc.xycut([...lines(50, 280, 100, 5), ...lines(320, 550, 100, 5), [560, 100, 600, 110]], 8, 2, 50);
  t.eq(tail.part.at(-1), 2, 'a note at the right end joins the part before it');
  // a figure beside text: the figure is heavy, so both sides are parts — not with two short lines beside it, unless heavy
  const fig = [[50, 100, 260, 300], ...lines(300, 550, 100, 12)];
  t.eq(tc.xycut(fig, 8, 2, 150, [true, ...Array(12).fill(false)]).part, [1, ...Array(12).fill(2)], 'a figure beside a column of text: parts 1 and 2');
  t.eq(tc.xycut(fig, 8, 2, 150).part, Array(13).fill(0), 'the same boxes without the figure marked heavy: one side counts, no parts');
  const panels = [[50, 100, 280, 250], [320, 100, 550, 250]];
  t.eq(tc.xycut(panels, 8, 2, 150, [true, true]).part, [1, 2], 'two figures side by side: two parts');
  // a head over the columns: an epigraph at the top of the right-hand column, above where the left-hand one begins
  // (test_2, 21 Nov 2026) is read before the columns with hd, inside the right-hand column without it
  const epi = [[400, 82, 573, 90], [500, 100, 573, 107], ...lines(42, 298, 126, 8), ...lines(317, 573, 127, 8)];
  const re = tc.xycut(epi, 4, 2, 80, undefined, 8);
  t.eq(re.order.slice(0, 3), [0, 1, 2], 'epigraph first, then the left-hand column');
  t.eq(re.order.slice(10), [10, 11, 12, 13, 14, 15, 16, 17], 'then the right-hand column, without the epigraph');
  t.eq([re.part[0], re.part[1], re.part[2], re.part[10]], [0, 0, 1, 2], 'the epigraph is outside the parts; the columns are parts 1 and 2');
  t.eq(tc.xycut(epi, 4, 2, 80).order.slice(0, 2), [2, 3], 'without hd the left-hand column comes first (the epigraph inside the right-hand one)');
  const near = [[317, 120, 573, 125], ...lines(42, 298, 126, 8), ...lines(317, 573, 131, 8)];
  t.eq(tc.xycut(near, 4, 2, 80, undefined, 8).order.slice(0, 2), [1, 2], 'columns that start less than hd apart: no head');
  const note = [[20, 60, 30, 70], ...lines(42, 298, 126, 8)];
  t.eq(tc.xycut(note, 4, 2, 80, undefined, 8).order.length, 9, 'a margin note beside one column is no head');
  // parts one under another (span): an "and" under a display — TeX's \\intertext at the left margin, the display's rows starting
  // further in, the room under its lower limits 2 pt (the NLS paper, p. 20) — comes after the display, before the next one; without
  // span (the OCR's and the Clipper's order) the cut is as it was: down the left side first
  {
    const rows = [[95, 657, 238, 671], [254, 657, 437, 671], [246, 672, 252, 679], [276, 683, 476, 710.2], [119, 688, 274, 702], [71, 712.3, 88, 722], [253, 726, 507, 752], [89, 730, 251, 744]];
    const sp = tc.xycut(rows, 4.9, 2, 79, undefined, 8.7, true), plain = tc.xycut(rows, 4.9, 2, 79, undefined, 8.7, false);
    t.ok(sp.order.indexOf(5) > sp.order.indexOf(3) && sp.order.indexOf(5) > sp.order.indexOf(4) && sp.order.indexOf(5) < sp.order.indexOf(6) && sp.order.indexOf(5) < sp.order.indexOf(7) && sp.part.every((p) => p === 0),
      `span: "and" under a display read after it, before the next one, no parts (${sp.order})`);
    t.ok(plain.order.indexOf(5) < plain.order.indexOf(3), `without span: as before, the left side first (${plain.order})`);
    // a figure over the text beside it, wholly above it (a staircase): top to bottom with span
    const stair = [[320, 80, 550, 300], ...lines(50, 280, 320, 6)];
    t.eq(tc.xycut(stair, 8, 3, 0, [true, ...Array(6).fill(false)], 0, true).order, [0, 1, 2, 3, 4, 5, 6], 'span: a figure wholly above the text beside it comes first');
    // columns side by side (overlapping in height) are still columns
    const two = [...lines(50, 280, 100, 5), ...lines(320, 550, 100, 3)];
    t.eq(tc.xycut(two, 8, 3, 0, undefined, 0, true).col, [1, 1, 1, 1, 1, 2, 2, 2], 'span: a short right column beside the left one is still a column');
  }
  // ink regions: a drawn box and a "text" area that is skipped
  const W = 200, H = 200, data = new Uint8ClampedArray(W * H * 4).fill(255);
  const fill = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; } };
  fill(20, 20, 90, 70); fill(30, 75, 80, 77);   // a figure with a thin line just below it (merged by dilation)
  fill(120, 120, 190, 190);                     // dark area covered by a text box → ignored
  fill(150, 20, 152, 22);                       // a speck → too small
  const regs = ip.inkRegions({ data, width: W, height: H }, [[118, 118, 74, 74]], { dil: 4, minArea: 400 });
  t.eq(regs, [{ x: 20, y: 20, w: 70, h: 57 }], 'one figure (box + line below), text area and specks ignored');
  t.eq(ip.inkRegions({ data: new Uint8ClampedArray(W * H * 4).fill(255), width: W, height: H }, []), [], 'blank page: no regions');
};
